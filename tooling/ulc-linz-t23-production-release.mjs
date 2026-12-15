/**
 * T23 production candidate: exact T19 live source + ONLY the three byte-verified
 * T20/T21/T22 UI changes already deployed and accepted on the isolated Stage.
 * No Stage-only readiness patches, generic main source copy, DB migration or writes.
 */
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { assembleUlcT19Source, verifyUlcT19SourceHead, verifyUlcT19ProviderState } from "./ulc-linz-t19-canonical-banner-release.mjs";
import { T20_STAGE_UI_OVERLAY, T20_HANDOFF_FROM, T20_HANDOFF_TO } from "./ulc-linz-t19-stage-release.mjs";
import { T21_USER_ADMIN_OVERLAY } from "./ulc-linz-t21-user-admin-stage-overlay.mjs";
import { T22_TRAINING_BLOCKS_OVERLAY } from "./ulc-linz-t22-training-block-stage-overlay.mjs";
import { loadT11LivePlan, validateT11LivePlan } from "./ulc-linz-t11-live-release.mjs";
import { requireCurrentUlcLinzCloudflareDeployment } from "./ulc-linz-cloudflare-current-deployment.mjs";

export const RELEASE_ID = "t23-bundled-t20-t21-t22-production-20261206";
export const T19_LIVE_RELEASE_SHA = "95c2d9bfdba0ef79683f084acd30498e62cf2211";
export const TARGET_WORKER = "appbasis-ulc-linz-production";
const TAG = "ulc-linz-production-runtime-v1";
const SHA = /^[a-f0-9]{40}$/;
const HEX64 = /^[a-f0-9]{64}$/;
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;

function must(ok,reason) {
  if (!ok) throw new Error("ULC T23 production release denied: " + reason);
}
function gitBlobHash(bytes) {
  return createHash("sha1").update("blob " + bytes.length + "\0").update(bytes).digest("hex");
}
function replaceExactlyOnce(value,from,to) {
  must(typeof from === "string" && typeof to === "string" && from !== to && from.length > 0,
    "invalid reviewed patch");
  must(value.split(from).length === 2,"reviewed patch source anchor missing or repeated");
  return value.replace(from,to);
}
function safeFile(root,path) {
  const base=resolve(root), abs=resolve(base,path);
  must(abs.startsWith(base+sep),"UI path escapes isolated production build");
  return abs;
}
const REVIEWED_UI_FILES = Object.freeze([
  Object.freeze({
    path:T20_STAGE_UI_OVERLAY.path,
    fromBlob:"154cdf739ba4077c6a3bccd88af988fea948902e",
    toBlob:"d21ce04b835654343407696f2f5480a43ce3c499",
    patches:Object.freeze([[T20_HANDOFF_FROM,T20_HANDOFF_TO]]),
  }),
  Object.freeze({
    path:T21_USER_ADMIN_OVERLAY.path,
    fromBlob:"61155b7021b1da87cb918a100d3587b4ccb17485",
    toBlob:"a292d29a69a6d0d2bb5f5b639dda12ab1538739a",
    patches:T21_USER_ADMIN_OVERLAY.patches,
  }),
  Object.freeze({
    path:T22_TRAINING_BLOCKS_OVERLAY.path,
    fromBlob:"b34e21553ed032bf1acb896829d64bd77bbf0f14",
    toBlob:"627b9676e7728005b00dd86b20ba6a0cbcbc813a",
    patches:T22_TRAINING_BLOCKS_OVERLAY.patches,
  }),
]);

export function verifyUlcT23SourceHead(historicalHead) {
  const source=verifyUlcT19SourceHead(historicalHead);
  must(source.filesCopied===46 && source.databaseMigrations===0 &&
    source.unreviewedRuntimeFiles===0,"T19 protected source contract drift");
  must(REVIEWED_UI_FILES.length===3 &&
    new Set(REVIEWED_UI_FILES.map(x=>x.path)).size===3 &&
    REVIEWED_UI_FILES.every(x=>x.path.startsWith("apps/ulc-linz/worker/") &&
      SHA.test(x.fromBlob) && SHA.test(x.toBlob) && x.fromBlob!==x.toBlob),
    "unexpected production overlay targets");
  must(REVIEWED_UI_FILES[0].path==="apps/ulc-linz/worker/training-documentation-ui.ts" &&
    T20_STAGE_UI_OVERLAY.t19Blob===REVIEWED_UI_FILES[0].fromBlob &&
    T20_STAGE_UI_OVERLAY.reviewedBlob===REVIEWED_UI_FILES[0].toBlob &&
    REVIEWED_UI_FILES[0].patches.length===1,"T20 reviewed blob drift");
  must(REVIEWED_UI_FILES[1].path==="apps/ulc-linz/worker/user-admin-ui.ts" &&
    T21_USER_ADMIN_OVERLAY.t19Blob===REVIEWED_UI_FILES[1].fromBlob &&
    T21_USER_ADMIN_OVERLAY.reviewedBlob===REVIEWED_UI_FILES[1].toBlob &&
    REVIEWED_UI_FILES[1].patches.length===8,"T21 reviewed blob drift");
  must(REVIEWED_UI_FILES[2].path==="apps/ulc-linz/worker/training-blocks-ui.ts" &&
    T22_TRAINING_BLOCKS_OVERLAY.t19Blob===REVIEWED_UI_FILES[2].fromBlob &&
    T22_TRAINING_BLOCKS_OVERLAY.reviewedBlob===REVIEWED_UI_FILES[2].toBlob &&
    REVIEWED_UI_FILES[2].patches.length===5,"T22 reviewed blob drift");
  must(REVIEWED_UI_FILES.reduce((n,x)=>n+x.patches.length,0)===14,
    "unexpected production UI replacement count");
  return Object.freeze({
    releaseId:RELEASE_ID,sourceBase:T19_LIVE_RELEASE_SHA,
    worker:TARGET_WORKER,filesCopied:46,
    exactUiOverlays:3,exactUiReplacements:14,
    productionBaseIsT19:true,stageOnlySafetyPatchesApplied:0,
    databaseMigrations:0,unreviewedRuntimeFiles:0,
  });
}
export async function assembleUlcT23Source(root,historicalHead) {
  must(typeof root==="string"&&root.startsWith("/")&&resolve(root)!==process.cwd(),
    "production source must be reconstructed in an isolated absolute directory");
  verifyUlcT23SourceHead(historicalHead);
  const base=resolve(root);
  const old=await assembleUlcT19Source(base,historicalHead);
  must(old.filesCopied===46&&old.t18LivePreserved===true&&
    old.databaseMigrations===0&&old.unreviewedRuntimeFiles===0,
    "underlying T19 live source mismatch");
  for(const entry of REVIEWED_UI_FILES) {
    const path=safeFile(base,entry.path);
    const original=await readFile(path);
    must(gitBlobHash(original)===entry.fromBlob,
      "live T19 UI blob differs: " + entry.path);
    let revised=original.toString("utf8");
    for(const [from,to] of entry.patches) revised=replaceExactlyOnce(revised,from,to);
    must(gitBlobHash(Buffer.from(revised,"utf8"))===entry.toBlob,
      "reviewed T20/T21/T22 result differs: " + entry.path);
    await writeFile(path,revised,{mode:0o644});
    must(gitBlobHash(await readFile(path))===entry.toBlob,
      "reviewed UI file read-back mismatch: " + entry.path);
  }
  const doc=await readFile(safeFile(base,REVIEWED_UI_FILES[0].path),"utf8");
  const users=await readFile(safeFile(base,REVIEWED_UI_FILES[1].path),"utf8");
  const blocks=await readFile(safeFile(base,REVIEWED_UI_FILES[2].path),"utf8");
  must(doc.includes("return loadTrainingDocumentationDay(true);") &&
    doc.includes("trainingDocumentationBusy"),"T20 handoff guard missing");
  must(users.includes('user.username === "ulc.production.admin"') &&
    users.includes('id="user-admin-access-pending"') &&
    users.includes("function refreshUserAdminAccessPending()"),
    "T18 technical-account hide or T21 rights display missing");
  must(blocks.includes('class="training-block-filter-search"') &&
    blocks.includes('<option value="clubwide">Generell gültig</option>') &&
    blocks.includes('const advancedCount = Number(status !== "active");'),
    "T22 visible filters missing");
  // Production-specific SQL readiness files come unmodified from T19; the four
  // weaker Stage-only readiness/source-origin patches are intentionally absent.
  const prodReadiness=await readFile(safeFile(base,"apps/ulc-linz/worker/training-documentation-production-readiness.ts"));
  must(gitBlobHash(prodReadiness)==="9002bfa03485014a548de3a76e3249f822a7d860",
    "T19 production SQL-readiness source altered; refusing Stage-only guards");
  return Object.freeze({
    releaseId:RELEASE_ID,root:base,sourceBase:T19_LIVE_RELEASE_SHA,
    filesCopied:old.filesCopied,reviewedUiOverlays:3,reviewedUiReplacements:14,
    databaseMigrations:0,stageOnlySafetyPatchesApplied:0,
    preservedUnreviewedRuntimeFiles:0,targetWorker:TARGET_WORKER
  });
}
function annotated(x,sha,auth,origin) {
  return x?.annotations?.["workers/tag"]===TAG &&
    x?.annotations?.["workers/message"]===
      "AppBasis ulc-linz production runtime "+sha+" auth-hmac:"+auth+" origin-hmac:"+origin;
}
export function verifyUlcT23ProviderState({
  workerResponse,scriptsResponse,versionsResponse,deploymentsResponse,
  authHmac,originHmac,releaseSha,phase,plan,live,
  expectedBaseVersion=null,expectedNewVersion=null
}) {
  validateT11LivePlan(plan,live);
  must(HEX64.test(authHmac)&&HEX64.test(originHmac)&&SHA.test(releaseSha)&&
    releaseSha!==T19_LIVE_RELEASE_SHA,"release provenance identity invalid");
  must(["preflight","uploaded","resume","deployed","rollback-ready","rolled-back"].includes(phase),
    "unapproved release phase");
  const w=workerResponse?.result;
  must(workerResponse?.success===true&&w?.name===TARGET_WORKER&&
    w?.subdomain?.enabled===true&&w.subdomain?.previews_enabled===false&&
    Array.isArray(w.references?.domains)&&w.references.domains.length===0,
    "production Worker ingress changed");
  must(scriptsResponse?.success===true&&Array.isArray(scriptsResponse.result)&&
    scriptsResponse.result.filter(v=>v?.id===TARGET_WORKER).length===1,
    "Worker inventory invalid");
  const script=scriptsResponse.result.find(v=>v?.id===TARGET_WORKER);
  must(script.routes==null||(Array.isArray(script.routes)&&script.routes.length===0),
    "unexpected production route");
  must(versionsResponse?.success===true&&Array.isArray(versionsResponse.result)&&
    deploymentsResponse?.success===true,"provider version/deployment inventory invalid");
  const versions=versionsResponse.result;
  const previous=versions.filter(v=>annotated(v,T19_LIVE_RELEASE_SHA,authHmac,originHmac));
  must(previous.length===1&&UUID.test(previous[0].id),"exact protected live T19 version absent");
  const t18=versions.filter(v=>annotated(v,"125ce69f35340a47f60c2c6ca2280c752133e375",authHmac,originHmac));
  must(t18.length===1&&UUID.test(t18[0].id),"protected T18 provenance absent");
  if(expectedBaseVersion!==null)
    must(UUID.test(expectedBaseVersion)&&expectedBaseVersion===previous[0].id,
      "production T19 baseline version drift");
  const next=versions.filter(v=>annotated(v,releaseSha,authHmac,originHmac));
  must(next.length<2,"duplicate or ambiguous reviewed T23 version");
  const deployment=requireCurrentUlcLinzCloudflareDeployment(
    deploymentsResponse.result?.deployments,{label:"ULC T23 protected bundled production update"});
  const active=deployment.version?.version_id;
  if(phase==="preflight") {
    // Reuse the complete independently reviewed historic T19 provider contract
    // while T19 is still at 100%; it checks older release ancestry too.
    verifyUlcT19ProviderState({
      workerResponse,scriptsResponse,versionsResponse,deploymentsResponse,
      authHmac,originHmac,releaseSha:T19_LIVE_RELEASE_SHA,
      phase:"deployed",live,plan,
    });
    must(next.length===0&&active===previous[0].id,
      "live production not exactly T19 or next version already uploaded");
  } else {
    must(next.length===1&&UUID.test(next[0].id)&&next[0].id!==previous[0].id,
      "exact reviewed T23 version absent");
    if(expectedNewVersion!==null)
      must(UUID.test(expectedNewVersion)&&expectedNewVersion===next[0].id,
        "reviewed T23 version changed");
    const targetActive=["deployed","rollback-ready"].includes(phase)
      ?next[0].id:previous[0].id;
    must(active===targetActive,"unexpected production active version or traffic split");
  }
  return Object.freeze({
    phase,previousVersion:previous[0].id,targetVersion:next[0]?.id??null,
    targetWorker:TARGET_WORKER,protectsAuthIngressAndDatabaseBindings:true,
    requiresNoDatabaseMigration:true
  });
}
async function cli() {
  const [mode,...args]=process.argv.slice(2);
  if(mode==="manifest" && args.length===0) {
    console.log(JSON.stringify(verifyUlcT23SourceHead()));return;
  }
  if(mode==="source" && args.length===1) {
    console.log(JSON.stringify(await assembleUlcT23Source(args[0])));return;
  }
  if(mode==="state" && args.length===5) {
    const [phase,...paths]=args,{plan,live}=await loadT11LivePlan();
    const [workerResponse,scriptsResponse,versionsResponse,deploymentsResponse]=
      await Promise.all(paths.map(p=>readFile(resolve(p),"utf8").then(JSON.parse)));
    console.log(JSON.stringify(verifyUlcT23ProviderState({
      workerResponse,scriptsResponse,versionsResponse,deploymentsResponse,
      authHmac:process.env.AUTH_SECRET_FINGERPRINT,
      originHmac:process.env.PILOT_ORIGIN_FINGERPRINT,
      releaseSha:process.env.RELEASE_SHA||process.env.GITHUB_SHA,
      phase,plan,live,
      expectedBaseVersion:process.env.EXPECTED_BASE_VERSION||null,
      expectedNewVersion:process.env.EXPECTED_NEW_VERSION||null,
    })));return;
  }
  throw new Error("Usage: T23 <manifest|source ABSOLUTE_ROOT|state PHASE WORKER SCRIPTS VERSIONS DEPLOYMENTS>");
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)
  cli().catch(e=>{console.error(e instanceof Error?e.message:"ULC T23 production release invalid");process.exitCode=1;});
