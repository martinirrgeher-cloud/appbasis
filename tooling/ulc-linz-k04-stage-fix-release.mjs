/**
 * K04 FIX: distinct, manually approved Stage Worker-only release.
 * Pure canonical source, NO historical overlays, SQL writes, role changes,
 * secret changes, production upload or automatic retry.
 *
 * The old K04 recovery script/workflow is never invoked by this runner.
 * The only provider mutation, under explicit operator GO, is one Stage Worker
 * upload, followed by a separate signed Stage-only evidence receipt.
 */
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {mkdir,readFile,readdir,rm,writeFile} from "node:fs/promises";
import {join,resolve,relative} from "node:path";
import {fileURLToPath} from "node:url";
import {createPostgresDatabase} from "../packages/database/src/node-runtime.mjs";
import {
  validateUlcLinzD4PreviewDatabaseUrls,resolveUlcLinzD4PreviewHyperdrives,
} from "./ulc-linz-d4-preview-hyperdrive.mjs";
import {trafficVersion,providerOrigin} from "./ulc-linz-t45-worker-only-release.mjs";
import {verifyGreenMainCI} from "./ulc-linz-release-provenance.mjs";
import {readT54ProductionEvidence} from
  "./ulc-linz-t54-production-provenance.mjs";
import {
  assertK04ProtectedBindings,assertK04V3Database,
  assertK04V3SetDetailsConstraint,
  renderK04CanonicalWorkerConfigs,renderK04StageCalendarRestoreConfig,
  normalizeK04LiveWorkerBindings,K04_STAGE_WORKER,K04_PRODUCTION_WORKER,
  K04_STAGE_URL,K04_PRODUCTION_URL,
} from "./ulc-linz-k04-canonical-release-adapter.mjs";
import {stableStageSmoke,assertK04UnchangedHyperdriveOrigins} from
  "./ulc-linz-k04-canonical-stage-release.mjs";
import {
  assertK04FixOperator,assertK04SignedRecovery,assertK04FixStageBindingDelta,
  assertK04FixProductionUnchanged,assertK04FixWorkerIsolation,
  K04_FIX_EVIDENCE,K04_FIX_GO,K04_RECOVERY_EVIDENCE,
} from "./ulc-linz-k04-stage-fix-contract.mjs";

const REPO="martinirrgeher-cloud/appbasis";
const ROOT=resolve(fileURLToPath(new URL("../",import.meta.url)));
const APP=join(ROOT,"apps/ulc-linz");
const REFERENCE=join(ROOT,"apps/reference");
const DIR=join(process.env.RUNNER_TEMP||"/tmp","ulc-k04-stage-fix");
const STATE=join(DIR,"state.json");
const STAGE_CONFIG="wrangler.k04-fix-stage.generated.json";
const PROD_CONFIG="wrangler.k04-fix-prod.generated.json";
const SHA=/^[a-f0-9]{40}$/;
const HEX64=/^[a-f0-9]{64}$/;
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const must=(v,why)=>{if(!v)throw Error("ULC K04 STAGE FIX STOP: "+why);};
function env(name){
  const v=process.env[name];
  must(typeof v==="string"&&v.length>0,"missing protected "+name);
  return v;
}
function guard(){assertK04FixOperator(process.env);}
function command(cmd,args,{cwd=ROOT,extras={},timeout=180000}={}){
  const p=spawnSync(cmd,args,{cwd,encoding:"utf8",timeout,
    maxBuffer:12*1024*1024,env:{...process.env,...extras},
    stdio:["ignore","pipe","pipe"]});
  must(!p.error&&p.status===0,
    cmd+" offline/Worker command failure ("+String(p.status)+"): "+
    String(p.stderr||p.error?.message||"").slice(-1300));
  return String(p.stdout||"").trim();
}
function git(...args){return command("git",args);}
async function github(path,{method="GET",body}={}){
  const r=await fetch("https://api.github.com/repos/"+REPO+path,{
    method,headers:{Authorization:"Bearer "+env("GH_TOKEN"),
      Accept:"application/vnd.github+json",
      "X-GitHub-Api-Version":"2022-11-28",
      ...(body?{"Content-Type":"application/json"}:{})},
    ...(body?{body:JSON.stringify(body)}:{}),
    signal:AbortSignal.timeout(30000)});
  must(r.ok,"GitHub "+method+" "+path.split("?")[0]+" HTTP "+r.status);
  return r.json();
}
async function cloudflare(route){
  const r=await fetch("https://api.cloudflare.com/client/v4/accounts/"+
    env("CLOUDFLARE_ACCOUNT_ID")+route,{
    headers:{Authorization:"Bearer "+env("CLOUDFLARE_API_TOKEN")},
    signal:AbortSignal.timeout(30000)});
  must(r.ok,"Cloudflare GET "+route.split("?")[0]+" HTTP "+r.status);
  const x=await r.json();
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
    "worker ingress/route drift: "+worker);
  return trafficVersion(await cloudflare(
    "/workers/scripts/"+worker+"/deployments"));
}
async function bindings(worker,version){
  return normalizeK04LiveWorkerBindings(await cloudflare(
    "/workers/scripts/"+worker+"/versions/"+version));
}
async function mainFence(allowConfig=false){
  const main=await github("/branches/main");
  must(main?.commit?.sha===env("GITHUB_SHA")&&SHA.test(main.commit.sha),
    "main advanced or invalid reviewed SHA");
  await verifyGreenMainCI({
    repo:REPO,sha:env("GITHUB_SHA"),token:env("GH_TOKEN")});
  must(git("rev-parse","HEAD")===env("GITHUB_SHA"),
    "checkout not pinned to current main");
  const files=git("status","--porcelain").split("\n").filter(Boolean);
  must(files.length===0||(allowConfig&&files.length===1&&
    files[0]==="?? apps/ulc-linz/"+STAGE_CONFIG),
    "unreviewed checkout or generated file");
}
async function noPriorFix(){
  const list=await github("/deployments?environment="+
    encodeURIComponent(K04_FIX_EVIDENCE)+"&per_page=1");
  must(Array.isArray(list)&&list.length===0,
    "Stage fix already signed; never replay deployment");
}
async function verifyRecovery(stageVersion,productionVersion,stageBindings){
  const list=await github("/deployments?environment="+
    encodeURIComponent(K04_RECOVERY_EVIDENCE)+"&per_page=5");
  must(Array.isArray(list)&&list.length===1,
    "signed K04 recovery inventory absent or ambiguous");
  const release=list[0];
  const [statuses,run]=await Promise.all([
    github("/deployments/"+release.id+"/statuses?per_page=1"),
    github("/actions/runs/48887405981"),
  ]);
  return assertK04SignedRecovery({
    deployment:release,status:statuses,run,stageVersion,productionVersion,
    stageBindings,
  });
}
async function versions(){
  const [stageVersion,productionVersion]=await Promise.all([
    deployed(K04_STAGE_WORKER),deployed(K04_PRODUCTION_WORKER),
  ]);
  must(UUID.test(stageVersion||"")&&UUID.test(productionVersion||"")&&
    stageVersion!==productionVersion,
    "Stage/Production live versions absent or collided");
  const [stageBindings,productionBindings]=await Promise.all([
    bindings(K04_STAGE_WORKER,stageVersion),
    bindings(K04_PRODUCTION_WORKER,productionVersion),
  ]);
  return {stageVersion,productionVersion,stageBindings,productionBindings};
}
async function origins(configs){
  const st=configs.stage.hyperdrive,pr=configs.production.hyperdrive;
  must(st?.length===2&&pr?.length===2,
    "required two isolated Hyperdrives per target");
  const [a,b,c]=await Promise.all([
    cloudflare("/hyperdrive/configs/"+st[0].id),
    cloudflare("/hyperdrive/configs/"+st[1].id),
    cloudflare("/hyperdrive/configs/"+pr[0].id),
  ]);
  return {stageApplication:providerOrigin(a),
    stageSecurityLog:providerOrigin(b),
    productionApplication:providerOrigin(c)};
}
async function protectedHttp(origin,{newStage=false}={}){
  const health=await fetch(origin+"/api/health",{
    headers:{"Cache-Control":"no-cache"},signal:AbortSignal.timeout(30000)});
  must(health.status===200,"protected health HTTP "+health.status);
  // Do not demand recently introduced Kids/Calendar routes from the older
  // signed Production Worker. The protected T54 endpoints are its baseline.
  const endpoints=[
    "/api/modules/exercise-catalog/options",
    "/api/modules/training-plans",
    "/api/modules/training-documentation",
    ...(newStage?[
      "/api/modules/kids",
      "/api/modules/athletes/registration-calendar",
      "/api/modules/kindertraining/calendar",
    ]:[]),
  ];
  for(const endpoint of endpoints){
    const r=await fetch(origin+endpoint,{
      headers:{"Cache-Control":"no-cache"},
      signal:AbortSignal.timeout(30000)});
    must(r.status===401||r.status===403,
      "protected API changed auth status: "+endpoint+" HTTP "+r.status);
  }
}
async function oldStageCanary(){
  const r=await fetch(K04_STAGE_URL+"/api/health/canonical-build",{
    headers:{"Cache-Control":"no-cache"},signal:AbortSignal.timeout(30000)});
  must(r.status===200,"original K04 canary unavailable");
  const x=await r.json().catch(()=>null);
  must(x?.kind==="ulc-linz-k04-canonical"&&
    x.gitSha==="f0bf326b2a690c814ff01935b2d3de47ce67da1e",
    "current Stage not the signed exact recovery canary");
}
async function v3AndCalendarReadOnly(url){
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
      assertK04V3Database("stage",{...x,setDetailsCheck:check});
      must(x.role==="appbasis_ulc_linz_preview_application",
        "preview calendar caller not application role");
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
        g04.database_name==="appbasis_ulc_linz_preview"&&
        g04.principal_name==="appbasis_ulc_linz_preview_application"&&
        ["least_privilege_role","rule_table","exception_table",
         "guard_function","guard_trigger","rule_read","rule_insert",
         "rule_update","exception_read","exception_insert",
         "exception_update"].every(key=>g04[key]===true),
        "current Stage G04 SQL role/guard/privilege readiness failed");
      const cal=await tx.unsafe([
        "SELECT",
        "(SELECT count(*)::int FROM public.ulc_linz_registration_calendar_rule",
        "WHERE organization_id='ulc-linz-preview') AS rules,",
        "(SELECT count(*)::int FROM public.ulc_linz_registration_calendar_exception",
        "WHERE organization_id='ulc-linz-preview') AS exceptions,",
        "EXISTS (SELECT 1 FROM public.ulc_linz_registration_calendar_rule c",
        "JOIN public.appbasis_training_group g ON g.id=c.group_id",
        "AND g.organization_id=c.organization_id",
        "WHERE c.organization_id='ulc-linz-preview'",
        "AND g.name='Kindertraining' AND g.is_active=TRUE",
        "AND c.weekdays_mask=2) AS \"kidsTuesday\"",
      ].join(" "));
      must(cal.length===1&&cal[0].rules>=4&&cal[0].exceptions>=2&&
        cal[0].kidsTuesday===true,
        "existing Stage group calendars missing or drifted");
      return {tableCount:x.publicTables,rules:cal[0].rules,
        exceptions:cal[0].exceptions,kidsTuesday:true};
    });
  }finally{await db.client.end().catch(()=>{});}
}
async function saved(){
  const s=JSON.parse(await readFile(STATE,"utf8"));
  must(s?.sha===env("GITHUB_SHA")&&
    UUID.test(s.stageVersion||"")&&UUID.test(s.productionVersion||"")&&
    s.stageVersion!==s.productionVersion&&
    s.recoveryEvidenceId===8484632828,
    "stale/partial state or operator source mismatch");
  return s;
}
async function writeState(s){
  await writeFile(STATE,JSON.stringify(s)+"\n",{mode:0o600});
}
async function liveFence(s){
  await mainFence(s.phase==="built"||s.phase==="deployed");
  const actual=await versions();
  must(actual.stageVersion===s.stageVersion&&
    actual.productionVersion===s.productionVersion&&
    JSON.stringify(actual.stageBindings)===JSON.stringify(s.stageBindings)&&
    JSON.stringify(actual.productionBindings)===JSON.stringify(s.productionBindings),
    "Worker version/binding drift since signed preflight");
  const current=await origins({stage:s.stageConfig,production:s.productionConfig});
  assertK04UnchangedHyperdriveOrigins(s.origins,current);
  return true;
}
async function preflight(){
  guard();await mainFence();await noPriorFix();
  const live=await versions();
  assertK04ProtectedBindings("stage",live.stageBindings);
  assertK04ProtectedBindings("production",live.productionBindings);
  const signed=await verifyRecovery(
    live.stageVersion,live.productionVersion,live.stageBindings);
  const prodEvidence=await readT54ProductionEvidence({
    repo:REPO,sha:env("GITHUB_SHA"),token:env("GH_TOKEN")});
  must(prodEvidence?.productionVersion===live.productionVersion&&
    prodEvidence?.schemaTables===70&&
    prodEvidence?.source==="t54-production-deployment",
    "current Production not signed T54-v3 live");
  const rendered=renderK04CanonicalWorkerConfigs({
    buildSha:env("GITHUB_SHA"),stageBindings:live.stageBindings,
    productionBindings:live.productionBindings,
  });
  const configs=renderK04StageCalendarRestoreConfig({
    configs:rendered,operatorGo:K04_FIX_GO,
  });
  assertK04FixWorkerIsolation(configs);
  const checkedOrigins=await origins(configs);
  assertK04UnchangedHyperdriveOrigins(checkedOrigins,checkedOrigins);
  const appUrl=env("APPBASIS_DATABASE_URL");
  const auditUrl=env("APPBASIS_SECURITY_LOG_DATABASE_URL");
  const urls=validateUlcLinzD4PreviewDatabaseUrls(appUrl,auditUrl);
  must(urls.application.database==="appbasis_ulc_linz_preview"&&
    urls.application.user==="appbasis_ulc_linz_preview_application"&&
    urls.securityLog.user==="appbasis_ulc_linz_preview_security_log",
    "Stage only approved Neon application/security roles");
  const ids=await resolveUlcLinzD4PreviewHyperdrives({
    accountId:env("CLOUDFLARE_ACCOUNT_ID"),apiToken:env("CLOUDFLARE_API_TOKEN"),
    applicationDatabaseUrl:appUrl,securityLogDatabaseUrl:auditUrl,
  });
  must(ids.application.id===configs.stage.hyperdrive[0].id&&
    ids.securityLog.id===configs.stage.hyperdrive[1].id,
    "approved Neon URLs differ from existing Stage Hyperdrives");
  const db=await v3AndCalendarReadOnly(appUrl);
  await Promise.all([
    oldStageCanary(),protectedHttp(K04_STAGE_URL),
    protectedHttp(K04_PRODUCTION_URL),
  ]);
  await mainFence();await noPriorFix();
  const latest=await versions();
  must(latest.stageVersion===live.stageVersion&&
    latest.productionVersion===live.productionVersion&&
    JSON.stringify(latest.stageBindings)===JSON.stringify(live.stageBindings)&&
    JSON.stringify(latest.productionBindings)===JSON.stringify(live.productionBindings),
    "live versions moved during READ-ONLY preflight");
  await mkdir(DIR,{recursive:true,mode:0o700});
  await writeFile(STATE,JSON.stringify({
    ...live,...signed,sha:env("GITHUB_SHA"),
    stageConfig:configs.stage,productionConfig:configs.production,
    origins:checkedOrigins,db,phase:"preflight",
  })+"\n",{flag:"wx",mode:0o600});
  console.log("K04 FIX preflight PASS: signed Recovery, T54 Prod, "+
    "70-v3/G04 current SQL READ ONLY, 4 calendar rules, 2 exceptions; no writes");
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
  guard();const s=await saved();must(s.phase==="preflight","wrong phase");
  await liveFence(s);
  const file=join(APP,STAGE_CONFIG),prodFile=join(APP,PROD_CONFIG);
  const clean={...process.env};
  for(const name of ["CLOUDFLARE_API_TOKEN","CLOUDFLARE_API_WRITE_TOKEN",
    "CLOUDFLARE_ACCOUNT_ID","APPBASIS_DATABASE_URL",
    "APPBASIS_SECURITY_LOG_DATABASE_URL","NEON_API_KEY","GH_TOKEN","GITHUB_TOKEN"])
    delete clean[name];
  try{
    await writeFile(file,JSON.stringify(s.stageConfig,null,2)+"\n",
      {flag:"wx",mode:0o600});
    await writeFile(prodFile,JSON.stringify(s.productionConfig,null,2)+"\n",
      {flag:"wx",mode:0o600});
    const hashes=[];
    for(const [kind,cfg] of [["stage",file],["production",prodFile]]){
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
        kind+" Wrangler OFFLINE dry-run failed");
      hashes.push(await digest(out));
    }
    must(hashes[0]===hashes[1]&&HEX64.test(hashes[0]),
      "canonical Stage and Production JS bundles differ");
    const now={...s,phase:"built",bundleDigest:hashes[0]};
    await writeState(now);
    console.log("K04 FIX canonical JS Stage/Prod identical OFFLINE dry-run PASS; "+
      "no provider write");
  }finally{
    await rm(prodFile,{force:true});
    const current=await readFile(STATE,"utf8").then(JSON.parse).catch(()=>null);
    if(current?.phase!=="built")await rm(file,{force:true});
  }
}
async function smoke(expectedSha){
  const canary=await fetch(K04_STAGE_URL+"/api/health/canonical-build",{
    headers:{"Cache-Control":"no-cache"},signal:AbortSignal.timeout(30000)});
  must(canary.status===200,"new canonical version canary absent");
  const x=await canary.json().catch(()=>null);
  must(x?.kind==="ulc-linz-k04-canonical"&&x.gitSha===expectedSha,
    "Stage canary is old/incorrect source");
  await protectedHttp(K04_STAGE_URL,{newStage:true});
  const js=await fetch(K04_STAGE_URL+"/app.js",{
    headers:{"Cache-Control":"no-cache"},signal:AbortSignal.timeout(30000)});
  must(js.status===200,"new Stage browser bundle unavailable");
  const body=await js.text();
  must(body.includes("X-ULC-Training-Plan-Contract")&&
    body.includes("T52_INDIVIDUAL_TRAINING_SETS_V1")&&
    body.includes("P05_SESSION_LAZY_BOOT"),
    "canonical Stage browser lacks T52/P05 contracts");
  const s=await saved();
  const [stageVersion,productionVersion]=await Promise.all([
    deployed(K04_STAGE_WORKER),deployed(K04_PRODUCTION_WORKER),
  ]);
  must(stageVersion!==s.stageVersion&&UUID.test(stageVersion),
    "new Stage Worker version not deployed");
  const [stageBindings,productionBindings]=await Promise.all([
    bindings(K04_STAGE_WORKER,stageVersion),
    bindings(K04_PRODUCTION_WORKER,productionVersion),
  ]);
  assertK04FixStageBindingDelta(s.stageBindings,stageBindings,expectedSha);
  assertK04FixProductionUnchanged({
    beforeVersion:s.productionVersion,afterVersion:productionVersion,
    beforeBindings:s.productionBindings,afterBindings:productionBindings,
    stageVersion,
  });
  return {version:stageVersion,bindings:stageBindings};
}
async function postDeployFence(s,newStageVersion){
  await mainFence(true);
  const [productionVersion,productionBindings]=await Promise.all([
    deployed(K04_PRODUCTION_WORKER),
    bindings(K04_PRODUCTION_WORKER,s.productionVersion),
  ]);
  assertK04FixProductionUnchanged({
    beforeVersion:s.productionVersion,afterVersion:productionVersion,
    beforeBindings:s.productionBindings,afterBindings:productionBindings,
    stageVersion:newStageVersion,
  });
  assertK04UnchangedHyperdriveOrigins(s.origins,await origins({
    stage:s.stageConfig,production:s.productionConfig,
  }));
}
async function deploy(){
  guard();const s=await saved();must(s.phase==="built"&&
    HEX64.test(s.bundleDigest||""),"no reviewed identical Stage bundle");
  await noPriorFix();await liveFence(s);
  const config=join(APP,STAGE_CONFIG);
  const live=JSON.parse(await readFile(config,"utf8"));
  must(JSON.stringify(live)===JSON.stringify(s.stageConfig),
    "Stage config modified after reviewed dry-run");
  await mainFence(true);await noPriorFix();
  command("pnpm",["exec","wrangler","deploy",
    "--cwd","../ulc-linz","--config",STAGE_CONFIG,
    "--name",K04_STAGE_WORKER,
    "--experimental-provision=false","--experimental-auto-create=false"],{
    cwd:REFERENCE,extras:{CLOUDFLARE_API_TOKEN:env("CLOUDFLARE_API_TOKEN")},
  });
  const verified=await stableStageSmoke(env("GITHUB_SHA"),{probe:smoke});
  await postDeployFence(s,verified.version);
  await writeState({...s,phase:"deployed",newStageVersion:verified.version});
  console.log("K04 FIX Stage-only Worker LIVE technical PASS: "+
    "4 consecutive probes, calendar flag ON, Prod unchanged, no SQL");
}
async function record(){
  guard();const s=await saved();
  must(s.phase==="deployed"&&UUID.test(s.newStageVersion||"")&&
    HEX64.test(s.bundleDigest||""),"not an independently verified deployment");
  await noPriorFix();await mainFence(true);
  const verified=await stableStageSmoke(env("GITHUB_SHA"),{probe:smoke});
  must(verified.version===s.newStageVersion,"Stage version drift before receipt");
  await postDeployFence(s,verified.version);
  const body={
    ref:env("GITHUB_SHA"),auto_merge:false,required_contexts:[],
    environment:K04_FIX_EVIDENCE,
    description:"ULC K04 Stage-only calendar + Kindertraining recovery",
    transient_environment:false,production_environment:false,
    payload:{
      kind:"k04-stage-fix-live",mainSha:env("GITHUB_SHA"),
      runId:Number(env("GITHUB_RUN_ID")),
      stageVersion:s.newStageVersion,previousStageVersion:s.stageVersion,
      productionVersion:s.productionVersion,productionUnchanged:true,
      calendarFlag:"enabled",G04Readiness:true,
      recoveryEvidenceId:s.recoveryEvidenceId,bundleDigest:s.bundleDigest,
      databaseWrites:0,permissionChanges:0,
    },
  };
  const newEvidence=await github("/deployments",{method:"POST",body});
  must(Number.isSafeInteger(newEvidence?.id)&&newEvidence.id>0&&
    newEvidence.sha===env("GITHUB_SHA")&&
    newEvidence.environment===K04_FIX_EVIDENCE,
    "K04 Stage-only evidence not created");
  await github("/deployments/"+newEvidence.id+"/statuses",{method:"POST",body:{
    state:"success",auto_inactive:false,
    description:"K04 Stage FIX technical LIVE PASS; awaiting group-calendar user test",
    environment_url:K04_STAGE_URL,
  }});
  console.log("K04 FIX STAGE TECHNICAL LIVE PASS "+JSON.stringify({
    stageVersion:s.newStageVersion,productionUnchanged:true,
    runId:body.payload.runId,evidenceId:newEvidence.id,databaseWrites:0,
    pending:"operator group-calendar Fachabnahme",
  }));
}
async function cleanup(){
  for(const name of [STAGE_CONFIG,PROD_CONFIG])
    await rm(join(APP,name),{force:true});
}
const modes=Object.freeze({preflight,build,deploy,record,cleanup});
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const name=process.argv[2];
  must(Object.hasOwn(modes,name),"unknown Stage fix mode");
  if(name!=="cleanup")guard();
  await modes[name]();
}
