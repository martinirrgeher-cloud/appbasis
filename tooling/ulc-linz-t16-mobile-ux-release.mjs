/**
 * T16: exact reconstructed T15 protected production Worker plus ONLY two
 * reviewed attendance UI source files and three regression contracts.
 * Never publish all of main: it contains unrelated and unapproved features.
 */
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve, dirname, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { assembleUlcT15Source, verifyUlcT15SourceHead } from "./ulc-linz-t15-calendar-release.mjs";
import { loadT11LivePlan, validateT11LivePlan } from "./ulc-linz-t11-live-release.mjs";
import { requireCurrentUlcLinzCloudflareDeployment } from "./ulc-linz-cloudflare-current-deployment.mjs";

export const T15_LIVE_SOURCE_SHA = "b45d8b2a4e60d855ef4dfa07bbe832b6ee3f21be";
export const REVIEWED_UI_SOURCE_SHA = "1c6498c2caeb9ef8eadff7ad58ec5fefcf707c19";
export const T14_LIVE_SOURCE_SHA = "56b6d3ac8cf538466810c7e1ec073e3ee97f227c";
export const T13_LIVE_SOURCE_SHA = "64f1a1358cbbf651e174f0068ba36d96fda5fab4";
export const T11_UPLOADED_SOURCE_SHA = "79532a782c2b5898c5f85336c7b09bf38d0b95c8";
export const RELEASE_ID = "t16-attendance-mobile-ux-20261205";
const WORKER = "appbasis-ulc-linz-production";
const TAG = "ulc-linz-production-runtime-v1";
const SHA = /^[a-f0-9]{40}$/;
const HEX64 = /^[a-f0-9]{64}$/;
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
export const OVERLAY_FILES = Object.freeze([
  Object.freeze({path:"apps/ulc-linz/worker/u12-ui.ts",hash:"981ecf47618e09cd5e25779285482e00d91de002",kind:"runtime"}),
  Object.freeze({path:"apps/ulc-linz/worker/youth-attendance-ui.ts",hash:"10f9c0429eef54def80a16f2dcdfb15dee993fb0",kind:"runtime"}),
  Object.freeze({path:"apps/ulc-linz/test/attendance-mobile-ux.test.ts",hash:"28b69e024b62fcfdc6970f8408812437c8b92309",kind:"test"}),
  Object.freeze({path:"apps/ulc-linz/test/kids-training-calendar-navigation.test.ts",hash:"75268bbcb159192f793bc45666869ada12bdb389",kind:"test"}),
  Object.freeze({path:"apps/ulc-linz/test/emergency-contact-g03.test.ts",hash:"9450907190a1285a8af41e4b8fb2cad72c208016",kind:"test"}),
]);

function must(ok,reason) { if(!ok) throw new Error("ULC T16 release denied: "+reason); }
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
export function verifyUlcT16SourceHead(head=git(["rev-parse","HEAD"])) {
  must(SHA.test(head),"head invalid");
  verifyUlcT15SourceHead(head);
  git(["cat-file","-e",T15_LIVE_SOURCE_SHA+"^{commit}"]);
  git(["merge-base","--is-ancestor",T15_LIVE_SOURCE_SHA,head]);
  git(["cat-file","-e",REVIEWED_UI_SOURCE_SHA+"^{commit}"]);
  git(["merge-base","--is-ancestor",REVIEWED_UI_SOURCE_SHA,head]);
  must(OVERLAY_FILES.length===5&&OVERLAY_FILES.filter(f=>f.kind==="runtime").length===2 &&
    OVERLAY_FILES.filter(f=>f.kind==="test").length===3,"unexpected overlay scope");
  must(new Set(OVERLAY_FILES.map(f=>f.path)).size===OVERLAY_FILES.length,"duplicate reviewed file");
  for(const entry of OVERLAY_FILES) {
    must(SHA.test(entry.hash),"invalid reviewed blob");
    must(git(["rev-parse",REVIEWED_UI_SOURCE_SHA+":"+entry.path])===entry.hash,"reviewed file changed: "+entry.path);
  }
  return Object.freeze({releaseId:RELEASE_ID,sourceBase:T15_LIVE_SOURCE_SHA,reviewedUiSource:REVIEWED_UI_SOURCE_SHA,
    correctedRuntimeFiles:2,regressionTests:3,reviewedFiles:OVERLAY_FILES.length,
    databaseMigrations:0,unreviewedRuntimeFiles:0});
}
export async function assembleUlcT16Source(root,head=git(["rev-parse","HEAD"])) {
  must(typeof root==="string"&&root.startsWith("/")&&resolve(root)!==process.cwd(),
    "build destination must be isolated absolute path");
  verifyUlcT16SourceHead(head);
  const old=await assembleUlcT15Source(root,head);
  must(old.t14LivePreserved===true&&old.correctedRuntimeFiles===1,
    "underlying T15 protected production scope drift");
  for(const entry of OVERLAY_FILES) {
    const source=git(["show",REVIEWED_UI_SOURCE_SHA+":"+entry.path],{binary:true});
    must(hashBlob(source)===entry.hash,"reviewed file bytes drift");
    const filename=safeFile(root,entry.path);
    await mkdir(dirname(filename),{recursive:true});
    await writeFile(filename,source,{mode:0o644});
    must(hashBlob(await readFile(filename))===entry.hash,"isolated overlay copy differs");
  }
  return Object.freeze({root:resolve(root),filesCopied:old.filesCopied+OVERLAY_FILES.length,
    t15LivePreserved:true,correctedRuntimeFiles:2,regressionTests:3,
    databaseMigrations:0,unreviewedRuntimeFiles:0});
}
function msg(sha,auth,origin) {
  return "AppBasis ulc-linz production runtime "+sha+" auth-hmac:"+auth+" origin-hmac:"+origin;
}
function annotated(x,sha,auth,origin) {
  return x?.annotations?.["workers/tag"]===TAG &&
    x?.annotations?.["workers/message"]===msg(sha,auth,origin);
}
export function verifyUlcT16ProviderState({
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
  ]) {
    const matches=versions.filter(v=>id? v?.id===id : annotated(v,sha,authHmac,originHmac));
    must(matches.length===1 && UUID.test(matches[0].id) &&
      annotated(matches[0],sha,authHmac,originHmac),
      "older protected production version provenance missing");
  }
  const base=versions.filter(v=>annotated(v,T15_LIVE_SOURCE_SHA,authHmac,originHmac));
  must(base.length===1&&UUID.test(base[0].id),"exact previously live T15 version missing");
  if(expectedBaseVersion!==null)
    must(UUID.test(expectedBaseVersion)&&expectedBaseVersion===base[0].id,
      "T15 baseline changed after initial provider readback");
  const next=versions.filter(v=>annotated(v,releaseSha,authHmac,originHmac));
  must(next.length<2,"duplicate new version");
  const deployment=requireCurrentUlcLinzCloudflareDeployment(
    deploymentsResponse.result?.deployments,{label:"ULC T16 scoped mobile UX deployment"});
  const active=deployment.version?.version_id;
  if(phase==="preflight") {
    must(next.length===0,"follow-up version already uploaded; use separately reviewed resume");
    must(active===base[0].id,"live pilot is not exact T15 version at 100%");
  } else {
    must(next.length===1&&UUID.test(next[0].id)&&next[0].id!==base[0].id,
      "unique reviewed T16 version missing");
    must(active===(phase==="deployed"?next[0].id:base[0].id),
      "unexpected active version or traffic split");
  }
  return Object.freeze({phase,previousVersion:base[0].id,targetVersion:next[0]?.id??null,
    preservesAuthAndIngress:true,requiresNoDatabaseMigration:true});
}
async function cli() {
  const [mode,...args]=process.argv.slice(2);
  if(mode==="manifest" && args.length===0) {
    console.log(JSON.stringify(verifyUlcT16SourceHead()));return;
  }
  if(mode==="source" && args.length===1) {
    console.log(JSON.stringify(await assembleUlcT16Source(args[0])));return;
  }
  if(mode==="state" && args.length===5) {
    const [phase,...paths]=args,{plan,live}=await loadT11LivePlan();
    const [workerResponse,scriptsResponse,versionsResponse,deploymentsResponse]=
      await Promise.all(paths.map(p=>readFile(resolve(p),"utf8").then(JSON.parse)));
    console.log(JSON.stringify(verifyUlcT16ProviderState({
      workerResponse,scriptsResponse,versionsResponse,deploymentsResponse,
      authHmac:process.env.AUTH_SECRET_FINGERPRINT,
      originHmac:process.env.PILOT_ORIGIN_FINGERPRINT,
      releaseSha:process.env.GITHUB_SHA,phase,plan,live,
      expectedBaseVersion:process.env.EXPECTED_BASE_VERSION||null,
    })));return;
  }
  throw new Error("Usage: T16 <manifest|source ABSOLUTE_ROOT|state PHASE WORKER SCRIPTS VERSIONS DEPLOYMENTS>");
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)
  cli().catch(e=>{console.error(e instanceof Error?e.message:"T16 release invalid");process.exitCode=1;});
