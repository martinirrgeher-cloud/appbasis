import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {
  assertK04FixOperator,assertK04SignedRecovery,
  assertK04FixStageBindingDelta,assertK04FixProductionUnchanged,
  assertK04FixWorkerIsolation,K04_FIX_GO,K04_FIX_WORKFLOW,
  K04_RECOVERY_EVIDENCE,K04_RECOVERY_DEPLOYMENT,K04_RECOVERY_RUN,
  K04_RECOVERY_SHA,K04_RECOVERY_STAGE_VERSION,
} from "./ulc-linz-k04-stage-fix-contract.mjs";
import {
  renderK04CanonicalWorkerConfigs,renderK04StageCalendarRestoreConfig,
  K04_STAGE_URL,K04_PRODUCTION_URL,
} from "./ulc-linz-k04-canonical-release-adapter.mjs";
const SHA="a".repeat(40);
const PROD="22222222-2222-4222-8222-222222222222";
const stageBindings=Object.freeze([
  {name:"APPBASIS_BASE_URL",type:"plain_text",id:null,text:K04_STAGE_URL},
  {name:"APPBASIS_BUILD_SHA",type:"plain_text",id:null,text:K04_RECOVERY_SHA},
  {name:"APPBASIS_GENERATED_APP_ID",type:"plain_text",id:null,text:"ulc-linz"},
  {name:"APPBASIS_REGISTRATION_CALENDAR_V17",type:"plain_text",id:null,text:"t19-stage-protected"},
  {name:"APPBASIS_RUNTIME_ENVIRONMENT",type:"plain_text",id:null,text:"generated-preview-ulc-linz"},
  {name:"APPBASIS_ULC_PILOT_TRAINING_WRITE_GUARD",type:"plain_text",id:null,text:"disabled"},
  {name:"BETTER_AUTH_SECRET",type:"secret_text",id:null,text:null},
  {name:"HYPERDRIVE",type:"hyperdrive",id:"11111111-1111-4111-8111-111111111111",text:null},
  {name:"SECURITY_LOG_HYPERDRIVE",type:"hyperdrive",id:"33333333-3333-4333-8333-333333333333",text:null},
]);
const prodBindings=Object.freeze([
  {name:"APPBASIS_BASE_URL",type:"plain_text",id:null,text:K04_PRODUCTION_URL},
  {name:"BETTER_AUTH_SECRET",type:"secret_text",id:null,text:null},
  {name:"HYPERDRIVE",type:"hyperdrive",id:"22222222-2222-4222-8222-222222222222",text:null},
  {name:"SECURITY_LOG_HYPERDRIVE",type:"hyperdrive",id:"44444444-4444-4444-8444-444444444444",text:null},
]);
const operator=()=>({
  GITHUB_EVENT_NAME:"workflow_dispatch",GITHUB_REPOSITORY:"martinirrgeher-cloud/appbasis",
  GITHUB_REF:"refs/heads/main",GITHUB_RUN_ATTEMPT:"1",GITHUB_SHA:SHA,
  GITHUB_RUN_ID:"48999999111",CANONICAL_STAGE_FIX_GO:K04_FIX_GO,
  GITHUB_WORKFLOW_REF:"martinirrgeher-cloud/appbasis/.github/workflows/"+
    K04_FIX_WORKFLOW+"@refs/heads/main",
});
test("manual fix requires fresh distinct exact first-attempt STAGE-only GO",()=>{
  assert.equal(assertK04FixOperator(operator()),true);
  for(const [key,value] of [
    ["GITHUB_EVENT_NAME","push"],["GITHUB_REF","refs/heads/test"],
    ["GITHUB_RUN_ATTEMPT","2"],["GITHUB_SHA","wrong"],
    ["CANONICAL_STAGE_FIX_GO","ULC-K04-CANONICAL-STAGE-RECOVERY-ONLY"],
    ["GITHUB_WORKFLOW_REF","repo/.github/workflows/ulc-linz-k04-canonical-stage-recovery.yml@refs/heads/main"],
    ["GITHUB_REPOSITORY","other/repo"],["GITHUB_RUN_ID","0"],
  ]) assert.throws(()=>assertK04FixOperator({...operator(),[key]:value}),/STOP/);
});
function recovery(){
  return {
    deployment:{
      id:K04_RECOVERY_DEPLOYMENT,sha:K04_RECOVERY_SHA,environment:K04_RECOVERY_EVIDENCE,
      payload:{kind:"k04-canonical-stage-live",runSha:K04_RECOVERY_SHA,
        mainSha:K04_RECOVERY_SHA,runId:K04_RECOVERY_RUN,
        recoveryOfFailedRunId:48876816148,
        stageVersion:K04_RECOVERY_STAGE_VERSION,stageBuildSha:K04_RECOVERY_SHA,
        productionVersion:PROD,productionUnchanged:true,
        sourceDigest:"e".repeat(64),bundleDigest:"f".repeat(64)},
    },
    status:[{state:"success"}],
    run:{id:K04_RECOVERY_RUN,head_sha:K04_RECOVERY_SHA,
      path:".github/workflows/ulc-linz-k04-canonical-stage-recovery.yml",
      event:"workflow_dispatch",run_attempt:1,
      status:"completed",conclusion:"success"},
    stageVersion:K04_RECOVERY_STAGE_VERSION,productionVersion:PROD,stageBindings,
  };
}
test("signer binds exact successful K04 recovery and live Worker version",()=>{
  assert.equal(assertK04SignedRecovery(recovery()).recoveryRunId,K04_RECOVERY_RUN);
  const a=recovery();
  a.deployment.payload.bundleDigest="x";
  assert.throws(()=>assertK04SignedRecovery(a),/STOP/);
  const changes=[
    x=>x.deployment.sha=SHA,
    x=>x.deployment.id=1,
    x=>x.deployment.payload.stageBuildSha=SHA,
    x=>x.deployment.payload.productionUnchanged=false,
    x=>x.run.conclusion="failure",
    x=>x.run.run_attempt=2,
    x=>x.status[0].state="failure",
    x=>x.stageVersion="99999999-9999-4999-8999-999999999999",
    x=>x.productionVersion="55555555-5555-4555-8555-555555555555",
    x=>x.stageBindings=[],
  ];
  for(const mutate of changes){
    const x=recovery();mutate(x);
    assert.throws(()=>assertK04SignedRecovery(x),/STOP/);
  }
});
test("exact Stage binding diff changes only Build-SHA and protected calendar marker",()=>{
  const next=stageBindings.map(x=>x.name==="APPBASIS_BUILD_SHA"?{...x,text:SHA}:
    x.name==="APPBASIS_REGISTRATION_CALENDAR_V17"?{...x,text:"enabled"}:x);
  assert.equal(assertK04FixStageBindingDelta(stageBindings,next,SHA),true);
  for(const bad of [
    next.map(x=>x.name==="HYPERDRIVE"?{...x,id:"other"}:x),
    next.map(x=>x.name==="BETTER_AUTH_SECRET"?{...x,type:"plain_text",text:"leak"}:x),
    next.map(x=>x.name==="APPBASIS_REGISTRATION_CALENDAR_V17"?{...x,text:"t19-stage-protected"}:x),
    next.filter(x=>x.name!=="SECURITY_LOG_HYPERDRIVE"),
    [...next,next[0]],
  ]) assert.throws(()=>assertK04FixStageBindingDelta(stageBindings,bad,SHA),/STOP/);
  assert.throws(()=>assertK04FixStageBindingDelta(stageBindings,next,"bad"),/STOP/);
});
test("Production version, bindings, origins and target untouched by Stage-only update",()=>{
  assert.equal(assertK04FixProductionUnchanged({
    beforeVersion:PROD,afterVersion:PROD,stageVersion:K04_RECOVERY_STAGE_VERSION,
    beforeBindings:prodBindings,afterBindings:prodBindings,
  }),true);
  for(const changes of [
    {afterVersion:"55555555-5555-4555-8555-555555555555"},
    {stageVersion:PROD},
    {afterBindings:[...prodBindings,{name:"APPBASIS_REGISTRATION_CALENDAR_V17",text:"enabled"}]},
  ])assert.throws(()=>assertK04FixProductionUnchanged({
    beforeVersion:PROD,afterVersion:PROD,stageVersion:K04_RECOVERY_STAGE_VERSION,
    beforeBindings:prodBindings,afterBindings:prodBindings,...changes,
  }),/STOP/);
});
test("generate the same canonical source, but Stage-only exact OFF→ON config",()=>{
  const configs=renderK04CanonicalWorkerConfigs({
    buildSha:SHA,stageBindings,productionBindings:prodBindings,
  });
  const result=renderK04StageCalendarRestoreConfig({
    configs,operatorGo:K04_FIX_GO,
  });
  assert.equal(assertK04FixWorkerIsolation(result),true);
  assert.equal(result.production,configs.production);
  assert.equal(result.stage.vars.APPBASIS_REGISTRATION_CALENDAR_V17,"enabled");
  for(const patch of [
    {stage:{...result.stage,name:"appbasis-ulc-linz-production"}},
    {production:{...result.production,vars:{...result.production.vars,
      APPBASIS_REGISTRATION_CALENDAR_V17:"enabled"}}},
    {stage:{...result.stage,vars:{...result.stage.vars,
      APPBASIS_ULC_PILOT_TRAINING_WRITE_GUARD:"enabled"}}},
  ])assert.throws(()=>assertK04FixWorkerIsolation({...result,...patch}),/STOP/);
});

test("K04 Stage live SQL keeps PostgreSQL camelCase calendar alias quoted",async()=>{
  // The actual failed Stage run #48944393303 returned a false calendar drift:
  // PostgreSQL folds unquoted AS kidsTuesday to the key "kidstuesday".
  // Preserve the strict guard AND the expected camelCase row property.
  const source=await readFile(fileURLToPath(new URL(
    "./ulc-linz-k04-stage-fix-release.mjs",import.meta.url)),"utf8");
  assert.ok(source.includes(String.raw`AS \"kidsTuesday\"`),
    "SQL alias must be quoted to preserve the camelCase object key");
  assert.ok(!source.includes("AS kidsTuesday"),
    "unquoted PostgreSQL identifier silently lowercases the result key");
  assert.ok(source.includes("cal[0].kidsTuesday===true"));
  assert.ok(source.includes("cal[0].rules>=4"));
  assert.ok(source.includes("cal[0].exceptions>=2"));
  assert.match(source,/SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY/);
});
