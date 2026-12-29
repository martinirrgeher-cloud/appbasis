"""Deterministic contract tests, no network, build or credentials."""
import datetime as dt
import importlib.util
import json
import pathlib
import tempfile
import unittest
import zipfile

spec = importlib.util.spec_from_file_location("reusable", pathlib.Path(__file__).with_name(
    "ulc-linz-production-only-recovery-attestation-reusable.py"))
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)
SOURCE = "a"*40
NOW = m.at_time("2026-01-02T00:00:00Z")


class ReusableAttestationTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.directory = pathlib.Path(self.temp.name)
        repo = {"id": 9, "full_name": m.REPO}
        head = {"sha": SOURCE, "ref": "candidate", "repo": repo}
        base = {"ref": "main", "repo": repo}
        self.put("pr", {"number": 7, "id": 8, "state": "open", "head": head, "base": base})
        self.put("run", {"id": 21, "head_sha": SOURCE, "head_branch": "candidate", "event":"pull_request",
                         "path":".github/workflows/ci.yml","status":"completed","conclusion":"success",
                         "repository":repo,"head_repository":repo,"run_attempt":2,
                         "pull_requests":[{"id":8,"number":7,"head":head,"base":base}]})
        steps = [{"name":n,"status":"completed","conclusion":"success",
                  "started_at":"2026-01-01T00:00:00Z","completed_at":"2026-01-01T00:00:00Z"}
                 for n in ("Verify K2 quarantine restore structure and V28 on disposable PostgreSQL 18",
                           "Verify exact AP24 compiled canonical HTTP matrix on disposable PostgreSQL",
                           "Retain tested AP24 offline recovery candidate",
                           "Report software verification and enforce separate transition admission")]
        jobs = [{"id":i,"name":n,"run_id":21,"head_sha":SOURCE,"run_attempt":2,
                 "status":"completed","conclusion":"success","steps":steps}
                for i,n in enumerate(("PR scope","Quality gate","Identity PostgreSQL E2E"),30)]
        self.put("jobs", {"total_count":3,"jobs":jobs})
        self.put("comments",[{"user":{"login":"chatgpt-codex-connector[bot]","type":"Bot"},
            "body":"<!-- codex-review-state:v1 "+json.dumps({"code_review":{"commit_sha":SOURCE,
            "status":"completed","has_any_findings":False,"has_unresolved_findings":False}})+" -->"}])
        files = [{"path":f,"hash":m.digest(f.encode()),"bytes":len(f)} for f in m.FILES]
        manifest = {"candidateFiles":files,"result":{"candidateSourceSha":SOURCE,"schemaVersion":28,
            "scope":"offline-js-reproduction-only","candidateAllFilesSha256":m.digest(m.compact(files)),
            "candidateJsSha256":m.digest(m.compact([{"path":m.FILES[0],"hash":files[0]["hash"]}])),
            "historicalExpectedJsSha256":"b"*64,"historicalRebuiltJsSha256":"b"*64,
            "historicalReceiptJsDigestMatched":True,"providerWrites":0,"databaseWrites":0,
            **dict.fromkeys("candidateSigned currentProviderReceiptVerified allowsRelease allowsMigration allowsLegacyRollback".split(),False)}}
        path = self.directory/"recovery.zip"
        with zipfile.ZipFile(path,"w") as z:
            z.writestr("current-evidence.json",m.compact(manifest))
            for f in m.FILES: z.writestr("current-candidate/"+f,f)
        self.put("artifacts",{"artifacts":[{"id":41,"name":"ap24-tested-recovery-candidate-21-2",
            "expired":False,"workflow_run":{"id":21,"head_sha":SOURCE,"repository_id":9,"head_repository_id":9},
            "digest":"sha256:"+m.digest(path.read_bytes()),"size_in_bytes":path.stat().st_size}]})
        isolated = {**dict.fromkeys("archiveRestore aclMatrix runtimeAclFence protectedAclFence tenantRestoreFence isolatedK2BackupPredicate isolatedK2RestorePredicate".split(),True),
            "preTables":81,"postTables":82,"restoreTables":82,"isolatedRowParityTables":82}
        rows = [{"bundle":b,"schema":s,"session":v,"protectedRead":v,**({"delegation":503} if b=="candidate" else {})}
                for b,s,v in [("historical",81,200),("candidate",81,200),("historical",82,500),
                              ("candidate",82,200),("candidate",81,200),("candidate",82,200)]]
        rows[2]["validSignIn"]=500
        rows[3].update(delegation=200, noncanonicalDelegation=503, validSignIn=200,
                       canonicalDelegation={"initialRevision":0,"revokedRevision":2,"foreignDenied":True})
        rows[-1].update(delegation=200, restored=True, validSignIn=200,
                        canonicalDelegation={"initialRevision":2,"revokedRevision":4,"foreignDenied":True})
        matrix = {"matrix":rows,"candidateSourceSha":SOURCE,"candidateJsSha256":files[0]["hash"],
            "outboundRequests":0,
            **dict.fromkeys("exactHistoricJs exactCandidateJs isolatedPostgres syntheticSignedSession candidate82Compatible".split(),True),
            **dict.fromkeys("old82Compatible canonicalBuildCanaryOnlyOn82 candidateSigned currentProviderReceiptVerified allowsLegacyRollback allowsRelease allowsMigration".split(),False),
            "isolatedRestore":{"archiveSha256":"e"*64,"rowParityTables":82,"sourceDatabaseOid":"1","restoredDatabaseOid":"2",
              "aclParity":{"sha256":"f"*64,"tableCount":82,"tenantFenceVerified":True,"driftDenied":True},
              "ownerReview":{"owners":8,"sourceAndRestoredDiagnosticMatch":True,"humanReviewRequired":True,"fullErasureVerified":False}}}
        report = {"formatVersion":1,"sourceSha":SOURCE,"software":"PASS","infrastructure":"PASS","compiled":"PASS",
            "releaseAdmission":"BLOCKED","allowsRelease":False,"allowsMigration":False,"allowsRestorePromotion":False,
            "compatibility":{"sourceSha":SOURCE,"scope":"isolated-compiled-http","planSha256":"c"*64,
            "manifestSha256":m.digest(m.compact(manifest)),"matrixSha256":m.digest(m.compact(matrix)),
            **dict.fromkeys("historicalPreCompatible candidatePreCompatible candidatePostCompatible candidatePreAfterReversal candidateRestoredPostCompatible restoredAclAndTenantFence restoredOwnerDiagnosticParity".split(),True),
            **dict.fromkeys("historicalPostCompatible fullErasureVerified verifiedRecoveryBuild evidenceAuthenticated allowsRelease".split(),False)}}
        self.log = self.directory/"job.log"
        self.log.write_text("\n".join("2026-01-01T00:00:00Z "+k+" "+m.compact(v).decode() for k,v in
            (("AP24 V28 ISOLATED PG18 EVIDENCE",isolated),("AP24 COMPILED HTTP MATRIX",matrix),
             ("ULC_TRANSITION_CI_REPORT_V1",report))))

    def put(self, name, value):
        (self.directory/(name+".json")).write_text(json.dumps(value))

    def get(self, name):
        return json.loads((self.directory/(name+".json")).read_text())

    def bind(self, source=SOURCE, run=21, artifact=41):
        return m.binding(self.directory,7,source,run,artifact)

    def test_selected_new_ids(self):
        b = self.bind()
        self.assertEqual((b["sourceSha"],b["runId"],b["jobId"],b["artifactId"]),(SOURCE,21,32,41))
        self.assertFalse(b["allowsRelease"])

    def test_matrix_checks_fail_even_with_recomputed_report_digest(self):
        original = self.log.read_text().splitlines()
        for mutate in (
            lambda m: m["matrix"][1].update(delegation=200),
            lambda m: m["matrix"][3].update(delegation=503),
            lambda m: m["matrix"][3].update(noncanonicalDelegation=200),
            lambda m: m["matrix"][3]["canonicalDelegation"].update(foreignDenied=False),
            lambda m: m["matrix"][4].update(delegation=200),
            lambda m: m["matrix"][5].update(delegation=503),
            lambda m: m["matrix"][5]["canonicalDelegation"].update(initialRevision=0,revokedRevision=2),
            lambda m: m["matrix"][5].update(validSignIn=500),
            lambda m: m["matrix"][2].update(validSignIn=200),
            lambda m: m["matrix"][3].update(validSignIn=500),
            lambda m: m["matrix"][2].pop("validSignIn"),
            lambda m: m["matrix"][3].pop("validSignIn"),
            lambda m: m["matrix"][5].pop("validSignIn"),
            lambda m: m["matrix"][1].update(validSignIn=200),
            lambda m: m.update(canonicalBuildCanaryOnlyOn82=True),
            lambda m: m["isolatedRestore"]["ownerReview"].update(owners=7),
            lambda m: m["isolatedRestore"]["aclParity"].pop("sha256"),
            lambda m: m["matrix"][3].update(restored=True),
            lambda m: m["matrix"].pop(),
            lambda m: m.update(outboundRequests=1),
            lambda m: [row.update(delegation=503) for row in m["matrix"] if row["bundle"]=="candidate"],
        ):
            matrix=json.loads(original[1].split("AP24 COMPILED HTTP MATRIX ",1)[1])
            report=json.loads(original[2].split("ULC_TRANSITION_CI_REPORT_V1 ",1)[1])
            mutate(matrix)
            report["compatibility"]["matrixSha256"]=m.digest(m.compact(matrix))
            self.log.write_text("\n".join((original[0],
                original[1].split("{",1)[0]+m.compact(matrix).decode(),
                original[2].split("{",1)[0]+m.compact(report).decode())))
            with self.assertRaisesRegex(ValueError,"compiled HTTP matrix mismatch"):
                self.bind()
        self.log.write_text("\n".join(original))
        self.assertFalse(self.bind()["allowsRelease"])

    def test_foreign_source_run_artifact(self):
        for args in (("9"*40,21,41),(SOURCE,22,41),(SOURCE,21,42)):
            with self.assertRaises(ValueError): self.bind(*args)

    def test_failed_or_wrong_attempt(self):
        for field,value in (("conclusion","failure"),("run_attempt",1)):
            data=self.get("run"); original=data.copy();data[field]=value
            self.put("run",data)
            with self.assertRaises(ValueError): self.bind()
            self.put("run",original)

    def test_untrusted_or_stale_review(self):
        data=self.get("comments")
        data[0]["user"]["type"]="User"
        self.put("comments",data)
        with self.assertRaises(ValueError): self.bind()

    def test_superseded_reviews_use_latest_authenticated_summary(self):
        clean = self.get("comments")[0]
        def summary(source, status="completed", findings=False, unresolved=False):
            return {**clean, "body":"<!-- codex-review-state:v1 "+json.dumps({"code_review":{
                "commit_sha":source,"status":status,"has_any_findings":findings,
                "has_unresolved_findings":unresolved}})+" -->"}
        old = summary("b"*40, findings=True, unresolved=True)
        self.put("comments",[old,clean])
        self.assertEqual(self.bind()["sourceSha"],SOURCE)
        # A newer untrusted comment must not replace the authenticated summary.
        impersonator = {**old,"user":{"login":"chatgpt-codex-connector[bot]","type":"User"}}
        self.put("comments",[old,clean,impersonator])
        self.assertEqual(self.bind()["sourceSha"],SOURCE)
        # Never search backwards for an older PASS when the latest bot state blocks.
        for latest in (old,summary(SOURCE,status="in_progress"),
                       summary(SOURCE,findings=True,unresolved=True),
                       summary(SOURCE,unresolved=True),
                       {**clean,"body":"<!-- codex-review-state:v1 invalid -->"},
                       {**clean,"body":clean["body"]+"\n"+clean["body"]}):
            with self.subTest(latest=latest["body"]):
                self.put("comments",[old,clean,latest])
                with self.assertRaises(ValueError): self.bind()

    def test_expired_or_tampered_archive(self):
        data=self.get("artifacts");data["artifacts"][0]["expired"]=True
        self.put("artifacts",data)
        with self.assertRaises(ValueError): self.bind()
        data["artifacts"][0]["expired"]=False;self.put("artifacts",data)
        with (self.directory/"recovery.zip").open("ab") as f: f.write(b"x")
        with self.assertRaises(ValueError): self.bind()

    def test_duplicate_marker(self):
        self.log.write_text(self.log.read_text()+"\n"+self.log.read_text())
        with self.assertRaises(ValueError): self.bind()

    def test_signature_claim_exact_binding_expiry(self):
        b=self.bind()
        p=m.predicate(b,NOW)
        statement={"predicateType":m.PREDICATE_TYPE,"subject":[{"digest":{"sha256":b["zipSha256"]}}],"predicate":p}
        result=[{"verificationResult":{"statement":statement}}]
        self.assertEqual(m.verified_claim(result,b,NOW)["status"],"verified-offline-build")
        with self.assertRaises(ValueError): m.verified_claim(result,b,NOW+dt.timedelta(days=30))
        p["allowsRelease"]=True
        with self.assertRaises(ValueError): m.verified_claim(result,b,NOW)


if __name__ == "__main__":
    unittest.main()
