import {VL06_BASE,VL06_MODE,VL06_PATHS} from "./ulc-linz-production-only-vl06.mjs";
import test from "node:test";
import {
  RETIREMENT_LIVE_BASE,RETIREMENT_APPROVED_COMMITS,RETIREMENT_FINAL_PATHS,
  RETIREMENT_CANCELLED_CI,RETIREMENT_P1_RECOVERY,
  verifyPinnedCancelledCI,
  isExactRetirementPrefix,verifyReviewedRetirementBridge,
} from "./ulc-linz-v2-reviewed-retirement-bridge.mjs";
import assert from "node:assert/strict";
import {existsSync,readFileSync,mkdtempSync,mkdirSync,rmSync,renameSync,writeFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {readChangedPaths,verifyReviewedSourceTree,verifyInertDocumentationTree,verifyAp57SourceTree,verifyAp132ReviewBase,readAp20ReviewEvidence,resolveAp20ReviewEvidence,selectAutomaticReviewRoute,selectAutomaticPredecessorReview,selectAutomaticIndependentPredecessorReview,readExactAp20BlobText,readExternalReviewEvidence,readExactMergeMessage} from "./ulc-linz-production-only-release.mjs";
// The retained T10 lifecycle suite is a CURRENT negative auth/cleanup
// security contract; it is not part of retired B14–B25 source admission.
import "./ulc-linz-scoped-production-lifecycle.test.mjs";
// Mandatory in the protected Production preflight: run all F11 positive/negative gates.
import "./ulc-linz-f11-reviewed-cumulative-bridge.test.mjs";
import "./ulc-linz-production-only-vl05.test.mjs";
import "./ulc-linz-production-only-f3.test.mjs";
import "./ulc-linz-production-only-additive.test.mjs";
import "./ulc-linz-production-only-maintenance.test.mjs";
import "./ulc-linz-production-only-ap20.test.mjs";
import "./ulc-linz-release-v2-admission-review-format.test.mjs";
import "./ulc-linz-production-only-ap12.test.mjs";
import {F3_BASE,F3_MAIN,F3_HEAD,F3_MODE,F3_PREDECESSOR_PATHS,F3_RECOVERY_PATHS,F3_CUMULATIVE_PATHS} from "./ulc-linz-production-only-f3.mjs";
import {
  admitV2Release,verifyV2PRGates,verifyV2MaintenancePrefix,verifyV2SourceChainReview,verifyOwnerConfirmedReview,externalReviewPin,
  requiresIndependentReview,
  isInertDocumentationChanges,verifyInertDocumentationReview,
  V3_COORDINATED_MODE,V3_COORDINATED_PREFIX,V3_COORDINATED_FINAL,
  AP57_MODE,AP57_BASELINE,AP57_PREFIX,AP57_FINAL,
} from "./ulc-linz-release-v2-admission.mjs";

const SHA="b".repeat(40),HEAD="d".repeat(40),PREVIOUS="a".repeat(40);
const VERSION="11111111-2222-4333-8444-555555555555";
const baseline={sourceSha:"8b93b54a28a746dec07ba7b408f9a4355da3d146",
  productionVersion:VERSION,deploymentReceiptId:8500628294,
  runId:49014600557,environment:"ulc-linz-production-only-evidence"};
const pr={number:912,merged:true,merged_at:"2026-12-12T20:00:00Z",
  merge_commit_sha:SHA,base:{ref:"main"},head:{sha:HEAD},
  user:{login:"martinirrgeher-cloud"}};
const compare={status:"ahead",total_commits:1,commits:[{sha:SHA}]};
const reviews=[];
const summary=commit=>({
  user:{login:"chatgpt-codex-connector[bot]"},
  body:"<!-- codex-review-state:v1 "+
    JSON.stringify({code_review:{commit_sha:commit,status:"completed",
      has_any_findings:false,has_unresolved_findings:false}})+" -->",
});
const issueComments=[summary(HEAD)];
const safeChanges=[{path:"apps/ulc-linz/worker/u12-ui.ts",status:"M"},
  {path:"apps/ulc-linz/test/kindertraining-service.test.ts",status:"M"}];
const good={baseline,mainSha:SHA,pr,compare,changes:safeChanges,
  reviews,comments:[],issueComments,mainCiPassed:true};
const fail=x=>assert.throws(()=>admitV2Release(x),/ULC RELEASE V2 STOP/);

// B34: historical B26–B31 one-off PR/SHA/path allowlists are retired.
// Preserve generic test-only maintenance and immutable signed-receipt checks.
const maintenancePr=(number,commit,head)=>({
  number,merged:true,merged_at:"2026-12-13T10:57:50Z",
  merge_commit_sha:commit,base:{ref:"main"},
  head:{sha:head,repo:{full_name:"martinirrgeher-cloud/appbasis",
    owner:{login:"martinirrgeher-cloud"}}},
  user:{login:"martinirrgeher-cloud"},
});
const GENERIC_SIGNED="8b93b54a28a746dec07ba7b408f9a4355da3d146";
const genericPr=maintenancePr(1100,PREVIOUS,HEAD);
const genericSegment={pr:genericPr,previousSha:GENERIC_SIGNED,
  changes:[{status:"M",path:"apps/ulc-linz/test/kids-calendar.test.ts"}],
  verifiedPRGates:true,verifiedReview:true,verifiedMainCI:true};
const genericMain="c".repeat(40);
const genericCompare={status:"ahead",total_commits:2,
  commits:[{sha:PREVIOUS},{sha:genericMain}]};
const genericApp=[{status:"M",path:"apps/ulc-linz/worker/u12-ui.ts"}];
const genericGood={baseline:{...baseline,sourceSha:GENERIC_SIGNED},
  mainSha:genericMain,compare:genericCompare,segments:[genericSegment],
  finalChanges:genericApp,finalPr:maintenancePr(1101,genericMain,HEAD),
  reviewedAppSafePath:path=>path.startsWith("apps/ulc-linz/")&&
    !path.includes("authorization")};
const genericFail=change=>assert.throws(
  ()=>verifyV2MaintenancePrefix({...genericGood,...change}),/ULC RELEASE V2 STOP/);
test("future test-only maintenance then safe app release is reusable and bounded",()=>{
  const result=verifyV2MaintenancePrefix(genericGood);
  assert.equal(result.sourceMode,"reviewed-source-only-maintenance-then-app");
  assert.equal(result.seed,false);
  genericFail({segments:[{...genericSegment,changes:[{status:"M",path:".github/workflows/ci.yml"}]}]});
  genericFail({segments:[{...genericSegment,changes:[{status:"D",path:"apps/ulc-linz/test/kids-calendar.test.ts"}]}]});
  // Historical one-off operators remain forbidden even if PRs and CI were green.
  genericFail({segments:[{...genericSegment,pr:{...genericPr,number:937},
    changes:[{status:"D",path:".github/workflows/ulc-linz-k04-canonical-stage-release.yml"}]}]});
  genericFail({segments:[{...genericSegment,pr:{...genericPr,number:930},
    changes:[{status:"M",path:".github/workflows/ulc-linz-permanent-release-source-policy.yml"}]}]});
  genericFail({segments:[{...genericSegment,changes:[{status:"M",path:"apps/ulc-linz/worker/u12-ui.ts"}]}]});
  genericFail({segments:[{...genericSegment,changes:[{status:"M",path:"apps/ulc-linz/test/authorization.test.ts"}]}],
    reviewedAppSafePath:p=>p!=="apps/ulc-linz/test/authorization.test.ts"});
  genericFail({finalChanges:[{status:"M",path:"apps/ulc-linz/worker/authorization.ts"}],
    reviewedAppSafePath:p=>p!=="apps/ulc-linz/worker/authorization.ts"});
  genericFail({finalChanges:[{status:"M",path:"docs/ulc-linz/overview.md"}]});
  genericFail({segments:[{...genericSegment,verifiedReview:false}]});
  genericFail({segments:[{...genericSegment,verifiedMainCI:false}]});
  genericFail({segments:[{...genericSegment,verifiedPRGates:false}]});
  genericFail({compare:{...genericCompare,total_commits:6}});
  genericFail({finalPr:{...genericGood.finalPr,merged:false}});
});
test("maintenance cannot be fabricated from a single app commit or unknown squashes",()=>{
  genericFail({compare:{...genericCompare,total_commits:1}});
  genericFail({compare:{...genericCompare,commits:[{sha:"d".repeat(40)},{sha:genericMain}]}});
  genericFail({segments:[]});
  genericFail({segments:[{...genericSegment,pr:{...genericPr,user:{login:"untrusted"}}}]});
  genericFail({segments:[{...genericSegment,pr:{...genericPr,merged_at:null}}]});
  genericFail({segments:[{...genericSegment,pr:{...genericPr,base:{ref:"stage"}}}]});
});

test("B35: retired B14–B25 old-live-source replay cannot authorize protected files",()=>{
  for(const old of [
    "c30ffade8835b1406abddc499a5c17aa908b9cc2", // B15 V2 bootstrap
    "80b26750d4aaf0eba0eeb6f9edff28f4129b8a37", // B14.2
    "e323f86a276e83315c9121f21a00b2e4b5635b47", // B16/B18
    "d4fd6e478e92878cd8133148a112390249373c68", // ANW-03
  ]){
    const base={...good,baseline:{...baseline,sourceSha:old}};
    // The historical exception must no longer authorize any protected
    // workflow, release-policy, auth or deleted source from a single PR.
    fail({...base,pr:{...pr,number:915},changes:[
      {path:".github/workflows/ulc-linz-k04-canonical-production-release.yml",status:"D"},
    ]});
    fail({...base,changes:[{path:"tooling/ulc-linz-release-v2-admission.mjs",status:"M"}]});
    fail({...base,changes:[{path:"apps/ulc-linz/worker/index.ts",status:"M"}]});
    fail({...base,changes:[{path:"apps/ulc-linz/worker/authorization.ts",status:"M"}]});
    // Two squashes with no independently verified safe maintenance cannot
    // silently reuse the superseded B14–B25 source bridge.
    fail({...base,compare:{status:"ahead",total_commits:2,
      commits:[{sha:PREVIOUS},{sha:SHA}]}});
  }
});

test("B35: historical release evidence inputs cannot bypass the signed-source single-squash fence",()=>{
  const past={mode:"anw03-post-cleanup-policy-bridge",segments:[],
    finalChanges:[{path:"tooling/ulc-linz-release-v2-admission.mjs",status:"M"}]};
  fail({...good,sourceChainEvidence:past,
    compare:{status:"ahead",total_commits:3,commits:[
      {sha:"c".repeat(40)},{sha:"e".repeat(40)},{sha:SHA}]}});
  fail({...good,b142Evidence:{originalCiVerified:true},
    compare:{status:"ahead",total_commits:2,commits:[
      {sha:"29e42cca154d4ebf15be72258e46d67ed8cd9947"},{sha:SHA}]}});
  fail({...good,maintenanceEvidence:undefined,
    changes:[{path:".github/workflows/ci.yml",status:"M"}]});
});

test("no direct pushes, extra commits, wrong source PR or stale main CI",()=>{
  fail({...good,compare:{...compare,total_commits:2}});
  fail({...good,compare:{...compare,commits:[{sha:PREVIOUS}]}});
  fail({...good,compare:{...compare,status:"diverged"}});
  fail({...good,pr:{...pr,merged:false}});
  fail({...good,pr:{...pr,merge_commit_sha:PREVIOUS}});
  fail({...good,pr:{...pr,base:{ref:"staging"}}});
  fail({...good,pr:{...pr,user:{login:"untrusted"}}});
  fail({...good,mainCiPassed:false});
  fail({...good,baseline:{...baseline,productionVersion:"invalid"}});
  fail({...good,baseline:{...baseline,environment:"stage"}});
  fail({...good,baseline:{...baseline,sourceSha:SHA}});
});
test("exact-head bot state or independent approval required, no inline findings",()=>{
  fail({...good,issueComments:[]});
  fail({...good,issueComments:[summary(PREVIOUS)]});
  fail({...good,issueComments:[{...summary(HEAD),
    user:{login:"martinirrgeher-cloud"}}]});
  fail({...good,issueComments:[{...summary(HEAD),
    body:"unverified bot text"}]});
  fail({...good,issueComments:[{...summary(HEAD),
    body:summary(HEAD).body.replace('"has_any_findings":false',
      '"has_any_findings":true')}]});
  fail({...good,issueComments:[{...summary(HEAD),
    body:summary(HEAD).body.replace('"has_unresolved_findings":false',
      '"has_unresolved_findings":true')}]});
  fail({...good,reviews:[{state:"CHANGES_REQUESTED",commit_id:HEAD,
    user:{login:"reviewer"}}]});
  fail({...good,comments:[{id:1,original_commit_id:HEAD,commit_id:HEAD,
    body:"security problem"}]});
  // GitHub updates commit_id to the current PR head when an old comment
  // is remapped. Its immutable original_commit_id must determine whether
  // a finding is on the reviewed HEAD.
  assert.equal(admitV2Release({...good,comments:[{
    id:1,original_commit_id:PREVIOUS,commit_id:HEAD,
    body:"corrected historical P1 finding on old commit",
  }]}).version,2);
  fail({...good,comments:[{id:1,commit_id:PREVIOUS,
    body:"missing original SHA must fail closed"}]});
  fail({...good,issueComments:Array(100).fill(summary(HEAD))});
  const untrustedApproval=[{state:"APPROVED",commit_id:HEAD,
    user:{login:"random-public-reviewer"}}];
  fail({...good,issueComments:[],reviews:untrustedApproval});
});
test("ordinary single-source-PR UI and tested module changes are supported",()=>{
  const input={...good,baseline:{...baseline,sourceSha:PREVIOUS},
    changes:[
      {path:"apps/ulc-linz/worker/exercise-catalog-ui.ts",status:"M"},
      {path:"apps/ulc-linz/test/exercise-catalog.test.ts",status:"M"},
      {path:"modules/exercise-catalog/src/postgres-repository.ts",status:"M"},
    ]};
  const result=admitV2Release(input);
  assert.equal(result.risk,"STANDARD");
  assert.equal(result.sourceMode,"reviewed-app-only");
  for(const path of ["apps/ulc-linz/worker/exercise-catalog-private-media.ts",
    "apps/ulc-linz/worker/pilot-training-write-guard.ts",
    "apps/ulc-linz/worker/data-export-postgres.ts",
    "apps/ulc-linz/worker/athlete-user-provisioning.ts",
    "apps/ulc-linz/worker/training-session-write-scope.ts",
    "apps/ulc-linz/worker/registration-schedule-policy.ts",
    "apps/ulc-linz/worker/training-session-write-actor.ts",
    "apps/ulc-linz/worker/app.ts",
    "apps/ulc-linz/worker/preview.ts",
    "apps/ulc-linz/worker/lifecycle.ts",
    "apps/ulc-linz/worker/retention.ts",
    "apps/ulc-linz/worker/canonical-protected.ts",
    "apps/ulc-linz/worker/production-protected.ts",
    "apps/ulc-linz/worker/index.ts",
    "apps/ulc-linz/worker/postgres.ts",
    "apps/ulc-linz/worker/ui.ts",
    "apps/ulc-linz/worker/authorization.ts",
    "apps/ulc-linz/migrations/next.sql","modules/athletes/appbasis.production.json",
    "tooling/ulc-linz-production-only-release.mjs",
    ".github/workflows/ci.yml","apps/ulc-linz/worker/secret-key.ts",
    "apps/ulc-linz/worker/wrangler.config.ts"]){
    fail({...input,changes:[{path,status:"M"}]});
  }
  fail({...input,changes:[{path:"apps/ulc-linz/worker/removed.ts",status:"D"}]});
  fail({...input,changes:[{path:"apps/ulc-linz/worker/exercise-catalog-ui.ts",status:"M"},
    {path:"apps/ulc-linz/worker/exercise-catalog-ui.ts",status:"M"}]});
});

test("read-only docs/tests never authorize needless Worker deployment",()=>{
  fail({...good,baseline:{...baseline,sourceSha:PREVIOUS},
    changes:[{path:"docs/ulc-linz/notes.md",status:"M"}]});
});

const prForChecks={...pr,created_at:"2026-12-12T19:31:52Z",
  head:{...pr.head,ref:"test-b15-v2"}};
const checkedBranchPr={
  number:912,created_at:prForChecks.created_at,
  closed_at:prForChecks.merged_at,merged_at:prForChecks.merged_at,
  head:{ref:"test-b15-v2",sha:HEAD,repo:{
    full_name:"martinirrgeher-cloud/appbasis",
    owner:{login:"martinirrgeher-cloud"}}},
  base:{ref:"main"},
};
const checkedRun=(kind,id,prNumber=912)=>({
  id,event:"pull_request",status:"completed",conclusion:"success",
  run_attempt:1,head_sha:HEAD,head_branch:"test-b15-v2",
  created_at:"2026-12-12T19:49:08Z",
  path:{
    ci:".github/workflows/ci.yml",
    risk:".github/workflows/appbasis-release-v2-policy.yml",
    policy:".github/workflows/ulc-linz-production-only-source-policy.yml",
  }[kind],
  pull_requests:[{number:prNumber,head:{sha:HEAD}}],
});
const checkedJobs=(kind,id)=>{
  const names={
    ci:["PR scope","Quality gate","Identity PostgreSQL E2E"],
    risk:["Classify actual Git diff, verify tests (NO PROVIDER WRITE)"],
    policy:["source-policy-no-provider"],
  }[kind];
  return {total_count:names.length,jobs:names.map((name,index)=>({
    id:id*100+index,name,run_id:id,status:"completed",conclusion:"success",
    run_attempt:1,
  }))};
};
const checkFixture=(prNumber=912)=>Object.fromEntries(
  ["ci","risk","policy"].map((kind,i)=>{
    const id=400+i,run=checkedRun(kind,id,prNumber);
    return [kind,{inventory:{total_count:1,workflow_runs:[run]},
      jobs:checkedJobs(kind,id)}];
  }));
test("B35: old PR #915 has NO special source-policy exemption",()=>{
  const required={...prForChecks,number:915};
  const missing=checkFixture(915);
  missing.policy={inventory:{total_count:0,workflow_runs:[]},
    jobs:{total_count:0,jobs:[]}};
  // Required policy depends on the protected path, never on a retired PR number.
  assert.equal(verifyV2PRGates({
    pr:required,checks:missing,requirePolicy:false,
  }),true);
  assert.throws(()=>verifyV2PRGates({
    pr:required,checks:missing,requirePolicy:true,
  }),/ULC RELEASE V2 STOP/);
});

test("every exact final-HEAD PR CI, PostgreSQL, risk and policy gate is mandatory",()=>{
  const checks=checkFixture();
  assert.equal(verifyV2PRGates({pr:prForChecks,checks,requirePolicy:true}),true);
  assert.throws(()=>verifyV2PRGates({pr:prForChecks,
    checks:{...checks,ci:{...checks.ci,inventory:{
      total_count:0,workflow_runs:[]}}},requirePolicy:true}),/STOP/);
  assert.throws(()=>verifyV2PRGates({pr:prForChecks,
    checks:{...checks,risk:{...checks.risk,inventory:{
      total_count:0,workflow_runs:[]}}},requirePolicy:true}),/STOP/);
  assert.throws(()=>verifyV2PRGates({pr:prForChecks,
    checks:{...checks,policy:{...checks.policy,inventory:{
      total_count:0,workflow_runs:[]}}},requirePolicy:true}),/STOP/);
  assert.equal(verifyV2PRGates({pr:prForChecks,
    checks:{...checks,policy:{inventory:{total_count:0,workflow_runs:[]},
      jobs:{total_count:0,jobs:[]}}},requirePolicy:false}),true);
});
test("empty post-merge PR association requires UNIQUE historical PR evidence",()=>{
  const checks=checkFixture();
  for(const entry of Object.values(checks))
    entry.inventory.workflow_runs[0].pull_requests=[];
  const verified={pr:prForChecks,checks,requirePolicy:true,
    branchPrs:[checkedBranchPr]};
  assert.equal(verifyV2PRGates(verified),true);
  // A second PR with the same SHA/branch must not reuse PR #912's CI.
  assert.throws(()=>verifyV2PRGates({...verified,
    pr:{...prForChecks,number:913}}),/STOP/);
  assert.throws(()=>verifyV2PRGates({...verified,branchPrs:[
    {...checkedBranchPr,number:913}]}),/STOP/);
  assert.throws(()=>verifyV2PRGates({...verified,branchPrs:[
    checkedBranchPr,{...checkedBranchPr,number:913}]}),/STOP/);
  // Earlier PR #912 is valid at run time, but the purported PR #913 was
  // closed before the run. Only #912 is eligible, so #913 must not reuse it.
  assert.throws(()=>verifyV2PRGates({...verified,
    pr:{...prForChecks,number:913},
    branchPrs:[checkedBranchPr,{
      ...checkedBranchPr,number:913,
      created_at:"2026-12-12T19:31:53Z",
      closed_at:"2026-12-12T19:45:00Z",
    }]}),/STOP/);
  assert.throws(()=>verifyV2PRGates({...verified,branchPrs:[]}),/STOP/);
  assert.throws(()=>verifyV2PRGates({...verified,branchPrs:undefined}),/STOP/);
  assert.throws(()=>verifyV2PRGates({...verified,branchPrs:[
    {...checkedBranchPr,head:{...checkedBranchPr.head,sha:PREVIOUS}}]}),/STOP/);
  assert.throws(()=>verifyV2PRGates({...verified,
    pr:{...prForChecks,merged:false}}),/STOP/);
  assert.throws(()=>verifyV2PRGates({...verified,
    pr:{...prForChecks,created_at:"2026-12-12T19:55:00Z"}}),/STOP/);
  const postMerge=checkFixture();
  postMerge.ci.inventory.workflow_runs[0].pull_requests=[];
  postMerge.ci.inventory.workflow_runs[0].created_at=
    "2026-12-12T20:01:00Z";
  assert.throws(()=>verifyV2PRGates({...verified,
    checks:postMerge}),/STOP/);
  const malformed=checkFixture();
  malformed.ci.inventory.workflow_runs[0].pull_requests=null;
  assert.throws(()=>verifyV2PRGates({...verified,
    checks:malformed}),/STOP/);
});
test("wrong head/PR, failed/unfinished/rerun checks or missing jobs block release",()=>{
  const cases=[
    ["ci",x=>{x.inventory.workflow_runs[0].head_sha=PREVIOUS;}],
    ["ci",x=>{x.inventory.workflow_runs[0].pull_requests[0].number=913;}],
    ["ci",x=>{x.inventory.workflow_runs[0].pull_requests[0].head.sha=PREVIOUS;}],
    ["ci",x=>{x.inventory.workflow_runs[0].event="push";}],
    ["ci",x=>{x.inventory.workflow_runs[0].conclusion="failure";}],
    ["ci",x=>{x.inventory.workflow_runs[0].status="in_progress";}],
    ["ci",x=>{x.inventory.workflow_runs[0].run_attempt=2;}],
    ["ci",x=>{x.jobs.jobs[1].conclusion="skipped";}],
    ["ci",x=>{x.jobs.jobs.pop();x.jobs.total_count--;}],
    ["ci",x=>{x.jobs.jobs[0].run_attempt=2;}],
    ["risk",x=>{x.inventory.workflow_runs[0].conclusion="cancelled";}],
    ["policy",x=>{x.inventory.workflow_runs[0].conclusion="failure";}],
    ["ci",x=>{x.inventory.total_count=101;}],
    ["ci",x=>{x.inventory.workflow_runs.push({...x.inventory.workflow_runs[0]});
      x.inventory.total_count=2;}],
  ];
  for(const [kind,mutate] of cases){
    const checks=checkFixture();
    mutate(checks[kind]);
    assert.throws(()=>verifyV2PRGates({pr:prForChecks,checks,
      requirePolicy:true}),/ULC RELEASE V2 STOP/,"case "+kind);
  }
});


test("B35: retired B18–B25 source-bridge modules stay absent; signed-live security gates remain",()=>{
  assert.equal(existsSync(new URL("./ulc-linz-v2-source-chain.mjs",import.meta.url)),false);
  assert.equal(existsSync(new URL("./ulc-linz-v2-source-chain.test.mjs",import.meta.url)),false);
  const runner=readFileSync(new URL("./ulc-linz-production-only-release.mjs",import.meta.url),"utf8");
  const admission=readFileSync(new URL("./ulc-linz-release-v2-admission.mjs",import.meta.url),"utf8");
  for(const old of [
    "B18_CHAIN","B20_SOURCE_CHAIN","B21_ANW_SOURCE_CHAIN","ANW03_SOURCE_CHAIN",
    "verifyAnw03CleanupHistoricalP2","B142_FAILED_RUN_ID","B16_RETIRED_SOURCE_FILES",
    "V2_BOOTSTRAP_MERGE_SHA",
  ]){
    assert.ok(!runner.includes(old),"runner must not import historic one-off source bridge "+old);
    assert.ok(!admission.includes(old),"admission must not admit historic source bridge "+old);
  }
  assert.match(runner,/assertPreviousProductionReceipt/);
  assert.match(runner,/verifyV2PRGates/);
  assert.match(runner,/verifyGreenMainCI/);
  assert.match(runner,/sourceAndMainFence/);
  assert.match(admission,/reviewOk\(\{pr,reviews,comments,issueComments\}\)/);
  assert.match(admission,/verifyV2MaintenancePrefix/);
  assert.match(admission,/critical update requires separately reviewed security\/migration release/);
});

test("TP-01 pins all 18 exact historic squashes and independently remediated B36 P1",()=>{
  assert.equal(RETIREMENT_APPROVED_COMMITS.length,18);
  assert.equal(RETIREMENT_LIVE_BASE,"8b93b54a28a746dec07ba7b408f9a4355da3d146");
  const finalSha="f".repeat(40);
  const reviewHead="e".repeat(40);
  const c={status:"ahead",total_commits:19,commits:[
    ...RETIREMENT_APPROVED_COMMITS.map(x=>({sha:x.merge})),{sha:finalSha},
  ]};
  const b={...baseline,sourceSha:RETIREMENT_LIVE_BASE};
  let previous=RETIREMENT_LIVE_BASE;
  const segments=RETIREMENT_APPROVED_COMMITS.map(x=>{
    const s={previousSha:previous,pr:{
      number:x.pr,merged:true,merged_at:"2026-12-13T16:00:00Z",
      merge_commit_sha:x.merge,base:{ref:"main"},head:{
        sha:x.head,repo:{full_name:"martinirrgeher-cloud/appbasis",
          owner:{login:"martinirrgeher-cloud"}}},
      user:{login:"martinirrgeher-cloud"},
    },changes:[{path:"docs/ulc-linz/historical.md",status:"M"}],
    verifiedPRGates:true,verifiedReview:x.pr!==RETIREMENT_P1_RECOVERY.findingPr,
    verifiedKnownP1:x.pr===RETIREMENT_P1_RECOVERY.findingPr,
    verifiedMainCI:!RETIREMENT_CANCELLED_CI[x.pr],
    verifiedCancelledCI:Boolean(RETIREMENT_CANCELLED_CI[x.pr])};
    previous=x.merge;
    return s;
  });
  const pr={number:1200,merged:true,merged_at:"2026-12-13T18:00:00Z",
    merge_commit_sha:finalSha,base:{ref:"main",
      sha:RETIREMENT_APPROVED_COMMITS.at(-1).merge},
    head:{sha:reviewHead},user:{login:"martinirrgeher-cloud"}};
  const i={baseline:b,compare:c,mainSha:finalSha,segments,
    finalPr:pr,finalChanges:RETIREMENT_FINAL_PATHS};
  const reject=change=>assert.throws(
    ()=>verifyReviewedRetirementBridge({...i,...change}),
    /ULC REVIEWED RETIREMENT STOP/);
  assert.equal(isExactRetirementPrefix({baseline:b,compare:c}),true);
  assert.equal(verifyReviewedRetirementBridge(i).verifiedHistoricalPRs,18);
  reject({baseline:{...b,sourceSha:"a".repeat(40)}});
  reject({compare:{...c,total_commits:14}});
  reject({compare:{...c,commits:c.commits.slice(1)}});
  reject({compare:{...c,commits:c.commits.map((v,k)=>
    k===3?{sha:"a".repeat(40)}:v)}});
  reject({segments:segments.slice(1)});
  reject({segments:segments.map((v,k)=>k===1?{...v,verifiedMainCI:false}:v)});
  reject({segments:segments.map((v,k)=>k===2?{...v,verifiedPRGates:false}:v)});
  reject({segments:segments.map((v,k)=>k===3?{...v,verifiedReview:false}:v)});
  reject({segments:segments.map((v,k)=>k===4?{...v,
    pr:{...v.pr,head:{...v.pr.head,sha:"a".repeat(40)}}}:v)});
  reject({segments:segments.map((v,k)=>k===5?{...v,
    changes:[{path:".github/workflows/ci.yml",status:"R"}]}:v)});
  reject({finalChanges:[...RETIREMENT_FINAL_PATHS,
    {path:"apps/ulc-linz/worker/authorization.ts",status:"M"}]});
  reject({finalChanges:RETIREMENT_FINAL_PATHS.map((v,k)=>k===0?
    {...v,status:"D"}:v)});
  reject({finalPr:{...pr,base:{ref:"main",sha:"a".repeat(40)}}});
  const cumulative=[
    {path:".github/workflows/ulc-linz-live-logout-hotfix.yml",status:"D"},
    {path:"apps/ulc-linz/worker/training-plans-service.ts",status:"M"},
  ];
  const overall={baseline:b,mainSha:finalSha,compare:c,pr,
    reviews:[],comments:[],issueComments:[summary(reviewHead)],
    mainCiPassed:true,changes:cumulative,
    maintenanceEvidence:{mode:"tp01-reviewed-critical-retirement",
      segments,finalChanges:RETIREMENT_FINAL_PATHS}};
  const released=admitV2Release(overall);
  assert.equal(released.risk,"CRITICAL");
  assert.equal(released.sourceMode,"one-time-reviewed-18-squash-tp01-diff-recovery");
  fail({...overall,maintenanceEvidence:undefined});
  fail({...overall,mainCiPassed:false});
  fail({...overall,issueComments:[]});
  fail({...overall,changes:[{path:"apps/ulc-linz/test/only.test.ts",status:"M"}]});
});

test("TP-01 cancellation is never labeled green: exact run, job and SHA proof",()=>{
  for(const [textPr,pin] of Object.entries(RETIREMENT_CANCELLED_CI)){
    const prNumber=Number(textPr);
    const run={id:pin.runId,head_sha:pin.merge,head_branch:"main",
      path:".github/workflows/ci.yml",event:"push",
      run_attempt:1,status:"completed",conclusion:"cancelled"};
    const jobs=pin.jobs===0?[]:
      ["PR scope","Identity PostgreSQL E2E","Quality gate"].map(name=>({
        name,run_id:pin.runId,status:"completed",conclusion:"success",
      }));
    const i={prNumber,mergeSha:pin.merge,run,
      jobs:{total_count:jobs.length,jobs}};
    assert.equal(verifyPinnedCancelledCI(i),true);
    const bad=change=>assert.throws(
      ()=>verifyPinnedCancelledCI({...i,...change}),
      /ULC REVIEWED RETIREMENT STOP/);
    bad({mergeSha:"e".repeat(40)});
    bad({run:{...run,conclusion:"success"}});
    bad({run:{...run,head_sha:"e".repeat(40)}});
    bad({jobs:{total_count:1,jobs:[]}});
    if(pin.jobs)bad({jobs:{total_count:3,
      jobs:jobs.map((j,k)=>k===1?{...j,conclusion:"cancelled"}:j)}});
  }
  assert.throws(()=>verifyPinnedCancelledCI({prNumber:1234}),
    /ULC REVIEWED RETIREMENT STOP/);
});

test("TP-01 recovery: both V2 admission and source fence use identical no-rename Git path evidence",()=>{
  const dir=mkdtempSync(join(tmpdir(),"ulc-tp01-diff-"));
  const git=(...args)=>{
    const child=spawnSync("git",args,{cwd:dir,encoding:"utf8"});
    assert.equal(child.status,0,
      "git "+args.join(" ")+": "+String(child.stderr||child.error));
    return child.stdout.trim();
  };
  try{
    git("init","-q");
    git("config","user.email","tp01-recovery@example.invalid");
    git("config","user.name","TP-01 CI Fixture");
    writeFileSync(join(dir,"historic-test-old.mjs"),
      "export const test = true;\n".repeat(90));
    git("add","-A");
    git("commit","-qm","signed source");
    const start=git("rev-parse","HEAD");
    renameSync(join(dir,"historic-test-old.mjs"),
      join(dir,"historic-test-new.mjs"));
    writeFileSync(join(dir,"tp01-app.ts"),"export const fixed=true;\n");
    git("add","-A");
    git("commit","-qm","reviewed source with renamed historical fixture");
    const end=git("rev-parse","HEAD");
    const range=start+".."+end;
    const canonical=readChangedPaths(range,git);
    assert.deepEqual(canonical,[
      {status:"A",path:"historic-test-new.mjs"},
      {status:"D",path:"historic-test-old.mjs"},
      {status:"A",path:"tp01-app.ts"},
    ]);
    const expected=canonical.map(x=>x.path).sort();
    assert.deepEqual(readChangedPaths(range,git).map(x=>x.path).sort(),expected);
    const oldMismatch=git("diff","--name-only",range)
      .split("\n").filter(Boolean).sort();
    assert.notDeepEqual(oldMismatch,expected,
      "old rename-aware source fence must reproduce the real historical FAIL");
    assert.deepEqual(git("diff","--name-only","--no-renames",range)
      .split("\n").filter(Boolean).sort(),expected);
    assert.throws(()=>readChangedPaths(range,()=>(
      "R100\thistoric-test-old.mjs\thistoric-test-new.mjs")),
    /PERMANENT PROD FIRST STOP: V2 changed-file diff ambiguous/);
    const runner=readFileSync(new URL(
      "./ulc-linz-production-only-release.mjs",import.meta.url),"utf8");
    assert.match(runner,/const actual=readChangedPaths\(plan\.baseline\.sourceSha/);
    assert.doesNotMatch(runner,/git\("diff","--name-only"/);
    assert.match(runner,/runs\.workflow_runs\.length===1/);
  }finally{rmSync(dir,{recursive:true,force:true});}
});

test("F11: cumulative recovery never applies to a generic multi-commit chain",()=>{
  const candidate={...good,compare:{status:"ahead",total_commits:24,
    commits:Array.from({length:24},(_,index)=>({sha:
      index===23?SHA:String(index).padStart(40,"c")}))},
    maintenanceEvidence:{mode:"f11-reviewed-cumulative",
      segments:[],firstParentShas:[],predecessorChanges:[],
      finalChanges:[]},
  };
  assert.throws(()=>admitV2Release(candidate),
    /F11 CUMULATIVE RELEASE STOP/);
});


test("VL06 exact reviewed successor accepts only the bounded source diff",()=>{
  const input={...good,baseline:{...baseline,sourceSha:VL06_BASE},changes:VL06_PATHS};
  const admitted=admitV2Release(input);
  assert.equal(admitted.sourceMode,VL06_MODE);
  assert.equal(admitted.risk,"CRITICAL");
  fail({...input,changes:VL06_PATHS.slice(1)});
  fail({...input,changes:[...VL06_PATHS,{path:".github/workflows/ci.yml",status:"M"}]});
  fail({...input,baseline:{...baseline,sourceSha:PREVIOUS}});
  fail({...input,mainCiPassed:false});
  fail({...input,issueComments:[],reviews:[]});
});

test("F3 critical recovery admission requires exact cumulative diff and independent final review",()=>{
  const prior={pr:maintenancePr(986,F3_MAIN,F3_HEAD),previousSha:F3_BASE,
    changes:F3_PREDECESSOR_PATHS,verifiedPRGates:true,verifiedMainCI:true,
    verifiedReview:false,verifiedF3Finding:true};
  const input={...good,baseline:{...baseline,sourceSha:F3_BASE},
    pr:maintenancePr(987,SHA,HEAD),
    compare:{status:"ahead",total_commits:2,commits:[{sha:F3_MAIN},{sha:SHA}]},
    changes:F3_CUMULATIVE_PATHS,maintenanceEvidence:{mode:F3_MODE,segments:[prior],
      finalChanges:F3_RECOVERY_PATHS}};
  const admitted=admitV2Release(input);
  assert.equal(admitted.sourceMode,F3_MODE);
  assert.equal(admitted.risk,"CRITICAL");
  fail({...input,issueComments:[]});
  fail({...input,mainCiPassed:false});
  assert.throws(()=>admitV2Release({...input,maintenanceEvidence:{...input.maintenanceEvidence,
    segments:[{...prior,verifiedF3Finding:false}]}}),/F3 RELEASE STOP/);
  assert.throws(()=>admitV2Release({...input,changes:F3_CUMULATIVE_PATHS.slice(1)}),/F3 RELEASE STOP/);
});

import {F31_LIVE_BASE,F31_LIVE_VERSION,F31_FAILED_MAIN,F31_REVIEWED_HEAD,
  F31_RETRY_MODE,F31_APP_PATHS,F31_RETRY_PATHS,F31_CUMULATIVE_PATHS}
  from "./ulc-linz-production-only-f3.mjs";
test("F3.1 provider retry enters exact source admission only with live baseline, both reviews and failed-attempt evidence",()=>{
  const prior={pr:maintenancePr(988,F31_FAILED_MAIN,F31_REVIEWED_HEAD),
    previousSha:F31_LIVE_BASE,changes:F31_APP_PATHS,
    verifiedPRGates:true,verifiedMainCI:true,verifiedReview:true};
  const input={...good,baseline:{...baseline,sourceSha:F31_LIVE_BASE,
    productionVersion:F31_LIVE_VERSION,deploymentReceiptId:8575924190,runId:49606038217},
    pr:maintenancePr(989,SHA,HEAD),compare:{status:"ahead",total_commits:2,
      commits:[{sha:F31_FAILED_MAIN},{sha:SHA}]},changes:F31_CUMULATIVE_PATHS,
    maintenanceEvidence:{mode:F31_RETRY_MODE,segments:[prior],
      finalChanges:F31_RETRY_PATHS,failedAttemptVerified:true}};
  const result=admitV2Release(input);
  assert.equal(result.sourceMode,F31_RETRY_MODE);
  assert.equal(result.risk,"CRITICAL");
  fail({...input,issueComments:[]});
  fail({...input,mainCiPassed:false});
  assert.throws(()=>admitV2Release({...input,maintenanceEvidence:{...input.maintenanceEvidence,
    failedAttemptVerified:false}}),/F3 RELEASE STOP/);
  assert.throws(()=>admitV2Release({...input,maintenanceEvidence:{...input.maintenanceEvidence,
    segments:[{...prior,verifiedReview:false}]}}),/F3 RELEASE STOP/);
  assert.throws(()=>admitV2Release({...input,changes:F31_CUMULATIVE_PATHS.slice(1)}),/F3 RELEASE STOP/);
});

import {F2_BASE,F2_MODE,F2_PREDECESSORS,F2_POLICY_PATHS,F2_CUMULATIVE_PATHS,
  isExactF2Chain,verifyF2ReviewedChain} from "./ulc-linz-production-only-f2.mjs";
test("F2 admits only the exact signed v22 source and three individually green reviewed squashes plus policy",()=>{
  const segments=F2_PREDECESSORS.map((pin,i)=>({
    pr:maintenancePr(pin.number,pin.merge,pin.head),
    previousSha:i===0?F2_BASE.sourceSha:F2_PREDECESSORS[i-1].merge,
    changes:pin.changes,verifiedPRGates:true,verifiedMainCI:true,verifiedReview:true,
  }));
  const input={...good,baseline:{...F2_BASE},pr:maintenancePr(993,SHA,HEAD),
    compare:{status:"ahead",total_commits:4,
      commits:[...F2_PREDECESSORS.map(x=>({sha:x.merge})),{sha:SHA}]},
    changes:F2_CUMULATIVE_PATHS,maintenanceEvidence:{mode:F2_MODE,segments,
      finalChanges:F2_POLICY_PATHS}};
  assert.equal(isExactF2Chain(input),true);
  const proof={...input,finalPr:input.pr,segments,finalChanges:F2_POLICY_PATHS};
  assert.equal(verifyF2ReviewedChain(proof).sourceMode,F2_MODE);
  const result=admitV2Release(input);
  assert.equal(result.sourceMode,F2_MODE);
  assert.equal(result.risk,"CRITICAL");
  fail({...input,issueComments:[]});
  fail({...input,mainCiPassed:false});
  fail({...input,maintenanceEvidence:undefined});
  fail({...input,maintenanceEvidence:{...input.maintenanceEvidence,mode:"unknown"}});
  const bad=x=>assert.throws(()=>verifyF2ReviewedChain({...proof,...x}),/F2 RELEASE STOP/);
  for(const key of ["sourceSha","productionVersion","deploymentReceiptId","runId","environment"])
    bad({baseline:{...F2_BASE,[key]:"wrong"}});
  for(let i=0;i<segments.length;i++){
    for(const delta of [{verifiedMainCI:false},{verifiedPRGates:false},{verifiedReview:false},
      {previousSha:SHA},{changes:segments[i].changes.slice(1)},
      {pr:{...segments[i].pr,head:{...segments[i].pr.head,sha:HEAD}}}])
      bad({segments:segments.map((s,k)=>k===i?{...s,...delta}:s)});
  }
  bad({compare:{...input.compare,total_commits:5}});
  bad({compare:{...input.compare,commits:[...input.compare.commits].reverse()}});
  bad({finalChanges:[...F2_POLICY_PATHS,{path:"apps/ulc-linz/worker/ui.ts",status:"M"}]});
  bad({changes:[...F2_CUMULATIVE_PATHS,{path:"unexpected.sql",status:"A"}]});
  bad({changes:F2_CUMULATIVE_PATHS.slice(1)});
  bad({finalPr:{...input.pr,number:992}});
  const runner=readFileSync(new URL("./ulc-linz-production-only-release.mjs",import.meta.url),"utf8");
  assert.match(runner,/isExactF2Chain\(\{baseline,compare,mainSha:sha\}\)/);
  assert.match(runner,/f2Candidate\?\{mode:F2_MODE\}/);
});

test("reviewed noncritical app PRs can share one bounded release without a special policy PR",()=>{
  const priorApp={...genericSegment,changes:[{status:"M",path:"apps/ulc-linz/worker/u12-ui.ts"}]};
  const finalApp=[{status:"M",path:"apps/ulc-linz/worker/training-blocks-ui.ts"}];
  const finalPr=maintenancePr(1101,genericMain,HEAD);
  const evidence={mode:"reviewed-bounded-app-chain",segments:[priorApp],finalChanges:finalApp};
  const candidate={...good,baseline:genericGood.baseline,mainSha:genericMain,
    compare:genericCompare,pr:finalPr,changes:[...priorApp.changes,...finalApp],
    maintenanceEvidence:evidence};
  assert.equal(admitV2Release(candidate).sourceMode,"reviewed-bounded-app-chain");
  assert.equal(admitV2Release({...candidate,changes:[...genericSegment.changes,...finalApp],
    maintenanceEvidence:{...evidence,segments:[genericSegment]}}).sourceMode,
    "reviewed-source-only-maintenance-then-app");
  for(const field of ["verifiedPRGates","verifiedReview","verifiedMainCI"]){
    fail({...candidate,maintenanceEvidence:{...evidence,segments:[{...priorApp,[field]:false}]}});
  }
  for(const path of ["apps/ulc-linz/worker/ui.ts","apps/ulc-linz/worker/index.ts",
    "apps/ulc-linz/worker/authorization.ts","apps/ulc-linz/worker/session.ts",
    "tooling/ulc-linz-release-v2-admission.mjs",".github/workflows/ci.yml",
    "apps/ulc-linz/migrations/test.sql"]){
    const changed={path,status:"M"};
    fail({...candidate,changes:[changed,...finalApp],
      maintenanceEvidence:{...evidence,segments:[{...priorApp,changes:[changed]}]}});
    fail({...candidate,changes:[...candidate.changes,changed]});
  }
  fail({...candidate,changes:[...candidate.changes,{status:"M",path:"apps/ulc-linz/worker/kids-ui.ts"}]});
  fail({...candidate,changes:[{...priorApp.changes[0],status:"D"},...finalApp]});
  fail({...candidate,maintenanceEvidence:{...evidence,segments:[{...priorApp,
    changes:[{...priorApp.changes[0],status:"D"}]}]}});
  fail({...candidate,maintenanceEvidence:{...evidence,segments:[{...priorApp,previousSha:"f".repeat(40)}]}});
  fail({...candidate,maintenanceEvidence:{...evidence,segments:[{...priorApp,pr:{...priorApp.pr,user:{login:"untrusted"}}}]}});
  fail({...candidate,pr:{...finalPr,head:{...finalPr.head,repo:{full_name:"other/appbasis",owner:{login:"other"}}}}});
  fail({...candidate,maintenanceEvidence:{...evidence,mode:undefined}});
  fail({...candidate,compare:{...genericCompare,total_commits:8}});
});

test("one-time V3 migration is critical and only with a subsequent reviewed app PR",()=>{
  const base={...genericGood.baseline,sourceSha:"d2ee9496f8b9071e083cb1a3778f14ef669265af",runId:49641519903};
  const policyPaths=["tooling/ulc-linz-production-only-release.mjs",
    "tooling/ulc-linz-release-v2-admission.mjs","tooling/ulc-linz-release-v2-admission.test.mjs"]
    .map(path=>({path,status:"M"}));
  const prefix={...genericSegment,previousSha:base.sourceSha,changes:policyPaths,
    pr:{...genericSegment.pr,number:996,head:{...genericSegment.pr.head,
      ref:"audit/ulc-release-v3-reviewed-app-chain-20261215"}}};
  const app=[{status:"M",path:"apps/ulc-linz/worker/u12-ui.ts"}];
  const evidence={mode:"reviewed-v3-policy-transition",segments:[prefix],finalChanges:app};
  const candidate={...good,baseline:base,mainSha:genericMain,compare:genericCompare,
    pr:maintenancePr(1101,genericMain,HEAD),changes:[...policyPaths,...app],maintenanceEvidence:evidence};
  const plan=admitV2Release(candidate);
  assert.equal(plan.sourceMode,"reviewed-v3-policy-transition");
  assert.equal(plan.risk,"CRITICAL");
  fail({...candidate,baseline:{...base,runId:1}});
  fail({...candidate,baseline:{...base,sourceSha:"e".repeat(40)}});
  fail({...candidate,maintenanceEvidence:{...evidence,mode:"reviewed-bounded-app-chain"}});
  fail({...candidate,maintenanceEvidence:{...evidence,segments:[{...prefix,pr:{...prefix.pr,number:997}}]}});
  fail({...candidate,maintenanceEvidence:{...evidence,segments:[{...prefix,verifiedReview:false}]}});
  fail({...candidate,maintenanceEvidence:{...evidence,segments:[{...prefix,
    changes:[...policyPaths,{status:"M",path:".github/workflows/ci.yml"}]}]}});
  fail({...candidate,changes:[...candidate.changes,{status:"M",path:".github/workflows/ci.yml"}]});
  fail({...candidate,changes:[...policyPaths]});
  fail({...candidate,changes:[...policyPaths.slice(1),...app]});
  fail({...candidate,changes:policyPaths,maintenanceEvidence:undefined,
    compare:{status:"ahead",total_commits:1,commits:[{sha:genericMain}]}});
});

test("coordinated V3: admit exactly reviewed AP4/AP8 and combined final CI/policy, once",()=>{
  const base={...baseline,sourceSha:"d2ee9496f8b9071e083cb1a3778f14ef669265af",runId:49641519903};
  const commits=[V3_COORDINATED_PREFIX[0].merge,V3_COORDINATED_PREFIX[1].merge,
    V3_COORDINATED_PREFIX[2].merge,genericMain];
  const segments=V3_COORDINATED_PREFIX.map((pin,i)=>({
    pr:maintenancePr(pin.number,commits[i],pin.head),
    previousSha:i===0?base.sourceSha:commits[i-1],
    changes:pin.paths??readChangedPaths(commits[i-1]+".."+commits[i]),
    verifiedPRGates:true,verifiedReview:true,
    verifiedMainCI:true,verifiedSourceTree:true,
  }));
  const finalPr=maintenancePr(997,genericMain,HEAD);
  finalPr.head.ref="audit/ulc-r3-r4-scoped-ci-20261215";
  const evidence={mode:V3_COORDINATED_MODE,segments,finalChanges:V3_COORDINATED_FINAL,
    verifiedFinalSourceTree:true};
  const changes=[...new Map([...segments.flatMap(x=>x.changes),...V3_COORDINATED_FINAL]
    .map(x=>[x.path,x])).values()];
  const candidate={...good,baseline:base,mainSha:genericMain,pr:finalPr,
    compare:{status:"ahead",total_commits:4,commits:commits.map(sha=>({sha}))},
    changes,maintenanceEvidence:evidence};
  assert.equal(segments[2].changes.length,31);
  assert.equal(segments[2].changes.filter(x=>x.status==="D").length,15);
  assert.equal(changes.length,48);
  const plan=admitV2Release(candidate);
  assert.equal(plan.sourceMode,V3_COORDINATED_MODE);
  // Even if the cumulative list is changed in concert with the segment,
  // the independently pinned AP8 digest rejects any substitution.
  for(const substitute of [{path:"tooling/unreviewed-operator.mjs",status:"D"},
    {...segments[2].changes.find(x=>x.status==="D"),status:"M"}]){
    const original=segments[2].changes.find(x=>x.status==="D");
    const replaceEntry=x=>x.path===original.path?substitute:x;
    fail({...candidate,changes:changes.map(replaceEntry),
      maintenanceEvidence:{...evidence,segments:[...segments.slice(0,2),
        {...segments[2],changes:segments[2].changes.map(replaceEntry)}]}});
  }
  assert.equal(plan.risk,"CRITICAL");
  fail({...candidate,baseline:{...base,sourceSha:"e".repeat(40)}});
  fail({...candidate,baseline:{...base,runId:1}});
  fail({...candidate,pr:{...finalPr,number:998}});
  fail({...candidate,maintenanceEvidence:{...evidence,verifiedFinalSourceTree:false}});
  fail({...candidate,maintenanceEvidence:{...evidence,mode:"reviewed-v3-policy-transition"}});
  fail({...candidate,maintenanceEvidence:{...evidence,segments:[segments[0],segments[2],segments[1]]}});
  for(const flag of ["verifiedPRGates","verifiedReview","verifiedMainCI","verifiedSourceTree"]){
    fail({...candidate,maintenanceEvidence:{...evidence,segments:[segments[0],{...segments[1],[flag]:false},segments[2]]}});
  }
  fail({...candidate,maintenanceEvidence:{...evidence,segments:[segments[0],{...segments[1],pr:{...segments[1].pr,
    head:{...segments[1].pr.head,sha:"f".repeat(40)}}},segments[2]]}});
  fail({...candidate,maintenanceEvidence:{...evidence,finalChanges:V3_COORDINATED_FINAL.slice(1)}});
  fail({...candidate,changes:changes.slice(1)});
  fail({...candidate,changes:[...changes,{path:"apps/ulc-linz/worker/postgres.ts",status:"M"}]});
  fail({...candidate,changes:changes.map(x=>x.status==="D"?{...x,status:"M"}:x)});
  fail({...candidate,issueComments:[summary("e".repeat(40))]});
});

test("V3 fetches retained PR heads missing from a fresh squash-only clone and fails closed on drift",()=>{
  const root=mkdtempSync(join(tmpdir(),"ulc-reviewed-tree-"));
  const upstream=join(root,"upstream"),fresh=join(root,"fresh");
  const gitAt=(cwd,...args)=>{
    const child=spawnSync("git",args,{cwd,encoding:"utf8"});
    assert.equal(child.status,0,child.stderr||String(child.error));
    return child.stdout.trim();
  };
  try{
    gitAt(root,"init","-q","-b","main",upstream);
    const u=(...args)=>gitAt(upstream,...args);
    u("config","user.email","fixture@example.invalid");
    u("config","user.name","Fixture");
    writeFileSync(join(upstream,"app.ts"),"before");
    writeFileSync(join(upstream,"removed.ts"),"old");
    u("add","-A");u("commit","-qm","base");
    u("checkout","-qb","feature");
    writeFileSync(join(upstream,"app.ts"),"reviewed");
    rmSync(join(upstream,"removed.ts"));
    u("add","-A");u("commit","-qm","reviewed head");
    const reviewed=u("rev-parse","HEAD");
    u("update-ref","refs/pull/42/head",reviewed);
    u("checkout","-q","main");
    u("merge","--squash","feature");u("commit","-qm","squashed");
    const merged=u("rev-parse","HEAD");
    u("branch","-D","feature");
    gitAt(root,"clone","--quiet","--no-local","--single-branch","--branch","main",upstream,fresh);
    const g=(...args)=>gitAt(fresh,...args);
    assert.notEqual(spawnSync("git",["cat-file","-e",reviewed+"^{commit}"],{cwd:fresh}).status,0);
    const files=[{path:"app.ts",status:"M"},{path:"removed.ts",status:"D"}];
    const fetches=[];
    const fetchPullRef=ref=>{fetches.push(ref);g("fetch","--no-tags","--no-recurse-submodules","--no-auto-maintenance","--refmap=",upstream,ref);};
    const request={prNumber:42,reviewHead:reviewed,mergedSha:merged,files,runGit:g,fetchPullRef};
    assert.equal(verifyReviewedSourceTree(request),true);
    assert.deepEqual(fetches,["refs/pull/42/head"]);
    assert.equal(g("rev-parse","HEAD"),merged);
    assert.equal(g("status","--porcelain"),"");
    // A changed reviewed file, a restored deletion, or changed file mode
    // must not be accepted as the reviewed tree.
    g("config","user.email","fixture@example.invalid");g("config","user.name","Fixture");
    writeFileSync(join(fresh,"app.ts"),"not reviewed");
    g("add","-A");g("commit","-qm","wrong contents");
    assert.equal(verifyReviewedSourceTree({...request,mergedSha:g("rev-parse","HEAD")}),false);
    g("reset","--hard",merged);
    writeFileSync(join(fresh,"removed.ts"),"restored");
    g("add","-A");g("commit","-qm","restored deletion");
    assert.equal(verifyReviewedSourceTree({...request,mergedSha:g("rev-parse","HEAD")}),false);
    g("reset","--hard",merged);
    g("update-index","--chmod=+x","app.ts");g("commit","-qm","mode drift");
    assert.equal(verifyReviewedSourceTree({...request,mergedSha:g("rev-parse","HEAD")}),false);
    u("update-ref","refs/pull/42/head",merged);
    assert.throws(()=>verifyReviewedSourceTree(request),/retained reviewed PR ref SHA differs/);
    u("update-ref","-d","refs/pull/42/head");
    assert.throws(()=>verifyReviewedSourceTree(request));
    assert.throws(()=>verifyReviewedSourceTree({...request,prNumber:0}),/inventory invalid/);
  }finally{rmSync(root,{recursive:true,force:true});}
});

test("R7: exact inert Markdown prefix never needs a bot review or skipped heavy PR jobs to masquerade as PASS",()=>{
  const docs=[{path:".github/PULL_REQUEST_TEMPLATE.md",status:"M"},
    {path:"docs/ULC-LINZ-PLUS-DELIVERY.md",status:"M"}];
  assert.equal(isInertDocumentationChanges(docs),true);
  for(const changes of [[],[...docs,docs[0]],docs.map(x=>({...x,status:"A"})),
    docs.map(x=>({...x,status:"D"})),[{path:"AGENTS.md",status:"M"}],
    [...docs,{path:"apps/ulc-linz/worker/ui.ts",status:"M"}],
    [{path:"docs/ULC-LINZ-PLUS-DELIVERY.md",status:"R"}]])assert.equal(isInertDocumentationChanges(changes),false);
  const checks=checkFixture();
  for(const j of checks.ci.jobs.jobs)if(j.name!=="PR scope")j.conclusion="skipped";
  checks.policy={inventory:{total_count:0,workflow_runs:[]},jobs:{total_count:0,jobs:[]}};
  const gate={pr:prForChecks,checks,requirePolicy:false,documentationChanges:docs,
    verifiedDocumentationTree:true};
  assert.equal(verifyV2PRGates(gate),true);
  assert.throws(()=>verifyV2PRGates({...gate,documentationChanges:undefined}),/STOP/);
  assert.throws(()=>verifyV2PRGates({...gate,verifiedDocumentationTree:false}),/STOP/);
  assert.throws(()=>verifyV2PRGates({...gate,documentationChanges:[...docs,...safeChanges]}),/STOP/);
  assert.throws(()=>verifyV2PRGates({pr:prForChecks,checks,requirePolicy:false}),/STOP/);
  checks.ci.jobs.jobs[0].conclusion="skipped";
  assert.throws(()=>verifyV2PRGates(gate),/STOP/);
  checks.ci.jobs.jobs[0].conclusion="success";
  checks.ci.jobs.jobs[1].conclusion="failure";
  assert.throws(()=>verifyV2PRGates(gate),/STOP/);
  const review={pr:prForChecks,reviews:[],comments:[],issueComments:[]};
  assert.equal(verifyInertDocumentationReview(review),true);
  assert.throws(()=>verifyInertDocumentationReview({...review,reviews:[{state:"CHANGES_REQUESTED"}]}),/STOP/);
  assert.throws(()=>verifyInertDocumentationReview({...review,comments:[{}]}),/STOP/);
  assert.equal(verifyInertDocumentationReview({...review,issueComments:[summary(PREVIOUS)]}),false);
  const docSegment={...genericSegment,changes:docs,verifiedReview:false,
    verifiedDocumentationTree:true,verifiedDocumentationReview:true};
  const finalPr=maintenancePr(1101,genericMain,HEAD);
  const evidence={mode:"reviewed-bounded-app-chain",segments:[docSegment],finalChanges:genericApp};
  const candidate={...good,baseline:genericGood.baseline,mainSha:genericMain,
    compare:genericCompare,pr:finalPr,changes:[...docs,...genericApp],maintenanceEvidence:evidence};
  const plan=admitV2Release(candidate);
  assert.equal(plan.sourceMode,"reviewed-inert-docs-and-app-chain");
  // The PR-template's raw CRITICAL classification must not be silently lowered.
  assert.equal(plan.risk,"CRITICAL");
  for(const field of ["verifiedPRGates","verifiedMainCI","verifiedDocumentationTree","verifiedDocumentationReview"])
    fail({...candidate,maintenanceEvidence:{...evidence,segments:[{...docSegment,[field]:false}]}});
  fail({...candidate,changes:[{...docs[0],status:"D"},docs[1],...genericApp]});
  fail({...candidate,changes:[...candidate.changes,{path:"apps/ulc-linz/worker/ui.ts",status:"M"}]});
  fail({...candidate,maintenanceEvidence:{...evidence,segments:[{...docSegment,changes:[...docs,...safeChanges]}]}});
  fail({...candidate,maintenanceEvidence:{...evidence,finalChanges:docs}});
  fail({...candidate,maintenanceEvidence:{...evidence,mode:"reviewed-v3-policy-transition"}});
});
test("R7 documentation proof checks complete reviewed and merged inventories and regular file modes",()=>{
  const before="1".repeat(40),head="2".repeat(40),after="3".repeat(40);
  const path="docs/ULC-LINZ-PLUS-DELIVERY.md",files=[{path,status:"M"}];
  let extra="",mode="100644",treeDiff="",refSha=head,mergedExtra="";
  const requests=[];
  const fetchPullRef=ref=>requests.push(ref);
  const runGit=(...args)=>{
    if(args[0]==="rev-parse")return refSha;
    if(args[0]==="merge-base")return before;
    if(args[0]==="diff")return "M\t"+path+(args.includes(before+".."+head)?extra:mergedExtra);
    if(args[1]==="diff")return treeDiff;
    if(args[1]==="ls-tree")return mode+" blob "+"a".repeat(40)+"\t"+path;
    throw Error("unexpected fixture Git call");
  };
  const request={prNumber:998,previousSha:before,reviewHead:head,mergedSha:after,files,runGit,fetchPullRef};
  assert.equal(verifyInertDocumentationTree(request),true);
  assert.deepEqual(requests,["refs/pull/998/head"]);
  extra="\nM\tapps/ulc-linz/worker/ui.ts";
  assert.throws(()=>verifyInertDocumentationTree(request),/additional source changes/);extra="";
  mergedExtra="\nM\tAGENTS.md";
  assert.throws(()=>verifyInertDocumentationTree(request),/additional source changes/);mergedExtra="";
  mode="100755";assert.throws(()=>verifyInertDocumentationTree(request),/regular non-executable/);
  mode="120000";assert.throws(()=>verifyInertDocumentationTree(request),/regular non-executable/);
  mode="100644";treeDiff=path;assert.throws(()=>verifyInertDocumentationTree(request),/source tree mismatch/);
  treeDiff="";refSha=before;assert.throws(()=>verifyInertDocumentationTree(request),/SHA differs/);
});


test("AP5/AP7: exact reviewed four-squash chain, inert docs and critical final policy only",()=>{
  const commits=["1".repeat(40),"2".repeat(40),"3".repeat(40),genericMain];
  const segments=AP57_PREFIX.map((pin,i)=>{
    const source=maintenancePr(pin.number,commits[i],pin.head);
    source.head.ref=pin.branch;
    return {pr:source,previousSha:i===0?AP57_BASELINE.sourceSha:commits[i-1],
      changes:pin.paths,verifiedPRGates:true,verifiedMainCI:true,verifiedSourceTree:true,
      verifiedReview:!pin.documentation,verifiedDocumentationTree:pin.documentation,
      verifiedDocumentationReview:pin.documentation};
  });
  const finalPr=maintenancePr(1000,genericMain,HEAD);
  finalPr.head.ref="audit/ulc-r7-docs-admission-20261215";
  const evidence={mode:AP57_MODE,segments,finalChanges:AP57_FINAL,verifiedFinalSourceTree:true};
  const changes=[...segments.flatMap(x=>x.changes),...AP57_FINAL];
  const candidate={...good,baseline:AP57_BASELINE,mainSha:genericMain,pr:finalPr,
    compare:{status:"ahead",total_commits:4,commits:commits.map(sha=>({sha}))},
    changes,maintenanceEvidence:evidence};
  assert.equal(changes.length,28);
  assert.equal(changes.filter(x=>x.status==="A").length,5);
  assert.equal(admitV2Release(candidate).sourceMode,AP57_MODE);
  assert.equal(admitV2Release(candidate).risk,"CRITICAL");
  for(const field of Object.keys(AP57_BASELINE)){
    fail({...candidate,baseline:{...AP57_BASELINE,[field]:null}});
  }
  for(const field of ["verifiedPRGates","verifiedMainCI","verifiedSourceTree",
    "verifiedDocumentationTree","verifiedDocumentationReview"]){
    fail({...candidate,maintenanceEvidence:{...evidence,
      segments:[{...segments[0],[field]:false},...segments.slice(1)]}});
  }
  for(const i of [1,2]){
    for(const field of ["verifiedPRGates","verifiedMainCI","verifiedSourceTree","verifiedReview"]){
      fail({...candidate,maintenanceEvidence:{...evidence,
        segments:segments.map((s,j)=>j===i?{...s,[field]:false}:s)}});
    }
    fail({...candidate,maintenanceEvidence:{...evidence,segments:segments.map((s,j)=>
      j===i?{...s,pr:{...s.pr,head:{...s.pr.head,sha:"e".repeat(40)}}}:s)}});
  }
  fail({...candidate,maintenanceEvidence:{...evidence,segments:[segments[0],segments[2],segments[1]]}});
  fail({...candidate,maintenanceEvidence:{...evidence,verifiedFinalSourceTree:false}});
  fail({...candidate,maintenanceEvidence:{...evidence,finalChanges:AP57_FINAL.slice(1)}});
  fail({...candidate,maintenanceEvidence:{...evidence,mode:"reviewed-bounded-app-chain"}});
  fail({...candidate,pr:{...finalPr,number:1002}});
  fail({...candidate,issueComments:[summary("e".repeat(40))]});
  fail({...candidate,mainCiPassed:false});
  fail({...candidate,changes:changes.slice(1)});
  fail({...candidate,changes:[...changes,{path:"apps/ulc-linz/worker/auth.ts",status:"M"}]});
  fail({...candidate,changes:changes.map(x=>x.status==="A"?{...x,status:"M"}:x)});
  const wrong={...segments[2],changes:segments[2].changes.map((x,i)=>i===0?
    {...x,path:"apps/ulc-linz/worker/auth.ts"}:x)};
  fail({...candidate,changes:[...segments[0].changes,...segments[1].changes,...wrong.changes,...AP57_FINAL],
    maintenanceEvidence:{...evidence,segments:[segments[0],segments[1],wrong]}});
});

test("AP5/AP7 source proof: exact original and squash inventories, retained SHA, regular added/modified blobs",()=>{
  const before=AP57_BASELINE.sourceSha,previous="1".repeat(40),head="2".repeat(40),after="3".repeat(40);
  const files=[{path:"apps/ulc-linz/worker/postgres.ts",status:"M"},
    {path:"apps/ulc-linz/test/exercise-catalog-import-ap7.test.ts",status:"A"}];
  const diff=files.map(x=>x.status+"\t"+x.path).join("\n");
  let base=before,refSha=head,treeDiff="",reviewExtra="",mergeExtra="",mode="100644",unexpectedExisting=false;
  const requests=[];
  const fetchPullRef=ref=>requests.push(ref);
  const runGit=(...args)=>{
    if(args[0]==="rev-parse")return refSha;
    if(args[0]==="merge-base")return base;
    if(args[0]==="diff")return diff+(args.includes(before+".."+head)?reviewExtra:mergeExtra);
    if(args[1]==="diff")return treeDiff;
    if(args[1]==="ls-tree"){
      const sha=args[2],path=args[4];
      if(path===files[1].path&&(sha===before||sha===previous)&&!unexpectedExisting)return "";
      return mode+" blob "+"a".repeat(40)+"\t"+path;
    }
    throw Error("unexpected fixture Git call");
  };
  const request={prNumber:1001,previousSha:previous,reviewHead:head,mergedSha:after,files,runGit,fetchPullRef};
  assert.equal(verifyAp57SourceTree(request),true);
  assert.deepEqual(requests,["refs/pull/1001/head"]);
  base=previous;assert.throws(()=>verifyAp57SourceTree(request),/original review base/);base=before;
  refSha=before;assert.throws(()=>verifyAp57SourceTree(request),/SHA differs/);refSha=head;
  treeDiff=files[0].path;assert.throws(()=>verifyAp57SourceTree(request),/source tree mismatch/);treeDiff="";
  reviewExtra="\nM\tAGENTS.md";assert.throws(()=>verifyAp57SourceTree(request),/inventory differs/);reviewExtra="";
  mergeExtra="\nM\tAGENTS.md";assert.throws(()=>verifyAp57SourceTree(request),/inventory differs/);mergeExtra="";
  mode="100755";assert.throws(()=>verifyAp57SourceTree(request),/regular non-executable/);mode="100644";
  unexpectedExisting=true;assert.throws(()=>verifyAp57SourceTree(request),/exact add\/modify status/);
});

import {AP13_BASE,AP13_MODE,ap13Changes,ap13OwnerContract,planAp13Migration,verifyAp13Ready}
  from "./ulc-linz-production-only-ap13.mjs";

test("AP13 binds a single reviewed critical squash to the exact AP12 receipt, gates and GO",()=>{
  const candidate={...good,baseline:AP13_BASE,changes:ap13Changes(),
    pr:{...pr,number:1021,head:{...pr.head,ref:"codex/ap13"}},
    compare:{...compare,commits:[{sha:SHA,parents:[{sha:AP13_BASE.sourceSha}]}]},
    confirmation:"ULC-PRODUCTION-ONLY-APPROVED:"+SHA,
    ap13Evidence:{verifiedFinalSourceTree:true,verifiedFinalPRGates:true,verifiedOwnerContract:true}};
  const result=admitV2Release(candidate);
  assert.equal(result.sourceMode,AP13_MODE);
  assert.equal(result.risk,"CRITICAL");
  assert.equal(result.additiveMigration,undefined);
  for(const key of Object.keys(AP13_BASE))fail({...candidate,baseline:{...AP13_BASE,[key]:baseline[key]===AP13_BASE[key]?null:baseline[key]}});
  for(const key of Object.keys(candidate.ap13Evidence))
    fail({...candidate,ap13Evidence:{...candidate.ap13Evidence,[key]:false}});
  for(const patch of [{mainCiPassed:false},{issueComments:[]},{confirmation:"ULC-PRODUCTION-ONLY-APPROVED:"+HEAD},
    {compare},{pr:{...pr,number:1021}},{pr},{changes:candidate.changes.slice(1)},
    {changes:[...candidate.changes,{status:"A",path:".github/workflows/extra.yml"}]},
    {changes:candidate.changes.map((x,i)=>i?x:{...x,status:"D"})}])fail({...candidate,...patch});
});

test("AP13 owner history reconciles T52 once and never schedules it for production",async()=>{
  const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
  const model=ap13OwnerContract(read);
  const {manifest,privacy,contract}=model;
  assert.deepEqual(contract.migrations.map(m=>[m.owner,m.version]),[["training-plans",4],["training-blocks",8]]);
  assert.equal(contract.automaticApply,false);
  assert.equal(contract.documentation,"sets-v1");
  assert.equal(contract.rollbackAfterStructuredWrites,"stop-writes-forward-fix");
  assert.equal(manifest.owners.flatMap(o=>o.migrations).length,model.projectedMigrationCount);
  for(const owner of manifest.owners){
    assert.equal(owner.schemaVersion,owner.migrations.length);
    assert.deepEqual(owner.migrations,privacy.persistentOwners.find(o=>o.id===owner.id).migrations);
  }
  for(const m of [contract.physicalPredecessor,...contract.migrations]){
    assert.equal(manifest.owners.flatMap(o=>o.migrations).filter(p=>p===m.path).length,1);
    assert.throws(()=>ap13OwnerContract(p=>read(p)+(p===m.path?" ":"")),/digest/);
  }
  const inventory=model.tables.map(relname=>({relname,ready:true}));
  for(const rows of [inventory.slice(1),inventory.map((r,i)=>i?r:{...r,ready:false}),
    inventory.map((r,i)=>i?r:{...r,relname:"foreign"})])
    await assert.rejects(verifyAp13Ready({unsafe:async()=>rows},model),/inventory/);
  await assert.rejects(verifyAp13Ready({unsafe:async sql=>sql.includes("AS ready")?inventory:
    [{definition:"CHECK (true)"}]},model),/set_details/);
});

test("AP13 rejects partial upgrades, changed checks, missing writer fences and grant drift",async()=>{
  const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
  const model=ap13OwnerContract(read);
  const checks={
    set_details:"7239855dea595d2b80c1bc9d27237e09c87134dce5b1a6eb56de796fcad4dce9",
    focuses:"eeb0f46224c2367550655652d9eafb9bdbd4560bc7dc1139b6dd55fd2e191e72",
    prescription:"c1b30e3eeb1161609951466766c7bdb56a97cd0d9a09a6395b325e2cee803e19",
  };
  function catalog(fault,old=false){
    return {unsafe:async(sql,args)=>{
      assert.match(sql,/^SELECT /);
      if(sql.includes("AS digest")){
        assert.ok(sql.includes("sha256(convert_to(pg_get_constraintdef(k.oid,true),'UTF8'))"));
        return [{digest:fault===args[1]?"changed":checks[args[1]]}];
      }
      if(sql.includes("AS valid"))return [
        ...["SELECT","INSERT","UPDATE","DELETE"].map(privilege_type=>({
          rolname:"ulc_linz_application",privilege_type,valid:fault!=="grant"})),
        {rolname:"ulc_linz_backup",privilege_type:"SELECT",valid:true}];
      if(sql.includes("p.prosrc")){
        const i=args[1].includes("plan")?0:1;
        if(old||fault==="missing"+i)return [];
        return [{ready:fault!=="disabled"+i,prosrc:fault==="body"+i?"RETURN NEW":model.bodies[i]}];
      }
      if(sql.includes("UNION ALL"))return fault==="partial"?[{}]:[];
      assert.match(sql,/has_table_privilege/);
      return model.tables.map(relname=>({relname,ready:true}));
    }};
  }
  assert.deepEqual(await planAp13Migration(catalog(null,true),read),model.contract.migrations);
  await assert.rejects(planAp13Migration(catalog("partial",true),read),/partial/);
  await assert.rejects(planAp13Migration(catalog(null),read),/existing/);
  assert.equal(await verifyAp13Ready(catalog(null),model),true);
  for(const fault of [...Object.keys(checks),"grant","missing0","missing1","disabled0","disabled1","body0","body1"])
    await assert.rejects(verifyAp13Ready(catalog(fault),model),/AP13/);
});

test("AP13 recovery admits only the pinned #1021 and one verified tooling squash",()=>{
  const squash="631bb57c699d68b5875856056dbeb0a39beb6235";
  const prior={...pr,number:1021,merge_commit_sha:squash,
    head:{ref:"codex/ap13",sha:"3035cd81e28a918bde6a04bcbaa6ed87169a5848"}};
  const segment={pr:prior,previousSha:AP13_BASE.sourceSha,tree:"4fe9ba09472b8ab7b658a844593e1c5a96117820",
    changes:ap13Changes(),verifiedSourceTree:true,verifiedMainCI:true,verifiedPRGates:true,
    policyRequired:true,verifiedReview:true};
  const finalChanges=["production-only-ap13","production-only-release","release-v2-admission",
    "release-v2-admission.test"].map(name=>({status:"M",path:"tooling/ulc-linz-"+name+".mjs"}));
  const evidence={mode:AP13_MODE,segments:[segment],finalChanges,recoveryPr:1022,
    reviewParent:squash,reviewHead:HEAD,verifiedFinalSourceTree:true,verifiedFinalPRGates:true,
    finalPolicyRequired:true,verifiedOwnerContract:true};
  const commits=[{sha:squash,parents:[{sha:AP13_BASE.sourceSha}]},{sha:SHA,parents:[{sha:squash}]}];
  const candidate={...good,baseline:AP13_BASE,changes:ap13Changes(),maintenanceEvidence:evidence,
    pr:{...pr,number:1022,head:{ref:"codex/ap13-readiness-recovery",sha:HEAD}},
    confirmation:"ULC-PRODUCTION-ONLY-APPROVED:"+SHA,compare:{status:"ahead",total_commits:2,commits}};
  const result=admitV2Release(candidate);
  assert.equal(result.sourceMode,AP13_MODE);
  assert.equal(result.risk,"CRITICAL");
  assert.equal(result.reviewed.reviewHeadSha,HEAD);
  assert.equal(result.sourceDiffPaths.length,ap13Changes().length);
  const rejectEvidence=patch=>fail({...candidate,maintenanceEvidence:{...evidence,...patch}});
  const rejectFirst=patch=>rejectEvidence({segments:[{...segment,...patch}]});
  for(const key of Object.keys(AP13_BASE))fail({...candidate,baseline:{...AP13_BASE,[key]:null}});
  for(const key of Object.keys(evidence))rejectEvidence({[key]:undefined});
  for(const key of Object.keys(segment))rejectFirst({[key]:undefined});
  for(const patch of [{number:1023},{head:{...prior.head,sha:HEAD}},{merge_commit_sha:SHA}])
    rejectFirst({pr:{...prior,...patch}});
  rejectFirst({tree:HEAD});
  rejectFirst({changes:ap13Changes().slice(1)});
  rejectEvidence({segments:[segment,segment]});
  rejectEvidence({reviewParent:AP13_BASE.sourceSha});
  rejectEvidence({recoveryPr:1023});
  rejectEvidence({reviewHead:SHA});
  for(const diff of [finalChanges.slice(1),[...finalChanges,{status:"M",path:"apps/ulc-linz/worker/index.ts"}],
    [{status:"M",path:"tooling/other.mjs"},...finalChanges.slice(1)],
    [{...finalChanges[0],status:"A"},...finalChanges.slice(1)]])rejectEvidence({finalChanges:diff});
  for(const chain of [[commits[1]],commits.toReversed(),[...commits,commits[1]],
    [{...commits[0],sha:HEAD},commits[1]],[commits[0],{sha:SHA,parents:[{sha:HEAD}]}],
    [commits[0],{sha:SHA,parents:[{sha:squash},{sha:HEAD}]}]])
    fail({...candidate,compare:{status:"ahead",commits:chain,total_commits:chain.length}});
  for(const patch of [{mainCiPassed:false},{issueComments:[]},{confirmation:"ULC-PRODUCTION-ONLY-APPROVED:"+squash},
    {changes:candidate.changes.slice(1)},{pr:{...candidate.pr,head:{ref:"other",sha:HEAD}}},
    {pr:{...candidate.pr,merge_commit_sha:squash}}])fail({...candidate,...patch});
});

import {AP132_BASE,AP132_APP_TREE,AP132_MODE,AP132_BRANCH,AP132_PATHS} from "./ulc-linz-release-v2-admission.mjs";
import {AP131_BASE,AP131_APP_TREE,AP131_MODE,AP131_BRANCH,AP131_PATHS} from "./ulc-linz-release-v2-admission.mjs";

for(const [branch,base,tree,paths,mode,proof,otherProof] of [
  [AP131_BRANCH,AP131_BASE,AP131_APP_TREE,AP131_PATHS,AP131_MODE,"ap131Evidence","ap132Evidence"],
  [AP132_BRANCH,AP132_BASE,AP132_APP_TREE,AP132_PATHS,AP132_MODE,"ap132Evidence","ap131Evidence"],
])test(branch+" binds CRITICAL admission to one reviewed squash after the exact signed receipt",()=>{
  const parent=base.sourceSha;
  const changes=paths.map(path=>({path,status:"M"}));
  const evidence={prNumber:pr.number,reviewHead:HEAD,
    ...(branch===AP132_BRANCH?{reviewBase:parent}:{reviewParent:parent}),squashParent:parent,
    appTree:tree,verifiedFinalPRGates:true,verifiedFinalSourceTree:true,finalPolicyRequired:true};
  const candidate={...good,baseline:base,pr:{...pr,head:{sha:HEAD,ref:branch}},
    compare:{...compare,commits:[{sha:SHA,parents:[{sha:parent}]}]},changes,
    [proof]:evidence,confirmation:"ULC-PRODUCTION-ONLY-APPROVED:"+SHA};
  const plan=admitV2Release(candidate);
  assert.equal(plan.sourceMode,mode);
  assert.equal(plan.risk,"CRITICAL");
  assert.equal(plan.additiveMigration,undefined);
  for(const key of Object.keys(base))fail({...candidate,baseline:{...base,[key]:baseline[key]===base[key]?null:baseline[key]}});
  for(const key of Object.keys(evidence))fail({...candidate,[proof]:{...evidence,[key]:null}});
  for(const override of [{pr},{compare},{mainCiPassed:false},{issueComments:[summary(PREVIOUS)]},
    {confirmation:"ULC-PRODUCTION-ONLY-APPROVED:"+HEAD},{compare:{...candidate.compare,total_commits:2}},
    {changes:changes.slice(1)},{changes:[...changes,{path:".github/workflows/extra.yml",status:"M"}]},
    {changes:[{...changes[0],status:"A"},...changes.slice(1)]},{[proof]:undefined},
    {[otherProof]:evidence},{ap13Evidence:{}},{maintenanceEvidence:{}},{additiveEvidence:{}}])fail({...candidate,...override});
});

test("AP13.2 derives the signed base from a real multi-commit reviewed PR and exact squash",()=>{
  const dir=mkdtempSync(join(tmpdir(),"ulc-ap132-base-"));
  const g=(...args)=>{
    const child=spawnSync("git",args,{cwd:dir,encoding:"utf8"});
    assert.equal(child.status,0,child.stderr||String(child.error));
    return child.stdout.trim();
  };
  try{
    g("init","-q","-b","main");
    g("config","user.email","fixture@example.invalid");g("config","user.name","Fixture");
    writeFileSync(join(dir,"app.ts"),"before");
    g("add","-A");g("commit","-qm","signed base");
    const previousSha=g("rev-parse","HEAD");
    g("checkout","-qb","feature");
    writeFileSync(join(dir,"app.ts"),"intermediate");
    g("add","-A");g("commit","-qm","first review commit");
    const directParent=g("rev-parse","HEAD");
    writeFileSync(join(dir,"app.ts"),"final");
    g("add","-A");g("commit","-qm","second review commit");
    const reviewHead=g("rev-parse","HEAD");
    assert.equal(g("show","-s","--format=%P",reviewHead),directParent);
    assert.notEqual(directParent,previousSha);
    g("update-ref","refs/pull/42/head",reviewHead);
    g("checkout","-q","main");
    g("merge","--squash","feature");g("commit","-qm","one squash");
    const mergedSha=g("rev-parse","HEAD");
    const request={prNumber:42,reviewHead,mergedSha,previousSha,
      files:[{path:"app.ts",status:"M"}],runGit:g,
      fetchPullRef:ref=>g("fetch","--no-tags","--refmap=",".",ref)};
    assert.equal(verifyAp132ReviewBase(request),previousSha);
    assert.equal(g("show","-s","--format=%P",mergedSha),previousSha);
    assert.throws(()=>verifyAp132ReviewBase({...request,previousSha:directParent}),/squash parent differs from signed review base/);
    assert.throws(()=>verifyAp132ReviewBase({...request,previousSha:mergedSha}),/base, entire tree or path inventory differs/);
    writeFileSync(join(dir,"app.ts"),"drift");
    g("add","-A");g("commit","-qm","tree drift");
    assert.throws(()=>verifyAp132ReviewBase({...request,mergedSha:g("rev-parse","HEAD")}),/base, entire tree or path inventory differs/);
    g("update-ref","refs/pull/42/head",directParent);
    assert.throws(()=>verifyAp132ReviewBase(request),/retained reviewed PR ref SHA differs/);
  }finally{rmSync(dir,{recursive:true,force:true});}
});

test("AP17 review classification fails closed outside narrow presentation and inert docs",()=>{
  const css={path:"apps/ulc-linz/src/styles.css",status:"M"};
  const doc={path:"docs/ULC-LINZ-PLUS-DELIVERY.md",status:"M"};
  assert.equal(requiresIndependentReview([css]),true);
  assert.equal(requiresIndependentReview([doc]),false);
  for(const changes of [
    undefined,[],[null],[css,css],
    [{...css,status:"A"}],[{...css,status:"D"}],
    [{...css,path:"apps/ulc-linz/src/auth.css"}],
    [{...css,path:"apps/ulc-linz/src/../styles.css"}],
    [css,{path:"apps/ulc-linz/worker/index.ts",status:"M"}],
    [{path:"modules/training-plans/src/calculation.ts",status:"M"}],
    [{path:"modules/training-plans/migrations/004.sql",status:"A",content:"ALTER TABLE public.plans ADD COLUMN IF NOT EXISTS note text;"}],
    [{path:"tooling/ulc-linz-release-v2-admission.mjs",status:"M"}],
    [{path:".github/workflows/ci.yml",status:"M"}],
    [{path:"AGENTS.md",status:"M"}],
    [{path:"unknown.txt",status:"M"}],
  ])assert.equal(requiresIndependentReview(changes),true,JSON.stringify(changes));
});

test("AP17 single layout squash requires full source, tree, CI and clean review inventory",()=>{
  for(const path of ["apps/ulc-linz/worker/u12-ui.ts","apps/ulc-linz/src/styles.css"]){
    const css=".toolbar { gap:8px; padding:2px; }";
    const before=path.endsWith(".ts")?"export const ULC_U12_CSS = `"+css+"`;":css;
    const after=before.replace("8px","6px");
    const presentation={base:baseline.sourceSha,head:HEAD,main:SHA,verifiedTree:true,
      verifiedPRGates:true,ap20HistoryClear:true,sources:{[path]:{before,after}}};
    const input={...good,changes:[{path,status:"M"}],issueComments:[],presentation};
    assert.equal(admitV2Release(input).reviewBasis,"verified-layout-diff");
    for(const override of [{verifiedTree:false},{verifiedPRGates:false},{ap20HistoryClear:false},{head:SHA},
      {main:HEAD},{base:HEAD},{sources:null}])fail({...input,presentation:{...presentation,...override}});
    for(const bad of [before,after+"fetch()",after.replace("6px","99px"),
      after.replace("gap","display"),after.replace("6px","url(x)")])
      fail({...input,presentation:{...presentation,sources:{[path]:{before,after:bad}}}});
    for(const override of [{mainCiPassed:false},{comments:[{original_commit_id:HEAD}]},
      {reviews:[{state:"CHANGES_REQUESTED"}]},{issueComments:[summary(SHA)]},
      {issueComments:undefined},{compare:{...compare,total_commits:2}}])fail({...input,...override});
  }
});


test("QA-05 finite functional sorting alternatives waive review only for exact immutable source",()=>{
  const cases=[
    ["apps/ulc-linz/worker/exercise-catalog-ui.ts",'left.name.localeCompare(right.name, "de", { sensitivity: "base" })','right.name.localeCompare(left.name, "de", { sensitivity: "case", numeric: true })',"Number(right.isActive) - Number(left.isActive)","Number(left.isActive) - Number(right.isActive)"],
    ["apps/ulc-linz/worker/training-blocks-ui.ts",'left.revision.name.localeCompare(right.revision.name, "de", {\n        sensitivity: "base",','right.revision.name.localeCompare(left.revision.name, "de", {\n        sensitivity: "accent",\n        numeric: true,',"filtered\n    .slice()","filtered.filter(() => true)\n    .slice()"],
  ];
  for(const [path,needle,replacement,protectedBefore,protectedAfter] of cases){
    // Read the immutable source anchor, not future feature-PR worktree
    // contents: an allowed sort change must not invalidate its own test.
    const anchor=spawnSync("git",["show","653a9f3cb68d2858ba43b11eea5d04baf9e86160:"+path],{encoding:"utf8",maxBuffer:2*1024*1024});
    const before=anchor.status===0?anchor.stdout:readFileSync(new URL("../"+path,import.meta.url),"utf8");
    // Catalog contains another identical localeCompare later/earlier; only
    // replace inside the exact known list helper, not any other occurrence.
    const marker=path.endsWith("exercise-catalog-ui.ts")?"function sortedExerciseCatalogItems(items) {":"  filtered\n    .slice()\n    .sort((left, right) =>";
    const start=before.indexOf(marker),offset=before.indexOf(needle,start);
    assert.ok(start>=0&&offset>=start);
    const after=before.slice(0,offset)+replacement+before.slice(offset+needle.length);
    const sources={[path]:{before,after}};
    const changes=[{path,status:"M"}];
    const presentation={base:baseline.sourceSha,head:HEAD,main:SHA,verifiedTree:true,verifiedPRGates:true,ap20HistoryClear:true,sources};
    const input={...good,changes,issueComments:[],presentation};
    assert.equal(requiresIndependentReview(changes,sources),false);
    assert.equal(admitV2Release(input).reviewBasis,"verified-functional-sort-diff");
    for(const bad of [after+"\n// unrelated",after.replace(protectedBefore,protectedAfter),
      after.replace(replacement,replacement+" || fetch('/private')"),
      after.replace(replacement,replacement.replace('"de"','"en"'))]){
      assert.notEqual(bad,after);assert.equal(requiresIndependentReview(changes,{[path]:{before,after:bad}}),true);
      fail({...input,presentation:{...presentation,sources:{[path]:{before,after:bad}}}});
    }
    assert.equal(requiresIndependentReview(changes,{[path]:{before:before+"\n// before drift",after:after+"\n// before drift"}}),true);
    assert.equal(requiresIndependentReview([{...changes[0],status:"A"}],sources),true);
    assert.equal(requiresIndependentReview([...changes,{path:"apps/ulc-linz/test/exercise-catalog-ui.test.ts",status:"M"}],sources),true);
    for(const override of [{verifiedTree:false},{verifiedPRGates:false},{ap20HistoryClear:false},{head:SHA},{main:HEAD},{base:HEAD}])fail({...input,presentation:{...presentation,...override}});
    for(const override of [{mainCiPassed:false},{comments:[{original_commit_id:HEAD}]},{reviews:[{state:"CHANGES_REQUESTED"}]},{issueComments:[summary(SHA)]},{compare:{...compare,total_commits:2}}])fail({...input,...override});
  }
});

 test("AP17 rejects ambiguous CSS and executable template contexts",()=>{
  const cases=[
    ["apps/ulc-linz/src/styles.css",'.x { content: "{ gap:8px; }"; }'],
    ["apps/ulc-linz/src/styles.css",'/* .x { gap:8px; } */'],
    ["apps/ulc-linz/src/styles.css",'.x { background:url(x); gap:8px; }'],
    ["apps/ulc-linz/src/styles.css",'@media screen { .x { gap:8px; } }'],
    ["apps/ulc-linz/worker/u12-ui.ts",'/*\nexport const ULC_CSS = `.x { gap:8px; }`;\n*/'],
    ["apps/ulc-linz/worker/u12-ui.ts",'export const ULC_CSS = `.x { gap:8px; }`;\nrun();'],
  ];
  for(const [path,before] of cases)assert.equal(requiresIndependentReview([{path,status:"M"}],{[path]:{before,after:before.replace("8px","6px")}}),true,path);
});

import {AP17_BRANCH,AP17_MODE,AP17_BASE,AP17_PATHS} from "./ulc-linz-release-v2-admission.mjs";
test("AP17 policy bootstrap requires the exact signed AP13.2 baseline, review and unchanged app tree",()=>{
  const base=AP17_BASE.sourceSha;
  const evidence={prNumber:pr.number,reviewHead:HEAD,reviewBase:base,squashParent:base,
    appTree:AP132_APP_TREE,verifiedFinalPRGates:true,verifiedFinalSourceTree:true,finalPolicyRequired:true};
  const candidate={...good,baseline:AP17_BASE,pr:{...pr,head:{sha:HEAD,ref:AP17_BRANCH}},
    compare:{...compare,commits:[{sha:SHA,parents:[{sha:base}]}]},
    changes:AP17_PATHS,ap17Evidence:evidence,confirmation:"ULC-PRODUCTION-ONLY-APPROVED:"+SHA};
  const plan=admitV2Release(candidate);
  assert.equal(plan.sourceMode,AP17_MODE);assert.equal(plan.risk,"CRITICAL");
  assert.equal(plan.reviewBasis,undefined);assert.equal(plan.additiveMigration,undefined);
  for(const key of Object.keys(AP17_BASE))fail({...candidate,baseline:{...AP17_BASE,[key]:null}});
  for(const key of Object.keys(evidence))fail({...candidate,ap17Evidence:{...evidence,[key]:null}});
  for(const override of [{pr},{compare},{mainCiPassed:false},{issueComments:[]},
    {issueComments:[summary(PREVIOUS)]},{confirmation:"ULC-PRODUCTION-ONLY-APPROVED:"+HEAD},
    {changes:AP17_PATHS.slice(1)},{changes:[...AP17_PATHS,{path:"apps/ulc-linz/worker/ui.ts",status:"M"}]},
    {changes:AP17_PATHS.map(x=>({...x,status:"M"}))},{ap17Evidence:undefined},
    {ap13Evidence:{}},{ap131Evidence:{}},{ap132Evidence:{}},{presentation:{}},
    {compare:{...candidate.compare,commits:[{sha:SHA,parents:[{sha:PREVIOUS}]}]}}])fail({...candidate,...override});
});

import {AP14_MODE,AP14_BRANCH,AP14_BASE,AP14_MAIN,AP14_HEAD,AP14_APP_TREE,AP14_SOURCE_PATHS,AP14_POLICY_PATHS} from "./ulc-linz-release-v2-admission.mjs";
test("AP14 exact worker-first admission includes both reviews and leaves V25 unactivated",()=>{
  const prior={...maintenancePr(1027,AP14_MAIN,AP14_HEAD),head:{sha:AP14_HEAD,ref:"ap14-ap15/masterdata"}};
  const segment={pr:prior,previousSha:AP14_BASE.sourceSha,changes:AP14_SOURCE_PATHS,verifiedPRGates:true,
    verifiedReview:true,verifiedMainCI:true,verifiedSourceTree:true};
  const evidence={mode:AP14_MODE,segments:[segment],finalChanges:AP14_POLICY_PATHS,
    verifiedFinalPRGates:true,verifiedFinalSourceTree:true,finalPolicyRequired:true,verifiedOwnerContract:true,
    reviewBase:AP14_MAIN,squashParent:AP14_MAIN,appTree:AP14_APP_TREE};
  const candidate={...good,baseline:AP14_BASE,pr:{...pr,head:{sha:HEAD,ref:AP14_BRANCH}},
    compare:{status:"ahead",total_commits:2,commits:[{sha:AP14_MAIN,parents:[{sha:AP14_BASE.sourceSha}]},{sha:SHA,parents:[{sha:AP14_MAIN}]}]},
    changes:[...AP14_SOURCE_PATHS,...AP14_POLICY_PATHS],maintenanceEvidence:evidence,
    confirmation:"ULC-PRODUCTION-ONLY-APPROVED:"+SHA};
  const plan=admitV2Release(candidate);
  assert.equal(plan.sourceMode,AP14_MODE);assert.equal(plan.risk,"CRITICAL");
  assert.equal(plan.additiveMigration,undefined);
  for(const key of Object.keys(AP14_BASE))fail({...candidate,baseline:{...AP14_BASE,[key]:null}});
  for(const key of Object.keys(evidence))fail({...candidate,maintenanceEvidence:{...evidence,[key]:null}});
  for(const key of Object.keys(segment))fail({...candidate,maintenanceEvidence:{...evidence,segments:[{...segment,[key]:null}]}});
  for(const override of [{pr},{compare},{mainCiPassed:false},{issueComments:[]},
    {issueComments:[summary(PREVIOUS)]},{confirmation:"ULC-PRODUCTION-ONLY-APPROVED"},
    {changes:candidate.changes.slice(1)},{changes:[...candidate.changes,{path:"apps/ulc-linz/appbasis.database.json",status:"M"}]},
    {maintenanceEvidence:undefined},{presentation:{}},{additiveEvidence:{}}])fail({...candidate,...override});
});

import {AP15_MODE,AP15_BRANCH,AP15_BASE,AP15_MAIN,AP15_APP_TREE,AP15_PREDECESSORS,AP15_POLICY_PATHS} from "./ulc-linz-release-v2-admission.mjs";
test("AP15 exact Worker-first admission pins three squashes and never admits V26 SQL",()=>{
  const chain=[AP15_BASE.sourceSha,...AP15_PREDECESSORS.map(x=>x.sha),SHA];
  const segments=AP15_PREDECESSORS.map((p,i)=>({
    pr:{...maintenancePr(p.number,p.sha,p.head),head:{sha:p.head,ref:p.branch}},
    previousSha:chain[i],changes:p.changes,verifiedPRGates:true,
    verifiedReview:true,verifiedMainCI:true,verifiedSourceTree:true,
  }));
  const evidence={mode:AP15_MODE,segments,finalChanges:AP15_POLICY_PATHS,
    verifiedFinalPRGates:true,verifiedFinalSourceTree:true,finalPolicyRequired:true,verifiedOwnerContract:true,
    reviewBase:AP15_MAIN,squashParent:AP15_MAIN,appTree:AP15_APP_TREE};
  const candidate={...good,baseline:AP15_BASE,pr:{...pr,head:{sha:HEAD,ref:AP15_BRANCH}},
    compare:{status:"ahead",total_commits:3,commits:chain.slice(1).map((sha,i)=>({sha,parents:[{sha:chain[i]}]}))},
    changes:[...AP15_PREDECESSORS.flatMap(x=>x.changes),...AP15_POLICY_PATHS],maintenanceEvidence:evidence,
    confirmation:"ULC-PRODUCTION-ONLY-APPROVED:"+SHA};
  const plan=admitV2Release(candidate);
  assert.equal(plan.sourceMode,AP15_MODE);assert.equal(plan.risk,"CRITICAL");
  assert.equal(plan.additiveMigration,undefined);
  for(const key of Object.keys(AP15_BASE))fail({...candidate,baseline:{...AP15_BASE,[key]:null}});
  for(const key of Object.keys(evidence))fail({...candidate,maintenanceEvidence:{...evidence,[key]:null}});
  for(const [i,segment] of segments.entries())for(const key of Object.keys(segment)){
    fail({...candidate,maintenanceEvidence:{...evidence,segments:segments.map((s,j)=>i===j?{...s,[key]:null}:s)}});
  }
  for(const override of [{pr},{compare},{mainCiPassed:false},{issueComments:[]},
    {issueComments:[summary(PREVIOUS)]},{confirmation:"ULC-PRODUCTION-ONLY-APPROVED"},
    {changes:candidate.changes.slice(1)},{changes:[...candidate.changes,{path:"apps/ulc-linz/appbasis.database.json",status:"M"}]},
    {maintenanceEvidence:undefined},{presentation:{}},{additiveEvidence:{}}])fail({...candidate,...override});
});

import {AP18_MODE,AP18_BRANCH,AP18_BASE,AP18_PARENT,AP18_HISTORY,AP18_FINAL_PATHS,
  AP18_CUMULATIVE_PATHS,AP18_CALENDAR_HEAD,ap18ProductionDbShape,isAp18RetiredHistory}
  from "./ulc-linz-production-only-ap18.mjs";

function ap18Fixture(){
  const finalPr=maintenancePr(1036,SHA,HEAD);
  finalPr.head.ref=AP18_BRANCH;
  const chain=[...AP18_HISTORY.map(p=>p.sha),SHA];
  const segments=AP18_HISTORY.map((pin,i)=>{
    const prior=maintenancePr(pin.number,pin.sha,pin.head);
    prior.head.ref=pin.branch;
    return {pr:prior,previousSha:i?chain[i-1]:AP18_BASE.sourceSha,tree:pin.tree,
      changes:pin.changes,verifiedPRGates:true,verifiedMainCI:true,verifiedSourceTree:true,
      verifiedReview:i===0,verifiedRetiredHistory:i>0};
  });
  return {...good,baseline:AP18_BASE,pr:finalPr,
    compare:{status:"ahead",total_commits:5,commits:chain.map((sha,i)=>({
      sha,parents:[{sha:i?chain[i-1]:AP18_BASE.sourceSha}],
    }))},changes:AP18_CUMULATIVE_PATHS,
    confirmation:"ULC-PRODUCTION-ONLY-APPROVED:"+SHA,
    maintenanceEvidence:{mode:AP18_MODE,segments,finalChanges:AP18_FINAL_PATHS,
      uniqueFinalPR:true,reviewBase:AP18_PARENT,squashParent:AP18_PARENT,
      verifiedOwnerContract:true,verifiedFinalPRGates:true,finalPolicyRequired:true,
      verifiedCalendarTree:true,verifiedFinalSourceTree:true}};
}

test("AP18 admission only accepts exact historical chain and genuine final-HEAD bot review",()=>{
  const x=ap18Fixture();
  const admitted=admitV2Release(x);
  assert.equal(admitted.sourceMode,AP18_MODE);
  assert.equal(admitted.risk,"CRITICAL");
  assert.equal(admitted.reviewed.reviewHeadSha,HEAD);
  const nope=y=>assert.throws(()=>admitV2Release(y),/STOP/);
  for(const key of Object.keys(AP18_BASE))nope({...x,baseline:{...AP18_BASE,[key]:null}});
  for(const key of ["uniqueFinalPR","verifiedOwnerContract","verifiedFinalPRGates",
    "finalPolicyRequired","verifiedCalendarTree","verifiedFinalSourceTree"])
    nope({...x,maintenanceEvidence:{...x.maintenanceEvidence,[key]:false}});
  for(const key of ["reviewBase","squashParent"])
    nope({...x,maintenanceEvidence:{...x.maintenanceEvidence,[key]:PREVIOUS}});
  nope({...x,confirmation:"ULC-PRODUCTION-ONLY-APPROVED"});
  nope({...x,mainCiPassed:false});
  nope({...x,issueComments:[]});
  nope({...x,issueComments:[{...summary(HEAD),user:{login:"martinirrgeher-cloud"}}]});
  nope({...x,issueComments:[summary(AP18_CALENDAR_HEAD)]});
  nope({...x,reviews:[{state:"CHANGES_REQUESTED"}]});
  nope({...x,comments:[{original_commit_id:HEAD}]});
  nope({...x,pr:{...x.pr,number:1037}});
  nope({...x,compare:{...x.compare,total_commits:6}});
  const mutated=structuredClone(x);
  mutated.compare.commits[2].parents[0].sha=HEAD;
  nope(mutated);
  nope({...x,changes:[...x.changes,{path:".github/workflows/evil.yml",status:"A"}]});
  nope({...x,changes:x.changes.slice(1)});
  nope({...x,maintenanceEvidence:{...x.maintenanceEvidence,
    finalChanges:[...AP18_FINAL_PATHS,{path:"apps/ulc-linz/worker/auth.ts",status:"A"}]}});
  for(let i=0;i<4;i++){
    for(const key of ["verifiedPRGates","verifiedMainCI","verifiedSourceTree",i===0?"verifiedReview":"verifiedRetiredHistory"]){
      const changed=structuredClone(x);
      changed.maintenanceEvidence.segments[i][key]=false;
      nope(changed);
    }
    const changed=structuredClone(x);
    changed.maintenanceEvidence.segments[i].tree=HEAD;
    nope(changed);
  }
  // Old unreviewed workflow history is never treated as genuine review.
  const fake=structuredClone(x);fake.maintenanceEvidence.segments[1].verifiedReview=true;
  nope(fake);
});

test("AP18 retired-workflow evidence is exact, empty, and unavailable outside the three historical PRs",()=>{
  const {segments}=ap18Fixture().maintenanceEvidence;
  for(let i=0;i<4;i++){
    const input={...segments[i],reviews:[],comments:[],issueComments:[]};
    assert.equal(isAp18RetiredHistory(input),i>0);
    for(const key of ["reviews","comments","issueComments"]){
      assert.equal(isAp18RetiredHistory({...input,[key]:[{body:"finding"}]}),false);
      assert.equal(isAp18RetiredHistory({...input,[key]:null}),false);
    }
    assert.equal(isAp18RetiredHistory({...input,previousSha:HEAD}),false);
    assert.equal(isAp18RetiredHistory({...input,changes:[]}),false);
  }
});

test("AP18 final policy requires exact canonical offline PR build on the final head",()=>{
  const checks=checkFixture();
  const gate={pr:prForChecks,checks,requirePolicy:true,requireCanonical:true};
  assert.throws(()=>verifyV2PRGates(gate),/STOP/);
  checks.canonical={inventory:{total_count:1,workflow_runs:[{
    ...checkedRun("ci",999),path:".github/workflows/ulc-linz-k03c-canonical-build.yml",
  }]},jobs:{total_count:1,jobs:[{...checkedJobs("ci",999).jobs[0],
    name:"Canonical Stage/Production Wrangler bundles (NO PROVIDER)"}]}};
  assert.equal(verifyV2PRGates(gate),true);
  checks.canonical.jobs.jobs[0].conclusion="skipped";
  assert.throws(()=>verifyV2PRGates(gate),/STOP/);
  checks.canonical.jobs.jobs[0].conclusion="success";
  checks.canonical.inventory.workflow_runs[0].head_sha=AP18_CALENDAR_HEAD;
  assert.throws(()=>verifyV2PRGates(gate),/STOP/);
});

test("AP18 exact 78-table V26 admission preserves every predecessor predicate",()=>{
  const row={database:"neondb",role:"ulc_linz_application",tables:78,options:true,
    rules:true,exceptions:true,opt_insert:true,opt_delete:true,video_objects:11,
    video_ready:true,video_backup_ready:true,selection_exists:true,selection_ready:true,
    selection_backup_ready:true,statistics_ready:true,statistics_backup_ready:true,
    role_profiles_ready:true,role_profiles_backup_ready:true};
  const proof={schema:true,structure:true,capabilities:true,exactAcl:true,calendar:true,ownerInventory:true};
  assert.equal(ap18ProductionDbShape(row,proof),78);
  for(const key of Object.keys(proof))for(const value of [false,null,undefined])
    assert.equal(ap18ProductionDbShape(row,{...proof,[key]:value}),null);
  for(const key of Object.keys(row))assert.equal(ap18ProductionDbShape({...row,[key]:null},proof),null);
  for(const tables of [76,77,79,80])assert.equal(ap18ProductionDbShape({...row,tables},proof),null);
});

import {AP18_UPLOAD,AP18_RECOVERY_BRANCH,AP18_RECOVERY_KIND,AP18_RECOVERY_PATHS,
  isAp18RecoveryGo,assertAp18RecoveryPolicy,assertAp18OriginalRun,assertAp18UploadJournal,
  assertAp18RecoveryState,assertAp18RecoveryReceipt,requiresAp18V26} from "./ulc-linz-production-only-ap18-recovery.mjs";

test("AP18 recovery binds only a new exact SHA GO and independently reviewed policy-only squash",()=>{
  const p=AP18_UPLOAD,sha="e".repeat(40),head="f".repeat(40);
  const pr={...maintenancePr(1037,sha,head),head:{...maintenancePr(1037,sha,head).head,ref:AP18_RECOVERY_BRANCH}};
  const good={sha,parents:[sha,p.sourceSha],pr,changes:AP18_RECOVERY_PATHS,treeVerified:true,prGates:true,
    review:true,mainCI:true,sourcePolicyCI:true,originalTree:p.tree,appTreeUnchanged:true};
  assert.equal(isAp18RecoveryGo("ULC-AP18-RECOVERY-APPROVED:"+sha,sha),true);
  assert.equal(isAp18RecoveryGo("ULC-AP18-RECOVERY-APPROVED:"+p.sourceSha,p.sourceSha),false);
  assert.equal(isAp18RecoveryGo("ULC-PRODUCTION-ONLY-APPROVED:"+sha,sha),false);
  assert.equal(isAp18RecoveryGo("ULC-AP18-RECOVERY-APPROVED:"+head,sha),false);
  assert.equal(assertAp18RecoveryPolicy(good),true);
  for(const key of Object.keys(good))assert.throws(()=>assertAp18RecoveryPolicy({...good,[key]:null}),/STOP/);
  assert.throws(()=>assertAp18RecoveryPolicy({...good,changes:[...good.changes,{status:"M",path:"apps/ulc-linz/worker/index.ts"}]}),/STOP/);
  assert.throws(()=>assertAp18RecoveryPolicy({...good,parents:[sha,p.sourceSha,head]}),/STOP/);
});
test("AP18 original job and expired/altered/traffic-started artifact fail closed",()=>{
  const p=AP18_UPLOAD,repo={full_name:"martinirrgeher-cloud/appbasis"},actor={login:"martinirrgeher-cloud"};
  const run={id:p.runId,head_sha:p.sourceSha,head_branch:"main",repository:repo,actor,path:".github/workflows/ulc-linz-production-only-release.yml",event:"workflow_dispatch",run_attempt:1,status:"completed",conclusion:"failure"};
  const j={id:p.jobId,run_id:p.runId,head_sha:p.sourceSha,name:"production-only-worker",run_attempt:1,status:"completed",conclusion:"failure",
    steps:[[2,"Require independent Production GO","success"],[6,"Offline Admission","success"],[7,"READ-ONLY live Production","success"],
      [8,"OFFLINE build","success"],[9,"Upload single NEW Production Worker version","success"],[10,"Immutable pre-deploy source/live fence","failure"],
      [11,"Sign independent Permanent Production-only LIVE receipt","skipped"],[12,"Preserve scrubbed permanent recovery journal","success"]]
      .map(([number,name,conclusion])=>({number,name,conclusion,status:"completed"}))};
  const artifact={id:p.artifactId,name:"ulc-permanent-production-recovery-"+p.runId,digest:p.artifactDigest,expired:false,size_in_bytes:515,
    workflow_run:{id:p.runId,head_sha:p.sourceSha,head_branch:"main"}};
  const good={run,jobs:{total_count:1,jobs:[j]},artifact};
  assert.equal(assertAp18OriginalRun(good),true);
  for(const key of Object.keys(run))assert.throws(()=>assertAp18OriginalRun({...good,run:{...run,[key]:null}}),/STOP/);
  for(const key of Object.keys(artifact))assert.throws(()=>assertAp18OriginalRun({...good,artifact:{...artifact,[key]:null}}),/STOP/);
  for(const [i,s] of j.steps.entries())assert.throws(()=>assertAp18OriginalRun({...good,jobs:{total_count:1,jobs:[{...j,steps:j.steps.map((v,k)=>k===i?{...s,conclusion:"cancelled"}:v)}]}}),/STOP/);
  const journal={schema:1,kind:"ulc-permanent-production-recovery",worker:"appbasis-ulc-linz-production",phase:"uploaded",runId:p.runId,
    sourceSha:p.sourceSha,previousProductionVersion:p.previousVersion,stageVersion:p.stageVersion,newProductionVersion:p.version,
    bundleDigest:p.bundleDigest,backupRunId:p.backupRunId,receiptId:null,observedAt:p.observedAt};
  assert.equal(assertAp18UploadJournal(journal),true);
  for(const key of Object.keys(journal))assert.throws(()=>assertAp18UploadJournal({...journal,[key]:"drift"}),/STOP/);
  for(const phase of ["traffic-switch-started","traffic-command-returned","live-verified","receipt-signed"])assert.throws(()=>assertAp18UploadJournal({...journal,phase}),/STOP/);
  assert.throws(()=>assertAp18UploadJournal({...journal,unknown:true}),/STOP/);
});
test("AP18 recovery reuses only the verified original version and signs original source, not policy",()=>{
  const p=AP18_UPLOAD,sha="e".repeat(40),repo={full_name:"martinirrgeher-cloud/appbasis"},actor={login:"martinirrgeher-cloud"};
  const preflight={releaseSha:sha,recoveryPolicySha:sha,targetSourceSha:p.sourceSha,reviewedSourceSha:p.reviewedHead,
    sourceMode:AP18_MODE,phase:"preflight",baselineSha:AP18_BASE.sourceSha,backupRunId:p.backupRunId,productionVersion:p.previousVersion,stageVersion:p.stageVersion};
  assert.equal(assertAp18RecoveryState(preflight,{policySha:sha,phase:"preflight"}),true);
  const upload={...preflight,phase:"uploaded",newVersion:p.version,bundleDigest:p.bundleDigest,originalUploadVerified:true};
  assert.equal(assertAp18RecoveryState(upload,{policySha:sha,phase:"uploaded"}),true);
  for(const key of Object.keys(upload))assert.throws(()=>assertAp18RecoveryState({...upload,[key]:null},{policySha:sha,phase:"uploaded"}),/STOP/);
  assert.throws(()=>assertAp18RecoveryState(upload,{policySha:sha,phase:"deployed"}),/STOP/);
  const baseline={sourceSha:p.sourceSha,productionVersion:p.version,environment:"ulc-linz-production-only-evidence",deploymentReceiptId:99,runId:100};
  const payload={kind:AP18_RECOVERY_KIND,mainSha:p.sourceSha,productionVersion:p.version,priorProductionVersion:p.previousVersion,stageVersion:p.stageVersion,
    sourceReviewedSha:p.reviewedHead,bundleDigest:p.bundleDigest,originalFailedRunId:p.runId,originalArtifactDigest:p.artifactDigest,workerUploads:0,
    productionTrafficChanges:1,stageUnchanged:true,databaseWrites:0,roleChanges:0,secretChanges:0,stageTrafficChanges:0,prodIngressWorkersDev:true,
    existingBackupRunId:p.backupRunId,recoveryPolicySha:sha,runId:100};
  const bot={login:"github-actions[bot]"},receipt={id:99,sha:p.sourceSha,environment:baseline.environment,creator:bot,payload};
  const run={id:100,head_sha:sha,head_branch:"main",path:".github/workflows/ulc-linz-production-only-release.yml",actor,repository:repo,status:"completed",conclusion:"success",run_attempt:1,event:"workflow_dispatch"};
  const job={name:"production-only-worker",run_attempt:1,conclusion:"success",steps:[
    ["READ-ONLY live Production","success"],["OFFLINE build","skipped"],["Upload single NEW Production Worker version","skipped"],
    ["AP18 verify existing upload","success"],["Immutable pre-deploy source/live fence","success"],["Sign independent Permanent Production-only LIVE receipt","success"]
  ].map(([name,conclusion])=>({name,conclusion,status:"completed"}))};
  const evidence={plan:{baseline},receipt,statuses:[{state:"success",creator:bot}],run,jobs:{total_count:1,jobs:[job]}};
  assert.equal(assertAp18RecoveryReceipt(evidence),true);
  // The actual signed recovery baseline is restored after policy-only source
  // admission; the next ordinary release must still use strict V26 readiness.
  const followup={baseline,sourceMode:"reviewed-app-only",admissionPolicySha:sha};
  const sourceAncestor=(a,b)=>{
    assert.equal(a,p.sourceSha);
    assert.equal(b,baseline.sourceSha);
    return p.sourceSha;
  };
  assert.equal(requiresAp18V26(followup,sourceAncestor),true);
  // A later ordinary signed receipt still descends from the original AP18
  // source; V26 readiness must not disappear when its receipt kind changes.
  const nextSha="d".repeat(40);
  assert.equal(requiresAp18V26({...followup,baseline:{...baseline,sourceSha:nextSha}},(a,b)=>{
    assert.equal(a,p.sourceSha);assert.equal(b,nextSha);return p.sourceSha;
  }),true);
  assert.equal(requiresAp18V26({baseline:AP18_BASE,sourceMode:"reviewed-app-only"},()=>AP18_BASE.sourceSha),false);
  assert.equal(requiresAp18V26({baseline:AP18_BASE,sourceMode:AP18_MODE},()=>{throw Error("unexpected lookup");}),true);
  for(const ancestor of [null,"",p.sourceSha+"\n"+nextSha])
    assert.throws(()=>requiresAp18V26(followup,()=>ancestor),/STOP/);
  assert.throws(()=>requiresAp18V26({...followup,baseline:null},sourceAncestor),/STOP/);

  for(const key of Object.keys(payload))assert.throws(()=>assertAp18RecoveryReceipt({...evidence,receipt:{...receipt,payload:{...payload,[key]:null}}}),/STOP/);
  assert.throws(()=>assertAp18RecoveryReceipt({...evidence,receipt:{...receipt,sha}}),/STOP/);
  assert.throws(()=>assertAp18RecoveryReceipt({...evidence,run:{...run,head_sha:p.sourceSha}}),/STOP/);
  for(const [i,s] of job.steps.entries())assert.throws(()=>assertAp18RecoveryReceipt({...evidence,jobs:{total_count:1,jobs:[{...job,steps:job.steps.map((v,k)=>i===k?{...s,conclusion:"cancelled"}:v)}]}}),/STOP/);
});

import "./ulc-linz-production-only-v27.test.mjs";

import {reviewInventoryDigest,AP20_POLICY_PATH,AP20_WORKFLOW_PATH,AP20_RECORDER_PATH} from "./ulc-linz-production-only-ap20.mjs";
import {ap20DecisionFixture} from "./ulc-linz-production-only-ap20.test.mjs";
test("AP20 automatic runner reads real Git trees, exact squash, structural patch and durable API evidence",async()=>{
 const dir=mkdtempSync(join(tmpdir(),"ulc-ap20-"));
 const g=(...args)=>{const child=spawnSync("git",args,{cwd:dir,encoding:"utf8"});
   assert.equal(child.status,0,child.stderr||String(child.error));return child.stdout.trim();};
 const path="apps/ulc-linz/src/styles.css";
 try{
  g("init","-q","-b","main");g("config","user.email","fixture@example.invalid");g("config","user.name","Fixture");
  mkdirSync(join(dir,"tooling"),{recursive:true});mkdirSync(join(dir,"apps/ulc-linz/src"),{recursive:true});
  writeFileSync(join(dir,path),".toolbar { gap:8px; padding:2px; }\n");
  g("add","-A");g("commit","-qm","Before policy");const old=g("rev-parse","HEAD");
  mkdirSync(join(dir,".github/workflows"),{recursive:true});
  for(const entry of [AP20_POLICY_PATH,AP20_WORKFLOW_PATH,AP20_RECORDER_PATH])writeFileSync(join(dir,entry),"// fixture policy\n");g("add","-A");g("commit","-qm","Reviewed policy");
  const previousSha=g("rev-parse","HEAD");g("checkout","-qb","feature");
  writeFileSync(join(dir,path),".toolbar { gap:6px; padding:2px; }\n");g("add","-A");g("commit","-qm","Feature");
  const headSha=g("rev-parse","HEAD");g("update-ref","refs/pull/42/head",headSha);
  g("checkout","-q","main");g("merge","--squash","feature");g("commit","-qm","Squash");
  const mergedSha=g("rev-parse","HEAD");
  const p={number:42,merged:true,created_at:"2026-12-24T09:00:00Z",merged_at:"2026-12-24T11:00:00Z",
    merge_commit_sha:mergedSha,base:{ref:"main"},head:{sha:headSha,
      repo:{full_name:"martinirrgeher-cloud/appbasis",owner:{login:"martinirrgeher-cloud"}}},
    user:{login:"martinirrgeher-cloud"}};
  const inventory=[{path,status:"M",beforeSha:g("rev-parse",previousSha+":"+path),
    afterSha:g("rev-parse",mergedSha+":"+path),beforeMode:"100644",afterMode:"100644"}];
  const assessment={prNumber:42,baseSha:previousSha,headSha,
    inventorySha256:reviewInventoryDigest({baseSha:previousSha,headSha,changes:inventory}),diffReviewed:true,
    authorizationChanged:false,dataAccessChanged:false,dataWriteChanged:false,schemaChanged:false,
    securityControlsChanged:false,releasePolicyChanged:false,testProtectionReduced:false,uncertainScope:false};
  const request={pr:p,previousSha,mergedSha,targetSha:mergedSha,files:[{path,status:"M"}],verifiedPRGates:true,
    reviews:[],comments:[],issueComments:[{id:1,user:{login:"martinirrgeher-cloud",type:"User"},author_association:"OWNER",
      created_at:"2026-12-24T10:00:00Z",updated_at:"2026-12-24T10:00:00Z",
      body:"<!-- ulc-ap20-scope:v2 "+JSON.stringify(assessment)+" -->"}],
    runGit:g,readBlob:blob=>readExactAp20BlobText(blob,{cwd:dir}),fetchPullRef:ref=>g("fetch","--no-tags","--refmap=",".",ref)};
  request.decision=ap20DecisionFixture(p,previousSha,request.issueComments[0]);
  const d=request.decision;
  const mockGithub=async path=>{
    if(path.includes("/statuses?"))return d.statuses;
    if(path.includes("/runs?"))return {total_count:d.runs.length,workflow_runs:d.runs};
    if(path.includes("/jobs?"))return {total_count:d.jobs.length,jobs:d.jobs};
    if(path.includes("/comments?"))return request.issueComments;
    if(path.includes("/pulls?"))return [{merge_commit_sha:previousSha,base:{ref:"main"},merged_at:d.baseMergedAt}];
    if(path.startsWith("/actions/workflows/"))return {id:d.workflowId,state:"active",path:AP20_WORKFLOW_PATH};
    throw Error(path);
  };
  const route={...request,baseline:{...baseline,sourceSha:previousSha},sha:mergedSha,
    compare:{status:"ahead",total_commits:1,commits:[{sha:mergedSha}]},changes:request.files,
    postV27Maintenance:true,declarations:[],mainCiPassed:true,verifiedFinalPRGates:true,
    readText:(commit,path)=>readExactAp20BlobText(g("rev-parse",commit+":"+path),{cwd:dir}),github:mockGithub};
  const selected=await selectAutomaticReviewRoute(route);
  const evidence=selected.ap20Review;
  assert.equal(selected.presentation,undefined);
  assert.equal(requiresIndependentReview(request.files,{[path]:{before:route.readText(previousSha,path),after:route.readText(mergedSha,path)}}),false);
  assert.equal(evidence?.verifiedTree,true);
  assert.equal(await resolveAp20ReviewEvidence({...request,eligible:false,github:()=>{throw Error("must not read");}}),undefined);
  const candidate={baseline:{...baseline,sourceSha:previousSha},mainSha:mergedSha,pr:p,compare:{status:"ahead",total_commits:1,commits:[{sha:mergedSha}]},
    changes:request.files,ap20Review:evidence,reviews:[],comments:[],issueComments:request.issueComments,mainCiPassed:true};
  assert.equal(admitV2Release(candidate).reviewBasis,"verified-ap20-exact-scope");
  // No AP20 history: unchanged historical exception remains available. A
  // negative status, pending/failed run, or unavailable inventory cannot
  // become a historical waiver merely by removing the marker.
  const hidden={...route,issueComments:[],github:async key=>key.includes("/comments?")?[]:mockGithub(key)};
  const originalStatuses=d.statuses,originalRuns=d.runs;
  d.statuses=[];d.runs=[];
  const legacy=await selectAutomaticReviewRoute(hidden);
  assert.equal(legacy.presentation?.ap20HistoryClear,true);
  assert.equal(admitV2Release({...candidate,ap20Review:undefined,presentation:legacy.presentation,issueComments:[]}).reviewBasis,"verified-layout-diff");
  assert.throws(()=>admitV2Release({...candidate,ap20Review:undefined,presentation:legacy.presentation}),/STOP/);
  for(const status of ["queued","in_progress","completed"]){
    d.runs=[{...originalRuns[0],status,conclusion:status==="completed"?"failure":null}];
    assert.deepEqual(await selectAutomaticReviewRoute(hidden),{});
  }
  d.runs=[];d.statuses=[{...originalStatuses[0],state:"failure"}];
  assert.deepEqual(await selectAutomaticReviewRoute(hidden),{});
  // R1: the exact same mechanical CSS proof is required with an authentic
  // independent review, but AP20 history is no longer a prerequisite.
  // A stale/failed/missing review never converts a veto into a waiver.
  const independentReport=summary(headSha);
  const reviewCases=[[],request.issueComments];
  for(const ownerComments of reviewCases){
    for(const history of [[],[{...originalStatuses[0],state:"failure"}]]){
      d.statuses=history;
      const independentlyReviewedComments=[...ownerComments,independentReport];
      const independentlyReviewedRoute={...route,issueComments:independentlyReviewedComments,
        github:()=>{throw Error("independent CSS review must not need AP20 history");}};
      const selectedReview=await selectAutomaticReviewRoute(independentlyReviewedRoute);
      assert.equal(selectedReview.ap20Review,undefined);
      assert.equal(selectedReview.presentation?.verifiedTree,true);
      assert.equal(selectedReview.presentation?.ap20HistoryClear,false);
      const reviewedCandidate={...candidate,ap20Review:undefined,presentation:selectedReview.presentation,
        issueComments:independentlyReviewedComments};
      const independentlyAdmitted=admitV2Release(reviewedCandidate);
      assert.equal(independentlyAdmitted.sourceMode,"reviewed-app-only");
      assert.equal(independentlyAdmitted.reviewBasis,undefined);
      // The exact independent review is mandatory for this proof when the
      // AP20 absence proof is false, even if somebody supplies the proof.
      assert.throws(()=>admitV2Release({...reviewedCandidate,issueComments:ownerComments}),/STOP/);
      assert.throws(()=>admitV2Release({...reviewedCandidate,issueComments:[...ownerComments,summary(previousSha)]}),/STOP/);
      assert.throws(()=>admitV2Release({...reviewedCandidate,presentation:{...selectedReview.presentation,verifiedTree:false}}),/STOP/);
      assert.throws(()=>admitV2Release({...reviewedCandidate,presentation:{...selectedReview.presentation,verifiedPRGates:false}}),/STOP/);
      assert.throws(()=>admitV2Release({...reviewedCandidate,presentation:{...selectedReview.presentation,
        sources:{[path]:{before:route.readText(previousSha,path),after:".toolbar { display:none; }"}}}}),/STOP/);
    }
  }
  d.statuses=[{...originalStatuses[0],state:"failure"}];
  assert.deepEqual(await selectAutomaticReviewRoute(hidden),{});
  assert.deepEqual(await selectAutomaticReviewRoute({...hidden,issueComments:[summary(previousSha)]}),{});
  d.statuses=[];
  assert.deepEqual(await selectAutomaticReviewRoute({...hidden,github:async key=>key.includes("/runs?")?{total_count:1000,workflow_runs:[]}:hidden.github(key)}),{});
  d.statuses=originalStatuses;d.runs=originalRuns;

  // With newer veto deleted from the PR discussion, the immutable status
  // remains. Both actual adapter and final admission must now deny.
  d.statuses.push({...d.statuses[0],id:777,state:"failure"});
  assert.deepEqual(await selectAutomaticReviewRoute(route),{});
  assert.throws(()=>admitV2Release({...candidate,ap20Review:undefined}),/STOP/);
  d.statuses.pop();
  assert.equal(readAp20ReviewEvidence(request)?.verifiedTree,true);
  assert.equal(readAp20ReviewEvidence({...request,previousSha:old}),undefined);
  assert.equal(readAp20ReviewEvidence({...request,targetSha:old}),undefined);
  assert.equal(readAp20ReviewEvidence({...request,verifiedPRGates:false}),undefined);
  // The external independent review is a distinct, owner-confirmed lane:
  // real retained PR tree, pre-merge comment, immutable squash message and
  // completed adverse AP20 event (which can never waive independent review).
  const manualComment={...request.issueComments[0],id:99,body:"<!-- ulc-independent-review:v1 "+
    JSON.stringify({prNumber:p.number,baseSha:previousSha,headSha,provider:"codex-chat",verdict:"PASS",
      independent:true,noOpenFindings:true,ownerConfirmed:true})+" -->\n\nIndependent Codex review of "+headSha+"; no open findings.\nREVIEW PASS"};
  const pin=externalReviewPin({prNumber:p.number,baseSha:previousSha,headSha,comment:manualComment});
  const manualMerged=g("commit-tree",g("rev-parse",mergedSha+"^{tree}"),"-p",previousSha,"-m","Manual external review\n\n"+pin);
  const manualPr={...p,merge_commit_sha:manualMerged,merged_by:{login:"martinirrgeher-cloud",type:"User"}};
  const manualDecision=ap20DecisionFixture(manualPr,previousSha,manualComment);
  Object.assign(manualDecision.statuses[0],{state:"failure",description:"AP20 adverse owner event (permanent veto)"});
  const manualAPI=async key=>{
    if(key.includes("/statuses?"))return manualDecision.statuses;
    if(key.includes("/runs?"))return {total_count:manualDecision.runs.length,workflow_runs:manualDecision.runs};
    if(key.includes("/jobs?"))return {total_count:1,jobs:manualDecision.jobs};
    if(key.includes("/pulls?"))return [{merge_commit_sha:previousSha,base:{ref:"main"},merged_at:manualDecision.baseMergedAt}];
    if(key.includes("/comments?"))return [manualComment];
    if(key.startsWith("/actions/workflows/"))return {id:manualDecision.workflowId,state:"active",path:AP20_WORKFLOW_PATH};
    throw Error(key);
  };
  const manualRequest={...request,pr:manualPr,mergedSha:manualMerged,issueComments:[manualComment],
    readMessage:sha=>readExactMergeMessage(sha,{cwd:dir}),github:manualAPI};
  const manualProof=await readExternalReviewEvidence(manualRequest);
  assert.equal(manualProof?.verifiedTree,true);
  assert.equal(manualProof.bootstrap,false);
  const manualRoute={...route,...manualRequest,sha:manualMerged,externalReview:manualProof,
    compare:{status:"ahead",total_commits:1,commits:[{sha:manualMerged}]}};
  const manualSelected=await selectAutomaticReviewRoute(manualRoute);
  assert.equal(manualSelected.presentation?.verifiedTree,true);
  assert.equal(manualSelected.presentation?.ap20HistoryClear,false);
  const manualCandidate={...candidate,pr:manualPr,mainSha:manualMerged,compare:manualRoute.compare,
    issueComments:[manualComment],ap20Review:undefined,externalReview:manualProof,presentation:manualSelected.presentation};
  assert.equal(admitV2Release(manualCandidate).reviewBasis,"owner-confirmed-independent-codex-chat");
  assert.equal(verifyV2SourceChainReview({pr:manualPr,previousSha,mergedSha:manualMerged,externalReview:manualProof,
    reviews:[],comments:[],issueComments:[manualComment]}),true);
  // Both observed formatting failures must survive the actual Git squash,
  // immutable owner witness and production admission composition.
  const [manualHeader,manualReport]=manualComment.body.split("\n\n");
  for(const body of [manualComment.body.replaceAll("\n","\r\n"),
    manualHeader+"REVIEW PASS\n\n"+manualReport.replace(/\nREVIEW PASS$/,"")]){
    const formattedComment={...manualComment,body};
    const formattedPin=externalReviewPin({prNumber:p.number,baseSha:previousSha,headSha,comment:formattedComment});
    assert.notEqual(formattedPin,pin);
    const formattedMerged=g("commit-tree",g("rev-parse",mergedSha+"^{tree}"),"-p",previousSha,"-m","Formatted external review\n\n"+formattedPin);
    const formattedPr={...manualPr,merge_commit_sha:formattedMerged};
    const formattedRequest={...manualRequest,pr:formattedPr,mergedSha:formattedMerged,issueComments:[formattedComment],
      github:async key=>key.includes("/comments?")?[formattedComment]:manualAPI(key)};
    const formattedProof=await readExternalReviewEvidence(formattedRequest);
    assert.equal(formattedProof?.verifiedTree,true);
    const requestWithReview={pr:formattedPr,previousSha,mergedSha:formattedMerged,externalReview:formattedProof,
      reviews:[],comments:[],issueComments:[formattedComment]};
    assert.equal(verifyV2SourceChainReview(requestWithReview),true);
    // Format normalization may never change the byte-exact message pin or
    // authorize swapping an owner comment for a semantically equal body.
    assert.equal(verifyV2SourceChainReview({...requestWithReview,issueComments:[manualComment]}),false);
    assert.equal(verifyV2SourceChainReview({...requestWithReview,externalReview:{...formattedProof,mergeMessage:pin}}),false);
    assert.equal(verifyV2SourceChainReview({...requestWithReview,
      issueComments:[{...formattedComment,updated_at:"2026-12-24T10:01:00Z"}]}),false);
  }
  for(const override of [{externalReview:undefined},{externalReview:{...manualProof,verifiedPRGates:false}},
    {externalReview:{...manualProof,mergeMessage:pin+"-changed"}},
    {externalReview:{...manualProof,decision:undefined}},
    {issueComments:[]},{issueComments:[{...manualComment,id:100}]},
    {issueComments:[{...manualComment,body:manualComment.body+" edited"}]},
    {issueComments:[{...manualComment,updated_at:"2026-12-24T10:01:00Z"}]},
    {issueComments:[{...manualComment,author_association:"MEMBER"}]},
    {issueComments:[{...manualComment,user:{login:"other",type:"User"}}]},
    {issueComments:[manualComment,{...manualComment,id:101,body:"withdrawn"}]},
    {issueComments:[manualComment,{...summary(headSha),body:summary(headSha).body.replace('"completed"','"failed"')}]},
    {pr:{...manualPr,merged_by:{login:"other",type:"User"}}},
    {reviews:[{state:"CHANGES_REQUESTED"}]},{comments:[{original_commit_id:headSha}]},
    {mainCiPassed:false}])assert.throws(()=>admitV2Release({...manualCandidate,...override}),/STOP/);
  manualDecision.statuses.push({...manualDecision.statuses[0],id:808});
  const revokedExternal=await readExternalReviewEvidence(manualRequest);
  assert.equal(verifyV2SourceChainReview({pr:manualPr,previousSha,mergedSha:manualMerged,externalReview:revokedExternal,
    reviews:[],comments:[],issueComments:[manualComment]}),false);
  manualDecision.statuses.pop();
  // The original AP20 introduction has no Main recorder yet. The exception
  // is only a witness bootstrap, never a self-exemption or a generic backdoor.
  const bp="648e5ea9093e6b362b3e8ef0b30106ef2f9e5cbe",bootstrapPr={...manualPr,number:1048};
  const bootstrapComment={...manualComment,body:manualComment.body.replace('"prNumber":42','"prNumber":1048').replace(previousSha,bp)};
  const bootstrapProof={...manualProof,baseSha:bp,bootstrap:true,decision:undefined,
    mergeMessage:externalReviewPin({prNumber:1048,baseSha:bp,headSha,comment:bootstrapComment})};
  const bootstrapRequest={pr:bootstrapPr,previousSha:bp,mergedSha:manualMerged,issueComments:[bootstrapComment],evidence:bootstrapProof};
  assert.equal(verifyOwnerConfirmedReview(bootstrapRequest),true);
  assert.equal(verifyOwnerConfirmedReview({...bootstrapRequest,pr:{...bootstrapPr,number:1049}}),false);
  assert.equal(verifyOwnerConfirmedReview({...bootstrapRequest,evidence:{...bootstrapProof,bootstrap:false}}),false);

  // Actual second Git squash and separate API proof feed the cumulative
  // automatic adapter and the same release admission as the live runner.
  // A second spacing-only update to the same already-reviewed CSS source.
  g("checkout","-qb","feature2");
  writeFileSync(join(dir,path),".toolbar { gap:4px; padding:2px; }\n");
  g("add","-A");g("commit","-qm","Feature2");const head2=g("rev-parse","HEAD");g("update-ref","refs/pull/43/head",head2);
  g("checkout","-q","main");g("merge","--squash","feature2");g("commit","-qm","Squash2");const merged2=g("rev-parse","HEAD");
  const p2={...p,number:43,created_at:"2026-12-24T11:10:00Z",merged_at:"2026-12-24T13:00:00Z",merge_commit_sha:merged2,head:{...p.head,sha:head2}};
  const i2=[{...inventory[0],beforeSha:inventory[0].afterSha,afterSha:g("rev-parse",merged2+":"+path)}];
  const a2={...assessment,prNumber:43,baseSha:mergedSha,headSha:head2,inventorySha256:reviewInventoryDigest({baseSha:mergedSha,headSha:head2,changes:i2})};
  const c2={...request.issueComments[0],id:2,created_at:"2026-12-24T12:00:00Z",updated_at:"2026-12-24T12:00:00Z",body:"<!-- ulc-ap20-scope:v2 "+JSON.stringify(a2)+" -->"};
  const d2=ap20DecisionFixture(p2,mergedSha,c2);
  const r2={...request,pr:p2,previousSha:mergedSha,mergedSha:merged2,targetSha:merged2,issueComments:[c2],decision:d2};
  const api2=async route=>{
    if(route.includes("/statuses?"))return [...d2.statuses,...d.statuses.map(x=>({...x,id:600}))];
    if(route.includes("/runs?"))return {total_count:1,workflow_runs:d2.runs};
    if(route.includes("/jobs?"))return {total_count:1,jobs:d2.jobs};
    if(route.includes("/pulls?"))return [{merge_commit_sha:mergedSha,base:{ref:"main"},merged_at:p.merged_at}];
    if(route.includes("/comments?"))return [c2];
    if(route.startsWith("/actions/workflows/"))return {id:d2.workflowId,state:"active",path:AP20_WORKFLOW_PATH};
    throw Error(route);
  };
  const predecessorRoute={...request,targetSha:merged2,postV27Maintenance:true,declarations:[],oldMainCi:true,github:mockGithub};
  const e1=await selectAutomaticPredecessorReview(predecessorRoute);
  assert.equal(await selectAutomaticPredecessorReview({...predecessorRoute,oldMainCi:false}),undefined);
  const cumulativeRoute={...route,...r2,sha:merged2,github:api2,compare:{status:"ahead",total_commits:2,commits:[{sha:mergedSha},{sha:merged2}]},
    maintenanceEvidence:{mode:"reviewed-bounded-app-chain",finalChanges:request.files}};
  const e2=(await selectAutomaticReviewRoute(cumulativeRoute)).ap20Review;
  assert.equal(e1?.verifiedTree,true);assert.equal(e2?.verifiedTree,true);
  const segment={pr:p,previousSha,changes:request.files,verifiedPRGates:true,verifiedMainCI:true,verifiedSourceTree:true,verifiedReview:false,
    ap20Review:{reviewEvidence:e1,reviews:[],comments:[],issueComments:request.issueComments}};
  const chain={...candidate,mainSha:merged2,pr:p2,compare:{status:"ahead",total_commits:2,commits:[{sha:mergedSha},{sha:merged2}]},
    ap20Review:e2,issueComments:[c2],maintenanceEvidence:{mode:"reviewed-bounded-app-chain",segments:[segment],finalChanges:request.files}};
  assert.equal(admitV2Release(chain).reviewBasis,"verified-ap20-exact-scope");
  d.statuses.push({...d.statuses[0],id:778,state:"failure"});
  const revoked=await selectAutomaticPredecessorReview(predecessorRoute);
  assert.equal(revoked,undefined);assert.throws(()=>admitV2Release({...chain,maintenanceEvidence:{...chain.maintenanceEvidence,segments:[{...segment,ap20Review:revoked}]}}),/STOP/);
  // Real Git blobs with an extra leading or trailing source byte must
  // not qualify just because the spacing change itself is permitted.
  for(const [index,bad] of [" .toolbar { gap:3px; padding:2px; }\n",".toolbar { gap:3px; padding:2px; }\n\n",
    Buffer.concat([Buffer.from(".toolbar { gap:3px; padding:2px; }\n"),Buffer.from([0xff])])].entries()){
    g("checkout","-qb","bad"+index,merged2);
    writeFileSync(join(dir,path),bad);g("add","-A");g("commit","-qm","Extra source byte");
    const badHead=g("rev-parse","HEAD");g("update-ref","refs/pull/44/head",badHead);
    g("checkout","-q","main");g("reset","--hard",merged2);g("merge","--squash","bad"+index);g("commit","-qm","Bad squash");
    const badSha=g("rev-parse","HEAD");
    const badPr={...p2,number:44,head:{...p2.head,sha:badHead},merge_commit_sha:badSha};
    const badInv=[{...i2[0],beforeSha:i2[0].afterSha,afterSha:g("rev-parse",badSha+":"+path)}];
    const badAssessment={...a2,prNumber:44,baseSha:merged2,headSha:badHead,inventorySha256:reviewInventoryDigest({baseSha:merged2,headSha:badHead,changes:badInv})};
    const badComment={...c2,body:"<!-- ulc-ap20-scope:v2 "+JSON.stringify(badAssessment)+" -->"};
    const badDecision=ap20DecisionFixture(badPr,merged2,badComment);
    const badRequest={...r2,pr:badPr,previousSha:merged2,mergedSha:badSha,targetSha:badSha,issueComments:[badComment],decision:badDecision};
    assert.equal(readAp20ReviewEvidence(badRequest),undefined);
    const badApi=async key=>{
      if(key.includes("/statuses?"))return badDecision.statuses;
      if(key.includes("/runs?"))return {total_count:1,workflow_runs:badDecision.runs};
      if(key.includes("/jobs?"))return {total_count:1,jobs:badDecision.jobs};
      if(key.includes("/pulls?"))return [{merge_commit_sha:merged2,base:{ref:"main"},merged_at:badDecision.baseMergedAt}];
      if(key.includes("/comments?"))return [badComment];
      if(key.startsWith("/actions/workflows/"))return {id:badDecision.workflowId,state:"active",path:AP20_WORKFLOW_PATH};
      throw Error(key);
    };
    assert.deepEqual(await selectAutomaticReviewRoute({...route,...badRequest,sha:badSha,
      baseline:{...baseline,sourceSha:merged2},compare:{status:"ahead",total_commits:1,commits:[{sha:badSha}]},github:badApi}),{});
  }
  g("update-ref","refs/pull/42/head",previousSha);
  assert.throws(()=>readAp20ReviewEvidence(request),/retained reviewed PR ref SHA differs/);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test("E1: actual cumulative app predecessor reads independent external proof without ops maintenance",async()=>{
 const dir=mkdtempSync(join(tmpdir(),"ulc-ap20-e1-"));
 const g=(...args)=>{const child=spawnSync("git",args,{cwd:dir,encoding:"utf8"});
   assert.equal(child.status,0,child.stderr||String(child.error));return child.stdout.trim();};
 const path="apps/ulc-linz/worker/start-help-ui.ts";
 const owner={login:"martinirrgeher-cloud",type:"User"},repo={full_name:"martinirrgeher-cloud/appbasis",owner:{login:owner.login}};
 try{
  g("init","-q","-b","main");g("config","user.email","fixture@example.invalid");g("config","user.name","Fixture");
  mkdirSync(join(dir,"tooling"),{recursive:true});mkdirSync(join(dir,".github/workflows"),{recursive:true});
  mkdirSync(join(dir,"apps/ulc-linz/worker"),{recursive:true});
  for(const entry of [AP20_POLICY_PATH,AP20_WORKFLOW_PATH,AP20_RECORDER_PATH])writeFileSync(join(dir,entry),"// previously reviewed policy\n");
  writeFileSync(join(dir,path),'export const title = "Help";\n');
  g("add","-A");g("commit","-qm","Signed baseline");const base=g("rev-parse","HEAD");
  g("checkout","-qb","external");
  writeFileSync(join(dir,path),'export const title = "Hilfe";\n');g("add","-A");g("commit","-qm","External review app update");
  const headA=g("rev-parse","HEAD");g("update-ref","refs/pull/45/head",headA);
  const c={id:100,user:owner,author_association:"OWNER",created_at:"2026-12-24T10:00:00Z",updated_at:"2026-12-24T10:00:00Z",
    body:"<!-- ulc-independent-review:v1 "+JSON.stringify({prNumber:45,baseSha:base,headSha:headA,
      provider:"codex-chat",verdict:"PASS",independent:true,noOpenFindings:true,ownerConfirmed:true})+
      " -->\n\nIndependent Codex review of "+headA+"; no open findings.\nREVIEW PASS"};
  const pin=externalReviewPin({prNumber:45,baseSha:base,headSha:headA,comment:c});
  const mergedA=g("commit-tree",g("rev-parse",headA+"^{tree}"),"-p",base,"-m","External squash\n\n"+pin);
  const pA={number:45,merged:true,created_at:"2026-12-24T09:00:00Z",merged_at:"2026-12-24T11:00:00Z",
    merge_commit_sha:mergedA,base:{ref:"main"},head:{sha:headA,repo},user:owner,merged_by:owner};
  const decision=ap20DecisionFixture(pA,base,c);
  Object.assign(decision.statuses[0],{state:"failure",description:"AP20 adverse owner event (permanent veto)"});
  const api=async key=>{
    if(key.includes("/statuses?"))return decision.statuses;
    if(key.includes("/runs?"))return {total_count:decision.runs.length,workflow_runs:decision.runs};
    if(key.includes("/jobs?"))return {total_count:1,jobs:decision.jobs};
    if(key.includes("/pulls?"))return [{merge_commit_sha:base,base:{ref:"main"},merged_at:decision.baseMergedAt}];
    if(key.includes("/comments?"))return [c];
    if(key.startsWith("/actions/workflows/"))return {id:decision.workflowId,state:"active",path:AP20_WORKFLOW_PATH};
    throw Error(key);
  };
  g("checkout","-qb","bot-reviewed",mergedA);
  writeFileSync(join(dir,path),'export const title = "Weitere Hilfe";\n');g("add","-A");g("commit","-qm","Bot review app update");
  const headB=g("rev-parse","HEAD");g("update-ref","refs/pull/46/head",headB);
  const mergedB=g("commit-tree",g("rev-parse",headB+"^{tree}"),"-p",mergedA,"-m","Bot squash");
  const pB={...pA,number:46,created_at:"2026-12-24T11:10:00Z",merged_at:"2026-12-24T13:00:00Z",
    merge_commit_sha:mergedB,head:{sha:headB,repo}};
  const priorChanges=readChangedPaths(base+".."+mergedA,g),finalChanges=readChangedPaths(mergedA+".."+mergedB,g);
  const cumulativeChanges=readChangedPaths(base+".."+mergedB,g);
  assert.deepEqual(priorChanges,[{path,status:"M"}]);
  assert.deepEqual(finalChanges,[{path,status:"M"}]);
  // Use the production-selected independent predecessor path, not a
  // fabricated verifiedReview:true or an externally supplied eligible flag.
  const input={maintenanceCandidate:true,postV27Maintenance:true,reconciled:false,opsCandidate:false,
    declarations:[],oldMainCi:true,pr:pA,previousSha:base,mergedSha:mergedA,files:priorChanges,
    verifiedPRGates:true,reviews:[],comments:[],issueComments:[c],runGit:g,
    fetchPullRef:ref=>g("fetch","--no-tags","--refmap=",".",ref),
    readMessage:sha=>readExactMergeMessage(sha,{cwd:dir}),github:api};
  const verifiedReview=await selectAutomaticIndependentPredecessorReview(input);
  assert.equal(verifiedReview,true);
  // Same adapter still supports ops chains, skips all legacy modes, and
  // does not request another review when a canonical bot PASS already exists.
  assert.equal(await selectAutomaticIndependentPredecessorReview({...input,opsCandidate:true}),true);
  assert.equal(await selectAutomaticIndependentPredecessorReview({...input,issueComments:[summary(headA)],
    github:()=>{throw Error("bot PASS must not read external evidence")}}),true);
  for(const flag of ["ap18Candidate","ap15Candidate","ap14Candidate","ap13Recovery","ap12Candidate",
    "v27Candidate","v3Candidate","v3CoordinatedCandidate","reviewedRetirementCandidate","f11Candidate",
    "vl05Candidate","f3Candidate","f31RetryCandidate","f2Candidate","ap57Candidate","v24BootstrapCandidate",
    "additiveBootstrapCandidate","reconciled"]){
    assert.equal(await selectAutomaticIndependentPredecessorReview({...input,[flag]:true,
      github:()=>{throw Error("special mode must not read external evidence")}}),false,flag);
  }
  for(const override of [{maintenanceCandidate:false},{postV27Maintenance:false},{oldMainCi:false},
    {verifiedPRGates:false},{declarations:[{path:"migration"}]}]){
    assert.equal(await selectAutomaticIndependentPredecessorReview({...input,...override,
      github:()=>{throw Error("ineligible mode must not read external evidence")}}),false);
  }
  const segment={pr:pA,previousSha:base,changes:priorChanges,verifiedReview,verifiedPRGates:true,verifiedMainCI:true};
  const chain={baseline:{...baseline,sourceSha:base},mainSha:mergedB,pr:pB,
    compare:{status:"ahead",total_commits:2,commits:[{sha:mergedA},{sha:mergedB}]},changes:cumulativeChanges,
    reviews:[],comments:[],issueComments:[summary(headB)],mainCiPassed:true,
    maintenanceEvidence:{mode:"reviewed-bounded-app-chain",segments:[segment],finalChanges}};
  assert.equal(admitV2Release(chain).sourceMode,"reviewed-bounded-app-chain");
  const missing=await selectAutomaticIndependentPredecessorReview({...input,issueComments:[]});
  assert.equal(missing,false);
  assert.throws(()=>admitV2Release({...chain,maintenanceEvidence:{...chain.maintenanceEvidence,
    segments:[{...segment,verifiedReview:missing}]}}),/STOP/);
  decision.statuses.push({...decision.statuses[0],id:802});
  const revoked=await selectAutomaticIndependentPredecessorReview(input);
  assert.equal(revoked,false);
  assert.throws(()=>admitV2Release({...chain,maintenanceEvidence:{...chain.maintenanceEvidence,
    segments:[{...segment,verifiedReview:revoked}]}}),/STOP/);
  // Neither missing nor stale final bot approval is accepted.
  assert.throws(()=>admitV2Release({...chain,issueComments:[summary(headA)]}),/STOP/);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

import {ap202Flags} from "./ulc-linz-production-only-ap20.test.mjs";
import {AP202_POLICY_PATH} from "./ulc-linz-production-only-ap202-risk.mjs";
test("AP20.2 real direct and cumulative Git admission: new functional file, ordinary mixed UI, tests, critical gates",async()=>{
 const dir=mkdtempSync(join(tmpdir(),"ulc-ap202-"));
 const g=(...args)=>{const child=spawnSync("git",args,{cwd:dir,encoding:"utf8"});
  assert.equal(child.status,0,child.stderr||String(child.error));return child.stdout.trim();};
 const put=(path,text)=>{mkdirSync(join(dir,path,".."),{recursive:true});writeFileSync(join(dir,path),text);};
 const mixed="apps/ulc-linz/worker/exercise-catalog-ui.ts",added="modules/tasks/src/domain/score.ts",regression="modules/tasks/test/score.test.ts";
 const existing="if (!exerciseCatalogCanEdit) {\n  return;\n}\n\n// Unrelated\n\n\nexport const caption = 'Old';\n";
 let seq=3000;
 try{
  g("init","-q","-b","main");g("config","user.email","fixture@example.invalid");g("config","user.name","Fixture");
  for(const path of [AP20_POLICY_PATH,AP20_WORKFLOW_PATH,AP20_RECORDER_PATH])put(path,"// AP20.1 fixture\n");
  put(mixed,existing);g("add","-A");g("commit","-qm","Before AP20.2");const old=g("rev-parse","HEAD");
  put(AP202_POLICY_PATH,"// AP20.2 independently reviewed fixture\n");g("add","-A");g("commit","-qm","Policy activation");const base=g("rev-parse","HEAD");
  function squash(prev,updates,number=++seq){
   g("checkout","-qb","feature"+number,prev);for(const [path,content] of updates)put(path,content);
   g("add","-A");g("commit","-qm","Reviewed by Chat");const headSha=g("rev-parse","HEAD");g("update-ref","refs/pull/"+number+"/head",headSha);
   g("checkout","-q","main");g("reset","--hard",prev);g("merge","--squash","feature"+number);g("commit","-qm","Squash");
   const mergedSha=g("rev-parse","HEAD");
   const p={number,merged:true,created_at:"2026-12-25T10:00:00Z",merged_at:"2026-12-25T12:00:00Z",merge_commit_sha:mergedSha,
     base:{ref:"main"},head:{sha:headSha,repo:{full_name:"martinirrgeher-cloud/appbasis",owner:{login:"martinirrgeher-cloud"}}},
     user:{login:"martinirrgeher-cloud"}};
   const files=readChangedPaths(prev+".."+mergedSha,g);
   const inventory=files.map(x=>({...x,beforeSha:x.status==="A"?null:g("rev-parse",prev+":"+x.path),beforeMode:x.status==="A"?null:"100644",
      afterSha:g("rev-parse",mergedSha+":"+x.path),afterMode:"100644"}));
   const assessment={...ap202Flags,prNumber:number,baseSha:prev,headSha,
      inventorySha256:reviewInventoryDigest({baseSha:prev,headSha,changes:inventory,policyVersion:3})};
   const c={id:number,user:{login:"martinirrgeher-cloud",type:"User"},author_association:"OWNER",created_at:"2026-12-25T11:00:00Z",
     updated_at:"2026-12-25T11:00:00Z",body:"<!-- ulc-ap20-scope:v3 "+JSON.stringify(assessment)+" -->"};
   const decision=ap20DecisionFixture(p,prev,c);
   const api=async key=>{
     if(key.includes("/statuses?"))return decision.statuses;
     if(key.includes("/runs?"))return {total_count:decision.runs.length,workflow_runs:decision.runs};
     if(key.includes("/jobs?"))return {total_count:1,jobs:decision.jobs};
     if(key.includes("/comments?"))return [c];
     if(key.includes("/pulls?"))return [{merge_commit_sha:prev,base:{ref:"main"},merged_at:decision.baseMergedAt}];
     if(key.startsWith("/actions/workflows/"))return {id:decision.workflowId,state:"active",path:AP20_WORKFLOW_PATH};
     throw Error(key);
   };
   const request={pr:p,previousSha:prev,mergedSha,targetSha:mergedSha,files,verifiedPRGates:true,reviews:[],comments:[],issueComments:[c],
     decision,runGit:g,readBlob:blob=>readExactAp20BlobText(blob,{cwd:dir}),fetchPullRef:ref=>g("fetch","--no-tags","--refmap=",".",ref),github:api};
   const route={...request,baseline:{...baseline,sourceSha:prev},sha:mergedSha,postV27Maintenance:true,declarations:[],mainCiPassed:true,
     verifiedFinalPRGates:true,compare:{status:"ahead",total_commits:1,commits:[{sha:mergedSha}]},changes:files,
     readText:(commit,path)=>readExactAp20BlobText(g("rev-parse",commit+":"+path),{cwd:dir})};
   return {request,route,files,p,c,decision,mergedSha};
  }
  const first=squash(base,[[mixed,existing.replace("'Old'","'New'")],[added,"export const points = n => n * 2;\n"],
    [regression,'test("points", () => assert.equal(points(2),4));\n']]);
  const e1=(await selectAutomaticReviewRoute(first.route)).ap20Review;
  assert.equal(e1?.verifiedTree,true);assert.equal(e1?.policyVersion,3);
  assert.equal(e1.patchProofs.length,3);assert.ok(e1.patchProofs.every(x=>x.noncritical));
  const candidate={baseline:first.route.baseline,mainSha:first.mergedSha,pr:first.p,compare:first.route.compare,
    changes:first.files,ap20Review:e1,reviews:[],comments:[],issueComments:[first.c],mainCiPassed:true};
  assert.equal(admitV2Release(candidate).reviewBasis,"verified-ap202-risk-assessment");
  assert.equal(admitV2Release(candidate).risk,"STANDARD");
  // No review-free policy introduction or application on an older policy.
  assert.equal(readAp20ReviewEvidence({...first.request,previousSha:old}),undefined);
  assert.equal(readAp20ReviewEvidence({...first.request,targetSha:old}),undefined);
  for(const override of [{mainCiPassed:false},{verifiedFinalPRGates:false},{v27Evidence:{}},{declarations:[{}]}])
    assert.deepEqual(await selectAutomaticReviewRoute({...first.route,...override}),{});
  assert.throws(()=>admitV2Release({...candidate,ap20Review:undefined}),/STOP/);
  const second=squash(first.mergedSha,[[added,"export const points = n => n * 3;\n"]]);
  const predecessor={...first.request,targetSha:second.mergedSha,postV27Maintenance:true,declarations:[],oldMainCi:true};
  const previousProof=await selectAutomaticPredecessorReview(predecessor);
  assert.equal(previousProof?.verifiedTree,true);
  for(const override of [{oldMainCi:false},{v27Candidate:true},{v3CoordinatedCandidate:true},{v24BootstrapCandidate:true}])
    assert.equal(await selectAutomaticPredecessorReview({...predecessor,...override}),undefined);
  const comparison={status:"ahead",total_commits:2,commits:[{sha:first.mergedSha},{sha:second.mergedSha}]};
  const segment={pr:first.p,previousSha:base,changes:first.files,verifiedPRGates:true,verifiedMainCI:true,verifiedSourceTree:true,verifiedReview:false,
    ap20Review:{reviewEvidence:previousProof,reviews:[],comments:[],issueComments:[first.c]}};
  const maintenanceEvidence={mode:"reviewed-bounded-app-chain",segments:[segment],finalChanges:second.files};
  const chainRoute={...second.route,baseline:candidate.baseline,compare:comparison,maintenanceEvidence,changes:readChangedPaths(base+".."+second.mergedSha,g)};
  const e2=(await selectAutomaticReviewRoute(chainRoute)).ap20Review;
  assert.equal(e2?.verifiedTree,true);
  const chain={...candidate,mainSha:second.mergedSha,pr:second.p,compare:comparison,changes:chainRoute.changes,
    ap20Review:e2,issueComments:[second.c],maintenanceEvidence};
  assert.equal(admitV2Release(chain).reviewBasis,"verified-ap202-risk-assessment");
  // Source-policy predecessor remains critical and cannot release alone.
  const policyPr={...first.p,number:2999,merge_commit_sha:base,head:{...first.p.head,sha:base}};
  const policySegment={pr:policyPr,previousSha:old,changes:[{path:AP202_POLICY_PATH,status:"A"}],verifiedPRGates:true,
    verifiedMainCI:true,verifiedSourceTree:true,verifiedReview:true};
  const ops={...candidate,baseline:{...baseline,sourceSha:old},compare:{status:"ahead",total_commits:2,commits:[{sha:base},{sha:first.mergedSha}]},
    changes:readChangedPaths(old+".."+first.mergedSha,g),maintenanceEvidence:{mode:"reviewed-ops-and-app-chain",postV27:true,segments:[policySegment],
      finalChanges:first.files,verifiedFinalPRGates:true,verifiedFinalSourceTree:true},
    confirmation:"ULC-PRODUCTION-ONLY-APPROVED:"+first.mergedSha};
  assert.equal(admitV2Release(ops).risk,"CRITICAL");
  assert.throws(()=>admitV2Release({...ops,confirmation:undefined}),/STOP/);
  assert.throws(()=>admitV2Release({...ops,maintenanceEvidence:{...ops.maintenanceEvidence,segments:[{...policySegment,verifiedReview:false}]}}),/STOP/);
  first.decision.statuses.push({...first.decision.statuses[0],id:777,state:"failure"});
  assert.equal(await selectAutomaticPredecessorReview(predecessor),undefined);
  const testsOnly=squash(second.mergedSha,[["apps/ulc-linz/worker/sprint-view.test.ts",'test("view", () => assert.equal(2,2));\n']]);
  const testProof=(await selectAutomaticReviewRoute(testsOnly.route)).ap20Review;
  assert.equal(testProof?.verifiedTree,true);
  assert.throws(()=>admitV2Release({...candidate,baseline:testsOnly.route.baseline,mainSha:testsOnly.mergedSha,
    pr:testsOnly.p,compare:testsOnly.route.compare,changes:testsOnly.files,ap20Review:testProof,issueComments:[testsOnly.c]}),/test\/docs-only/);
  // A forged positive statement on an actual removed permission guard is
  // rejected by the raw tree/patch proof, without calling a second reviewer.
  const bad=squash(second.mergedSha,[[mixed,existing.replace("!exerciseCatalogCanEdit","false").replace("'Old'","'New'")]]);
  assert.equal(readAp20ReviewEvidence(bad.request),undefined);
  assert.deepEqual(await selectAutomaticReviewRoute(bad.route),{});
 }finally{rmSync(dir,{recursive:true,force:true});}
});

import {AP22_MENU_MODE,AP22_MENU_PR,AP22_MENU_BRANCH,AP22_MENU_BASE,
  AP22_MENU_SOURCE_HEAD,AP22_MENU_APP_BLOBS,AP22_MENU_PATHS} from "./ulc-linz-release-v2-admission.mjs";
import {readAp22MenuEvidence} from "./ulc-linz-production-only-release.mjs";
test("AP22 critical menu is only admitted for the pinned receipt, exact combined PR, tree and independent review",()=>{
  const candidatePr={...pr,number:AP22_MENU_PR,head:{sha:HEAD,ref:AP22_MENU_BRANCH,
    repo:{full_name:"martinirrgeher-cloud/appbasis",owner:{login:"martinirrgeher-cloud"}}}};
  const evidence={prNumber:AP22_MENU_PR,reviewHead:HEAD,reviewBase:AP22_MENU_BASE.sourceSha,
    squashParent:AP22_MENU_BASE.sourceSha,verifiedFinalSourceTree:true,verifiedFinalPRGates:true,
    finalPolicyRequired:true,uniqueFinalPR:true,originalSourceAncestor:AP22_MENU_SOURCE_HEAD,
    appBlobs:AP22_MENU_APP_BLOBS.map(x=>({...x,mode:"100644"}))};
  const candidate={...good,baseline:AP22_MENU_BASE,pr:candidatePr,
    compare:{...compare,commits:[{sha:SHA,parents:[{sha:AP22_MENU_BASE.sourceSha}]}]},
    changes:AP22_MENU_PATHS,ap22MenuEvidence:evidence,
    confirmation:"ULC-PRODUCTION-ONLY-APPROVED:"+SHA};
  const plan=admitV2Release(candidate);
  assert.equal(plan.sourceMode,AP22_MENU_MODE);
  assert.equal(plan.risk,"CRITICAL");
  for(const key of Object.keys(AP22_MENU_BASE))fail({...candidate,baseline:{...AP22_MENU_BASE,[key]:null}});
  for(const patch of [
    {ap22MenuEvidence:undefined},{confirmation:"ULC-PRODUCTION-ONLY-APPROVED"},
    {confirmation:"ULC-PRODUCTION-ONLY-APPROVED:"+HEAD},
    {issueComments:[]},{issueComments:[summary(PREVIOUS)]},
    {mainCiPassed:false},{compare:{...candidate.compare,total_commits:2}},
    {compare:{...candidate.compare,commits:[{sha:SHA,parents:[{sha:PREVIOUS}]}]}},
    {pr:{...candidatePr,number:1062}},{pr:{...candidatePr,head:{...candidatePr.head,ref:"other"}}},
    {pr:{...candidatePr,head:{...candidatePr.head,sha:PREVIOUS}}},
    {changes:AP22_MENU_PATHS.slice(1)},
    {changes:[...AP22_MENU_PATHS,{path:"apps/ulc-linz/worker/auth.ts",status:"M"}]},
    {changes:AP22_MENU_PATHS.map(x=>x.path.endsWith("/ui.ts")?{...x,status:"D"}:x)},
    {ap20Review:{}},{presentation:{}},{uiComposition:{}},{maintenanceEvidence:{}},
  ])fail({...candidate,...patch});
  for(const key of Object.keys(evidence))fail({...candidate,ap22MenuEvidence:{...evidence,[key]:null}});
  for(const patch of [{blob:PREVIOUS},{mode:"100755"},{status:"D"},{path:"unexpected"}])
    fail({...candidate,ap22MenuEvidence:{...evidence,appBlobs:evidence.appBlobs.map((x,i)=>i===0?{...x,...patch}:x)}});
  fail({...candidate,ap22MenuEvidence:{...evidence,appBlobs:[...evidence.appBlobs.slice(1),evidence.appBlobs[1]]}});
  // No future arbitrary shell change is admitted by this one-time lane.
  fail({...good,changes:AP22_MENU_PATHS});
});
test("AP22 evidence adapter verifies exact retained tree, regular pinned app blobs, branch and CI",()=>{
  const candidatePr={...pr,number:AP22_MENU_PR,head:{sha:HEAD,ref:AP22_MENU_BRANCH}};
  const prior=AP22_MENU_BASE.sourceSha;
  const fileInventory=AP22_MENU_PATHS.map(x=>x.status+"\t"+x.path).join("\n");
  const pins=new Map(AP22_MENU_APP_BLOBS.map(x=>[x.path,x.blob]));
  const fakeGit=(...args)=>{
    if(args[0]==="rev-parse")return args[1]==="--verify"?HEAD:"f".repeat(40);
    if(args[0]==="merge-base")return args[2];
    if(args[0]==="show")return prior;
    if(args[0]==="diff"&&args[1]==="--name-status")return fileInventory;
    if(args[0]==="--literal-pathspecs"&&args[1]==="diff")return "";
    if(args[0]==="--literal-pathspecs"&&args[1]==="ls-tree"){
      const path=args[4],file=AP22_MENU_PATHS.find(x=>x.path===path);
      return args[2]===prior&&file.status==="A"?"":"100644 blob "+(pins.get(path)??PREVIOUS)+"\t"+path;
    }
    throw Error("unexpected git invocation");
  };
  const request={pr:candidatePr,previousSha:prior,mergedSha:SHA,files:AP22_MENU_PATHS,
    branchPrs:[candidatePr],verifiedFinalPRGates:true,requirePolicy:true,runGit:fakeGit,fetchPullRef:()=>{}};
  const result=readAp22MenuEvidence(request);
  assert.equal(result.verifiedFinalSourceTree,true);
  assert.deepEqual(result.appBlobs,AP22_MENU_APP_BLOBS.map(x=>({...x,mode:"100644"})));
  for(const patch of [{requirePolicy:false},{verifiedFinalPRGates:false},{branchPrs:[]},
    {previousSha:PREVIOUS},{branchPrs:[candidatePr,candidatePr]}])
    assert.throws(()=>readAp22MenuEvidence({...request,...patch}));
  for(const drift of ["blob","mode","tree","ancestor"]){
    const altered=(...args)=>{
      if(drift==="tree"&&args[0]==="rev-parse"&&args[1]===SHA+"^{tree}")return PREVIOUS;
      if(drift==="ancestor"&&args[0]==="merge-base"&&args[2]===AP22_MENU_SOURCE_HEAD)return PREVIOUS;
      const out=fakeGit(...args);
      if(args[0]==="--literal-pathspecs"&&args[1]==="ls-tree"&&args[2]===SHA&&pins.has(args[4]))
        return drift==="blob"?out.replace(pins.get(args[4]),PREVIOUS):drift==="mode"?out.replace("100644","100755"):out;
      return out;
    };
    assert.throws(()=>readAp22MenuEvidence({...request,runGit:altered}));
  }
});

import {AP221_MENU_MODE,AP221_MENU_PR,AP221_MENU_BRANCH,AP221_MENU_BASE,
  AP221_MENU_SOURCE_HEAD,AP221_MENU_APP_BLOBS,AP221_MENU_PATHS} from "./ulc-linz-release-v2-admission.mjs";
test("AP22.1 critical menu is only admitted for the pinned receipt, exact combined PR, tree and independent review",()=>{
  const candidatePr={...pr,number:AP221_MENU_PR,head:{sha:HEAD,ref:AP221_MENU_BRANCH,
    repo:{full_name:"martinirrgeher-cloud/appbasis",owner:{login:"martinirrgeher-cloud"}}}};
  const evidence={prNumber:AP221_MENU_PR,reviewHead:HEAD,reviewBase:AP221_MENU_BASE.sourceSha,
    squashParent:AP221_MENU_BASE.sourceSha,verifiedFinalSourceTree:true,verifiedFinalPRGates:true,
    finalPolicyRequired:true,uniqueFinalPR:true,originalSourceAncestor:AP221_MENU_SOURCE_HEAD,
    appBlobs:AP221_MENU_APP_BLOBS.map(x=>({...x,mode:"100644"}))};
  const candidate={...good,baseline:AP221_MENU_BASE,pr:candidatePr,
    compare:{...compare,commits:[{sha:SHA,parents:[{sha:AP221_MENU_BASE.sourceSha}]}]},
    changes:AP221_MENU_PATHS,ap22MenuEvidence:evidence,
    confirmation:"ULC-PRODUCTION-ONLY-APPROVED:"+SHA};
  const plan=admitV2Release(candidate);
  assert.equal(plan.sourceMode,AP221_MENU_MODE);
  assert.equal(plan.risk,"CRITICAL");
  for(const key of Object.keys(AP221_MENU_BASE))fail({...candidate,baseline:{...AP221_MENU_BASE,[key]:null}});
  for(const patch of [
    {ap22MenuEvidence:undefined},{confirmation:"ULC-PRODUCTION-ONLY-APPROVED"},
    {confirmation:"ULC-PRODUCTION-ONLY-APPROVED:"+HEAD},
    {issueComments:[]},{issueComments:[summary(PREVIOUS)]},
    {mainCiPassed:false},{compare:{...candidate.compare,total_commits:2}},
    {compare:{...candidate.compare,commits:[{sha:SHA,parents:[{sha:PREVIOUS}]}]}},
    {pr:{...candidatePr,number:1061}},{pr:{...candidatePr,head:{...candidatePr.head,ref:"other"}}},
    {pr:{...candidatePr,head:{...candidatePr.head,sha:PREVIOUS}}},
    {changes:AP221_MENU_PATHS.slice(1)},
    {changes:[...AP221_MENU_PATHS,{path:"apps/ulc-linz/worker/auth.ts",status:"M"}]},
    {changes:AP221_MENU_PATHS.map(x=>x.path.endsWith("/ui.ts")?{...x,status:"D"}:x)},
    {ap20Review:{}},{presentation:{}},{uiComposition:{}},{maintenanceEvidence:{}},
  ])fail({...candidate,...patch});
  for(const key of Object.keys(evidence))fail({...candidate,ap22MenuEvidence:{...evidence,[key]:null}});
  for(const patch of [{blob:PREVIOUS},{mode:"100755"},{status:"D"},{path:"unexpected"}])
    fail({...candidate,ap22MenuEvidence:{...evidence,appBlobs:evidence.appBlobs.map((x,i)=>i===0?{...x,...patch}:x)}});
  fail({...candidate,ap22MenuEvidence:{...evidence,appBlobs:[...evidence.appBlobs.slice(1),evidence.appBlobs[1]]}});
  // No future arbitrary shell change is admitted by this one-time lane.
  fail({...good,changes:AP221_MENU_PATHS});
});
test("AP22.1 evidence adapter verifies exact retained tree, regular pinned app blobs, branch and CI",()=>{
  const candidatePr={...pr,number:AP221_MENU_PR,head:{sha:HEAD,ref:AP221_MENU_BRANCH}};
  const prior=AP221_MENU_BASE.sourceSha;
  const fileInventory=AP221_MENU_PATHS.map(x=>x.status+"\t"+x.path).join("\n");
  const pins=new Map(AP221_MENU_APP_BLOBS.map(x=>[x.path,x.blob]));
  const fakeGit=(...args)=>{
    if(args[0]==="rev-parse")return args[1]==="--verify"?HEAD:"f".repeat(40);
    if(args[0]==="merge-base")return args[2];
    if(args[0]==="show")return prior;
    if(args[0]==="diff"&&args[1]==="--name-status")return fileInventory;
    if(args[0]==="--literal-pathspecs"&&args[1]==="diff")return "";
    if(args[0]==="--literal-pathspecs"&&args[1]==="ls-tree"){
      const path=args[4],file=AP221_MENU_PATHS.find(x=>x.path===path);
      return args[2]===prior&&file.status==="A"?"":"100644 blob "+(pins.get(path)??PREVIOUS)+"\t"+path;
    }
    throw Error("unexpected git invocation");
  };
  const request={pr:candidatePr,previousSha:prior,mergedSha:SHA,files:AP221_MENU_PATHS,
    branchPrs:[candidatePr],verifiedFinalPRGates:true,requirePolicy:true,runGit:fakeGit,fetchPullRef:()=>{}};
  const result=readAp22MenuEvidence(request);
  assert.equal(result.verifiedFinalSourceTree,true);
  assert.deepEqual(result.appBlobs,AP221_MENU_APP_BLOBS.map(x=>({...x,mode:"100644"})));
  for(const patch of [{requirePolicy:false},{verifiedFinalPRGates:false},{branchPrs:[]},
    {previousSha:PREVIOUS},{branchPrs:[candidatePr,candidatePr]}])
    assert.throws(()=>readAp22MenuEvidence({...request,...patch}));
  for(const drift of ["blob","mode","tree","ancestor"]){
    const altered=(...args)=>{
      if(drift==="tree"&&args[0]==="rev-parse"&&args[1]===SHA+"^{tree}")return PREVIOUS;
      if(drift==="ancestor"&&args[0]==="merge-base"&&args[2]===AP221_MENU_SOURCE_HEAD)return PREVIOUS;
      const out=fakeGit(...args);
      if(args[0]==="--literal-pathspecs"&&args[1]==="ls-tree"&&args[2]===SHA&&pins.has(args[4]))
        return drift==="blob"?out.replace(pins.get(args[4]),PREVIOUS):drift==="mode"?out.replace("100644","100755"):out;
      return out;
    };
    assert.throws(()=>readAp22MenuEvidence({...request,runGit:altered}));
  }
});

import {hasCanonicalExternalReviewPass,isPinnedV28ControllerReviewRecovery} from "./ulc-linz-release-v2-admission.mjs";
test("review formatting requires the canonical pass marker; descriptive text alone cannot authorize release",()=>{
 assert.equal(hasCanonicalExternalReviewPass("report\nAP24.1 REVIEW PASS\n"),true);
 assert.equal(hasCanonicalExternalReviewPass("report\nAP24.1 RELEASE CONTROLLER REVIEW PASS\n"),false);
 assert.equal(hasCanonicalExternalReviewPass("AP24.1 REVIEW FAIL\nAP24.1 REVIEW PASS"),false);
 const pr={number:1080,head:{sha:"f5be6e648b1b3201e509fe61d054f377d3aec611"}};
 const report="review\nAP24.1 RELEASE CONTROLLER REVIEW PASS";
 const candidate={pr,previousSha:"8797fd5dd0cd9b8d936b4b9878921c6b5ef1f601",mergedSha:"eb504032b1d9bf5d53d554c0457c9c30085abe42",comment:{id:8226433857,body:report},report};
 assert.equal(isPinnedV28ControllerReviewRecovery(candidate),false,"a different body cannot recover even the exact PR and comment ID");
 assert.equal(isPinnedV28ControllerReviewRecovery({...candidate,pr:{...pr,number:1081}}),false);
});
