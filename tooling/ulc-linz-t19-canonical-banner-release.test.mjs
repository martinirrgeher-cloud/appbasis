import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  verifyUlcT19ProviderState, verifyUlcT19SourceHead, OVERLAY_FILES,
  T18_LIVE_SOURCE_SHA, T17_LIVE_SOURCE_SHA, T16_LIVE_SOURCE_SHA, T15_LIVE_SOURCE_SHA,
  T13_LIVE_SOURCE_SHA, REVIEWED_ENV_SOURCE_SHA, RELEASE_ID
} from "./ulc-linz-t19-canonical-banner-release.mjs";
const plan=JSON.parse(readFileSync(new URL("../releases/ulc-linz/bc-live/t11-documentation-20261204.json",import.meta.url),"utf8"));
const live=JSON.parse(readFileSync(new URL("../releases/ulc-linz/current-live.json",import.meta.url),"utf8"));
const auth="a".repeat(64),origin="b".repeat(64),sha="f".repeat(40);
const ids=[
 "11111111-1111-4111-8111-111111111111",
 "22222222-2222-4222-8222-222222222222",
 "33333333-3333-4333-8333-333333333333",
 "44444444-4444-4444-8444-444444444444",
 "55555555-5555-4555-8555-555555555555",
 "66666666-6666-4666-8666-666666666666",
 "77777777-7777-4777-8777-777777777777",
 "88888888-8888-4888-8888-888888888888"
];
const msg=s=>"AppBasis ulc-linz production runtime "+s+" auth-hmac:"+auth+" origin-hmac:"+origin;
const entry=(id,s)=>({id,annotations:{"workers/tag":"ulc-linz-production-runtime-v1","workers/message":msg(s)}});
function fixture(phase="preflight"){
 const hasNew=phase!=="preflight";
 return {
  workerResponse:{success:true,result:{name:"appbasis-ulc-linz-production",subdomain:{enabled:true,previews_enabled:false},references:{domains:[]}}},
  scriptsResponse:{success:true,result:[{id:"appbasis-ulc-linz-production",routes:[]}]},
  versionsResponse:{success:true,result:[
   entry(live.versionId,live.annotationSha),
   entry(ids[0],"79532a782c2b5898c5f85336c7b09bf38d0b95c8"),
   entry(ids[1],T13_LIVE_SOURCE_SHA),
   entry(ids[2],"56b6d3ac8cf538466810c7e1ec073e3ee97f227c"),
   entry(ids[3],T15_LIVE_SOURCE_SHA),
   entry(ids[4],T16_LIVE_SOURCE_SHA),
   entry(ids[5],T17_LIVE_SOURCE_SHA),
   entry(ids[6],T18_LIVE_SOURCE_SHA),
   ...(hasNew?[entry(ids[7],sha)]:[])
  ]},
  deploymentsResponse:{success:true,result:{deployments:[
   {versions:[{version_id:phase==="deployed"?ids[7]:ids[6],percentage:100}]}
  ]}},
  authHmac:auth,originHmac:origin,releaseSha:sha,phase,live,plan,
  expectedBaseVersion:ids[6],
 };
}
test("T19 source consists of exact existing T18 Worker plus reviewed environment indicator and its test",()=>{
 const m=verifyUlcT19SourceHead("b37b30b509baf0b01a6df72d4aa4ea3986223de0");
 assert.equal(m.releaseId,RELEASE_ID);
 assert.equal(m.sourceBase,T18_LIVE_SOURCE_SHA);
 assert.equal(m.reviewedEnvSource,REVIEWED_ENV_SOURCE_SHA);
 assert.equal(T17_LIVE_SOURCE_SHA,"ac1de62f91df4ac5d40f04e068ffc609d9c5ef8f");
 assert.equal(T18_LIVE_SOURCE_SHA,"125ce69f35340a47f60c2c6ca2280c752133e375");
 assert.equal(REVIEWED_ENV_SOURCE_SHA,"851f2c8a3c820927aa40bec30350bda073f27953");
 assert.deepEqual([m.correctedRuntimeFiles,m.regressionTests,m.supportingFiles,m.reviewedFiles,m.databaseMigrations,m.unreviewedRuntimeFiles],[2,1,1,4,0,0]);
 assert.deepEqual(OVERLAY_FILES.map(x=>x.path).sort(),[
  "apps/ulc-linz/worker/ui.ts",
  "apps/ulc-linz/worker/environment-indicator-ui.ts",
  "releases/ulc-linz/t19/reviewed-t18-ui-environment.ts",
  "apps/ulc-linz/test/environment-indicator-ui.test.ts"
 ].sort());
 assert.equal(OVERLAY_FILES.filter(x=>x.kind==="runtime")[0].source,"releases/ulc-linz/t19/reviewed-t18-ui-environment.ts");
 assert.equal(OVERLAY_FILES.find(x=>x.path==="apps/ulc-linz/worker/ui.ts")?.hash,OVERLAY_FILES.find(x=>x.kind==="support")?.hash);
});
test("T19 preflight requires exact current T18 deployment and no new uploaded version",()=>{
 const ok=verifyUlcT19ProviderState(fixture());
 assert.equal(ok.previousVersion,ids[6]);
 assert.equal(ok.targetVersion,null);
 const changes=[
  x=>x.workerResponse.result.name="wrong",
  x=>x.workerResponse.result.subdomain.enabled=false,
  x=>x.workerResponse.result.subdomain.previews_enabled=true,
  x=>x.workerResponse.result.references.domains.push("example.test"),
  x=>x.scriptsResponse.result[0].routes.push("example.test/*"),
  ...Array.from({length:8},(_,i)=>x=>x.versionsResponse.result.splice(i,1)),
  x=>x.versionsResponse.result[7].annotations["workers/tag"]="untrusted",
  x=>x.versionsResponse.result.push(entry(ids[7],sha)),
  x=>x.deploymentsResponse.result.deployments[0].versions[0].version_id=ids[4],
  x=>x.deploymentsResponse.result.deployments[0].versions[0].percentage=50,
  x=>x.expectedBaseVersion=ids[5],
  x=>x.authHmac="c".repeat(64),
  x=>x.originHmac="invalid"
 ];
 for(const mutate of changes){
  const x=structuredClone(fixture());mutate(x);
  assert.throws(()=>verifyUlcT19ProviderState(x));
 }
});
test("T19 upload/resume does not change traffic",()=>{
 for(const phase of ["uploaded","resume"]){
  const ok=verifyUlcT19ProviderState(fixture(phase));
  assert.equal(ok.previousVersion,ids[6]);
  assert.equal(ok.targetVersion,ids[7]);
  for(const mutate of [
   x=>x.deploymentsResponse.result.deployments[0].versions[0].version_id=ids[7],
   x=>x.versionsResponse.result.pop(),
   x=>x.versionsResponse.result.push(entry("88888888-8888-4888-8888-888888888888",sha)),
   x=>x.versionsResponse.result[8].annotations["workers/message"]=msg("9".repeat(40))
  ]){const x=structuredClone(fixture(phase));mutate(x);assert.throws(()=>verifyUlcT19ProviderState(x));}
 }
});
test("T19 postdeploy enforces exact one new version at 100%, all protected bindings unchanged",()=>{
 assert.equal(verifyUlcT19ProviderState(fixture("deployed")).targetVersion,ids[7]);
 for(const mutate of [
  x=>x.deploymentsResponse.result.deployments[0].versions[0].version_id=ids[5],
  x=>x.deploymentsResponse.result.deployments[0].versions[0].percentage=99,
  x=>x.workerResponse.result.references.domains.push("unexpected.test"),
  x=>x.versionsResponse.result[8].annotations["workers/message"]="wrong"
 ]){const x=structuredClone(fixture("deployed"));mutate(x);assert.throws(()=>verifyUlcT19ProviderState(x));}
});
