/**
 * T54: single-use Stage-only signed GitHub Deployment receipt.
 * This intentionally DOES NOT advance the combined Stage+Production ledger.
 * Every T54 Stage Worker mutation needs a NEW explicit operator dispatch.
 */
import {readEffectiveStageReleaseRecord}
  from "./ulc-linz-t52-stage-provenance.mjs";

export const T54_STAGE_EVIDENCE_ENVIRONMENT="ulc-linz-t54-stage-guard-recovery-evidence";
export const T54_STAGE_WORKFLOW=".github/workflows/ulc-linz-t54-stage-guard-recovery.yml";
export const T54_STAGE_STATUS="ULC T54 Stage guard-recovery LIVE PASS (Production unchanged)";
export const T54_STAGE_REVISION="ulc-t54-option-lifecycle-unit-stage";

const APP="https://appbasis-ulc-linz.martin-irrgeher.workers.dev";
const CREATOR="github-actions[bot]";
const SHA=/^[a-f0-9]{40}$/;
const GUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const DIGEST=/^[a-f0-9]{64}$/;
function stop(msg){throw Error("ULC T54 RECOVERY EVIDENCE STOP: "+msg);}
function must(ok,msg){if(!ok)stop(msg);}

async function github(path,{repo,token,request=fetch,method="GET",body}){
  must(/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo||"")&&
    typeof token==="string"&&token.length>0,"invalid repository scope or token");
  const response=await request("https://api.github.com/repos/"+repo+path,{
    method,
    headers:{
      Authorization:"Bearer "+token,
      Accept:"application/vnd.github+json",
      "X-GitHub-Api-Version":"2022-11-28",
      ...(body?{"Content-Type":"application/json"}:{}),
    },
    ...(body?{body:JSON.stringify(body)}:{}),
    signal:AbortSignal.timeout(30000),
  });
  must(response?.ok===true,
    "GitHub "+method+" request failed "+(response?.status??"unknown")+" "+path);
  return response.json();
}

/** Strictly validate the durable receipt and corresponding success status. */
export function normalizeT54StageGuardRecoveryEvidence(deployment,status){
  const payload=typeof deployment?.payload==="string"
    ?JSON.parse(deployment.payload):deployment?.payload;
  must(deployment?.environment===T54_STAGE_EVIDENCE_ENVIRONMENT&&
    deployment?.creator?.login===CREATOR&&
    status?.state==="success"&&status?.creator?.login===CREATOR&&
    status?.description===T54_STAGE_STATUS&&
    status?.environment_url===APP&&
    SHA.test(deployment?.sha||"")&&
    payload?.schemaTables===70&&
    payload?.trainingPlansSchemaVersion===3&&
    payload?.runSha===deployment.sha&&
    Number.isSafeInteger(payload?.runId)&&payload.runId>0&&
    SHA.test(payload?.baseSha||"")&&
    (payload?.baseDeploymentId===null||
      (Number.isSafeInteger(payload?.baseDeploymentId)&&payload.baseDeploymentId>0))&&
    Number.isSafeInteger(payload?.t52StageEvidenceId)&&
      payload.t52StageEvidenceId>0&&
    GUID.test(payload?.productionVersion||"")&&
    payload.productionVersion!==payload.previousStageVersion&&
    payload.productionVersion!==payload.stageVersion&&
    GUID.test(payload?.previousStageVersion||"")&&
    payload.previousStageVersion!==payload.stageVersion&&
    GUID.test(payload?.stageVersion||"")&&
    SHA.test(payload?.previousStageBuildSha||"")&&
    payload?.stageBuildSha===payload.runSha&&
    payload?.candidateRevision===T54_STAGE_REVISION&&
    DIGEST.test(payload?.candidateDigest||""),
    "untrusted or invalid T54-only Stage receipt");
  return Object.freeze({
    evidenceId:deployment.id,runId:payload.runId,sha:payload.runSha,
    baseSha:payload.baseSha,baseDeploymentId:payload.baseDeploymentId,
    t52StageEvidenceId:payload.t52StageEvidenceId,
    previousStageVersion:payload.previousStageVersion,
    previousStageBuildSha:payload.previousStageBuildSha,
    productionVersion:payload.productionVersion,
    stageVersion:payload.stageVersion,stageBuildSha:payload.stageBuildSha,
    candidateRevision:payload.candidateRevision,candidateDigest:payload.candidateDigest,
  });
}
async function assertManualRun(record,{repo,token,request=fetch,allowCurrentRunId=null}){
  const ctx={repo,token,request};
  const run=await github("/actions/runs/"+record.runId,ctx);
  const isCurrent=record.runId===allowCurrentRunId;
  must(run?.id===record.runId&&run.head_sha===record.sha&&
    run.event==="workflow_dispatch"&&run.head_branch==="main"&&
    run.run_attempt===1&&run.path===T54_STAGE_WORKFLOW&&
    (isCurrent
      ?run.status==="in_progress"&&run.conclusion===null
      :run.status==="completed"&&run.conclusion==="success"),
    "Stage receipt not from exact first-attempt manual T54 run");
  const jobs=await github("/actions/runs/"+record.runId+
    "/jobs?per_page=100&page=1",ctx);
  must(jobs?.total_count===1&&Array.isArray(jobs.jobs)&&jobs.jobs.length===1,
    "manual T54 run contains unexpected jobs");
  const job=jobs.jobs[0];
  must(job.run_id===record.runId&&job.name==="t54-stage-guard-recovery-only"&&
    (isCurrent
      ?job.status==="in_progress"&&job.conclusion===null
      :job.status==="completed"&&job.conclusion==="success"),
    "manual T54 Stage job not successful");
  const gates=[
    "Require exact Stage guard recovery operator run, main and first attempt",
    "T54 guard recovery source integrity and signed T52 provenance tests OFFLINE",
    "T54 guard recovery signed T52-live and Stage DELETE privilege preflight READ ONLY",
    "T54 guard recovery full-worker build and Wrangler DRY-RUN OFFLINE",
    "T54 guard recovery deploy TESTVERSION ONLY and verify Production",
  ];
  must(Array.isArray(job.steps)&&gates.every(name=>
    job.steps.filter(s=>s.name===name&&s.status==="completed"&&
      s.conclusion==="success").length===1),
    "T54 Stage-only gates were not all successful");
}

/** Latest T54-only receipt, if present, with exact Workflow/ancestry validation. */
export async function readLatestT54StageGuardRecoveryEvidence({
  repo,sha,token,request=fetch,allowCurrentRunId=null,
}){
  must(SHA.test(sha||""),"current main SHA invalid");
  const ctx={repo,token,request};
  const found=await github("/deployments?environment="+
    encodeURIComponent(T54_STAGE_EVIDENCE_ENVIRONMENT)+"&per_page=1&page=1",ctx);
  must(Array.isArray(found),"unexpected T54 deployment inventory");
  if(found.length===0)return null;
  const item=found[0];
  const statuses=await github("/deployments/"+item.id+"/statuses?per_page=1",ctx);
  must(Array.isArray(statuses)&&statuses.length===1,
    "T54 receipt status is missing");
  const record=normalizeT54StageGuardRecoveryEvidence(item,statuses[0]);
  await assertManualRun(record,{...ctx,allowCurrentRunId});
  const ancestry=await github("/compare/"+record.sha+"..."+sha,ctx);
  must(["ahead","identical"].includes(ancestry?.status),
    "T54 Stage receipt is not an ancestor of current main");
  return record;
}

/** One-shot replay barrier checked before EVERY potential Worker change. */
export async function assertNoPriorT54StageGuardRecoveryEvidence({
  repo,sha,token,request=fetch,
}){
  const existing=await readLatestT54StageGuardRecoveryEvidence({repo,sha,token,request});
  must(existing===null,"T54 Stage was previously released; no replay/rollback");
  return true;
}

/**
 * Called ONLY after a successful Stage deployment and readback. The signed
 * receipt links the T54 version to the exact earlier T52 signed Stage receipt.
 * There are no changes to Production Worker or combined Production ledger.
 */
export async function recordT54StageGuardRecoveryEvidence({
  repo,sha,runId,token,previous,stageVersion,candidateDigest,
  request=fetch,
}){
  must(SHA.test(sha||"")&&Number.isSafeInteger(runId)&&runId>0&&
    GUID.test(stageVersion||"")&&DIGEST.test(candidateDigest||"")&&
    previous?.schemaTables===70&&
    previous?.candidateRevision==="ulc-t52-individual-sets-stage-20261208"&&
    Number.isSafeInteger(previous?.stageEvidenceId)&&previous.stageEvidenceId>0&&
    SHA.test(previous?.stageBuildSha||"")&&
    GUID.test(previous?.stageVersion||"")&&
    GUID.test(previous?.productionVersion||"")&&
    previous.stageVersion!==stageVersion,
    "T54 evidence request not derived from signed live T52 Stage");
  const ctx={repo,sha,token,request};
  const current=await readEffectiveStageReleaseRecord(ctx);
  must(current.stageEvidenceId===previous.stageEvidenceId&&
    current.stageVersion===previous.stageVersion&&
    current.stageBuildSha===previous.stageBuildSha&&
    current.productionVersion===previous.productionVersion&&
    current.deploymentId===previous.deploymentId&&
    current.sha===previous.sha,
    "signed T52 Stage or Production baseline advanced during T54 release");
  await assertNoPriorT54StageGuardRecoveryEvidence(ctx);
  // A record job is still in progress at this point. It MUST have completed
  // the exact protected Stage deploy step before any evidence write.
  await assertManualRun({runId,sha},{...ctx,allowCurrentRunId:runId});
  const payload={
    schemaTables:70,trainingPlansSchemaVersion:3,runSha:sha,runId,
    baseSha:previous.sha,baseDeploymentId:previous.deploymentId,
    t52StageEvidenceId:previous.stageEvidenceId,
    previousStageVersion:previous.stageVersion,
    previousStageBuildSha:previous.stageBuildSha,
    productionVersion:previous.productionVersion,
    stageVersion,stageBuildSha:sha,
    candidateRevision:T54_STAGE_REVISION,candidateDigest,
  };
  const saved=await github("/deployments",{
    ...ctx,method:"POST",body:{
      ref:sha,auto_merge:false,required_contexts:[],
      environment:T54_STAGE_EVIDENCE_ENVIRONMENT,
      description:"ULC T54 Stage guard recovery signed runtime evidence",
      transient_environment:false,production_environment:false,payload,
    },
  });
  must(Number.isSafeInteger(saved?.id)&&saved.id>0&&
    saved.sha===sha&&saved.environment===T54_STAGE_EVIDENCE_ENVIRONMENT,
    "GitHub T54 Stage-only evidence creation failed");
  await github("/deployments/"+saved.id+"/statuses",{
    ...ctx,method:"POST",body:{
      state:"success",auto_inactive:false,
      description:T54_STAGE_STATUS,environment_url:APP,
    },
  });
  const result=await readLatestT54StageGuardRecoveryEvidence({
    ...ctx,sha,allowCurrentRunId:runId,
  });
  must(result?.evidenceId===saved.id&&
    result.stageVersion===stageVersion&&
    result.t52StageEvidenceId===previous.stageEvidenceId,
    "T54 Stage-only evidence readback mismatch");
  return result;
}
