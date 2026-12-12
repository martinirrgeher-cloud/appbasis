/**
 * K04 PRODUCTION: separately approved canonical Worker-only release.
 * This must not run a historical T14/T15/T52/T54 updater, migrate SQL,
 * change user roles, auth secrets, DNS/routes or Stage bindings.
 * Only one production Worker upload after signed LIVE Stage and T54 proofs.
 */
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {mkdir,readFile,readdir,rm,writeFile} from "node:fs/promises";
import {resolve,relative,join} from "node:path";
import {fileURLToPath} from "node:url";
import {createPostgresDatabase} from "../packages/database/src/node-runtime.mjs";
import {trafficVersion,providerOrigin} from "./ulc-linz-t45-worker-only-release.mjs";
import {verifyGreenMainCI} from "./ulc-linz-release-provenance.mjs";
import {readT54ProductionEvidence} from "./ulc-linz-t54-production-provenance.mjs";
import {assertT54ProductionHyperdriveReadback} from
  "./ulc-linz-t54-production-readiness.mjs";
import {
  assertK04ProtectedBindings,assertK04V3Database,
  assertK04V3SetDetailsConstraint,normalizeK04LiveWorkerBindings,
  renderK04CanonicalWorkerConfigs,renderK04StageCalendarRestoreConfig,
  K04_STAGE_CALENDAR_RESTORE_GO,K04_STAGE_WORKER,K04_PRODUCTION_WORKER,
  K04_STAGE_URL,K04_PRODUCTION_URL,
} from "./ulc-linz-k04-canonical-release-adapter.mjs";
import {stableStageSmoke,assertK04UnchangedHyperdriveOrigins} from
  "./ulc-linz-k04-canonical-stage-release.mjs";
import {
  assertK04ProductionOperator,assertK04SignedStageFix,
  assertK04PriorProductionPreflightOnlyFailure,
  assertK04OnlyProductionReleaseFiles,assertK04ProdRuntimeBindings,
  assertK04ProdStageFrozen,assertK04ProdTargetConfig,
  K04_ACCEPTED_STAGE_SHA,K04_ACCEPTED_STAGE_VERSION,
  K04_ACCEPTED_STAGE_DEPLOYMENT,K04_ACCEPTED_STAGE_RUN,
  K04_PROD_EVIDENCE,K04_PROD_WORKFLOW,K04_PROD_GO,
  K04_FAILED_PRODUCTION_RUN,
} from "./ulc-linz-k04-production-contract.mjs";

const REPO="martinirrgeher-cloud/appbasis";
const ROOT=resolve(fileURLToPath(new URL("../",import.meta.url)));
const APP=join(ROOT,"apps/ulc-linz");
const REFERENCE=join(ROOT,"apps/reference");
const DIR=join(process.env.RUNNER_TEMP||"/tmp","ulc-k04-production");
const STATE=join(DIR,"state.json");
const STAGE_CONFIG="wrangler.k04-prod-parity-stage.generated.json";
const PROD_CONFIG="wrangler.k04-prod-only.generated.json";
const SHA=/^[a-f0-9]{40}$/;
const HEX64=/^[a-f0-9]{64}$/;
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const must=(v,why)=>{if(!v)throw Error("ULC K04 PRODUCTION STOP: "+why);};
const env=k=>{const s=process.env[k];must(typeof s==="string"&&s.length>0,"missing "+k);return s;};
const guard=()=>assertK04ProductionOperator(process.env);
function command(bin,args,{cwd=ROOT,extras={},timeout=180000}={}){
  const r=spawnSync(bin,args,{cwd,encoding:"utf8",timeout,maxBuffer:12*1024*1024,
    env:{...process.env,...extras},stdio:["ignore","pipe","pipe"]});
  must(!r.error&&r.status===0,
    bin+" failed ("+String(r.status)+"): "+String(r.stderr||r.error?.message||"").slice(-1200));
  return String(r.stdout||"").trim();
}
function git(...args){return command("git",args);}
async function github(path,{method="GET",body}={}){
  const response=await fetch("https://api.github.com/repos/"+REPO+path,{
    method,headers:{Authorization:"Bearer "+env("GH_TOKEN"),
      Accept:"application/vnd.github+json",
      "X-GitHub-Api-Version":"2022-11-28",
      ...(body?{"Content-Type":"application/json"}:{})},
    ...(body?{body:JSON.stringify(body)}:{}),
    signal:AbortSignal.timeout(30000)});
  must(response.ok,"GitHub "+method+" "+path.split("?")[0]+" HTTP "+response.status);
  return response.json();
}
async function cloudflare(route){
  const response=await fetch("https://api.cloudflare.com/client/v4/accounts/"+
    env("CLOUDFLARE_ACCOUNT_ID")+route,{
    headers:{Authorization:"Bearer "+env("CLOUDFLARE_API_TOKEN")},
    signal:AbortSignal.timeout(30000)});
  must(response.ok,"Cloudflare GET "+route.split("?")[0]+" HTTP "+response.status);
  const x=await response.json();
  must(x?.success===true,"Cloudflare readback unsuccessful");
  return x;
}
async function deployed(worker){
  const meta=await cloudflare("/workers/workers/"+worker);
  must(meta?.result?.name===worker&&
    meta.result.subdomain?.enabled===true&&
    meta.result.subdomain.previews_enabled===false&&
    Array.isArray(meta.result.references?.domains)&&
    meta.result.references.domains.length===0,
    "worker routes, domain or ingress drift "+worker);
  return trafficVersion(await cloudflare("/workers/scripts/"+worker+"/deployments"));
}
async function bindings(worker,version){
  return normalizeK04LiveWorkerBindings(await cloudflare(
    "/workers/scripts/"+worker+"/versions/"+version));
}
async function versions(){
  const [stageVersion,productionVersion]=await Promise.all([
    deployed(K04_STAGE_WORKER),deployed(K04_PRODUCTION_WORKER)]);
  must(UUID.test(stageVersion||"")&&UUID.test(productionVersion||"")&&
    stageVersion!==productionVersion,"live Stage/Production version ambiguous");
  const [stageBindings,productionBindings]=await Promise.all([
    bindings(K04_STAGE_WORKER,stageVersion),
    bindings(K04_PRODUCTION_WORKER,productionVersion),
  ]);
  return {stageVersion,productionVersion,stageBindings,productionBindings};
}
async function mainFence(allowedConfig=false){
  const main=await github("/branches/main");
  must(main?.commit?.sha===env("GITHUB_SHA")&&SHA.test(main.commit.sha),
    "main changed after reviewed release HEAD");
  must(git("rev-parse","HEAD")===env("GITHUB_SHA"),
    "checkout not the exact reviewed main");
  git("merge-base","--is-ancestor",K04_ACCEPTED_STAGE_SHA,env("GITHUB_SHA"));
  const changed=git("diff","--name-only",
    K04_ACCEPTED_STAGE_SHA+".."+env("GITHUB_SHA")).split("\n").filter(Boolean);
  assertK04OnlyProductionReleaseFiles(changed);
  await verifyGreenMainCI({repo:REPO,sha:env("GITHUB_SHA"),token:env("GH_TOKEN")});
  const dirty=git("status","--porcelain").split("\n").filter(Boolean);
  must(dirty.length===0||(allowedConfig&&dirty.length===1&&
    dirty[0]==="?? apps/ulc-linz/"+PROD_CONFIG),
    "unreviewed or modified checkout/generated release config");
}
async function noPriorProductionRun(){
  const [originalRun,originalJobs]=await Promise.all([
    github("/actions/runs/"+K04_FAILED_PRODUCTION_RUN),
    github("/actions/runs/"+K04_FAILED_PRODUCTION_RUN+"/jobs?per_page=100&page=1"),
  ]);
  assertK04PriorProductionPreflightOnlyFailure({run:originalRun,jobs:originalJobs});
  const prior=await github("/actions/workflows/"+K04_PROD_WORKFLOW+
    "/runs?event=workflow_dispatch&per_page=30");
  must(Array.isArray(prior?.workflow_runs)&&
    prior.workflow_runs.length===1&&
    prior.workflow_runs[0].id===Number(env("GITHUB_RUN_ID"))&&
    prior.workflow_runs[0].run_attempt===1,
    "K04 production workflow already attempted; no retry or second release");
  const items=await github("/deployments?environment="+
    encodeURIComponent(K04_PROD_EVIDENCE)+"&per_page=1");
  must(Array.isArray(items)&&items.length===0,
    "K04 production has a signed receipt already; never redeploy");
}
async function stageEvidence(stageVersion,productionVersion,stageBindings){
  const list=await github("/deployments?environment="+
    encodeURIComponent("ulc-linz-k04-stage-fix-evidence")+"&per_page=10");
  must(Array.isArray(list)&&list.length===1&&
    list[0].id===K04_ACCEPTED_STAGE_DEPLOYMENT,
    "signed Stage FIX inventory is ambiguous or replaced");
  const [status,run,jobs]=await Promise.all([
    github("/deployments/"+list[0].id+"/statuses?per_page=1"),
    github("/actions/runs/"+K04_ACCEPTED_STAGE_RUN),
    github("/actions/runs/"+K04_ACCEPTED_STAGE_RUN+"/jobs?per_page=100"),
  ]);
  must(jobs?.total_count===1&&jobs.jobs?.length===1,
    "Stage FIX signed workflow job history not complete");
  return assertK04SignedStageFix({deployment:list[0],status,run,
    jobs:jobs.jobs,liveStageVersion:stageVersion,liveStageBindings:stageBindings,
    productionVersion});
}
async function origins(configs){
  const s=configs.stage.hyperdrive,p=configs.production.hyperdrive;
  must(s?.length===2&&p?.length===2,"four exact Hyperdrives required");
  const x=await Promise.all([...s,...p].map(h=>
    cloudflare("/hyperdrive/configs/"+h.id).then(providerOrigin)));
  return Object.freeze({stageApplication:x[0],stageSecurityLog:x[1],
    productionApplication:x[2],productionSecurityLog:x[3]});
}
function assertOrigins(expected,actual){
  const first=o=>({stageApplication:o.stageApplication,
    stageSecurityLog:o.stageSecurityLog,
    productionApplication:o.productionApplication});
  assertK04UnchangedHyperdriveOrigins(first(expected),first(actual));
  must(JSON.stringify(expected.productionSecurityLog)===
    JSON.stringify(actual.productionSecurityLog)&&
    expected.productionSecurityLog?.id!==expected.productionApplication?.id,
    "Production security-log Hyperdrive origin changed");
  return true;
}
async function httpProtected(origin,{canonical=false}={}){
  const check=async route=>fetch(origin+route,{headers:{"Cache-Control":"no-cache"},
    signal:AbortSignal.timeout(30000)});
  must((await check("/api/health")).status===200,"health endpoint failed");
  for(const path of ["/api/modules/training-plans",
    "/api/modules/training-documentation",
    "/api/modules/exercise-catalog/options",
    ...(canonical?["/api/modules/athletes/registration-calendar",
      "/api/modules/kindertraining/calendar"]:[])]){
    const r=await check(path);
    must(r.status===401||r.status===403,
      "unauthenticated protected API access changed "+path+" HTTP "+r.status);
  }
  const js=await check("/app.js");
  must(js.status===200,"UI bundle unavailable");
  const text=await js.text();
  must(text.includes("T52_INDIVIDUAL_TRAINING_SETS_V1")&&
    (!canonical||text.includes("P05_SESSION_LAZY_BOOT")),
    "UI missing signed T54-v3 or new canonical K04 browser contracts");
}
async function stageCanary(){
  const r=await fetch(K04_STAGE_URL+"/api/health/canonical-build",{
    headers:{"Cache-Control":"no-cache"},signal:AbortSignal.timeout(30000)});
  must(r.status===200,"Stage exact source canary missing");
  const json=await r.json().catch(()=>null);
  must(json?.kind==="ulc-linz-k04-canonical"&&
    json.gitSha===K04_ACCEPTED_STAGE_SHA,
    "Stage is not the signed exact canonical source");
}

async function v3AndProductionCalendarReadOnly(url){
  const db=createPostgresDatabase(url);
  try{
    return await db.client.begin(async tx=>{
      await tx.unsafe("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY");
      const rows=await tx.unsafe([
        "SELECT current_database() AS database, current_user AS role,",
        "(SELECT count(*)::int FROM pg_catalog.pg_tables WHERE schemaname='public') AS \"publicTables\",",
        "EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public'",
        "AND table_name='appbasis_training_plan_revision_item' AND column_name='set_details'",
        "AND data_type='jsonb' AND is_nullable='YES'",
        "AND column_default IS NULL) AS \"setDetailsJsonb\",",
        "EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public'",
        "AND table_name='appbasis_training_plan_revision_item' AND column_name='set_details'",
        "AND column_default IS NULL) AS \"setDetailsDefaultNull\",",
        "has_column_privilege(current_user,'public.appbasis_training_plan_revision_item',",
        "'set_details','SELECT') AS \"setDetailsSelect\",",
        "has_column_privilege(current_user,'public.appbasis_training_plan_revision_item',",
        "'set_details','INSERT') AS \"setDetailsInsert\",",
        "has_column_privilege(current_user,'public.appbasis_training_plan_revision_item',",
        "'set_details','UPDATE') AS \"setDetailsUpdate\",",
        "(SELECT convalidated FROM pg_constraint WHERE conrelid=",
        "'public.appbasis_training_plan_revision_item'::regclass",
        "AND conname='appbasis_training_plan_set_details_valid') AS \"setDetailsConstraintValidated\",",
        "(SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid=",
        "'public.appbasis_training_plan_revision_item'::regclass",
        "AND conname='appbasis_training_plan_set_details_valid') AS \"setDetailsConstraintDefinition\",",
        "(to_regclass('public.ulc_linz_exercise_option') IS NOT NULL) AS \"optionTableExists\",",
        "has_table_privilege(current_user,'public.ulc_linz_exercise_option','SELECT') AS \"optionSelect\",",
        "has_table_privilege(current_user,'public.ulc_linz_exercise_option','INSERT') AS \"optionInsert\",",
        "has_table_privilege(current_user,'public.ulc_linz_exercise_option','UPDATE') AS \"optionUpdate\",",
        "has_table_privilege(current_user,'public.ulc_linz_exercise_option','DELETE') AS \"optionDelete\",",
        "has_table_privilege(current_user,'public.ulc_linz_exercise_option','TRUNCATE') AS \"optionTruncate\"",
      ].join(" "));
      must(rows.length===1,"v3 role/schema inventory ambiguous");
      const x=rows[0];
      const check=assertK04V3SetDetailsConstraint({
        validated:x.setDetailsConstraintValidated,
        definition:x.setDetailsConstraintDefinition,
      });
      assertK04V3Database("production",{...x,setDetailsCheck:check});
      must(x.role==="ulc_linz_application",
        "Production calendar caller not application role");
      // Mirror the runtime's G-04 readiness in the same READ ONLY snapshot.
      // The TypeScript runtime also performs these checks independently
      // before constructing the calendar repository on every new request.
      const calendarChecks=await tx.unsafe([
        "SELECT current_database() AS database_name, current_user AS principal_name,",
        "EXISTS (SELECT 1 FROM pg_catalog.pg_roles r WHERE r.rolname=current_user",
        "AND r.rolcanlogin AND NOT r.rolsuper AND NOT r.rolcreatedb",
        "AND NOT r.rolcreaterole AND NOT r.rolreplication AND NOT r.rolbypassrls)",
        "AS least_privilege_role,",
        "(to_regclass('public.ulc_linz_registration_calendar_rule') IS NOT NULL)",
        "AS rule_table,",
        "(to_regclass('public.ulc_linz_registration_calendar_exception') IS NOT NULL)",
        "AS exception_table,",
        "EXISTS (SELECT 1 FROM pg_catalog.pg_proc p",
        "JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace",
        "WHERE n.nspname='public' AND p.proname='ulc_linz_registration_calendar_guard'",
        "AND p.prorettype='pg_catalog.trigger'::regtype) AS guard_function,",
        "EXISTS (SELECT 1 FROM pg_catalog.pg_trigger t",
        "JOIN pg_catalog.pg_class c ON c.oid=t.tgrelid",
        "JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace",
        "JOIN pg_catalog.pg_proc p ON p.oid=t.tgfoid",
        "JOIN pg_catalog.pg_namespace fn ON fn.oid=p.pronamespace",
        "WHERE n.nspname='public' AND fn.nspname='public'",
        "AND c.relname='ulc_linz_training_registration'",
        "AND t.tgname='ulc_linz_registration_calendar_guard_trg'",
        "AND t.tgenabled='O' AND NOT t.tgisinternal",
        "AND p.proname='ulc_linz_registration_calendar_guard') AS guard_trigger,",
        "has_table_privilege(current_user,",
        "to_regclass('public.ulc_linz_registration_calendar_rule'),'SELECT') AS rule_read,",
        "has_table_privilege(current_user,",
        "to_regclass('public.ulc_linz_registration_calendar_rule'),'INSERT') AS rule_insert,",
        "has_table_privilege(current_user,",
        "to_regclass('public.ulc_linz_registration_calendar_rule'),'UPDATE') AS rule_update,",
        "has_table_privilege(current_user,",
        "to_regclass('public.ulc_linz_registration_calendar_exception'),'SELECT') AS exception_read,",
        "has_table_privilege(current_user,",
        "to_regclass('public.ulc_linz_registration_calendar_exception'),'INSERT') AS exception_insert,",
        "has_table_privilege(current_user,",
        "to_regclass('public.ulc_linz_registration_calendar_exception'),'UPDATE') AS exception_update",
      ].join(" "));
      const g04=calendarChecks?.[0];
      must(calendarChecks.length===1&&
        g04.database_name==="neondb"&&
        g04.principal_name==="ulc_linz_application"&&
        ["least_privilege_role","rule_table","exception_table",
         "guard_function","guard_trigger","rule_read","rule_insert",
         "rule_update","exception_read","exception_insert",
         "exception_update"].every(key=>g04[key]===true),
        "current Stage G04 SQL role/guard/privilege readiness failed");
      const cal=await tx.unsafe([
        "SELECT",
        "(SELECT count(*)::int FROM public.ulc_linz_registration_calendar_rule",
        "WHERE organization_id='ulc-linz') AS rules,",
        "(SELECT count(*)::int FROM public.ulc_linz_registration_calendar_exception",
        "WHERE organization_id='ulc-linz') AS exceptions,",
        "EXISTS (SELECT 1 FROM public.ulc_linz_registration_calendar_rule c",
        "JOIN public.appbasis_training_group g ON g.id=c.group_id",
        "AND g.organization_id=c.organization_id",
        "WHERE c.organization_id='ulc-linz'",
        "AND g.name='Kindertraining' AND g.is_active=TRUE",
        "AND c.weekdays_mask=2) AS \"kidsTuesday\"",
      ].join(" "));
      must(cal.length===1&&cal[0].rules>=1&&cal[0].exceptions>=0&&
        cal[0].kidsTuesday===true,
        "protected Production Kindertraining calendar is missing or drifted");
      return {tableCount:x.publicTables,rules:cal[0].rules,
        exceptions:cal[0].exceptions,kidsTuesday:true};
    });
  }finally{await db.client.end().catch(()=>{});}
}


async function saved(){
  const s=JSON.parse(await readFile(STATE,"utf8"));
  must(s?.releaseSha===env("GITHUB_SHA")&&
    s.stageReceipt?.stageSha===K04_ACCEPTED_STAGE_SHA&&
    s.stageVersion===K04_ACCEPTED_STAGE_VERSION&&
    UUID.test(s.productionVersion||""),
    "saved production source/release state not bound to accepted Stage");
  return s;
}
async function save(s){await writeFile(STATE,JSON.stringify(s)+"\n",{mode:0o600});}
async function liveFence(s){
  await mainFence(s.phase==="built"||s.phase==="deployed");
  await noPriorProductionRun();
  const actual=await versions();
  must(actual.stageVersion===s.stageVersion&&
    actual.productionVersion===s.productionVersion&&
    JSON.stringify(actual.stageBindings)===JSON.stringify(s.stageBindings)&&
    JSON.stringify(actual.productionBindings)===JSON.stringify(s.productionBindings),
    "Stage or original Production live version/bindings changed since preflight");
  assertOrigins(s.origins,await origins({stage:s.stageConfig,
    production:s.productionConfig}));
  return actual;
}
async function preflight(){
  guard();await mainFence();await noPriorProductionRun();
  const live=await versions();
  // Production baseline is the completed T52/T54-v3 release, NOT a Stage
  // worker copied to Production or an unsigned old T15 entrypoint.
  const prodEvidence=await readT54ProductionEvidence({
    repo:REPO,sha:env("GITHUB_SHA"),token:env("GH_TOKEN")});
  must(prodEvidence?.source==="t54-production-deployment"&&
    prodEvidence?.schemaTables===70&&
    prodEvidence?.productionVersion===live.productionVersion,
    "current Production not the independently signed T54-v3 version");
  const stageReceipt=await stageEvidence(
    live.stageVersion,live.productionVersion,live.stageBindings);
  const prodIds=assertK04ProtectedBindings("production",live.productionBindings);
  // Only for reconstructing the exact signed Stage config, undo its ONE
  // separately approved calendar flag in a COPY, reapply the guarded opt-in.
  // Never alter Stage provider bindings.
  const prior=live.stageBindings.filter(x=>
    x.name==="APPBASIS_REGISTRATION_CALENDAR_V17");
  must(prior.length===1&&prior[0].text==="enabled",
    "live signed Stage calendar flag absent");
  const baselineStage=live.stageBindings.map(x=>x.name===
    "APPBASIS_REGISTRATION_CALENDAR_V17"
    ?{...x,text:"t19-stage-protected"}:x);
  assertK04ProtectedBindings("stage",baselineStage);
  const rendered=renderK04CanonicalWorkerConfigs({
    buildSha:K04_ACCEPTED_STAGE_SHA,stageBindings:baselineStage,
    productionBindings:live.productionBindings,
  });
  const configs=renderK04StageCalendarRestoreConfig({
    configs:rendered,operatorGo:K04_STAGE_CALENDAR_RESTORE_GO});
  assertK04ProdTargetConfig({...configs,buildSha:K04_ACCEPTED_STAGE_SHA});
  const checkedOrigins=await origins(configs);
  assertOrigins(checkedOrigins,checkedOrigins);
  // Reuse the already audited T41/T54 EXACT production Neon URL, role,
  // Hyperdrive origin, caching and immutable provider-ID contract.
  // This is a read-only Cloudflare+URL comparison, not a DB/ACL operation.
  const [prodAppConfig,prodAuditConfig]=await Promise.all([
    cloudflare("/hyperdrive/configs/"+prodIds.applicationHyperdriveId),
    cloudflare("/hyperdrive/configs/"+prodIds.securityHyperdriveId),
  ]);
  assertT54ProductionHyperdriveReadback({
    applicationResponse:prodAppConfig,
    securityLogResponse:prodAuditConfig,
    applicationUrl:env("ULC_LINZ_PRODUCTION_DATABASE_URL"),
    securityLogUrl:env("ULC_LINZ_SECURITY_LOG_INGEST_DATABASE_URL"),
    applicationId:prodIds.applicationHyperdriveId,
    securityLogId:prodIds.securityHyperdriveId,
  });
  const db=await v3AndProductionCalendarReadOnly(
    env("ULC_LINZ_PRODUCTION_DATABASE_URL"));
  await Promise.all([stageCanary(),httpProtected(K04_STAGE_URL,{canonical:true}),
    httpProtected(K04_PRODUCTION_URL)]);
  await mainFence();await noPriorProductionRun();
  const again=await versions();
  must(again.stageVersion===live.stageVersion&&
    again.productionVersion===live.productionVersion&&
    JSON.stringify(again.stageBindings)===JSON.stringify(live.stageBindings)&&
    JSON.stringify(again.productionBindings)===JSON.stringify(live.productionBindings),
    "worker drift during signed production read-only preflight");
  await mkdir(DIR,{recursive:true,mode:0o700});
  await writeFile(STATE,JSON.stringify({...live,db,prodEvidence,stageReceipt,
    releaseSha:env("GITHUB_SHA"),stageConfig:configs.stage,
    productionConfig:configs.production,origins:checkedOrigins,
    phase:"preflight"})+"\n",{flag:"wx",mode:0o600});
  console.log("K04 PROD preflight PASS: signed Stage FIX "+stageReceipt.stageVersion+
    " and T54 PROD, 70-v3, G04 Production Kindertraining Tuesday, READ ONLY; no writes");
}
async function digest(dir){
  const entries=await readdir(dir,{recursive:true,withFileTypes:true});
  const files=[];
  for(const x of entries){
    if(!x.isFile()||!/\.(?:m?js)$/.test(x.name))continue;
    const pathname=join(x.parentPath||x.path,x.name);
    const bytes=await readFile(pathname);
    files.push({path:relative(dir,pathname),
      hash:createHash("sha256").update(bytes).digest("hex")});
  }
  files.sort((a,b)=>a.path.localeCompare(b.path,"en"));
  must(files.length>0&&new Set(files.map(x=>x.path)).size===files.length,
    "ambiguous Worker Javascript bundle artifacts");
  return createHash("sha256").update(JSON.stringify(files)).digest("hex");
}
async function build(){
  guard();const s=await saved();
  must(s.phase==="preflight","wrong phase before Production build");
  await liveFence(s);
  const prodFile=join(APP,PROD_CONFIG),stageFile=join(APP,STAGE_CONFIG);
  const clean={...process.env};
  for(const key of ["CLOUDFLARE_API_TOKEN","CLOUDFLARE_API_WRITE_TOKEN",
    "CLOUDFLARE_ACCOUNT_ID","ULC_LINZ_PRODUCTION_DATABASE_URL",
    "ULC_LINZ_SECURITY_LOG_INGEST_DATABASE_URL","NEON_API_KEY",
    "GH_TOKEN","GITHUB_TOKEN"])delete clean[key];
  try{
    await writeFile(stageFile,JSON.stringify(s.stageConfig,null,2)+"\n",
      {flag:"wx",mode:0o600});
    await writeFile(prodFile,JSON.stringify(s.productionConfig,null,2)+"\n",
      {flag:"wx",mode:0o600});
    const hashes=[];
    for(const [kind,cfg] of [["stage",stageFile],["production",prodFile]]){
      const out=join(DIR,"bundle-"+kind);
      await mkdir(out,{recursive:true});
      const p=spawnSync("pnpm",["exec","wrangler","deploy",
        "--cwd","../ulc-linz","--config",cfg.split("/").at(-1),
        "--dry-run","--outdir",out,
        "--experimental-provision=false","--experimental-auto-create=false"],{
        cwd:REFERENCE,encoding:"utf8",env:clean,
        timeout:180000,maxBuffer:12*1024*1024,
      });
      must(p.status===0&&!p.error&&
        /dry.run|dry run/i.test(String(p.stdout)+"\n"+String(p.stderr)),
        kind+" canonical Wrangler OFFLINE dry-run failed");
      hashes.push(await digest(out));
    }
    must(hashes[0]===hashes[1]&&HEX64.test(hashes[0])&&
      hashes[0]===s.stageReceipt.bundleDigest,
      "Production compiled Worker not BYTE IDENTICAL to signed LIVE Stage");
    await save({...s,phase:"built",bundleDigest:hashes[0]});
    console.log("K04 PROD canonical dual bundle identical to signed Stage OFFLINE PASS");
  }finally{
    await rm(stageFile,{force:true});
    const current=await readFile(STATE,"utf8").then(JSON.parse).catch(()=>null);
    if(current?.phase!=="built")await rm(prodFile,{force:true});
  }
}
async function prodSmoke(){
  const s=await saved();
  await stageCanary();
  const canary=await fetch(K04_PRODUCTION_URL+"/api/health/canonical-build",{
    headers:{"Cache-Control":"no-cache"},signal:AbortSignal.timeout(30000)});
  must(canary.status===200,"Production canonical version-bound canary absent");
  const val=await canary.json().catch(()=>null);
  must(val?.kind==="ulc-linz-k04-canonical"&&
    val.gitSha===K04_ACCEPTED_STAGE_SHA,
    "Production not running the exact accepted Stage canonical Worker");
  await httpProtected(K04_PRODUCTION_URL,{canonical:true});
  const [stageVersion,productionVersion]=await Promise.all([
    deployed(K04_STAGE_WORKER),deployed(K04_PRODUCTION_WORKER)]);
  must(UUID.test(productionVersion||"")&&
    productionVersion!==s.productionVersion,
    "no newly deployed Production version");
  const [stageBindings,productionBindings]=await Promise.all([
    bindings(K04_STAGE_WORKER,stageVersion),
    bindings(K04_PRODUCTION_WORKER,productionVersion)]);
  assertK04ProdStageFrozen({
    beforeVersion:s.stageVersion,afterVersion:stageVersion,
    beforeBindings:s.stageBindings,afterBindings:stageBindings,
    productionVersion,
  });
  assertK04ProdRuntimeBindings({before:s.productionBindings,
    after:productionBindings,buildSha:K04_ACCEPTED_STAGE_SHA});
  return {version:productionVersion,bindings:productionBindings};
}
async function deploy(){
  guard();const s=await saved();
  must(s.phase==="built"&&s.bundleDigest===s.stageReceipt.bundleDigest,
    "signed byte-identical production candidate not built");
  await liveFence(s);
  const file=join(APP,PROD_CONFIG);
  const cfg=JSON.parse(await readFile(file,"utf8"));
  must(JSON.stringify(cfg)===JSON.stringify(s.productionConfig),
    "Production candidate config changed after reviewed OFFLINE dry-run");
  await mainFence(true);await noPriorProductionRun();
  // ONLY Provider mutation before receipt: one Production Worker upload.
  // No SQL migrations, role/secrets/route/backup or Stage Worker writes.
  command("pnpm",["exec","wrangler","deploy",
    "--cwd","../ulc-linz","--config",PROD_CONFIG,
    "--name",K04_PRODUCTION_WORKER,
    "--experimental-provision=false","--experimental-auto-create=false"],{
    cwd:REFERENCE,extras:{CLOUDFLARE_API_TOKEN:env("CLOUDFLARE_API_WRITE_TOKEN")},
  });
  const verified=await stableStageSmoke(K04_ACCEPTED_STAGE_SHA,{probe:prodSmoke});
  assertOrigins(s.origins,await origins({stage:s.stageConfig,
    production:s.productionConfig}));
  await save({...s,phase:"deployed",newProductionVersion:verified.version});
  console.log("K04 PROD LIVE technical PASS: 4 protected probes, "+
    "Stage unchanged, Production only, calendar T15 preserved, no SQL");
}
async function record(){
  guard();const s=await saved();
  must(s.phase==="deployed"&&UUID.test(s.newProductionVersion||"")&&
    s.bundleDigest===s.stageReceipt.bundleDigest,
    "no signed live Production acceptance to record");
  await mainFence(true);await noPriorProductionRun();
  const verified=await stableStageSmoke(K04_ACCEPTED_STAGE_SHA,{probe:prodSmoke});
  must(verified.version===s.newProductionVersion,
    "Production Worker moved after live acceptance");
  assertOrigins(s.origins,await origins({stage:s.stageConfig,
    production:s.productionConfig}));
  const body={
    ref:env("GITHUB_SHA"),auto_merge:false,required_contexts:[],
    environment:K04_PROD_EVIDENCE,
    description:"ULC K04 Canonical production-only Worker release",
    transient_environment:false,production_environment:true,
    payload:{
      kind:"k04-canonical-production-live",mainSha:env("GITHUB_SHA"),
      runId:Number(env("GITHUB_RUN_ID")),
      stageBuildSha:K04_ACCEPTED_STAGE_SHA,
      stageVersion:s.stageVersion,
      stageEvidenceId:s.stageReceipt.evidenceId,
      stageUnchanged:true,
      priorProductionVersion:s.productionVersion,
      productionVersion:s.newProductionVersion,
      productionUnchanged:false,
      sourceMode:"canonical-protected-one-worker",
      bundleDigest:s.bundleDigest,productionDatabaseWrites:0,
      roleChanges:0,secretChanges:0,
      calendarMode:"protected-production-v17",
    },
  };
  const receipt=await github("/deployments",{method:"POST",body});
  must(Number.isSafeInteger(receipt?.id)&&receipt.id>0&&
    receipt.sha===env("GITHUB_SHA")&&
    receipt.environment===K04_PROD_EVIDENCE,
    "signed Production deployment evidence creation failed");
  await github("/deployments/"+receipt.id+"/statuses",{
    method:"POST",body:{state:"success",auto_inactive:false,
      description:"ULC K04 canonical Production technical LIVE PASS; awaiting Fachabnahme",
      environment_url:K04_PRODUCTION_URL},
  });
  console.log("K04 PRODUCTION TECHNICAL LIVE PASS "+JSON.stringify({
    productionVersion:s.newProductionVersion,
    stageVersion:s.stageVersion,stageUnchanged:true,
    stageEvidenceId:s.stageReceipt.evidenceId,
    receiptId:receipt.id,runId:body.payload.runId,databaseWrites:0,
    pending:"Production user functional acceptance",
  }));
}
async function cleanup(){
  for(const name of [STAGE_CONFIG,PROD_CONFIG])
    await rm(join(APP,name),{force:true});
}
const modes=Object.freeze({preflight,build,deploy,record,cleanup});
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const name=process.argv[2];must(Object.hasOwn(modes,name),"unknown mode");
  if(name!=="cleanup")guard();
  await modes[name]();
}
