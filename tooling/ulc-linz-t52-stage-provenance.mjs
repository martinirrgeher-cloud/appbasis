/**
 * Independent signed T52 Stage-only receipt in GitHub Deployments.
 * NEVER creates or modifies a combined Stage+Production success record.
 * Sources are checked against the exact first-attempt manual workflow run.
 */
import {readLastSuccessfulRelease} from "./ulc-linz-release-provenance.mjs";

export const STAGE_ONLY_ENVIRONMENT="ulc-linz-t52-stage-only-evidence";
export const STAGE_ONLY_WORKFLOW=".github/workflows/ulc-linz-t52-stage-only-release.yml";
export const STAGE_ONLY_STATUS="ULC T52 Stage-only LIVE PASS (Production unchanged)";
const URL="https://appbasis-ulc-linz.martin-irrgeher.workers.dev";
const ACTOR="github-actions[bot]";
const SHA=/^[a-f0-9]{40}$/;
const VERSION=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const DIGEST=/^[a-f0-9]{64}$/;
function stop(why){throw Error("T52 STAGE EVIDENCE STOP: "+why);}
function must(ok,why){if(!ok)stop(why);}
async function api(path,{repo,token,request=fetch,method="GET",body}){
  must(/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo||"")&&
    typeof token==="string"&&token.length>0,"invalid GitHub API scope");
  const resp=await request("https://api.github.com/repos/"+repo+path,{
    method,headers:{Authorization:"Bearer "+token,
      Accept:"application/vnd.github+json",
      "X-GitHub-Api-Version":"2022-11-28",
      ...(body?{"Content-Type":"application/json"}:{})},
    ...(body?{body:JSON.stringify(body)}:{}),
    signal:AbortSignal.timeout(30000),
  });
  must(resp?.ok===true,"GitHub "+method+" evidence request failed "+resp?.status);
  return resp.json();
}
export function normalizeStageOnlyEvidence(deployment,status){
  const v=typeof deployment?.payload==="string"
    ?JSON.parse(deployment.payload):deployment?.payload;
  must(deployment?.environment===STAGE_ONLY_ENVIRONMENT&&
    deployment.creator?.login===ACTOR&&
    status?.state==="success"&&status?.creator?.login===ACTOR&&
    status?.description===STAGE_ONLY_STATUS&&
    status?.environment_url===URL&&
    SHA.test(deployment.sha||"")&&
    v?.schemaTables===70&&v?.trainingPlansSchemaVersion===3&&
    v?.runSha===deployment.sha&&
    Number.isSafeInteger(v?.runId)&&v.runId>0&&
    SHA.test(v?.baseSha||"")&&
    (v.baseDeploymentId===null||Number.isSafeInteger(v.baseDeploymentId))&&
    VERSION.test(v?.productionVersion||"")&&
    (v.previousStageVersion===null||VERSION.test(v.previousStageVersion||""))&&
    VERSION.test(v?.stageVersion||"")&&
    v.stageVersion!==v.previousStageVersion&&
    v.stageBuildSha===v.runSha&&
    typeof v.candidateRevision==="string"&&
    /^[\w.-]{5,128}$/.test(v.candidateRevision)&&
    DIGEST.test(v.candidateDigest||""),
    "untrusted or invalid Stage-only receipt");
  return Object.freeze({
    evidenceId:deployment.id,runId:v.runId,sha:v.runSha,
    baseSha:v.baseSha,baseDeploymentId:v.baseDeploymentId,
    productionVersion:v.productionVersion,
    previousStageVersion:v.previousStageVersion,
    stageVersion:v.stageVersion,stageBuildSha:v.stageBuildSha,
    candidateRevision:v.candidateRevision,candidateDigest:v.candidateDigest,
  });
}
async function verifyStageRun(record,{repo,token,request,allowCurrentRunId=null}){
  const ctx={repo,token,request};
  const run=await api("/actions/runs/"+record.runId,ctx);
  must(run?.id===record.runId&&run.head_sha===record.sha&&
    run.event==="workflow_dispatch"&&run.head_branch==="main"&&
    run.run_attempt===1&&run.path===STAGE_ONLY_WORKFLOW&&
    (record.runId===allowCurrentRunId
      ?run.status==="in_progress"&&run.conclusion===null
      :run.status==="completed"&&run.conclusion==="success"),
    "Stage receipt not from exact successful T52 manual run");
  const jobs=await api("/actions/runs/"+record.runId+
    "/jobs?per_page=100&page=1",ctx);
  must(jobs?.total_count===1&&Array.isArray(jobs.jobs)&&jobs.jobs.length===1,
    "Stage-only workflow unexpectedly contained another job");
  const job=jobs.jobs[0];
  must(job.run_id===record.runId&&job.name==="t52-testversion-only"&&
    (record.runId===allowCurrentRunId
      ?job.status==="in_progress"&&job.conclusion===null
      :job.status==="completed"&&job.conclusion==="success"),
    "Stage-only signed job not successful");
  const expected=[
    "Require explicit one-click Stage-only main run, first attempt, no optional fields",
    "READ-ONLY Stage v3 schema/role and Stage+Production versions/auth/Hyperdrive/main CI preflight",
    "Assemble reviewed T52 full Worker; module/ULC TypeScript and real Wrangler DRY-RUN",
    "Deploy reviewed T52 candidate to TESTVERSION ONLY; verify 100% Stage, auth and unchanged Production",
  ];
  must(Array.isArray(job.steps)&&expected.every(name=>
    job.steps.filter(x=>x.name===name&&x.status==="completed"&&
      x.conclusion==="success").length===1),
    "Stage-only runtime gates do not all have successful steps");
}
export async function readLatestStageOnlyEvidence({
  repo,sha,token,request=fetch,allowCurrentRunId=null,
}){
  must(SHA.test(sha||""),"current main sha invalid");
  const ctx={repo,token,request};
  const found=await api("/deployments?environment="+
    encodeURIComponent(STAGE_ONLY_ENVIRONMENT)+"&per_page=1&page=1",ctx);
  must(Array.isArray(found),"Stage-only deployment inventory invalid");
  if(found.length===0)return null;
  const item=found[0];
  const statuses=await api("/deployments/"+item.id+"/statuses?per_page=1",ctx);
  must(Array.isArray(statuses)&&statuses.length===1,
    "Stage-only evidence missing final success status");
  const record=normalizeStageOnlyEvidence(item,statuses[0]);
  await verifyStageRun(record,{...ctx,allowCurrentRunId});
  const ancestry=await api("/compare/"+record.sha+"..."+sha,ctx);
  must(["ahead","identical"].includes(ancestry?.status),
    "Stage-only evidence commit is not ancestor of current main");
  return record;
}
/** Fail closed before any Stage Worker mutation, including when a previous
 * T52 Stage-only receipt was superseded by a later combined release.
 * This one-shot workflow must never roll a newer Stage Worker back to T52.
 */
export async function assertNoPriorT52StageOnlyEvidence({
  repo,sha,token,request=fetch,
}){
  const existing=await readLatestStageOnlyEvidence({repo,sha,token,request});
  must(existing===null,
    "T52 Stage-only was already published; refusing a repeat/rollback before deployment");
  return true;
}

export function applyStageOnlyEvidence(combined,stageEvidence){
  // Keep the original combined candidate identity separate from any
  // standalone Stage override. Otherwise a legacy one-click paired workflow
  // can mistake an already-live T51 candidate for a new T52 successor,
  // roll the Stage Worker back, and fail only later in the Production job.
  const baseline={
    ...combined,
    combinedCandidateRevision:combined.candidateRevision,
    combinedCandidateDigest:combined.candidateDigest,
  };
  if(stageEvidence===null)return Object.freeze({...baseline,stageEvidenceId:null});
  must(combined.schemaTables===70&&
    stageEvidence.baseSha===combined.sha&&
    stageEvidence.baseDeploymentId===combined.deploymentId&&
    stageEvidence.productionVersion===combined.productionVersion&&
    stageEvidence.previousStageVersion===combined.stageVersion,
    "Stage-only receipt is not chained to last signed Production release");
  return Object.freeze({...baseline,
    stageVersion:stageEvidence.stageVersion,
    stageBuildSha:stageEvidence.stageBuildSha,
    candidateRevision:stageEvidence.candidateRevision,
    candidateDigest:stageEvidence.candidateDigest,
    stageEvidenceId:stageEvidence.evidenceId});
}
export function verifyCombinedCandidateAfterStageOnly(previous,revision,digest=null){
  // A full Stage+Production release can advance only when its *original*
  // combined baseline ALSO advances. The effective Stage-only revision
  // alone is insufficient proof that the combined candidate is new.
  must(previous?.stageEvidenceId===null||
    (Number.isSafeInteger(previous.stageEvidenceId)&&
      previous.stageEvidenceId>0&&
      typeof previous.combinedCandidateRevision==="string"&&
      revision!==previous.combinedCandidateRevision&&
      revision!==previous.candidateRevision&&
      (digest===null||previous.combinedCandidateDigest===null||
        (DIGEST.test(digest)&&digest!==previous.combinedCandidateDigest))),
    "combined release candidate is unchanged from the signed Production baseline or T52 Stage");
  return true;
}
export async function readEffectiveStageReleaseRecord({
  repo,sha,token,request=fetch,
}){
  const combined=await readLastSuccessfulRelease({repo,sha,token,request});
  const latest=await readLatestStageOnlyEvidence({repo,sha,token,request});
  if(latest===null)return applyStageOnlyEvidence(combined,null);
  if(latest.baseSha===combined.sha&&
     latest.baseDeploymentId===combined.deploymentId)
    return applyStageOnlyEvidence(combined,latest);
  // A later actual Stage+Production signed record supersedes older
  // standalone Stage evidence. Never pretend that Production moved at T52.
  const ctx={repo,token,request};
  const newer=await api("/compare/"+latest.sha+"..."+combined.sha,ctx);
  must(["ahead","identical"].includes(newer?.status),
    "diverging standalone Stage evidence cannot be silently ignored");
  return applyStageOnlyEvidence(combined,null);
}
export async function recordT52StageOnlyEvidence({
  repo,sha,runId,token,previous,stageVersion,candidateRevision,candidateDigest,
  request=fetch,
}){
  must(SHA.test(sha||"")&&Number.isSafeInteger(runId)&&runId>0&&
    VERSION.test(stageVersion||"")&&DIGEST.test(candidateDigest||"")&&
    previous?.schemaTables===70&&
    VERSION.test(previous.productionVersion||"")&&
    previous.stageVersion!==stageVersion,
    "unreviewed Stage receipt request");
  const ctx={repo,token,request};
  const latestCombined=await readLastSuccessfulRelease({repo,sha,token,request});
  must(latestCombined.sha===previous.sha&&
    latestCombined.deploymentId===previous.deploymentId&&
    latestCombined.productionVersion===previous.productionVersion&&
    latestCombined.stageVersion===previous.stageVersion,
    "signed combined Production baseline changed");
  const existing=await readLatestStageOnlyEvidence({
    repo,sha,token,request});
  must(existing===null,"Stage-only receipt already exists; no duplicate Stage publication");
  // Before any GitHub evidence write, prove that the *same* manual Stage job
  // actually passed the deployment gate. At this point the record step is
  // running, so the overall workflow cannot have completed yet.
  const claimed={
    runId,sha,stageVersion,
  };
  await verifyStageRun(claimed,{...ctx,allowCurrentRunId:runId});
  const payload={
    schemaTables:70,trainingPlansSchemaVersion:3,runSha:sha,runId,
    baseSha:previous.sha,baseDeploymentId:previous.deploymentId,
    productionVersion:previous.productionVersion,
    previousStageVersion:previous.stageVersion,
    stageVersion,stageBuildSha:sha,
    candidateRevision,candidateDigest,
  };
  const saved=await api("/deployments",{
    ...ctx,method:"POST",body:{
      ref:sha,auto_merge:false,required_contexts:[],
      environment:STAGE_ONLY_ENVIRONMENT,
      description:"ULC T52 Stage-only signed runtime evidence",
      transient_environment:false,production_environment:false,payload,
    }});
  must(Number.isSafeInteger(saved?.id)&&saved.sha===sha&&
    saved.environment===STAGE_ONLY_ENVIRONMENT,
    "Stage-only deployment evidence creation failed");
  await api("/deployments/"+saved.id+"/statuses",{
    ...ctx,method:"POST",body:{
      state:"success",auto_inactive:false,
      description:STAGE_ONLY_STATUS,environment_url:URL,
    }});
  const result=await readLatestStageOnlyEvidence({
    repo,sha,token,request,allowCurrentRunId:runId});
  must(result?.evidenceId===saved.id&&result.stageVersion===stageVersion,
    "Stage-only receipt readback mismatch");
  return result;
}
