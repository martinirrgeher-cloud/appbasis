import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
 CANONICAL_WORKER, LEGACY_WORKER, CANONICAL_ORIGIN, LEGACY_ORIGIN,
 STAGE_WORKER, STAGE_ORIGIN,
 inspectCanonicalOrigin, inspectCloudflareOrigins
} from "./ulc-linz-canonical-origin-audit.mjs";

const account={success:true,result:{subdomain:"martin-irrgeher"}};
const canonical={success:true,result:{name:CANONICAL_WORKER,subdomain:{enabled:true,previews_enabled:false},references:{domains:[]}}};
const legacy={success:true,result:{name:LEGACY_WORKER,subdomain:{enabled:true,previews_enabled:false},references:{domains:[]}}};
const canonicalPage={status:200,body:'<form id="login-form"></form><a href="/datenschutz">Datenschutz</a>'};
const canonicalHealth={status:200,body:{status:"ok",appId:"ulc-linz"}};
const legacyHealth={status:200,body:{status:"ok",appId:"ulc-linz"}};
const sample={account,canonical,legacy,canonicalPage,canonicalHealth,legacyPage:{status:200,body:'<form id="login-form"></form>'},legacyHealth};
const isolatedBindingEvidence={
  applicationDatabaseBinding:"DIFFERENT",
  physicalApplicationOrigin:"DIFFERENT_ENDPOINT_OR_DATABASE",
  securityLogDatabaseBinding:"DIFFERENT",
  legacyConfiguredBaseUrl:"LEGACY",
  stageRuntimeContract:true,
  authenticationSecretBinding:"PRESENT_VALUE_NOT_READABLE",
  authenticationSecretsEqual:"UNVERIFIABLE",
  legacyProductionTagged:false,
  knownPreviewTarget:"HOST_MATCH_DATABASE_DIFFERENT",
};

test("only -production is canonical; K04 Stage is NOT silently accepted without provider isolation proof",()=>{
 assert.equal(CANONICAL_ORIGIN,"https://appbasis-ulc-linz-production.martin-irrgeher.workers.dev");
 assert.equal(STAGE_WORKER,LEGACY_WORKER);
 assert.equal(STAGE_ORIGIN,LEGACY_ORIGIN);
 const adapter=readFileSync(new URL("./ulc-linz-k04-canonical-release-adapter.mjs",import.meta.url),"utf8");
 assert.ok(adapter.includes('export const K04_STAGE_WORKER="'+STAGE_WORKER+'"'));
 assert.ok(adapter.includes('export const K04_PRODUCTION_WORKER="'+CANONICAL_WORKER+'"'));
 const result=inspectCanonicalOrigin(sample);
 assert.equal(result.legacyStatus,"STAGE_ISOLATION_UNVERIFIED");
 assert.equal(result.needsLegacyRemediation,true);
 assert.equal(result.canonicalHealthy,true);
});
test("public Stage is accepted ONLY after current physical DB and tenant isolation evidence",()=>{
 const good=inspectCanonicalOrigin({...sample,bindingEvidence:isolatedBindingEvidence});
 assert.equal(good.legacyStatus,"ISOLATED_STAGE");
 assert.equal(good.stageIsolationVerified,true);
 assert.equal(good.needsLegacyRemediation,false);
 assert.equal(good.stageAuthSecretEquality,"UNVERIFIABLE");
 assert.equal(good.stageSchemaReadiness,"NOT_PROVEN_BY_ORIGIN_AUDIT");
 assert.equal(good.knownStagePreviewTarget,"HOST_MATCH_DATABASE_DIFFERENT");
});
test("shared database, unsafe tenant flags or unknown Preview target reject public Stage",()=>{
 for(const [key,value] of [
  ["applicationDatabaseBinding","SAME"],
  ["physicalApplicationOrigin","SAME_ENDPOINT_DATABASE"],
  ["physicalApplicationOrigin","UNKNOWN"],
  ["securityLogDatabaseBinding","SAME"],
  ["legacyConfiguredBaseUrl","CANONICAL"],
  ["stageRuntimeContract",false],
  ["authenticationSecretBinding","UNKNOWN"],
  ["authenticationSecretsEqual","SAME"],
  ["legacyProductionTagged",true],
  ["knownPreviewTarget","OTHER_TARGET"],
  ["knownPreviewTarget","UNKNOWN"],
 ]) {
  const x=inspectCanonicalOrigin({...sample,bindingEvidence:{
    ...isolatedBindingEvidence,[key]:value}});
  assert.equal(x.stageIsolationVerified,false,key+":"+value);
  assert.equal(x.legacyStatus,"STAGE_ISOLATION_UNVERIFIED");
  assert.equal(x.needsLegacyRemediation,true);
 }
 for(const changed of [
  {legacyPage:{status:200,body:"login"}},
  {legacyHealth:{status:200,body:{status:"ok",appId:"different"}}},
  {legacy:{success:true,result:{name:STAGE_WORKER,subdomain:{enabled:true,previews_enabled:true},references:{domains:[]}}}},
 ]) {
  const x=inspectCanonicalOrigin({...sample,bindingEvidence:isolatedBindingEvidence,...changed});
  assert.equal(x.needsLegacyRemediation,true);
 }
});
test("absence, disabled legacy and HTTP redirect to the exact canonical root are safe terminal states",()=>{
 for(const item of [
  {...sample,legacy:null,legacyPage:{status:404},legacyHealth:{status:404}},
  {...sample,legacy:{success:true,result:{name:LEGACY_WORKER,subdomain:{enabled:false}}},legacyPage:{status:404}},
  {...sample,legacyPage:{status:308,location:CANONICAL_ORIGIN+"/",body:""}},
 ]){const r=inspectCanonicalOrigin(item);assert.equal(r.needsLegacyRemediation,false);}
});
test("redirects to unrelated hosts, stale app and unknown HTTP statuses are rejected",()=>{
 for(const page of [
  {status:200,body:"login"},
  {status:302,location:"https://evil.example/",body:""},
  {status:308,location:LEGACY_ORIGIN+"/",body:""},
  {status:500,body:""},
 ]){const r=inspectCanonicalOrigin({...sample,legacyPage:page});assert.equal(r.needsLegacyRemediation,true);}
});
test("invalid canonical Worker, domain, account subdomain, login or API health fails closed",()=>{
 const changes=[
  x=>x.account.result.subdomain="unknown",
  x=>x.canonical.result.name=LEGACY_WORKER,
  x=>x.canonical.result.subdomain.previews_enabled=true,
  x=>x.canonical.result.subdomain.enabled=false,
  x=>x.canonical.result.references.domains.push("example.net"),
  x=>x.canonicalPage.body="",
  x=>x.canonicalPage.status=302,
  x=>x.canonicalHealth.body.appId="other",
  x=>x.canonicalHealth.status=503,
  x=>x.legacy.result.name=CANONICAL_WORKER,
 ];
 for(const mutate of changes){
  const copy=structuredClone(sample);mutate(copy);
  assert.throws(()=>inspectCanonicalOrigin(copy),/ULC canonical origin audit/);
 }
});
test("provider gets authenticated; public origin gets NO token, cookie or Authorization",async()=>{
 const token="test-token-only-never-output";
 const requests=[], output=[];
 const provider=(obj,status=200)=>({status,json:async()=>obj,headers:{get:()=>null}});
 const publicHtml=(status,body,location=null)=>({
  status,text:async()=>body,json:async()=>JSON.parse(body),headers:{get:(k)=>k==="location"?location:null}
 });
 const fetchImpl=async(url,options)=>{
  requests.push({url,method:options.method,auth:options.headers.Authorization||null,cookie:options.headers.Cookie||null,redirect:options.redirect});
  if(url.endsWith("/workers/subdomain")) return provider(account);
  if(url.endsWith("/workers/workers/"+CANONICAL_WORKER)) return provider(canonical);
  if(url.endsWith("/workers/workers/"+LEGACY_WORKER)) return provider(legacy);
  if(url===CANONICAL_ORIGIN+"/") return publicHtml(200,canonicalPage.body);
  if(url===CANONICAL_ORIGIN+"/api/health") return publicHtml(200,JSON.stringify(canonicalHealth.body));
  if(url===LEGACY_ORIGIN+"/") return publicHtml(308,"",CANONICAL_ORIGIN+"/");
  if(url===LEGACY_ORIGIN+"/api/health") return publicHtml(308,"",CANONICAL_ORIGIN+"/");
  throw new Error("unexpected URL");
 };
 const result=await inspectCloudflareOrigins({
  fetchImpl,accountId:"a".repeat(32),apiToken:token,output:{write:x=>output.push(x)}
 });
 assert.equal(result.legacyStatus,"REDIRECT_TO_CANONICAL");
 assert.equal(requests.length,7);
 assert.ok(requests.every(x=>x.method==="GET"&&x.redirect==="manual"&&x.cookie===null));
 assert.ok(requests.filter(x=>x.url.includes("api.cloudflare.com")).every(x=>x.auth==="Bearer "+token));
 assert.ok(requests.filter(x=>x.url.includes("workers.dev")).every(x=>x.auth===null));
 assert.ok(output.join("").includes("REDIRECT_TO_CANONICAL"));
 assert.ok(!output.join("").includes(token));
});
test("live GET-only audit refuses public Stage without pinned Preview database provenance",async()=>{
 const token="test-token-not-for-output";
 const urls=[],out=[];
 const pv="11111111-1111-4111-8111-111111111111";
 const sv="22222222-2222-4222-8222-222222222222";
 const bind=(type,name,extra={})=>({type,name,...extra});
 const prodBindings=[
   bind("hyperdrive","HYPERDRIVE",{id:"prod-app"}),
   bind("hyperdrive","SECURITY_LOG_HYPERDRIVE",{id:"prod-log"}),
   bind("plain_text","APPBASIS_BASE_URL",{text:CANONICAL_ORIGIN}),
   bind("secret_text","BETTER_AUTH_SECRET")];
 const stageBindings=[
   bind("hyperdrive","HYPERDRIVE",{id:"stage-app"}),
   bind("hyperdrive","SECURITY_LOG_HYPERDRIVE",{id:"stage-log"}),
   bind("plain_text","APPBASIS_BASE_URL",{text:STAGE_ORIGIN}),
   bind("plain_text","APPBASIS_RUNTIME_ENVIRONMENT",{text:"generated-preview-ulc-linz"}),
   bind("plain_text","APPBASIS_REGISTRATION_CALENDAR_V17",{text:"t19-stage-protected"}),
   bind("plain_text","APPBASIS_ULC_PILOT_TRAINING_WRITE_GUARD",{text:"disabled"}),
   bind("secret_text","BETTER_AUTH_SECRET")];
 const provider=obj=>({status:200,json:async()=>obj,headers:{get:()=>null}});
 const page=(status,body)=>({status,text:async()=>body,json:async()=>body,
   headers:{get:()=>null}});
 const fetchImpl=async(url,opt)=>{
   urls.push({url,method:opt.method,auth:opt.headers.Authorization??null,
     cookie:opt.headers.Cookie??null});
   if(url.endsWith("/workers/subdomain"))return provider(account);
   if(url.endsWith("/workers/workers/"+CANONICAL_WORKER))return provider(canonical);
   if(url.endsWith("/workers/workers/"+STAGE_WORKER))return provider(legacy);
   if(url===CANONICAL_ORIGIN+"/")return page(200,canonicalPage.body);
   if(url===CANONICAL_ORIGIN+"/api/health")return page(200,canonicalHealth.body);
   if(url===STAGE_ORIGIN+"/")return page(200,sample.legacyPage.body);
   if(url===STAGE_ORIGIN+"/api/health")return page(200,legacyHealth.body);
   if(url.endsWith("/"+CANONICAL_WORKER+"/deployments"))
     return provider({success:true,result:{deployments:[{versions:[{version_id:pv,percentage:100}]}]}});
   if(url.endsWith("/"+STAGE_WORKER+"/deployments"))
     return provider({success:true,result:{deployments:[{versions:[{version_id:sv,percentage:100}]}]}});
   if(url.endsWith("/"+pv))
     return provider({success:true,result:{id:pv,resources:{bindings:prodBindings}}});
   if(url.endsWith("/"+sv))
     return provider({success:true,result:{id:sv,resources:{bindings:stageBindings}}});
   if(url.endsWith("/hyperdrive/configs/prod-app"))
     return provider({success:true,result:{origin:{host:"prod.example",database:"prod"}}});
   if(url.endsWith("/hyperdrive/configs/stage-app"))
     return provider({success:true,result:{origin:{host:"unreviewed.example",database:"stage"}}});
   throw Error("unexpected request "+url);
 };
 await assert.rejects(inspectCloudflareOrigins({
   fetchImpl,accountId:"a".repeat(32),apiToken:token,
   output:{write:x=>out.push(x)}
 }),/Stage\/Production origin separation unverified/);
 assert.equal(urls.length,13);
 assert.ok(urls.every(x=>x.method==="GET"&&x.cookie===null));
 assert.ok(urls.filter(x=>x.url.includes("api.cloudflare.com"))
   .every(x=>x.auth==="Bearer "+token));
 assert.ok(urls.filter(x=>x.url.includes("workers.dev"))
   .every(x=>x.auth===null));
 assert.ok(out.join("").includes("STAGE_ISOLATION_UNVERIFIED"));
 assert.ok(!out.join("").includes(token));
 assert.ok(!out.join("").includes("prod-app"));
 assert.ok(!out.join("").includes("stage-app"));
});

test("current permanent production release and retained legacy release target the one canonical Worker",()=>{
 const adapter=readFileSync(new URL("./ulc-linz-k04-canonical-release-adapter.mjs",import.meta.url),"utf8");
 assert.ok(adapter.includes('export const K04_PRODUCTION_WORKER="'+CANONICAL_WORKER+'"'));
 const contract=readFileSync(new URL("./ulc-linz-production-only-contract.mjs",import.meta.url),"utf8");
 assert.ok(contract.includes('export const PERMANENT_WORKFLOW="ulc-linz-production-only-release.yml"'));
 const permanent=readFileSync(new URL("../.github/workflows/ulc-linz-production-only-release.yml",import.meta.url),"utf8");
 assert.match(permanent,/environment: m4-dr/);
 assert.ok(permanent.includes("ulc-linz-production-only-release.mjs deploy"));
 assert.ok(!permanent.split("\n").some(line=>line.trim()==="TARGET_WORKER: "+LEGACY_WORKER));
 const runner=readFileSync(new URL("./ulc-linz-production-only-release.mjs",import.meta.url),"utf8");
 for(const phase of [
   '"--name",K04_PRODUCTION_WORKER',
   'worker(K04_PRODUCTION_WORKER)',
   'version(K04_PRODUCTION_WORKER)'
 ]) assert.ok(runner.includes(phase),"permanent V2 runner must target canonical Worker: "+phase);
 const historical=readFileSync(new URL("../.github/workflows/ulc-linz-production-release.yml",import.meta.url),"utf8");
 assert.ok(historical.split("\n").some(line=>line.trim()==="TARGET_WORKER: "+CANONICAL_WORKER));
 assert.ok(!historical.split("\n").some(line=>line.trim()==="TARGET_WORKER: "+LEGACY_WORKER));
 const docs=readFileSync(new URL("../docs/ULC-LINZ-CANONICAL-URL.md",import.meta.url),"utf8");
 assert.ok(docs.includes(CANONICAL_ORIGIN+"/"));
 assert.ok(docs.includes(LEGACY_ORIGIN+"/"));
});
