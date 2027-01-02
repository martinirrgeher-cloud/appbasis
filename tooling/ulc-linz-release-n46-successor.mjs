/** Read-only, authenticated completed N4 receipt reuse. The historical build
 * is verified at signed completion, not treated as fresh upload authority. */
import {createHash} from 'node:crypto';
import {isDeepStrictEqual as same} from 'node:util';
import {verifyStandaloneReleaseReceipt,verifyHistoricalReleaseBuild,verifyReleasePredecessorAttestation,releaseBuildIdentity} from './ulc-linz-release-attested-inputs.mjs';
import {downloadProtectedReservationArtifact} from './ulc-linz-release-private-retention.mjs';
import {verifyProtectedLedgerRules} from './ulc-linz-release-ledger-config.mjs';
import {inspectN46Run,inspectN46Job,N46_WORKFLOW,N46_SIGNER_STEPS,protectedN46Mode} from './ulc-linz-release-n46-protocol.mjs';
import {canonicalGenericPredecessor,GENERIC_PREDECESSOR_KIND,parseReleasePredecessor,predecessorIdentity} from './ulc-linz-release-transition-contract.mjs';
import {observeReleaseBootstrap} from './ulc-linz-release-live-target.mjs';
import {admitProductionPublicUpload,inspectPublicUpload} from './ulc-linz-release-upload-artifact.mjs';
const REPO='martinirrgeher-cloud/appbasis',API='https://api.github.com/repos/'+REPO,ENV='ulc-linz-production-only-evidence';
const hash=x=>createHash('sha256').update(x).digest('hex'),bytes=x=>Buffer.from(JSON.stringify(x));
const stop=(x,c)=>{if(!x)throw Error('ULC N4 successor STOP: '+c);};
const hex=(x,n=64)=>typeof x==='string'&&new RegExp('^[a-f0-9]{'+n+'}$').test(x)&&x!=='0'.repeat(n),id=x=>Number.isSafeInteger(x)&&x>0;
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x);
const keys=(o,k)=>o&&same(Object.keys(o).sort(),[...k].sort());
const stamp=x=>typeof x==='string'&&Number.isFinite(Date.parse(x));
const b64=(x,max)=>{stop(typeof x==='string'&&x.length<=Math.ceil(max/3)*4,'B64');const b=Buffer.from(x,'base64');stop(b.length>0&&b.length<=max&&b.toString('base64')===x,'B64');return b;};
const canonical=(b,max)=>{stop(Buffer.isBuffer(b)&&b.length>0&&b.length<=max,'SIZE');const p=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(b));stop(bytes(p).equals(b),'CANONICAL');return p;};
const bot=x=>x?.login==='github-actions[bot]'&&x.type==='Bot';
export const N46_APPLY_STEPS=['Validate N4 production GO','Verify N4 production preflight','Verify signed N4 inputs without rebuilding','Upload exactly signed N4 Production Worker version','Activate exactly verified N4 Production Worker version','Observe N4 live production and construct receipt','Attest N4 release receipt','Seal N4 release receipt','Retain encrypted final N4 receipt','Publish N4 verified generic release receipt'];
export function inspectN46ReceiptRow(row,statuses){
  const p=typeof row?.payload==='string'?JSON.parse(row.payload):row?.payload,s=statuses?.[0];
  stop(id(row?.id)&&bot(row.creator)&&row.environment===ENV&&hex(row.sha,40)&&stamp(row.created_at)&&
    keys(p,['kind','receiptSha256','previousReceiptSha256','sourceSha','targetSha256','activeWorkerVersion','runId','receiptPackageSha256','cutoverSha256','anchorSha256','signerRunId'])&&
    p.kind==='ulc-generic-release-live-v1'&&[p.receiptSha256,p.previousReceiptSha256,p.targetSha256,p.receiptPackageSha256,p.cutoverSha256,p.anchorSha256].every(x=>hex(x))&&p.sourceSha===row.sha&&uuid(p.activeWorkerVersion)&&id(p.runId)&&id(p.signerRunId)&&p.runId!==p.signerRunId,'DEPLOYMENT');
  stop(Array.isArray(statuses)&&statuses.length===1&&id(s.id)&&bot(s.creator)&&s.state==='success'&&s.environment===ENV&&s.description==='ULC generic release LIVE verified'&&
    s.log_url==='https://github.com/'+REPO+'/actions/runs/'+p.runId&&s.environment_url==='https://appbasis-ulc-linz-production.martin-irrgeher.workers.dev'&&stamp(s.created_at)&&Date.parse(s.created_at)>=Date.parse(row.created_at),'STATUS');
  return {...p,deploymentId:row.id,statusId:s.id,createdAt:row.created_at,statusAt:s.created_at};
}
export function inspectN46CompletionPackage(raw,p){
  stop(hash(raw)===p.receiptPackageSha256,'PACKAGE_PIN');
  const x=canonical(raw,60*1024*1024);
  stop(keys(x,['format','receipt','receiptBundle','predecessor','workerArtifact','buildBundle','uploadPolicy','productionConfig','sourceRuntime','priorAnchor','priorAnchorBundle'])&&x.format==='ulc-n46-final-receipt-package-v2','PACKAGE');
  const receiptBytes=b64(x.receipt,65536),r=canonical(receiptBytes,65536),artifact=b64(x.workerArtifact,32*1024*1024),link=x.predecessor,rt=x.sourceRuntime;
  stop(keys(r,['kind','sourceSha','treeSha','workerArtifactSha256','runtimeConfigSha256','targetSha256','schema','activeWorkerVersion','previousReceiptSha256','runId','recordedAt'])&&r.kind==='ulc-release-receipt-v1'&&
    hash(receiptBytes)===p.receiptSha256&&r.sourceSha===p.sourceSha&&r.activeWorkerVersion===p.activeWorkerVersion&&r.previousReceiptSha256===p.previousReceiptSha256&&r.targetSha256===p.targetSha256&&r.runId===p.runId&&
    stamp(r.recordedAt)&&Date.parse(r.recordedAt)<=Date.parse(p.createdAt)+999&&hash(artifact)===r.workerArtifactSha256,'RECEIPT');
  releaseBuildIdentity(r);
  const priorAnchorBytes=b64(x.priorAnchor,65536),priorAnchor=parseReleasePredecessor(priorAnchorBytes);
  stop(hash(priorAnchorBytes)===p.anchorSha256&&priorAnchor.targetSha256===r.targetSha256&&priorAnchor.runtimeConfigSha256===r.runtimeConfigSha256&&same(priorAnchor.schema,r.schema.contract)&&predecessorIdentity(priorAnchor).sourceSha!==r.sourceSha&&predecessorIdentity(priorAnchor).activeWorkerVersion!==r.activeWorkerVersion,'PRIOR_ANCHOR');
  const generic=link?.kind==='ulc-generic-successor-link-v1';
  stop(keys(link,['kind','legacyAnchorSha256','reservationSha256','approvalReceiptSha256','readbackSha256','uploadStartSha256','activationSha256',...(generic?['previousReceiptSha256']:[])])&&
    (generic?priorAnchor.kind===GENERIC_PREDECESSOR_KIND&&link.previousReceiptSha256===priorAnchor.prior.receiptSha256:link.kind==='ulc-first-successor-legacy-link-v1'&&priorAnchor.kind!==GENERIC_PREDECESSOR_KIND)&&Object.entries(link).every(([k,v])=>k==='kind'||hex(v))&&link.legacyAnchorSha256===p.anchorSha256&&
    (generic?link.previousReceiptSha256:hash(bytes(link)))===r.previousReceiptSha256,'CHAIN');
  const cut={format:generic?'ulc-n46-generic-successor-cutover-v1':'ulc-n44h-first-successor-cutover-v1',legacyAnchorSha256:p.anchorSha256,previousSha256:link.activationSha256,
    predecessor:link,predecessorSha256:hash(bytes(link)),receipt:r,receiptSha256:p.receiptSha256};
  stop(hash(bytes(cut))===p.cutoverSha256,'CUTOVER');
  stop(keys(rt,['v27Phase','v27WorkerSourceSha','v28Anchor'])&&(rt.v27Phase===null&&rt.v27WorkerSourceSha===null&&rt.v28Anchor===null||
    rt.v27Phase==='post'&&hex(rt.v27WorkerSourceSha,40)&&(rt.v28Anchor===null||typeof rt.v28Anchor==='object')),'RUNTIME_LINEAGE');
  const u=x.uploadPolicy;
  stop(u.sourceSha===r.sourceSha&&u.treeSha===r.treeSha&&u.workerArtifactSha256===r.workerArtifactSha256,'UPLOAD_POLICY');
  admitProductionPublicUpload({artifact,policy:u,productionConfig:x.productionConfig});
  const parts=inspectPublicUpload(artifact,{sourceSha:u.sourceSha,treeSha:u.treeSha,targetSha256:u.targetSha256,metadataSha256:u.metadataSha256},u.workerArtifactSha256).parts;
  const js=parts.find(v=>v.name==='canonical-protected.js');stop(js,'MAIN_MODULE');
  return {receipt:r,receiptBytes,receiptBundleBytes:b64(x.receiptBundle,4*1024*1024),artifact,buildBundleBytes:b64(x.buildBundle,4*1024*1024),
    predecessor:link,priorAnchor,priorAnchorBytes,priorAnchorBundleBytes:b64(x.priorAnchorBundle,4*1024*1024),sourceRuntime:rt,candidateJsFileSha256:hash(js.bytes),intent:{uploadPolicy:u},productionConfig:x.productionConfig};
}
async function get(path){
  const token=process.env.GH_TOKEN;stop(typeof token==='string'&&token.length>0,'TOKEN');
  const r=await fetch(API+path,{redirect:'error',headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},signal:AbortSignal.timeout(20000)});
  stop(r.status===200&&r.body,'HTTP');const reader=r.body.getReader(),chunks=[];let total=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;stop(total<=4*1024*1024,'SIZE');chunks.push(Buffer.from(value));}return JSON.parse(Buffer.concat(chunks));}finally{await reader.cancel().catch(()=>{});}
}
async function latest(){
  const rows=await get('/deployments?environment='+ENV+'&per_page=1&page=1');stop(Array.isArray(rows)&&rows.length===1,'LATEST');
  return inspectN46ReceiptRow(rows[0],await get('/deployments/'+rows[0].id+'/statuses?per_page=100&page=1'));
}
async function tagPin(name,source,pin){
  const ref=await get('/git/ref/tags/'+name);stop(ref.ref==='refs/tags/'+name&&ref.object?.type==='tag'&&hex(ref.object.sha,40),'TAG_REF');
  const tag=await get('/git/tags/'+ref.object.sha);stop(tag.sha===ref.object.sha&&tag.tag===name&&tag.message===pin&&tag.object?.type==='commit'&&tag.object.sha===source,'TAG_PIN');
}
export async function readN46HistoricalReceipt(expected){
  const mode=protectedN46Mode(process.env);stop(mode&&mode.sourceSha!==expected.sourceSha&&hex(expected.sourceSha,40)&&uuid(expected.activeWorkerVersion),'CONTEXT');
  await verifyProtectedLedgerRules();
  const p=await latest();stop(p.sourceSha===expected.sourceSha&&p.activeWorkerVersion===expected.activeWorkerVersion&&p.deploymentId===expected.deploymentId&&p.runId===expected.runId&&(!expected.receiptSha256||p.receiptSha256===expected.receiptSha256),'EXPECTED_PRIOR');
  const [run,jobs,sr,sj]=await Promise.all([get('/actions/runs/'+p.runId),get('/actions/runs/'+p.runId+'/jobs?per_page=100&page=1'),get('/actions/runs/'+p.signerRunId),get('/actions/runs/'+p.signerRunId+'/jobs?per_page=100&page=1')]);
  const m=inspectN46Run(run,p.sourceSha,'apply',p.runId),jobId=inspectN46Job(jobs,p.runId,p.sourceSha,'apply',N46_APPLY_STEPS);
  inspectN46Run(sr,p.sourceSha,'sign',p.signerRunId);inspectN46Job(sj,p.signerRunId,p.sourceSha,'sign',N46_SIGNER_STEPS);
  stop(m.signerRunId===p.signerRunId&&Date.parse(sr.updated_at)<=Date.parse(run.created_at)&&Date.parse(run.created_at)<=Date.parse(p.createdAt)&&Date.parse(p.statusAt)<=Date.parse(run.updated_at)+999,'RUN_TIMELINE');
  await tagPin('ulc-n4-'+p.anchorSha256+'-cutover',p.sourceSha,p.cutoverSha256);
  await tagPin('ulc-n4-'+p.anchorSha256+'-receipt-package',p.sourceSha,hash(bytes({format:'ulc-n46-receipt-package-pin-v1',receiptSha256:p.receiptSha256,packageSha256:p.receiptPackageSha256,cutoverSha256:p.cutoverSha256})));
  const raw=await downloadProtectedReservationArtifact({kind:'receipt',binding:{repositoryId:1331284462,sourceSha:p.sourceSha,runId:p.runId,jobId,anchorSha256:p.receiptPackageSha256,recordSha256:p.receiptPackageSha256}});
  const c=inspectN46CompletionPackage(raw,p),r=c.receipt;
  const signer={workflowPath:N46_WORKFLOW,controllerSha:p.sourceSha};
  verifyStandaloneReleaseReceipt({receiptBytes:c.receiptBytes,receiptBundleBytes:c.receiptBundleBytes,trust:signer,expectedPredicate:{kind:r.kind,receiptSha256:p.receiptSha256,sourceSha:r.sourceSha,targetSha256:r.targetSha256,runId:r.runId,recordedAt:r.recordedAt}});
  const prior=verifyReleasePredecessorAttestation({subjectBytes:c.priorAnchorBytes,bundleBytes:c.priorAnchorBundleBytes,trust:{anchorSha256:p.anchorSha256,signer,signerRunId:p.signerRunId}});
  stop(Date.parse(prior.observedAt)>=Date.parse(sr.created_at)&&Date.parse(prior.observedAt)<=Date.parse(sr.updated_at)+999,'ANCHOR_RUN');
  const b=verifyHistoricalReleaseBuild({artifactBytes:c.artifact,buildBundleBytes:c.buildBundleBytes,receipt:r,trust:{targetSha256:p.targetSha256,buildSigner:signer,maxBuildAgeMs:3600000}});
  stop(b.build.runId===p.signerRunId&&Date.parse(b.build.issuedAt)>=Date.parse(sr.created_at)&&Date.parse(b.build.issuedAt)<=Date.parse(sr.updated_at)+999,'BUILD_RUN');
  stop(same(p,await latest()),'LATEST_DRIFT');
  await tagPin('ulc-n4-'+p.anchorSha256+'-cutover',p.sourceSha,p.cutoverSha256);
  await tagPin('ulc-n4-'+p.anchorSha256+'-receipt-package',p.sourceSha,hash(bytes({format:'ulc-n46-receipt-package-pin-v1',receiptSha256:p.receiptSha256,packageSha256:p.receiptPackageSha256,cutoverSha256:p.cutoverSha256})));
  return {...c,proof:p,jobId,workflowId:run.workflow_id};
}
export function inspectGenericLivePredecessor({first,live,last}){
  const p=first.proof,r=first.receipt,d=live?.database,v=live?.provider;
  stop(live?.format==='ulc-release-bootstrap-v1'&&live.referenceValuesApproved===false&&live.allowsRelease===false&&live.deploymentAuthorized===false&&same(p,last.proof)&&same(r,last.receipt)&&first.jobId===last.jobId&&v?.providerReadPerformed===true&&d?.databaseReadPerformed===true&&
    v.productionBuildSha===r.sourceSha&&v.productionVersion===r.activeWorkerVersion&&v.targetSha256===r.targetSha256&&v.runtimeConfigSha256===r.runtimeConfigSha256&&same(d.schema,r.schema.contract)&&
    d.databaseTargetSha256===v.productionDatabaseSha256&&d.databaseTargetSha256===first.priorAnchor.databaseTargetSha256&&d.effectiveAclFormat===first.priorAnchor.effectiveAclFormat&&d.effectiveAclSha256===first.priorAnchor.effectiveAclSha256,'LIVE_DRIFT');
  const subjectBytes=canonicalGenericPredecessor({kind:GENERIC_PREDECESSOR_KIND,prior:{deploymentId:p.deploymentId,statusId:p.statusId,runId:p.runId,workflowId:first.workflowId,jobId:first.jobId,sourceSha:p.sourceSha,activeWorkerVersion:p.activeWorkerVersion,receiptSha256:p.receiptSha256,workerArtifactSha256:r.workerArtifactSha256},targetSha256:r.targetSha256,runtimeConfigSha256:r.runtimeConfigSha256,databaseTargetSha256:d.databaseTargetSha256,schema:d.schema,effectiveAclFormat:d.effectiveAclFormat,effectiveAclSha256:d.effectiveAclSha256});
  return {subjectBytes,anchorSha256:hash(subjectBytes),allowsRelease:false,originalArtifactVerified:false,signatureVerified:false};
}
export async function observeGenericPredecessor(input){
  const started=Date.now();
  const first=await readN46HistoricalReceipt(input.legacyTrust),live=await observeReleaseBootstrap(input),last=await readN46HistoricalReceipt(input.legacyTrust);
  const end=Date.now(),dbAt=Date.parse(live.database.observedAt),providerAt=Date.parse(live.provider.observedAt);
  stop(started<=dbAt&&dbAt<=providerAt&&providerAt<=end&&end-started<=600000,'OBSERVATION_TIME');
  return {...inspectGenericLivePredecessor({first,live,last}),genericLedgerReadVerified:true,liveReadVerified:true};
}
