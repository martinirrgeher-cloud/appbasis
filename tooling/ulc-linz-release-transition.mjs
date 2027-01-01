/** N4.4 read-only legacy observation, not production admission. */
import {readLegacyTransitionLedger} from "./ulc-linz-release-github-evidence.mjs";
import {observeReleaseBootstrap} from "./ulc-linz-release-live-target.mjs";
import {canonicalLegacyTransitionSubject,LEGACY_TRANSITION_KIND,transitionHash} from "./ulc-linz-release-transition-contract.mjs";
const stop=(ok,why)=>{if(!ok)throw Error("ULC legacy transition STOP: "+why);};
/** Pure fixture composition, deliberately cannot authenticate inputs. */
export function inspectLegacyTransition({first,live,last}){
  stop(first?.format==="ulc-legacy-transition-ledger-v1"&&last?.format===first.format&&JSON.stringify(first)===JSON.stringify(last)&&
    first.allowsRelease===false&&last.allowsRelease===false,"legacy ledger moved between observations");
  const l=first.legacy,p=live?.provider,d=live?.database;
  stop(live?.format==="ulc-release-bootstrap-v1"&&live.referenceValuesApproved===false&&live.baselineAuthenticated===false&&live.allowsRelease===false&&live.deploymentAuthorized===false&&
    p?.productionVersion===l?.activeWorkerVersion&&p?.productionBuildSha===l?.sourceSha&&p.productionDatabaseSha256===d?.databaseTargetSha256&&
    d?.referenceValuesApproved===false&&d?.allowsRelease===false&&d?.deploymentAuthorized===false&&first.run?.requiredJobs?.length===1,"legacy live observation mismatch");
  const subjectBytes=canonicalLegacyTransitionSubject({kind:LEGACY_TRANSITION_KIND,legacy:{deploymentId:l.deploymentId,statusId:first.status.statusId,runId:l.runId,
    workflowId:first.run.workflowId,jobId:first.run.requiredJobs[0].id,sourceSha:l.sourceSha,activeWorkerVersion:l.activeWorkerVersion,
    legacyPayloadSha256:l.legacyPayloadSha256,legacyBundleDigest:l.legacyBundleDigest},targetSha256:p.targetSha256,runtimeConfigSha256:p.runtimeConfigSha256,
    databaseTargetSha256:d.databaseTargetSha256,schema:d.schema,effectiveAclFormat:d.effectiveAclFormat,effectiveAclSha256:d.effectiveAclSha256});
  return {format:"ulc-legacy-transition-candidate-v1",subjectBytes,anchorSha256:transitionHash(subjectBytes),
    legacyLedgerReadVerified:false,liveReadVerified:false,referenceValuesApproved:false,originalArtifactVerified:false,
    baselineAuthenticated:false,preflightReady:false,allowsRelease:false,deploymentAuthorized:false,status:"BLOCKED"};
}
/** Real observation brackets fixed provider and native DB reads with latest
 * legacy ledger reads. The independent policy supplies BOTH identities. */
export async function observeLegacyTransition({legacyTrust,anchor,token,accountId,apiToken,connection}){
  const trust=structuredClone(legacyTrust),a=structuredClone(anchor),c=structuredClone(connection);
  stop(trust?.sourceSha===a?.sourceSha&&trust?.activeWorkerVersion===a?.activeWorkerVersion,"independent anchor identities differ");
  const start=Date.now(),first=await readLegacyTransitionLedger({trust,token});
  const live=await observeReleaseBootstrap({accountId,apiToken,anchor:a,connection:c});
  const last=await readLegacyTransitionLedger({trust,token}),end=Date.now();
  const dbAt=Date.parse(live.database.observedAt),providerAt=Date.parse(live.provider.observedAt);
  stop(first.legacyLedgerReadVerified===true&&last.legacyLedgerReadVerified===true&&live.provider.providerReadPerformed===true&&live.database.databaseReadPerformed===true&&
    start<=dbAt&&dbAt<=providerAt&&providerAt<=end&&end-start<=360000,"legacy observation missing or expired");
  return {...inspectLegacyTransition({first,live,last}),legacyLedgerReadVerified:true,liveReadVerified:true};
}

/** Prepare an attestation subject only after a fresh real observation exactly
 * matches an independently approved stable digest. The protected caller must
 * bind signer workflow identity, run and eventual completed job evidence.
 * This function has no signing/network write authority.
 */
export async function prepareApprovedLegacyTransition({approvedAnchorSha256,signerRunId,...input}){
  stop(typeof approvedAnchorSha256==="string"&&/^[0-9a-f]{64}$/.test(approvedAnchorSha256)&&Number.isSafeInteger(signerRunId)&&signerRunId>0,"independent anchor approval or signer run missing");
  const result=await observeLegacyTransition(input);
  stop(result.anchorSha256===approvedAnchorSha256,"fresh legacy anchor differs from independent approval");
  return {subjectBytes:result.subjectBytes,predicate:{kind:LEGACY_TRANSITION_KIND,anchorSha256:result.anchorSha256,runId:signerRunId,observedAt:new Date().toISOString()},
    signatureVerified:false,originalArtifactVerified:false,allowsRelease:false,deploymentAuthorized:false};
}
