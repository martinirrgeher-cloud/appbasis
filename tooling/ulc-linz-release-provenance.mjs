/**
 * #836 – durable release provenance and dynamic Cloudflare Worker baseline.
 *
 * No per-release version IDs, GitHub SHA inputs, magic GO strings, manual
 * re-upload or short-lived GitHub artifact dependency. A dedicated immutable
 * GitHub deployment record persists the exact successful worker versions.
 * If a release was partially applied but was not recorded successfully, the
 * next preflight refuses to advance.
 *
 * Importing this module never talks to GitHub or Cloudflare.
 */
import {readT54ProductionEvidence}
  from "./ulc-linz-t54-production-provenance.mjs";
export const RELEASE_EVIDENCE_ENVIRONMENT="ulc-linz-worker-release-evidence";
// GitHub Actions REST run.path excludes @refs/heads/main; head_branch and SHA are verified separately.
export const SIGNED_WORKFLOW_PATH=".github/workflows/ulc-linz-worker-release.yml";
export const RELEASE_STATUS_DESCRIPTION="Stage+Production signed Worker-only LIVE PASS";
const RELEASE_ACTOR="github-actions[bot]";
const RUN_CHECK_DAYS=85;
export const BOOTSTRAP_RUN_ID=48043691908;
export const BOOTSTRAP=Object.freeze({
  source:"signed-t49-bootstrap",
  runId:BOOTSTRAP_RUN_ID,
  sha:"ce0e67c621a90dc542c3192c29b280a8d5ccbd87",
  productionVersion:"9d4fc3c4-2f2b-47c9-a808-9b689ad8a9f0",
  stageVersion:null,
  stageBuildSha:"ce0e67c621a90dc542c3192c29b280a8d5ccbd87",
  candidateRevision:"ulc-t48-filtered-export-20261208",
  candidateDigest:null,
  schemaTables:70,
  deploymentId:null,
});
const SHA=/^[0-9a-f]{40}$/;
const VERSION=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const fail=why=>{throw Error("ULC RELEASE PROVENANCE STOP: "+why);};
function must(ok,why){if(!ok)fail(why);}
export function verifyReleaseSession(env=process.env){
  must(env.GITHUB_EVENT_NAME==="workflow_dispatch"&&
    env.GITHUB_REF==="refs/heads/main"&&
    env.GITHUB_RUN_ATTEMPT==="1","require first manual run on main");
  must(SHA.test(env.GITHUB_SHA||""),"main commit SHA invalid");
  must(/^[0-9]+$/.test(env.GITHUB_RUN_ID||""),"GitHub run ID missing");
  must(typeof env.GITHUB_REPOSITORY==="string"&&
    /^[A-Za-z0-9_][\w.-]*\/[A-Za-z0-9_][\w.-]*$/.test(env.GITHUB_REPOSITORY),"repo invalid");
  return {repo:env.GITHUB_REPOSITORY,sha:env.GITHUB_SHA,
    runId:Number(env.GITHUB_RUN_ID)};
}
async function requestJson(path,{repo,token,request=fetch,method="GET",body}={}){
  must(typeof repo==="string"&&/^[A-Za-z0-9_][\w.-]*\/[A-Za-z0-9_][\w.-]*$/.test(repo),
    "repository missing or malformed");
  must(typeof token==="string"&&token.length>0,"GitHub read/audit token missing");
  const url="https://api.github.com/repos/"+repo+path;
  const response=await request(url,{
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
  must(response?.ok===true,"GitHub "+method+" "+path.split("?")[0]+" HTTP "+response?.status);
  return response.json();
}
function parseReleaseEvidence(deployment,status){
  must(deployment&&deployment.environment===RELEASE_EVIDENCE_ENVIRONMENT&&
    SHA.test(deployment.sha||"")&&status?.state==="success"&&
    deployment.creator?.login===RELEASE_ACTOR&&
    status.creator?.login===RELEASE_ACTOR&&
    status.description===RELEASE_STATUS_DESCRIPTION&&
    status.environment_url===
      "https://appbasis-ulc-linz-production.martin-irrgeher.workers.dev",
    "latest release was not attested by the protected GitHub Actions actor");
  const value=typeof deployment.payload==="string"
    ?JSON.parse(deployment.payload):deployment.payload;
  must(value&&value.schemaTables===70&&
    VERSION.test(value.stageVersion||"")&&
    VERSION.test(value.productionVersion||"")&&
    value.stageBuildSha===deployment.sha&&
    typeof value.candidateRevision==="string"&&
    /^[\w.-]{5,128}$/.test(value.candidateRevision)&&
    /^[0-9a-f]{64}$/.test(value.candidateDigest||"")&&
    Number.isSafeInteger(value.runId)&&value.runId>0&&
    value.runSha===deployment.sha,
    "signed previous release record missing required evidence");
  return Object.freeze({
    source:"github-deployment",
    deploymentId:deployment.id,runId:value.runId,
    sha:deployment.sha,
    stageVersion:value.stageVersion,
    productionVersion:value.productionVersion,
    stageBuildSha:deployment.sha,
    candidateRevision:value.candidateRevision,
    candidateDigest:value.candidateDigest,
    schemaTables:70,
  });
}

/**
 * One-time, fail-closed readback of the FIRST T50 live release, not a generic
 * allowance for failed CI or failed production steps.
 *
 * The 2026-12-08 manual run verified Stage LIVE and Production LIVE @100%
 * before the final "record" step wrote a bot-authored GitHub Deployment
 * with SUCCESS status. Its own self-readback then failed because the old
 * source incorrectly expected run.path to include @refs/heads/main.
 *
 * That immutable run remains RED in GitHub. Verify the exact previously
 * published Worker UUIDs, revision, run identity AND each job/step before
 * accepting its already-created deployment proof as historical baseline.
 * There is NO retry, second deployment, database write or fabricated
 * successful GitHub Actions conclusion.
 */
export const T50_RECORD_ONLY_FAILURE=Object.freeze({
  runId:48069251754,
  sha:"a4b0ed3d5bede4fe270c0a4b40bb7e4e5fdeefc6",
  stageVersion:"623d6a33-5f54-40e8-9171-0d26d2e80324",
  productionVersion:"e9d22cbc-df80-455c-941d-c95f33f22578",
  candidateRevision:"ulc-t50-shared-block-categories-20261208",
});
const RECORD_ONLY_JOB_STEPS=Object.freeze([
  [2,"Require single approved main-run Stage success before any Provider mutation"],
  [3,"Run actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1"],
  [4,"Run pnpm/action-setup@0977fd99725f1db4007ccb2928dbb4e90d06cc86"],
  [5,"Run actions/setup-node@820762786026740c76f36085b0efc47a31fe5020"],
  [6,"Verify current signed candidate, provenance and XLSX without provider writes"],
  [7,"READ-ONLY main-CI/last-release/Production70/Stage/Auth/Hyperdrive/K2 preflight"],
  [8,"Build matching reviewed Production Worker, TypeScript/XLSX/Wrangler dry-run"],
  [9,"Upload new Production version WITHOUT traffic change; verify every old binding"],
  [10,"Fence then deploy NEW Production version to 100%; verify Auth/Privacy LIVE"],
  [11,"Record signed success in durable GitHub deployment evidence (no Worker write)"],
  [12,"Cleanup only owned temporary Production source worktrees/secrets"],
]);
export function verifyT50RecordOnlyFailure({record,run,jobs}={}){
  const fixed=T50_RECORD_ONLY_FAILURE;
  if(record?.runId!==fixed.runId||record.sha!==fixed.sha||
    record.stageVersion!==fixed.stageVersion||
    record.productionVersion!==fixed.productionVersion||
    record.candidateRevision!==fixed.candidateRevision||
    run?.id!==fixed.runId||run.head_sha!==fixed.sha||
    run.event!=="workflow_dispatch"||run.head_branch!=="main"||
    run.run_attempt!==1||run.path!==SIGNED_WORKFLOW_PATH||
    run.status!=="completed"||run.conclusion!=="failure"||
    !Array.isArray(jobs)||jobs.length!==2)return false;
  const stage=jobs.find(x=>x.name==="testversion-worker-only");
  const prod=jobs.find(x=>x.name==="production-worker-only");
  if(stage?.run_id!==fixed.runId||stage.status!=="completed"||
    stage.conclusion!=="success"||prod?.run_id!==fixed.runId||
    prod.status!=="completed"||prod.conclusion!=="failure"||
    !Array.isArray(prod.steps))return false;
  const actual=new Map(prod.steps.map(step=>[step.number,step]));
  if(actual.size!==prod.steps.length)return false;
  for(const [number,name] of RECORD_ONLY_JOB_STEPS){
    const step=actual.get(number);
    if(step?.name!==name||step.status!=="completed"||
      step.conclusion!==(number===11?"failure":"success"))return false;
  }
  return prod.steps.filter(step=>step.conclusion==="failure").length===1;
}

async function verifyHistoricalReleaseRun({
  repo,token,request,record,allowCurrentRunId,
}){
  // GitHub's immutable deployment creator + status remain available beyond
  // workflow-log retention. For runs still retained by GitHub, verify the
  // actual workflow path, exact commit and BOTH job conclusions.
  const opts={repo,token,request};
  const run=await requestJson("/actions/runs/"+record.runId,opts);
  must(run?.id===record.runId&&run.head_sha===record.sha&&
    run.event==="workflow_dispatch"&&run.head_branch==="main"&&
    run.run_attempt===1&&run.path===SIGNED_WORKFLOW_PATH,
    "deployment provenance does not originate from reviewed permanent workflow");
  const isCurrent=record.runId===allowCurrentRunId;
  // Always load the full same-run job and step inventory before deciding
  // whether the narrowly pinned record-only failure qualifies for readback.
  const jobs=await requestJson(
    "/actions/runs/"+record.runId+"/jobs?per_page=100&page=1",opts);
  must(Array.isArray(jobs.jobs)&&jobs.total_count===jobs.jobs.length,
    "attested run job inventory incomplete");
  const recordOnly=!isCurrent&&verifyT50RecordOnlyFailure({
    record,run,jobs:jobs.jobs,
  });
  must(isCurrent?run.status==="in_progress"&&run.conclusion==null:
    recordOnly||(run.status==="completed"&&run.conclusion==="success"),
    "deployment links to a failed/unfinished unrelated release run");
  for(const name of ["testversion-worker-only","production-worker-only"]){
    const hits=jobs.jobs.filter(job=>job.name===name);
    must(hits.length===1&&hits[0].run_id===record.runId&&
      (isCurrent&&name==="production-worker-only"
        ?hits[0].status==="in_progress"
        : recordOnly&&name==="production-worker-only"
          ?hits[0].status==="completed"&&hits[0].conclusion==="failure"
          :hits[0].status==="completed"&&hits[0].conclusion==="success"),
      "deployment attestation not backed by successful Stage and protected Production jobs");
  }
}
export async function readLastSuccessfulRelease({
  repo,sha,token,request=fetch,allowCurrentRunId=null,
}){
  must(SHA.test(sha||""),"current main SHA missing");
  const opts={repo,token,request};
  const deployments=await requestJson(
    "/deployments?environment="+encodeURIComponent(RELEASE_EVIDENCE_ENVIRONMENT)+
    "&per_page=1&page=1",opts);
  must(Array.isArray(deployments),"release deployment evidence list unavailable");
  if(deployments.length===0){
    // One bootstrap from the already independently verified T49 100% Worker.
    // Once a generic release exists, its GitHub deployment takes precedence.
    // The pinned bootstrap production UUID still must match LIVE Cloudflare.
    return BOOTSTRAP;
  }
  const latest=deployments[0];
  const statuses=await requestJson(
    "/deployments/"+latest.id+"/statuses?per_page=1",opts);
  must(Array.isArray(statuses)&&statuses.length===1,
    "latest deployment has no final success status (partial write?)");
  const previous=parseReleaseEvidence(latest,statuses[0]);
  const created=Date.parse(latest.created_at);
  const ageDays=(Date.now()-created)/(24*60*60*1000);
  must(Number.isFinite(created)&&ageDays>=0,
    "deployment record has invalid or future GitHub creation timestamp");
  // Workflow logs / run metadata can expire. Recent evidence MUST prove
  // exact GitHub workflow path and protected same-run jobs. Older evidence
  // remains pinned to the immutable github-actions bot-created deployment
  // and bot-created success status, exact Worker UUIDs and main ancestry.
  if(ageDays<=RUN_CHECK_DAYS){
    await verifyHistoricalReleaseRun({
      repo,token,request,record:previous,allowCurrentRunId,
    });
  }
  const comparison=await requestJson(
    "/compare/"+previous.sha+"..."+sha,opts);
  must(["ahead","identical"].includes(comparison.status),
    "current main does not descend from last successful release");
  // T54 Production changes ONLY Production; the Stage worker/build SHA remain
  // signed by the earlier T54 Stage-only receipt. Never forge a combined
  // Worker release record with stageBuildSha=current Production main SHA.
  // Read the independently bot-attested, full-cutover receipt, if present.
  const prodOnly=await readT54ProductionEvidence({
    repo,sha,token,request,allowCurrentRunId,
  });
  if(prodOnly!==null){
    const t54Time=Date.parse(prodOnly.createdAt);
    const combinedTime=Date.parse(latest.created_at);
    must(Number.isFinite(t54Time)&&Number.isFinite(combinedTime),
      "T54 versus combined release chronology invalid");
    if(t54Time>combinedTime){
      must(prodOnly.baseSha===previous.sha&&
        prodOnly.baseDeploymentId===previous.deploymentId&&
        prodOnly.previousProductionVersion===previous.productionVersion&&
        prodOnly.stageVersion!==previous.stageVersion&&
        prodOnly.stageBuildSha!==prodOnly.sha,
        "Production-only receipt does not descend from signed combined baseline");
      return prodOnly;
    }
  }
  return previous;
}
export function verifyPreviousRuntime({previous,stageVersion,stageBuildSha,
  productionVersion}){
  must(previous.schemaTables===70&&
    VERSION.test(stageVersion||"")&&VERSION.test(productionVersion||""),
    "live 70-table Workers/version identifiers malformed");
  must(productionVersion===previous.productionVersion,
    "Production is not the last independently attested successful Worker version");
  must(previous.stageVersion===null||stageVersion===previous.stageVersion,
    "Testversion is not the last independently attested Stage Worker version");
  must(stageBuildSha===previous.stageBuildSha,
    "Testversion build SHA differs from last successful signed release");
  return true;
}
export function verifyCandidateAdvance({previous,revision,digest}){
  // The permanent Worker-only candidate generator is still based on the
  // historical pre-T54 feature chain. Publishing it after real v3 writes
  // could silently lose ordered individual sets. Never mistake a different
  // candidate revision label for a v3-aware code/data compatibility proof.
  must(previous?.source!=="t54-production-deployment",
    "T54/v3 Production is live: generic legacy Worker-only release is STOP until a separately reviewed v3-aware release path is implemented");
  must(typeof revision==="string"&&/^[\w.-]{5,128}$/.test(revision)&&
    /^[a-f0-9]{64}$/.test(digest||""),
    "invalid unsigned candidate revision/digest");
  must(revision!==previous.candidateRevision,
    "no new reviewed feature revision: no Worker change to publish");
  if(previous.candidateDigest!==null)
    must(digest!==previous.candidateDigest,
      "new revision produces identical Worker code: no unnecessary deploy");
  return true;
}
export async function verifySameRunStageJob({repo,sha,runId,token,request=fetch}){
  must(SHA.test(sha||"")&&Number.isSafeInteger(runId)&&runId>0,
    "same-run SHA or run ID invalid");
  const opts={repo,token,request};
  const run=await requestJson("/actions/runs/"+runId,opts);
  must(run?.id===runId&&run.head_sha===sha&&
    run.event==="workflow_dispatch"&&run.head_branch==="main"&&
    run.run_attempt===1,"current run not initial signed main dispatch");
  const inventory=await requestJson(
    "/actions/runs/"+runId+"/jobs?per_page=100&page=1",opts);
  must(Array.isArray(inventory.jobs)&&
    inventory.total_count===inventory.jobs.length,
    "current-run Stage inventory incomplete");
  const stage=inventory.jobs.filter(job=>job.name==="testversion-worker-only");
  must(stage.length===1&&stage[0].status==="completed"&&
    stage[0].conclusion==="success"&&stage[0].run_id===runId,
    "Stage live check did not successfully finish in SAME run");
  return true;
}
export async function recordSuccessfulRelease({repo,sha,runId,token,
  previous,stageVersion,productionVersion,candidateRevision,candidateDigest,
  request=fetch}){
  must(previous&&SHA.test(sha||"")&&Number.isSafeInteger(runId)&&runId>0,
    "release identity missing");
  must(VERSION.test(stageVersion||"")&&VERSION.test(productionVersion||"")&&
    typeof candidateRevision==="string"&&
    /^[0-9a-f]{64}$/.test(candidateDigest||""),
    "cannot attest unverified Worker versions");
  const opts={repo,token,request};
  const latest=await readLastSuccessfulRelease({repo,sha,token,request});
  must(latest.source===previous.source&&
    latest.deploymentId===previous.deploymentId&&
    latest.productionVersion===previous.productionVersion&&
    latest.candidateRevision===previous.candidateRevision,
    "release evidence changed since protected preflight");
  const body={
    ref:sha,auto_merge:false,required_contexts:[],
    environment:RELEASE_EVIDENCE_ENVIRONMENT,
    description:"ULC Linz signed Worker-only release evidence",
    transient_environment:false,production_environment:false,
    payload:{
      schemaTables:70,runSha:sha,runId,stageVersion,productionVersion,
      stageBuildSha:sha,candidateRevision,candidateDigest,
    },
  };
  const saved=await requestJson("/deployments",
    {...opts,method:"POST",body});
  must(Number.isSafeInteger(saved?.id)&&saved.sha===sha&&
    saved.environment===RELEASE_EVIDENCE_ENVIRONMENT,
    "GitHub deployment evidence could not be established");
  await requestJson("/deployments/"+saved.id+"/statuses",{
    ...opts,method:"POST",body:{
      state:"success",auto_inactive:false,
      description:RELEASE_STATUS_DESCRIPTION,
      environment_url:"https://appbasis-ulc-linz-production.martin-irrgeher.workers.dev",
    },
  });
  const result=await readLastSuccessfulRelease({
    repo,sha,token,request,allowCurrentRunId:runId,
  });
  must(result.deploymentId===saved.id&&
    result.productionVersion===productionVersion&&
    result.stageVersion===stageVersion,
    "new release evidence failed independent GitHub readback");
  return result;
}

export async function verifyGreenMainCI({repo,sha,token,request=fetch}){
  must(SHA.test(sha||""),"main commit invalid for CI gate");
  const history=await requestJson(
    "/actions/workflows/ci.yml/runs?branch=main&head_sha="+sha+
    "&event=push&per_page=30&page=1",{repo,token,request});
  const matching=(history?.workflow_runs||[]).filter(run=>
    run.head_sha===sha&&run.event==="push"&&
    run.head_branch==="main"&&run.name==="CI");
  must(matching.length>=1&&matching[0].status==="completed"&&
    matching[0].conclusion==="success",
    "current main CI is not fully completed and successful");
  return matching[0].id;
}
