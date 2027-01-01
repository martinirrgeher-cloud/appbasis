/** Synthetic CI fixture ONLY. In production policy/grant and all pins must
 * be supplied independently, never computed from candidate evidence. */
import {createHash} from "node:crypto";
const hash=x=>createHash("sha256").update(x).digest("hex");
export function syntheticProvisionFixture(p,kind,now,legacyAnchorBytes){
  const {runId:legacyRunId,...legacySigner}=p.legacySigner,{runId:buildRunId,...buildSigner}=p.buildSigner;
  const intent={format:"ulc-n44f-signing-intent-v1",legacyAnchorSha256:p.legacyAnchorSha256,candidate:p.candidate,
    uploadPolicy:p.uploadPolicy,legacySigner,buildSigner,maxBuildAgeMs:p.maxBuildAgeMs};
  const intentBytes=JSON.stringify(intent),intentSha256=hash(intentBytes);
  // Independent expected v1 serialization for the synthetic test; exact
  // signer property order is part of the final byte-level digest.
  const finalBytes=Buffer.from(JSON.stringify(p));
  const grant={format:"ulc-n44f-signing-grant-v1",intentSha256,legacyRunId,buildRunId,legacyObservedAt:p.legacyObservedAt,
    buildIssuedAt:p.buildIssuedAt,buildExpiresAt:p.buildExpiresAt,approvedAt:new Date(now-1).toISOString(),
    approvalExpiresAt:new Date(Math.min(now+10000,Date.parse(p.buildExpiresAt))).toISOString(),finalPolicySha256:hash(finalBytes)};
  const grantBytes=JSON.stringify(grant),s=p[kind+"Signer"];
  const environment={ULC_N4_SIGNING_INTENT:intentBytes,ULC_N4_SIGNING_INTENT_SHA256:intentSha256,
    ULC_N4_SIGNING_GRANT:grantBytes,ULC_N4_SIGNING_GRANT_SHA256:hash(grantBytes),ULC_N4_SIGNING_CONFIRMATION:"PREPARE-ULC-N4-SIGNING-INPUTS-ONLY",
    ULC_N4_SIGNING_KIND:kind,GITHUB_REPOSITORY:"martinirrgeher-cloud/appbasis",GITHUB_REF:"refs/heads/main",GITHUB_EVENT_NAME:s.rule.event,
    GITHUB_SHA:s.identity.controllerSha,GITHUB_WORKFLOW_SHA:s.identity.controllerSha,
    GITHUB_WORKFLOW_REF:"martinirrgeher-cloud/appbasis/"+s.identity.workflowPath+"@refs/heads/main",
    GITHUB_RUN_ID:String(s.runId),GITHUB_JOB:s.signingJobKey,GITHUB_RUN_ATTEMPT:"1",GITHUB_ACTOR:s.rule.actor};
  const legacyObservation={subjectBytes:legacyAnchorBytes,
    predicate:{kind:"ulc-legacy-release-anchor-v1",anchorSha256:p.legacyAnchorSha256,runId:legacyRunId,observedAt:p.legacyObservedAt},
    signatureVerified:false,originalArtifactVerified:false,allowsRelease:false,deploymentAuthorized:false};
  return {environment,legacyObservation,finalBytes};
}
