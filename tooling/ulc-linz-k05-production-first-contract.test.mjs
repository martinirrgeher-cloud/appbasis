import test from "node:test";
import assert from "node:assert/strict";
import {
  K05_GO,K05_WORKFLOW,K05_SOURCE_PATHS,K05_K04_SOURCE_BASE,
  K05_REVIEWED_SOURCE_SHA,K05_K04_RECOVERY_RUN,K05_K04_RECOVERY_SHA,
  assertK05K04RecoveryVersionAttestation,assertK05Operator,assertK05SourceScope,
  assertK05LiveBaseline,assertK05StageOriginIsolation,assertK05Candidate,assertK05ImmutableLive,
  assertK05NewBindings,assertK05AfterDeploy,classifyK05PostDeployCanary,
  createK05RecoveryJournal,
} from "./ulc-linz-k05-production-first-contract.mjs";
import {
  renderK04CanonicalWorkerConfigs,renderK04StageCalendarRestoreConfig,
  K04_STAGE_CALENDAR_RESTORE_GO,K04_PRODUCTION_URL,K04_STAGE_URL,
} from "./ulc-linz-k04-canonical-release-adapter.mjs";
import {K04_ACCEPTED_STAGE_SHA} from "./ulc-linz-k04-production-contract.mjs";

const SHA="a".repeat(40),DIGEST="b".repeat(64);
const V1="11111111-1111-4111-8111-111111111111";
const V2="22222222-2222-4222-8222-222222222222";
const V3="33333333-3333-4333-8333-333333333333";
const H1="00000000-0000-4000-8000-000000000001";
const H2="00000000-0000-4000-8000-000000000002";
const H3="00000000-0000-4000-8000-000000000003";
const H4="00000000-0000-4000-8000-000000000004";
const stageBindings=[
  {name:"HYPERDRIVE",type:"hyperdrive",id:H1},
  {name:"SECURITY_LOG_HYPERDRIVE",type:"hyperdrive",id:H2},
  {name:"BETTER_AUTH_SECRET",type:"secret_text"},
  {name:"APPBASIS_BASE_URL",type:"plain_text",text:K04_STAGE_URL},
  {name:"APPBASIS_RUNTIME_ENVIRONMENT",type:"plain_text",text:"generated-preview-ulc-linz"},
  {name:"APPBASIS_GENERATED_APP_ID",type:"plain_text",text:"ulc-linz"},
  {name:"APPBASIS_REGISTRATION_CALENDAR_V17",type:"plain_text",text:"enabled"},
  {name:"APPBASIS_ULC_PILOT_TRAINING_WRITE_GUARD",type:"plain_text",text:"disabled"},
  {name:"APPBASIS_BUILD_SHA",type:"plain_text",text:K04_ACCEPTED_STAGE_SHA},
];
const productionBindings=[
  {name:"HYPERDRIVE",type:"hyperdrive",id:H3},
  {name:"SECURITY_LOG_HYPERDRIVE",type:"hyperdrive",id:H4},
  {name:"BETTER_AUTH_SECRET",type:"secret_text"},
  {name:"APPBASIS_BASE_URL",type:"plain_text",text:K04_PRODUCTION_URL},
  {name:"APPBASIS_GENERATED_APP_ID",type:"plain_text",text:"ulc-linz"},
  {name:"APPBASIS_BUILD_SHA",type:"plain_text",text:K04_ACCEPTED_STAGE_SHA},
];
const worker=(name)=>({success:true,result:{
  name,subdomain:{enabled:true,previews_enabled:false},references:{domains:[]},
}});
const baseline={
  stageWorker:worker("appbasis-ulc-linz"),
  productionWorker:worker("appbasis-ulc-linz-production"),
  stageVersion:V1,productionVersion:V2,stageBindings,productionBindings,
  prodCanary:{kind:"ulc-linz-k04-canonical",gitSha:K04_ACCEPTED_STAGE_SHA},
};
const live={
  stageVersion:V1,productionVersion:V2,
  stageBindings,productionBindings,
  stageOrigins:[{id:H1,host:"preview"},{id:H2,host:"audit-preview"}],
  productionOrigins:[{id:H3,host:"prod"},{id:H4,host:"audit-prod"}],
};
const candidate=()=>{
  const base=renderK04CanonicalWorkerConfigs({buildSha:SHA,
    stageBindings:stageBindings.map(b=>b.name==="APPBASIS_REGISTRATION_CALENDAR_V17"
      ?{...b,text:"t19-stage-protected"}:b),productionBindings});
  return renderK04StageCalendarRestoreConfig({
    configs:base,operatorGo:K04_STAGE_CALENDAR_RESTORE_GO,
  });
};
const stop=fn=>assert.throws(fn,/K05 PROD FIRST STOP/);

test("K05 exclusively grants separate one-shot exact-main PROD intent",()=>{
  assert.equal(K05_K04_SOURCE_BASE.length,40);
  assert.equal(K05_REVIEWED_SOURCE_SHA.length,40);
  const env={GITHUB_REPOSITORY:"martinirrgeher-cloud/appbasis",
    GITHUB_EVENT_NAME:"workflow_dispatch",GITHUB_REF:"refs/heads/main",
    GITHUB_RUN_ATTEMPT:"1",
    GITHUB_WORKFLOW_REF:"martinirrgeher-cloud/appbasis/.github/workflows/"+
      K05_WORKFLOW+"@refs/heads/main",
    GITHUB_SHA:SHA,K05_EXPECTED_MAIN_SHA:SHA,K05_OPERATOR_GO:K05_GO};
  assert.equal(assertK05Operator(env),true);
  for(const key of ["GITHUB_REPOSITORY","GITHUB_EVENT_NAME","GITHUB_REF",
    "GITHUB_RUN_ATTEMPT","GITHUB_WORKFLOW_REF","GITHUB_SHA",
    "K05_EXPECTED_MAIN_SHA","K05_OPERATOR_GO"]){
    stop(()=>assertK05Operator({...env,[key]:"INVALID"}));
  }
});

test("K05 accepts only exact reviewed four file blobs plus isolated release tooling",()=>{
  const blobs=Object.fromEntries(K05_SOURCE_PATHS.map((p,i)=>[p,
    i.toString(16).padStart(40,"0")]));
  const good={mainSha:SHA,changedPaths:[...K05_SOURCE_PATHS,
    "tooling/ulc-linz-k05-production-first-contract.mjs"],
    approvedBlobs:blobs,currentBlobs:blobs};
  assert.equal(assertK05SourceScope(good).sourceFiles,4);
  stop(()=>assertK05SourceScope({...good,changedPaths:[...good.changedPaths,
    "apps/ulc-linz/worker/kids-service.ts"]}));
  stop(()=>assertK05SourceScope({...good,changedPaths:[...good.changedPaths,
    "apps/ulc-linz/migrations/071-incorrect.sql"]}));
  stop(()=>assertK05SourceScope({...good,changedPaths:[...good.changedPaths,
    ".github/workflows/ulc-linz-k04-canonical-production-recovery.yml"]}));
  stop(()=>assertK05SourceScope({...good,changedPaths:[...good.changedPaths,
    good.changedPaths[0]]}));
  stop(()=>assertK05SourceScope({...good,currentBlobs:{
    ...blobs,[K05_SOURCE_PATHS[0]]:"f".repeat(40)}}));
});

test("K05 rejects unproven Production version despite matching old Build SHA and Canary",()=>{
  const run={
    id:K05_K04_RECOVERY_RUN,head_sha:K05_K04_RECOVERY_SHA,
    event:"workflow_dispatch",run_attempt:1,
    status:"completed",conclusion:"failure",
    path:".github/workflows/ulc-linz-k04-canonical-production-recovery.yml",
  };
  const jobs={jobs:[{
    name:"ulc-k04-production-recovery-only",
    conclusion:"failure",run_attempt:1,steps:[
      {name:"Verify original failed one-shot produced no writes",
        conclusion:"success"},
      {name:"Dry-run BOTH canonical Workers",
        conclusion:"success"},
      {name:"Publish ONLY Production Worker",
        conclusion:"failure",started_at:"2026-12-12T08:27:04Z",
        completed_at:"2026-12-12T08:27:55Z"},
      {name:"Sign independent K04 Production-only LIVE receipt",
        conclusion:"skipped"},
      {name:"Remove ONLY generated Production release configs",
        conclusion:"success"},
    ],
  }]};
  const versionResponse={success:true,result:{
    id:V2,created_on:"2026-12-12T08:27:14Z",
  }};
  const baseline={run,jobs,versionResponse,liveVersion:V2};
  assert.equal(assertK05K04RecoveryVersionAttestation(baseline).version,V2);
  stop(()=>assertK05K04RecoveryVersionAttestation({...baseline,liveVersion:V3}));
  stop(()=>assertK05K04RecoveryVersionAttestation({...baseline,
    versionResponse:{success:true,result:{...versionResponse.result,id:V3}}}));
  stop(()=>assertK05K04RecoveryVersionAttestation({...baseline,
    versionResponse:{success:true,result:{...versionResponse.result,
      created_on:"2026-12-12T10:27:14Z"}}}));
  stop(()=>assertK05K04RecoveryVersionAttestation({...baseline,
    versionResponse:{success:true,result:{...versionResponse.result,
      created_on:null}}}));
  stop(()=>assertK05K04RecoveryVersionAttestation({...baseline,
    run:{...run,head_sha:SHA}}));
  stop(()=>assertK05K04RecoveryVersionAttestation({...baseline,
    run:{...run,run_attempt:2}}));
  stop(()=>assertK05K04RecoveryVersionAttestation({...baseline,
    jobs:{jobs:[{...jobs.jobs[0],steps:jobs.jobs[0].steps.map(x=>
      x.name.startsWith("Dry-run")?{...x,conclusion:"failure"}:x)}]}}));
  stop(()=>assertK05K04RecoveryVersionAttestation({...baseline,
    jobs:{jobs:[...jobs.jobs, jobs.jobs[0]]}}));
});

test("K05 reads actual K04 Production ingress and four isolated Hyperdrives",()=>{
  assert.equal(assertK05LiveBaseline(baseline).productionVersion,V2);
  stop(()=>assertK05LiveBaseline({...baseline,
    productionWorker:worker("wrong-target")}));
  stop(()=>assertK05LiveBaseline({...baseline,
    productionWorker:{...baseline.productionWorker,result:{
      ...baseline.productionWorker.result,subdomain:{enabled:false,previews_enabled:false}}}}));
  stop(()=>assertK05LiveBaseline({...baseline,
    prodCanary:{kind:"ulc-linz-k04-canonical",gitSha:SHA}}));
  stop(()=>assertK05LiveBaseline({...baseline,stageBindings:stageBindings.map(
    b=>b.name==="APPBASIS_REGISTRATION_CALENDAR_V17"?{...b,text:"disabled"}:b)}));
  stop(()=>assertK05LiveBaseline({...baseline,stageBindings:stageBindings.map(
    b=>b.name==="HYPERDRIVE"?{...b,id:H3}:b)}));
  stop(()=>assertK05LiveBaseline({...baseline,stageBindings:stageBindings.map(
    b=>b.name==="APPBASIS_BASE_URL"?{...b,text:K04_PRODUCTION_URL}:b)}));
  stop(()=>assertK05LiveBaseline({...baseline,stageBindings:stageBindings.map(
    b=>b.name==="APPBASIS_BUILD_SHA"?{...b,text:SHA}:b)}));
  stop(()=>assertK05LiveBaseline({...baseline,productionVersion:V1}));
});

test("K05 attests exact Stage Preview Neon database, roles and every Hyperdrive origin",()=>{
  const stageApp={
    id:H1,name:"appbasis-ulc-linz-preview",scheme:"postgres",
    host:"preview.neon.example.invalid",port:5432,
    database:"appbasis_ulc_linz_preview",
    user:"appbasis_ulc_linz_preview_application",cachingDisabled:true,
  };
  const stageAudit={
    id:H2,name:"appbasis-ulc-linz-preview-security-log",
    scheme:"postgres",host:stageApp.host,port:5432,
    database:stageApp.database,
    user:"appbasis_ulc_linz_preview_security_log",cachingDisabled:true,
  };
  const prodApp={
    id:H3,name:"appbasis-ulc-linz-prod",scheme:"postgres",
    host:"production.neon.example.invalid",port:5432,
    database:"neondb",user:"ulc_linz_application",cachingDisabled:true,
  };
  const prodAudit={
    id:H4,name:"appbasis-ulc-linz-prod-security-log",
    scheme:"postgres",host:prodApp.host,port:5432,
    database:"neondb",user:"ulc_linz_security_log",cachingDisabled:true,
  };
  const base={
    stageBindings,productionBindings,
    stageOrigins:[stageApp,stageAudit],
    productionOrigins:[prodApp,prodAudit],
  };
  assert.equal(assertK05StageOriginIsolation(base),true);
  // Matching distinct Hyperdrive IDs is NOT evidence of a separate DB.
  stop(()=>assertK05StageOriginIsolation({...base,
    stageOrigins:[{...stageApp,host:prodApp.host},
      {...stageAudit,host:prodApp.host}]}));
  stop(()=>assertK05StageOriginIsolation({...base,
    stageOrigins:[{...stageApp,host:prodApp.host},stageAudit]}));
  stop(()=>assertK05StageOriginIsolation({...base,
    productionOrigins:[prodApp,{...prodAudit,host:stageApp.host}]}));
  stop(()=>assertK05StageOriginIsolation({...base,
    stageOrigins:[{...stageApp,database:"neondb"},
      {...stageAudit,database:"neondb"}]}));
  stop(()=>assertK05StageOriginIsolation({...base,
    stageOrigins:[{...stageApp,user:"ulc_linz_application"},stageAudit]}));
  stop(()=>assertK05StageOriginIsolation({...base,
    stageOrigins:[stageApp,{...stageAudit,
      user:"ulc_linz_security_log"}]}));
  stop(()=>assertK05StageOriginIsolation({...base,
    stageOrigins:[stageApp,{...stageAudit,
      name:"appbasis-ulc-linz-production-security-log"}]}));
  stop(()=>assertK05StageOriginIsolation({...base,
    stageOrigins:[stageApp,{...stageAudit,cachingDisabled:false}]}));
  stop(()=>assertK05StageOriginIsolation({...base,
    stageOrigins:[stageApp,{...stageAudit,host:"different-neon.invalid"}]}));
  stop(()=>assertK05StageOriginIsolation({...base,
    stageOrigins:[{...stageApp,id:H2},{...stageAudit,id:H1}]}));
  stop(()=>assertK05StageOriginIsolation({...base,
    productionOrigins:[{...prodApp,id:H1},prodAudit]}));
  stop(()=>assertK05StageOriginIsolation({...base,
    stageOrigins:[stageApp]}));
  stop(()=>assertK05StageOriginIsolation({...base,
    stageBindings:stageBindings.filter(b=>b.name!=="SECURITY_LOG_HYPERDRIVE")}));
});

test("K05 recovery journal is whitelisted, immutable, secret- and PII-free",()=>{
  const journal=createK05RecoveryJournal({
    phase:"upload-version-observed",runId:123,sourceSha:SHA,
    previousVersion:V2,stageVersion:V1,newVersion:V3,
    bundleDigest:DIGEST,backupRunId:456,observedAt:"2026-12-12T09:00:00Z",
    authSecret:"super-private",productionDatabaseUrl:"postgres://SECRET",
    athlete:{name:"PRIVATE CHILD"},rawBindings:[{type:"secret_text"}],
  });
  assert.equal(journal.newProductionVersion,V3);
  assert.equal(journal.phase,"upload-version-observed");
  assert.equal(journal.worker,"appbasis-ulc-linz-production");
  assert.equal(Object.keys(journal).length,13);
  for(const secret of ["super-private","postgres://SECRET","PRIVATE CHILD",
    "rawBindings","authSecret","productionDatabaseUrl"]){
    assert.ok(!JSON.stringify(journal).includes(secret));
  }
  assert.ok(Object.isFrozen(journal));
  stop(()=>createK05RecoveryJournal({
    phase:"secret-dump",runId:123,sourceSha:SHA,
    previousVersion:V2,stageVersion:V1,observedAt:"2026-12-12T09:00:00Z",
  }));
});

test("K05 production build uses canonical identical JS with workers.dev route ON",()=>{
  const config=candidate();
  assert.equal(assertK05Candidate({...config,mainSha:SHA,
    stageDigest:DIGEST,productionDigest:DIGEST}),true);
  stop(()=>assertK05Candidate({...config,mainSha:SHA,
    stageDigest:DIGEST,productionDigest:"0".repeat(64)}));
  stop(()=>assertK05Candidate({...config,mainSha:SHA,stageDigest:DIGEST,
    productionDigest:DIGEST,production:{...config.production,workers_dev:false}}));
  stop(()=>assertK05Candidate({...config,mainSha:SHA,stageDigest:DIGEST,
    productionDigest:DIGEST,production:{...config.production,
      vars:{...config.production.vars,APPBASIS_RUNTIME_ENVIRONMENT:"preview"}}}));
  stop(()=>assertK05Candidate({...config,mainSha:SHA,stageDigest:DIGEST,
    productionDigest:DIGEST,stage:{...config.stage,main:"./worker/production-protected.ts"}}));
});

test("K05 requires unchanged live versions, bindings, Hyperdrive origins until upload",()=>{
  assert.equal(assertK05ImmutableLive({before:live,after:structuredClone(live)}),true);
  stop(()=>assertK05ImmutableLive({before:live,after:{
    ...live,productionVersion:V3}}));
  stop(()=>assertK05ImmutableLive({before:live,after:{
    ...live,productionBindings:productionBindings.filter(x=>x.name!=="BETTER_AUTH_SECRET")}}));
  stop(()=>assertK05ImmutableLive({before:live,after:{
    ...live,productionOrigins:[...live.productionOrigins.slice(0,1),{id:H4,host:"other"}]}}));
});

test("K05 permits only the new source marker, not changed secrets or DB bindings",()=>{
  const after=productionBindings.map(x=>x.name==="APPBASIS_BUILD_SHA"
    ?{...x,text:SHA}:x);
  assert.equal(assertK05NewBindings({before:productionBindings,after,buildSha:SHA}),true);
  stop(()=>assertK05NewBindings({before:productionBindings,
    after:after.filter(x=>x.name!=="BETTER_AUTH_SECRET"),buildSha:SHA}));
  stop(()=>assertK05NewBindings({before:productionBindings,after:after.map(
    x=>x.name==="HYPERDRIVE"?{...x,id:H1}:x),buildSha:SHA}));
  stop(()=>assertK05NewBindings({before:productionBindings,after:after.map(
    x=>x.name==="APPBASIS_BASE_URL"?{...x,text:K04_STAGE_URL}:x),buildSha:SHA}));
  stop(()=>assertK05NewBindings({before:productionBindings,after,buildSha:"bad"}));
});

test("K05 bounded two-pass rollout tolerates only the KNOWN old K04 Canary",()=>{
  assert.equal(classifyK05PostDeployCanary({canary:{
    kind:"ulc-linz-k04-canonical",gitSha:K04_ACCEPTED_STAGE_SHA},
    mainSha:SHA}),"previous");
  assert.equal(classifyK05PostDeployCanary({canary:{
    kind:"ulc-linz-k04-canonical",gitSha:SHA},
    mainSha:SHA}),"new");
  stop(()=>classifyK05PostDeployCanary({canary:{
    kind:"ulc-linz-k04-canonical",gitSha:"f".repeat(40)},
    mainSha:SHA}));
  stop(()=>classifyK05PostDeployCanary({canary:{
    kind:"untrusted",gitSha:SHA},mainSha:SHA}));
});

test("K05 final checks accept new PROD traffic, preserve Stage, and validate canary",()=>{
  const after={...live,productionVersion:V3,
    productionBindings:productionBindings.map(x=>x.name==="APPBASIS_BUILD_SHA"
      ?{...x,text:SHA}:x)};
  assert.equal(assertK05AfterDeploy({before:live,after,version:V3,
    mainSha:SHA,canary:{kind:"ulc-linz-k04-canonical",gitSha:SHA}}),true);
  stop(()=>assertK05AfterDeploy({before:live,after:{...after,stageVersion:V2},
    version:V3,mainSha:SHA,canary:{kind:"ulc-linz-k04-canonical",gitSha:SHA}}));
  stop(()=>assertK05AfterDeploy({before:live,after,version:V3,
    mainSha:SHA,canary:{kind:"ulc-linz-k04-canonical",gitSha:"0".repeat(40)}}));
});
