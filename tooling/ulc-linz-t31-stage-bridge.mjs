/**
 * T31 OFFLINE ONLY: reconstruct the attested T22 Stage Worker and transplant
 * ONLY the three 69/70-compatible protected readiness guards from the equally
 * attested T29 Stage candidate. All other code stays exactly T22.
 *
 * The bridge does not load T29 options, does not migrate a DB, and MUST NOT
 * touch Cloudflare, Neon, application secrets, or live source files.
 */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {mkdtemp,readFile,readdir,realpath,rm,writeFile,lstat} from "node:fs/promises";
import {tmpdir} from "node:os";
import {basename,dirname,join,relative,resolve,sep} from "node:path";
import {assembleUlcT19StageSource,STAGE_ONLY_PATCHES} from "./ulc-linz-t19-stage-release.mjs";
import {assembleUlcT29DualFeature,cleanupUlcT29DualBuild}
  from "./ulc-linz-t29-dual-feature-source.mjs";

const PATH_PREFIX="apps/ulc-linz/worker/";
const BRIDGE_PREFIX="ulc-t31-stage-bridge-";
const HISTORICAL_MAIN="3de4e2ac2edfe3a68c320e06499b59ac9b724b6f";
const ALLOWED=[
  "exercise-catalog-protected-runtime-readiness.ts",
  "training-block-verified-runtime-readiness.ts",
  "training-documentation-production-readiness.ts",
].map(name=>PATH_PREFIX+name);
const CATALOG_MAINTENANCE=Object.freeze({
  path:PATH_PREFIX+"index.ts",
  beforeBlob:"d6759991b53a4aa5a9392571d91c8102d0b09724",
  afterBlob:"983f3b227dbefe044d5c8dd540a4d53f09c44458",
  original:String.raw`      const url = new URL(request.url);
      const staticUiResponse = generatedUiResponse(request);`,
  reviewed:String.raw`      const url = new URL(request.url);
      // T31 STAGING BRIDGE: server-side catalog-write maintenance is on from
      // the FIRST bridge release at 69 tables until the full T29 cutover.
      // No legacy free-text catalog write may race the 69->70 vocabulary seed.
      // All other modules, including attendance and authentication, are unchanged.
      if (
        (url.pathname === "/api/modules/exercise-catalog" ||
          url.pathname.startsWith("/api/modules/exercise-catalog/")) &&
        request.method !== "GET" && request.method !== "HEAD" &&
        request.method !== "OPTIONS"
      ) {
        return Response.json({
          error: {
            code: "ULC_T31_CATALOG_WRITE_MAINTENANCE",
            message: "Der Übungskatalog wird aktualisiert. Bitte später erneut versuchen.",
          },
        }, {
          status: 503,
          headers: {
            "cache-control": "private, no-store",
            "retry-after": "300",
          },
        });
      }
      const staticUiResponse = generatedUiResponse(request);`,
});
const SHA=/^[a-f0-9]{40}$/;
function ensure(value,message){if(!value)throw Error("ULC T31 bridge STOP: "+message);}
function git(args,cwd=process.cwd()){
  const p=spawnSync("git",args,{cwd,encoding:"utf8",maxBuffer:4*1024*1024});
  ensure(!p.error&&p.status===0,"git command failed: "+args[0]);
  return p.stdout;
}
function blob(data){
  const b=Buffer.isBuffer(data)?data:Buffer.from(data,"utf8");
  return createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");
}
function allowedPath(root,path){
  const resolved=resolve(root,path);
  ensure(resolved.startsWith(resolve(root)+sep),"path escapes owned candidate");
  return resolved;
}
async function inventory(root){
  const result=new Map();
  async function visit(dir){
    for(const entry of await readdir(dir,{withFileTypes:true})){
      if(entry.name===".git"&&dir===root){
        ensure(entry.isFile(),"expected isolated worktree .git file");
        continue;
      }
      ensure(entry.isFile()||entry.isDirectory(),"symlink or device in source");
      ensure(!entry.isSymbolicLink(),"symlink in isolated source");
      const path=join(dir,entry.name);
      if(entry.isDirectory())await visit(path);
      else result.set(relative(root,path).replaceAll("\\","/"),
        blob(await readFile(path)));
    }
  }
  await visit(root);
  return result;
}
function worktrees(){
  return new Set(git(["worktree","list","--porcelain"]).split("\n")
    .filter(x=>x.startsWith("worktree ")).map(x=>x.slice(9)));
}
export async function cleanupT31StageBridge({buildRoot,bridgeRoot}){
  ensure(typeof buildRoot==="string"&&typeof bridgeRoot==="string"&&
    resolve(buildRoot)===buildRoot&&
    basename(buildRoot).startsWith(BRIDGE_PREFIX)&&
    dirname(buildRoot)===await realpath(tmpdir())&&
    bridgeRoot===join(buildRoot,"bridge"),
    "cleanup target is not an owned T31 bridge");
  try{
    if(worktrees().has(bridgeRoot)){
      git(["worktree","remove","--force",bridgeRoot]);
      ensure(!worktrees().has(bridgeRoot),"T31 bridge worktree leaked");
    }
  }finally{await rm(buildRoot,{recursive:true,force:true});}
}
export async function assembleT31StageBridge({keepBuild=false}={}){
  ensure(typeof keepBuild==="boolean","keepBuild invalid");
  const manifest=JSON.parse(await readFile(
    "tooling/ulc-linz-t29-worker-feature-manifest.json","utf8"));
  ensure(manifest.schemaVersion===1&&manifest.stageOnlyGuards===4&&
    manifest.changedFiles?.length===14&&manifest.newFiles?.length===2&&
    manifest.deployApproved===false,"unapproved T29 source manifest");
  ensure(STAGE_ONLY_PATCHES.length===4&&ALLOWED.length===3&&
    new Set(ALLOWED).size===3&&
    ALLOWED.every(path=>STAGE_ONLY_PATCHES.some(guard=>guard.path===path)),
    "unapproved historical Stage guard overlap");
  const changes=ALLOWED.map(path=>{
    const row=manifest.changedFiles.find(file=>file.path===path);
    ensure(row&&SHA.test(row.beforeBlob)&&SHA.test(row.afterBlob)&&
      SHA.test(row.stageAfterBlob),"T31 signed Stage-after pin missing: "+path);
    return row;
  });
  const buildRoot=await realpath(await mkdtemp(join(tmpdir(),BRIDGE_PREFIX)));
  const bridgeRoot=join(buildRoot,"bridge");
  let t29;
  let keep=false;
  try{
    const bridge=await assembleUlcT19StageSource(bridgeRoot,"b37b30b509baf0b01a6df72d4aa4ea3986223de0");
    ensure(bridge.patchedStageOnlyFiles===4&&bridge.reviewedUiOverlayFiles===3&&
      bridge.databaseMigrations===0,"historical T22 Stage base changed");
    const before=await inventory(bridgeRoot);
    ensure(!before.has(PATH_PREFIX+"exercise-catalog-options.ts")&&
      !before.has(PATH_PREFIX+"exercise-catalog-options-ui.ts"),
      "bridge must NOT activate new T29 options code");
    // All four T19 Stage-only protections are reconstructed from signed
    // production bytes. No unreviewed drift is allowed before editing.
    for(const guard of STAGE_ONLY_PATCHES){
      const original=await readFile(guard.path);
      ensure(blob(original)===guard.originalBlob,
        "signed historical Stage guard source changed: "+guard.path);
      let expected=original.toString("utf8");
      for(const [from,to] of guard.replacements){
        ensure(expected.split(from).length===2,
          "historical Stage guard replacement ambiguous");
        expected=expected.replace(from,()=>to);
      }
      ensure(before.get(guard.path)===blob(expected),
        "historical Stage-only guard hash drift: "+guard.path);
    }
    t29=await assembleUlcT29DualFeature({keepBuild:true});
    ensure(t29.changedSourceBlobs===14&&t29.newSourceBlobs===2&&
      t29.stageOnlyGuardsVerified===4&&t29.wholeSourceParity===true&&
      t29.databaseMigrations===0&&t29.deployApproved===false,
      "T29 signed candidate attestation failed");
    for(const entry of changes){
      const path=allowedPath(bridgeRoot,entry.path);
      const full=await readFile(allowedPath(t29.stageRoot,entry.path));
      ensure(blob(full)===entry.stageAfterBlob,
        "T29 Stage-after blob differs from manifest: "+entry.path);
      await writeFile(path,full,{mode:0o644});
      ensure(blob(await readFile(path))===entry.stageAfterBlob,
        "T31 readiness copy read-back mismatch");
    }
    // The bridge MUST pause ALL catalog mutations from its first 69-table
    // activation until T29 takes over. The gate is not conditioned on the
    // table count: otherwise a request could race the schema transition.
    const index=allowedPath(bridgeRoot,CATALOG_MAINTENANCE.path);
    const originalRouter=await readFile(index);
    ensure(blob(originalRouter)===CATALOG_MAINTENANCE.beforeBlob,
      "historical Stage API/maintenance insertion pin drift");
    const router=originalRouter.toString("utf8");
    ensure(router.split(CATALOG_MAINTENANCE.original).length===2,
      "catalog-write maintenance anchor must appear exactly once");
    const reviewedRouter=router.replace(CATALOG_MAINTENANCE.original,
      ()=>CATALOG_MAINTENANCE.reviewed);
    ensure(blob(reviewedRouter)===CATALOG_MAINTENANCE.afterBlob,
      "catalog-write maintenance reviewed source pin mismatch");
    await writeFile(index,reviewedRouter,{mode:0o644});
    ensure(blob(await readFile(index))===CATALOG_MAINTENANCE.afterBlob,
      "catalog-write maintenance read-back mismatch");
    const after=await inventory(bridgeRoot);
    assert.deepEqual([...after.keys()].sort(),[...before.keys()].sort(),
      "T31 unexpectedly created or deleted source files");
    const difference=[...before.keys()].filter(path=>
      before.get(path)!==after.get(path)).sort();
    assert.deepEqual(difference,[...ALLOWED,CATALOG_MAINTENANCE.path].sort(),
      "T31 changed source outside three signed Stage guards and maintenance gate");
    for(const entry of changes)ensure(after.get(entry.path)===entry.stageAfterBlob,
      "T31 final guard blob drift: "+entry.path);
    const untouched=STAGE_ONLY_PATCHES.filter(x=>!ALLOWED.includes(x.path));
    ensure(untouched.length===1&&untouched.every(x=>
      before.get(x.path)===after.get(x.path)),
      "fourth Stage-only guard changed");
    ensure(!after.has(PATH_PREFIX+"exercise-catalog-options.ts")&&
      !after.has(PATH_PREFIX+"exercise-catalog-options-ui.ts"),
      "bridge may not activate options before migration");
    const proof=Object.freeze({
      featureId:"ulc-t31-staging-69-70-readiness-bridge",
      sourceBaselineMergeSha:HISTORICAL_MAIN,
      readinessFilesChanged:ALLOWED.length,
      maintenanceRoutesChanged:1,
      sourceFilesChanged:difference.length,
      catalogWritesBlockedDuringBridge:true,
      stageOnlyGuardsVerified:4,
      otherFilesUnchanged:true,
      hasT29OptionsRuntime:false,
      requiresSeparateStageBridgeDeployGo:true,
      requiresSeparateStageDbGo:true,
      requiresSeparateT29StageWorkerGo:true,
      hasProviderWrites:false,deployApproved:false,databaseMigrations:0,
    });
    keep=keepBuild;
    return keep?{...proof,buildRoot,bridgeRoot}:proof;
  }finally{
    try{if(t29)await cleanupUlcT29DualBuild(t29);}
    finally{if(!keep)await cleanupT31StageBridge({buildRoot,bridgeRoot});}
  }
}
