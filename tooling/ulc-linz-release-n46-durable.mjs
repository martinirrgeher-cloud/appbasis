/** Durable, create-only receipt archive under the existing immutable tag
 * ruleset. Public Git objects contain ciphertext and public commitments only.
 * Never writes a branch; never signs, activates or authorizes a release. */
import {createHash} from 'node:crypto';
import {sealPrivateReservation,openPrivateReservation} from './ulc-linz-release-private-retention.mjs';
import {protectedN46Mode} from './ulc-linz-release-n46-protocol.mjs';
import {verifyProtectedLedgerRules} from './ulc-linz-release-ledger-config.mjs';
const API='https://api.github.com/repos/martinirrgeher-cloud/appbasis',REPOSITORY_ID=1331284462;
const FILE='receipt.n46.sealed',MESSAGE='ULC N4 encrypted receipt archive (no source or release)';
const MAX=60*1024*1024+256,MAX_JSON=Math.ceil(MAX/3)*4+8*1024*1024;
const hash=x=>createHash('sha256').update(x).digest('hex');
const hex=(x,n=64)=>typeof x==='string'&&x.length===n&&/^[a-f0-9]+$/.test(x)&&x!=='0'.repeat(n);
const id=x=>Number.isSafeInteger(x)&&x>0;
const stop=(ok,code)=>{if(!ok)throw Error('ULC N4 durable archive STOP: '+code);};
function gitSha(type,bytes){return createHash('sha1').update(type+' '+bytes.length+'\0').update(bytes).digest('hex');}
const treeSha=blob=>gitSha('tree',Buffer.concat([Buffer.from('100644 '+FILE+'\0'),Buffer.from(blob,'hex')]));
function context(p){
  stop(p&&hex(p.sourceSha,40)&&id(p.runId)&&id(p.jobId)&&[p.anchorSha256,p.receiptSha256,p.receiptPackageSha256,p.cutoverSha256].every(x=>hex(x)),'CONTEXT');
  const name='ulc-n4-'+p.anchorSha256+'-receipt-archive';
  return {name,binding:{repositoryId:REPOSITORY_ID,sourceSha:p.sourceSha,runId:p.runId,jobId:p.jobId,anchorSha256:p.receiptPackageSha256,recordSha256:p.receiptPackageSha256}};
}
function protectedContext(p,write){
  const e=process.env,m=protectedN46Mode(e);
  stop(m&&hex(e.ULC_N4_RETENTION_KEY)&&typeof e.GH_TOKEN==='string'&&e.GH_TOKEN.length>0&&e.GH_TOKEN.length<=4096,'PROTECTED_CONTEXT');
  stop(write?m.mode==='apply'&&p.sourceSha===m.sourceSha&&String(p.runId)===e.GITHUB_RUN_ID&&e.ULC_N4_FINAL_RETENTION_MODE==='N46-ENCRYPTED-ARTIFACT'&&e.ULC_N4_FINAL_LEDGER_CONFIRMATION==='PROTECTED-ULC-N4-LEDGER-ONLY':p.sourceSha!==m.sourceSha,'MODE');
  return e;
}
function commitment(p,commit,tree,blob,sealed){
  return hash(JSON.stringify({format:'ulc-n46-durable-receipt-v1',repositoryId:REPOSITORY_ID,sourceSha:p.sourceSha,runId:p.runId,jobId:p.jobId,
    anchorSha256:p.anchorSha256,receiptSha256:p.receiptSha256,receiptPackageSha256:p.receiptPackageSha256,cutoverSha256:p.cutoverSha256,
    archiveCommitSha:commit,treeSha:tree,blobSha:blob,ciphertextSha256:hash(sealed)}));
}
function checkRef(ref,name){
  stop(ref?.ref==='refs/tags/'+name&&ref.object?.type==='tag'&&hex(ref.object.sha,40),'REF');return ref.object.sha;
}
function checkTag(tag,sha,name){
  stop(tag?.sha===sha&&tag.tag===name&&hex(tag.message)&&tag.object?.type==='commit'&&hex(tag.object.sha,40),'TAG');return tag.object.sha;
}
function checkCommit(commit,sha,source){
  stop(commit?.sha===sha&&commit.message===MESSAGE&&hex(commit.tree?.sha,40)&&Array.isArray(commit.parents)&&commit.parents.length===1&&commit.parents[0].sha===source,'COMMIT');return commit.tree.sha;
}
function checkTree(tree,sha){
  const entry=tree?.tree?.[0];
  stop(tree?.sha===sha&&tree.truncated===false&&Array.isArray(tree.tree)&&tree.tree.length===1&&entry.path===FILE&&entry.mode==='100644'&&entry.type==='blob'&&hex(entry.sha,40)&&sha===treeSha(entry.sha)&&id(entry.size)&&entry.size<=MAX,'TREE');return entry;
}
function checkBlob(blob,entry){
  stop(blob?.sha===entry.sha&&blob.encoding==='base64'&&blob.size===entry.size&&typeof blob.content==='string'&&blob.content.length<=MAX_JSON,'BLOB');
  const encoded=blob.content.replace(/\r?\n/g,''),sealed=Buffer.from(encoded,'base64');
  stop(sealed.length===entry.size&&sealed.toString('base64')===encoded&&gitSha('blob',sealed)===entry.sha,'BLOB_BYTES');return sealed;
}
async function request(e,method,path,body,max=256*1024){
  let r;
  try{r=await fetch(API+path,{method,redirect:'error',signal:AbortSignal.timeout(120000),headers:{Authorization:'Bearer '+e.GH_TOKEN,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});}
  catch{stop(false,'TRANSPORT_UNKNOWN');}
  if(r.status!==(method==='POST'?201:200)||!r.body){await r.body?.cancel().catch(()=>{});stop(false,'HTTP');}
  const reader=r.body.getReader(),chunks=[];let total=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;stop(total<=max,'RESPONSE_SIZE');chunks.push(Buffer.from(value));}
    return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));
  }catch{stop(false,'RESPONSE_UNKNOWN');}finally{await reader.cancel().catch(()=>{});}
}
async function read(e,p,expectedPin){
  const {name,binding}=context(p);
  stop(hex(expectedPin),'ARCHIVE_PIN');
  await verifyProtectedLedgerRules();
  const refPath='/git/ref/tags/'+name;
  const tagSha=checkRef(await request(e,'GET',refPath),name);
  const tag=await request(e,'GET','/git/tags/'+tagSha),commitSha=checkTag(tag,tagSha,name);
  const commit=await request(e,'GET','/git/commits/'+commitSha),tree=checkCommit(commit,commitSha,p.sourceSha);
  const entry=checkTree(await request(e,'GET','/git/trees/'+tree),tree);
  const sealed=checkBlob(await request(e,'GET','/git/blobs/'+entry.sha,undefined,MAX_JSON),entry);
  stop(tag.message===expectedPin&&tag.message===commitment(p,commitSha,tree,entry.sha,sealed),'COMMITMENT');
  const raw=openPrivateReservation({sealed,keyHex:e.ULC_N4_RETENTION_KEY,binding,kind:'receipt'});
  try{
    stop(checkRef(await request(e,'GET',refPath),name)===tagSha,'REF_DRIFT');
    await verifyProtectedLedgerRules();return raw;
  }catch(err){raw.fill(0);throw err;}
}
export async function readN46DurableReceipt(p){
  context(p);return read(protectedContext(p,false),p,p.receiptArchiveSha256);
}
export async function retainN46DurableReceipt({raw,expected:p}){
  const {name,binding}=context(p),e=protectedContext(p,true);
  await verifyProtectedLedgerRules();
  const sealed=sealPrivateReservation({raw,keyHex:e.ULC_N4_RETENTION_KEY,binding,kind:'receipt'});
  const blob=gitSha('blob',sealed),tree=treeSha(blob);
  stop((await request(e,'POST','/git/blobs',{content:sealed.toString('base64'),encoding:'base64'})).sha===blob,'BLOB_WRITE');
  stop((await request(e,'POST','/git/trees',{tree:[{path:FILE,mode:'100644',type:'blob',sha:blob}]})).sha===tree,'TREE_WRITE');
  const c=await request(e,'POST','/git/commits',{message:MESSAGE,tree,parents:[p.sourceSha]});
  stop(hex(c?.sha,40)&&checkCommit(c,c.sha,p.sourceSha)===tree,'COMMIT_WRITE');
  const pin=commitment(p,c.sha,tree,blob,sealed);
  const tag=await request(e,'POST','/git/tags',{tag:name,message:pin,object:c.sha,type:'commit'});
  stop(hex(tag?.sha,40)&&checkTag(tag,tag.sha,name)===c.sha&&tag.message===pin,'TAG_WRITE');
  // No update, deletion, retry or fallback on a conflict/unknown result.
  await verifyProtectedLedgerRules();
  stop(checkRef(await request(e,'POST','/git/refs',{ref:'refs/tags/'+name,sha:tag.sha}),name)===tag.sha,'REF_WRITE');
  const readback=await read(e,p,pin);
  try{stop(raw.equals(readback),'READBACK');}finally{readback.fill(0);}
  return {receiptArchiveSha256:pin,archiveVerified:true,allowsRelease:false};
}
