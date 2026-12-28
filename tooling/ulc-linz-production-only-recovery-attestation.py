"""One exact AP24 recovery verification, no build, no provider/database writes.
Run only from independently reviewed protected main; never execute candidate code.
The signed claim attests RE-VERIFICATION of a prior CI artifact, not that this
signer built it, and never authorizes release, migration or restore promotion.
"""
import argparse
import datetime as dt
import hashlib
import json
import re
import subprocess
import zipfile
from pathlib import Path

REPO = "martinirrgeher-cloud/appbasis"
WORKFLOW = ".github/workflows/ulc-linz-production-only-recovery-attestation.yml"
PREDICATE_TYPE = "https://github.com/" + REPO + "/attestations/ulc-recovery-verification/v1"
HEAD = "97548a85a6825aced09be853b6829bd0d7f888e1"
RUN, JOB, ARTIFACT = 52276665901, 161666574001, 18042462766
ART_NAME = "ap24-tested-recovery-candidate-52276665901-1"
ZIP_SHA = "313af29cea380533de2c7cf105e06990a86351e3c882d240d1687bb1c867b8cd"
MANIFEST_SHA = "5f74f0d02d61d555d2c49e775febbdfadb40a8065bcae3f706c814c6dedebc97"
MATRIX_SHA = "d797c18fa00499b0a2db12fb43c4dacaabac6f8ad0aecfa0cc97f01281deab87"
PLAN_SHA = "82f18dedb934b3c375c80eb2ee9fac68977e43b9d87d614d6350b4339fbe4a06"
PROOF_SHA = "9338decee841f9e58db21859379e9c93ed57f426b999cb887b86cb47acf50c6f"
JS_SHA = "5d44e58ffa8780ddecdde54a2b0b9adce9bdb5f41b0e55cd1a1e986184516cc5"
JS_MANIFEST_SHA = "07d634d92a3fd8a8ff4b77e9be20ff48512bebc90beaa5a6d3cb5ca25b020f7e"
ALL_FILES_SHA = "b4e03c0deb0b8b2bccb1d15d37b6a9481303f7f7d39214fb5e43b9f0b93a9b6b"
OBSERVED_AT = "2026-12-28T10:37:19.556Z"
FILES = [
    {"path":"canonical-protected.js","hash":JS_SHA,"bytes":5601537},
    {"path":"canonical-protected.js.map","hash":"71327f3456feef44a7389f166d38b17481a62562ab7684d68cd859eb8a26014a","bytes":9539986},
    {"path":"README.md","hash":"b5902731ecf60fb198f1b3e4800391aa5a456dca70e8f0f5cab092978626b1a1","bytes":129},
]
def require(condition, reason):
    if not condition:
        raise ValueError("RECOVERY ATTESTATION STOP: " + reason)

def digest(data):
    return hashlib.sha256(data).hexdigest()

def compact(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":")).encode("utf-8")

def read_json(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))

def at_time(s):
    require(isinstance(s, str) and re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z", s), "invalid timestamp")
    return dt.datetime.fromisoformat(s.replace("Z", "+00:00"))

def utc_iso(t):
    return t.isoformat(timespec="milliseconds").replace("+00:00", "Z")

def zip_evidence(path):
    path = Path(path)
    require(path.is_file() and not path.is_symlink() and path.stat().st_size == 2899130, "wrong archive size/type")
    require(digest(path.read_bytes()) == ZIP_SHA, "wrong archive SHA256")
    with zipfile.ZipFile(path) as z:
        expected = {"current-evidence.json":2147, **{"current-candidate/"+f["path"]:f["bytes"] for f in FILES}}
        entries = z.infolist()
        require(len(entries)==len(expected) and {e.filename:e.file_size for e in entries}==expected, "unexpected ZIP inventory")
        # No extraction and no execution of the untrusted candidate.
        for f in FILES:
            require(digest(z.read("current-candidate/"+f["path"]))==f["hash"], "candidate file hash mismatch")
        manifest=json.loads(z.read("current-evidence.json"))
    require(digest(compact(manifest))==MANIFEST_SHA and manifest.get("candidateFiles")==FILES, "manifest not bound to prior report")
    require(digest(compact(FILES))==ALL_FILES_SHA and digest(compact([{"path":FILES[0]["path"],"hash":FILES[0]["hash"]}]))==JS_MANIFEST_SHA, "aggregate digest mismatch")
    result=manifest["result"]
    require(result["candidateSourceSha"]==HEAD and result["candidateJsSha256"]==JS_MANIFEST_SHA and result["candidateAllFilesSha256"]==ALL_FILES_SHA and result["candidateSigned"] is False, "foreign manifest")
    return manifest

def marker(log, prefix):
    matches=[line for line in log.splitlines() if prefix+"{" in line]
    require(len(matches)==1, "missing or ambiguous CI marker")
    line=matches[0]
    return json.loads(line.split(prefix,1)[1]), at_time(line.split(" ",1)[0])

def successful_step(job, name, conclusion="success"):
    steps=[s for s in job.get("steps",[]) if s.get("name")==name]
    require(len(steps)==1 and steps[0].get("status")=="completed" and steps[0].get("conclusion")==conclusion, "wrong step outcome: "+name)
    return at_time(steps[0]["started_at"]), at_time(steps[0]["completed_at"])

def original_evidence(pr, run, jobs, artifacts, log):
    require(pr.get("number")==1063 and pr.get("draft") is True and pr.get("state")=="open" and pr["head"]["sha"]==HEAD, "AP24 draft changed")
    require(run.get("id")==RUN and run.get("head_sha")==HEAD and run.get("event")=="pull_request" and run.get("path")==".github/workflows/ci.yml" and run.get("run_attempt")==1 and run.get("status")=="completed" and run.get("conclusion")=="failure", "foreign CI run")
    found=[j for j in jobs["jobs"] if j.get("id")==JOB]
    require(len(found)==1, "missing original job")
    job=found[0]
    require(job.get("run_id")==RUN and job.get("head_sha")==HEAD and job.get("name")=="Identity PostgreSQL E2E" and job.get("status")=="completed" and job.get("conclusion")=="failure", "foreign original job")
    successful_step(job,"Verify K2 quarantine restore structure and V28 on disposable PostgreSQL 18")
    http=successful_step(job,"Verify exact AP24 compiled canonical HTTP matrix on disposable PostgreSQL")
    retained=successful_step(job,"Retain tested AP24 offline recovery candidate")
    final=successful_step(job,"Report software verification and enforce separate transition admission","failure")
    found=[a for a in artifacts["artifacts"] if a.get("id")==ARTIFACT]
    require(len(found)==1 and found[0].get("name")==ART_NAME and found[0].get("expired") is False and found[0].get("digest")=="sha256:"+ZIP_SHA and found[0].get("size_in_bytes")==2899130, "foreign or expired artifact")
    matrix,mt=marker(log,"AP24 COMPILED HTTP MATRIX ")
    report,rt=marker(log,"ULC_TRANSITION_CI_REPORT_V1 ")
    require(http[0]<=mt<=http[1]+dt.timedelta(seconds=1) and final[0]<=rt<=final[1]+dt.timedelta(seconds=1) and mt<=retained[1]+dt.timedelta(seconds=1) and utc_iso(rt)==OBSERVED_AT, "marker timing mismatch")
    require(digest(compact(matrix))==MATRIX_SHA and digest(compact({"matrix":matrix,"report":report}))==PROOF_SHA, "CI proof digest mismatch")
    c=report["compatibility"]
    require(report["sourceSha"]==HEAD and report["software"]==report["infrastructure"]==report["compiled"]=="PASS" and report["releaseAdmission"]=="BLOCKED" and c["planSha256"]==PLAN_SHA and c["manifestSha256"]==MANIFEST_SHA and c["matrixSha256"]==MATRIX_SHA and matrix["candidateJsSha256"]==JS_SHA and all(c[k] is True for k in ("candidatePreCompatible","candidatePostCompatible","candidateRestoredPostCompatible")) and matrix["candidateSigned"] is False and matrix["currentProviderReceiptVerified"] is False, "unsupported recovery result")
    require(all(report[k] is False for k in ("allowsRelease","allowsMigration","allowsRestorePromotion")), "operational overclaim")

def binding():
    return {"formatVersion":1,"kind":"ulc-github-recovery-verification-v1","repository":REPO,
        "sourceSha":HEAD,"planSha256":PLAN_SHA,"runId":RUN,"jobId":JOB,"artifactId":ARTIFACT,
        "zipSha256":ZIP_SHA,"proofSha256":PROOF_SHA,"matrixSha256":MATRIX_SHA,
        "candidateJsSha256":JS_SHA,"manifestSha256":MANIFEST_SHA,"allFilesSha256":ALL_FILES_SHA,
        "observedAt":OBSERVED_AT,"candidatePreCompatible":True,"candidatePostCompatible":True,
        "candidateRestoredPostCompatible":True,"originalBuildProvenance":False,
        "providerReceiptVerified":False,"allowsRelease":False,"allowsMigration":False,"allowsRestorePromotion":False,
        "allowsLegacyRollback":False}

def predicate(now):
    require(now>=at_time(OBSERVED_AT), "invalid signer clock")
    return {**binding(),"issuedAt":utc_iso(now),"expiresAt":utc_iso(now+dt.timedelta(days=30))}

def verified_claim(result, now):
    # ONLY consume output from the successful gh verify subprocess below.
    require(isinstance(result,list) and len(result)==1, "missing or ambiguous verified attestation")
    statement=result[0]["verificationResult"]["statement"]
    require(statement["predicateType"]==PREDICATE_TYPE and len(statement["subject"])==1 and statement["subject"][0]["digest"]=={"sha256":ZIP_SHA}, "foreign predicate or subject")
    p=statement["predicate"]
    require(set(p)==set(binding())|{"issuedAt","expiresAt"} and compact({k:p[k] for k in binding()})==compact(binding()), "foreign or expanded recovery claim")
    issue,expires=at_time(p["issuedAt"]),at_time(p["expiresAt"])
    require(at_time(OBSERVED_AT)<=issue<=now<expires and expires-issue<=dt.timedelta(days=30), "expired or invalid recovery claim")
    return {"status":"verified-offline-build","sourceSha":HEAD,"artifactId":ARTIFACT,
        "expiresAt":p["expiresAt"],"providerReceiptVerified":False,"allowsRelease":False,
        "allowsMigration":False,"allowsRestorePromotion":False,"allowsLegacyRollback":False}

def verify(path, bundle, trusted_main_sha, now):
    require(re.fullmatch(r"[a-f0-9]{40}",trusted_main_sha), "missing independently reviewed main commit")
    zip_evidence(path)
    cmd=["gh","attestation","verify",str(path),"--bundle",str(bundle),"--repo",REPO,
         # gh marks cert-identity and signer-workflow mutually exclusive.
         # The exact SAN below binds workflow path AND main ref.
         "--predicate-type",PREDICATE_TYPE,
         "--source-ref","refs/heads/main","--source-digest",trusted_main_sha,
         "--signer-digest",trusted_main_sha,
         "--cert-identity","https://github.com/"+REPO+"/"+WORKFLOW+"@refs/heads/main",
         "--deny-self-hosted-runners","--format","json"]
    result=subprocess.run(cmd,check=True,capture_output=True,text=True,timeout=90)
    require(len(result.stdout)<=16*1024*1024,"oversized verification result")
    return verified_claim(json.loads(result.stdout),now)

def main():
    parser=argparse.ArgumentParser()
    sub=parser.add_subparsers(dest="command",required=True)
    p=sub.add_parser("prepare")
    p.add_argument("--directory",type=Path,required=True)
    v=sub.add_parser("verify")
    v.add_argument("--zip",type=Path,required=True);v.add_argument("--bundle",type=Path,required=True)
    v.add_argument("--trusted-main-sha",required=True)
    a=parser.parse_args()
    now=dt.datetime.now(dt.timezone.utc)
    if a.command=="prepare":
        d=a.directory
        zip_evidence(d/"recovery.zip")
        log=d/"job.log"
        require(log.stat().st_size<=32*1024*1024,"oversized original log")
        original_evidence(*(read_json(d/f"{n}.json") for n in ("pr","run","jobs","artifacts")),log.read_text(encoding="utf-8"))
        with (d/"predicate.json").open("x",encoding="utf-8") as f: json.dump(predicate(now),f,separators=(",",":"))
        print("Exact original artifact and CI proof verified; no deployment or release authority.")
    else:
        print(json.dumps(verify(a.zip,a.bundle,a.trusted_main_sha,now),separators=(",",":")))
if __name__=="__main__":
    main()
