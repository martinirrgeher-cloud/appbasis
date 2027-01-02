/** N4.4h: first-successor source contract. No production mutation or signing.
 * The protected store must implement linearizable create-only records and
 * independent readback. The fixture store is never a release authority.
 */
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {inspectSigningApprovalDelivery,inspectCoordinatedDispatchApproval} from './ulc-linz-release-signing-approval.mjs';
import {inspectPreparedSigningEvidence,verifyPreparedSigningEvidence,readProtectedSigningApproval,readProtectedDispatchApproval} from './ulc-linz-release-github-evidence.mjs';
import {readProvisionedSigningPolicy} from './ulc-linz-release-signing-provision.mjs';
import {parseSigningPolicy,prepareSigningInputs,coordinatedSignersMatch,isCoordinatedReleaseSigner} from './ulc-linz-release-signing-inputs.mjs';
import {parseLegacyTransitionSubject,parseReleasePredecessor,predecessorIdentity,GENERIC_PREDECESSOR_KIND,LEGACY_TRANSITION_KIND} from './ulc-linz-release-transition-contract.mjs';
import {releaseBuildIdentity} from './ulc-linz-release-attested-inputs.mjs';
import {protectedFinalStore} from './ulc-linz-release-final-store.mjs';
import {writeProtectedReservationArtifact,downloadProtectedReservationArtifact,sealPrivateReservation,openPrivateReservation} from './ulc-linz-release-private-retention.mjs';
import {buildExactProductionUploadRequest} from './ulc-linz-release-upload-artifact.mjs';

const hash=x=>createHash('sha256').update(x).digest('hex');
const stop=(ok,code)=>{if(!ok)throw Error('ULC final source STOP: '+code);};
const hex=(x,n=64)=>typeof x==='string'&&x.length===n&&/^[a-f0-9]+$/.test(x)&&x!=='0'.repeat(n);
const id=x=>Number.isSafeInteger(x)&&x>0;
const time=x=>{const t=typeof x==='string'&&Date.parse(x);stop(Number.isFinite(t)&&new Date(t).toISOString()===x,'TIME');return t;};
const keys=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&isDeepStrictEqual(Object.keys(x).sort(),[...k].sort());
const bytes=x=>Buffer.from(JSON.stringify(x));
const equal=(a,b)=>isDeepStrictEqual(a,b);
const none={allowsRelease:false,deploymentAuthorized:false,providerUploadVerified:false,cutoverAuthorized:false};
const stages=['reservation','sign-start','readback','upload-start','activation-start','cutover','receipt-package'];
const stageKey=(anchor,stage)=>{stop(hex(anchor)&&stages.includes(stage),'KEY');return 'ulc-n4-'+anchor+'-'+stage;};
const parse=(raw,pin)=>{
  stop(Buffer.isBuffer(raw)&&raw.length>0&&raw.length<=128*1024&&hex(pin)&&hash(raw)===pin,'RECORD_PIN');
  let r;try{r=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));}catch{stop(false,'RECORD_JSON');}
  stop(bytes(r).equals(raw),'RECORD_CANONICAL');return r;
};
function reservation(delivery,inputs,now,{privateRetention=false}={}){
  const r=delivery.receipt,p=Buffer.from(delivery.policyJson),policy=parseSigningPolicy(p,r.policySha256),dispatch=r.format==='ulc-n46-dispatch-receipt-v1';
  const prepared=prepareSigningInputs({...inputs,policyBytes:p,expectedPolicySha256:r.policySha256,now});
  const u=delivery.unsigned;
  stop(hash(bytes(r))===delivery.receiptSha256&&r.format===(privateRetention?(dispatch?'ulc-n46-dispatch-receipt-v1':'ulc-n45-approval-receipt-v2'):'ulc-n44g-approval-receipt-v1')&&
    r.intentSha256===u.intentSha256&&r.grantSha256===u.grantSha256&&r.policySha256===u.policySha256&&
    prepared.legacy.subjectSha256===u.legacyAnchorSha256&&prepared.build.subjectSha256===u.workerArtifactSha256&&
    r.legacyRunId===policy.legacySigner.runId&&r.buildRunId===policy.buildSigner.runId&&id(r.legacyJobId)&&id(r.buildJobId),'APPROVAL_BINDING');
  // One coordinated run/job, both subjects prepared together; no second run
  // or retry can inherit a consumed grant.
  stop(r.legacyRunId===r.buildRunId&&r.legacyJobId===r.buildJobId&&coordinatedSignersMatch(policy.legacySigner,policy.buildSigner),'COORDINATED_SIGNER');
  stop(now<time(delivery.approvalExpiresAt),'APPROVAL_EXPIRED');
  return {format:privateRetention?(dispatch?'ulc-n46-reservation-v1':'ulc-n45-reservation-v1'):'ulc-n44h-reservation-v1',legacyAnchorSha256:prepared.legacy.subjectSha256,
    workerArtifactSha256:prepared.build.subjectSha256,approvalReceiptSha256:delivery.receiptSha256,
    approvalReceipt:r,approvalExpiresAt:delivery.approvalExpiresAt,policyJson:delivery.policyJson,intentJson:delivery.intentJson,grantJson:delivery.grantJson,
    ...(privateRetention?{approvalPostedAt:new Date(Date.parse(r.createdAt)).toISOString()}:{reservedAt:new Date(now).toISOString()})};
}
function inspectReservation(raw,pin,inputs,now){
  const r=parse(raw,pin);
  stop(keys(r,['format','legacyAnchorSha256','workerArtifactSha256','approvalReceiptSha256','approvalReceipt','approvalExpiresAt','policyJson','intentJson','grantJson',r.format==='ulc-n44h-reservation-v1'?'reservedAt':'approvalPostedAt'])&&
    ['ulc-n44h-reservation-v1','ulc-n45-reservation-v1','ulc-n46-reservation-v1'].includes(r.format)&&hash(bytes(r.approvalReceipt))===r.approvalReceiptSha256&&
    time(r.approvalPostedAt??r.reservedAt)<=now&&time(r.approvalPostedAt??r.reservedAt)<time(r.approvalExpiresAt),'RESERVATION');
  const a=r.approvalReceipt;
  if(r.format==='ulc-n45-reservation-v1')stop(a.format==='ulc-n45-approval-receipt-v2'&&time(r.approvalPostedAt)===Date.parse(a.createdAt),'RETENTION_TIME');
  else if(r.format==='ulc-n46-reservation-v1')stop(keys(a,['format','intentSha256','grantSha256','policySha256','ownerId','createdAt','dispatchSha256',...(a.preparationRunId!==undefined?['preparationRunId','candidatePackageSha256']:[]),'legacyRunId','legacyJobId','buildRunId','buildJobId'])&&
    a.format==='ulc-n46-dispatch-receipt-v1'&&a.ownerId===237611517&&hex(a.dispatchSha256)&&(a.preparationRunId===undefined||id(a.preparationRunId)&&hex(a.candidatePackageSha256))&&time(r.approvalPostedAt)===Date.parse(a.createdAt),'DISPATCH_RECEIPT');
  else stop(a.format==='ulc-n44g-approval-receipt-v1','RECEIPT_FORMAT');
  const reconstructed=readProvisionedSigningPolicy({ULC_N4_SIGNING_INTENT:r.intentJson,ULC_N4_SIGNING_INTENT_SHA256:a.intentSha256,
    ULC_N4_SIGNING_GRANT:r.grantJson,ULC_N4_SIGNING_GRANT_SHA256:a.grantSha256});
  stop(reconstructed.policyBytes.equals(Buffer.from(r.policyJson))&&reconstructed.expectedPolicySha256===a.policySha256&&
    JSON.parse(r.grantJson).approvalExpiresAt===r.approvalExpiresAt&&
    (r.format==='ulc-n46-reservation-v1'?hash('ULC-N4-RELEASE-SIGN:'+JSON.parse(r.policyJson).legacySigner.identity.controllerSha+':'+a.intentSha256+(a.preparationRunId!==undefined?':'+a.preparationRunId+':'+a.candidatePackageSha256:''))===a.dispatchSha256:
    hash(r.format==='ulc-n45-reservation-v1'?'ULC_N4_SIGNING_APPROVAL_V2\n'+a.grantSha256:'ULC_N4_SIGNING_APPROVAL_V1\n'+JSON.stringify({format:'ulc-n44g-owner-approval-v1',grantJson:r.grantJson,grantSha256:a.grantSha256}))===a.bodySha256),
    'RETAINED_GRANT');
  const p=Buffer.from(r.policyJson),policy=parseSigningPolicy(p,r.approvalReceipt.policySha256);
  const prepared=prepareSigningInputs({...inputs,policyBytes:p,expectedPolicySha256:r.approvalReceipt.policySha256,now});
  if(r.format==='ulc-n46-reservation-v1')stop(isCoordinatedReleaseSigner(policy.legacySigner)&&
    time(r.approvalPostedAt)<=time(policy.legacyObservedAt),'DISPATCH_TIMELINE');
  stop(r.legacyAnchorSha256===prepared.legacy.subjectSha256&&r.workerArtifactSha256===prepared.build.subjectSha256&&
    r.approvalReceipt.legacyRunId===policy.legacySigner.runId&&r.approvalReceipt.buildRunId===policy.buildSigner.runId&&
    r.approvalReceipt.legacyRunId===r.approvalReceipt.buildRunId&&id(r.approvalReceipt.legacyJobId)&&
    r.approvalReceipt.legacyJobId===r.approvalReceipt.buildJobId&&coordinatedSignersMatch(policy.legacySigner,policy.buildSigner),'RESERVATION_BINDING');
  return {r,policy,prepared,signingInputs:{...inputs,policyBytes:p,expectedPolicySha256:r.approvalReceipt.policySha256}};
}
// The readback pin must originate in the independently retained reservation,
// not a digest calculated from the candidate's supplied evidence.
function matchReadback(r,evidence){
  const a=r.approvalReceipt;
  stop(evidence.policySha256===a.policySha256&&evidence.legacyAnchorSha256===r.legacyAnchorSha256&&
    evidence.workerArtifactSha256===r.workerArtifactSha256&&evidence.legacyRun.runId===a.legacyRunId&&
    evidence.buildRun.runId===a.buildRunId&&evidence.legacyRun.signingJobId===a.legacyJobId&&
    evidence.buildRun.signingJobId===a.buildJobId&&hex(evidence.buildEvidenceSha256),'READBACK_BINDING');
  return {policySha256:evidence.policySha256,buildEvidenceSha256:evidence.buildEvidenceSha256,
    legacyRunId:a.legacyRunId,legacyJobId:a.legacyJobId,buildRunId:a.buildRunId,buildJobId:a.buildJobId};
}
/** Real read-only cryptographic readback; protected provisioning and immutable
 * reservation retrieval are still independently required. No caller-supplied
 * verification result, clock, signing command or provider transport. */
export async function verifyRetainedSigningReadback({reservationBytes,expectedReservationSha256,inputs,legacyBundleBytes,buildBundleBytes}){
  const {r,signingInputs}=inspectReservation(reservationBytes,expectedReservationSha256,inputs,Date.now());
  const e=await verifyPreparedSigningEvidence({inputs:signingInputs,legacyBundleBytes,buildBundleBytes,token:process.env.GH_TOKEN,...(r.format==='ulc-n46-reservation-v1'?{dispatchReceipt:r.approvalReceipt}:{})});
  return Object.freeze({...matchReadback(r,e),signatureVerified:true,runEvidenceVerified:true,consumptionVerified:false,...none});
}
async function create(store,key,record){
  const raw=bytes(record),pin=hash(raw);
  // A conflict, ambiguous response or failed readback is terminal. Do not
  // retry, recover authority from an existing marker or overwrite a record.
  stop(await store.createOnly(key,Buffer.from(raw))===true,'CREATE_CONFLICT_OR_UNKNOWN');
  if(typeof store.readDigest==='function')stop(await store.readDigest(key)===pin,'CREATE_READBACK');
  else {const read=await store.read(key);stop(Buffer.isBuffer(read)&&read.equals(raw),'CREATE_READBACK');}
  return pin;
}
async function readExact(store,key,pin){
  const raw=await store.read(key);parse(raw,pin);return raw;
}
/** Protected record bytes are never obtained from a public tag. A separate
 * protected retention source supplies them, and the immutable digest is
 * checked against the independent pin and exact canonical bytes.
 * No caller-supplied assertion can replace either verification.
 */
async function readRetainedExact(store,key,pin,raw){
  stop(hex(pin)&&await store.readDigest(key)===pin,'PUBLIC_RECORD_PIN');
  const copy=Buffer.isBuffer(raw)?Buffer.from(raw):Buffer.from(raw??'');
  parse(copy,pin);return copy;
}
function protectedReservationBytes(){
  const raw=process.env.ULC_N4_FINAL_RESERVATION_JSON;
  stop(typeof raw==='string'&&Buffer.byteLength(raw)>0&&Buffer.byteLength(raw)<=128*1024,'PRIVATE_RETENTION_REQUIRED');
  return Buffer.from(raw);
}
function retainedBinding(anchor,pin,runId,jobId){
  stop(hex(anchor)&&hex(pin)&&id(runId)&&id(jobId)&&hex(process.env.GITHUB_SHA,40),'RETENTION_BINDING');
  return {repositoryId:1331284462,sourceSha:process.env.GITHUB_SHA,runId,jobId,anchorSha256:anchor,recordSha256:pin};
}
function protectedRetentionBinding(anchor,pin){
  for(const name of ['ULC_N4_FINAL_SIGNER_RUN_ID','ULC_N4_FINAL_SIGNER_JOB_ID'])
    stop(/^[1-9][0-9]{0,15}$/.test(process.env[name]??''),'RETENTION_ID');
  return retainedBinding(anchor,pin,Number(process.env.ULC_N4_FINAL_SIGNER_RUN_ID),Number(process.env.ULC_N4_FINAL_SIGNER_JOB_ID));
}
async function readProtectedRetention(store,anchor,pin){
  if(process.env.ULC_N4_FINAL_RETENTION_MODE==='N46-ENCRYPTED-ARTIFACT'){
    const binding=protectedRetentionBinding(anchor,pin);
    stop(await store.readDigest(stageKey(anchor,'reservation'))===pin,'PUBLIC_RECORD_PIN');
    const raw=await downloadProtectedReservationArtifact({binding});
    const r=parse(raw,pin);
    stop(r.format==='ulc-n46-reservation-v1'&&r.legacyAnchorSha256===anchor&&r.approvalReceipt.legacyRunId===binding.runId&&r.approvalReceipt.buildRunId===binding.runId&&
      r.approvalReceipt.legacyJobId===binding.jobId&&r.approvalReceipt.buildJobId===binding.jobId,'RETENTION_RECEIPT_BINDING');
    return await readRetainedExact(store,stageKey(anchor,'reservation'),pin,raw);
  }
  stop(process.env.ULC_N4_FINAL_RETENTION_MODE===undefined&&process.env.GITHUB_JOB!=='n4-release-signing','RETENTION_MODE');
  const raw=await readRetainedExact(store,stageKey(anchor,'reservation'),pin,protectedReservationBytes());
  const r=parse(raw,pin);
  stop(!isCoordinatedReleaseSigner(parseSigningPolicy(Buffer.from(r.policyJson),r.approvalReceipt.policySha256).legacySigner),'COORDINATED_ENCRYPTED_RETENTION_REQUIRED');
  return raw;
}
function phase(format,anchor,previousSha256,extra){
  return {format,legacyAnchorSha256:anchor,previousSha256,...extra};
}
/** Isolated composition across the exact existing approval, signer-run,
 * attestation semantics and upload projection. All callbacks are synthetic;
 * the only output is a non-authorizing source evidence marker.
 */
export async function exerciseFinalSource({approval,signing,store,syntheticSecret,now,simulateSign,simulateUpload,simulateActivate,simulateLive,dispatchRetention}){
  const source={legacyAnchorBytes:Buffer.from(approval.inputs.legacyObservation.subjectBytes),
    artifact:Buffer.from(approval.inputs.artifact),productionConfig:structuredClone(approval.inputs.productionConfig)};
  stop(now===approval.now,'CLOCK');
  const delivery=dispatchRetention?inspectCoordinatedDispatchApproval({...approval,records:approval.records.legacy}):inspectSigningApprovalDelivery(approval),
    r=reservation(delivery,source,now,{privateRetention:Boolean(dispatchRetention)}),anchor=r.legacyAnchorSha256;
  const reservationSha256=await create(store,stageKey(anchor,'reservation'),r);
  let raw=await readExact(store,stageKey(anchor,'reservation'),reservationSha256),readbackNow=now;
  if(dispatchRetention){
    const binding={repositoryId:1331284462,sourceSha:JSON.parse(r.policyJson).candidate.sourceSha,runId:r.approvalReceipt.legacyRunId,
      jobId:r.approvalReceipt.legacyJobId,anchorSha256:anchor,recordSha256:reservationSha256};
    const sealed=sealPrivateReservation({raw,keyHex:dispatchRetention.syntheticKeyHex,binding});
    raw=openPrivateReservation({sealed,keyHex:dispatchRetention.syntheticKeyHex,binding});
    readbackNow=dispatchRetention.readbackNow;
    stop(Number.isSafeInteger(readbackNow)&&readbackNow>=now,'READBACK_CLOCK');
  }
  const {signingInputs,policy}=inspectReservation(raw,reservationSha256,source,now);
  const signStart=phase('ulc-n44h-sign-start-v1',anchor,reservationSha256,{approvalReceiptSha256:r.approvalReceiptSha256});
  const signStartSha256=await create(store,stageKey(anchor,'sign-start'),signStart);
  // No input from a prior attempt is reusable, even if a process crashes.
  await simulateSign();
  const evidence=inspectPreparedSigningEvidence({...signing,inputs:signingInputs,now:readbackNow});
  const summary=matchReadback(r,evidence);
  await readExact(store,stageKey(anchor,'sign-start'),signStartSha256);
  const readbackSha256=await create(store,stageKey(anchor,'readback'),phase('ulc-n44h-readback-v1',anchor,signStartSha256,summary));
  const baseline=parseLegacyTransitionSubject(source.legacyAnchorBytes);
  // Re-observation must be independent in the live controller; fixture only.
  const before=await simulateLive('before');
  stop(equal(before,{sourceSha:baseline.legacy.sourceSha,activeWorkerVersion:baseline.legacy.activeWorkerVersion,
    targetSha256:baseline.targetSha256,legacyAnchorSha256:anchor}),'LEGACY_DRIFT');
  stop(typeof syntheticSecret==='string'&&/^ulc-n44d-synthetic-[a-f0-9]{64}$/.test(syntheticSecret),'SYNTHETIC_SECRET');
  const request=buildExactProductionUploadRequest({artifact:source.artifact,productionConfig:source.productionConfig,policy:policy.uploadPolicy,secret:syntheticSecret});
  let upload,startSha;
  try{
    await readExact(store,stageKey(anchor,'readback'),readbackSha256);
    startSha=await create(store,stageKey(anchor,'upload-start'),phase('ulc-n44h-upload-start-v1',anchor,readbackSha256,
      {workerArtifactSha256:r.workerArtifactSha256,expectedLegacyVersion:baseline.legacy.activeWorkerVersion}));
    upload=await simulateUpload({body:request.body,contentType:request.contentType});
  }finally{request.body.fill(0);}
  stop(keys(upload,['uploadedWorkerVersion'])&&typeof upload.uploadedWorkerVersion==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(upload.uploadedWorkerVersion)&&
    upload.uploadedWorkerVersion!==baseline.legacy.activeWorkerVersion,'UPLOAD_RESPONSE');
  stop(equal(await simulateLive('after-upload'),before),'UPLOAD_MOVED_LIVE');
  await readExact(store,stageKey(anchor,'upload-start'),startSha);
  const activationSha256=await create(store,stageKey(anchor,'activation-start'),phase('ulc-n44h-activation-start-v1',anchor,startSha,
    {uploadedWorkerVersion:upload.uploadedWorkerVersion,expectedLegacyVersion:baseline.legacy.activeWorkerVersion}));
  await simulateActivate(upload.uploadedWorkerVersion);
  const live=await simulateLive('after');
  const candidate=releaseBuildIdentity(policy.candidate);
  stop(equal(live,{sourceSha:candidate.sourceSha,activeWorkerVersion:upload.uploadedWorkerVersion,targetSha256:candidate.targetSha256,
    workerArtifactSha256:candidate.workerArtifactSha256}),'LIVE_DRIFT');
  const predecessor={kind:'ulc-first-successor-legacy-link-v1',legacyAnchorSha256:anchor,reservationSha256,
    approvalReceiptSha256:r.approvalReceiptSha256,readbackSha256,uploadStartSha256:startSha,activationSha256};
  const predecessorSha256=hash(bytes(predecessor));
  // The legacy anchor is NOT a generic historical receipt. This separate
  // typed first-predecessor link can be pinned after the cutover. The initial
  // generic receipt is published only after independently verified live state.
  const receipt={kind:'ulc-release-receipt-v1',...candidate,activeWorkerVersion:live.activeWorkerVersion,
    previousReceiptSha256:predecessorSha256,runId:r.approvalReceipt.buildRunId,recordedAt:new Date(now).toISOString()};
  await readExact(store,stageKey(anchor,'activation-start'),activationSha256);
  const cutoverSha256=await create(store,stageKey(anchor,'cutover'),phase('ulc-n44h-first-successor-cutover-v1',anchor,activationSha256,
    {predecessor,predecessorSha256,receipt,receiptSha256:hash(bytes(receipt))}));
  return {format:'ulc-n44h-final-source-fixture-v1',reservationSha256,readbackSha256,uploadStartSha256:startSha,activationSha256,cutoverSha256,
    receiptSha256:hash(bytes(receipt)),syntheticOnly:true,signatureVerified:false,consumptionVerified:false,atomicProviderCutoverVerified:false,...none};
}

/** Protected runtime entrypoint for the signing stage. Fresh independent
 * observation before and after the approval read; no signature is made.
 * The retained evidence is emitted only to the protected create-only store.
 * A later signing step must use these exact inputs, never retry on failure.
 * This entrypoint is not enabled by any workflow in N4.4h.
 */
async function observationFunction(inputs){
  return inputs?.legacyTrust?.receiptSha256?(await import('./ulc-linz-release-n46-successor.mjs')).observeGenericPredecessor:(await import('./ulc-linz-release-transition.mjs')).observeLegacyTransition;
}
export async function reserveProtectedFinalSigning({legacyObservation,artifact,productionConfig,observationInputs}){
  const store=protectedFinalStore();
  const observePredecessor=await observationFunction(observationInputs);
  const source={legacyAnchorBytes:Buffer.from(legacyObservation.subjectBytes),artifact:Buffer.from(artifact),productionConfig:structuredClone(productionConfig)};
  const observe=async()=>{
    const result=await observePredecessor(observationInputs);
    stop((result.legacyLedgerReadVerified===true||result.genericLedgerReadVerified===true)&&result.liveReadVerified===true&&result.subjectBytes.equals(source.legacyAnchorBytes),'FRESH_LEGACY_DRIFT');
    return result;
  };
  const actual=await observe();
  const coordinated=process.env.ULC_N4_FINAL_RETENTION_MODE==='N46-ENCRYPTED-ARTIFACT';
  // In the coordinated protocol the claim time is minted only after the
  // authenticated live observation. A candidate-provided time cannot be used.
  const observed=coordinated?{subjectBytes:actual.subjectBytes,predicate:{kind:parseReleasePredecessor(actual.subjectBytes).kind,
    anchorSha256:actual.anchorSha256,runId:Number(process.env.GITHUB_RUN_ID),observedAt:new Date().toISOString()},
    signatureVerified:false,originalArtifactVerified:false,allowsRelease:false,deploymentAuthorized:false}:legacyObservation;
  const readApproval=coordinated?readProtectedDispatchApproval:readProtectedSigningApproval;
  const delivery=await readApproval({legacyObservation:observed,artifact:source.artifact,productionConfig:source.productionConfig});
  stop(delivery.approvalReadVerified===true&&delivery.activeRunReadVerified===true,'APPROVAL_READ');
  await observe();
  const r=reservation(delivery,source,Date.now(),{privateRetention:true}),anchor=r.legacyAnchorSha256;
  const policy=parseSigningPolicy(Buffer.from(r.policyJson),r.approvalReceipt.policySha256);
  if(isCoordinatedReleaseSigner(policy.legacySigner)){
    stop(process.env.ULC_N4_FINAL_RETENTION_MODE==='N46-ENCRYPTED-ARTIFACT'&&process.env.GITHUB_JOB==='n4-release-signing','ENCRYPTED_RETENTION_REQUIRED');
    const raw=bytes(r),pin=hash(raw);
    const binding=retainedBinding(anchor,pin,r.approvalReceipt.legacyRunId,r.approvalReceipt.legacyJobId);
    // Seal before publishing a digest. A successful reservation alone never
    // returns signing inputs; remote ciphertext must be independently read
    // back and checked in the following stage before sign-start is created.
    const artifact=writeProtectedReservationArtifact({raw,binding});
    stop(Date.now()<time(r.approvalExpiresAt),'APPROVAL_EXPIRED');
    stop(await create(store,stageKey(anchor,'reservation'),r)===pin,'RESERVATION_PIN');
    return {reservationSha256:pin,legacyAnchorSha256:anchor,signerRunId:binding.runId,signerJobId:binding.jobId,
      artifactName:artifact.artifactName,ciphertextSha256:artifact.ciphertextSha256,retentionReadbackVerified:false,
      signatureVerified:false,consumptionVerified:false,...none};
  }
  // Old independently supplied reservation path is preserved only for
  // non-coordinated policies. No fallback from encrypted retention.
  const retained=protectedReservationBytes();
  stop(retained.equals(bytes(r)),'PRIVATE_RETENTION_DRIFT');
  stop(Date.now()<time(r.approvalExpiresAt),'APPROVAL_EXPIRED');
  const reservationSha256=await create(store,stageKey(anchor,'reservation'),r);
  const raw=await readRetainedExact(store,stageKey(anchor,'reservation'),reservationSha256,retained);
  const {prepared}=inspectReservation(raw,reservationSha256,source,Date.now());
  stop(Date.now()<time(r.approvalExpiresAt),'APPROVAL_EXPIRED');
  const signStartSha256=await create(store,stageKey(anchor,'sign-start'),phase('ulc-n44h-sign-start-v1',anchor,reservationSha256,
    {approvalReceiptSha256:r.approvalReceiptSha256}));
  stop(Date.now()<time(r.approvalExpiresAt),'APPROVAL_EXPIRED');
  return {reservationSha256,signStartSha256,legacy:prepared.legacy,build:prepared.build,
    signatureVerified:false,consumptionVerified:false,...none};
}
/** After the reservation ciphertext is uploaded by the existing workflow,
 * independently read the immutable remote archive and check exact reservation
 * bytes before minting the one-time signing fence. No signature is made here.
 * Repeated or ambiguous sign-start creation always stops.
 */
export async function confirmProtectedFinalSigningRetention({inputs}){
  stop(process.env.GITHUB_JOB==='n4-release-signing'&&process.env.ULC_N4_FINAL_RETENTION_MODE==='N46-ENCRYPTED-ARTIFACT','RETENTION_SIGNER_CONTEXT');
  const store=protectedFinalStore(),anchor=process.env.ULC_N4_FINAL_LEGACY_ANCHOR_SHA256,pin=process.env.ULC_N4_FINAL_RESERVATION_SHA256;
  const raw=await readProtectedRetention(store,anchor,pin),{r,policy,prepared}=inspectReservation(raw,pin,inputs,Date.now());
  stop(r.format==='ulc-n46-reservation-v1'&&isCoordinatedReleaseSigner(policy.legacySigner)&&
    String(r.approvalReceipt.legacyRunId)===process.env.GITHUB_RUN_ID&&Date.now()<time(r.approvalExpiresAt),'RETENTION_EXPIRED_OR_FOREIGN');
  const signStartSha256=await create(store,stageKey(anchor,'sign-start'),phase('ulc-n44h-sign-start-v1',anchor,pin,
    {approvalReceiptSha256:r.approvalReceiptSha256}));
  stop(Date.now()<time(r.approvalExpiresAt),'APPROVAL_EXPIRED');
  return {reservationSha256:pin,signStartSha256,legacy:prepared.legacy,build:prepared.build,
    retentionReadbackVerified:true,signatureVerified:false,consumptionVerified:false,...none};
}

/** Readback is a separate, read-only verification against the retained record.
 * The protected caller pins both the exact reservation and sign-start digest.
 * No signing, upload or ledger-cutover authority is returned. */
export async function verifyProtectedFinalReadback({inputs,legacyBundleBytes,buildBundleBytes}){
  const store=protectedFinalStore(),anchor=process.env.ULC_N4_FINAL_LEGACY_ANCHOR_SHA256,
    pin=process.env.ULC_N4_FINAL_RESERVATION_SHA256,startPin=process.env.ULC_N4_FINAL_SIGN_START_SHA256;
  const raw=await readProtectedRetention(store,anchor,pin);
  const r=parse(raw,pin);
  stop(['ulc-n45-reservation-v1','ulc-n46-reservation-v1'].includes(r.format)&&r.legacyAnchorSha256===anchor,'PRIVATE_RESERVATION_REQUIRED');
  const start=bytes(phase('ulc-n44h-sign-start-v1',anchor,pin,{approvalReceiptSha256:r.approvalReceiptSha256}));
  await readRetainedExact(store,stageKey(anchor,'sign-start'),startPin,start);
  const result=await verifyRetainedSigningReadback({reservationBytes:raw,expectedReservationSha256:pin,inputs,legacyBundleBytes,buildBundleBytes});
  return {...result,reservationSha256:pin,signStartSha256:startPin};
}

/** Source adapter for the future upload mode, NOT an upload mode itself.
 * The existing production controller must independently pass its source,
 * preflight, backup/restore, provider-admission and write-boundary gates.
 * The protected caller must use the exact returned bytes once or stop;
 * a failed/uncertain fence cannot be reopened by rerun.
 */
export async function prepareProtectedFinalUpload({inputs,legacyBundleBytes,buildBundleBytes,observationInputs}){
  const store=protectedFinalStore(),anchor=process.env.ULC_N4_FINAL_LEGACY_ANCHOR_SHA256,pin=process.env.ULC_N4_FINAL_RESERVATION_SHA256;
  stop(process.env.ULC_N4_FINAL_UPLOAD_CONFIRMATION==='PREPARE-EXACT-ULC-UPLOAD-ONLY','UPLOAD_CONTEXT');
  const source={legacyAnchorBytes:Buffer.from(inputs.legacyAnchorBytes),artifact:Buffer.from(inputs.artifact),productionConfig:structuredClone(inputs.productionConfig)};
  const result=await verifyProtectedFinalReadback({inputs:source,legacyBundleBytes,buildBundleBytes});
  const raw=await readProtectedRetention(store,anchor,pin);
  const {r,policy}=inspectReservation(raw,pin,source,Date.now());
  const observePredecessor=await observationFunction(observationInputs);
  const live=await observePredecessor(observationInputs);
  stop((live.legacyLedgerReadVerified===true||live.genericLedgerReadVerified===true)&&live.liveReadVerified===true&&live.subjectBytes.equals(source.legacyAnchorBytes),'FRESH_LEGACY_DRIFT');
  stop(Date.now()<time(policy.buildExpiresAt),'BUILD_EXPIRED');
  const readbackSha256=await create(store,stageKey(anchor,'readback'),phase('ulc-n44h-readback-v1',anchor,result.signStartSha256,{
    policySha256:result.policySha256,buildEvidenceSha256:result.buildEvidenceSha256,legacyRunId:result.legacyRunId,legacyJobId:result.legacyJobId,
    buildRunId:result.buildRunId,buildJobId:result.buildJobId}));
  const request=buildExactProductionUploadRequest({artifact:source.artifact,productionConfig:source.productionConfig,
    policy:policy.uploadPolicy,secret:process.env.ULC_LINZ_PRODUCTION_BETTER_AUTH_SECRET});
  try{
    const baseline=parseReleasePredecessor(source.legacyAnchorBytes);
    const uploadStartSha256=await create(store,stageKey(anchor,'upload-start'),phase('ulc-n44h-upload-start-v1',anchor,readbackSha256,
      {workerArtifactSha256:r.workerArtifactSha256,expectedLegacyVersion:predecessorIdentity(baseline).activeWorkerVersion}));
    stop(Date.now()<time(policy.buildExpiresAt),'BUILD_EXPIRED');
    return {...request,readbackSha256,uploadStartSha256,...none};
  }catch(e){request.body.fill(0);throw e;}
}

/** One-time activation fence. The real production controller separately
 * verifies exact uploaded module bytes, backups, restore, live and source.
 * This adapter performs an additional independent native legacy observation.
 */
export async function startProtectedFinalActivation({inputs,uploadedWorkerVersion,readbackSha256,uploadStartSha256,observationInputs}){
  stop(process.env.GITHUB_JOB==='n4-production-apply'&&process.env.ULC_N4_FINAL_RETENTION_MODE==='N46-ENCRYPTED-ARTIFACT'&&
    /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(uploadedWorkerVersion),'ACTIVATION_CONTEXT');
  const store=protectedFinalStore(),anchor=process.env.ULC_N4_FINAL_LEGACY_ANCHOR_SHA256,pin=process.env.ULC_N4_FINAL_RESERVATION_SHA256;
  const raw=await readProtectedRetention(store,anchor,pin),{r,policy}=inspectReservation(raw,pin,inputs,Date.now());
  const baseline=parseReleasePredecessor(inputs.legacyAnchorBytes);
  const observePredecessor=await observationFunction(observationInputs);
  const live=await observePredecessor(observationInputs);
  stop((live.legacyLedgerReadVerified===true||live.genericLedgerReadVerified===true)&&live.liveReadVerified===true&&live.subjectBytes.equals(inputs.legacyAnchorBytes)&&
    uploadedWorkerVersion!==predecessorIdentity(baseline).activeWorkerVersion,'ACTIVATION_LIVE_DRIFT');
  stop(await store.readDigest(stageKey(anchor,'readback'))===readbackSha256,'READBACK_PIN');
  const upload=bytes(phase('ulc-n44h-upload-start-v1',anchor,readbackSha256,{workerArtifactSha256:r.workerArtifactSha256,expectedLegacyVersion:predecessorIdentity(baseline).activeWorkerVersion}));
  await readRetainedExact(store,stageKey(anchor,'upload-start'),uploadStartSha256,upload);
  stop(Date.now()<time(policy.buildExpiresAt),'BUILD_EXPIRED');
  const activationSha256=await create(store,stageKey(anchor,'activation-start'),phase('ulc-n44h-activation-start-v1',anchor,uploadStartSha256,
    {uploadedWorkerVersion,expectedLegacyVersion:predecessorIdentity(baseline).activeWorkerVersion}));
  stop(Date.now()<time(policy.buildExpiresAt),'BUILD_EXPIRED');
  return {kind:baseline.kind===GENERIC_PREDECESSOR_KIND?'ulc-generic-successor-link-v1':'ulc-first-successor-legacy-link-v1',...(baseline.kind===GENERIC_PREDECESSOR_KIND?{previousReceiptSha256:baseline.prior.receiptSha256}:{}),legacyAnchorSha256:anchor,reservationSha256:pin,
    approvalReceiptSha256:r.approvalReceiptSha256,readbackSha256,uploadStartSha256,activationSha256};
}
export function canonicalN46Receipt({candidate,predecessor,activeWorkerVersion,runId,recordedAt}){
  const generic=predecessor?.kind==='ulc-generic-successor-link-v1';
  stop(keys(predecessor,['kind','legacyAnchorSha256','reservationSha256','approvalReceiptSha256','readbackSha256','uploadStartSha256','activationSha256',...(generic?['previousReceiptSha256']:[])])&&
    (generic||predecessor.kind==='ulc-first-successor-legacy-link-v1')&&Object.entries(predecessor).every(([k,v])=>k==='kind'||hex(v))&&
    /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(activeWorkerVersion)&&id(runId)&&Number.isFinite(time(recordedAt)),'FINAL_RECEIPT');
  const predecessorSha256=hash(bytes(predecessor)),previousReceiptSha256=generic?predecessor.previousReceiptSha256:predecessorSha256;
  const receipt={kind:'ulc-release-receipt-v1',...releaseBuildIdentity(candidate),activeWorkerVersion,previousReceiptSha256,runId,recordedAt};
  const receiptBytes=bytes(receipt),receiptSha256=hash(receiptBytes);
  return {receipt,receiptBytes,receiptSha256,predecessorSha256,
    predicate:{kind:receipt.kind,receiptSha256,sourceSha:receipt.sourceSha,targetSha256:receipt.targetSha256,runId,recordedAt}};
}
export async function commitProtectedFinalCutover({inputs,predecessor,receiptBytes,receiptBundleBytes,receiptPackageSha256}){
  stop(process.env.GITHUB_JOB==='n4-production-apply'&&process.env.ULC_N4_FINAL_RETENTION_MODE==='N46-ENCRYPTED-ARTIFACT','CUTOVER_CONTEXT');
  const store=protectedFinalStore(),anchor=process.env.ULC_N4_FINAL_LEGACY_ANCHOR_SHA256,pin=process.env.ULC_N4_FINAL_RESERVATION_SHA256;
  const raw=await readProtectedRetention(store,anchor,pin),{r,policy}=inspectReservation(raw,pin,inputs,Date.now());
  const receipt=parse(receiptBytes,hash(receiptBytes)),baseline=parseReleasePredecessor(inputs.legacyAnchorBytes);
  stop(predecessor.legacyAnchorSha256===anchor&&predecessor.reservationSha256===pin&&predecessor.approvalReceiptSha256===r.approvalReceiptSha256&&
    receipt.runId===Number(process.env.GITHUB_RUN_ID)&&receipt.activeWorkerVersion!==predecessorIdentity(baseline).activeWorkerVersion&&
    (baseline.kind===GENERIC_PREDECESSOR_KIND?predecessor.kind==='ulc-generic-successor-link-v1'&&predecessor.previousReceiptSha256===baseline.prior.receiptSha256:predecessor.kind==='ulc-first-successor-legacy-link-v1'),'CUTOVER_BINDING');
  const canon=canonicalN46Receipt({candidate:policy.candidate,predecessor,activeWorkerVersion:receipt.activeWorkerVersion,runId:receipt.runId,recordedAt:receipt.recordedAt});
  stop(canon.receiptBytes.equals(receiptBytes)&&time(receipt.recordedAt)<=Date.now(),'RECEIPT_DRIFT');
  const activation=bytes(phase('ulc-n44h-activation-start-v1',anchor,predecessor.uploadStartSha256,
    {uploadedWorkerVersion:receipt.activeWorkerVersion,expectedLegacyVersion:predecessorIdentity(baseline).activeWorkerVersion}));
  await readRetainedExact(store,stageKey(anchor,'activation-start'),predecessor.activationSha256,activation);
  stop(await store.readDigest(stageKey(anchor,'upload-start'))===predecessor.uploadStartSha256&&
    await store.readDigest(stageKey(anchor,'readback'))===predecessor.readbackSha256,'CUTOVER_CHAIN');
  const {verifyStandaloneReleaseReceipt}=await import('./ulc-linz-release-attested-inputs.mjs');
  verifyStandaloneReleaseReceipt({receiptBytes,receiptBundleBytes,trust:{workflowPath:policy.legacySigner.identity.workflowPath,controllerSha:receipt.sourceSha},expectedPredicate:canon.predicate});
  const cutoverSha256=await create(store,stageKey(anchor,'cutover'),phase(baseline.kind===GENERIC_PREDECESSOR_KIND?'ulc-n46-generic-successor-cutover-v1':'ulc-n44h-first-successor-cutover-v1',anchor,predecessor.activationSha256,
    {predecessor,predecessorSha256:canon.predecessorSha256,receipt,receiptSha256:canon.receiptSha256}));
  stop(hex(receiptPackageSha256),'PACKAGE_PIN');
  await create(store,stageKey(anchor,'receipt-package'),{format:'ulc-n46-receipt-package-pin-v1',receiptSha256:canon.receiptSha256,packageSha256:receiptPackageSha256,cutoverSha256});
  return {receipt,receiptSha256:canon.receiptSha256,cutoverSha256,signatureVerified:true};
}
