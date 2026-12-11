/**
 * K04b Stage: canonical ULC Worker-ONLY release, strictly manual and isolated.
 * The application code is built DIRECTLY from the reviewed checkout. No
 * historical P/T overlay assembler is ever executed. No SQL or migrations.
 *
 * The module performs zero provider I/O on import. The protected manual
 * workflow may invoke preflight, build, deploy, record, cleanup IN ORDER,
 * after a separate operator Stage GO; opening a PR cannot call these phases.
 */
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {mkdir,readFile,readdir,rm,writeFile} from "node:fs/promises";
import {join,relative,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {createPostgresDatabase} from "../packages/database/src/node-runtime.mjs";
import {validateUlcLinzD4PreviewDatabaseUrls,
  resolveUlcLinzD4PreviewHyperdrives}
  from "./ulc-linz-d4-preview-hyperdrive.mjs";
import {trafficVersion,providerOrigin}
  from "./ulc-linz-t45-worker-only-release.mjs";
import {assertT54StageHyperdriveOrigins}
  from "./ulc-linz-t54-production-readiness.mjs";
import {readT54ProductionEvidence}
  from "./ulc-linz-t54-production-provenance.mjs";
import {readLatestStageUpdateEvidence}
  from "./ulc-linz-stage-worker-update.mjs";
import {verifyGreenMainCI}
  from "./ulc-linz-release-provenance.mjs";
import {
  assertK04OperatorSession,assertK04SignedLiveBaseline,
  assertK04StageRecoveryOperatorSession,assertK04FailedStageReleaseHistory,
  assertK04FailedStageLiveBindings,K04_STAGE_RECOVERY_GO,
  K04_FAILED_STAGE_RUN_ID,K04_FAILED_STAGE_MAIN_SHA,
  assertK04V3Database,assertK04V3SetDetailsConstraint,
  renderK04CanonicalWorkerConfigs,
  normalizeK04LiveWorkerBindings,buildK04SignedLiveSnapshot,
  K04_STAGE_WORKER,K04_PRODUCTION_WORKER,
  K04_STAGE_URL,K04_PRODUCTION_URL,
} from "./ulc-linz-k04-canonical-release-adapter.mjs";

export const K04_STAGE_EVIDENCE="ulc-linz-k04-canonical-stage-evidence";
export const K04_STAGE_SUCCESS="ULC K04 canonical Stage worker-only LIVE PASS; Production unchanged";
const REPO="martinirrgeher-cloud/appbasis";
const ROOT=resolve(fileURLToPath(new URL("../",import.meta.url)));
const APP=join(ROOT,"apps/ulc-linz");
const REFERENCE=join(ROOT,"apps/reference");
const DIR=join(process.env.RUNNER_TEMP||"/tmp","ulc-k04-canonical-stage");
const STATE=join(DIR,"state.json");
const SHA=/^[a-f0-9]{40}$/;
const HEX64=/^[a-f0-9]{64}$/;
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

function stop(message){throw Error("ULC K04 STAGE RELEASE STOP: "+message);}
function must(ok,reason){if(!ok)stop(reason);}
function env(name){
  const value=process.env[name];
  must(typeof value==="string"&&value.length>0,"missing protected "+name);
  return value;
}
function isRecovery(){return process.env.CANONICAL_RELEASE_GO===K04_STAGE_RECOVERY_GO;}
function guard(){
  if(isRecovery())assertK04StageRecoveryOperatorSession(process.env);
  else assertK04OperatorSession(process.env,"stage");
}
function command(cmd,args,{cwd=ROOT,extras={},timeout=180000}={}){
  const p=spawnSync(cmd,args,{cwd,encoding:"utf8",timeout,maxBuffer:12*1024*1024,
    env:{...process.env,...extras},stdio:["ignore","pipe","pipe"]});
  must(p.status===0&&!p.error,cmd+" offline/Worker command failed ("+
    String(p.status)+"): "+String(p.stderr||p.error?.message||"").slice(-1600));
  return p.stdout.trim();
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
  must(response.ok,"GitHub "+method+" "+path.split("?")[0]+
    " HTTP "+response.status);
  return response.json();
}
async function cloudflare(route){
  const response=await fetch("https://api.cloudflare.com/client/v4/accounts/"+
    env("CLOUDFLARE_ACCOUNT_ID")+route,{
    headers:{Authorization:"Bearer "+env("CLOUDFLARE_API_TOKEN")},
    signal:AbortSignal.timeout(30000)});
  must(response.ok,"Cloudflare GET "+route.split("?")[0]+
    " HTTP "+response.status);
  const x=await response.json();
  must(x?.success===true,"Cloudflare unsuccessful GET "+route.split("?")[0]);
  return x;
}
async function deployed(name){
  const worker=await cloudflare("/workers/workers/"+name);
  must(worker.result?.name===name&&
    worker.result.subdomain?.enabled===true&&
    worker.result.subdomain.previews_enabled===false&&
    Array.isArray(worker.result.references?.domains)&&
    worker.result.references.domains.length===0,
    "worker ingress/route drift: "+name);
  return trafficVersion(await cloudflare("/workers/scripts/"+name+"/deployments"));
}
async function bindings(name,version){
  return normalizeK04LiveWorkerBindings(await cloudflare(
    "/workers/scripts/"+name+"/versions/"+version));
}
/**
 * Compare the exact read-only, secret-free Cloudflare origin identities.
 * Hyperdrive IDs alone are not sufficient: the provider can retarget an
 * existing ID between preflight and Stage deploy without changing Worker
 * version or bindings. Re-read all three origins at each mutation fence.
 */
export function assertK04UnchangedHyperdriveOrigins(expected,actual){
  const names=["stageApplication","stageSecurityLog","productionApplication"];
  const fields=["id","name","scheme","host","port","database","user","cachingDisabled"];
  must(expected&&actual&&typeof expected==="object"&&typeof actual==="object",
    "signed preflight Hyperdrive origin snapshot absent");
  must(Object.keys(expected).sort().join(",")===names.slice().sort().join(",")&&
    Object.keys(actual).sort().join(",")===names.slice().sort().join(","),
    "Hyperdrive origin snapshot incomplete/extra field");
  for(const name of names){
    const original=expected[name],current=actual[name];
    must(original&&current&&typeof original==="object"&&
      typeof current==="object"&&!Array.isArray(original)&&
      !Array.isArray(current),"Hyperdrive origin missing "+name);
    for(const key of fields){
      const value=original[key];
      must(value!==undefined&&value!==null&&
        value===current[key]&&
        (key==="port"?Number.isInteger(value)&&value>0:
         key==="cachingDisabled"?typeof value==="boolean":
         typeof value==="string"&&value.length>0),
        "Hyperdrive origin changed: "+name+" "+key);
    }
    must(Object.keys(original).sort().join(",")===fields.slice().sort().join(",")&&
      Object.keys(current).sort().join(",")===fields.slice().sort().join(","),
      "unreviewed Hyperdrive origin metadata");
  }
  assertT54StageHyperdriveOrigins({
    application:actual.stageApplication,
    securityLog:actual.stageSecurityLog,
    productionApplication:actual.productionApplication,
  });
  return true;
}
async function liveHyperdriveOrigins(s){
  const stageIds=s.stageConfig?.hyperdrive;
  const productionIds=s.productionConfig?.hyperdrive;
  must(stageIds?.length===2&&productionIds?.length===2,
    "signed Stage and Production Hyperdrive identities not present");
  const [app,audit,production]=await Promise.all([
    cloudflare("/hyperdrive/configs/"+stageIds[0].id),
    cloudflare("/hyperdrive/configs/"+stageIds[1].id),
    cloudflare("/hyperdrive/configs/"+productionIds[0].id),
  ]);
  return Object.freeze({
    stageApplication:providerOrigin(app),
    stageSecurityLog:providerOrigin(audit),
    productionApplication:providerOrigin(production),
  });
}
async function originFence(s){
  must(s?.originSnapshot,"no stored read-only Hyperdrive snapshot");
  const current=await liveHyperdriveOrigins(s);
  assertK04UnchangedHyperdriveOrigins(s.originSnapshot,current);
  return true;
}
async function mainFence(){
  const head=await github("/branches/main");
  must(head?.commit?.sha===env("GITHUB_SHA")&&SHA.test(head.commit.sha),
    "main changed after operator GO");
  await verifyGreenMainCI({repo:REPO,sha:env("GITHUB_SHA"),
    token:env("GH_TOKEN")});
  // The only permitted non-Git file after a successful offline build is
  // OUR own generated Stage Wrangler config. Its bytes are independently
  // matched to the reviewed state before the only permitted Stage deploy.
  const porcelain=git("status","--porcelain").split("\n").filter(Boolean);
  must(git("rev-parse","HEAD")===env("GITHUB_SHA")&&
    (porcelain.length===0||
      (porcelain.length===1&&porcelain[0]===
        "?? apps/ulc-linz/wrangler.k04-stage.generated.json")),
    "local checkout or source tree differs from approved main");
}
async function state(){
  const s=JSON.parse(await readFile(STATE,"utf8"));
  must(s?.sha===env("GITHUB_SHA")&&UUID.test(s.stageVersion||"")&&
    UUID.test(s.productionVersion||""),
    "stale/partial state or operator source mismatch");
  return s;
}
async function saveState(s){
  const data=JSON.stringify(s)+"\n";
  await writeFile(STATE,data,{mode:0o600});
}
async function latestStageEvidenceCount(){
  const items=await github("/deployments?environment="+
    encodeURIComponent(K04_STAGE_EVIDENCE)+"&per_page=1");
  must(Array.isArray(items),"K04 Stage evidence not readable");
  must(items.length===0,"canonical Stage already released; STOP before replay");
}
async function readOnlyV3Database(appUrl){
  const db=createPostgresDatabase(appUrl);
  try{
    const rows=await db.client.begin(async tx=>{
      await tx.unsafe("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY");
      return tx.unsafe([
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
        "has_table_privilege(current_user,'public.ulc_linz_exercise_option','TRUNCATE') AS \"optionTruncate\""
      ].join(" "));
    });
    must(rows.length===1,"Stage v3 row absent or duplicated");
    const validated=assertK04V3SetDetailsConstraint({
      validated:rows[0].setDetailsConstraintValidated,
      definition:rows[0].setDetailsConstraintDefinition,
    });
    const checked={...rows[0],setDetailsCheck:validated};
    assertK04V3Database("stage",checked);
    return checked;
  }finally{await db.client.end().catch(()=>{});}
}
async function productionV3Browser(){
  const r=await fetch(K04_PRODUCTION_URL+"/app.js",{
    headers:{"Cache-Control":"no-cache"},signal:AbortSignal.timeout(30000)});
  must(r.status===200,"Production browser bundle not available");
  const js=await r.text();
  must(js.includes("X-ULC-Training-Plan-Contract")&&
    js.includes("T52_INDIVIDUAL_TRAINING_SETS_V1"),
    "current Production does not serve protected T52-v3 browser");
  return true;
}
async function protectedHttp(origin){
  const health=await fetch(origin+"/api/health",{
    signal:AbortSignal.timeout(30000)});
  must(health.status===200,"health endpoint not 200");
  for(const path of ["/api/modules/exercise-catalog/options",
    "/api/modules/training-plans",
    "/api/modules/training-documentation"]){
    const res=await fetch(origin+path,{
      signal:AbortSignal.timeout(30000)});
    must(res.status===401||res.status===403,
      "unauthenticated route drift / startup failure "+path+" HTTP "+res.status);
  }
}
/**
 * The original first K04 Stage worker has already been uploaded. A normal
 * signed-P05 preflight must therefore NEVER be replayed. Recovery demands
 * exact immutable failed-run history plus the same old P05 bindings and
 * the *currently* failing Build-SHA, before any provider mutation.
 */
async function verifyFailedStageRunHistory(){
  const run=await github("/actions/runs/"+K04_FAILED_STAGE_RUN_ID);
  const response=await github("/actions/runs/"+K04_FAILED_STAGE_RUN_ID+
    "/jobs?per_page=100");
  must(response.total_count===1&&Array.isArray(response.jobs),
    "original failed Stage job list is not complete");
  assertK04FailedStageReleaseHistory({run,jobs:response.jobs});
}
async function knownBrokenStageHttp(){
  const [health,failed]=await Promise.all([
    fetch(K04_STAGE_URL+"/api/health",{signal:AbortSignal.timeout(30000)}),
    fetch(K04_STAGE_URL+"/api/modules/exercise-catalog/options",{
      signal:AbortSignal.timeout(30000)}),
  ]);
  must(health.status===200&&failed.status===500,
    "Stage no longer matches original K04 incomplete-live failure");
  const content=await failed.json().catch(()=>null);
  must(content?.error?.code==="INTERNAL_ERROR"&&
    content.error.message==="The generated application request failed.",
    "Stage failure identity does not match signed K04 recovery scope");
}

async function signedBaseline(){
  const [prodEvidence,stageEvidence]=await Promise.all([
    readT54ProductionEvidence({repo:REPO,sha:env("GITHUB_SHA"),token:env("GH_TOKEN")}),
    readLatestStageUpdateEvidence(),
  ]);
  const [stageVersion,productionVersion,v3Marker]=await Promise.all([
    deployed(K04_STAGE_WORKER),deployed(K04_PRODUCTION_WORKER),
    productionV3Browser(),
  ]);
  const [stageBindings,productionBindings]=await Promise.all([
    bindings(K04_STAGE_WORKER,stageVersion),
    bindings(K04_PRODUCTION_WORKER,productionVersion),
  ]);
  if(isRecovery()){
    await verifyFailedStageRunHistory();
    must(stageVersion!==stageEvidence.stageVersion,
      "old signed P05 Stage still deployed: Recovery not permitted");
    const originalBindings=await bindings(K04_STAGE_WORKER,stageEvidence.stageVersion);
    // Verify the exact P05 immutable baseline against the CURRENT signed
    // Production release, not against the known failed Stage version.
    buildK04SignedLiveSnapshot({
      stageVersion:stageEvidence.stageVersion,productionVersion,
      stageBindings:originalBindings,stageEvidence,
      productionEvidence:prodEvidence,v3BrowserContractVerified:v3Marker,
    });
    assertK04FailedStageLiveBindings({
      originalVersion:stageEvidence.stageVersion,
      currentVersion:stageVersion,originalBindings,
      currentBindings:stageBindings,
    });
  }
  const stageBuild=isRecovery()?K04_FAILED_STAGE_MAIN_SHA:
    buildK04SignedLiveSnapshot({
      stageVersion,productionVersion,stageBindings,stageEvidence,
      productionEvidence:prodEvidence,v3BrowserContractVerified:v3Marker,
    }).stageBuildSha;
  const configs=renderK04CanonicalWorkerConfigs({
    buildSha:env("GITHUB_SHA"),stageBindings,productionBindings});
  return {stageVersion,productionVersion,stageBuild,stageBindings,
    productionBindings,stageEvidenceId:stageEvidence.evidenceId,
    productionEvidenceId:prodEvidence.deploymentId,
    ...(isRecovery()?{recoveredFailedRunId:K04_FAILED_STAGE_RUN_ID,
      signedP05StageVersion:stageEvidence.stageVersion}:{}),
    stageConfig:configs.stage,productionConfig:configs.production};
}
async function preflight(){
  guard();await mainFence();await latestStageEvidenceCount();
  const baseline=await signedBaseline();
  const appUrl=env("APPBASIS_DATABASE_URL");
  const securityUrl=env("APPBASIS_SECURITY_LOG_DATABASE_URL");
  const urls=validateUlcLinzD4PreviewDatabaseUrls(appUrl,securityUrl);
  must(urls.application.database==="appbasis_ulc_linz_preview"&&
    urls.application.user==="appbasis_ulc_linz_preview_application"&&
    urls.securityLog.user==="appbasis_ulc_linz_preview_security_log",
    "Stage database credentials not isolated/approved");
  const stIds=baseline.stageConfig.hyperdrive;
  const expected=await resolveUlcLinzD4PreviewHyperdrives({
    accountId:env("CLOUDFLARE_ACCOUNT_ID"),
    apiToken:env("CLOUDFLARE_API_TOKEN"),
    applicationDatabaseUrl:appUrl,
    securityLogDatabaseUrl:securityUrl,
  });
  must(expected.application.id===stIds[0].id&&
    expected.securityLog.id===stIds[1].id,
    "Stage Hyperdrives differ from bound verified Neon origins");
  const originSnapshot=await liveHyperdriveOrigins(baseline);
  assertK04UnchangedHyperdriveOrigins(originSnapshot,originSnapshot);
  await readOnlyV3Database(appUrl);
  await Promise.all([
    isRecovery()?knownBrokenStageHttp():protectedHttp(K04_STAGE_URL),
    protectedHttp(K04_PRODUCTION_URL),
  ]);
  await mainFence();
  must(await deployed(K04_STAGE_WORKER)===baseline.stageVersion&&
    await deployed(K04_PRODUCTION_WORKER)===baseline.productionVersion,
    "Worker version drift during read-only preflight");
  await mkdir(DIR,{recursive:true,mode:0o700});
  await writeFile(STATE,JSON.stringify({...baseline,originSnapshot,
    sha:env("GITHUB_SHA"),phase:"preflight"})+"\n",
    {flag:"wx",mode:0o600});
  console.log("K04 STAGE preflight PASS: signed P05/T54, v3/DB70, bindings, origins and protected HTTP READ ONLY");
}
async function fence(){
  await mainFence();
  const s=await state();
  must(await deployed(K04_STAGE_WORKER)===s.stageVersion&&
    await deployed(K04_PRODUCTION_WORKER)===s.productionVersion,
    "live Worker traffic changed since Stage approval");
  const [st,prod]=await Promise.all([
    bindings(K04_STAGE_WORKER,s.stageVersion),
    bindings(K04_PRODUCTION_WORKER,s.productionVersion),
  ]);
  must(JSON.stringify(st)===JSON.stringify(s.stageBindings)&&
    JSON.stringify(prod)===JSON.stringify(s.productionBindings),
    "live Worker bindings differ from signed read-only baseline");
  // Check real DB origins, not merely Hyperdrive IDs copied in Worker bindings.
  await originFence(s);
  if(isRecovery()){
    must(s.recoveredFailedRunId===K04_FAILED_STAGE_RUN_ID&&
      s.stageBuild===K04_FAILED_STAGE_MAIN_SHA&&
      UUID.test(s.signedP05StageVersion||"")&&
      s.signedP05StageVersion!==s.stageVersion,
      "unsigned, stale or wrong failed Stage recovery state");
    await knownBrokenStageHttp();
  }
  await productionV3Browser();
  return s;
}
function sourceDigest(){
  const entries=[
    "apps/ulc-linz","modules/training-plans","packages",
    "tooling/ulc-linz-k04-canonical-release-adapter.mjs",
    "tooling/ulc-linz-k04-canonical-stage-release.mjs",
    "tooling/ulc-linz-t19-stage-config.mjs",
    "tooling/generated-production-deploy-config.mjs",
  ];
  const hash=createHash("sha256");
  for(const item of entries){
    const id=git("rev-parse","HEAD:"+item);
    must(SHA.test(id),"canonical source SHA/blob unavailable: "+item);
    hash.update(item).update("\x00").update(id).update("\x00");
  }
  return hash.digest("hex");
}
/** The bundle digest binds filename, length AND bytes, not just a set of hashes. */
export async function inspectK04WorkerBundles(dir){
  const found=[];
  async function visit(root){
    for(const entry of await readdir(root,{withFileTypes:true})){
      must(!entry.isSymbolicLink(),"Wrangler artifact includes symlink");
      const file=join(root,entry.name);
      if(entry.isDirectory())await visit(file);
      else if(entry.isFile()&&/\.(?:m?js)$/.test(entry.name)){
        const buf=await readFile(file);
        must(buf.length>1000,"empty/incomplete Worker bundle");
        const name=relative(dir,file).split("\\").join("/");
        must(name.length>0&&!name.startsWith("../"),
          "unexpected compiled Worker artifact path");
        found.push(Object.freeze({path:name,bytes:buf.length,
          sha256:createHash("sha256").update(buf).digest("hex")}));
      }
    }
  }
  await visit(dir);
  found.sort((a,b)=>a.path.localeCompare(b.path,"en"));
  must(found.length>0&&new Set(found.map(x=>x.path)).size===found.length,
    "no compiled Worker JS or ambiguous artifact paths");
  return Object.freeze(found);
}
async function build(){
  guard();const s=await fence();
  must(s.phase==="preflight","wrong Stage build phase");
  const file=join(APP,"wrangler.k04-stage.generated.json");
  const prodFile=join(APP,"wrangler.k04-production.generated.json");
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
    const artifacts=[];
    for(const [name,config] of [["stage",file],["production",prodFile]]){
      const out=join(DIR,"bundle-"+name);
      await mkdir(out,{recursive:true});
      const p=spawnSync("pnpm",["exec","wrangler","deploy",
        "--cwd","../ulc-linz","--config",config.split("/").at(-1),
        "--dry-run","--outdir",out,
        "--experimental-provision=false","--experimental-auto-create=false"],
        {cwd:REFERENCE,encoding:"utf8",env:clean,timeout:180000,
          maxBuffer:12*1024*1024});
      must(p.status===0&&!p.error&&/dry.run|dry run/i.test(
        String(p.stdout)+"\n"+String(p.stderr)),
        name+" Wrangler compilation/DRY-RUN not confirmed");
      artifacts.push(await inspectK04WorkerBundles(out));
    }
    must(JSON.stringify(artifacts[0])===JSON.stringify(artifacts[1]),
      "Stage/Production canonical Worker JavaScript bundles differ");
    // The signed receipt covers ALL compiled JS chunks, not merely the
    // lexicographically first file. Equality above compares complete lists.
    const allBundleDigest=createHash("sha256")
      .update("ulc-k04-canonical-js-bundles-v1\0")
      .update(JSON.stringify(artifacts[0])).digest("hex");
    const result={...s,phase:"built",sourceDigest:sourceDigest(),
      bundleDigest:allBundleDigest,bundleFiles:artifacts[0].length};
    must(HEX64.test(result.sourceDigest)&&HEX64.test(result.bundleDigest),
      "missing signed canonical artifact proof");
    await saveState(result);
    console.log("K04 canonical Worker direct SOURCE dual-target dry-run PASS; "+
      "same JS bundle digest, no overlays or provider access");
  }finally{
    await rm(prodFile,{force:true});
    // Keep only the Stage config for a separately approved upload phase.
    // In a failed build remove it too; never leave an ambiguous candidate.
    const current=await readFile(STATE,"utf8").then(JSON.parse).catch(()=>null);
    if(current?.phase!=="built")await rm(file,{force:true});
  }
}
async function stageSmoke(expectedSha){
  // This route does not exist on the original P05/T54 Worker. Never accept
  // a stale old-edge 401/403 as proof of the newly uploaded canonical JS.
  const canary=await fetch(K04_STAGE_URL+"/api/health/canonical-build",{
    headers:{"Cache-Control":"no-cache"},
    signal:AbortSignal.timeout(30000)});
  must(canary.status===200,
    "new canonical Worker canary absent; stale old-edge or failed deploy");
  const marker=await canary.json().catch(()=>null);
  must(marker?.kind==="ulc-linz-k04-canonical"&&
    marker.gitSha===expectedSha,
    "live edge did not serve exact reviewed canonical source");
  await protectedHttp(K04_STAGE_URL);
  const response=await fetch(K04_STAGE_URL+"/app.js",{
    headers:{"Cache-Control":"no-cache"},
    signal:AbortSignal.timeout(30000)});
  must(response.status===200,"Stage browser bundle unavailable after update");
  const js=await response.text();
  must(js.includes("X-ULC-Training-Plan-Contract")&&
    js.includes("T52_INDIVIDUAL_TRAINING_SETS_V1")&&
    js.includes("P05_SESSION_LAZY_BOOT"),
    "canonical Stage lacks T52/v3 or P05 lazy attendance");
  const version=await deployed(K04_STAGE_WORKER);
  const current=await bindings(K04_STAGE_WORKER,version);
  must(current.some(x=>x.name==="APPBASIS_BUILD_SHA"&&
    x.type==="plain_text"&&x.text===expectedSha),
    "Stage current deployed version not pinned to reviewed main SHA");
  return {version,bindings:current};
}
/**
 * Cloudflare deployment readback can precede global Worker propagation.
 * The first K04 failure passed one transient smoke before an HTTP500 in
 * record. Never sign a single green probe: require multiple consecutive
 * independent live HTTP/JS/version checks, with bounded settling time.
 * This only retries GET checks, NEVER a Worker upload or SQL operation.
 */
export async function stableStageSmoke(expectedSha,{
  probe=stageSmoke,
  pause=ms=>new Promise(resolve=>setTimeout(resolve,ms)),
}={}){
  must(SHA.test(expectedSha||""),"unreviewed Stage smoke SHA");
  let consecutive=0,last=null;
  for(let attempt=0;attempt<20;attempt++){
    try{
      const current=await probe(expectedSha);
      must(UUID.test(current?.version||"")&&Array.isArray(current?.bindings),
        "invalid Stage LIVE smoke result");
      if(last!==null&&current.version!==last.version)
        consecutive=0;
      last=current;
      consecutive++;
      if(consecutive===4)return current;
    }catch{
      consecutive=0;last=null;
    }
    await pause(2000);
  }
  stop("Stage never reached four consecutive protected LIVE 401/403/browser/version PASS probes; no receipt");
}

async function deploy(){
  guard();
  let s=await fence();
  must(s.phase==="built"&&HEX64.test(s.bundleDigest||""),
    "no independently built canonical Stage candidate");
  const config=join(APP,"wrangler.k04-stage.generated.json");
  const parsed=JSON.parse(await readFile(config,"utf8"));
  must(JSON.stringify(parsed)===JSON.stringify(s.stageConfig),
    "Stage config changed after canonical dry-run");
  await latestStageEvidenceCount();
  // The final origin/version fence runs immediately before the only Worker
  // mutation; a retargeted same-ID Hyperdrive must fail closed here.
  s=await fence();
  must(s.phase==="built","Stage candidate phase changed during final fence");
  // Only here is an actual provider write allowed, under the separately
  // protected STAGE-only GitHub Environment and operator consent.
  command("pnpm",["exec","wrangler","deploy",
    "--cwd","../ulc-linz","--config",config.split("/").at(-1),
    "--name",K04_STAGE_WORKER,
    "--experimental-provision=false","--experimental-auto-create=false"],
    {cwd:REFERENCE,extras:{CLOUDFLARE_API_TOKEN:env("CLOUDFLARE_API_TOKEN")}});
  let deployedVersion=null;
  for(let n=0;n<16;n++){
    const current=await deployed(K04_STAGE_WORKER);
    if(current!==s.stageVersion){deployedVersion=current;break;}
    await new Promise(resolve=>setTimeout(resolve,2000));
  }
  must(UUID.test(deployedVersion||""),
    "no distinct Stage deployed Worker version verified; do NOT retry");
  await mainFence();
  must(await deployed(K04_PRODUCTION_WORKER)===s.productionVersion,
    "Production traffic changed during Stage-only update");
  const verified=await stableStageSmoke(env("GITHUB_SHA"));
  const expectedOld=s.stageBindings.filter(x=>x.name!=="APPBASIS_BUILD_SHA");
  const expectedNew=verified.bindings.filter(x=>x.name!=="APPBASIS_BUILD_SHA");
  must(JSON.stringify(expectedOld)===JSON.stringify(expectedNew),
    "Stage Auth/Hyperdrive/runtime bindings drift after deployment");
  const production=await bindings(K04_PRODUCTION_WORKER,s.productionVersion);
  must(JSON.stringify(production)===JSON.stringify(s.productionBindings),
    "Production binding drift after Stage update");
  await originFence(s);
  s={...s,phase:"deployed",newStageVersion:verified.version};
  await saveState(s);
  console.log("K04 canonical Stage LIVE smoke PASS; Production version/bindings unchanged; no SQL");
}
async function record(){
  guard();await mainFence();
  const s=await state();
  must(s.phase==="deployed"&&UUID.test(s.newStageVersion||"")&&
    HEX64.test(s.sourceDigest||"")&&HEX64.test(s.bundleDigest||""),
    "unsigned/incomplete canonical Stage deployment");
  await latestStageEvidenceCount();
  must(await deployed(K04_STAGE_WORKER)===s.newStageVersion&&
    await deployed(K04_PRODUCTION_WORKER)===s.productionVersion,
    "Stage/Production drift before immutable receipt");
  await stableStageSmoke(env("GITHUB_SHA"));
  await originFence(s);
  const runId=Number(env("GITHUB_RUN_ID"));
  const body={
    ref:env("GITHUB_SHA"),auto_merge:false,required_contexts:[],
    environment:K04_STAGE_EVIDENCE,
    description:"ULC K04 canonical Stage-only Worker release",
    transient_environment:false,production_environment:false,
    payload:{kind:"k04-canonical-stage-live",runSha:env("GITHUB_SHA"),
      runId,mainSha:env("GITHUB_SHA"),sourceDigest:s.sourceDigest,
      bundleDigest:s.bundleDigest,stageVersion:s.newStageVersion,
      stageBuildSha:env("GITHUB_SHA"),
      previousStageVersion:s.stageVersion,productionVersion:s.productionVersion,
      productionUnchanged:true,baselineStageEvidenceId:s.stageEvidenceId,
      baselineProductionEvidenceId:s.productionEvidenceId,
      ...(isRecovery()?{
        recoveryOfFailedRunId:s.recoveredFailedRunId,
        originallySignedP05StageVersion:s.signedP05StageVersion,
      }:{}),
    },
  };
  const saved=await github("/deployments",{method:"POST",body});
  must(Number.isSafeInteger(saved?.id)&&saved.id>0&&
    saved.sha===env("GITHUB_SHA")&&saved.environment===K04_STAGE_EVIDENCE,
    "canonical Stage receipt not created");
  await github("/deployments/"+saved.id+"/statuses",{
    method:"POST",body:{state:"success",auto_inactive:false,
      description:K04_STAGE_SUCCESS,environment_url:K04_STAGE_URL}});
  const receipt=await github("/deployments?environment="+
    encodeURIComponent(K04_STAGE_EVIDENCE)+"&per_page=1");
  must(receipt.length===1&&receipt[0].id===saved.id,
    "new K04 canonical Stage receipt not top/latest");
  console.log("K04 STAGE LIVE PASS "+JSON.stringify({
    stageVersion:s.newStageVersion,productionUnchanged:true,
    runId,evidenceId:saved.id,databaseWrites:0,permissionChanges:0}));
}
async function cleanup(){
  for(const name of ["wrangler.k04-stage.generated.json",
    "wrangler.k04-production.generated.json"])
    await rm(join(APP,name),{force:true});
}
const modes=Object.freeze({preflight,build,deploy,record,cleanup});
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const name=process.argv[2];
  must(Object.hasOwn(modes,name),"unknown Stage release command");
  if(name!=="cleanup")guard();
  await modes[name]();
}
