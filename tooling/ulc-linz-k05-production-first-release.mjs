/**
 * K05 Production-first ONE-SHOT Worker-only release.
 *
 * Not a K04 recovery or a Stage release. Fail closed on old PROD ingress,
 * unreviewed sources, CI, provider/role/Hyperdrive drift, missing backup,
 * secret HMAC, unexpected source bundles or partial/cross-target deploys.
 * Actual Cloudflare mutation is possible only from separately approved
 * protected m4-dr workflow_dispatch and after all read-only gates.
 *
 * CLI: preflight | build | upload | deploy | record | cleanup
 */
import {createHash,createHmac} from "node:crypto";
import {spawnSync} from "node:child_process";
import {mkdir,readFile,readdir,rm,writeFile} from "node:fs/promises";
import {join,resolve,relative} from "node:path";
import {fileURLToPath} from "node:url";
import {createPostgresDatabase} from "../packages/database/src/node-runtime.mjs";
import {verifyGreenMainCI} from "./ulc-linz-release-provenance.mjs";
import {verifyT41EncryptedBackupJobs,verifyT41ExactProductionUrls} from
  "./ulc-linz-t41-production-evidence.mjs";
import {assertT54ProductionHyperdriveReadback} from
  "./ulc-linz-t54-production-readiness.mjs";
import {trafficVersion,providerOrigin,parseUpload} from
  "./ulc-linz-t45-worker-only-release.mjs";
import {
  K04_PRODUCTION_URL,K04_STAGE_URL,K04_PRODUCTION_WORKER,
  K04_STAGE_WORKER,normalizeK04LiveWorkerBindings,
  renderK04CanonicalWorkerConfigs,renderK04StageCalendarRestoreConfig,
  K04_STAGE_CALENDAR_RESTORE_GO,
} from "./ulc-linz-k04-canonical-release-adapter.mjs";
import {
  K05_GO,K05_WORKFLOW,K05_SOURCE_PATHS,K05_K04_SOURCE_BASE,
  K05_REVIEWED_SOURCE_SHA,K05_APPROVED_SOURCE_BLOBS,K05_RELEASE_EVIDENCE,
  K05_K04_RECOVERY_RUN,assertK05K04RecoveryVersionAttestation,
  createK05RecoveryJournal,
  assertK05Operator,assertK05SourceScope,assertK05LiveBaseline,
  assertK05StageOriginIsolation,
  assertK05Candidate,assertK05ImmutableLive,assertK05NewBindings,
  assertK05AfterDeploy,classifyK05PostDeployCanary,
} from "./ulc-linz-k05-production-first-contract.mjs";

const ROOT=resolve(fileURLToPath(new URL("../",import.meta.url)));
const APP=join(ROOT,"apps/ulc-linz");
const REFERENCE=join(ROOT,"apps/reference");
const DIR=join(process.env.RUNNER_TEMP||"/tmp","ulc-k05-production-first");
const STATE=join(DIR,"state.json");
const JOURNAL=join(DIR,"recovery-journal.json");
const STAGE_CONFIG="wrangler.k05-prod-first-stage.OFFLINE.generated.json";
const PROD_CONFIG="wrangler.k05-prod-first-production.generated.json";
const SHA=/^[a-f0-9]{40}$/;
const HEX64=/^[a-f0-9]{64}$/;
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const EXPECTED_AUTH_HMAC=
  "0fc9e37061dccdfd34333d0378bdb20e55084d4455fcbc89d09ebba3eb5bd100";
const stop=why=>{throw Error("K05 PROD FIRST STOP: "+why);};
const must=(v,why)=>{if(!v)stop(why);};
const env=k=>{const s=process.env[k];must(typeof s==="string"&&s.length>0,"missing "+k);return s;};
const guard=()=>assertK05Operator(process.env);
function run(bin,args,{cwd=ROOT,extras={},timeout=180000}={}){
  const child=spawnSync(bin,args,{cwd,encoding:"utf8",timeout,
    maxBuffer:16*1024*1024,env:{...process.env,...extras},
    stdio:["ignore","pipe","pipe"]});
  must(!child.error&&child.status===0,
    bin+" failed ("+String(child.status)+"): "+String(child.stderr||child.error?.message||"").slice(-1800));
  return String(child.stdout||"")+"\n"+String(child.stderr||"");
}
function git(...args){return run("git",args).trim();}
async function get(url,token){
  const response=await fetch(url,{headers:{
    Authorization:"Bearer "+token,Accept:"application/vnd.github+json",
    "X-GitHub-Api-Version":"2022-11-28"},
    signal:AbortSignal.timeout(30000)});
  must(response.ok,"read-only provider HTTP "+response.status+" "+new URL(url).pathname);
  return response.json();
}
async function github(path,{method="GET",body}={}){
  const response=await fetch("https://api.github.com/repos/"+
    env("GITHUB_REPOSITORY")+path,{
      method,headers:{Authorization:"Bearer "+env("GH_TOKEN"),
        Accept:"application/vnd.github+json",
        "X-GitHub-Api-Version":"2022-11-28",
        ...(body?{"Content-Type":"application/json"}:{})},
      ...(body?{body:JSON.stringify(body)}:{}),
      signal:AbortSignal.timeout(30000)});
  must(response.ok,"GitHub request "+method+" "+path.split("?")[0]+
    " HTTP "+response.status);
  return response.json();
}
async function cf(route){
  const url="https://api.cloudflare.com/client/v4/accounts/"+
    env("CLOUDFLARE_ACCOUNT_ID")+route;
  const response=await fetch(url,{headers:{
    Authorization:"Bearer "+env("CLOUDFLARE_API_TOKEN")},
    signal:AbortSignal.timeout(30000)});
  must(response.ok,"Cloudflare GET "+route.split("?")[0]+" HTTP "+response.status);
  const x=await response.json();
  must(x?.success===true,"Cloudflare GET unsuccessful: "+route.split("?")[0]);
  return x;
}
function authSecret(){
  const s=env("ULC_LINZ_PRODUCTION_BETTER_AUTH_SECRET");
  must(s.length>=32&&s.trim()===s,"Production auth secret contract invalid");
  const h=createHmac("sha256",s)
    .update("appbasis:ulc-linz:production:better-auth-secret:v1").digest("hex");
  must(h===EXPECTED_AUTH_HMAC,
    "signed Production Better Auth secret fingerprint changed");
  return s;
}
async function sourceAndMainFence(allowGenerated=false){
  const sha=env("GITHUB_SHA"),repo=env("GITHUB_REPOSITORY");
  must(SHA.test(sha)&&git("rev-parse","HEAD")===sha,
    "checkout must be exactly approved main HEAD");
  const branch=await github("/branches/main");
  must(branch?.commit?.sha===sha,"main moved since operator GO");
  git("merge-base","--is-ancestor",K05_K04_SOURCE_BASE,sha);
  const changed=git("diff","--name-only",K05_K04_SOURCE_BASE+".."+sha)
    .split("\n").filter(Boolean);
  const approvedBlobs=K05_APPROVED_SOURCE_BLOBS;
  const currentBlobs=Object.fromEntries(K05_SOURCE_PATHS.map(path=>[
    path,git("rev-parse",sha+":"+path)]));
  assertK05SourceScope({mainSha:sha,changedPaths:changed,
    approvedBlobs,currentBlobs});
  await verifyGreenMainCI({repo,sha,token:env("GH_TOKEN")});
  const dirty=git("status","--porcelain").split("\n").filter(Boolean);
  const expected="?? apps/ulc-linz/"+PROD_CONFIG;
  must(dirty.length===0||(allowGenerated&&dirty.length===1&&dirty[0]===expected),
    "release source mutated or contains unreviewed generated files");
}
async function firstAttemptOnly(){
  const runs=await github("/actions/workflows/"+K05_WORKFLOW+
    "/runs?event=workflow_dispatch&per_page=100");
  must(Array.isArray(runs?.workflow_runs)&&
    runs.workflow_runs.length===1&&runs.workflow_runs[0].id===
      Number(env("GITHUB_RUN_ID"))&&runs.workflow_runs[0].run_attempt===1,
    "K05 one-shot Production workflow already attempted; no repeat or rerun");
  const records=await github("/deployments?environment="+
    encodeURIComponent(K05_RELEASE_EVIDENCE)+"&per_page=1");
  must(Array.isArray(records)&&records.length===0,
    "K05 production already has deployment receipt; no duplicate release");
}
async function recentBackup(){
  const data=await github("/actions/workflows/ulc-linz-k2-encrypted-backup.yml"+
    "/runs?branch=main&status=completed&per_page=20");
  must(Array.isArray(data?.workflow_runs),"K2 source backup history unavailable");
  for(const run of data.workflow_runs){
    const age=Date.now()-Date.parse(run.created_at);
    if(run?.conclusion!=="success"||!Number.isFinite(age)||
       age<0||age>48*60*60*1000)continue;
    const jobs=await github("/actions/runs/"+run.id+"/jobs?per_page=100&page=1");
    try{
      const proof=verifyT41EncryptedBackupJobs({run,jobs});
      if(proof.encryptedR2BackupVerified===true)return run.id;
    }catch{ /* Not every successful job proves a real Production R2 upload. */ }
  }
  stop("no fresh K2 encrypted EU-R2 Production-origin backup in 48h");
}
async function worker(name){
  return cf("/workers/workers/"+name);
}
async function version(name){
  return trafficVersion(await cf("/workers/scripts/"+name+"/deployments"));
}
async function bindings(name,id){
  return normalizeK04LiveWorkerBindings(
    await cf("/workers/scripts/"+name+"/versions/"+id));
}
async function canary(url){
  const response=await fetch(url+"/api/health/canonical-build",{
    headers:{"Cache-Control":"no-cache"},signal:AbortSignal.timeout(30000)});
  must(response.status===200,"canonical-build canary unavailable");
  return response.json().catch(()=>null);
}
async function protectedHttp(url,{expectNew=false}={}){
  const ask=async path=>fetch(url+path,{
    headers:{"Cache-Control":"no-cache"},signal:AbortSignal.timeout(30000)});
  must((await ask("/api/health")).status===200,"live /api/health not 200");
  for(const path of ["/api/modules/training-plans",
    "/api/modules/training-documentation",
    "/api/modules/exercise-catalog/options",
    "/api/modules/kindertraining/calendar",
    "/api/modules/kids/session"]){
    const response=await ask(path);
    must(response.status===401||response.status===403,
      "unauthenticated protected API regression "+path+" HTTP "+response.status);
  }
  const appJs=await ask("/app.js");
  must(appJs.status===200,"Production app.js missing");
  const js=await appJs.text();
  must(js.includes("T52_INDIVIDUAL_TRAINING_SETS_V1")&&
    js.includes("P05_SESSION_LAZY_BOOT"),
    "canonical Production browser source missing accepted functionality");
  // A globally propagated Worker can serve the previously accepted HTML/JS
  // briefly after the deployment API shows 100%. Never accept it as PASS,
  // but do not cause an unnecessary permanent one-shot failure either.
  return !expectNew||js.includes("interaction.kids-day-visible");
}
async function dbReadOnly(){
  const app=env("ULC_LINZ_PRODUCTION_DATABASE_URL");
  must(verifyT41ExactProductionUrls({
    applicationUrl:app,
    migrationUrl:env("ULC_LINZ_PRODUCTION_MIGRATION_DATABASE_URL"),
    securityLogUrl:env("ULC_LINZ_SECURITY_LOG_INGEST_DATABASE_URL"),
  }).exactProductionOriginVerified===true,"Production Neon origin/role URLs differ");
  const db=createPostgresDatabase(app);
  try{
    return await db.client.begin(async tx=>{
      await tx.unsafe("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY");
      const rows=await tx.unsafe([
        "SELECT current_database() AS database, current_user AS role,",
        "(SELECT count(*)::int FROM pg_catalog.pg_tables WHERE schemaname='public') AS tables,",
        "to_regclass('public.ulc_linz_exercise_option') IS NOT NULL AS options,",
        "to_regclass('public.ulc_linz_registration_calendar_rule') IS NOT NULL AS rules,",
        "to_regclass('public.ulc_linz_registration_calendar_exception') IS NOT NULL AS exceptions,",
        "has_table_privilege(current_user,'public.ulc_linz_exercise_option','INSERT') AS opt_insert,",
        "has_table_privilege(current_user,'public.ulc_linz_exercise_option','DELETE') AS opt_delete",
      ].join(" "));
      const x=rows?.[0];
      must(rows.length===1&&x.database==="neondb"&&
        x.role==="ulc_linz_application"&&x.tables===70&&
        x.options===true&&x.rules===true&&x.exceptions===true&&
        x.opt_insert===true&&x.opt_delete===true,
        "Production DB70/role/calendar/option ACL drift");
      const days=await tx.unsafe([
        "SELECT EXISTS (SELECT 1 FROM public.ulc_linz_registration_calendar_rule r",
        "JOIN public.appbasis_training_group g ON g.id=r.group_id",
        "AND g.organization_id=r.organization_id",
        "WHERE r.organization_id='ulc-linz'",
        "AND g.name='Kindertraining' AND g.is_active=TRUE",
        "AND r.weekdays_mask=2) AS tuesday",
      ].join(" "));
      must(days.length===1&&days[0].tuesday===true,
        "Production Kindertraining Tuesday schedule not authorized");
      return {tableCount:70,role:"ulc_linz_application",tuesday:true};
    });
  }finally{await db.client.end().catch(()=>{});}
}
async function assertAttestedK04PartialProductionVersion(liveVersion){
  // K04 Recovery 48952200037 performed its one Wrangler upload but the
  // workers.dev route-off incident prevented a signed Production receipt.
  // Never treat a spoofable APPBASIS_BUILD_SHA/canary alone as provenance.
  const [run,jobs,versionResponse,receipts,attempts]=await Promise.all([
    github("/actions/runs/"+K05_K04_RECOVERY_RUN),
    github("/actions/runs/"+K05_K04_RECOVERY_RUN+"/jobs?per_page=100&page=1"),
    cf("/workers/workers/"+K04_PRODUCTION_WORKER+"/versions/"+liveVersion),
    github("/deployments?environment="+
      encodeURIComponent("ulc-linz-k04-canonical-production-evidence")+"&per_page=1"),
    github("/actions/workflows/ulc-linz-k04-canonical-production-recovery.yml"+
      "/runs?event=workflow_dispatch&per_page=20"),
  ]);
  must(Array.isArray(receipts)&&receipts.length===0&&
    Array.isArray(attempts?.workflow_runs)&&
    attempts.workflow_runs.length===1&&
    attempts.workflow_runs[0].id===K05_K04_RECOVERY_RUN&&
    attempts.workflow_runs[0].run_attempt===1,
    "signed K04 Production receipt unexpectedly exists or Recovery replayed");
  return assertK05K04RecoveryVersionAttestation({
    run,jobs,versionResponse,liveVersion,
  });
}
async function liveSnapshot(){
  const [stageWorker,productionWorker,stageVersion,productionVersion,
    prodCanary]=await Promise.all([
      worker(K04_STAGE_WORKER),worker(K04_PRODUCTION_WORKER),
      version(K04_STAGE_WORKER),version(K04_PRODUCTION_WORKER),
      canary(K04_PRODUCTION_URL),
    ]);
  const [stageBindings,productionBindings]=await Promise.all([
    bindings(K04_STAGE_WORKER,stageVersion),
    bindings(K04_PRODUCTION_WORKER,productionVersion),
  ]);
  assertK05LiveBaseline({stageWorker,productionWorker,stageVersion,
    productionVersion,stageBindings,productionBindings,prodCanary});
  // Independent GitHub failed-release step timestamps PLUS exact Cloudflare
  // version creation-time are required for every frozen pre-traffic readback.
  await assertAttestedK04PartialProductionVersion(productionVersion);
  const getIds=rows=>rows.filter(x=>x.type==="hyperdrive").map(x=>x.id);
  const stageIds=getIds(stageBindings),prodIds=getIds(productionBindings);
  const [a,b,c,d]=await Promise.all([...stageIds,...prodIds].map(id=>
    cf("/hyperdrive/configs/"+id).then(providerOrigin)));
  const stageOrigins=[a,b],productionOrigins=[c,d];
  // P1: the K04/T54 preview database, roles and host are attested from
  // Cloudflare GET /hyperdrive/configs, not presumed from distinct IDs.
  // Never save an unsafe origin snapshot as the authoritative K05 baseline.
  assertK05StageOriginIsolation({stageBindings,productionBindings,
    stageOrigins,productionOrigins});
  return {stageVersion,productionVersion,stageBindings,productionBindings,
    stageOrigins,productionOrigins,prodCanary};
}
async function readState(){
  const s=JSON.parse(await readFile(STATE,"utf8"));
  must(s?.releaseSha===env("GITHUB_SHA")&&
    ["preflight","built","uploaded","deployed"].includes(s?.phase),
    "missing or stale K05 release state");
  return s;
}
async function save(s){await writeFile(STATE,JSON.stringify(s)+"\n",{mode:0o600});}
/** Retain ONLY whitelisted operational metadata in Actions logs/artifact.
 * Never persist Worker bindings, access tokens, DB URLs, auth secrets, PII
 * or complete serialized private state. This survives partial upload/deploy
 * failure because the workflow uploads it BEFORE private cleanup. */
async function journal(s,phase){
  const scrubbed=createK05RecoveryJournal({
    phase,runId:Number(env("GITHUB_RUN_ID")),sourceSha:env("GITHUB_SHA"),
    previousVersion:s.productionVersion,stageVersion:s.stageVersion,
    newVersion:s.newVersion||null,bundleDigest:s.bundleDigest||null,
    backupRunId:s.backupRunId||null,receiptId:s.receiptId||null,
    observedAt:new Date().toISOString(),
  });
  await writeFile(JOURNAL,JSON.stringify(scrubbed)+"\n",{mode:0o600});
  console.log("K05_RECOVERY_JOURNAL "+JSON.stringify(scrubbed));
}
async function assertOriginsStillBound(s) {
  const identities=[
    s.stageBindings.find(x=>x.name==="HYPERDRIVE")?.id,
    s.stageBindings.find(x=>x.name==="SECURITY_LOG_HYPERDRIVE")?.id,
    s.productionBindings.find(x=>x.name==="HYPERDRIVE")?.id,
    s.productionBindings.find(x=>x.name==="SECURITY_LOG_HYPERDRIVE")?.id,
  ];
  must(identities.every(x=>typeof x==="string"&&x.length>0)&&
    new Set(identities).size===4,
    "one of four verified Hyperdrive identities changed");
  const actual=await Promise.all(identities.map(id=>
    cf("/hyperdrive/configs/"+id).then(providerOrigin)));
  // Re-validate exact T54 Preview DB/roles/origins on every pre-upload
  // and pre-traffic fence, even if the earlier snapshot is unchanged.
  assertK05StageOriginIsolation({
    stageBindings:s.stageBindings,productionBindings:s.productionBindings,
    stageOrigins:actual.slice(0,2),productionOrigins:actual.slice(2),
  });
  must(JSON.stringify(actual.slice(0,2))===
      JSON.stringify(s.stageOrigins)&&
    JSON.stringify(actual.slice(2))===
      JSON.stringify(s.productionOrigins),
    "live Stage/Production application or audit origin changed");
  return true;
}
async function liveFence(s){
  await sourceAndMainFence(s.phase==="built"||
    s.phase==="uploaded"||s.phase==="deployed");
  await firstAttemptOnly();
  const actual=await liveSnapshot();
  assertK05ImmutableLive({before:s,after:actual});
  await assertOriginsStillBound(s);
  return actual;
}
async function preflight(){
  guard();await sourceAndMainFence();await firstAttemptOnly();
  authSecret();
  const backupRunId=await recentBackup();
  const live=await liveSnapshot();
  await Promise.all([dbReadOnly(),protectedHttp(K04_PRODUCTION_URL)]);
  const ids=[
    live.productionBindings.find(x=>x.name==="HYPERDRIVE")?.id,
    live.productionBindings.find(x=>x.name==="SECURITY_LOG_HYPERDRIVE")?.id,
  ];
  const [appConfig,auditConfig]=await Promise.all(ids.map(id=>
    cf("/hyperdrive/configs/"+id)));
  assertT54ProductionHyperdriveReadback({
    applicationResponse:appConfig,securityLogResponse:auditConfig,
    applicationUrl:env("ULC_LINZ_PRODUCTION_DATABASE_URL"),
    securityLogUrl:env("ULC_LINZ_SECURITY_LOG_INGEST_DATABASE_URL"),
    applicationId:ids[0],securityLogId:ids[1],
  });
  const copiedStage=live.stageBindings.map(x=>
    x.name==="APPBASIS_REGISTRATION_CALENDAR_V17"
      ?{...x,text:"t19-stage-protected"}:x);
  const configs=renderK04CanonicalWorkerConfigs({
    buildSha:env("GITHUB_SHA"),stageBindings:copiedStage,
    productionBindings:live.productionBindings,
  });
  const checked=renderK04StageCalendarRestoreConfig({
    configs,operatorGo:K04_STAGE_CALENDAR_RESTORE_GO});
  await mkdir(DIR,{recursive:true,mode:0o700});
  const preflightState={...live,releaseSha:env("GITHUB_SHA"),
    backupRunId,stageConfig:checked.stage,
    productionConfig:checked.production,phase:"preflight"};
  await writeFile(STATE,JSON.stringify(preflightState)+"\n",
    {flag:"wx",mode:0o600});
  await journal(preflightState,"preflight");
  console.log("K05 Production FIRST: source/CI, canonical PROD K04 baseline, "+
    "Stage isolation, fresh K2 backup, Neon70/G04, Hyperdrives, auth, "+
    "live ingress/protected browser preflight READ-ONLY PASS; 0 writes");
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
    "compiled JS bundle incomplete or ambiguous");
  return createHash("sha256").update(JSON.stringify(files)).digest("hex");
}
async function build(){
  guard();const s=await readState();
  must(s.phase==="preflight","cannot build without exact preflight");
  await liveFence(s);
  // Only runtime source and tests from the current reviewed main are built.
  // Typecheck/Vitest run without inherited Cloudflare, Neon, DB or GitHub
  // credentials even inside the separately approved protected Actions job.
  const offlineSecrets=Object.fromEntries([
    "GH_TOKEN","GITHUB_TOKEN","CLOUDFLARE_API_TOKEN",
    "CLOUDFLARE_API_WRITE_TOKEN","CLOUDFLARE_ACCOUNT_ID",
    "ULC_LINZ_PRODUCTION_DATABASE_URL",
    "ULC_LINZ_PRODUCTION_MIGRATION_DATABASE_URL",
    "ULC_LINZ_SECURITY_LOG_INGEST_DATABASE_URL",
    "ULC_LINZ_PRODUCTION_BETTER_AUTH_SECRET","NEON_API_KEY",
  ].map(name=>[name,""]));
  run("pnpm",["--filter","@appbasis/app-ulc-linz","typecheck"],
    {extras:offlineSecrets});
  run("pnpm",["--filter","@appbasis/app-ulc-linz","exec","vitest",
    "run","test/kids-training-calendar-navigation.test.ts",
    "test/p01-performance-measurement.test.ts"],{extras:offlineSecrets});
  const stageFile=join(APP,STAGE_CONFIG),prodFile=join(APP,PROD_CONFIG);
  const clean={...process.env};
  for(const key of ["GH_TOKEN","GITHUB_TOKEN","CLOUDFLARE_API_TOKEN",
    "CLOUDFLARE_API_WRITE_TOKEN","CLOUDFLARE_ACCOUNT_ID",
    "ULC_LINZ_PRODUCTION_DATABASE_URL",
    "ULC_LINZ_PRODUCTION_MIGRATION_DATABASE_URL",
    "ULC_LINZ_SECURITY_LOG_INGEST_DATABASE_URL",
    "ULC_LINZ_PRODUCTION_BETTER_AUTH_SECRET","NEON_API_KEY"])
    delete clean[key];
  try{
    await writeFile(stageFile,JSON.stringify(s.stageConfig,null,2)+"\n",
      {flag:"wx",mode:0o600});
    await writeFile(prodFile,JSON.stringify(s.productionConfig,null,2)+"\n",
      {flag:"wx",mode:0o600});
    const hashes=[];
    for(const [kind,file] of [["stage",stageFile],["production",prodFile]]){
      const out=join(DIR,"bundle-"+kind);
      await mkdir(out,{recursive:true});
      const p=spawnSync("pnpm",["exec","wrangler","deploy",
        "--cwd","../ulc-linz","--config",file.split("/").at(-1),
        "--dry-run","--outdir",out,
        "--experimental-provision=false","--experimental-auto-create=false"],{
          cwd:REFERENCE,encoding:"utf8",env:clean,
          timeout:180000,maxBuffer:16*1024*1024,
        });
      must(!p.error&&p.status===0&&
        /dry.run|dry run/i.test(String(p.stdout)+"\n"+String(p.stderr)),
        kind+" canonical Wrangler OFFLINE dry-run failed");
      hashes.push(await digest(out));
    }
    assertK05Candidate({mainSha:env("GITHUB_SHA"),
      stage:s.stageConfig,production:s.productionConfig,
      stageDigest:hashes[0],productionDigest:hashes[1]});
    await save({...s,bundleDigest:hashes[0],phase:"built"});
    await journal({...s,bundleDigest:hashes[0]},"built");
    console.log("K05 Production FIRST canonical dual JS byte parity PASS, "+
      "no Stage deploy, no provider write");
  }finally{
    await rm(stageFile,{force:true});
    const current=await readFile(STATE,"utf8").then(JSON.parse).catch(()=>null);
    if(current?.phase!=="built")await rm(prodFile,{force:true});
  }
}
async function upload(){
  guard();const s=await readState();
  must(s.phase==="built"&&HEX64.test(s.bundleDigest||""),
    "source not compiled and accepted");
  await liveFence(s);
  const file=join(APP,PROD_CONFIG);
  must(JSON.stringify(JSON.parse(await readFile(file,"utf8")))===
    JSON.stringify(s.productionConfig),"Production config changed since build");
  const secretFile=join(DIR,"auth.json"),output=join(DIR,"upload.jsonl");
  await writeFile(secretFile,JSON.stringify({
    BETTER_AUTH_SECRET:authSecret()})+"\n",{flag:"wx",mode:0o600});
  await journal(s,"upload-started");
  try{
    run("pnpm",["exec","wrangler","versions","upload",
      "--cwd","../ulc-linz","--config",PROD_CONFIG,
      "--name",K04_PRODUCTION_WORKER,"--secrets-file",secretFile,
      "--strict","--tag","ulc-linz-k05-production-first",
      "--message","K05 Production-first reviewed "+env("GITHUB_SHA"),
      "--experimental-provision=false","--experimental-auto-create=false"],{
        cwd:REFERENCE,
        extras:{CLOUDFLARE_API_TOKEN:env("CLOUDFLARE_API_WRITE_TOKEN"),
          WRANGLER_OUTPUT_FILE_PATH:output},
      });
    await journal(s,"upload-command-returned");
    const newVersion=parseUpload(await readFile(output,"utf8"));
    await journal({...s,newVersion},"upload-version-observed");
    must(UUID.test(newVersion)&&newVersion!==s.productionVersion,
      "new uploaded Production Worker version invalid");
    const current=await liveSnapshot();
    assertK05ImmutableLive({before:s,after:current});
    const newBindings=await bindings(K04_PRODUCTION_WORKER,newVersion);
    assertK05NewBindings({before:s.productionBindings,
      after:newBindings,buildSha:env("GITHUB_SHA")});
    await writeFile(join(DIR,"new-version"),newVersion,
      {flag:"wx",mode:0o600});
    await save({...s,newVersion,phase:"uploaded"});
    await journal({...s,newVersion},"uploaded");
    console.log("K05 Production new Worker version UPLOADED only, "+
      "live traffic/Stage/ingress unchanged, auth/bindings PASS");
  }finally{await rm(secretFile,{force:true});}
}
async function deploy(){
  guard();const s=await readState();
  must(s.phase==="uploaded"&&UUID.test(s.newVersion||"")&&
    HEX64.test(s.bundleDigest||""),"new reviewed Worker version absent");
  await liveFence(s);
  const newBindings=await bindings(K04_PRODUCTION_WORKER,s.newVersion);
  assertK05NewBindings({before:s.productionBindings,
    after:newBindings,buildSha:env("GITHUB_SHA")});
  await journal(s,"traffic-switch-started");
  run("pnpm",["exec","wrangler","versions","deploy",
    s.newVersion+"@100%","--name",K04_PRODUCTION_WORKER,
    "--message","K05 Production-first "+env("GITHUB_SHA"),
    "--experimental-provision=false","--experimental-auto-create=false","-y"],{
      cwd:REFERENCE,extras:{CLOUDFLARE_API_TOKEN:env("CLOUDFLARE_API_WRITE_TOKEN")},
    });
  await journal(s,"traffic-command-returned");
  let stablePasses=0;
  // A 100%-version readback can precede edge/browser-code propagation.
  // Require TWO consecutive fully verified read-only snapshots, while a
  // transient, KNOWN old K04 canary/JS is never mistaken for K05 success.
  for(let n=0;n<16;n++){
    const prod=await version(K04_PRODUCTION_WORKER);
    must(prod===s.newVersion||prod===s.productionVersion,
      "unexpected Production traffic version during rollout");
    if(prod===s.newVersion){
      const [stageVersion,stageBindings,prodBindings,
        stageWorker,prodWorker]=await Promise.all([
        version(K04_STAGE_WORKER),bindings(K04_STAGE_WORKER,s.stageVersion),
        bindings(K04_PRODUCTION_WORKER,s.newVersion),
        worker(K04_STAGE_WORKER),worker(K04_PRODUCTION_WORKER),
      ]);
      must(stageWorker?.result?.name===K04_STAGE_WORKER&&
        stageWorker.result.subdomain?.enabled===true&&
        stageWorker.result.subdomain.previews_enabled===false&&
        Array.isArray(stageWorker.result.references?.domains)&&
        stageWorker.result.references.domains.length===0&&
        prodWorker?.result?.name===K04_PRODUCTION_WORKER&&
        prodWorker.result.subdomain?.enabled===true&&
        prodWorker.result.subdomain.previews_enabled===false&&
        Array.isArray(prodWorker.result.references?.domains)&&
        prodWorker.result.references.domains.length===0,
        "production workers.dev route unexpectedly disabled");
      const snapshot={stageVersion,productionVersion:prod,
        stageBindings,productionBindings:prodBindings};
      const verifiedCanary=await canary(K04_PRODUCTION_URL);
      const visibility=classifyK05PostDeployCanary({
        canary:verifiedCanary,mainSha:env("GITHUB_SHA")});
      if(visibility==="new"){
        assertK05AfterDeploy({before:s,after:snapshot,
          version:s.newVersion,mainSha:env("GITHUB_SHA"),
          canary:verifiedCanary});
        await assertOriginsStillBound(s);
        const browserVisible=await protectedHttp(K04_PRODUCTION_URL,{expectNew:true});
        stablePasses=browserVisible?stablePasses+1:0;
        if(stablePasses>=2)break;
      }else stablePasses=0;
    }else stablePasses=0;
    await new Promise(resolve=>setTimeout(resolve,2000));
  }
  must(stablePasses===2,
    "two stable Production LIVE source/auth/route checks not proven; DO NOT rerun");
  await save({...s,phase:"deployed"});
  await journal(s,"live-verified");
  console.log("K05 PROD technical LIVE PASS: canonical canary, P05/Kids JS, "+
    "protected APIs, route ON, source and binding freeze, Stage unchanged; "+
    "operator functional acceptance remains outstanding");
}
async function record(){
  guard();const s=await readState();
  must(s.phase==="deployed"&&UUID.test(s.newVersion||""),
    "unverified K05 production cannot be signed");
  await sourceAndMainFence(true);await firstAttemptOnly();
  const [stage,prod,prodBindings,stageBindings,prodCanary]=await Promise.all([
    version(K04_STAGE_WORKER),version(K04_PRODUCTION_WORKER),
    bindings(K04_PRODUCTION_WORKER,s.newVersion),
    bindings(K04_STAGE_WORKER,s.stageVersion),
    canary(K04_PRODUCTION_URL),
  ]);
  assertK05AfterDeploy({before:s,after:{
    stageVersion:stage,productionVersion:prod,productionBindings:prodBindings,
    stageBindings},version:s.newVersion,
    mainSha:env("GITHUB_SHA"),canary:prodCanary});
  await assertOriginsStillBound(s);
  const body={
    ref:env("GITHUB_SHA"),auto_merge:false,required_contexts:[],
    environment:K05_RELEASE_EVIDENCE,
    description:"K05 Production-first Worker-only verified release",
    transient_environment:false,production_environment:true,
    payload:{
      kind:"ulc-k05-production-first-worker-live",
      mainSha:env("GITHUB_SHA"),runId:Number(env("GITHUB_RUN_ID")),
      priorProductionVersion:s.productionVersion,
      productionVersion:s.newVersion,stageVersion:s.stageVersion,
      stageUnchanged:true,sourceReviewedSha:K05_REVIEWED_SOURCE_SHA,
      sourceMode:"canonical-protected-one-worker",
      bundleDigest:s.bundleDigest,existingBackupRunId:s.backupRunId,
      databaseWrites:0,roleChanges:0,secretChanges:0,
      prodIngressWorkersDev:true,stageTrafficChanges:0,
      pending:"Production user functional acceptance; Stage mirror separate GO",
    },
  };
  const receipt=await github("/deployments",{method:"POST",body});
  must(Number.isSafeInteger(receipt?.id)&&receipt.id>0&&
    receipt.sha===env("GITHUB_SHA")&&
    receipt.environment===K05_RELEASE_EVIDENCE,
    "K05 production receipt mutation failed");
  await github("/deployments/"+receipt.id+"/statuses",{
    method:"POST",body:{state:"success",auto_inactive:false,
      description:"K05 Production-only technical LIVE PASS; awaiting Fachabnahme",
      environment_url:K04_PRODUCTION_URL},
  });
  await journal({...s,receiptId:receipt.id},"receipt-signed");
  console.log("K05 PRODUKTION WORKER VERIFIED "+JSON.stringify({
    newProductionVersion:s.newVersion,
    priorProductionVersion:s.productionVersion,
    stageUnchanged:true,bundleDigest:s.bundleDigest,
    receiptId:receipt.id,backupRunId:s.backupRunId,
    databaseWrites:0,pending:"User Production Functional Acceptance",
  }));
}
async function cleanup(){
  for(const name of [STAGE_CONFIG,PROD_CONFIG])
    await rm(join(APP,name),{force:true});
  await rm(join(DIR,"auth.json"),{force:true});
  await rm(DIR,{recursive:true,force:true});
}
const modes=Object.freeze({preflight,build,upload,deploy,record,cleanup});
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const name=process.argv[2];must(Object.hasOwn(modes,name),"unknown mode");
  if(name!=="cleanup")guard();
  await modes[name]();
}
