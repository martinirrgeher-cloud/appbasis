/** N4.4f: protected policy provisioning / unsigned preparation only.
 * No signing, OIDC, credential provisioning, transport or workflow dispatch.
 * Environment variables are a future protected delivery boundary, not proof
 * of protection. Fixtures and the runtime adapter never authenticate policy.
 */
import {createHash} from "node:crypto";
import {isDeepStrictEqual} from "node:util";
import {parseSigningPolicy,prepareSigningInputs,inspectSigningContext} from "./ulc-linz-release-signing-inputs.mjs";

const hash=x=>createHash("sha256").update(x).digest("hex");
const stop=(ok,code)=>{if(!ok)throw Error("ULC signing provision STOP: "+code);};
const keys=(x,fields)=>x!==null&&typeof x==="object"&&!Array.isArray(x)&&isDeepStrictEqual(Object.keys(x).sort(),[...fields].sort());
const hex=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x)&&x!=="0".repeat(64);
const id=x=>Number.isSafeInteger(x)&&x>0;
const time=x=>{const t=typeof x==="string"&&Date.parse(x);stop(Number.isFinite(t)&&new Date(t).toISOString()===x,"INVALID_TIME");return t;};
const MAX_APPROVAL_WINDOW_MS=300000;
const CONFIRM="PREPARE-ULC-N4-SIGNING-INPUTS-ONLY";
const INTENT="ulc-n44f-signing-intent-v1",GRANT="ulc-n44f-signing-grant-v1";
const names=["ULC_N4_SIGNING_INTENT","ULC_N4_SIGNING_INTENT_SHA256","ULC_N4_SIGNING_GRANT","ULC_N4_SIGNING_GRANT_SHA256","ULC_N4_SIGNING_CONFIRMATION","ULC_N4_SIGNING_KIND",
  "GITHUB_REPOSITORY","GITHUB_REF","GITHUB_EVENT_NAME","GITHUB_SHA","GITHUB_WORKFLOW_SHA","GITHUB_WORKFLOW_REF","GITHUB_RUN_ID","GITHUB_JOB","GITHUB_RUN_ATTEMPT","GITHUB_ACTOR","GITHUB_TRIGGERING_ACTOR"];
// Capture just the named values, never expose other secrets or retain env.
const snapshot=e=>Object.fromEntries(names.map(k=>[k,e?.[k]]));
function pinned(raw,pin,code){
  stop(typeof raw==="string"&&raw.length>0&&raw.length<=48000&&hex(pin),"MISSING_"+code);
  const bytes=Buffer.from(raw,"utf8");
  stop(bytes.length<=48000&&hash(bytes)===pin,"PIN_"+code);
  let p;try{p=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));}catch{stop(false,"JSON_"+code);}
  stop(JSON.stringify(p)===raw,"CANONICAL_"+code);
  return p;
}
function materialize(e){
  const i=pinned(e.ULC_N4_SIGNING_INTENT,e.ULC_N4_SIGNING_INTENT_SHA256,"INTENT");
  const g=pinned(e.ULC_N4_SIGNING_GRANT,e.ULC_N4_SIGNING_GRANT_SHA256,"GRANT");
  stop(keys(i,["format","legacyAnchorSha256","candidate","uploadPolicy","legacySigner","buildSigner","maxBuildAgeMs"])&&i.format===INTENT,"INTENT_FIELDS");
  for(const s of [i.legacySigner,i.buildSigner])
    stop(keys(s,["identity","rule","signingJob","signingJobKey","signingStep",...(Object.hasOwn(s??{},"approvalStep")?["approvalStep"]:[])]),"INTENT_SIGNER_FIELDS");
  stop(keys(g,["format","intentSha256","legacyRunId","buildRunId","legacyObservedAt","buildIssuedAt","buildExpiresAt","approvedAt","approvalExpiresAt","finalPolicySha256"])&&
    g.format===GRANT&&g.intentSha256===e.ULC_N4_SIGNING_INTENT_SHA256&&hex(g.finalPolicySha256)&&id(g.legacyRunId)&&id(g.buildRunId),"GRANT_FIELDS");
  const observed=time(g.legacyObservedAt),issued=time(g.buildIssuedAt),expires=time(g.buildExpiresAt),
    approved=time(g.approvedAt),approvalExpires=time(g.approvalExpiresAt);
  stop(observed<=issued&&issued<=approved&&approved<approvalExpires&&approvalExpires<=expires&&
    approvalExpires-approved<=MAX_APPROVAL_WINDOW_MS&&approvalExpires-observed<=MAX_APPROVAL_WINDOW_MS,"GRANT_CHRONOLOGY");
  const bind=(s,runId)=>({identity:s.identity,runId,rule:s.rule,signingJob:s.signingJob,signingJobKey:s.signingJobKey,signingStep:s.signingStep,...(Object.hasOwn(s,"approvalStep")?{approvalStep:s.approvalStep}:{})});
  const p={format:"ulc-n44e-signing-policy-v1",legacyAnchorSha256:i.legacyAnchorSha256,legacyObservedAt:g.legacyObservedAt,
    candidate:i.candidate,uploadPolicy:i.uploadPolicy,legacySigner:bind(i.legacySigner,g.legacyRunId),
    buildSigner:bind(i.buildSigner,g.buildRunId),buildIssuedAt:g.buildIssuedAt,buildExpiresAt:g.buildExpiresAt,maxBuildAgeMs:i.maxBuildAgeMs};
  const policyBytes=Buffer.from(JSON.stringify(p)),expectedPolicySha256=g.finalPolicySha256;
  // The final canonical v1 digest is a DIFFERENT independent pin provided
  // in the approved grant. Never substitute a digest derived from candidate
  // bytes or silently re-pin a modified intent/grant.
  stop(hash(policyBytes)===expectedPolicySha256,"FINAL_POLICY_PIN");
  try{parseSigningPolicy(policyBytes,expectedPolicySha256);}catch{stop(false,"FINAL_POLICY_INVALID");}
  return {policyBytes,expectedPolicySha256,approved,approvalExpires};
}
/** Rehydrate exact v1 policy for the existing verifier. No candidate inputs
 * or caller-generated approval. In-memory bytes only, do not log/export
 * them. Readback is subject to N4.2 build expiry and signer run verification.
 * Grant expiry is a preparation deadline, not a way to extend build expiry.
 */
export function readProvisionedSigningPolicy(environment){
  const {policyBytes,expectedPolicySha256}=materialize(snapshot(environment));
  return {policyBytes,expectedPolicySha256,policyAuthenticated:false};
}
/** Pure preparation of exactly one selected unsigned subject/predicate. A
 * supplied observation is NOT authenticated here; the future protected
 * caller must obtain it through prepareApprovedLegacyTransition, not from
 * a candidate archive. We bind its exact bytes, kind, run and observedAt.
 */
export function inspectProvisionedSigningInputs({environment,legacyObservation,artifact,productionConfig,now}){
  const e=snapshot(environment);
  stop(e.ULC_N4_SIGNING_CONFIRMATION===CONFIRM&&["legacy","build"].includes(e.ULC_N4_SIGNING_KIND),"DISPATCH");
  stop(Number.isSafeInteger(now)&&now>0,"CLOCK");
  const {policyBytes,expectedPolicySha256,approved,approvalExpires}=materialize(e);
  stop(approved<=now&&now<approvalExpires,"GRANT_EXPIRED_OR_FUTURE");
  const kind=e.ULC_N4_SIGNING_KIND;
  let context,prepared;
  // Redact downstream diagnostics (which might originate from untrusted
  // input). No logging, environment dump, or raw policy in the result.
  try{
    context=inspectSigningContext({policyBytes,expectedPolicySha256,kind,environment:e});
    prepared=prepareSigningInputs({policyBytes,expectedPolicySha256,legacyAnchorBytes:legacyObservation?.subjectBytes,artifact,productionConfig,now});
  }catch{stop(false,"CONTEXT_OR_INPUT");}
  stop(isDeepStrictEqual(legacyObservation?.predicate,prepared.legacy.predicate)&&
    legacyObservation.signatureVerified===false&&legacyObservation.originalArtifactVerified===false&&
    legacyObservation.allowsRelease===false&&legacyObservation.deploymentAuthorized===false,"LEGACY_OBSERVATION");
  const selected=prepared[kind];
  return Object.freeze({format:"ulc-n44f-unsigned-signing-input-v1",kind,
    intentSha256:e.ULC_N4_SIGNING_INTENT_SHA256,grantSha256:e.ULC_N4_SIGNING_GRANT_SHA256,policySha256:prepared.policySha256,
    subjectSha256:selected.subjectSha256,predicateType:selected.predicateType,predicate:selected.predicate,
    legacyAnchorSha256:prepared.legacy.subjectSha256,workerArtifactSha256:prepared.build.subjectSha256,
    runId:context.runId,contextMatchesPolicy:true,policyAuthenticated:false,legacyObservationAuthenticated:false,
    signatureVerified:false,runEvidenceVerified:false,allowsRelease:false,deploymentAuthorized:false});
}
/** Runtime adapter reads only the protected host environment and real clock.
 * No caller-supplied policy, environment or clock. This is intentionally not
 * wired into any live workflow: secure delivery of the post-observation grant
 * and use of the real observation reader must be separately authorized.
 */
export function prepareProvisionedSigningInputs({legacyObservation,artifact,productionConfig}){
  return inspectProvisionedSigningInputs({environment:process.env,legacyObservation,artifact,productionConfig,now:Date.now()});
}

/** Runtime materialization of an already owner-approved immutable intent.
 * No private future run/timestamp secret is needed. The proposal is NOT an
 * approval until the exact owner dispatch and active job are authenticated
 * through GitHub. All static candidate fields remain independently pinned.
 */
export function deriveCoordinatedDispatchGrant({environment,legacyObservation,now}){
  const e=snapshot(environment),i=pinned(e.ULC_N4_SIGNING_INTENT,e.ULC_N4_SIGNING_INTENT_SHA256,'INTENT');
  stop(keys(i,["format","legacyAnchorSha256","candidate","uploadPolicy","legacySigner","buildSigner","maxBuildAgeMs"])&&i.format===INTENT&&
    Number.isSafeInteger(i.maxBuildAgeMs)&&i.maxBuildAgeMs>0&&i.maxBuildAgeMs<=30*86400000,'DISPATCH_INTENT');
  stop(e.GITHUB_JOB==='n4-release-signing'&&e.GITHUB_RUN_ATTEMPT==='1'&&/^[1-9][0-9]{0,15}$/.test(e.GITHUB_RUN_ID??'')&&
    id(Number(e.GITHUB_RUN_ID))&&i.legacySigner?.approvalStep==='Reserve protected release signing'&&
    i.buildSigner?.approvalStep===i.legacySigner.approvalStep,'DISPATCH_CONTEXT');
  stop(e.ULC_N4_SIGNING_GRANT===undefined&&e.ULC_N4_SIGNING_GRANT_SHA256===undefined,'FOREIGN_GRANT_SOURCE');
  const runId=Number(e.GITHUB_RUN_ID),observed=time(legacyObservation?.predicate?.observedAt);
  stop(Number.isSafeInteger(now)&&observed<=now&&now-observed<MAX_APPROVAL_WINDOW_MS&&
    legacyObservation?.predicate?.runId===runId&&legacyObservation.predicate.anchorSha256===i.legacyAnchorSha256,'OBSERVATION_BINDING');
  const issuedAt=new Date(now).toISOString(),buildExpiresAt=new Date(now+Math.min(i.maxBuildAgeMs,60*60*1000)).toISOString(),
    approvalExpiresAt=new Date(Math.min(observed+MAX_APPROVAL_WINDOW_MS,Date.parse(buildExpiresAt))).toISOString();
  stop(now<Date.parse(approvalExpiresAt),'DISPATCH_WINDOW');
  const bind=s=>({identity:s.identity,runId,rule:s.rule,signingJob:s.signingJob,signingJobKey:s.signingJobKey,signingStep:s.signingStep,approvalStep:s.approvalStep});
  const p={format:'ulc-n44e-signing-policy-v1',legacyAnchorSha256:i.legacyAnchorSha256,legacyObservedAt:legacyObservation.predicate.observedAt,
    candidate:i.candidate,uploadPolicy:i.uploadPolicy,legacySigner:bind(i.legacySigner),buildSigner:bind(i.buildSigner),
    buildIssuedAt:issuedAt,buildExpiresAt,maxBuildAgeMs:i.maxBuildAgeMs};
  const policyBytes=Buffer.from(JSON.stringify(p)),policySha256=hash(policyBytes);
  // approvedAt is the bounded materialization time for this new dispatch
  // protocol; actual owner authorization is the authenticated dispatch.
  const grant={format:GRANT,intentSha256:e.ULC_N4_SIGNING_INTENT_SHA256,legacyRunId:runId,buildRunId:runId,
    legacyObservedAt:p.legacyObservedAt,buildIssuedAt:issuedAt,buildExpiresAt,approvedAt:issuedAt,approvalExpiresAt,finalPolicySha256:policySha256};
  const grantJson=JSON.stringify(grant),grantSha256=hash(grantJson);
  const provision={...e,ULC_N4_SIGNING_GRANT:grantJson,ULC_N4_SIGNING_GRANT_SHA256:grantSha256};
  const checked=readProvisionedSigningPolicy(provision);
  stop(checked.policyBytes.equals(policyBytes)&&checked.expectedPolicySha256===policySha256,'DISPATCH_GRANT_REHYDRATION');
  return {provision,policy:p,policyBytes,policySha256,grantJson,grantSha256,approvalExpiresAt};
}
