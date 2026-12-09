import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeT54StageGuardRecoveryEvidence,readLatestT54StageGuardRecoveryEvidence,
  assertNoPriorT54StageGuardRecoveryEvidence,recordT54StageGuardRecoveryEvidence,
  T54_STAGE_EVIDENCE_ENVIRONMENT,T54_STAGE_WORKFLOW,
  T54_STAGE_STATUS,T54_STAGE_REVISION,
} from "./ulc-linz-t54-stage-guard-recovery-provenance.mjs";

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
  "Require exact Stage guard recovery operator run, main and first attempt",
  "T54 guard recovery source integrity and signed T52 provenance tests OFFLINE",
  "T54 guard recovery signed T52-live and Stage DELETE privilege preflight READ ONLY",
  "T54 guard recovery full-worker build and Wrangler DRY-RUN OFFLINE",
  "T54 guard recovery deploy TESTVERSION ONLY and verify Production",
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
        run_id:48180000000,name:"t54-stage-guard-recovery-only",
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
 const record=normalizeT54StageGuardRecoveryEvidence(deployment,status);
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
 ])assert.throws(()=>normalizeT54StageGuardRecoveryEvidence(deployment,invalid),
   /T54 RECOVERY EVIDENCE STOP/);
 for(const invalid of [
  {...deployment,environment:"production"},
  {...deployment,creator:{login:"unknown"}},
  {...deployment,payload:{...payload,runSha:currentMain}},
  {...deployment,payload:{...payload,t52StageEvidenceId:0}},
  {...deployment,payload:{...payload,productionVersion:stageBefore}},
  {...deployment,payload:{...payload,stageVersion:stageBefore}},
  {...deployment,payload:{...payload,stageBuildSha:currentMain}},
  {...deployment,payload:{...payload,candidateRevision:"ulc-t52"}},
 ])assert.throws(()=>normalizeT54StageGuardRecoveryEvidence(invalid,status),
   /T54 RECOVERY EVIDENCE STOP/);
});
test("T54 one-shot barrier returns true only for absent signed receipt",async()=>{
 const x=fakeRequest({noReceipt:true});
 assert.equal(await readLatestT54StageGuardRecoveryEvidence({
  repo:"martinirrgeher-cloud/appbasis",sha:currentMain,token:"test",request:x.request,
 }),null);
 assert.equal(await assertNoPriorT54StageGuardRecoveryEvidence({
  repo:"martinirrgeher-cloud/appbasis",sha:currentMain,token:"test",request:x.request,
 }),true);
 const y=fakeRequest();
 const receipt=await readLatestT54StageGuardRecoveryEvidence({
  repo:"martinirrgeher-cloud/appbasis",sha:currentMain,token:"test",request:y.request,
 });
 assert.equal(receipt.evidenceId,8410000000);
 assert.equal(receipt.t52StageEvidenceId,8390005163);
 assert.equal(y.calls.every(x=>x.method==="GET"),true);
 await assert.rejects(()=>assertNoPriorT54StageGuardRecoveryEvidence({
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
  await assert.rejects(()=>readLatestT54StageGuardRecoveryEvidence({
   repo:"martinirrgeher-cloud/appbasis",sha:currentMain,token:"test",request:ctx.request,
  }),/T54 RECOVERY EVIDENCE STOP/,
    JSON.stringify(opts));
 }
});
test("only explicit T54 evidence Environment is queried, and no production writes",async()=>{
 const ctx=fakeRequest();
 await readLatestT54StageGuardRecoveryEvidence({
  repo:"martinirrgeher-cloud/appbasis",sha:currentMain,token:"test",request:ctx.request,
 });
 assert.equal(ctx.calls.some(x=>x.url.includes("ulc-linz-t52-stage-only-evidence")),false);
 assert.equal(ctx.calls.some(x=>x.url.includes("ulc-linz-production")),false);
 assert.equal(ctx.calls.some(x=>x.url.includes("ulc-linz-t54-stage-guard-recovery-evidence")),true);
 assert.equal(ctx.calls.some(x=>x.method!=="GET"),false);
});


test("T54 end-to-end SIGNED WRITE RECEIPT follows proven T52 Stage run and binds exact main SHA",async()=>{
 const {BOOTSTRAP}=await import("./ulc-linz-release-provenance.mjs");
 const {readEffectiveStageReleaseRecord}=await import("./ulc-linz-t52-stage-provenance.mjs");
 const t52Run=48150062829, t52Sha="b".repeat(40);
 const baselineStage="44444444-4444-4444-8444-444444444444";
 const t52Payload={
  schemaTables:70,trainingPlansSchemaVersion:3,runSha:t52Sha,runId:t52Run,
  baseSha:BOOTSTRAP.sha,baseDeploymentId:null,
  productionVersion:BOOTSTRAP.productionVersion,
  previousStageVersion:null,stageVersion:stageBefore,
  stageBuildSha:t52Sha,
  candidateRevision:"ulc-t52-individual-sets-stage-20261208",
  candidateDigest:"d".repeat(64),
 };
 const t52Deployment={
  id:8390005163,environment:"ulc-linz-t52-stage-only-evidence",
  sha:t52Sha,creator:{login:"github-actions[bot]"},payload:t52Payload,
 };
 const t52Status={
  state:"success",creator:{login:"github-actions[bot]"},
  description:"ULC T52 Stage-only LIVE PASS (Production unchanged)",
  environment_url:"https://appbasis-ulc-linz.martin-irrgeher.workers.dev",
 };
 const t52Steps=[
  "Require explicit one-click Stage-only main run, first attempt, no optional fields",
  "READ-ONLY Stage v3 schema/role and Stage+Production versions/auth/Hyperdrive/main CI preflight",
  "Assemble reviewed T52 full Worker; module/ULC TypeScript and real Wrangler DRY-RUN",
  "Deploy reviewed T52 candidate to TESTVERSION ONLY; verify 100% Stage, auth and unchanged Production",
 ];
 const t54run={
  id:payload.runId,head_sha:sha,event:"workflow_dispatch",head_branch:"main",
  run_attempt:1,path:T54_STAGE_WORKFLOW,status:"in_progress",conclusion:null,
 };
 function fixture({failedStageStep=false,postFails=false,statusFails=false}={}){
  const calls=[];
  let saved=null,savedStatus=null;
  const request=async(url,args)=>{
   const u=new URL(url),p=u.pathname,method=args.method;
   calls.push({p:p+u.search,method});
   if(!url.startsWith("https://api.github.com/repos/martinirrgeher-cloud/appbasis/"))
    throw Error("unsafe GitHub domain");
   const q=u.searchParams.get("environment");
   if(p.endsWith("/deployments")&&method==="GET"){
    if(q==="ulc-linz-worker-release-evidence")return response([]);
    if(q==="ulc-linz-t52-stage-only-evidence")return response([t52Deployment]);
    if(q===T54_STAGE_EVIDENCE_ENVIRONMENT)return response(saved?[saved]:[]);
    throw Error("bad deployment inventory "+q);
   }
   if(p.endsWith("/deployments")&&method==="POST"){
    if(postFails)return {ok:false,status:409};
    const body=JSON.parse(args.body);
    assert.equal(body.environment,T54_STAGE_EVIDENCE_ENVIRONMENT);
    assert.equal(body.production_environment,false);
    assert.equal(body.auto_merge,false);
    assert.equal(body.ref,sha);
    saved={id:8410000000,environment:body.environment,sha:body.ref,
      creator:{login:"github-actions[bot]"},payload:body.payload};
    assert.equal(saved.payload.t52StageEvidenceId,8390005163);
    return response(saved);
   }
   if(p.endsWith("/deployments/8390005163/statuses"))
    return response([t52Status]);
   if(p.endsWith("/deployments/8410000000/statuses")){
    if(method==="POST"){
      if(statusFails)return {ok:false,status:403};
      const body=JSON.parse(args.body);
      assert.equal(body.state,"success");
      assert.equal(body.description,T54_STAGE_STATUS);
      savedStatus={...status,creator:{login:"github-actions[bot]"}};
      return response(savedStatus);
    }
    return response(savedStatus?[savedStatus]:[]);
   }
   if(p.includes("/actions/runs/"+t52Run+"/jobs"))
    return response({total_count:1,jobs:[{
      run_id:t52Run,name:"t52-testversion-only",
      status:"completed",conclusion:"success",
      steps:t52Steps.map(name=>({name,status:"completed",conclusion:"success"})),
    }]});
   if(p.endsWith("/actions/runs/"+t52Run))
    return response({id:t52Run,head_sha:t52Sha,event:"workflow_dispatch",
      head_branch:"main",run_attempt:1,
      path:".github/workflows/ulc-linz-t52-stage-only-release.yml",
      status:"completed",conclusion:"success"});
   if(p.includes("/actions/runs/"+payload.runId+"/jobs"))
    return response({total_count:1,jobs:[{
      run_id:payload.runId,name:"t54-stage-guard-recovery-only",
      status:"in_progress",conclusion:null,
      steps:steps.map(name=>({
       name,status:"completed",conclusion:
        name===steps[4]&&failedStageStep?"failure":"success",
      })),
    }]});
   if(p.endsWith("/actions/runs/"+payload.runId))
    return response(t54run);
   if(p.includes("/compare/"))return response({status:"ahead"});
   throw Error("unexpected request "+method+" "+p);
  };
  return {request,calls};
 }
 const ctx=fixture();
 const previous=await readEffectiveStageReleaseRecord({
  repo:"martinirrgeher-cloud/appbasis",sha,token:"test",request:ctx.request,
 });
 assert.equal(previous.stageEvidenceId,8390005163);
 assert.equal(previous.stageVersion,stageBefore);
 assert.equal(previous.candidateRevision,"ulc-t52-individual-sets-stage-20261208");
 assert.equal(previous.productionVersion,BOOTSTRAP.productionVersion);
 const got=await recordT54StageGuardRecoveryEvidence({
  repo:"martinirrgeher-cloud/appbasis",sha,runId:payload.runId,
  token:"test",previous,stageVersion:version,
  candidateDigest:payload.candidateDigest,request:ctx.request,
 });
 assert.equal(got.evidenceId,8410000000);
 assert.equal(got.t52StageEvidenceId,8390005163);
 assert.equal(got.stageBuildSha,sha);
 assert.deepEqual(ctx.calls.filter(x=>x.method==="POST").map(x=>x.p),[
  "/repos/martinirrgeher-cloud/appbasis/deployments",
  "/repos/martinirrgeher-cloud/appbasis/deployments/8410000000/statuses",
 ]);
 // Before any write, a successful Stage LIVE step is mandatory.
 const failure=fixture({failedStageStep:true});
 await assert.rejects(()=>recordT54StageGuardRecoveryEvidence({
  repo:"martinirrgeher-cloud/appbasis",sha,runId:payload.runId,
  token:"test",previous,stageVersion:version,
  candidateDigest:payload.candidateDigest,request:failure.request,
 }),/T54 RECOVERY EVIDENCE STOP/);
 assert.equal(failure.calls.filter(x=>x.method==="POST").length,0);
 // A failed GitHub deployment receipt MUST not be announced as successful.
 const denied=fixture({postFails:true});
 await assert.rejects(()=>recordT54StageGuardRecoveryEvidence({
  repo:"martinirrgeher-cloud/appbasis",sha,runId:payload.runId,
  token:"test",previous,stageVersion:version,
  candidateDigest:payload.candidateDigest,request:denied.request,
 }),/T54 RECOVERY EVIDENCE STOP/);
 assert.equal(denied.calls.filter(x=>x.method==="POST").length,1);
});
