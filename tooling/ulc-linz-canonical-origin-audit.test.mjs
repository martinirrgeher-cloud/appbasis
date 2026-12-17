import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
 CANONICAL_WORKER, LEGACY_WORKER, CANONICAL_ORIGIN, LEGACY_ORIGIN,
 inspectCanonicalOrigin, inspectCloudflareOrigins
} from "./ulc-linz-canonical-origin-audit.mjs";

const account={success:true,result:{subdomain:"martin-irrgeher"}};
const canonical={success:true,result:{name:CANONICAL_WORKER,subdomain:{enabled:true,previews_enabled:false},references:{domains:[]}}};
const legacy={success:true,result:{name:LEGACY_WORKER,subdomain:{enabled:true,previews_enabled:false},references:{domains:[]}}};
const canonicalPage={status:200,body:'<form id="login-form"></form><a href="/datenschutz">Datenschutz</a>'};
const canonicalHealth={status:200,body:{status:"ok",appId:"ulc-linz"}};
const legacyHealth={status:200,body:{status:"ok",appId:"ulc-linz"}};
const sample={account,canonical,legacy,canonicalPage,canonicalHealth,legacyPage:{status:200,body:'<form id="login-form"></form>'},legacyHealth};

test("only appbasis-ulc-linz-production is canonical; old worker is never silently accepted",()=>{
 assert.equal(CANONICAL_ORIGIN,"https://appbasis-ulc-linz-production.martin-irrgeher.workers.dev");
 assert.equal(LEGACY_ORIGIN,"https://appbasis-ulc-linz.martin-irrgeher.workers.dev");
 const result=inspectCanonicalOrigin(sample);
 assert.equal(result.legacyStatus,"SECOND_PUBLIC_ENTRY");
 assert.equal(result.needsLegacyRemediation,true);
 assert.equal(result.canonicalHealthy,true);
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
test("legacy login makes scheduled audit fail; provider payload and credential must not be logged",async()=>{
 const urls=[];
 const fetchImpl=async(url,opt)=>{
  urls.push(url);
  if(url.endsWith("/workers/subdomain")) return {status:200,json:async()=>account};
  if(url.endsWith("/workers/workers/"+CANONICAL_WORKER)) return {status:200,json:async()=>canonical};
  if(url.endsWith("/workers/workers/"+LEGACY_WORKER)) return {status:200,json:async()=>legacy};
  if(url===CANONICAL_ORIGIN+"/")return {status:200,text:async()=>canonicalPage.body,headers:{get:()=>null}};
  if(url===CANONICAL_ORIGIN+"/api/health")return {status:200,json:async()=>canonicalHealth.body,headers:{get:()=>null}};
  if(url===LEGACY_ORIGIN+"/")return {status:200,text:async()=>sample.legacyPage.body,headers:{get:()=>null}};
  if(url===LEGACY_ORIGIN+"/api/health")return {status:200,json:async()=>legacyHealth.body,headers:{get:()=>null}};
  throw new Error("unexpected");
 };
 const output=[];
 await assert.rejects(inspectCloudflareOrigins({
  fetchImpl,accountId:"a".repeat(32),apiToken:"a".repeat(32),output:{write:x=>output.push(x)}
 }),/legacy public entrypoint remains active/);
 assert.equal(urls.length,7);
 assert.ok(!output.join("").includes("Bearer "));
});

test("current permanent Production-only release targets the one canonical Worker",()=>{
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
 const docs=readFileSync(new URL("../docs/ULC-LINZ-CANONICAL-URL.md",import.meta.url),"utf8");
 assert.ok(docs.includes(CANONICAL_ORIGIN+"/"));
 assert.ok(docs.includes(LEGACY_ORIGIN+"/"));
});

test("AP9 accepts a public Stage only after the independent strict proof",async()=>{
 const fetchImpl=async(url)=>{
  const reply=(body,status=200)=>({status,json:async()=>body,text:async()=>body,headers:{get:()=>null}});
  if(url.endsWith("/workers/subdomain"))return reply(account);
  if(url.endsWith("/workers/workers/"+CANONICAL_WORKER))return reply(canonical);
  if(url.endsWith("/workers/workers/"+LEGACY_WORKER))return reply(legacy);
  if(url===CANONICAL_ORIGIN+"/")return reply(canonicalPage.body);
  if(url===CANONICAL_ORIGIN+"/api/health")return reply(canonicalHealth.body);
  if(url===LEGACY_ORIGIN+"/")return reply(sample.legacyPage.body);
  if(url===LEGACY_ORIGIN+"/api/health")return reply(legacyHealth.body);
  throw Error("unexpected URL");
 };
 const options={fetchImpl,accountId:"a".repeat(32),apiToken:"a".repeat(32),output:{write(){}}};
 await assert.rejects(inspectCloudflareOrigins({...options,verifyStageIsolation:async()=>false}),/isolation not proven/);
 const result=await inspectCloudflareOrigins({...options,verifyStageIsolation:async()=>true});
 assert.equal(result.legacyStatus,"VERIFIED_STAGE_ENTRY");
 assert.equal(result.needsLegacyRemediation,false);
});
