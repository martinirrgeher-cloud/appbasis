/**
 * K04 canonical Production admission. PURE functions, no provider calls.
 * The application Worker remains the exact independently accepted Stage JS.
 * No SQL change, no application source change, no Production auth/ACL change.
 */
import {
  K04_PRODUCTION_WORKER,K04_STAGE_WORKER,
  K04_PRODUCTION_URL,K04_STAGE_URL,K04_ENTRYPOINT,
} from "./ulc-linz-k04-canonical-release-adapter.mjs";
import {
  K04_FIX_EVIDENCE,K04_RECOVERY_DEPLOYMENT,
} from "./ulc-linz-k04-stage-fix-contract.mjs";

export const K04_PROD_WORKFLOW="ulc-linz-k04-canonical-production-recovery.yml";
export const K04_PROD_SOURCE_WORKFLOW="ulc-linz-k04-production-source-policy.yml";
export const K04_PROD_GO="ULC-K04-CANONICAL-PRODUCTION-RECOVERY-ONLY";
export const K04_FAILED_PRODUCTION_RUN=48950315553;
export const K04_FAILED_PRODUCTION_SHA="146b68da5ccce59a95f13e420d65e0bd9027507a";
export const K04_PROD_EVIDENCE="ulc-linz-k04-canonical-production-evidence";
export const K04_ACCEPTED_STAGE_SHA="eb355c3cfabe5ae65920cd1d50abcd428817614f";
export const K04_ACCEPTED_STAGE_VERSION="8df35efa-7853-4da7-8b4e-13c62faa5308";
export const K04_ACCEPTED_STAGE_RUN=48946323287;
export const K04_ACCEPTED_STAGE_DEPLOYMENT=8491716762;
const SHA=/^[a-f0-9]{40}$/;
const HEX64=/^[a-f0-9]{64}$/;
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const must=(v,why)=>{if(!v)throw Error("ULC K04 PRODUCTION STOP: "+why);};
const object=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const payload=x=>typeof x==="string"?JSON.parse(x):x;

export function assertK04ProductionOperator(env) {
  must(env?.GITHUB_EVENT_NAME==="workflow_dispatch"&&
    env?.GITHUB_REPOSITORY==="martinirrgeher-cloud/appbasis"&&
    env?.GITHUB_REF==="refs/heads/main"&&
    env?.GITHUB_RUN_ATTEMPT==="1"&&
    /^[1-9]\d*$/.test(env?.GITHUB_RUN_ID||"")&&
    SHA.test(env?.GITHUB_SHA||"")&&
    env?.GITHUB_WORKFLOW_REF?.endsWith(
      "/"+K04_PROD_WORKFLOW+"@refs/heads/main")&&
    env?.CANONICAL_PRODUCTION_GO===K04_PROD_GO,
    "exact separate first-attempt manual PRODUCTION GO absent");
  return true;
}

/**
 * Immutable prior Stage SUCCESS, NOT an arbitrary screenshot or a synthetic
 * dry-run. Require exact Stage GitHub deployment and workflow steps.
 */
export function assertK04SignedStageFix({deployment,status,run,jobs,
  liveStageVersion,liveStageBindings,productionVersion}={}) {
  const x=payload(deployment?.payload);
  must(object(deployment)&&deployment.id===K04_ACCEPTED_STAGE_DEPLOYMENT&&
    deployment.environment===K04_FIX_EVIDENCE&&
    deployment.sha===K04_ACCEPTED_STAGE_SHA&&
    deployment.creator?.login==="github-actions[bot]"&&
    object(x)&&x.kind==="k04-stage-fix-live"&&
    x.mainSha===K04_ACCEPTED_STAGE_SHA&&
    x.runId===K04_ACCEPTED_STAGE_RUN&&
    x.stageVersion===K04_ACCEPTED_STAGE_VERSION&&
    x.stageVersion===liveStageVersion&&
    x.productionVersion===productionVersion&&
    x.productionUnchanged===true&&
    x.calendarFlag==="enabled"&&x.G04Readiness===true&&
    x.databaseWrites===0&&x.permissionChanges===0&&
    x.recoveryEvidenceId===K04_RECOVERY_DEPLOYMENT&&
    HEX64.test(x.bundleDigest||"")&&
    Array.isArray(status)&&status.length===1&&
    status[0].state==="success"&&
    status[0].creator?.login==="github-actions[bot]"&&
    status[0].environment_url===K04_STAGE_URL&&
    status[0].description===
      "K04 Stage FIX technical LIVE PASS; awaiting group-calendar user test"&&
    object(run)&&run.id===K04_ACCEPTED_STAGE_RUN&&
    run.event==="workflow_dispatch"&&
    run.head_branch==="main"&&
    run.path===".github/workflows/ulc-linz-k04-stage-fix-release.yml"&&
    run.head_sha===K04_ACCEPTED_STAGE_SHA&&run.run_attempt===1&&
    run.status==="completed"&&run.conclusion==="success"&&
    Array.isArray(jobs)&&jobs.length===1&&
    jobs[0].name==="ulc-k04-stage-fix-only"&&
    jobs[0].status==="completed"&&jobs[0].conclusion==="success"&&
    Array.isArray(jobs[0].steps)&&[
      "Read signed successful K04 Recovery, exact Stage/Production bindings and G04-v17 Neon readiness (SQL READ ONLY)",
      "Compile IDENTICAL canonical Stage/Production JS with Stage-only calendar switch (OFFLINE DRY RUN)",
      "Update ONLY the bound Stage Worker once and verify four independent LIVE probes; Production unchanged",
      "Record signed Stage FIX technical receipt after repeated LIVE verification; Fachabnahme separate",
    ].every(n=>jobs[0].steps.filter(s=>s.name===n&&
      s.status==="completed"&&s.conclusion==="success").length===1)&&
    Array.isArray(liveStageBindings)&&
    liveStageBindings.some(b=>b.name==="APPBASIS_BUILD_SHA"&&
      b.type==="plain_text"&&b.text===K04_ACCEPTED_STAGE_SHA)&&
    liveStageBindings.some(b=>b.name==="APPBASIS_REGISTRATION_CALENDAR_V17"&&
      b.type==="plain_text"&&b.text==="enabled"),
    "current LIVE Stage must be the exact signed K04 FIX with accepted calendar");
  return Object.freeze({stageSha:K04_ACCEPTED_STAGE_SHA,
    stageVersion:K04_ACCEPTED_STAGE_VERSION,
    productionVersion,bundleDigest:x.bundleDigest,
    evidenceId:deployment.id,runId:run.id});
}

/**
 * The 12 December first Production attempt FAIL was exclusively in a READ
 * ONLY preflight; it MUST have skipped build, deploy and signed receipt.
 * This is a new, separately approved recovery workflow, never a rerun.
 * Source: immutable GitHub Actions run 48950315553 + jobs/steps readback.
 */
export function assertK04PriorProductionPreflightOnlyFailure({run,jobs}={}) {
  must(object(run)&&run.id===K04_FAILED_PRODUCTION_RUN&&
    run.head_sha===K04_FAILED_PRODUCTION_SHA&&
    run.head_branch==="main"&&
    run.path===".github/workflows/ulc-linz-k04-canonical-production-release.yml"&&
    run.event==="workflow_dispatch"&&run.run_attempt===1&&
    run.status==="completed"&&run.conclusion==="failure"&&
    object(jobs)&&jobs.total_count===1&&
    Array.isArray(jobs.jobs)&&jobs.jobs.length===1,
    "original Production failure is not the exact signed first-attempt preflight STOP");
  const j=jobs.jobs[0];
  const steps=j.steps;
  must(j.name==="ulc-k04-production-only"&&j.status==="completed"&&
    j.conclusion==="failure"&&Array.isArray(steps),
    "original Production job is not the accepted first-attempt FAIL");
  const one=(name,status)=>{
    const matches=steps.filter(x=>x.name===name);
    must(matches.length===1&&matches[0].status==="completed"&&
      matches[0].conclusion===status,
      "old Production job could have modified a Worker: "+name);
  };
  one("Require independent first-attempt exact main PRODUCTION GO","success");
  one("Independent Production source, signed Stage and one-shot STOP contract (OFFLINE ONLY)","success");
  one("Verify signed Stage FIX, T54 Production, exact four Hyperdrives, active calendar guard and v3 role (SQL READ ONLY)","failure");
  one("Dry-run BOTH canonical Workers and compare exact JS digest to signed LIVE Stage (NO PROVIDER WRITE)","skipped");
  one("Publish ONLY Production Worker, preserve Stage, verify 4 LIVE origin auth binding and calendar probes","skipped");
  one("Sign independent K04 Production-only LIVE receipt, Production user Fachabnahme separate","skipped");
  one("Remove ONLY generated Production release configs","success");
  return Object.freeze({failedRunId:K04_FAILED_PRODUCTION_RUN,providerWrites:0});
}

/** All Worker source is pinned to accepted Stage commit, even if main moves
 * only by this release tooling PR. Refuse ANY unrelated application/tooling
 * changes after the signed Stage acceptance.
 */
export function assertK04OnlyProductionReleaseFiles(changedPaths) {
  must(Array.isArray(changedPaths)&&changedPaths.length>=1&&
    changedPaths.every(x=>typeof x==="string"&&(
      /^tooling\/ulc-linz-k04-production-(?:contract|release|source-policy|.*test)\.mjs$/.test(x)||
      /^\.github\/workflows\/ulc-linz-k04-(?:canonical-production-release|canonical-production-recovery|production-source-policy)\.yml$/.test(x)
    )),"main changed outside signed Stage: update/retest Stage before PRODUCTION");
  return true;
}

export function assertK04ProdRuntimeBindings({before,after,buildSha}={}) {
  must(SHA.test(buildSha||"")&&Array.isArray(before)&&Array.isArray(after)&&
    new Set(before.map(x=>x.name)).size===before.length&&
    new Set(after.map(x=>x.name)).size===after.length,
    "Production binding metadata invalid");
  must(!before.some(x=>["APPBASIS_REGISTRATION_CALENDAR_V17",
    "APPBASIS_RUNTIME_ENVIRONMENT","APPBASIS_GENERATED_APP_ID",
    "APPBASIS_ULC_PILOT_TRAINING_WRITE_GUARD"].includes(x.name)),
    "Production contains unreviewed Preview calendar flags");
  const expected=before.filter(x=>x.name!=="APPBASIS_BUILD_SHA");
  expected.push({name:"APPBASIS_BUILD_SHA",type:"plain_text",id:null,text:buildSha});
  const sorted=x=>x.slice().sort((a,b)=>a.name.localeCompare(b.name));
  must(JSON.stringify(sorted(expected))===JSON.stringify(sorted(after)),
    "Production new version changed more than reviewed Build-SHA");
  return true;
}

export function assertK04ProdStageFrozen({beforeVersion,afterVersion,
  beforeBindings,afterBindings,productionVersion}={}) {
  must(UUID.test(beforeVersion||"")&&
    beforeVersion===afterVersion&&beforeVersion!==productionVersion&&
    Array.isArray(beforeBindings)&&
    JSON.stringify(beforeBindings)===JSON.stringify(afterBindings),
    "live Stage changed during Production-only release");
  return true;
}

export function assertK04ProdTargetConfig({stage,production,buildSha}={}) {
  must(SHA.test(buildSha||"")&&stage?.name===K04_STAGE_WORKER&&
    production?.name===K04_PRODUCTION_WORKER&&
    stage.main===K04_ENTRYPOINT&&production.main===K04_ENTRYPOINT&&
    stage.vars?.APPBASIS_BASE_URL===K04_STAGE_URL&&
    production.vars?.APPBASIS_BASE_URL===K04_PRODUCTION_URL&&
    stage.vars?.APPBASIS_BUILD_SHA===buildSha&&
    production.vars?.APPBASIS_BUILD_SHA===buildSha&&
    stage.vars?.APPBASIS_REGISTRATION_CALENDAR_V17==="enabled"&&
    stage.vars?.APPBASIS_RUNTIME_ENVIRONMENT==="generated-preview-ulc-linz"&&
    stage.vars?.APPBASIS_GENERATED_APP_ID==="ulc-linz"&&
    stage.vars?.APPBASIS_ULC_PILOT_TRAINING_WRITE_GUARD==="disabled"&&
    production.vars?.APPBASIS_REGISTRATION_CALENDAR_V17===undefined&&
    production.vars?.APPBASIS_RUNTIME_ENVIRONMENT===undefined&&
    production.vars?.APPBASIS_GENERATED_APP_ID===undefined&&
    production.vars?.APPBASIS_ULC_PILOT_TRAINING_WRITE_GUARD===undefined&&
    stage.keep_vars===true&&production.keep_vars===true&&
    stage.workers_dev===true&&production.workers_dev===false&&
    stage.preview_urls===false&&production.preview_urls===false&&
    stage.route===undefined&&production.route===undefined&&
    stage.routes===undefined&&production.routes===undefined&&
    stage.r2_buckets===undefined&&production.r2_buckets===undefined&&
    stage.hyperdrive?.length===2&&production.hyperdrive?.length===2&&
    new Set([...stage.hyperdrive,...production.hyperdrive]
      .map(x=>x.id)).size===4,
    "Production target or Stage isolation not pinned to signed canonical Worker");
  return true;
}
