import test from "node:test";
import assert from "node:assert/strict";
import {
  assertK04OperatorSession,assertK04SignedLiveBaseline,
  assertK04V3Database,assertK04V3SetDetailsConstraint,assertK04ProtectedBindings,
  normalizeK04LiveWorkerBindings,buildK04SignedLiveSnapshot,
  renderK04CanonicalWorkerConfigs,renderK04StageCalendarRestoreConfig,
  K04_STAGE_CALENDAR_RESTORE_GO,assertK04ProductionStageFence,
  assertK04OfflineCandidate,K04_STAGE_URL,K04_PRODUCTION_URL,
  K04_STAGE_WORKER,K04_PRODUCTION_WORKER,
  K04_STAGE_GO,K04_PRODUCTION_GO,K04_PRODUCTION_V3_REVISION,
} from "./ulc-linz-k04-canonical-release-adapter.mjs";
import {P05_REVISION} from "./ulc-linz-p05-stage-candidate.mjs";

const SHA="a".repeat(40);
const SOURCE="b".repeat(64);
const BUNDLE="c".repeat(64);
const STAGE_VERSION="11111111-1111-4111-8111-111111111111";
const PROD_VERSION="22222222-2222-4222-8222-222222222222";
const NEXT_STAGE_VERSION="33333333-3333-4333-8333-333333333333";
const stageBindings=Object.freeze([
  {name:"HYPERDRIVE",type:"hyperdrive",id:"00000000-0000-4000-8000-000000000001"},
  {name:"SECURITY_LOG_HYPERDRIVE",type:"hyperdrive",id:"00000000-0000-4000-8000-000000000002"},
  {name:"BETTER_AUTH_SECRET",type:"secret_text"},
  {name:"APPBASIS_BASE_URL",type:"plain_text",text:K04_STAGE_URL},
  {name:"APPBASIS_RUNTIME_ENVIRONMENT",type:"plain_text",text:"generated-preview-ulc-linz"},
  {name:"APPBASIS_REGISTRATION_CALENDAR_V17",type:"plain_text",text:"t19-stage-protected"},
  {name:"APPBASIS_ULC_PILOT_TRAINING_WRITE_GUARD",type:"plain_text",text:"disabled"},
]);
const productionBindings=Object.freeze([
  {name:"HYPERDRIVE",type:"hyperdrive",id:"00000000-0000-4000-8000-000000000003"},
  {name:"SECURITY_LOG_HYPERDRIVE",type:"hyperdrive",id:"00000000-0000-4000-8000-000000000004"},
  {name:"BETTER_AUTH_SECRET",type:"secret_text"},
  {name:"APPBASIS_BASE_URL",type:"plain_text",text:K04_PRODUCTION_URL},
]);
const baseline=()=>({
  stage:{worker:"appbasis-ulc-linz",version:STAGE_VERSION,buildSha:SHA},
  production:{worker:"appbasis-ulc-linz-production",version:PROD_VERSION,
    v3BrowserContractVerified:true},
  stageEvidence:{candidateRevision:P05_REVISION,evidenceId:8,
    stageVersion:STAGE_VERSION,stageBuildSha:SHA,productionVersion:PROD_VERSION},
  productionEvidence:{source:"t54-production-deployment",deploymentId:9,
    candidateRevision:K04_PRODUCTION_V3_REVISION,schemaTables:70,
    productionVersion:PROD_VERSION,sha:SHA},
});
const db=target=>({
  database:target==="stage"?"appbasis_ulc_linz_preview":"neondb",
  role:target==="stage"?"appbasis_ulc_linz_preview_application":"ulc_linz_application",
  publicTables:70,setDetailsJsonb:true,setDetailsDefaultNull:true,
  setDetailsCheck:true,setDetailsSelect:true,setDetailsInsert:true,
  setDetailsUpdate:true,
  optionTableExists:true,optionSelect:true,optionInsert:true,
  optionUpdate:true,optionDelete:true,optionTruncate:false,
});
const session=target=>({
  GITHUB_EVENT_NAME:"workflow_dispatch",GITHUB_REPOSITORY:"martinirrgeher-cloud/appbasis",
  GITHUB_REF:"refs/heads/main",GITHUB_SHA:SHA,GITHUB_RUN_ATTEMPT:"1",
  GITHUB_RUN_ID:"48860172820",
  GITHUB_WORKFLOW_REF:"martinirrgeher-cloud/appbasis/.github/workflows/"+
    (target==="stage"?"ulc-linz-k04-canonical-stage-release.yml":
      "ulc-linz-k04-canonical-production-release.yml")+"@refs/heads/main",
  CANONICAL_RELEASE_GO:target==="stage"?K04_STAGE_GO:K04_PRODUCTION_GO,
});

test("K04 releases can only use separate first-attempt explicitly approved manual main workflows",()=>{
  assert.equal(assertK04OperatorSession(session("stage"),"stage"),true);
  assert.equal(assertK04OperatorSession(session("production"),"production"),true);
  for(const target of ["stage","production"]){
    for(const override of [
      {GITHUB_EVENT_NAME:"push"},{GITHUB_EVENT_NAME:"pull_request"},
      {GITHUB_REF:"refs/heads/preview"},{GITHUB_RUN_ATTEMPT:"2"},
      {GITHUB_SHA:"not-a-sha"},{GITHUB_RUN_ID:"0"},
      {CANONICAL_RELEASE_GO:"RELEASE-ULC-T52-T54-PRODUCTION"},
      {GITHUB_WORKFLOW_REF:"martinirrgeher-cloud/appbasis/.github/workflows/ulc-linz-worker-release.yml@refs/heads/main"},
    ])assert.throws(()=>assertK04OperatorSession({...session(target),...override},target),/STOP/);
  }
  assert.throws(()=>assertK04OperatorSession(session("stage"),"production"),/STOP/);
  assert.throws(()=>assertK04OperatorSession(session("stage"),"test"),/STOP/);
});

test("K04 requires independently signed current P05 Stage and completed T52/T54-v3 Production",()=>{
  assert.equal(assertK04SignedLiveBaseline(baseline()),true);
  const variants=[
    b=>{b.stage.version=NEXT_STAGE_VERSION;},
    b=>{b.production.version=NEXT_STAGE_VERSION;},
    b=>{b.stageEvidence.candidateRevision="ulc-p04-old";},
    b=>{b.stageEvidence.stageBuildSha="d".repeat(40);},
    b=>{b.stageEvidence.productionVersion=NEXT_STAGE_VERSION;},
    b=>{b.productionEvidence.source="signed-t51-old";},
    b=>{b.productionEvidence.candidateRevision="ulc-t51-compact";},
    b=>{b.productionEvidence.productionVersion=NEXT_STAGE_VERSION;},
    b=>{b.productionEvidence.schemaTables=69;},
    b=>{b.production.v3BrowserContractVerified=false;},
    b=>{b.productionEvidence.deploymentId=null;},
  ];
  for(const mutate of variants){
    const altered=baseline();mutate(altered);
    assert.throws(()=>assertK04SignedLiveBaseline(altered),/STOP/);
  }
});

test("K04 never accepts v2 schema, incomplete CHECK, old DELETE-deny or TRUNCATE grant",()=>{
  for(const target of ["stage","production"]){
    assert.equal(assertK04V3Database(target,db(target)),true);
    for(const change of [
      {publicTables:69},{setDetailsJsonb:false},
      {setDetailsDefaultNull:false},{setDetailsCheck:false},
      {setDetailsSelect:false},{setDetailsInsert:false},{setDetailsUpdate:false},
      {optionTableExists:false},{optionSelect:false},{optionInsert:false},
      {optionUpdate:false},{optionDelete:false},{optionTruncate:true},
      {database:"neondb-clone"},{role:"neondb_owner"},
    ])assert.throws(()=>assertK04V3Database(target,{...db(target),...change}),/STOP/);
  }
});

test("K04 accepts ONLY original isolated live Hyperdrives, auth secret and binding flags",()=>{
  const args={buildSha:SHA,stageBindings,productionBindings};
  const result=renderK04CanonicalWorkerConfigs(args);
  assert.equal(result.stage.main,"./worker/canonical-protected.ts");
  assert.equal(result.production.main,result.stage.main);
  assert.equal(result.stage.keep_vars,true);
  assert.equal(result.production.keep_vars,true);
  assert.equal(result.stage.workers_dev,true);
  assert.equal(result.production.workers_dev,false);
  assert.equal(result.stage.vars.APPBASIS_BUILD_SHA,SHA);
  assert.equal(result.production.vars.APPBASIS_BUILD_SHA,SHA);
  assert.equal(result.stage.vars.APPBASIS_RUNTIME_ENVIRONMENT,"generated-preview-ulc-linz");
  assert.equal(result.production.vars.APPBASIS_RUNTIME_ENVIRONMENT,undefined);
  assert.equal(result.production.r2_buckets,undefined);
  assert.equal(result.stage.r2_buckets,undefined);
  assert.equal(result.stage.secrets,undefined);
  assert.equal(result.production.secrets,undefined);
  assert.equal(assertK04ProtectedBindings("stage",stageBindings).applicationHyperdriveId,
    stageBindings[0].id);
  const mutate=(list,index,change)=>list.map((x,i)=>i===index?{...x,...change}:x);
  for(const list of [
    stageBindings.filter(x=>x.name!=="BETTER_AUTH_SECRET"),
    stageBindings.filter(x=>x.name!=="HYPERDRIVE"),
    [...stageBindings,stageBindings[0]],
    mutate(stageBindings,1,{id:stageBindings[0].id}),
    mutate(stageBindings,3,{text:K04_PRODUCTION_URL}),
    mutate(stageBindings,4,{text:"production"}),
    mutate(stageBindings,6,{text:"enabled"}),
    [...stageBindings,{name:"DATABASE_URL",type:"secret_text"}],
  ])assert.throws(()=>assertK04ProtectedBindings("stage",list),/STOP/);
  for(const list of [
    mutate(productionBindings,3,{text:K04_STAGE_URL}),
    [...productionBindings,{name:"APPBASIS_RUNTIME_ENVIRONMENT",
      type:"plain_text",text:"generated-preview-ulc-linz"}],
    [...productionBindings,{name:"HYPERDRIVE",type:"hyperdrive",id:"extra"}],
  ])assert.throws(()=>assertK04ProtectedBindings("production",list),/STOP/);
  assert.throws(()=>renderK04CanonicalWorkerConfigs({
    ...args,productionBindings:stageBindings}),/STOP/);
  // Cross-pair collisions (Stage app = Production audit or the reverse)
  // are dangerous even when within each Worker the two IDs still differ.
  for(const [name,id] of [
    ["SECURITY_LOG_HYPERDRIVE",stageBindings[0].id],
    ["HYPERDRIVE",stageBindings[1].id],
  ]){
    const crossed=productionBindings.map(x=>x.name===name?{...x,id}:x);
    assert.throws(()=>renderK04CanonicalWorkerConfigs({
      ...args,productionBindings:crossed}),/STOP/);
  }
});

test("K04 Stage calendar opt-in is a separately approved one-var change only; Production identical",()=>{
  const baseline=renderK04CanonicalWorkerConfigs({
    buildSha:SHA,stageBindings,productionBindings,
  });
  const restored=renderK04StageCalendarRestoreConfig({
    configs:baseline,operatorGo:K04_STAGE_CALENDAR_RESTORE_GO,
  });
  assert.equal(restored.stage.vars.APPBASIS_REGISTRATION_CALENDAR_V17,"enabled");
  assert.equal(baseline.stage.vars.APPBASIS_REGISTRATION_CALENDAR_V17,
    "t19-stage-protected");
  assert.equal(restored.production,baseline.production);
  assert.deepEqual(restored.production,baseline.production);
  assert.deepEqual(restored.stage,{
    ...baseline.stage,
    vars:{...baseline.stage.vars,APPBASIS_REGISTRATION_CALENDAR_V17:"enabled"},
  });
  assert.equal(Object.isFrozen(restored),true);
  assert.equal(Object.isFrozen(restored.stage),true);
  assert.equal(Object.isFrozen(restored.stage.vars),true);
  for(const candidate of [
    undefined,null,"",K04_STAGE_GO,K04_PRODUCTION_GO,"enabled",
  ]) assert.throws(()=>renderK04StageCalendarRestoreConfig({
    configs:baseline,operatorGo:candidate,
  }),/STOP/);
  for(const mutate of [
    {stage:{...baseline.stage,name:K04_PRODUCTION_WORKER}},
    {stage:{...baseline.stage,vars:{...baseline.stage.vars,
      APPBASIS_REGISTRATION_CALENDAR_V17:"enabled"}}},
    {stage:{...baseline.stage,vars:{...baseline.stage.vars,
      APPBASIS_BASE_URL:K04_PRODUCTION_URL}}},
    {stage:{...baseline.stage,vars:{...baseline.stage.vars,
      APPBASIS_GENERATED_APP_ID:"another"}}},
    {stage:{...baseline.stage,vars:{...baseline.stage.vars,
      APPBASIS_ULC_PILOT_TRAINING_WRITE_GUARD:"enabled"}}},
    {production:{...baseline.production,vars:{...baseline.production.vars,
      APPBASIS_REGISTRATION_CALENDAR_V17:"enabled"}}},
    {production:{...baseline.production,name:K04_STAGE_WORKER}},
    {stage:{...baseline.stage,keep_vars:false}},
    {stage:{...baseline.stage,routes:[{pattern:"*" }]}},
  ]) assert.throws(()=>renderK04StageCalendarRestoreConfig({
    configs:{...baseline,...mutate},operatorGo:K04_STAGE_CALENDAR_RESTORE_GO,
  }),/STOP/);
});

test("K04 source-only bundles cannot authorize a production update without a separate canonical Stage LIVE receipt",()=>{
  const proof=assertK04OfflineCandidate({mainSha:SHA,sourceDigest:SOURCE,
    stageBundleDigest:BUNDLE,productionBundleDigest:BUNDLE});
  assert.equal(proof.status,"OFFLINE_CONTRACT_PASS_NO_DEPLOY_APPROVAL");
  assert.equal(proof.databaseWrites,0);
  assert.equal(proof.providerWrites,0);
  assert.throws(()=>assertK04OfflineCandidate({mainSha:SHA,sourceDigest:SOURCE,
    stageBundleDigest:BUNDLE,productionBundleDigest:"f".repeat(64)}),/STOP/);
  const stage={version:NEXT_STAGE_VERSION,buildSha:SHA};
  const receipt={kind:"k04-canonical-stage-live",evidenceId:10,
    mainSha:SHA,sourceDigest:SOURCE,bundleDigest:BUNDLE,
    stageVersion:NEXT_STAGE_VERSION,
    stageBuildSha:SHA,productionUnchanged:true};
  assert.equal(assertK04ProductionStageFence({
    mainSha:SHA,sourceDigest:SOURCE,bundleDigest:BUNDLE,
    stage,canonicalStageReceipt:receipt}),true);
  for(const changes of [
    {sourceDigest:"e".repeat(64)},{bundleDigest:"d".repeat(64)},
    {mainSha:"f".repeat(40)},
    {stageVersion:STAGE_VERSION},{productionUnchanged:false},
    {evidenceId:null},{kind:"p05-stage-live"},
  ])assert.throws(()=>assertK04ProductionStageFence({mainSha:SHA,sourceDigest:SOURCE,
    bundleDigest:BUNDLE,stage,canonicalStageReceipt:{...receipt,...changes}}),/STOP/);
  assert.throws(()=>assertK04ProductionStageFence({
    mainSha:SHA,sourceDigest:SOURCE,bundleDigest:BUNDLE,
    stage,canonicalStageReceipt:null}),/STOP/);
  assert.throws(()=>assertK04ProductionStageFence({
    mainSha:SHA,sourceDigest:SOURCE,stage,canonicalStageReceipt:receipt}),/STOP/);
});

test("K04 actual Cloudflare v3 baseline retains Stage Build-SHA and passes signed receipt verification",()=>{
  // Actual /workers/scripts/{name}/versions/{uuid} envelope, not hand-made
  // normalizedBindings. Secret values must never escape into receipt state.
  const realStage=[
    ...stageBindings.map(x=>x.type==="secret_text"
      ?{...x,text:"MUST_NOT_LEAK_AUTH_SECRET"}:x),
    {name:"APPBASIS_BUILD_SHA",type:"plain_text",text:SHA},
  ];
  const provider={success:true,result:{
    id:STAGE_VERSION,resources:{bindings:realStage},
  }};
  const safe=normalizeK04LiveWorkerBindings(provider);
  assert.equal(safe.find(x=>x.name==="APPBASIS_BUILD_SHA")?.text,SHA);
  assert.equal(safe.find(x=>x.name==="BETTER_AUTH_SECRET")?.text,null);
  assert.equal(JSON.stringify(safe).includes("MUST_NOT_LEAK_AUTH_SECRET"),false);
  const receipts=baseline();
  const result=buildK04SignedLiveSnapshot({
    stageVersion:STAGE_VERSION,productionVersion:PROD_VERSION,
    stageBindings:safe,stageEvidence:receipts.stageEvidence,
    productionEvidence:receipts.productionEvidence,
    v3BrowserContractVerified:true,
  });
  assert.equal(result.stageBuildSha,SHA);
  assert.equal(result.snapshot.productionEvidence.deploymentId,9);
  assert.equal(result.snapshot.stageEvidence.stageVersion,STAGE_VERSION);
  assert.equal(result.snapshot.stage.buildSha,SHA);

  const unsafe=[
    {success:false,result:provider.result},
    {success:true,result:{resources:{bindings:[]}}},
    {success:true,result:{resources:{bindings:realStage},
      bindings:realStage}},
    {success:true,result:{resources:{bindings:[
      ...realStage,realStage[0],
    ]}}},
    {success:true,result:{resources:{bindings:realStage.map(x=>
      x.name==="HYPERDRIVE"?{...x,id:""}:x)}}},
    {success:true,result:{resources:{bindings:realStage.map(x=>
      x.name==="APPBASIS_BUILD_SHA"?{...x,text:99}:x)}}},
  ];
  for(const candidate of unsafe)
    assert.throws(()=>normalizeK04LiveWorkerBindings(candidate),/STOP/);
  const withMissingBuild=normalizeK04LiveWorkerBindings({
    success:true,result:{resources:{bindings:stageBindings}},
  });
  assert.throws(()=>buildK04SignedLiveSnapshot({
    stageVersion:STAGE_VERSION,productionVersion:PROD_VERSION,
    stageBindings:withMissingBuild,stageEvidence:receipts.stageEvidence,
    productionEvidence:receipts.productionEvidence,
    v3BrowserContractVerified:true,
  }),/STOP/);
  for(const patch of [
    {productionEvidence:undefined},{productionEvidence:null},
    {v3BrowserContractVerified:false},
    {stageEvidence:{...receipts.stageEvidence,stageBuildSha:"d".repeat(40)}},
  ])assert.throws(()=>buildK04SignedLiveSnapshot({
    stageVersion:STAGE_VERSION,productionVersion:PROD_VERSION,
    stageBindings:safe,stageEvidence:receipts.stageEvidence,
    productionEvidence:receipts.productionEvidence,
    v3BrowserContractVerified:true,...patch,
  }),/STOP/);
});

test("K04 reads validated and semantically complete v3 CHECK metadata, not just its name",()=>{
  // Actual live read-only pg_get_constraintdef() from isolated Stage Neon.
  // Normalization permits whitespace only, not weakening the SQL contract.
  const valid=[
    "CHECK (",
    "CASE",
    "WHEN (set_details IS NULL) THEN true",
    "WHEN (jsonb_typeof(set_details) <> 'array'::text) THEN false",
    "ELSE ((item_kind = 'exercise'::text) AND",
    "((jsonb_array_length(set_details) >= 1) AND",
    "(jsonb_array_length(set_details) <= 30))",
    "AND (sets_value = (jsonb_array_length(set_details))::text)",
    "AND (repetitions_value IS NULL) AND (amount_value IS NULL)",
    "AND (unit_value IS NULL))",
    "END)",
  ].join("\n");
  assert.equal(assertK04V3SetDetailsConstraint({validated:true,definition:valid}),true);
  for(const candidate of [
    {validated:false,definition:valid},
    {validated:true,definition:"CHECK (true)"},
    {validated:true,definition:valid.replaceAll("jsonb_array_length(set_details)","1")},
    {validated:true,definition:valid.replace("jsonb_typeof(set_details)","jsonb_typeof(other)")},
    {validated:true,definition:valid.replace("unit_value IS NULL","unit_value IS NOT NULL")},
    {validated:true,definition:valid.replace("<= 30","<= 300")},
    {validated:true,definition:valid.replace("END)","OR true END)")},
    {validated:true,definition:valid.replace("THEN false","THEN true")},
  ]) assert.throws(()=>assertK04V3SetDetailsConstraint(candidate),/STOP/);
});
