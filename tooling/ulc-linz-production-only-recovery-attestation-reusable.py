"""Re-verify existing AP24/V28 CI evidence, without executing the artifact.

The workflow supplies authenticated GitHub API responses; local files alone
are not an authority. The historical verifier remains unchanged.
"""
import argparse
import datetime as dt
import importlib.util
import json
import re
import subprocess
import zipfile
from pathlib import Path

spec = importlib.util.spec_from_file_location("legacy", Path(__file__).with_name(
    "ulc-linz-production-only-recovery-attestation.py"))
legacy = importlib.util.module_from_spec(spec)
spec.loader.exec_module(legacy)
require, digest, compact = legacy.require, legacy.digest, legacy.compact
at_time, utc_iso, marker, successful_step = legacy.at_time, legacy.utc_iso, legacy.marker, legacy.successful_step
REPO, WORKFLOW, PREDICATE_TYPE = legacy.REPO, legacy.WORKFLOW, legacy.PREDICATE_TYPE
FILES = ("canonical-protected.js", "canonical-protected.js.map", "README.md")


def sha(value, length=64):
    require(isinstance(value, str) and re.fullmatch(r"[a-f0-9]{%d}" % length, value), "invalid digest")
    return value


def all_flags(obj, keys, expected=True):
    require(all(obj.get(k) is expected for k in keys.split()), "unexpected evidence flags")


def archive(path, zip_sha, size, source):
    require(path.is_file() and not path.is_symlink() and 0 < size <= 32*1024*1024
            and path.stat().st_size == size and digest(path.read_bytes()) == zip_sha, "foreign ZIP")
    with zipfile.ZipFile(path) as z:
        names = {"current-evidence.json", *("current-candidate/"+f for f in FILES)}
        entries = z.infolist()
        require(len(entries) == len(names) and {e.filename for e in entries} == names
                and all(0 < e.file_size <= 32*1024*1024 and not e.flag_bits & 1 for e in entries)
                and sum(e.file_size for e in entries) <= 64*1024*1024
                and z.getinfo("current-evidence.json").file_size <= 65536, "unexpected ZIP inventory")
        manifest = json.loads(z.read("current-evidence.json"))
        files = [{"path": f, "hash": digest(z.read("current-candidate/"+f)),
                  "bytes": z.getinfo("current-candidate/"+f).file_size} for f in FILES]
    result = manifest["result"]
    require(manifest["candidateFiles"] == files and result["candidateSourceSha"] == source
            and result["schemaVersion"] == 28 and result["scope"] == "offline-js-reproduction-only"
            and result["candidateAllFilesSha256"] == digest(compact(files))
            and result["candidateJsSha256"] == digest(compact([{"path": FILES[0], "hash": files[0]["hash"]}]))
            and result["historicalExpectedJsSha256"] == result["historicalRebuiltJsSha256"]
            and result["historicalReceiptJsDigestMatched"] is True
            and result["providerWrites"] == result["databaseWrites"] == 0, "foreign manifest")
    all_flags(result, "candidateSigned currentProviderReceiptVerified allowsRelease allowsMigration allowsLegacyRollback", False)
    return manifest, files


def reviewed(comments, source):
    # Mirror reviewOk in ulc-linz-release-v2-admission.mjs: GitHub's
    # paginated issue-comment list is in ascending ID order. Superseded
    # summaries remain in history; only the latest authenticated state counts.
    prefix = "<!-- codex-review-state:v1 "
    reports = [c["body"] for c in comments
               if c["user"].get("login") == "chatgpt-codex-connector[bot]"
               and c["user"].get("type") == "Bot" and prefix in c["body"]]
    require(bool(reports), "no existing authenticated review")
    latest = reports[-1]
    matches = re.findall(r"<!-- codex-review-state:v1 (\{[^\n]*\}) -->", latest)
    require(latest.count(prefix) == len(matches) == 1, "malformed or ambiguous latest review")
    data = json.loads(matches[0])
    state = data.get("code_review") if isinstance(data, dict) else None
    require(isinstance(state, dict) and state.get("commit_sha") == source
            and state.get("status") == "completed" and state.get("has_any_findings") is False
            and state.get("has_unresolved_findings") is False,
            "no completed clean existing review of selected source")


def verify_compiled_http_matrix(matrix):
    # Run only the checked-in protected Main validator, not the tested ZIP or
    # any candidate-controlled source. JSON input is passed as inert stdin.
    validator = Path(__file__).with_name("ulc-linz-production-only-v28-http-matrix.mjs").resolve()
    try:
        result = subprocess.run(["node", str(validator)], input=compact(matrix),
                                capture_output=True, timeout=15, check=False)
    except (OSError, subprocess.TimeoutExpired) as exc:
        raise ValueError("RECOVERY ATTESTATION STOP: shared compiled HTTP validator unavailable") from exc
    require(result.returncode == 0 and result.stdout == b"V28 HTTP MATRIX PASS\n",
            "compiled HTTP matrix mismatch")


def binding(directory, pr_number, source, run_id, artifact_id):
    sha(source, 40)
    pr, run, jobs, artifacts, comments = (legacy.read_json(directory/f"{n}.json")
                                           for n in ("pr", "run", "jobs", "artifacts", "comments"))
    require(pr["number"] == pr_number and pr["state"] == "open" and pr["head"]["sha"] == source
            and pr["base"]["ref"] == "main" and all(pr[k]["repo"]["full_name"] == REPO for k in ("head", "base")),
            "foreign PR or changed head")
    repo_id = pr["head"]["repo"]["id"]
    require(run["id"] == run_id and run["head_sha"] == source and run["head_branch"] == pr["head"]["ref"]
            and run["event"] == "pull_request" and run["path"] == ".github/workflows/ci.yml"
            and run["status"] == "completed" and run["conclusion"] == "success"
            and all(run[k]["id"] == repo_id and run[k]["full_name"] == REPO for k in ("repository", "head_repository"))
            and any(p["id"] == pr["id"] and p["number"] == pr_number and p["head"]["sha"] == source
                    and p["base"]["ref"] == "main" and p["head"]["repo"]["id"] == p["base"]["repo"]["id"] == repo_id
                    for p in run["pull_requests"]), "foreign or unsuccessful CI run")
    reviewed(comments, source)
    require(jobs["total_count"] == len(jobs["jobs"]) and len(jobs["jobs"]) == 3
            and {j["name"] for j in jobs["jobs"]} == {"PR scope", "Quality gate", "Identity PostgreSQL E2E"}
            and all(j["run_id"] == run_id and j["head_sha"] == source and j["run_attempt"] == run["run_attempt"]
                    and j["status"] == "completed" and j["conclusion"] == "success" for j in jobs["jobs"]), "foreign or unsuccessful job")
    job = next(j for j in jobs["jobs"] if j["name"] == "Identity PostgreSQL E2E")
    pg = successful_step(job, "Verify K2 quarantine restore structure and V28 on disposable PostgreSQL 18")
    http = successful_step(job, "Verify exact AP24 compiled canonical HTTP matrix on disposable PostgreSQL")
    retained = successful_step(job, "Retain tested AP24 offline recovery candidate")
    final = successful_step(job, "Report software verification and enforce separate transition admission")
    found = [a for a in artifacts["artifacts"] if a["id"] == artifact_id]
    require(len(found) == 1, "missing artifact")
    a = found[0]
    ar = a["workflow_run"]
    require(a["name"] == f"ap24-tested-recovery-candidate-{run_id}-{run['run_attempt']}"
            and a["expired"] is False and ar["id"] == run_id and ar["head_sha"] == source
            and ar["repository_id"] == ar["head_repository_id"] == repo_id
            and a["digest"].startswith("sha256:"), "foreign or expired artifact")
    zip_sha = sha(a["digest"][7:])
    manifest, files = archive(directory/"recovery.zip", zip_sha, a["size_in_bytes"], source)
    log_path = directory/"job.log"
    require(log_path.stat().st_size <= 32*1024*1024, "oversized original log")
    log = log_path.read_text(encoding="utf-8")
    isolated, pt = marker(log, "AP24 V28 ISOLATED PG18 EVIDENCE ")
    matrix, mt = marker(log, "AP24 COMPILED HTTP MATRIX ")
    report, rt = marker(log, "ULC_TRANSITION_CI_REPORT_V1 ")
    require(all(s[0] <= t <= s[1]+dt.timedelta(seconds=1) for s,t in ((pg,pt),(http,mt),(final,rt)))
            and pt <= mt <= retained[1]+dt.timedelta(seconds=1) <= rt+dt.timedelta(seconds=1), "marker timing mismatch")
    all_flags(isolated, "archiveRestore aclMatrix runtimeAclFence protectedAclFence tenantRestoreFence isolatedK2BackupPredicate isolatedK2RestorePredicate")
    require(isolated["preTables"] == 81 and isolated["postTables"] == isolated["restoreTables"] == isolated["isolatedRowParityTables"] == 82, "incorrect V28 restore parity")
    c = report["compatibility"]
    require(report["formatVersion"] == 1 and report["sourceSha"] == c["sourceSha"] == matrix["candidateSourceSha"] == source
            and report["software"] == report["infrastructure"] == report["compiled"] == "PASS"
            and report["releaseAdmission"] == "BLOCKED" and c["scope"] == "isolated-compiled-http"
            and c["manifestSha256"] == digest(compact(manifest)) and c["matrixSha256"] == digest(compact(matrix))
            and matrix["candidateJsSha256"] == files[0]["hash"], "unsupported recovery result")
    all_flags(c, "historicalPreCompatible candidatePreCompatible candidatePostCompatible candidatePreAfterReversal candidateRestoredPostCompatible restoredAclAndTenantFence restoredOwnerDiagnosticParity")
    all_flags(c, "historicalPostCompatible fullErasureVerified verifiedRecoveryBuild evidenceAuthenticated allowsRelease", False)
    all_flags(matrix, "exactHistoricJs exactCandidateJs isolatedPostgres syntheticSignedSession candidate82Compatible")
    all_flags(matrix, "old82Compatible candidateSigned currentProviderReceiptVerified allowsLegacyRollback allowsRelease allowsMigration", False)
    all_flags(report, "allowsRelease allowsMigration allowsRestorePromotion", False)
    verify_compiled_http_matrix(matrix)
    restore = matrix["isolatedRestore"]
    require(restore["rowParityTables"] == restore["aclParity"]["tableCount"] == 82
            and restore["sourceDatabaseOid"] != restore["restoredDatabaseOid"], "restore parity mismatch")
    all_flags(restore["aclParity"], "tenantFenceVerified driftDenied")
    all_flags(restore["ownerReview"], "sourceAndRestoredDiagnosticMatch humanReviewRequired")
    all_flags(restore["ownerReview"], "fullErasureVerified", False)
    return {**legacy.binding(), "sourceSha": source, "runId": run_id, "jobId": job["id"],
            "artifactId": artifact_id, "zipSha256": zip_sha, "planSha256": sha(c["planSha256"]),
            "proofSha256": digest(compact({"matrix":matrix,"report":report})), "matrixSha256": c["matrixSha256"],
            "manifestSha256": c["manifestSha256"], "candidateJsSha256": files[0]["hash"],
            "allFilesSha256": digest(compact(files)), "observedAt": utc_iso(rt)}


def predicate(expected, now):
    require(now >= at_time(expected["observedAt"]), "invalid signer clock")
    return {**expected, "issuedAt": utc_iso(now), "expiresAt": utc_iso(now+dt.timedelta(days=30))}


def verified_claim(result, expected, now):
    require(isinstance(result,list) and len(result)==1, "missing or ambiguous verified attestation")
    statement = result[0]["verificationResult"]["statement"]
    require(statement["predicateType"] == PREDICATE_TYPE and len(statement["subject"]) == 1
            and statement["subject"][0]["digest"] == {"sha256":expected["zipSha256"]}, "foreign predicate or subject")
    p = statement["predicate"]
    require(set(p) == set(expected)|{"issuedAt","expiresAt"}
            and compact({k:p[k] for k in expected}) == compact(expected), "foreign or expanded recovery claim")
    issue, expires = at_time(p["issuedAt"]), at_time(p["expiresAt"])
    require(at_time(expected["observedAt"]) <= issue <= now < expires
            and expires-issue <= dt.timedelta(days=30), "expired or invalid recovery claim")
    return {"status":"verified-offline-build", "sourceSha":expected["sourceSha"], "artifactId":expected["artifactId"],
            "expiresAt":p["expiresAt"], **{k:False for k in ("providerReceiptVerified","allowsRelease","allowsMigration","allowsRestorePromotion","allowsLegacyRollback")}}


def verify(path, bundle, trusted_main_sha, expected, now):
    # expected must come from independently authenticated CI evidence, not the bundle.
    sha(trusted_main_sha, 40)
    manifest, files = archive(path, expected["zipSha256"], path.stat().st_size, expected["sourceSha"])
    require(digest(compact(manifest)) == expected["manifestSha256"]
            and digest(compact(files)) == expected["allFilesSha256"]
            and files[0]["hash"] == expected["candidateJsSha256"], "foreign archive binding")
    cmd = ["gh","attestation","verify",str(path),"--bundle",str(bundle),"--repo",REPO,
           "--predicate-type",PREDICATE_TYPE,"--source-ref","refs/heads/main","--source-digest",trusted_main_sha,
           "--signer-digest",trusted_main_sha,"--cert-identity","https://github.com/"+REPO+"/"+WORKFLOW+"@refs/heads/main",
           "--deny-self-hosted-runners","--format","json"]
    result = subprocess.run(cmd,check=True,capture_output=True,text=True,timeout=90)
    require(len(result.stdout)<=16*1024*1024,"oversized verification result")
    return verified_claim(json.loads(result.stdout),expected,now)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("command",choices=("prepare","verify"))
    parser.add_argument("--directory",type=Path,required=True)
    parser.add_argument("--pr",type=int,required=True)
    parser.add_argument("--candidate-sha",required=True)
    parser.add_argument("--run-id",type=int,required=True)
    parser.add_argument("--artifact-id",type=int,required=True)
    parser.add_argument("--bundle",type=Path)
    parser.add_argument("--trusted-main-sha")
    a = parser.parse_args()
    expected = binding(a.directory,a.pr,a.candidate_sha,a.run_id,a.artifact_id)
    now = dt.datetime.now(dt.timezone.utc)
    if a.command == "prepare":
        with (a.directory/"predicate.json").open("x",encoding="utf-8") as f:
            json.dump(predicate(expected,now),f,separators=(",",":"))
        print("Existing CI recovery evidence verified; no deployment or release authority.")
    else:
        print(json.dumps(verify(a.directory/"recovery.zip",a.bundle,a.trusted_main_sha,expected,now),separators=(",",":")))


if __name__ == "__main__":
    main()
