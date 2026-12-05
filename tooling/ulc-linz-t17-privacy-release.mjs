/**
 * T17: exact reconstructed live T16 protected production Worker plus ONLY
 * one reviewed static privacy page, its immutable fixture and regression contract.
 * Never publish all of main: it contains unrelated and unapproved features.
 */
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve, dirname, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { assembleUlcT16Source, verifyUlcT16SourceHead } from "./ulc-linz-t16-mobile-ux-release.mjs";
import { loadT11LivePlan, validateT11LivePlan } from "./ulc-linz-t11-live-release.mjs";
import { requireCurrentUlcLinzCloudflareDeployment } from "./ulc-linz-cloudflare-current-deployment.mjs";

export const T15_LIVE_SOURCE_SHA = "b45d8b2a4e60d855ef4dfa07bbe832b6ee3f21be";
export const T16_LIVE_SOURCE_SHA = "57d3580b9aebbeb9b66ca9a785644844b66caeeb";
export const REVIEWED_PRIVACY_SOURCE_SHA = "fdf8e42119569cb17e4bc88f1cc51d5be74aa581";
export const T14_LIVE_SOURCE_SHA = "56b6d3ac8cf538466810c7e1ec073e3ee97f227c";
export const T13_LIVE_SOURCE_SHA = "64f1a1358cbbf651e174f0068ba36d96fda5fab4";
export const T11_UPLOADED_SOURCE_SHA = "79532a782c2b5898c5f85336c7b09bf38d0b95c8";
export const RELEASE_ID = "t17-public-privacy-no-email-20261205";
const WORKER = "appbasis-ulc-linz-production";
const TAG = "ulc-linz-production-runtime-v1";
const SHA = /^[a-f0-9]{40}$/;
const HEX64 = /^[a-f0-9]{64}$/;
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
export const OVERLAY_FILES = Object.freeze([
  Object.freeze({path:"apps/ulc-linz/worker/privacy-info-ui.ts",source:"releases/ulc-linz/t17/reviewed-privacy-info-ui.ts",hash:"5d0fde4f312814dd01c0c7f31d028a7b01e1e544",kind:"runtime"}),
  Object.freeze({path:"releases/ulc-linz/t17/reviewed-privacy-info-ui.ts",hash:"5d0fde4f312814dd01c0c7f31d028a7b01e1e544",kind:"support"}),
  Object.freeze({path:"apps/ulc-linz/test/privacy-notice-login-link.test.ts",hash:"c2e8cf8054527ceca42f2a8b0215614dc2ef7c58",kind:"test"}),
]);

function must(ok,reason) { if(!ok) throw new Error("ULC T17 release denied: "+reason); }
function git(args,{binary=false}={}) {
  const x=spawnSync("git",args,{encoding:binary?null:"utf8",maxBuffer:32*1024*1024});
  must(!x.error && x.status===0,"git unavailable or immutable source invalid");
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
export function verifyUlcT17SourceHead(head=git(["rev-parse","HEAD"])) {
  must(SHA.test(head),"head invalid");
  verifyUlcT16SourceHead(head);
  git(["cat-file","-e",T15_LIVE_SOURCE_SHA+"^{commit}"]);
  git(["merge-base","--is-ancestor",T15_LIVE_SOURCE_SHA,head]);
  git(["cat-file","-e",T16_LIVE_SOURCE_SHA+"^{commit}"]);
  git(["merge-base","--is-ancestor",T16_LIVE_SOURCE_SHA,head]);
  git(["cat-file","-e",REVIEWED_PRIVACY_SOURCE_SHA+"^{commit}"]);
  git(["merge-base","--is-ancestor",REVIEWED_PRIVACY_SOURCE_SHA,head]);
  must(OVERLAY_FILES.length===3&&OVERLAY_FILES.filter(f=>f.kind==="runtime").length===1 &&
    OVERLAY_FILES.filter(f=>f.kind==="test").length===1 &&
    OVERLAY_FILES.filter(f=>f.kind==="support").length===1 &&
    OVERLAY_FILES.some(f=>f.path==="apps/ulc-linz/worker/privacy-info-ui.ts" && f.source==="releases/ulc-linz/t17/reviewed-privacy-info-ui.ts"),"unexpected overlay scope");
  must(new Set(OVERLAY_FILES.map(f=>f.path)).size===OVERLAY_FILES.length,"duplicate reviewed file");
  for(const entry of OVERLAY_FILES) {
    must(SHA.test(entry.hash),"invalid reviewed blob");
    must(git(["rev-parse",REVIEWED_PRIVACY_SOURCE_SHA+":"+(entry.source||entry.path)])===entry.hash,"reviewed file changed: "+entry.path);
  }
  return Object.freeze({releaseId:RELEASE_ID,sourceBase:T16_LIVE_SOURCE_SHA,reviewedPrivacySource:REVIEWED_PRIVACY_SOURCE_SHA,
    correctedRuntimeFiles:1,regressionTests:1,supportingFiles:1,reviewedFiles:OVERLAY_FILES.length,
    databaseMigrations:0,unreviewedRuntimeFiles:0});
}
export async function assembleUlcT17Source(root,head=git(["rev-parse","HEAD"])) {
  must(typeof root==="string"&&root.startsWith("/")&&resolve(root)!==process.cwd(),
    "build destination must be isolated absolute path");
  verifyUlcT17SourceHead(head);
  const old=await assembleUlcT16Source(root,head);
  must(old.t15LivePreserved===true&&old.correctedRuntimeFiles===2&&old.filesCopied===36,
    "underlying T16 protected production scope drift");
  for(const entry of OVERLAY_FILES) {
    const source=git(["show",REVIEWED_PRIVACY_SOURCE_SHA+":"+(entry.source||entry.path)],{binary:true});
    must(hashBlob(source)===entry.hash,"reviewed file bytes drift");
    const filename=safeFile(root,entry.path);
    await mkdir(dirname(filename),{recursive:true});
    await writeFile(filename,source,{mode:0o644});
    must(hashBlob(await readFile(filename))===entry.hash,"isolated overlay copy differs");
  }
  return Object.freeze({root:resolve(root),filesCopied:old.filesCopied+OVERLAY_FILES.length,
    t16LivePreserved:true,correctedRuntimeFiles:1,regressionTests:1,supportingFiles:1,
    databaseMigrations:0,unreviewedRuntimeFiles:0});
}
function msg(sha,auth,origin) {
  return "AppBasis ulc-linz production runtime "+sha+" auth-hmac:"+auth+" origin-hmac:"+origin;
}
function annotated(x,sha,auth,origin) {
  return x?.annotations?.["workers/tag"]===TAG &&
    x?.annotations?.["workers/message"]===msg(sha,auth,origin);
}
export function verifyUlcT17ProviderState({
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
  ]) {
    const matches=versions.filter(v=>id? v?.id===id : annotated(v,sha,authHmac,originHmac));
    must(matches.length===1 && UUID.test(matches[0].id) &&
      annotated(matches[0],sha,authHmac,originHmac),
      "older protected production version provenance missing");
  }
  const base=versions.filter(v=>annotated(v,T16_LIVE_SOURCE_SHA,authHmac,originHmac));
  must(base.length===1&&UUID.test(base[0].id),"exact previously live T16 version missing");
  if(expectedBaseVersion!==null)
    must(UUID.test(expectedBaseVersion)&&expectedBaseVersion===base[0].id,
      "T16 baseline changed after initial provider readback");
  const next=versions.filter(v=>annotated(v,releaseSha,authHmac,originHmac));
  must(next.length<2,"duplicate new version");
  const deployment=requireCurrentUlcLinzCloudflareDeployment(
    deploymentsResponse.result?.deployments,{label:"ULC T17 scoped mobile UX deployment"});
  const active=deployment.version?.version_id;
  if(phase==="preflight") {
    must(next.length===0,"follow-up version already uploaded; use separately reviewed resume");
    must(active===base[0].id,"live pilot is not exact T16 version at 100%");
  } else {
    must(next.length===1&&UUID.test(next[0].id)&&next[0].id!==base[0].id,
      "unique reviewed T17 version missing");
    must(active===(phase==="deployed"?next[0].id:base[0].id),
      "unexpected active version or traffic split");
  }
  return Object.freeze({phase,previousVersion:base[0].id,targetVersion:next[0]?.id??null,
    preservesAuthAndIngress:true,requiresNoDatabaseMigration:true});
}
async function cli() {
  const [mode,...args]=process.argv.slice(2);
  if(mode==="manifest" && args.length===0) {
    console.log(JSON.stringify(verifyUlcT17SourceHead()));return;
  }
  if(mode==="source" && args.length===1) {
    console.log(JSON.stringify(await assembleUlcT17Source(args[0])));return;
  }
  if(mode==="state" && args.length===5) {
    const [phase,...paths]=args,{plan,live}=await loadT11LivePlan();
    const [workerResponse,scriptsResponse,versionsResponse,deploymentsResponse]=
      await Promise.all(paths.map(p=>readFile(resolve(p),"utf8").then(JSON.parse)));
    console.log(JSON.stringify(verifyUlcT17ProviderState({
      workerResponse,scriptsResponse,versionsResponse,deploymentsResponse,
      authHmac:process.env.AUTH_SECRET_FINGERPRINT,
      originHmac:process.env.PILOT_ORIGIN_FINGERPRINT,
      releaseSha:process.env.GITHUB_SHA,phase,plan,live,
      expectedBaseVersion:process.env.EXPECTED_BASE_VERSION||null,
    })));return;
  }
  throw new Error("Usage: T17 <manifest|source ABSOLUTE_ROOT|state PHASE WORKER SCRIPTS VERSIONS DEPLOYMENTS>");
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)
  cli().catch(e=>{console.error(e instanceof Error?e.message:"T17 release invalid");process.exitCode=1;});
