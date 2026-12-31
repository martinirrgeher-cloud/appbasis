import {test} from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {inspectReleaseLiveTarget,inspectReleaseTargetFingerprint,inspectReleaseBootstrapTarget,observeReleaseLiveTarget,observeReleaseBootstrap} from "./ulc-linz-release-live-target.mjs";
const id=n=>n.repeat(32),sha=n=>n.repeat(40),uuid=n=>`${n.repeat(8)}-${n.repeat(4)}-${n.repeat(4)}-${n.repeat(4)}-${n.repeat(12)}`;
const result=result=>({success:true,result});
function makeWorker(prod){
  const name=prod?"appbasis-ulc-linz-production":"appbasis-ulc-linz",version=uuid(prod?"b":"a"),host=prod?"prod.neon.example.invalid":"stage.neon.example.invalid",database=prod?"neondb":"preview";
  const app=id(prod?"3":"1"),audit=id(prod?"4":"2"),build=sha(prod?"b":"a");
  return {name,worker:result({name,subdomain:{enabled:true,previews_enabled:false},references:{domains:[]}}),
    deployment:result({deployments:[{id:uuid(prod?"d":"c"),versions:[{version_id:version,percentage:100}]}]}),
    version:result({id:version,resources:{bindings:[{name:"HYPERDRIVE",type:"hyperdrive",id:app},{name:"SECURITY_LOG_HYPERDRIVE",type:"hyperdrive",id:audit},{name:"APPBASIS_BUILD_SHA",type:"plain_text",text:build},{name:"APPBASIS_BASE_URL",type:"plain_text",text:"https://"+name+".martin-irrgeher.workers.dev"},{name:"AUTH_SECRET",type:"secret_text",text:"do-not-copy-me"}]}}),
    origins:[result({id:app,name:"app",origin:{scheme:"postgres",host,port:5432,database,user:"app"},caching:{disabled:true}}),result({id:audit,name:"audit",origin:{scheme:"postgres",host,port:5432,database,user:"audit"},caching:{disabled:true}})]};
}
function fixture(){const first={stage:makeWorker(false),production:makeWorker(true),canary:{kind:"ulc-linz-k04-canonical",gitSha:sha("b")}},accountId=id("a"),fp=inspectReleaseTargetFingerprint({accountId,...first});return {accountId,first,second:structuredClone(first),baseline:{sourceSha:sha("b"),activeWorkerVersion:uuid("b"),targetSha256:fp.targetSha256,runtimeConfigSha256:fp.runtimeConfigSha256}};}
const reject=(edit)=>{const f=fixture();edit(f);assert.throws(()=>inspectReleaseLiveTarget(f),/STOP/);};
test("matching two observations remain unauthenticated, immutable and secret-free",()=>{const r=inspectReleaseLiveTarget(fixture());assert.equal(r.providerReadPerformed,false);assert.equal(r.baselineAuthenticated,false);assert.equal(r.allowsRelease,false);assert.equal(r.deploymentAuthorized,false);assert.ok(Object.isFrozen(r));assert.doesNotMatch(JSON.stringify(r),/do-not-copy-me|neon.example|AUTH_SECRET/);});
test("wrong receipt target",()=>reject(f=>f.baseline.targetSha256="0".repeat(64)));
test("wrong receipt version",()=>reject(f=>f.baseline.activeWorkerVersion=uuid("e")));
test("wrong receipt source",()=>reject(f=>f.baseline.sourceSha=sha("c")));
test("wrong receipt config",()=>reject(f=>f.baseline.runtimeConfigSha256="0".repeat(64)));
test("traffic split",()=>reject(f=>f.first.production.deployment.result.deployments[0].versions[0].percentage=99));
test("deployment changed even with same Worker version",()=>reject(f=>f.second.production.deployment.result.deployments[0].id=uuid("e")));
test("stage deployment changed",()=>reject(f=>f.second.stage.deployment.result.deployments[0].id=uuid("e")));
test("changed runtime variable",()=>reject(f=>f.second.production.version.result.resources.bindings[3].text="changed"));
test("changed stage runtime variable",()=>reject(f=>f.second.stage.version.result.resources.bindings[3].text="changed"));
test("incorrect active version readback",()=>reject(f=>f.first.stage.version.result.id=uuid("e")));
test("foreign canary",()=>reject(f=>f.first.canary.gitSha=sha("c")));
test("duplicate bindings",()=>reject(f=>f.first.production.version.result.resources.bindings.push(f.first.production.version.result.resources.bindings[0])));
test("stage aliases production Hyperdrive",()=>reject(f=>{f.first.stage.version.result.resources.bindings[0].id=id("3");f.first.stage.origins[0].result.id=id("3");}));
test("distinct Hyperdrive ids but aliased database endpoint",()=>reject(f=>{for(const r of f.first.stage.origins)r.result.origin.host=f.first.production.origins[0].result.origin.host;}));
test("wrong origin identity",()=>reject(f=>f.first.stage.origins[0].result.id=id("5")));
test("cached origin",()=>reject(f=>f.first.production.origins[0].result.caching.disabled=false));
test("app and audit use same role",()=>reject(f=>f.first.production.origins[1].result.origin.user="app"));
test("foreign app database",()=>reject(f=>f.first.production.origins[0].result.origin.database="other"));
test("foreign ingress",()=>reject(f=>f.first.production.worker.result.references.domains=[{}]));
test("unknown binding type fails closed",()=>reject(f=>f.first.production.version.result.resources.bindings[0].type="kv_namespace"));
test("real observer rejects missing credentials without a provider call",async()=>{await assert.rejects(observeReleaseLiveTarget({accountId:"x",apiToken:"x",baseline:{}}),/STOP/);});

test("real orchestration uses only fixed GETs, repeats both Worker reads, and never forwards token to canary (synthetic transport)",async()=>{
  const f=fixture(),calls=[],token="fixture-token-not-production";
  const original=globalThis.fetch;
  try{
    globalThis.fetch=async(url,options)=>{
      const u=new URL(url);calls.push({url,method:options.method,authorization:options.headers.Authorization,redirect:options.redirect});
      assert.equal(options.method,"GET");assert.equal(options.redirect,"error");
      if(u.hostname.endsWith(".workers.dev")){assert.equal(options.headers.Authorization,undefined);return Response.json(f.first.canary);}
      assert.equal(u.hostname,"api.cloudflare.com");assert.equal(options.headers.Authorization,"Bearer "+token);
      const base="/client/v4/accounts/"+f.accountId;
      for(const row of [f.first.stage,f.first.production]){
        if(u.pathname===base+"/workers/workers/"+row.name)return Response.json(row.worker);
        if(u.pathname===base+"/workers/scripts/"+row.name+"/deployments")return Response.json(row.deployment);
        if(u.pathname===base+"/workers/scripts/"+row.name+"/versions/"+row.version.result.id)return Response.json(row.version);
        for(const origin of row.origins)if(u.pathname===base+"/hyperdrive/configs/"+origin.result.id)return Response.json(origin);
      }
      throw Error("unexpected request");
    };
    const proof=await observeReleaseLiveTarget({accountId:f.accountId,apiToken:token,baseline:f.baseline});
    assert.equal(calls.length,22);assert.equal(new Set(calls.map(x=>x.url)).size,11);
    assert.equal(proof.baselineAuthenticated,false);assert.equal(proof.allowsRelease,false);
    assert.match(proof.evidenceSha256,/^[a-f0-9]{64}$/);
    assert.doesNotMatch(JSON.stringify(proof),/fixture-token|do-not-copy-me|neon.example/);
  }finally{globalThis.fetch=original;}
});

function bootstrapFixture(){const f=fixture(),fp=inspectReleaseTargetFingerprint({accountId:f.accountId,...f.first});return {...f,anchor:{sourceSha:fp.productionBuildSha,activeWorkerVersion:fp.productionVersion,databaseTargetSha256:fp.productionDatabaseSha256}};}
test("bootstrap learns only candidate hashes, never authorizes or authenticates",()=>{const f=bootstrapFixture(),r=inspectReleaseBootstrapTarget(f);assert.equal(r.targetSha256,f.baseline.targetSha256);assert.equal(r.referenceValuesApproved,false);assert.equal(r.baselineAuthenticated,false);assert.equal(r.providerReadPerformed,false);assert.equal(r.allowsRelease,false);});
test("bootstrap rejects independent anchor mismatch and provider drift",()=>{for(const edit of [f=>f.anchor.sourceSha=sha("e"),f=>f.anchor.activeWorkerVersion=uuid("e"),f=>f.anchor.databaseTargetSha256="e".repeat(64),f=>f.second.production.deployment.result.deployments[0].id=uuid("e"),f=>f.second.production.version.result.resources.bindings[3].text="changed"]){const f=bootstrapFixture();edit(f);assert.throws(()=>inspectReleaseBootstrapTarget(f),/STOP/);}});
test("bootstrap cannot call database on missing independent anchor",()=>{assert.throws(()=>observeReleaseBootstrap({accountId:id("a"),apiToken:"fixture-token-not-production",connection:{}}),/missing bootstrap anchor/);});

test("provider diagnostics distinguish first/second read, endpoint and HTTP/transport failure without raw values",async()=>{
 const {liveFailureDetail}=await import("./ulc-linz-release-live-diagnostics.mjs");
 const {safeFailure}=await import("./ulc-linz-release-live-runner.mjs");
 const f=fixture(),token="fixture-token-never-log",original=globalThis.fetch;
 const base="/client/v4/accounts/"+f.accountId;
 function reply(url){
  const u=new URL(url);
  if(u.hostname.endsWith(".workers.dev"))return Response.json(f.first.canary);
  for(const row of [f.first.stage,f.first.production]){
   if(u.pathname===base+"/workers/workers/"+row.name)return Response.json(row.worker);
   if(u.pathname===base+"/workers/scripts/"+row.name+"/deployments")return Response.json(row.deployment);
   if(u.pathname===base+"/workers/scripts/"+row.name+"/versions/"+row.version.result.id)return Response.json(row.version);
   for(const origin of row.origins)if(u.pathname===base+"/hyperdrive/configs/"+origin.result.id)return Response.json(origin);
  }
  throw Error("fixture-private-value");
 }
 const cases=[
  {path:"/workers/workers/appbasis-ulc-linz",label:"STAGE:WORKER:GET_HTTP_403",fail:()=>new Response("fixture-private-value",{status:403})},
  {path:"/workers/scripts/appbasis-ulc-linz-production/deployments",label:"PRODUCTION:DEPLOYMENT:GET_HTTP_429",fail:()=>new Response("fixture-private-value",{status:429})},
  {path:"/workers/scripts/appbasis-ulc-linz-production/versions/"+f.first.production.version.result.id,label:"PRODUCTION:VERSION:GET_BODY_INVALID",fail:()=>new Response("fixture-private-value")},
  {path:"/hyperdrive/configs/"+f.first.production.origins[0].result.id,label:"PRODUCTION:HYPERDRIVE:GET_TIMEOUT",fail:()=>{throw new DOMException("fixture-private-value","TimeoutError");}},
  {path:"/api/health/canonical-build",label:"CANARY:GET_HTTP_5XX",fail:()=>new Response("fixture-private-value",{status:503})}
 ];
 try{
  for(const c of cases)for(const round of [1,2]){
   let count=0;
   globalThis.fetch=async url=>new URL(url).pathname===((c.path.startsWith("/api/"))?c.path:base+c.path)&&++count===round?c.fail():reply(url);
   await assert.rejects(observeReleaseLiveTarget({accountId:f.accountId,apiToken:token,baseline:f.baseline}),e=>{
    const expected="PROVIDER_"+(round===1?"FIRST":"SECOND")+":"+c.label;
    assert.equal(liveFailureDetail(e),expected);assert.equal(safeFailure("LIVE",e),"ULC_N4_LIVE_PREFLIGHT_STOP:LIVE:"+expected);
    assert.doesNotMatch(safeFailure("LIVE",e),/fixture-private|fixture-token/);return true;
   });
  }
 }finally{globalThis.fetch=original;}
});

test("bootstrap diagnostics differentiate independent build, version and database mismatches",async()=>{
 const {liveFailureDetail}=await import("./ulc-linz-release-live-diagnostics.mjs");
 for(const [field,value,code] of [["sourceSha",sha("e"),"BOOTSTRAP_BUILD_DIFFERS"],["activeWorkerVersion",uuid("e"),"BOOTSTRAP_WORKER_VERSION_DIFFERS"],["databaseTargetSha256","e".repeat(64),"BOOTSTRAP_DATABASE_DIFFERS"]]){
  const f=bootstrapFixture();f.anchor[field]=value;
  assert.throws(()=>inspectReleaseBootstrapTarget(f),e=>liveFailureDetail(e)===code);
 }
});

test("production provider role digests bind app and audit origin independently without raw role names",()=>{
 const f=fixture(),proof=inspectReleaseLiveTarget(f);
 const digest=name=>createHash("sha256").update(JSON.stringify({format:"ulc-release-db-role-v1",name})).digest("hex");
 assert.equal(proof.productionApplicationRoleSha256,digest("app"));
 assert.equal(proof.productionSecurityRoleSha256,digest("audit"));
 f.second.production.origins[1].result.origin.user="another-fixture-audit";
 assert.throws(()=>inspectReleaseLiveTarget(f),/STOP/);
});
