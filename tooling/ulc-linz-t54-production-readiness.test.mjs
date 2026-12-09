import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {
  assertT54ReadinessSession,assertT54SignedReleaseSnapshot,
  assertT54ProtectedBindings,assertT54AnonymousProbe,
  classifyT54ReadOnlyBaseline,T54_PROD_URL,T54_STAGE_URL,
  assertT54StageHyperdriveOrigins,
  unwrapT54HyperdriveConfig,assertT54ProductionHyperdriveReadback,
} from "./ulc-linz-t54-production-readiness.mjs";
import {T54_PRODUCTION_NEXT} from "./ulc-linz-t54-production-cutover.mjs";

const SHA1="a".repeat(40),SHA2="b".repeat(40),DIGEST="e".repeat(64);
const V1="004603d4-ffaa-4a4f-a9df-39a0224451dd";
const V2="45de993a-4444-4444-8888-222222222222";
const V3="24de995a-5555-4444-9999-333333333333";
const stop=fn=>assert.throws(fn,/ULC T54 PROD READ-ONLY STOP:|ULC T54 PRODUCTION CUTOVER STOP:/);
const proven={
  previous:{candidateRevision:"ulc-t51-compact-plan-block-parameters-20261208",
    sha:SHA1,schemaTables:70,productionVersion:V1,stageVersion:V2,
    deploymentId:100},
  receipt:{baseSha:SHA1,baseDeploymentId:100,productionVersion:V1,
    stageVersion:V3,stageBuildSha:SHA2,sha:SHA2,candidateDigest:DIGEST},
  stageVersion:V3,stageBuildSha:SHA2,
  productionVersion:V1,productionBuildSha:SHA1,
  candidate:{candidateRevision:"ulc-t54-prod-two-phase-bridge-final-v1",
    releaseDigest:"d".repeat(64),t54SignedStageCandidateDigest:DIGEST,
    databaseMigrations:0,providerWrites:0,deployApproved:false},
};
const live=[
  {name:"HYPERDRIVE",type:"hyperdrive",id:"app"},
  {name:"SECURITY_LOG_HYPERDRIVE",type:"hyperdrive",id:"audit"},
  {name:"BETTER_AUTH_SECRET",type:"secret_text",text:null},
];
const prod=[
  ...live,
  {name:"APPBASIS_BASE_URL",type:"plain_text",text:T54_PROD_URL},
  {name:"APPBASIS_BUILD_SHA",type:"plain_text",text:SHA1},
];
const stage=[
  ...live,
  {name:"APPBASIS_BASE_URL",type:"plain_text",text:T54_STAGE_URL},
  {name:"APPBASIS_BUILD_SHA",type:"plain_text",text:SHA2},
  {name:"APPBASIS_RUNTIME_ENVIRONMENT",type:"plain_text",
    text:"generated-preview-ulc-linz"},
];
const baseRow={
  database_name:"neondb",role_name:"ulc_linz_application",table_count:70,
  options_count:14,plan_item_count:55,
  set_details_any_count:0,set_check_any_count:0,
  set_details_column_count:0,set_details_check_count:0,
  sel:true,ins:true,upd:true,del:false,trunc:false,
  set_read:false,set_insert:false,set_update:false,
};

test("manual first-attempt protected main workflow only, never prior SHA",()=>{
  const ctx={
    GITHUB_EVENT_NAME:"workflow_dispatch",GITHUB_REF:"refs/heads/main",
    GITHUB_RUN_ATTEMPT:"1",GITHUB_REPOSITORY:"martinirrgeher-cloud/appbasis",
    GITHUB_WORKFLOW_REF:"martinirrgeher-cloud/appbasis/.github/workflows/ulc-linz-t54-production-readiness.yml@refs/heads/main",
    GITHUB_SHA:SHA1,
  };
  assert.equal(assertT54ReadinessSession(ctx),SHA1);
  for(const [field,value] of [
    ["GITHUB_EVENT_NAME","push"],["GITHUB_REF","refs/heads/dev"],
    ["GITHUB_RUN_ATTEMPT","2"],["GITHUB_REPOSITORY","other/repo"],
    ["GITHUB_WORKFLOW_REF",ctx.GITHUB_WORKFLOW_REF.replace(
      "production-readiness","stage-readiness")],
    ["GITHUB_SHA","main"],
  ])stop(()=>assertT54ReadinessSession({...ctx,[field]:value}));
});
test("signed T51 Prod + T54 Stage provenance must chain to same real version",()=>{
  const p=assertT54SignedReleaseSnapshot(proven);
  assert.equal(p.sourceEvidenceVerified,true);
  assert.equal(p.providerWrites,0);
  assert.equal(p.productionVersion,V1);
  assert.equal(p.stageVersion,V3);
  assert.equal(p.releaseDigest,"d".repeat(64));
  // Wrangler production keep_vars may retain an older non-secret build SHA;
  // the signed live Worker version, not that retained variable, is the pin.
  assert.equal(assertT54SignedReleaseSnapshot({
    ...proven,productionBuildSha:SHA2,
  }).sourceEvidenceVerified,true);
  assert.equal(assertT54SignedReleaseSnapshot({
    ...proven,productionBuildSha:null,
  }).sourceEvidenceVerified,true);
  const candidates=[
    {previous:{...proven.previous,productionVersion:V2}},
    {previous:{...proven.previous,candidateRevision:"ulc-t48-filtered-export"}},
    {receipt:{...proven.receipt,baseSha:SHA2}},
    {receipt:{...proven.receipt,candidateDigest:"0".repeat(64)}},
    {receipt:{...proven.receipt,baseDeploymentId:111}},
    {receipt:{...proven.receipt,stageVersion:V1}},
    {stageBuildSha:SHA1},{productionVersion:V2},
    {productionBuildSha:"not-a-sha"},
    {candidate:{...proven.candidate,deployApproved:true}},
    {candidate:{...proven.candidate,providerWrites:1}},
    {candidate:{...proven.candidate,databaseMigrations:1}},
  ];
  for(const change of candidates)stop(()=>assertT54SignedReleaseSnapshot({
    ...proven,...change,
  }));
});
test("binding, origin, secret-type and Stage isolation checks fail closed",()=>{
  assert.equal(assertT54ProtectedBindings({
    production:prod,stage,productionBuildSha:SHA1,stageBuildSha:SHA2,
  }).bindingsVerified,true);
  // T41/T49/T51 production proof did not require a separate build-SHA binding;
  // the immutable signed 100%-Worker version remains authoritative.
  assert.equal(assertT54ProtectedBindings({
    production:prod.filter(x=>x.name!=="APPBASIS_BUILD_SHA"),
    stage,productionBuildSha:null,stageBuildSha:SHA2,
  }).bindingsVerified,true);
  const variants=[
    {production:prod.filter(x=>x.name!=="BETTER_AUTH_SECRET")},
    {production:prod.map(x=>x.name==="BETTER_AUTH_SECRET"
      ?{...x,type:"plain_text"}:x)},
    {production:prod.map(x=>x.name==="APPBASIS_BASE_URL"
      ?{...x,text:T54_STAGE_URL}:x)},
    {production:prod.map(x=>x.name==="SECURITY_LOG_HYPERDRIVE"
      ?{...x,id:"app"}:x)},
    {stage:stage.filter(x=>x.name!=="APPBASIS_RUNTIME_ENVIRONMENT")},
    {stage:stage.map(x=>x.name==="APPBASIS_BUILD_SHA"
      ?{...x,text:SHA1}:x)},
  ];
  for(const v of variants)stop(()=>assertT54ProtectedBindings({
    production:prod,stage,productionBuildSha:SHA1,stageBuildSha:SHA2,...v,
  }));
});

test("Cloudflare Hyperdrive GET envelope MUST be unwrapped before T41 production validation",()=>{
  // Synthetic metadata with no actual provider credentials. This reproduces
  // the failed manual preflight #48413137661, where CF returns
  // {success,result}, but the legacy validator needs raw {id,origin,...}.
  const host="ep-crimson-boat-b1aqfjwf.c-5.eu-central-1.aws.neon.tech";
  const applicationUrl="postgresql://ulc_linz_application:fake-test-only@"+
    host+"/neondb?sslmode=require";
  const securityLogUrl="postgresql://ulc_linz_security_log_ingest:fake-test-only@"+
    host+"/neondb?sslmode=require";
  const mk=(id,name,user)=>({
    success:true,
    result:{
      id,name,
      origin:{scheme:"postgres",host,port:5432,database:"neondb",user},
      caching:{disabled:true},
    },
  });
  const applicationResponse=mk("prod-app","appbasis-ulc-linz-production-db",
    "ulc_linz_application");
  const securityLogResponse=mk("prod-audit",
    "appbasis-ulc-linz-production-security-log",
    "ulc_linz_security_log_ingest");
  const proof=assertT54ProductionHyperdriveReadback({
    applicationResponse,securityLogResponse,
    applicationUrl,securityLogUrl,
    applicationId:"prod-app",securityLogId:"prod-audit",
  });
  assert.equal(proof.verified,true);
  assert.equal(proof.providerWrites,0);
  assert.strictEqual(unwrapT54HyperdriveConfig(applicationResponse),
    applicationResponse.result);
  assert.equal(unwrapT54HyperdriveConfig(applicationResponse).origin.host,host);
  // Negative: sending the wrapper to the old raw-config validator was the
  // reproducible false FAIL, not evidence that the actual Hyperdrive is bad.
  const tests=[
    {applicationResponse:{...applicationResponse,success:false}},
    {applicationResponse:{success:true,result:null}},
    {applicationResponse:{success:true,result:{}}},
    {applicationResponse:{success:true,result:{...applicationResponse.result,
      caching:{disabled:false}}}},
    {applicationResponse:{...applicationResponse,
      result:{...applicationResponse.result,origin:{...applicationResponse.result.origin,
        database:"wrong_db"}}}},
    {securityLogResponse:{...securityLogResponse,
      result:{...securityLogResponse.result,origin:{...securityLogResponse.result.origin,
        user:"ulc_linz_application"}}}},
    {securityLogResponse:{...securityLogResponse,
      result:{...securityLogResponse.result,name:"appbasis-ulc-linz-preview-security-log"}}},
    {applicationId:"wrong-app-binding"},
    {securityLogId:"wrong-audit-binding"},
    {applicationId:"prod-audit"},
    {securityLogId:"prod-app"},
    {applicationUrl:securityLogUrl},
    {securityLogUrl:applicationUrl},
  ];
  for(const delta of tests){
    assert.throws(()=>assertT54ProductionHyperdriveReadback({
      applicationResponse,securityLogResponse,
      applicationUrl,securityLogUrl,
      applicationId:"prod-app",securityLogId:"prod-audit",
      ...delta,
    }),/ULC T54 PROD READ-ONLY STOP:|Dedicated generated preview|T41 production evidence STOP:/);
  }
  stop(()=>unwrapT54HyperdriveConfig(applicationResponse.result));
});

test("Stage Hyperdrives must stay on the separate preview Neon origin",()=>{
  const input={
    application:{
      name:"appbasis-ulc-linz-preview",
      database:"appbasis_ulc_linz_preview",
      user:"appbasis_ulc_linz_preview_application",
      host:"ep-stage.eu-central-1.aws.neon.tech",port:5432,cachingDisabled:true,
    },
    securityLog:{
      name:"appbasis-ulc-linz-preview-security-log",
      database:"appbasis_ulc_linz_preview",
      user:"appbasis_ulc_linz_preview_security_log",
      host:"ep-stage.eu-central-1.aws.neon.tech",port:5432,cachingDisabled:true,
    },
    productionApplication:{
      host:"ep-prod.eu-central-1.aws.neon.tech",database:"neondb",
    },
  };
  assert.equal(assertT54StageHyperdriveOrigins(input),true);
  const variants=[
    {application:{...input.application,host:input.productionApplication.host}},
    {securityLog:{...input.securityLog,host:input.productionApplication.host}},
    {application:{...input.application,cachingDisabled:false}},
    {securityLog:{...input.securityLog,cachingDisabled:false}},
    {application:{...input.application,user:"ulc_linz_application"}},
    {securityLog:{...input.securityLog,database:"neondb"}},
    {productionApplication:{...input.productionApplication,host:input.application.host}},
    {securityLog:{...input.securityLog,name:"appbasis-ulc-linz-production"}},
  ];
  for(const delta of variants)stop(()=>assertT54StageHyperdriveOrigins({
    ...input,...delta,
  }));
});

test("anonymous protected API must be denied, not 500 and not 200",()=>{
  for(const worker of ["appbasis-ulc-linz-production","appbasis-ulc-linz"]){
    for(const endpoint of [
      "/api/modules/exercise-catalog/options",
      "/api/modules/training-plans",
      "/api/modules/training-documentation",
    ]){
      for(const status of [401,403])assert.equal(
        assertT54AnonymousProbe({worker,endpoint,status}),true);
      for(const status of [200,302,404,429,500,503])stop(()=>
        assertT54AnonymousProbe({worker,endpoint,status}));
    }
  }
  stop(()=>assertT54AnonymousProbe({
    worker:"unknown",endpoint:"/api/modules/training-plans",status:401,
  }));
});
test("Prod v2 legacy baseline requires strict option DELETE=false, TRUNCATE=false",()=>{
  const b=classifyT54ReadOnlyBaseline(baseRow,{
    workerPhase:"legacy",stageEvidenceValid:true,backupValid:true,
  });
  assert.equal(b.next,T54_PRODUCTION_NEXT.EXPAND_SCHEMA);
  assert.equal(b.writesApproved,false);
  for(const change of [
    {del:true},{trunc:true},{table_count:69},{set_details_column_count:1},
    {set_details_check_count:1},
    // Both malformed definitions must stop even when the existing
    // "well-formed" definition counts still misleadingly equal zero.
    {set_details_any_count:1},{set_check_any_count:1},
    {set_details_any_count:1,set_details_column_count:0},
    {set_check_any_count:1,set_details_check_count:0},
    {plan_item_count:-1},
    {options_count:0},{role_name:"neondb_owner"},{database_name:"appbasis_ulc_linz_preview"},
  ])stop(()=>classifyT54ReadOnlyBaseline({...baseRow,...change},{
    workerPhase:"legacy",stageEvidenceValid:true,backupValid:true,
  }));
  for(const options of [
    {workerPhase:"bridge",stageEvidenceValid:true,backupValid:true},
    {workerPhase:"legacy",stageEvidenceValid:false,backupValid:true},
    {workerPhase:"legacy",stageEvidenceValid:true,backupValid:false},
  ])stop(()=>classifyT54ReadOnlyBaseline(baseRow,options));
});
test("operator workflow only GET, read-only SQL, no deploy/grant/API write",async()=>{
  const script=await readFile("tooling/ulc-linz-t54-production-readiness.mjs","utf8");
  const wf=await readFile(".github/workflows/ulc-linz-t54-production-readiness.yml","utf8");
  assert.match(script,/SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY/);
  assert.match(script,/FROM pg_catalog.pg_attribute/);
  assert.match(script,/AND NOT attisdropped/);
  assert.match(script,/AS set_details_any_count/);
  assert.match(script,/AS set_check_any_count/);
  assert.match(script,/method:"GET"/);
  assert.match(script,/verifyT41EncryptedBackupJobs/);
  assert.match(script,/readLatestT54StageGuardRecoveryEvidence/);
  assert.match(script,/readLastSuccessfulRelease/);
  assert.match(script,/verifyGreenMainCI/);
  assert.match(script,/verifyT41BoundProductionHyperdrives/);
  assert.match(script,/applicationConfig:unwrapT54HyperdriveConfig\(applicationResponse\)/);
  assert.match(script,/securityLogConfig:unwrapT54HyperdriveConfig\(securityLogResponse\)/);
  assert.match(script,/assertT54ProductionHyperdriveReadback\(/);
  assert.match(script,/assertT54ProductionAuthSecret/);
  assert.match(script,/assembleT54ProductionCutoverSources\(\)/);
  assert.doesNotMatch(script,/\bmethod\s*:\s*["'](?:POST|PATCH|PUT|DELETE)["']/);
  assert.doesNotMatch(wf,/CLOUDFLARE_API_WRITE_TOKEN|deployments:\s*write|wrangler.*(?:deploy|upload)|mcp__Neon__run_sql/);
  assert.match(wf,/environment:\s*m4-dr/);
  assert.match(wf,/workflow_dispatch:/);
  assert.match(wf,/node tooling\/ulc-linz-t54-production-readiness.mjs check/);
  assert.doesNotMatch(wf,/^\s+inputs:/m);
});
