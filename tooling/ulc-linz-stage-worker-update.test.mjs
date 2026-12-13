import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {
  B31_WORKFLOW,B31_STAGE,B31_PRODUCTION,
  assertB31Session,
} from "./ulc-linz-b31-stage-contract.mjs";

const runner="tooling/ulc-linz-stage-worker-update.mjs";
const workflow=".github/workflows/"+B31_WORKFLOW;
test("B31 retains exactly ONE protected Stage-only manual operator",async()=>{
  const yaml=await readFile(workflow,"utf8");
  assert.match(yaml,/name: ULC Linz – Testversion aktualisieren/);
  assert.match(yaml,/on:\n  workflow_dispatch:/);
  assert.match(yaml,/environment: generated-preview-ulc-linz/);
  assert.match(yaml,/group: m6-ulc-production-runtime-config/);
  assert.match(yaml,/cancel-in-progress: false/);
  assert.equal((yaml.match(/^  stage-only:/gm)||[]).length,1);
  assert.doesNotMatch(yaml,/^\s{2}(production-worker-only|push|pull_request):/m);
  assert.doesNotMatch(yaml,/ULC_LINZ_PRODUCTION_DATABASE_URL|NEON_API_KEY/);
  assert.doesNotMatch(yaml,/CLOUDFLARE_API_WRITE_TOKEN/);
  assert.match(yaml,/B31_ACTION: \$\{\{ inputs.action \}\}/);
  assert.match(yaml,/B31_EXPECTED_MAIN_SHA: \$\{\{ inputs.expected_main_sha \}\}/);
  assert.match(yaml,/B31_EXPECTED_STAGE_VERSION: \$\{\{ inputs.expected_stage_version \}\}/);
  assert.match(yaml,/B31_GO: \$\{\{ inputs.approval \}\}/);
  assert.match(yaml,/B31_TARGET_EVIDENCE_ID: \$\{\{ inputs.target_evidence_id \}\}/);
  assert.match(yaml,/ULC-B31-STAGE-RELEASE/);
  assert.match(yaml,/\bnode tooling\/ulc-linz-stage-worker-update\.mjs preflight/);
  assert.match(yaml,/\bnode tooling\/ulc-linz-stage-worker-update\.mjs record/);
  assert.doesNotMatch(yaml,/ulc-linz-p05-stage-candidate\.mjs/);
});
test("B31 runner uses current canonical source and separate version upload",async()=>{
  const code=await readFile(runner,"utf8");
  assert.match(code,/renderK04CanonicalWorkerConfigs/);
  assert.match(code,/\.\/worker\/canonical-protected\.ts/);
  assert.match(code,/verifyGreenMainCI/);
  assert.match(code,/readLatestStageEvidence|latestStageEvidence/);
  assert.match(code,/assertB31RollbackTarget/);
  assert.match(code,/SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY/);
  assert.match(code,/70&&row\.v3_column===1/);
  assert.match(code,/assertB31ImmutableLive/);
  assert.match(code,/previewDatabase\(\)/);
  assert.match(code,/versions","upload"/);
  assert.match(code,/versions","deploy"/);
  assert.match(code,/version\+"@100%"/);
  assert.match(code,/parseUpload/);
  assert.match(code,/assertB31CandidateBindings/);
  assert.match(code,/stageSmoke/);
  assert.match(code,/assertB31WorkerRoutes/);
  assert.match(code,/makeB31Receipt/);
  assert.match(code,/B31_EVIDENCE/);
  assert.match(code,/CLOUDFLARE_API_TOKEN/);
  assert.doesNotMatch(code,/assembleP05StageCandidate|cleanupP05StageCandidate/);
  assert.doesNotMatch(code,/\bwrangler","deploy"[^\n]*--name",B31_PRODUCTION/);
  assert.doesNotMatch(code,/ALTER TABLE|DROP TABLE|TRUNCATE TABLE|GRANT DELETE|REVOKE DELETE/);
  assert.doesNotMatch(code,/await github\(.*\/deployments.*body:.*production_environment:true/);
  assert.match(code,/function cleanup|async function cleanup/);
  assert.match(code,/const actions=Object\.freeze\(\{/);
});
test("release/rollback session modes cannot be used from Production or a rerun",()=>{
  const valid={
    GITHUB_EVENT_NAME:"workflow_dispatch",
    GITHUB_REPOSITORY:"martinirrgeher-cloud/appbasis",
    GITHUB_REF:"refs/heads/main",GITHUB_RUN_ATTEMPT:"1",
    GITHUB_RUN_ID:"100000",GITHUB_SHA:"a".repeat(40),
    GITHUB_WORKFLOW_REF:"martinirrgeher-cloud/appbasis/.github/workflows/"+
      B31_WORKFLOW+"@refs/heads/main",
    B31_ACTION:"release",B31_GO:"ULC-B31-STAGE-RELEASE",
    B31_EXPECTED_MAIN_SHA:"a".repeat(40),
    B31_EXPECTED_STAGE_VERSION:"11111111-2222-3333-4444-555555555555",
    B31_TARGET_EVIDENCE_ID:"",
  };
  assert.equal(assertB31Session(valid).mode,"release");
  assert.throws(()=>assertB31Session({...valid,
    GITHUB_REF:"refs/heads/production"}),/STOP/);
  assert.throws(()=>assertB31Session({...valid,
    GITHUB_RUN_ATTEMPT:"2"}),/STOP/);
  assert.throws(()=>assertB31Session({...valid,
    B31_GO:"ULC-PRODUCTION-ONLY-APPROVED"}),/STOP/);
  assert.equal(B31_STAGE,"appbasis-ulc-linz");
  assert.equal(B31_PRODUCTION,"appbasis-ulc-linz-production");
});
