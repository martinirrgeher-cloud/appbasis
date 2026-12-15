/**
 * B31: permanent Stage-only canonical Worker release and signed rollback.
 *
 * One existing protected workflow; this runner replaces the historical
 * P05-only candidate builder. Never deploy Production, run SQL migrations,
 * change grants, secrets, routes, Hyperdrive configs or database contents.
 *
 * CLI: preflight | build | upload | release | rollback | record | cleanup
 */
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {mkdir,readFile,readdir,rm,writeFile} from "node:fs/promises";
import {join,resolve,relative} from "node:path";
import {fileURLToPath} from "node:url";
import {createPostgresDatabase} from "../packages/database/src/node-runtime.mjs";
import {verifyGreenMainCI} from "./ulc-linz-release-provenance.mjs";
import {
  resolveUlcLinzD4PreviewHyperdrives,validateUlcLinzD4PreviewDatabaseUrls,
} from "./ulc-linz-d4-preview-hyperdrive.mjs";
import {normalizeK04LiveWorkerBindings}
  from "./ulc-linz-k04-canonical-release-adapter.mjs";
import {K04_FIX_EVIDENCE}
  from "./ulc-linz-k04-stage-fix-contract.mjs";
import {trafficVersion,providerOrigin,parseUpload}
  from "./ulc-linz-t45-worker-only-release.mjs";
import {P05_REVISION} from "./ulc-linz-p05-stage-candidate.mjs";
import {
  B31_WORKFLOW,B31_EVIDENCE,B31_STATUS,B31_STAGE,B31_PRODUCTION,
  B31_STAGE_URL,B31_K04_BOOTSTRAP,assertB31Session,assertB31WorkerRoutes,
  assertB31Bindings,bindingFingerprint,assertB31CandidateBindings,
  assertB31ImmutableLive,assertB31RollbackTarget,
  makeB31Receipt,normalizeB31Evidence,
  assertB31K04BootstrapEvidence,renderB31CanonicalConfigs,
} from "./ulc-linz-b31-stage-contract.mjs";

const ROOT=resolve(fileURLToPath(new URL("../",import.meta.url)));
const APP=join(ROOT,"apps/ulc-linz");
const REFERENCE=join(ROOT,"apps/reference");
const DIR=join(process.env.RUNNER_TEMP||"/tmp","ulc-b31-stage");
const STATE=join(DIR,"state.json");
const JOURNAL=join(DIR,"journal.json");
const CONFIG="wrangler.b31-canonical-stage.generated.json";
const SHA=/^[a-f0-9]{40}$/;
const GUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const DIGEST=/^[a-f0-9]{64}$/;
const REPO="martinirrgeher-cloud/appbasis";
const LEGACY_ENV="ulc-linz-stage-update-evidence";
const LEGACY_STATUS="ULC protected Stage worker update LIVE PASS; Production unchanged";
const stop=reason=>{throw Error("B31 STAGE STOP: "+reason);};
const must=(v,message)=>{if(!v)stop(message);};
const env=k=>{const v=process.env[k];must(typeof v==="string"&&v.length>0,
  "missing protected environment "+k);return v;};
const session=()=>assertB31Session(process.env);
const sha=()=>env("GITHUB_SHA");
const runId=()=>Number(env("GITHUB_RUN_ID"));
const positive=v=>Number.isSafeInteger(v)&&v>0;
const canonicalId=id=>positive(Number(id))&&String(Number(id))===String(id);

function run(bin,args,{cwd=ROOT,extras={},offline=false}={}){
  const environment={...process.env,...extras};
  if(offline)for(const key of [
    "GH_TOKEN","GITHUB_TOKEN","CLOUDFLARE_API_TOKEN",
    "CLOUDFLARE_API_WRITE_TOKEN","CLOUDFLARE_ACCOUNT_ID",
    "APPBASIS_DATABASE_URL","APPBASIS_SECURITY_LOG_DATABASE_URL",
    "APPBASIS_BETTER_AUTH_SECRET","DATABASE_URL","NEON_API_KEY",
    "ULC_LINZ_PRODUCTION_DATABASE_URL",
    "ULC_LINZ_PRODUCTION_MIGRATION_DATABASE_URL",
    "ULC_LINZ_SECURITY_LOG_INGEST_DATABASE_URL",
    "ULC_LINZ_PRODUCTION_BETTER_AUTH_SECRET",
  ])delete environment[key];
  const r=spawnSync(bin,args,{cwd,encoding:"utf8",env:environment,
    timeout:240000,maxBuffer:16*1024*1024,stdio:["ignore","pipe","pipe"]});
  must(!r.error&&r.status===0,
    bin+" failed ("+String(r.status)+"): "+
    String(r.stderr||r.error?.message||"").slice(-1800));
  return String(r.stdout||"")+"\n"+String(r.stderr||"");
}
async function request(url,token,{method="GET",body}={}){
  const response=await fetch(url,{method,headers:{
    Authorization:"Bearer "+token,
    Accept:"application/vnd.github+json",
    "X-GitHub-Api-Version":"2022-11-28",
    ...(body?{"Content-Type":"application/json"}:{}),
  },...(body?{body:JSON.stringify(body)}:{}),
  signal:AbortSignal.timeout(30000)});
  must(response.ok,"remote "+method+" HTTP "+response.status+" "+
    new URL(url).pathname);
  return response.json();
}
async function github(path,opts={}){
  return request("https://api.github.com/repos/"+REPO+path,env("GH_TOKEN"),opts);
}
async function cf(path){
  const response=await fetch("https://api.cloudflare.com/client/v4/accounts/"+
    env("CLOUDFLARE_ACCOUNT_ID")+path,{headers:{
      Authorization:"Bearer "+env("CLOUDFLARE_API_TOKEN")},
    signal:AbortSignal.timeout(30000)});
  must(response.ok,"Cloudflare read HTTP "+response.status);
  const x=await response.json();
  must(x?.success===true,"Cloudflare read unsuccessful");
  return x;
}
async function mainFence(){
  const b=await github("/branches/main");
  must(b?.commit?.sha===sha(),"main advanced since separately approved dispatch");
  await verifyGreenMainCI({repo:REPO,sha:sha(),token:env("GH_TOKEN")});
}
async function liveVersion(worker){
  return trafficVersion(await cf("/workers/scripts/"+worker+"/deployments"));
}
async function versionBindings(worker,version){
  must(GUID.test(version||""),"unknown Cloudflare version");
  return normalizeK04LiveWorkerBindings(
    await cf("/workers/scripts/"+worker+"/versions/"+version));
}
function buildSha(rows){
  const matches=rows.filter(b=>b.name==="APPBASIS_BUILD_SHA"&&
    b.type==="plain_text"&&SHA.test(b.text||""));
  must(matches.length===1,"Worker actual build identity unavailable");
  return matches[0].text;
}
async function snapshot(){
  const [stageWorker,productionWorker,stageVersion,productionVersion]=
    await Promise.all([
      cf("/workers/workers/"+B31_STAGE),
      cf("/workers/workers/"+B31_PRODUCTION),
      liveVersion(B31_STAGE),liveVersion(B31_PRODUCTION)]);
  assertB31WorkerRoutes(stageWorker,productionWorker);
  const [stageBindings,productionBindings]=await Promise.all([
    versionBindings(B31_STAGE,stageVersion),
    versionBindings(B31_PRODUCTION,productionVersion)]);
  const ids=assertB31Bindings(stageBindings,productionBindings);
  const origins=await Promise.all([
    ids.stage.applicationHyperdriveId,ids.stage.securityHyperdriveId,
    ids.production.applicationHyperdriveId,
    ids.production.securityHyperdriveId,
  ].map(id=>cf("/hyperdrive/configs/"+id).then(providerOrigin)));
  return {stageVersion,productionVersion,stageBindings,productionBindings,
    stageOrigins:origins.slice(0,2),productionOrigins:origins.slice(2),
    stageBuildSha:buildSha(stageBindings)};
}
async function previewDatabase(){
  const applicationUrl=env("APPBASIS_DATABASE_URL");
  const securityLogUrl=env("APPBASIS_SECURITY_LOG_DATABASE_URL");
  const parsed=validateUlcLinzD4PreviewDatabaseUrls(applicationUrl,securityLogUrl);
  must(parsed.application.database==="appbasis_ulc_linz_preview"&&
    parsed.application.user==="appbasis_ulc_linz_preview_application"&&
    parsed.securityLog.user==="appbasis_ulc_linz_preview_security_log",
    "preview app/audit origin and roles are not isolated");
  const target=await resolveUlcLinzD4PreviewHyperdrives({
    accountId:env("CLOUDFLARE_ACCOUNT_ID"),apiToken:env("CLOUDFLARE_API_TOKEN"),
    applicationDatabaseUrl:applicationUrl,securityLogDatabaseUrl:securityLogUrl,
  });
  const db=createPostgresDatabase(applicationUrl);
  try{
    const [rows,calendars]=await db.client.begin(async tx=>{
      await tx.unsafe("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY");
      const rows=await tx.unsafe("SELECT current_database() AS database_name,"+
        "current_user AS role_name,"+
        "(SELECT count(*)::int FROM pg_catalog.pg_tables WHERE schemaname='public') AS table_count,"+
        "(SELECT count(*)::int FROM information_schema.columns WHERE table_schema='public' AND table_name='appbasis_training_plan_revision_item' AND column_name='set_details' AND data_type='jsonb' AND is_nullable='YES') AS v3_column,"+
        "has_table_privilege(current_user,'public.ulc_linz_exercise_option','DELETE') AS can_delete,"+
        "has_table_privilege(current_user,'public.ulc_linz_exercise_option','TRUNCATE') AS can_truncate");
      // K04 activated the v17 calendar. Re-check current G04 role, tables,
      // trigger and DML ACLs without changing any Stage data or privileges.
      const calendars=await tx.unsafe([
        "SELECT",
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
      return [rows,calendars];
    });
    const row=rows?.[0],g04=calendars?.[0];
    must(rows.length===1&&row.database_name==="appbasis_ulc_linz_preview"&&
      row.role_name==="appbasis_ulc_linz_preview_application"&&
      row.table_count===70&&row.v3_column===1&&
      row.can_delete===true&&row.can_truncate===false,
      "stage DB70/v3/roles/ACL incompatible; no schema mutation permitted");
    must(calendars.length===1&&[
      "least_privilege_role","rule_table","exception_table",
      "guard_function","guard_trigger","rule_read","rule_insert",
      "rule_update","exception_read","exception_insert",
      "exception_update",
    ].every(key=>g04?.[key]===true),
      "stage K04 calendar G04 role/trigger/DML permissions drifted");
  }finally{await db.client.end().catch(()=>{});}
  return target;
}
async function attestOrigins(actual,expected,targets){
  must(JSON.stringify(actual.stageOrigins)===
    JSON.stringify(expected.stageOrigins)&&
    JSON.stringify(actual.productionOrigins)===
    JSON.stringify(expected.productionOrigins),
    "live Hyperdrive origin has drifted");
  const ids=assertB31Bindings(actual.stageBindings,actual.productionBindings);
  must(ids.stage.applicationHyperdriveId===targets.application.id&&
    ids.stage.securityHyperdriveId===targets.securityLog.id,
    "Stage provider does not match preview database credentials");
}
function normalizedPayload(item){
  try{return typeof item.payload==="string"?
    JSON.parse(item.payload):item.payload;}
  catch{stop("invalid old Stage receipt payload");}
}
async function evidenceById(id){
  must(canonicalId(id),"untrusted Stage evidence selector");
  const item=await github("/deployments/"+id);
  const statuses=await github("/deployments/"+id+"/statuses?per_page=1");
  must(Array.isArray(statuses)&&statuses.length===1,
    "signed Stage evidence missing successful status");
  // The actual live Stage was updated by the independently signed K04 FIX
  // after P05. Do not pass that deployment through the P05/B31 job shape.
  // This exception is pinned to precisely ONE completed signed Stage fix.
  if(Number(id)===B31_K04_BOOTSTRAP.evidenceId){
    const pinned=B31_K04_BOOTSTRAP;
    const [run,jobs,stageBindings]=await Promise.all([
      github("/actions/runs/"+pinned.runId),
      github("/actions/runs/"+pinned.runId+"/jobs?per_page=100&page=1"),
      versionBindings(B31_STAGE,pinned.stageVersion),
    ]);
    return assertB31K04BootstrapEvidence({
      deployment:item,status:statuses,run,jobs,
      stageVersion:pinned.stageVersion,stageBindings,
    });
  }
  const status=statuses[0];
  const runRecord=normalizedPayload(item);
  const runNumber=runRecord?.runId;
  must(positive(runNumber),"Stage evidence run id invalid");
  const [runInfo,jobs]=await Promise.all([
    github("/actions/runs/"+runNumber),
    github("/actions/runs/"+runNumber+"/jobs?per_page=100&page=1"),
  ]);
  must(runInfo?.id===runNumber&&runInfo.head_sha===item.sha&&
    runInfo.event==="workflow_dispatch"&&runInfo.head_branch==="main"&&
    runInfo.run_attempt===1&&
    runInfo.path===".github/workflows/"+B31_WORKFLOW&&
    runInfo.status==="completed"&&runInfo.conclusion==="success"&&
    jobs?.total_count===1&&jobs.jobs?.length===1&&
    jobs.jobs[0].name==="stage-only"&&
    jobs.jobs[0].status==="completed"&&
    jobs.jobs[0].conclusion==="success"&&
    jobs.jobs[0].run_attempt===1,
    "Stage evidence not from completed trusted first-attempt operator run");
  if(item.environment===B31_EVIDENCE)
    return normalizeB31Evidence(item,status);
  must(item.environment===LEGACY_ENV&&
    item.creator?.login==="github-actions[bot]"&&
    status.creator?.login==="github-actions[bot]"&&
    status.state==="success"&&status.description===LEGACY_STATUS&&
    status.environment_url===B31_STAGE_URL&&
    runRecord.runSha===item.sha&&
    GUID.test(runRecord.stageVersion||"")&&
    SHA.test(runRecord.stageBuildSha||"")&&
    DIGEST.test(runRecord.candidateDigest||"")&&
    runRecord.candidateRevision===P05_REVISION&&
    runRecord.runId===runInfo.id,
    "historical P05 Stage evidence untrusted");
  return Object.freeze({mode:"legacy-p05",workerIdentity:"legacy-p05",
    evidenceId:item.id,
    success:true,previousEvidenceId:null,toStageVersion:runRecord.stageVersion,
    toBuildSha:runRecord.stageBuildSha,sourceDigest:runRecord.candidateDigest,
    productionUnchanged:true,stageTrafficPercent:100,runSha:item.sha});
}
async function latestStageEvidence(){
  const read=async environment=>{
    const list=await github("/deployments?environment="+
      encodeURIComponent(environment)+"&per_page=1&page=1");
    must(Array.isArray(list)&&list.length<=1,"Stage receipt inventory ambiguous");
    return list[0]||null;
  };
  const b31=await read(B31_EVIDENCE);
  if(b31)return evidenceById(b31.id);
  // One-time signed K04 Stage FIX takes precedence over older P05.
  const k04=await read(K04_FIX_EVIDENCE);
  if(k04)return evidenceById(k04.id);
  const legacy=await read(LEGACY_ENV);
  must(legacy!==null,
    "no independently signed Stage bootstrap receipt; manual recovery needed");
  return evidenceById(legacy.id);
}
// Acceptance is not a release action; reuse the read-only canonical checks.
export async function verifyCanonicalStageAcceptance(){
  await mainFence();
  const actual=await snapshot(),previous=await latestStageEvidence();
  must(actual.stageBuildSha===sha()&&previous.toBuildSha===sha()&&
    previous.toStageVersion===actual.stageVersion&&previous.mode!=="legacy-p05",
    "acceptance requires the current canonical main already released to Stage");
  must(previous.stageBindingsDigest===bindingFingerprint(actual.stageBindings),
    "live Stage differs from signed receipt");
  const targets=await previewDatabase(),again=await snapshot();
  must(again.stageVersion===actual.stageVersion&&
    again.productionVersion===actual.productionVersion&&
    bindingFingerprint(again.stageBindings)===bindingFingerprint(actual.stageBindings)&&
    bindingFingerprint(again.productionBindings)===bindingFingerprint(actual.productionBindings),
    "live versions or bindings drifted during acceptance preflight");
  await attestOrigins(again,actual,targets);
  await stageSmoke(sha());
  return B31_STAGE_URL;
}
async function readState(){
  const x=JSON.parse(await readFile(STATE,"utf8"));
  must(x?.mainSha===sha()&&
    ["preflight","built","uploaded","live-verified"].includes(x.phase),
    "missing or obsolete B31 run state");
  return x;
}
async function save(s){await writeFile(STATE,JSON.stringify(s)+"\n",{mode:0o600});}
async function journal(s,phase){
  await writeFile(JOURNAL,JSON.stringify({
    schema:1,phase,runId:runId(),mode:session().mode,headSha:sha(),
    previousVersion:s?.stageVersion||null,
    targetVersion:s?.newVersion||s?.targetVersion||null,
    productionVersion:s?.productionVersion||null,
    lastTrustedEvidenceId:s?.evidenceId||null,
    observedAt:new Date().toISOString(),
  })+"\n",{mode:0o600});
}
async function preflight(){
  session();await mainFence();
  const actual=await snapshot(),choice=session();
  const previous=await latestStageEvidence();
  must(previous.toStageVersion===actual.stageVersion&&
    previous.toBuildSha===actual.stageBuildSha,
    "live Stage does not match last signed healthy receipt");
  if(previous.mode!=="legacy-p05")must(
    previous.stageBindingsDigest===bindingFingerprint(actual.stageBindings),
    "live Stage bindings differ from authenticated K04/B31 predecessor");
  const targets=await previewDatabase();
  const ids=assertB31Bindings(actual.stageBindings,actual.productionBindings);
  must(ids.stage.applicationHyperdriveId===targets.application.id&&
    ids.stage.securityHyperdriveId===targets.securityLog.id,
    "Stage Hyperdrives do not match preview origin");
  const s={...actual,phase:"preflight",mainSha:sha(),
    mode:choice.mode,evidenceId:previous.evidenceId,
    previousEvidence:previous,expectedStageVersion:previous.toStageVersion,
    stageBindingsDigest:bindingFingerprint(actual.stageBindings)};
  if(choice.mode==="rollback"){
    must(previous.mode!=="legacy-p05"&&
      canonicalId(previous.previousEvidenceId),
      "rollback may select only signed immediate predecessor");
    const target=await evidenceById(previous.previousEvidenceId);
    const targetBindings=await versionBindings(B31_STAGE,target.toStageVersion);
    const safeTarget={...target,
      stageBindingsDigest:["legacy-p05","k04-stage-fix"].includes(target.mode)?
        previous.fromStageBindingsDigest:target.stageBindingsDigest};
    const targetBuild=buildSha(targetBindings);
    assertB31Bindings(targetBindings,actual.productionBindings);
    assertB31RollbackTarget({current:previous,previous:safeTarget,
      target:safeTarget,actualTargetBindings:targetBindings,
      actualTargetBuildSha:targetBuild,previewCompatible:true});
    must(bindingFingerprint(targetBindings)===
      previous.fromStageBindingsDigest,
      "rollback target does not equal the exact prior live binding fingerprint");
    s.targetVersion=target.toStageVersion;
    s.targetBuildSha=targetBuild;
    s.targetSourceDigest=target.sourceDigest;
    s.targetEvidenceId=target.evidenceId;
    s.targetLegacyP05=target.workerIdentity==="legacy-p05";
  }
  await mkdir(DIR,{recursive:true,mode:0o700});
  await writeFile(STATE,JSON.stringify(s)+"\n",{flag:"wx",mode:0o600});
  await journal(s,"preflight");
  console.log("B31 preflight PASS: exact CI/main, Stage/Production 100%, "+
    "signed source, isolated preview v3 DB70, four Hyperdrives; READ ONLY");
}
async function liveFence(s,{stageOverride=null}={}){
  session();await mainFence();
  const next=await snapshot();
  assertB31ImmutableLive(s,next,{allowStageVersion:stageOverride});
  must(JSON.stringify(next.stageOrigins)===
    JSON.stringify(s.stageOrigins)&&
    JSON.stringify(next.productionOrigins)===
    JSON.stringify(s.productionOrigins),
    "Hyperdrive origin drifted during release");
  const targets=await previewDatabase();
  await attestOrigins(next,s,targets);
  if(stageOverride!==null) {
    must(next.stageVersion===stageOverride,"unconfirmed Stage traffic switch");
  }else must(next.stageBuildSha===s.stageBuildSha,
    "Stage old build SHA changed");
  // Separate version read-back is not sufficient if a new receipt appears.
  const current=await latestStageEvidence();
  must(current.evidenceId===s.evidenceId,
    "concurrent Stage receipt appeared; refusing unsafe continuation");
  return next;
}
async function digest(dir){
  const entries=await readdir(dir,{recursive:true,withFileTypes:true});
  const files=[];
  for(const entry of entries){
    if(!entry.isFile()||!/\.(?:m?js)$/.test(entry.name))continue;
    const filename=join(entry.parentPath||entry.path,entry.name);
    const bytes=await readFile(filename);
    files.push({path:relative(dir,filename),
      digest:createHash("sha256").update(bytes).digest("hex")});
  }
  files.sort((a,b)=>a.path.localeCompare(b.path));
  must(files.length>0,"canonical Wrangler bundle missing");
  return createHash("sha256").update(JSON.stringify(files)).digest("hex");
}
async function build(){
  const s=await readState();must(s.mode==="release"&&s.phase==="preflight",
    "Stage build not authorized by Release preflight");
  await liveFence(s);
  run("pnpm",["--filter","@appbasis/app-ulc-linz","typecheck"],{offline:true});
  run("node",["--test","tooling/ulc-linz-b31-stage-contract.test.mjs"],
    {offline:true});
  const pair=renderB31CanonicalConfigs({
    buildSha:sha(),stageBindings:s.stageBindings,
    productionBindings:s.productionBindings});
  const cfg=pair.stage;
  must(cfg.name===B31_STAGE&&
    cfg.main==="./worker/canonical-protected.ts"&&
    cfg.keep_vars===true&&cfg.workers_dev===true&&
    cfg.preview_urls===false&&
    cfg.vars?.APPBASIS_BUILD_SHA===sha()&&
    cfg.routes===undefined&&cfg.route===undefined&&
    cfg.r2_buckets===undefined&&cfg.hyperdrive?.length===2,
    "canonical isolated Stage build config changed");
  const file=join(APP,CONFIG);
  await writeFile(file,JSON.stringify(cfg,null,2)+"\n",
    {flag:"wx",mode:0o600});
  const out=join(DIR,"offline-stage-js");
  await mkdir(out,{recursive:true});
  const log=run("pnpm",["exec","wrangler","deploy",
    "--cwd","../ulc-linz","--config",CONFIG,
    "--dry-run","--outdir",out,
    "--experimental-provision=false",
    "--experimental-auto-create=false"],
    {cwd:REFERENCE,offline:true});
  must(/dry.run|dry run/i.test(log),
    "Wrangler canonical stage dry run was not confirmed");
  const hash=await digest(out);
  const next={...s,phase:"built",sourceDigest:hash,
    stageConfig:cfg};
  await save(next);await journal(next,"built");
  console.log("B31 current MAIN canonical Stage JS DRY RUN PASS; "+
    "no provider write / no Production Worker build or deployment");
}
async function upload(){
  const s=await readState();must(s.mode==="release"&&s.phase==="built"&&
    DIGEST.test(s.sourceDigest||""),"Stage build receipt missing");
  await liveFence(s);
  const cfg=JSON.parse(await readFile(join(APP,CONFIG),"utf8"));
  must(JSON.stringify(cfg)===JSON.stringify(s.stageConfig),
    "Stage config changed after canonical offline build");
  const output=join(DIR,"upload.jsonl");
  await journal(s,"upload-started");
  run("pnpm",["exec","wrangler","versions","upload",
      "--cwd","../ulc-linz","--config",CONFIG,
      "--name",B31_STAGE,
      "--strict","--keep-vars","--tag","ulc-linz-b31-stage-current",
      "--message","B31 reviewed Stage-only "+sha(),
      "--experimental-provision=false",
      "--experimental-auto-create=false"],
      {cwd:REFERENCE,extras:{
        CLOUDFLARE_API_TOKEN:env("CLOUDFLARE_API_TOKEN"),
        WRANGLER_OUTPUT_FILE_PATH:output}});
    const fresh=parseUpload(await readFile(output,"utf8"));
    must(GUID.test(fresh)&&fresh!==s.stageVersion,
      "Cloudflare Stage upload returned no unique version");
    await liveFence(s);
    const candidate=await versionBindings(B31_STAGE,fresh);
    assertB31CandidateBindings({
      before:s.stageBindings,after:candidate,sha:sha()});
    const next={...s,newVersion:fresh,phase:"uploaded"};
    await save(next);await journal(next,"uploaded");
    console.log("B31 uploaded new canonical Stage-only version "+
      fresh+" with zero traffic; Production untouched");
}
async function stageSmoke(expectedSha,{legacyP05=false}={}){
  const get=path=>fetch(B31_STAGE_URL+path,{
    headers:{"Cache-Control":"no-cache"},
    signal:AbortSignal.timeout(30000)});
  const canary=await get("/api/health/canonical-build");
  // A genuinely signed P05 predecessor predates the canonical-build route.
  // Its exact Cloudflare version/build/bindings are checked separately; do
  // not falsely require the newer canary when rolling back to that version.
  if(!legacyP05||canary.status===200){
    must(canary.status===200,"Stage canonical health canary not active");
    const data=await canary.json();
    must(data?.kind==="ulc-linz-k04-canonical"&&
      data.gitSha===expectedSha,"Stage edge running wrong canonical source");
  }else must([404,405].includes(canary.status),
    "legacy Stage returned unexpected canary status");
  must((await get("/api/health")).status===200,
    "Stage unauthenticated health route unavailable");
  for(const path of ["/api/modules/training-plans",
    "/api/modules/training-documentation",
    "/api/modules/exercise-catalog/options",
    "/api/modules/kindertraining/calendar",
    "/api/modules/kids/session"]){
    const res=await get(path);
    must([401,403].includes(res.status),
      "Stage protected API unexpectedly accessible "+path+
      ": "+res.status);
  }
  const js=await get("/app.js");
  must(js.status===200&&
    js.headers.get("cache-control")?.includes("no-store"),
    "Stage browser script not available safely");
  const body=await js.text();
  must(body.length>1000&&
    (!legacyP05||(body.includes("T52_INDIVIDUAL_TRAINING_SETS_V1")&&
      body.includes("P05_SESSION_LAZY_BOOT"))),
    "Stage browser bundle unavailable or historical P05 target is not authentic");
  // For current canonical releases, the version-bound canary and protected
  // API deny checks are the stable contract: never pin arbitrary 2026 UI
  // markers that would break legitimate future feature refactors.
  return true;
}
async function trafficSwitch(s,version){
  must(GUID.test(version||""),"invalid Stage version target");
  await liveFence(s);
  await journal(s,"traffic-switch-started");
  run("pnpm",["exec","wrangler","versions","deploy",
    version+"@100%","--name",B31_STAGE,
    "--message","B31 "+session().mode+" "+sha(),
    "--experimental-provision=false",
    "--experimental-auto-create=false","-y"],{
      cwd:REFERENCE,extras:{
        CLOUDFLARE_API_TOKEN:env("CLOUDFLARE_API_TOKEN")},
    });
  await journal(s,"traffic-command-returned");
  let stable=0;
  for(let n=0;n<16;n++){
    const current=await liveVersion(B31_STAGE);
    must(current===s.stageVersion||current===version,
      "unexpected Stage version during propagation");
    if(current===version){
      const readback=await snapshot();
      assertB31ImmutableLive(s,readback,{allowStageVersion:version});
      must(JSON.stringify(readback.stageOrigins)===
        JSON.stringify(s.stageOrigins)&&
        JSON.stringify(readback.productionOrigins)===
        JSON.stringify(s.productionOrigins),
        "Stage/Production bindings and origins changed after traffic switch");
      const expected=session().mode==="release"?sha():s.targetBuildSha;
      must(readback.stageBuildSha===expected,
        "Stage live build SHA not exactly expected");
      try{
        await stageSmoke(expected,{legacyP05:s.targetLegacyP05===true});
        stable++;
      }catch(error){
        if(!String(error?.message||"").includes("Stage edge running wrong canonical source")&&
           !String(error?.message||"").includes("Stage canonical health canary not active"))
          throw error;
        stable=0;
      }
      if(stable>=2){
        const next={...s,phase:"live-verified",
          deployedStageVersion:version,
          newVersion:session().mode==="release"?version:undefined,
          sourceDigest:session().mode==="release"?
            s.sourceDigest:s.targetSourceDigest};
        await save(next);await journal(next,"live-verified");
        console.log("B31 Stage 100% readback, twice live canary, "+
          "protected API denials and Production unchanged PASS");
        return;
      }
    }else stable=0;
    await new Promise(resolve=>setTimeout(resolve,2000));
  }
  stop("Stage edge not fully propagated after one traffic switch; "+
    "STOP with recovery journal; no automatic retry/rollback");
}
async function release(){
  const s=await readState();
  must(session().mode==="release"&&s.phase==="uploaded"&&
    GUID.test(s.newVersion||""),"Stage candidate not uploaded and reviewed");
  const candidate=await versionBindings(B31_STAGE,s.newVersion);
  assertB31CandidateBindings({before:s.stageBindings,
    after:candidate,sha:sha()});
  await trafficSwitch(s,s.newVersion);
}
async function rollback(){
  const s=await readState();
  must(session().mode==="rollback"&&s.phase==="preflight"&&
    GUID.test(s.targetVersion||"")&&
    s.targetEvidenceId===s.previousEvidence.previousEvidenceId,
    "Stage rollback target not independently authorized");
  const target=await versionBindings(B31_STAGE,s.targetVersion);
  assertB31Bindings(target,s.productionBindings);
  must(buildSha(target)===s.targetBuildSha,
    "rollback historical target build mutated");
  await trafficSwitch(s,s.targetVersion);
}
async function record(){
  const s=await readState();
  must(s.phase==="live-verified"&&
    GUID.test(s.deployedStageVersion||""),
    "unsmoked Stage version cannot be signed");
  await mainFence();
  const actual=await snapshot();
  assertB31ImmutableLive(s,actual,{allowStageVersion:s.deployedStageVersion});
  must(actual.stageBuildSha===(s.mode==="release"?sha():s.targetBuildSha),
    "post-smoke Stage version/build drift");
  must(JSON.stringify(actual.stageOrigins)===
    JSON.stringify(s.stageOrigins)&&
    JSON.stringify(actual.productionOrigins)===
    JSON.stringify(s.productionOrigins),
    "post-smoke Hyperdrive drift");
  await previewDatabase();
  const before=await latestStageEvidence();
  must(before.evidenceId===s.evidenceId,
    "Stage receipt changed before signing");
  const jobs=await github("/actions/runs/"+runId()+"/jobs?per_page=100&page=1");
  const job=jobs?.jobs?.find(x=>x.name==="stage-only"&&x.run_id===runId());
  const required=s.mode==="release"?
    "Switch ONLY approved new Stage version to 100% and verify live":
    "Rollback ONLY approved previous Stage version and verify live";
  must(jobs?.total_count===1&&job?.status==="in_progress"&&
    job.steps?.some(step=>step.name===required&&
      step.status==="completed"&&step.conclusion==="success"),
    "first-attempt exact Stage traffic/smoke step not proven");
  const payload=makeB31Receipt({
    mode:s.mode,runId:runId(),runSha:sha(),
    fromStageVersion:s.stageVersion,toStageVersion:s.deployedStageVersion,
    toBuildSha:actual.stageBuildSha,
    sourceDigest:s.sourceDigest,
    previousEvidenceId:s.evidenceId,
    targetEvidenceId:s.mode==="rollback"?s.targetEvidenceId:null,
    productionVersion:s.productionVersion,
    fromStageBuildSha:s.stageBuildSha,
    fromStageBindingsDigest:bindingFingerprint(s.stageBindings),
    stageBindingsDigest:bindingFingerprint(actual.stageBindings),
    previewCompatibilityEvidence:"stage-v3-70-readonly",
    workerIdentity:s.mode==="release"?"canonical":
      s.targetLegacyP05===true?"legacy-p05":"canonical",
  });
  const receipt=await github("/deployments",{
    method:"POST",body:{
      ref:sha(),auto_merge:false,required_contexts:[],
      environment:B31_EVIDENCE,
      description:"Protected canonical ULC Stage-only "+
        (s.mode==="release"?"release":"rollback"),
      transient_environment:false,production_environment:false,
      payload,
    }});
  must(positive(receipt?.id)&&receipt.sha===sha()&&
    receipt.environment===B31_EVIDENCE,
    "could not create exact Stage evidence receipt");
  await github("/deployments/"+receipt.id+"/statuses",{
    method:"POST",body:{
      state:"success",auto_inactive:false,
      description:B31_STATUS,environment_url:B31_STAGE_URL,
    }});
  await journal(s,"receipt-recorded");
  console.log("B31 Stage technical LIVE PASS "+JSON.stringify({
    mode:s.mode,receiptId:receipt.id,
    stageVersion:s.deployedStageVersion,
    productionVersionUnchanged:s.productionVersion,
    databaseWrites:0,productionTrafficChanges:0,
  }));
}
async function cleanup(){
  await rm(join(APP,CONFIG),{force:true});
  await rm(join(DIR,"offline-stage-js"),{recursive:true,force:true});
  await rm(join(DIR,"state.json"),{force:true});
  await rm(join(DIR,"upload.jsonl"),{force:true});
  // Journal is retained until Actions uploads the scrubbed incident artifact.
}
const actions=Object.freeze({
  preflight,build,upload,release,rollback,record,cleanup,
});
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const command=process.argv[2];
  must(Object.hasOwn(actions,command),"unknown B31 action");
  if(command!=="cleanup")session();
  await actions[command]();
}
