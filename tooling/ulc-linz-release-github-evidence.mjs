/** AP26.N4.2b: authenticated readback of durable release and run evidence.
 * No signing, writes, provider checks, deployment or release authority.
 */
import { createHash } from "node:crypto";
import { verifyReleaseAttestations, inspectStandaloneBuildAttestation, verifyStandaloneBuildAttestation,
  inspectLegacyTransitionAttestation, verifyLegacyTransitionAttestation, inspectReleasePredecessorAttestation, verifyReleasePredecessorAttestation } from "./ulc-linz-release-attested-inputs.mjs";
import {prepareSigningInputs,isCoordinatedReleaseSigner,expectedSkippedSigningJobs} from "./ulc-linz-release-signing-inputs.mjs";
import {isDeepStrictEqual} from "node:util";
import {snapshotSigningApprovalEnvironment,readSigningApprovalChannel,inspectSigningApprovalCandidate,inspectSigningApprovalDelivery,inspectCoordinatedDispatchApproval} from "./ulc-linz-release-signing-approval.mjs";

const REPO="martinirrgeher-cloud/appbasis",REPO_ID=1331284462;
const API="https://api.github.com/repos/"+REPO;
const ENV="ulc-linz-production-only-evidence";
const LIVE_URL="https://appbasis-ulc-linz-production.martin-irrgeher.workers.dev";
const DESCRIPTION="ULC generic release LIVE verified";
const BOT="github-actions[bot]",MAX_RESPONSE=4*1024*1024;
const stop=(ok,why)=>{if(!ok)throw Error("ULC GitHub evidence STOP: "+why);};
const id=x=>Number.isSafeInteger(x)&&x>0;
const hex=(x,n)=>typeof x==="string"&&x.length===n&&/^[0-9a-f]+$/.test(x);
const object=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const keys=(x,fields)=>object(x)&&Object.keys(x).sort().join(",")===[...fields].sort().join(",");
const freeze=x=>{if(x&&typeof x==="object"){Object.values(x).forEach(freeze);Object.freeze(x);}return x;};
const digest=x=>createHash("sha256").update(JSON.stringify(x)).digest("hex");
const time=x=>{
  stop(typeof x==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(x),"invalid evidence timestamp");
  const t=Date.parse(x);stop(Number.isFinite(t)&&new Date(t).toISOString()===(x.length===20?x.slice(0,-1)+".000Z":x),"invalid evidence timestamp");return t;
};
const bot=x=>x?.login===BOT&&x.type==="Bot";
const repo=x=>x?.id===REPO_ID&&x.full_name===REPO;
function runRule(x,receipt) {
  stop(keys(x,["workflowId","event","actor","jobs"])&&id(x.workflowId)&&
    (receipt?x.event==="workflow_dispatch":["workflow_dispatch","push"].includes(x.event))&&
    typeof x.actor==="string"&&/^[a-zA-Z0-9_-]+(?:\[bot\])?$/.test(x.actor)&&Array.isArray(x.jobs)&&x.jobs.length>0&&x.jobs.length<=20,"invalid trusted run rule");
  const names=new Set();
  const jobs=x.jobs.map(j=>{
    stop(keys(j,["name","steps"])&&typeof j.name==="string"&&j.name.length>0&&!names.has(j.name)&&
      Array.isArray(j.steps)&&j.steps.length>0&&j.steps.length<=100&&j.steps.every(s=>typeof s==="string"&&s.length>0)&&new Set(j.steps).size===j.steps.length,"invalid trusted job rule");
    names.add(j.name);return {name:j.name,steps:[...j.steps]};
  });
  return {workflowId:x.workflowId,event:x.event,actor:x.actor,jobs};
}
function ledgerPolicy(trust) {
  stop(keys(trust,["anchor","receiptRun","buildRun"])&&keys(trust.anchor,["deploymentId","receiptSha256"])&&
    id(trust.anchor.deploymentId)&&hex(trust.anchor.receiptSha256,64)&&trust.anchor.receiptSha256!=="0".repeat(64),"missing independently verified receipt anchor");
  return {anchor:{...trust.anchor},receiptRun:runRule(trust.receiptRun,true),buildRun:runRule(trust.buildRun,false)};
}
const payload=x=>{
  try{return typeof x?.payload==="string"?JSON.parse(x.payload):x?.payload;}
  catch{throw Error("ULC GitHub evidence STOP: invalid deployment payload");}
};
function deploymentSummary(row) {
  const p=payload(row);
  const baseKeys=["kind","receiptSha256","previousReceiptSha256","sourceSha","targetSha256","activeWorkerVersion","runId"];
  const extended=keys(p,[...baseKeys,"receiptPackageSha256","cutoverSha256","anchorSha256","signerRunId","receiptArchiveSha256"]);
  stop(object(row)&&id(row.id)&&row.environment===ENV&&bot(row.creator)&&hex(row.sha,40)&&
    (keys(p,baseKeys)||extended&&[p.receiptPackageSha256,p.cutoverSha256,p.anchorSha256,p.receiptArchiveSha256].every(x=>hex(x,64)&&x!=="0".repeat(64))&&id(p.signerRunId)&&p.signerRunId!==p.runId)&&
    p.kind==="ulc-generic-release-live-v1"&&hex(p.receiptSha256,64)&&hex(p.previousReceiptSha256,64)&&
    p.sourceSha===row.sha&&hex(p.targetSha256,64)&&typeof p.activeWorkerVersion==="string"&&
    /^[a-zA-Z0-9_-]{1,128}$/.test(p.activeWorkerVersion)&&id(p.runId),"foreign or legacy deployment record");
  time(row.created_at);
  return {id:row.id,sourceSha:row.sha,createdAt:row.created_at,receiptSha256:p.receiptSha256,
    previousReceiptSha256:p.previousReceiptSha256,targetSha256:p.targetSha256,activeWorkerVersion:p.activeWorkerVersion,runId:p.runId,...(extended?{receiptPackageSha256:p.receiptPackageSha256,cutoverSha256:p.cutoverSha256,anchorSha256:p.anchorSha256,signerRunId:p.signerRunId,receiptArchiveSha256:p.receiptArchiveSha256}:{})};
}
function headPair(rows,anchor,target) {
  stop(Array.isArray(rows)&&rows.length>0&&rows.length<=2,"missing or ambiguous latest deployment");
  const latest=deploymentSummary(rows[0]);
  stop(latest.targetSha256===target,"foreign production target");
  if(rows.length===2)stop(id(rows[1]?.id)&&rows[1].id<latest.id&&rows[1].environment===ENV&&
    time(rows[1].created_at)<=time(latest.createdAt),"deployment inventory order invalid");
  if(latest.id===anchor.deploymentId) {
    stop(latest.receiptSha256===anchor.receiptSha256,"trusted anchor moved");
  } else {
    stop(rows.length===2&&latest.id>anchor.deploymentId,"latest receipt is not a direct anchored successor");
    const previous=deploymentSummary(rows[1]);
    stop(previous.id===anchor.deploymentId&&previous.receiptSha256===anchor.receiptSha256&&
      previous.targetSha256===target&&latest.previousReceiptSha256===anchor.receiptSha256&&
      latest.receiptSha256!==anchor.receiptSha256&&time(previous.createdAt)<=time(latest.createdAt),"receipt chain gap or foreign predecessor");
  }
  return latest;
}
function statusSummary(rows,latest,now) {
  stop(Array.isArray(rows)&&rows.length===1,"missing latest deployment status");
  const s=rows[0],created=time(s?.created_at);
  stop(id(s.id)&&s.state==="success"&&bot(s.creator)&&s.environment===ENV&&
    s.environment_url===LIVE_URL&&s.description===DESCRIPTION&&
    s.log_url==="https://github.com/"+REPO+"/actions/runs/"+latest.runId&&
    created>=time(latest.createdAt)&&created<=now,"latest deployment is not a verified successful record");
  return {id:s.id,createdAt:s.created_at,state:s.state,runId:latest.runId};
}
function runSummary({run,inventory,runId,rule,signer,claimedAt,now}) {
  stop(run?.id===runId&&run.workflow_id===rule.workflowId&&run.event===rule.event&&
    run.head_sha===signer.controllerSha&&run.head_branch==="main"&&run.path===signer.workflowPath&&
    repo(run.repository)&&repo(run.head_repository)&&run.actor?.login===rule.actor&&
    run.run_attempt===1&&run.status==="completed"&&run.conclusion==="success","foreign or unsuccessful workflow run");
  const started=time(run.created_at),updated=time(run.updated_at),claim=claimedAt===undefined?started:time(claimedAt);
  // REST timestamps have second precision; permit rounding of the signed UTC millisecond within that second.
  stop(started<=claim&&claim<=updated+999&&updated>=started&&updated<=now,"workflow claim chronology mismatch");
  const jobs=inventory?.jobs;
  stop(Array.isArray(jobs)&&inventory.total_count===jobs.length&&jobs.length>0&&jobs.length<=100,"incomplete job inventory");
  const names=new Set(),ids=new Set();
  for(const j of jobs) {
    stop(id(j.id)&&!ids.has(j.id)&&typeof j.name==="string"&&!names.has(j.name)&&
      j.run_id===runId&&j.run_attempt===1&&j.head_sha===signer.controllerSha&&j.status==="completed","foreign or ambiguous job inventory");
    ids.add(j.id);names.add(j.name);
  }
  const required=rule.jobs.map(expected=>{
    const job=jobs.find(j=>j.name===expected.name);
    stop(job?.conclusion==="success"&&Array.isArray(job.steps)&&job.steps.length>0&&job.steps.length<=200,"required job not successful");
    let last=0;
    for(const name of expected.steps) {
      const steps=job.steps.filter(s=>s.name===name);
      stop(steps.length===1&&id(steps[0].number)&&steps[0].number>last&&steps[0].status==="completed"&&steps[0].conclusion==="success","missing, unsuccessful or unordered required step");
      last=steps[0].number;
    }
    return {id:job.id,name:job.name};
  });
  return {runId,workflowId:rule.workflowId,controllerSha:signer.controllerSha,requiredJobs:required};
}

/** Pure record inspection; accepts untrusted input for fixture tests and
 * never declares it authenticated. The actual adapter performs the reads
 * and signature verification itself.
 */
export function inspectReleaseGitHubRecords({attested,signerTrust,trust,records,now}) {
  const p=ledgerPolicy(trust);
  stop(Number.isSafeInteger(now)&&now>0&&attested?.format==="ulc-release-attestation-claims-v1"&&
    object(attested.baseline)&&object(attested.candidate)&&object(attested.receipt)&&object(attested.build),"invalid attested input or clock");
  const latest=headPair(records.deployments,p.anchor,signerTrust.targetSha256);
  const b=attested.baseline,r=attested.receipt,c=attested.candidate;
  stop(latest.receiptSha256===b.receiptSha256&&latest.previousReceiptSha256===r.previousReceiptSha256&&
    latest.sourceSha===b.sourceSha&&latest.targetSha256===b.targetSha256&&latest.targetSha256===c.targetSha256&&
    latest.activeWorkerVersion===b.activeWorkerVersion&&latest.runId===r.runId&&
    time(r.recordedAt)<=time(latest.createdAt)+999&&time(latest.createdAt)<=now,"signed receipt is not the latest matching deployment");
  const status=statusSummary(records.statuses,latest,now);
  const receiptRun=runSummary({run:records.receiptRun,inventory:records.receiptJobs,runId:r.runId,
    rule:p.receiptRun,signer:signerTrust.receiptSigner,claimedAt:r.recordedAt,now});
  stop(time(latest.createdAt)>=time(records.receiptRun.created_at)&&
    time(status.createdAt)<=time(records.receiptRun.updated_at)+999,"deployment/status outside receipt run");
  const buildRun=runSummary({run:records.buildRun,inventory:records.buildJobs,runId:attested.build.runId,
    rule:p.buildRun,signer:signerTrust.buildSigner,claimedAt:attested.build.issuedAt,now});
  stop(time(attested.build.issuedAt)<=now&&now<time(attested.build.expiresAt),"build expired during evidence read");
  const finalLatest=headPair(records.finalDeployments,p.anchor,signerTrust.targetSha256);
  const finalStatus=statusSummary(records.finalStatuses,finalLatest,now);
  stop(digest(latest)===digest(finalLatest)&&digest(status)===digest(finalStatus),"receipt or status drift during readback");
  return freeze({format:"ulc-release-github-records-v1",deployment:latest,status,receiptRun,buildRun,
    observedAt:new Date(now).toISOString(),latestReceiptVerified:false,runEvidenceVerified:false,allowsRelease:false,deploymentAuthorized:false});
}

class ResponseLimitError extends Error {}
async function readBoundedJson(response,abort) {
  // Content-Length is only an early conservative rejection hint; it need
  // not exist and may describe compressed bytes. The decoded stream must
  // independently fit the limit. No response.text()/json() buffering.
  const length=response.headers?.get("content-length");
  if(length!==null&&length!==undefined) {
    stop(/^\d+$/.test(length),"invalid GitHub content length");
    if(Number(length)>MAX_RESPONSE)throw new ResponseLimitError();
  }
  stop(response.body&&typeof response.body.getReader==="function","missing GitHub response stream");
  const stream=response.body.getReader(),buffer=Buffer.allocUnsafe(MAX_RESPONSE);
  let used=0,complete=false;
  try {
    for(;;) {
      const {done,value}=await stream.read();
      if(done){complete=true;break;}
      stop(value instanceof Uint8Array,"invalid GitHub stream chunk");
      if(value.byteLength>MAX_RESPONSE-used)throw new ResponseLimitError();
      buffer.set(value,used);used+=value.byteLength;
    }
  } finally {
    if(!complete) {
      // Abort immediately, including concurrent sibling reads. Do not wait
      // on cancellation of a remote stream before returning a STOP.
      abort();
      try {void stream.cancel().catch(()=>{});} catch {}
    }
    stream.releaseLock();
  }
  return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(buffer.subarray(0,used)));
}

function reader(token) {
  stop(typeof token==="string"&&token.length>0&&!/[\r\n]/.test(token),"GitHub read token missing");
  const controller=new AbortController();
  return async path=>{
    try {
      const response=await fetch(API+path,{method:"GET",redirect:"error",cache:"no-store",headers:{
        Authorization:"Bearer "+token,Accept:"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28",
      },signal:AbortSignal.any([controller.signal,AbortSignal.timeout(20000)])});
      stop(response.ok===true,"GitHub read failed");
      return await readBoundedJson(response,()=>controller.abort());
    } catch(error) {
      controller.abort();
      if(error instanceof ResponseLimitError)throw Error("ULC GitHub evidence STOP: response exceeds 4 MiB");
      throw Error("ULC GitHub evidence STOP: authenticated GitHub read failed");
    }
  };
}

/** Read-only orchestration; fetch and gh come from the trusted execution
 * environment. No injected verification result, HTTP client or clock.
 * Latestness is a point-in-time observation, not a pre-mutation fence.
 */
export async function verifyLatestReleaseEvidence({receiptBytes,receiptBundleBytes,artifactBytes,buildBundleBytes,signerTrust,trust,token}) {
  const p=ledgerPolicy(trust);
  // Snapshot trusted policy and byte inputs before async readback.
  const s=structuredClone(signerTrust),read=reader(token);
  const attested=verifyReleaseAttestations({receiptBytes,receiptBundleBytes,artifactBytes,buildBundleBytes,trust:s});
  const list="/deployments?environment="+encodeURIComponent(ENV)+"&per_page=2&page=1";
  const getStatuses=deploymentId=>read("/deployments/"+deploymentId+"/statuses?per_page=1&page=1");
  const getRun=runId=>{stop(id(runId),"invalid run ID");return read("/actions/runs/"+runId);};
  const getJobs=runId=>{stop(id(runId),"invalid run ID");return read("/actions/runs/"+runId+"/jobs?per_page=100&page=1");};
  const deployments=await read(list),first=headPair(deployments,p.anchor,s.targetSha256);
  stop(first.receiptSha256===attested.baseline.receiptSha256&&first.runId===attested.receipt.runId,"attested receipt is not latest");
  const [statuses,receiptRun,receiptJobs,buildRun,buildJobs]=await Promise.all([
    getStatuses(first.id),getRun(attested.receipt.runId),getJobs(attested.receipt.runId),getRun(attested.build.runId),getJobs(attested.build.runId),
  ]);
  const finalDeployments=await read(list),last=headPair(finalDeployments,p.anchor,s.targetSha256);
  const finalStatuses=await getStatuses(last.id);
  const github=inspectReleaseGitHubRecords({attested,signerTrust:s,trust:p,
    records:{deployments,statuses,receiptRun,receiptJobs,buildRun,buildJobs,finalDeployments,finalStatuses},now:Date.now()});
  return freeze({format:"ulc-release-verified-evidence-v1",attested:{...attested,latestReceiptVerified:true},
    github:{...github,latestReceiptVerified:true,runEvidenceVerified:true},allowsRelease:false,deploymentAuthorized:false});
}


/** Source CI is the exact candidate's latest main push CI, not a successful
 * signer/controller run or a prior PR CI. Pure fixture inspection does not
 * authenticate REST records. Required jobs/steps come from protected policy.
 */
export function inspectCandidateSourceCI({sourceSha,trust,history,inventory,now}) {
  stop(hex(sourceSha,40)&&Number.isSafeInteger(now)&&now>0,"invalid source CI identity or clock");
  const rule=runRule(trust,false);
  stop(rule.event==="push"&&Array.isArray(history?.workflow_runs)&&history.workflow_runs.length===1&&
    id(history.total_count),"missing latest source CI");
  const run=history.workflow_runs[0];
  stop(run?.name==="CI"&&id(run.id),"foreign source CI");
  // Push CI has no signed observation timestamp; the run itself supplies its
  // created/completed interval. Same strict job and repository checks apply.
  const ci=runSummary({run,inventory,runId:run.id,rule,signer:{controllerSha:sourceSha,workflowPath:".github/workflows/ci.yml"},now});
  return freeze({format:"ulc-release-source-ci-v1",sourceSha,...ci,observedAt:new Date(now).toISOString(),
    sourceCiVerified:false,allowsRelease:false,deploymentAuthorized:false});
}

/** Authenticated latest-candidate-CI read. No historical fallback, no
 * injected HTTP or verification callback, no mutation.
 */
export async function verifyCandidateSourceCI({sourceSha,trust,token}) {
  stop(hex(sourceSha,40),"invalid candidate SHA");
  const p=runRule(trust,false),read=reader(token);
  stop(p.event==="push","candidate CI must be main push");
  const history=await read("/actions/workflows/"+p.workflowId+"/runs?branch=main&head_sha="+sourceSha+"&event=push&per_page=1&page=1");
  stop(Array.isArray(history?.workflow_runs)&&history.workflow_runs.length===1&&id(history.workflow_runs[0]?.id),"missing latest source CI");
  const run=history.workflow_runs[0];
  // Reject a failed/foreign latest run before requesting its job inventory.
  stop(run.head_sha===sourceSha&&run.workflow_id===p.workflowId&&run.path===".github/workflows/ci.yml"&&
    run.head_branch==="main"&&run.event==="push"&&run.status==="completed"&&run.conclusion==="success"&&run.run_attempt===1,"latest source CI is not successful");
  const inventory=await read("/actions/runs/"+run.id+"/jobs?per_page=100&page=1");
  const ci=inspectCandidateSourceCI({sourceSha,trust:p,history,inventory,now:Date.now()});
  return freeze({...ci,sourceCiVerified:true});
}

// N4.4: a deliberately separate legacy transition format. Never accept it
// as an N4.2 receipt, nor let the legacy path accept an N4.2 receipt.
const LEGACY_WORKFLOW=".github/workflows/ulc-linz-production-only-release.yml";
const LEGACY_STEPS=[
  "Require independent Production GO and exact new-main-only main runner BEFORE provider access",
  "READ-ONLY live Production latest signed Production baseline, source+main-CI, auth, Hyperdrives, G04-v17 Neon70 and existing K2 backup",
  "OFFLINE build reviewed permanent canonical JS for both Stage and Production; byte-identical with route ON (NO PROVIDER WRITE)",
  "Upload single NEW Production Worker version WITHOUT changing traffic; recheck every binding (NO STAGE)",
  "Immutable pre-deploy source/live fence; deploy ONLY checked Production version to 100%; smoke and URL ON",
  "Sign independent Permanent Production-only LIVE receipt; user Fachabnahme and Stage mirroring still separate",
];
const uuid=x=>typeof x==="string"&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(x);
function legacyTrust(x){
  stop(keys(x,["deploymentId","runId","workflowId","sourceSha","activeWorkerVersion"])&&
    [x.deploymentId,x.runId,x.workflowId].every(id)&&hex(x.sourceSha,40)&&uuid(x.activeWorkerVersion),"invalid independent legacy anchor");
  return {...x};
}
// Canonical hash of the full payload, not a purported hash of the Worker bytes.
function canonicalJson(x){
  if(Array.isArray(x))return x.map(canonicalJson);
  if(object(x))return Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonicalJson(x[k])]));
  return x;
}
function legacyDeployment(rows,p){
  stop(Array.isArray(rows)&&rows.length===1,"missing latest legacy deployment");
  const row=rows[0],v=payload(row);
  stop(row?.id===p.deploymentId&&row.environment===ENV&&bot(row.creator)&&row.sha===p.sourceSha&&
    object(v)&&v.kind==="ulc-permanent-production-worker-live"&&v.mainSha===p.sourceSha&&
    v.runId===p.runId&&v.productionVersion===p.activeWorkerVersion&&uuid(v.priorProductionVersion)&&
    v.priorProductionVersion!==v.productionVersion&&uuid(v.stageVersion)&&v.stageUnchanged===true&&
    v.databaseWrites===0&&v.roleChanges===0&&v.secretChanges===0&&v.stageTrafficChanges===0&&
    v.prodIngressWorkersDev===true&&v.sourceMode==="canonical-protected-one-worker"&&
    hex(v.sourceReviewedSha,40)&&hex(v.bundleDigest,64)&&id(v.existingBackupRunId),"latest legacy record differs from independently selected anchor");
  time(row.created_at);
  return {deploymentId:row.id,sourceSha:row.sha,runId:v.runId,activeWorkerVersion:v.productionVersion,
    createdAt:row.created_at,legacyPayloadSha256:digest(canonicalJson(v)),legacyBundleDigest:v.bundleDigest};
}
function legacyStatus(rows,latest,now){
  stop(Array.isArray(rows)&&rows.length===1,"missing latest legacy status");
  const s=rows[0],created=time(s?.created_at);
  // Old writer does not set log_url. Do not invent a link or accept a foreign one.
  stop(id(s.id)&&s.state==="success"&&bot(s.creator)&&s.environment===ENV&&s.environment_url===LIVE_URL&&
    s.description==="Permanent Production-only technical LIVE PASS; awaiting Fachabnahme"&&
    (s.log_url===undefined||s.log_url===null||s.log_url===""||s.log_url==="https://github.com/"+REPO+"/actions/runs/"+latest.runId)&&
    created>=time(latest.createdAt)&&created<=now,"latest legacy status not successful");
  return {statusId:s.id,createdAt:s.created_at};
}
/** Pure inspection for fixtures. Never authenticates caller JSON. */
export function inspectLegacyTransitionLedger({trust,deployments,statuses,run,jobs,now}){
  const p=legacyTrust(trust);
  stop(Number.isSafeInteger(now)&&now>0,"invalid legacy observation clock");
  const legacy=legacyDeployment(deployments,p),status=legacyStatus(statuses,legacy,now);
  const proof=runSummary({run,inventory:jobs,runId:p.runId,
    rule:{workflowId:p.workflowId,event:"workflow_dispatch",actor:"martinirrgeher-cloud",jobs:[{name:"production-only-worker",steps:LEGACY_STEPS}]},
    signer:{controllerSha:p.sourceSha,workflowPath:LEGACY_WORKFLOW},now});
  stop(jobs.total_count===1&&time(legacy.createdAt)>=time(run.created_at)&&
    time(status.createdAt)<=time(run.updated_at)+999,"legacy receipt outside successful release run");
  return freeze({format:"ulc-legacy-transition-ledger-v1",legacy,status,run:proof,legacyLedgerReadVerified:false,allowsRelease:false,deploymentAuthorized:false});
}
/** Actual fixed, bounded GETs. No external records, callbacks or clock.
 * Latest-only, no historical fallback. Re-read status/latest after run proof.
 */
export async function readLegacyTransitionLedger({trust,token}){
  const p=legacyTrust(trust),read=reader(token),list="/deployments?environment="+encodeURIComponent(ENV)+"&per_page=1&page=1";
  const getStatuses=()=>read("/deployments/"+p.deploymentId+"/statuses?per_page=1&page=1");
  const deployments=await read(list);legacyDeployment(deployments,p);
  const [statuses,run,jobs]=await Promise.all([getStatuses(),read("/actions/runs/"+p.runId),read("/actions/runs/"+p.runId+"/jobs?per_page=100&page=1")]);
  const first=inspectLegacyTransitionLedger({trust:p,deployments,statuses,run,jobs,now:Date.now()});
  const finalDeployments=await read(list);legacyDeployment(finalDeployments,p);
  const last=inspectLegacyTransitionLedger({trust:p,deployments:finalDeployments,statuses:await getStatuses(),run,jobs,now:Date.now()});
  stop(digest(first)===digest(last),"legacy record or status drift");
  return freeze({...last,legacyLedgerReadVerified:true});
}

// N4.4e: exact independently approved signer run/job evidence for the
// separate legacy anchor and complete public-upload build subjects.
function signingTrust(prepared){
  return {
    legacy:{anchorSha256:prepared.legacy.subjectSha256,signer:prepared.legacy.signer.identity,signerRunId:prepared.legacy.signer.runId},
    build:{targetSha256:prepared.build.predicate.targetSha256,buildSigner:prepared.build.signer.identity,maxBuildAgeMs:prepared.maxBuildAgeMs}
  };
}
function inspectSignerRun({prepared,legacy,build,records,now}){
  const lp=prepared.legacy.predicate,bp=prepared.build.predicate;
  stop(legacy.anchorSha256===lp.anchorSha256&&legacy.signerRunId===lp.runId&&legacy.observedAt===lp.observedAt,"legacy signed predicate differs from prepared input");
  const {buildEvidenceSha256,...candidate}=build.candidate;
  stop(hex(buildEvidenceSha256,64)&&isDeepStrictEqual({kind:bp.kind,...candidate,...build.build},bp),"build signed predicate differs from prepared input");
  stop(time(lp.observedAt)<=now&&now-time(lp.observedAt)<=prepared.maxBuildAgeMs&&time(bp.issuedAt)<=now&&now<time(bp.expiresAt),"signing input expired during readback");
  const check=(kind,claimedAt)=>{
    const s=prepared[kind].signer,{run,inventory}=records[kind];
    const coordinated=isCoordinatedReleaseSigner(s),skipped=expectedSkippedSigningJobs(s);
    const {skippedJobs,...rawRule}=s.rule,rule=runRule(rawRule,true);
    const summary=runSummary({run,inventory,runId:s.runId,rule,signer:s.identity,claimedAt,now});
    // Exact inventory: only the independently pinned non-signing modes may
    // be skipped. The claim time must be inside the approved reservation
    // step for coordinated signing, or the legacy single signing step.
    stop(inventory.jobs.length===rule.jobs.length+skipped.length&&inventory.jobs.every(j=>skipped.includes(j.name)?
      j.conclusion==="skipped"&&Array.isArray(j.steps)&&j.steps.length===0:
      rule.jobs.some(x=>x.name===j.name)&&j.conclusion==="success"),"unexpected signer job inventory");
    if(coordinated)stop(run.actor?.id===237611517&&run.actor.type==="User"&&run.triggering_actor?.login===rule.actor&&run.triggering_actor.id===237611517&&run.triggering_actor.type==="User","foreign signer triggering actor");
    const j=inventory.jobs.find(j=>j.name===s.signingJob);
    // The pinned claims are created during the approved reservation step,
    // not retroactively during the two later attestation action steps.
    const step=j.steps.find(x=>x.name===(coordinated?s.approvalStep:s.signingStep));
    const start=time(step.started_at),end=time(step.completed_at),claim=time(claimedAt);
    const jobStart=time(j.started_at),jobEnd=time(j.completed_at);
    stop(time(run.created_at)<=jobStart&&jobStart<=start&&start<=claim&&claim<=end+999&&
      start<=end&&end<=jobEnd&&jobEnd<=time(run.updated_at)+999&&jobEnd<=now,"signature claim outside approved signing step");
    if(coordinated){
      let previousEnd=end,previousNumber=step.number;
      for(const name of ["Attest approved legacy anchor","Attest approved public build"]){
        const matches=j.steps.filter(x=>x.name===name);
        stop(matches.length===1,"missing or duplicate coordinated signature step");
        const signed=matches[0],signedStart=time(signed.started_at),signedEnd=time(signed.completed_at);
        stop(signed.status==="completed"&&signed.conclusion==="success"&&id(signed.number)&&signed.number>previousNumber&&
          previousEnd<=signedStart&&signedStart<=signedEnd&&signedEnd<=jobEnd,"coordinated signature chronology mismatch");
        previousEnd=signedEnd;previousNumber=signed.number;
      }
    }
    return {...summary,signingJobId:j.id,signingStep:s.signingStep};
  };
  return freeze({format:"ulc-n44e-signer-evidence-v1",policySha256:prepared.policySha256,
    legacyAnchorSha256:lp.anchorSha256,workerArtifactSha256:bp.workerArtifactSha256,buildEvidenceSha256,
    legacyRun:check("legacy",lp.observedAt),buildRun:check("build",bp.issuedAt),
    policyAuthenticated:false,signatureVerified:false,runEvidenceVerified:false,latestLegacyLedgerVerified:false,
    allowsRelease:false,deploymentAuthorized:false});
}

/** Synthetic CLI/REST records have no authenticity authority. */
export function inspectPreparedSigningEvidence({inputs,legacyResult,buildResult,records,now}){
  const prepared=prepareSigningInputs({...inputs,now}),trust=signingTrust(prepared);
  const legacy=inspectReleasePredecessorAttestation({subjectBytes:inputs.legacyAnchorBytes,result:legacyResult,trust:trust.legacy,now});
  const build=inspectStandaloneBuildAttestation({artifactBytes:inputs.artifact,buildResult,trust:trust.build,now});
  return inspectSignerRun({prepared,legacy,build,records,now});
}
/** Future read-only protected adapter. No injected trust verdict, HTTP client,
 * clock, signature output or signing command. The independent policy pin
 * still needs protected provisioning; this is not ledger or release approval.
 */
export async function verifyPreparedSigningEvidence({inputs,legacyBundleBytes,buildBundleBytes,token,dispatchReceipt}){
  const prepared=prepareSigningInputs({...inputs,now:Date.now()}),trust=signingTrust(prepared);
  const legacy=verifyReleasePredecessorAttestation({subjectBytes:inputs.legacyAnchorBytes,bundleBytes:legacyBundleBytes,trust:trust.legacy});
  const build=verifyStandaloneBuildAttestation({artifactBytes:inputs.artifact,buildBundleBytes,trust:trust.build});
  const read=reader(token);
  const readRun=async runId=>{
    const [run,inventory]=await Promise.all([read("/actions/runs/"+runId),read("/actions/runs/"+runId+"/jobs?per_page=100&page=1")]);
    return {run,inventory};
  };
  const [legacyRecords,buildRecords]=await Promise.all([readRun(prepared.legacy.signer.runId),readRun(prepared.build.signer.runId)]);
  const evidence=inspectSignerRun({prepared,legacy,build,records:{legacy:legacyRecords,build:buildRecords},now:Date.now()});
  if(dispatchReceipt!==undefined){
    const title='ULC-N4-RELEASE-SIGN:'+prepared.legacy.signer.identity.controllerSha+':'+dispatchReceipt.intentSha256+(dispatchReceipt.preparationRunId!==undefined?':'+dispatchReceipt.preparationRunId+':'+dispatchReceipt.candidatePackageSha256:'');
    stop(dispatchReceipt.format==='ulc-n46-dispatch-receipt-v1'&&isCoordinatedReleaseSigner(prepared.legacy.signer)&&
      createHash('sha256').update(title).digest('hex')===dispatchReceipt.dispatchSha256&&
      [legacyRecords.run,buildRecords.run].every(run=>run.display_title===title&&run.created_at===dispatchReceipt.createdAt&&run.actor.id===dispatchReceipt.ownerId)&&
      evidence.legacyRun.signingJobId===dispatchReceipt.legacyJobId&&evidence.buildRun.signingJobId===dispatchReceipt.buildJobId,'dispatch receipt readback');
  }
  return freeze({...evidence,signatureVerified:true,runEvidenceVerified:true});
}

// N4.4g future protected delivery. No injected HTTP, clock, env, token,
// approval record or trust verdict; no network writes. A point-in-time
// authenticated read is not durable consumption or a pre-mutation fence.
export async function readProtectedSigningApproval({legacyObservation,artifact,productionConfig}){
  const environment=snapshotSigningApprovalEnvironment(process.env),channel=readSigningApprovalChannel(environment);
  stop(channel.format==="ulc-n45-approval-channel-v2","digest-only approval required");
  stop(Buffer.isBuffer(artifact)&&artifact.length>0&&artifact.length<=32*1024*1024&&
    Buffer.isBuffer(legacyObservation?.subjectBytes)&&legacyObservation.subjectBytes.length>0&&legacyObservation.subjectBytes.length<=65536,"signing approval input sizes");
  const inputs={artifact:Buffer.from(artifact),productionConfig:structuredClone(productionConfig),
    legacyObservation:{...structuredClone(legacyObservation),subjectBytes:Buffer.from(legacyObservation.subjectBytes)}};
  const read=reader(process.env.GH_TOKEN),path="/issues/"+channel.issueNumber;
  const list=()=>read(path+"/comments?per_page=100&page=1");
  const [firstIssue,firstComments]=await Promise.all([read(path),list()]);
  const first=inspectSigningApprovalCandidate({environment,issue:firstIssue,comments:firstComments,inputs,now:Date.now()});
  const getRun=async runId=>{
    stop(id(runId),"invalid signer run ID");
    const [run,inventory]=await Promise.all([read("/actions/runs/"+runId),read("/actions/runs/"+runId+"/jobs?per_page=100&page=1")]);
    return {run,inventory};
  };
  const lp=first.policy.legacySigner,bp=first.policy.buildSigner;
  const legacyPromise=getRun(lp.runId),buildPromise=lp.runId===bp.runId?legacyPromise:getRun(bp.runId);
  const [legacy,build]=await Promise.all([legacyPromise,buildPromise]);
  const [directComment,lastIssue,lastComments]=await Promise.all([read("/issues/comments/"+first.receipt.commentId),read(path),list()]);
  const result=inspectSigningApprovalDelivery({environment,firstIssue,firstComments,directComment,lastIssue,lastComments,records:{legacy,build},inputs,now:Date.now()});
  return freeze({...result,approvalReadVerified:true,activeRunReadVerified:true});
}

/** Authenticated read of the owner dispatch instead of a post-start secret.
 * Double-read the actual run/job inventory; candidate data cannot choose a
 * different run or substitute an approval result.
 */
export async function readProtectedDispatchApproval({legacyObservation,artifact,productionConfig}){
  const environment={...snapshotSigningApprovalEnvironment(process.env),ULC_N4_RELEASE_SIGNING_CONFIRMATION:process.env.ULC_N4_RELEASE_SIGNING_CONFIRMATION};
  const runId=Number(environment.GITHUB_RUN_ID);
  stop(id(runId)&&String(runId)===environment.GITHUB_RUN_ID&&environment.GITHUB_JOB==='n4-release-signing','dispatch run ID');
  stop(Buffer.isBuffer(artifact)&&artifact.length>0&&artifact.length<=32*1024*1024&&
    Buffer.isBuffer(legacyObservation?.subjectBytes)&&legacyObservation.subjectBytes.length>0&&legacyObservation.subjectBytes.length<=65536,'dispatch input sizes');
  const inputs={artifact:Buffer.from(artifact),productionConfig:structuredClone(productionConfig),
    legacyObservation:{...structuredClone(legacyObservation),subjectBytes:Buffer.from(legacyObservation.subjectBytes)}};
  const read=reader(process.env.GH_TOKEN),get=async()=>{
    const [run,inventory]=await Promise.all([read('/actions/runs/'+runId),read('/actions/runs/'+runId+'/jobs?per_page=100&page=1')]);
    return {run,inventory};
  };
  const first=await get(),last=await get(),now=Date.now();
  const a=inspectCoordinatedDispatchApproval({environment,records:first,inputs,now}),
    b=inspectCoordinatedDispatchApproval({environment,records:last,inputs,now});
  stop(isDeepStrictEqual(a,b),'dispatch receipt drift');
  return freeze({...b,approvalReadVerified:true,activeRunReadVerified:true});
}
