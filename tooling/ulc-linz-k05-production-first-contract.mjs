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

export const K05_K04_SOURCE_BASE="6943d2861d2ae0d483308e91d2ba53f2e364f181";
export const K05_REVIEWED_SOURCE_SHA="a2129979780f31410564b37cff89de2c96091552";
export const K05_GO="ULC-K05-PRODUCTION-FIRST-WORKER-ONLY";
export const K05_WORKFLOW="ulc-linz-k05-production-first-release.yml";
export const K05_RELEASE_EVIDENCE="ulc-linz-k05-production-first-evidence";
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
  const prod=assertK04ProtectedBindings("production",productionBindings);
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
  assertK04ProtectedBindings("stage",stageApproved);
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
