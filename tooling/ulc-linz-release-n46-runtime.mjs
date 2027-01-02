/** Protected first-successor workflow adapters. No injected provider transport
 * or signer; runtime mode is bound to the exact reviewed owner dispatch. */
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,rmSync,lstatSync,realpathSync,appendFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {isDeepStrictEqual} from 'node:util';
import {parseN4BootstrapInputs,clientWrapper,N4_CLIENT_IMAGE} from './ulc-linz-release-live-runner.mjs';
import {observeLegacyTransition} from './ulc-linz-release-transition.mjs';
import {observeReleaseBootstrap} from './ulc-linz-release-live-target.mjs';
import {parseReleasePredecessor,predecessorIdentity,GENERIC_PREDECESSOR_KIND} from './ulc-linz-release-transition-contract.mjs';
import {loadSchemaReplay} from './ulc-linz-schema-replay-contract.mjs';
import {expectedOfflinePackageDependencies,readOfflineWranglerDependency} from './ulc-linz-release-upload-app-contract.mjs';
import {capturePublicUpload,inspectPublicUpload,admitProductionPublicUpload} from './ulc-linz-release-upload-artifact.mjs';
import {reserveProtectedFinalSigning,confirmProtectedFinalSigningRetention} from './ulc-linz-release-final-controller.mjs';
import {writeProtectedReservationArtifact,downloadProtectedReservationArtifact} from './ulc-linz-release-private-retention.mjs';
import {protectedN46Mode,inspectN46Run,inspectN46Job,inspectN46DispatchHistory,N46_SIGNER_STEPS,N46_WORKFLOW,N46_WORKFLOW_ID} from './ulc-linz-release-n46-protocol.mjs';

const REPO='martinirrgeher-cloud/appbasis',API='https://api.github.com/repos/'+REPO;
const hash=x=>createHash('sha256').update(x).digest('hex');
const bytes=x=>Buffer.from(JSON.stringify(x));
const stop=(ok,code)=>{if(!ok)throw Error('ULC N4.6 runtime STOP: '+code);};
const hex=(x,n)=>typeof x==='string'&&new RegExp('^[a-f0-9]{'+n+'}$').test(x)&&x!=='0'.repeat(n);
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x);
const same=isDeepStrictEqual;
const canonical=(raw,max)=>{stop(Buffer.isBuffer(raw)&&raw.length>0&&raw.length<=max,'SIZE');let x;try{x=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));}catch{stop(false,'JSON');}stop(bytes(x).equals(raw),'CANONICAL');return x;};
const fields=(x,k)=>x&&same(Object.keys(x).sort(),[...k].sort());
const unb64=(s,max)=>{stop(typeof s==='string'&&s.length>0&&s.length<=Math.ceil(max/3)*4,'B64_SIZE');const b=Buffer.from(s,'base64');stop(b.length>0&&b.length<=max&&b.toString('base64')===s,'B64');return b;};
const temp=()=>realpathSync(process.env.RUNNER_TEMP);
const work=()=>join(temp(),'ulc-n46-runtime');
const pinFile=(name,data)=>writeFileSync(join(work(),name),data,{mode:0o600,flag:'wx'});
const readFile=(name,max)=>{const p=join(work(),name),s=lstatSync(p);stop(s.isFile()&&!s.isSymbolicLink()&&s.nlink===1&&s.size>0&&s.size<=max,'LOCAL_FILE');return readFileSync(p);};
const mode=()=>{const m=protectedN46Mode(process.env);stop(m,'MODE');return m;};
const env=k=>{const x=process.env[k];stop(typeof x==='string'&&x.length>0,'MISSING_INPUT');return x;};
export const N46_PREP_STEPS=['Validate N4 preparation','Prepare actual release candidate','Retain encrypted candidate'];
const signSteps=N46_SIGNER_STEPS;
async function get(path){
  const r=await fetch(API+path,{redirect:'error',headers:{Authorization:'Bearer '+env('GH_TOKEN'),Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},signal:AbortSignal.timeout(20000)});
  stop(r.status===200&&r.body,'GITHUB_READ');const reader=r.body.getReader(),chunks=[];let total=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;stop(total<=4*1024*1024,'GITHUB_SIZE');chunks.push(Buffer.from(value));}return JSON.parse(Buffer.concat(chunks));}finally{await reader.cancel().catch(()=>{});}
}
async function runProof(id,m,steps=[],completed=true){
  const source=env('GITHUB_SHA'),[run,inventory]=await Promise.all([get('/actions/runs/'+id),get('/actions/runs/'+id+'/jobs?per_page=100&page=1')]);
  const parsed=inspectN46Run(run,source,m,id,{completed}),jobId=inspectN46Job(inventory,id,source,m,steps,{completed});
  return {...parsed,runId:id,jobId};
}
async function history(){
  const m=mode(),h=await get('/actions/workflows/ulc-linz-production-only-release.yml/runs?event=workflow_dispatch&head_sha='+m.sourceSha+'&per_page=100&page=1');
  return inspectN46DispatchHistory(h,m,Number(env('GITHUB_RUN_ID')));
}
function binding(runId,jobId,pin,anchor=pin){return {repositoryId:1331284462,sourceSha:env('GITHUB_SHA'),runId,jobId,anchorSha256:anchor,recordSha256:pin};}
function output(values){
  for(const [k,v] of Object.entries(values)){stop(/^[a-z_]+$/.test(k)&&/^[A-Za-z0-9:_-]+$/.test(String(v)),'OUTPUT');appendFileSync(env('GITHUB_OUTPUT'),k+'='+v+'\n');}
}
function summary(s){appendFileSync(env('GITHUB_STEP_SUMMARY'),'\n'+s+'\n');}
async function checkHead(){
  const m=mode(),gitEnv={PATH:'/usr/bin:/bin',HOME:'/',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_NO_REPLACE_OBJECTS:'1'};
  stop(execFileSync('/usr/bin/git',['rev-parse','HEAD'],{env:gitEnv,encoding:'utf8'}).trim()===m.sourceSha&&(await get('/git/ref/heads/main')).object?.sha===m.sourceSha,'HEAD');
}
/** Real read-only native client setup reuses the already tested pinned image
 * and bootstrap policy parser. No write-capable DB connection is passed. */
export async function withN46Observation(legacyTrust,fn){
  const m=mode();await checkHead();
  const input=parseN4BootstrapInputs({...process.env,ULC_N4_CONFIRMATION:'CHECK-ULC-N4-BOOTSTRAP-ONLY',ULC_N4_EXPECTED_HEAD:m.sourceSha});
  const a=input.policy.anchor;
  stop(legacyTrust.sourceSha===a.sourceSha&&legacyTrust.activeWorkerVersion===a.activeWorkerVersion,'LEGACY_ANCHOR');
  const dir=mkdtempSync(join(temp(),'ulc-n46-db-')),oldPath=process.env.PATH;
  try{
    const caFile=join(dir,'ca.pem'),bin=join(dir,'bin');writeFileSync(caFile,input.ca,{mode:0o600,flag:'wx'});mkdirSync(bin,{mode:0o700});
    const dockerEnv={PATH:'/usr/bin:/bin',HOME:dir,LC_ALL:'C'},runId=env('GITHUB_RUN_ID');
    execFileSync('/usr/bin/docker',['pull',N4_CLIENT_IMAGE],{env:dockerEnv,stdio:'pipe',timeout:120000});
    for(const cmd of ['pg_dump','psql']){
      const v=execFileSync('/usr/bin/docker',['run','--rm','--pull=never','--network=none','--read-only','--cap-drop=ALL','--security-opt=no-new-privileges','--entrypoint','/usr/local/bin/'+cmd,N4_CLIENT_IMAGE,'--version'],{env:dockerEnv,encoding:'utf8',timeout:30000}).trim();
      stop(v===cmd+' (PostgreSQL) '+input.policy.pgClientVersion,'CLIENT_VERSION');writeFileSync(join(bin,cmd),clientWrapper(cmd,runId,process.getuid(),process.getgid()),{mode:0o700,flag:'wx'});
    }
    process.env.PATH=bin+':'+oldPath;
    return await fn({legacyTrust,anchor:a,accountId:input.accountId,apiToken:input.apiToken,connection:{...input.connection,caFile},token:input.token});
  }finally{process.env.PATH=oldPath;rmSync(dir,{recursive:true,force:true});}
}
function signerIntent(sourceSha,legacy,candidate,uploadPolicy){
  const job='n4-release-signing',rule={workflowId:N46_WORKFLOW_ID,event:'workflow_dispatch',actor:'martinirrgeher-cloud',jobs:[{name:job,steps:signSteps}],
    skippedJobs:['n4-pilot-preparation','n4-production-apply','n4-signing-pilot','production-only-worker']};
  const signer=signingStep=>({identity:{workflowPath:N46_WORKFLOW,controllerSha:sourceSha},rule,signingJob:job,signingJobKey:job,signingStep,approvalStep:'Reserve protected release signing'});
  return {format:'ulc-n44f-signing-intent-v1',legacyAnchorSha256:hash(legacy),candidate,uploadPolicy,legacySigner:signer('Attest approved legacy anchor'),buildSigner:signer('Attest approved public build'),maxBuildAgeMs:3600000};
}
export function inspectN46CandidatePackage(raw){
  const p=canonical(raw,60*1024*1024);
  stop(fields(p,['format','intent','legacyTrust','legacyAnchor','workerArtifact','productionConfig','bundleDigest'])&&p.format==='ulc-n46-candidate-v1'&&hex(p.bundleDigest,64),'CANDIDATE');
  const legacyAnchorBytes=unb64(p.legacyAnchor,65536),artifact=unb64(p.workerArtifact,32*1024*1024),a=parseReleasePredecessor(legacyAnchorBytes),i=p.intent;
  stop(hash(legacyAnchorBytes)===i.legacyAnchorSha256&&hash(artifact)===i.candidate.workerArtifactSha256&&
    p.legacyTrust.sourceSha===predecessorIdentity(a).sourceSha&&p.legacyTrust.activeWorkerVersion===predecessorIdentity(a).activeWorkerVersion&&
    p.legacyTrust.deploymentId===predecessorIdentity(a).deploymentId&&p.legacyTrust.runId===predecessorIdentity(a).runId&&p.legacyTrust.workflowId===predecessorIdentity(a).workflowId&&
    (a.kind===GENERIC_PREDECESSOR_KIND?p.legacyTrust.receiptSha256===a.prior.receiptSha256:p.legacyTrust.receiptSha256===undefined)&&
    same(i.candidate.schema.contract,a.schema)&&i.candidate.targetSha256===a.targetSha256&&i.candidate.runtimeConfigSha256===a.runtimeConfigSha256,'CANDIDATE_BINDING');
  stop(same(i,signerIntent(i.candidate.sourceSha,legacyAnchorBytes,i.candidate,i.uploadPolicy)),'CANDIDATE_INTENT');
  admitProductionPublicUpload({artifact,policy:i.uploadPolicy,productionConfig:p.productionConfig});
  stop(n46JsDigest(artifact,i.uploadPolicy)===p.bundleDigest,'BUNDLE_DIGEST');
  return {package:p,legacyAnchorBytes,artifact,productionConfig:p.productionConfig,intent:i,intentSha256:hash(bytes(i))};
}
export function n46JsDigest(artifact,policy){
  const parts=inspectPublicUpload(artifact,{sourceSha:policy.sourceSha,treeSha:policy.treeSha,targetSha256:policy.targetSha256,metadataSha256:policy.metadataSha256},policy.workerArtifactSha256).parts;
  const rows=parts.filter(p=>p.name!=='metadata'&&/\.(?:m?js)$/.test(p.name)).map(p=>({path:p.name,hash:hash(p.bytes)})).sort((a,b)=>a.path.localeCompare(b.path,'en'));
  stop(rows.length>0,'JS_MODULES');return hash(bytes(rows));
}
/** Capture actual Wrangler bytes, never accept compiler output as its own
 * independent binding policy. The candidate is only an unsigned proposal. */
export async function captureN46CandidateArtifact(raw,productionConfig,sourceSha,treeSha){
  const boundary=raw.subarray(0,raw.indexOf('\r\n')).toString('ascii').slice(2);
  stop(/^[A-Za-z0-9_-]{1,70}$/.test(boundary),'BOUNDARY');
  const f=await new Request('https://offline.invalid/',{method:'POST',headers:{'content-type':'multipart/form-data; boundary='+boundary},body:raw}).formData(),m=f.get('metadata');
  stop(m!==null,'METADATA');const metadata=typeof m==='string'?Buffer.from(m):Buffer.from(await m.arrayBuffer());
  const identity={sourceSha,treeSha,targetSha256:hash(bytes(productionConfig)),metadataSha256:hash(metadata)};
  const artifact=capturePublicUpload(raw,identity);
  const app=resolve('apps/ulc-linz'),deps=expectedOfflinePackageDependencies(JSON.parse(readFileSync(join(app,'package.json'),'utf8')),(name,version)=>readOfflineWranglerDependency(app,name,version));
  const policy={...identity,workerArtifactSha256:hash(artifact),applicationHyperdriveId:productionConfig.hyperdrive.find(x=>x.binding==='HYPERDRIVE')?.id,
    securityLogHyperdriveId:productionConfig.hyperdrive.find(x=>x.binding==='SECURITY_LOG_HYPERDRIVE')?.id,packageDependencies:deps};
  admitProductionPublicUpload({artifact,policy,productionConfig});return {artifact,policy,bundleDigest:n46JsDigest(artifact,policy)};
}
export async function retainN46Candidate({artifact,policy,bundleDigest,productionConfig,baseline}){
  const m=mode();stop(m.mode==='prepare','PREPARE_MODE');await history();
  const old=await get('/actions/runs/'+baseline.runId);
  const legacyTrust={deploymentId:baseline.deploymentReceiptId,runId:baseline.runId,workflowId:old.workflow_id,sourceSha:baseline.sourceSha,activeWorkerVersion:baseline.productionVersion,...(baseline.genericReceiptSha256?{receiptSha256:baseline.genericReceiptSha256}:{})};
  const observe=legacyTrust.receiptSha256?(await import('./ulc-linz-release-n46-successor.mjs')).observeGenericPredecessor:observeLegacyTransition;
  const live=await withN46Observation(legacyTrust,observe),a=parseReleasePredecessor(live.subjectBytes);
  const candidate={sourceSha:m.sourceSha,treeSha:policy.treeSha,workerArtifactSha256:policy.workerArtifactSha256,
    runtimeConfigSha256:a.runtimeConfigSha256,targetSha256:a.targetSha256,schema:{replayManifestSha256:loadSchemaReplay().manifestSha256,contract:a.schema}};
  const intent=signerIntent(m.sourceSha,live.subjectBytes,candidate,policy);
  const raw=bytes({format:'ulc-n46-candidate-v1',intent,legacyTrust,legacyAnchor:live.subjectBytes.toString('base64'),workerArtifact:artifact.toString('base64'),productionConfig,bundleDigest});
  const parsed=inspectN46CandidatePackage(raw),runId=Number(env('GITHUB_RUN_ID')),proof=await runProof(runId,'prepare',['Validate N4 preparation'],false);
  const packageSha256=hash(raw);
  writeProtectedReservationArtifact({raw,binding:binding(runId,proof.jobId,packageSha256),kind:'candidate'});
  await checkHead();
  summary('N4.6 candidate only (NO SIGNATURE / NO PROVIDER WRITE). Next confirmation:\n\n`ULC-N4-RELEASE-SIGN:'+m.sourceSha+':'+parsed.intentSha256+':'+runId+':'+packageSha256+'`');
  return {packageSha256,intentSha256:parsed.intentSha256};
}
async function candidateForSigner(){
  const m=mode();stop(m.mode==='sign','SIGN_MODE');await history();
  const p=await runProof(m.preparationRunId,'prepare',N46_PREP_STEPS);
  const raw=await downloadProtectedReservationArtifact({binding:binding(p.runId,p.jobId,m.packageSha256),kind:'candidate'}),c=inspectN46CandidatePackage(raw);
  stop(c.intentSha256===m.intentSha256&&c.intent.candidate.sourceSha===m.sourceSha,'OWNER_INTENT_PIN');return {raw,c};
}
function activateSignerEnvironment(c){
  process.env.ULC_N4_SIGNING_INTENT=JSON.stringify(c.intent);process.env.ULC_N4_SIGNING_INTENT_SHA256=c.intentSha256;
  process.env.ULC_N4_SIGNING_KIND='legacy';process.env.ULC_N4_SIGNING_CONFIRMATION='PREPARE-ULC-N4-SIGNING-INPUTS-ONLY';
}
function setFinalPins(p){
  for(const [k,v] of Object.entries({ULC_N4_FINAL_LEGACY_ANCHOR_SHA256:p.legacyAnchorSha256,ULC_N4_FINAL_RESERVATION_SHA256:p.reservationSha256,
    ULC_N4_FINAL_SIGNER_RUN_ID:p.signerRunId,ULC_N4_FINAL_SIGNER_JOB_ID:p.signerJobId,ULC_N4_FINAL_SIGN_START_SHA256:p.signStartSha256||''}))process.env[k]=String(v);
}
export async function reserveN46Signer(){
  const {raw,c}=await candidateForSigner();mkdirSync(work(),{mode:0o700});pinFile('candidate.json',raw);
  activateSignerEnvironment(c);
  const r=await withN46Observation(c.package.legacyTrust,observationInputs=>reserveProtectedFinalSigning({legacyObservation:{subjectBytes:c.legacyAnchorBytes},artifact:c.artifact,productionConfig:c.productionConfig,observationInputs}));
  stop(r.retentionReadbackVerified===false&&!r.allowsRelease,'RESERVE_RESULT');
  pinFile('reservation-pins.json',bytes(r));output({reservation_sha256:r.reservationSha256});
}
export async function confirmN46Signer(){
  const m=mode();stop(m.mode==='sign','SIGN_MODE');
  const c=inspectN46CandidatePackage(readFile('candidate.json',60*1024*1024)),r=canonical(readFile('reservation-pins.json',16384),16384);
  stop(c.intentSha256===m.intentSha256,'INTENT');setFinalPins(r);
  const verified=await confirmProtectedFinalSigningRetention({inputs:c});
  stop(verified.retentionReadbackVerified===true&&!verified.allowsRelease,'RETENTION');
  pinFile('legacy.json',c.legacyAnchorBytes);pinFile('worker.bin',c.artifact);
  pinFile('legacy-predicate.json',bytes(verified.legacy.predicate));
  appendFileSync(env('GITHUB_OUTPUT'),'predecessor_predicate='+verified.legacy.predicateType+'\n');pinFile('build-predicate.json',bytes(verified.build.predicate));
  pinFile('sign-start.json',bytes({...r,signStartSha256:verified.signStartSha256}));
}
function readBundle(path){
  const p=realpathSync(path),root=temp();stop(p.startsWith(root+'/'),'BUNDLE_PATH');const s=lstatSync(path);stop(s.isFile()&&!s.isSymbolicLink()&&s.size>0&&s.size<=4*1024*1024,'BUNDLE');return readFileSync(p);
}
export function inspectN46SignedPackage(raw){
  const p=canonical(raw,60*1024*1024);stop(fields(p,['format','candidate','pins','legacyBundle','buildBundle'])&&p.format==='ulc-n46-signed-v1','SIGNED_PACKAGE');
  const c=inspectN46CandidatePackage(bytes(p.candidate)),r=p.pins;
  stop(hex(r.reservationSha256,64)&&hex(r.signStartSha256,64)&&r.legacyAnchorSha256===c.intent.legacyAnchorSha256&&
    Number.isSafeInteger(r.signerRunId)&&r.signerRunId>0&&Number.isSafeInteger(r.signerJobId)&&r.signerJobId>0,'SIGNER_PINS');
  return {...c,pins:r,legacyBundleBytes:unb64(p.legacyBundle,4*1024*1024),buildBundleBytes:unb64(p.buildBundle,4*1024*1024)};
}
export async function sealN46Signed(){
  const m=mode();stop(m.mode==='sign','SIGN_MODE');
  const candidate=canonical(readFile('candidate.json',60*1024*1024),60*1024*1024),pins=canonical(readFile('sign-start.json',16384),16384);
  const raw=bytes({format:'ulc-n46-signed-v1',candidate,pins,legacyBundle:readBundle(env('N46_LEGACY_BUNDLE')).toString('base64'),buildBundle:readBundle(env('N46_BUILD_BUNDLE')).toString('base64')});
  inspectN46SignedPackage(raw);const pin=hash(raw);
  writeProtectedReservationArtifact({raw,binding:binding(pins.signerRunId,pins.signerJobId,pin),kind:'signed'});
  summary('N4.6 signed inputs (not a release). After successful run, explicit Production GO:\n\n`ULC-N4-RELEASE-APPLY:'+m.sourceSha+':'+pins.signerRunId+':'+pin+'`');
}
export async function loadN46SignedForApply(){
  const m=mode();stop(m.mode==='apply','APPLY_MODE');await history();
  const proof=await runProof(m.signerRunId,'sign',signSteps);
  const raw=await downloadProtectedReservationArtifact({binding:binding(proof.runId,proof.jobId,m.packageSha256),kind:'signed'});
  const c=inspectN46SignedPackage(raw);
  stop(c.intentSha256===proof.intentSha256&&c.pins.signerRunId===proof.runId&&c.pins.signerJobId===proof.jobId&&
    c.intent.candidate.sourceSha===m.sourceSha&&hash(bytes(c.package))===proof.packageSha256,'SIGNED_PACKAGE_BINDING');
  setFinalPins(c.pins);
  return c;
}
export async function verifyN46PostActivation(c,newVersion){
  stop(uuid(newVersion),'VERSION');return withN46Observation(c.package.legacyTrust,async o=>{
    const a=parseReleasePredecessor(c.legacyAnchorBytes),live=await observeReleaseBootstrap({...o,anchor:{...o.anchor,sourceSha:c.intent.candidate.sourceSha,activeWorkerVersion:newVersion}});
    stop(live.provider.providerReadPerformed===true&&live.database.databaseReadPerformed===true&&live.provider.productionBuildSha===c.intent.candidate.sourceSha&&live.provider.productionVersion===newVersion&&
      live.provider.targetSha256===a.targetSha256&&live.provider.runtimeConfigSha256===a.runtimeConfigSha256&&live.database.databaseTargetSha256===a.databaseTargetSha256&&
      same(live.database.schema,a.schema)&&live.database.effectiveAclSha256===a.effectiveAclSha256,'ACTIVATION_LIVE_DRIFT');return live;
  });
}
export async function runN46Signer(command){
  switch(command){case 'reserve':return reserveN46Signer();case 'confirm':return confirmN46Signer();case 'seal':return sealN46Signed();default:stop(false,'COMMAND');}
}

export function inspectN46ProviderModules(response,versionId,c){
  const v=response?.result,policy=c.intent.uploadPolicy;
  const parts=inspectPublicUpload(c.artifact,{sourceSha:policy.sourceSha,treeSha:policy.treeSha,targetSha256:policy.targetSha256,metadataSha256:policy.metadataSha256},policy.workerArtifactSha256).parts.filter(p=>p.name!=='metadata');
  stop(response?.success===true&&v?.id===versionId&&uuid(versionId)&&v.main_module==='canonical-protected.js'&&Array.isArray(v.modules)&&v.modules.length===parts.length,'PROVIDER_MODULES');
  const seen=new Set();
  for(const x of v.modules){
    const p=parts.find(p=>p.name===x?.name);
    stop(p&&!seen.has(x.name)&&(x.content_type===p.type||p.name.endsWith('.map')&&['application/source-map','application/json'].includes(p.type)&&['application/source-map','application/json'].includes(x.content_type))&&
      unb64(x.content_base64,32*1024*1024).equals(p.bytes),'PROVIDER_MODULE_BYTES');seen.add(x.name);
  }
  return true;
}
export async function uploadN46ExactMultipart(request){
  const m=mode();stop(m.mode==='apply'&&Buffer.isBuffer(request.body)&&request.body.length>0&&typeof request.contentType==='string'&&request.contentType.startsWith('multipart/form-data; boundary='),'UPLOAD_MODE');
  const account=env('CLOUDFLARE_ACCOUNT_ID'),token=env('CLOUDFLARE_API_WRITE_TOKEN');
  stop(/^[a-f0-9]{32}$/.test(account)&&token.length>=20&&token.length<=4096,'PROVIDER_INPUT');
  try{
    const r=await fetch('https://api.cloudflare.com/client/v4/accounts/'+account+'/workers/scripts/appbasis-ulc-linz-production/versions',{
      method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':request.contentType},redirect:'error',signal:AbortSignal.timeout(120000),body:request.body});
    stop(r.ok&&r.body,'UPLOAD_HTTP');
    const reader=r.body.getReader(),chunks=[];let total=0;
    try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;stop(total<=1024*1024,'UPLOAD_RESPONSE_SIZE');chunks.push(Buffer.from(value));}
      const x=JSON.parse(Buffer.concat(chunks));stop(x.success===true&&uuid(x.result?.id),'UPLOAD_RESPONSE');return x.result.id;
    }finally{await reader.cancel().catch(()=>{});}
  }catch{stop(false,'UPLOAD_UNKNOWN_DO_NOT_RETRY');}
  finally{request.body.fill(0);}
}
export async function stageN46Receipt(c,predecessor,newVersion,sourceRuntime){
  const {canonicalN46Receipt}=await import('./ulc-linz-release-final-controller.mjs');
  await verifyN46PostActivation(c,newVersion);
  const r=canonicalN46Receipt({candidate:c.intent.candidate,predecessor,activeWorkerVersion:newVersion,runId:Number(env('GITHUB_RUN_ID')),recordedAt:new Date().toISOString()});
  mkdirSync(work(),{mode:0o700});pinFile('receipt.json',r.receiptBytes);pinFile('receipt-predicate.json',bytes(r.predicate));pinFile('predecessor.json',bytes(predecessor));pinFile('source-runtime.json',bytes(sourceRuntime));
  return r;
}
export async function sealN46Receipt(){
  const m=mode();stop(m.mode==='apply','APPLY_MODE');
  const c=await loadN46SignedForApply(),receiptBytes=readFile('receipt.json',65536),predecessor=canonical(readFile('predecessor.json',65536),65536),receiptBundleBytes=readBundle(env('N46_RECEIPT_BUNDLE'));
  const {verifyStandaloneReleaseReceipt}=await import('./ulc-linz-release-attested-inputs.mjs');
  const predicate=canonical(readFile('receipt-predicate.json',65536),65536);
  verifyStandaloneReleaseReceipt({receiptBytes,receiptBundleBytes,trust:{workflowPath:N46_WORKFLOW,controllerSha:m.sourceSha},expectedPredicate:predicate});
  const raw=bytes({format:'ulc-n46-final-receipt-package-v2',receipt:receiptBytes.toString('base64'),receiptBundle:receiptBundleBytes.toString('base64'),
    predecessor,workerArtifact:c.artifact.toString('base64'),buildBundle:c.buildBundleBytes.toString('base64'),uploadPolicy:c.intent.uploadPolicy,productionConfig:c.productionConfig,sourceRuntime:canonical(readFile('source-runtime.json',65536),65536),priorAnchor:c.legacyAnchorBytes.toString('base64'),priorAnchorBundle:c.legacyBundleBytes.toString('base64')});
  const pin=hash(raw),runId=Number(env('GITHUB_RUN_ID')),proof=await runProof(runId,'apply',['Attest N4 release receipt'],false);
  writeProtectedReservationArtifact({raw,binding:binding(runId,proof.jobId,pin),kind:'receipt'});
  pinFile('receipt-package-pin.json',bytes({pin,jobId:proof.jobId}));
}
export async function readN46RetainedReceipt(){
  const m=mode(),runId=Number(env('GITHUB_RUN_ID'));stop(m.mode==='apply','APPLY_MODE');
  const p=canonical(readFile('receipt-package-pin.json',4096),4096);
  const raw=await downloadProtectedReservationArtifact({binding:binding(runId,p.jobId,p.pin),kind:'receipt'}),r=canonical(raw,60*1024*1024);
  stop(fields(r,['format','receipt','receiptBundle','predecessor','workerArtifact','buildBundle','uploadPolicy','productionConfig','sourceRuntime','priorAnchor','priorAnchorBundle'])&&r.format==='ulc-n46-final-receipt-package-v2','FINAL_PACKAGE');
  const c=await loadN46SignedForApply(),receiptBytes=unb64(r.receipt,65536),receiptBundleBytes=unb64(r.receiptBundle,4*1024*1024);
  stop(receiptBytes.equals(readFile('receipt.json',65536))&&same(r.predecessor,canonical(readFile('predecessor.json',65536),65536))&&
    unb64(r.workerArtifact,32*1024*1024).equals(c.artifact)&&unb64(r.buildBundle,4*1024*1024).equals(c.buildBundleBytes)&&same(r.uploadPolicy,c.intent.uploadPolicy)&&same(r.productionConfig,c.productionConfig)&&same(r.sourceRuntime,canonical(readFile('source-runtime.json',65536),65536))&&unb64(r.priorAnchor,65536).equals(c.legacyAnchorBytes)&&unb64(r.priorAnchorBundle,4*1024*1024).equals(c.legacyBundleBytes),'FINAL_PACKAGE_DRIFT');
  return {c,receiptBytes,receiptBundleBytes,predecessor:r.predecessor,receiptPackageSha256:p.pin,rawPackage:raw,receiptJobId:p.jobId};
}
export function cleanupN46Runtime(){
  for(const name of ['ulc-n46-runtime','ulc-n4-private-retention','ulc-n4-private-candidate','ulc-n4-private-signed','ulc-n4-private-receipt'])rmSync(join(temp(),name),{recursive:true,force:true});
}
