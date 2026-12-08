import test from "node:test";
import assert from "node:assert/strict";
import {applyStageOnlyEvidence,normalizeStageOnlyEvidence,STAGE_ONLY_ENVIRONMENT,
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
 assert.deepEqual(applyStageOnlyEvidence(previous,null),{...previous,stageEvidenceId:null});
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
