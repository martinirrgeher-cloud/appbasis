import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  verifyUlcT15ProviderState,verifyUlcT15SourceHead,RELEASE_ID,
  T14_LIVE_SOURCE_SHA,ORIGINAL_ENTRYPOINT_BLOB,FIXED_ENTRYPOINT_BLOB,
  TEST_FIXTURE_BLOB
} from "./ulc-linz-t15-calendar-release.mjs";
const plan=JSON.parse(readFileSync(new URL("../releases/ulc-linz/bc-live/t11-documentation-20261204.json",import.meta.url),"utf8"));
const live=JSON.parse(readFileSync(new URL("../releases/ulc-linz/current-live.json",import.meta.url),"utf8"));
const auth="a".repeat(64),origin="b".repeat(64),sha="f".repeat(40);
const ids=["11111111-1111-4111-8111-111111111111","22222222-2222-4222-8222-222222222222",
 "33333333-3333-4333-8333-333333333333","44444444-4444-4444-8444-444444444444"];
const msg=s=>"AppBasis ulc-linz production runtime "+s+" auth-hmac:"+auth+" origin-hmac:"+origin;
const entry=(id,s)=>({id,annotations:{"workers/tag":"ulc-linz-production-runtime-v1","workers/message":msg(s)}});
function fixture(phase="preflight"){
 const next=phase!=="preflight";
 return {
  workerResponse:{success:true,result:{name:"appbasis-ulc-linz-production",
   subdomain:{enabled:true,previews_enabled:false},references:{domains:[]}}},
  scriptsResponse:{success:true,result:[{id:"appbasis-ulc-linz-production",routes:[]}]},
  versionsResponse:{success:true,result:[
   entry(live.versionId,live.annotationSha),
   entry(ids[0],"79532a782c2b5898c5f85336c7b09bf38d0b95c8"),
   entry(ids[1],"64f1a1358cbbf651e174f0068ba36d96fda5fab4"),
   entry(ids[2],T14_LIVE_SOURCE_SHA),
   ...(next?[entry(ids[3],sha)]:[])]},
  deploymentsResponse:{success:true,result:{deployments:[
   {versions:[{version_id:phase==="deployed"?ids[3]:ids[2],percentage:100}]}
  ]}},
  authHmac:auth,originHmac:origin,releaseSha:sha,phase,live,plan,
  expectedBaseVersion:ids[2],
 };
}
test("T15 exact previously live T14 source + one production entrypoint and one regression fixture",()=>{
 const data=verifyUlcT15SourceHead();
 assert.equal(data.releaseId,RELEASE_ID);
 assert.equal(data.sourceBase,T14_LIVE_SOURCE_SHA);
 assert.equal(data.correctedRuntimeFiles,1);
 assert.equal(data.regressionTests,1);
 assert.equal(data.originalEntryPoint,ORIGINAL_ENTRYPOINT_BLOB);
 assert.equal(data.reviewedEntryPoint,FIXED_ENTRYPOINT_BLOB);
 assert.equal(ORIGINAL_ENTRYPOINT_BLOB,"ce613073a9f1f89bb80f6111c276aded88a02b83");
 assert.equal(FIXED_ENTRYPOINT_BLOB,"fdb4e93c83c673ed1abd38270b1eb41c964a4f66");
 assert.equal(TEST_FIXTURE_BLOB,"5aecf177c41df83a0a93ae176bf30e7c52596aa0");
});
test("provider preflight requires exact currently live T14 on 100% and unchanged old chain",()=>{
 assert.equal(verifyUlcT15ProviderState(fixture()).previousVersion,ids[2]);
 for(const mutate of [
  x=>x.workerResponse.result.name="wrong",
  x=>x.workerResponse.result.subdomain.enabled=false,
  x=>x.workerResponse.result.subdomain.previews_enabled=true,
  x=>x.workerResponse.result.references.domains.push("example.test"),
  x=>x.scriptsResponse.result[0].routes.push("example.test/*"),
  x=>x.scriptsResponse.result.push({id:"appbasis-ulc-linz-production"}),
  x=>x.versionsResponse.result.splice(0,1),
  x=>x.versionsResponse.result.splice(1,1),
  x=>x.versionsResponse.result.splice(2,1),
  x=>x.versionsResponse.result.splice(3,1),
  x=>x.versionsResponse.result[3].annotations["workers/tag"]="untrusted",
  x=>x.versionsResponse.result.push(entry(ids[3],sha)),
  x=>x.deploymentsResponse.result.deployments[0].versions[0].version_id=ids[1],
  x=>x.deploymentsResponse.result.deployments[0].versions[0].percentage=50,
  x=>x.expectedBaseVersion=ids[1],
  x=>x.authHmac="c".repeat(64),
  x=>x.originHmac="invalid",
 ]) {
  const x=structuredClone(fixture());mutate(x);
  assert.throws(()=>verifyUlcT15ProviderState(x));
 }
});
test("upload and resume cannot move traffic prematurely or use duplicate T15 candidate",()=>{
 for(const phase of ["uploaded","resume"]) {
  const result=verifyUlcT15ProviderState(fixture(phase));
  assert.equal(result.previousVersion,ids[2]);
  assert.equal(result.targetVersion,ids[3]);
  for(const mutate of [
   x=>x.deploymentsResponse.result.deployments[0].versions[0].version_id=ids[3],
   x=>x.versionsResponse.result.pop(),
   x=>x.versionsResponse.result.push(entry("55555555-5555-4555-8555-555555555555",sha)),
   x=>x.versionsResponse.result[4].annotations["workers/message"]=msg("9".repeat(40)),
  ]) {
   const x=structuredClone(fixture(phase));mutate(x);
   assert.throws(()=>verifyUlcT15ProviderState(x));
  }
 }
});
test("post-deploy accepts only verified T15 version on 100% with same provider state",()=>{
 assert.equal(verifyUlcT15ProviderState(fixture("deployed")).targetVersion,ids[3]);
 for(const mutate of [
  x=>x.deploymentsResponse.result.deployments[0].versions[0].version_id=ids[2],
  x=>x.deploymentsResponse.result.deployments[0].versions[0].percentage=99,
  x=>x.workerResponse.result.references.domains.push("unexpected.test"),
  x=>x.versionsResponse.result[3].annotations["workers/message"]="wrong",
 ]) {
  const x=fixture("deployed");mutate(x);
  assert.throws(()=>verifyUlcT15ProviderState(x));
 }
});
