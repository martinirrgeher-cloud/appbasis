/**
 * K04 FIX: pure, provider-free admission for a NEW manual STAGE-only release.
 * This module never deploys Workers, calls an API, changes SQL, or grants GO.
 * It authenticates exact signed Recovery ancestry and one permitted binding
 * change before/after any future separately approved Stage-only deploy.
 */
import {
  K04_STAGE_CALENDAR_RESTORE_GO,K04_STAGE_WORKER,K04_PRODUCTION_WORKER,
  K04_STAGE_URL,K04_PRODUCTION_URL,
} from "./ulc-linz-k04-canonical-release-adapter.mjs";

export const K04_FIX_WORKFLOW="ulc-linz-k04-stage-fix-release.yml";
export const K04_FIX_GO=K04_STAGE_CALENDAR_RESTORE_GO;
export const K04_FIX_EVIDENCE="ulc-linz-k04-stage-fix-evidence";
export const K04_RECOVERY_EVIDENCE="ulc-linz-k04-canonical-stage-evidence";
export const K04_RECOVERY_RUN=48887405981;
export const K04_RECOVERY_DEPLOYMENT=8484632828;
export const K04_RECOVERY_SHA="f0bf326b2a690c814ff01935b2d3de47ce67da1e";
export const K04_RECOVERY_STAGE_VERSION="bfbe344e-ee2a-4aef-b894-14982c868b0f";
const SHA=/^[a-f0-9]{40}$/;
const HEX64=/^[a-f0-9]{64}$/;
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const must=(v,why)=>{if(!v)throw Error("ULC K04 STAGE FIX STOP: "+why);};
const object=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);

export function assertK04FixOperator(env) {
  must(env?.GITHUB_EVENT_NAME==="workflow_dispatch"&&
    env?.GITHUB_REPOSITORY==="martinirrgeher-cloud/appbasis"&&
    env?.GITHUB_REF==="refs/heads/main"&&
    env?.GITHUB_RUN_ATTEMPT==="1"&&
    SHA.test(env?.GITHUB_SHA||"")&&
    /^[1-9]\d*$/.test(env?.GITHUB_RUN_ID||"")&&
    env?.GITHUB_WORKFLOW_REF?.endsWith(
      "/"+K04_FIX_WORKFLOW+"@refs/heads/main")&&
    env?.CANONICAL_STAGE_FIX_GO===K04_FIX_GO,
    "only separately approved first-attempt STAGE-only manual main release");
  return true;
}

/**
 * Require the immutable, independently signed successful K04 Recovery.
 * The old failed K04 run and earlier T52/T54 receipts are not release input.
 */
export function assertK04SignedRecovery({deployment,status,run,
  stageVersion,productionVersion,stageBindings}={}) {
  const payload=typeof deployment?.payload==="string"
    ?JSON.parse(deployment.payload):deployment?.payload;
  const build=stageBindings?.filter(x=>x.name==="APPBASIS_BUILD_SHA"&&
    x.type==="plain_text");
  must(object(deployment)&&deployment.id===K04_RECOVERY_DEPLOYMENT&&
    deployment.environment===K04_RECOVERY_EVIDENCE&&
    deployment.sha===K04_RECOVERY_SHA&&
    object(payload)&&payload.kind==="k04-canonical-stage-live"&&
    payload.mainSha===K04_RECOVERY_SHA&&
    payload.runSha===K04_RECOVERY_SHA&&
    payload.runId===K04_RECOVERY_RUN&&
    payload.recoveryOfFailedRunId===48876816148&&
    payload.stageVersion===K04_RECOVERY_STAGE_VERSION&&
    payload.stageBuildSha===K04_RECOVERY_SHA&&
    UUID.test(payload.productionVersion||"")&&
    payload.productionUnchanged===true&&
    HEX64.test(payload.sourceDigest||"")&&
    HEX64.test(payload.bundleDigest||"")&&
    payload.stageVersion===stageVersion&&
    payload.productionVersion===productionVersion&&
    Array.isArray(status)&&status.length===1&&
    status[0].state==="success"&&
    object(run)&&run.id===K04_RECOVERY_RUN&&
    run.event==="workflow_dispatch"&&
    run.path===".github/workflows/ulc-linz-k04-canonical-stage-recovery.yml"&&
    run.head_sha===K04_RECOVERY_SHA&&run.run_attempt===1&&
    run.status==="completed"&&run.conclusion==="success"&&
    build?.length===1&&build[0].text===K04_RECOVERY_SHA,
    "current Stage is not EXACT immutable successful signed K04 recovery");
  return Object.freeze({stageVersion,productionVersion,
    recoveryEvidenceId:deployment.id,recoveryRunId:K04_RECOVERY_RUN});
}

export function assertK04FixStageBindingDelta(before,after,newSha) {
  must(SHA.test(newSha||"")&&Array.isArray(before)&&Array.isArray(after),
    "Stage binding comparison incomplete");
  const names=new Set(before.map(x=>x.name));
  must(names.has("APPBASIS_BUILD_SHA")&&
    names.has("APPBASIS_REGISTRATION_CALENDAR_V17")&&
    names.size===before.length&&after.length===before.length&&
    new Set(after.map(x=>x.name)).size===after.length,
    "Stage bound identities missing or duplicated");
  const priorBuild=before.find(x=>x.name==="APPBASIS_BUILD_SHA");
  const priorCalendar=before.find(x=>x.name==="APPBASIS_REGISTRATION_CALENDAR_V17");
  must(priorBuild?.type==="plain_text"&&SHA.test(priorBuild.text||"")&&
    priorCalendar?.type==="plain_text"&&
    priorCalendar.text==="t19-stage-protected",
    "old Stage release is not on the protected recovery marker");
  const expected=before.map(x=>
    x.name==="APPBASIS_BUILD_SHA"?{...x,text:newSha}:
    x.name==="APPBASIS_REGISTRATION_CALENDAR_V17"?{...x,text:"enabled"}:x
  );
  must(JSON.stringify(expected)===JSON.stringify(after),
    "Stage binding drift; only Build-SHA and calendar marker may change");
  return true;
}

export function assertK04FixProductionUnchanged({beforeVersion,afterVersion,
  beforeBindings,afterBindings,stageVersion}={}) {
  must(UUID.test(beforeVersion||"")&&
    beforeVersion===afterVersion&&beforeVersion!==stageVersion&&
    Array.isArray(beforeBindings)&&
    JSON.stringify(beforeBindings)===JSON.stringify(afterBindings),
    "Production version or binding changed during Stage-only release");
  return true;
}

export function assertK04FixWorkerIsolation({stage,production}={}) {
  must(stage?.name===K04_STAGE_WORKER&&
    production?.name===K04_PRODUCTION_WORKER&&
    stage.vars?.APPBASIS_BASE_URL===K04_STAGE_URL&&
    production.vars?.APPBASIS_BASE_URL===K04_PRODUCTION_URL&&
    stage.vars?.APPBASIS_REGISTRATION_CALENDAR_V17==="enabled"&&
    stage.vars?.APPBASIS_RUNTIME_ENVIRONMENT==="generated-preview-ulc-linz"&&
    stage.vars?.APPBASIS_GENERATED_APP_ID==="ulc-linz"&&
    stage.vars?.APPBASIS_ULC_PILOT_TRAINING_WRITE_GUARD==="disabled"&&
    stage.main==="./worker/canonical-protected.ts"&&
    production.main===stage.main&&
    stage.keep_vars===true&&production.keep_vars===true&&
    stage.workers_dev===true&&production.workers_dev===false&&
    !Object.hasOwn(production.vars,"APPBASIS_REGISTRATION_CALENDAR_V17")&&
    !Object.hasOwn(production.vars,"APPBASIS_RUNTIME_ENVIRONMENT")&&
    !Object.hasOwn(production.vars,"APPBASIS_GENERATED_APP_ID")&&
    !Object.hasOwn(production.vars,"APPBASIS_ULC_PILOT_TRAINING_WRITE_GUARD")&&
    stage.routes===undefined&&production.routes===undefined&&
    stage.route===undefined&&production.route===undefined&&
    !stage.r2_buckets&&!production.r2_buckets,
    "canonical STAGE-only calendar target isolation failed");
  return true;
}
