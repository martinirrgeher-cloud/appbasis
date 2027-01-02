import {test} from 'node:test';
import assert from 'node:assert/strict';
import {AP26_BASE,AP26_HEAD,AP26_HISTORY,AP26_CHECKPOINT_PATHS,AP26_CHECKPOINT_STEP,AP26_CHECKPOINT_MARKER,assertAP26History,assertAP26HistoricalIdentity,isAP26CheckpointDelta,splitAP26PendingChain,reviewInventoryDigest,makeAP26CheckpointProof,readAP26CheckpointProof} from './ulc-linz-production-only-ap26-maintenance.mjs';
const chain=AP26_HISTORY.map(x=>({previousSha:x.previousSha,mergedSha:x.mergedSha}));
const head='f'.repeat(40),tree='a'.repeat(40),checkpoint='e'.repeat(40);
const delta=AP26_CHECKPOINT_PATHS.map(path=>({path,status:'M'}));
const segments=AP26_HISTORY.map((x,i)=>({...x,reviewDigest:'b'.repeat(64),mainCiRun:i+1,prRunIds:[100+i,200+i,300+i,...(x.pr===1112?[400+i]:[])]}));
test('AP26 exact history and source-only checkpoint cannot replace actual live baseline',()=>{
 assert.equal(assertAP26History(chain),true);
 assert.equal(isAP26CheckpointDelta(AP26_HEAD,delta),true);
 assert.equal(isAP26CheckpointDelta(AP26_HEAD,[...delta,{path:'apps/ulc-linz/worker/index.ts',status:'M'}]),false);
 assert.equal(isAP26CheckpointDelta(AP26_BASE,delta),false);
 assert.throws(()=>assertAP26History(chain.slice(1)));
 assert.throws(()=>assertAP26History([...chain.slice(0,-1),chain[0]]));
 const active=[{previousSha:AP26_HEAD,mergedSha:checkpoint},{previousSha:checkpoint,mergedSha:head}];
 assert.deepEqual(splitAP26PendingChain(AP26_BASE,[...chain,...active]).pending,active);
 assert.throws(()=>splitAP26PendingChain(AP26_BASE,chain));
 assert.throws(()=>splitAP26PendingChain(AP26_BASE,[...chain.slice(1),...active]));
 assert.deepEqual(splitAP26PendingChain(checkpoint,active),{history:[],pending:active});
 const first=AP26_HISTORY[0],pr={number:first.pr,head:{sha:first.reviewHead},merge_commit_sha:first.mergedSha};
 assert.equal(assertAP26HistoricalIdentity(chain[0],pr,[{path:'tooling/source.mjs',status:'M'}]),first);
 assert.throws(()=>assertAP26HistoricalIdentity(chain[0],pr,[{path:'apps/ulc-linz/worker/x.ts',status:'M'}]));
 assert.throws(()=>assertAP26HistoricalIdentity(chain[0],{...pr,number:9},[{path:'tooling/source.mjs',status:'M'}]));
});
test('checkpoint CI proof exact head/tree/run and complete historical evidence, no release authorization',()=>{
 const proof=makeAP26CheckpointProof({candidateSha:head,treeSha:tree,runId:12,segments});
 assert.equal(proof.allowsRelease,false);
 const run={id:12,head_sha:head,event:'pull_request',path:'.github/workflows/ci.yml',status:'completed',conclusion:'success',run_attempt:1};
 const job={run_id:12,head_sha:head,name:'Quality gate',conclusion:'success',run_attempt:1,steps:[{name:AP26_CHECKPOINT_STEP,status:'completed',conclusion:'success'}]};
 const log=AP26_CHECKPOINT_MARKER+JSON.stringify(proof);
 assert.deepEqual(readAP26CheckpointProof({head,tree,run,job,log}),proof);
 for(const mutation of [{head:checkpoint},{tree:checkpoint},{log:log+'\n'+log},{job:{...job,steps:[]}},{run:{...run,run_attempt:2}},{log:log.replace('"allowsRelease":false','"allowsRelease":true')}])
  assert.throws(()=>readAP26CheckpointProof({head,tree,run,job,log,...mutation}));
 assert.throws(()=>makeAP26CheckpointProof({candidateSha:head,treeSha:tree,runId:12,segments:segments.slice(1)}));
 assert.throws(()=>makeAP26CheckpointProof({candidateSha:head,treeSha:tree,runId:12,segments:[{...segments[0],injected:true},...segments.slice(1)]}));
 const rows=[{id:1,user:{login:'bot'},body:'clean'}];
 assert.notEqual(reviewInventoryDigest([],[],rows),reviewInventoryDigest([],[],[{...rows[0],body:'changed'}]));
 assert.throws(()=>reviewInventoryDigest([],[],[...rows,...rows]));
});
