import test from "node:test";
import assert from "node:assert/strict";
import {applyStageOnlyEvidence,normalizeStageOnlyEvidence,readLatestStageOnlyEvidence,assertNoPriorT52StageOnlyEvidence,verifyCombinedCandidateAfterStageOnly,STAGE_ONLY_ENVIRONMENT,
 STAGE_ONLY_STATUS,STAGE_ONLY_WORKFLOW} from "./ulc-linz-t52-stage-provenance.mjs";

const SHA="a".repeat(40),NEW_SHA="b".repeat(40),DIGEST="c".repeat(64);
const V1="11111111-1111-4111-8111-111111111111";
const V2="22222222-2222-4222-8222-222222222222";
const V3="33333333-3333-4333-8333-333333333333";
const previous={schemaTables:70,source:"github-deployment",deploymentId:123,
 sha:SHA,stageVersion:V1,stageBuildSha:SHA,productionVersion:V2,
 candidateRevision:"ulc-t51-previous",candidateDigest:"d".repeat(64)};
const stage={evidenceId:456,runId:100,sha:NEW_SHA,
 baseSha:SHA,baseDeploymentId:123,productionVersion:V2,
 previousStageVersion:V1,stageVersion:V3,stageBuildSha:NEW_SHA,
 candidateRevision:"ulc-t52-individual-sets-stage",candidateDigest:DIGEST};
test("T52 evidence preserves signed Production while upgrading ONLY expected Stage runtime",()=>{
 const effective=applyStageOnlyEvidence(previous,stage);
 assert.equal(effective.productionVersion,V2);
 assert.equal(effective.deploymentId,123);
 assert.equal(effective.stageVersion,V3);
 assert.equal(effective.stageBuildSha,NEW_SHA);
 assert.equal(effective.stageEvidenceId,456);
 assert.equal(effective.candidateRevision,stage.candidateRevision);
 assert.equal(effective.combinedCandidateRevision,previous.candidateRevision);
 assert.equal(effective.combinedCandidateDigest,previous.candidateDigest);
 assert.deepEqual(applyStageOnlyEvidence(previous,null),{
  ...previous,combinedCandidateRevision:previous.candidateRevision,
  combinedCandidateDigest:previous.candidateDigest,stageEvidenceId:null,
 });
 for(const mutation of [
  {...stage,baseSha:NEW_SHA},{...stage,baseDeploymentId:2},
  {...stage,productionVersion:V3},{...stage,previousStageVersion:V3},
 ])assert.throws(()=>applyStageOnlyEvidence(previous,mutation),/STOP/);
});
test("T52 receipt is bot-created, committed and stage-only: reject false Production claims",()=>{
 const payload={schemaTables:70,trainingPlansSchemaVersion:3,
  runSha:NEW_SHA,runId:100,baseSha:SHA,baseDeploymentId:123,
  productionVersion:V2,previousStageVersion:V1,
  stageVersion:V3,stageBuildSha:NEW_SHA,
  candidateRevision:"ulc-t52-individual-sets-stage",candidateDigest:DIGEST};
 const body={id:456,environment:STAGE_ONLY_ENVIRONMENT,sha:NEW_SHA,
  creator:{login:"github-actions[bot]"},payload};
 const status={state:"success",creator:{login:"github-actions[bot]"},
  description:STAGE_ONLY_STATUS,
  environment_url:"https://appbasis-ulc-linz.martin-irrgeher.workers.dev"};
 const valid=normalizeStageOnlyEvidence(body,status);
 assert.deepEqual(valid,stage);
 assert.equal(STAGE_ONLY_WORKFLOW,".github/workflows/ulc-linz-t52-stage-only-release.yml");
 for(const mutation of [
  {...body,environment:"ulc-linz-worker-release-evidence"},
  {...body,payload:{...payload,productionVersion:"invalid"}},
  {...body,payload:{...payload,stageVersion:V1}},
  {...body,payload:{...payload,stageBuildSha:SHA}},
  {...body,creator:{login:"intruder"}},
  {...body,payload:{...payload,candidateDigest:"missing"}},
 ])assert.throws(()=>normalizeStageOnlyEvidence(mutation,status),/STOP/);
 assert.throws(()=>normalizeStageOnlyEvidence(body,{...status,state:"in_progress"}),/STOP/);
 assert.throws(()=>normalizeStageOnlyEvidence(body,{...status,creator:{login:"intruder"}}),/STOP/);
});

test("real GitHub receipt reader verifies exact Stage-only workflow run, single job and successful deployment steps",async()=>{
 const payload={schemaTables:70,trainingPlansSchemaVersion:3,runSha:NEW_SHA,
  runId:100,baseSha:SHA,baseDeploymentId:123,
  productionVersion:V2,previousStageVersion:V1,stageVersion:V3,
  stageBuildSha:NEW_SHA,candidateRevision:stage.candidateRevision,
  candidateDigest:DIGEST};
 const body={id:456,environment:STAGE_ONLY_ENVIRONMENT,sha:NEW_SHA,
  creator:{login:"github-actions[bot]"},payload};
 const status={state:"success",creator:{login:"github-actions[bot]"},
  description:STAGE_ONLY_STATUS,
  environment_url:"https://appbasis-ulc-linz.martin-irrgeher.workers.dev"};
 const required=[
  "Require explicit one-click Stage-only main run, first attempt, no optional fields",
  "READ-ONLY Stage v3 schema/role and Stage+Production versions/auth/Hyperdrive/main CI preflight",
  "Assemble reviewed T52 full Worker; module/ULC TypeScript and real Wrangler DRY-RUN",
  "Deploy reviewed T52 candidate to TESTVERSION ONLY; verify 100% Stage, auth and unchanged Production",
 ];
 let failedStep=null;
 const api=async(url,options)=>{
  const p=new URL(url).pathname;
  let data;
  if(p.endsWith("/deployments"))data=[body];
  else if(p.endsWith("/deployments/456/statuses"))data=[status];
  else if(p.endsWith("/actions/runs/100"))data={
    id:100,head_sha:NEW_SHA,event:"workflow_dispatch",head_branch:"main",
    run_attempt:1,path:STAGE_ONLY_WORKFLOW,status:"completed",conclusion:"success"};
  else if(p.endsWith("/actions/runs/100/jobs"))data={
    total_count:1,jobs:[{name:"t52-testversion-only",run_id:100,
      status:"completed",conclusion:"success",
      steps:required.map((name,i)=>({name,status:"completed",
        conclusion:name===failedStep?"failure":"success",number:i+1}))}]};
  else if(p.includes("/compare/"))data={status:"ahead"};
  else throw Error("Unexpected fake GitHub request "+url);
  assert.equal(options.method,"GET");
  return {ok:true,status:200,json:async()=>data};
 };
 const args={repo:"martinirrgeher-cloud/appbasis",sha:"f".repeat(40),
  token:"dummy",request:api};
 assert.deepEqual(await readLatestStageOnlyEvidence(args),stage);
 // A previously successful T52 receipt is never reusable, even when a
 // newer combined Stage+Production release has since superseded its runtime.
 await assert.rejects(assertNoPriorT52StageOnlyEvidence(args),/already published/);
 const neverPublished=async(url,options)=>{
  assert.match(url,/\/deployments\?environment=/);
  assert.equal(options.method,"GET");
  return {ok:true,status:200,json:async()=>[]};
 };
 assert.equal(await assertNoPriorT52StageOnlyEvidence({
  ...args,request:neverPublished,
 }),true);
 const inaccessible=async()=>({ok:false,status:403});
 await assert.rejects(assertNoPriorT52StageOnlyEvidence({
  ...args,request:inaccessible,
 }),/STOP/);
 failedStep=required[3];
 await assert.rejects(readLatestStageOnlyEvidence(args),/STOP/);
});

test("combined Stage+Production candidate must advance over original combined ledger, not just Stage-only override",()=>{
 const effective=applyStageOnlyEvidence(previous,stage);
 const oldCandidate=previous.candidateRevision;
 const oldDigest=previous.candidateDigest;
 assert.throws(()=>verifyCombinedCandidateAfterStageOnly(effective,oldCandidate,oldDigest),/STOP/);
 assert.throws(()=>verifyCombinedCandidateAfterStageOnly(effective,oldCandidate),/STOP/);
 assert.throws(()=>verifyCombinedCandidateAfterStageOnly(effective,"next-candidate",oldDigest),/STOP/);
 assert.throws(()=>verifyCombinedCandidateAfterStageOnly(effective,stage.candidateRevision,DIGEST),/STOP/);
 assert.equal(verifyCombinedCandidateAfterStageOnly(effective,"genuine-next-candidate","e".repeat(64)),true);
 // Ordinary paired release without a standalone Stage receipt remains
 // subject to its existing verifyCandidateAdvance guard.
 assert.equal(verifyCombinedCandidateAfterStageOnly(
  applyStageOnlyEvidence(previous,null),oldCandidate,oldDigest),true);
 assert.throws(()=>verifyCombinedCandidateAfterStageOnly({
  ...effective,combinedCandidateRevision:undefined
 },"new","e".repeat(64)),/STOP/);
});
