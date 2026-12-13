/**
 * Compare ONLY provider metadata of the current Production and K04 Stage Worker.
 * No token, binding value, database URL or raw provider response is logged.
 * Never writes a Worker or user account.
 */
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { CANONICAL_WORKER, LEGACY_WORKER, CANONICAL_ORIGIN, LEGACY_ORIGIN } from "./ulc-linz-canonical-origin-audit.mjs";
import { requireCurrentUlcLinzCloudflareDeployment } from "./ulc-linz-cloudflare-current-deployment.mjs";
const API="https://api.cloudflare.com/client/v4";
const ACCOUNT=/^[a-f0-9]{32}$/i;
const UUID=/^[a-f0-9]{8}-[a-f0-9-]{27,}$/i;
const marker="AppBasis ulc-linz production runtime ";
// Neon Preview project's currently observed branch main endpoint (05.12.2026):
// hashes only, never raw endpoint hostnames in source or public Actions output.
// Both direct and pooler hostname encodings are admitted. A match proves a
// provider *binding*, not an application-compatible schema or safe migration.
const KNOWN_PREVIEW_MAIN_ENDPOINT_SHA256=Object.freeze([
  "ce40fa9d541e50db7d3087ced135108af0fd69bd3e59dfbf6d24777ce5687f54",
  "a5c0aeb17d600084488e9153e5c19664b313e6478fa9367dc8b5661c4640502a",
]);

function ensure(x,message){if(!x)throw new Error("ULC legacy bindings read: "+message);}
function unique(bindings,name) {
 const found=bindings.filter(x=>x?.name===name);
 return found.length===1 ? found[0] : null;
}
export function summarizeBindingComparison({canonicalResponse,legacyResponse,canonicalVersion,legacyVersion}) {
 const prod=canonicalResponse?.result?.resources?.bindings;
 const old=legacyResponse?.result?.resources?.bindings;
 ensure(canonicalResponse?.success===true&&canonicalResponse.result?.id===canonicalVersion&&
   Array.isArray(prod),"canonical version bindings unknown");
 ensure(legacyResponse?.success===true&&legacyResponse.result?.id===legacyVersion&&
   Array.isArray(old),"historical version bindings unknown");
 const app=unique(prod,"HYPERDRIVE"),oldApp=unique(old,"HYPERDRIVE");
 const logs=unique(prod,"SECURITY_LOG_HYPERDRIVE"),oldLogs=unique(old,"SECURITY_LOG_HYPERDRIVE");
 const base=unique(prod,"APPBASIS_BASE_URL"),oldBase=unique(old,"APPBASIS_BASE_URL");
 const auth=unique(prod,"BETTER_AUTH_SECRET"),oldAuth=unique(old,"BETTER_AUTH_SECRET");
 // The historical hostname is the K04 STAGE Worker, not a second production
 // Worker. These are exact existing K04 Stage runtime/tenant guard flags.
 // Provider readback is not evidence that Better Auth secret VALUES differ.
 const plain=(rows,name)=>{
   const x=unique(rows,name);
   return x?.type==="plain_text"?x.text:null;
 };
 const stageRuntimeContract=
   plain(old,"APPBASIS_RUNTIME_ENVIRONMENT")==="generated-preview-ulc-linz"&&
   plain(old,"APPBASIS_REGISTRATION_CALENDAR_V17")==="t19-stage-protected"&&
   plain(old,"APPBASIS_ULC_PILOT_TRAINING_WRITE_GUARD")==="disabled"&&
   !prod.some(x=>x.name==="APPBASIS_RUNTIME_ENVIRONMENT"||
                 x.name==="APPBASIS_REGISTRATION_CALENDAR_V17")&&
   ![...prod,...old].some(x=>
     x.name==="DATABASE_URL"||
     x.name==="ULC_LINZ_PRODUCTION_MIGRATION_DATABASE_URL");
 ensure(app?.type==="hyperdrive"&&typeof app.id==="string"&&app.id.length>0&&
   logs?.type==="hyperdrive"&&typeof logs.id==="string"&&logs.id.length>0&&
   base?.type==="plain_text"&&base.text===CANONICAL_ORIGIN&&
   auth?.type==="secret_text","canonical production binding contract drift");
 function compare(a,b) {
   if(b?.type!=="hyperdrive"||typeof b.id!=="string"||!b.id) return "UNKNOWN";
   return a.id===b.id?"SAME":"DIFFERENT";
 }
 return Object.freeze({
  applicationDatabaseBinding:compare(app,oldApp),
  securityLogDatabaseBinding:compare(logs,oldLogs),
  canonicalConfiguredBaseUrl:"CANONICAL",
  legacyConfiguredBaseUrl:oldBase?.type!=="plain_text"?"UNKNOWN":
    oldBase.text===LEGACY_ORIGIN?"LEGACY":
    oldBase.text===CANONICAL_ORIGIN?"CANONICAL":"OTHER",
  authenticationSecretBinding:
   oldAuth?.type==="secret_text"?"PRESENT_VALUE_NOT_READABLE":"UNKNOWN",
  // Never claim secret equality. Cloudflare returns only the existence
  // of the opaque Better-Auth secret binding.
  authenticationSecretsEqual:"UNVERIFIABLE",
  stageRuntimeContract,
  // Separate Hyperdrive IDs alone are insufficient to prove distinct Neon
  // targets. inspectLegacyBindings independently compares physical origins.
 });
}
function canonicalHyperdriveHost(value) {
 if(typeof value!=="string"||!value||value!==value.trim())return null;
 let hostname=value.toLowerCase();
 while(hostname.endsWith("."))hostname=hostname.slice(0,-1);
 if(!hostname||hostname.includes("/")||hostname.includes(":")||
    hostname.includes(" ")||hostname.includes("@"))return null;
 if(!hostname.endsWith(".neon.tech"))return hostname;
 const labels=hostname.split(".");
 // Match the exact Neon alias rule in ulc-linz-m5-restore-target.mjs:
 // a direct and -pooler hostname of ONE ep-* host identify the same DB.
 if(!labels[0]?.startsWith("ep-"))return null;
 labels[0]=labels[0].replace(/-pooler$/,"");
 return labels.join(".");
}
export function compareHyperdriveOrigins(canonicalConfig,legacyConfig) {
 const a=canonicalConfig?.result?.origin;
 const b=legacyConfig?.result?.origin;
 if(canonicalConfig?.success!==true||legacyConfig?.success!==true||
    typeof a?.database!=="string"||!a.database||
    typeof b?.database!=="string"||!b.database)return "UNKNOWN";
 const aHost=canonicalHyperdriveHost(a?.host);
 const bHost=canonicalHyperdriveHost(b?.host);
 if(!aHost||!bHost)return "UNKNOWN";
 // Different Hyperdrive IDs and/or direct/-pooler hostnames can still
 // point to the SAME physical Neon endpoint AND database. Fail closed.
 // Never output either original or normalized host/database/credentials.
 return aHost===bHost&&a.database===b.database ?
   "SAME_ENDPOINT_DATABASE" : "DIFFERENT_ENDPOINT_OR_DATABASE";
}
/**
 * Cross-check the historical Worker's opaque Hyperdrive origin with the
 * separately inventoried Neon preview endpoint. No database reads or writes,
 * credentials, endpoint names, or secret values are exposed.
 *
 * Tests may provide synthetic allowlisted hashes; production uses only the
 * independently observed and hash-pinned Neon preview-main hosts.
 */
export function classifyKnownPreviewNeonTarget(
  response,
  {allowedHostHashes=KNOWN_PREVIEW_MAIN_ENDPOINT_SHA256,expectedDatabase="neondb"}={},
) {
  const origin=response?.result?.origin;
  if(response?.success!==true||
     typeof origin?.host!=="string"||!origin.host||
     typeof origin?.database!=="string"||!origin.database)
    return "UNKNOWN";
  const hash=createHash("sha256").update(origin.host).digest("hex");
  if(!Array.isArray(allowedHostHashes)||!allowedHostHashes.every(x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x)))
    return "UNKNOWN";
  if(!allowedHostHashes.includes(hash))return "OTHER_TARGET";
  return origin.database===expectedDatabase ?
    "MATCHES_PREVIEW_MAIN" : "HOST_MATCH_DATABASE_DIFFERENT";
}

export async function inspectLegacyBindings({fetchImpl=fetch,accountId,apiToken,output=process.stdout}) {
 ensure(ACCOUNT.test(accountId||""),"Cloudflare account ID invalid");
 ensure(typeof apiToken==="string"&&apiToken.length>=16,"Cloudflare read credential missing");
 const headers={Authorization:"Bearer "+apiToken};
 async function provider(path) {
  const r=await fetchImpl(API+"/accounts/"+accountId+path,{method:"GET",headers,redirect:"manual"});
  ensure(r?.status===200,"Cloudflare GET unavailable");
  let v;try{v=await r.json();}catch{throw new Error("Cloudflare JSON invalid");}
  ensure(v?.success===true,"Cloudflare API read invalid");
  return v;
 }
 async function state(name) {
  const deployments=await provider("/workers/scripts/"+name+"/deployments");
  const {version}=requireCurrentUlcLinzCloudflareDeployment(
   deployments.result?.deployments,{label:"ULC legacy configuration inventory"});
  ensure(UUID.test(version.version_id),"active version ID invalid");
  const details=await provider("/workers/scripts/"+name+"/versions/"+version.version_id);
  return {versionId:version.version_id,details};
 }
 const [canonical,legacy]=await Promise.all([state(CANONICAL_WORKER),state(LEGACY_WORKER)]);
 const comparison=summarizeBindingComparison({
  canonicalResponse:canonical.details,legacyResponse:legacy.details,
  canonicalVersion:canonical.versionId,legacyVersion:legacy.versionId,
 });
 const activeAppBinding=(details)=>details.result?.resources?.bindings?.filter(
   x=>x?.name==="HYPERDRIVE"&&x.type==="hyperdrive"&&
      typeof x.id==="string"&&x.id.length>0)??[];
 const appCanonical=activeAppBinding(canonical.details);
 const appLegacy=activeAppBinding(legacy.details);
 ensure(appCanonical.length===1,"canonical application binding missing");
 let physicalOriginComparison="UNKNOWN";
 let knownPreviewTarget="UNKNOWN";
 if(appLegacy.length===1) {
  const [canonicalConfig,legacyConfig]=await Promise.all([
   provider("/hyperdrive/configs/"+encodeURIComponent(appCanonical[0].id)),
   provider("/hyperdrive/configs/"+encodeURIComponent(appLegacy[0].id)),
  ]);
  physicalOriginComparison=compareHyperdriveOrigins(canonicalConfig,legacyConfig);
  knownPreviewTarget=classifyKnownPreviewNeonTarget(legacyConfig);
 }
 const canonicalSource=canonical.details.result?.annotations?.["workers/message"];
 const legacySource=legacy.details.result?.annotations?.["workers/message"];
 const summary=Object.freeze({
  ...comparison,
  physicalApplicationOrigin:physicalOriginComparison,
  knownPreviewTarget,
  canonicalReleaseTagged:typeof canonicalSource==="string"&&canonicalSource.startsWith(marker),
  legacyProductionTagged:typeof legacySource==="string"&&legacySource.startsWith(marker),
  canonicalWorker:CANONICAL_WORKER,legacyWorker:LEGACY_WORKER,
 });
 const lines=[
  "### ULC Linz Worker binding comparison – Cloudflare read-only",
  "- Canonical origin: "+CANONICAL_ORIGIN,
  "- Historical origin: "+LEGACY_ORIGIN,
  "- Application database binding: **"+summary.applicationDatabaseBinding+"**",
  "- Application Hyperdrive Neon origin comparison: **"+summary.physicalApplicationOrigin+"**",
  "- Historical Worker points to independently inventoried Neon preview main: **"+summary.knownPreviewTarget+"** (schema readiness NOT inferred)",
  "- Security log database binding: **"+summary.securityLogDatabaseBinding+"**",
  "- Canonical configured base URL: "+summary.canonicalConfiguredBaseUrl,
  "- Historical configured base URL: **"+summary.legacyConfiguredBaseUrl+"**",
  "- Stage runtime/tenant guard flags: **"+(summary.stageRuntimeContract?"MATCH":"DRIFT_OR_UNKNOWN")+"**",
  "- Auth secret binding on historical Worker: "+summary.authenticationSecretBinding,
  "- Auth secret equality: UNVERIFIABLE (secret contents deliberately never read)",
  "- Canonical protected release marker: "+(summary.canonicalReleaseTagged?"YES":"NO"),
  "- Historical protected release marker: "+(summary.legacyProductionTagged?"YES":"NO"),
  "- No raw Worker versions, binding IDs, token, secrets or DB connection details disclosed.",
 ];
 output.write(lines.join("\n")+"\n");
 return summary;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
 inspectLegacyBindings({accountId:process.env.CLOUDFLARE_ACCOUNT_ID,apiToken:process.env.CLOUDFLARE_API_TOKEN})
 .catch(e=>{console.error(e instanceof Error?e.message:"ULC binding read invalid");process.exitCode=1;});
}
