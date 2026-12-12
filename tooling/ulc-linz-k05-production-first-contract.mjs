/**
 * K05 Production-first admission contract. Pure checks: NO SQL, Cloudflare,
 * Wrangler, filesystem mutations, Actions dispatch or external network calls.
 *
 * K05 deliberately does NOT weaken/reuse K04's signed-Stage-live fence.
 * A new workflow must prove an unchanged signed CURRENT Production baseline,
 * independently reviewed K05 sources, Stage isolation, backup and one-shot GO.
 */
import {
  assertK04ProtectedBindings,
  K04_PRODUCTION_WORKER,
  K04_STAGE_WORKER,
  K04_PRODUCTION_URL,
} from "./ulc-linz-k04-canonical-release-adapter.mjs";
import {K04_ACCEPTED_STAGE_SHA} from "./ulc-linz-k04-production-contract.mjs";
import {assertT54StageHyperdriveOrigins} from "./ulc-linz-t54-production-readiness.mjs";

export const K05_K04_SOURCE_BASE="6943d2861d2ae0d483308e91d2ba53f2e364f181";
export const K05_REVIEWED_SOURCE_SHA="a2129979780f31410564b37cff89de2c96091552";
export const K05_GO="ULC-K05-PRODUCTION-FIRST-WORKER-ONLY";
export const K05_WORKFLOW="ulc-linz-k05-production-first-release.yml";
export const K05_RELEASE_EVIDENCE="ulc-linz-k05-production-first-evidence";
export const K05_K04_RECOVERY_RUN=48952200037;
export const K05_K04_RECOVERY_SHA="175667620b29c14ddff12f39fca7394676c5ff06";
export const K05_SOURCE_PATHS=Object.freeze([
  "apps/ulc-linz/worker/u12-ui.ts",
  "apps/ulc-linz/worker/performance-metrics.ts",
  "apps/ulc-linz/test/kids-training-calendar-navigation.test.ts",
  "apps/ulc-linz/test/p01-performance-measurement.test.ts",
]);
// Exact Git blob identities from the independently reviewed and approved
// PR #889 source. A squash merge deliberately does not retain PR HEAD as
// an ancestor; verify immutable content blobs, not ancestral inclusion.
export const K05_APPROVED_SOURCE_BLOBS=Object.freeze({
  "apps/ulc-linz/worker/u12-ui.ts":"f0a30a90c2d724283ebc94eae6f88c16bfe078a5",
  "apps/ulc-linz/worker/performance-metrics.ts":"dde92b9272467dc312135aae6dc294710c01103e",
  "apps/ulc-linz/test/kids-training-calendar-navigation.test.ts":"ad56fdea4bb84bb53add3ce4a82bb41b1aa7c0b2",
  "apps/ulc-linz/test/p01-performance-measurement.test.ts":"95204f4a1dde51efeced0a058d84463924bc8786",
});
export const K05_RELEASE_PATHS=Object.freeze([
  "tooling/ulc-linz-k05-production-first-contract.mjs",
  "tooling/ulc-linz-k05-production-first-contract.test.mjs",
  "tooling/ulc-linz-k05-production-first-release.mjs",
  "tooling/ulc-linz-k05-production-first-source-policy.test.mjs",
  ".github/workflows/ulc-linz-k05-production-first-release.yml",
  ".github/workflows/ulc-linz-k05-production-first-source-policy.yml",
  "docs/ulc-linz/K05-PRODUCTION-FIRST-RELEASE.md",
]);
const SHA=/^[a-f0-9]{40}$/;
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const DIGEST=/^[a-f0-9]{64}$/;
const object=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
const stop=reason=>{throw Error("K05 PROD FIRST STOP: "+reason);};
const must=(ok,reason)=>{if(!ok)stop(reason);};

export function assertK05Operator(env) {
  must(env?.GITHUB_REPOSITORY==="martinirrgeher-cloud/appbasis"&&
    env?.GITHUB_EVENT_NAME==="workflow_dispatch"&&
    env?.GITHUB_REF==="refs/heads/main"&&
    env?.GITHUB_RUN_ATTEMPT==="1"&&
    typeof env?.GITHUB_WORKFLOW_REF==="string"&&
    env.GITHUB_WORKFLOW_REF.endsWith(
      "/"+K05_WORKFLOW+"@refs/heads/main")&&
    SHA.test(env?.GITHUB_SHA||"")&&
    env?.K05_EXPECTED_MAIN_SHA===env.GITHUB_SHA&&
    env?.K05_OPERATOR_GO===K05_GO,
    "one-shot independently approved exact-main Production workflow required");
  return true;
}

/** All reviewed K05 runtime blobs must match the independent review commit.
 * Deployment changes outside the four K05 files and the isolated release
 * tooling/docs are NEVER silently included in a production build. */
export function assertK05SourceScope({mainSha,changedPaths,approvedBlobs,currentBlobs}={}) {
  must(SHA.test(mainSha||"")&&
    Array.isArray(changedPaths)&&new Set(changedPaths).size===changedPaths.length,
    "immutable main and unique source diff required");
  const allow=new Set([...K05_SOURCE_PATHS,...K05_RELEASE_PATHS]);
  must(changedPaths.length>=K05_SOURCE_PATHS.length&&
    changedPaths.every(x=>typeof x==="string"&&allow.has(x))&&
    K05_SOURCE_PATHS.every(x=>changedPaths.includes(x)),
    "unreviewed runtime, SQL, auth, environment or workflow file in K05 diff");
  must(object(approvedBlobs)&&object(currentBlobs)&&
    K05_SOURCE_PATHS.every(path=>SHA.test(approvedBlobs[path]||"")&&
      approvedBlobs[path]===currentBlobs[path]),
    "reviewed four K05 source/test blobs changed after Codex review");
  return Object.freeze({mainSha,sourceFiles:K05_SOURCE_PATHS.length});
}

/** The one K04 Production Recovery that actually uploaded a Worker failed ONLY
 * after the Wrangler mutation when its workers.dev route was disabled. Because
 * it has NO signed Prod receipt, prove the live Cloudflare version was created
 * during the exact independently recorded GitHub deploy step, not merely that
 * its user-controlled APPBASIS_BUILD_SHA/canary resembles Stage.
 * Missing Cloudflare created_on metadata or a changed GitHub run = STOP.
 * Pure validation; the runtime fetches all inputs read-only. */
export function assertK05K04RecoveryVersionAttestation({
  run,jobs,versionResponse,liveVersion,
}={}) {
  must(UUID.test(liveVersion||"")&&
    run?.id===K05_K04_RECOVERY_RUN&&
    run.head_sha===K05_K04_RECOVERY_SHA&&
    run.event==="workflow_dispatch"&&run.run_attempt===1&&
    run.status==="completed"&&run.conclusion==="failure"&&
    run.path===".github/workflows/ulc-linz-k04-canonical-production-recovery.yml",
    "K04 exceptional Production Recovery run not immutable");
  must(Array.isArray(jobs?.jobs)&&jobs.jobs.length===1&&
    jobs.jobs[0]?.name==="ulc-k04-production-recovery-only"&&
    jobs.jobs[0]?.conclusion==="failure"&&
    jobs.jobs[0]?.run_attempt===1,
    "K04 Recovery job proof missing or ambiguous");
  const steps=jobs.jobs[0].steps;
  must(Array.isArray(steps),"K04 step-level signed execution evidence missing");
  const one=prefix=>{
    const found=steps.filter(x=>x.name?.startsWith(prefix));
    must(found.length===1,"K04 Recovery step missing or duplicated: "+prefix);
    return found[0];
  };
  must(one("Verify original failed one-shot produced no writes").conclusion===
    "success"&&
    one("Dry-run BOTH canonical Workers").conclusion==="success"&&
    one("Publish ONLY Production Worker").conclusion==="failure"&&
    one("Sign independent K04 Production-only LIVE receipt").conclusion==="skipped"&&
    one("Remove ONLY generated Production release configs").conclusion==="success",
    "K04 partial-apply evidence does not match the known ingress failure");
  const uploadStep=one("Publish ONLY Production Worker");
  const started=Date.parse(uploadStep.started_at);
  const completed=Date.parse(uploadStep.completed_at);
  const meta=versionResponse?.result;
  const created=Date.parse(meta?.created_on||"");
  must(versionResponse?.success===true&&
    meta?.id===liveVersion&&
    Number.isFinite(started)&&Number.isFinite(completed)&&
    Number.isFinite(created)&&
    started<completed&&
    created>=started-2000&&created<=completed+2000,
    "Production version ID was NOT independently created in exact K04 upload window");
  return Object.freeze({version:liveVersion,
    recoveryRunId:K05_K04_RECOVERY_RUN,
    recoverySha:K05_K04_RECOVERY_SHA,
    uploadedDuringRun:true});
}

function assertIngress(worker,expectedName) {
  const x=worker?.result;
  must(worker?.success===true&&x?.name===expectedName&&
    x.subdomain?.enabled===true&&x.subdomain?.previews_enabled===false&&
    Array.isArray(x.references?.domains)&&x.references.domains.length===0,
    "Worker URL OFF, Preview ON, or custom ingress drift on "+expectedName);
}

/** Provider responses are read-only inputs. Never authorize a release against
 * a guessed production version, non-100% traffic or an unsigned K04 canary. */
export function assertK05LiveBaseline({stageWorker,productionWorker,
  stageVersion,productionVersion,stageBindings,productionBindings,prodCanary}={}) {
  assertIngress(stageWorker,K04_STAGE_WORKER);
  assertIngress(productionWorker,K04_PRODUCTION_WORKER);
  must(UUID.test(stageVersion||"")&&UUID.test(productionVersion||"")&&
    stageVersion!==productionVersion,
    "Stage/Production must each have one distinct 100% live version");
  must(Array.isArray(stageBindings)&&Array.isArray(productionBindings),
    "live bindings not provided");
  let prod;
  try {
    prod=assertK04ProtectedBindings("production",productionBindings);
  }catch{stop("current Production protected tenant/auth binding contract drift");}
  // Stage G04 requires an approved *enabled* override, but every other
  // binding must satisfy the exact existing signed Stage tenant/auth contract.
  // Never weaken Stage-only auth/URL/role checks to make Production-first work.
  must(stageBindings.find(b=>b.name==="APPBASIS_REGISTRATION_CALENDAR_V17")?.text===
    "enabled"&&
    stageBindings.find(b=>b.name==="APPBASIS_BUILD_SHA")?.text===
    K04_ACCEPTED_STAGE_SHA,
    "current signed Stage build SHA or active calendar drift");
  const stageApproved=stageBindings.map(b=>
    b.name==="APPBASIS_REGISTRATION_CALENDAR_V17"
      ?{...b,text:"t19-stage-protected"}:b);
  try {
    assertK04ProtectedBindings("stage",stageApproved);
  }catch{stop("current Stage protected tenant/auth binding contract drift");}
  const stageHyper=stageBindings.filter(b=>b.type==="hyperdrive").map(b=>b.id);
  must(stageHyper.length===2&&new Set([
    ...stageHyper,prod.applicationHyperdriveId,prod.securityHyperdriveId,
  ]).size===4,
    "Stage and Production must retain four distinct Hyperdrives");
  must(prodCanary?.kind==="ulc-linz-k04-canonical"&&
    prodCanary?.gitSha===K04_ACCEPTED_STAGE_SHA,
    "actual Production is not the verified pre-K05 canonical K04 baseline");
  return Object.freeze({stageVersion,productionVersion,
    productionApplicationHyperdriveId:prod.applicationHyperdriveId,
    productionSecurityHyperdriveId:prod.securityHyperdriveId});
}

/** Immutable *sanitized* recovery journal, never a copy of release state.
 * Whitelist only non-sensitive version IDs and provenance; ignore all extra
 * objects including credentials, PII, provider bindings and DB URLs. */
export function createK05RecoveryJournal({
  phase,runId,sourceSha,previousVersion,stageVersion,
  newVersion=null,bundleDigest=null,backupRunId=null,
  receiptId=null,observedAt,
}={}) {
  const validPhase=new Set([
    "preflight","built","upload-started","upload-command-returned",
    "upload-version-observed","uploaded","traffic-switch-started",
    "traffic-command-returned","live-verified","receipt-signed",
  ]);
  must(validPhase.has(phase)&&
    Number.isSafeInteger(runId)&&runId>0&&SHA.test(sourceSha||"")&&
    UUID.test(previousVersion||"")&&UUID.test(stageVersion||"")&&
    (newVersion===null||UUID.test(newVersion))&&
    (bundleDigest===null||DIGEST.test(bundleDigest))&&
    (backupRunId===null||(Number.isSafeInteger(backupRunId)&&backupRunId>0))&&
    (receiptId===null||(Number.isSafeInteger(receiptId)&&receiptId>0))&&
    typeof observedAt==="string"&&Number.isFinite(Date.parse(observedAt)),
    "scrubbed recovery journal metadata invalid");
  return Object.freeze({
    version:1,kind:"ulc-k05-production-first-recovery",
    worker:K04_PRODUCTION_WORKER,
    phase,runId,sourceSha,
    previousProductionVersion:previousVersion,
    stageVersion,newProductionVersion:newVersion,
    bundleDigest,backupRunId,receiptId,observedAt,
  });
}

/**
 * T54's signed Stage/Preview Neon-origin fence MUST be checked on the actual
 * Cloudflare provider response, *before* storing a baseline or uploading.
 * Different Hyperdrive resource IDs alone do not prove DB separation.
 * Also bind each origin to the exact live Worker binding ID.
 */
export function assertK05StageOriginIsolation({
  stageBindings,productionBindings,stageOrigins,productionOrigins,
}={}) {
  must(Array.isArray(stageBindings)&&Array.isArray(productionBindings)&&
    Array.isArray(stageOrigins)&&stageOrigins.length===2&&
    Array.isArray(productionOrigins)&&productionOrigins.length===2,
    "actual Stage/Production origin records missing");
  const bound=(rows,name,origin)=>{
    const matching=rows.filter(b=>b?.type==="hyperdrive"&&b.name===name);
    must(matching.length===1&&typeof matching[0].id==="string"&&
      matching[0].id.length>0&&origin?.id===matching[0].id,
      "Hyperdrive origin does not match exact live Worker binding: "+name);
  };
  bound(stageBindings,"HYPERDRIVE",stageOrigins[0]);
  bound(stageBindings,"SECURITY_LOG_HYPERDRIVE",stageOrigins[1]);
  bound(productionBindings,"HYPERDRIVE",productionOrigins[0]);
  bound(productionBindings,"SECURITY_LOG_HYPERDRIVE",productionOrigins[1]);
  try {
    assertT54StageHyperdriveOrigins({
      application:stageOrigins[0],
      securityLog:stageOrigins[1],
      productionApplication:productionOrigins[0],
    });
  } catch {
    stop("exact T54 protected Stage Preview Neon database/role/host/caching isolation failed");
  }
  must(stageOrigins.every(s=>
    productionOrigins.every(p=>s.host!==p.host))&&
    new Set([...stageOrigins,...productionOrigins].map(x=>x.id)).size===4,
    "one of Stage application/audit origins aliases any Production Neon origin");
  return true;
}

export function assertK05Candidate({mainSha,stage,production,
  stageDigest,productionDigest}={}) {
  must(SHA.test(mainSha||"")&&DIGEST.test(stageDigest||"")&&
    stageDigest===productionDigest,
    "identical reviewed canonical bundles not proven");
  must(object(stage)&&object(production)&&
    stage.main==="./worker/canonical-protected.ts"&&
    production.main===stage.main&&
    stage.name===K04_STAGE_WORKER&&
    production.name===K04_PRODUCTION_WORKER&&
    stage.keep_vars===true&&production.keep_vars===true&&
    stage.workers_dev===true&&production.workers_dev===true&&
    stage.preview_urls===false&&production.preview_urls===false&&
    stage.route===undefined&&production.route===undefined&&
    stage.routes===undefined&&production.routes===undefined&&
    stage.vars?.APPBASIS_BUILD_SHA===mainSha&&
    production.vars?.APPBASIS_BUILD_SHA===mainSha&&
    production.vars?.APPBASIS_BASE_URL===K04_PRODUCTION_URL&&
    !Object.hasOwn(production.vars,"APPBASIS_RUNTIME_ENVIRONMENT")&&
    !Object.hasOwn(production.vars,"APPBASIS_REGISTRATION_CALENDAR_V17")&&
    !Object.hasOwn(production.vars,"APPBASIS_ULC_PILOT_TRAINING_WRITE_GUARD"),
    "unreviewed Worker entrypoint, URL, scope, config, or source");
  return true;
}

export function assertK05ImmutableLive({before,after}={}) {
  must(object(before)&&object(after)&&
    UUID.test(before.stageVersion||"")&&UUID.test(before.productionVersion||"")&&
    before.stageVersion===after.stageVersion&&
    before.productionVersion===after.productionVersion&&
    JSON.stringify(before.stageBindings)===JSON.stringify(after.stageBindings)&&
    JSON.stringify(before.productionBindings)===JSON.stringify(after.productionBindings)&&
    JSON.stringify(before.stageOrigins)===JSON.stringify(after.stageOrigins)&&
    JSON.stringify(before.productionOrigins)===JSON.stringify(after.productionOrigins),
    "Worker/route, bindings or Hyperdrive origin changed since reviewed preflight");
  return true;
}

export function assertK05NewBindings({before,after,buildSha}={}) {
  must(SHA.test(buildSha||"")&&Array.isArray(before)&&Array.isArray(after),
    "new Production bindings incomplete");
  const clean=rows=>rows.map(b=>b.name==="APPBASIS_BUILD_SHA"
    ?{...b,text:"<BUILD_SHA>"}:b).sort((a,b)=>a.name.localeCompare(b.name));
  must(JSON.stringify(clean(before))===JSON.stringify(clean(after))&&
    after.some(b=>b.name==="APPBASIS_BUILD_SHA"&&
      b.type==="plain_text"&&b.text===buildSha),
    "new Production version changed auth, permissions, bindings or variables");
  return true;
}

/** Only two known canary generations are acceptable while global Worker
 * traffic propagates. A valid old K04 SHA can be observed transiently;
 * arbitrary/unverified origins or wrong SHAs must STOP, not be retried. */
export function classifyK05PostDeployCanary({canary,mainSha}={}) {
  must(SHA.test(mainSha||"")&&canary?.kind==="ulc-linz-k04-canonical",
    "invalid production deployment canary");
  if(canary.gitSha===mainSha)return "new";
  if(canary.gitSha===K04_ACCEPTED_STAGE_SHA)return "previous";
  stop("unexpected production Canary SHA during rollout");
}

export function assertK05AfterDeploy({before,after,version,mainSha,canary}={}) {
  must(object(before)&&object(after)&&UUID.test(version||"")&&
    version!==before.productionVersion&&
    after.productionVersion===version&&
    after.stageVersion===before.stageVersion&&
    JSON.stringify(after.stageBindings)===JSON.stringify(before.stageBindings)&&
    canary?.kind==="ulc-linz-k04-canonical"&&
    canary?.gitSha===mainSha,
    "new version not 100% live, Stage drift, or target canary failed");
  assertK05NewBindings({before:before.productionBindings,
    after:after.productionBindings,buildSha:mainSha});
  return true;
}
