import test from "node:test";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import {summarizeBindingComparison,inspectLegacyBindings,compareHyperdriveOrigins,classifyKnownPreviewNeonTarget,assertVerifiedStageIsolation} from "./ulc-linz-legacy-bindings-audit.mjs";
import {CANONICAL_WORKER,LEGACY_WORKER,CANONICAL_ORIGIN,LEGACY_ORIGIN} from "./ulc-linz-canonical-origin-audit.mjs";
const prodVersion="11111111-1111-4111-8111-111111111111";
const oldVersion="22222222-2222-4222-8222-222222222222";
const prod={
 success:true,result:{id:prodVersion,annotations:{"workers/message":"AppBasis ulc-linz production runtime checked"},
 resources:{bindings:[
  {name:"HYPERDRIVE",type:"hyperdrive",id:"prod-app-id"},
  {name:"SECURITY_LOG_HYPERDRIVE",type:"hyperdrive",id:"log-id"},
  {name:"APPBASIS_BASE_URL",type:"plain_text",text:CANONICAL_ORIGIN},
  {name:"BETTER_AUTH_SECRET",type:"secret_text"},
 ]}}
};
const old={
 success:true,result:{id:oldVersion,annotations:{},
 resources:{bindings:[
  {name:"HYPERDRIVE",type:"hyperdrive",id:"legacy-app-id"},
  {name:"SECURITY_LOG_HYPERDRIVE",type:"hyperdrive",id:"log-id"},
  {name:"APPBASIS_BASE_URL",type:"plain_text",text:LEGACY_ORIGIN},
  {name:"BETTER_AUTH_SECRET",type:"secret_text"},
 ]}}
};
const input={canonicalResponse:prod,legacyResponse:old,canonicalVersion:prodVersion,legacyVersion:oldVersion};
test("compare DB bindings without exposing IDs or secret values",()=>{
 const r=summarizeBindingComparison(input);
 assert.equal(r.applicationDatabaseBinding,"DIFFERENT");
 assert.equal(r.securityLogDatabaseBinding,"SAME");
 assert.equal(r.legacyConfiguredBaseUrl,"LEGACY");
 assert.equal(r.authenticationSecretBinding,"PRESENT_VALUE_NOT_READABLE");
 assert.equal(r.authenticationSecretsEqual,"UNVERIFIABLE");
 assert.ok(!JSON.stringify(r).includes("prod-app-id"));
 assert.ok(!JSON.stringify(r).includes("legacy-app-id"));
});
test("same DB ID does not imply same password secret",()=>{
 const p=structuredClone(old);
 p.result.resources.bindings[0].id="prod-app-id";
 const r=summarizeBindingComparison({...input,legacyResponse:p});
 assert.equal(r.applicationDatabaseBinding,"SAME");
 assert.equal(r.authenticationSecretsEqual,"UNVERIFIABLE");
});
test("no canonical binding or altered canonical URL is a hard failure",()=>{
 const changes=[
  x=>x.canonicalResponse.result.resources.bindings.splice(0,1),
  x=>x.canonicalResponse.result.resources.bindings[2].text=LEGACY_ORIGIN,
  x=>x.canonicalResponse.result.resources.bindings[3].type="plain_text",
  x=>x.canonicalResponse.result.id=oldVersion,
 ];
 for(const mutate of changes){
  const c=structuredClone(input);mutate(c);
  assert.throws(()=>summarizeBindingComparison(c),/canonical/);
 }
});
test("read-only API queries never log full provider payloads or forward token to public URL",async()=>{
 const ids=[prodVersion,oldVersion];
 const requests=[],out=[];
 const fetchImpl=async(url,opt)=>{
  requests.push({url,method:opt.method,auth:opt.headers.Authorization});
  if(url.endsWith("/hyperdrive/configs/prod-app-id"))return {status:200,json:async()=>({success:true,result:{origin:{host:"prod.neon.example",database:"prod"}}})};
  if(url.endsWith("/hyperdrive/configs/legacy-app-id"))return {status:200,json:async()=>({success:true,result:{origin:{host:"legacy.neon.example",database:"test"}}})};
  if(url.endsWith("/"+prodVersion))return {status:200,json:async()=>prod};
  if(url.endsWith("/"+oldVersion))return {status:200,json:async()=>old};
  if(url.endsWith("/"+CANONICAL_WORKER+"/deployments"))return {status:200,json:async()=>({success:true,result:{deployments:[{versions:[{version_id:ids[0],percentage:100}]}]}})};
  if(url.endsWith("/"+LEGACY_WORKER+"/deployments"))return {status:200,json:async()=>({success:true,result:{deployments:[{versions:[{version_id:ids[1],percentage:100}]}]}})};
  throw new Error("not expected");
 };
 const token="never-expose-this-private-token";
 const r=await inspectLegacyBindings({fetchImpl,accountId:"a".repeat(32),apiToken:token,output:{write:x=>out.push(x)}});
 assert.equal(r.applicationDatabaseBinding,"DIFFERENT");
 assert.equal(requests.length,6);
 assert.equal(r.physicalApplicationOrigin,"DIFFERENT_ENDPOINT_OR_DATABASE");
 assert.equal(r.knownPreviewTarget,"OTHER_TARGET");
 assert.ok(requests.every(x=>x.method==="GET"&&x.auth==="Bearer "+token&&x.url.startsWith("https://api.cloudflare.com/")));
 const log=out.join("");
 for(const sensitive of [token,"prod-app-id","legacy-app-id",prodVersion,oldVersion])assert.ok(!log.includes(sensitive));
});
test("no partial/unknown deployment is accepted as evidence",async()=>{
 const fetchImpl=async(url,opt)=>({status:200,json:async()=>({success:true,result:{deployments:[{versions:[{version_id:prodVersion,percentage:50},{version_id:oldVersion,percentage:50}]}]}})});
 await assert.rejects(inspectLegacyBindings({fetchImpl,accountId:"a".repeat(32),apiToken:"a".repeat(32),output:{write() {}}}),/single-version|100%/);
});
test("separate Hyperdrive IDs may still target the SAME physical Neon endpoint",()=>{
 const a={success:true,result:{origin:{host:"same.neon.example",database:"neondb"}}};
 const b={success:true,result:{origin:{host:"same.neon.example",database:"neondb"}}};
 assert.equal(compareHyperdriveOrigins(a,b),"SAME_ENDPOINT_DATABASE");
 assert.equal(compareHyperdriveOrigins(a,{success:true,result:{origin:{host:"test.neon.example",database:"neondb"}}}),"DIFFERENT_ENDPOINT_OR_DATABASE");
 assert.equal(compareHyperdriveOrigins(a,{success:true,result:{origin:{host:"same.neon.example",database:"other"}}}),"DIFFERENT_ENDPOINT_OR_DATABASE");
 assert.equal(compareHyperdriveOrigins(a,{success:true,result:{origin:null}}),"UNKNOWN");
});

test("preview-main mapping requires independent endpoint hash and exact database",()=>{
 const host="ep-synthetic-stage.c-1.eu-central-1.aws.neon.test";
 const fingerprint=createHash("sha256").update(host).digest("hex");
 const options={allowedHostHashes:[fingerprint],expectedDatabase:"neondb"};
 const mk=(h,d)=>({success:true,result:{origin:{host:h,database:d}}});
 assert.equal(classifyKnownPreviewNeonTarget(mk(host,"neondb"),options),"MATCHES_PREVIEW_MAIN");
 assert.equal(classifyKnownPreviewNeonTarget(mk(host,"not-neondb"),options),"HOST_MATCH_DATABASE_DIFFERENT");
 assert.equal(classifyKnownPreviewNeonTarget(mk("ep-other.c-1.eu-central-1.aws.neon.test","neondb"),options),"OTHER_TARGET");
 assert.equal(classifyKnownPreviewNeonTarget({success:true,result:{origin:null}},options),"UNKNOWN");
 assert.equal(classifyKnownPreviewNeonTarget(mk(host,"neondb"),{allowedHostHashes:["invalid"]}),"UNKNOWN");
});

test("AP9 Stage proof rejects shared binding, wrong role, runtime and physical origin",()=>{
 const p=structuredClone(prod.result.resources.bindings);
 const s=structuredClone(old.result.resources.bindings);
 s[1].id="stage-log-id";
 s.push({name:"APPBASIS_RUNTIME_ENVIRONMENT",type:"plain_text",text:"generated-preview-ulc-linz"});
 const cfg=(id,host,database,user)=>({success:true,result:{id,caching:{disabled:true},origin:{host,database,user,port:5432}}});
 const ph="ep-crimson-boat-b1aqfjwf.c-5.eu-central-1.aws.neon.tech";
 const sh="ep-synthetic-stage.c-1.eu-central-1.aws.neon.test";
 const args={productionBindings:p,stageBindings:s,stageHostHashes:[createHash("sha256").update(sh).digest("hex")],
  productionConfigs:[cfg("prod-app-id",ph,"neondb","ulc_linz_application"),cfg("log-id",ph,"neondb","ulc_linz_security_log_ingest")],
  stageConfigs:[cfg("legacy-app-id",sh,"appbasis_ulc_linz_preview","appbasis_ulc_linz_preview_application"),cfg("stage-log-id",sh,"appbasis_ulc_linz_preview","appbasis_ulc_linz_preview_security_log")]};
 assert.equal(assertVerifiedStageIsolation(args),true);
 assert.throws(()=>assertVerifiedStageIsolation({...args,stageHostHashes:undefined}),/physical Neon origin drift/);
 for(const mutate of [
  x=>x.stageConfigs[0].result.origin.host=ph,
  x=>x.stageConfigs[1].result.origin.user="ulc_linz_security_log_ingest",
  x=>x.stageConfigs[0].result.origin.database="neondb",
  x=>x.stageConfigs[0].result.caching.disabled=false,
  x=>x.stageBindings[1].id="log-id",
  x=>x.stageBindings.pop(),
  x=>x.productionConfigs[1].result.origin.host=sh,
 ]){const x=structuredClone(args);mutate(x);assert.throws(()=>assertVerifiedStageIsolation(x));}
});
