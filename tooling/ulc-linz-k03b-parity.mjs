#!/usr/bin/env node
/**
 * K03b: offline reconstruction and byte parity of the signed P05 source.
 *
 * node tooling/ulc-linz-k03b-parity.mjs
 * node tooling/ulc-linz-k03b-parity.mjs --compare /path/to/canonical/root
 * node tooling/ulc-linz-k03b-parity.mjs --export /new/temporary/output/root
 *
 * --compare fails on any changed, missing or extra source file.
 * --export creates a new, non-existing temporary tree containing only
 * ULC Worker and test source files. It does not modify the repository.
 *
 * This never deploys, makes provider calls, reads DB secrets, or changes
 * Stage or Production. The signed P05 assembler is used read-only.
 */
import {createHash} from "node:crypto";
import {access,copyFile,lstat,mkdir,readFile,readdir,realpath} from "node:fs/promises";
import {basename,dirname,join,parse,relative,resolve,sep} from "node:path";
import {fileURLToPath} from "node:url";
import {assembleP05StageCandidate,cleanupP05StageCandidate,
  P05_REVISION} from "./ulc-linz-p05-stage-candidate.mjs";

// SHA-256 candidateDigest from the previously signed-equivalent P05 offline run.
// A historical assembler may not silently change as the canonical source evolves.
const EXPECTED_P05_CANDIDATE_DIGEST="2a125e7078132b06203c2222c8a8064f36466497bf66441ed05d841ce9dcafeb";
const SOURCE_DIRS=Object.freeze([
  "apps/ulc-linz/worker",
  "apps/ulc-linz/test",
]);
const sha256=bytes=>createHash("sha256").update(bytes).digest("hex");
function containedBy(target,base){
  const rel=relative(base,target);
  return rel==="" || (rel!==".." && !rel.startsWith(".."+sep));
}
/** Reject symlinks in every *existing* directory component, including
 * start directories and parents of not-yet-created export roots. */
export async function assertDirectoryAncestors(path,{allowMissing=false}={}){
  const absolute=resolve(path),root=parse(absolute).root;
  let next=root,missing=false;
  for(const segment of absolute.slice(root.length).split(sep).filter(Boolean)){
    next=join(next,segment);
    if(missing)continue;
    try{
      const meta=await lstat(next);
      if(meta.isSymbolicLink() || !meta.isDirectory())
        throw Error("K03b STOP: symlink or non-directory in path: "+next);
    }catch(error){
      if(allowMissing && error.code==="ENOENT"){missing=true;continue;}
      throw error;
    }
  }
}
/** Resolve the longest existing ancestor without ever traversing a symlink.
 * The remainder is a new path and is not dereferenced. */
export async function projectedPhysicalDirectory(path){
  let existing=resolve(path);
  const suffix=[];
  while(true){
    try{return resolve(await realpath(existing),...suffix.reverse());}
    catch(error){
      if(error.code!=="ENOENT")throw error;
      const parent=dirname(existing);
      if(parent===existing)throw Error("K03b STOP: no existing output ancestor");
      suffix.push(basename(existing));
      existing=parent;
    }
  }
}


export async function sourcePaths(root){
  await assertDirectoryAncestors(root);
  const paths=[];
  async function visit(name){
    for(const entry of (await readdir(join(root,name),{withFileTypes:true}))
      .sort((a,b)=>a.name.localeCompare(b.name,"en"))){
      const path=name+"/"+entry.name;
      if(entry.isDirectory())await visit(path);
      else if(entry.isFile())paths.push(path);
      else throw Error("K03b STOP: unsupported source entry: "+path);
    }
  }
  for(const name of SOURCE_DIRS){
    await assertDirectoryAncestors(join(root,name));
    await visit(name);
  }
  return paths.sort();
}
async function digestTree(root,paths){
  const entries=[];
  for(const path of paths){
    const bytes=await readFile(join(root,path));
    entries.push({path,bytes:bytes.length,sha256:sha256(bytes)});
  }
  return entries;
}
function argsFrom(argv){
  if(argv.length===0)return {mode:"manifest"};
  if(argv.length===2 && argv[1] && ["--compare","--export"].includes(argv[0]))
    return {mode:argv[0].slice(2),root:resolve(argv[1])};
  throw Error("usage: node tooling/ulc-linz-k03b-parity.mjs [--compare|--export ABSOLUTE_ROOT]");
}
async function assertFreshDirectory(path){
  try{await access(path);throw Error("K03b STOP: output already exists: "+path);}
  catch(error){if(error.code!=="ENOENT")throw error;}
  await mkdir(path,{recursive:true});
}
export async function exportTree(from,to,files){
  // Validate *before* any filesystem mutation: a lexical test alone is
  // bypassable when a parent of the export directory is a symlink.
  await assertDirectoryAncestors(from);
  await assertDirectoryAncestors(to,{allowMissing:true});
  const physicalSource=await realpath(from);
  const physicalTarget=await projectedPhysicalDirectory(to);
  if(containedBy(resolve(to),resolve(from)) ||
     containedBy(physicalTarget,physicalSource))
    throw Error("K03b STOP: export target inside assembled source");
  await assertFreshDirectory(to);
  await assertDirectoryAncestors(to);
  if((await realpath(to))!==physicalTarget)
    throw Error("K03b STOP: export root changed during validation");
  for(const path of files){
    await mkdir(dirname(join(to,path)),{recursive:true});
    await copyFile(join(from,path),join(to,path));
  }
}

async function main(){
const options=argsFrom(process.argv.slice(2));
const candidate=await assembleP05StageCandidate({keepBuild:true});
try{
  if(candidate.candidateRevision!==P05_REVISION ||
    candidate.candidateDigest!==EXPECTED_P05_CANDIDATE_DIGEST ||
    candidate.providerWrites!==0 || candidate.databaseMigrations!==0 ||
    candidate.deployApproved!==false ||
    candidate.requiresSeparateStageWorkerGo!==true ||
    candidate.requiresSeparateProductionPermissionGo!==true){
    throw Error("K03b STOP: reconstructed P05 Stage safety contract differs");
  }
  const paths=await sourcePaths(candidate.stageRoot);
  if(paths.length<9)throw Error("K03b STOP: incomplete ULC source tree");
  const stage=await digestTree(candidate.stageRoot,paths);
  const manifest={
    schemaVersion:2,source:"P05 assembled offline",
    revision:candidate.candidateRevision,candidateDigest:candidate.candidateDigest,
    productionModified:false,
    sourceDirectories:SOURCE_DIRS,
    files:stage,
  };
  if(options.mode==="compare"){
    const otherPaths=await sourcePaths(options.root);
    const missing=paths.filter(path=>!otherPaths.includes(path));
    const extra=otherPaths.filter(path=>!paths.includes(path));
    const shared=paths.filter(path=>otherPaths.includes(path));
    const other=await digestTree(options.root,shared);
    const otherByPath=new Map(other.map(file=>[file.path,file]));
    const mismatch=stage.filter(entry=>otherByPath.has(entry.path) &&
      otherByPath.get(entry.path).sha256!==entry.sha256)
      .map(entry=>entry.path);
    manifest.comparison={sourceFiles:paths.length,byteIdentical:
      missing.length===0&&extra.length===0&&mismatch.length===0,
      missingPaths:missing,extraPaths:extra,mismatchedPaths:mismatch};
    if(!manifest.comparison.byteIdentical)process.exitCode=1;
  }else if(options.mode==="export"){
    await exportTree(candidate.stageRoot,options.root,paths);
    const exported=await digestTree(options.root,paths);
    if(stage.some((entry,i)=>entry.sha256!==exported[i].sha256))
      throw Error("K03b STOP: exported source digest mismatch");
    manifest.exportedFiles=paths.length;
    manifest.exportVerified=true;
    // Audit the entire assembled source against the actual tracked source
    // checkout. This inventories precisely what still needs consolidation.
    const checkoutRoot=resolve(dirname(fileURLToPath(import.meta.url)),"..");
    const checkoutPaths=await sourcePaths(checkoutRoot);
    const checkout=await digestTree(checkoutRoot,checkoutPaths);
    const checkoutByPath=new Map(checkout.map(file=>[file.path,file]));
    const assembledByPath=new Map(stage.map(file=>[file.path,file]));
    const addedInStage=paths.filter(path=>!checkoutByPath.has(path));
    const missingFromStage=checkoutPaths.filter(path=>!assembledByPath.has(path));
    const modifiedInStage=stage.filter(file=>checkoutByPath.has(file.path) &&
      checkoutByPath.get(file.path).sha256!==file.sha256).map(file=>file.path);
    manifest.checkoutDelta={checkoutSourceFiles:checkoutPaths.length,
      assembledSourceFiles:paths.length,addedInStage,missingFromStage,
      modifiedInStage,allByteIdentical:addedInStage.length===0 &&
        missingFromStage.length===0 && modifiedInStage.length===0};
  }
  process.stdout.write(JSON.stringify(manifest,null,2)+"\n");
}finally{
  await cleanupP05StageCandidate(candidate);
}
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url))
  await main();
