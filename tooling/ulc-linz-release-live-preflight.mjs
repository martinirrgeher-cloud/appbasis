/** N4.3b: actual source + bounded target/database observations.
 * Separate source-only candidate; not wired into the production gates.
 */
import { createHash } from "node:crypto";
import { liveFailure, inLiveScopeAsync } from "./ulc-linz-release-live-diagnostics.mjs";
import { runReleaseSourcePreflight } from "./ulc-linz-release-preflight.mjs";
import { observeReleaseLiveTargetAndDatabase } from "./ulc-linz-release-live-target.mjs";
const hash=x=>createHash("sha256").update(JSON.stringify(x)).digest("hex");
const stop=(ok,why)=>{if(!ok)throw liveFailure("preflight",why);};
const freeze=x=>{if(x&&typeof x==="object"){Object.values(x).forEach(freeze);Object.freeze(x);}return x;};
/** All inputs (including provider/DB credentials and ACL pin) must originate
 * in the independently protected runner. Never accepts pre-verified inputs,
 * arbitrary callbacks, network URLs, SQL, caller clock or caller PASS flags.
 * A matching point-in-time proof is not a pre-mutation fence or release GO.
 */
export async function runReleaseLivePreflight({sourceInput,accountId,apiToken,connection,aclTrust,expectedSourceSha}){
  stop(typeof expectedSourceSha==="string"&&/^[0-9a-f]{40}$/.test(expectedSourceSha),"exact expected source SHA required");
  const databasePolicy=structuredClone({accountId,apiToken,connection,aclTrust});
  const source=await inLiveScopeAsync("SOURCE_EVIDENCE",()=>runReleaseSourcePreflight(sourceInput));
  const start=Date.parse(source.report.observedAt),expires=Date.parse(source.report.sourceProof.buildExpiresAt);
  stop(source.report.sourceEvidenceVerified===true&&source.report.status==="BLOCKED"&&source.report.allowsRelease===false&&Number.isFinite(start)&&Number.isFinite(expires)&&start<=Date.now()&&Date.now()<expires,"source proof missing or expired");
  stop(source.plan.candidate.sourceSha===expectedSourceSha,"signed candidate differs from expected source SHA");
  const baseline=source.plan.baseline;
  const live=await observeReleaseLiveTargetAndDatabase({...databasePolicy,baseline});
  const now=Date.now(),dbAt=Date.parse(live.database.observedAt),providerAt=Date.parse(live.provider.observedAt);
  stop(start<=dbAt&&dbAt<=providerAt&&providerAt<=now&&now<expires&&now-start<=300000,"live evidence expired or out of order");
  stop(live.provider.providerReadPerformed===true&&live.database.databaseReadPerformed===true&&
    live.database.receiptSha256===baseline.receiptSha256&&live.provider.targetSha256===baseline.targetSha256&&live.provider.productionDatabaseSha256===live.database.databaseTargetSha256&&
    live.provider.productionVersion===baseline.activeWorkerVersion&&live.provider.productionBuildSha===baseline.sourceSha&&live.provider.runtimeConfigSha256===baseline.runtimeConfigSha256,"live evidence not bound to exact source baseline");
  // Preserve all other source/critical/stage/restore/operator prerequisites.
  const checkId="live-target-and-schema-match";
  stop(source.report.checks.filter(row=>row.phase==="VERIFY_INPUTS"&&row.checkId===checkId&&row.status==="BLOCKED").length===1,"live check missing or ambiguous");
  const checks=source.report.checks.map(row=>row.phase==="VERIFY_INPUTS"&&row.checkId===checkId?{...row,status:"VERIFIED",reason:"EXACT_RECEIPT_BOUND_PROVIDER_AND_DATABASE_READBACK"}:row);
  const report={format:"ulc-release-live-preflight-v1",planSha256:source.plan.planSha256,sourceReportSha256:source.report.reportSha256,
    providerEvidenceSha256:live.provider.evidenceSha256,databaseEvidenceSha256:live.database.evidenceSha256,
    checks,blockedPreflightChecks:source.report.blockedPreflightChecks.filter(id=>id!==checkId),observedAt:new Date(now).toISOString(),
    status:"BLOCKED",preflightReady:false,allowsRelease:false,deploymentAuthorized:false};
  return freeze({format:"ulc-release-live-preflight-result-v1",plan:source.plan,sourceReport:source.report,provider:live.provider,database:live.database,report:{...report,reportSha256:hash(report)},allowsRelease:false,deploymentAuthorized:false});
}
