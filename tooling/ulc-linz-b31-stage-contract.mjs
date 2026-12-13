/**
 * B31 permanent Stage-only admission contracts.
 *
 * Pure: no GitHub, Cloudflare, database, filesystem or process writes.
 * Provider identities and receipts MUST be authenticated by the Stage runner
 * before entering these checks. This file does not create authorization.
 */
import {createHash} from "node:crypto";
import {
  assertK04ProtectedBindings,
  K04_STAGE_WORKER,K04_PRODUCTION_WORKER,
  K04_STAGE_URL,K04_PRODUCTION_URL,
  K04_STAGE_CALENDAR_RESTORE_GO,
  renderK04StageCalendarRestoreConfig,renderK04CanonicalWorkerConfigs,
} from "./ulc-linz-k04-canonical-release-adapter.mjs";
import {
  K04_FIX_EVIDENCE,K04_FIX_WORKFLOW,K04_RECOVERY_DEPLOYMENT,
  K04_RECOVERY_STAGE_VERSION,
} from "./ulc-linz-k04-stage-fix-contract.mjs";

export const B31_WORKFLOW="ulc-linz-stage-worker-update.yml";
export const B31_EVIDENCE="ulc-linz-stage-current-evidence";
export const B31_STATUS="ULC B31 Stage-only canonical live PASS; Production unchanged";
export const B31_ACTIONS=Object.freeze(["release","rollback"]);
export const B31_STAGE=K04_STAGE_WORKER;
export const B31_PRODUCTION=K04_PRODUCTION_WORKER;
export const B31_STAGE_URL=K04_STAGE_URL;
export const B31_PRODUCTION_URL=K04_PRODUCTION_URL;
/** Exact independently successful K04 Stage calendar activation, 12 Dec 2026.
 * This is a one-time bootstrap allowance, NOT generic trust in old workflows.
 */
export const B31_K04_BOOTSTRAP=Object.freeze({
  evidenceId:8491716762,runId:48946323287,
  sha:"eb355c3cfabe5ae65920cd1d50abcd428817614f",
  stageVersion:"8df35efa-7853-4da7-8b4e-13c62faa5308",
  status:"K04 Stage FIX technical LIVE PASS; awaiting group-calendar user test",
});
const SHA=/^[a-f0-9]{40}$/;
const VERSION=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const DIGEST=/^[a-f0-9]{64}$/;
const object=value=>value!==null&&typeof value==="object"&&!Array.isArray(value);
const stop=reason=>{throw Error("B31 STAGE STOP: "+reason);};
const must=(yes,why)=>{if(!yes)stop(why);};
const integer=value=>Number.isSafeInteger(value)&&value>0;
const one=(items,name,type)=>{
  must(Array.isArray(items),"bindings unavailable");
  const matches=items.filter(x=>x.name===name&&x.type===type);
  must(matches.length===1,"required unambiguous binding "+name);
  return matches[0];
};
export function assertB31Session(env){
  const mode=env?.B31_ACTION, expected=env?.B31_EXPECTED_MAIN_SHA;
  must(B31_ACTIONS.includes(mode)&&
    env?.GITHUB_EVENT_NAME==="workflow_dispatch"&&
    env?.GITHUB_REPOSITORY==="martinirrgeher-cloud/appbasis"&&
    env?.GITHUB_REF==="refs/heads/main"&&
    env?.GITHUB_RUN_ATTEMPT==="1"&&
    integer(Number(env?.GITHUB_RUN_ID))&&
    SHA.test(env?.GITHUB_SHA||"")&&
    expected===env.GITHUB_SHA&&
    env?.GITHUB_WORKFLOW_REF?.endsWith(
      "/"+B31_WORKFLOW+"@refs/heads/main")&&
    env?.B31_GO===(mode==="release"?
      "ULC-B31-STAGE-RELEASE":"ULC-B31-STAGE-ROLLBACK")&&
    !env?.B31_EXPECTED_STAGE_VERSION&&
    !env?.B31_TARGET_EVIDENCE_ID,
    "explicit exact-main first-attempt Stage-only operator confirmation invalid");
  // Stage version and predecessor evidence are always provider/receipt-derived.
  return Object.freeze({mode,sourceSha:env.GITHUB_SHA,
    expectedStageVersion:null,targetEvidenceId:null});
}
export function assertB31WorkerRoutes(stage,production){
  for(const [w,name] of [[stage,B31_STAGE],[production,B31_PRODUCTION]]){
    must(w?.success===true&&w.result?.name===name&&
      w.result?.subdomain?.enabled===true&&
      w.result.subdomain.previews_enabled===false&&
      Array.isArray(w.result.references?.domains)&&
      w.result.references.domains.length===0,
      "untrusted Worker route or subdomain "+name);
  }
  return true;
}
export function assertB31Bindings(stage,production){
  // K04 legitimately activated the preview calendar after the earlier P05
  // deployment. Preserve exact existing bindings; NEVER rewrite the live
  // calendar flag from enabled to t19-stage-protected just to pass an old gate.
  const flag=one(stage,"APPBASIS_REGISTRATION_CALENDAR_V17","plain_text").text;
  must(flag==="t19-stage-protected"||flag==="enabled",
    "unrecognized Stage calendar activation; no implicit downgrade");
  const baseline=flag==="enabled"?stage.map(x=>
    x.name==="APPBASIS_REGISTRATION_CALENDAR_V17"
      ?{...x,text:"t19-stage-protected"}:x):stage;
  const s=assertK04ProtectedBindings("stage",baseline);
  const p=assertK04ProtectedBindings("production",production);
  must(new Set([s.applicationHyperdriveId,s.securityHyperdriveId,
    p.applicationHyperdriveId,p.securityHyperdriveId,
  ].map(x=>x)).size===4,
    "Stage and Production must have four distinct Hyperdrives");
  return Object.freeze({stage:s,production:p,calendarFlag:flag});
}
/**
 * Render the same proven canonical config, preserving the *observed* Stage
 * calendar state rather than accidentally turning K04's enabled state off.
 * This only compiles local config; the runner owns all provider/GO admission.
 */
export function renderB31CanonicalConfigs({
  buildSha,stageBindings,productionBindings
}={}){
  const checked=assertB31Bindings(stageBindings,productionBindings);
  const oldMode=stageBindings.map(x=>
    x.name==="APPBASIS_REGISTRATION_CALENDAR_V17"
      ?{...x,text:"t19-stage-protected"}:x);
  const baseline=renderK04CanonicalWorkerConfigs({
    buildSha,stageBindings:oldMode,productionBindings});
  const result=checked.calendarFlag==="enabled"?
    renderK04StageCalendarRestoreConfig({
      configs:baseline,operatorGo:K04_STAGE_CALENDAR_RESTORE_GO,
    }):baseline;
  must(result.stage.vars.APPBASIS_REGISTRATION_CALENDAR_V17===
    checked.calendarFlag&&result.production===baseline.production,
    "canonical candidate must preserve exact existing Stage calendar state");
  return result;
}
export function bindingFingerprint(rows){
  must(Array.isArray(rows)&&rows.length>0&&rows.every(x=>
    object(x)&&typeof x.name==="string"&&typeof x.type==="string"),
  "untrusted binding inventory");
  must(new Set(rows.map(x=>x.name)).size===rows.length,
    "ambiguous duplicate binding");
  // Never fingerprint or persist secret *values*. normalized provider
  // inventories may contain secret_text type/name, not the secret itself.
  must(rows.every(x=>x.type!=="secret_text"||!Object.hasOwn(x,"text")||x.text===null),
    "refusing to serialize a secret value");
  return createHash("sha256").update(JSON.stringify(
    [...rows].sort((a,b)=>a.name.localeCompare(b.name))
      .map(x=>[x.name,x.type,x.type==="hyperdrive"?x.id:
        x.type==="plain_text"?x.text:null]))).digest("hex");
}
/** Authenticate the actual last successful K04 Stage-only calendar switch.
 * Required only until B31 has its own successful Stage evidence chain.
 * All inputs are read from authenticated GitHub and live Cloudflare APIs.
 */
export function assertB31K04BootstrapEvidence({
  deployment,status,run,jobs,stageVersion,stageBindings
}={}){
  const pinned=B31_K04_BOOTSTRAP;
  let p=deployment?.payload;
  if(typeof p==="string"){try{p=JSON.parse(p);}catch{stop("K04 payload JSON invalid");}}
  const succeeded=Array.isArray(status)&&status.length===1&&status[0];
  const job=jobs?.jobs?.[0];
  must(deployment?.id===pinned.evidenceId&&
    deployment.environment===K04_FIX_EVIDENCE&&
    deployment.sha===pinned.sha&&
    deployment.creator?.login==="github-actions[bot]"&&
    succeeded?.creator?.login==="github-actions[bot]"&&
    succeeded.state==="success"&&
    succeeded.description===pinned.status&&
    succeeded.environment_url===B31_STAGE_URL&&
    object(p)&&p.kind==="k04-stage-fix-live"&&
    p.mainSha===pinned.sha&&p.runId===pinned.runId&&
    p.stageVersion===pinned.stageVersion&&
    p.previousStageVersion===K04_RECOVERY_STAGE_VERSION&&
    p.recoveryEvidenceId===K04_RECOVERY_DEPLOYMENT&&
    p.calendarFlag==="enabled"&&p.G04Readiness===true&&
    p.productionUnchanged===true&&p.databaseWrites===0&&
    p.permissionChanges===0&&DIGEST.test(p.bundleDigest||"")&&
    VERSION.test(p.productionVersion||"")&&
    run?.id===pinned.runId&&run.event==="workflow_dispatch"&&
    run.path===".github/workflows/"+K04_FIX_WORKFLOW&&
    run.head_sha===pinned.sha&&run.run_attempt===1&&
    run.head_branch==="main"&&
    run.status==="completed"&&run.conclusion==="success"&&
    jobs?.total_count===1&&jobs.jobs?.length===1&&
    job?.run_id===pinned.runId&&
    job.name==="ulc-k04-stage-fix-only"&&
    job.status==="completed"&&job.conclusion==="success"&&
    job.run_attempt===1&&
    stageVersion===pinned.stageVersion&&
    one(stageBindings,"APPBASIS_BUILD_SHA","plain_text").text===pinned.sha&&
    one(stageBindings,"APPBASIS_REGISTRATION_CALENDAR_V17","plain_text").text==="enabled",
    "K04 calendar-enabled Stage does not match exact signed successful release");
  return Object.freeze({
    mode:"k04-stage-fix",workerIdentity:"canonical",
    evidenceId:pinned.evidenceId,previousEvidenceId:null,success:true,
    toStageVersion:pinned.stageVersion,toBuildSha:pinned.sha,
    sourceDigest:p.bundleDigest,
    stageBindingsDigest:bindingFingerprint(stageBindings),
    stageTrafficPercent:100,productionUnchanged:true,
    calendarFlag:"enabled",
  });
}
export function assertB31CandidateBindings({before,after,sha}={}){
  must(SHA.test(sha||"")&&Array.isArray(before)&&Array.isArray(after),
    "canonical candidate identity missing");
  const expected=before.map(x=>x.name==="APPBASIS_BUILD_SHA"?
    {...x,text:sha}:x);
  must(one(after,"APPBASIS_BUILD_SHA","plain_text").text===sha&&
    JSON.stringify([...after].sort((a,b)=>a.name.localeCompare(b.name)))===
    JSON.stringify([...expected].sort((a,b)=>a.name.localeCompare(b.name))),
    "candidate changed Stage bindings beyond reviewed build SHA");
  return true;
}
export function assertB31ImmutableLive(before,after,{allowStageVersion=null}={}){
  must(object(before)&&object(after)&&
    VERSION.test(before.stageVersion||"")&&
    VERSION.test(before.productionVersion||"")&&
    after.productionVersion===before.productionVersion&&
    after.stageVersion===(allowStageVersion||before.stageVersion)&&
    bindingFingerprint(after.productionBindings)===
      bindingFingerprint(before.productionBindings)&&
    (allowStageVersion?
      true:bindingFingerprint(after.stageBindings)===
        bindingFingerprint(before.stageBindings)),
    "live Worker versions or immutable bindings changed");
  return true;
}
export function assertB31RollbackTarget({
  current,previous,target,actualTargetBindings,
  actualTargetBuildSha,previewCompatible
}={}){
  must(object(current)&&object(previous)&&object(target)&&
    integer(current.evidenceId)&&integer(previous.evidenceId)&&
    target.evidenceId===previous.evidenceId&&
    current.previousEvidenceId===previous.evidenceId&&
    current.toStageVersion!==previous.toStageVersion&&
    target.toStageVersion===previous.toStageVersion&&
    VERSION.test(current.toStageVersion||"")&&
    VERSION.test(target.toStageVersion||"")&&
    SHA.test(target.toBuildSha||"")&&
    actualTargetBuildSha===target.toBuildSha&&
    target.success===true&&current.success===true&&
    ["release","rollback","legacy-p05","k04-stage-fix"].includes(target.mode)&&
    ["canonical","legacy-p05"].includes(target.workerIdentity)&&
    (target.mode!=="release"||target.workerIdentity==="canonical")&&
    target.stageTrafficPercent===100&&
    target.productionUnchanged===true&&
    previewCompatible===true&&
    DIGEST.test(target.stageBindingsDigest||"")&&
    bindingFingerprint(actualTargetBindings)===target.stageBindingsDigest,
    "rollback target not immediately previous, signed, healthy and compatible");
  return true;
}
export function makeB31Receipt({
  mode,runId,runSha,fromStageVersion,toStageVersion,toBuildSha,
  sourceDigest,previousEvidenceId,targetEvidenceId,productionVersion,
  stageBindingsDigest,previewCompatibilityEvidence,
  fromStageBuildSha,fromStageBindingsDigest,workerIdentity
}={}){
  must(B31_ACTIONS.includes(mode)&&
    ["canonical","legacy-p05"].includes(workerIdentity)&&
    (mode!=="release"||workerIdentity==="canonical")&&integer(runId)&&
    SHA.test(runSha||"")&&VERSION.test(fromStageVersion||"")&&
    VERSION.test(toStageVersion||"")&&toStageVersion!==fromStageVersion&&
    SHA.test(toBuildSha||"")&&DIGEST.test(sourceDigest||"")&&
    DIGEST.test(stageBindingsDigest||"")&&
    VERSION.test(productionVersion||"")&&
    (previousEvidenceId===null||integer(previousEvidenceId))&&
    (mode==="release"?targetEvidenceId===null:
      integer(targetEvidenceId)&&
      targetEvidenceId!==previousEvidenceId)&&
    SHA.test(fromStageBuildSha||"")&&DIGEST.test(fromStageBindingsDigest||"")&&
    previewCompatibilityEvidence==="stage-v3-70-readonly",
    "invalid B31 Stage receipt claims");
  return Object.freeze({schema:1,mode,workerIdentity,runId,runAttempt:1,
    runSha,headSha:runSha,fromStageVersion,toStageVersion,toBuildSha,
    sourceDigest,previousEvidenceId,targetEvidenceId,
    fromStageBuildSha,fromStageBindingsDigest,
    observedProductionVersion:productionVersion,stageBindingsDigest,
    previewCompatibilityEvidence,smokePassed:true,
    stageTrafficPercent:100,productionUnchanged:true});
}
export function normalizeB31Evidence(deployment,status){
  let p=deployment?.payload;
  if(typeof p==="string"){try{p=JSON.parse(p);}catch{stop("invalid deployment payload");}}
  must(deployment?.environment===B31_EVIDENCE&&
    deployment?.creator?.login==="github-actions[bot]"&&
    status?.creator?.login==="github-actions[bot]"&&
    status.state==="success"&&status.description===B31_STATUS&&
    status.environment_url===B31_STAGE_URL&&
    integer(deployment?.id)&&SHA.test(deployment?.sha||"")&&
    object(p)&&p.schema===1&&p.headSha===deployment.sha&&
    p.runSha===deployment.sha&&p.runAttempt===1&&
    B31_ACTIONS.includes(p.mode)&&
    ["canonical","legacy-p05"].includes(p.workerIdentity)&&
    (p.mode!=="release"||p.workerIdentity==="canonical")&&
    integer(p.runId)&&
    VERSION.test(p.fromStageVersion||"")&&
    VERSION.test(p.toStageVersion||"")&&
    p.fromStageVersion!==p.toStageVersion&&
    SHA.test(p.toBuildSha||"")&&
    DIGEST.test(p.sourceDigest||"")&&
    DIGEST.test(p.stageBindingsDigest||"")&&
    SHA.test(p.fromStageBuildSha||"")&&
    DIGEST.test(p.fromStageBindingsDigest||"")&&
    VERSION.test(p.observedProductionVersion||"")&&
    (p.previousEvidenceId===null||integer(p.previousEvidenceId))&&
    (p.mode==="release"?p.targetEvidenceId===null:
      integer(p.targetEvidenceId))&&
    p.previewCompatibilityEvidence==="stage-v3-70-readonly"&&
    p.smokePassed===true&&p.productionUnchanged===true&&
    p.stageTrafficPercent===100,
    "untrusted B31 release evidence");
  return Object.freeze({...p,evidenceId:deployment.id,
    success:true,sha:deployment.sha,productionVersion:p.observedProductionVersion,
    stageVersion:p.toStageVersion});
}
