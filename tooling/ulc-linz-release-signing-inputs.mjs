/** N4.4e: offline protected-policy/signing input contract. No signer, provider
 * transport, credentials, deployment or release admission. The independent
 * policy bytes AND their digest must come from the protected environment.
 * Calling this module, even with synthetic environment values, is not proof
 * that GitHub has actually protected or authenticated those inputs.
 */
import {createHash} from "node:crypto";
import {isDeepStrictEqual} from "node:util";
import {admitProductionPublicUpload} from "./ulc-linz-release-upload-artifact.mjs";
import {parseLegacyTransitionSubject,LEGACY_TRANSITION_KIND,LEGACY_TRANSITION_PREDICATE} from "./ulc-linz-release-transition-contract.mjs";
import {BUILD_PREDICATE,releaseBuildIdentity} from "./ulc-linz-release-attested-inputs.mjs";

const REPO="martinirrgeher-cloud/appbasis";
const hash=x=>createHash("sha256").update(x).digest("hex");
const stop=(ok,why)=>{if(!ok)throw Error("ULC signing input STOP: "+why);};
const keys=(x,fields)=>x!==null&&typeof x==="object"&&!Array.isArray(x)&&isDeepStrictEqual(Object.keys(x).sort(),[...fields].sort());
const hex=(x,n)=>typeof x==="string"&&x.length===n&&/^[a-f0-9]+$/.test(x)&&x!=="0".repeat(n);
const id=x=>Number.isSafeInteger(x)&&x>0;
const time=x=>{const t=typeof x==="string"&&Date.parse(x);stop(Number.isFinite(t)&&new Date(t).toISOString()===x,"invalid UTC time");return t;};
const freeze=x=>{if(x&&typeof x==="object"){Object.values(x).forEach(freeze);Object.freeze(x);}return x;};
const equal=(a,b,why)=>stop(isDeepStrictEqual(a,b),why);

const releaseWorkflow=".github/workflows/ulc-linz-production-only-release.yml";
const skippedReleaseJobs=["n4-pilot-preparation","n4-production-apply","n4-signing-pilot","production-only-worker"];
const releaseSigningJob="n4-release-signing";
const releaseApprovalStep="Reserve protected release signing";
const releaseSigningSteps={legacy:"Attest approved legacy anchor",build:"Attest approved public build"};
export function isCoordinatedReleaseSigner(s){return Object.hasOwn(s??{},"approvalStep");}
export function coordinatedSignersMatch(legacy,build){
  if(!isCoordinatedReleaseSigner(legacy)&&!isCoordinatedReleaseSigner(build))return isDeepStrictEqual(legacy,build);
  if(!isCoordinatedReleaseSigner(legacy)||!isCoordinatedReleaseSigner(build))return false;
  const {signingStep:l,...a}=legacy,{signingStep:b,...c}=build;
  return l===releaseSigningSteps.legacy&&b===releaseSigningSteps.build&&isDeepStrictEqual(a,c);
}
// The sole exception to all-success job inventory is the explicitly pinned
// set of other mutually exclusive modes of the existing protected workflow.
export function expectedSkippedSigningJobs(s){return isCoordinatedReleaseSigner(s)?[...skippedReleaseJobs]:[];}
function signer(x,kind){
  const coordinated=isCoordinatedReleaseSigner(x);
  stop(keys(x,["identity","runId","rule","signingJob","signingJobKey","signingStep",...(coordinated?["approvalStep"]:[])])&&id(x.runId)&&typeof x.signingJobKey==="string"&&/^[a-zA-Z_][a-zA-Z0-9_-]*$/.test(x.signingJobKey)&&
    keys(x.identity,["workflowPath","controllerSha"])&&hex(x.identity.controllerSha,40)&&
    typeof x.identity.workflowPath==="string"&&/^\.github\/workflows\/[a-zA-Z0-9_-]+\.yml$/.test(x.identity.workflowPath),"invalid signer identity");
  const r=x.rule;
  stop(keys(r,["workflowId","event","actor","jobs",...(coordinated?["skippedJobs"]:[])])&&id(r.workflowId)&&r.event==="workflow_dispatch"&&
    typeof r.actor==="string"&&/^[a-zA-Z0-9_-]+(?:\[bot\])?$/.test(r.actor)&&
    Array.isArray(r.jobs)&&r.jobs.length>0&&r.jobs.length<=20,"invalid protected signer run rule");
  const names=new Set();
  for(const j of r.jobs){
    stop(keys(j,["name","steps"])&&typeof j.name==="string"&&j.name.length>0&&!names.has(j.name)&&
      Array.isArray(j.steps)&&j.steps.length>0&&j.steps.length<=100&&j.steps.every(s=>typeof s==="string"&&s.length>0)&&
      new Set(j.steps).size===j.steps.length,"invalid signer job rule");
    names.add(j.name);
  }
  stop(r.jobs.some(j=>j.name===x.signingJob&&j.steps.includes(x.signingStep)),"missing protected signing step");
  if(coordinated){
    stop(x.identity.workflowPath===releaseWorkflow&&r.workflowId===451191301&&r.actor==="martinirrgeher-cloud"&&
      x.signingJob===releaseSigningJob&&x.signingJobKey===releaseSigningJob&&x.approvalStep===releaseApprovalStep&&
      x.signingStep===releaseSigningSteps[kind]&&r.jobs.length===1&&r.jobs[0].name===releaseSigningJob&&
      isDeepStrictEqual(r.skippedJobs,skippedReleaseJobs),"foreign coordinated signer rule");
    const steps=r.jobs[0].steps;
    stop(steps.includes(releaseApprovalStep)&&steps.indexOf(releaseApprovalStep)<steps.indexOf(releaseSigningSteps.legacy)&&
      steps.indexOf(releaseSigningSteps.legacy)<steps.indexOf(releaseSigningSteps.build),"invalid coordinated signer steps");
  }
  return x;
}
export function parseSigningPolicy(raw,pin){
  stop(Buffer.isBuffer(raw)&&raw.length>0&&raw.length<=65536&&hex(pin,64)&&hash(raw)===pin,"independent policy digest mismatch");
  let p;try{p=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(raw));}catch{throw Error("ULC signing input STOP: invalid policy JSON");}
  stop(Buffer.from(JSON.stringify(p)).equals(raw),"noncanonical policy bytes");
  stop(keys(p,["format","legacyAnchorSha256","legacyObservedAt","candidate","uploadPolicy","legacySigner","buildSigner","buildIssuedAt","buildExpiresAt","maxBuildAgeMs"])&&
    p.format==="ulc-n44e-signing-policy-v1"&&hex(p.legacyAnchorSha256,64)&&Number.isSafeInteger(p.maxBuildAgeMs)&&p.maxBuildAgeMs>0&&p.maxBuildAgeMs<=30*86400000,"invalid protected policy");
  signer(p.legacySigner,"legacy");signer(p.buildSigner,"build");
  if(isCoordinatedReleaseSigner(p.legacySigner)||isCoordinatedReleaseSigner(p.buildSigner))stop(coordinatedSignersMatch(p.legacySigner,p.buildSigner),"uncoordinated protected signing run");
  stop(keys(p.candidate,["sourceSha","treeSha","workerArtifactSha256","runtimeConfigSha256","targetSha256","schema"]),"invalid independently approved build identity");
  stop(keys(p.candidate.schema,["replayManifestSha256","contract"])&&keys(p.candidate.schema.contract,["format","shapeSha256","ownerAclDdlSha256"]),"invalid approved schema fields");
  const c=releaseBuildIdentity(p.candidate);
  if(isCoordinatedReleaseSigner(p.legacySigner))stop(c.sourceSha===p.legacySigner.identity.controllerSha,"coordinated signer candidate source mismatch");
  stop([c.sourceSha,c.treeSha,c.workerArtifactSha256,c.runtimeConfigSha256,c.targetSha256,c.schema.replayManifestSha256,c.schema.contract.shapeSha256,c.schema.contract.ownerAclDdlSha256].every(x=>hex(x,x.length)),"zero identity digest");
  return p;
}

/** Recreate proposed unsigned predicates from exact protected pins and bytes.
 * The legacy attestation and build attestation remain distinct N4.2/N4.4
 * subjects. policySha256 is an external approval pin, NOT a signed predicate
 * field. Consumers must hold that same independent pin during readback.
 */
export function prepareSigningInputs({policyBytes,expectedPolicySha256,legacyAnchorBytes,artifact,productionConfig,now}){
  const p=parseSigningPolicy(policyBytes,expectedPolicySha256),c=releaseBuildIdentity(p.candidate);
  stop(Number.isSafeInteger(now)&&now>0,"invalid clock");
  const observed=time(p.legacyObservedAt),issued=time(p.buildIssuedAt),expires=time(p.buildExpiresAt);
  stop(observed<=issued&&issued<=now&&now<expires&&expires-issued<=p.maxBuildAgeMs&&now-observed<=p.maxBuildAgeMs,"stale or future signing inputs");
  const anchor=parseLegacyTransitionSubject(legacyAnchorBytes);
  stop(hash(legacyAnchorBytes)===p.legacyAnchorSha256&&anchor.targetSha256===c.targetSha256,"legacy anchor or live target differs");
  // No runtime-binding change is authorized by this source-only transition.
  stop(anchor.runtimeConfigSha256===c.runtimeConfigSha256,"runtime identity differs from approved legacy anchor");
  const u=p.uploadPolicy;
  stop(u?.sourceSha===c.sourceSha&&u.treeSha===c.treeSha&&u.workerArtifactSha256===c.workerArtifactSha256,"upload and candidate identities differ");
  admitProductionPublicUpload({artifact,policy:u,productionConfig});
  const legacyPredicate={kind:LEGACY_TRANSITION_KIND,anchorSha256:p.legacyAnchorSha256,runId:p.legacySigner.runId,observedAt:p.legacyObservedAt};
  const buildPredicate={kind:"ulc-release-build-v1",...c,runId:p.buildSigner.runId,issuedAt:p.buildIssuedAt,expiresAt:p.buildExpiresAt};
  return freeze({format:"ulc-n44e-signing-inputs-v1",policySha256:expectedPolicySha256,
    publicUploadTargetSha256:u.targetSha256,metadataSha256:u.metadataSha256,
    legacy:{subjectSha256:p.legacyAnchorSha256,predicateType:LEGACY_TRANSITION_PREDICATE,predicate:legacyPredicate,signer:p.legacySigner},
    build:{subjectSha256:c.workerArtifactSha256,predicateType:BUILD_PREDICATE,predicate:buildPredicate,signer:p.buildSigner},
    maxBuildAgeMs:p.maxBuildAgeMs,policyAuthenticated:false,signatureVerified:false,runEvidenceVerified:false,allowsRelease:false,deploymentAuthorized:false});
}

/** Check the proposed signer invocation against independently pinned context.
 * Caller-provided env is fixture input, never proof of protected execution.
 * No signing command is constructed or executed.
 */
export function inspectSigningContext({policyBytes,expectedPolicySha256,kind,environment}){
  const p=parseSigningPolicy(policyBytes,expectedPolicySha256);
  stop(["legacy","build"].includes(kind),"invalid signing kind");
  const s=p[kind+"Signer"],e=environment;
  stop(e?.GITHUB_REPOSITORY===REPO&&e.GITHUB_REF==="refs/heads/main"&&e.GITHUB_EVENT_NAME===s.rule.event&&
    e.GITHUB_SHA===s.identity.controllerSha&&e.GITHUB_WORKFLOW_SHA===s.identity.controllerSha&&
    e.GITHUB_WORKFLOW_REF===REPO+"/"+s.identity.workflowPath+"@refs/heads/main"&&
    e.GITHUB_RUN_ID===String(s.runId)&&e.GITHUB_JOB===s.signingJobKey&&e.GITHUB_RUN_ATTEMPT==="1"&&e.GITHUB_ACTOR===s.rule.actor&&
    (!isCoordinatedReleaseSigner(s)||e.GITHUB_TRIGGERING_ACTOR===s.rule.actor),"foreign signer invocation");
  return freeze({kind,policySha256:expectedPolicySha256,runId:s.runId,contextMatchesPolicy:true,policyAuthenticated:false,signatureVerified:false,allowsRelease:false,deploymentAuthorized:false});
}
