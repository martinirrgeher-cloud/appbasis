/** N4.6 protected evidence retention; no signing or provider access.
 * Public Actions artifacts contain ciphertext only. The independently pinned
 * ledger digest and exact signer identity are mandatory on every open.
 */
import {createCipheriv,createDecipheriv,createHash,hkdfSync,randomBytes,timingSafeEqual} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {lstatSync,readFileSync,writeFileSync,mkdirSync,realpathSync,mkdtempSync,rmSync} from 'node:fs';
import {join,isAbsolute} from 'node:path';
import {spawnSync} from 'node:child_process';

const MAGIC=Buffer.from('ULC-N46-SEALED-1\0','ascii');
const MAX=128*1024,MAX_PACKAGE=60*1024*1024;
const KINDS={reservation:{max:MAX,file:'reservation.n46.sealed'},candidate:{max:MAX_PACKAGE,file:'candidate.n46.sealed'},signed:{max:MAX_PACKAGE,file:'signed.n46.sealed'},receipt:{max:MAX_PACKAGE,file:'receipt.n46.sealed'}};
const kindSpec=k=>{stop(Object.hasOwn(KINDS,k),'KIND');return KINDS[k];};
const SALT=32,NONCE=12,TAG=16;
const hex=(v,n)=>typeof v==='string'&&v.length===n&&/^[a-f0-9]+$/.test(v)&&v!=='0'.repeat(n);
const id=v=>Number.isSafeInteger(v)&&v>0;
const hash=b=>createHash('sha256').update(b).digest('hex');
const stop=(ok,code)=>{if(!ok)throw Error('ULC N4 private retention STOP: '+code);};
function context(c,kind='reservation'){
  kindSpec(kind);
  stop(c&&isDeepStrictEqual(Object.keys(c).sort(),['anchorSha256','jobId','recordSha256','repositoryId','runId','sourceSha'].sort())&&
    c.repositoryId===1331284462&&hex(c.sourceSha,40)&&id(c.runId)&&id(c.jobId)&&hex(c.anchorSha256,64)&&hex(c.recordSha256,64),'CONTEXT');
  return Buffer.from(JSON.stringify({format:'ulc-n46-private-'+kind+'-v1',repositoryId:c.repositoryId,
    sourceSha:c.sourceSha,runId:c.runId,jobId:c.jobId,anchorSha256:c.anchorSha256,recordSha256:c.recordSha256}));
}
function derive(keyHex,salt,aad){
  stop(hex(keyHex,64),'KEY');
  const root=Buffer.from(keyHex,'hex');
  try{return Buffer.from(hkdfSync('sha256',root,salt,aad,32));}finally{root.fill(0);}
}
function checkRecord(raw,c,kind){
  stop(Buffer.isBuffer(raw)&&raw.length>0&&raw.length<=kindSpec(kind).max&&timingSafeEqual(Buffer.from(hash(raw),'hex'),Buffer.from(c.recordSha256,'hex')),'RECORD_PIN');
}
export function sealPrivateReservation({raw,keyHex,binding,kind='reservation'}){
  const aad=context(binding,kind);checkRecord(raw,binding,kind);
  const salt=randomBytes(SALT),nonce=randomBytes(NONCE),key=derive(keyHex,salt,aad);
  try{
    const cipher=createCipheriv('aes-256-gcm',key,nonce,{authTagLength:TAG});
    cipher.setAAD(aad,{plaintextLength:raw.length});
    return Buffer.concat([MAGIC,salt,nonce,cipher.update(raw),cipher.final(),cipher.getAuthTag()]);
  }finally{key.fill(0);}
}
export function openPrivateReservation({sealed,keyHex,binding,kind='reservation'}){
  const aad=context(binding,kind),start=MAGIC.length+SALT+NONCE;
  stop(Buffer.isBuffer(sealed)&&sealed.length>start+TAG&&sealed.length<=start+TAG+kindSpec(kind).max&&sealed.subarray(0,MAGIC.length).equals(MAGIC),'ENVELOPE');
  const salt=sealed.subarray(MAGIC.length,MAGIC.length+SALT),nonce=sealed.subarray(MAGIC.length+SALT,start);
  const key=derive(keyHex,salt,aad);let provisional,raw;
  try{
    const decipher=createDecipheriv('aes-256-gcm',key,nonce,{authTagLength:TAG});
    decipher.setAAD(aad,{plaintextLength:sealed.length-start-TAG});decipher.setAuthTag(sealed.subarray(-TAG));
    // Do not release or parse any unauthenticated plaintext.
    provisional=decipher.update(sealed.subarray(start,-TAG));
    raw=Buffer.concat([provisional,decipher.final()]);checkRecord(raw,binding,kind);
    return raw;
  }catch{raw?.fill(0);stop(false,'AUTHENTICATION');}
  finally{provisional?.fill(0);key.fill(0);}
}
function protectedContext(){
  const e=process.env;
  stop(e.GITHUB_REPOSITORY==='martinirrgeher-cloud/appbasis'&&e.GITHUB_REF==='refs/heads/main'&&
    e.GITHUB_EVENT_NAME==='workflow_dispatch'&&e.GITHUB_RUN_ATTEMPT==='1'&&hex(e.GITHUB_SHA,40)&&e.GITHUB_WORKFLOW_SHA===e.GITHUB_SHA&&
    e.GITHUB_WORKFLOW_REF==='martinirrgeher-cloud/appbasis/.github/workflows/ulc-linz-production-only-release.yml@refs/heads/main'&&
    e.GITHUB_ACTOR==='martinirrgeher-cloud'&&e.GITHUB_TRIGGERING_ACTOR==='martinirrgeher-cloud'&&
    ['n4-release-signing','production-only-worker','n4-pilot-preparation','n4-production-apply'].includes(e.GITHUB_JOB)&&hex(e.ULC_N4_RETENTION_KEY,64)&&
    isAbsolute(e.RUNNER_TEMP??''),'PROTECTED_CONTEXT');
  const root=realpathSync(e.RUNNER_TEMP);
  stop(lstatSync(root).isDirectory(),'TEMP');
  return {e,root};
}
const artifactName=(kind,runId)=>'ulc-n4-private-'+kind+'-'+runId;
/** A single ciphertext file only, outside the checkout. Never write plaintext,
 * never overwrite, never place the encryption key in the artifact directory. */
export function writeProtectedReservationArtifact({raw,binding,kind='reservation'}){
  const {e,root}=protectedContext();
  const allowed={reservation:'n4-release-signing',candidate:'n4-pilot-preparation',signed:'n4-release-signing',receipt:'n4-production-apply'};
  stop(e.GITHUB_JOB===allowed[kind]&&String(binding.runId)===e.GITHUB_RUN_ID&&binding.sourceSha===e.GITHUB_SHA,'WRITER');
  const dir=join(root,kind==='reservation'?'ulc-n4-private-retention':'ulc-n4-private-'+kind);
  const sealed=sealPrivateReservation({raw,keyHex:e.ULC_N4_RETENTION_KEY,binding,kind});
  mkdirSync(dir,{mode:0o700});
  writeFileSync(join(dir,kindSpec(kind).file),sealed,{flag:'wx',mode:0o600});
  return {artifactName:artifactName(kind,binding.runId),recordSha256:binding.recordSha256,ciphertextSha256:hash(sealed),allowsRelease:false};
}
const API='https://api.github.com/repos/martinirrgeher-cloud/appbasis';
const archiveLimit=kind=>kindSpec(kind).max+512*1024;
export function inspectPrivateReservationArtifactInventory(inventory,binding,now,kind='reservation'){
  context(binding,kind);
  stop(Number.isSafeInteger(now)&&Array.isArray(inventory?.artifacts)&&inventory.total_count===inventory.artifacts.length&&
    inventory.artifacts.length<=100,'INVENTORY');
  const name=artifactName(kind,binding.runId),rows=inventory.artifacts.filter(a=>a?.name===name);
  stop(rows.length===1,'ARTIFACT_MISSING_OR_AMBIGUOUS');
  const a=rows[0],w=a.workflow_run;
  stop(id(a.id)&&a.url===API+'/actions/artifacts/'+a.id&&a.archive_download_url===a.url+'/zip'&&a.expired===false&&
    Number.isSafeInteger(a.size_in_bytes)&&a.size_in_bytes>0&&a.size_in_bytes<=archiveLimit(kind)&&
    typeof a.digest==='string'&&a.digest.startsWith('sha256:')&&hex(a.digest.slice(7),64)&&
    Number.isFinite(Date.parse(a.created_at))&&Date.parse(a.created_at)<=now&&Date.parse(a.created_at)===Date.parse(a.updated_at)&&
    Number.isFinite(Date.parse(a.expires_at))&&now<Date.parse(a.expires_at)&&w?.id===binding.runId&&
    w.repository_id===binding.repositoryId&&w.head_repository_id===binding.repositoryId&&w.head_branch==='main'&&w.head_sha===binding.sourceSha,'ARTIFACT_IDENTITY');
  return {id:a.id,name,archiveSha256:a.digest.slice(7),size:a.size_in_bytes,createdAt:a.created_at,expiresAt:a.expires_at};
}
async function boundedResponse(response,max){
  stop(response.status===200&&response.body,'HTTP');
  const reader=response.body.getReader(),chunks=[];let total=0;
  try{
    while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;stop(total<=max,'SIZE');chunks.push(Buffer.from(value));}
    return Buffer.concat(chunks);
  }finally{await reader.cancel().catch(()=>{});}
}
async function artifactInventory(token,binding,kind){
  const r=await fetch(API+'/actions/runs/'+binding.runId+'/artifacts?per_page=100&page=1',{
    headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},
    redirect:'error',signal:AbortSignal.timeout(15000)});
  let parsed;try{parsed=JSON.parse(await boundedResponse(r,512*1024));}catch{stop(false,'INVENTORY_HTTP');}
  return inspectPrivateReservationArtifactInventory(parsed,binding,Date.now(),kind);
}
function archiveMember(zip,root,kind){
  const {file,max}=kindSpec(kind);
  const dir=mkdtempSync(join(root,'ulc-n4-reservation-zip-')),path=join(dir,'artifact.zip');
  try{
    writeFileSync(path,zip,{flag:'wx',mode:0o600});
    const invoke=(args,maxBuffer)=>spawnSync('unzip',args,{cwd:dir,env:{PATH:'/usr/bin:/bin',LC_ALL:'C'},timeout:10000,maxBuffer,encoding:null});
    const list=invoke(['-Z1',path],4096);
    stop(!list.error&&list.status===0&&list.stdout.toString('utf8')===file+'\n','ARCHIVE_INVENTORY');
    const result=invoke(['-p',path,file],max+128);
    stop(!result.error&&result.status===0&&result.stdout.length>0&&result.stdout.length<=max+128,'ARCHIVE_MEMBER');
    return result.stdout;
  }finally{rmSync(dir,{recursive:true,force:true});}
}
/** Independently download the exact immutable archive, check its API-provided
 * SHA-256, then decrypt the sole ciphertext member using the ledger pin.
 * Never forward the GitHub bearer token to blob storage or extract a ZIP.
 * Missing, expired, additional, replaced or malformed artifacts stop.
 */
async function downloadReservation({binding,kind='reservation'}){
  const {e,root}=protectedContext(),token=e.GH_TOKEN;
  stop((binding.sourceSha===e.GITHUB_SHA||kind==='receipt'&&['n4-pilot-preparation','n4-release-signing','n4-production-apply'].includes(e.GITHUB_JOB))&&typeof token==='string'&&token.length>0&&token.length<=4096,'DOWNLOAD_CONTEXT');
  if(e.GITHUB_JOB==='n4-release-signing'&&kind==='reservation')stop(String(binding.runId)===e.GITHUB_RUN_ID,'SIGNER_RUN');
  const first=await artifactInventory(token,binding,kind);
  const redirect=await fetch(API+'/actions/artifacts/'+first.id+'/zip',{
    headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},
    redirect:'manual',signal:AbortSignal.timeout(15000)});
  stop(redirect.status===302,'ARCHIVE_REDIRECT');
  let url;try{url=new URL(redirect.headers.get('location'));}catch{stop(false,'ARCHIVE_URL');}
  await redirect.body?.cancel();
  stop(url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&
    /^[a-z0-9-]+\.blob\.core\.windows\.net$/.test(url.hostname),'ARCHIVE_HOST');
  const archive=await boundedResponse(await fetch(url,{redirect:'error',signal:AbortSignal.timeout(30000)}),archiveLimit(kind));
  stop(archive.length===first.size&&hash(archive)===first.archiveSha256,'ARCHIVE_PIN');
  const last=await artifactInventory(token,binding,kind);
  stop(isDeepStrictEqual(first,last),'ARTIFACT_DRIFT');
  const sealed=archiveMember(archive,root,kind);
  return openPrivateReservation({sealed,keyHex:e.ULC_N4_RETENTION_KEY,binding,kind});
}

export async function downloadProtectedReservationArtifact(args){
  try{return await downloadReservation(args);}
  catch{stop(false,'REMOTE_READBACK');}
}
