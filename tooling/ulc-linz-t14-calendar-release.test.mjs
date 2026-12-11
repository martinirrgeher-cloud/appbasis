import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { PINNED_CALENDAR_PATCHES } from "./ulc-linz-t14-calendar-patches.mjs";
import {
  verifyUlcT14ProviderState,verifyUlcT14SourceHead,RELEASE_ID,
  CALENDAR_FILES,T13_LIVE_SOURCE_SHA,T14_REVIEWED_SOURCE_SHA,
  K03B_HISTORICAL_T14_MAIN_SHA
} from "./ulc-linz-t14-calendar-release.mjs";
const plan=JSON.parse(readFileSync(new URL("../releases/ulc-linz/bc-live/t11-documentation-20261204.json",import.meta.url),"utf8"));
const live=JSON.parse(readFileSync(new URL("../releases/ulc-linz/current-live.json",import.meta.url),"utf8"));
const auth="a".repeat(64),origin="b".repeat(64),releaseSha="f".repeat(40);
const t11Id="11111111-1111-4111-8111-111111111111";
const t13Id="22222222-2222-4222-8222-222222222222";
const t14Id="33333333-3333-4333-8333-333333333333";
const msg=s=>"AppBasis ulc-linz production runtime "+s+" auth-hmac:"+auth+" origin-hmac:"+origin;
const entry=(id,s)=>({id,annotations:{"workers/tag":"ulc-linz-production-runtime-v1","workers/message":msg(s)}});
function fixture(phase="preflight") {
 const candidate=phase!=="preflight";
 return {
  workerResponse:{success:true,result:{name:"appbasis-ulc-linz-production",
    subdomain:{enabled:true,previews_enabled:false},references:{domains:[]}}},
  scriptsResponse:{success:true,result:[{id:"appbasis-ulc-linz-production",routes:[]}]},
  versionsResponse:{success:true,result:[
    entry(live.versionId,live.annotationSha),
    entry(t11Id,"79532a782c2b5898c5f85336c7b09bf38d0b95c8"),
    entry(t13Id,T13_LIVE_SOURCE_SHA),
    ...(candidate?[entry(t14Id,releaseSha)]:[]),
  ]},
  deploymentsResponse:{success:true,result:{deployments:[{
    versions:[{version_id:phase==="deployed"?t14Id:t13Id,percentage:100}],
  }]}},
  authHmac:auth,originHmac:origin,releaseSha,phase,plan,live,
  expectedBaseVersion:t13Id,
 };
}
test("exact immutable T13 production baseline plus only three calendar runtime files and one test",()=>{
 const x=verifyUlcT14SourceHead();
 assert.equal(RELEASE_ID,"t14-calendar-production-20261205");
 assert.equal(x.sourceBase,T13_LIVE_SOURCE_SHA);
 assert.equal(x.reviewedSource,T14_REVIEWED_SOURCE_SHA);
 assert.equal(x.runtimeCount,3);
 assert.equal(x.testCount,1);
 assert.equal(CALENDAR_FILES.length,4);
 // K03b: historic protected Worker sources remain immutable even when
 // the current canonical index.ts evolves. No unreviewed blob is accepted.
 const pin=(name)=>spawnSync("git",["rev-parse",
   K03B_HISTORICAL_T14_MAIN_SHA+":apps/ulc-linz/worker/"+name],
 {encoding:"utf8"});
 const originalIndex=pin("index.ts");
 assert.equal(originalIndex.status,0);
 assert.equal(originalIndex.stdout.trim(),"5e228ac39fc8b1bc3b3dce7275a73d89de6742a4");
 const originalDb=pin("postgres.ts");
 assert.equal(originalDb.status,0);
 assert.equal(originalDb.stdout.trim(),"bc5e22aaef1305d0cbae0820aacacf70c57d46a1");

 assert.deepEqual(PINNED_CALENDAR_PATCHES.map(p=>[p.path,p.beforeHash,p.afterHash]),[
  ["apps/ulc-linz/worker/index.ts","5e228ac39fc8b1bc3b3dce7275a73d89de6742a4","d6759991b53a4aa5a9392571d91c8102d0b09724"],
  ["apps/ulc-linz/worker/postgres.ts","bc5e22aaef1305d0cbae0820aacacf70c57d46a1","7adc5da50e9f5aadd2f90ea471c7f67fc86d4c63"],
 ]);
 for(const p of PINNED_CALENDAR_PATCHES){
  assert.ok(p.replacements.length>=2);
  assert.ok(p.replacements.every(([from,to])=>from!==to&&from.length>0&&to.length>0));
 }

 assert.equal(new Set(CALENDAR_FILES.map(x=>x.path)).size,4);
 assert.deepEqual(CALENDAR_FILES.map(x=>x.kind),["runtime","runtime","runtime","test"]);
});
test("read-only preflight requires exact current T13 at 100%, original T11 lineage, unchanged ingress",()=>{
 const x=verifyUlcT14ProviderState(fixture());
 assert.equal(x.previousVersion,t13Id);
 assert.equal(x.targetVersion,null);
 assert.equal(x.requiresNoDatabaseMigration,true);
 for(const mutate of [
  s=>s.workerResponse.result.name="wrong",
  s=>s.workerResponse.result.subdomain.enabled=false,
  s=>s.workerResponse.result.subdomain.previews_enabled=true,
  s=>s.workerResponse.result.references.domains.push("example.test"),
  s=>s.scriptsResponse.result[0].routes.push("example.test/*"),
  s=>s.scriptsResponse.result.push({id:"appbasis-ulc-linz-production"}),
  s=>s.versionsResponse.result.splice(2,1),
  s=>s.versionsResponse.result[2].annotations["workers/tag"]="untrusted",
  s=>s.versionsResponse.result[2].annotations["workers/message"]=msg("a".repeat(40)),
  s=>s.versionsResponse.result[1].annotations["workers/message"]=msg("b".repeat(40)),
  s=>s.versionsResponse.result[0].annotations["workers/message"]=msg("c".repeat(40)),
  s=>s.versionsResponse.result.push(entry(t14Id,releaseSha)),
  s=>s.deploymentsResponse.result.deployments[0].versions[0].version_id=t11Id,
  s=>s.deploymentsResponse.result.deployments[0].versions[0].percentage=50,
  s=>s.deploymentsResponse.result.deployments[0].versions.push({version_id:t11Id,percentage:0}),
  s=>s.expectedBaseVersion=t11Id,
  s=>s.authHmac="c".repeat(64),
  s=>s.originHmac="bad",
 ]) {
   const s=structuredClone(fixture());mutate(s);
   assert.throws(()=>verifyUlcT14ProviderState(s));
 }
});
test("upload and resume reuse only one exact version; no unreviewed traffic movement",()=>{
 for(const phase of ["uploaded","resume"]) {
   const x=verifyUlcT14ProviderState(fixture(phase));
   assert.equal(x.previousVersion,t13Id);
   assert.equal(x.targetVersion,t14Id);
   for(const mutate of [
     s=>s.deploymentsResponse.result.deployments[0].versions[0].version_id=t14Id,
     s=>s.versionsResponse.result.pop(),
     s=>s.versionsResponse.result.push(entry("44444444-4444-4444-8444-444444444444",releaseSha)),
     s=>s.versionsResponse.result[3].annotations["workers/tag"]="wrong",
     s=>s.versionsResponse.result[3].annotations["workers/message"]=msg("9".repeat(40)),
   ]) {
     const s=structuredClone(fixture(phase));mutate(s);
     assert.throws(()=>verifyUlcT14ProviderState(s));
   }
 }
});
test("completed deployment requires exactly 100% current T14 version, intact prior chain",()=>{
 const x=verifyUlcT14ProviderState(fixture("deployed"));
 assert.equal(x.targetVersion,t14Id);
 for(const mutate of [
   s=>s.deploymentsResponse.result.deployments[0].versions[0].version_id=t13Id,
   s=>s.deploymentsResponse.result.deployments[0].versions[0].percentage=99,
   s=>s.workerResponse.result.references.domains.push("example.test"),
   s=>s.versionsResponse.result[2].annotations["workers/message"]="wrong",
 ]) {
   const s=structuredClone(fixture("deployed"));mutate(s);
   assert.throws(()=>verifyUlcT14ProviderState(s));
 }
});
