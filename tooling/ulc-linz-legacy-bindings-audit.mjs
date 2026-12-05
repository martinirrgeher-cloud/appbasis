/**
 * Compare ONLY public metadata of the current production and historical Worker.
 * No token, binding value, database URL or raw provider response is logged.
 * Never writes a Worker or user account.
 */
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { CANONICAL_WORKER, LEGACY_WORKER, CANONICAL_ORIGIN, LEGACY_ORIGIN } from "./ulc-linz-canonical-origin-audit.mjs";
import { requireCurrentUlcLinzCloudflareDeployment } from "./ulc-linz-cloudflare-current-deployment.mjs";
const API="https://api.cloudflare.com/client/v4";
const ACCOUNT=/^[a-f0-9]{32}$/i;
const UUID=/^[a-f0-9]{8}-[a-f0-9-]{27,}$/i;
const marker="AppBasis ulc-linz production runtime ";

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
 });
}
export function compareHyperdriveOrigins(canonicalConfig,legacyConfig) {
 const a=canonicalConfig?.result?.origin;
 const b=legacyConfig?.result?.origin;
 if(canonicalConfig?.success!==true||legacyConfig?.success!==true||
    typeof a?.host!=="string"||!a.host||typeof b?.host!=="string"||!b.host||
    typeof a?.database!=="string"||!a.database||
    typeof b?.database!=="string"||!b.database) return "UNKNOWN";
 // Different Hyperdrive IDs can still reference the SAME Neon database.
 // Do not print origin hostname, database name, user or credentials.
 return a.host===b.host&&a.database===b.database ?
   "SAME_ENDPOINT_DATABASE" : "DIFFERENT_ENDPOINT_OR_DATABASE";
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
 if(appLegacy.length===1) {
  const [canonicalConfig,legacyConfig]=await Promise.all([
   provider("/hyperdrive/configs/"+encodeURIComponent(appCanonical[0].id)),
   provider("/hyperdrive/configs/"+encodeURIComponent(appLegacy[0].id)),
  ]);
  physicalOriginComparison=compareHyperdriveOrigins(canonicalConfig,legacyConfig);
 }
 const canonicalSource=canonical.details.result?.annotations?.["workers/message"];
 const legacySource=legacy.details.result?.annotations?.["workers/message"];
 const summary=Object.freeze({
  ...comparison,
  physicalApplicationOrigin:physicalOriginComparison,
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
  "- Security log database binding: **"+summary.securityLogDatabaseBinding+"**",
  "- Canonical configured base URL: "+summary.canonicalConfiguredBaseUrl,
  "- Historical configured base URL: **"+summary.legacyConfiguredBaseUrl+"**",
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
