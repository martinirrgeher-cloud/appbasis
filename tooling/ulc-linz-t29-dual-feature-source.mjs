/**
 * T29: isolated read-only-to-provider Stage + Production full-feature candidate.
 *
 * The repository MUST retain exact already-live T23/T22 sources unchanged.
 * This module checks the 16 exact Git blob pins and applies the same
 * reviewed worker overlay to both full reconstructed historical workers.
 * It cannot deploy, query Cloudflare/Neon or modify current app/runtime DBs.
 */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {cp,mkdtemp,readFile,readdir,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,relative,resolve,sep} from "node:path";
import {assembleUlcT23Source} from "./ulc-linz-t23-production-release.mjs";
import {assembleUlcT19StageSource,STAGE_ONLY_PATCHES} from "./ulc-linz-t19-stage-release.mjs";
import {T23_LIVE_RELEASE_SHA} from "./ulc-linz-t27-next-production-state.mjs";

const SHA=/^[a-f0-9]{40}$/;
const APP_PREFIX="apps/ulc-linz/worker/";
const MANIFEST="tooling/ulc-linz-t29-worker-feature-manifest.json";
function fail(msg){throw Error("ULC T29 feature source STOP: "+msg);}
function ensure(ok,msg){if(!ok)fail(msg);}
function blob(bytes){const b=Buffer.isBuffer(bytes)?bytes:Buffer.from(bytes,"utf8");
  return createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");}
function git(args,cwd){
  const cmd=spawnSync("git",args,{cwd,encoding:"utf8",maxBuffer:4*1024*1024});
  ensure(!cmd.error&&cmd.status===0,"git command failed (no provider action): "+args[0]+" "+args[1]);
  return cmd.stdout;
}
function registeredWorktrees(){
  return new Set(git(["worktree","list","--porcelain"],process.cwd()).split("\n")
    .filter(x=>x.startsWith("worktree ")).map(x=>x.slice(9)));
}
function ownedPath(root,path){
  const p=resolve(root,path);
  ensure(p.startsWith(resolve(root)+sep),"path escapes owned isolated build");
  return p;
}
async function inventory(root){
  const files=[];
  async function visit(dir){
    for(const entry of await readdir(dir,{withFileTypes:true})){
      if(entry.name===".git"&&dir===root){
        ensure(entry.isFile(),"git worktree must have .git file");continue;
      }
      const p=join(dir,entry.name);
      ensure(!entry.isSymbolicLink(),"symlink inside feature worktree forbidden");
      if(entry.isDirectory())await visit(p);
      else {
        ensure(entry.isFile(),"unknown worktree entry");
        files.push(relative(root,p).replaceAll("\\","/"));
      }
    }
  }
  await visit(root);
  return files.sort();
}
export async function cleanupUlcT29DualBuild({buildRoot,stageRoot,productionRoot}){
  const prefix=join(await realpath(tmpdir()),"ulc-t29-feature-worktree-");
  ensure(typeof buildRoot==="string"&&buildRoot.startsWith(prefix)&&
    buildRoot.length>prefix.length&&resolve(buildRoot)===buildRoot&&
    stageRoot===join(buildRoot,"preview")&&productionRoot===join(buildRoot,"production"),
    "cleanup target must be exactly owned T29 build");
  try{
    let existing=registeredWorktrees();
    for(const worktree of [stageRoot,productionRoot]){
      if(!existing.has(worktree))continue;
      git(["worktree","remove","--force",worktree],process.cwd());
      existing=registeredWorktrees();
      ensure(!existing.has(worktree),"orphan T29 Git worktree");
    }
  }finally{await rm(buildRoot,{recursive:true,force:true});}
}
function validManifest(data){
  ensure(data&&typeof data==="object"&&!Array.isArray(data),"missing feature manifest");
  ensure(data.schemaVersion===1&&data.sourceBaseReleaseSha===T23_LIVE_RELEASE_SHA&&
    data.featureId==="ulc-t29-exercise-vocabulary"&&data.deployApproved===false&&
    data.requiresNewBackendReleasePipeline===true&&
    data.requiresSeparateStageDbGo===true&&data.requiresSeparateProdDbGo===true&&
    data.stageOnlyGuards===4&&data.patchPath==="tooling/ulc-linz-t29-worker-feature.patch"&&
    SHA.test(data.patchBlob??""),"unexpected feature manifest/release gates");
  ensure(Array.isArray(data.changedFiles)&&data.changedFiles.length===14&&
    Array.isArray(data.newFiles)&&data.newFiles.length===2,"unexpected source set");
  const all=[...data.changedFiles,...data.newFiles];
  ensure(new Set(all.map(x=>x.path)).size===16 &&
    all.every(x=>typeof x.path==="string"&&x.path.startsWith(APP_PREFIX)&&
      !x.path.includes("..")&&SHA.test(x.afterBlob??"")&&
      (x.beforeBlob===undefined||SHA.test(x.beforeBlob))),"unreviewed paths/blobs");
  const allowed=new Set([
    "exercise-catalog-domain.ts","exercise-catalog-exchange.ts",
    "exercise-catalog-import.ts","exercise-catalog-postgres.ts",
    "exercise-catalog-runtime.ts","exercise-catalog-service.ts",
    "exercise-catalog-ui.ts","index.ts","postgres.ts","ui.ts","training-plans-ui.ts",
    "exercise-catalog-protected-runtime-readiness.ts",
    "training-block-verified-runtime-readiness.ts",
    "training-documentation-production-readiness.ts",
  ].map(p=>APP_PREFIX+p));
  ensure([...data.changedFiles].every(x=>allowed.has(x.path)&&SHA.test(x.beforeBlob)),
    "changed protected baseline file list differs");
  // Three T19 Stage-only readiness guards are never dropped. Their source
  // overlay uses the signed production before/after pins plus distinct Stage
  // after pins; the fourth (calendar) remains entirely untouched.
  const guarded=new Set([
    APP_PREFIX+"exercise-catalog-protected-runtime-readiness.ts",
    APP_PREFIX+"training-block-verified-runtime-readiness.ts",
    APP_PREFIX+"training-documentation-production-readiness.ts",
  ]);
  ensure(STAGE_ONLY_PATCHES.length===4 &&
    [...guarded].every(p=>STAGE_ONLY_PATCHES.some(g=>g.path===p)),
    "reviewed guarded readiness overlap changed");
  ensure(data.changedFiles.filter(x=>x.stageAfterBlob!==undefined).length===3 &&
    data.changedFiles.every(x=>guarded.has(x.path)
      ? SHA.test(x.stageAfterBlob??"")
      : x.stageAfterBlob===undefined),
    "missing or unreviewed Stage-specific after-blobs");
  const expectedNew=[APP_PREFIX+"exercise-catalog-options.ts",
    APP_PREFIX+"exercise-catalog-options-ui.ts"];
  ensure(expectedNew.every(p=>data.newFiles.some(x=>x.path===p)),
    "new source file set differs");
  return data;
}
/** Returns BOTH isolated source roots ONLY when keepBuild=true.
 * Caller must cleanup explicitly even after a later deployment failure.
 */
export async function assembleUlcT29DualFeature({keepBuild=false}={}){
  ensure(typeof keepBuild==="boolean","keepBuild invalid");
  const manifest=validManifest(JSON.parse(await readFile(MANIFEST,"utf8")));
  const patchBytes=await readFile(manifest.patchPath);
  ensure(blob(patchBytes)===manifest.patchBlob,"reviewed patch file hash mismatch");
  const paths=[...patchBytes.toString("utf8").matchAll(/^diff --git a\/(\S+) b\/(\S+)$/gm)];
  ensure(paths.length===14&&paths.every(([_,a,b])=>a===b)&&
    paths.every(([_,a])=>manifest.changedFiles.some(x=>x.path===a)),
    "reviewed patch touches unapproved source files");
  ensure(!patchBytes.toString("utf8").includes("new file mode")&&
    !patchBytes.toString("utf8").includes("deleted file mode")&&
    !patchBytes.toString("utf8").includes("rename from "),
    "reviewed patch may modify only fixed existing source");
  const root=await realpath(await mkdtemp(join(tmpdir(),"ulc-t29-feature-worktree-")));
  const stageRoot=join(root,"preview"),productionRoot=join(root,"production");
  let keep=false;
  try{
    // Reconstruct the reviewed historical overlay, not changing canonical app source.
    const stage=await assembleUlcT19StageSource(stageRoot,"b37b30b509baf0b01a6df72d4aa4ea3986223de0");
    const prod=await assembleUlcT23Source(productionRoot,"b37b30b509baf0b01a6df72d4aa4ea3986223de0");
    ensure(stage.patchedStageOnlyFiles===4&&stage.reviewedUiOverlayFiles===3&&
      stage.databaseMigrations===0&&prod.reviewedUiOverlays===3&&
      prod.stageOnlySafetyPatchesApplied===0&&prod.databaseMigrations===0,
      "historical Stage/T23 source proof changed");
    const stageInventory=await inventory(stageRoot),prodInventory=await inventory(productionRoot);
    assert.deepEqual(stageInventory,prodInventory,"historical Stage/Prod inventory differs");
    const stageGuards=new Set(STAGE_ONLY_PATCHES.map(x=>x.path));
    ensure(stageGuards.size===4,"reviewed Stage guard list drift");
    for(const path of prodInventory){
      const p=await readFile(ownedPath(productionRoot,path));
      const s=await readFile(ownedPath(stageRoot,path));
      const guard=STAGE_ONLY_PATCHES.find(g=>g.path===path);
      if(!guard)assert.deepEqual(s,p,"unapproved historic Stage difference: "+path);
      else{
        ensure(blob(p)===guard.originalBlob,"historical Stage guard original changed");
        let text=p.toString("utf8");
        for(const [from,to] of guard.replacements){
          ensure(text.split(from).length===2,"Stage safety guard patch ambiguous");
          text=text.replace(from,()=>to);
        }
        assert.equal(s.toString("utf8"),text,"unapproved Stage guard content");
      }
    }
    for(const file of manifest.changedFiles){
      const guard=STAGE_ONLY_PATCHES.find(g=>g.path===file.path);
      ensure(prodInventory.includes(file.path)&&
        (!guard||typeof file.stageAfterBlob==="string"),
        "reviewed application source missing or unauthorized Stage guard overlap");
      if(guard){
        // Stage has already been proved to be EXACTLY the historical T23
        // source plus approved Stage-only replacements. Reverse-replacing
        // text would be ambiguous: the legitimate Preview function may
        // already contain the same target string. Reuse the attested T23
        // bytes in this disposable worktree only, then restore every guard
        // and its independent Stage-after hash below.
        const path=ownedPath(stageRoot,file.path);
        const original=await readFile(ownedPath(productionRoot,file.path));
        ensure(blob(original)===file.beforeBlob,
          "Stage-only feature source is not exact T23 base");
        let expected=original.toString("utf8");
        for(const [from,to] of guard.replacements){
          ensure(expected.split(from).length===2,"Stage-only guard baseline ambiguous");
          expected=expected.replace(from,()=>to);
        }
        assert.equal((await readFile(path)).toString("utf8"),expected,
          "historical Stage-only guard does not match signed T23 before-patch");
        await writeFile(path,original,{mode:0o644});
      }
      for(const folder of [stageRoot,productionRoot])
        ensure(blob(await readFile(ownedPath(folder,file.path)))===file.beforeBlob,
          "T23 original source blob drift: "+file.path);
    }
    for(const folder of [stageRoot,productionRoot]){
      git(["apply","--check","--whitespace=nowarn",resolve(manifest.patchPath)],folder);
      git(["apply","--whitespace=nowarn",resolve(manifest.patchPath)],folder);
    }
    for(const file of manifest.changedFiles){
      for(const folder of [stageRoot,productionRoot])
        ensure(blob(await readFile(ownedPath(folder,file.path)))===file.afterBlob,
          "T29 after-blob mismatch: "+file.path);
      const guard=STAGE_ONLY_PATCHES.find(g=>g.path===file.path);
      if(guard){
        const path=ownedPath(stageRoot,file.path);
        let source=(await readFile(path)).toString("utf8");
        for(const [from,to] of guard.replacements){
          ensure(source.split(from).length===2,
            "Stage-only guard reapplication ambiguous");
          source=source.replace(from,()=>to);
        }
        ensure(blob(source)===file.stageAfterBlob,
          "reviewed Stage readiness after-blob mismatch: "+file.path);
        await writeFile(path,source,{mode:0o644});
      }
    }
    // Final proof: all FOUR immutable Stage-only guard differences still
    // exist on the full T29 source; no new Stage/Prod drift is allowed.
    for(const guard of STAGE_ONLY_PATCHES){
      const prodText=(await readFile(ownedPath(productionRoot,guard.path))).toString("utf8");
      const stageText=(await readFile(ownedPath(stageRoot,guard.path))).toString("utf8");
      let expected=prodText;
      for(const [from,to] of guard.replacements){
        ensure(expected.split(from).length===2,
          "T29 final Stage guard anchor ambiguous: "+guard.path);
        expected=expected.replace(from,()=>to);
      }
      assert.equal(stageText,expected,"T29 Stage safety guard was weakened: "+guard.path);
    }
    for(const file of manifest.newFiles){
      // K03b: this signed T29 stage reconstruction uses the exact immutable
      // Git blob named by its reviewed manifest, not mutable canonical files.
      const pinned=spawnSync("git",["cat-file","blob",file.afterBlob],
        {encoding:null,maxBuffer:4*1024*1024});
      ensure(!pinned.error&&pinned.status===0&&Buffer.isBuffer(pinned.stdout),
        "historical T29 new source blob unavailable: "+file.path);
      const bytes=pinned.stdout;
      ensure(blob(bytes)===file.afterBlob,
        "historical T29 new source blob mismatch: "+file.path);
      for(const folder of [stageRoot,productionRoot]){
        const dest=ownedPath(folder,file.path);
        await writeFile(dest,bytes,{flag:"wx",mode:0o644});
        ensure(blob(await readFile(dest))===file.afterBlob,"new source readback mismatch");
      }
    }
    const expectedInventory=[...prodInventory,...manifest.newFiles.map(x=>x.path)].sort();
    assert.deepEqual(await inventory(stageRoot),expectedInventory);
    assert.deepEqual(await inventory(productionRoot),expectedInventory);
    for(const path of expectedInventory){
      if(stageGuards.has(path))continue;
      assert.deepEqual(await readFile(ownedPath(stageRoot,path)),
        await readFile(ownedPath(productionRoot,path)),
        "T29 Stage/Prod functional code differs: "+path);
    }
    const proof=Object.freeze({
      featureId:manifest.featureId,sourceBaseReleaseSha:manifest.sourceBaseReleaseSha,
      changedSourceBlobs:manifest.changedFiles.length,newSourceBlobs:manifest.newFiles.length,
      stageOnlyGuardsVerified:stageGuards.size,wholeSourceParity:true,
      databaseMigrations:0,deployApproved:false,
      requiresNewBackendReleasePipeline:true,
      requiresSeparateStageDbGo:true,requiresSeparateProdDbGo:true,
    });
    keep=keepBuild;
    return keep?{...proof,buildRoot:root,stageRoot,productionRoot}:proof;
  }finally{
    if(!keep)await cleanupUlcT29DualBuild({buildRoot:root,stageRoot,productionRoot});
  }
}
