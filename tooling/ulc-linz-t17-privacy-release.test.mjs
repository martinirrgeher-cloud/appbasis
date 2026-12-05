import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  verifyUlcT17ProviderState, verifyUlcT17SourceHead, OVERLAY_FILES,
  T16_LIVE_SOURCE_SHA, T15_LIVE_SOURCE_SHA, T14_LIVE_SOURCE_SHA,
  T13_LIVE_SOURCE_SHA, REVIEWED_PRIVACY_SOURCE_SHA, RELEASE_ID
} from "./ulc-linz-t17-privacy-release.mjs";
const plan = JSON.parse(readFileSync(new URL("../releases/ulc-linz/bc-live/t11-documentation-20261204.json",import.meta.url),"utf8"));
const live = JSON.parse(readFileSync(new URL("../releases/ulc-linz/current-live.json",import.meta.url),"utf8"));
const auth = "a".repeat(64), origin = "b".repeat(64), sha = "f".repeat(40);
const ids = [
 "11111111-1111-4111-8111-111111111111",
 "22222222-2222-4222-8222-222222222222",
 "33333333-3333-4333-8333-333333333333",
 "44444444-4444-4444-8444-444444444444",
 "55555555-5555-4555-8555-555555555555",
 "66666666-6666-4666-8666-666666666666"
];
const msg = s => "AppBasis ulc-linz production runtime "+s+" auth-hmac:"+auth+" origin-hmac:"+origin;
const entry = (id,s) => ({id,annotations:{"workers/tag":"ulc-linz-production-runtime-v1","workers/message":msg(s)}});
function fixture(phase="preflight") {
 const hasNew=phase!=="preflight";
 return {
  workerResponse:{success:true,result:{name:"appbasis-ulc-linz-production",subdomain:{enabled:true,previews_enabled:false},references:{domains:[]}}},
  scriptsResponse:{success:true,result:[{id:"appbasis-ulc-linz-production",routes:[]}]},
  versionsResponse:{success:true,result:[
   entry(live.versionId,live.annotationSha),
   entry(ids[0],"79532a782c2b5898c5f85336c7b09bf38d0b95c8"),
   entry(ids[1],T13_LIVE_SOURCE_SHA),
   entry(ids[2],T14_LIVE_SOURCE_SHA),
   entry(ids[3],T15_LIVE_SOURCE_SHA),
   entry(ids[4],T16_LIVE_SOURCE_SHA),
   ...(hasNew?[entry(ids[5],sha)]:[])
  ]},
  deploymentsResponse:{success:true,result:{deployments:[
   {versions:[{version_id:phase==="deployed"?ids[5]:ids[4],percentage:100}]}
  ]}},
  authHmac:auth,originHmac:origin,releaseSha:sha,phase,live,plan,
  expectedBaseVersion:ids[4],
 };
}
test("T17 recreates exact live T16 and ONLY SHA-reviewed privacy notice, supporting fixture and test",()=>{
 const m=verifyUlcT17SourceHead();
 assert.equal(m.releaseId,RELEASE_ID);
 assert.equal(m.sourceBase,T16_LIVE_SOURCE_SHA);
 assert.equal(m.reviewedPrivacySource,REVIEWED_PRIVACY_SOURCE_SHA);
 assert.equal(T16_LIVE_SOURCE_SHA,"57d3580b9aebbeb9b66ca9a785644844b66caeeb");
 assert.equal(T15_LIVE_SOURCE_SHA,"b45d8b2a4e60d855ef4dfa07bbe832b6ee3f21be");
 assert.equal(T13_LIVE_SOURCE_SHA,"64f1a1358cbbf651e174f0068ba36d96fda5fab4");
 assert.equal(REVIEWED_PRIVACY_SOURCE_SHA,"fdf8e42119569cb17e4bc88f1cc51d5be74aa581");
 assert.deepEqual([m.correctedRuntimeFiles,m.regressionTests,m.supportingFiles,m.reviewedFiles,m.databaseMigrations,m.unreviewedRuntimeFiles],[1,1,1,3,0,0]);
 assert.deepEqual(OVERLAY_FILES.map(x=>x.path).sort(),[
  "apps/ulc-linz/worker/privacy-info-ui.ts",
  "releases/ulc-linz/t17/reviewed-privacy-info-ui.ts",
  "apps/ulc-linz/test/privacy-notice-login-link.test.ts"
 ].sort());
 assert.equal(OVERLAY_FILES.filter(x=>x.kind==="runtime")[0].source,"releases/ulc-linz/t17/reviewed-privacy-info-ui.ts");
 assert.equal(OVERLAY_FILES.filter(x=>x.kind==="runtime")[0].hash,OVERLAY_FILES.filter(x=>x.kind==="support")[0].hash);
});
test("T17 read-only preflight denies drift, extra domains, missing version provenance and partial traffic",()=>{
 const ok=verifyUlcT17ProviderState(fixture());
 assert.equal(ok.previousVersion,ids[4]);
 assert.equal(ok.targetVersion,null);
 const changes=[
  x=>x.workerResponse.result.name="wrong",
  x=>x.workerResponse.result.subdomain.enabled=false,
  x=>x.workerResponse.result.subdomain.previews_enabled=true,
  x=>x.workerResponse.result.references.domains.push("example.test"),
  x=>x.scriptsResponse.result[0].routes.push("example.test/*"),
  ...Array.from({length:6},(_,i)=>x=>x.versionsResponse.result.splice(i,1)),
  x=>x.versionsResponse.result[5].annotations["workers/tag"]="untrusted",
  x=>x.versionsResponse.result.push(entry(ids[5],sha)),
  x=>x.deploymentsResponse.result.deployments[0].versions[0].version_id=ids[3],
  x=>x.deploymentsResponse.result.deployments[0].versions[0].percentage=50,
  x=>x.expectedBaseVersion=ids[3],
  x=>x.authHmac="c".repeat(64),
  x=>x.originHmac="invalid",
 ];
 for(const mutate of changes){const x=structuredClone(fixture());mutate(x);assert.throws(()=>verifyUlcT17ProviderState(x));}
});
test("T17 uploaded and resume phases never imply switched traffic",()=>{
 for(const phase of ["uploaded","resume"]){
  const ok=verifyUlcT17ProviderState(fixture(phase));
  assert.equal(ok.previousVersion,ids[4]);
  assert.equal(ok.targetVersion,ids[5]);
  for(const mutate of [
   x=>x.deploymentsResponse.result.deployments[0].versions[0].version_id=ids[5],
   x=>x.versionsResponse.result.pop(),
   x=>x.versionsResponse.result.push(entry("77777777-7777-4777-8777-777777777777",sha)),
   x=>x.versionsResponse.result[6].annotations["workers/message"]=msg("9".repeat(40)),
  ]){const x=structuredClone(fixture(phase));mutate(x);assert.throws(()=>verifyUlcT17ProviderState(x));}
 }
});
test("T17 post-deploy requires ONLY the new privacy Worker at exactly 100 percent",()=>{
 assert.equal(verifyUlcT17ProviderState(fixture("deployed")).targetVersion,ids[5]);
 for(const mutate of [
  x=>x.deploymentsResponse.result.deployments[0].versions[0].version_id=ids[4],
  x=>x.deploymentsResponse.result.deployments[0].versions[0].percentage=99,
  x=>x.workerResponse.result.references.domains.push("unexpected.test"),
  x=>x.versionsResponse.result[6].annotations["workers/message"]="wrong",
 ]){const x=structuredClone(fixture("deployed"));mutate(x);assert.throws(()=>verifyUlcT17ProviderState(x));}
});
