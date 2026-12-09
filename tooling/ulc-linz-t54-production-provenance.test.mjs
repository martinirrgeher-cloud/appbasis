import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeT54ProductionEvidence,verifyT54ProductionEvidenceRun,
  T54_PRODUCTION_EVIDENCE_ENVIRONMENT,T54_PRODUCTION_EVIDENCE_STATUS,
  T54_PRODUCTION_EVIDENCE_WORKFLOW,
} from "./ulc-linz-t54-production-provenance.mjs";
const sha="a".repeat(40),stageBuild="b".repeat(40),baseSha="c".repeat(40);
const prev="004603d4-ffaa-4a4f-a9df-39a0224451dd";
const bridge="10000000-0000-4000-8000-000000000001";
const final="10000000-0000-4000-8000-000000000002";
const stage="41b42d0c-7e95-48f8-90ea-bbf99492004e";
const payload={
  schemaTables:70,trainingPlansSchemaVersion:3,runSha:sha,
  runId:98765432101,stageVersion:stage,stageBuildSha:stageBuild,
  baseSha,baseDeploymentId:876543210,stageEvidenceId:123456,
  previousProductionVersion:prev,productionVersion:final,
  bridgeVersion:bridge,backupRunId:48354444402,
  candidateRevision:"ulc-t54-prod-two-phase-bridge-final-v1",
  candidateDigest:"d".repeat(64),releaseDigest:"e".repeat(64),
  optionDeleteAllowed:true,optionTruncateAllowed:false,stageUnchanged:true,
};
const deployment={id:12345,sha,created_at:"2026-12-09T22:30:00Z",
  creator:{login:"github-actions[bot]"},
  environment:T54_PRODUCTION_EVIDENCE_ENVIRONMENT,payload};
const status={creator:{login:"github-actions[bot]"},
  state:"success",description:T54_PRODUCTION_EVIDENCE_STATUS,
  environment_url:"https://appbasis-ulc-linz-production.martin-irrgeher.workers.dev"};
const required=[
  "Require independent explicit first attempt on exact main and approved input",
  "Independent source contracts and all T52/T54 regressions, no provider write",
  "FULL READ ONLY signed Stage T54, Production T51/v2, Origin, Backup and Auth preflight",
  "Independently reconstruct, typecheck, test and dry-run BOTH protected Workers",
  "Upload BOTH approved Workers without moving traffic; verify unchanged bindings",
  "Expand ONLY pinned T52 v3 nullable column and CHECK in protected Neon Production transaction",
  "Deploy backward-compatible T51 Bridge LIVE 100 percent; Stage untouched",
  "Grant ONLY option DELETE after Bridge 100 percent and protected API smoke",
  "Deploy final full T52/T54 Worker LIVE 100 percent and verify schema/auth/privacy",
];
const run={id:payload.runId,head_sha:sha,event:"workflow_dispatch",
  head_branch:"main",run_attempt:1,path:T54_PRODUCTION_EVIDENCE_WORKFLOW,
  status:"completed",conclusion:"success"};
const jobs=[
  {name:"t54-cutover-source-only",run_id:payload.runId,
    status:"completed",conclusion:"skipped"},
  {name:"t54-production-cutover",run_id:payload.runId,
    status:"completed",conclusion:"success",
    steps:required.map(name=>({name,status:"completed",conclusion:"success"}))},
];
test("T54 Prod-only receipt preserves the REAL Stage build SHA and live versions",()=>{
  const record=normalizeT54ProductionEvidence(deployment,status);
  assert.equal(record.stageBuildSha,stageBuild);
  assert.equal(record.stageVersion,stage);
  assert.equal(record.baseSha,baseSha);
  assert.equal(record.previousProductionVersion,prev);
  assert.equal(record.productionVersion,final);
  assert.equal(record.source,"t54-production-deployment");
});
test("Receipt forbids an unsigned author, unverified status, wrong base, rollback or missing grant",()=>{
  for(const [a,b] of [
    [{...deployment,creator:{login:"someone"}},status],
    [deployment,{...status,description:"worker-only release"}],
    [{...deployment,payload:{...payload,stageUnchanged:false}},status],
    [{...deployment,payload:{...payload,optionDeleteAllowed:false}},status],
    [{...deployment,payload:{...payload,optionTruncateAllowed:true}},status],
    [{...deployment,payload:{...payload,baseSha:"invalid"}},status],
    [{...deployment,payload:{...payload,bridgeVersion:prev}},status],
    [{...deployment,payload:{...payload,stageBuildSha:"invalid"}},status],
    [{...deployment,payload:{...payload,candidateRevision:"T51"}},status],
  ])assert.throws(()=>normalizeT54ProductionEvidence(a,b),
    /PRODUCTION EVIDENCE STOP/);
});
test("Signed run MUST have skipped source-only job and every successful cutover barrier",()=>{
  const record=normalizeT54ProductionEvidence(deployment,status);
  assert.equal(verifyT54ProductionEvidenceRun(record,run,jobs),true);
  assert.throws(()=>verifyT54ProductionEvidenceRun(record,run,[jobs[1]]),
    /PRODUCTION EVIDENCE STOP/);
  assert.throws(()=>verifyT54ProductionEvidenceRun(record,run,
    [{...jobs[0],conclusion:"success"},jobs[1]]),/PRODUCTION EVIDENCE STOP/);
  assert.throws(()=>verifyT54ProductionEvidenceRun(record,run,
    [jobs[0],{...jobs[1],steps:jobs[1].steps.slice(0,-1)}]),
    /PRODUCTION EVIDENCE STOP/);
  assert.throws(()=>verifyT54ProductionEvidenceRun(record,run,
    [jobs[0],{...jobs[1],steps:jobs[1].steps.map(x=>
      x.name.startsWith("Grant ONLY")?{...x,conclusion:"failure"}:x)}]),
    /PRODUCTION EVIDENCE STOP/);
  assert.throws(()=>verifyT54ProductionEvidenceRun(record,
    {...run,run_attempt:2},jobs),/PRODUCTION EVIDENCE STOP/);
  assert.throws(()=>verifyT54ProductionEvidenceRun(record,
    {...run,path:".github/workflows/ulc-linz-worker-release.yml"},jobs),
    /PRODUCTION EVIDENCE STOP/);
  const inProgress={...run,status:"in_progress",conclusion:null};
  const activeJobs=[jobs[0],{...jobs[1],status:"in_progress",conclusion:null}];
  assert.equal(verifyT54ProductionEvidenceRun(record,inProgress,activeJobs,
    {allowCurrentRunId:payload.runId}),true);
  assert.throws(()=>verifyT54ProductionEvidenceRun(record,inProgress,activeJobs),
    /PRODUCTION EVIDENCE STOP/);
});
