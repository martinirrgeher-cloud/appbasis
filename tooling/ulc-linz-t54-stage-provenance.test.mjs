import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeT54StageEvidence,readLatestT54StageEvidence,
  assertNoPriorT54StageEvidence,
  T54_STAGE_EVIDENCE_ENVIRONMENT,T54_STAGE_WORKFLOW,
  T54_STAGE_STATUS,T54_STAGE_REVISION,
} from "./ulc-linz-t54-stage-provenance.mjs";

const sha="a".repeat(40);
const currentMain="b".repeat(40);
const baseline="c".repeat(40);
const version="11111111-1111-4111-8111-111111111111";
const stageBefore="22222222-2222-4222-8222-222222222222";
const prod="33333333-3333-4333-8333-333333333333";
const payload={
  schemaTables:70,trainingPlansSchemaVersion:3,runSha:sha,runId:48180000000,
  baseSha:baseline,baseDeploymentId:7800000000,t52StageEvidenceId:8390005163,
  previousStageVersion:stageBefore,previousStageBuildSha:"d".repeat(40),
  productionVersion:prod,stageVersion:version,stageBuildSha:sha,
  candidateRevision:T54_STAGE_REVISION,candidateDigest:"e".repeat(64),
};
const deployment={
  id:8410000000,environment:T54_STAGE_EVIDENCE_ENVIRONMENT,sha,
  creator:{login:"github-actions[bot]"},payload,
};
const status={
  state:"success",creator:{login:"github-actions[bot]"},
  description:T54_STAGE_STATUS,
  environment_url:"https://appbasis-ulc-linz.martin-irrgeher.workers.dev",
};
function response(value){return {ok:true,status:200,async json(){return value;}};}
const steps=[
  "Require explicit T54 Stage-only operator run, main and first attempt",
  "T54 Stage-only source integrity and signed T52 provenance tests OFFLINE",
  "T54 Stage-only signed T52-live and Stage DELETE privilege preflight READ ONLY",
  "T54 full-worker build, module regression tests and Wrangler DRY-RUN OFFLINE",
  "T54 deploy to TESTVERSION ONLY; verify live feature and unchanged Production",
];
function fakeRequest({noReceipt=false,statusPatch={},payloadPatch={},runPatch={},jobPatch={},stepPatch={},compareStatus="ahead"}={}){
  const calls=[];
  const request=async(url,args)=>{
    const u=new URL(url),p=u.pathname;
    calls.push({url,method:args.method});
    if(!/^https:\/\/api\.github\.com\/repos\/martinirrgeher-cloud\/appbasis\//.test(url))
      throw Error("untrusted request URL "+url);
    if(args.method!=="GET")throw Error("READ operation attempted write");
    if(p.endsWith("/deployments"))return response(noReceipt?[]:[{
      ...deployment,payload:{...payload,...payloadPatch},
    }]);
    if(p.includes("/deployments/8410000000/statuses"))return response([{
      ...status,...statusPatch,
    }]);
    if(p.includes("/actions/runs/48180000000/jobs"))return response({
      total_count:1,jobs:[{
        run_id:48180000000,name:"t54-testversion-only",
        status:"completed",conclusion:"success",...jobPatch,
        steps:steps.map(name=>({name,status:"completed",conclusion:"success"}))
          .map(x=>x.name===stepPatch.name?{...x,...stepPatch}:x),
      }],
    });
    if(p.includes("/actions/runs/48180000000"))return response({
      id:48180000000,head_sha:sha,event:"workflow_dispatch",
      head_branch:"main",run_attempt:1,path:T54_STAGE_WORKFLOW,
      status:"completed",conclusion:"success",...runPatch,
    });
    if(p.includes("/compare/"))return response({status:compareStatus});
    throw Error("unexpected GitHub read "+p);
  };
  return {request,calls};
}
test("T54 signed receipt carries exact T52 ancestor and no combined ledger mutation",()=>{
 const record=normalizeT54StageEvidence(deployment,status);
 assert.deepEqual(record,{
  evidenceId:8410000000,runId:payload.runId,sha,
  baseSha:baseline,baseDeploymentId:payload.baseDeploymentId,
  t52StageEvidenceId:8390005163,
  previousStageVersion:stageBefore,
  previousStageBuildSha:payload.previousStageBuildSha,
  productionVersion:prod,
  stageVersion:version,stageBuildSha:sha,
  candidateRevision:T54_STAGE_REVISION,candidateDigest:payload.candidateDigest,
 });
 for(const invalid of [
  {...status,state:"failure"},
  {...status,description:"A deployment succeeded"},
  {...status,environment_url:"https://example.com"},
  {...status,creator:{login:"unknown"}},
 ])assert.throws(()=>normalizeT54StageEvidence(deployment,invalid),
   /T54 STAGE EVIDENCE STOP/);
 for(const invalid of [
  {...deployment,environment:"production"},
  {...deployment,creator:{login:"unknown"}},
  {...deployment,payload:{...payload,runSha:currentMain}},
  {...deployment,payload:{...payload,t52StageEvidenceId:0}},
  {...deployment,payload:{...payload,productionVersion:stageBefore}},
  {...deployment,payload:{...payload,stageVersion:stageBefore}},
  {...deployment,payload:{...payload,stageBuildSha:currentMain}},
  {...deployment,payload:{...payload,candidateRevision:"ulc-t52"}},
 ])assert.throws(()=>normalizeT54StageEvidence(invalid,status),
   /T54 STAGE EVIDENCE STOP/);
});
test("T54 one-shot barrier returns true only for absent signed receipt",async()=>{
 const x=fakeRequest({noReceipt:true});
 assert.equal(await readLatestT54StageEvidence({
  repo:"martinirrgeher-cloud/appbasis",sha:currentMain,token:"test",request:x.request,
 }),null);
 assert.equal(await assertNoPriorT54StageEvidence({
  repo:"martinirrgeher-cloud/appbasis",sha:currentMain,token:"test",request:x.request,
 }),true);
 const y=fakeRequest();
 const receipt=await readLatestT54StageEvidence({
  repo:"martinirrgeher-cloud/appbasis",sha:currentMain,token:"test",request:y.request,
 });
 assert.equal(receipt.evidenceId,8410000000);
 assert.equal(receipt.t52StageEvidenceId,8390005163);
 assert.equal(y.calls.every(x=>x.method==="GET"),true);
 await assert.rejects(()=>assertNoPriorT54StageEvidence({
  repo:"martinirrgeher-cloud/appbasis",sha:currentMain,token:"test",request:y.request,
 }),/T54 Stage was previously released/);
});
test("T54 receipt rejects replay attempts, altered runs, jobs, steps and divergent ancestry",async()=>{
 const variants=[
  {runPatch:{run_attempt:2}},
  {runPatch:{event:"push"}},
  {runPatch:{head_branch:"release"}},
  {runPatch:{head_sha:"1".repeat(40)}},
  {runPatch:{path:".github/workflows/ulc-linz-t52-stage-only-release.yml"}},
  {jobPatch:{name:"production-release"}},
  {jobPatch:{conclusion:"failure"}},
  {stepPatch:{name:steps[3],conclusion:"failure"}},
  {compareStatus:"diverged"},
 ];
 for(const opts of variants){
  const ctx=fakeRequest(opts);
  await assert.rejects(()=>readLatestT54StageEvidence({
   repo:"martinirrgeher-cloud/appbasis",sha:currentMain,token:"test",request:ctx.request,
  }),/T54 STAGE EVIDENCE STOP/,
    JSON.stringify(opts));
 }
});
test("only explicit T54 evidence Environment is queried, and no production writes",async()=>{
 const ctx=fakeRequest();
 await readLatestT54StageEvidence({
  repo:"martinirrgeher-cloud/appbasis",sha:currentMain,token:"test",request:ctx.request,
 });
 assert.equal(ctx.calls.some(x=>x.url.includes("ulc-linz-t52-stage-only-evidence")),false);
 assert.equal(ctx.calls.some(x=>x.url.includes("ulc-linz-production")),false);
 assert.equal(ctx.calls.some(x=>x.url.includes("ulc-linz-t54-stage-only-evidence")),true);
 assert.equal(ctx.calls.some(x=>x.method!=="GET"),false);
});
