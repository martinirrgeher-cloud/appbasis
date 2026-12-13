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
} from "./ulc-linz-k04-canonical-release-adapter.mjs";

export const B31_WORKFLOW="ulc-linz-stage-worker-update.yml";
export const B31_EVIDENCE="ulc-linz-stage-current-evidence";
export const B31_STATUS="ULC B31 Stage-only canonical live PASS; Production unchanged";
export const B31_ACTIONS=Object.freeze(["release","rollback"]);
export const B31_STAGE=K04_STAGE_WORKER;
export const B31_PRODUCTION=K04_PRODUCTION_WORKER;
export const B31_STAGE_URL=K04_STAGE_URL;
export const B31_PRODUCTION_URL=K04_PRODUCTION_URL;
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
  const s=assertK04ProtectedBindings("stage",stage);
  const p=assertK04ProtectedBindings("production",production);
  must(new Set([s.applicationHyperdriveId,s.securityHyperdriveId,
    p.applicationHyperdriveId,p.securityHyperdriveId]).size===4,
    "Stage and Production must have four distinct Hyperdrives");
  return Object.freeze({stage:s,production:p});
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
    ["release","rollback","legacy-p05"].includes(target.mode)&&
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
