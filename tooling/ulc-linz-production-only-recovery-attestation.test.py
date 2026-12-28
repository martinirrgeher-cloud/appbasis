"""Small deterministic tests; no actual attestation, token, network or build."""
import copy
import datetime as dt
import importlib.util
import pathlib
import unittest
from unittest.mock import patch
import json

spec=importlib.util.spec_from_file_location('recovery',pathlib.Path(__file__).with_name('ulc-linz-production-only-recovery-attestation.py'))
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
NOW=m.at_time("2026-12-28T12:00:00.000Z")

def result():
    return [{"verificationResult":{"statement":{"predicateType":m.PREDICATE_TYPE,"subject":[{"digest":{"sha256":m.ZIP_SHA}}],"predicate":m.predicate(NOW)}}}]

class RecoveryAttestationTest(unittest.TestCase):
    def test_scoped_claim(self):
        r=m.verified_claim(result(),NOW)
        self.assertEqual(r["status"],"verified-offline-build")
        for key in ("providerReceiptVerified","allowsRelease","allowsMigration","allowsRestorePromotion","allowsLegacyRollback"):
            self.assertIs(r[key],False)

    def test_wrong_subject(self):
        r=result();r[0]["verificationResult"]["statement"]["subject"][0]["digest"]={"sha256":"0"*64}
        with self.assertRaisesRegex(ValueError,"foreign predicate or subject"):m.verified_claim(r,NOW)

    def test_wrong_source_and_claim_expansion(self):
        for key,value in (("sourceSha","0"*40),("runId",1),("artifactId",1),("allowsRelease",True),("candidatePostCompatible",1),("invented",True)):
            r=result();r[0]["verificationResult"]["statement"]["predicate"][key]=value
            with self.assertRaisesRegex(ValueError,"foreign or expanded"):m.verified_claim(r,NOW)

    def test_expired_future_ambiguous(self):
        with self.assertRaisesRegex(ValueError,"expired"):m.verified_claim(result(),NOW+dt.timedelta(days=30))
        with self.assertRaisesRegex(ValueError,"expired"):m.verified_claim(result(),NOW-dt.timedelta(seconds=1))
        with self.assertRaisesRegex(ValueError,"ambiguous"):m.verified_claim(result()+result(),NOW)

    def test_cli_must_bind_reviewed_main_and_signer(self):
        with patch.object(m,"zip_evidence"), patch.object(m.subprocess,"run") as run:
            run.return_value.stdout=json.dumps(result())
            self.assertEqual(m.verify("x.zip","bundle.json","a"*40,NOW)["status"],"verified-offline-build")
            cmd=run.call_args.args[0]
            for flag,value in (("--repo",m.REPO),("--source-ref","refs/heads/main"),("--source-digest","a"*40),("--signer-digest","a"*40),("--cert-identity","https://github.com/"+m.REPO+"/"+m.WORKFLOW+"@refs/heads/main"),("--predicate-type",m.PREDICATE_TYPE)):
                self.assertEqual(cmd[cmd.index(flag)+1],value)
            # Cobra rejects combinations of these identity selectors. Bind exactly one.
            selectors=("--cert-identity","--cert-identity-regex","--signer-repo","--signer-workflow")
            self.assertEqual([x for x in selectors if x in cmd],["--cert-identity"])
            self.assertIn("--deny-self-hosted-runners",cmd)
            self.assertTrue(run.call_args.kwargs["check"])
        with self.assertRaisesRegex(ValueError,"reviewed main"):m.verify("x.zip","bundle.json","main",NOW)

    def test_cli_failure_does_not_accept_claim(self):
        with patch.object(m,"zip_evidence"), patch.object(m.subprocess,"run") as run:
            run.side_effect=m.subprocess.CalledProcessError(1,["gh","attestation","verify"])
            with self.assertRaises(m.subprocess.CalledProcessError):m.verify("x.zip","bundle.json","a"*40,NOW)

if __name__=="__main__":unittest.main()
