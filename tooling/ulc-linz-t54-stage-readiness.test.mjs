import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {checkInventory,stop} from "./ulc-linz-t54-stage-readiness.mjs";

const sha="a".repeat(40),t52sha="b".repeat(40);
const stageVersion="11111111-1111-4111-8111-111111111111";
const previousStage="22222222-2222-4222-8222-222222222222";
const productionVersion="33333333-3333-4333-8333-333333333333";
const combined={
  schemaTables:70,sha,deploymentId:17,
  stageVersion:previousStage,stageBuildSha:sha,
  productionVersion,candidateRevision:"ulc-t51",
  candidateDigest:"1".repeat(64),
};
const receipt={
  evidenceId:8390005163,baseSha:sha,baseDeploymentId:17,
  sha:t52sha,stageBuildSha:t52sha,
  stageVersion,previousStageVersion:previousStage,
  productionVersion,candidateRevision:"ulc-t52",
  candidateDigest:"2".repeat(64),
};
const snapshot={
  combined,receipt,stageVersion,stageBuildSha:t52sha,productionVersion,
  optionDeleteGrant:false,dbName:"appbasis_ulc_linz_preview",
  dbRole:"appbasis_ulc_linz_preview_application",tables:70,
  setDetailColumn:1,validSetDetailsConstraint:1,
  optionRows:20,foreignOptionRows:0,
};
test("T54 Stage readiness binds to T52 signed Stage receipt, with NO provider mutations",()=>{
 const result=checkInventory(snapshot);
 assert.deepEqual(result,{
  source:"T52-signed-stage",stageVersion,
  productionVersion,stageBuildSha:t52sha,
  optionDeleteGrant:false,requiresStageDeleteGo:true,
  liveWrites:0,productionWrites:0,
 });
 const afterGrant=checkInventory({...snapshot,optionDeleteGrant:true});
 assert.equal(afterGrant.requiresStageDeleteGo,false);
 assert.equal(afterGrant.liveWrites,0);
});
test("T54 Stage readiness fails closed on wrong DB, org/role, schema, auth provenance",()=>{
 const mutations=[
  {dbName:"neondb"},
  {dbRole:"ulc_linz_application"},
  {tables:69},
  {setDetailColumn:0},
  {validSetDetailsConstraint:0},
  {optionRows:0},
  {foreignOptionRows:1},
  {optionDeleteGrant:null},
  {stageVersion:previousStage},
  {stageBuildSha:sha},
  {productionVersion:stageVersion},
  {combined:{...combined,productionVersion:stageVersion}},
  {combined:{...combined,sha:t52sha}},
  {receipt:{...receipt,baseSha:t52sha}},
  {receipt:{...receipt,baseDeploymentId:18}},
  {receipt:{...receipt,productionVersion:stageVersion}},
 ];
 for(const change of mutations){
  assert.throws(()=>checkInventory({...snapshot,...change}),
   /STOP|EVIDENCE|release provenance/i,
   "must stop on "+Object.keys(change).join(","));
 }
 assert.throws(()=>stop("intentional"),/T54 READ-ONLY STOP/);
});
test("T54 Stage manual readiness workflow has absolutely no mutation paths",async()=>{
 const code=await readFile(new URL("./ulc-linz-t54-stage-readiness.mjs",import.meta.url),"utf8");
 const workflow=await readFile(new URL("../.github/workflows/ulc-linz-t54-stage-readiness.yml",import.meta.url),"utf8");
 for(const bad of [
  /wrangler\s+deploy/,/\bGRANT\s+DELETE\s+ON/i,/\bINSERT\s+INTO\b/i,
  /\bUPDATE\s+public\./i,/\bDELETE\s+FROM\b/i,/\bDROP\s+TABLE\b/i,
  /\bworkflow_dispatch\(/i,/\bmethod:\s*["']POST["']/i,
 ])assert.doesNotMatch(code,bad,"mutation found in check script");
 for(const bad of [
  /deployments:\s*write/,/contents:\s*write/,
  /- name: Deploy /,/run:.*\bwrangler\s+deploy\b/i,
  /run:.*\bpsql\b/i,
 ])assert.doesNotMatch(workflow,bad,"mutation found in readiness workflow");
 assert.match(workflow,/workflow_dispatch:/);
 assert.match(workflow,/environment: generated-preview-ulc-linz/);
 assert.match(workflow,/concurrency:/);
 assert.match(code,/SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY/);
 assert.match(code,/readLatestStageOnlyEvidence/);
 assert.match(code,/verifyGreenMainCI/);
 assert.match(code,/assembleT54VocabularyCandidate/);
 assert.match(code,/requiresSeparateStagePermissionGo===true/);
});
