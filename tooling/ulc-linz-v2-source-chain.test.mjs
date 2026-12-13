import {readFileSync} from "node:fs";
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

import {B20_SOURCE_CHAIN,B20_TRANSITION_SOURCE_FILES,
  B20_B18_MERGE,B20_B19_MERGE,B20_B19_HEAD,
  verifyB20PostCleanupSourceChain} from "./ulc-linz-v2-source-chain.mjs";

const B20_POLICY_SHA="d".repeat(40),B20_APP_SHA="e".repeat(40);
const B20_COMPARE={status:"ahead",total_commits:6,commits:[
  {sha:B18_B16_MERGE},{sha:B18_B17_MERGE},{sha:B20_B18_MERGE},
  {sha:B20_B19_MERGE},{sha:B20_POLICY_SHA},{sha:B20_APP_SHA},
]};
const b20SourceSegment=i=>{
  const expected=B20_SOURCE_CHAIN[i];
  const sha=B20_COMPARE.commits[i].sha;
  return {pr:{
    number:expected.number??921,merged:true,merged_at:"2026-12-13T08:30:00Z",
    merge_commit_sha:sha,
    base:{ref:"main",sha:i===0?B18_LAST_SIGNED_SOURCE:B20_COMPARE.commits[i-1].sha},
    head:{sha:expected.head??"f".repeat(40),
      repo:{full_name:"martinirrgeher-cloud/appbasis",
        owner:{login:"martinirrgeher-cloud"}}},
    user:{login:"martinirrgeher-cloud"},
  },changes:expected.changed===null
    ?[{status:"D",path:".github/workflows/ulc-linz-t11-live-documentation-release.yml"}]
    :expected.changed.map(x=>({...x})),
  verifiedPRGates:true,verifiedReview:true,verifiedMainCI:true};
};
const B20_SEGMENTS=B20_SOURCE_CHAIN.map((_,i)=>b20SourceSegment(i));
const B20_GOOD={
  baseline:{sourceSha:B18_LAST_SIGNED_SOURCE},
  mainSha:B20_APP_SHA,compare:B20_COMPARE,segments:B20_SEGMENTS,
  finalChanges:[{status:"M",path:"apps/ulc-linz/worker/exercise-catalog-ui.ts"}],
  reviewedAppSafePath:p=>p==="apps/ulc-linz/worker/exercise-catalog-ui.ts",
};
const b20Reject=(change={})=>assert.throws(
  ()=>verifyB20PostCleanupSourceChain({...B20_GOOD,...change}),
  /ULC RELEASE V2 STOP: source chain/);

test("B20 checkpoint admits exactly B16/B17/B18/B19 + one reviewed policy correction + safe real app delta",()=>{
  assert.equal(B20_SOURCE_CHAIN.length,5);
  assert.deepEqual(B20_SOURCE_CHAIN.map(x=>x.number),[915,918,919,920,921]);
  assert.equal(B20_TRANSITION_SOURCE_FILES.length,6);
  assert.equal(B20_SOURCE_CHAIN[3].number,920);
  assert.equal(B20_SOURCE_CHAIN[3].head,B20_B19_HEAD);
  const x=verifyB20PostCleanupSourceChain(B20_GOOD);
  assert.equal(x.sourceMode,"one-time-reviewed-b20-post-b19-checkpoint");
  assert.equal(x.risk,"CRITICAL");
  assert.equal(x.noProviderMutation,true);
  assert.equal(x.sourceCommits.length,5);
});
test("B20 cannot rewrite signed baseline, B19 commit, insert another maintenance commit or fake Worker",()=>{
  b20Reject({baseline:{sourceSha:"f".repeat(40)}});
  b20Reject({compare:{...B20_COMPARE,total_commits:7}});
  b20Reject({compare:{...B20_COMPARE,total_commits:5,
    commits:B20_COMPARE.commits.slice(1)}});
  b20Reject({compare:{...B20_COMPARE,commits:B20_COMPARE.commits.map((x,i)=>
    i===3?{sha:"f".repeat(40)}:x)}});
  b20Reject({finalChanges:[]});
  b20Reject({finalChanges:[{status:"M",path:"docs/ulc-linz/README.md"}]});
  b20Reject({finalChanges:[{status:"D",path:"apps/ulc-linz/worker/exercise-catalog-ui.ts"}]});
  b20Reject({finalChanges:[{status:"M",path:"apps/ulc-linz/worker/auth.ts"}]});
  b20Reject({reviewedAppSafePath:()=>false});
});
test("every B16–B20 review, exact squash/base and main CI remain independently mandatory",()=>{
  for(let i=0;i<B20_SEGMENTS.length;i++){
    const change=fn=>B20_SEGMENTS.map((x,j)=>j===i?fn(x):x);
    b20Reject({segments:change(x=>({...x,verifiedPRGates:false}))});
    b20Reject({segments:change(x=>({...x,verifiedReview:false}))});
    b20Reject({segments:change(x=>({...x,verifiedMainCI:false}))});
    b20Reject({segments:change(x=>({...x,pr:{...x.pr,merged:false}}))});
    b20Reject({segments:change(x=>({...x,pr:{...x.pr,
      base:{ref:"main",sha:"f".repeat(40)}}}))});
    b20Reject({segments:change(x=>({...x,pr:{...x.pr,
      merge_commit_sha:"f".repeat(40)}}))});
  }
});
test("B20 policy transition cannot add workflow, change Production security or drop any protection test",()=>{
  const replaceChanges=changes=>B20_SEGMENTS.map((x,i)=>
    i===4?{...x,changes}:x);
  b20Reject({segments:replaceChanges(B20_TRANSITION_SOURCE_FILES.slice(1))});
  b20Reject({segments:replaceChanges([...B20_TRANSITION_SOURCE_FILES,
    {status:"A",path:".github/workflows/ulc-linz-b20-release.yml"}])});
  b20Reject({segments:replaceChanges(B20_TRANSITION_SOURCE_FILES.map((x,i)=>
    i===0?{...x,status:"D"}:x))});
  b20Reject({segments:B20_SEGMENTS.map((x,i)=>i===4
    ?{...x,pr:{...x.pr,number:920}}:x)});
});

test("runner historical PR API lookups never use a null/derived PR number",()=>{
  // The runner obtains its source segments from B20_SOURCE_CHAIN, and always
  // dereferences expected.number; the fifth slot MUST be pinned as PR #921.
  assert.equal(B20_SOURCE_CHAIN[4].number,921);
  assert.ok(B20_SOURCE_CHAIN.every(x=>Number.isSafeInteger(x.number)));
  const runner=readFileSync(new URL("./ulc-linz-production-only-release.mjs",import.meta.url),"utf8");
  assert.match(runner,/const expected=sourceChainSpec\[i\]/);
  assert.match(runner,/linked\[0\]\?\.number===expected\.number/);
  assert.match(runner,/github\("\/pulls\/"\+expected\.number\)/);
});


import {verifyB21AnwPreproviderRecovery,B21_ANW_MERGE,
  B21_ANW_REVIEW_HEAD,B21_ANW_PR,B21_ANW_FAILED_RUN_ID,
  B21_ANW_SOURCE_CHAIN,B21_ANW_ORIGINAL_FILES,
  B21_ANW_RECOVERY_FILES} from "./ulc-linz-v2-source-chain.mjs";

const B21_RECOVERY_SHA="9".repeat(40);
const B21_COMPARE={status:"ahead",total_commits:7,commits:[
  ...B20_COMPARE.commits.slice(0,5),{sha:B21_ANW_MERGE},
  {sha:B21_RECOVERY_SHA},
]};
const B21_ORIGINAL_SEGMENT={
  pr:{number:B21_ANW_PR,merged:true,merged_at:"2026-12-13T09:07:47Z",
    merge_commit_sha:B21_ANW_MERGE,
    base:{ref:"main",sha:B20_POLICY_SHA},
    head:{sha:B21_ANW_REVIEW_HEAD,
      repo:{full_name:"martinirrgeher-cloud/appbasis",
        owner:{login:"martinirrgeher-cloud"}}},
    user:{login:"martinirrgeher-cloud"}},
  changes:B21_ANW_ORIGINAL_FILES.map(x=>({...x})),
  verifiedPRGates:true,verifiedReview:true,verifiedMainCI:true,
};
const B21_FAILED_RUN={
  id:B21_ANW_FAILED_RUN_ID,workflow_id:451191301,
  event:"workflow_dispatch",path:".github/workflows/ulc-linz-production-only-release.yml",
  actor:{login:"martinirrgeher-cloud"},
  head_branch:"main",head_sha:B21_ANW_MERGE,run_attempt:1,
  status:"completed",conclusion:"failure",
};
const B21_STEPS=[
  {name:"Require independent Production GO and exact new-main-only main runner BEFORE provider access",conclusion:"success"},
  {name:"Offline Admission, source pins, exact permanent tests and Wrangler CLI syntax",conclusion:"success"},
  {name:"READ-ONLY live Production latest signed Production baseline, source+main-CI, auth, Hyperdrives, G04-v17 Neon70 and existing K2 backup",conclusion:"failure"},
  {name:"OFFLINE build reviewed permanent canonical JS for both Stage and Production",conclusion:"skipped"},
  {name:"Upload single NEW Production Worker version WITHOUT changing traffic",conclusion:"skipped"},
  {name:"Immutable pre-deploy source/live fence; deploy ONLY checked Production version to 100%",conclusion:"skipped"},
  {name:"Sign independent Permanent Production-only LIVE receipt",conclusion:"skipped"},
];
const B21_FAILED_JOBS={total_count:1,jobs:[{
  run_id:B21_ANW_FAILED_RUN_ID,name:"production-only-worker",
  conclusion:"failure",steps:B21_STEPS,
}]};
const B21_GOOD={
  baseline:{sourceSha:B18_LAST_SIGNED_SOURCE},
  mainSha:B21_RECOVERY_SHA,compare:B21_COMPARE,
  segments:[...B20_SEGMENTS,B21_ORIGINAL_SEGMENT],
  originalChanges:B21_ANW_ORIGINAL_FILES.map(x=>({...x})),
  finalChanges:B21_ANW_RECOVERY_FILES.map(x=>({...x})),
  failedRun:B21_FAILED_RUN,failedJobs:B21_FAILED_JOBS,
};
const b21Reject=(change={})=>assert.throws(
  ()=>verifyB21AnwPreproviderRecovery({...B21_GOOD,...change}),
  /ULC RELEASE V2 STOP: source chain/);

test("B21: only ANW #923 and one exact reviewable pre-provider correction",()=>{
  assert.equal(B21_ANW_SOURCE_CHAIN.length,6);
  assert.deepEqual(B21_ANW_SOURCE_CHAIN.map(x=>x.number),[915,918,919,920,921,923]);
  assert.equal(B21_ANW_ORIGINAL_FILES.length,14);
  assert.equal(B21_ANW_RECOVERY_FILES.length,6);
  const x=verifyB21AnwPreproviderRecovery(B21_GOOD);
  assert.equal(x.sourceMode,"one-time-reviewed-b21-anw-preprovider-recovery");
  assert.equal(x.risk,"CRITICAL");
  assert.equal(x.noProviderMutation,true);
  assert.equal(x.sourceCommits.length,6);
  // Standard B20 must keep rejecting the same two protected Worker files.
  b20Reject({finalChanges:B21_ANW_ORIGINAL_FILES});
});

test("B21 refuses any different commits, missing reviews, original PR or extra protected files",()=>{
  b21Reject({mainSha:B21_ANW_MERGE});
  b21Reject({baseline:{sourceSha:"f".repeat(40)}});
  b21Reject({compare:{...B21_COMPARE,total_commits:8}});
  b21Reject({compare:{...B21_COMPARE,commits:B21_COMPARE.commits.map((x,i)=>
    i===5?{sha:"b".repeat(40)}:x)}});
  b21Reject({compare:{...B21_COMPARE,commits:B21_COMPARE.commits.map((x,i)=>
    i===6?{sha:B21_ANW_MERGE}:x)}});
  b21Reject({segments:B21_GOOD.segments.slice(0,5)});
  for(let i=0;i<6;i++){
    const modify=f=>B21_GOOD.segments.map((x,j)=>i===j?f(x):x);
    b21Reject({segments:modify(x=>({...x,verifiedPRGates:false}))});
    b21Reject({segments:modify(x=>({...x,verifiedReview:false}))});
    b21Reject({segments:modify(x=>({...x,verifiedMainCI:false}))});
  }
  b21Reject({segments:B21_GOOD.segments.map((x,i)=>i===5
    ?{...x,pr:{...x.pr,number:924}}:x)});
  b21Reject({segments:B21_GOOD.segments.map((x,i)=>i===5
    ?{...x,pr:{...x.pr,head:{...x.pr.head,sha:"a".repeat(40)}}}:x)});
  b21Reject({originalChanges:B21_ANW_ORIGINAL_FILES.slice(1)});
  b21Reject({originalChanges:[...B21_ANW_ORIGINAL_FILES,
    {status:"M",path:"apps/ulc-linz/worker/auth.ts"}]});
  b21Reject({originalChanges:B21_ANW_ORIGINAL_FILES.map((x,i)=>
    i===0?{...x,status:"D"}:x)});
  b21Reject({finalChanges:[...B21_ANW_RECOVERY_FILES,
    {status:"M",path:"apps/ulc-linz/worker/index.ts"}]});
  b21Reject({finalChanges:[...B21_ANW_RECOVERY_FILES,
    {status:"M",path:".github/workflows/ulc-linz-production-only-release.yml"}]});
  b21Reject({finalChanges:B21_ANW_RECOVERY_FILES.slice(1)});
  b21Reject({finalChanges:B21_ANW_RECOVERY_FILES.map((x,i)=>
    i===0?{...x,status:"D"}:x)});
});

test("B21 pins the one failed run BEFORE ANY upload, traffic or signed receipt",()=>{
  b21Reject({failedRun:{...B21_FAILED_RUN,run_attempt:2}});
  b21Reject({failedRun:{...B21_FAILED_RUN,head_sha:"f".repeat(40)}});
  b21Reject({failedRun:{...B21_FAILED_RUN,conclusion:"success"}});
  b21Reject({failedRun:{...B21_FAILED_RUN,event:"push"}});
  b21Reject({failedRun:{...B21_FAILED_RUN,workflow_id:451191302}});
  b21Reject({failedRun:{...B21_FAILED_RUN,actor:{login:"unknown"}}});
  b21Reject({failedJobs:{...B21_FAILED_JOBS,total_count:2}});
  b21Reject({failedJobs:{...B21_FAILED_JOBS,jobs:[{
    ...B21_FAILED_JOBS.jobs[0],run_id:12345,
  }]}});
  for(const name of ["Upload single NEW Production Worker",
    "Immutable pre-deploy source/live fence",
    "Sign independent Permanent Production-only LIVE receipt",
    "OFFLINE build reviewed permanent"]){
    b21Reject({failedJobs:{total_count:1,jobs:[{
      ...B21_FAILED_JOBS.jobs[0],
      steps:B21_STEPS.map(x=>x.name.includes(name)
        ?{...x,conclusion:"success"}:x),
    }]}});
  }
  b21Reject({failedJobs:{total_count:1,jobs:[{
    ...B21_FAILED_JOBS.jobs[0],
    steps:B21_STEPS.map(x=>x.name.includes("READ-ONLY live")
      ?{...x,conclusion:"success"}:x),
  }]}});
});

test("B21 runner must use exact six source PRs, failed run and no general bypass",()=>{
  const runner=readFileSync(new URL("./ulc-linz-production-only-release.mjs",import.meta.url),"utf8");
  const admission=readFileSync(new URL("./ulc-linz-release-v2-admission.mjs",import.meta.url),"utf8");
  assert.match(runner,/const anwPreproviderRecoveryCandidate=/);
  assert.match(runner,/compare\.total_commits===7/);
  assert.match(runner,/B21_ANW_SOURCE_CHAIN/);
  assert.match(runner,/github\("\/actions\/runs\/"\+B21_ANW_FAILED_RUN_ID\)/);
  assert.match(runner,/readChangedPaths\(compare\.commits\[4\]\.sha\+"\.\."\+B21_ANW_MERGE\)/);
  assert.match(admission,/verifyB21AnwPreproviderRecovery/);
  assert.match(admission,/const PROTECTED_RUNTIME=Object\.freeze\(new Set\(/);
  assert.match(admission,/"apps\/ulc-linz\/worker\/index\.ts"/);
  assert.match(admission,/"apps\/ulc-linz\/worker\/ui\.ts"/);
  assert.doesNotMatch(admission,/PROTECTED_RUNTIME\.delete\(/);
});


import {
  verifyAnw03ReviewedProductionBridge,ANW03_SIGNED_PRODUCTION_SOURCE,
  ANW03_CLEANUP_MERGE,ANW03_APP_MERGE,
  ANW03_SOURCE_CHAIN,ANW03_POLICY_FILES,
} from "./ulc-linz-v2-source-chain.mjs";

const ANW03_POLICY_SHA="e".repeat(40);
const ANW03_COMPARE={status:"ahead",total_commits:3,commits:[
  {sha:ANW03_CLEANUP_MERGE},{sha:ANW03_APP_MERGE},{sha:ANW03_POLICY_SHA},
]};
const ANW03_SEGMENTS=ANW03_SOURCE_CHAIN.map((entry,i)=>({
  pr:{
    number:entry.number,merged:true,merged_at:"2026-12-13T10:19:38Z",
    merge_commit_sha:entry.sha,
    base:{ref:"main",sha:i===0?ANW03_SIGNED_PRODUCTION_SOURCE:
      ANW03_CLEANUP_MERGE},
    head:{sha:entry.head,repo:{full_name:"martinirrgeher-cloud/appbasis",
      owner:{login:"martinirrgeher-cloud"}}},
    user:{login:"martinirrgeher-cloud"},
  },
  changes:entry.changed.map(x=>({...x})),
  verifiedPRGates:true,verifiedReview:true,verifiedMainCI:true,
  ...(i===0?{reviewRecovery:"exact-b25-orphaned-t11-test-p2"}:{}),
}));
const ANW03_GOOD={
  baseline:{sourceSha:ANW03_SIGNED_PRODUCTION_SOURCE},
  mainSha:ANW03_POLICY_SHA,compare:ANW03_COMPARE,
  segments:ANW03_SEGMENTS,
  finalChanges:ANW03_POLICY_FILES.map(x=>({...x})),
  reviewedAppSafePath:path=>ANW03_SOURCE_CHAIN[1].changed
    .some(x=>x.path===path),
};
const anw03Reject=(change={})=>assert.throws(
  ()=>verifyAnw03ReviewedProductionBridge({...ANW03_GOOD,...change}),
  /ULC RELEASE V2 STOP: source chain/);

test("ANW-03 one-time release keeps two independently reviewed squash PRs and policy-only correction",()=>{
  assert.equal(ANW03_SOURCE_CHAIN.length,2);
  assert.deepEqual(ANW03_SOURCE_CHAIN.map(x=>x.number),[924,926]);
  assert.equal(ANW03_SOURCE_CHAIN[0].changed.length,40);
  assert.equal(ANW03_SOURCE_CHAIN[1].changed.length,5);
  assert.equal(ANW03_POLICY_FILES.length,7);
  const x=verifyAnw03ReviewedProductionBridge(ANW03_GOOD);
  assert.equal(x.risk,"CRITICAL");
  assert.equal(x.noProviderMutation,true);
  assert.equal(x.finalAppRisk,"STANDARD");
  assert.equal(x.sourceMode,"one-time-reviewed-anw03-post-cleanup-policy-bridge");
});
test("ANW-03 rejects all extra/unknown commits, wrong signed origin or unordered source chain",()=>{
  anw03Reject({baseline:{sourceSha:"a".repeat(40)}});
  anw03Reject({mainSha:ANW03_APP_MERGE});
  anw03Reject({compare:{...ANW03_COMPARE,status:"diverged"}});
  anw03Reject({compare:{...ANW03_COMPARE,total_commits:4}});
  anw03Reject({compare:{...ANW03_COMPARE,commits:ANW03_COMPARE.commits.slice(1)}});
  anw03Reject({compare:{...ANW03_COMPARE,commits:[
    ANW03_COMPARE.commits[1],ANW03_COMPARE.commits[0],
    ANW03_COMPARE.commits[2],
  ]}});
  anw03Reject({compare:{...ANW03_COMPARE,commits:[
    ...ANW03_COMPARE.commits.slice(0,2),{sha:"d".repeat(40)},
  ]}});
});
test("ANW-03 independently fails if any historical PR identity/CI/review/base/diff drifts",()=>{
  for(let i=0;i<ANW03_SEGMENTS.length;i++){
    const change=fn=>ANW03_SEGMENTS.map((s,j)=>i===j?fn(s):s);
    anw03Reject({segments:change(s=>({...s,verifiedPRGates:false}))});
    anw03Reject({segments:change(s=>({...s,verifiedMainCI:false}))});
    anw03Reject({segments:change(s=>({...s,verifiedReview:false}))});
    anw03Reject({segments:change(s=>({...s,reviewRecovery:"wrong-recovery"}))});
    anw03Reject({segments:change(s=>({...s,pr:{...s.pr,
      merged:false}}))});
    anw03Reject({segments:change(s=>({...s,pr:{...s.pr,
      merge_commit_sha:"b".repeat(40)}}))});
    anw03Reject({segments:change(s=>({...s,pr:{...s.pr,
      base:{ref:"main",sha:"b".repeat(40)}}}))});
    anw03Reject({segments:change(s=>({...s,pr:{...s.pr,
      head:{...s.pr.head,sha:"c".repeat(40)}}}))});
    anw03Reject({segments:change(s=>({...s,pr:{...s.pr,
      user:{login:"other"}}}))});
    anw03Reject({segments:change(s=>({...s,changes:s.changes.slice(0,-1)}))});
    anw03Reject({segments:change(s=>({...s,changes:[...s.changes,
      {status:"M",path:"apps/ulc-linz/worker/index.ts"}]}))});
  }
});
test("ANW-03 rejects any additional runtime, SQL, auth, workflow, provider or deletion in bridge",()=>{
  anw03Reject({finalChanges:[]});
  anw03Reject({finalChanges:[...ANW03_POLICY_FILES,
    {status:"M",path:"apps/ulc-linz/worker/index.ts"}]});
  anw03Reject({finalChanges:[...ANW03_POLICY_FILES,
    {status:"A",path:".github/workflows/ulc-linz-new-prod.yml"}]});
  anw03Reject({finalChanges:[...ANW03_POLICY_FILES,
    {status:"M",path:"apps/ulc-linz/worker/u12-ui.ts"}]});
  anw03Reject({finalChanges:ANW03_POLICY_FILES.map((x,i)=>
    i===0?{...x,status:"D"}:x)});
  anw03Reject({reviewedAppSafePath:()=>false});
});


import {verifyAnw03CleanupHistoricalP2} from "./ulc-linz-v2-source-chain.mjs";
const HISTORIC_P2={
  pr:ANW03_SEGMENTS[0].pr,
  reviews:[{state:"COMMENTED",commit_id:ANW03_SOURCE_CHAIN[0].head,
    user:{login:"chatgpt-codex-connector[bot]"}}],
  comments:[{
    id:4903494990,original_commit_id:ANW03_SOURCE_CHAIN[0].head,
    path:"tooling/ulc-linz-t11-protected-production-attestation.mjs",
    user:{login:"chatgpt-codex-connector[bot]"},
    body:"P2 Badge. Migrate tooling/ulc-linz-scoped-production-lifecycle.test.mjs: "+
      "ERR_MODULE_NOT_FOUND. <!-- codex-code-review-finding:v1 -->",
  }],
  issueComments:[{
    id:7670328471,user:{login:"chatgpt-codex-connector[bot]"},
    body:"<!-- codex-review-state:v1 "+
      JSON.stringify({code_review:{
        commit_sha:ANW03_SOURCE_CHAIN[0].head,status:"completed",
        has_any_findings:true,has_unresolved_findings:true,
      }})+" -->",
  }],
};
const p2Reject=(updates={})=>assert.throws(
  ()=>verifyAnw03CleanupHistoricalP2({...HISTORIC_P2,...updates}),
  /ULC RELEASE V2 STOP: source chain/);
test("ANW-03 does NOT erase #924's one real Codex P2: only its exact finding is recoverable",()=>{
  assert.equal(verifyAnw03CleanupHistoricalP2(HISTORIC_P2),true);
  p2Reject({comments:[]});
  p2Reject({comments:[...HISTORIC_P2.comments,...HISTORIC_P2.comments]});
  p2Reject({comments:HISTORIC_P2.comments.map(x=>({...x,id:4903494991}))});
  p2Reject({comments:HISTORIC_P2.comments.map(x=>({...x,
    path:"apps/ulc-linz/worker/index.ts"}))});
  p2Reject({comments:HISTORIC_P2.comments.map(x=>({...x,
    body:"P1 Badge. Another unaddressed review finding."}))});
  p2Reject({reviews:HISTORIC_P2.reviews.map(x=>({...x,state:"CHANGES_REQUESTED"}))});
  p2Reject({issueComments:HISTORIC_P2.issueComments.map(x=>({...x,
    body:"<!-- codex-review-state:v1 "+
      JSON.stringify({code_review:{
        commit_sha:ANW03_SOURCE_CHAIN[0].head,status:"completed",
        has_any_findings:false,has_unresolved_findings:false,
      }})+" -->"}))});
});
test("B25 P2 recovery retains the historical T10 negative suite in existing mandatory V2 CI",()=>{
  const scoped=readFileSync(new URL("./ulc-linz-scoped-production-lifecycle.test.mjs",
    import.meta.url),"utf8");
  const admission=readFileSync(new URL("./ulc-linz-release-v2-admission.test.mjs",
    import.meta.url),"utf8");
  assert.doesNotMatch(scoped,/import.*ulc-linz-t11-protected-production-attestation/);
  assert.match(scoped,/verifyUlcScopedProductionLifecycle/);
  assert.match(admission,/import "\.\/ulc-linz-scoped-production-lifecycle.test.mjs"/);
  assert.ok(ANW03_POLICY_FILES.some(x=>
    x.status==="M"&&x.path==="tooling/ulc-linz-scoped-production-lifecycle.test.mjs"));
});
