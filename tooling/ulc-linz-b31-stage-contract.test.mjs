import test from "node:test";
import assert from "node:assert/strict";
import {
  B31_STAGE,B31_PRODUCTION,B31_STAGE_URL,B31_PRODUCTION_URL,
  B31_EVIDENCE,B31_STATUS,B31_WORKFLOW,B31_K04_BOOTSTRAP,
  assertB31Session,assertB31WorkerRoutes,assertB31Bindings,
  bindingFingerprint,assertB31CandidateBindings,assertB31ImmutableLive,
  assertB31RollbackTarget,makeB31Receipt,normalizeB31Evidence,
  assertB31K04BootstrapEvidence,renderB31CanonicalConfigs,
} from "./ulc-linz-b31-stage-contract.mjs";
const SHA="a".repeat(40),PREV_SHA="b".repeat(40);
const A="11111111-2222-3333-4444-555555555555";
const B="22222222-3333-4444-5555-666666666666";
const P="33333333-4444-5555-6666-777777777777";
const H1="aaaaaaaa-1111-2222-3333-000000000001";
const H2="aaaaaaaa-1111-2222-3333-000000000002";
const H3="bbbbbbbb-1111-2222-3333-000000000003";
const H4="bbbbbbbb-1111-2222-3333-000000000004";
const base=[
  {name:"HYPERDRIVE",type:"hyperdrive",id:H1},
  {name:"SECURITY_LOG_HYPERDRIVE",type:"hyperdrive",id:H2},
  {name:"BETTER_AUTH_SECRET",type:"secret_text"},
  {name:"APPBASIS_BASE_URL",type:"plain_text",text:B31_STAGE_URL},
  {name:"APPBASIS_RUNTIME_ENVIRONMENT",type:"plain_text",
    text:"generated-preview-ulc-linz"},
  {name:"APPBASIS_REGISTRATION_CALENDAR_V17",type:"plain_text",
    text:"t19-stage-protected"},
  {name:"APPBASIS_ULC_PILOT_TRAINING_WRITE_GUARD",type:"plain_text",
    text:"disabled"},
  {name:"APPBASIS_GENERATED_APP_ID",type:"plain_text",text:"ulc-linz"},
  {name:"APPBASIS_BUILD_SHA",type:"plain_text",text:PREV_SHA},
];
const prod=[
  {name:"HYPERDRIVE",type:"hyperdrive",id:H3},
  {name:"SECURITY_LOG_HYPERDRIVE",type:"hyperdrive",id:H4},
  {name:"BETTER_AUTH_SECRET",type:"secret_text"},
  {name:"APPBASIS_BASE_URL",type:"plain_text",text:B31_PRODUCTION_URL},
  {name:"APPBASIS_GENERATED_APP_ID",type:"plain_text",text:"ulc-linz"},
  {name:"APPBASIS_BUILD_SHA",type:"plain_text",text:PREV_SHA},
];
const session=(delta={})=>({
  GITHUB_REPOSITORY:"martinirrgeher-cloud/appbasis",
  GITHUB_EVENT_NAME:"workflow_dispatch",GITHUB_REF:"refs/heads/main",
  GITHUB_RUN_ATTEMPT:"1",GITHUB_RUN_ID:"110011",
  GITHUB_SHA:SHA,B31_EXPECTED_MAIN_SHA:SHA,
  GITHUB_WORKFLOW_REF:"martinirrgeher-cloud/appbasis/.github/workflows/"+
    B31_WORKFLOW+"@refs/heads/main",
  B31_ACTION:"release",B31_GO:"ULC-B31-STAGE-RELEASE",
  ...delta,
});
test("B31 exact main/session/GO/first-attempt actions are fail-closed",()=>{
  assert.equal(assertB31Session(session()).mode,"release");
  assert.equal(assertB31Session(session({
    B31_ACTION:"rollback",B31_GO:"ULC-B31-STAGE-ROLLBACK",
  })).targetEvidenceId,null);
  for(const [key,value] of [
    ["GITHUB_REPOSITORY","attacker/repo"],
    ["GITHUB_EVENT_NAME","push"],["GITHUB_REF","refs/heads/recovery"],
    ["GITHUB_RUN_ATTEMPT","2"],["GITHUB_RUN_ID","0"],
    ["GITHUB_SHA","wrong"],["B31_EXPECTED_MAIN_SHA",PREV_SHA],
    ["GITHUB_WORKFLOW_REF","retired-stage.yml@refs/heads/main"],
    ["B31_ACTION","production"],["B31_GO","ULC-B31-STAGE-ROLLBACK"],
    ["B31_EXPECTED_STAGE_VERSION",A],["B31_TARGET_EVIDENCE_ID","123"],
  ])assert.throws(()=>assertB31Session(session({[key]:value})),/B31 STAGE STOP/,key);
  for(const bad of ["0","1x","12.5","-1","1e3"])
    assert.throws(()=>assertB31Session(session({
      B31_ACTION:"rollback",B31_GO:"ULC-B31-STAGE-ROLLBACK",
      B31_TARGET_EVIDENCE_ID:bad,
    })),/B31 STAGE STOP/);
});
test("worker route and bindings isolation, including duplicate secrets",()=>{
  const worker=name=>({success:true,result:{
    name,subdomain:{enabled:true,previews_enabled:false},
    references:{domains:[]},
  }});
  const st=worker(B31_STAGE),pr=worker(B31_PRODUCTION);
  assert.equal(assertB31WorkerRoutes(st,pr),true);
  assert.equal(assertB31Bindings(base,prod).stage.applicationHyperdriveId,H1);
  assert.throws(()=>assertB31WorkerRoutes({...st,result:{...st.result,
    name:B31_PRODUCTION}},pr),/B31 STAGE STOP/);
  assert.throws(()=>assertB31Bindings(base,prod.map(x=>
    x.name==="HYPERDRIVE"?{...x,id:H1}:x)),/B31 STAGE STOP/);
  assert.throws(()=>assertB31Bindings([...base,
    {name:"BETTER_AUTH_SECRET",type:"plain_text",text:"insecure"}],prod),/STOP/);
  assert.throws(()=>bindingFingerprint([...base,
    {name:"EXTRA",type:"secret_text",text:"sensitive"}]),/B31 STAGE STOP/);
});
test("B31.1 preserves K04 enabled calendar without changing Production config",()=>{
  const enabled=base.map(x=>x.name==="APPBASIS_REGISTRATION_CALENDAR_V17"?
    {...x,text:"enabled"}:x);
  assert.equal(assertB31Bindings(enabled,prod).calendarFlag,"enabled");
  assert.equal(assertB31Bindings(base,prod).calendarFlag,"t19-stage-protected");
  const pair=renderB31CanonicalConfigs({
    buildSha:SHA,stageBindings:enabled,productionBindings:prod,
  });
  assert.equal(pair.stage.name,B31_STAGE);
  assert.equal(pair.production.name,B31_PRODUCTION);
  assert.equal(pair.stage.vars.APPBASIS_REGISTRATION_CALENDAR_V17,"enabled");
  assert.equal(pair.stage.vars.APPBASIS_BUILD_SHA,SHA);
  assert.equal(pair.production.vars.APPBASIS_REGISTRATION_CALENDAR_V17,undefined);
  assert.equal(pair.production.vars.APPBASIS_RUNTIME_ENVIRONMENT,undefined);
  const old=renderB31CanonicalConfigs({
    buildSha:SHA,stageBindings:base,productionBindings:prod,
  });
  assert.equal(old.stage.vars.APPBASIS_REGISTRATION_CALENDAR_V17,
    "t19-stage-protected");
  assert.throws(()=>assertB31Bindings(enabled.map(x=>
    x.name==="APPBASIS_REGISTRATION_CALENDAR_V17"?
      {...x,text:"unsafe-preview"}:x),prod),/B31 STAGE STOP/);
  assert.throws(()=>renderB31CanonicalConfigs({
    buildSha:SHA,stageBindings:enabled,productionBindings:prod.map(x=>
      x.name==="HYPERDRIVE"?{...x,id:H1}:x),
  }),/B31 STAGE STOP/);
});
test("B31.1 authenticates the exact successful K04 Stage FIX receipt",()=>{
  const signed=B31_K04_BOOTSTRAP;
  const live=base.map(x=>x.name==="APPBASIS_REGISTRATION_CALENDAR_V17"?
    {...x,text:"enabled"}:x.name==="APPBASIS_BUILD_SHA"?
      {...x,text:signed.sha}:x);
  const payload={
    kind:"k04-stage-fix-live",mainSha:signed.sha,runId:signed.runId,
    stageVersion:signed.stageVersion,
    previousStageVersion:"bfbe344e-ee2a-4aef-b894-14982c868b0f",
    productionVersion:P,productionUnchanged:true,calendarFlag:"enabled",
    G04Readiness:true,recoveryEvidenceId:8484632828,
    bundleDigest:"e".repeat(64),databaseWrites:0,permissionChanges:0,
  };
  const deployment={id:signed.evidenceId,
    environment:"ulc-linz-k04-stage-fix-evidence",
    sha:signed.sha,creator:{login:"github-actions[bot]"},payload};
  const status=[{creator:{login:"github-actions[bot]"},
    state:"success",description:signed.status,environment_url:B31_STAGE_URL}];
  const run={id:signed.runId,event:"workflow_dispatch",head_branch:"main",
    path:".github/workflows/ulc-linz-k04-stage-fix-release.yml",
    head_sha:signed.sha,run_attempt:1,status:"completed",conclusion:"success"};
  const jobs={total_count:1,jobs:[{run_id:signed.runId,
    name:"ulc-k04-stage-fix-only",status:"completed",
    conclusion:"success",run_attempt:1}]};
  const values={deployment,status,run,jobs,
    stageVersion:signed.stageVersion,stageBindings:live};
  const accepted=assertB31K04BootstrapEvidence(values);
  assert.equal(accepted.mode,"k04-stage-fix");
  assert.equal(accepted.workerIdentity,"canonical");
  assert.equal(accepted.toStageVersion,signed.stageVersion);
  assert.equal(accepted.stageBindingsDigest,bindingFingerprint(live));
  for(const delta of [
    {stageVersion:A},
    {deployment:{...deployment,id:900}},
    {deployment:{...deployment,creator:{login:"attacker"}}},
    {deployment:{...deployment,payload:{...payload,calendarFlag:"t19-stage-protected"}}},
    {deployment:{...deployment,payload:{...payload,permissionChanges:1}}},
    {deployment:{...deployment,payload:{...payload,productionUnchanged:false}}},
    {status:[{...status[0],state:"failure"}]},
    {run:{...run,run_attempt:2}},
    {jobs:{total_count:1,jobs:[{...jobs.jobs[0],conclusion:"failure"}]}},
    {stageBindings:live.map(x=>x.name==="APPBASIS_BUILD_SHA"?
      {...x,text:SHA}:x)},
    {stageBindings:base},
  ])assert.throws(()=>assertB31K04BootstrapEvidence({...values,...delta}),
    /B31 STAGE STOP/);
  const next=base.map(x=>x.name==="APPBASIS_BUILD_SHA"?
    {...x,text:SHA}:x.name==="APPBASIS_REGISTRATION_CALENDAR_V17"?
      {...x,text:"enabled"}:x);
  assert.equal(assertB31CandidateBindings({
    before:live,after:next,sha:SHA,
  }),true);
  assert.equal(assertB31RollbackTarget({
    current:{evidenceId:100,previousEvidenceId:signed.evidenceId,
      toStageVersion:B,success:true},
    previous:accepted,target:accepted,actualTargetBindings:live,
    actualTargetBuildSha:signed.sha,previewCompatible:true,
  }),true);
});
test("only APPBASIS_BUILD_SHA changes for canonical candidate",()=>{
  const candidate=base.map(x=>x.name==="APPBASIS_BUILD_SHA"?{...x,text:SHA}:x);
  assert.equal(assertB31CandidateBindings({before:base,after:candidate,sha:SHA}),true);
  for(const invalid of [
    candidate.map(x=>x.name==="HYPERDRIVE"?{...x,id:H3}:x),
    candidate.map(x=>x.name==="APPBASIS_BASE_URL"?{...x,text:B31_PRODUCTION_URL}:x),
    candidate.filter(x=>x.name!=="BETTER_AUTH_SECRET"),
    [...candidate,{name:"BAD",type:"plain_text",text:"new"}],
  ])assert.throws(()=>assertB31CandidateBindings({
    before:base,after:invalid,sha:SHA}),/B31 STAGE STOP/);
});
test("immutable comparison forbids Production and Stage drift",()=>{
  const b={stageVersion:A,productionVersion:P,
    stageBindings:base,productionBindings:prod};
  assert.equal(assertB31ImmutableLive(b,{...b}),true);
  assert.throws(()=>assertB31ImmutableLive(b,{...b,
    productionVersion:B}),/B31 STAGE STOP/);
  assert.throws(()=>assertB31ImmutableLive(b,{...b,
    stageBindings:base.map(x=>x.name==="HYPERDRIVE"?{...x,id:H3}:x)
  }),/B31 STAGE STOP/);
  assert.equal(assertB31ImmutableLive(b,{...b,stageVersion:B},
    {allowStageVersion:B}),true);
});
function rollbackFixture(){
  const target={evidenceId:100,mode:"release",workerIdentity:"canonical",
    toStageVersion:A,
    toBuildSha:PREV_SHA,stageBindingsDigest:bindingFingerprint(base),
    stageTrafficPercent:100,productionUnchanged:true,success:true};
  const current={evidenceId:101,previousEvidenceId:100,
    toStageVersion:B,success:true};
  return {current,previous:target,target,actualTargetBindings:base,
    actualTargetBuildSha:PREV_SHA,previewCompatible:true};
}
test("rollback ONLY previous signed healthy/schema-compatible version",()=>{
  const x=rollbackFixture();
  assert.equal(assertB31RollbackTarget(x),true);
  for(const edit of [
    {target:{...x.target,evidenceId:99}},
    {target:{...x.target,success:false}},
    {target:{...x.target,stageTrafficPercent:50}},
    {target:{...x.target,mode:"forged"}},
    {target:{...x.target,workerIdentity:"forged"}},
    {target:{...x.target,workerIdentity:"legacy-p05"}},
    {previewCompatible:false},
    {actualTargetBuildSha:SHA},
    {actualTargetBindings:base.map(y=>
      y.name==="HYPERDRIVE"?{...y,id:H3}:y)},
    {current:{...x.current,previousEvidenceId:99}},
  ])assert.throws(()=>assertB31RollbackTarget({...x,...edit}),/B31 STAGE STOP/);
});
test("success receipt requires all mandatory readbacks and cannot forge FAILED",()=>{
  const payload=makeB31Receipt({
    mode:"release",runId:123,runSha:SHA,
    fromStageVersion:A,toStageVersion:B,toBuildSha:SHA,
    sourceDigest:"e".repeat(64),previousEvidenceId:100,
    targetEvidenceId:null,productionVersion:P,
    stageBindingsDigest:bindingFingerprint(base),
    previewCompatibilityEvidence:"stage-v3-70-readonly",
    workerIdentity:"canonical",
    fromStageBuildSha:PREV_SHA,
    fromStageBindingsDigest:bindingFingerprint(base),
  });
  const deployment={id:101,environment:B31_EVIDENCE,sha:SHA,
    creator:{login:"github-actions[bot]"},payload};
  const status={creator:{login:"github-actions[bot]"},
    state:"success",description:B31_STATUS,environment_url:B31_STAGE_URL};
  assert.equal(normalizeB31Evidence(deployment,status).evidenceId,101);
  assert.throws(()=>normalizeB31Evidence(deployment,
    {...status,state:"failure"}),/B31 STAGE STOP/);
  assert.throws(()=>normalizeB31Evidence({
    ...deployment,creator:{login:"attacker"}},status),/B31 STAGE STOP/);
  assert.throws(()=>normalizeB31Evidence({
    ...deployment,payload:{...payload,productionUnchanged:false}},status),
    /B31 STAGE STOP/);
  assert.throws(()=>makeB31Receipt({
    ...payload,mode:"rollback",targetEvidenceId:100}),
    /B31 STAGE STOP/);
  assert.throws(()=>normalizeB31Evidence({
    ...deployment,payload:{...payload,workerIdentity:"legacy-p05"}},status),
    /B31 STAGE STOP/);
  assert.throws(()=>makeB31Receipt({...payload,workerIdentity:"unknown"}),
    /B31 STAGE STOP/);
});
test("P05 identity survives two canonical releases and multiple signed rollbacks",()=>{
  // P05 (legacy) -> B (canonical) -> P05 (rollback) -> C (canonical)
  // -> P05 (rollback to the PREVIOUS signed rollback receipt).
  const signedLegacy={
    evidenceId:90,mode:"legacy-p05",workerIdentity:"legacy-p05",
    toStageVersion:A,toBuildSha:PREV_SHA,
    stageBindingsDigest:bindingFingerprint(base),
    stageTrafficPercent:100,productionUnchanged:true,success:true,
  };
  const b={evidenceId:100,mode:"release",workerIdentity:"canonical",
    previousEvidenceId:90,toStageVersion:B,success:true};
  const rollbackToLegacy={
    evidenceId:101,mode:"rollback",workerIdentity:"legacy-p05",
    previousEvidenceId:100,toStageVersion:A,toBuildSha:PREV_SHA,
    sourceDigest:"e".repeat(64),stageBindingsDigest:bindingFingerprint(base),
    stageTrafficPercent:100,productionUnchanged:true,success:true,
  };
  const c={evidenceId:102,mode:"release",workerIdentity:"canonical",
    previousEvidenceId:101,toStageVersion:B,success:true};
  assert.equal(assertB31RollbackTarget({
    current:b,previous:signedLegacy,target:signedLegacy,
    actualTargetBindings:base,actualTargetBuildSha:PREV_SHA,
    previewCompatible:true,
  }),true);
  assert.equal(assertB31RollbackTarget({
    current:c,previous:rollbackToLegacy,target:rollbackToLegacy,
    actualTargetBindings:base,actualTargetBuildSha:PREV_SHA,
    previewCompatible:true,
  }),true);
  const payload=makeB31Receipt({
    mode:"rollback",workerIdentity:rollbackToLegacy.workerIdentity,
    runId:202,runSha:SHA,fromStageVersion:B,toStageVersion:A,
    toBuildSha:PREV_SHA,sourceDigest:"e".repeat(64),
    previousEvidenceId:102,targetEvidenceId:101,productionVersion:P,
    stageBindingsDigest:bindingFingerprint(base),
    previewCompatibilityEvidence:"stage-v3-70-readonly",
    fromStageBuildSha:SHA,fromStageBindingsDigest:bindingFingerprint(base),
  });
  const result=normalizeB31Evidence({
    id:103,environment:B31_EVIDENCE,sha:SHA,
    creator:{login:"github-actions[bot]"},payload,
  },{creator:{login:"github-actions[bot]"},state:"success",
    description:B31_STATUS,environment_url:B31_STAGE_URL});
  assert.equal(result.workerIdentity,"legacy-p05");
  assert.equal(result.mode,"rollback");
});
