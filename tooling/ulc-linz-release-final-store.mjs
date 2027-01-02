/** Create-only GitHub ledger transport for the future protected controller.
 * Not provisioned or called by any workflow. Requires an independently
 * configured immutable tag namespace; creation is not exclusive to this job.
 * Conflicts stop, updates/deletions forbidden, and no tag-triggered release.
 * This module cannot assert those repository rules are in force.
 */
import {verifyProtectedLedgerRules} from './ulc-linz-release-ledger-config.mjs';
import {createHash} from 'node:crypto';
const digest=b=>createHash('sha256').update(b).digest('hex');
const digestOK=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x)&&x!=='0'.repeat(64);
const API='https://api.github.com/repos/martinirrgeher-cloud/appbasis';
const stop=(ok,code)=>{if(!ok)throw Error('ULC final ledger STOP: '+code);};
const keyOK=x=>typeof x==='string'&&/^ulc-n4-[a-f0-9]{64}-(reservation|sign-start|readback|upload-start|activation-start|cutover|receipt-package)$/.test(x);
const sha=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x)&&x!=='0'.repeat(40);
const MAX=128*1024;
export function protectedFinalStore(){
  const token=process.env.GH_TOKEN,controller=process.env.GITHUB_WORKFLOW_SHA;
  const job=process.env.GITHUB_JOB,confirmation=process.env.ULC_N4_FINAL_LEDGER_CONFIRMATION;
  const reservationOnly=job==='n4-release-signing'&&confirmation==='PROTECTED-ULC-N4-RESERVE-ONLY';
  const production=(job==='production-only-worker'||job==='n4-production-apply'&&process.env.ULC_N4_FINAL_RETENTION_MODE==='N46-ENCRYPTED-ARTIFACT')&&confirmation==='PROTECTED-ULC-N4-LEDGER-ONLY';
  const allowedKey=key=>keyOK(key)&&(!reservationOnly||key.endsWith('-reservation')||key.endsWith('-sign-start'));
  stop(typeof token==='string'&&token.length>0&&token.length<=4096&&sha(controller)&&process.env.GITHUB_REPOSITORY==='martinirrgeher-cloud/appbasis'&&
    process.env.GITHUB_REF==='refs/heads/main'&&process.env.GITHUB_EVENT_NAME==='workflow_dispatch'&&process.env.GITHUB_RUN_ATTEMPT==='1'&&
    process.env.GITHUB_SHA===controller&&process.env.GITHUB_ACTOR==='martinirrgeher-cloud'&&process.env.GITHUB_TRIGGERING_ACTOR==='martinirrgeher-cloud'&&
    process.env.GITHUB_WORKFLOW_REF==='martinirrgeher-cloud/appbasis/.github/workflows/ulc-linz-production-only-release.yml@refs/heads/main'&&
    (reservationOnly||production),'CONTEXT');
  const request=async(method,path,body)=>{
    let response;
    const abort=AbortSignal.timeout(15000);
    try{response=await fetch(API+path,{method,redirect:'error',signal:abort,headers:{Authorization:'Bearer '+token,
      Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','Content-Type':'application/json'},
      ...(body===undefined?{}:{body:JSON.stringify(body)})});}catch{stop(false,'TRANSPORT_UNKNOWN');}
    if(method==='POST'&&response.status===422){await response.body?.cancel();return null;}
    stop(response.status===(method==='POST'?201:200)&&response.body,'HTTP');
    const reader=response.body.getReader(),chunks=[];let total=0;
    try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;stop(total<=MAX*3,'RESPONSE_SIZE');chunks.push(Buffer.from(value));}
      return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));}
    catch{stop(false,'RESPONSE_UNKNOWN');}finally{await reader.cancel().catch(()=>{});}
  };
  return Object.freeze({
    async createOnly(key,raw){
      stop(allowedKey(key)&&Buffer.isBuffer(raw)&&raw.length>0&&raw.length<=MAX,'INPUT');
      // Never publish raw protected evidence, even in an unreferenced tag object.
      const message=digest(raw);
      await verifyProtectedLedgerRules();
      // Creating an unreferenced tag object grants nothing. The unique ref
      // creation is the atomic operation. Never patch/delete, never retry.
      const tag=await request('POST','/git/tags',{tag:key,message,object:controller,type:'commit'});
      if(tag===null)return false;
      stop(sha(tag.sha)&&tag.tag===key&&tag.message===message&&tag.object?.sha===controller&&tag.object.type==='commit','TAG_RESPONSE');
      const ref=await request('POST','/git/refs',{ref:'refs/tags/'+key,sha:tag.sha});
      if(ref===null)return false;
      stop(ref.ref==='refs/tags/'+key&&ref.object?.type==='tag'&&ref.object.sha===tag.sha,'REF_RESPONSE');
      return true;
    },
    async readDigest(key){
      stop(allowedKey(key),'KEY');
      await verifyProtectedLedgerRules();
      const ref=await request('GET','/git/ref/tags/'+key);
      stop(ref.ref==='refs/tags/'+key&&ref.object?.type==='tag'&&sha(ref.object.sha),'REF_READBACK');
      const tag=await request('GET','/git/tags/'+ref.object.sha);
      stop(tag.sha===ref.object.sha&&tag.tag===key&&tag.object?.type==='commit'&&tag.object.sha===controller&&
        digestOK(tag.message),'TAG_READBACK');
      return tag.message;
    }
  });
}
