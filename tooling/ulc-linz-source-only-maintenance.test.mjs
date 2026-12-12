import test from "node:test";
import assert from "node:assert/strict";
import {classifySourceOnly} from "./ulc-linz-source-only-maintenance.mjs";
const baseSha="a".repeat(40),headSha="b".repeat(40);
const check=changes=>classifySourceOnly({changes,baseSha,headSha});
test("docs and tests are only candidates; CI and independent review always required",()=>{
  const r=check([{path:"docs/ulc-linz/NOTES.md",status:"M"},
    {path:"tooling/old-policy.test.mjs",status:"M"},
    {path:"apps/ulc-linz/test/current.test.ts",status:"A"}]);
  assert.equal(r.classification,"SOURCE_ONLY_CANDIDATE");
  assert.equal(r.requiresIndependentReview,true);
  assert.equal(r.requiresFullCIPass,true);
  assert.equal(r.releasesProduction,false);
});
test("deleting a test demands independent coverage proof",()=>{
  const r=check([{path:"tooling/obsolete.test.mjs",status:"D"}]);
  assert.equal(r.classification,"SOURCE_ONLY_CANDIDATE");
  assert.equal(r.requiresTestCoverageProof,true);
  assert.equal(r.testDeletions,1);
});
test("workflow, package, SQL, Worker, runner, policies, private data never get ordinary source-only approval",()=>{
  for(const path of [".github/workflows/ci.yml","package.json",
    "apps/ulc-linz/worker/index.ts","modules/exercise-catalog/src/index.ts",
    "tooling/ulc-linz-production-only-release.mjs","apps/ulc-linz/migrations/0001.sql",
    "docs/ulc-linz/PRIVACY.md","docs/ulc-linz/RETENTION.md",
    "tooling/ulc-linz-k2-backup-plan.test.mjs"]){
    const r=check([{path,status:"M"}]);
    assert.notEqual(r.classification,"SOURCE_ONLY_CANDIDATE",path);
  }
});
test("missing proof, duplicate paths, unsafe traversal, renames, untrusted statuses fail closed",()=>{
  for(const changes of [[],[{path:"docs/a.md",status:"R"}],
    [{path:"docs/../worker.ts",status:"M"}],
    [{path:"docs/a.md",status:"M"},{path:"docs/a.md",status:"M"}],
    [{path:"/docs/a.md",status:"A"}]]){
    assert.equal(check(changes).classification,"BLOCKED");
  }
  assert.equal(classifySourceOnly({changes:[{path:"docs/a.md",status:"M"}],
    baseSha:"bad",headSha}).classification,"BLOCKED");
});
