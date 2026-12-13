import test from "node:test";
import assert from "node:assert/strict";
import {verifyB18ReviewedSourceChain,B18_CHAIN,B18_LAST_SIGNED_SOURCE,
 B18_B16_MERGE,B18_B17_MERGE,B18_BRIDGE_PR} from
 "./ulc-linz-v2-source-chain.mjs";
const SHA="a".repeat(40),HEAD="b".repeat(40);
const signed={sourceSha:B18_LAST_SIGNED_SOURCE};
const compare={status:"ahead",total_commits:4,commits:[
  {sha:B18_B16_MERGE},{sha:B18_B17_MERGE},{sha:SHA},{sha:HEAD},
]};
const sourcePr=(i)=>({
 number:B18_CHAIN[i].number,merged:true,
 merge_commit_sha:compare.commits[i].sha,
 base:{ref:"main",sha:i===0?B18_LAST_SIGNED_SOURCE:compare.commits[i-1].sha},
 head:{sha:B18_CHAIN[i].head||"c".repeat(40),
    repo:{full_name:"martinirrgeher-cloud/appbasis",
      owner:{login:"martinirrgeher-cloud"}}},
 user:{login:"martinirrgeher-cloud"},
});
const segments=B18_CHAIN.map((x,i)=>({
 pr:sourcePr(i),
 changes:x.changed.map(f=>({...f})),
 verifiedPRGates:true,verifiedReview:true,verifiedMainCI:true,
}));
const finalChanges=[{status:"M",path:"apps/ulc-linz/worker/exercise-catalog-ui.ts"}];
const reviewedAppSafePath=path=>path==="apps/ulc-linz/worker/exercise-catalog-ui.ts";
const good={baseline:signed,mainSha:HEAD,compare,segments,finalChanges,reviewedAppSafePath};
const reject=(override={})=>assert.throws(
  ()=>verifyB18ReviewedSourceChain({...good,...override}),/ULC RELEASE V2 STOP: source chain/);
test("three exact source-only merges plus one reviewed app commit (strictly CRITICAL overall)",()=>{
  assert.equal(B18_BRIDGE_PR>918,true);
  const x=verifyB18ReviewedSourceChain(good);
  assert.equal(x.risk,"CRITICAL");
  assert.equal(x.noProviderMutation,true);
  assert.equal(x.finalAppRisk!=="CRITICAL",true);
  assert.equal(x.sourceCommits.length,3);
  assert.equal(x.sourceMode,"one-time-reviewed-b18-source-chain");
});
test("signed live source, ancestor count and commit ordering are immutable",()=>{
  reject({baseline:{sourceSha:"f".repeat(40)}});
  reject({mainSha:SHA});
  reject({compare:{...compare,status:"diverged"}});
  reject({compare:{...compare,total_commits:5}});
  reject({compare:{...compare,total_commits:3,commits:compare.commits.slice(0,3)}});
  reject({compare:{...compare,commits:[compare.commits[1],compare.commits[0],
    ...compare.commits.slice(2)]}});
  reject({compare:{...compare,commits:compare.commits.map((x,i)=>
    i===3?{sha:"d".repeat(40)}:x)}});
});
test("every source-only PR must prove merge identity, exact previous base, bot review and full CI",()=>{
  for(let i=0;i<segments.length;i++){
    const tamper=f=>segments.map((x,j)=>i===j?f(x):x);
    reject({segments:tamper(x=>({...x,verifiedPRGates:false}))});
    reject({segments:tamper(x=>({...x,verifiedReview:false}))});
    reject({segments:tamper(x=>({...x,verifiedMainCI:false}))});
    reject({segments:tamper(x=>({...x,pr:{...x.pr,merged:false}}))});
    reject({segments:tamper(x=>({...x,pr:{...x.pr,
      base:{ref:"main",sha:"f".repeat(40)}}}))});
    reject({segments:tamper(x=>({...x,pr:{...x.pr,
      user:{login:"unknown"}}}))});
    reject({segments:tamper(x=>({...x,pr:{...x.pr,
      merge_commit_sha:"f".repeat(40)}}))});
  }
});
test("all B16/B17/bridge file statuses must match exactly, with no protected extras",()=>{
  for(let i=0;i<segments.length;i++){
    const tamper=changes=>segments.map((x,j)=>i===j?{...x,changes}:x);
    reject({segments:tamper(segments[i].changes.slice(0,-1))});
    reject({segments:tamper([...segments[i].changes,
      {status:"M",path:"apps/ulc-linz/worker/index.ts"}])});
    reject({segments:tamper(segments[i].changes.map((x,j)=>
      j===0?{...x,status:x.status==="D"?"M":"D"}:x))});
  }
});
test("only a reviewed, deployable, noncritical final app PR follows the chain",()=>{
  reject({finalChanges:[]});
  reject({finalChanges:[{status:"M",path:"docs/ulc-linz/readme.md"}]});
  reject({finalChanges:[{status:"D",path:"apps/ulc-linz/worker/exercise-catalog-ui.ts"}]});
  reject({finalChanges:[...finalChanges,
    {status:"M",path:"apps/ulc-linz/worker/auth.ts"}]});
  reject({reviewedAppSafePath:()=>false});
});
