import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {
  PERMANENT_GO,PERMANENT_WORKFLOW,PERMANENT_EVIDENCE,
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
  assert.equal(assertPermanentOperator({...env,PRODUCTION_OPERATOR_GO:PERMANENT_GO+":"+env.GITHUB_SHA}),true);
  stop(()=>assertPermanentOperator({...env,PRODUCTION_OPERATOR_GO:PERMANENT_GO+":"+"f".repeat(40)}));
  for(const key of ["GITHUB_REPOSITORY","GITHUB_EVENT_NAME",
    "GITHUB_REF","GITHUB_RUN_ATTEMPT","GITHUB_RUN_ID",
    "GITHUB_SHA","EXPECTED_MAIN_SHA","GITHUB_WORKFLOW_REF",
    "PRODUCTION_OPERATOR_GO"]){
    stop(()=>assertPermanentOperator({...env,[key]:"INVALID"}));
  }
  stop(()=>assertPermanentOperator({...env,GITHUB_RUN_ATTEMPT:"2"}));
});

test("B33: historical B01/B14.1 source manifests remain immutable evidence, never admission",()=>{
  assert.equal(checkedPlan.version,1);
  assert.equal(checkedPlan.reviewed.pullRequest,902);
  assert.equal(checkedPlan.sourceDiffPaths.length,47);
  assert.equal(checkedPlan.baseline.environment,
    "ulc-linz-k05-production-first-evidence");
  assert.equal(currentPlan.version,1);
  assert.equal(currentPlan.reviewed.pullRequest,908);
  assert.equal(currentPlan.releaseId,"ulc-b14-1-masterdata-20261212");
  assert.equal(currentPlan.policyUpgrade.pullRequest,911);
  // Even a perfectly formed historic manifest must not authorize a new upload.
  stop(()=>assertPermanentPlan(checkedPlan));
  stop(()=>assertPermanentPlan(currentPlan));
  stop(()=>assertPermanentPlan({...currentPlan,
    releaseId:"ulc-b33-unreviewed-replay"}));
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

test("receipt-only AP5.1 provenance pins actual deployed source and never accepts a failed receipt job",async()=>{
  const {AP51_LIVE:p,RECONCILE_KIND,RECONCILE_WORKFLOW,assertReconcileJournal,assertReconcileTraffic,assertReconciledReceipt}=await import("./ulc-linz-production-only-reconcile.mjs");
  const j={schema:1,kind:"ulc-permanent-production-recovery",worker:"appbasis-ulc-linz-production",phase:"traffic-command-returned",runId:p.originalRunId,sourceSha:p.sourceSha,previousProductionVersion:p.priorProductionVersion,stageVersion:p.stageVersion,newProductionVersion:p.productionVersion,bundleDigest:p.bundleDigest,backupRunId:p.backupRunId,receiptId:null,observedAt:p.observedAt};
  assert.equal(assertReconcileJournal(j),true);
  for(const bad of [{...j,phase:"uploaded"},{...j,receiptId:1},{...j,bundleDigest:HASH},{...j,extra:"unexpected"}])
    assert.throws(()=>assertReconcileJournal(bad),/RECEIPT ONLY STOP/);
  const prod={success:true,result:{deployments:[{id:p.deploymentId,versions:[{version_id:p.productionVersion,percentage:100}]}]}};
  const stage={success:true,result:{deployments:[{versions:[{version_id:p.stageVersion,percentage:100}]}]}};
  assert.equal(assertReconcileTraffic({production:prod,stage}),true);
  assert.throws(()=>assertReconcileTraffic({production:{...prod,result:{deployments:[]}},stage}),/RECEIPT ONLY STOP/);
  const b={sourceSha:p.sourceSha,productionVersion:p.productionVersion,environment:PERMANENT_EVIDENCE,runId:111,deploymentReceiptId:222};
  const payload={kind:RECONCILE_KIND,mainSha:p.sourceSha,productionVersion:p.productionVersion,priorProductionVersion:p.priorProductionVersion,stageVersion:p.stageVersion,stageUnchanged:true,sourceReviewedSha:p.reviewedHead,bundleDigest:p.bundleDigest,existingBackupRunId:p.backupRunId,reconciliationBackupRunId:333,originalFailedRunId:p.originalRunId,originalArtifactDigest:p.artifactDigest,originalDeploymentId:p.deploymentId,priorReceiptId:p.priorReceiptId,databaseWrites:0,roleChanges:0,secretChanges:0,stageTrafficChanges:0,workerUploads:0,productionTrafficChanges:0,prodIngressWorkersDev:true,reconciliationSourceSha:NEW,runId:b.runId};
  const receipt={id:b.deploymentReceiptId,environment:b.environment,sha:b.sourceSha,creator:{login:"github-actions[bot]"},payload};
  const statuses=[{state:"success",creator:{login:"github-actions[bot]"}}];
  const run={id:b.runId,head_sha:NEW,head_branch:"main",path:".github/workflows/"+RECONCILE_WORKFLOW,actor:{login:"martinirrgeher-cloud"},repository:{full_name:"martinirrgeher-cloud/appbasis"},status:"completed",conclusion:"success",run_attempt:1,event:"workflow_dispatch"};
  const job={name:"receipt-only",conclusion:"success",run_attempt:1,steps:["Verify exact original upload, reviewed source and twice strict LIVE (read only)","Recheck exact LIVE and sign receipt ONLY (no provider writes)"].map(name=>({name,status:"completed",conclusion:"success"}))};
  const input={plan:{baseline:b},receipt,statuses,run,jobs:{total_count:1,jobs:[job]}};
  assert.equal(assertPreviousProductionReceipt(input),true);
  for(const bad of [{...input,receipt:{...receipt,sha:NEW}},{...input,run:{...run,head_sha:p.sourceSha}},{...input,run:{...run,conclusion:"failure"}},
    {...input,receipt:{...receipt,payload:{...payload,workerUploads:1}}},{...input,receipt:{...receipt,payload:{...payload,originalArtifactDigest:"wrong"}}},
    {...input,jobs:{total_count:1,jobs:[{...job,steps:job.steps.slice(0,1)}]}},{...input,statuses:[{...statuses[0],state:"failure"}]}])
    assert.throws(()=>assertPreviousProductionReceipt(bad),/RECEIPT ONLY STOP/);
});

test("rollout retry never counts generic runtime error as PASS; migration-first requires old-worker compatibility",async()=>{
  const {isRetryableRolloutRuntime,assertMigrationFirstCompatibility}=await import("./ulc-linz-production-only-reconcile.mjs");
  const body={error:{code:"INTERNAL_ERROR",message:"The generated application request failed."}};
  const x={status:500,body,expectNew:true,retryTransientRuntime:true};
  assert.equal(isRetryableRolloutRuntime(x),true);
  for(const bad of [{...x,status:200},{...x,status:503},{...x,expectNew:false},{...x,retryTransientRuntime:false},{...x,body:{error:{code:"OTHER",message:body.error.message}}}])
    assert.equal(isRetryableRolloutRuntime(bad),false);
  const proof={previousSource:SHA,candidateSource:NEW,oldTables:75,newTables:76,oldWorkerOnOldSchema:true,oldWorkerOnNewSchema:true,newWorkerOnNewSchema:true,exactDisposableSchema:true,unchangedPrivileges:true};
  assert.equal(assertMigrationFirstCompatibility(proof),true);
  for(const flag of ["oldWorkerOnOldSchema","oldWorkerOnNewSchema","newWorkerOnNewSchema","exactDisposableSchema","unchangedPrivileges"])
    assert.throws(()=>assertMigrationFirstCompatibility({...proof,[flag]:false}),/RECEIPT ONLY STOP/);
});

import {loadUlcSchemaCatalog,readUlcSchemaCatalog} from "./ulc-linz-production-only-schema-catalog.mjs";
import {ap13OwnerContract,verifyAp13Ready} from "./ulc-linz-production-only-ap13.mjs";
import {V26_TABLE_COUNT,V27_TABLE_COUNT} from "./ulc-linz-v27-restore-shape.mjs";
import {V27_TABLES} from "./ulc-linz-v27-protected-acl.mjs";

test("QA-01 catalog projects immutable historical versions and verifies independent contract inputs",()=>{
  const read=path=>readFileSync(new URL("../"+path,import.meta.url));
  const accesses=[];
  const old=loadUlcSchemaCatalog(path=>{
    accesses.push(path);
    return read(path);
  },24);
  assert.deepEqual(Object.keys(old),["24"]);
  assert.ok(!accesses.some(path=>/ap14|ap15|athlete-module-access/.test(path)));
  const catalog=readUlcSchemaCatalog();
  assert.deepEqual(catalog[24],old[24]);
  assert.deepEqual(catalog[25].tables,catalog[24].tables);
  assert.deepEqual(catalog[26].tables.filter(t=>!catalog[25].tables.includes(t)),[
    "ulc_linz_masterdata_review","ulc_linz_person_created_event",
  ]);
  assert.deepEqual(catalog[27].tables.filter(t=>!catalog[26].tables.includes(t)),[...V27_TABLES].sort());
  assert.equal(catalog[26].tableCount,V26_TABLE_COUNT);
  assert.equal(catalog[27].tableCount,V27_TABLE_COUNT);
  for(const entry of Object.values(catalog)){
    assert.equal(entry.tableCount,new Set(entry.tables).size);
    assert.ok(Object.isFrozen(entry)&&Object.isFrozen(entry.tables));
  }
  assert.ok(Object.isFrozen(catalog));
  assert.throws(()=>loadUlcSchemaCatalog(read,28),/unsupported version/);
  const paths=[];
  loadUlcSchemaCatalog(path=>{paths.push(path);return read(path)});
  for(const changed of paths){
    assert.throws(()=>loadUlcSchemaCatalog(path=>path===changed?Buffer.concat([read(path),Buffer.from(" ")]):read(path)),/digest mismatch/,changed);
  }
});

test("QA-01 owner and backup gate rejects wrong table identity, count and rights for each version",async()=>{
  const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
  const model=ap13OwnerContract(read,27);
  for(const version of [24,26,27]){
    const opts={ap18V26:version>=26,v27:version===27};
    const rows=model.catalog[version].tables.map(relname=>({relname,ready:true}));
    for(const bad of [
      rows.slice(1),
      [...rows,{relname:"unexpected",ready:true}],
      rows.map((r,i)=>i===0?{...r,relname:"wrong_same_count"}:r),
      rows.map((r,i)=>i===0?{...r,ready:false}:r),
    ]){
      let queries=0;
      await assert.rejects(verifyAp13Ready({unsafe:async()=>{queries++;return bad}},model,opts),/owner\/backup inventory/);
      assert.equal(queries,1,"mismatch must stop before any further checks");
    }
    let queries=0;
    await assert.rejects(verifyAp13Ready({unsafe:async()=>{
      if(++queries===1)return rows;
      throw Error("next structural gate");
    }},model,opts),/next structural gate/);
    assert.equal(queries,2,"correct table list reaches the existing downstream check");
  }
  await assert.rejects(verifyAp13Ready({unsafe:async()=>{throw Error("unexpected query")}},ap13OwnerContract(read,24),{ap18V26:true}),/owner inventory input/);
});
