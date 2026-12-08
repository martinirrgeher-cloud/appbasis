/**
 * T54 Stage READINESS ONLY. Never writes to Neon, Cloudflare, GitHub Deployments
 * or GitHub Actions. This is intentionally NOT a Worker release script.
 * No merge or role/permission grant is implied by a green result.
 */
import {createPostgresDatabase} from "../packages/database/src/node-runtime.mjs";
import {verifyReleaseSession,verifyGreenMainCI,
  readLastSuccessfulRelease,verifyPreviousRuntime} from "./ulc-linz-release-provenance.mjs";
import {readLatestStageOnlyEvidence,applyStageOnlyEvidence}
  from "./ulc-linz-t52-stage-provenance.mjs";
import {resolveUlcLinzD4PreviewHyperdrives,
  validateUlcLinzD4PreviewDatabaseUrls} from "./ulc-linz-d4-preview-hyperdrive.mjs";
import {normalizedBindings,trafficVersion,providerOrigin}
  from "./ulc-linz-t45-worker-only-release.mjs";
import {assembleT54VocabularyCandidate}
  from "./ulc-linz-t54-option-overlay.mjs";
import {cleanupT52IndividualSets}
  from "./ulc-linz-t52-individual-sets.mjs";

const REPO="martinirrgeher-cloud/appbasis";
const WORKFLOW="ulc-linz-t54-stage-readiness.yml";
const STAGE="appbasis-ulc-linz";
const PROD="appbasis-ulc-linz-production";
const EXPECTED_DB="appbasis_ulc_linz_preview";
const EXPECTED_ROLE="appbasis_ulc_linz_preview_application";
const STAGE_URL="https://appbasis-ulc-linz.martin-irrgeher.workers.dev";
const SHA=/^[a-f0-9]{40}$/;
const DIGEST=/^[a-f0-9]{64}$/;
export function stop(message){throw Error("ULC T54 READ-ONLY STOP: "+message);}
function must(ok,message){if(!ok)stop(message);}
function required(name){
  const v=process.env[name];
  must(typeof v==="string"&&v.length>0,"missing "+name);
  return v;
}
async function requestJson(url,token){
  const r=await fetch(url,{headers:{
    Authorization:"Bearer "+token,
    Accept:"application/json",
  },signal:AbortSignal.timeout(30000)});
  must(r.ok,"read-only HTTP "+r.status+" at "+new URL(url).pathname);
  return r.json();
}
export function checkInventory({
  combined,receipt,stageVersion,stageBuildSha,productionVersion,
  optionDeleteGrant,dbName,dbRole,tables,setDetailColumn,validSetDetailsConstraint,
  optionRows,foreignOptionRows,
}){
  must(combined?.schemaTables===70&&
    receipt?.baseSha===combined.sha&&
    receipt?.baseDeploymentId===combined.deploymentId&&
    receipt?.productionVersion===combined.productionVersion,
    "signed T52 Stage receipt does not chain to last Production release");
  const effective=applyStageOnlyEvidence(combined,receipt);
  verifyPreviousRuntime({previous:effective,stageVersion,
    stageBuildSha,productionVersion});
  must(receipt.stageVersion===stageVersion&&
    receipt.stageBuildSha===stageBuildSha,
    "live Stage no longer matches signed T52 receipt");
  must(dbName===EXPECTED_DB&&dbRole===EXPECTED_ROLE&&
    tables===70&&setDetailColumn===1&&validSetDetailsConstraint===1&&
    Number.isInteger(optionRows)&&optionRows>=1&&
    foreignOptionRows===0,
    "Stage data schema / tenant / role was changed unexpectedly");
  must(typeof optionDeleteGrant==="boolean",
    "option DELETE privilege could not be verified");
  // A false DELETE privilege is normal before the operator grants it.
  // Even if true, this read-only workflow NEVER changes provider state.
  return Object.freeze({
    source:"T52-signed-stage",stageVersion,
    productionVersion,stageBuildSha,
    optionDeleteGrant,requiresStageDeleteGo:!optionDeleteGrant,
    liveWrites:0,productionWrites:0,
  });
}
async function run(){
  verifyReleaseSession(process.env);
  must(process.env.GITHUB_REPOSITORY===REPO,"wrong repository");
  must(process.env.GITHUB_WORKFLOW_REF?.includes("/"+WORKFLOW+"@refs/heads/main")===true,
    "this is only allowed from the reviewed manual main workflow");
  const repo=required("GITHUB_REPOSITORY"),sha=required("GITHUB_SHA");
  must(SHA.test(sha),"invalid main SHA");
  const token=required("GH_TOKEN");
  const main=await requestJson(
    "https://api.github.com/repos/"+repo+"/branches/main",token);
  must(main?.commit?.sha===sha,"main changed since this run started");
  await verifyGreenMainCI({repo,sha,token});
  const combined=await readLastSuccessfulRelease({repo,sha,token});
  const receipt=await readLatestStageOnlyEvidence({repo,sha,token});
  must(receipt!==null,"T52 signed Stage receipt is missing");
  const account=required("CLOUDFLARE_ACCOUNT_ID");
  const cfToken=required("CLOUDFLARE_API_TOKEN");
  const cf=async route=>{
    const v=await requestJson(
      "https://api.cloudflare.com/client/v4/accounts/"+account+route,cfToken);
    must(v?.success===true,"Cloudflare read-only result refused");
    return v;
  };
  const worker=async name=>{
    const record=await cf("/workers/workers/"+name);
    must(record?.result?.name===name&&
      record.result.subdomain?.enabled===true&&
      record.result.subdomain.previews_enabled===false&&
      Array.isArray(record.result.references?.domains)&&
      record.result.references.domains.length===0,
      "unexpected Worker route/preview configuration: "+name);
    return trafficVersion(await cf("/workers/scripts/"+name+"/deployments"));
  };
  const stageVersion=await worker(STAGE);
  const productionVersion=await worker(PROD);
  const currentStage=await cf("/workers/scripts/"+STAGE+"/versions/"+stageVersion);
  const old=normalizedBindings(currentStage);
  const stageBuildSha=currentStage?.result?.resources?.bindings?.find(b=>
    b.name==="APPBASIS_BUILD_SHA"&&b.type==="plain_text")?.text;
  must(old.some(b=>b.name==="APPBASIS_RUNTIME_ENVIRONMENT"&&
      b.type==="plain_text"&&b.text==="generated-preview-ulc-linz")&&
    old.some(b=>b.name==="APPBASIS_BASE_URL"&&
      b.type==="plain_text"&&b.text===STAGE_URL)&&
    old.some(b=>b.name==="BETTER_AUTH_SECRET"&&b.type==="secret_text"),
    "Stage login, routing or secrets differ from reviewed T52 Worker");
  const appUrl=required("APPBASIS_DATABASE_URL"),
    logUrl=required("APPBASIS_SECURITY_LOG_DATABASE_URL");
  const parsed=validateUlcLinzD4PreviewDatabaseUrls(appUrl,logUrl);
  must(parsed.application.database===EXPECTED_DB&&
    parsed.application.user===EXPECTED_ROLE&&
    parsed.securityLog.user==="appbasis_ulc_linz_preview_security_log",
    "database URL is not the isolated ULC Stage credentials");
  const expected=await resolveUlcLinzD4PreviewHyperdrives({
    accountId:account,apiToken:cfToken,
    applicationDatabaseUrl:appUrl,securityLogDatabaseUrl:logUrl,
  });
  const app=old.filter(b=>b.name==="HYPERDRIVE"&&b.type==="hyperdrive");
  const audit=old.filter(b=>b.name==="SECURITY_LOG_HYPERDRIVE"&&b.type==="hyperdrive");
  must(app.length===1&&audit.length===1&&
    app[0].id===expected.application.id&&
    audit[0].id===expected.securityLog.id&&
    app[0].id!==audit[0].id,
    "Stage application and audit DB bindings are not isolated");
  // Ensure external origins themselves did not drift.
  const a=providerOrigin(await cf("/hyperdrive/configs/"+app[0].id));
  const b=providerOrigin(await cf("/hyperdrive/configs/"+audit[0].id));
  must(a&&b&&JSON.stringify(a)!==JSON.stringify(b),
    "Stage application and audit Hyperdrive origins unexpectedly coincide");
  const db=createPostgresDatabase(appUrl);
  let rows;
  try{
    rows=await db.client.begin(async tx=>{
      await tx.unsafe("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY");
      return tx.unsafe([
        "SELECT current_database() AS database_name,current_user AS role_name,",
        "(SELECT count(*)::int FROM pg_catalog.pg_tables",
        " WHERE schemaname='public') AS table_count,",
        "(SELECT count(*)::int FROM information_schema.columns",
        " WHERE table_schema='public' AND table_name='appbasis_training_plan_revision_item'",
        " AND column_name='set_details' AND data_type='jsonb'",
        " AND is_nullable='YES' AND column_default IS NULL) AS set_details_count,",
        "(SELECT count(*)::int FROM pg_constraint",
        " WHERE conrelid='public.appbasis_training_plan_revision_item'::regclass",
        " AND conname='appbasis_training_plan_set_details_valid' AND convalidated",
        " AND pg_get_constraintdef(oid) LIKE '%jsonb_array_length(set_details)%') AS set_check_count,",
        "(SELECT count(*)::int FROM public.ulc_linz_exercise_option",
        " WHERE organization_id='ulc-linz-preview') AS option_count,",
        "(SELECT count(*)::int FROM public.ulc_linz_exercise_option",
        " WHERE organization_id<>'ulc-linz-preview') AS foreign_options,",
        "has_table_privilege(current_user,'public.ulc_linz_exercise_option','DELETE') AS option_delete",
      ].join(" "));
    });
  }finally{await db.client.end().catch(()=>{});}
  must(Array.isArray(rows)&&rows.length===1,"read-only Stage snapshot missing");
  const x=rows[0];
  const proof=checkInventory({combined,receipt,
    stageVersion,stageBuildSha,productionVersion,
    optionDeleteGrant:x.option_delete,dbName:x.database_name,dbRole:x.role_name,
    tables:x.table_count,setDetailColumn:x.set_details_count,
    validSetDetailsConstraint:x.set_check_count,
    optionRows:x.option_count,foreignOptionRows:x.foreign_options,
  });
  const candidate=await assembleT54VocabularyCandidate();
  must(candidate.featureId==="ulc-t54-option-lifecycle-and-units"&&
    candidate.requiresTrainingPlanSchemaVersion===3&&
    candidate.providerWrites===0&&candidate.databaseMigrations===0&&
    candidate.deployApproved===false&&
    candidate.requiresSeparateStagePermissionGo===true&&
    candidate.requiresSeparateProductionPermissionGo===true&&
    DIGEST.test(candidate.candidateDigest),
    "T54 reviewed candidate contract changed");
  // Repeat GitHub and Workers readback: no mutable provider calls were made.
  const mainAgain=await requestJson(
    "https://api.github.com/repos/"+repo+"/branches/main",token);
  must(mainAgain?.commit?.sha===sha&&
    await worker(STAGE)===stageVersion&&
    await worker(PROD)===productionVersion,
    "main or Worker changed during read-only preflight");
  console.log("ULC T54 STAGE READINESS PASS (READ ONLY): signed T52 Stage"+
    ", Stage DB v3, org/role/Hyperdrive, auth, main CI, Production fence, T54 candidate SHA256;");
  console.log("ULC T54 Stage option DELETE grant="+proof.optionDeleteGrant+
    " (requires separate operator GO before any grant/worker deployment)");
  console.log("ULC T54 no Worker upload, no SQL write, no deployments, no role changes.");
}
if(process.argv[1]&&import.meta.url===new URL("file://"+process.argv[1]).href){
  if(process.argv[2]!=="check"||process.argv.length!==3)
    stop("only 'check' is supported; never deploy or modify permissions");
  await run();
}
