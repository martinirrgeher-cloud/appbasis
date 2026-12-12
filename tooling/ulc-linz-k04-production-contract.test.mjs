import test from "node:test";
import assert from "node:assert/strict";
import {
  assertK04ProductionOperator,assertK04SignedStageFix,
  assertK04PriorProductionPreflightOnlyFailure,
  assertK04OnlyProductionReleaseFiles,assertK04ProdRuntimeBindings,
  assertK04ProdStageFrozen,assertK04ProdTargetConfig,
  K04_PROD_GO,K04_PROD_WORKFLOW,K04_ACCEPTED_STAGE_SHA,
  K04_ACCEPTED_STAGE_VERSION,K04_ACCEPTED_STAGE_RUN,
  K04_ACCEPTED_STAGE_DEPLOYMENT,
  K04_FAILED_PRODUCTION_RUN,K04_FAILED_PRODUCTION_SHA,
} from "./ulc-linz-k04-production-contract.mjs";
import {
  renderK04CanonicalWorkerConfigs,renderK04StageCalendarRestoreConfig,
  K04_STAGE_CALENDAR_RESTORE_GO,K04_STAGE_URL,K04_PRODUCTION_URL,
  assertK04ProtectedBindings,
} from "./ulc-linz-k04-canonical-release-adapter.mjs";
const PROD="22222222-2222-4222-8222-222222222222";
const SHA=K04_ACCEPTED_STAGE_SHA;
const stageBindings=[
  {name:"APPBASIS_BASE_URL",type:"plain_text",id:null,text:K04_STAGE_URL},
  {name:"APPBASIS_BUILD_SHA",type:"plain_text",id:null,text:SHA},
  {name:"APPBASIS_GENERATED_APP_ID",type:"plain_text",id:null,text:"ulc-linz"},
  {name:"APPBASIS_REGISTRATION_CALENDAR_V17",type:"plain_text",id:null,text:"enabled"},
  {name:"APPBASIS_RUNTIME_ENVIRONMENT",type:"plain_text",id:null,text:"generated-preview-ulc-linz"},
  {name:"APPBASIS_ULC_PILOT_TRAINING_WRITE_GUARD",type:"plain_text",id:null,text:"disabled"},
  {name:"BETTER_AUTH_SECRET",type:"secret_text",id:null,text:null},
  {name:"HYPERDRIVE",type:"hyperdrive",id:"11111111-1111-4111-8111-111111111111",text:null},
  {name:"SECURITY_LOG_HYPERDRIVE",type:"hyperdrive",id:"33333333-3333-4333-8333-333333333333",text:null},
];
const prodBindings=[
  {name:"APPBASIS_BASE_URL",type:"plain_text",id:null,text:K04_PRODUCTION_URL},
  {name:"APPBASIS_BUILD_SHA",type:"plain_text",id:null,text:"f".repeat(40)},
  {name:"BETTER_AUTH_SECRET",type:"secret_text",id:null,text:null},
  {name:"HYPERDRIVE",type:"hyperdrive",id:"22222222-2222-4222-8222-222222222222",text:null},
  {name:"SECURITY_LOG_HYPERDRIVE",type:"hyperdrive",id:"44444444-4444-4444-8444-444444444444",text:null},
];
function operator(){return {
  GITHUB_EVENT_NAME:"workflow_dispatch",GITHUB_REPOSITORY:"martinirrgeher-cloud/appbasis",
  GITHUB_REF:"refs/heads/main",GITHUB_RUN_ATTEMPT:"1",GITHUB_RUN_ID:"555555",
  GITHUB_SHA:"a".repeat(40),CANONICAL_PRODUCTION_GO:K04_PROD_GO,
  GITHUB_WORKFLOW_REF:"martinirrgeher-cloud/appbasis/.github/workflows/"+
    K04_PROD_WORKFLOW+"@refs/heads/main",
};}
test("K04 Production is a distinct first-attempt main-only manual operator action",()=>{
  assert.equal(assertK04ProductionOperator(operator()),true);
  for(const [k,v] of [
    ["GITHUB_EVENT_NAME","push"],["GITHUB_REF","refs/heads/preview"],
    ["GITHUB_RUN_ATTEMPT","2"],["GITHUB_SHA","wrong"],
    ["CANONICAL_PRODUCTION_GO","ULC-K04-CALENDAR-STAGE-RESTORE-ONLY"],
    ["GITHUB_WORKFLOW_REF","repo/.github/workflows/ulc-linz-k04-stage-fix-release.yml@refs/heads/main"],
    ["GITHUB_REPOSITORY","other/repo"],["GITHUB_RUN_ID","0"],
  ])assert.throws(()=>assertK04ProductionOperator({...operator(),[k]:v}),/STOP/);
});
const steps=[
  "Read signed successful K04 Recovery, exact Stage/Production bindings and G04-v17 Neon readiness (SQL READ ONLY)",
  "Compile IDENTICAL canonical Stage/Production JS with Stage-only calendar switch (OFFLINE DRY RUN)",
  "Update ONLY the bound Stage Worker once and verify four independent LIVE probes; Production unchanged",
  "Record signed Stage FIX technical receipt after repeated LIVE verification; Fachabnahme separate",
];
function signed(){
  return {
    deployment:{
      id:K04_ACCEPTED_STAGE_DEPLOYMENT,
      environment:"ulc-linz-k04-stage-fix-evidence",sha:SHA,
      creator:{login:"github-actions[bot]"},
      payload:{kind:"k04-stage-fix-live",mainSha:SHA,
        runId:K04_ACCEPTED_STAGE_RUN,stageVersion:K04_ACCEPTED_STAGE_VERSION,
        productionVersion:PROD,productionUnchanged:true,
        calendarFlag:"enabled",G04Readiness:true,recoveryEvidenceId:8484632828,
        bundleDigest:"f".repeat(64),databaseWrites:0,permissionChanges:0},
    },
    status:[{state:"success",creator:{login:"github-actions[bot]"},
      environment_url:K04_STAGE_URL,
      description:"K04 Stage FIX technical LIVE PASS; awaiting group-calendar user test"}],
    run:{id:K04_ACCEPTED_STAGE_RUN,event:"workflow_dispatch",
      head_branch:"main",path:".github/workflows/ulc-linz-k04-stage-fix-release.yml",
      head_sha:SHA,run_attempt:1,status:"completed",conclusion:"success"},
    jobs:[{name:"ulc-k04-stage-fix-only",status:"completed",conclusion:"success",
      steps:steps.map(name=>({name,status:"completed",conclusion:"success"}))}],
    liveStageVersion:K04_ACCEPTED_STAGE_VERSION,
    liveStageBindings:stageBindings,productionVersion:PROD,
  };
}
test("production requires the exact real successful calendar Stage FIX, not T19/Recovery or fabricated metadata",()=>{
  const x=signed();
  const receipt=assertK04SignedStageFix(x);
  assert.equal(receipt.stageSha,SHA);
  assert.equal(receipt.stageVersion,K04_ACCEPTED_STAGE_VERSION);
  assert.equal(receipt.bundleDigest,"f".repeat(64));
  for(const change of [
    x=>x.deployment.sha="e".repeat(40),
    x=>x.deployment.environment="ulc-linz-k04-canonical-stage-evidence",
    x=>x.deployment.payload.calendarFlag="t19-stage-protected",
    x=>x.deployment.payload.productionUnchanged=false,
    x=>x.deployment.payload.G04Readiness=false,
    x=>x.deployment.payload.bundleDigest="x",
    x=>x.deployment.payload.stageVersion="44444444-4444-4444-8444-444444444444",
    x=>x.deployment.payload.databaseWrites=1,
    x=>x.status[0].state="failure",
    x=>x.deployment.creator.login="other",
    x=>x.status[0].creator.login="other",
    x=>x.status[0].environment_url="https://unreviewed.example",
    x=>x.status[0].description="Unsigned Stage success",
    x=>x.run.run_attempt=2,
    x=>x.run.conclusion="failure",
    x=>x.jobs[0].conclusion="failure",
    x=>x.jobs[0].steps[0].conclusion="skipped",
    x=>x.liveStageVersion="44444444-4444-4444-8444-444444444444",
    x=>x.liveStageBindings=[],
    x=>x.productionVersion="44444444-4444-4444-8444-444444444444",
  ]){
    const t=structuredClone(signed());change(t);
    assert.throws(()=>assertK04SignedStageFix(t),/STOP/);
  }
});
test("main changed ONLY by separate reviewed Production release code since signed Stage acceptance",()=>{
  const names=[
    "tooling/ulc-linz-k04-production-contract.mjs",
    "tooling/ulc-linz-k04-production-contract.test.mjs",
    "tooling/ulc-linz-k04-production-release.mjs",
    "tooling/ulc-linz-k04-production-source-policy.test.mjs",
    ".github/workflows/ulc-linz-k04-canonical-production-release.yml",
    ".github/workflows/ulc-linz-k04-canonical-production-recovery.yml",
    ".github/workflows/ulc-linz-k04-production-source-policy.yml",
  ];
  assert.equal(assertK04OnlyProductionReleaseFiles(names),true);
  for(const bad of [
    ["apps/ulc-linz/worker/index.ts"],
    ["apps/ulc-linz/worker/canonical-protected.ts"],
    ["packages/database/src/node-runtime.mjs"],
    [".github/workflows/ulc-linz-k04-stage-fix-release.yml"],
    ["tooling/ulc-linz-k04-stage-fix-release.mjs"],
  ])assert.throws(()=>assertK04OnlyProductionReleaseFiles([...names,...bad]),/STOP/);
  assert.throws(()=>assertK04OnlyProductionReleaseFiles([]),/STOP/);
});

function originalPreflightOnlyFailure(){
  const steps=[
    ["Require independent first-attempt exact main PRODUCTION GO","success"],
    ["Independent Production source, signed Stage and one-shot STOP contract (OFFLINE ONLY)","success"],
    ["Verify signed Stage FIX, T54 Production, exact four Hyperdrives, active calendar guard and v3 role (SQL READ ONLY)","failure"],
    ["Dry-run BOTH canonical Workers and compare exact JS digest to signed LIVE Stage (NO PROVIDER WRITE)","skipped"],
    ["Publish ONLY Production Worker, preserve Stage, verify 4 LIVE origin auth binding and calendar probes","skipped"],
    ["Sign independent K04 Production-only LIVE receipt, Production user Fachabnahme separate","skipped"],
    ["Remove ONLY generated Production release configs","success"],
  ];
  return {
    run:{id:K04_FAILED_PRODUCTION_RUN,head_sha:K04_FAILED_PRODUCTION_SHA,
      head_branch:"main",event:"workflow_dispatch",run_attempt:1,
      path:".github/workflows/ulc-linz-k04-canonical-production-release.yml",
      status:"completed",conclusion:"failure"},
    jobs:{total_count:1,jobs:[{name:"ulc-k04-production-only",
      status:"completed",conclusion:"failure",
      steps:steps.map(([name,conclusion])=>({name,status:"completed",conclusion}))}]},
  };
}
test("K04 Recovery only after exact first Production FAIL BEFORE any upload or receipt",()=>{
  assert.equal(assertK04PriorProductionPreflightOnlyFailure(originalPreflightOnlyFailure()).providerWrites,0);
  const mutations=[
    x=>x.run.id=1,
    x=>x.run.head_sha="f".repeat(40),
    x=>x.run.run_attempt=2,
    x=>x.run.event="push",
    x=>x.run.path=".github/workflows/ulc-linz-k04-canonical-production-recovery.yml",
    x=>x.run.conclusion="success",
    x=>x.jobs.total_count=2,
    x=>x.jobs.jobs[0].conclusion="success",
    x=>x.jobs.jobs[0].steps.find(s=>s.name.startsWith("Verify signed")).conclusion="success",
    x=>x.jobs.jobs[0].steps.find(s=>s.name.startsWith("Dry-run BOTH")).conclusion="success",
    x=>x.jobs.jobs[0].steps.find(s=>s.name.startsWith("Publish ONLY")).conclusion="success",
    x=>x.jobs.jobs[0].steps.find(s=>s.name.startsWith("Sign independent")).conclusion="success",
    x=>x.jobs.jobs[0].steps.splice(4,1),
  ];
  for(const mutate of mutations){
    const sample=structuredClone(originalPreflightOnlyFailure());
    mutate(sample);
    assert.throws(()=>assertK04PriorProductionPreflightOnlyFailure(sample),/STOP/);
  }
});
test("K04 Prod Cloudflare ID proof uses canonical securityHyperdriveId, never unbound name",()=>{
  const ids=assertK04ProtectedBindings("production",prodBindings);
  assert.deepEqual(Object.keys(ids).sort(),
    ["applicationHyperdriveId","securityHyperdriveId"]);
  assert.equal(ids.securityHyperdriveId,
    prodBindings.find(x=>x.name==="SECURITY_LOG_HYPERDRIVE").id);
  assert.ok(ids.securityHyperdriveId!==undefined);
});

test("Production binding must preserve existing secret/HYPERDRIVE identity; only Build SHA changes",()=>{
  const after=prodBindings.map(x=>x.name==="APPBASIS_BUILD_SHA"?{...x,text:SHA}:x);
  assert.equal(assertK04ProdRuntimeBindings({before:prodBindings,after,buildSha:SHA}),true);
  for(const bad of [
    after.map(x=>x.name==="BETTER_AUTH_SECRET"?{...x,type:"plain_text",text:"secret"}:x),
    after.map(x=>x.name==="HYPERDRIVE"?{...x,id:"different"}:x),
    after.map(x=>x.name==="APPBASIS_BUILD_SHA"?{...x,text:"0".repeat(40)}:x),
    [...after,{name:"APPBASIS_REGISTRATION_CALENDAR_V17",type:"plain_text",text:"enabled"}],
    after.filter(x=>x.name!=="SECURITY_LOG_HYPERDRIVE"),
  ])assert.throws(()=>assertK04ProdRuntimeBindings({
    before:prodBindings,after:bad,buildSha:SHA}),/STOP/);
});
test("Stage LIVE version, calendar marker, secret and both Hyperdrives remain exact",()=>{
  assert.equal(assertK04ProdStageFrozen({
    beforeVersion:K04_ACCEPTED_STAGE_VERSION,
    afterVersion:K04_ACCEPTED_STAGE_VERSION,
    beforeBindings:stageBindings,afterBindings:stageBindings,
    productionVersion:PROD,
  }),true);
  for(const candidate of [
    {afterVersion:PROD},
    {afterBindings:[...stageBindings,{name:"LEAK",type:"plain_text",text:"new"}]},
    {productionVersion:K04_ACCEPTED_STAGE_VERSION},
  ])assert.throws(()=>assertK04ProdStageFrozen({
    beforeVersion:K04_ACCEPTED_STAGE_VERSION,
    afterVersion:K04_ACCEPTED_STAGE_VERSION,
    beforeBindings:stageBindings,afterBindings:stageBindings,
    productionVersion:PROD,...candidate,
  }),/STOP/);
});
test("same canonical Worker bundle for Stage and Prod, Stage calendar stays ON, no Prod preview flag",()=>{
  // The canonical T19 renderer demands protected Stage OFF at input.
  // Adapt ONLY a copy of the signed LIVE Stage calendar marker to reconstruct
  // its source config, then reapply the separately signed Stage FIX opt-in.
  const baselineStage=stageBindings.map(x=>
    x.name==="APPBASIS_REGISTRATION_CALENDAR_V17"?{...x,text:"t19-stage-protected"}:x);
  const a=renderK04CanonicalWorkerConfigs({
    buildSha:SHA,stageBindings:baselineStage,productionBindings:prodBindings,
  });
  const result=renderK04StageCalendarRestoreConfig({
    configs:a,operatorGo:K04_STAGE_CALENDAR_RESTORE_GO,
  });
  assert.equal(assertK04ProdTargetConfig({...result,buildSha:SHA}),true);
  assert.equal(result.production.vars.APPBASIS_BUILD_SHA,SHA);
  assert.equal(result.production.workers_dev,true);
  assert.equal(result.production.vars.APPBASIS_REGISTRATION_CALENDAR_V17,undefined);
  assert.equal(result.stage.vars.APPBASIS_REGISTRATION_CALENDAR_V17,"enabled");
  for(const patch of [
    {production:{...result.production,workers_dev:false}},
    {production:{...result.production,vars:{...result.production.vars,
      APPBASIS_REGISTRATION_CALENDAR_V17:"enabled"}}},
    {stage:{...result.stage,vars:{...result.stage.vars,
      APPBASIS_REGISTRATION_CALENDAR_V17:"t19-stage-protected"}}},
  ])assert.throws(()=>assertK04ProdTargetConfig({...result,...patch,buildSha:SHA}),/STOP/);
});
