/**
 * T54 Production PRE-FLIGHT ONLY.
 *
 * Strictly read-only: GitHub GET, Cloudflare GET, PostgreSQL SELECT inside
 * READ ONLY transaction, and unauthenticated GETs against existing Workers.
 * No SQL DDL/DML, role GRANT, Wrangler invocation, GitHub deployments,
 * backup execution, Worker version upload, DNS or secret mutation.
 *
 * The current #836 one-click Worker-only release is NOT a T54 migration path.
 * This standalone proof deliberately cannot deploy even after success.
 */
import {createHmac} from "node:crypto";
import {createPostgresDatabase} from "../packages/database/src/node-runtime.mjs";
import {readLastSuccessfulRelease,verifyGreenMainCI} from
  "./ulc-linz-release-provenance.mjs";
import {readLatestT54StageGuardRecoveryEvidence} from
  "./ulc-linz-t54-stage-guard-recovery-provenance.mjs";
import {normalizedBindings,trafficVersion,providerOrigin} from
  "./ulc-linz-t45-worker-only-release.mjs";
import {
  verifyT41EncryptedBackupJobs,verifyT41ExactProductionUrls,
  verifyT41BoundProductionHyperdrives,
} from "./ulc-linz-t41-production-evidence.mjs";
import {assembleT54ProductionCutoverSources,classifyT54ProductionCutover,
  T54_PRODUCTION_NEXT} from "./ulc-linz-t54-production-cutover.mjs";

export const T54_PROD_READINESS_WORKFLOW=
  "ulc-linz-t54-production-readiness.yml";
export const T54_PROD_WORKER="appbasis-ulc-linz-production";
export const T54_STAGE_WORKER="appbasis-ulc-linz";
export const T54_PROD_URL="https://appbasis-ulc-linz-production.martin-irrgeher.workers.dev";
export const T54_STAGE_URL="https://appbasis-ulc-linz.martin-irrgeher.workers.dev";
export const T54_EXPECTED_T51_REVISION="ulc-t51-compact-plan-block-parameters-20261208";
const REPO="martinirrgeher-cloud/appbasis";
const AUTH_HMAC="0fc9e37061dccdfd34333d0378bdb20e55084d4455fcbc89d09ebba3eb5bd100";
const ID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const SHA=/^[a-f0-9]{40}$/;
const DIGEST=/^[a-f0-9]{64}$/;
export function stop(msg){throw Error("ULC T54 PROD READ-ONLY STOP: "+msg);}
function must(ok,msg){if(!ok)stop(msg);}
function env(name){
  const v=process.env[name];
  must(typeof v==="string"&&v.length>0,"missing protected "+name);
  return v;
}
/** Strictly restrict source to the protected manual preflight workflow. */
export function assertT54ReadinessSession(github,workflow=T54_PROD_READINESS_WORKFLOW){
  must(github?.GITHUB_EVENT_NAME==="workflow_dispatch"&&
    github?.GITHUB_REF==="refs/heads/main"&&
    github?.GITHUB_RUN_ATTEMPT==="1"&&
    github?.GITHUB_REPOSITORY===REPO&&
    typeof github?.GITHUB_WORKFLOW_REF==="string"&&
    github.GITHUB_WORKFLOW_REF.endsWith(
      "/"+workflow+"@refs/heads/main")&&
    SHA.test(github?.GITHUB_SHA||""),
    "read-only session must be manual first attempt on exact main workflow");
  return github.GITHUB_SHA;
}
/** Validates already-signed GitHub ledger and Stage recovery receipts. */
export function assertT54SignedReleaseSnapshot({
  previous,receipt,stageVersion,stageBuildSha,productionVersion,
  productionBuildSha,candidate,
}){
  must(previous?.candidateRevision===T54_EXPECTED_T51_REVISION&&
    SHA.test(previous.sha||"")&&ID.test(previous.productionVersion||"")&&
    previous.schemaTables===70&&
    receipt?.baseSha===previous.sha&&
    receipt?.baseDeploymentId===previous.deploymentId&&
    receipt?.productionVersion===previous.productionVersion&&
    receipt?.stageVersion===stageVersion&&
    receipt?.stageBuildSha===stageBuildSha&&
    receipt?.sha===stageBuildSha&&
    stageVersion!==previous.stageVersion&&
    productionVersion===previous.productionVersion&&
    // Existing T49–T51 Production Worker-only uploads preserve old non-secret
    // APPBASIS_BUILD_SHA through keep_vars=true. It is not authoritative for
    // these releases. The exact live 100%-version must match the signed
    // immutable GitHub Production receipt instead.
    (productionBuildSha===null||SHA.test(productionBuildSha||""))&&
    ID.test(stageVersion||"")&&
    candidate?.candidateRevision==="ulc-t54-prod-two-phase-bridge-final-v1"&&
    DIGEST.test(candidate.releaseDigest||"")&&
    candidate.t54SignedStageCandidateDigest===receipt.candidateDigest&&
    DIGEST.test(receipt.candidateDigest||"")&&
    candidate.databaseMigrations===0&&candidate.providerWrites===0&&
    candidate.deployApproved===false,
    "signed T51 Production / T54 Stage / exact source provenance mismatch");
  return Object.freeze({
    productionVersion,stageVersion,
    releaseDigest:candidate.releaseDigest,
    candidateDigest:receipt.candidateDigest,
    sourceEvidenceVerified:true,providerWrites:0,
  });
}
export function assertT54ProtectedBindings({
  production,stage,productionBuildSha,stageBuildSha,
}){
  must(Array.isArray(production)&&Array.isArray(stage),
    "live Worker binding inventory missing");
  const one=(list,name,type,value)=>{
    const rows=list.filter(x=>x.name===name&&x.type===type&&
      (value===undefined||x.text===value));
    must(rows.length===1,"required existing binding changed: "+name);
    return rows[0];
  };
  one(production,"APPBASIS_BASE_URL","plain_text",T54_PROD_URL);
  one(production,"BETTER_AUTH_SECRET","secret_text");
  // The actual T41/T49/T51 Production release guards did not require a
  // Production APPBASIS_BUILD_SHA binding. Preserve that existing contract:
  // if present, its retained value must be well-formed; if absent, the
  // signed live 100%-version receipt remains the sole Production proof.
  must(productionBuildSha===null||SHA.test(productionBuildSha||""),
    "existing Production retained build SHA invalid");
  if(productionBuildSha===null)
    must(!production.some(b=>b.name==="APPBASIS_BUILD_SHA"),
      "ambiguous Production build SHA");
  else one(production,"APPBASIS_BUILD_SHA","plain_text",productionBuildSha);
  one(stage,"APPBASIS_BASE_URL","plain_text",T54_STAGE_URL);
  one(stage,"APPBASIS_RUNTIME_ENVIRONMENT","plain_text",
    "generated-preview-ulc-linz");
  one(stage,"BETTER_AUTH_SECRET","secret_text");
  one(stage,"APPBASIS_BUILD_SHA","plain_text",stageBuildSha);
  for(const list of [production,stage]){
    const app=one(list,"HYPERDRIVE","hyperdrive");
    const audit=one(list,"SECURITY_LOG_HYPERDRIVE","hyperdrive");
    must(typeof app.id==="string"&&app.id.length>0&&
      typeof audit.id==="string"&&audit.id.length>0&&
      app.id!==audit.id,"application/audit Hyperdrives missing or equal");
  }
  return Object.freeze({bindingsVerified:true,providerWrites:0});
}

/** Verify that the STAGE Worker still points to its own isolated Neon project. */
/**
 * Cloudflare GET /hyperdrive/configs/{id} returns {success,result}.
 * The historical T41 validator requires the unwrapped configuration
 * ({id,name,origin,caching}) while providerOrigin() deliberately consumes
 * the complete API envelope. Never pass the envelope to the raw validator.
 */
export function unwrapT54HyperdriveConfig(response){
  const value=response?.result;
  must(response?.success===true&&
    value&&typeof value==="object"&&!Array.isArray(value)&&
    typeof value.id==="string"&&value.id.length>0&&
    typeof value.name==="string"&&value.name.length>0&&
    value.origin&&typeof value.origin==="object"&&
    value.caching&&typeof value.caching==="object"&&
    value.caching.disabled===true,
    "Cloudflare Hyperdrive GET envelope is missing a raw, uncached configuration");
  return value;
}

/**
 * Verify the exact production application and security-log Hyperdrive
 * resources against their live bindings and separately pinned Neon URLs.
 */
export function assertT54ProductionHyperdriveReadback({
  applicationResponse,securityLogResponse,
  applicationUrl,securityLogUrl,applicationId,securityLogId,
}={}){
  const proof=verifyT41BoundProductionHyperdrives({
    applicationUrl,securityLogUrl,
    applicationHyperdriveId:applicationId,
    securityLogHyperdriveId:securityLogId,
    applicationConfig:unwrapT54HyperdriveConfig(applicationResponse),
    securityLogConfig:unwrapT54HyperdriveConfig(securityLogResponse),
  });
  must(proof?.liveT40BindingsMatchExactProductionOrigin===true,
    "Production Hyperdrive raw configs differ from the pinned Neon origins");
  return Object.freeze({verified:true,providerWrites:0});
}

export function assertT54StageHyperdriveOrigins({
  application,securityLog,productionApplication,
}={}){
  must(application?.name==="appbasis-ulc-linz-preview"&&
    securityLog?.name==="appbasis-ulc-linz-preview-security-log"&&
    application?.database==="appbasis_ulc_linz_preview"&&
    securityLog?.database==="appbasis_ulc_linz_preview"&&
    application?.user==="appbasis_ulc_linz_preview_application"&&
    securityLog?.user==="appbasis_ulc_linz_preview_security_log"&&
    application?.cachingDisabled===true&&
    securityLog?.cachingDisabled===true&&
    typeof application.host==="string"&&application.host.length>0&&
    application.host===securityLog.host&&
    application.port===securityLog.port&&
    typeof productionApplication?.host==="string"&&
    application.host!==productionApplication.host,
    "Stage Hyperdrives are no longer isolated to the protected Preview Neon origin");
  return true;
}

export function assertT54AnonymousProbe({worker,endpoint,status}){
  must([T54_STAGE_WORKER,T54_PROD_WORKER].includes(worker)&&
    ["/api/modules/exercise-catalog/options",
     "/api/modules/training-plans",
     "/api/modules/training-documentation"].includes(endpoint)&&
    (status===401||status===403),
    "protected API readiness failure (HTTP 500 / possible auth bypass)");
  return true;
}
export function classifyT54ReadOnlyBaseline(row,options){
  // Detect ANY definition of the named column/constraint. Merely counting
  // correctly-shaped definitions as zero would misclassify a malformed v3
  // object as v2 and make the later unconditionally additive DDL fail.
  must(row?.set_details_any_count===0&&row?.set_check_any_count===0,
    "Production contains unexpected set_details column or constraint definition");
  const result=classifyT54ProductionCutover(row,options);
  must(result.next===T54_PRODUCTION_NEXT.EXPAND_SCHEMA&&
    result.schema==="v2"&&result.optionDeleteAllowed===false,
    "Production is not the expected pre-migration T51/v2/no-DELETE state");
  return result;
}
export function assertT54ProductionAuthSecret(secret){
  must(typeof secret==="string"&&secret.length>=32&&secret.trim()===secret,
    "Production auth secret missing or malformed");
  const digest=createHmac("sha256",secret)
    .update("appbasis:ulc-linz:production:better-auth-secret:v1")
    .digest("hex");
  must(digest===AUTH_HMAC,"Production Better Auth secret has drifted");
  return true;
}
async function requestJson(url,token){
  const r=await fetch(url,{headers:{
    Authorization:"Bearer "+token,
    Accept:"application/json",
  },signal:AbortSignal.timeout(30000)});
  must(r.ok,"read-only provider status "+r.status+" at "+new URL(url).pathname);
  return r.json();
}
async function readOnlyProbe(worker,origin,endpoint){
  const response=await fetch(origin+endpoint,{
    method:"GET",signal:AbortSignal.timeout(30000),
  });
  assertT54AnonymousProbe({worker,endpoint,status:response.status});
}
async function validateWorkerMetadata(cf,name){
  const worker=await cf("/workers/workers/"+name);
  must(worker?.result?.name===name&&
    worker.result.subdomain?.enabled===true&&
    worker.result.subdomain?.previews_enabled===false&&
    Array.isArray(worker.result.references?.domains)&&
    worker.result.references.domains.length===0,
    "Worker routing/domain/preview configuration changed: "+name);
  const deployed=await cf("/workers/scripts/"+name+"/deployments");
  return trafficVersion(deployed);
}
function getWorkerBindings(raw){
  const stripped=normalizedBindings(raw);
  const found=raw?.result?.resources?.bindings?.filter(b=>
    b.name==="APPBASIS_BUILD_SHA");
  must(Array.isArray(found)&&found.length<=1&&
    (found.length===0||(found[0]?.type==="plain_text"&&
      SHA.test(found[0].text||""))),
    "malformed or duplicate retained APPBASIS_BUILD_SHA");
  // Do not infer the current Production build from a missing/stale retained
  // variable. The immutable Worker UUID and signed GitHub ledger are the pin.
  const sha=found.length===1?found[0].text:null;
  const bindings=stripped.map(b=>b.name==="APPBASIS_BUILD_SHA"
    ?{...b,text:sha}:b);
  return {bindings,sha};
}
async function latestBackup({repo,token}){
  const runs=await requestJson(
    "https://api.github.com/repos/"+repo+
    "/actions/workflows/ulc-linz-k2-encrypted-backup.yml/runs"+
    "?branch=main&status=completed&per_page=20",token);
  must(Array.isArray(runs.workflow_runs),"signed K2 runs unavailable");
  for(const run of runs.workflow_runs){
    if(run?.conclusion!=="success")continue;
    const age=Date.now()-Date.parse(run.created_at);
    if(!Number.isFinite(age)||age<0||age>48*60*60*1000)continue;
    const jobs=await requestJson(
      "https://api.github.com/repos/"+repo+
      "/actions/runs/"+run.id+"/jobs?per_page=100&page=1",token);
    try{
      const proof=verifyT41EncryptedBackupJobs({run,jobs});
      if(proof.encryptedR2BackupVerified===true)return run.id;
    }catch{ /* reject incomplete/applied-false evidence; not an exception bypass */ }
  }
  stop("no recent exact-source encrypted EU-R2 K2 backup");
}
async function productionDatabaseInventory(dbUrl){
  const db=createPostgresDatabase(dbUrl);
  try{
    const rows=await db.client.begin(async tx=>{
      await tx.unsafe("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY");
      return tx.unsafe([
        "SELECT current_database() AS database_name,current_user AS role_name,",
        "(SELECT count(*)::int FROM pg_catalog.pg_tables",
        " WHERE schemaname='public') AS table_count,",
        "(SELECT count(*)::int FROM public.ulc_linz_exercise_option",
        " WHERE organization_id='ulc-linz') AS options_count,",
        "(SELECT count(*)::int FROM public.appbasis_training_plan_revision_item)",
        " AS plan_item_count,",
        // System catalog visibility cannot be reduced by application-role
        // column grants. information_schema could hide an existing column
        // with no SELECT rights, falsely making it appear absent.
        "(SELECT count(*)::int FROM pg_catalog.pg_attribute",
        " WHERE attrelid='public.appbasis_training_plan_revision_item'::regclass",
        " AND attname='set_details' AND attnum>0 AND NOT attisdropped)",
        " AS set_details_any_count,",
        "(SELECT count(*)::int FROM pg_constraint",
        " WHERE conrelid='public.appbasis_training_plan_revision_item'::regclass",
        " AND conname='appbasis_training_plan_set_details_valid')",
        " AS set_check_any_count,",
        "(SELECT count(*)::int FROM information_schema.columns",
        " WHERE table_schema='public' AND table_name='appbasis_training_plan_revision_item'",
        " AND column_name='set_details' AND data_type='jsonb'",
        " AND is_nullable='YES' AND column_default IS NULL) AS set_details_column_count,",
        "(SELECT count(*)::int FROM pg_constraint",
        " WHERE conrelid='public.appbasis_training_plan_revision_item'::regclass",
        " AND conname='appbasis_training_plan_set_details_valid' AND convalidated",
        " AND pg_get_constraintdef(oid) LIKE '%jsonb_array_length(set_details)%')",
        " AS set_details_check_count,",
        "has_table_privilege(current_user,'public.ulc_linz_exercise_option','SELECT') AS sel,",
        "has_table_privilege(current_user,'public.ulc_linz_exercise_option','INSERT') AS ins,",
        "has_table_privilege(current_user,'public.ulc_linz_exercise_option','UPDATE') AS upd,",
        "has_table_privilege(current_user,'public.ulc_linz_exercise_option','DELETE') AS del,",
        "has_table_privilege(current_user,'public.ulc_linz_exercise_option','TRUNCATE') AS trunc,",
        "false AS set_read,false AS set_insert,false AS set_update",
      ].join(" "));
    });
    must(Array.isArray(rows)&&rows.length===1,
      "Production application-role SQL snapshot missing");
    return rows[0];
  }finally{await db.client.end().catch(()=>{});}
}
export async function verifyT54ProductionReadiness({workflow=T54_PROD_READINESS_WORKFLOW}={}){
  const sha=assertT54ReadinessSession(process.env,workflow);
  const repo=env("GITHUB_REPOSITORY");
  const token=env("GH_TOKEN");
  const main=await requestJson(
    "https://api.github.com/repos/"+repo+"/branches/main",token);
  must(main?.commit?.sha===sha,"current main moved since manual preflight started");
  await verifyGreenMainCI({repo,sha,token});
  const previous=await readLastSuccessfulRelease({repo,sha,token});
  const receipt=await readLatestT54StageGuardRecoveryEvidence({
    repo,sha,token,
  });
  must(receipt!==null,"T54 Stage signed live receipt missing");
  const applicationUrl=env("ULC_LINZ_PRODUCTION_DATABASE_URL");
  const migrationUrl=env("ULC_LINZ_PRODUCTION_MIGRATION_DATABASE_URL");
  const securityLogUrl=env("ULC_LINZ_SECURITY_LOG_INGEST_DATABASE_URL");
  must(verifyT41ExactProductionUrls({applicationUrl,migrationUrl,securityLogUrl})
    .exactProductionOriginVerified===true,
    "Production Neon origin/owner/audit credentials not exact");
  assertT54ProductionAuthSecret(
    env("ULC_LINZ_PRODUCTION_BETTER_AUTH_SECRET"));
  const backupRunId=await latestBackup({repo,token});
  const account=env("CLOUDFLARE_ACCOUNT_ID");
  const cfToken=env("CLOUDFLARE_API_TOKEN");
  const cf=async route=>{
    const v=await requestJson(
      "https://api.cloudflare.com/client/v4/accounts/"+account+route,cfToken);
    must(v?.success===true,"Cloudflare read-only result refused");
    return v;
  };
  const [prodVersion,stageVersion]=await Promise.all([
    validateWorkerMetadata(cf,T54_PROD_WORKER),
    validateWorkerMetadata(cf,T54_STAGE_WORKER),
  ]);
  const [rawProd,rawStage]=await Promise.all([
    cf("/workers/scripts/"+T54_PROD_WORKER+"/versions/"+prodVersion),
    cf("/workers/scripts/"+T54_STAGE_WORKER+"/versions/"+stageVersion),
  ]);
  const production=getWorkerBindings(rawProd),
    stage=getWorkerBindings(rawStage);
  must(SHA.test(stage.sha||""),
    "T54 Stage must carry its exact signed build SHA");
  assertT54ProtectedBindings({
    production:production.bindings,stage:stage.bindings,
    productionBuildSha:production.sha,stageBuildSha:stage.sha,
  });
  const extract=list=>name=>{
    const match=list.filter(b=>b.name===name&&b.type==="hyperdrive");
    must(match.length===1&&typeof match[0].id==="string"&&match[0].id.length>0,
      "required existing "+name+" Hyperdrive absent");
    return match[0].id;
  };
  const prodId=extract(production.bindings);
  const appId=prodId("HYPERDRIVE"),
    auditId=prodId("SECURITY_LOG_HYPERDRIVE");
  const [appConfig,auditConfig]=await Promise.all([
    cf("/hyperdrive/configs/"+appId),
    cf("/hyperdrive/configs/"+auditId),
  ]);
  assertT54ProductionHyperdriveReadback({
    applicationResponse:appConfig,securityLogResponse:auditConfig,
    applicationUrl,securityLogUrl,
    applicationId:appId,securityLogId:auditId,
  });
  const originA=providerOrigin(appConfig),originB=providerOrigin(auditConfig);
  must(JSON.stringify(originA)!==JSON.stringify(originB),
    "Production app and audit origin unexpectedly coincide");
  const stageId=extract(stage.bindings);
  const [stageAppConfig,stageAuditConfig]=await Promise.all([
    cf("/hyperdrive/configs/"+stageId("HYPERDRIVE")),
    cf("/hyperdrive/configs/"+stageId("SECURITY_LOG_HYPERDRIVE")),
  ]);
  assertT54StageHyperdriveOrigins({
    application:providerOrigin(stageAppConfig),
    securityLog:providerOrigin(stageAuditConfig),
    productionApplication:originA,
  });
  const row=await productionDatabaseInventory(applicationUrl);
  const state=classifyT54ReadOnlyBaseline(row,{
    workerPhase:"legacy",stageEvidenceValid:true,backupValid:true,
  });
  const candidate=await assembleT54ProductionCutoverSources();
  const proof=assertT54SignedReleaseSnapshot({
    previous,receipt,stageVersion,stageBuildSha:stage.sha,
    productionVersion:prodVersion,productionBuildSha:production.sha,
    candidate,
  });
  for(const [worker,origin] of [
    [T54_PROD_WORKER,T54_PROD_URL],
    [T54_STAGE_WORKER,T54_STAGE_URL],
  ]){
    const health=await fetch(origin+"/api/health",{
      signal:AbortSignal.timeout(30000),
    });
    must(health.status===200,"health endpoint not 200: "+worker);
    for(const endpoint of [
      "/api/modules/exercise-catalog/options",
      "/api/modules/training-plans",
      "/api/modules/training-documentation",
    ])await readOnlyProbe(worker,origin,endpoint);
  }
  const mainAgain=await requestJson(
    "https://api.github.com/repos/"+repo+"/branches/main",token);
  must(mainAgain?.commit?.sha===sha&&
    await validateWorkerMetadata(cf,T54_PROD_WORKER)===prodVersion&&
    await validateWorkerMetadata(cf,T54_STAGE_WORKER)===stageVersion,
    "main or Worker versions changed during read-only preflight");
  const summary=Object.freeze({
    status:"PASS_READ_ONLY_NO_RELEASE_AUTHORIZED",
    schema:state.schema,
    next:state.next,
    stageVersion:proof.stageVersion,
    productionVersion:proof.productionVersion,
    backupRunId,
    applicationRole:"ulc_linz_application",
    publicTables:row.table_count,
    planRevisions:row.plan_item_count,
    catalogOptions:row.options_count,
    optionDeleteAllowed:false,optionTruncateAllowed:false,
    digest:proof.releaseDigest,
    productionDatabaseWrites:0,workerUploads:0,trafficChanges:0,
    providerMutations:0,
  });
  console.log("ULC T54 PRODUCTION READ-ONLY PREFLIGHT PASS "+JSON.stringify(summary));
  console.log("NO PROD GO: no SQL/schema/role/Worker/secret/deployment changes made.");
  return summary;
}
if(process.argv[1]&&
  import.meta.url===new URL("file://"+process.argv[1]).href){
  if(process.argv.length!==3||process.argv[2]!=="check")
    stop("only read-only 'check' mode allowed");
  await verifyT54ProductionReadiness();
}
