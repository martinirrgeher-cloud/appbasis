/**
 * K04a: contracts for ONE canonical ULC Worker release source.
 *
 * Pure, provider-free adapter. Existing signed P05 Stage and T52/T54-v3
 * Production releases are the baseline. This module NEVER runs SQL, uploads a
 * Worker, changes traffic, creates a deployment, or authorizes a release.
 *
 * A future operator-only runner MUST supply authenticated GitHub/Cloudflare
 * readbacks and READ ONLY database inventory; these functions do not
 * authenticate a caller-provided snapshot by themselves.
 */
import {renderUlcT19StageConfig} from "./ulc-linz-t19-stage-config.mjs";
import {renderGeneratedProductionWranglerConfig} from
  "./generated-production-deploy-config.mjs";
import {P05_REVISION} from "./ulc-linz-p05-stage-candidate.mjs";

export const K04_STAGE_WORKER="appbasis-ulc-linz";
export const K04_PRODUCTION_WORKER="appbasis-ulc-linz-production";
export const K04_STAGE_URL="https://appbasis-ulc-linz.martin-irrgeher.workers.dev";
export const K04_PRODUCTION_URL="https://appbasis-ulc-linz-production.martin-irrgeher.workers.dev";
export const K04_ENTRYPOINT="./worker/canonical-protected.ts";
export const K04_PRODUCTION_V3_REVISION="ulc-t54-prod-two-phase-bridge-final-v1";
export const K04_STAGE_GO="ULC-K04-CANONICAL-STAGE-ONLY";
export const K04_STAGE_RECOVERY_GO="ULC-K04-CANONICAL-STAGE-RECOVERY-ONLY";
export const K04_FAILED_STAGE_RUN_ID=48876816148;
export const K04_FAILED_STAGE_MAIN_SHA="774b3c575e0729c79e34dc605db5544c90fab35d";
export const K04_PRODUCTION_GO="ULC-K04-CANONICAL-PRODUCTION-ONLY";
const REPOSITORY="martinirrgeher-cloud/appbasis";
const SHA=/^[a-f0-9]{40}$/;
const DIGEST=/^[a-f0-9]{64}$/;
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

function stop(message){throw Error("ULC K04 CANONICAL RELEASE STOP: "+message);}
function must(ok,message){if(!ok)stop(message);}
function object(value){return value&&typeof value==="object"&&!Array.isArray(value);}
function onlyOne(rows,name,type){
  must(Array.isArray(rows),"missing authenticated Worker binding inventory");
  const matches=rows.filter(x=>x?.name===name&&x.type===type);
  must(matches.length===1,"missing/duplicate "+name+" "+type+" binding");
  return matches[0];
}

/** No action is possible from PR, push, retry, or an old release workflow. */
export function assertK04OperatorSession(env,target){
  must(["stage","production"].includes(target),"unknown deployment target");
  const file=target==="stage"?"ulc-linz-k04-canonical-stage-release.yml":
    "ulc-linz-k04-canonical-production-release.yml";
  const go=target==="stage"?K04_STAGE_GO:K04_PRODUCTION_GO;
  must(env?.GITHUB_EVENT_NAME==="workflow_dispatch"&&
    env?.GITHUB_REPOSITORY===REPOSITORY&&
    env?.GITHUB_REF==="refs/heads/main"&&
    env?.GITHUB_RUN_ATTEMPT==="1"&&
    SHA.test(env?.GITHUB_SHA||"")&&
    /^[1-9]\d*$/.test(env?.GITHUB_RUN_ID||"")&&
    env?.GITHUB_WORKFLOW_REF?.endsWith("/"+file+"@refs/heads/main")&&
    env?.CANONICAL_RELEASE_GO===go,
    "only distinct explicitly approved first-attempt protected operator workflow on main");
  return true;
}

/**
 * Recovery is not a rerun of the original Stage gate: the old signed P05
 * version is no longer live. Accept exactly the operator-approved first
 * attempt, a separate Stage environment and a single known failed run.
 */
export function assertK04StageRecoveryOperatorSession(env){
  must(env?.GITHUB_EVENT_NAME==="workflow_dispatch"&&
    env?.GITHUB_REPOSITORY===REPOSITORY&&
    env?.GITHUB_REF==="refs/heads/main"&&
    env?.GITHUB_RUN_ATTEMPT==="1"&&
    SHA.test(env?.GITHUB_SHA||"")&&
    /^[1-9]\d*$/.test(env?.GITHUB_RUN_ID||"")&&
    env?.GITHUB_WORKFLOW_REF?.endsWith(
      "/ulc-linz-k04-canonical-stage-recovery.yml@refs/heads/main")&&
    env?.CANONICAL_RELEASE_GO===K04_STAGE_RECOVERY_GO,
    "only distinct Stage-only recovery workflow with explicit first-attempt operator approval");
  return true;
}

/**
 * Independent GitHub history proof, NOT caller screenshots or a local file.
 * No successful receipt was issued; require the exact verified original
 * deployment followed by a failed 'record' step.
 */
export function assertK04FailedStageReleaseHistory({run,jobs}={}){
  must(object(run)&&run.id===K04_FAILED_STAGE_RUN_ID&&
    run.workflow_id===450367283&&
    run.path===".github/workflows/ulc-linz-k04-canonical-stage-release.yml"&&
    run.event==="workflow_dispatch"&&
    run.head_sha===K04_FAILED_STAGE_MAIN_SHA&&
    run.status==="completed"&&run.conclusion==="failure"&&
    run.run_attempt===1&&Array.isArray(jobs)&&jobs.length===1,
    "original failed K04 Stage run is not exact/immutable");
  const job=jobs[0];
  const steps=job?.steps;
  must(job?.name==="canonical-stage-only"&&job.conclusion==="failure"&&
    Array.isArray(steps),"original failed K04 job not proven");
  const requirements=[
    ["READ-ONLY exact main CI, signed P05/T54, Cloudflare, Neon70-v3, Hyperdrive and 401/403 preflight","success"],
    ["Build SAME canonical JS for Stage and Production with approved live bindings (DRY RUN ONLY)","success"],
    ["Deploy exact canonical Stage Worker ONLY; verify unchanged Production and protected API","success"],
    ["Record verified STAGE-only K04 canonical success; no Production ledger update","failure"],
    ["Cleanup only K04-owned generated config files","success"],
  ];
  for(const [name,conclusion] of requirements){
    const same=steps.filter(s=>s?.name===name);
    must(same.length===1&&same[0].conclusion===conclusion,
      "original failed K04 step history changed or not proven: "+name);
  }
  return true;
}

/**
 * Recover only a failed Stage version with the previous P05-proven binding
 * identities. Distinct currently live SHA is a necessary (not sufficient)
 * condition; the runner additionally checks failed run, worker version,
 * runtime HTTP error, Cloudflare origins and no previous K04 evidence.
 */
export function assertK04FailedStageLiveBindings({
  originalVersion,currentVersion,originalBindings,currentBindings,
}={}){
  must(UUID.test(originalVersion||"")&&UUID.test(currentVersion||"")&&
    originalVersion!==currentVersion&&
    Array.isArray(originalBindings)&&Array.isArray(currentBindings),
    "original P05 Stage no longer distinguishable from failed K04 version");
  const sourceSha=onlyOne(originalBindings,"APPBASIS_BUILD_SHA","plain_text");
  const failedSha=onlyOne(currentBindings,"APPBASIS_BUILD_SHA","plain_text");
  must(SHA.test(sourceSha.text||"")&&
    failedSha.text===K04_FAILED_STAGE_MAIN_SHA&&
    JSON.stringify(originalBindings.filter(x=>x.name!=="APPBASIS_BUILD_SHA"))===
    JSON.stringify(currentBindings.filter(x=>x.name!=="APPBASIS_BUILD_SHA")),
    "failed Stage Worker bindings differ from signed original P05 except verified Build-SHA");
  assertK04ProtectedBindings("stage",currentBindings);
  return true;
}

/**
 * Use with read-only snapshots obtained from authenticated provider calls.
 * Never equate K03c synthetic-bundle parity with actual live provenance.
 */
export function assertK04SignedLiveBaseline({stage,production,stageEvidence,productionEvidence}={}){
  must(object(stage)&&object(production)&&
    object(stageEvidence)&&object(productionEvidence),
    "live Worker or signed evidence unavailable");
  must(stage.worker===K04_STAGE_WORKER&&
    production.worker===K04_PRODUCTION_WORKER&&
    UUID.test(stage.version||"")&&UUID.test(production.version||"")&&
    stage.version!==production.version,"unexpected Worker names or versions");
  must(stageEvidence.candidateRevision===P05_REVISION&&
    Number.isSafeInteger(stageEvidence.evidenceId)&&stageEvidence.evidenceId>0&&
    stageEvidence.stageVersion===stage.version&&
    SHA.test(stageEvidence.stageBuildSha||"")&&
    stageEvidence.stageBuildSha===stage.buildSha&&
    stageEvidence.productionVersion===production.version,
    "current Stage differs from independently signed P05 release");
  must(productionEvidence.source==="t54-production-deployment"&&
    productionEvidence.candidateRevision===K04_PRODUCTION_V3_REVISION&&
    Number.isSafeInteger(productionEvidence.deploymentId)&&
    productionEvidence.deploymentId>0&&
    productionEvidence.schemaTables===70&&
    productionEvidence.productionVersion===production.version,
    "current Production differs from completed signed T52/T54-v3 release");
  // The signed one-shot T54 final cutover used keep_vars and did not set a
  // new APPBASIS_BUILD_SHA in its Wrangler config. Its old carried value
  // must NOT be confused with the signed release run SHA. Match the exact
  // deployed version to the immutable receipt and independently check the
  // live browser's v3 marker before considering a Worker-only update.
  must(production.v3BrowserContractVerified===true,
    "current Production browser v3 contract not independently read back");
  return true;
}

/**
 * Cloudflare Worker version readbacks: do NOT reuse T45 normalizedBindings().
 * T45 intentionally replaces APPBASIS_BUILD_SHA with null for generic drift
 * comparison, but K04 MUST attest the exact signed P05/canonical SHA.
 * Return ONLY public binding identity/type and text vars; never secret values.
 */
export function normalizeK04LiveWorkerBindings(response){
  const legacy=response?.result?.resources?.bindings;
  const modern=response?.result?.bindings;
  must(response?.success===true&&!(Array.isArray(legacy)&&Array.isArray(modern)),
    "Cloudflare version readback absent or ambiguous");
  const rows=Array.isArray(legacy)?legacy:modern;
  must(Array.isArray(rows)&&rows.length>=4,
    "Cloudflare Worker bindings missing");
  const names=new Set();
  return rows.map(row=>{
    must(object(row)&&typeof row.name==="string"&&row.name.length>0&&
      !names.has(row.name)&&["plain_text","hyperdrive","secret_text"].includes(row.type),
      "missing/duplicate/unknown Cloudflare binding");
    names.add(row.name);
    if(row.type==="hyperdrive")
      must(typeof row.id==="string"&&row.id.length>0,
        "empty Hyperdrive binding");
    if(row.type==="plain_text")
      must(typeof row.text==="string",
        "Cloudflare plain-text variable missing");
    // DO NOT copy any secret_text value from the provider response into state.
    return Object.freeze({name:row.name,type:row.type,
      id:row.type==="hyperdrive"?row.id:null,
      text:row.type==="plain_text"?row.text:null});
  }).sort((a,b)=>a.name.localeCompare(b.name));
}

/** Exercised by both the production-safe preflight and provider mock tests. */
export function buildK04SignedLiveSnapshot({
  stageVersion,productionVersion,stageBindings,
  stageEvidence,productionEvidence,v3BrowserContractVerified,
}={}){
  const build=onlyOne(stageBindings,"APPBASIS_BUILD_SHA","plain_text");
  must(SHA.test(build.text||""),
    "signed Stage Build-SHA not present in the raw Cloudflare readback");
  const snapshot={
    stage:{worker:K04_STAGE_WORKER,version:stageVersion,buildSha:build.text},
    production:{worker:K04_PRODUCTION_WORKER,version:productionVersion,
      v3BrowserContractVerified},
    stageEvidence,productionEvidence,
  };
  assertK04SignedLiveBaseline(snapshot);
  return Object.freeze({snapshot,stageBuildSha:build.text});
}

/**
 * Verify the ACTUAL PostgreSQL CHECK definition and its validated state.
 * A same-named NOT VALID or weakened constraint must never be treated as v3.
 */
// Pin the WHOLE pg_get_constraintdef() from the independently read-only
// verified Stage T52/T54-v3 PostgreSQL schema. Token-only checks can be
// bypassed by weakened expressions such as "... OR TRUE".
const K04_V3_SET_DETAILS_CHECK=[
  "CHECK ( CASE WHEN (set_details IS NULL) THEN true",
  "WHEN (jsonb_typeof(set_details) <> 'array'::text) THEN false",
  "ELSE ((item_kind = 'exercise'::text) AND",
  "((jsonb_array_length(set_details) >= 1) AND",
  "(jsonb_array_length(set_details) <= 30))",
  "AND (sets_value = (jsonb_array_length(set_details))::text)",
  "AND (repetitions_value IS NULL) AND (amount_value IS NULL)",
  "AND (unit_value IS NULL)) END)",
].join(" ");
export function assertK04V3SetDetailsConstraint({validated,definition}={}){
  const normalize=x=>typeof x==="string"?x.replace(/\s+/g," ").trim():null;
  must(validated===true&&normalize(definition)===K04_V3_SET_DETAILS_CHECK,
    "v3 set_details CHECK missing, not validated or full contract altered");
  return true;
}

/** Stage and Production remain separate, 70-table, v3 and least-privilege. */
export function assertK04V3Database(target,db){
  must(["stage","production"].includes(target),"unknown database target");
  const expected=target==="stage"
    ?{database:"appbasis_ulc_linz_preview",
      role:"appbasis_ulc_linz_preview_application"}
    :{database:"neondb",role:"ulc_linz_application"};
  must(object(db)&&db.database===expected.database&&db.role===expected.role&&
    db.publicTables===70&&db.setDetailsJsonb===true&&
    db.setDetailsDefaultNull===true&&db.setDetailsCheck===true&&
    db.setDetailsSelect===true&&db.setDetailsInsert===true&&
    db.setDetailsUpdate===true&&
    db.optionTableExists===true&&db.optionSelect===true&&
    db.optionInsert===true&&db.optionUpdate===true&&
    db.optionDelete===true&&db.optionTruncate===false,
    target+" not on approved v3 70-table schema/ACL (no SQL fix permitted)");
  return true;
}

/**
 * All IDs MUST originate in verified live Cloudflare readbacks. Configs are
 * generated by the EXISTING canonical renderers, not by an overlay builder.
 */
export function assertK04ProtectedBindings(target,rows){
  const stage=target==="stage";
  must(stage||target==="production","unknown binding target");
  // A second binding with the same name but another type is still an
  // ambiguous provider contract, even if the required typed binding exists.
  must(rows.every(x=>object(x)&&typeof x.name==="string"&&x.name.length>0&&
    typeof x.type==="string"&&x.type.length>0)&&
    new Set(rows.map(x=>x.name)).size===rows.length,
    "duplicate, missing or malformed Worker binding name");
  const app=onlyOne(rows,"HYPERDRIVE","hyperdrive").id;
  const audit=onlyOne(rows,"SECURITY_LOG_HYPERDRIVE","hyperdrive").id;
  must(typeof app==="string"&&app.length>0&&
    typeof audit==="string"&&audit.length>0&&app!==audit,
    "application and security-log Hyperdrive must be distinct");
  must(rows.filter(x=>x.type==="hyperdrive").length===2,
    "unreviewed extra Hyperdrive binding");
  must(onlyOne(rows,"BETTER_AUTH_SECRET","secret_text").name==="BETTER_AUTH_SECRET",
    "existing authentication secret must be preserved");
  const origin=onlyOne(rows,"APPBASIS_BASE_URL","plain_text");
  must(origin.text===(stage?K04_STAGE_URL:K04_PRODUCTION_URL),
    "Worker base URL/tenant boundary drift");
  if(stage){
    must(onlyOne(rows,"APPBASIS_RUNTIME_ENVIRONMENT","plain_text").text===
      "generated-preview-ulc-linz"&&
      onlyOne(rows,"APPBASIS_REGISTRATION_CALENDAR_V17","plain_text").text===
      "t19-stage-protected"&&
      onlyOne(rows,"APPBASIS_ULC_PILOT_TRAINING_WRITE_GUARD","plain_text").text===
      "disabled","Stage runtime/security flags drift");
  }else{
    must(!rows.some(x=>x.name==="APPBASIS_RUNTIME_ENVIRONMENT"||
      x.name==="APPBASIS_REGISTRATION_CALENDAR_V17"),
      "Stage-only flags must never enter Production");
  }
  must(!rows.some(x=>x.name==="DATABASE_URL"||
    x.name==="ULC_LINZ_PRODUCTION_MIGRATION_DATABASE_URL"),
    "direct database/migration URL binding is forbidden");
  return Object.freeze({applicationHyperdriveId:app,securityHyperdriveId:audit});
}

/** Same checked-out source, two isolated configs; NO credentials or deploy. */
export function renderK04CanonicalWorkerConfigs({buildSha,stageBindings,productionBindings}={}){
  must(SHA.test(buildSha||""),"reviewed main SHA missing");
  const stageIds=assertK04ProtectedBindings("stage",stageBindings);
  const productionIds=assertK04ProtectedBindings("production",productionBindings);
  const historicStage=renderUlcT19StageConfig({
    applicationHyperdriveId:stageIds.applicationHyperdriveId,
    securityHyperdriveId:stageIds.securityHyperdriveId,
    buildSha,
  });
  // Reuse every proven T19 Stage binding/route rule, not its historical
  // production-only entrypoint. This is config selection, not a source overlay.
  must(historicStage.main==="./worker/production-protected.ts",
    "original protected Stage renderer no longer matches pinned source");
  const stage=Object.freeze({...historicStage,main:K04_ENTRYPOINT});
  // This K04 Production Worker is served ONLY on its workers.dev URL.
  // The generic production renderer disables workers.dev because other apps
  // have custom routes. For ULC K04 that would remove the ONLY public ingress.
  // Override exactly this route flag, never the generic renderer or bindings.
  const productionBase=renderGeneratedProductionWranglerConfig({
    appId:"ulc-linz",
    hyperdriveId:productionIds.applicationHyperdriveId,
    securityLogHyperdriveId:productionIds.securityHyperdriveId,
    baseURL:K04_PRODUCTION_URL,
    buildSha,
    entrypoint:K04_ENTRYPOINT,
  });
  must(productionBase.workers_dev===false&&
    productionBase.preview_urls===false&&
    productionBase.keep_vars===true&&
    productionBase.route===undefined&&productionBase.routes===undefined,
    "generic Production renderer route baseline changed");
  const production=Object.freeze({...productionBase,workers_dev:true});
  for(const [kind,cfg] of [["stage",stage],["production",production]]){
    const isStage=kind==="stage";
    must(cfg.main===K04_ENTRYPOINT&&cfg.keep_vars===true&&
      cfg.preview_urls===false&&
      cfg.workers_dev===true&&
      cfg.name===(isStage?K04_STAGE_WORKER:K04_PRODUCTION_WORKER)&&
      cfg.vars?.APPBASIS_BASE_URL===(isStage?K04_STAGE_URL:K04_PRODUCTION_URL)&&
      cfg.vars?.APPBASIS_BUILD_SHA===buildSha&&
      cfg.hyperdrive?.length===2&&
      cfg.routes===undefined&&cfg.route===undefined&&
      cfg.r2_buckets===undefined&&cfg.unsafe===undefined,
      kind+" canonical source config is not protected");
    // Wrangler receives secret material exclusively from an approved, scoped
    // release job. Never persist or synthesize the auth secret in this config.
    // Existing Wrangler renderer exposes metadata only:
    // secrets: {required:["BETTER_AUTH_SECRET"]}; no secret VALUE exists.
    // Validate this exact metadata shape, then OMIT it from the config.
    const {secrets:metadata,...runtime}=cfg;
    must((metadata===undefined||
        (object(metadata)&&Object.keys(metadata).length===1&&
          Array.isArray(metadata.required)&&metadata.required.length===1&&
          metadata.required[0]==="BETTER_AUTH_SECRET"))&&
      !JSON.stringify(runtime).includes("BETTER_AUTH_SECRET"),
      "secret value or unreviewed auth binding in config");
  }
  const origins=[...stage.hyperdrive,...production.hyperdrive].map(x=>x.id);
  must(new Set(origins).size===4,
    "Stage and Production must use FOUR distinct application/audit Hyperdrives");
  // A metadata-only 'secrets' field (if a renderer supplies one) must not
  // be written to Wrangler config; the existing renderer's output is preserved
  // for validation, but executable configs omit that metadata.
  const strip=cfg=>{const {secrets:_metadata,...runtime}=cfg;return runtime;};
  return Object.freeze({stage:Object.freeze(strip(stage)),
    production:Object.freeze(strip(production))});
}

/**
 * K04 Stage calendar restoration: pure, provider-free rendering only.
 * This function is not release authorization. Its output can only be used by a
 * separately reviewed, authenticated Stage-only operator workflow with live
 * K04 recovery receipt, G04-v17 DB/role/trigger attestation and Production
 * unchanged checks. Never call it in the historical recovery/production run.
 * The source adapter continues to default to the protected T19 (OFF) marker.
 */
export const K04_STAGE_CALENDAR_RESTORE_GO="ULC-K04-CALENDAR-STAGE-RESTORE-ONLY";
export function renderK04StageCalendarRestoreConfig({configs,operatorGo}={}){
  must(operatorGo===K04_STAGE_CALENDAR_RESTORE_GO,
    "no independently approved Stage calendar restoration intent");
  const stage=configs?.stage,production=configs?.production;
  must(object(stage)&&object(production)&&object(stage.vars)&&
    object(production.vars)&&stage.main===K04_ENTRYPOINT&&
    production.main===K04_ENTRYPOINT&&
    stage.name===K04_STAGE_WORKER&&
    production.name===K04_PRODUCTION_WORKER&&
    stage.vars.APPBASIS_BASE_URL===K04_STAGE_URL&&
    production.vars.APPBASIS_BASE_URL===K04_PRODUCTION_URL&&
    stage.vars.APPBASIS_RUNTIME_ENVIRONMENT==="generated-preview-ulc-linz"&&
    stage.vars.APPBASIS_GENERATED_APP_ID==="ulc-linz"&&
    stage.vars.APPBASIS_REGISTRATION_CALENDAR_V17==="t19-stage-protected"&&
    stage.vars.APPBASIS_ULC_PILOT_TRAINING_WRITE_GUARD==="disabled"&&
    !Object.hasOwn(production.vars,"APPBASIS_REGISTRATION_CALENDAR_V17")&&
    !Object.hasOwn(production.vars,"APPBASIS_RUNTIME_ENVIRONMENT")&&
    stage.keep_vars===true&&production.keep_vars===true&&
    stage.workers_dev===true&&production.workers_dev===true&&
    stage.preview_urls===false&&production.preview_urls===false&&
    stage.routes===undefined&&production.routes===undefined&&
    stage.route===undefined&&production.route===undefined&&
    stage.r2_buckets===undefined&&production.r2_buckets===undefined,
    "wrong canonical Stage/Production calendar restoration baseline");
  const restoredStage=Object.freeze({
    ...stage,
    vars:Object.freeze({
      ...stage.vars,
      APPBASIS_REGISTRATION_CALENDAR_V17:"enabled",
    }),
  });
  // Production config must be exactly the SAME reference and bytes; no
  // production-specific calendar pathway, secret, route or binding mutation.
  return Object.freeze({stage:restoredStage,production});
}

/**
 * Source-only comparison does NOT authorize production. Require a signed,
 * successful canonical Stage LIVE receipt on the exact candidate first.
 */
export function assertK04ProductionStageFence({mainSha,sourceDigest,bundleDigest,
  stage,canonicalStageReceipt}={}){
  must(SHA.test(mainSha||"")&&DIGEST.test(sourceDigest||"")&&
    DIGEST.test(bundleDigest||""),
    "exact reviewed production source and full compiled bundle missing");
  must(object(stage)&&object(canonicalStageReceipt)&&
    canonicalStageReceipt.kind==="k04-canonical-stage-live"&&
    canonicalStageReceipt.mainSha===mainSha&&
    canonicalStageReceipt.sourceDigest===sourceDigest&&
    canonicalStageReceipt.bundleDigest===bundleDigest&&
    canonicalStageReceipt.stageVersion===stage.version&&
    canonicalStageReceipt.stageBuildSha===stage.buildSha&&
    canonicalStageReceipt.productionUnchanged===true&&
    Number.isSafeInteger(canonicalStageReceipt.evidenceId)&&
    canonicalStageReceipt.evidenceId>0,
    "no independently signed LIVE canonical Stage acceptance for production");
  return true;
}

/** This can only acknowledge CONTRACT parity, NEVER deployment readiness. */
export function assertK04OfflineCandidate({mainSha,sourceDigest,
  stageBundleDigest,productionBundleDigest}={}){
  must(SHA.test(mainSha||"")&&DIGEST.test(sourceDigest||"")&&
    DIGEST.test(stageBundleDigest||"")&&
    stageBundleDigest===productionBundleDigest,
    "canonical source or identical Wrangler bundle digests unverified");
  return Object.freeze({status:"OFFLINE_CONTRACT_PASS_NO_DEPLOY_APPROVAL",
    mainSha,sourceDigest,stageBundleDigest,providerWrites:0,databaseWrites:0});
}
