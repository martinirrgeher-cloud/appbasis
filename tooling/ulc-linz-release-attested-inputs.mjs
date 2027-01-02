/** AP26.N4.2a: GitHub keyless attestation verifier, not release admission. */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { compareSchemaDumpContracts } from "./ulc-linz-schema-dump-contract.mjs";
import { LEGACY_TRANSITION_KIND, LEGACY_TRANSITION_PREDICATE, parseLegacyTransitionSubject, parseReleasePredecessor, predecessorPredicateType } from "./ulc-linz-release-transition-contract.mjs";

const REPO="martinirrgeher-cloud/appbasis";
const PREFIX="https://github.com/"+REPO+"/attestations/";
export const RECEIPT_PREDICATE=PREFIX+"ulc-release-receipt/v1";
export const BUILD_PREDICATE=PREFIX+"ulc-release-build/v1";
export const SIGNING_PILOT_PREDICATE=PREFIX+"ulc-signing-pilot/v1";
const DAY=86400000, MAX_ARTIFACT=32*1024*1024, MAX_BUNDLE=4*1024*1024, MAX_JSON=65536;
const stop=(ok,why)=>{if(!ok)throw Error("ULC release attestation STOP: "+why);};
const hash=x=>createHash("sha256").update(x).digest("hex");
const hex=(x,n)=>typeof x==="string"&&x.length===n&&/^[0-9a-f]+$/.test(x);
const keys=(x,fields)=>x!==null&&typeof x==="object"&&!Array.isArray(x)&&
  Object.keys(x).sort().join(",")===[...fields].sort().join(",");
const id=x=>Number.isSafeInteger(x)&&x>0;
const time=x=>{
  stop(typeof x==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(x),"invalid UTC time");
  const t=Date.parse(x);stop(Number.isFinite(t)&&new Date(t).toISOString()===x,"invalid UTC time");return t;
};
const freeze=x=>{if(x&&typeof x==="object"){Object.values(x).forEach(freeze);Object.freeze(x);}return x;};
const bytes=(x,max)=>{stop(Buffer.isBuffer(x)&&x.length>0&&x.length<=max,"invalid or oversized evidence bytes");return Buffer.from(x);};
const parse=x=>{
  try{return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(x));}
  catch{throw Error("ULC release attestation STOP: invalid evidence JSON");}
};
const commonKeys=["sourceSha","treeSha","workerArtifactSha256","runtimeConfigSha256","targetSha256","schema"];
export function releaseBuildIdentity(x) {
  stop(hex(x.sourceSha,40)&&hex(x.treeSha,40)&&
    [x.workerArtifactSha256,x.runtimeConfigSha256,x.targetSha256].every(v=>hex(v,64)),"invalid source/artifact/target identity");
  stop(keys(x.schema,["replayManifestSha256","contract"])&&hex(x.schema.replayManifestSha256,64)&&
    keys(x.schema.contract,["format","shapeSha256","ownerAclDdlSha256"]),"invalid schema identity");
  compareSchemaDumpContracts(x.schema.contract,x.schema.contract);
  const {format,shapeSha256,ownerAclDdlSha256}=x.schema.contract;
  return {sourceSha:x.sourceSha,treeSha:x.treeSha,workerArtifactSha256:x.workerArtifactSha256,
    runtimeConfigSha256:x.runtimeConfigSha256,targetSha256:x.targetSha256,
    schema:{replayManifestSha256:x.schema.replayManifestSha256,contract:{format,shapeSha256,ownerAclDdlSha256}}};
}
function signer(x) {
  stop(keys(x,["workflowPath","controllerSha"])&&hex(x.controllerSha,40)&&
    typeof x.workflowPath==="string"&&/^\.github\/workflows\/[a-zA-Z0-9_-]+\.yml$/.test(x.workflowPath),"untrusted signer configuration");
  return {workflowPath:x.workflowPath,controllerSha:x.controllerSha};
}
function policy(x) {
  // Must come from the independently controlled release environment, never
  // from a candidate, receipt, bundle or mutable checkout.
  stop(keys(x,["targetSha256","receiptSigner","buildSigner","maxBuildAgeMs"])&&hex(x.targetSha256,64)&&
    Number.isSafeInteger(x.maxBuildAgeMs)&&x.maxBuildAgeMs>0&&x.maxBuildAgeMs<=30*DAY,"invalid trusted policy");
  return {targetSha256:x.targetSha256,receiptSigner:signer(x.receiptSigner),buildSigner:signer(x.buildSigner),maxBuildAgeMs:x.maxBuildAgeMs};
}
function predicate(result,type,subjectSha) {
  stop(Array.isArray(result)&&result.length===1,"missing or ambiguous verified attestation");
  const statement=result[0]?.verificationResult?.statement;
  stop(statement?._type==="https://in-toto.io/Statement/v1"&&statement.predicateType===type&&
    Array.isArray(statement.subject)&&statement.subject.length===1&&
    keys(statement.subject[0]?.digest,["sha256"])&&statement.subject[0].digest.sha256===subjectSha,"foreign statement or subject");
  return statement.predicate;
}

/**
 * Pure semantic validation of CLI output. This function has NO authenticity
 * authority: arbitrary caller-provided JSON can satisfy it. The public
 * verifyReleaseAttestations below obtains its own verification output.
 */
export function inspectReleaseAttestationClaims({receiptBytes,artifactBytes,receiptResult,buildResult,trust,now}) {
  const p=policy(trust),raw=bytes(receiptBytes,MAX_JSON),artifact=bytes(artifactBytes,MAX_ARTIFACT);
  stop(Number.isSafeInteger(now)&&now>0,"invalid clock");
  const receiptSha256=hash(raw),artifactSha256=hash(artifact),receipt=parse(raw);
  stop(keys(receipt,[...commonKeys,"kind","activeWorkerVersion","previousReceiptSha256","runId","recordedAt"])&&
    receipt.kind==="ulc-release-receipt-v1"&&id(receipt.runId)&&
    hex(receipt.previousReceiptSha256,64)&&receipt.previousReceiptSha256!=="0".repeat(64)&&receipt.previousReceiptSha256!==receiptSha256&&
    typeof receipt.activeWorkerVersion==="string"&&/^[a-zA-Z0-9_-]{1,128}$/.test(receipt.activeWorkerVersion),"invalid receipt payload");
  const base=releaseBuildIdentity(receipt);
  // Fixed canonical payload bytes prevent duplicate keys or ambiguous JSON.
  const canonical={kind:receipt.kind,...base,activeWorkerVersion:receipt.activeWorkerVersion,
    previousReceiptSha256:receipt.previousReceiptSha256,runId:receipt.runId,recordedAt:receipt.recordedAt};
  stop(raw.equals(Buffer.from(JSON.stringify(canonical))),"non-canonical receipt bytes");
  stop(base.targetSha256===p.targetSha256&&time(receipt.recordedAt)<=now,"foreign or future receipt");
  const rp=predicate(receiptResult,RECEIPT_PREDICATE,receiptSha256);
  stop(keys(rp,["kind","receiptSha256","sourceSha","targetSha256","runId","recordedAt"])&&
    rp.kind===receipt.kind&&rp.receiptSha256===receiptSha256&&rp.sourceSha===base.sourceSha&&
    rp.targetSha256===base.targetSha256&&rp.runId===receipt.runId&&rp.recordedAt===receipt.recordedAt,"receipt claim mismatch");
  const {candidate,build}=inspectBuildClaim({artifactSha256,buildResult,p,now});
  return freeze({format:"ulc-release-attestation-claims-v1",
    baseline:{...base,receiptSha256,activeWorkerVersion:receipt.activeWorkerVersion},
    candidate,
    receipt:{previousReceiptSha256:receipt.previousReceiptSha256,runId:receipt.runId,recordedAt:receipt.recordedAt},
    build,
    receiptSignatureVerified:false,buildSignatureVerified:false,latestReceiptVerified:false,
    allowsRelease:false,deploymentAuthorized:false});
}

// Shared N4.2 build predicate semantics; the legacy transition is not a receipt.
function inspectBuildClaim({artifactSha256,buildResult,p,now}){
  const bp=predicate(buildResult,BUILD_PREDICATE,artifactSha256);
  stop(keys(bp,[...commonKeys,"kind","runId","issuedAt","expiresAt"])&&bp.kind==="ulc-release-build-v1"&&id(bp.runId),"invalid build claim");
  const candidate=releaseBuildIdentity(bp),issued=time(bp.issuedAt),expires=time(bp.expiresAt);
  stop(candidate.targetSha256===p.targetSha256&&candidate.workerArtifactSha256===artifactSha256,"foreign build target or artifact");
  stop(issued<=now&&now<expires&&expires-issued<=p.maxBuildAgeMs&&now-issued<=p.maxBuildAgeMs,"stale or future build claim");
  const buildEvidenceSha256=hash(JSON.stringify({kind:bp.kind,...candidate,runId:bp.runId,
    issuedAt:bp.issuedAt,expiresAt:bp.expiresAt,signer:p.buildSigner}));
  return {candidate:{...candidate,buildEvidenceSha256},build:{runId:bp.runId,issuedAt:bp.issuedAt,expiresAt:bp.expiresAt}};
}
export function inspectStandaloneBuildAttestation({artifactBytes,buildResult,trust,now}){
  stop(keys(trust,["targetSha256","buildSigner","maxBuildAgeMs"]),"invalid standalone build policy");
  const p=policy({...trust,receiptSigner:trust.buildSigner});
  stop(Number.isSafeInteger(now)&&now>0,"invalid clock");
  const claims=inspectBuildClaim({artifactSha256:hash(bytes(artifactBytes,MAX_ARTIFACT)),buildResult,p,now});
  return freeze({format:"ulc-release-build-attestation-v1",...claims,buildSignatureVerified:false,allowsRelease:false,deploymentAuthorized:false});
}
export function verifyStandaloneBuildAttestation({artifactBytes,buildBundleBytes,trust}){
  stop(keys(trust,["targetSha256","buildSigner","maxBuildAgeMs"]),"invalid standalone build policy");
  const p=policy({...trust,receiptSigner:trust.buildSigner});
  const artifact=bytes(artifactBytes,MAX_ARTIFACT),bundle=bytes(buildBundleBytes,MAX_BUNDLE);
  const dir=mkdtempSync(join(tmpdir(),"ulc-build-attest-"));
  try{
    const buildResult=verifySubject(dir,"worker-artifact.bin",artifact,bundle,p.buildSigner,BUILD_PREDICATE);
    return freeze({...inspectStandaloneBuildAttestation({artifactBytes:artifact,buildResult,trust,now:Date.now()}),buildSignatureVerified:true});
  }finally{rmSync(dir,{recursive:true,force:true});}
}

function verifySubject(dir,name,subject,bundle,signerConfig,type) {
  const file=join(dir,name),bundleFile=join(dir,name+".bundle.json");
  writeFileSync(file,subject,{flag:"wx",mode:0o600});
  writeFileSync(bundleFile,bundle,{flag:"wx",mode:0o600});
  // Same GitHub keyless verifier and identity restrictions as the existing
  // recovery-attestation path. No custom key, no private signer or shell.
  const args=["attestation","verify",file,"--bundle",bundleFile,"--repo",REPO,
    "--predicate-type",type,"--source-ref","refs/heads/main","--source-digest",signerConfig.controllerSha,
    "--signer-digest",signerConfig.controllerSha,"--cert-identity","https://github.com/"+REPO+"/"+signerConfig.workflowPath+"@refs/heads/main",
    "--deny-self-hosted-runners","--format","json"];
  let stdout;
  try {
    stdout=execFileSync("gh",args,{cwd:dir,env:{...process.env,GH_HOST:"github.com",GH_PROMPT_DISABLED:"1",GH_CONFIG_DIR:dir,GH_NO_UPDATE_NOTIFIER:"1",GH_NO_EXTENSION_UPDATE_NOTIFIER:"1"},
      maxBuffer:16*1024*1024,timeout:90000,stdio:["ignore","pipe","pipe"]});
  } catch {throw Error("ULC release attestation STOP: GitHub attestation verification failed");}
  return parse(stdout);
}

/** Real verification uses a trusted installed gh with attestation support.
 * Never accepts caller-supplied CLI output, callbacks, clock or private key.
 * Signature verification does not prove receipt latestness, run/job success,
 * live provider state, source build correctness or release authorization.
 */
export function verifyReleaseAttestations({receiptBytes,receiptBundleBytes,artifactBytes,buildBundleBytes,trust}) {
  const p=policy(trust);
  const receipt=bytes(receiptBytes,MAX_JSON),rb=bytes(receiptBundleBytes,MAX_BUNDLE);
  const artifact=bytes(artifactBytes,MAX_ARTIFACT),bb=bytes(buildBundleBytes,MAX_BUNDLE);
  const dir=mkdtempSync(join(tmpdir(),"ulc-attest-"));
  try {
    const receiptResult=verifySubject(dir,"receipt.json",receipt,rb,p.receiptSigner,RECEIPT_PREDICATE);
    const buildResult=verifySubject(dir,"worker-artifact.bin",artifact,bb,p.buildSigner,BUILD_PREDICATE);
    const result=inspectReleaseAttestationClaims({receiptBytes:receipt,artifactBytes:artifact,receiptResult,buildResult,trust:p,now:Date.now()});
    return freeze({...result,receiptSignatureVerified:true,buildSignatureVerified:true});
  } finally {rmSync(dir,{recursive:true,force:true});}
}

// Separate transition signature contract; it can never become an N4.2 receipt.
function legacyTransitionPolicy(trust){
  stop(keys(trust,["anchorSha256","signer","signerRunId"])&&hex(trust.anchorSha256,64)&&
    trust.anchorSha256!=="0".repeat(64)&&id(trust.signerRunId),"missing independent legacy transition approval");
  return {anchorSha256:trust.anchorSha256,signer:signer(trust.signer),signerRunId:trust.signerRunId};
}
export function inspectLegacyTransitionAttestation({subjectBytes,result,trust,now}){
  const p=legacyTransitionPolicy(trust),raw=bytes(subjectBytes,MAX_JSON),anchor=parseLegacyTransitionSubject(raw),anchorSha256=hash(raw);
  stop(Number.isSafeInteger(now)&&now>0&&anchorSha256===p.anchorSha256,"legacy anchor differs from approved subject");
  const claim=predicate(result,LEGACY_TRANSITION_PREDICATE,anchorSha256);
  stop(keys(claim,["kind","anchorSha256","runId","observedAt"])&&claim.kind===LEGACY_TRANSITION_KIND&&claim.anchorSha256===anchorSha256&&
    claim.runId===p.signerRunId&&time(claim.observedAt)<=now,"legacy transition claim mismatch");
  return freeze({format:"ulc-legacy-transition-attestation-v1",anchor,anchorSha256,signerRunId:claim.runId,observedAt:claim.observedAt,
    signatureVerified:false,latestLegacyLedgerVerified:false,originalArtifactVerified:false,baselineAuthenticated:false,allowsRelease:false,deploymentAuthorized:false});
}
/** Cryptographic verification only. Latest ledger/live re-observation,
 * signer run/job evidence and atomic cutover remain separate requirements. */
export function verifyLegacyTransitionAttestation({subjectBytes,bundleBytes,trust}){
  const p=legacyTransitionPolicy(trust),raw=bytes(subjectBytes,MAX_JSON),bundle=bytes(bundleBytes,MAX_BUNDLE);
  parseLegacyTransitionSubject(raw);stop(hash(raw)===p.anchorSha256,"legacy anchor differs from approved subject");
  const dir=mkdtempSync(join(tmpdir(),"ulc-legacy-anchor-"));
  try{
    const result=verifySubject(dir,"legacy-anchor.json",raw,bundle,p.signer,LEGACY_TRANSITION_PREDICATE);
    return freeze({...inspectLegacyTransitionAttestation({subjectBytes:raw,result,trust:p,now:Date.now()}),signatureVerified:true});
  }finally{rmSync(dir,{recursive:true,force:true});}
}


// Pilot-only subject and predicate: deliberately cannot be consumed as a
// legacy transition, build, release receipt or production upload.
const PILOT_KIND="ulc-signing-pilot-test-only-v1";
export function signingPilotSubjects(context){
  stop(keys(context,["sourceSha","runId","preparationRunId","preparationSourceSha","preparationJobId"])&&
    hex(context.sourceSha,40)&&context.sourceSha!=="0".repeat(40)&&hex(context.preparationSourceSha,40)&&context.preparationSourceSha!=="0".repeat(40)&&
    id(context.runId)&&id(context.preparationRunId)&&id(context.preparationJobId)&&context.runId!==context.preparationRunId,"invalid pilot context");
  const {sourceSha,runId,preparationRunId,preparationSourceSha,preparationJobId}=context;
  const subject={kind:PILOT_KIND,sourceSha,runId,runAttempt:1,preparationRunId,preparationSourceSha,preparationJobId,syntheticOnly:true,allowsRelease:false};
  const subjectBytes=Buffer.from(JSON.stringify(subject)),subjectSha256=hash(subjectBytes);
  const claim={...subject,subjectSha256};
  return {subjectBytes,predicateBytes:Buffer.from(JSON.stringify(claim)),subjectSha256};
}
export function inspectSigningPilotAttestation({context,subjectBytes,result}){
  const expected=signingPilotSubjects(context),raw=bytes(subjectBytes,MAX_JSON);
  stop(raw.equals(expected.subjectBytes),"pilot subject differs from expected test-only bytes");
  const claim=predicate(result,SIGNING_PILOT_PREDICATE,expected.subjectSha256);
  stop(isDeepStrictEqual(claim,parse(expected.predicateBytes)),"pilot claim differs from expected test-only predicate");
  return freeze({format:"ulc-signing-pilot-verification-v1",...context,subjectSha256:expected.subjectSha256,
    syntheticOnly:true,pilotSignatureVerified:false,productionSignatureVerified:false,allowsRelease:false,deploymentAuthorized:false});
}
export function verifySigningPilotAttestation({context,subjectBytes,bundleBytes}){
  const expected=signingPilotSubjects(context),raw=bytes(subjectBytes,MAX_JSON),bundle=bytes(bundleBytes,MAX_BUNDLE);
  stop(raw.equals(expected.subjectBytes),"pilot subject differs from expected test-only bytes");
  const dir=mkdtempSync(join(tmpdir(),"ulc-signing-pilot-verify-"));
  try{
    const result=verifySubject(dir,"pilot-subject.json",raw,bundle,
      {workflowPath:".github/workflows/ulc-linz-production-only-release.yml",controllerSha:context.sourceSha},SIGNING_PILOT_PREDICATE);
    return freeze({...inspectSigningPilotAttestation({context,subjectBytes:raw,result}),pilotSignatureVerified:true});
  }finally{rmSync(dir,{recursive:true,force:true});}
}

/** Verify the current receipt's exact keyless claim before ledger publication.
 * Full latestness/run completion is independently checked by the next reader. */
export function verifyStandaloneReleaseReceipt({receiptBytes,receiptBundleBytes,trust,expectedPredicate}){
  const raw=bytes(receiptBytes,MAX_JSON),bundle=bytes(receiptBundleBytes,MAX_BUNDLE),s=signer(trust);
  const r=parse(raw),sha=hash(raw);
  stop(r.kind==='ulc-release-receipt-v1'&&r.sourceSha===s.controllerSha&&expectedPredicate?.receiptSha256===sha&&
    expectedPredicate.sourceSha===r.sourceSha&&expectedPredicate.targetSha256===r.targetSha256&&expectedPredicate.runId===r.runId&&
    expectedPredicate.recordedAt===r.recordedAt&&time(r.recordedAt)<=Date.now(),'foreign receipt claim');
  const dir=mkdtempSync(join(tmpdir(),'ulc-receipt-attest-'));
  try{
    const result=verifySubject(dir,'receipt.json',raw,bundle,s,RECEIPT_PREDICATE);
    stop(isDeepStrictEqual(predicate(result,RECEIPT_PREDICATE,sha),expectedPredicate),'receipt predicate mismatch');
    return {receiptSha256:sha,receiptSignatureVerified:true,allowsRelease:false};
  }finally{rmSync(dir,{recursive:true,force:true});}
}

export function inspectReleasePredecessorAttestation({subjectBytes,result,trust,now}){
  const anchor=parseReleasePredecessor(subjectBytes);
  if(anchor.kind===LEGACY_TRANSITION_KIND)return inspectLegacyTransitionAttestation({subjectBytes,result,trust,now});
  const p=legacyTransitionPolicy(trust),anchorSha256=hash(subjectBytes),claim=predicate(result,predecessorPredicateType(anchor),anchorSha256);
  stop(anchorSha256===p.anchorSha256&&Number.isSafeInteger(now)&&keys(claim,["kind","anchorSha256","runId","observedAt"])&&claim.kind===anchor.kind&&claim.anchorSha256===anchorSha256&&claim.runId===p.signerRunId&&time(claim.observedAt)<=now,"generic predecessor claim mismatch");
  return {anchor,anchorSha256,signerRunId:claim.runId,observedAt:claim.observedAt,signatureVerified:false,allowsRelease:false};
}
export function verifyReleasePredecessorAttestation({subjectBytes,bundleBytes,trust}){
  const anchor=parseReleasePredecessor(subjectBytes);
  if(anchor.kind===LEGACY_TRANSITION_KIND)return verifyLegacyTransitionAttestation({subjectBytes,bundleBytes,trust});
  const p=legacyTransitionPolicy(trust),raw=bytes(subjectBytes,MAX_JSON),bundle=bytes(bundleBytes,MAX_BUNDLE);
  stop(hash(raw)===p.anchorSha256,"generic predecessor pin");
  const dir=mkdtempSync(join(tmpdir(),"ulc-generic-anchor-"));
  try{
    const result=verifySubject(dir,"predecessor.json",raw,bundle,p.signer,predecessorPredicateType(anchor));
    return {...inspectReleasePredecessorAttestation({subjectBytes:raw,result,trust:p,now:Date.now()}),signatureVerified:true};
  }finally{rmSync(dir,{recursive:true,force:true});}
}
// Historical build expiry is evaluated at the independently signed completion
// time, never used to authorize a new upload.
export function verifyHistoricalReleaseBuild({artifactBytes,buildBundleBytes,receipt,trust}){
  const p=policy({...trust,receiptSigner:trust.buildSigner}),artifact=bytes(artifactBytes,MAX_ARTIFACT),bundle=bytes(buildBundleBytes,MAX_BUNDLE);
  const completed=time(receipt.recordedAt);stop(completed<=Date.now(),"historical completion in future");
  const dir=mkdtempSync(join(tmpdir(),"ulc-historical-build-"));
  try{
    const result=verifySubject(dir,"worker-artifact.bin",artifact,bundle,p.buildSigner,BUILD_PREDICATE);
    const {candidate,build}=inspectBuildClaim({artifactSha256:hash(artifact),buildResult:result,p,now:completed});
    const {buildEvidenceSha256,...identity}=candidate;
    stop(isDeepStrictEqual(identity,releaseBuildIdentity(receipt)),"historical build differs from receipt");
    return {build,buildEvidenceSha256,buildSignatureVerified:true,allowsRelease:false};
  }finally{rmSync(dir,{recursive:true,force:true});}
}
