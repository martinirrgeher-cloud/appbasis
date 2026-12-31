/** AP26.N4.1: exact local Git source binding, read-only; no release authority. */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { buildShadowReleasePlan } from "./ulc-linz-release-shadow-plan.mjs";

const SHA=/^[0-9a-f]{40}$/;
const MAX=32*1024*1024;
const stop=(ok,reason)=>{if(!ok)throw Error("ULC Git source STOP: "+reason);};
const decode=bytes=>new TextDecoder("utf-8",{fatal:true,ignoreBOM:true}).decode(bytes);
const objectHash=(kind,bytes)=>createHash("sha1").update(kind+" "+bytes.length+"\0").update(bytes).digest("hex");
const safePath=p=>typeof p==="string" && /^[.a-zA-Z0-9][a-zA-Z0-9_./-]{0,299}$/.test(p) &&
  !p.split("/").some(part=>!part||part==="."||part==="..");
const regular=mode=>mode==="100644"||mode==="100755";

function reader(repositoryDir) {
  stop(typeof repositoryDir==="string"&&repositoryDir.length>0,"repository directory");
  const cwd=realpathSync(repositoryDir);
  // Inherited GIT_DIR, GIT_OBJECT_DIRECTORY, replace refs, lazy-fetch and
  // config overrides must not redirect an exact local source read.
  const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.startsWith("GIT_")));
  Object.assign(env,{GIT_CONFIG_NOSYSTEM:"1",GIT_CONFIG_GLOBAL:"/dev/null",GIT_NO_REPLACE_OBJECTS:"1",
    GIT_NO_LAZY_FETCH:"1",GIT_ALLOW_PROTOCOL:"",GIT_TERMINAL_PROMPT:"0",GIT_OPTIONAL_LOCKS:"0",LC_ALL:"C"});
  const run=(args,input)=>{
    try {return execFileSync("git",["--no-replace-objects","-C",cwd,...args],{
      env,maxBuffer:MAX,stdio:[input===undefined?"ignore":"pipe","pipe","pipe"],input});}
    catch {throw Error("ULC Git source STOP: local Git read failed ("+args[0]+")");}
  };
  const git=(...args)=>run(args);
  stop(decode(git("rev-parse","--show-object-format")).trim()==="sha1","unsupported Git object format");
  const cache=new Map();
  // One bounded binary batch for all needed blobs, rather than a process
  // per migration. Verify type, exact response order, size and object hash.
  function prefetch(kind,ids) {
    for(const sha of ids)stop(typeof sha==="string"&&SHA.test(sha),"object id");
    const pending=[...new Set(ids)].filter(sha=>!cache.has(kind+":"+sha));
    if(!pending.length)return;
    const output=run(["cat-file","--batch"],pending.join("\n")+"\n");
    let offset=0;
    for(const sha of pending) {
      const end=output.indexOf(10,offset);
      stop(end>=offset,"incomplete Git object header");
      const header=/^([0-9a-f]{40}) (blob|tree|commit) ([0-9]+)$/.exec(output.subarray(offset,end).toString("ascii"));
      stop(header&&header[1]===sha&&header[2]===kind,"missing or unexpected Git object");
      const size=Number(header[3]),start=end+1,finish=start+size;
      stop(Number.isSafeInteger(size)&&size>=0&&finish<output.length&&output[finish]===10,"invalid Git object size");
      const bytes=output.subarray(start,finish);
      stop(objectHash(kind,bytes)===sha,"Git object content mismatch");
      cache.set(kind+":"+sha,bytes);
      offset=finish+1;
    }
    stop(offset===output.length,"unexpected extra Git objects");
  }
  function object(kind,sha) {
    prefetch(kind,[sha]);
    return cache.get(kind+":"+sha);
  }
  function records(bytes) {
    if(!bytes.length)return [];
    const value=decode(bytes);
    stop(value.endsWith("\0"),"incomplete Git record stream");
    return value.slice(0,-1).split("\0");
  }
  function snapshot(sourceSha,reportedTreeSha) {
    stop(typeof sourceSha==="string"&&SHA.test(sourceSha)&&typeof reportedTreeSha==="string"&&SHA.test(reportedTreeSha),"exact source and tree SHA required");
    const commit=object("commit",sourceSha);
    const tree=/^tree ([0-9a-f]{40})\n/.exec(commit.toString("utf8"))?.[1];
    stop(tree===reportedTreeSha,"reported tree does not belong to source commit");
    object("tree",tree);
    const entries=new Map(),seen=new Set(),trees=[];
    for(const entry of records(git("ls-tree","-r","-t","-z","--full-tree",tree))){
      const match=/^([0-7]{6}) (blob|commit|tree) ([0-9a-f]{40})\t([^\0]+)$/s.exec(entry);
      stop(match&&!seen.has(match[4]),"invalid tree entry");
      seen.add(match[4]);
      if(match[2]==="tree") {
        stop(match[1]==="040000","invalid subtree mode");
        trees.push(match[3]);
      } else entries.set(match[4],{mode:match[1],type:match[2],sha:match[3]});
    }
    prefetch("tree",trees);
    function blobId(path) {
      stop(safePath(path),"invalid source path");
      const entry=entries.get(path);
      stop(entry?.type==="blob"&&regular(entry.mode),"missing or non-regular source: "+path);
      return entry.sha;
    }
    const prefetchPaths=paths=>prefetch("blob",paths.map(blobId));
    const read=path=>Buffer.from(object("blob",blobId(path)));
    return {tree,entries,read,prefetchPaths,replay:()=>{
      prefetchPaths(["tooling/ulc-linz-schema-replay-manifest.json","apps/ulc-linz/appbasis.database.json"]);
      const manifest=JSON.parse(decode(read("tooling/ulc-linz-schema-replay-manifest.json")));
      const app=JSON.parse(decode(read("apps/ulc-linz/appbasis.database.json")));
      stop(Array.isArray(manifest?.entries),"invalid migration source inventory");
      prefetchPaths(manifest.entries.map(e=>e?.path));
      return {manifest,app,read};
    }};
  }
  function diff(base,next) {
    const changes=[],oldPaths=[],newPaths=[];
    // Compare the entire two flattened immutable trees directly. No merge-base,
    // branch/working-tree state, Git diff config, rename heuristics or pathspec.
    const paths=new Set([...base.entries.keys(),...next.entries.keys()]);
    for(const path of [...paths].sort()){
      const a=base.entries.get(path),b=next.entries.get(path);
      if(a&&b&&a.sha===b.sha&&a.mode===b.mode&&a.type===b.type)continue;
      stop(safePath(path),"unsupported changed path");
      stop((!a||a.type==="blob"&&regular(a.mode))&&(!b||b.type==="blob"&&regular(b.mode)),
        "changed non-regular source: "+path);
      stop(!a||!b||a.mode===b.mode,"changed file mode requires separate review: "+path);
      stop(a||b.mode==="100644","new executable source requires separate review: "+path);
      const status=!a?"A":!b?"D":"M";
      if(a)oldPaths.push(path);
      if(b)newPaths.push(path);
      changes.push({path,status});
    }
    // Validate actual changed blobs, including files with no SQL content.
    base.prefetchPaths(oldPaths);next.prefetchPaths(newPaths);
    return changes.map(change=>change.status==="A"&&change.path.toLowerCase().endsWith(".sql")?
      {...change,content:decode(next.read(change.path))}:change);
  }
  return {snapshot,diff};
}

/**
 * Reported identities are still untrusted with respect to the production
 * receipt, build, target and schema digests. Only source material is obtained
 * from exact local Git objects; caller cannot substitute diff or SQL readers.
 * A subsequent controlled checkout and authenticated external evidence are
 * required. Never authorizes a release.
 */
export function buildGitBoundShadowPlan({repositoryDir,baseline,candidate}) {
  const local=reader(repositoryDir);
  const old=local.snapshot(baseline?.sourceSha,baseline?.treeSha);
  const next=local.snapshot(candidate?.sourceSha,candidate?.treeSha);
  const changes=local.diff(old,next);
  const plan=buildShadowReleasePlan({baseline,candidate,baselineReplay:old.replay(),candidateReplay:next.replay(),changes});
  return Object.freeze({format:"ulc-release-git-source-v1",plan,changedFileCount:changes.length,
    localGitSourceBound:true,receiptAuthenticated:false,buildAuthenticated:false,
    allowsRelease:false,deploymentAuthorized:false});
}
