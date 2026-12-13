import test from "node:test";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import {summarizeBindingComparison,inspectLegacyBindings,compareHyperdriveOrigins,classifyKnownPreviewNeonTarget} from "./ulc-linz-legacy-bindings-audit.mjs";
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
  {name:"APPBASIS_RUNTIME_ENVIRONMENT",type:"plain_text",text:"generated-preview-ulc-linz"},
  {name:"APPBASIS_REGISTRATION_CALENDAR_V17",type:"plain_text",text:"t19-stage-protected"},
  {name:"APPBASIS_ULC_PILOT_TRAINING_WRITE_GUARD",type:"plain_text",text:"disabled"},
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
 assert.equal(r.stageRuntimeContract,true);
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

test("Stage tenant guards are mandatory and production must not inherit Stage flags",()=>{
 const valid=summarizeBindingComparison(input);
 assert.equal(valid.stageRuntimeContract,true);
 for(const mutate of [
  x=>x.legacyResponse.result.resources.bindings.find(y=>y.name==="APPBASIS_RUNTIME_ENVIRONMENT").text="production",
  x=>x.legacyResponse.result.resources.bindings.find(y=>y.name==="APPBASIS_REGISTRATION_CALENDAR_V17").text="unknown",
  x=>x.legacyResponse.result.resources.bindings.find(y=>y.name==="APPBASIS_ULC_PILOT_TRAINING_WRITE_GUARD").text="enabled",
  x=>x.legacyResponse.result.resources.bindings.push({name:"DATABASE_URL",type:"secret_text"}),
  x=>x.canonicalResponse.result.resources.bindings.push({name:"APPBASIS_RUNTIME_ENVIRONMENT",type:"plain_text",text:"generated-preview-ulc-linz"}),
 ]) {
  const changed=structuredClone(input);mutate(changed);
  const x=summarizeBindingComparison(changed);
  assert.equal(x.stageRuntimeContract,false);
 }
});

test("direct/-pooler hostnames cannot fake Stage isolation of the SAME Neon database",()=>{
 const direct="ep-stage-alias.c-1.eu-central-1.aws.neon.tech";
 const pooler="ep-stage-alias-pooler.c-1.eu-central-1.aws.neon.tech";
 const mk=(host,database="neondb")=>({success:true,result:{origin:{host,database}}});
 assert.equal(compareHyperdriveOrigins(mk(direct),mk(pooler)),
   "SAME_ENDPOINT_DATABASE");
 assert.equal(compareHyperdriveOrigins(mk(direct.toUpperCase()+"."),mk(pooler)),
   "SAME_ENDPOINT_DATABASE");
 assert.equal(compareHyperdriveOrigins(mk(pooler),mk(direct)),
   "SAME_ENDPOINT_DATABASE");
 assert.equal(compareHyperdriveOrigins(mk(pooler,"neondb"),mk(direct,"staging")),
   "DIFFERENT_ENDPOINT_OR_DATABASE");
 assert.equal(compareHyperdriveOrigins(mk("ep-another.c-1.eu-central-1.aws.neon.tech"),mk(pooler)),
   "DIFFERENT_ENDPOINT_OR_DATABASE");
 assert.equal(compareHyperdriveOrigins(mk("evil.example:5432"),mk(pooler)),
   "UNKNOWN");
});
