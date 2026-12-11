/**
 * Stable manual STAGE-ONLY Worker release. Never updates Production, SQL,
 * permissions, secrets, Hyperdrives, routes or data. No provider calls on import.
 * A new reviewed feature may update the isolated candidate assembler; workflow
 * identity and operator UI remain stable.
 */
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {createPostgresDatabase} from "../packages/database/src/node-runtime.mjs";
import {renderUlcT19StageConfig} from "./ulc-linz-t19-stage-config.mjs";
import {resolveUlcLinzD4PreviewHyperdrives,validateUlcLinzD4PreviewDatabaseUrls}
  from "./ulc-linz-d4-preview-hyperdrive.mjs";
import {normalizedBindings,trafficVersion,providerOrigin}
  from "./ulc-linz-t45-worker-only-release.mjs";
import {verifyGreenMainCI} from "./ulc-linz-release-provenance.mjs";
import {readT54ProductionEvidence} from "./ulc-linz-t54-production-provenance.mjs";
import {P01_STAGE_MARKER,P01_REVISION} from "./ulc-linz-p01-stage-candidate.mjs";
import {P02_STAGE_MARKER,P02_REVISION} from "./ulc-linz-p02-stage-candidate.mjs";
import {P03_STAGE_MARKER,P03_REVISION} from "./ulc-linz-p03-stage-candidate.mjs";
import {P04_STAGE_MARKER,P04_REVISION} from "./ulc-linz-p04-stage-candidate.mjs";
import {assembleP05StageCandidate,cleanupP05StageCandidate,
  P05_STAGE_MARKER,P05_REVISION} from "./ulc-linz-p05-stage-candidate.mjs";

export const STAGE_WORKFLOW="ulc-linz-stage-worker-update.yml";
export const STAGE_ENV="ulc-linz-stage-update-evidence";
export const STAGE_STATUS="ULC protected Stage worker update LIVE PASS; Production unchanged";
const REPO="martinirrgeher-cloud/appbasis";
const STAGE="appbasis-ulc-linz",PROD="appbasis-ulc-linz-production";
const STAGE_URL="https://appbasis-ulc-linz.martin-irrgeher.workers.dev";
const DATA=join(process.env.RUNNER_TEMP||"/tmp","ulc-stable-stage-worker");
const STATE=join(DATA,"baseline.json");
const OWNED=join(DATA,"owned.json");
const GUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const SHA=/^[a-f0-9]{40}$/,DIGEST=/^[a-f0-9]{64}$/;
const fail=reason=>{throw Error("ULC STAGE WORKER STOP: "+reason);};
const must=(ok,why)=>{if(!ok)fail(why);};
function env(name){const x=process.env[name];must(typeof x==="string"&&x.length>0,"missing "+name);return x;}
export function verifyStageUpdateSession(e){
  must(e?.GITHUB_EVENT_NAME==="workflow_dispatch"&&
    e?.GITHUB_REPOSITORY===REPO&&e?.GITHUB_REF==="refs/heads/main"&&
    e?.GITHUB_RUN_ATTEMPT==="1"&&SHA.test(e?.GITHUB_SHA||"")&&
    /^[1-9]\d*$/.test(e?.GITHUB_RUN_ID||"")&&
    e?.GITHUB_WORKFLOW_REF?.endsWith("/"+STAGE_WORKFLOW+"@refs/heads/main")&&
    e?.STAGE_GO==="ULC-STAGE-WORKER-ONLY",
    "only explicitly approved first-attempt STAGE-only dispatch on main is allowed");
  return true;
}
function guard(){return verifyStageUpdateSession(process.env);}
async function github(path,{method="GET",body}={}){
  const res=await fetch("https://api.github.com/repos/"+REPO+path,{
    method,headers:{Authorization:"Bearer "+env("GH_TOKEN"),
      Accept:"application/vnd.github+json",
      "X-GitHub-Api-Version":"2022-11-28",
      ...(body?{"Content-Type":"application/json"}:{})},
    ...(body?{body:JSON.stringify(body)}:{}),
    signal:AbortSignal.timeout(30000)});
  must(res.ok,"GitHub "+method+" "+path.split("?")[0]+" HTTP "+res.status);
  return res.json();
}
async function cloudflare(route){
  const res=await fetch("https://api.cloudflare.com/client/v4/accounts/"+
    env("CLOUDFLARE_ACCOUNT_ID")+route,{
    headers:{Authorization:"Bearer "+env("CLOUDFLARE_API_TOKEN")},
    signal:AbortSignal.timeout(30000)});
  must(res.ok,"Cloudflare GET "+route.split("?")[0]+" HTTP "+res.status);
  const x=await res.json();
  must(x?.success===true,"Cloudflare status error "+route.split("?")[0]);
  return x;
}
async function deployed(name){
  const worker=await cloudflare("/workers/workers/"+name);
  must(worker.result?.name===name&&
    worker.result.subdomain?.enabled===true&&
    worker.result.subdomain.previews_enabled===false&&
    Array.isArray(worker.result.references?.domains)&&
    worker.result.references.domains.length===0,
    "worker routing drift: "+name);
  return trafficVersion(await cloudflare("/workers/scripts/"+name+"/deployments"));
}
async function bindings(name,version){
  return normalizedBindings(await cloudflare("/workers/scripts/"+name+"/versions/"+version));
}
async function mainFence(){
  const head=await github("/branches/main");
  must(head?.commit?.sha===env("GITHUB_SHA"),"main advanced after explicit operator approval");
  await verifyGreenMainCI({repo:REPO,sha:env("GITHUB_SHA"),token:env("GH_TOKEN")});
}
function bound(name,rows,type,text){
  return rows.some(x=>x.name===name&&x.type===type&&
    (text===undefined||x.text===text));
}
function hyperdriveId(rows,name){
  const a=rows.filter(x=>x.name===name&&x.type==="hyperdrive"&&
    typeof x.id==="string"&&x.id.length>0);
  must(a.length===1,"required existing Stage Hyperdrive "+name+" missing");
  return a[0].id;
}
/** Immutable GitHub Deployment receipt, independent of historical T52/T54
 * and combined Production ledger. A failed/partial deploy never records PASS.
 */
export function normalizeStageUpdateEvidence(deployment,status){
  const p=typeof deployment?.payload==="string"
    ?JSON.parse(deployment.payload):deployment?.payload;
  must(deployment?.environment===STAGE_ENV&&
    deployment.creator?.login==="github-actions[bot]"&&
    status?.creator?.login==="github-actions[bot]"&&
    status.state==="success"&&status.description===STAGE_STATUS&&
    status.environment_url===STAGE_URL&&
    SHA.test(deployment?.sha||"")&&p?.runSha===deployment.sha&&
    /^[1-9]\d*$/.test(String(p?.runId??""))&&
    GUID.test(p?.previousStageVersion||"")&&
    GUID.test(p?.stageVersion||"")&&
    p.stageVersion!==p.previousStageVersion&&
    GUID.test(p?.productionVersion||"")&&
    SHA.test(p?.stageBuildSha||"")&&
    p.stageBuildSha===p.runSha&&
    DIGEST.test(p?.candidateDigest||"")&&
    /^[a-z0-9._-]{8,128}$/.test(p?.candidateRevision||""),
    "invalid signed Stage-only evidence");
  return Object.freeze({...p,evidenceId:deployment.id,sha:deployment.sha});
}
export async function readLatestStageUpdateEvidence(){
  const list=await github("/deployments?environment="+encodeURIComponent(STAGE_ENV)+
    "&per_page=1&page=1");
  must(Array.isArray(list),"Stage-only evidence inventory unavailable");
  if(list.length===0)return null;
  const item=list[0];
  const statuses=await github("/deployments/"+item.id+"/statuses?per_page=1");
  must(statuses?.length===1,"missing Stage-only success status");
  const e=normalizeStageUpdateEvidence(item,statuses[0]);
  const run=await github("/actions/runs/"+e.runId);
  must(run?.id===e.runId&&run.event==="workflow_dispatch"&&
    run.head_sha===e.sha&&run.head_branch==="main"&&
    run.run_attempt===1&&run.path===".github/workflows/"+STAGE_WORKFLOW&&
    run.status==="completed"&&run.conclusion==="success",
    "Stage receipt not from completed first-attempt manual update");
  const ancestry=await github("/compare/"+e.sha+"..."+env("GITHUB_SHA"));
  must(["ahead","identical"].includes(ancestry?.status),
    "Stage evidence source not ancestor of current main");
  return e;
}
/** Fail closed: P02 is an incremental upgrade from *signed P01 Stage*, never
 * directly from the older T54 Stage. The success receipt is independently
 * authenticated by readLatestStageUpdateEvidence() and its run proof.
 */
export function requireP02SignedP01Parent(prior,prod){
  must(prior!==null&&typeof prior==="object"&&
    prior.candidateRevision===P01_REVISION&&
    GUID.test(prior.stageVersion||"")&&
    SHA.test(prior.stageBuildSha||"")&&
    Number.isSafeInteger(prior.evidenceId)&&prior.evidenceId>0&&
    prior.productionVersion===prod?.productionVersion&&
    GUID.test(prod.productionVersion||""),
    "signed successful P01 Stage predecessor receipt required; no direct T54-to-P02 deploy");
  return true;
}

/** P03 requires a signed successful P02 Stage *live* predecessor; no T54/P01 fallback. */
export function requireP03SignedP02Parent(prior,prod){
  must(prior!==null&&typeof prior==="object"&&
    prior.candidateRevision===P02_REVISION&&
    GUID.test(prior.stageVersion||"")&&
    SHA.test(prior.stageBuildSha||"")&&
    Number.isSafeInteger(prior.evidenceId)&&prior.evidenceId>0&&
    prior.productionVersion===prod?.productionVersion&&
    GUID.test(prod.productionVersion||""),
    "signed successful P02 Stage predecessor receipt required; no direct P01/T54-to-P03 deploy");
  return true;
}

/** P04a can deploy only after exact independently signed successful P03 LIVE Stage.
 * Never skip P03 via an older P02/T54-only receipt. */
export function requireP04SignedP03Parent(prior,prod){
  must(prior!==null&&typeof prior==="object"&&
    prior.candidateRevision===P03_REVISION&&
    GUID.test(prior.stageVersion||"")&&
    SHA.test(prior.stageBuildSha||"")&&
    Number.isSafeInteger(prior.evidenceId)&&prior.evidenceId>0&&
    prior.productionVersion===prod?.productionVersion&&
    GUID.test(prod.productionVersion||""),
    "signed successful P03 Stage predecessor receipt required; no direct P02/T54-to-P04 deploy");
  return true;
}
/** P05 can deploy only after an independently signed successful P04 Stage LIVE.
 * Never skip P04 via older P03/P02/T54-only evidence. */
export function requireP05SignedP04Parent(prior,prod){
  must(prior!==null&&typeof prior==="object"&&
    prior.candidateRevision===P04_REVISION&&
    GUID.test(prior.stageVersion||"")&&
    SHA.test(prior.stageBuildSha||"")&&
    Number.isSafeInteger(prior.evidenceId)&&prior.evidenceId>0&&
    prior.productionVersion===prod?.productionVersion&&
    GUID.test(prod.productionVersion||""),
    "signed successful P04 Stage predecessor receipt required; no direct P03/T54-to-P05 deploy");
  return true;
}
async function signedBaseline(){
  const prod=await readT54ProductionEvidence({
    repo:REPO,sha:env("GITHUB_SHA"),token:env("GH_TOKEN")});
  must(prod&&GUID.test(prod.productionVersion)&&GUID.test(prod.stageVersion),
    "signed T54 Stage and Production baseline absent");
  const prior=await readLatestStageUpdateEvidence();
  requireP05SignedP04Parent(prior,prod);
  return {
    prodEvidenceId:prod.deploymentId,
    expectedStage:prior.stageVersion,
    expectedStageBuild:prior.stageBuildSha,
    expectedProduction:prod.productionVersion,
    priorEvidenceId:prior.evidenceId,
    previousCandidateRevision:prior.candidateRevision,
  };
}
async function preflight(){
  guard();await mainFence();
  const baseline=await signedBaseline();
  const stage=await deployed(STAGE),prod=await deployed(PROD);
  must(stage===baseline.expectedStage&&prod===baseline.expectedProduction,
    "live Stage/Production do not match signed baseline");
  const raw=await cloudflare("/workers/scripts/"+STAGE+"/versions/"+stage);
  const stageBuild=raw?.result?.resources?.bindings?.find(x=>
    x.name==="APPBASIS_BUILD_SHA"&&x.type==="plain_text")?.text;
  must(stageBuild===baseline.expectedStageBuild,"Stage build SHA drifted");
  const old=normalizedBindings(raw);
  must(bound("APPBASIS_RUNTIME_ENVIRONMENT",old,"plain_text",
    "generated-preview-ulc-linz")&&
    bound("APPBASIS_BASE_URL",old,"plain_text",STAGE_URL)&&
    bound("BETTER_AUTH_SECRET",old,"secret_text"),"Stage auth/origin drift");
  const app=hyperdriveId(old,"HYPERDRIVE");
  const audit=hyperdriveId(old,"SECURITY_LOG_HYPERDRIVE");
  must(app!==audit,"Stage app/audit must use distinct Hyperdrives");
  const appUrl=env("APPBASIS_DATABASE_URL");
  const auditUrl=env("APPBASIS_SECURITY_LOG_DATABASE_URL");
  const parsed=validateUlcLinzD4PreviewDatabaseUrls(appUrl,auditUrl);
  must(parsed.application.database==="appbasis_ulc_linz_preview"&&
    parsed.application.user==="appbasis_ulc_linz_preview_application"&&
    parsed.securityLog.user==="appbasis_ulc_linz_preview_security_log",
    "preview database origin/roles drifted");
  const expected=await resolveUlcLinzD4PreviewHyperdrives({
    accountId:env("CLOUDFLARE_ACCOUNT_ID"),
    apiToken:env("CLOUDFLARE_API_TOKEN"),
    applicationDatabaseUrl:appUrl,securityLogDatabaseUrl:auditUrl,
  });
  must(expected.application.id===app&&expected.securityLog.id===audit,
    "database Hyperdrive target mismatch");
  const appOrigin=providerOrigin(await cloudflare("/hyperdrive/configs/"+app));
  const auditOrigin=providerOrigin(await cloudflare("/hyperdrive/configs/"+audit));
  const db=createPostgresDatabase(appUrl);
  try{
    const rows=await db.client.begin(async tx=>{
      await tx.unsafe("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY");
      return tx.unsafe("SELECT current_database() AS database_name,current_user AS role_name,"+
        "(SELECT count(*)::int FROM pg_catalog.pg_tables WHERE schemaname='public') AS table_count,"+
        "(SELECT count(*)::int FROM information_schema.columns WHERE table_schema='public' AND table_name='appbasis_training_plan_revision_item' AND column_name='set_details' AND data_type='jsonb' AND is_nullable='YES') AS v3_column,"+
        "has_table_privilege(current_user,'public.ulc_linz_exercise_option','DELETE') AS can_delete,"+
        "has_table_privilege(current_user,'public.ulc_linz_exercise_option','TRUNCATE') AS can_truncate");
    });
    const row=rows[0];
    must(row?.database_name==="appbasis_ulc_linz_preview"&&
      row?.role_name==="appbasis_ulc_linz_preview_application"&&
      row?.table_count===70&&row?.v3_column===1&&
      row?.can_delete===true&&row?.can_truncate===false,
      "Stage v3 schema or option DELETE/no-TRUNCATE grants drifted");
  }finally{await db.client.end().catch(()=>{});}
  // Full immutable provider snapshot for every subsequent mutation fence.
  await mkdir(DATA,{recursive:true});
  await writeFile(STATE,JSON.stringify({
    ...baseline,stage,prod,old,app,audit,appOrigin,auditOrigin,
  }),{flag:"wx",mode:0o600});
  console.log("STAGE PRE-FLIGHT PASS: exact signed T54/v3 sources, Stage DB, origins and Production version verified (read-only)");
}
async function state(){return JSON.parse(await readFile(STATE,"utf8"));}
async function fence(){
  guard();await mainFence();
  const old=await state();
  const previous=await signedBaseline();
  must(previous.prodEvidenceId===old.prodEvidenceId&&
    previous.priorEvidenceId===old.priorEvidenceId&&
    previous.expectedStage===old.stage&&
    previous.expectedProduction===old.prod,
    "new signed source or release receipt appeared during this run");
  must(await deployed(STAGE)===old.stage&&await deployed(PROD)===old.prod,
    "live version drift since preflight");
  must(JSON.stringify(await bindings(STAGE,old.stage))===JSON.stringify(old.old),
    "Stage bindings changed");
  must(JSON.stringify(providerOrigin(await cloudflare("/hyperdrive/configs/"+old.app)))===
    JSON.stringify(old.appOrigin),"Stage application Hyperdrive origin changed");
  must(JSON.stringify(providerOrigin(await cloudflare("/hyperdrive/configs/"+old.audit)))===
    JSON.stringify(old.auditOrigin),"Stage audit Hyperdrive origin changed");
  return old;
}
function exec(cmd,args,cwd,extra={}){
  const p=spawnSync(cmd,args,{cwd,stdio:"inherit",
    env:{...process.env,...extra}});
  must(!p.error&&p.status===0,"offline/Worker build command failed: "+cmd+" "+args.join(" "));
}
async function build(){
  guard();const b=await state();
  const source=await assembleP05StageCandidate({keepBuild:true});
  let retained=false;
  try{
    must(source.featureId==="ulc-p05-stage-youth-lazy-endpoint-timing"&&
      source.candidateRevision===P05_REVISION&&
      DIGEST.test(source.candidateDigest)&&
      source.requiresTrainingPlanSchemaVersion===3&&
      source.databaseMigrations===0&&source.providerWrites===0&&
      source.deployApproved===false,"unreviewed or mutating Stage candidate");
    const cfg=renderUlcT19StageConfig({
      applicationHyperdriveId:b.app,securityHyperdriveId:b.audit,
      buildSha:env("GITHUB_SHA"),
    });
    must(cfg.name===STAGE&&cfg.keep_vars===true&&
      cfg.preview_urls===false&&cfg.workers_dev===true&&
      cfg.vars.APPBASIS_BASE_URL===STAGE_URL&&
      cfg.vars.APPBASIS_RUNTIME_ENVIRONMENT==="generated-preview-ulc-linz"&&
      cfg.r2_buckets===undefined&&cfg.hyperdrive?.length===2,
      "Stage Wrangler config changed auth, storage, ingress or DB contracts");
    for(const [name,value] of Object.entries(cfg.vars)){
      if(name==="APPBASIS_BUILD_SHA")continue;
      must(bound(name,b.old,"plain_text",String(value)),
        "Stage variable would be modified: "+name);
    }
    const filename="wrangler.ulc-p05-stage.generated.json";
    await writeFile(join(source.stageRoot,"apps/ulc-linz",filename),
      JSON.stringify(cfg,null,2)+"\n",{flag:"wx",mode:0o600});
    exec("pnpm",["install","--frozen-lockfile"],source.stageRoot);
    exec("pnpm",["--filter","@appbasis/app-ulc-linz","typecheck"],source.stageRoot);
    exec("pnpm",["--filter","@appbasis/app-ulc-linz","exec","vitest","run",
      "test/p01-performance-measurement.test.ts",
      "test/p02-deferred-bootstraps.test.ts",
      "test/p02-versioned-assets.test.ts",
      "test/p03-stage-timing.test.ts",
      "test/p04-stage-week-batch.test.ts",
      "test/p05-lazy-youth.test.ts",
      "test/training-documentation-service.test.ts"],source.stageRoot);
    exec("pnpm",["exec","wrangler","deploy","--cwd","../ulc-linz",
      "--config",filename,"--dry-run",
      "--experimental-provision=false","--experimental-auto-create=false"],
      join(source.stageRoot,"apps/reference"),{
        CLOUDFLARE_API_TOKEN:"",CLOUDFLARE_ACCOUNT_ID:"",
      });
    await writeFile(OWNED,JSON.stringify({
      stageRoot:source.stageRoot,productionRoot:source.productionRoot,
      buildRoot:source.buildRoot,candidateRevision:source.candidateRevision,
      candidateDigest:source.candidateDigest,
    }),{flag:"wx",mode:0o600});
    retained=true;
    console.log("STAGE FULL Worker offline TypeScript, P01/P02/P03/P04/P05/T54 regressions and Wrangler dry-run PASS");
  }finally{if(!retained)await cleanupP05StageCandidate(source);}
}

/** Bounded, read-only Cloudflare propagation check. A successful mutating
 * Wrangler deploy is NEVER retried, even when provider readback is delayed.
 * Only the known transient version-GET HTTP 404 is retriable.
 */
export async function waitForStageWorkerReadback({
  previousVersion,readVersion,readWorker,
  maxAttempts=16,sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms)),
}){
  must(GUID.test(previousVersion||"")&&
    typeof readVersion==="function"&&typeof readWorker==="function"&&
    Number.isInteger(maxAttempts)&&maxAttempts>=1&&maxAttempts<=30&&
    typeof sleep==="function","invalid read-only Stage polling contract");
  for(let n=0;n<maxAttempts;n++){
    const version=await readVersion();
    must(GUID.test(version||""),"untrusted Stage deployment version");
    if(version!==previousVersion){
      try{
        const worker=await readWorker(version);
        return Object.freeze({version,worker});
      }catch(error){
        if(!/\bHTTP 404$/.test(String(error?.message||"")))throw error;
      }
    }
    if(n+1<maxAttempts)await sleep(2000);
  }
  fail("new Stage version not confirmed after bounded read-only polling; DO NOT RETRY deploy");
}
export async function waitForStageBundle({
  fetchBundle,requiredMarkers,
  maxAttempts=16,sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms)),
}){
  must(typeof fetchBundle==="function"&&Array.isArray(requiredMarkers)&&
    requiredMarkers.length>=1&&requiredMarkers.every(m=>typeof m==="string"&&m.length>0)&&
    Number.isInteger(maxAttempts)&&maxAttempts>=1&&maxAttempts<=30&&
    typeof sleep==="function","invalid Stage browser bundle polling contract");
  for(let n=0;n<maxAttempts;n++){
    const response=await fetchBundle();
    must(typeof response?.status==="number"&&typeof response?.ok==="boolean",
      "untrusted Stage browser response");
    if(response.ok){
      const code=await response.text();
      if(requiredMarkers.every(marker=>code.includes(marker)))return true;
    }else{
      must([404,502,503,504].includes(response.status),
        "Stage browser bundle unexpected HTTP "+response.status);
    }
    if(n+1<maxAttempts)await sleep(2000);
  }
  fail("P01/T52/T54 Stage browser bundle not visible after bounded read-only polling; DO NOT RETRY deploy");
}

/** Verify that the *live* HTML and its linked public assets have settled on
 * the newly published P02 Worker. Only bounded read-only GETs are retried.
 * Exact path patterns prevent fetching arbitrary domains or private endpoints.
 */
export async function waitForP02LiveAssets({
  get,maxAttempts=16,sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms)),
}){
  must(typeof get==="function"&&
    Number.isInteger(maxAttempts)&&maxAttempts>=1&&maxAttempts<=30&&
    typeof sleep==="function","invalid P02 public asset smoke contract");
  const assetPath=/^\/assets\/ulc-app-[a-z0-9-]+\.(?:js|css)$/;
  for(let n=0;n<maxAttempts;n++){
    const home=await get("/");
    must([200,404,502,503,504].includes(home.status),
      "unexpected Stage HTML HTTP "+home.status);
    if(home.status===200){
      must(home.headers?.get?.("cache-control")==="no-store",
        "Stage HTML must remain no-store");
      const html=await home.text();
      const css=html.match(/<link[^>]+rel="stylesheet"[^>]+href="([^"]+)"/)?.[1];
      const js=html.match(/<script[^>]+type="module"[^>]+src="([^"]+)"/)?.[1];
      if(assetPath.test(css||"")&&assetPath.test(js||"")&&css!==js){
        const paths=[css,js];
        let available=true;
        for(const path of paths){
          const response=await get(path);
          must([200,404,502,503,504].includes(response.status),
            "unexpected public asset HTTP "+response.status);
          if(response.status!==200){available=false;break;}
          must(response.headers?.get?.("cache-control")===
            "public, max-age=31536000, immutable"&&
            response.headers.get("set-cookie")===null&&
            response.headers.get("x-content-type-options")==="nosniff"&&
            response.headers.get("content-type")?.includes(
              path.endsWith(".js")?"text/javascript":"text/css"),
            "private/unsafe static asset headers");
          if(path.endsWith(".js")){
            const source=await response.text();
            if(!source.includes(P02_STAGE_MARKER)||
                !source.includes(P01_STAGE_MARKER)){
              available=false;break;
            }
          }
        }
        if(available)return Object.freeze({js,css});
      }
    }
    if(n+1<maxAttempts)await sleep(2000);
  }
  fail("new P02 static assets not visible after bounded read-only polling; DO NOT RETRY deploy");
}

export function verifyStageUpdateReceiptTarget({
  previousStageVersion,verifiedStageVersion,actualStageVersion,
  expectedBuildSha,actualBuildSha,
}){
  must(GUID.test(previousStageVersion||"")&&
    GUID.test(verifiedStageVersion||"")&&GUID.test(actualStageVersion||"")&&
    verifiedStageVersion!==previousStageVersion&&
    actualStageVersion===verifiedStageVersion&&
    SHA.test(expectedBuildSha||"")&&actualBuildSha===expectedBuildSha,
    "signed Stage version/build drifted since successful LIVE smoke; no evidence write");
  return true;
}

async function deploy(){
  guard();const b=await fence();
  const own=JSON.parse(await readFile(OWNED,"utf8"));
  must(own.candidateRevision===P05_REVISION&&DIGEST.test(own.candidateDigest),
    "wrong candidate to deploy");
  // Single explicit Stage-only mutation, never retry on ambiguous failure.
  exec("pnpm",["exec","wrangler","deploy","--cwd","../ulc-linz",
    "--config","wrangler.ulc-p05-stage.generated.json",
    "--name",STAGE,"--experimental-provision=false",
    "--experimental-auto-create=false"],
    join(own.stageRoot,"apps/reference"),{
      CLOUDFLARE_API_TOKEN:env("CLOUDFLARE_API_TOKEN"),
    });
  const {version:updated,worker:live}=await waitForStageWorkerReadback({
    previousVersion:b.stage,
    readVersion:()=>deployed(STAGE),
    readWorker:version=>cloudflare("/workers/scripts/"+STAGE+"/versions/"+version),
  });
  must(await deployed(PROD)===b.prod,
    "Production changed during Stage update: DO NOT RETRY");
  must(JSON.stringify(normalizedBindings(live))===JSON.stringify(b.old),
    "Stage bindings, credentials or origin changed after update");
  const actualBuildSha=live?.result?.resources?.bindings?.find(x=>
    x.name==="APPBASIS_BUILD_SHA"&&x.type==="plain_text")?.text;
  verifyStageUpdateReceiptTarget({
    previousStageVersion:b.stage,verifiedStageVersion:updated,
    actualStageVersion:updated,expectedBuildSha:env("GITHUB_SHA"),
    actualBuildSha,
  });
  await waitForStageBundle({
    fetchBundle:()=>fetch(STAGE_URL+"/app.js",{
      headers:{"Cache-Control":"no-cache"},signal:AbortSignal.timeout(30000)}),
    requiredMarkers:[P01_STAGE_MARKER,P02_STAGE_MARKER,P03_STAGE_MARKER,P04_STAGE_MARKER,P05_STAGE_MARKER,"T52_INDIVIDUAL_TRAINING_SETS_V1",
      "T46_ALPHABETISCHE_DROPDOWNS_V1",
      "data-exercise-options-edit-unit-submit",
      "data-exercise-options-delete","ulcPerformanceReport",
      "recordStageTiming(path, response.headers.get",
      "const legacyDailyRead = () => Promise.allSettled(",
      "P05_SESSION_LAZY_BOOT",
      "kindertraining-week", "kids-session"],
  });
  await waitForP02LiveAssets({
    get:path=>fetch(STAGE_URL+path,{
      headers:{"Cache-Control":"no-cache"},signal:AbortSignal.timeout(30000)}),
  });
  for(const route of ["/api/modules/training-plans",
    "/api/modules/training-documentation",
    "/api/modules/exercise-catalog/options",
    "/api/modules/kindertraining/sessions?groupId=unused&weekStart=2026-12-07&sessionDates=2026-12-07"]){
    const response=await fetch(STAGE_URL+route,{
      signal:AbortSignal.timeout(30000)});
    must([401,403].includes(response.status),
      "unauthenticated Stage API not denied at "+route);
    // P03: only coarse numeric phases, no route IDs, SQL or backend secrets.
    const timings=response.headers.get("server-timing");
    must(typeof timings==="string"&&
      /^ulc_init;dur=\d+(?:\.\d)?, ulc_handler;dur=\d+(?:\.\d)?, ulc_finalize;dur=\d+(?:\.\d)?, ulc_total;dur=\d+(?:\.\d)?$/.test(timings)&&
      response.headers.get("cache-control")?.includes("no-store"),
      "Stage-only Server-Timing missing/unsafe on denied API request");
  }
  // Durable only inside THIS job; prevents recording a different version
  // if another actor changes Stage after the successful browser smoke.
  await writeFile(OWNED,JSON.stringify({
    ...own,verifiedStageVersion:updated,
    verifiedStageBuildSha:actualBuildSha,
  }),{mode:0o600});
  console.log("STAGE P05 LIVE PASS: P01/P02/P03/P04/T52/T54 preserved, lazy youth attendance and fixed endpoint API timings visible, Production version and grants untouched; no SQL");
}
async function record(){
  guard();const b=await fenceAfterDeploy();
  const own=JSON.parse(await readFile(OWNED,"utf8"));
  const stage=own.verifiedStageVersion;
  must(GUID.test(stage||"")&&stage!==b.stage&&
    own.verifiedStageBuildSha===env("GITHUB_SHA")&&
    await deployed(PROD)===b.prod,
    "verified isolated Stage version/build missing or Production drifted");
  const items=await github("/deployments?environment="+encodeURIComponent(STAGE_ENV)+"&per_page=1");
  must(Array.isArray(items)&&
    (items[0]?.id||null)===b.priorEvidenceId,
    "concurrent Stage receipt appeared; refusing evidence write");
  const runId=Number(env("GITHUB_RUN_ID"));
  const jobs=await github("/actions/runs/"+runId+"/jobs?per_page=100&page=1");
  const job=jobs?.jobs?.find(x=>x.name==="stage-only"&&x.run_id===runId);
  must(jobs.total_count===1&&job?.status==="in_progress"&&
    job?.steps?.some(x=>x.name==="Deploy exactly one Stage-only Worker and smoke it; verify Production unchanged"&&
      x.status==="completed"&&x.conclusion==="success"),
    "required exact manual Stage deploy job not verified");
  // Final immediate read-only fence before the irreversible receipt write.
  await fenceAfterDeploy();
  const saved=await github("/deployments",{
    method:"POST",body:{
      ref:env("GITHUB_SHA"),auto_merge:false,required_contexts:[],
      environment:STAGE_ENV,description:"Protected isolated ULC Stage Worker release",
      transient_environment:false,production_environment:false,
      payload:{runSha:env("GITHUB_SHA"),runId,previousStageVersion:b.stage,
        stageVersion:stage,stageBuildSha:env("GITHUB_SHA"),
        productionVersion:b.prod,candidateRevision:own.candidateRevision,
        candidateDigest:own.candidateDigest,
        parentEvidenceId:b.priorEvidenceId,prodEvidenceId:b.prodEvidenceId},
    }});
  must(Number.isSafeInteger(saved?.id)&&saved.environment===STAGE_ENV,
    "failed to create signed Stage receipt");
  await github("/deployments/"+saved.id+"/statuses",{
    method:"POST",body:{state:"success",auto_inactive:false,
      description:STAGE_STATUS,environment_url:STAGE_URL}});
  console.log("Signed Stage-only release evidence created "+saved.id);
}
async function fenceAfterDeploy(){
  guard();await mainFence();
  const b=await state();
  const own=JSON.parse(await readFile(OWNED,"utf8"));
  must(own.candidateRevision===P05_REVISION&&DIGEST.test(own.candidateDigest),
    "unknown signed Stage candidate");
  const stage=await deployed(STAGE);
  const production=await deployed(PROD);
  must(production===b.prod,"Production changed during Stage update");
  // No stale-version or matching-bindings-only loophole: the exact tested
  // Stage version and live APPBASIS_BUILD_SHA must both match.
  must(GUID.test(own.verifiedStageVersion||"")&&
    own.verifiedStageVersion!==b.stage,
    "Stage smoke did not persist the verified version");
  must(stage===own.verifiedStageVersion,
    "Stage changed since successful smoke; no release receipt");
  const current=await cloudflare("/workers/scripts/"+STAGE+"/versions/"+stage);
  const actualBuildSha=current?.result?.resources?.bindings?.find(x=>
    x.name==="APPBASIS_BUILD_SHA"&&x.type==="plain_text")?.text;
  verifyStageUpdateReceiptTarget({
    previousStageVersion:b.stage,
    verifiedStageVersion:own.verifiedStageVersion,
    actualStageVersion:stage,
    expectedBuildSha:env("GITHUB_SHA"),actualBuildSha,
  });
  must(actualBuildSha===own.verifiedStageBuildSha,
    "Stage build changed since successful smoke");
  must(JSON.stringify(normalizedBindings(current))===JSON.stringify(b.old),
    "Stage bindings drift since deploy");
  return b;
}
async function cleanup(){
  try{
    const own=JSON.parse(await readFile(OWNED,"utf8"));
    await cleanupP05StageCandidate(own);
  }catch(error){if(error?.code!=="ENOENT")throw error;}
}
const actions=Object.freeze({preflight,build,deploy,record,cleanup});
if(process.argv[1]&&import.meta.url==="file://"+process.argv[1]){
  const action=process.argv[2];
  must(Object.hasOwn(actions,action),"unknown Stage release command");
  await actions[action]();
}