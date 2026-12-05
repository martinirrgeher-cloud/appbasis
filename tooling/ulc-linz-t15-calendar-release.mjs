/**
 * T15: exact 100%-live T14 code + one byte-checked production entrypoint fix.
 * Historical T11 runtime files stay unchanged in the normal source tree.
 */
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve, dirname, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { assembleUlcT14Source, verifyUlcT14SourceHead } from "./ulc-linz-t14-calendar-release.mjs";
import { loadT11LivePlan, validateT11LivePlan } from "./ulc-linz-t11-live-release.mjs";
import { requireCurrentUlcLinzCloudflareDeployment } from "./ulc-linz-cloudflare-current-deployment.mjs";

export const T14_LIVE_SOURCE_SHA = "56b6d3ac8cf538466810c7e1ec073e3ee97f227c";
export const T13_LIVE_SOURCE_SHA = "64f1a1358cbbf651e174f0068ba36d96fda5fab4";
export const T11_UPLOADED_SOURCE_SHA = "79532a782c2b5898c5f85336c7b09bf38d0b95c8";
export const RELEASE_ID = "t15-calendar-entrypoint-fix-20261205";
export const ENTRYPOINT_PATH = "apps/ulc-linz/worker/production-protected.ts";
export const ORIGINAL_ENTRYPOINT_BLOB = "ce613073a9f1f89bb80f6111c276aded88a02b83";
export const FIXED_ENTRYPOINT_BLOB = "fdb4e93c83c673ed1abd38270b1eb41c964a4f66";
export const TEST_FIXTURE = "tooling/ulc-linz-t15-protected-entrypoint.fixture.ts";
export const TEST_FIXTURE_BLOB = "5aecf177c41df83a0a93ae176bf30e7c52596aa0";
const TEST_TARGET = "apps/ulc-linz/test/t15-production-calendar-admission.test.ts";
const WORKER = "appbasis-ulc-linz-production";
const TAG = "ulc-linz-production-runtime-v1";
const SHA = /^[a-f0-9]{40}$/;
const HEX64 = /^[a-f0-9]{64}$/;
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;

const FROM = [
"  // Preview-only activation flags must never be inherited by production.",
"  const {",
"    exerciseCatalogMediaStore: _unapprovedMediaStore,",
"    registrationCalendarActivation: _previewCalendar,",
"    trainingSessionWriteGuardMode: _previewTrainingWriteGuard,",
"    ...productionOptions",
"  } = options;",
"  return Object.freeze({",
"    ...productionOptions,",
"    exerciseCatalogMediaStore: null,",
].join("\n");
const TO = [
"  // Preview-only activation flags must never be inherited by production.",
"  // The explicitly attested protected-production calendar is different:",
"  // preserve ONLY that exact mode; keep all Preview modes off by default.",
"  const {",
"    exerciseCatalogMediaStore: _unapprovedMediaStore,",
"    registrationCalendarActivation: requestedCalendarMode,",
"    trainingSessionWriteGuardMode: _previewTrainingWriteGuard,",
"    ...productionOptions",
"  } = options;",
"  return Object.freeze({",
"    ...productionOptions,",
"    ...(requestedCalendarMode === \"protected-production-v17\"",
"      ? { registrationCalendarActivation: \"protected-production-v17\" as const }",
"      : {}),",
"    exerciseCatalogMediaStore: null,",
].join("\n");

function must(ok,reason) { if(!ok) throw new Error("ULC T15 release denied: "+reason); }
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
export function verifyUlcT15SourceHead(head=git(["rev-parse","HEAD"])) {
  must(SHA.test(head),"head invalid");
  verifyUlcT14SourceHead(head);
  must(git(["rev-parse",head+":"+ENTRYPOINT_PATH])===ORIGINAL_ENTRYPOINT_BLOB,
    "historical production entrypoint changed in main");
  must(git(["rev-parse",head+":"+TEST_FIXTURE])===TEST_FIXTURE_BLOB,
    "protected entrypoint regression test fixture changed since review");
  git(["cat-file","-e",T14_LIVE_SOURCE_SHA+"^{commit}"]);
  git(["merge-base","--is-ancestor",T14_LIVE_SOURCE_SHA,head]);
  return Object.freeze({releaseId:RELEASE_ID,sourceBase:T14_LIVE_SOURCE_SHA,
    correctedRuntimeFiles:1,regressionTests:1,
    originalEntryPoint:ORIGINAL_ENTRYPOINT_BLOB,reviewedEntryPoint:FIXED_ENTRYPOINT_BLOB});
}
export async function assembleUlcT15Source(root,head=git(["rev-parse","HEAD"])) {
  must(typeof root==="string"&&root.startsWith("/")&&resolve(root)!==process.cwd(),
    "build destination must be isolated absolute path");
  verifyUlcT15SourceHead(head);
  const old=await assembleUlcT14Source(root,head);
  const filename=safeFile(root,ENTRYPOINT_PATH);
  const previous=await readFile(filename);
  must(hashBlob(previous)===ORIGINAL_ENTRYPOINT_BLOB,"prior T14 protected entrypoint drift");
  let content=previous.toString("utf8");
  must(content.split(FROM).length===2,"expected omitted production mode not found exactly once");
  content=content.replace(FROM,TO);
  const bytes=Buffer.from(content,"utf8");
  must(hashBlob(bytes)===FIXED_ENTRYPOINT_BLOB,"repaired entrypoint not byte-identical to reviewed change");
  await writeFile(filename,bytes,{mode:0o644});

  const testBytes=git(["show",head+":"+TEST_FIXTURE],{binary:true});
  must(hashBlob(testBytes)===TEST_FIXTURE_BLOB,"test fixture drift");
  const testTarget=safeFile(root,TEST_TARGET);
  await mkdir(dirname(testTarget),{recursive:true});
  await writeFile(testTarget,testBytes,{mode:0o644});
  return Object.freeze({root:resolve(root),filesCopied:old.filesCopied+2,
    t14LivePreserved:true,correctedRuntimeFiles:1,regressionTests:1,
    databaseMigrations:0,unreviewedRuntimeFiles:0});
}
function msg(sha,auth,origin) {
  return "AppBasis ulc-linz production runtime "+sha+" auth-hmac:"+auth+" origin-hmac:"+origin;
}
function annotated(x,sha,auth,origin) {
  return x?.annotations?.["workers/tag"]===TAG &&
    x?.annotations?.["workers/message"]===msg(sha,auth,origin);
}
export function verifyUlcT15ProviderState({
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
  ]) {
    const matches=versions.filter(v=>id? v?.id===id : annotated(v,sha,authHmac,originHmac));
    must(matches.length===1 && UUID.test(matches[0].id) &&
      annotated(matches[0],sha,authHmac,originHmac),
      "older protected production version provenance missing");
  }
  const base=versions.filter(v=>annotated(v,T14_LIVE_SOURCE_SHA,authHmac,originHmac));
  must(base.length===1&&UUID.test(base[0].id),"exact previously live T14 version missing");
  if(expectedBaseVersion!==null)
    must(UUID.test(expectedBaseVersion)&&expectedBaseVersion===base[0].id,
      "T14 baseline changed after initial provider readback");
  const next=versions.filter(v=>annotated(v,releaseSha,authHmac,originHmac));
  must(next.length<2,"duplicate new version");
  const deployment=requireCurrentUlcLinzCloudflareDeployment(
    deploymentsResponse.result?.deployments,{label:"ULC T15 calendar admission deployment"});
  const active=deployment.version?.version_id;
  if(phase==="preflight") {
    must(next.length===0,"follow-up version already uploaded; use separately reviewed resume");
    must(active===base[0].id,"live pilot is not exact T14 version at 100%");
  } else {
    must(next.length===1&&UUID.test(next[0].id)&&next[0].id!==base[0].id,
      "unique reviewed T15 version missing");
    must(active===(phase==="deployed"?next[0].id:base[0].id),
      "unexpected active version or traffic split");
  }
  return Object.freeze({phase,previousVersion:base[0].id,targetVersion:next[0]?.id??null,
    preservesAuthAndIngress:true,requiresNoDatabaseMigration:true});
}
async function cli() {
  const [mode,...args]=process.argv.slice(2);
  if(mode==="manifest" && args.length===0) {
    console.log(JSON.stringify(verifyUlcT15SourceHead()));return;
  }
  if(mode==="source" && args.length===1) {
    console.log(JSON.stringify(await assembleUlcT15Source(args[0])));return;
  }
  if(mode==="state" && args.length===5) {
    const [phase,...paths]=args,{plan,live}=await loadT11LivePlan();
    const [workerResponse,scriptsResponse,versionsResponse,deploymentsResponse]=
      await Promise.all(paths.map(p=>readFile(resolve(p),"utf8").then(JSON.parse)));
    console.log(JSON.stringify(verifyUlcT15ProviderState({
      workerResponse,scriptsResponse,versionsResponse,deploymentsResponse,
      authHmac:process.env.AUTH_SECRET_FINGERPRINT,
      originHmac:process.env.PILOT_ORIGIN_FINGERPRINT,
      releaseSha:process.env.GITHUB_SHA,phase,plan,live,
      expectedBaseVersion:process.env.EXPECTED_BASE_VERSION||null,
    })));return;
  }
  throw new Error("Usage: T15 <manifest|source ABSOLUTE_ROOT|state PHASE WORKER SCRIPTS VERSIONS DEPLOYMENTS>");
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)
  cli().catch(e=>{console.error(e instanceof Error?e.message:"T15 release invalid");process.exitCode=1;});
