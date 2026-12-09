/**
 * T54: explicit, one-click TESTVERSION-ONLY Worker release.
 * Separate from the normal combined Stage+Production workflow, which MUST NOT
 * ship T54 to Production before the joint T52-v3 migration/release GO.
 * No Neon writes, production Worker writes, grants, secret or route mutations.
 * All HTTP/SQL preflight checks are strictly read-only; import is inert.
 */
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {mkdir,readFile,writeFile,rm,copyFile} from "node:fs/promises";
import {join} from "node:path";
import {createHash} from "node:crypto";
import {createPostgresDatabase} from "../packages/database/src/node-runtime.mjs";
import {renderUlcT19StageConfig} from "./ulc-linz-t19-stage-config.mjs";
import {
  resolveUlcLinzD4PreviewHyperdrives,validateUlcLinzD4PreviewDatabaseUrls,
} from "./ulc-linz-d4-preview-hyperdrive.mjs";
import {normalizedBindings,trafficVersion,providerOrigin} from
  "./ulc-linz-t45-worker-only-release.mjs";
import {cleanupT52IndividualSets} from "./ulc-linz-t52-individual-sets.mjs";
import {assembleT54VocabularyCandidate} from "./ulc-linz-t54-option-overlay.mjs";
import {recordT54StageGuardRecoveryEvidence,assertNoPriorT54StageGuardRecoveryEvidence}
  from "./ulc-linz-t54-stage-guard-recovery-provenance.mjs";
import {assertNoPriorT54StageEvidence} from "./ulc-linz-t54-stage-provenance.mjs";
import {readEffectiveStageReleaseRecord}
  from "./ulc-linz-t52-stage-provenance.mjs";
import {verifyReleaseSession,verifyPreviousRuntime,
  verifyCandidateAdvance,verifyGreenMainCI}
  from "./ulc-linz-release-provenance.mjs";

const STAGE="appbasis-ulc-linz";
const PROD="appbasis-ulc-linz-production";
const STAGE_URL="https://appbasis-ulc-linz.martin-irrgeher.workers.dev";
// Prior versions and prior source sha come from the durable GitHub release ledger.
export const RELEASE_WORKFLOW="ulc-linz-t54-stage-guard-recovery.yml";
export const CANDIDATE_REVISION="ulc-t54-option-lifecycle-unit-stage";
export const CANDIDATE_FEATURE="ulc-t54-option-lifecycle-and-units";
const BASE_T52_RUNTIME_MARKER="ULC_LINZ_CANDIDATE_REVISION:ulc-t52-individual-sets-stage-20261208";
const T52_MARKER="T52_INDIVIDUAL_TRAINING_SETS_V1";
const EXPECTED_STAGE_DB="appbasis_ulc_linz_preview";
const EXPECTED_STAGE_ROLE="appbasis_ulc_linz_preview_application";
const DATA=join(process.env.RUNNER_TEMP||"/tmp","ulc-t54-stage-guard-recovery-state");
const path=name=>join(DATA,name);
const stop=reason=>{throw Error("ULC T54 STAGE RECOVERY STOP: "+reason);};
const must=(ok,reason)=>{if(!ok)stop(reason);};
function env(name){
  const value=process.env[name];
  must(typeof value==="string"&&value.length>0,"missing "+name);
  return value;
}
function guard(){
  verifyReleaseSession(process.env);
  must(process.env.GITHUB_REPOSITORY==="martinirrgeher-cloud/appbasis",
    "wrong GitHub repository");
  must(process.env.GITHUB_WORKFLOW_REF?.includes("/"+RELEASE_WORKFLOW+"@refs/heads/main")===true,
    "only the reviewed T54 Stage guard-recovery workflow on main is allowed");
}
async function previousRecord(){
  const previous=await readEffectiveStageReleaseRecord({
    repo:env("GITHUB_REPOSITORY"),sha:env("GITHUB_SHA"),
    token:env("GH_TOKEN"),
  });
  // Only the signed successful T52 Stage override is eligible as T54 source.
  must(previous.schemaTables===70&&
    previous.candidateRevision==="ulc-t52-individual-sets-stage-20261208"&&
    Number.isSafeInteger(previous.stageEvidenceId)&&
    previous.stageEvidenceId>0,
    "signed T52 Stage baseline missing or superseded");
  return previous;
}
async function requireNoPriorT54Publication(){
  const ctx={repo:env("GITHUB_REPOSITORY"),sha:env("GITHUB_SHA"),token:env("GH_TOKEN")};
  // Refuse to overwrite any signed original T54 live release or this recovery.
  await assertNoPriorT54StageEvidence(ctx);
  await assertNoPriorT54StageGuardRecoveryEvidence(ctx);
}
async function json(url,token){
  const r=await fetch(url,{headers:{
    Authorization:"Bearer "+token,Accept:"application/json",
  },signal:AbortSignal.timeout(30000)});
  must(r.ok,"read-only provider status "+r.status);
  return r.json();
}
async function mainFence(){
  const gh=env("GH_TOKEN"),repo=env("GITHUB_REPOSITORY");
  const r=await json("https://api.github.com/repos/"+repo+"/branches/main",gh);
  must(r?.commit?.sha===env("GITHUB_SHA"),"main advanced since Stage GO");
}
async function cf(route){
  return json("https://api.cloudflare.com/client/v4/accounts/"+
    env("CLOUDFLARE_ACCOUNT_ID")+route,env("CLOUDFLARE_API_TOKEN"));
}
async function deployment(name){
  const worker=await cf("/workers/workers/"+name);
  must(worker?.success===true&&worker?.result?.name===name&&
    worker.result.subdomain?.enabled===true&&
    worker.result.subdomain.previews_enabled===false&&
    Array.isArray(worker.result.references?.domains)&&
    worker.result.references.domains.length===0,"Worker routes drift: "+name);
  return trafficVersion(await cf("/workers/scripts/"+name+"/deployments"));
}
async function bindings(name,version){
  return normalizedBindings(await cf("/workers/scripts/"+name+"/versions/"+version));
}
function idFor(list,name){
  const row=list.filter(x=>x.name===name&&x.type==="hyperdrive"&&
    typeof x.id==="string"&&x.id.length>0);
  must(row.length===1,"required existing Stage binding "+name+" missing");
  return row[0].id;
}
function hasBinding(list,name,type,text){
  return list.some(x=>x.name===name&&x.type===type&&
    (text===undefined||x.text===text));
}

// Security-critical gates are pure and are unit-tested against negative cases.
export function assertT54StageDeletePrivileges(row){
  must(row?.del===true&&row?.trunc===false,
    "T54 Stage DELETE must be enabled and TRUNCATE must be denied");
}
export function assertT54RecoveryVerifiedPostflight({
  proof,stage,prod,previousStage,expectedProd,buildSha,candidateDigest,
}){
  const endpoints=[
    "/api/modules/exercise-catalog/options",
    "/api/modules/training-plans","/api/modules/training-documentation",
  ];
  must(stage!==previousStage&&prod===expectedProd&&
    proof?.stageVersion===stage&&proof?.productionVersion===expectedProd&&
    proof?.buildSha===buildSha&&proof?.candidateDigest===candidateDigest&&
    JSON.stringify(proof?.endpoints)===JSON.stringify(endpoints),
    "Recovery postflight proof does not match exact live Worker version");
}

async function baseline(){return JSON.parse(await readFile(path("baseline.json"),"utf8"));}

async function preflight(){
  guard();await mainFence();
  await requireNoPriorT54Publication();
  await verifyGreenMainCI({
    repo:env("GITHUB_REPOSITORY"),sha:env("GITHUB_SHA"),token:env("GH_TOKEN"),
  });
  const applicationUrl=env("APPBASIS_DATABASE_URL");
  const securityLogUrl=env("APPBASIS_SECURITY_LOG_DATABASE_URL");
  const parsed=validateUlcLinzD4PreviewDatabaseUrls(applicationUrl,securityLogUrl);
  must(parsed.application.database===EXPECTED_STAGE_DB&&
    parsed.application.user==="appbasis_ulc_linz_preview_application"&&
    parsed.securityLog.user==="appbasis_ulc_linz_preview_security_log",
    "credentials are not scoped to isolated Stage");
  const previous=await previousRecord();
  const stage=await deployment(STAGE),prod=await deployment(PROD);
  const original=await cf("/workers/scripts/"+STAGE+"/versions/"+stage);
  const stageBuild=original?.result?.resources?.bindings?.find(b=>
    b.name==="APPBASIS_BUILD_SHA"&&b.type==="plain_text")?.text;
  verifyPreviousRuntime({
    previous,stageVersion:stage,stageBuildSha:stageBuild,
    productionVersion:prod,
  });
  must(CANDIDATE_REVISION!==previous.candidateRevision,
    "nothing to release: submit a reviewed candidate update first");
  const old=normalizedBindings(original);
  must(hasBinding(old,"APPBASIS_RUNTIME_ENVIRONMENT","plain_text",
      "generated-preview-ulc-linz")&&
    hasBinding(old,"APPBASIS_BASE_URL","plain_text",STAGE_URL)&&
    hasBinding(old,"BETTER_AUTH_SECRET","secret_text"),
    "current Stage not the signed protected T43 Worker");
  const app=idFor(old,"HYPERDRIVE"),audit=idFor(old,"SECURITY_LOG_HYPERDRIVE");
  must(app!==audit,"Stage app and security-log Hyperdrive must differ");
  const expected=await resolveUlcLinzD4PreviewHyperdrives({
    accountId:env("CLOUDFLARE_ACCOUNT_ID"),
    apiToken:env("CLOUDFLARE_API_TOKEN"),
    applicationDatabaseUrl:applicationUrl,securityLogDatabaseUrl:securityLogUrl,
  });
  must(expected.application.id===app&&expected.securityLog.id===audit,
    "Stage Hyperdrives differ from isolated Neon origin resolver");
  const appOrigin=providerOrigin(await cf("/hyperdrive/configs/"+app));
  const auditOrigin=providerOrigin(await cf("/hyperdrive/configs/"+audit));
  const db=createPostgresDatabase(applicationUrl);
  try{
    const rows=await db.client.begin(async tx=>{
      await tx.unsafe("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY");
      return tx.unsafe("SELECT current_database() AS database_name,current_user AS role_name,"+
        "(SELECT count(*)::int FROM pg_catalog.pg_tables WHERE schemaname='public') AS table_count,"+
        "(SELECT count(*)::int FROM public.appbasis_training_plan_revision_item) AS plan_item_count,"+
        "(SELECT count(*)::int FROM information_schema.columns WHERE table_schema='public' AND table_name='appbasis_training_plan_revision_item' AND column_name='set_details' AND data_type='jsonb' AND is_nullable='YES' AND column_default IS NULL) AS set_details_column_count,"+
        "(SELECT count(*)::int FROM pg_constraint WHERE conrelid='public.appbasis_training_plan_revision_item'::regclass AND conname='appbasis_training_plan_set_details_valid' AND convalidated AND pg_get_constraintdef(oid) LIKE '%jsonb_array_length(set_details)%') AS set_details_check_count,"+
        "has_column_privilege(current_user,'public.appbasis_training_plan_revision_item','set_details','SELECT') AS set_read,"+
        "has_column_privilege(current_user,'public.appbasis_training_plan_revision_item','set_details','INSERT') AS set_insert,"+
        "has_column_privilege(current_user,'public.appbasis_training_plan_revision_item','set_details','UPDATE') AS set_update,"+
        "(SELECT count(*)::int FROM public.ulc_linz_exercise_option WHERE organization_id='ulc-linz-preview') AS option_count,"+
        "(SELECT count(*)::int FROM public.ulc_linz_exercise_option WHERE organization_id<>'ulc-linz-preview') AS foreign_options,"+
        "has_table_privilege(current_user,'public.ulc_linz_exercise_option','INSERT') AS ins,"+
        "has_table_privilege(current_user,'public.ulc_linz_exercise_option','UPDATE') AS upd,"+
        "has_table_privilege(current_user,'public.ulc_linz_exercise_option','DELETE') AS del,"+
         "has_table_privilege(current_user,'public.ulc_linz_exercise_option','TRUNCATE') AS trunc");
    });
    const row=rows[0];
    assertT54StageDeletePrivileges(row);
    must(row?.database_name==="appbasis_ulc_linz_preview"&&
      row?.role_name===EXPECTED_STAGE_ROLE&&
      row?.table_count===70&&row?.plan_item_count>=48&&
      row?.set_details_column_count===1&&
      row?.set_details_check_count===1&&
      row?.set_read===true&&row?.set_insert===true&&row?.set_update===true&&
      row?.option_count>=1&&
      row?.foreign_options===0&&row.ins===true&&row.upd===true,
      "Stage database schema / tenant / DELETE-TRUNCATE permission drift");
  }finally{await db.client.end().catch(()=>{});}
  await mkdir(DATA,{recursive:true});
  await writeFile(path("baseline.json"),JSON.stringify({
    stage,prod,old,app,audit,appOrigin,auditOrigin,previous,
  }),{flag:"wx",mode:0o600});
  console.log("ULC T54 STAGE-ONLY PRE-FLIGHT PASS: signed T52 live, DB70+v3, Stage DELETE ACL, auth, Hyperdrives, Production protected");
}
async function fence(){
  await mainFence();
  await requireNoPriorT54Publication();
  await verifyGreenMainCI({
    repo:env("GITHUB_REPOSITORY"),sha:env("GITHUB_SHA"),token:env("GH_TOKEN"),
  });
  const old=await baseline();
  const prior=await previousRecord();
  must(prior.deploymentId===old.previous.deploymentId&&
    prior.stageEvidenceId===old.previous.stageEvidenceId&&
    prior.stageVersion===old.previous.stageVersion&&
    prior.stageBuildSha===old.previous.stageBuildSha&&
    prior.productionVersion===old.previous.productionVersion,
    "newer signed release evidence appeared during Stage job");
  must(await deployment(STAGE)===old.stage&&
    await deployment(PROD)===old.prod,"Stage/Production versions changed since preflight");
  must(JSON.stringify(await bindings(STAGE,old.stage))===JSON.stringify(old.old),
    "live Stage bindings drift");
  must(JSON.stringify(providerOrigin(await cf("/hyperdrive/configs/"+old.app)))===
    JSON.stringify(old.appOrigin),"Stage application Hyperdrive changed");
  must(JSON.stringify(providerOrigin(await cf("/hyperdrive/configs/"+old.audit)))===
    JSON.stringify(old.auditOrigin),"Stage audit Hyperdrive changed");
  return old;
}
function command(cmd,args,cwd,extra={}){
  const r=spawnSync(cmd,args,{cwd,stdio:"inherit",env:{...process.env,...extra}});
  must(!r.error&&r.status===0,"offline or Wrangler command failed: "+cmd);
}
async function build(){
  guard();const old=await baseline();
  const root=await assembleT54VocabularyCandidate({keepBuild:true});
  let retained=false;
  try{
    must(root.featureId===CANDIDATE_FEATURE&&
      root.candidateRevision===CANDIDATE_REVISION&&
      root.requires70TableSchema===true&&root.requiresTrainingPlanSchemaVersion===3&&
      root.databaseMigrations===0&&root.providerWrites===0&&
      root.requiresSeparateStagePermissionGo===true&&
      root.requiresSeparateProductionPermissionGo===true&&
      root.deployApproved===false,
      "reviewed T54 70-table Stage candidate missing or unsigned");
    verifyCandidateAdvance({
      previous:old.previous,revision:root.candidateRevision,
      digest:root.candidateDigest,
    });
    const cfg=renderUlcT19StageConfig({
      applicationHyperdriveId:old.app,securityHyperdriveId:old.audit,
      buildSha:env("GITHUB_SHA"),
    });
    must(cfg.name===STAGE&&cfg.keep_vars===true&&
      cfg.preview_urls===false&&cfg.workers_dev===true&&
      cfg.vars.APPBASIS_BASE_URL===STAGE_URL&&
      cfg.vars.APPBASIS_RUNTIME_ENVIRONMENT==="generated-preview-ulc-linz"&&
      cfg.r2_buckets===undefined&&cfg.hyperdrive?.length===2,
      "Stage Worker config routing or retention drift");
    for(const [name,text] of Object.entries(cfg.vars)){
      if(name==="APPBASIS_BUILD_SHA")continue;
      must(hasBinding(old.old,name,"plain_text",String(text)),
        "Stage configuration would alter existing variable "+name);
    }
    const config="wrangler.ulc-permanent-stage.generated.json";
    await writeFile(join(root.stageRoot,"apps/ulc-linz",config),
      JSON.stringify(cfg,null,2)+"\n",{flag:"wx",mode:0o600});
    command("node",[join(env("GITHUB_WORKSPACE"),
      "tooling/ulc-linz-t30-test-fixture.mjs"),root.stageRoot],env("GITHUB_WORKSPACE"));
    await copyFile(join(env("GITHUB_WORKSPACE"),
      "packages/xlsx/test/namespace-prefix.test.ts"),
      join(root.stageRoot,"packages/xlsx/test/namespace-prefix.test.ts"));
    command("pnpm",["install","--frozen-lockfile"],root.stageRoot);
    command("pnpm",["--filter","@appbasis/xlsx","typecheck"],root.stageRoot);
    command("pnpm",["--filter","@appbasis/xlsx","test"],root.stageRoot);
    command("pnpm",["--filter","@appbasis/training-plans","typecheck"],root.stageRoot);
    command("pnpm",["--filter","@appbasis/training-plans","test"],root.stageRoot);
    command("pnpm",["--filter","@appbasis/app-ulc-linz","typecheck"],root.stageRoot);
    for(const [fixture,target] of [
      ["exercise-options-lifecycle.test.ts","t54-exercise-options-lifecycle.test.ts"],
      ["training-block-category-gate.test.ts","t54-training-block-category-gate.test.ts"],
      ["standard-module-inactive-duplicates.test.ts","t54-standard-module-inactive-duplicates.test.ts"],
    ]){
      await copyFile(join(env("GITHUB_WORKSPACE"),"tooling/ulc-linz-t54-fixtures",fixture),
        join(root.stageRoot,"apps/ulc-linz/test",target));
    }
    command("pnpm",["--filter","@appbasis/app-ulc-linz","exec","vitest","run",
      "test/t54-exercise-options-lifecycle.test.ts",
      "test/t54-training-block-category-gate.test.ts",
      "test/t54-standard-module-inactive-duplicates.test.ts",
      "test/exercise-catalog-single-sheet.test.ts","test/exercise-catalog-import.test.ts",
      "test/exercise-catalog-ui.test.ts","test/exercise-catalog-options.test.ts",
      "test/production-protected.test.ts",
      "test/training-documentation-service.test.ts"],root.stageRoot);
    command("pnpm",["exec","wrangler","deploy","--cwd","../ulc-linz",
      "--config",config,"--dry-run",
      "--experimental-provision=false","--experimental-auto-create=false"],
      join(root.stageRoot,"apps/reference"),{CLOUDFLARE_API_TOKEN:"",CLOUDFLARE_ACCOUNT_ID:""});
    await writeFile(path("owned.json"),JSON.stringify({
      buildRoot:root.buildRoot,stageRoot:root.stageRoot,
      productionRoot:root.productionRoot,
      candidateDigest:root.candidateDigest,
    }),{flag:"wx",mode:0o600});
    retained=true;
    console.log("ULC T54 STAGE-ONLY FULL Worker: T52/T54 REGRESSIONS, TYPES, CATALOG, DRYRUN PASS");
  }finally{if(!retained)await cleanupT52IndividualSets(root);}
}
async function deploy(){
  guard();const old=await fence();
  const owned=JSON.parse(await readFile(path("owned.json"),"utf8"));
  const cwd=join(owned.stageRoot,"apps/reference");
  const config="wrangler.ulc-permanent-stage.generated.json";
  // One new signed operator-authorized Stage-only Worker upload. Never retry.
  // An old T54/T52 run or failed T52 rollback must never be dispatched again.
  command("pnpm",["exec","wrangler","deploy","--cwd","../ulc-linz",
    "--config",config,"--name",STAGE,
    "--experimental-provision=false","--experimental-auto-create=false"],
    cwd,{CLOUDFLARE_API_TOKEN:env("CLOUDFLARE_API_TOKEN")});
  let version="",ready=false;
  for(let n=0;n<16;n++){
    version=await deployment(STAGE);
    if(version!==old.stage){ready=true;break;}
    await new Promise(resolve=>setTimeout(resolve,2000));
  }
  must(ready,"Stage new 100% Worker version not observed: do NOT rerun release");
  must(await deployment(PROD)===old.prod,
    "Production changed unexpectedly during Stage-only release");
  const newer=await bindings(STAGE,version);
  must(JSON.stringify(newer)===JSON.stringify(old.old),
    "Stage auth, Hyperdrive or non-build bindings changed after deploy");
  const raw=await cf("/workers/scripts/"+STAGE+"/versions/"+version);
  must(raw?.result?.resources?.bindings?.some(b=>
    b.name==="APPBASIS_BUILD_SHA"&&b.text===env("GITHUB_SHA")),
    "new Stage Worker build marker not pinned to operator main");
  let visible=false;
  for(let n=0;n<16;n++){
    const r=await fetch(STAGE_URL+"/app.js",{
      headers:{"Cache-Control":"no-cache"},signal:AbortSignal.timeout(30000),
    });
    const js=r.ok?await r.text():"";
    if(js.includes(T52_MARKER)&&
      js.includes("data-exercise-options-edit-unit-submit")&&
      js.includes("data-exercise-options-toggle")&&
      js.includes("data-exercise-options-delete")&&
      js.includes("T42_STAGE_IMPORT_PREVIEW_DIAGNOSTICS_V1")&&
      js.includes("T46_ALPHABETISCHE_DROPDOWNS_V1")&&
      js.includes("T47_CATALOG_DEPENDENT_FILTERS_V1")&&
      js.includes("T48_FILTERED_XLSX_EXPORT_V1")&&
      js.includes(BASE_T52_RUNTIME_MARKER)&&
      js.includes('label.textContent = "TESTVERSION"')&&
      js.includes("appbasis.exercise-catalog.exchange/v3")){
      visible=true;break;
    }
    await new Promise(resolve=>setTimeout(resolve,2000));
  }
  must(visible,"T54 option lifecycle UI and T52 Stage marker not visible: do NOT rerun release");
  for(const endpoint of ["/api/modules/exercise-catalog/options",
    "/api/modules/training-plans","/api/modules/training-documentation"]){
    const r=await fetch(STAGE_URL+endpoint,{signal:AbortSignal.timeout(30000)});
    must([401,403].includes(r.status),
      "unauthenticated Stage API not denied at "+endpoint);
  }
  // Persist an exact, single-use marker ONLY after all three live HTTP probes
  // and the production-version fence succeeded. record() must attest this
  // exact version, not a later unrelated version with the same build SHA.
  must(await deployment(STAGE)===version&&
    await deployment(PROD)===old.prod,
    "Stage/Production changed after API postflight; no receipt permitted");
  await writeFile(path("postflight.json"),JSON.stringify({
    stageVersion:version,productionVersion:old.prod,
    buildSha:env("GITHUB_SHA"),candidateDigest:owned.candidateDigest,
    endpoints:["/api/modules/exercise-catalog/options",
      "/api/modules/training-plans","/api/modules/training-documentation"],
  }),{flag:"wx",mode:0o600});
  console.log("ULC T54 STAGE LIVE @100% option lifecycle and T52 sets, auth/ACL checked, PRODUCTION preserved; no SQL");
}

async function record(){
  guard();await mainFence();
  await verifyGreenMainCI({
    repo:env("GITHUB_REPOSITORY"),sha:env("GITHUB_SHA"),token:env("GH_TOKEN"),
  });
  const old=await baseline();
  const owned=JSON.parse(await readFile(path("owned.json"),"utf8"));
  must(/^[a-f0-9]{64}$/.test(owned.candidateDigest||""),
    "signed T54 source digest missing");
  const stage=await deployment(STAGE),prod=await deployment(PROD);
  const verified=JSON.parse(await readFile(path("postflight.json"),"utf8"));
  assertT54RecoveryVerifiedPostflight({
    proof:verified,stage,prod,previousStage:old.stage,
    expectedProd:old.prod,buildSha:env("GITHUB_SHA"),
    candidateDigest:owned.candidateDigest,
  });
  const raw=await cf("/workers/scripts/"+STAGE+"/versions/"+stage);
  must(raw?.result?.resources?.bindings?.some(b=>
    b.name==="APPBASIS_BUILD_SHA"&&b.type==="plain_text"&&
    b.text===env("GITHUB_SHA")),
    "T52 new Stage version missing exact main build SHA");
  must(JSON.stringify(normalizedBindings(raw))===JSON.stringify(old.old),
    "Stage auth, Hyperdrive or non-build bindings changed before receipt");
  // Final check immediately before the independent signed evidence write.
  must(await deployment(STAGE)===verified.stageVersion&&
    await deployment(PROD)===verified.productionVersion,
    "Worker traffic changed since the verified HTTP postflight");
  const recorded=await recordT54StageGuardRecoveryEvidence({
    repo:env("GITHUB_REPOSITORY"),sha:env("GITHUB_SHA"),
    runId:Number(env("GITHUB_RUN_ID")),token:env("GH_TOKEN"),
    previous:old.previous,stageVersion:stage,
    candidateDigest:owned.candidateDigest,
  });
  console.log("T54 STAGE-ONLY guard-recovery signed GitHub deployment receipt PASS #"+recorded.evidenceId+
    "; previous PRODUCTION ledger and Worker unchanged");
}
async function cleanup(){
  const raw=await readFile(path("owned.json"),"utf8").catch(()=>null);
  if(raw)await cleanupT52IndividualSets(JSON.parse(raw));
}
const modes=new Map([
  ["preflight",preflight],["build",build],["deploy",deploy],
  ["record",record],["cleanup",cleanup],
]);
if(process.argv[1]&&import.meta.url===new URL("file://"+process.argv[1]).href){
  const mode=process.argv[2];
  must(modes.has(mode),"unknown or missing protected Stage release phase");
  await modes.get(mode)();
}
