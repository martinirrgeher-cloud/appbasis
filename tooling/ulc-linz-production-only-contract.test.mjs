import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {
  PERMANENT_GO,PERMANENT_WORKFLOW,PERMANENT_EVIDENCE,PERMANENT_PLAN,
  B14_MASTERDATA_LIVE_BASE_SHA,B14_MASTERDATA_REVIEWED_SHA,
  B14_MASTERDATA_REVIEW_HEAD,B14_MASTERDATA_SHARED_FILES,
  B14_MASTERDATA_SOURCE_FILES,B14_MASTERDATA_POLICY_FILES,
  B14_MASTERDATA_RELEASE_PLAN_FILES,
  PERMANENT_RELEASE_FILES,
  assertPermanentOperator,assertPermanentPlan,assertPreviousProductionReceipt,
  assertPermanentLiveBaseline,assertPermanentCanonicalCandidate,
  assertPermanentImmutableLive,assertPermanentNewBindings,
  assertPermanentAfterDeploy,classifyPermanentCanary,
  createPermanentRecoveryJournal,
} from "./ulc-linz-production-only-contract.mjs";
import {
  K04_PRODUCTION_URL,K04_STAGE_URL,renderK04CanonicalWorkerConfigs,
  renderK04StageCalendarRestoreConfig,K04_STAGE_CALENDAR_RESTORE_GO,
} from "./ulc-linz-k04-canonical-release-adapter.mjs";

const SHA="a".repeat(40),NEW="b".repeat(40),HASH="f".repeat(64);
const V1="11111111-1111-4111-8111-111111111111";
const V2="22222222-2222-4222-8222-222222222222";
const V3="33333333-3333-4333-8333-333333333333";
const H1="00000000-0000-4000-8000-000000000001";
const H2="00000000-0000-4000-8000-000000000002";
const H3="00000000-0000-4000-8000-000000000003";
const H4="00000000-0000-4000-8000-000000000004";
const checkedPlan=JSON.parse(readFileSync(new URL(
  "./fixtures/ulc-linz-production-only-first-release.json",
  import.meta.url),"utf8"));
// The permanently retained historical fixture must never change with a later rollout.
const currentPlan=JSON.parse(readFileSync(new URL(
  "../releases/ulc-linz/production-only/current.json",
  import.meta.url),"utf8"));
const worker=name=>({success:true,result:{name,
  subdomain:{enabled:true,previews_enabled:false},references:{domains:[]}}});
const stageBindings=[
  {name:"HYPERDRIVE",type:"hyperdrive",id:H1},
  {name:"SECURITY_LOG_HYPERDRIVE",type:"hyperdrive",id:H2},
  {name:"BETTER_AUTH_SECRET",type:"secret_text"},
  {name:"APPBASIS_BASE_URL",type:"plain_text",text:K04_STAGE_URL},
  {name:"APPBASIS_RUNTIME_ENVIRONMENT",type:"plain_text",text:"generated-preview-ulc-linz"},
  {name:"APPBASIS_GENERATED_APP_ID",type:"plain_text",text:"ulc-linz"},
  {name:"APPBASIS_REGISTRATION_CALENDAR_V17",type:"plain_text",text:"enabled"},
  {name:"APPBASIS_ULC_PILOT_TRAINING_WRITE_GUARD",type:"plain_text",text:"disabled"},
  {name:"APPBASIS_BUILD_SHA",type:"plain_text",text:SHA},
];
const prodBindings=[
  {name:"HYPERDRIVE",type:"hyperdrive",id:H3},
  {name:"SECURITY_LOG_HYPERDRIVE",type:"hyperdrive",id:H4},
  {name:"BETTER_AUTH_SECRET",type:"secret_text"},
  {name:"APPBASIS_BASE_URL",type:"plain_text",text:K04_PRODUCTION_URL},
  {name:"APPBASIS_GENERATED_APP_ID",type:"plain_text",text:"ulc-linz"},
  {name:"APPBASIS_BUILD_SHA",type:"plain_text",text:checkedPlan.baseline.sourceSha},
];
const baseline={
  plan:checkedPlan,
  stageWorker:worker("appbasis-ulc-linz"),
  productionWorker:worker("appbasis-ulc-linz-production"),
  stageVersion:V1,productionVersion:checkedPlan.baseline.productionVersion,
  stageBindings,productionBindings:prodBindings,
  prodCanary:{kind:"ulc-linz-k04-canonical",gitSha:checkedPlan.baseline.sourceSha},
};
const live={stageVersion:V1,productionVersion:checkedPlan.baseline.productionVersion,
  stageBindings,productionBindings:prodBindings,
  stageOrigins:[{id:H1,host:"preview"},{id:H2,host:"preview-audit"}],
  productionOrigins:[{id:H3,host:"prod"},{id:H4,host:"prod-audit"}]};
const stop=f=>assert.throws(f,/ULC PERMANENT PRODUCTION STOP|K05 PROD FIRST STOP|ULC K04 CANONICAL RELEASE STOP/);

test("B12 is single-input, exact-main, first-attempt, Production-only",()=>{
  const env={GITHUB_REPOSITORY:"martinirrgeher-cloud/appbasis",
    GITHUB_EVENT_NAME:"workflow_dispatch",GITHUB_REF:"refs/heads/main",
    GITHUB_RUN_ATTEMPT:"1",GITHUB_RUN_ID:"200",
    GITHUB_SHA:SHA,EXPECTED_MAIN_SHA:SHA,
    GITHUB_WORKFLOW_REF:"martinirrgeher-cloud/appbasis/.github/workflows/"+
      PERMANENT_WORKFLOW+"@refs/heads/main",PRODUCTION_OPERATOR_GO:PERMANENT_GO};
  assert.equal(assertPermanentOperator(env),true);
  for(const key of ["GITHUB_REPOSITORY","GITHUB_EVENT_NAME",
    "GITHUB_REF","GITHUB_RUN_ATTEMPT","GITHUB_RUN_ID",
    "GITHUB_SHA","EXPECTED_MAIN_SHA","GITHUB_WORKFLOW_REF",
    "PRODUCTION_OPERATOR_GO"]){
    stop(()=>assertPermanentOperator({...env,[key]:"INVALID"}));
  }
  stop(()=>assertPermanentOperator({...env,GITHUB_RUN_ATTEMPT:"2"}));
});

test("B12 accepts ONLY independently reviewed B01–B11 source and plan metadata",()=>{
  assert.equal(checkedPlan.version,1);
  assert.equal(checkedPlan.reviewed.pullRequest,902);
  assert.equal(checkedPlan.sourceDiffPaths.length,47);
  assert.equal(checkedPlan.baseline.productionVersion,
    "c55e2b67-f1a8-4ce2-a4be-bc958f46cfcc");
  const blobs=Object.fromEntries(checkedPlan.sourceDiffPaths.map(x=>[x,SHA]));
  const valid={mainSha:NEW,changedSourcePaths:checkedPlan.sourceDiffPaths,
    releasePaths:PERMANENT_RELEASE_FILES,actualSourceBlobs:blobs,
    reviewedSourceBlobs:blobs};
  assert.equal(assertPermanentPlan(checkedPlan,valid).sourceFiles,47);
  const laterPlan={...checkedPlan,baseline:{
    ...checkedPlan.baseline,environment:PERMANENT_EVIDENCE}};
  assert.equal(assertPermanentPlan(laterPlan,{
    ...valid,releasePaths:[PERMANENT_PLAN]}).sourceFiles,47);
  stop(()=>assertPermanentPlan(laterPlan,valid)); // future workflow-code drift forbidden
  stop(()=>assertPermanentPlan(checkedPlan,{
    ...valid,releasePaths:[PERMANENT_PLAN]})); // partial first-time installation forbidden
  stop(()=>assertPermanentPlan(checkedPlan,{...valid,
    changedSourcePaths:[...valid.changedSourcePaths,"apps/ulc-linz/worker/surprise.ts"]}));
  stop(()=>assertPermanentPlan(checkedPlan,{...valid,
    releasePaths:[PERMANENT_PLAN,".github/workflows/old-recovery.yml"]}));
  stop(()=>assertPermanentPlan(checkedPlan,{...valid,
    releasePaths:["tooling/ulc-linz-production-only-contract.mjs"]}));
  stop(()=>assertPermanentPlan(checkedPlan,{...valid,
    actualSourceBlobs:{...blobs,[valid.changedSourcePaths[0]]:NEW}}));
  stop(()=>assertPermanentPlan({...checkedPlan,sourceDiffPaths:[
    ...checkedPlan.sourceDiffPaths,"apps/ulc-linz/migrations/071.sql"]},valid));
  stop(()=>assertPermanentPlan({...checkedPlan,baseline:{
    ...checkedPlan.baseline,environment:"stage"}},valid));
  const malicious="tooling/ulc-linz-production-release.mjs";
  const badFiles=[...checkedPlan.sourceDiffPaths,malicious].sort();
  const badBlobs={...blobs,[malicious]:SHA};
  stop(()=>assertPermanentPlan({...checkedPlan,sourceDiffPaths:badFiles},{
    ...valid,changedSourcePaths:badFiles,
    actualSourceBlobs:badBlobs,reviewedSourceBlobs:badBlobs}));
});

test("B14.1 permits exactly nine reviewed source files and one independently reviewed policy upgrade",()=>{
  assert.equal(B14_MASTERDATA_SHARED_FILES.length,3);
  assert.equal(B14_MASTERDATA_SOURCE_FILES.length,9);
  assert.equal(B14_MASTERDATA_POLICY_FILES.length,5);
  assert.deepEqual(B14_MASTERDATA_RELEASE_PLAN_FILES,
    [...B14_MASTERDATA_POLICY_FILES,PERMANENT_PLAN].sort());

  const upgrade={sourceSha:"c".repeat(40),
    pullRequest:909,reviewHeadSha:"d".repeat(40)};
  const plan={...currentPlan,releaseId:"ulc-b14-1-masterdata-20261212",
    baseline:{...currentPlan.baseline,sourceSha:B14_MASTERDATA_LIVE_BASE_SHA,
      environment:PERMANENT_EVIDENCE},
    reviewed:{sourceSha:B14_MASTERDATA_REVIEWED_SHA,
      reviewHeadSha:B14_MASTERDATA_REVIEW_HEAD,pullRequest:908},
    sourceDiffPaths:[...B14_MASTERDATA_SOURCE_FILES],
    policyUpgrade:upgrade};
  const blobs=Object.fromEntries(plan.sourceDiffPaths.map(x=>[x,SHA]));
  const valid={mainSha:NEW,changedSourcePaths:plan.sourceDiffPaths,
    releasePaths:B14_MASTERDATA_RELEASE_PLAN_FILES,
    actualSourceBlobs:blobs,reviewedSourceBlobs:blobs};
  assert.equal(assertPermanentPlan(plan,valid).sourceFiles,9);
  // A normal manifest-only release cannot smuggle an unreviewed policy change,
  // and a one-time exception cannot accept a different source/review/baseline.
  stop(()=>assertPermanentPlan({...plan,policyUpgrade:undefined},valid));
  stop(()=>assertPermanentPlan({...plan,releaseId:"ulc-b14-1-fake"},valid));
  stop(()=>assertPermanentPlan({...plan,baseline:{...plan.baseline,
    sourceSha:NEW}},valid));
  stop(()=>assertPermanentPlan({...plan,reviewed:{...plan.reviewed,
    sourceSha:NEW}},valid));
  stop(()=>assertPermanentPlan({...plan,reviewed:{...plan.reviewed,
    reviewHeadSha:NEW}},valid));
  stop(()=>assertPermanentPlan({...plan,reviewed:{...plan.reviewed,
    pullRequest:907}},valid));
  stop(()=>assertPermanentPlan({...plan,policyUpgrade:{...upgrade,
    sourceSha:"invalid"}},valid));
  stop(()=>assertPermanentPlan({...plan,policyUpgrade:{...upgrade,
    reviewHeadSha:"invalid"}},valid));
  stop(()=>assertPermanentPlan({...plan,policyUpgrade:{...upgrade,
    pullRequest:0}},valid));
  stop(()=>assertPermanentPlan({...plan,policyUpgrade:{...upgrade,
    unreviewed:true}},valid));
  stop(()=>assertPermanentPlan({...plan,policyUpgrade:{...upgrade,
    sourceSha:B14_MASTERDATA_REVIEWED_SHA}},valid));
  stop(()=>assertPermanentPlan(plan,{...valid,releasePaths:[PERMANENT_PLAN]}));
  stop(()=>assertPermanentPlan(plan,{...valid,releasePaths:[
    ...B14_MASTERDATA_RELEASE_PLAN_FILES,"tooling/ulc-linz-release.mjs"].sort()}));
  stop(()=>assertPermanentPlan(plan,{...valid,releasePaths:[
    ...B14_MASTERDATA_RELEASE_PLAN_FILES,
    ".github/workflows/ulc-linz-production-only-release.yml"].sort()}));
  stop(()=>assertPermanentPlan(plan,{...valid,
    actualSourceBlobs:{...blobs,[B14_MASTERDATA_SHARED_FILES[0]]:NEW}}));

  // Also reject attempts to extend the source allowlist beyond the exact
  // separately reviewed B14.1 SQL/test/evidence three-file scope.
  for(const path of ["modules/athletes/src/rogue.ts",
    "modules/exercise-catalog/src/postgres-repository.ts",
    "modules/athletes/migrations/next.sql",
    "tooling/ulc-linz-production-only-release.mjs",
    ".github/workflows/ulc-linz-production-only-release.yml",
    "apps/ulc-linz/migrations/new.sql"]){
    const files=[...plan.sourceDiffPaths,path].sort();
    const modified={...plan,sourceDiffPaths:files};
    const values={...blobs,[path]:SHA};
    stop(()=>assertPermanentPlan(modified,{...valid,
      changedSourcePaths:files,actualSourceBlobs:values,
      reviewedSourceBlobs:values}));
  }
});

test("Current release manifest is independent of historical B01–B11 fixture",()=>{
  assert.equal(currentPlan.version,1);
  assert.match(currentPlan.releaseId,/^[a-z0-9][a-z0-9-]{4,80}$/);
  assert.match(currentPlan.baseline.sourceSha,/^[a-f0-9]{40}$/);
  assert.match(currentPlan.reviewed.sourceSha,/^[a-f0-9]{40}$/);
  assert.ok(currentPlan.sourceDiffPaths.length>0);
  const blobs=Object.fromEntries(currentPlan.sourceDiffPaths.map(x=>[x,SHA]));
  const initial=currentPlan.baseline.environment===
    "ulc-linz-k05-production-first-evidence";
  // Production-ready B14.1 is the one reviewed exception to manifest-only.
  // Normal subsequent releases remain limited to the single manifest file.
  const releasePaths=initial?PERMANENT_RELEASE_FILES:
    currentPlan.policyUpgrade!==undefined?B14_MASTERDATA_RELEASE_PLAN_FILES:
    [PERMANENT_PLAN];
  assert.equal(assertPermanentPlan(currentPlan,{mainSha:NEW,
    changedSourcePaths:currentPlan.sourceDiffPaths,releasePaths,
    actualSourceBlobs:blobs,reviewedSourceBlobs:blobs}).sourceFiles,
    currentPlan.sourceDiffPaths.length);
});

test("B12 requires successful signed previous LIVE version, not a canary alone",()=>{
  const b=checkedPlan.baseline;
  const receipt={id:b.deploymentReceiptId,environment:b.environment,
    sha:b.sourceSha,creator:{login:"github-actions[bot]"},
    payload:{kind:"ulc-k05-production-first-worker-live",
      mainSha:b.sourceSha,existingBackupRunId:48860924432,
      productionVersion:b.productionVersion,stageUnchanged:true,
      databaseWrites:0,roleChanges:0,secretChanges:0,
      stageTrafficChanges:0,prodIngressWorkersDev:true,runId:b.runId}};
  const statuses=[{state:"success",creator:{login:"github-actions[bot]"}}];
  const run={id:b.runId,head_sha:b.sourceSha,head_branch:"main",
    path:".github/workflows/ulc-linz-k05-production-first-release.yml",
    actor:{login:"martinirrgeher-cloud"},status:"completed",
    conclusion:"success",run_attempt:1,event:"workflow_dispatch"};
  const jobs={jobs:[{name:"k05-production-first-worker-only",
    conclusion:"success",run_attempt:1,steps:[
    {name:"Upload single NEW Production Worker version",
      status:"completed",conclusion:"success"},
    {name:"Immutable pre-deploy source/live fence; deploy ONLY checked Production version",
      status:"completed",conclusion:"success"},
    {name:"Sign independent K05 Production LIVE receipt",
      status:"completed",conclusion:"success"},
  ]}]};
  const good={plan:checkedPlan,receipt,statuses,run,jobs};
  assert.equal(assertPreviousProductionReceipt(good),true);
  stop(()=>assertPreviousProductionReceipt({...good,receipt:{
    ...receipt,payload:{...receipt.payload,productionVersion:V3}}}));
  stop(()=>assertPreviousProductionReceipt({...good,statuses:[{state:"failure"}]}));
  stop(()=>assertPreviousProductionReceipt({...good,statuses:[
    {state:"failure"},{state:"success"}]}));
  stop(()=>assertPreviousProductionReceipt({...good,run:{...run,run_attempt:2}}));
  stop(()=>assertPreviousProductionReceipt({...good,receipt:{
    ...receipt,creator:{login:"human"}}}));
  stop(()=>assertPreviousProductionReceipt({...good,statuses:[{
    state:"success",creator:{login:"human"}}]}));
  stop(()=>assertPreviousProductionReceipt({...good,run:{...run,
    path:".github/workflows/unrelated.yml"}}));
  stop(()=>assertPreviousProductionReceipt({...good,run:{...run,
    head_branch:"unprotected"}}));
  stop(()=>assertPreviousProductionReceipt({...good,jobs:{jobs:[{
    ...jobs.jobs[0],steps:jobs.jobs[0].steps.map(x=>
      x.name.startsWith("Immutable")?{...x,conclusion:"failure"}:x)}]}}));

  stop(()=>assertPreviousProductionReceipt({...good,receipt:{
    ...receipt,payload:{...receipt.payload,databaseWrites:1}}}));
});

test("B12 retains K04 protected Worker ingress and four distinct DB bindings",()=>{
  assert.equal(assertPermanentLiveBaseline(baseline).productionVersion,
    checkedPlan.baseline.productionVersion);
  stop(()=>assertPermanentLiveBaseline({...baseline,
    productionWorker:worker("other")}));
  stop(()=>assertPermanentLiveBaseline({...baseline,
    productionWorker:{...baseline.productionWorker,result:{
      ...baseline.productionWorker.result,
      subdomain:{enabled:false,previews_enabled:false}}}}));
  stop(()=>assertPermanentLiveBaseline({...baseline,prodCanary:{
    kind:"ulc-linz-k04-canonical",gitSha:NEW}}));
  stop(()=>assertPermanentLiveBaseline({...baseline,productionVersion:V3}));
  stop(()=>assertPermanentLiveBaseline({...baseline,stageBindings:
    stageBindings.map(x=>x.name==="APPBASIS_REGISTRATION_CALENDAR_V17"
      ?{...x,text:"disabled"}:x)}));
  stop(()=>assertPermanentLiveBaseline({...baseline,stageBindings:
    stageBindings.map(x=>x.name==="HYPERDRIVE"?{...x,id:H3}:x)}));
});

test("B12 uses canonical protected Stage/Production dry-run, never Stage upload",()=>{
  const base=renderK04CanonicalWorkerConfigs({buildSha:NEW,
    stageBindings:stageBindings.map(x=>
      x.name==="APPBASIS_REGISTRATION_CALENDAR_V17"
        ?{...x,text:"t19-stage-protected"}:x),
    productionBindings:prodBindings});
  const configs=renderK04StageCalendarRestoreConfig({
    configs:base,operatorGo:K04_STAGE_CALENDAR_RESTORE_GO});
  assert.equal(assertPermanentCanonicalCandidate({
    mainSha:NEW,stage:configs.stage,production:configs.production,
    stageDigest:HASH,productionDigest:HASH}),true);
  stop(()=>assertPermanentCanonicalCandidate({
    mainSha:NEW,stage:configs.stage,production:configs.production,
    stageDigest:HASH,productionDigest:"0".repeat(64)}));
});

test("B12 accepts only new BUILD_SHA and stable Stage/Production/Origins",()=>{
  assert.equal(assertPermanentImmutableLive({before:live,after:structuredClone(live)}),true);
  stop(()=>assertPermanentImmutableLive({before:live,after:{
    ...live,stageVersion:V2}}));
  const next=prodBindings.map(x=>x.name==="APPBASIS_BUILD_SHA"
    ?{...x,text:NEW}:x);
  assert.equal(assertPermanentNewBindings({
    before:prodBindings,after:next,buildSha:NEW}),true);
  stop(()=>assertPermanentNewBindings({before:prodBindings,
    after:next.filter(x=>x.name!=="BETTER_AUTH_SECRET"),buildSha:NEW}));
  const after={...live,productionVersion:V3,productionBindings:next};
  assert.equal(assertPermanentAfterDeploy({
    before:live,after,version:V3,mainSha:NEW,
    canary:{kind:"ulc-linz-k04-canonical",gitSha:NEW}}),true);
  stop(()=>assertPermanentAfterDeploy({before:live,after:{
    ...after,stageVersion:V2},version:V3,mainSha:NEW,
    canary:{kind:"ulc-linz-k04-canonical",gitSha:NEW}}));
});

test("B12 propagates only signed OLD or NEW source, not a third Canary",()=>{
  assert.equal(classifyPermanentCanary({targetSha:NEW,
    oldSha:SHA,canary:{kind:"ulc-linz-k04-canonical",gitSha:SHA}}),"old");
  assert.equal(classifyPermanentCanary({targetSha:NEW,
    oldSha:SHA,canary:{kind:"ulc-linz-k04-canonical",gitSha:NEW}}),"new");
  stop(()=>classifyPermanentCanary({targetSha:NEW,
    oldSha:SHA,canary:{kind:"ulc-linz-k04-canonical",gitSha:"c".repeat(40)}}));
  stop(()=>classifyPermanentCanary({targetSha:NEW,
    oldSha:SHA,canary:{kind:"wrong",gitSha:SHA}}));
});

test("B12 writes only scrubbed irreversible-recovery metadata",()=>{
  const data={phase:"preflight",runId:123,sourceSha:NEW,
    previousVersion:V2,stageVersion:V1,observedAt:"2026-12-12T13:32:00Z"};
  const journal=createPermanentRecoveryJournal(data);
  assert.equal(journal.kind,"ulc-permanent-production-recovery");
  assert.equal(Object.keys(journal).includes("secret"),false);
  assert.equal(Object.keys(journal).includes("bindings"),false);
  stop(()=>createPermanentRecoveryJournal({...data,newVersion:"invalid"}));
  stop(()=>createPermanentRecoveryJournal({...data,phase:"force-retry"}));
  stop(()=>createPermanentRecoveryJournal({...data,sourceSha:"invalid"}));
});
