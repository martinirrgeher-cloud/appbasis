import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {validateT11LivePlan,verifyT11GitEvidence,verifyT11LiveCloudflareState} from "./ulc-linz-t11-live-release.mjs";
const plan=JSON.parse(readFileSync(new URL("../releases/ulc-linz/bc-live/t11-documentation-20261204.json",import.meta.url),"utf8"));
const live=JSON.parse(readFileSync(new URL("../releases/ulc-linz/current-live.json",import.meta.url),"utf8"));
const sha="f".repeat(40),authHmac="a".repeat(64),originHmac="b".repeat(64);
const message=(x)=>"AppBasis ulc-linz production runtime "+x+" auth-hmac:"+authHmac+" origin-hmac:"+originHmac;
const old={id:live.versionId,annotations:{"workers/tag":"ulc-linz-production-runtime-v1","workers/message":message(live.annotationSha)}};
const next={id:"e8abef25-3693-4ad0-a70d-2b593c251144",annotations:{"workers/tag":"ulc-linz-production-runtime-v1","workers/message":message(sha)}};
function state(phase){
 const id=phase==="deployed"?next.id:live.versionId;
 return {workerResponse:{success:true,result:{name:"appbasis-ulc-linz-production",subdomain:{enabled:true,previews_enabled:false},references:{domains:[]}}},
 scriptsResponse:{success:true,result:[{id:"appbasis-ulc-linz-production",routes:[]}]},
 versionsResponse:{success:true,result:[structuredClone(old),...(phase==="preflight"?[]:[structuredClone(next)])]},
 deploymentsResponse:{success:true,result:{deployments:[{versions:[{version_id:id,percentage:100}]}]}},
 authHmac,originHmac,releaseSha:sha,phase,plan,live};
}
test("exact reviewed T11 delta / old UI / source ancestry and 19 pins",()=>{
 assert.equal(validateT11LivePlan(plan,live).sourceCount,12);
 // Verify the exact immutable T11 release commit, not a future unrelated
 // post-release feature branch. The fail-closed verifier itself remains unchanged.
 const result=verifyT11GitEvidence(plan,live,"7bd70d10c117d969efb12d31ff5a32237e1b121b");
 assert.equal(result.reviewOnlyDelta,true);assert.equal(result.sourceCount,12);
 assert.equal(result.testCount,8);
});
test("rejects foreign code, unsigned source, scope, missing reviewed code and changed active baseline",()=>{
 const tries=[
 [{...plan,category:"A"},live],
 [{...plan,reviewedSourceSha:"f".repeat(40)},live],
 [{...plan,publicIngress:"turn-workers-dev-off"},live],
 [{...plan,privateMedia:"enabled"},live],
 [{...plan,unreviewedRuntimeFiles:"allow"},live],
 [{...plan,approval:{...plan.approval,decision:"unknown"}},live],
 [{...plan,migration:{...plan.migration,neonProject:"other"}},live],
 [{...plan,reviewedSource:plan.reviewedSource.slice(1)},live],
 [{...plan,reviewedSource:[...plan.reviewedSource.slice(1),{...plan.reviewedSource[0],gitBlobSha:"f".repeat(40)}]},live],
 [plan,{...live,versionId:"e8abef25-3693-4ad0-a70d-2b593c251144"}],
 [plan,{...live,annotationSha:"f".repeat(40)}]
 ];
 for(const [p,l] of tries)assert.throws(()=>verifyT11GitEvidence(p,l),/T11 live release denied/);
});
test("closed Worker, new domain, route, auth and stale version are rejected before writes",()=>{
 assert.equal(verifyT11LiveCloudflareState(state("preflight")).phase,"preflight");
 const trials=[
 x=>x.workerResponse.result.subdomain.enabled=false,
 x=>x.workerResponse.result.subdomain.previews_enabled=true,
 x=>x.workerResponse.result.references.domains.push("app.example.test"),
 x=>x.scriptsResponse.result[0].routes.push("app.example.test/*"),
 x=>x.workerResponse.result.name="other",
 x=>x.versionsResponse.result[0].annotations["workers/message"]=message("f".repeat(40)),
 x=>x.deploymentsResponse.result.deployments[0].versions[0].percentage=50,
 x=>x.deploymentsResponse.result.deployments[0].versions[0].version_id=next.id,
 x=>x.versionsResponse.result.push({...next}),
 x=>x.originHmac="broken",
 x=>x.versionsResponse.result=[]
 ];
 for(const mutate of trials){const s=state("preflight");mutate(s);
 assert.throws(()=>verifyT11LiveCloudflareState(s),/T11 live release denied|100-percent|100%|version|deployment/i);}
});
test("upload cannot move traffic and deployment requires exact new unique version",()=>{
 const s=state("uploaded");
 assert.equal(verifyT11LiveCloudflareState(s).targetVersion,next.id);
 s.deploymentsResponse.result.deployments[0].versions[0].version_id=next.id;
 assert.throws(()=>verifyT11LiveCloudflareState(s),/T11 live release denied/);
 assert.equal(verifyT11LiveCloudflareState(state("deployed")).targetVersion,next.id);
});

test("resume verifies only the original uploaded T11 version and keeps old 100-percent live until deploy",()=>{
 const uploadedSha="79532a782c2b5898c5f85336c7b09bf38d0b95c8";
 const resume=state("uploaded");
 resume.phase="resume";
 resume.versionsResponse.result[1].annotations["workers/message"]=message(uploadedSha);
 const verified=verifyT11LiveCloudflareState(resume);
 assert.equal(verified.targetVersion,next.id);
 assert.equal(verified.previousVersion,live.versionId);
 assert.equal(verified.providerWriteAuthorized,false);
 const resumed=structuredClone(resume);
 resumed.phase="resumed";
 resumed.deploymentsResponse.result.deployments[0].versions[0].version_id=next.id;
 assert.equal(verifyT11LiveCloudflareState(resumed).targetVersion,next.id);
 for(const modify of [
  x=>x.versionsResponse.result[1].annotations["workers/message"]=message("d".repeat(40)),
  x=>x.versionsResponse.result[1].annotations["workers/tag"]="other",
  x=>x.versionsResponse.result.splice(1,1),
  x=>x.versionsResponse.result.push(structuredClone(x.versionsResponse.result[1])),
  x=>x.deploymentsResponse.result.deployments[0].versions[0].version_id=next.id,
  x=>x.deploymentsResponse.result.deployments[0].versions[0].percentage=50,
  x=>x.originHmac="c".repeat(64),
  x=>x.workerResponse.result.subdomain.enabled=false
 ]){
  const attempt=structuredClone(resume);
  modify(attempt);
  assert.throws(()=>verifyT11LiveCloudflareState(attempt),/T11 live release denied|100-percent|100%|version|deployment/i);
 }
});
