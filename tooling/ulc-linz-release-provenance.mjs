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
export const RELEASE_EVIDENCE_ENVIRONMENT="ulc-linz-worker-release-evidence";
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
    SHA.test(deployment.sha||"")&&status?.state==="success",
    "latest release evidence was not successful on a signed SHA");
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
export async function readLastSuccessfulRelease({repo,sha,token,request=fetch}){
  must(SHA.test(sha||""),"current main SHA missing");
  const opts={repo,token,request};
  const deployments=await requestJson(
    "/deployments?environment="+encodeURIComponent(RELEASE_EVIDENCE_ENVIRONMENT)+
    "&per_page=30&page=1",opts);
  must(Array.isArray(deployments),"release deployment evidence list unavailable");
  if(deployments.length===0){
    // One bootstrap from the already independently verified T49 100% Worker.
    // Once a generic release exists, its GitHub deployment takes precedence.
    // The pinned bootstrap production UUID still must match LIVE Cloudflare.
    return BOOTSTRAP;
  }
  must(deployments.length<30,
    "deployment evidence list may be paginated; refusing ambiguous latest release");
  const latest=deployments[0];
  const statuses=await requestJson(
    "/deployments/"+latest.id+"/statuses?per_page=1",opts);
  must(Array.isArray(statuses)&&statuses.length===1,
    "latest deployment has no final success status (partial write?)");
  const previous=parseReleaseEvidence(latest,statuses[0]);
  const comparison=await requestJson(
    "/compare/"+previous.sha+"..."+sha,opts);
  must(["ahead","identical"].includes(comparison.status),
    "current main does not descend from last successful release");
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
      description:"Stage+Production signed Worker-only LIVE PASS",
      environment_url:"https://appbasis-ulc-linz-production.martin-irrgeher.workers.dev",
    },
  });
  const result=await readLastSuccessfulRelease({repo,sha,token,request});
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
