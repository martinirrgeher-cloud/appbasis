/** T11 fail-closed live pilot delta; not a generic production deployment. */
import { spawnSync } from "node:child_process";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { resolve, dirname, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { requireCurrentUlcLinzCloudflareDeployment } from "./ulc-linz-cloudflare-current-deployment.mjs";

const PATH="releases/ulc-linz/bc-live/t11-documentation-20261204.json";
const LIVE="releases/ulc-linz/current-live.json";
const WORKER="appbasis-ulc-linz-production";
const TAG="ulc-linz-production-runtime-v1";
const SOURCE_SHA="3b1b4a16088d60d185e9f89ca226b66c070cbb48";
// Immutable SHA which annotated the sole already-uploaded (not deployed) version in run #47413435596.
const RESUME_UPLOADED_SHA="79532a782c2b5898c5f85336c7b09bf38d0b95c8";
const SHA=/^[a-f0-9]{40}$/;
const HEX64=/^[a-f0-9]{64}$/;
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const ANNOTATION=/^AppBasis ulc-linz production runtime ([a-f0-9]{40}) auth-hmac:([a-f0-9]{64}) origin-hmac:([a-f0-9]{64})$/;
const CI_OVERLAY=new Set([
 ".github/workflows/ci.yml",
 ".github/workflows/ulc-linz-t11-live-documentation-release.yml",
 "releases/ulc-linz/bc-live/t11-documentation-20261204.json",
 "tooling/ulc-linz-t11-live-release.mjs",
 "tooling/ulc-linz-t11-live-release.test.mjs",
 "tooling/ulc-linz-t11-live-release-workflow.test.mjs",
 "tooling/ci-exact-head-contract.test.mjs",
 "docs/ULC-LINZ-T11-LIVE-RELEASE.md"
]);
function must(ok,message){if(!ok)throw new Error("T11 live release denied: "+message);}
function exact(x,keys){return x!==null&&typeof x==="object"&&!Array.isArray(x)&&
 JSON.stringify(Object.keys(x).sort())===JSON.stringify([...keys].sort());}
function git(args,{cwd=process.cwd(),buffer=false}={}){
 const r=spawnSync("git",args,{cwd,encoding:buffer?null:"utf8",maxBuffer:32*1024*1024});
 must(!r.error&&r.status===0,"git command or immutable source unavailable: "+args[0]);
 return buffer?r.stdout:String(r.stdout).trim();
}
function immutableBlob(commit,path){return git(["rev-parse",commit+":"+path]);}
export function validateT11LivePlan(plan,live){
 must(exact(plan,["schemaVersion","releaseId","category","worker","reviewedSourceSha","expectedLive",
   "reviewedSource","reviewedTests","approval","migration","publicIngress",
   "unreviewedRuntimeFiles","privateMedia","oldRestorePromotion","status"]),"plan shape drift");
 must(plan.schemaVersion===1&&plan.releaseId==="t11-documentation-20261204"&&
  plan.category==="B-C-runtime-database-authorization"&&plan.worker===WORKER&&
  plan.reviewedSourceSha===SOURCE_SHA&&plan.publicIngress==="preserve-existing-workers-dev-on"&&
  plan.unreviewedRuntimeFiles==="deny"&&plan.privateMedia==="disabled"&&
  plan.oldRestorePromotion==="denied"&&
  plan.status==="proposed-preflight-first-no-automatic-deploy","release scope drift");
 must(exact(plan.expectedLive,["versionId","annotationSha","sourceBaseSha","uiCommitSha","uiBlobSha"]),"live lineage shape drift");
 must(exact(live,["schemaVersion","worker","versionId","annotationSha","sourceBaseSha","uiCommitSha","proof"])&&
  live.schemaVersion===1&&live.worker===WORKER&&
  Object.entries(plan.expectedLive).filter(([k])=>k!=="uiBlobSha").every(([k,v])=>live[k]===v)&&
  plan.expectedLive.versionId==="6e2c503d-a368-4f0c-8a76-b66098326964"&&
  plan.expectedLive.sourceBaseSha==="763f1f8e96a78e48f9d4e5a82280587e6f722d7a"&&
  plan.expectedLive.uiBlobSha==="864a2c1fea8732af1e96667bb058804bceac590a",
  "current-live.json drift or previously approved pilot version changed");
 must(exact(plan.approval,["decision","issue","commentId"])&&
  plan.approval.decision==="go"&&plan.approval.issue===716&&plan.approval.commentId===7415211652,
  "unverified T11 operator release GO");
 must(exact(plan.migration,["id","database","neonProject","observedSchema","recordedIssueCommentId"])&&
  plan.migration.id==="14e703a4-019d-4c27-91cb-b527a62c4f7d"&&
  plan.migration.database==="neondb"&&plan.migration.neonProject==="bold-dew-01343606"&&
  plan.migration.observedSchema==="nullable-provenance-pair-check"&&
  plan.migration.recordedIssueCommentId===7415857712,"wrong database migration attestation");
 must(Array.isArray(plan.reviewedSource)&&plan.reviewedSource.length===12&&
  Array.isArray(plan.reviewedTests)&&plan.reviewedTests.length===8,"not the exact selected T11 file set");
 const wanted=new Set([
  "apps/ulc-linz/worker/postgres.ts",
  "apps/ulc-linz/worker/training-documentation-group-scope.ts",
  "apps/ulc-linz/worker/training-documentation-http.ts",
  "apps/ulc-linz/worker/training-documentation-service.ts",
  "apps/ulc-linz/worker/training-documentation-ui.ts",
  "apps/ulc-linz/worker/training-documentation-write-actor.ts",
  "modules/training-documentation/src/postgres-repository.ts",
  "modules/training-documentation/src/repository.ts",
  "modules/training-documentation/src/training-documentation.ts",
  "modules/training-documentation/appbasis.module.json",
  "modules/training-documentation/migrations/0002_unplanned_training_documentation.sql",
  "apps/ulc-linz/appbasis.database.json"
 ]);
 const testWanted=new Set([
 "apps/ulc-linz/test/training-documentation-group-scope.test.ts",
 "apps/ulc-linz/test/training-documentation-write-actor.test.ts",
 "apps/ulc-linz/test/training-documentation-ui.test.ts",
 "apps/ulc-linz/test/training-documentation-service.test.ts",
 "modules/training-documentation/test/training-documentation.test.ts",
 "modules/training-documentation/test/unplanned-documentation.postgres.e2e.ts",
 "apps/ulc-linz/test/permission-independent-signout-ui.test.ts",
 "apps/ulc-linz/test/worker.test.ts"
 ]);
 for(const [refs,expected] of [[plan.reviewedSource,wanted],[plan.reviewedTests,testWanted]]){
  const found=new Set();
  for(const x of refs){
   must(exact(x,["path","gitBlobSha"])&&expected.has(x.path)&&SHA.test(x.gitBlobSha)&&
    !found.has(x.path),"unexpected reviewed path, checksum, or duplicate");
   found.add(x.path);
  }
  must(found.size===expected.size,"reviewed file absent");
 }
 return Object.freeze({releaseId:plan.releaseId,sourceSha:SOURCE_SHA,sourceCount:12,testCount:8});
}
export async function loadT11LivePlan(){
 const [plan,live]=await Promise.all([readFile(resolve(PATH),"utf8").then(JSON.parse),
  readFile(resolve(LIVE),"utf8").then(JSON.parse)]);
 validateT11LivePlan(plan,live);return {plan,live};
}
export function verifyT11GitEvidence(plan,live,headSha=git(["rev-parse","HEAD"])){
 validateT11LivePlan(plan,live);
 must(SHA.test(headSha),"invalid candidate head");
 git(["cat-file","-e",SOURCE_SHA+"^{commit}"]);
 git(["cat-file","-e",live.sourceBaseSha+"^{commit}"]);
 git(["cat-file","-e",live.uiCommitSha+"^{commit}"]);
 for(const sha of [SOURCE_SHA,live.sourceBaseSha,live.uiCommitSha]) git(["merge-base","--is-ancestor",sha,headSha]);
 must(immutableBlob(live.uiCommitSha,"apps/ulc-linz/worker/ui.ts")===plan.expectedLive.uiBlobSha,
  "deployed UI source version mismatch");
 for(const x of [...plan.reviewedSource,...plan.reviewedTests])
   must(immutableBlob(SOURCE_SHA,x.path)===x.gitBlobSha,"T11 pinned blob drift: "+x.path);
 const since=git(["diff","--name-only",SOURCE_SHA,headSha]).split("\n").filter(Boolean);
 must(since.every(path=>CI_OVERLAY.has(path)),"post-T11 source changed outside release-tooling-only allowlist");
 return Object.freeze({sourceSha:SOURCE_SHA,sourceCount:plan.reviewedSource.length,
  testCount:plan.reviewedTests.length,reviewOnlyDelta:true});
}
export async function assembleT11LiveSource(plan,live,buildRoot,headSha=git(["rev-parse","HEAD"])){
 verifyT11GitEvidence(plan,live,headSha);
 const root=resolve(buildRoot);
 must(typeof buildRoot==="string"&&buildRoot.startsWith("/")&&root!==resolve(process.cwd())&&
  root.startsWith("/"),"build must use a separate isolated absolute path");
 git(["worktree","add","--detach",root,live.sourceBaseSha]);
 const copied=new Set();
 const entries=[{path:"apps/ulc-linz/worker/ui.ts",commit:live.uiCommitSha,
     gitBlobSha:plan.expectedLive.uiBlobSha},
  ...[...plan.reviewedSource,...plan.reviewedTests].map(x=>({...x,commit:SOURCE_SHA}))];
 for(const x of entries){
  must(!copied.has(x.path),"duplicate overlay file");
  copied.add(x.path);
  const target=resolve(root,x.path);
  must(target.startsWith(root+sep),"path outside isolated source");
  const content=git(["show",x.commit+":"+x.path],{buffer:true});
  await mkdir(dirname(target),{recursive:true});
  await writeFile(target,content,{mode:0o644});
  must(git(["hash-object",target])===x.gitBlobSha,"copied file SHA changed: "+x.path);
 }
 const tracked=git(["-C",root,"diff","--name-only"]).split("\n").filter(Boolean);
 const untracked=git(["-C",root,"ls-files","--others","--exclude-standard"]).split("\n").filter(Boolean);
 must([...tracked,...untracked].every(path=>copied.has(path)),
  "isolated build has unauthorized source or untracked file");
 must(untracked.includes("apps/ulc-linz/worker/training-documentation-group-scope.ts"),
  "new security scope file is missing");
 return Object.freeze({buildRoot:root,sourceSha:SOURCE_SHA,
  filesCopied:copied.size,liveUiPreserved:true,unreviewedSourceChanges:false});
}
export function verifyT11LiveCloudflareState({
 workerResponse,scriptsResponse,versionsResponse,deploymentsResponse,authHmac,originHmac,
 releaseSha,phase,live,plan
}){
 validateT11LivePlan(plan,live);
 must(HEX64.test(authHmac)&&HEX64.test(originHmac)&&SHA.test(releaseSha)&&
  ["preflight","uploaded","deployed","resume","resumed"].includes(phase),"fingerprint, release SHA or phase invalid");
 const worker=workerResponse?.result;
 must(workerResponse?.success===true&&worker?.name===WORKER&&
  worker?.subdomain?.enabled===true&&worker?.subdomain?.previews_enabled===false&&
  Array.isArray(worker?.references?.domains)&&worker.references.domains.length===0,
  "existing public pilot ingress drift; never turn workers.dev off");
 must(scriptsResponse?.success===true&&Array.isArray(scriptsResponse?.result),"script inventory malformed");
 const s=scriptsResponse.result.filter(v=>v?.id===WORKER);
 must(s.length===1&&(s[0].routes===undefined||s[0].routes===null||
  (Array.isArray(s[0].routes)&&s[0].routes.length===0)),"public Worker route drift");
 must(versionsResponse?.success===true&&Array.isArray(versionsResponse?.result),"Worker versions malformed");
 const versions=versionsResponse.result;
 const original=versions.filter(v=>v?.id===live.versionId);
 must(original.length===1&&original[0]?.annotations?.["workers/tag"]===TAG&&
  original[0]?.annotations?.["workers/message"]===
   "AppBasis ulc-linz production runtime "+live.annotationSha+" auth-hmac:"+authHmac+
   " origin-hmac:"+originHmac,"live source annotation or auth/origin mismatch");
 const targetSourceSha=(phase==="resume"||phase==="resumed")?RESUME_UPLOADED_SHA:releaseSha;
 const targetMessage="AppBasis ulc-linz production runtime "+targetSourceSha+
  " auth-hmac:"+authHmac+" origin-hmac:"+originHmac;
 const next=versions.filter(v=>v?.annotations?.["workers/message"]===targetMessage);
 must(next.length<2,"duplicate uploaded T11 version");
 const current=requireCurrentUlcLinzCloudflareDeployment(deploymentsResponse?.result?.deployments,
  {label:"T11 existing-live production deployment"});
 must(deploymentsResponse?.success===true,"deployment inventory invalid");
 if(phase==="preflight"){
  must(next.length===0,"T11 target already uploaded; abort rather than blindly retry");
  must(current.version?.version_id===live.versionId,"active pilot version differs from pinned live record");
  return Object.freeze({phase,previousVersion:live.versionId,targetVersion:null,
   preserveExistingPilot:true,providerWriteAuthorized:false});
 }
 must(next.length===1&&UUID.test(next[0].id)&&
  next[0].annotations?.["workers/tag"]===TAG,"T11 uploaded version proof is absent");
 const wanted=(phase==="deployed"||phase==="resumed")?next[0].id:live.versionId;
 must(current.version?.version_id===wanted,"unexpected active version or traffic split");
 return Object.freeze({phase,previousVersion:live.versionId,targetVersion:next[0].id,
  preserveExistingPilot:true,providerWriteAuthorized:false});
}
async function cli(){
 const [mode,...args]=process.argv.slice(2);
 const {plan,live}=await loadT11LivePlan();
 if(mode==="plan"){
  console.log(JSON.stringify({releaseId:plan.releaseId,verify:verifyT11GitEvidence(plan,live)}));return;
 }
 if(mode==="source"&&args.length===1){
  console.log(JSON.stringify(await assembleT11LiveSource(plan,live,args[0])));return;
 }
 if(mode==="state"&&args.length===5){
  const [phase,...paths]=args;
  const [workerResponse,scriptsResponse,versionsResponse,deploymentsResponse]=
   await Promise.all(paths.map(p=>readFile(resolve(p),"utf8").then(JSON.parse)));
  console.log(JSON.stringify(verifyT11LiveCloudflareState({workerResponse,scriptsResponse,
   versionsResponse,deploymentsResponse,phase,authHmac:process.env.AUTH_SECRET_FINGERPRINT,
   originHmac:process.env.PILOT_ORIGIN_FINGERPRINT,releaseSha:process.env.GITHUB_SHA,live,plan})));return;
 }
 throw new Error("Usage: T11-live <plan|source ABSOLUTE_PATH|state PHASE WORKER SCRIPTS VERSIONS DEPLOYMENTS>");
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 cli().catch(e=>{console.error(e instanceof Error?e.message:"T11 live release invalid");process.exitCode=1;});
}
