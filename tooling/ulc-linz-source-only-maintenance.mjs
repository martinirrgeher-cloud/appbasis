import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";

const ROOT=resolve(fileURLToPath(new URL("../",import.meta.url)));
const SHA=/^[a-f0-9]{40}$/;
const TEST=/^(?:tooling\/(?:[A-Za-z0-9._/-]+\.)?test\.mjs|(?:apps|modules|packages)\/[A-Za-z0-9._/-]+\/test\/[A-Za-z0-9._/-]+\.test\.[cm]?[jt]sx?)$/;
const DOC=/^docs\/[A-Za-z0-9._/-]+\.md$/;
const SOURCE_SAFE=/^(?:tooling\/fixtures\/[A-Za-z0-9._/-]+\.test\.[cm]?[jt]sx?)$/;
const BLOCKED=/(?:^|[-_/.])(?:\.env|secrets?|credentials?|private[-_]?key|production|retention|privacy|migration|restore|backup)(?:[-_/.]|$)/i;
const NO_TRAVERSAL=(s)=>typeof s==="string"&&!s.includes("..")&&!s.startsWith("/")&&!s.includes("\\")&&s.length>0;

export function classifySourceOnly({changes,baseSha,headSha}={}){
  if(!SHA.test(baseSha||"")||!SHA.test(headSha||"")||baseSha===headSha||
    !Array.isArray(changes)||changes.length<1||changes.length>150){
    return Object.freeze({classification:"BLOCKED",reason:"invalid source SHA or diff"});
  }
  const paths=changes.map(x=>x.path);
  if(new Set(paths).size!==paths.length||changes.some(x=>
    !NO_TRAVERSAL(x.path)||!/^[AMD]$/.test(x.status||""))){
    return Object.freeze({classification:"BLOCKED",reason:"unsafe or ambiguous path/status"});
  }
  // A low-similarity rename may appear as deletion plus addition.
  // Never treat that combination as automatically source-only.
  if(changes.some(x=>x.status==="A")&&changes.some(x=>x.status==="D")){
    return Object.freeze({classification:"PROTECTED_REVIEW",reason:"mixed add/delete could be an undetected rename"});
  }
  const prohibited=changes.filter(x=>BLOCKED.test(x.path));
  if(prohibited.length>0)return Object.freeze({classification:"PROTECTED_REVIEW",reason:"privacy, retention, backup or production source needs its own security gate",count:prohibited.length});
  const executable=changes.filter(x=>!(DOC.test(x.path)||TEST.test(x.path)||SOURCE_SAFE.test(x.path)));
  if(executable.length>0)return Object.freeze({classification:"PROTECTED_REVIEW",reason:"workflow, runner, package scripts, runtime, configuration or SQL code changed",count:executable.length});
  const testDeletes=changes.filter(x=>x.status==="D"&&!DOC.test(x.path));
  return Object.freeze({
    classification:"SOURCE_ONLY_CANDIDATE",
    files:changes.length,testDeletions:testDeletes.length,
    requiresIndependentReview:true,requiresFullCIPass:true,
    requiresTestCoverageProof:testDeletes.length>0,
    releasesProduction:false,
    description:"Only a source review candidate. No production attestation or Worker release, and no bypass of next V2 release source-chain admission."
  });
}
export const supportedEventName=name=>name==="pull_request"||name==="push";
export function eventRange(event,checkedOutSha){
  const baseSha=event?.pull_request?.base?.sha||event?.before;
  const headSha=event?.pull_request?.head?.sha||event?.after;
  if(!SHA.test(baseSha||"")||!SHA.test(headSha||"")||
    headSha!==checkedOutSha)throw Error("GitHub event SHA is missing or checkout differs");
  return {baseSha,headSha};
}
export function parseNameStatus(stdout){
  return stdout.split("\n").filter(Boolean).map(line=>{
    const cells=line.split("\t");
    if(cells.length===3&&/^[RC][0-9]{0,3}$/.test(cells[0])){
      return {status:cells[0],previousPath:cells[1],path:cells[2]};
    }
    if(cells.length===2&&/^[A-Z]$/.test(cells[0])){
      return {status:cells[0],path:cells[1]};
    }
    // Truly malformed Git output still fails CI. A valid rename is only
    // advisory-blocked, not a reason to interrupt unrelated CI jobs.
    throw Error("malformed Git name-status output");
  });
}
export function gitDiff(baseSha,headSha,cwd=ROOT){
  if(!SHA.test(baseSha||"")||!SHA.test(headSha||""))throw Error("exact two SHA required");
  const stdout=execFileSync("git",["diff","--name-status","--find-renames",baseSha+".."+headSha],
    {cwd,encoding:"utf8",maxBuffer:8*1024*1024});
  return parseNameStatus(stdout);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  let baseSha,headSha;
  if(process.argv.includes("--event")){
    if(!supportedEventName(process.env.GITHUB_EVENT_NAME)){
      console.log("Source-only advisory: unsupported event skipped (no PR/push diff)");
    }else if(!process.env.GITHUB_EVENT_PATH){
      throw Error("GitHub PR/push event payload missing");
    }else{
      const event=JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH,"utf8"));
      const checkedOutSha=execFileSync("git",["rev-parse","HEAD"],
        {cwd:ROOT,encoding:"utf8"}).trim();
      ({baseSha,headSha}=eventRange(event,checkedOutSha));
    }
  }else [baseSha,headSha]=process.argv.slice(2);
  if(baseSha&&headSha){
    const result=classifySourceOnly({changes:gitDiff(baseSha,headSha),baseSha,headSha});
    console.log(JSON.stringify(result,null,2));
    // Advisory by default: classification never skips CI or changes deployment rights.
    if(process.argv.includes("--require-source-only")&&result.classification!=="SOURCE_ONLY_CANDIDATE")process.exitCode=1;
  }else if(!process.argv.includes("--event")){
    console.error("Usage: node tooling/ulc-linz-source-only-maintenance.mjs BASE_SHA HEAD_SHA [--require-source-only]");
    process.exitCode=2;
  }
}
