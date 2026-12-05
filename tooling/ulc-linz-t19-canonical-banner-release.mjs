/**
 * T19 – Canonical production banner: exact existing T18 protected Worker,
 * two reviewed UI-runtime files and a test. NO GENERIC MAIN DEPLOY.
 */
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve, dirname, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { assembleUlcT18Source, verifyUlcT18SourceHead } from "./ulc-linz-t18-user-admin-release.mjs";
import { loadT11LivePlan, validateT11LivePlan } from "./ulc-linz-t11-live-release.mjs";
import { requireCurrentUlcLinzCloudflareDeployment } from "./ulc-linz-cloudflare-current-deployment.mjs";

export const T15_LIVE_SOURCE_SHA="b45d8b2a4e60d855ef4dfa07bbe832b6ee3f21be";
export const T16_LIVE_SOURCE_SHA="57d3580b9aebbeb9b66ca9a785644844b66caeeb";
export const T17_LIVE_SOURCE_SHA="ac1de62f91df4ac5d40f04e068ffc609d9c5ef8f";
export const T18_LIVE_SOURCE_SHA="125ce69f35340a47f60c2c6ca2280c752133e375";
export const REVIEWED_ENV_SOURCE_SHA="851f2c8a3c820927aa40bec30350bda073f27953";
export const T14_LIVE_SOURCE_SHA="56b6d3ac8cf538466810c7e1ec073e3ee97f227c";
export const T13_LIVE_SOURCE_SHA="64f1a1358cbbf651e174f0068ba36d96fda5fab4";
export const T11_UPLOADED_SOURCE_SHA="79532a782c2b5898c5f85336c7b09bf38d0b95c8";
export const RELEASE_ID="t19-canonical-production-indicator-20261205";
const WORKER="appbasis-ulc-linz-production";
const TAG="ulc-linz-production-runtime-v1";
const SHA=/^[a-f0-9]{40}$/;
const HEX64=/^[a-f0-9]{64}$/;
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;

export const OVERLAY_FILES=Object.freeze([
  Object.freeze({path:"apps/ulc-linz/worker/ui.ts",source:"releases/ulc-linz/t19/reviewed-t18-ui-environment.ts",hash:"2547f5a1f8e9c1c1f7400f0f21247003346c3b02",kind:"runtime"}),
  Object.freeze({path:"apps/ulc-linz/worker/environment-indicator-ui.ts",hash:"e475a15c40b5072a1db7eda6667d28ac2818b144",kind:"runtime"}),
  Object.freeze({path:"releases/ulc-linz/t19/reviewed-t18-ui-environment.ts",hash:"2547f5a1f8e9c1c1f7400f0f21247003346c3b02",kind:"support"}),
  Object.freeze({path:"apps/ulc-linz/test/environment-indicator-ui.test.ts",hash:"f213fca639a277471d93752944e5e8ce329c949f",kind:"test"}),
]);

function must(ok,reason) { if(!ok) throw new Error("ULC T19 release denied: "+reason); }
function git(args,{binary=false}={}) {
 const x=spawnSync("git",args,{encoding:binary?null:"utf8",maxBuffer:32*1024*1024});
 must(!x.error&&x.status===0,"git unavailable or immutable source invalid");
 return binary?x.stdout:String(x.stdout).trim();
}
function hashBlob(bytes) {
 return createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex");
}
function safeFile(root,path) {
 const abs=resolve(root,path);
 must(abs.startsWith(resolve(root)+sep),"path escapes isolated build");
 return abs;
}
function sourceCommit(entry,head) {
 return entry.kind==="support" || entry.path==="apps/ulc-linz/worker/ui.ts" ? head : REVIEWED_ENV_SOURCE_SHA;
}
export function verifyUlcT19SourceHead(head=git(["rev-parse","HEAD"])) {
 must(SHA.test(head),"head invalid");
 verifyUlcT18SourceHead(head);
 for(const sha of [T18_LIVE_SOURCE_SHA,REVIEWED_ENV_SOURCE_SHA]) {
  git(["cat-file","-e",sha+"^{commit}"]);
  git(["merge-base","--is-ancestor",sha,head]);
 }
 must(OVERLAY_FILES.length===4 &&
  OVERLAY_FILES.filter(x=>x.kind==="runtime").length===2 &&
  OVERLAY_FILES.filter(x=>x.kind==="test").length===1 &&
  OVERLAY_FILES.filter(x=>x.kind==="support").length===1,
  "unreviewed or missing UI changes");
 must(new Set(OVERLAY_FILES.map(x=>x.path)).size===OVERLAY_FILES.length,"duplicate reviewed file");
 for(const entry of OVERLAY_FILES) {
  must(SHA.test(entry.hash),"invalid reviewed blob");
  must(git(["rev-parse",sourceCommit(entry,head)+":"+(entry.source||entry.path)])===entry.hash,
   "reviewed blob changed: "+entry.path);
 }
 // T18's actual ui.ts is historically versioned, not main's 2026-12-05 UI.
 const t18Ui=git(["show","8f1dbb13c71d106a9cc336cc4dbc2f81093354d9:apps/ulc-linz/worker/ui.ts"],{binary:true});
 must(hashBlob(t18Ui)==="864a2c1fea8732af1e96667bb058804bceac590a",
  "historical T18 main UI baseline drift");
 // The reviewed candidate was built from precisely that byte-pinned source
 // with only four additive UI-module references, never a generic main copy.
 return Object.freeze({releaseId:RELEASE_ID,sourceBase:T18_LIVE_SOURCE_SHA,
  reviewedEnvSource:REVIEWED_ENV_SOURCE_SHA,filesCopied:46,
  correctedRuntimeFiles:2,regressionTests:1,supportingFiles:1,reviewedFiles:4,
  databaseMigrations:0,unreviewedRuntimeFiles:0});
}
export async function assembleUlcT19Source(root,head=git(["rev-parse","HEAD"])) {
 must(typeof root==="string"&&root.startsWith("/")&&resolve(root)!==process.cwd(),
  "build destination must be isolated absolute path");
 verifyUlcT19SourceHead(head);
 const old=await assembleUlcT18Source(root,head);
 must(old.t17LivePreserved===true&&old.correctedRuntimeFiles===1&&old.filesCopied===42,
  "underlying T18 protected production scope drift");
 must(hashBlob(await readFile(safeFile(root,"apps/ulc-linz/worker/ui.ts")))===
  "864a2c1fea8732af1e96667bb058804bceac590a",
  "underlying T18 live ui differs; no blind overlay");
 for(const entry of OVERLAY_FILES) {
  const source=git(["show",sourceCommit(entry,head)+":"+(entry.source||entry.path)],{binary:true});
  must(hashBlob(source)===entry.hash,"reviewed file bytes drift");
  const filename=safeFile(root,entry.path);
  await mkdir(dirname(filename),{recursive:true});
  await writeFile(filename,source,{mode:0o644});
  must(hashBlob(await readFile(filename))===entry.hash,"isolated overlay copy differs");
 }
 return Object.freeze({root:resolve(root),filesCopied:old.filesCopied+OVERLAY_FILES.length,
  t18LivePreserved:true,correctedRuntimeFiles:2,regressionTests:1,supportingFiles:1,
  databaseMigrations:0,unreviewedRuntimeFiles:0});
}

function msg(sha,auth,origin) {
  return "AppBasis ulc-linz production runtime "+sha+" auth-hmac:"+auth+" origin-hmac:"+origin;
}
function annotated(x,sha,auth,origin) {
  return x?.annotations?.["workers/tag"]===TAG &&
    x?.annotations?.["workers/message"]===msg(sha,auth,origin);
}
export function verifyUlcT19ProviderState({
  workerResponse,scriptsResponse,versionsResponse,deploymentsResponse,
  authHmac,originHmac,releaseSha,phase,live,plan,expectedBaseVersion=null
}) {
  validateT11LivePlan(plan,live);
  must(HEX64.test(authHmac)&&HEX64.test(originHmac)&&SHA.test(releaseSha),
    "malformed release identity or auth/origin fingerprint");
  must(["preflight","uploaded","resume","deployed"].includes(phase),"phase invalid");
  const w=workerResponse?.result;
  must(workerResponse?.success===true&&w?.name===WORKER&&
    w?.subdomain?.enabled===true&&w.subdomain?.previews_enabled===false&&
    Array.isArray(w.references?.domains)&&w.references.domains.length===0,
    "worker or protected ingress drift");
  must(scriptsResponse?.success===true&&Array.isArray(scriptsResponse.result),"scripts inventory invalid");
  const matches=scriptsResponse.result.filter(v=>v?.id===WORKER);
  must(matches.length===1 && (matches[0].routes===undefined||matches[0].routes===null||
    (Array.isArray(matches[0].routes)&&matches[0].routes.length===0)),
    "Worker routes drift");
  must(versionsResponse?.success===true&&Array.isArray(versionsResponse.result),
    "worker versions inventory invalid");
  must(deploymentsResponse?.success===true,"deployment inventory invalid");
  const versions=versionsResponse.result;
  for(const [id,sha] of [
    [live.versionId,live.annotationSha],
    [null,T11_UPLOADED_SOURCE_SHA],
    [null,T13_LIVE_SOURCE_SHA],
    [null,T14_LIVE_SOURCE_SHA],
    [null,T15_LIVE_SOURCE_SHA],
    [null,T16_LIVE_SOURCE_SHA],
    [null,T17_LIVE_SOURCE_SHA],
  ]) {
    const matches=versions.filter(v=>id? v?.id===id : annotated(v,sha,authHmac,originHmac));
    must(matches.length===1 && UUID.test(matches[0].id) &&
      annotated(matches[0],sha,authHmac,originHmac),
      "older protected production version provenance missing");
  }
  const base=versions.filter(v=>annotated(v,T18_LIVE_SOURCE_SHA,authHmac,originHmac));
  must(base.length===1&&UUID.test(base[0].id),"exact previously live T18 version missing");
  if(expectedBaseVersion!==null)
    must(UUID.test(expectedBaseVersion)&&expectedBaseVersion===base[0].id,
      "T18 baseline changed after initial provider readback");
  const next=versions.filter(v=>annotated(v,releaseSha,authHmac,originHmac));
  must(next.length<2,"duplicate new version");
  const deployment=requireCurrentUlcLinzCloudflareDeployment(
    deploymentsResponse.result?.deployments,{label:"ULC T19 canonical environment label deployment"});
  const active=deployment.version?.version_id;
  if(phase==="preflight") {
    must(next.length===0,"follow-up version already uploaded; use separately reviewed resume");
    must(active===base[0].id,"live pilot is not exact T18 version at 100%");
  } else {
    must(next.length===1&&UUID.test(next[0].id)&&next[0].id!==base[0].id,
      "unique reviewed T19 version missing");
    must(active===(phase==="deployed"?next[0].id:base[0].id),
      "unexpected active version or traffic split");
  }
  return Object.freeze({phase,previousVersion:base[0].id,targetVersion:next[0]?.id??null,
    preservesAuthAndIngress:true,requiresNoDatabaseMigration:true});
}
async function cli() {
  const [mode,...args]=process.argv.slice(2);
  if(mode==="manifest" && args.length===0) {
    console.log(JSON.stringify(verifyUlcT19SourceHead()));return;
  }
  if(mode==="source" && args.length===1) {
    console.log(JSON.stringify(await assembleUlcT19Source(args[0])));return;
  }
  if(mode==="state" && args.length===5) {
    const [phase,...paths]=args,{plan,live}=await loadT11LivePlan();
    const [workerResponse,scriptsResponse,versionsResponse,deploymentsResponse]=
      await Promise.all(paths.map(p=>readFile(resolve(p),"utf8").then(JSON.parse)));
    console.log(JSON.stringify(verifyUlcT19ProviderState({
      workerResponse,scriptsResponse,versionsResponse,deploymentsResponse,
      authHmac:process.env.AUTH_SECRET_FINGERPRINT,
      originHmac:process.env.PILOT_ORIGIN_FINGERPRINT,
      releaseSha:process.env.GITHUB_SHA,phase,plan,live,
      expectedBaseVersion:process.env.EXPECTED_BASE_VERSION||null,
    })));return;
  }
  throw new Error("Usage: T19 <manifest|source ABSOLUTE_ROOT|state PHASE WORKER SCRIPTS VERSIONS DEPLOYMENTS>");
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)
  cli().catch(e=>{console.error(e instanceof Error?e.message:"T19 release invalid");process.exitCode=1;});
