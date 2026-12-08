/**
 * ULC-RELEASE – production Worker-only release of the reviewed 70-table import fix.
 * Executable only by a separately approved main-branch GitHub Actions job.
 * The exported validators and the PR tests make NO provider calls.
 */
import {createHmac} from "node:crypto";
import {spawnSync} from "node:child_process";
import {mkdir,readFile,writeFile,rm,copyFile} from "node:fs/promises";
import {join} from "node:path";
import {createPostgresDatabase} from "../packages/database/src/node-runtime.mjs";
import {verifyT41ExactProductionUrls,verifyT41BoundProductionHyperdrives,
  verifyT41EncryptedBackupJobs}
  from "./ulc-linz-t41-production-evidence.mjs";
import {assembleUlcReleaseCandidate,cleanupUlcReleaseCandidate,
  CANDIDATE_FEATURE,CANDIDATE_REVISION,CANDIDATE_RUNTIME_MARKER} from "./ulc-linz-release-candidate.mjs";
import {verifyReleaseSession,readLastSuccessfulRelease,
  verifyCandidateAdvance,verifySameRunStageJob,recordSuccessfulRelease,
  verifyGreenMainCI}
  from "./ulc-linz-release-provenance.mjs";
import {writeGeneratedProductionWranglerConfig}
  from "./generated-production-deploy-config.mjs";

const PROD="appbasis-ulc-linz-production";
const STAGE="appbasis-ulc-linz";
const PROD_URL="https://appbasis-ulc-linz-production.martin-irrgeher.workers.dev";
// Dynamic Worker versions come exclusively from durable, successful GitHub
// deployment evidence (one-time known-good ULC-RELEASE bootstrap).
const DB_ROLE="ulc_linz_application";
const HMAC="0fc9e37061dccdfd34333d0378bdb20e55084d4455fcbc89d09ebba3eb5bd100";
const DATA=join(process.env.RUNNER_TEMP||"/tmp","ulc-permanent-production-worker-state");
const path=name=>join(DATA,name);
const stop=reason=>{throw Error("ULC-RELEASE STOP: "+reason);};
const requireTrue=(ok,reason)=>{if(!ok)stop(reason);};
function requireEnv(name){
  const value=process.env[name];
  requireTrue(typeof value==="string"&&value.length>0,"missing protected "+name);
  return value;
}
export function normalizedBindings(response){
  const bindings=response?.result?.resources?.bindings;
  requireTrue(response?.success===true&&Array.isArray(bindings),
    "Worker version bindings unavailable");
  const names=new Set();
  return bindings.map(b=>{
    requireTrue(typeof b.name==="string"&&!names.has(b.name),
      "missing or duplicate Worker binding");
    names.add(b.name);
    return {
      name:b.name,type:b.type,
      id:b.type==="hyperdrive"?b.id:null,
      text:b.type==="plain_text"&&b.name!=="APPBASIS_BUILD_SHA"?b.text:null,
    };
  }).sort((a,b)=>a.name.localeCompare(b.name));
}
export function trafficVersion(response){
  const d=response?.result?.deployments?.[0]?.versions;
  requireTrue(response?.success===true&&Array.isArray(d)&&d.length===1&&
    d[0]?.percentage===100&&typeof d[0]?.version_id==="string",
    "Worker must have exactly one 100% traffic version");
  return d[0].version_id;
}
export function providerOrigin(response){
  const x=response?.result;
  requireTrue(response?.success===true&&x?.origin&&x?.caching,
    "Hyperdrive origin response incomplete");
  return {
    id:x.id,name:x.name,scheme:x.origin.scheme,
    host:x.origin.host,port:Number(x.origin.port??5432),
    database:x.origin.database,user:x.origin.user,cachingDisabled:x.caching.disabled,
  };
}
async function json(url,token){
  const resp=await fetch(url,{headers:{Authorization:"Bearer "+token,
    Accept:"application/json"},signal:AbortSignal.timeout(30000)});
  requireTrue(resp.ok,"read-only provider status "+resp.status);
  return resp.json();
}
async function mainFence(){
  const gh=requireEnv("GH_TOKEN");
  const repo=requireEnv("GITHUB_REPOSITORY");
  const sha=requireEnv("GITHUB_SHA");
  const r=await json("https://api.github.com/repos/"+repo+"/branches/main",gh);
  requireTrue(r?.commit?.sha===sha,"main changed since operator GO");
}
function operatorGuard(){
  verifyReleaseSession(process.env);
}
async function previousRecord(){
  return readLastSuccessfulRelease({
    repo:requireEnv("GITHUB_REPOSITORY"),
    sha:requireEnv("GITHUB_SHA"),token:requireEnv("GH_TOKEN"),
  });
}
async function verifyFreshExistingBackup(){
  // No new backup or restore job is launched. The strict K2 verifier proves
  // an existing daily/signed manual run actually uploaded an encrypted R2
  // artifact from the exact Production Neon source within the last 48 hours.
  const repo=requireEnv("GITHUB_REPOSITORY");
  const token=requireEnv("GH_TOKEN");
  const source=await json("https://api.github.com/repos/"+repo+
    "/actions/workflows/ulc-linz-k2-encrypted-backup.yml/runs?branch=main&status=completed&per_page=20",
    token);
  requireTrue(Array.isArray(source?.workflow_runs),
    "fresh encrypted backup run inventory unavailable");
  for(const run of source.workflow_runs){
    if(run?.conclusion!=="success")continue;
    const age=Date.now()-Date.parse(run.created_at);
    if(!Number.isFinite(age)||age<0||age>48*60*60*1000)continue;
    const jobs=await json("https://api.github.com/repos/"+repo+
      "/actions/runs/"+run.id+"/jobs?per_page=100&page=1",token);
    try{
      const proof=verifyT41EncryptedBackupJobs({run,jobs});
      if(proof.encryptedR2BackupVerified===true){
        return run.id;
      }
    }catch{
      // Do not accept success for apply=false or a run lacking origin proof.
    }
  }
  stop("no existing fresh origin-pinned K2 encrypted EU-R2 backup; do NOT deploy");
}

async function verifySameRunStageLivePass(){
  return verifySameRunStageJob({
    repo:requireEnv("GITHUB_REPOSITORY"),
    sha:requireEnv("GITHUB_SHA"),
    runId:Number(requireEnv("GITHUB_RUN_ID")),
    token:requireEnv("GH_TOKEN"),
  });
}
async function cfRead(route){
  const id=requireEnv("CLOUDFLARE_ACCOUNT_ID");
  return json("https://api.cloudflare.com/client/v4/accounts/"+id+route,
    requireEnv("CLOUDFLARE_API_TOKEN"));
}
async function deployment(name){
  const worker=await cfRead("/workers/workers/"+name);
  requireTrue(worker?.success===true&&worker?.result?.name===name&&
    worker.result.subdomain?.enabled===true&&
    worker.result.subdomain?.previews_enabled===false&&
    Array.isArray(worker.result.references?.domains)&&
    worker.result.references.domains.length===0,"Worker routes drift: "+name);
  return trafficVersion(await cfRead("/workers/scripts/"+name+"/deployments"));
}
async function versionBindings(worker,version){
  return cfRead("/workers/scripts/"+worker+"/versions/"+version);
}
async function hyperdrive(id){
  return cfRead("/hyperdrive/configs/"+id);
}
function hyperdriveIds(bindings){
  const find=name=>{
    const a=bindings.filter(b=>b.name===name&&b.type==="hyperdrive"&&
      typeof b.id==="string"&&b.id.length>0);
    requireTrue(a.length===1,"required existing "+name+" Hyperdrive missing");
    return a[0].id;
  };
  const app=find("HYPERDRIVE"),audit=find("SECURITY_LOG_HYPERDRIVE");
  requireTrue(app!==audit,"application and audit Hyperdrive must differ");
  return {app,audit};
}
function originalAuth(){
  const secret=requireEnv("ULC_LINZ_PRODUCTION_BETTER_AUTH_SECRET");
  requireTrue(secret.length>=32&&secret.trim()===secret,
    "Production Better Auth secret invalid");
  const hash=createHmac("sha256",secret)
    .update("appbasis:ulc-linz:production:better-auth-secret:v1").digest("hex");
  requireTrue(hash===HMAC,"Production Better Auth secret changed");
  return secret;
}
async function readState(){
  return JSON.parse(await readFile(path("baseline.json"),"utf8"));
}
async function preflight(){
  operatorGuard();await mainFence();await verifySameRunStageLivePass();
  await verifyGreenMainCI({
    repo:requireEnv("GITHUB_REPOSITORY"),
    sha:requireEnv("GITHUB_SHA"),token:requireEnv("GH_TOKEN"),
  });
  const appUrl=requireEnv("ULC_LINZ_PRODUCTION_DATABASE_URL");
  const migrationUrl=requireEnv("ULC_LINZ_PRODUCTION_MIGRATION_DATABASE_URL");
  const auditUrl=requireEnv("ULC_LINZ_SECURITY_LOG_INGEST_DATABASE_URL");
  requireTrue(verifyT41ExactProductionUrls({
    applicationUrl:appUrl,migrationUrl,securityLogUrl:auditUrl,
  }).exactProductionOriginVerified,"wrong production Neon URL");
  originalAuth();
  const backupRunId=await verifyFreshExistingBackup();
  const previous=await previousRecord();
  const live=await deployment(PROD),stage=await deployment(STAGE);
  requireTrue(live===previous.productionVersion,
    "live Production version is not the latest attested successful release");
  requireTrue(previous.stageVersion===null||stage!==previous.stageVersion,
    "Stage was not updated by this release run");
  requireTrue(CANDIDATE_REVISION!==previous.candidateRevision,
    "no new reviewed feature revision: nothing to deploy");
  const raw=await versionBindings(PROD,live),bindings=normalizedBindings(raw);
  requireTrue(bindings.some(b=>b.name==="BETTER_AUTH_SECRET"&&b.type==="secret_text"),
    "existing production auth binding missing");
  requireTrue(bindings.some(b=>b.name==="APPBASIS_BASE_URL"&&
    b.text===PROD_URL),"Production canonical URL binding missing");
  const stageHtml=await fetch("https://appbasis-ulc-linz.martin-irrgeher.workers.dev/app.js",
    {signal:AbortSignal.timeout(30000)});
  const stageJs=stageHtml.ok?await stageHtml.text():"";
  requireTrue(stageJs.includes("T46_ALPHABETISCHE_DROPDOWNS_V1")&&
    stageJs.includes("T47_CATALOG_DEPENDENT_FILTERS_V1")&&
    stageJs.includes("T48_FILTERED_XLSX_EXPORT_V1")&&
    stageJs.includes(CANDIDATE_RUNTIME_MARKER),
    "ULC-RELEASE Stage functional build not yet live: do NOT publish Production");
  const sr=await versionBindings(STAGE,stage);
  requireTrue(sr?.result?.resources?.bindings?.some(b=>
    b.name==="APPBASIS_BUILD_SHA"&&b.type==="plain_text"&&
    b.text===requireEnv("GITHUB_SHA")),"Stage not yet updated by ULC-RELEASE to same main build");
  const ids=hyperdriveIds(bindings);
  const a=await hyperdrive(ids.app),b=await hyperdrive(ids.audit);
  requireTrue(verifyT41BoundProductionHyperdrives({
    applicationUrl:appUrl,securityLogUrl:auditUrl,
    applicationHyperdriveId:ids.app,securityLogHyperdriveId:ids.audit,
    applicationConfig:a.result,securityLogConfig:b.result,
  }).liveT40BindingsMatchExactProductionOrigin,
  "bound Production Hyperdrive does not match signed Neon origin");
  const db=createPostgresDatabase(appUrl);
  try{
    const rows=await db.client.begin(async tx=>{
      await tx.unsafe("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY");
      return tx.unsafe("SELECT current_database() AS database_name,current_user AS role_name,"+
        "(SELECT count(*)::int FROM pg_catalog.pg_tables WHERE schemaname='public') AS table_count,"+
        "to_regclass('public.ulc_linz_exercise_option') IS NOT NULL AS options_present,"+
        "(SELECT count(*)::int FROM public.ulc_linz_exercise_option WHERE organization_id='ulc-linz') AS options_count,"+
        "has_table_privilege(current_user,'public.ulc_linz_exercise_option','INSERT') AS ins,"+
        "has_table_privilege(current_user,'public.ulc_linz_exercise_option','UPDATE') AS upd,"+
        "has_table_privilege(current_user,'public.ulc_linz_exercise_option','DELETE') AS del");
    });
    const row=rows[0];
    requireTrue(row?.database_name==="neondb"&&row?.role_name===DB_ROLE&&
      row?.table_count===70&&row?.options_present===true&&
      row?.options_count>=1&&row.ins===true&&row.upd===true&&row.del===false,
      "Production 70-table app-role schema/ACL drift");
  }finally{await db.client.end().catch(()=>{});}
  await mkdir(DATA,{recursive:true});
  await writeFile(path("baseline.json"),JSON.stringify({
    prodVersion:live,stageVersion:stage,bindings,ids,backupRunId,previous,
    appHyperdrive:providerOrigin(a),auditHyperdrive:providerOrigin(b),
  }),{flag:"wx",mode:0o600});
  console.log("ULC-RELEASE read-only production 70-table, auth, Hyperdrives, Stage, main and existing fresh encrypted backup: PASS (run "+backupRunId+")");
}
async function fence(){
  await mainFence();await verifySameRunStageLivePass();
  await verifyGreenMainCI({
    repo:requireEnv("GITHUB_REPOSITORY"),
    sha:requireEnv("GITHUB_SHA"),token:requireEnv("GH_TOKEN"),
  });
  const old=await readState();
  const currentEvidence=await previousRecord();
  requireTrue(currentEvidence.deploymentId===old.previous.deploymentId&&
    currentEvidence.productionVersion===old.previous.productionVersion,
    "newer signed deployment evidence appeared during protected release");
  requireTrue(await deployment(PROD)===old.prodVersion,
    "Production Worker moved after preflight");
  requireTrue(await deployment(STAGE)===old.stageVersion,
    "Stage Worker moved after preflight");
  const bindings=normalizedBindings(await versionBindings(PROD,old.prodVersion));
  requireTrue(JSON.stringify(bindings)===JSON.stringify(old.bindings),
    "live Worker bindings differ from preflight");
  requireTrue(JSON.stringify(providerOrigin(await hyperdrive(old.ids.app)))===
    JSON.stringify(old.appHyperdrive),"application Hyperdrive origin changed");
  requireTrue(JSON.stringify(providerOrigin(await hyperdrive(old.ids.audit)))===
    JSON.stringify(old.auditHyperdrive),"audit Hyperdrive origin changed");
  return old;
}
function command(cmd,args,cwd,extra={}){
  const r=spawnSync(cmd,args,{cwd,stdio:"inherit",env:{...process.env,...extra}});
  requireTrue(!r.error&&r.status===0,"offline command or Wrangler step failed: "+cmd);
}
async function build(){
  operatorGuard();await readState();
  const root=await assembleUlcReleaseCandidate({keepBuild:true});
  requireTrue(root.featureId===CANDIDATE_FEATURE&&
    root.candidateRevision===CANDIDATE_REVISION&&
    root.databaseMigrations===0&&root.providerWrites===0&&
    root.requires70TableSchema===true&&root.deployApproved===false,
    "unsigned or schema-changing Worker source refused");
  let retained=false;
  try{
    const old=await readState();
    verifyCandidateAdvance({
      previous:old.previous,revision:root.candidateRevision,
      digest:root.candidateDigest,
    });
    const config=join(root.productionRoot,"apps/ulc-linz/wrangler.ulc-permanent-production.generated.json");
    await writeGeneratedProductionWranglerConfig({
      appId:"ulc-linz",hyperdriveId:old.ids.app,
      securityLogHyperdriveId:old.ids.audit,
      baseURL:PROD_URL,entrypoint:"./worker/production-protected.ts",outputPath:config,
    });
    const cfg=JSON.parse(await readFile(config,"utf8"));
    requireTrue(cfg.name===PROD&&cfg.keep_vars===true&&cfg.preview_urls===false&&
      cfg.hyperdrive?.length===2&&cfg.r2_buckets===undefined,
      "generated Production Worker config changed");
    cfg.workers_dev=true;
    await writeFile(config,JSON.stringify(cfg,null,2)+"\n",{mode:0o600});
    command("node",[join(process.env.GITHUB_WORKSPACE,
      "tooling/ulc-linz-t30-test-fixture.mjs"),root.productionRoot],
      process.env.GITHUB_WORKSPACE);
    await copyFile(join(process.env.GITHUB_WORKSPACE,
      "packages/xlsx/test/namespace-prefix.test.ts"),
      join(root.productionRoot,"packages/xlsx/test/namespace-prefix.test.ts"));
    command("pnpm",["install","--frozen-lockfile"],root.productionRoot);
    command("pnpm",["--filter","@appbasis/xlsx","typecheck"],root.productionRoot);
    command("pnpm",["--filter","@appbasis/xlsx","test"],root.productionRoot);
    command("pnpm",["--filter","@appbasis/app-ulc-linz","typecheck"],root.productionRoot);
    command("pnpm",["--filter","@appbasis/app-ulc-linz","exec","vitest","run",
      "test/exercise-catalog-single-sheet.test.ts","test/exercise-catalog-import.test.ts",
      "test/exercise-catalog-ui.test.ts","test/exercise-catalog-options.test.ts",
      "test/production-protected.test.ts"],root.productionRoot);
    command("pnpm",["exec","wrangler","deploy","--cwd","../ulc-linz",
      "--config","wrangler.ulc-permanent-production.generated.json","--dry-run",
      "--experimental-provision=false","--experimental-auto-create=false"],
      join(root.productionRoot,"apps/reference"),{
        CLOUDFLARE_API_TOKEN:"",
        CLOUDFLARE_ACCOUNT_ID:"",
      });
    await writeFile(path("owned.json"),JSON.stringify({
      buildRoot:root.buildRoot,stageRoot:root.stageRoot,
      productionRoot:root.productionRoot,
    }),{flag:"wx",mode:0o600});
    retained=true;
    console.log("ULC-RELEASE full 70-table signed Worker: TYPECHECK/TEST/DRY-RUN PASS");
  }finally{
    if(!retained)await cleanupUlcReleaseCandidate(root);
  }
}
export function parseUpload(bytes){
  let entries=[];
  try {
    const complete=JSON.parse(bytes);
    entries=Array.isArray(complete)?complete:[complete];
  } catch {
    // Wrangler may emit more than one newline-delimited JSON event.
    entries=bytes.split("\n").filter(x=>x.trim()).flatMap(line=>{
      try{return [JSON.parse(line)];}catch{return [];}
    });
  }
  const a=entries.filter(x=>x?.type==="version-upload"&&
    typeof x.version_id==="string");
  requireTrue(a.length===1,"unique Wrangler upload version ID not received");
  return a[0].version_id;
}
async function upload(){
  operatorGuard();
  const old=await fence();
  const owned=JSON.parse(await readFile(path("owned.json"),"utf8"));
  const secret=originalAuth();
  const authfile=path("auth.json"),output=path("upload.jsonl");
  await writeFile(authfile,JSON.stringify({BETTER_AUTH_SECRET:secret})+"\n",
    {flag:"wx",mode:0o600});
  try{
    command("pnpm",["exec","wrangler","versions","upload","--cwd","../ulc-linz",
      "--config","wrangler.ulc-permanent-production.generated.json","--name",PROD,
      "--secrets-file",authfile,"--strict","--tag","ulc-linz-managed-release",
      "--message","ULC-RELEASE verified Worker-only "+process.env.GITHUB_SHA,
      "--experimental-provision=false","--experimental-auto-create=false"],
      join(owned.productionRoot,"apps/reference"),{
        CLOUDFLARE_API_TOKEN:requireEnv("CLOUDFLARE_API_WRITE_TOKEN"),
        WRANGLER_OUTPUT_FILE_PATH:output,
      });
    const version=parseUpload(await readFile(output,"utf8"));
    requireTrue(version!==old.prodVersion,"new Worker version equals old baseline");
    const bindings=normalizedBindings(await versionBindings(PROD,version));
    requireTrue(JSON.stringify(bindings)===JSON.stringify(old.bindings),
      "new Worker auth, Hyperdrive, routing or retained plain vars changed");
    await writeFile(path("new-version"),version,{flag:"wx",mode:0o600});
    console.log("ULC-RELEASE new version uploaded WITHOUT traffic; bindings PASS");
  }finally{
    await rm(authfile,{force:true});
  }
}
async function deploy(){
  operatorGuard();await fence();
  const owned=JSON.parse(await readFile(path("owned.json"),"utf8"));
  const version=(await readFile(path("new-version"),"utf8")).trim();
  requireTrue(/^[a-f0-9-]{36}$/.test(version),"uploaded version ID invalid");
  command("pnpm",["exec","wrangler","versions","deploy",version+"@100%",
    "--name",PROD,"--message","ULC-RELEASE safe import Worker-only "+process.env.GITHUB_SHA,
    "--experimental-provision=false","--experimental-auto-create=false","-y"],
    join(owned.productionRoot,"apps/reference"),{
      CLOUDFLARE_API_TOKEN:requireEnv("CLOUDFLARE_API_WRITE_TOKEN"),
    });
  const old=await readState();
  let ready=false;
  for(let n=0;n<16;n++){
    const current=await deployment(PROD);
    if(current===version){ready=true;break;}
    await new Promise(resolve=>setTimeout(resolve,2000));
  }
  requireTrue(ready,"post-deploy 100% version not observed: do NOT rerun release");
  requireTrue(await deployment(STAGE)===old.stageVersion,
    "Stage changed during Production Worker-only release");
  let visible=false;
  for(let n=0;n<16;n++){
    const r=await fetch(PROD_URL+"/app.js",{headers:{"Cache-Control":"no-cache"},
      signal:AbortSignal.timeout(30000)});
    const js=r.ok?await r.text():"";
    if(js.includes("T42_STAGE_IMPORT_PREVIEW_DIAGNOSTICS_V1")&&
      js.includes('appbasis.exercise-catalog.exchange/v3')&&
      js.includes("T46_ALPHABETISCHE_DROPDOWNS_V1")&&
      js.includes("T47_CATALOG_DEPENDENT_FILTERS_V1")&&
      js.includes("T48_FILTERED_XLSX_EXPORT_V1")&&
      js.includes(CANDIDATE_RUNTIME_MARKER)&&
      js.includes("data-exercise-options-source")&&
      js.includes("banner.hidden = true;")){visible=true;break;}
    await new Promise(resolve=>setTimeout(resolve,2000));
  }
  requireTrue(visible,"post-deploy XLSX UI not yet visible; do NOT rerun release");
  for(const endpoint of ["/api/modules/exercise-catalog/options",
    "/api/modules/training-plans","/api/modules/training-documentation"]){
    const r=await fetch(PROD_URL+endpoint,{signal:AbortSignal.timeout(30000)});
    requireTrue([401,403].includes(r.status),
      "anonymous API not denied at "+endpoint);
  }
  const privacy=await fetch(PROD_URL+"/datenschutz",{signal:AbortSignal.timeout(30000)});
  requireTrue(privacy.ok&&(await privacy.text()).includes("Personen ohne eigenen App-Zugang"),
    "privacy URL changed after Worker-only deploy");
  console.log("ULC-RELEASE LIVE PRODUCTION @100% import, auth, privacy PASS; no SQL");
}
async function record(){
  // Called ONLY after all production 100%-traffic, privacy, auth and
  // idempotency smokes passed. A failed record stops future releases:
  // the latest attested GitHub version will not match the live Cloudflare.
  operatorGuard();await mainFence();await verifySameRunStageLivePass();
  await verifyGreenMainCI({
    repo:requireEnv("GITHUB_REPOSITORY"),
    sha:requireEnv("GITHUB_SHA"),token:requireEnv("GH_TOKEN"),
  });
  const old=await readState();
  const published=(await readFile(path("new-version"),"utf8")).trim();
  requireTrue(await deployment(PROD)===published&&
    await deployment(STAGE)===old.stageVersion,
    "cannot attest live Worker versions after smoke");
  const source=await assembleUlcReleaseCandidate();
  verifyCandidateAdvance({
    previous:old.previous,revision:source.candidateRevision,
    digest:source.candidateDigest,
  });
  const result=await recordSuccessfulRelease({
    repo:requireEnv("GITHUB_REPOSITORY"),
    sha:requireEnv("GITHUB_SHA"),
    runId:Number(requireEnv("GITHUB_RUN_ID")),
    token:requireEnv("GH_TOKEN"),
    previous:old.previous,
    stageVersion:old.stageVersion,
    productionVersion:published,
    candidateRevision:source.candidateRevision,
    candidateDigest:source.candidateDigest,
  });
  console.log("ULC RELEASE PROVENANCE PASS: GitHub deployment evidence #"+
    result.deploymentId+" verifies exact Stage+Production Worker 100% versions");
}
async function cleanup(){
  const owned=await readFile(path("owned.json"),"utf8").catch(()=>null);
  if(owned)await cleanupUlcReleaseCandidate(JSON.parse(owned));
  await rm(path("auth.json"),{force:true});
}
const modes=new Map([
  ["preflight",preflight],["build",build],["upload",upload],
  ["deploy",deploy],["record",record],["cleanup",cleanup],
]);
if(process.argv[1]&&import.meta.url===new URL("file://"+process.argv[1]).href){
  const mode=process.argv[2];
  requireTrue(modes.has(mode),"unknown or missing protected ULC-RELEASE release phase");
  await modes.get(mode)();
}
