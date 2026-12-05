import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  verifyUlcT16ProviderState, verifyUlcT16SourceHead, OVERLAY_FILES,
  T15_LIVE_SOURCE_SHA, T14_LIVE_SOURCE_SHA, T13_LIVE_SOURCE_SHA, REVIEWED_UI_SOURCE_SHA, RELEASE_ID
} from "./ulc-linz-t16-mobile-ux-release.mjs";
const plan = JSON.parse(readFileSync(new URL("../releases/ulc-linz/bc-live/t11-documentation-20261204.json",import.meta.url),"utf8"));
const live = JSON.parse(readFileSync(new URL("../releases/ulc-linz/current-live.json",import.meta.url),"utf8"));
const auth = "a".repeat(64), origin = "b".repeat(64), sha = "f".repeat(40);
const ids = ["11111111-1111-4111-8111-111111111111","22222222-2222-4222-8222-222222222222",
  "33333333-3333-4333-8333-333333333333","44444444-4444-4444-8444-444444444444",
  "55555555-5555-4555-8555-555555555555"];
const msg = s => "AppBasis ulc-linz production runtime "+s+" auth-hmac:"+auth+" origin-hmac:"+origin;
const entry = (id,s) => ({id,annotations:{"workers/tag":"ulc-linz-production-runtime-v1","workers/message":msg(s)}});
function fixture(phase="preflight") {
  const hasNew=phase!=="preflight";
  return {
    workerResponse:{success:true,result:{name:"appbasis-ulc-linz-production",
      subdomain:{enabled:true,previews_enabled:false},references:{domains:[]}}},
    scriptsResponse:{success:true,result:[{id:"appbasis-ulc-linz-production",routes:[]}]},
    versionsResponse:{success:true,result:[
      entry(live.versionId,live.annotationSha),
      entry(ids[0],"79532a782c2b5898c5f85336c7b09bf38d0b95c8"),
      entry(ids[1],T13_LIVE_SOURCE_SHA),
      entry(ids[2],T14_LIVE_SOURCE_SHA),
      entry(ids[3],T15_LIVE_SOURCE_SHA),
      ...(hasNew?[entry(ids[4],sha)]:[])]},
    deploymentsResponse:{success:true,result:{deployments:[
      {versions:[{version_id:phase==="deployed"?ids[4]:ids[3],percentage:100}]}
    ]}},
    authHmac:auth,originHmac:origin,releaseSha:sha,phase,live,plan,
    expectedBaseVersion:ids[3],
  };
}
test("T16 reconstructs EXACT T15 plus only two UI runtime files and three pinned tests",()=>{
  const manifest=verifyUlcT16SourceHead();
  assert.equal(manifest.releaseId,RELEASE_ID);
  assert.equal(manifest.sourceBase,T15_LIVE_SOURCE_SHA);
  assert.equal(T13_LIVE_SOURCE_SHA,"64f1a1358cbbf651e174f0068ba36d96fda5fab4");
  assert.equal(manifest.reviewedUiSource,REVIEWED_UI_SOURCE_SHA);
  assert.equal(REVIEWED_UI_SOURCE_SHA,"1c6498c2caeb9ef8eadff7ad58ec5fefcf707c19");
  assert.equal(manifest.correctedRuntimeFiles,2);
  assert.equal(manifest.regressionTests,3);
  assert.equal(manifest.reviewedFiles,5);
  assert.equal(manifest.databaseMigrations,0);
  assert.equal(manifest.unreviewedRuntimeFiles,0);
  assert.equal(OVERLAY_FILES.filter(f=>f.kind==="runtime").length,2);
  assert.equal(OVERLAY_FILES.filter(f=>f.kind==="test").length,3);
  assert.equal(new Set(OVERLAY_FILES.map(f=>f.path)).size,5);
});
test("T16 preflight denies drift, accidental premature upload, routes, missing T15 and non-100% traffic",()=>{
  const ok=verifyUlcT16ProviderState(fixture());
  assert.equal(ok.previousVersion,ids[3]);
  assert.equal(ok.targetVersion,null);
  for(const mutate of [
    x=>x.workerResponse.result.name="wrong",
    x=>x.workerResponse.result.subdomain.enabled=false,
    x=>x.workerResponse.result.subdomain.previews_enabled=true,
    x=>x.workerResponse.result.references.domains.push("example.test"),
    x=>x.scriptsResponse.result[0].routes.push("example.test/*"),
    x=>x.versionsResponse.result.splice(0,1),
    x=>x.versionsResponse.result.splice(1,1),
    x=>x.versionsResponse.result.splice(2,1),
    x=>x.versionsResponse.result.splice(3,1),
    x=>x.versionsResponse.result.splice(4,1),
    x=>x.versionsResponse.result[4].annotations["workers/tag"]="untrusted",
    x=>x.versionsResponse.result.push(entry(ids[4],sha)),
    x=>x.deploymentsResponse.result.deployments[0].versions[0].version_id=ids[1],
    x=>x.deploymentsResponse.result.deployments[0].versions[0].percentage=50,
    x=>x.expectedBaseVersion=ids[2],
    x=>x.authHmac="c".repeat(64),
    x=>x.originHmac="invalid",
  ]) {
    const x=structuredClone(fixture());mutate(x);
    assert.throws(()=>verifyUlcT16ProviderState(x));
  }
});
test("T16 upload and resume never deploy or accept a duplicate candidate",()=>{
  for(const phase of ["uploaded","resume"]) {
    const ok=verifyUlcT16ProviderState(fixture(phase));
    assert.equal(ok.previousVersion,ids[3]);
    assert.equal(ok.targetVersion,ids[4]);
    for(const mutate of [
      x=>x.deploymentsResponse.result.deployments[0].versions[0].version_id=ids[4],
      x=>x.versionsResponse.result.pop(),
      x=>x.versionsResponse.result.push(entry("66666666-6666-4666-8666-666666666666",sha)),
      x=>x.versionsResponse.result[5].annotations["workers/message"]=msg("9".repeat(40)),
    ]) {
      const x=structuredClone(fixture(phase));mutate(x);
      assert.throws(()=>verifyUlcT16ProviderState(x));
    }
  }
});
test("T16 post-deploy requires ONLY the reviewed new Worker version at 100%",()=>{
  assert.equal(verifyUlcT16ProviderState(fixture("deployed")).targetVersion,ids[4]);
  for(const mutate of [
    x=>x.deploymentsResponse.result.deployments[0].versions[0].version_id=ids[3],
    x=>x.deploymentsResponse.result.deployments[0].versions[0].percentage=99,
    x=>x.workerResponse.result.references.domains.push("unexpected.test"),
    x=>x.versionsResponse.result[5].annotations["workers/message"]="wrong",
  ]) {
    const x=structuredClone(fixture("deployed"));mutate(x);
    assert.throws(()=>verifyUlcT16ProviderState(x));
  }
});
