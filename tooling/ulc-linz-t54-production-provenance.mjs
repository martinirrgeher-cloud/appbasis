/**
 * T54 Production-only signed immutable release record.
 * The current Stage T54 signed Worker remains untouched during Production.
 * This is a separate ledger entry; it MUST NOT forge a combined Stage+Prod record.
 * No provider operations happen on import.
 */
export const T54_PRODUCTION_EVIDENCE_ENVIRONMENT=
  "ulc-linz-t54-production-cutover-evidence";
export const T54_PRODUCTION_EVIDENCE_STATUS=
  "ULC T52/T54 protected Production cutover LIVE PASS";
export const T54_PRODUCTION_EVIDENCE_WORKFLOW=
  ".github/workflows/ulc-linz-t54-production-cutover.yml";
const URL="https://appbasis-ulc-linz-production.martin-irrgeher.workers.dev";
const SHA=/^[a-f0-9]{40}$/;
const GUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const DIGEST=/^[a-f0-9]{64}$/;
function stop(why){throw Error("ULC T54 PRODUCTION EVIDENCE STOP: "+why);}
function must(ok,why){if(!ok)stop(why);}
async function github(path,{repo,token,request=fetch}){
  must(/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo||"")&&
    typeof token==="string"&&token.length>0,"invalid repository or GitHub token");
  const response=await request("https://api.github.com/repos/"+repo+path,{
    method:"GET",
    headers:{Authorization:"Bearer "+token,Accept:"application/vnd.github+json",
      "X-GitHub-Api-Version":"2022-11-28"},
    signal:AbortSignal.timeout(30000),
  });
  must(response.ok===true,"GitHub read "+path.split("?")[0]+" HTTP "+response.status);
  return response.json();
}
export function normalizeT54ProductionEvidence(deployment,status){
  const value=typeof deployment?.payload==="string"
    ?JSON.parse(deployment.payload):deployment?.payload;
  must(deployment?.environment===T54_PRODUCTION_EVIDENCE_ENVIRONMENT&&
    deployment?.creator?.login==="github-actions[bot]"&&
    status?.creator?.login==="github-actions[bot]"&&
    status.state==="success"&&status.description===T54_PRODUCTION_EVIDENCE_STATUS&&
    status.environment_url===URL&&SHA.test(deployment?.sha||"")&&
    value?.runSha===deployment.sha&&
    Number.isSafeInteger(value?.runId)&&value.runId>0&&
    value.schemaTables===70&&value.trainingPlansSchemaVersion===3&&
    value.stageUnchanged===true&&
    value.optionDeleteAllowed===true&&value.optionTruncateAllowed===false&&
    SHA.test(value.baseSha||"")&&
    (value.baseDeploymentId===null||
      (Number.isSafeInteger(value.baseDeploymentId)&&value.baseDeploymentId>0))&&
    GUID.test(value.previousProductionVersion||"")&&
    GUID.test(value.bridgeVersion||"")&&
    GUID.test(value.productionVersion||"")&&
    value.bridgeVersion!==value.previousProductionVersion&&
    value.productionVersion!==value.bridgeVersion&&
    value.productionVersion!==value.previousProductionVersion&&
    GUID.test(value.stageVersion||"")&&
    SHA.test(value.stageBuildSha||"")&&
    DIGEST.test(value.releaseDigest||"")&&
    DIGEST.test(value.candidateDigest||"")&&
    value.candidateRevision==="ulc-t54-prod-two-phase-bridge-final-v1"&&
    Number.isSafeInteger(value.backupRunId)&&value.backupRunId>0,
    "signed T54 Production-only receipt payload or creator invalid");
  return Object.freeze({
    source:"t54-production-deployment",createdAt:deployment.created_at,
    deploymentId:deployment.id,runId:value.runId,sha:value.runSha,
    baseSha:value.baseSha,baseDeploymentId:value.baseDeploymentId,
    previousProductionVersion:value.previousProductionVersion,
    stageVersion:value.stageVersion,stageBuildSha:value.stageBuildSha,
    productionVersion:value.productionVersion,bridgeVersion:value.bridgeVersion,
    candidateRevision:value.candidateRevision,candidateDigest:value.candidateDigest,
    releaseDigest:value.releaseDigest,schemaTables:70,
  });
}
const REQUIRED_STEPS=[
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
export function verifyT54ProductionEvidenceRun(record,run,jobs,{allowCurrentRunId=null}={}){
  const current=record.runId===allowCurrentRunId;
  must(run?.id===record.runId&&run.head_sha===record.sha&&
    run.event==="workflow_dispatch"&&run.head_branch==="main"&&
    run.run_attempt===1&&run.path===T54_PRODUCTION_EVIDENCE_WORKFLOW&&
    (current
      ?run.status==="in_progress"&&run.conclusion===null
      :run.status==="completed"&&run.conclusion==="success"),
    "receipt not from successful protected first-attempt main workflow");
  // GitHub includes the PR-only source job in a manual run as SKIPPED.
  // It must never be treated as a second authorized Production job.
  must(Array.isArray(jobs)&&jobs.length===2,
    "signed Production run must contain exactly two declared jobs");
  const source=jobs.find(j=>j.name==="t54-cutover-source-only");
  const prod=jobs.find(j=>j.name==="t54-production-cutover");
  must(source?.run_id===record.runId&&source.status==="completed"&&
    source.conclusion==="skipped"&&prod?.run_id===record.runId&&
    (current
      ?prod.status==="in_progress"&&prod.conclusion===null
      :prod.status==="completed"&&prod.conclusion==="success")&&
    Array.isArray(prod.steps),
    "receipt lacks protected Production job or source-only job was not skipped");
  for(const name of REQUIRED_STEPS){
    must(prod.steps.filter(s=>s.name===name&&
      s.status==="completed"&&s.conclusion==="success").length===1,
      "receipt misses successful mandatory protected step: "+name);
  }
  return true;
}
export async function readT54ProductionEvidence({
  repo,sha,token,request=fetch,allowCurrentRunId=null,
}={}){
  must(SHA.test(sha||""),"current main SHA invalid");
  const ctx={repo,token,request};
  const items=await github("/deployments?environment="+
    encodeURIComponent(T54_PRODUCTION_EVIDENCE_ENVIRONMENT)+"&per_page=1",ctx);
  must(Array.isArray(items),"Production receipt listing unavailable");
  if(items.length===0)return null;
  const item=items[0];
  const statuses=await github("/deployments/"+item.id+"/statuses?per_page=1",ctx);
  must(Array.isArray(statuses)&&statuses.length===1,
    "latest T54 Production evidence status absent");
  const record=normalizeT54ProductionEvidence(item,statuses[0]);
  // Actions logs expire, but the bot-signed immutable Deployment and
  // success status persist. For recent runs verify exact workflow/job steps.
  const ageDays=(Date.now()-Date.parse(item.created_at))/(24*3600*1000);
  must(Number.isFinite(ageDays)&&ageDays>=0,
    "T54 Production receipt creation time invalid");
  if(ageDays<=85){
    const run=await github("/actions/runs/"+record.runId,ctx);
    const jobs=await github("/actions/runs/"+record.runId+
      "/jobs?per_page=100&page=1",ctx);
    must(jobs?.total_count===2&&jobs.jobs?.length===2,
      "T54 Production receipt job inventory incomplete");
    verifyT54ProductionEvidenceRun(record,run,jobs.jobs,{allowCurrentRunId});
  }
  const ancestry=await github("/compare/"+record.sha+"..."+sha,ctx);
  must(["ahead","identical"].includes(ancestry?.status),
    "T54 Production receipt is not an ancestor of current main");
  return record;
}
