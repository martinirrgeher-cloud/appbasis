/**
 * T52/T54 one-shot Production cutover. NEVER import/run from PR checks.
 * Exactly one manually approved protected main workflow, stage untouched.
 * No automatic rollback: after v3 is live a legacy Worker loses individual sets.
 */
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {mkdir,readFile,writeFile,rm} from "node:fs/promises";
import {join} from "node:path";
import {createPostgresDatabase} from "../packages/database/src/node-runtime.mjs";
import {overlaySignedT30Tests} from "./ulc-linz-t30-test-fixture.mjs";
import {readLastSuccessfulRelease} from "./ulc-linz-release-provenance.mjs";
import {readLatestT54StageGuardRecoveryEvidence}
  from "./ulc-linz-t54-stage-guard-recovery-provenance.mjs";
import {readT54ProductionEvidence}
  from "./ulc-linz-t54-production-provenance.mjs";
import {writeGeneratedProductionWranglerConfig} from "./generated-production-deploy-config.mjs";
import {normalizedBindings,trafficVersion,providerOrigin} from
  "./ulc-linz-t49-production-worker-release.mjs";
import {parseUpload} from "./ulc-linz-t49-production-worker-release.mjs";
import {
  assertT54ProductionHyperdriveReadback,assertT54StageHyperdriveOrigins,
  assertT54ProductionAuthSecret,verifyT54ProductionReadiness,
} from "./ulc-linz-t54-production-readiness.mjs";
import {
  assembleT54ProductionCutoverSources,cleanupT54ProductionCutoverSources,
  classifyT54ProductionCutover,T54_PRODUCTION_NEXT,
} from "./ulc-linz-t54-production-cutover.mjs";

export const T54_RELEASE_WORKFLOW="ulc-linz-t54-production-cutover.yml";
export const T54_RELEASE_APPROVAL="RELEASE-ULC-T52-T54-PRODUCTION";
export const T54_PRODUCTION_EVIDENCE="ulc-linz-t54-production-cutover-evidence";
export const T54_PRODUCTION_STATUS="ULC T52/T54 protected Production cutover LIVE PASS";
const REPO="martinirrgeher-cloud/appbasis";
const PROD="appbasis-ulc-linz-production";
const STAGE="appbasis-ulc-linz";
const PROD_URL="https://appbasis-ulc-linz-production.martin-irrgeher.workers.dev";
const STAGE_URL="https://appbasis-ulc-linz.martin-irrgeher.workers.dev";
const SQL="apps/ulc-linz/proposals/t52/migrations/training-plans-v3/0002_appbasis_training_plan_individual_sets.sql";
const SQL_BLOB="97ce7a43b3bfce84a4a4c2f238a6ca80020a3afb";
const DIR=join(process.env.RUNNER_TEMP||"/tmp","ulc-t54-production-cutover");
const statePath=join(DIR,"state.json"),ownedPath=join(DIR,"owned.json");
const SHA=/^[a-f0-9]{40}$/,UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const DIGEST=/^[a-f0-9]{64}$/;
function stop(why){throw Error("ULC T54 PROD CUTOVER STOP: "+why);}
function must(ok,why){if(!ok)stop(why);}
function env(name){const v=process.env[name];must(typeof v==="string"&&v.length>0,"missing "+name);return v;}
export function assertT54CutoverSession(e){
  must(e?.GITHUB_EVENT_NAME==="workflow_dispatch"&&
    e?.GITHUB_REPOSITORY===REPO&&e?.GITHUB_REF==="refs/heads/main"&&
    e?.GITHUB_RUN_ATTEMPT==="1"&&SHA.test(e?.GITHUB_SHA||"")&&
    /^[1-9]\d*$/.test(e?.GITHUB_RUN_ID||"")&&
    e?.GITHUB_WORKFLOW_REF?.endsWith(
      "/"+T54_RELEASE_WORKFLOW+"@refs/heads/main")&&
    e?.CONFIRMATION===T54_RELEASE_APPROVAL,
    "only first explicit operator-approved main cutover is permitted");
  return true;
}
function guard(){return assertT54CutoverSession(process.env);}
async function github(path,{method="GET",body}={}){
  const response=await fetch("https://api.github.com/repos/"+REPO+path,{
    method,headers:{Authorization:"Bearer "+env("GH_TOKEN"),
      Accept:"application/vnd.github+json",
      "X-GitHub-Api-Version":"2022-11-28",
      ...(body?{"Content-Type":"application/json"}:{})},
    ...(body?{body:JSON.stringify(body)}:{}),
    signal:AbortSignal.timeout(30000),
  });
  must(response.ok,"GitHub "+method+" "+path.split("?")[0]+" HTTP "+response.status);
  return response.json();
}
async function cloudflare(route){
  const response=await fetch("https://api.cloudflare.com/client/v4/accounts/"+
    env("CLOUDFLARE_ACCOUNT_ID")+route,{
    headers:{Authorization:"Bearer "+env("CLOUDFLARE_API_TOKEN")},
    signal:AbortSignal.timeout(30000),
  });
  must(response.ok,"Cloudflare GET "+route.split("?")[0]+" HTTP "+response.status);
  const x=await response.json();must(x?.success===true,"Cloudflare readback unsuccessful");
  return x;
}
function command(cmd,args,cwd=process.cwd(),extra={}){
  const p=spawnSync(cmd,args,{cwd,encoding:"utf8",maxBuffer:12*1024*1024,
    env:{...process.env,...extra}});
  must(p.status===0&&p.error===undefined,
    cmd+" failed (status "+p.status+"): "+(p.stderr||p.error?.message||"").slice(-1800));
  return p.stdout;
}
export function normalizeWorkerBindingProof(response){
  return normalizedBindings(response).map(b=>({
    name:b.name,type:b.type,id:b.id||null,text:b.text??null,
  }));
}
function idsOf(bindings){
  const find=name=>{
    const a=bindings.filter(b=>b.name===name&&b.type==="hyperdrive"&&
      typeof b.id==="string"&&b.id.length>0);
    must(a.length===1,"required existing "+name+" Hyperdrive binding missing");
    return a[0].id;
  };
  const app=find("HYPERDRIVE"),audit=find("SECURITY_LOG_HYPERDRIVE");
  must(app!==audit,"app and audit Hyperdrive must differ");
  return {app,audit};
}
async function deployed(name){
  const metadata=await cloudflare("/workers/workers/"+name);
  must(metadata.result?.name===name&&
    metadata.result.subdomain?.enabled===true&&
    metadata.result.subdomain?.previews_enabled===false&&
    Array.isArray(metadata.result.references?.domains)&&
    metadata.result.references.domains.length===0,
    "Worker routes changed: "+name);
  return trafficVersion(await cloudflare("/workers/scripts/"+name+"/deployments"));
}
async function readState(){
  return JSON.parse(await readFile(statePath,"utf8"));
}
async function saveState(value){
  await writeFile(statePath,JSON.stringify(value,null,2)+"\n",{mode:0o600});
}
async function mainFence(){
  const head=await github("/branches/main");
  must(head?.commit?.sha===env("GITHUB_SHA"),"main advanced since Production GO");
}
async function backupFence(s){
  const run=await github("/actions/runs/"+s.backupRunId);
  const age=Date.now()-Date.parse(run?.created_at||"");
  must(run?.conclusion==="success"&&run?.name?.includes("K2")&&
    age>=0&&age<48*3600*1000,"original Production encrypted backup expired/changed");
}
async function fence(expectedProd){
  guard();await mainFence();
  const s=await readState();await backupFence(s);
  must((await deployed(PROD))===expectedProd,
    "Production Worker version/traffic drift: stop before any further changes");
  must((await deployed(STAGE))===s.stageVersion,
    "Stage changed during Production cutover");
  const live=await cloudflare("/workers/scripts/"+PROD+"/versions/"+expectedProd);
  must(JSON.stringify(normalizeWorkerBindingProof(live))===
    JSON.stringify(s.bindings),"Production auth, secrets, Hyperdrives or config changed");
  const [a,b]=await Promise.all([
    cloudflare("/hyperdrive/configs/"+s.ids.app),
    cloudflare("/hyperdrive/configs/"+s.ids.audit),
  ]);
  assertT54ProductionHyperdriveReadback({
    applicationResponse:a,securityLogResponse:b,
    applicationUrl:env("ULC_LINZ_PRODUCTION_DATABASE_URL"),
    securityLogUrl:env("ULC_LINZ_SECURITY_LOG_INGEST_DATABASE_URL"),
    applicationId:s.ids.app,securityLogId:s.ids.audit,
  });
  must(JSON.stringify(providerOrigin(a))===JSON.stringify(s.appOrigin)&&
    JSON.stringify(providerOrigin(b))===JSON.stringify(s.auditOrigin),
    "Production Hyperdrive changed after preflight");
  const [stageApp,stageAudit]=await Promise.all([
    cloudflare("/hyperdrive/configs/"+s.stageIds.app),
    cloudflare("/hyperdrive/configs/"+s.stageIds.audit),
  ]);
  const stageAppOrigin=providerOrigin(stageApp),
    stageAuditOrigin=providerOrigin(stageAudit);
  must(JSON.stringify(stageAppOrigin)===JSON.stringify(s.stageAppOrigin)&&
    JSON.stringify(stageAuditOrigin)===JSON.stringify(s.stageAuditOrigin),
    "Preview Neon Hyperdrive origin mutated while Worker UUID stayed unchanged");
  assertT54StageHyperdriveOrigins({
    application:stageAppOrigin,securityLog:stageAuditOrigin,
    productionApplication:providerOrigin(a),
  });
  return s;
}
async function inventory(){
  const db=createPostgresDatabase(env("ULC_LINZ_PRODUCTION_DATABASE_URL"));
  try{
    const rows=await db.client.begin(async tx=>{
      await tx.unsafe("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY");
      return tx.unsafe([
        "SELECT current_database() AS database_name,current_user AS role_name,",
        "(SELECT count(*)::int FROM pg_catalog.pg_tables WHERE schemaname='public') AS table_count,",
        "(SELECT count(*)::int FROM public.ulc_linz_exercise_option WHERE organization_id='ulc-linz') AS options_count,",
        "(SELECT count(*)::int FROM public.appbasis_training_plan_revision_item) AS plan_item_count,",
        "(SELECT count(*)::int FROM pg_catalog.pg_attribute",
        " WHERE attrelid='public.appbasis_training_plan_revision_item'::regclass",
        " AND attname='set_details' AND attnum>0 AND NOT attisdropped) AS set_details_column_count,",
        "(SELECT count(*)::int FROM pg_constraint",
        " WHERE conrelid='public.appbasis_training_plan_revision_item'::regclass",
        " AND conname='appbasis_training_plan_set_details_valid' AND convalidated",
        " AND pg_get_constraintdef(oid) LIKE '%jsonb_array_length(set_details)%') AS set_details_check_count,",
        "has_table_privilege(current_user,'public.ulc_linz_exercise_option','SELECT') AS sel,",
        "has_table_privilege(current_user,'public.ulc_linz_exercise_option','INSERT') AS ins,",
        "has_table_privilege(current_user,'public.ulc_linz_exercise_option','UPDATE') AS upd,",
        "has_table_privilege(current_user,'public.ulc_linz_exercise_option','DELETE') AS del,",
        "has_table_privilege(current_user,'public.ulc_linz_exercise_option','TRUNCATE') AS trunc,",
        "has_column_privilege(current_user,'public.appbasis_training_plan_revision_item','set_details','SELECT') AS set_read,",
        "has_column_privilege(current_user,'public.appbasis_training_plan_revision_item','set_details','INSERT') AS set_insert,",
        "has_column_privilege(current_user,'public.appbasis_training_plan_revision_item','set_details','UPDATE') AS set_update",
      ].join(" "));
    });
    must(rows.length===1,"Production role SQL inventory missing");
    return rows[0];
  }finally{await db.client.end().catch(()=>{});}
}
async function v2Inventory(){
  // Before schema expansion, column-level privilege functions cannot refer to
  // a non-existing column. Use the already live-verified read-only baseline.
  const row=await inventoryWithoutV3();
  return row;
}
async function inventoryWithoutV3(){
  const db=createPostgresDatabase(env("ULC_LINZ_PRODUCTION_DATABASE_URL"));
  try{
    const rows=await db.client.begin(async tx=>{
      await tx.unsafe("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY");
      return tx.unsafe([
        "SELECT current_database() AS database_name,current_user AS role_name,",
        "(SELECT count(*)::int FROM pg_catalog.pg_tables WHERE schemaname='public') AS table_count,",
        "(SELECT count(*)::int FROM public.ulc_linz_exercise_option",
        " WHERE organization_id='ulc-linz') AS options_count,",
        "(SELECT count(*)::int FROM public.appbasis_training_plan_revision_item) AS plan_item_count,",
        "(SELECT count(*)::int FROM pg_catalog.pg_attribute",
        " WHERE attrelid='public.appbasis_training_plan_revision_item'::regclass",
        " AND attname='set_details' AND attnum>0 AND NOT attisdropped) AS set_details_column_count,",
        "(SELECT count(*)::int FROM pg_constraint",
        " WHERE conrelid='public.appbasis_training_plan_revision_item'::regclass",
        " AND conname='appbasis_training_plan_set_details_valid') AS set_details_check_count,",
        "has_table_privilege(current_user,'public.ulc_linz_exercise_option','SELECT') AS sel,",
        "has_table_privilege(current_user,'public.ulc_linz_exercise_option','INSERT') AS ins,",
        "has_table_privilege(current_user,'public.ulc_linz_exercise_option','UPDATE') AS upd,",
        "has_table_privilege(current_user,'public.ulc_linz_exercise_option','DELETE') AS del,",
        "has_table_privilege(current_user,'public.ulc_linz_exercise_option','TRUNCATE') AS trunc,",
        "false AS set_read,false AS set_insert,false AS set_update",
      ].join(" "));
    });
    must(rows.length===1,"Production v2 inventory unavailable");
    return rows[0];
  }finally{await db.client.end().catch(()=>{});}
}
function expectState(row,phase,next){
  const result=classifyT54ProductionCutover(row,{
    workerPhase:phase,stageEvidenceValid:true,backupValid:true,
  });
  must(result.next===next,"wrong expected phase/schema/permission combination: "+result.next);
  return result;
}
async function assertNoPreviousEvidence(){
  const found=await github("/deployments?environment="+
    encodeURIComponent(T54_PRODUCTION_EVIDENCE)+"&per_page=1");
  must(Array.isArray(found)&&found.length===0,
    "T54 Production cutover already has a signed receipt; do not replay");
}
async function preflight(){
  guard();await assertNoPreviousEvidence();
  const result=await verifyT54ProductionReadiness({workflow:T54_RELEASE_WORKFLOW});
  must(result.status==="PASS_READ_ONLY_NO_RELEASE_AUTHORIZED"&&
    result.next===T54_PRODUCTION_NEXT.EXPAND_SCHEMA&&
    result.schema==="v2"&&DIGEST.test(result.digest)&&
    UUID.test(result.stageVersion)&&UUID.test(result.productionVersion)&&
    result.productionDatabaseWrites===0&&result.workerUploads===0,
    "full independent read-only Production source, K2, Stage and Cloudflare preflight failed");
  const previous=await readLastSuccessfulRelease({
    repo:REPO,sha:env("GITHUB_SHA"),token:env("GH_TOKEN"),
  });
  const stageReceipt=await readLatestT54StageGuardRecoveryEvidence({
    repo:REPO,sha:env("GITHUB_SHA"),token:env("GH_TOKEN"),
  });
  must(previous?.candidateRevision===
    "ulc-t51-compact-plan-block-parameters-20261208"&&
    previous.productionVersion===result.productionVersion&&
    stageReceipt?.stageVersion===result.stageVersion&&
    stageReceipt.productionVersion===previous.productionVersion&&
    SHA.test(stageReceipt.stageBuildSha||"")&&
    stageReceipt.stageBuildSha!==env("GITHUB_SHA"),
    "combined T51 and Stage T54 provenance mismatch");
  const version=await cloudflare("/workers/scripts/"+PROD+
    "/versions/"+result.productionVersion);
  const bindings=normalizeWorkerBindingProof(version),ids=idsOf(bindings);
  const stageWorker=await cloudflare("/workers/scripts/"+STAGE+
    "/versions/"+result.stageVersion);
  const stageIds=idsOf(normalizeWorkerBindingProof(stageWorker));
  const [app,audit,stageApp,stageAudit]=await Promise.all([
    cloudflare("/hyperdrive/configs/"+ids.app),
    cloudflare("/hyperdrive/configs/"+ids.audit),
    cloudflare("/hyperdrive/configs/"+stageIds.app),
    cloudflare("/hyperdrive/configs/"+stageIds.audit),
  ]);
  assertT54StageHyperdriveOrigins({
    application:providerOrigin(stageApp),
    securityLog:providerOrigin(stageAudit),
    productionApplication:providerOrigin(app),
  });
  await mkdir(DIR,{recursive:true,mode:0o700});
  await saveState({mainSha:env("GITHUB_SHA"),
    stageVersion:result.stageVersion,prodOriginal:result.productionVersion,
    backupRunId:result.backupRunId,digest:result.digest,ids,bindings,
    stageIds,stageAppOrigin:providerOrigin(stageApp),
    stageAuditOrigin:providerOrigin(stageAudit),
    appOrigin:providerOrigin(app),auditOrigin:providerOrigin(audit),
    planCount:result.planRevisions,optionsCount:result.catalogOptions,
    baseSha:previous.sha,baseDeploymentId:previous.deploymentId,
    stageBuildSha:stageReceipt.stageBuildSha,
    stageEvidenceId:stageReceipt.evidenceId,
    phase:"preflight"});
  console.log("T54 CUTOVER PREPARED: signed read-only baseline, no provider write");
}
async function build(){
  guard();await fence((await readState()).prodOriginal);
  const s=await readState();
  const b=await assembleT54ProductionCutoverSources({keepBuild:true});
  let saved=false;
  try{
    must(b.releaseDigest===s.digest&&
      b.requiresProductionSchemaGo===true&&
      b.requiresProductionPermissionGo===true&&
      b.requiresProductionWorkerGo===true,
      "new source differs from signed independent Stage/Production preflight");
    for(const root of [b.bridge.productionRoot,b.final.productionRoot]){
      const config=join(root,"apps/ulc-linz/wrangler.t54-production.generated.json");
      await writeGeneratedProductionWranglerConfig({
        appId:"ulc-linz",hyperdriveId:s.ids.app,
        securityLogHyperdriveId:s.ids.audit,baseURL:PROD_URL,
        entrypoint:"./worker/production-protected.ts",outputPath:config,
      });
      const cfg=JSON.parse(await readFile(config,"utf8"));
      must(cfg.name===PROD&&cfg.keep_vars===true&&
        cfg.preview_urls===false&&cfg.hyperdrive?.length===2&&
        cfg.r2_buckets===undefined,"generated production config unsafe");
      cfg.workers_dev=true;
      await writeFile(config,JSON.stringify(cfg,null,2)+"\n",{mode:0o600});
      // Exact SHA-pinned T30 mock repair modifies TEST FILES ONLY.
      await overlaySignedT30Tests(root);
      command("pnpm",["install","--frozen-lockfile"],root);
      for(const module of ["@appbasis/training-plans","@appbasis/app-ulc-linz"]){
        command("pnpm",["--filter",module,"typecheck"],root);
      }
      command("pnpm",["--filter","@appbasis/app-ulc-linz","exec","vitest","run",
        "test/production-protected.test.ts",
        "test/training-plans-ui.test.ts",
        "test/exercise-catalog-options.test.ts",
        "test/training-documentation-http-validation.test.ts"],root);
      command("pnpm",["exec","wrangler","versions","upload","--cwd","../ulc-linz",
        "--config","wrangler.t54-production.generated.json","--name",PROD,
        "--strict","--dry-run","--experimental-provision=false",
        "--experimental-auto-create=false"],join(root,"apps/reference"),{
          CLOUDFLARE_API_TOKEN:"",CLOUDFLARE_ACCOUNT_ID:"",
        });
    }
    await writeFile(ownedPath,JSON.stringify({
      bridge:b.bridge,final:b.final,
      releaseDigest:b.releaseDigest,bridgeDigest:b.bridgeDigest,
      finalDigest:b.finalDigest,candidateRevision:b.candidateRevision,
    }),{flag:"wx",mode:0o600});
    saved=true;
  }finally{if(!saved)await cleanupT54ProductionCutoverSources(b);}
  console.log("T54 independent Bridge and Final builds, tests, dry-runs PASS");
}
/**
 * Cloudflare may return 404 on the legacy scripts/version GET immediately
 * after Wrangler confirmed upload. Before ANY SQL or traffic write, check the
 * two documented *read-only* version endpoints with a bounded 404-only delay.
 *
 * The modern Worker version endpoint exposes result.bindings, while the
 * legacy script version readback uses result.resources.bindings. Both MUST
 * identify the exact uploaded UUID and match the signed deployed bindings.
 * Never repeat a version upload after an ambiguous version readback.
 */
export function normalizeT54UploadedVersionReadback(response,version){
  must(UUID.test(version),"uploaded Worker readback version must be exact UUID");
  must(response?.success===true&&response.result?.id===version,
    "uploaded Worker readback missing or version UUID differs");
  const raw=response.result.resources?.bindings??response.result.bindings;
  must(Array.isArray(raw),"uploaded Worker readback has no complete bindings");
  try{
    return normalizeWorkerBindingProof({
      success:true,result:{resources:{bindings:raw}},
    });
  }catch{
    stop("uploaded Worker readback includes invalid or duplicate bindings");
  }
}
export async function readT54UploadedVersion({
  accountId,version,token,request=fetch,
  delay=ms=>new Promise(resolve=>setTimeout(resolve,ms)),
}={}){
  must(/^[a-f0-9]{32}$/.test(accountId||"")&&UUID.test(version||"")&&
    typeof token==="string"&&token.length>0,
    "uploaded Worker readback request identity/token missing");
  const base="https://api.cloudflare.com/client/v4/accounts/"+accountId;
  const script=encodeURIComponent(PROD);
  const routes=[
    "/workers/scripts/"+script+"/versions/"+version,
    "/workers/workers/"+script+"/versions/"+version,
  ];
  for(let attempt=0;attempt<5;attempt++){
    for(const route of routes){
      let response;
      try{
        response=await request(base+route,{
          headers:{Authorization:"Bearer "+token,Accept:"application/json"},
          signal:AbortSignal.timeout(30000),
        });
      }catch{
        stop("uploaded Worker readback GET network error; no further writes");
      }
      if(response.status===404)continue;
      must(response.ok,
        "uploaded Worker readback unexpected HTTP "+response.status+
        "; no further provider writes");
      let data;
      try{data=await response.json();}catch{
        stop("uploaded Worker readback non-JSON success response");
      }
      return normalizeT54UploadedVersionReadback(data,version);
    }
    if(attempt<4)await delay(1000*2**attempt);
  }
  stop("uploaded Worker version invisible on both GET endpoints after bounded 404 retry; no further writes");
}
async function upload(){
  guard();
  let s=await fence((await readState()).prodOriginal);
  const owned=JSON.parse(await readFile(ownedPath,"utf8"));
  must(owned.releaseDigest===s.digest,"candidate digest drift before upload");
  const auth=env("ULC_LINZ_PRODUCTION_BETTER_AUTH_SECRET");
  assertT54ProductionAuthSecret(auth);
  for(const [kind,root] of [
    ["bridge",owned.bridge.productionRoot],["final",owned.final.productionRoot],
  ]){
    s=await fence(s.prodOriginal);
    const secret=join(DIR,kind+"-auth.json");
    const output=join(DIR,kind+"-upload.jsonl");
    await writeFile(secret,JSON.stringify({BETTER_AUTH_SECRET:auth})+"\n",{
      flag:"wx",mode:0o600,
    });
    try{
      command("pnpm",["exec","wrangler","versions","upload",
        "--cwd","../ulc-linz","--config",
        "wrangler.t54-production.generated.json","--name",PROD,
        "--secrets-file",secret,"--strict","--tag","ulc-linz-t54-"+kind,
        "--message","T52/T54 reviewed "+kind+" "+env("GITHUB_SHA"),
        "--experimental-provision=false","--experimental-auto-create=false"],
        join(root,"apps/reference"),{CLOUDFLARE_API_TOKEN:env("CLOUDFLARE_API_WRITE_TOKEN"),
          WRANGLER_OUTPUT_FILE_PATH:output});
      const version=parseUpload(await readFile(output,"utf8"));
      must(UUID.test(version)&&version!==s.prodOriginal,
        "new "+kind+" version invalid or same as baseline");
      // Upload has succeeded; check original traffic before and after readback.
      // Never re-upload merely because a GET is temporarily invisible.
      await fence(s.prodOriginal);
      const uploadedBindings=await readT54UploadedVersion({
        accountId:env("CLOUDFLARE_ACCOUNT_ID"),version,
        token:env("CLOUDFLARE_API_TOKEN"),
      });
      must(JSON.stringify(uploadedBindings)===JSON.stringify(s.bindings),
        "uploaded Worker modified bindings");
      await fence(s.prodOriginal);
      s[kind+"Version"]=version;
      await saveState(s);
      await fence(s.prodOriginal);
    }finally{await rm(secret,{force:true});}
  }
  must(s.bridgeVersion!==s.finalVersion,"Bridge and Final version identities identical");
  console.log("T54 both Worker versions uploaded, ZERO traffic changes");
}
function ownerSql(args){
  const owner=env("ULC_LINZ_PRODUCTION_MIGRATION_DATABASE_URL");
  const e={...process.env,PGCONNECT_TIMEOUT:"10",
    PGOPTIONS:"-c statement_timeout=60000 -c lock_timeout=5000 -c search_path=public,pg_catalog"};
  for(const n of ["PGHOST","PGHOSTADDR","PGPORT","PGUSER","PGDATABASE",
    "PGSERVICE","PGSERVICEFILE","PGPASSWORD","PGPASSFILE"])delete e[n];
  const check=spawnSync("psql",["-X","-v","ON_ERROR_STOP=1",
    "--dbname",owner,"-Atc","SELECT current_database()||':'||current_user"],{
    encoding:"utf8",env:e,timeout:30000,
  });
  must(check.status===0&&check.stdout.trim()==="neondb:neondb_owner",
    "migration connection isn't exact neondb owner");
  const done=spawnSync("psql",["-X","-v","ON_ERROR_STOP=1",
    "--dbname",owner,...args],{encoding:"utf8",env:e,timeout:120000});
  must(done.status===0,"protected transaction failed: "+(done.stderr||"").slice(-1800));
}
async function schema(){
  guard();
  const s=await fence((await readState()).prodOriginal);
  must(UUID.test(s.bridgeVersion)&&UUID.test(s.finalVersion),
    "both full Worker versions must be pre-uploaded before first DB write");
  expectState(await v2Inventory(),"legacy",T54_PRODUCTION_NEXT.EXPAND_SCHEMA);
  must(command("git",["hash-object",SQL]).trim()===SQL_BLOB,
    "reviewed T52 v3 proposal SQL changed");
  ownerSql(["-1","--file",SQL]);
  // Fail closed on partial schema/privilege state. Legacy v2 Worker remains live.
  expectState(await inventory(),"legacy",T54_PRODUCTION_NEXT.DEPLOY_BRIDGE);
  console.log("T52 schema-v3 expand committed; no Worker traffic changed");
}
async function probe(){
  const h=await fetch(PROD_URL+"/api/health",{signal:AbortSignal.timeout(30000)});
  must(h.status===200,"Production health HTTP "+h.status);
  for(const endpoint of ["/api/modules/exercise-catalog/options",
    "/api/modules/training-plans","/api/modules/training-documentation"]){
    const r=await fetch(PROD_URL+endpoint,{signal:AbortSignal.timeout(30000)});
    must(r.status===401||r.status===403,
      "Production anonymous route is not protected / startup HTTP 500: "+endpoint+" "+r.status);
  }
  const p=await fetch(PROD_URL+"/datenschutz",{signal:AbortSignal.timeout(30000)});
  must(p.status===200&&(await p.text()).includes("Personen ohne eigenen App-Zugang"),
    "Production public privacy page changed");
}
async function deployVersion(version,root,kind){
  must(UUID.test(version),"candidate version invalid");
  command("pnpm",["exec","wrangler","versions","deploy",version+"@100%",
    "--name",PROD,"--message","T52/T54 "+kind+" "+env("GITHUB_SHA"),
    "--experimental-provision=false","--experimental-auto-create=false","-y"],
    join(root,"apps/reference"),{
      CLOUDFLARE_API_TOKEN:env("CLOUDFLARE_API_WRITE_TOKEN"),
    });
  let okay=false;
  for(let n=0;n<16;n++){
    if(await deployed(PROD)===version){okay=true;break;}
    await new Promise(resolve=>setTimeout(resolve,2000));
  }
  must(okay,"Production new 100% Worker version not verified; no rerun");
  await probe();
}
async function bridge(){
  guard();
  const s=await fence((await readState()).prodOriginal);
  expectState(await inventory(),"legacy",T54_PRODUCTION_NEXT.DEPLOY_BRIDGE);
  const owned=JSON.parse(await readFile(ownedPath,"utf8"));
  await deployVersion(s.bridgeVersion,owned.bridge.productionRoot,"bridge");
  await fence(s.bridgeVersion);
  expectState(await inventory(),"bridge",T54_PRODUCTION_NEXT.GRANT_DELETE);
  console.log("T54 compatible Bridge LIVE @100 before GRANT; API protected");
}
async function grant(){
  guard();
  const s=await fence((await readState()).bridgeVersion);
  expectState(await inventory(),"bridge",T54_PRODUCTION_NEXT.GRANT_DELETE);
  await probe();
  ownerSql(["-1","-c","GRANT DELETE ON TABLE public.ulc_linz_exercise_option TO ulc_linz_application;"]);
  // Bridge deliberately works with both privilege states; no legacy guard.
  expectState(await inventory(),"bridge",T54_PRODUCTION_NEXT.DEPLOY_FINAL);
  await fence(s.bridgeVersion);
  await probe();
  console.log("T54 narrowly scoped DELETE granted, TRUNCATE forbidden; Bridge healthy");
}
async function final(){
  guard();
  const s=await fence((await readState()).bridgeVersion);
  expectState(await inventory(),"bridge",T54_PRODUCTION_NEXT.DEPLOY_FINAL);
  const owned=JSON.parse(await readFile(ownedPath,"utf8"));
  await deployVersion(s.finalVersion,owned.final.productionRoot,"final");
  await fence(s.finalVersion);
  expectState(await inventory(),"final",T54_PRODUCTION_NEXT.DONE);
  const productionJs=await fetch(PROD_URL+"/app.js",{
    headers:{"Cache-Control":"no-cache"},
    signal:AbortSignal.timeout(30000),
  });
  const js=productionJs.status===200?await productionJs.text():"";
  must(js.includes("X-ULC-Training-Plan-Contract")&&
    js.includes("T52_INDIVIDUAL_TRAINING_SETS_V1"),
    "Final Production browser bundle lacks the v3 client-version guard; STOP");
  const stageHtml=await fetch(STAGE_URL+"/app.js",{signal:AbortSignal.timeout(30000)});
  must(stageHtml.status===200&&
    (await stageHtml.text()).includes('label.textContent = "TESTVERSION"'),
    "Stage unchanged-version UI marker missing");
  console.log("T52/T54 Final Worker LIVE @100, v3 schema, DELETE/no TRUNCATE, protected APIs PASS");
}
async function record(){
  guard();const s=await fence((await readState()).finalVersion);
  expectState(await inventory(),"final",T54_PRODUCTION_NEXT.DONE);
  await probe();await assertNoPreviousEvidence();
  const owned=JSON.parse(await readFile(ownedPath,"utf8"));
  must(owned.releaseDigest===s.digest,
    "final candidate source digest mismatch");
  const payload={
    schemaTables:70,trainingPlansSchemaVersion:3,runSha:env("GITHUB_SHA"),
    runId:Number(env("GITHUB_RUN_ID")),stageVersion:s.stageVersion,
    stageBuildSha:s.stageBuildSha,
    baseSha:s.baseSha,baseDeploymentId:s.baseDeploymentId,
    stageEvidenceId:s.stageEvidenceId,
    previousProductionVersion:s.prodOriginal,productionVersion:s.finalVersion,
    bridgeVersion:s.bridgeVersion,backupRunId:s.backupRunId,
    candidateRevision:owned.candidateRevision,
    candidateDigest:owned.finalDigest,releaseDigest:s.digest,
    optionDeleteAllowed:true,optionTruncateAllowed:false,
    stageUnchanged:true,
  };
  must(DIGEST.test(payload.candidateDigest)&&
    DIGEST.test(payload.releaseDigest),"unsigned final candidate");
  const saved=await github("/deployments",{method:"POST",body:{
    ref:env("GITHUB_SHA"),auto_merge:false,required_contexts:[],
    environment:T54_PRODUCTION_EVIDENCE,
    description:"T52/T54 signed Production two-phase release",
    transient_environment:false,production_environment:false,payload,
  }});
  must(Number.isSafeInteger(saved?.id)&&saved.sha===env("GITHUB_SHA")&&
    saved.environment===T54_PRODUCTION_EVIDENCE,"Production receipt creation failed");
  await github("/deployments/"+saved.id+"/statuses",{method:"POST",body:{
    state:"success",auto_inactive:false,description:T54_PRODUCTION_STATUS,
    environment_url:PROD_URL,
  }});
  const signed=await readT54ProductionEvidence({
    repo:REPO,sha:env("GITHUB_SHA"),token:env("GH_TOKEN"),
    allowCurrentRunId:Number(env("GITHUB_RUN_ID")),
  });
  must(signed?.deploymentId===saved.id&&
    signed.productionVersion===s.finalVersion&&
    signed.stageVersion===s.stageVersion,
    "signed Production evidence readback failed");
  const effective=await readLastSuccessfulRelease({
    repo:REPO,sha:env("GITHUB_SHA"),token:env("GH_TOKEN"),
    allowCurrentRunId:Number(env("GITHUB_RUN_ID")),
  });
  must(effective.source==="t54-production-deployment"&&
    effective.deploymentId===saved.id&&
    effective.stageBuildSha===s.stageBuildSha,
    "durable combined + Production-only release ledger did not advance");
  console.log("T54 PRODUCTION CUTOVER PASS "+JSON.stringify({
    status:"PASS_PRODUCTION_T52_T54",runId:payload.runId,
    stageVersion:payload.stageVersion,productionVersion:payload.productionVersion,
    stageUnchanged:true,schema:"v3",optionDelete:true,optionTruncate:false,
    evidenceId:saved.id,
  }));
}
async function cleanup(){
  const str=await readFile(ownedPath,"utf8").catch(()=>null);
  if(str){
    const owned=JSON.parse(str);
    await cleanupT54ProductionCutoverSources({
      bridge:owned.bridge,final:owned.final,
    });
  }
  for(const kind of ["bridge","final"])
    await rm(join(DIR,kind+"-auth.json"),{force:true});
}
const modes=new Map([
  ["preflight",preflight],["build",build],["upload",upload],
  ["schema",schema],["bridge",bridge],["grant",grant],
  ["final",final],["record",record],["cleanup",cleanup],
]);
if(process.argv[1]&&import.meta.url===new URL("file://"+process.argv[1]).href){
  const mode=process.argv[2];
  must(modes.has(mode),"unknown/missing protected cutover phase");
  if(mode!=="cleanup")guard();
  await modes.get(mode)();
}