import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
import {
  RELEASE_ID,T19_LIVE_RELEASE_SHA,TARGET_WORKER,
  verifyUlcT23SourceHead,assembleUlcT23Source,verifyUlcT23ProviderState
} from "./ulc-linz-t23-production-release.mjs";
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
 "88888888-8888-4888-8888-888888888888",
 "99999999-9999-4999-8999-999999999999",
];
const msg=s=>"AppBasis ulc-linz production runtime "+s+" auth-hmac:"+auth+" origin-hmac:"+origin;
const entry=(id,s)=>({id,annotations:{"workers/tag":"ulc-linz-production-runtime-v1","workers/message":msg(s)}});
function fixture(phase="preflight"){
 const hasNew=phase!=="preflight";
 const active=["deployed","rollback-ready"].includes(phase)?ids[8]:ids[7];
 return {
  workerResponse:{success:true,result:{name:TARGET_WORKER,subdomain:{enabled:true,previews_enabled:false},references:{domains:[]}}},
  scriptsResponse:{success:true,result:[{id:TARGET_WORKER,routes:[]}]},
  versionsResponse:{success:true,result:[
   entry(live.versionId,live.annotationSha),
   entry(ids[0],"79532a782c2b5898c5f85336c7b09bf38d0b95c8"),
   entry(ids[1],"64f1a1358cbbf651e174f0068ba36d96fda5fab4"),
   entry(ids[2],"56b6d3ac8cf538466810c7e1ec073e3ee97f227c"),
   entry(ids[3],"b45d8b2a4e60d855ef4dfa07bbe832b6ee3f21be"),
   entry(ids[4],"57d3580b9aebbeb9b66ca9a785644844b66caeeb"),
   entry(ids[5],"ac1de62f91df4ac5d40f04e068ffc609d9c5ef8f"),
   entry(ids[6],"125ce69f35340a47f60c2c6ca2280c752133e375"),
   entry(ids[7],T19_LIVE_RELEASE_SHA),
   ...(hasNew?[entry(ids[8],sha)]:[]),
  ]},
  deploymentsResponse:{success:true,result:{deployments:[{versions:[{version_id:active,percentage:100}]}]}},
  authHmac:auth,originHmac:origin,releaseSha:sha,phase,plan,live,
  expectedBaseVersion:ids[7],
  expectedNewVersion:hasNew?ids[8]:null
 };
}
function sha1Blob(data){return createHash("sha1").update("blob "+data.length+"\0").update(data).digest("hex");}

test("T23 manifest pins only three previously Stage-accepted production UI deltas",()=>{
 const m=verifyUlcT23SourceHead();
 assert.equal(m.releaseId,RELEASE_ID);
 assert.equal(m.sourceBase,T19_LIVE_RELEASE_SHA);
 assert.equal(m.worker,TARGET_WORKER);
 assert.deepEqual([m.filesCopied,m.exactUiOverlays,m.exactUiReplacements,m.stageOnlySafetyPatchesApplied,m.databaseMigrations,m.unreviewedRuntimeFiles],
  [46,3,14,0,0,0]);
});
test("T23 isolated build is exact T19 production plus three SHA-verified accepted UI files",async()=>{
 const root=await mkdtemp(join(tmpdir(),"ulc-t23-protected-"));
 try{
  const result=await assembleUlcT23Source(root);
  assert.equal(result.filesCopied,46);
  assert.equal(result.stageOnlySafetyPatchesApplied,0);
  for(const [path,sha,marker] of [
   ["training-documentation-ui.ts","d21ce04b835654343407696f2f5480a43ce3c499","return loadTrainingDocumentationDay(true);"],
   ["user-admin-ui.ts","a292d29a69a6d0d2bb5f5b639dda12ab1538739a",'id="user-admin-access-pending"'],
   ["training-blocks-ui.ts","627b9676e7728005b00dd86b20ba6a0cbcbc813a",'class="training-block-filter-search"']
  ]){
   const b=await readFile(resolve(root,"apps/ulc-linz/worker",path));
   assert.equal(sha1Blob(b),sha);
   assert.ok(b.toString("utf8").includes(marker));
  }
  const prod=await readFile(resolve(root,"apps/ulc-linz/worker/training-documentation-production-readiness.ts"),"utf8");
  assert.ok(prod.includes('"production"'));
  assert.ok(!prod.includes('"preview"'));
  const original=await readFile(new URL("../apps/ulc-linz/worker/training-blocks-ui.ts",import.meta.url));
  assert.equal(sha1Blob(original),"b34e21553ed032bf1acb896829d64bd77bbf0f14");
 }finally{await rm(root,{recursive:true,force:true});}
});
test("T23 production preflight insists on exact T19 active at 100%, no unapproved new version",()=>{
 const ok=verifyUlcT23ProviderState(fixture());
 assert.equal(ok.previousVersion,ids[7]);assert.equal(ok.targetVersion,null);
 const tamper=[
  x=>x.workerResponse.result.name="appbasis-ulc-linz",
  x=>x.workerResponse.result.subdomain.previews_enabled=true,
  x=>x.workerResponse.result.references.domains.push("example.com"),
  x=>x.scriptsResponse.result[0].routes.push("example.com/*"),
  x=>x.deploymentsResponse.result.deployments[0].versions[0].version_id=ids[6],
  x=>x.deploymentsResponse.result.deployments[0].versions[0].percentage=50,
  x=>x.versionsResponse.result.splice(8,1),
  x=>x.versionsResponse.result[8].annotations["workers/tag"]="untrusted",
  x=>x.versionsResponse.result.push(entry(ids[8],sha)),
  x=>x.expectedBaseVersion=ids[6],
  x=>x.authHmac="c".repeat(64),
  x=>x.originHmac="invalid",
  x=>x.releaseSha=T19_LIVE_RELEASE_SHA,
 ];
 for(const mutate of tamper){const x=structuredClone(fixture());mutate(x);assert.throws(()=>verifyUlcT23ProviderState(x));}
});
test("T23 upload/resume cannot switch traffic, and deployed must be 100 percent",()=>{
 for(const phase of ["uploaded","resume","deployed","rollback-ready","rolled-back"]){
  const ok=verifyUlcT23ProviderState(fixture(phase));
  assert.equal(ok.previousVersion,ids[7]);
  assert.equal(ok.targetVersion,ids[8]);
  for(const mutate of [
   x=>x.versionsResponse.result.pop(),
   x=>x.versionsResponse.result[9].annotations["workers/message"]="wrong",
   x=>x.versionsResponse.result.push(entry(ids[8],sha)),
   x=>x.expectedNewVersion=ids[7],
   x=>x.deploymentsResponse.result.deployments[0].versions[0].percentage=60,
   x=>x.deploymentsResponse.result.deployments[0].versions[0].version_id=ids[6],
  ]){const x=structuredClone(fixture(phase));mutate(x);assert.throws(()=>verifyUlcT23ProviderState(x));}
 }
});
