import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  verifyUlcT13ProviderState,verifyUlcT13SourceHead,
  RELEASE_ID,FEATURE_HEAD,T11_RELEASE_HEAD,EXTRA_FILES
} from "./ulc-linz-t13-ui-release.mjs";
const plan=JSON.parse(readFileSync(new URL("../releases/ulc-linz/bc-live/t11-documentation-20261204.json",import.meta.url),"utf8"));
const live=JSON.parse(readFileSync(new URL("../releases/ulc-linz/current-live.json",import.meta.url),"utf8"));
const auth="a".repeat(64),origin="b".repeat(64),sha="f".repeat(40);
const baseId="11111111-1111-4111-8111-111111111111";
const nextId="22222222-2222-4222-8222-222222222222";
const msg=(s)=>"AppBasis ulc-linz production runtime "+s+" auth-hmac:"+auth+" origin-hmac:"+origin;
const entry=(id,s)=>({id,annotations:{"workers/tag":"ulc-linz-production-runtime-v1","workers/message":msg(s)}});
function fixture(phase="preflight"){
  const next=phase!=="preflight";
  const active=phase==="deployed"?nextId:baseId;
  return {workerResponse:{success:true,result:{name:"appbasis-ulc-linz-production",
    subdomain:{enabled:true,previews_enabled:false},references:{domains:[]}}},
   scriptsResponse:{success:true,result:[{id:"appbasis-ulc-linz-production",routes:[]}]},
   versionsResponse:{success:true,result:[entry(live.versionId,live.annotationSha),
      entry(baseId,"79532a782c2b5898c5f85336c7b09bf38d0b95c8"),
      ...(next?[entry(nextId,sha)]:[])]},
   deploymentsResponse:{success:true,result:{deployments:[{versions:[{version_id:active,percentage:100}]}]}},
   authHmac:auth,originHmac:origin,releaseSha:sha,phase,live,plan,
   expectedBaseVersion:baseId};
}
test("exact immutable two-source/two-test overlay pins PR #767 and T11 live ancestry",()=>{
 const x=verifyUlcT13SourceHead();
 assert.equal(RELEASE_ID,"t13-ui-permissions-20261205");
 assert.equal(x.featureHead,FEATURE_HEAD);
 assert.equal(x.originalT11Head,T11_RELEASE_HEAD);
 assert.equal(EXTRA_FILES.length,4);
 assert.equal(new Set(EXTRA_FILES.map(v=>v.path)).size,4);
 assert.deepEqual(EXTRA_FILES.map(v=>v.kind),["source","source","test","test"]);
});
test("strict preflight requires exact actually live T11 version, pilot ingress and bindings lineage",()=>{
 const out=verifyUlcT13ProviderState(fixture());
 assert.equal(out.previousVersion,baseId);
 assert.equal(out.targetVersion,null);
 assert.equal(out.readOnly,true);
 for(const mutate of [
  x=>x.workerResponse.result.name="wrong",
  x=>x.workerResponse.result.subdomain.enabled=false,
  x=>x.workerResponse.result.subdomain.previews_enabled=true,
  x=>x.workerResponse.result.references.domains.push("example.test"),
  x=>x.scriptsResponse.result[0].routes.push("example.test/*"),
  x=>x.scriptsResponse.result.push({id:"appbasis-ulc-linz-production"}),
  x=>x.versionsResponse.result[0].annotations["workers/message"]=msg(sha),
  x=>x.versionsResponse.result[1].annotations["workers/tag"]="untrusted",
  x=>x.versionsResponse.result[1].annotations["workers/message"]=msg("f".repeat(40)),
  x=>x.versionsResponse.result.splice(1,1),
  x=>x.versionsResponse.result.push(entry(nextId,sha)),
  x=>x.deploymentsResponse.result.deployments[0].versions[0].percentage=50,
  x=>x.deploymentsResponse.result.deployments[0].versions[0].version_id=live.versionId,
  x=>x.authHmac="c".repeat(64),
  x=>x.originHmac="broken",
  x=>x.expectedBaseVersion=live.versionId,
 ]) {
  const x=structuredClone(fixture());mutate(x);
  assert.throws(()=>verifyUlcT13ProviderState(x),/denied|invalid|100|single-version/);
 }
});
test("upload cannot move traffic and exact unique new version is mandatory",()=>{
 const uploaded=fixture("uploaded");
 assert.equal(verifyUlcT13ProviderState(uploaded).targetVersion,nextId);
 for(const mutate of [
  x=>x.deploymentsResponse.result.deployments[0].versions[0].version_id=nextId,
  x=>x.versionsResponse.result.splice(2,1),
  x=>x.versionsResponse.result.push(entry("33333333-3333-4333-8333-333333333333",sha)),
  x=>x.versionsResponse.result[2].annotations["workers/tag"]="unexpected",
  x=>x.versionsResponse.result[2].annotations["workers/message"]=msg("1".repeat(40)),
  x=>x.deploymentsResponse.result.deployments[0].versions.push({version_id:nextId,percentage:0}),
 ]) {
   const x=structuredClone(uploaded);mutate(x);
   assert.throws(()=>verifyUlcT13ProviderState(x),/denied|invalid|100|single-version/);
 }
});
test("guarded resume requires uploaded one-and-only candidate and unchanged old 100% live",()=>{
 assert.equal(verifyUlcT13ProviderState(fixture("resume")).targetVersion,nextId);
 const x=fixture("resume");x.deploymentsResponse.result.deployments[0].versions[0].version_id=nextId;
 assert.throws(()=>verifyUlcT13ProviderState(x),/denied|invalid|100|single-version/);
});
test("post-deploy accepts solely exact new version at 100%, never old, stale or split",()=>{
 assert.equal(verifyUlcT13ProviderState(fixture("deployed")).targetVersion,nextId);
 for(const mutate of [
  x=>x.deploymentsResponse.result.deployments[0].versions[0].version_id=baseId,
  x=>x.deploymentsResponse.result.deployments[0].versions[0].percentage=99,
  x=>x.versionsResponse.result[2].annotations["workers/message"]=msg("0".repeat(40)),
  x=>x.workerResponse.result.references.domains.push("unexpected.test"),
 ]){
  const x=fixture("deployed");mutate(x);
  assert.throws(()=>verifyUlcT13ProviderState(x),/denied|invalid|100|single-version/);
 }
});
