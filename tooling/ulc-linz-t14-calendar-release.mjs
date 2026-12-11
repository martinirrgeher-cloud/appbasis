/**
 * T14 protected calendar activation: exact 100%-live T13 source plus ONLY
 * the reviewed calendar runtime admission files. No schema or group-data write.
 */
import { spawnSync } from "node:child_process";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { resolve, dirname, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { assembleUlcT13Source } from "./ulc-linz-t13-ui-release.mjs";
import {overlayReviewedUlcT14CalendarRuntime, PINNED_CALENDAR_PATCHES} from "./ulc-linz-t14-calendar-patches.mjs";
import { loadT11LivePlan, validateT11LivePlan } from "./ulc-linz-t11-live-release.mjs";
import { requireCurrentUlcLinzCloudflareDeployment } from "./ulc-linz-cloudflare-current-deployment.mjs";

export const T13_LIVE_SOURCE_SHA = "64f1a1358cbbf651e174f0068ba36d96fda5fab4";
export const T14_REVIEWED_SOURCE_SHA = "cc9e163d190c39ec5093bde943e76a3decf669b6";
// K03b: immutable pre-canonical-Worker snapshot; historical T14 inputs remain
// byte-pinned even while normal index.ts evolves. NOT a new release identity.
export const K03B_HISTORICAL_T14_MAIN_SHA = "22096d783a50587cd2d06ac0815978cc3c8924e6";
export const T11_UPLOADED_SOURCE_SHA = "79532a782c2b5898c5f85336c7b09bf38d0b95c8";
export const RELEASE_ID = "t14-calendar-production-20261205";
const WORKER = "appbasis-ulc-linz-production";
const TAG = "ulc-linz-production-runtime-v1";
const SHA = /^[a-f0-9]{40}$/;
const HEX64 = /^[a-f0-9]{64}$/;
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;

export const CALENDAR_FILES = Object.freeze([
  Object.freeze({path:"apps/ulc-linz/worker/index.ts",hash:"d6759991b53a4aa5a9392571d91c8102d0b09724",kind:"runtime"}),
  Object.freeze({path:"apps/ulc-linz/worker/postgres.ts",hash:"7adc5da50e9f5aadd2f90ea471c7f67fc86d4c63",kind:"runtime"}),
  Object.freeze({path:"apps/ulc-linz/worker/registration-calendar-activation.ts",hash:"dee64ddf08e46530796c5196a7edbbc402d39555",kind:"runtime"}),
  Object.freeze({path:"apps/ulc-linz/test/registration-calendar-activation.test.ts",hash:"c13559471ba1359203f9c5c47f77d2e915e002b0",kind:"test"}),
]);
// T11/T14 historical source must remain EXACT; unlike the canonical main
// runtime, its original inputs are addressed by an immutable commit SHA.
// Reviewed T14 calendar patches still apply ONLY in an isolated build.
const ORIGINAL_PINNED_RUNTIME = new Map([
  ["apps/ulc-linz/worker/index.ts","5e228ac39fc8b1bc3b3dce7275a73d89de6742a4"],
  ["apps/ulc-linz/worker/postgres.ts","bc5e22aaef1305d0cbae0820aacacf70c57d46a1"],
]);
function must(ok,reason) { if (!ok) throw new Error("ULC calendar release denied: "+reason); }
function git(args,{binary=false}={}) {
  const x=spawnSync("git",args,{encoding:binary?null:"utf8",maxBuffer:32*1024*1024});
  must(!x.error && x.status===0,"git unavailable or immutable commit invalid");
  return binary?x.stdout:String(x.stdout).trim();
}
function message(sha,auth,origin) {
  return "AppBasis ulc-linz production runtime "+sha+" auth-hmac:"+auth+" origin-hmac:"+origin;
}
function annotated(x,sha,auth,origin) {
  return x?.annotations?.["workers/tag"]===TAG &&
    x?.annotations?.["workers/message"]===message(sha,auth,origin);
}
export function verifyUlcT14SourceHead(head=git(["rev-parse","HEAD"])) {
  must(SHA.test(head),"head invalid");
  // A squash merge deliberately does not preserve the internal PR commit as a
  // main ancestor. Byte-exact patches, not a transient PR Git object, provide
  // the permanent reviewed source; the original T13 SHA is in main history.
  git(["cat-file","-e",T13_LIVE_SOURCE_SHA+"^{commit}"]);
  git(["merge-base","--is-ancestor",T13_LIVE_SOURCE_SHA,head]);
  // New canonical Worker code is allowed only after the immutable historical
  // source is proved present in the current ancestry and byte-identical.
  git(["cat-file","-e",K03B_HISTORICAL_T14_MAIN_SHA+"^{commit}"]);
  git(["merge-base","--is-ancestor",K03B_HISTORICAL_T14_MAIN_SHA,head]);
  must(PINNED_CALENDAR_PATCHES.length===2,"reviewed patch file set changed");
  for(const entry of CALENDAR_FILES) {
    const expectedMainHash=ORIGINAL_PINNED_RUNTIME.get(entry.path)??entry.hash;
    const sourceHead=ORIGINAL_PINNED_RUNTIME.has(entry.path)
      ?K03B_HISTORICAL_T14_MAIN_SHA:head;
    must(git(["rev-parse",sourceHead+":"+entry.path])===expectedMainHash,
      "pinned historical T14 source drift: "+entry.path);
    const patch=PINNED_CALENDAR_PATCHES.find(p=>p.path===entry.path);
    if(ORIGINAL_PINNED_RUNTIME.has(entry.path)) {
      must(patch?.beforeHash===expectedMainHash&&patch?.afterHash===entry.hash,
        "reviewed T14 patch hash mismatch: "+entry.path);
    } else {
      must(patch===undefined,"unreviewed extra patched file: "+entry.path);
    }
  }
  return Object.freeze({sourceBase:T13_LIVE_SOURCE_SHA,reviewedSource:T14_REVIEWED_SOURCE_SHA,
    runtimeCount:3,testCount:1});
}
export async function assembleUlcT14Source(root,head=git(["rev-parse","HEAD"])) {
  must(typeof root==="string" && root.startsWith("/") && resolve(root)!==process.cwd(),
    "build destination must be isolated absolute path");
  verifyUlcT14SourceHead(head);
  const old=await assembleUlcT13Source(root,head);
  const base=resolve(root);
  const patched=await overlayReviewedUlcT14CalendarRuntime(base);
  must(patched.length===2,"calendar patch count changed");
  for(const proof of patched){
    const pinned=CALENDAR_FILES.find(x=>x.path===proof.path);
    must(pinned?.hash===proof.sha,"calendar patch output does not match reviewed blob");
  }
  // These two non-T11-pinned files are already committed in main and are
  // independently required above to have their exact approved Git blob IDs.
  for(const entry of CALENDAR_FILES) {
    if(ORIGINAL_PINNED_RUNTIME.has(entry.path))continue;
    const target=resolve(base,entry.path);
    must(target.startsWith(base+sep),"path escapes isolated build");
    const bytes=git(["show",head+":"+entry.path],{binary:true});
    await mkdir(dirname(target),{recursive:true});
    await writeFile(target,bytes,{mode:0o644});
    must(git(["hash-object",target])===entry.hash,"copied file SHA changed: "+entry.path);
  }
  const plan=await loadT11LivePlan();
  validateT11LivePlan(plan.plan,plan.live);
  return Object.freeze({root:base,filesCopied:old.filesCopied+CALENDAR_FILES.length,
    previousLivePreserved:true,calendarRuntimeFiles:3,calendarTests:1,
    databaseMigrations:0,unreviewedRuntimeFiles:0});
}
export function verifyUlcT14ProviderState({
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
  must(matches.length===1&&(matches[0].routes===undefined||matches[0].routes===null||
    (Array.isArray(matches[0].routes)&&matches[0].routes.length===0)),
    "Worker routes drift");
  must(versionsResponse?.success===true&&Array.isArray(versionsResponse.result),
    "worker versions inventory invalid");
  must(deploymentsResponse?.success===true,"deployment inventory invalid");
  const versions=versionsResponse.result;
  const original=versions.filter(v=>v?.id===live.versionId);
  must(original.length===1&&annotated(original[0],live.annotationSha,authHmac,originHmac),
    "original live-chain provenance invalid");
  const t11=versions.filter(v=>annotated(v,T11_UPLOADED_SOURCE_SHA,authHmac,originHmac));
  must(t11.length===1&&UUID.test(t11[0].id),"historical T11 provenance missing");
  const previous=versions.filter(v=>annotated(v,T13_LIVE_SOURCE_SHA,authHmac,originHmac));
  must(previous.length===1&&UUID.test(previous[0].id)&&
    previous[0].id!==t11[0].id&&previous[0].id!==live.versionId,
    "exact T13 live version is missing");
  if(expectedBaseVersion!==null)
    must(UUID.test(expectedBaseVersion)&&expectedBaseVersion===previous[0].id,
      "T13 version changed since first provider readback");
  const next=versions.filter(v=>annotated(v,releaseSha,authHmac,originHmac));
  must(next.length<2,"duplicate uploaded T14 version");
  const d=requireCurrentUlcLinzCloudflareDeployment(
    deploymentsResponse.result?.deployments,{label:"ULC calendar follow-up deployment"});
  const active=d.version?.version_id;
  if(phase==="preflight") {
    must(next.length===0,"T14 already uploaded: use guarded resume after audit");
    must(active===previous[0].id,"live pilot is not exact T13 source at 100%");
  } else {
    must(next.length===1&&UUID.test(next[0].id),
      "exact reviewed uploaded calendar version missing");
    must(active===(phase==="deployed"?next[0].id:previous[0].id),
      "unexpected active version or traffic split");
  }
  return Object.freeze({phase,previousVersion:previous[0].id,
    targetVersion:next[0]?.id??null,
    preservesAuthAndIngress:true,requiresNoDatabaseMigration:true});
}
async function cli() {
  const [mode,...args]=process.argv.slice(2);
  if(mode==="manifest" && args.length===0) {
    console.log(JSON.stringify({releaseId:RELEASE_ID,...verifyUlcT14SourceHead()}));return;
  }
  if(mode==="source" && args.length===1) {
    console.log(JSON.stringify(await assembleUlcT14Source(args[0])));return;
  }
  if(mode==="state" && args.length===5) {
    const [phase,...paths]=args,{plan,live}=await loadT11LivePlan();
    const [workerResponse,scriptsResponse,versionsResponse,deploymentsResponse]=
      await Promise.all(paths.map(p=>readFile(resolve(p),"utf8").then(JSON.parse)));
    console.log(JSON.stringify(verifyUlcT14ProviderState({
      workerResponse,scriptsResponse,versionsResponse,deploymentsResponse,
      authHmac:process.env.AUTH_SECRET_FINGERPRINT,
      originHmac:process.env.PILOT_ORIGIN_FINGERPRINT,
      releaseSha:process.env.GITHUB_SHA,phase,plan,live,
      expectedBaseVersion:process.env.EXPECTED_BASE_VERSION||null,
    })));return;
  }
  throw new Error("Usage: T14 <manifest|source ABSOLUTE_ROOT|state PHASE WORKER SCRIPTS VERSIONS DEPLOYMENTS>");
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)
  cli().catch(e=>{console.error(e instanceof Error?e.message:"T14 release invalid");process.exitCode=1;});
