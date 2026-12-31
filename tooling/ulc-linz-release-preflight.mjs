/** AP26.N4.3a: compose verified source evidence with the exact shadow plan.
 * This is the first read-only preflight stage, never production admission.
 */
import { createHash } from "node:crypto";
import { verifyLatestReleaseEvidence, verifyCandidateSourceCI } from "./ulc-linz-release-github-evidence.mjs";
import { buildGitBoundShadowPlan } from "./ulc-linz-release-git-source.mjs";

const hash=x=>createHash("sha256").update(JSON.stringify(x)).digest("hex");
const stop=(ok,why)=>{if(!ok)throw Error("ULC release preflight STOP: "+why);};
const freeze=x=>{if(x&&typeof x==="object"){Object.values(x).forEach(freeze);Object.freeze(x);}return x;};
const hex=(x,n)=>typeof x==="string"&&x.length===n&&/^[0-9a-f]+$/.test(x);
function assemble({evidence,source,ci,now},authenticated) {
  stop(Number.isSafeInteger(now)&&now>0&&evidence?.format==="ulc-release-verified-evidence-v1"&&
    source?.format==="ulc-release-git-source-v1"&&ci?.format==="ulc-release-source-ci-v1","evidence format or clock");
  const {attested,github}=evidence,plan=source.plan;
  stop(plan?.format==="ulc-release-shadow-plan-v1"&&hex(plan.planSha256,64)&&Array.isArray(plan.phases),"invalid shadow plan");
  const {planSha256,...body}=plan;
  stop(hash(body)===planSha256,"shadow plan digest mismatch");
  stop(attested?.baseline&&attested?.candidate&&github?.deployment&&github?.status&&
    hash(plan.baseline)===hash(attested.baseline)&&hash(plan.candidate)===hash(attested.candidate)&&
    github.deployment.receiptSha256===plan.baseline.receiptSha256&&ci.sourceSha===plan.candidate.sourceSha,
    "receipt, candidate, Git and source CI identity mismatch");
  stop([evidence,source,plan,attested,github,ci].every(x=>x.allowsRelease===false&&x.deploymentAuthorized===false),"unexpected authorization flag");
  const observed=Date.parse(github.observedAt),ciObserved=Date.parse(ci.observedAt),expires=Date.parse(attested.build?.expiresAt);
  stop(Number.isFinite(observed)&&Number.isFinite(ciObserved)&&Number.isFinite(expires)&&
    observed<=ciObserved&&ciObserved<=now&&now<expires,"preflight evidence expired or out of order");
  if(authenticated)stop(attested.receiptSignatureVerified===true&&attested.buildSignatureVerified===true&&
    attested.latestReceiptVerified===true&&github.latestReceiptVerified===true&&github.runEvidenceVerified===true&&
    source.localGitSourceBound===true&&ci.sourceCiVerified===true,"required trusted source evidence missing");
  const sourceProof={
    receiptSha256:plan.baseline.receiptSha256,deploymentId:github.deployment.id,statusId:github.status.id,
    receiptRunId:github.receiptRun.runId,buildRunId:github.buildRun.runId,
    buildEvidenceSha256:plan.candidate.buildEvidenceSha256,planSha256,sourceCiRunId:ci.runId,
    githubEvidenceSha256:hash(github),sourceCiEvidenceSha256:hash(ci),
    receiptObservedAt:github.observedAt,sourceCiObservedAt:ci.observedAt,buildExpiresAt:attested.build.expiresAt,
  };
  const supported={
    "authenticated-latest-receipt":"SIGNED_RECEIPT_AND_LATEST_GITHUB_READBACK",
    "complete-direct-git-diff":"EXACT_GIT_OBJECTS_AND_REPLAY",
    "exact-build-provenance":"SIGNED_ARTIFACT_AND_SUCCESSFUL_BUILD_RUN",
    "source-ci":"EXACT_CANDIDATE_MAIN_PUSH_CI",
  };
  const preGo=new Set(["VERIFY_INPUTS","CRITICAL_REVIEW","PREFLIGHT","VERIFY_NO_MUTATION"]);
  const checks=plan.phases.flatMap(({phase,requires})=>requires.map(checkId=>{
    if(phase==="VERIFY_INPUTS"&&Object.hasOwn(supported,checkId))
      return {phase,checkId,status:authenticated?"VERIFIED":"BLOCKED",reason:authenticated?supported[checkId]:"UNAUTHENTICATED_FIXTURE"};
    return {phase,checkId,status:"BLOCKED",reason:preGo.has(phase)?"EVIDENCE_NOT_YET_CONNECTED":"PHASE_NOT_REACHED"};
  }));
  const prerequisites=checks.filter(x=>preGo.has(x.phase));
  const result={format:"ulc-release-preflight-v1",planSha256,sourceProof,
    sourceEvidenceVerified:authenticated,checks,blockedPreflightChecks:prerequisites.filter(x=>x.status!=="VERIFIED").map(x=>x.checkId),
    observedAt:new Date(now).toISOString(),status:"BLOCKED",preflightReady:false,allowsRelease:false,deploymentAuthorized:false};
  return freeze({...result,reportSha256:hash(result)});
}

/** Pure report projection; fixture assertions are never authenticated. */
export function inspectReleasePreflight(inputs) {return assemble(inputs,false);}

/** Actual source-only preflight input stage. No caller-supplied plan,
 * pre-verified evidence, CI status, live observation or clock.
 * The signer/trust policies and git executable/repository context must be
 * supplied independently by a protected runner, never by candidate code.
 */
export async function runReleaseSourcePreflight({repositoryDir,receiptBytes,receiptBundleBytes,artifactBytes,buildBundleBytes,signerTrust,trust,ciTrust,token}) {
  const ciPolicy=structuredClone(ciTrust);
  const evidence=await verifyLatestReleaseEvidence({receiptBytes,receiptBundleBytes,artifactBytes,buildBundleBytes,signerTrust,trust,token});
  const source=buildGitBoundShadowPlan({repositoryDir,baseline:evidence.attested.baseline,candidate:evidence.attested.candidate});
  const ci=await verifyCandidateSourceCI({sourceSha:source.plan.candidate.sourceSha,trust:ciPolicy,token});
  const report=assemble({evidence,source,ci,now:Date.now()},true);
  return freeze({format:"ulc-release-source-preflight-v1",plan:source.plan,report,allowsRelease:false,deploymentAuthorized:false});
}
