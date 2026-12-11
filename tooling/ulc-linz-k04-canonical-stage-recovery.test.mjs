import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {stableStageSmoke} from "./ulc-linz-k04-canonical-stage-release.mjs";
import {
  assertK04StageRecoveryOperatorSession,
  assertK04FailedStageReleaseHistory,
  assertK04FailedStageLiveBindings,
  assertK04OperatorSession,
  K04_FAILED_STAGE_RUN_ID,K04_FAILED_STAGE_MAIN_SHA,
  K04_STAGE_RECOVERY_GO,K04_STAGE_GO,K04_STAGE_URL,
} from "./ulc-linz-k04-canonical-release-adapter.mjs";

const REF="martinirrgeher-cloud/appbasis/.github/workflows/";
const session=()=>({
  GITHUB_EVENT_NAME:"workflow_dispatch",
  GITHUB_REPOSITORY:"martinirrgeher-cloud/appbasis",
  GITHUB_REF:"refs/heads/main",
  GITHUB_RUN_ATTEMPT:"1",
  GITHUB_RUN_ID:"48899900001",
  GITHUB_SHA:"a".repeat(40),
  GITHUB_WORKFLOW_REF:REF+"ulc-linz-k04-canonical-stage-recovery.yml@refs/heads/main",
  CANONICAL_RELEASE_GO:K04_STAGE_RECOVERY_GO,
});
const work=()=>({
  id:K04_FAILED_STAGE_RUN_ID,
  workflow_id:450367283,
  path:".github/workflows/ulc-linz-k04-canonical-stage-release.yml",
  event:"workflow_dispatch",
  head_sha:K04_FAILED_STAGE_MAIN_SHA,
  status:"completed",conclusion:"failure",run_attempt:1,
});
const statuses=()=>({
  name:"canonical-stage-only",conclusion:"failure",
  steps:[
    {name:"READ-ONLY exact main CI, signed P05/T54, Cloudflare, Neon70-v3, Hyperdrive and 401/403 preflight",conclusion:"success"},
    {name:"Build SAME canonical JS for Stage and Production with approved live bindings (DRY RUN ONLY)",conclusion:"success"},
    {name:"Deploy exact canonical Stage Worker ONLY; verify unchanged Production and protected API",conclusion:"success"},
    {name:"Record verified STAGE-only K04 canonical success; no Production ledger update",conclusion:"failure"},
    {name:"Cleanup only K04-owned generated config files",conclusion:"success"},
  ],
});
const origVersion="11111111-1111-4111-8111-111111111111";
const failedVersion="33333333-3333-4333-8333-333333333333";
const signed=[
  {name:"APPBASIS_BASE_URL",type:"plain_text",id:null,text:K04_STAGE_URL},
  {name:"APPBASIS_BUILD_SHA",type:"plain_text",id:null,text:"b".repeat(40)},
  {name:"APPBASIS_GENERATED_APP_ID",type:"plain_text",id:null,text:"ulc-linz"},
  {name:"APPBASIS_REGISTRATION_CALENDAR_V17",type:"plain_text",id:null,text:"t19-stage-protected"},
  {name:"APPBASIS_RUNTIME_ENVIRONMENT",type:"plain_text",id:null,text:"generated-preview-ulc-linz"},
  {name:"APPBASIS_ULC_PILOT_TRAINING_WRITE_GUARD",type:"plain_text",id:null,text:"disabled"},
  {name:"BETTER_AUTH_SECRET",type:"secret_text",id:null,text:null},
  {name:"HYPERDRIVE",type:"hyperdrive",id:"a-app-stage",text:null},
  {name:"SECURITY_LOG_HYPERDRIVE",type:"hyperdrive",id:"b-audit-stage",text:null},
];
const failed=signed.map(b=>b.name==="APPBASIS_BUILD_SHA"?{
  ...b,text:K04_FAILED_STAGE_MAIN_SHA,
}:b);

test("K04 Recovery is independent of original one-time Stage/Production GO",()=>{
  assert.equal(assertK04StageRecoveryOperatorSession(session()),true);
  assert.throws(()=>assertK04OperatorSession(session(),"stage"),/STOP/);
  for(const patch of [
    {CANONICAL_RELEASE_GO:K04_STAGE_GO},
    {GITHUB_RUN_ATTEMPT:"2"},
    {GITHUB_REF:"refs/heads/preview"},
    {GITHUB_EVENT_NAME:"push"},
    {GITHUB_EVENT_NAME:"pull_request"},
    {GITHUB_RUN_ID:"0"},
    {GITHUB_SHA:"not-a-sha"},
    {GITHUB_WORKFLOW_REF:REF+"ulc-linz-k04-canonical-stage-release.yml@refs/heads/main"},
  ])assert.throws(()=>assertK04StageRecoveryOperatorSession({...session(),...patch}),/STOP/);
});

test("K04 Recovery requires exact failed first run, deploy success then record failure",()=>{
  assert.equal(assertK04FailedStageReleaseHistory({
    run:work(),jobs:[statuses()],
  }),true);
  for(const patch of [
    {id:K04_FAILED_STAGE_RUN_ID-1},{workflow_id:999},
    {head_sha:"c".repeat(40)},{run_attempt:2},
    {conclusion:"success"},{event:"push"},
    {path:".github/workflows/other.yml"},
  ])assert.throws(()=>assertK04FailedStageReleaseHistory({
    run:{...work(),...patch},jobs:[statuses()],
  }),/STOP/);
  for(const [name,conclusion] of [
    ["Deploy exact canonical Stage Worker ONLY; verify unchanged Production and protected API","failure"],
    ["Record verified STAGE-only K04 canonical success; no Production ledger update","success"],
  ]){
    const altered=statuses();
    altered.steps=altered.steps.map(step=>step.name===name?{...step,conclusion}:step);
    assert.throws(()=>assertK04FailedStageReleaseHistory({
      run:work(),jobs:[altered],
    }),/STOP/);
  }
  assert.throws(()=>assertK04FailedStageReleaseHistory({run:work(),jobs:[]}),/STOP/);
});

test("K04 recovery only sees original P05 + exact failed Stage SHA and no other binding mutation",()=>{
  assert.equal(assertK04FailedStageLiveBindings({
    originalVersion:origVersion,currentVersion:failedVersion,
    originalBindings:signed,currentBindings:failed,
  }),true);
  for(const patch of [
    {originalVersion:failedVersion},
    {currentVersion:origVersion},
    {currentBindings:failed.map(x=>x.name==="APPBASIS_BUILD_SHA"?{...x,text:"a".repeat(40)}:x)},
    {currentBindings:failed.map(x=>x.name==="HYPERDRIVE"?{...x,id:"changed-app-origin"}:x)},
    {currentBindings:failed.map(x=>x.name==="APPBASIS_BASE_URL"?{...x,text:"https://other.invalid"}:x)},
    {currentBindings:failed.map(x=>x.name==="BETTER_AUTH_SECRET"?{...x,type:"plain_text"}:x)},
    {currentBindings:failed.slice(1)},
  ])assert.throws(()=>assertK04FailedStageLiveBindings({
    originalVersion:origVersion,currentVersion:failedVersion,
    originalBindings:signed,currentBindings:failed,...patch,
  }),/STOP/);
});

test("separate recovery workflow is manual, STAGE-only, no SQL/prod write, no replay",async()=>{
  const workflow=await readFile(new URL("../.github/workflows/ulc-linz-k04-canonical-stage-recovery.yml",import.meta.url),"utf8");
  const runner=await readFile(new URL("./ulc-linz-k04-canonical-stage-release.mjs",import.meta.url),"utf8");
  assert.match(workflow,/^on:\n  workflow_dispatch:/m);
  assert.doesNotMatch(workflow,/^  (?:push|pull_request|schedule):/m);
  assert.match(workflow,/environment: generated-preview-ulc-linz/);
  assert.match(workflow,/group: m6-ulc-production-runtime-config/);
  assert.match(workflow,/GITHUB_RUN_ATTEMPT" = "1"/);
  assert.match(workflow,/ULC-K04-CANONICAL-STAGE-RECOVERY-ONLY/);
  assert.match(workflow,/ulc-linz-k04-canonical-stage-recovery\.yml@refs\/heads\/main/);
  for(const prohibited of [
    /secrets\.ULC_LINZ_PRODUCTION_DATABASE_URL/,
    /secrets\.ULC_LINZ_PRODUCTION_MIGRATION_DATABASE_URL/,
    /CLOUDFLARE_API_WRITE_TOKEN/,
    /--name\s+appbasis-ulc-linz-production/,
  ])assert.doesNotMatch(workflow,prohibited);
  assert.match(runner,/async function verifyFailedStageRunHistory\(\)/);
  assert.match(runner,/assertK04FailedStageReleaseHistory\(\{run,jobs:response\.jobs\}\)/);
  assert.match(runner,/assertK04FailedStageLiveBindings\(/);
  assert.match(runner,/async function knownBrokenStageHttp\(\)/);
  assert.match(runner,/health\.status===200&&failed\.status===500/);
  assert.match(runner,/if\(isRecovery\(\)\)\{/);
  assert.match(runner,/await originFence\(s\)/);
  assert.match(runner,/await stableStageSmoke\(env\("GITHUB_SHA"\)\)/);
  assert.match(runner,/\/api\/health\/canonical-build/);
  assert.match(runner,/marker\.gitSha===expectedSha/);
  assert.match(runner,/live edge did not serve exact reviewed canonical source/);
  assert.match(runner,/recoveryOfFailedRunId:s\.recoveredFailedRunId/);
  assert.doesNotMatch(runner,/GRANT DELETE ON|REVOKE DELETE ON|ALTER ROLE|psql\s/);
});

test("K04 never signs a lone green Stage smoke; requires 4 consecutive healthy versions",async()=>{
  const ready={version:failedVersion,bindings:failed};
  const calls=[];
  const pause=async()=>{};
  const intermittent=async()=>{
    calls.push(calls.length);
    if(calls.length===1)return ready;
    if(calls.length===2)throw new Error("propagation: INTERNAL_ERROR");
    return ready;
  };
  assert.deepEqual(await stableStageSmoke("a".repeat(40),
    {probe:intermittent,pause}),ready);
  assert.equal(calls.length,6,"one success + one error + four fresh PASS");
  let bad=0;
  await assert.rejects(stableStageSmoke("a".repeat(40),{
    probe:async()=>{bad++;return bad%3===0?ready:Promise.reject(Error("HTTP500"));},
    pause,
  }),/STOP/,"isolated green response cannot be signed");
  assert.equal(bad,20);
  await assert.rejects(stableStageSmoke("not-a-sha",{
    probe:async()=>ready,pause,
  }),/STOP/);
});
