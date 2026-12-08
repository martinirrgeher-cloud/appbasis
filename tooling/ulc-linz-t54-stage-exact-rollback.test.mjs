import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {
  guardOperator,rollbackPayload,trafficVersion,bindings,verifyFailedRun,
  verifyT52Evidence,T52_VERSION,T54_BROKEN_VERSION,T54_FAILED_SHA,
} from "./ulc-linz-t54-stage-exact-rollback.mjs";
const base={
  GITHUB_REPOSITORY:"martinirrgeher-cloud/appbasis",
  GITHUB_REF:"refs/heads/main",
  GITHUB_EVENT_NAME:"workflow_dispatch",
  GITHUB_RUN_ATTEMPT:"1",
  GITHUB_SHA:"a".repeat(40),
  GITHUB_WORKFLOW_REF:
    "martinirrgeher-cloud/appbasis/.github/workflows/ulc-linz-t54-stage-exact-rollback.yml@refs/heads/main",
};
const receipt={
  schemaTables:70,stageEvidenceId:8390005163,
  stageVersion:T52_VERSION,stageBuildSha:"b".repeat(40),
  candidateRevision:"ulc-t52-individual-sets-stage-20261208",
  productionVersion:"11111111-2222-4333-8444-555555555555",
};
const successSteps=[
  ["T54 Stage-only source integrity and signed T52 provenance tests OFFLINE","success"],
  ["T54 Stage-only signed T52-live and Stage DELETE privilege preflight READ ONLY","success"],
  ["T54 full-worker build, module regression tests and Wrangler DRY-RUN OFFLINE","success"],
  ["T54 deploy to TESTVERSION ONLY; verify live feature and unchanged Production","failure"],
  ["Record separate signed T54 Stage-only success; Production release ledger untouched","skipped"],
].map(([name,conclusion])=>({name,status:"completed",conclusion}));
const failedRun={
  id:48171119307,head_sha:T54_FAILED_SHA,event:"workflow_dispatch",
  head_branch:"main",run_attempt:1,status:"completed",conclusion:"failure",
  path:".github/workflows/ulc-linz-t54-stage-only-release.yml",
};
const jobs={total_count:1,jobs:[{
  run_id:48171119307,name:"t54-testversion-only",
  status:"completed",conclusion:"failure",steps:successSteps,
}]};
test("Rollback is ONLY manually dispatchable, first attempt on exact main and repo",()=>{
 assert.equal(guardOperator(base),true);
 for(const [key,value] of [
  ["GITHUB_REPOSITORY","another/repo"],
  ["GITHUB_REF","refs/heads/feature"],
  ["GITHUB_EVENT_NAME","push"],
  ["GITHUB_RUN_ATTEMPT","2"],
  ["GITHUB_SHA","branch"],
  ["GITHUB_WORKFLOW_REF","another.yml@refs/heads/main"],
 ]){
   assert.throws(()=>guardOperator({...base,[key]:value}),
     /T54 STAGE ROLLBACK STOP/,key);
 }
});
test("Cloudflare write payload targets EXACT historic T52, never arbitrary/latest",()=>{
 assert.deepEqual(rollbackPayload(),{
  strategy:"percentage",
  versions:[{version_id:"29f54795-715b-454d-87d5-1a93a87515d9",percentage:100}],
 });
 assert.notEqual(T52_VERSION,T54_BROKEN_VERSION);
});
test("Cloudflare version traffic validator refuses split, unknown or empty",()=>{
 const valid={success:true,result:{deployments:[{
  versions:[{version_id:T54_BROKEN_VERSION,percentage:100}],
 }]}};
 assert.equal(trafficVersion(valid),T54_BROKEN_VERSION);
 for(const bad of [
  {success:false,result:valid.result},
  {success:true,result:{deployments:[]}},
  {success:true,result:{deployments:[{versions:[]}]}},
  {success:true,result:{deployments:[{versions:[{version_id:T52_VERSION,percentage:90}]}]}},
  {success:true,result:{deployments:[{versions:[
    {version_id:T52_VERSION,percentage:50},
    {version_id:T54_BROKEN_VERSION,percentage:50},
  ]}]}},
 ]){
  assert.throws(()=>trafficVersion(bad),/T54 STAGE ROLLBACK STOP/);
 }
});
test("Secret values never enter binding comparison output",()=>{
 const resp={success:true,result:{resources:{bindings:[
  {name:"HYPERDRIVE",type:"hyperdrive",id:"a"},
  {name:"BETTER_AUTH_SECRET",type:"secret_text",text:"SENSITIVE"},
  {name:"APPBASIS_BUILD_SHA",type:"plain_text",text:"a".repeat(40)},
  {name:"APPBASIS_BASE_URL",type:"plain_text",text:"example"},
 ]}}};
 const names=bindings(resp);
 assert.equal(JSON.stringify(names).includes("SENSITIVE"),false);
 assert.equal(JSON.stringify(names).includes("a".repeat(40)),false);
 assert.equal(names.length,4);
 assert.throws(()=>bindings({...resp,result:{resources:{bindings:[
  {name:"HYPERDRIVE",type:"hyperdrive"},
  {name:"HYPERDRIVE",type:"secret_text"},
 ]}}}),/T54 STAGE ROLLBACK STOP/);
});
test("Only exact signed T52 receipt and exact failed release incident pass",()=>{
 assert.equal(verifyT52Evidence(receipt),true);
 assert.equal(verifyFailedRun(failedRun,jobs),true);
 for(const invalid of [
  {...receipt,stageEvidenceId:0},
  {...receipt,stageVersion:T54_BROKEN_VERSION},
  {...receipt,productionVersion:T52_VERSION},
  {...receipt,stageBuildSha:"bad"},
 ]){
  assert.throws(()=>verifyT52Evidence(invalid),/T54 STAGE ROLLBACK STOP/);
 }
 for(const invalid of [
  {...failedRun,conclusion:"success"},
  {...failedRun,run_attempt:2},
  {...failedRun,head_sha:"a".repeat(40)},
  {...failedRun,event:"push"},
 ]){
  assert.throws(()=>verifyFailedRun(invalid,jobs),/T54 STAGE ROLLBACK STOP/);
 }
 assert.throws(()=>verifyFailedRun(failedRun,{
  ...jobs,jobs:[{...jobs.jobs[0],steps:successSteps.map(s=>
    s.name.startsWith("Record separate")?{...s,conclusion:"success"}:s)}],
 }),/T54 STAGE ROLLBACK STOP/);
});
test("Rollback source has exactly one guarded Stage-only Cloudflare mutation",async()=>{
 const source=await readFile(new URL("./ulc-linz-t54-stage-exact-rollback.mjs",import.meta.url),"utf8");
 const workflow=await readFile(new URL("../.github/workflows/ulc-linz-t54-stage-exact-rollback.yml",import.meta.url),"utf8");
 assert.equal((source.match(/method:"POST"/g)||[]).length,1);
 assert.equal((source.match(/writeStageRollback\(\)/g)||[]).length,2);
 assert.match(source,/workers\/scripts\/"\+STAGE\+"\/deployments"/);
 assert.doesNotMatch(source,/workers\/scripts\/"\+PROD\+"\/deployments",[\s\S]*method:"POST"/);
 for(const pattern of [
  /\bGRANT DELETE\b/i,/\bDELETE FROM\b/i,/\bALTER TABLE\b/i,
  /wrangler deploy/i,/wrangler rollback/i,/\bDROP TABLE\b/i,
 ])assert.doesNotMatch(source,pattern);
 assert.match(workflow,/workflow_dispatch:/);
 assert.doesNotMatch(workflow,/^\s+inputs:\s*$/m);
 assert.match(workflow,/environment: generated-preview-ulc-linz/);
 assert.match(workflow,/concurrency:/);
 assert.match(workflow,/cancel-in-progress: false/);
 assert.doesNotMatch(workflow,/APPBASIS_DATABASE_URL|ULC_LINZ_PRODUCTION_DATABASE_URL|CLOUDFLARE_API_WRITE_TOKEN/);
 assert.doesNotMatch(workflow,/environment: ulc-linz-production/);
 assert.doesNotMatch(workflow,/deployments:\s*write/);
 assert.match(workflow,/node tooling\/ulc-linz-t54-stage-exact-rollback.mjs preflight/);
 assert.match(workflow,/node tooling\/ulc-linz-t54-stage-exact-rollback.mjs apply/);
});
