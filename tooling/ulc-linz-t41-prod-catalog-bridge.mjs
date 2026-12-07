/**
 * T41 OFFLINE Production 69/70 bridge candidate.
 * Combine the already reviewed T40 signed production Worker with the exact
 * T31-tested catalog-write maintenance router and T29 production readiness
 * (not Stage guards). This source-only function cannot alter any live system.
 */
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {realpath,readFile,writeFile,access} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,dirname,resolve} from "node:path";
import {assembleUlcT38ProdBannerOnly,cleanupUlcT38ProdBannerOnly}
  from "./ulc-linz-t38-production-banner-only.mjs";
import {assembleT31StageBridge,cleanupT31StageBridge}
  from "./ulc-linz-t31-stage-bridge.mjs";
import {assembleUlcT29DualFeature,cleanupUlcT29DualBuild}
  from "./ulc-linz-t29-dual-feature-source.mjs";

const ROOT="apps/ulc-linz/worker/";
const INDEX=ROOT+"index.ts";
const ORIGINAL_ROUTER="d6759991b53a4aa5a9392571d91c8102d0b09724";
const REVIEWED_MAINTENANCE_ROUTER="983f3b227dbefe044d5c8dd540a4d53f09c44458";
const READINESS=[
  "exercise-catalog-protected-runtime-readiness.ts",
  "training-block-verified-runtime-readiness.ts",
  "training-documentation-production-readiness.ts",
];
const sha=bytes=>{
  const b=Buffer.isBuffer(bytes)?bytes:Buffer.from(bytes,"utf8");
  return createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");
};
function ensure(ok,message){
  if(!ok)throw Error("T41 production bridge STOP: "+message);
}
export async function assembleT41ProductionBridge({keepBuild=false}={}){
  ensure(typeof keepBuild==="boolean","keepBuild invalid");
  const manifest=JSON.parse(await readFile(
    "tooling/ulc-linz-t29-worker-feature-manifest.json","utf8"));
  ensure(manifest.schemaVersion===1&&manifest.featureId==="ulc-t29-exercise-vocabulary"&&
    manifest.changedFiles?.length===14&&manifest.newFiles?.length===2&&
    manifest.stageOnlyGuards===4&&manifest.deployApproved===false,
    "signed T29 source manifest altered");
  let prod,stageBridge,t29,keep=false;
  try{
    prod=await assembleUlcT38ProdBannerOnly({keepBuild:true});
    stageBridge=await assembleT31StageBridge({keepBuild:true});
    t29=await assembleUlcT29DualFeature({keepBuild:true});
    ensure(prod.targetWorker==="appbasis-ulc-linz-production"&&
      prod.sourceBase==="T23 live signed 69-table Worker"&&
      prod.approvedSourceChanges===1&&prod.stageOnlyPatchesApplied===0&&
      stageBridge.catalogWritesBlockedDuringBridge===true&&
      stageBridge.sourceFilesChanged===4&&stageBridge.stageOnlyGuardsVerified===4&&
      t29.changedSourceBlobs===14&&t29.newSourceBlobs===2&&
      t29.stageOnlyGuardsVerified===4&&t29.wholeSourceParity===true,
      "reviewed T40/T31/T29 building blocks no longer match");
    // T31 validates this exact 503 catalog-write router against its reviewed
    // Git blob. Its source BEFORE is identical to T40's original T23 router.
    const dest=join(prod.root,INDEX),src=join(stageBridge.bridgeRoot,INDEX);
    const before=await readFile(dest),after=await readFile(src);
    ensure(sha(before)===ORIGINAL_ROUTER&&
      sha(after)===REVIEWED_MAINTENANCE_ROUTER,
      "production router not identical to signed T31 before/after contract");
    await writeFile(dest,after,{mode:0o644});
    ensure(sha(await readFile(dest))===REVIEWED_MAINTENANCE_ROUTER,
      "reviewed catalog 503 maintenance router not preserved");
    for(const name of READINESS){
      const rel=ROOT+name;
      const pin=manifest.changedFiles.find(f=>f.path===rel);
      ensure(pin&&typeof pin.beforeBlob==="string"&&
        typeof pin.afterBlob==="string",
        "production readiness signed pins missing: "+name);
      const old=await readFile(join(prod.root,rel));
      const replacement=await readFile(join(t29.productionRoot,rel));
      ensure(sha(old)===pin.beforeBlob&&sha(replacement)===pin.afterBlob,
        "prod-only 69/70 readiness pin mismatch: "+name);
      await writeFile(join(prod.root,rel),replacement,{mode:0o644});
      ensure(sha(await readFile(join(prod.root,rel)))===pin.afterBlob,
        "readiness replacement readback mismatch: "+name);
    }
    for(const name of ["exercise-catalog-options.ts","exercise-catalog-options-ui.ts",
                       "exercise-catalog-single-sheet.ts"]){
      let absent=false;
      try{await access(join(prod.root,ROOT+name));}
      catch(e){if(e.code==="ENOENT")absent=true;else throw e;}
      ensure(absent,"full options/Excel feature activated prematurely in bridge");
    }
    const indicator=await readFile(join(prod.root,ROOT+"environment-indicator-ui.ts"),"utf8");
    ensure(indicator.includes('banner.hidden = true;')&&
      indicator.includes('label.textContent = "TESTVERSION"')&&
      !indicator.includes('label.textContent = "PRODUKTIV"'),
      "existing quiet production marker changed");
    const result=Object.freeze({
      featureId:"ulc-t41-prod-catalog-maintenance-bridge",
      targetWorker:"appbasis-ulc-linz-production",
      baseline:"exact signed T40 + reviewed T31 gate + three T29 production guards",
      maintenanceRouterBlob:REVIEWED_MAINTENANCE_ROUTER,
      changedSourceFiles:4,stageOnlyGuardsApplied:0,
      catalogWritesBlocked:true,optionsNotYetEnabled:true,
      beforeAndAfterSchemaGuardCandidate:true,
      providerWrites:0,databaseMigrations:0,deployApproved:false,
      requiresSeparateProductionGo:true,
    });
    keep=keepBuild;
    return keepBuild?{...result,root:prod.root}:result;
  }finally{
    try{if(t29)await cleanupUlcT29DualBuild(t29);}
    finally{
      try{if(stageBridge)await cleanupT31StageBridge(stageBridge);}
      finally{if(prod&&!keep)await cleanupT41ProductionBridge(prod);}
    }
  }
}
export async function cleanupT41ProductionBridge({root}){
  // The historical T38 builder owns an actual git worktree, but its generic
  // rm-only cleanup leaves the registered Git worktree behind. Remove only
  // this narrowly owned T38 temp root *through Git first*, then rm the owned
  // directory. Never pass an arbitrary user-supplied path to worktree remove.
  const temp=await realpath(tmpdir());
  const prefix=join(temp,"ulc-t38-prod-banner-only-");
  ensure(typeof root==="string"&&root.startsWith(prefix)&&
    root.length>prefix.length&&resolve(root)===root&&dirname(root)===temp,
    "cleanup target is not an owned T41 production bridge");
  const existing=spawnSync("git",["worktree","list","--porcelain"],{
    cwd:process.cwd(),encoding:"utf8",
  });
  ensure(!existing.error&&existing.status===0,"cannot inspect Git worktree registration");
  const registered=new Set(existing.stdout.split("\n").filter(x=>x.startsWith("worktree "))
    .map(x=>x.slice(9)));
  if(registered.has(root)){
    const removed=spawnSync("git",["worktree","remove","--force",root],{
      cwd:process.cwd(),encoding:"utf8",
    });
    ensure(!removed.error&&removed.status===0,
      "cannot remove registered owned T41 production worktree");
  }
  await cleanupUlcT38ProdBannerOnly({root});
}
