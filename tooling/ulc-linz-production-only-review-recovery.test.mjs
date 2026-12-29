import test from "node:test";
import assert from "node:assert/strict";
import {buildCumulativeReviewRecoveryScope as build,assertCumulativeReviewReport as assess} from "./ulc-linz-production-only-review-recovery.mjs";
const S=c=>c.repeat(40),base=S("a"),previous=S("b"),head=S("c"),oldHead=S("d"),tree=S("e");
const scopeArgs=()=>{
 const pr={number:1,merged:true,merge_commit_sha:previous,base:{ref:"main"},head:{sha:oldHead,repo:{full_name:"martinirrgeher-cloud/appbasis",owner:{login:"martinirrgeher-cloud"}}}};
 const segment={pr,mergeSha:previous,reviews:[],comments:[{id:7,user:{login:"chatgpt-codex-connector[bot]"},original_commit_id:previous,path:"app.ts",body:"a real finding"}],
 issueComments:[{id:8,user:{login:"chatgpt-codex-connector[bot]"},body:'<!-- codex-review-state:v1 {"code_review":{"commit_sha":"'+previous+'","status":"completed","has_any_findings":true,"has_unresolved_findings":true}} -->'}]};
 const git=(...args)=>{
   if(args[0]==="merge-base")return args[2];
   if(args[0]==="rev-list")return previous;
   if(args[0]==="show")return base;
   if(args[0]==="rev-parse")return tree;
   throw Error("unexpected Git call");
 };
 return {baseSha:base,previousSha:previous,headSha:head,segments:[segment],git};
};
const report=(scope,patch={})=>'REVIEW PASS\n<!-- ulc-cumulative-review-recovery:v1 '+JSON.stringify({
 version:1,baseSha:scope.baseSha,headSha:scope.headSha,tree:scope.tree,scopeSha256:scope.scopeSha256,
 verdict:"PASS",fullCumulativeDiffReviewed:true,openFindings:0,
 dispositions:scope.obligations.map(x=>({key:x.key,disposition:x.kind==="recorder"?"covered-by-new-review":"resolved-in-candidate",evidence:"Independent reviewer must substantiate the source correction."})),...patch})+' -->';
test("negative historical review remains negative; new scope binds full immutable chain and exact obligations",()=>{
 const scope=build(scopeArgs());
 assert.equal(scope.segments[0].recorder.status,"not-clean");
 assert.equal(scope.obligations.length,2);
 const result=assess({scope,reportBody:report(scope)});
 assert.equal(result.status,"scope-matched");
 assert.equal(result.historicalReviewReclassified,false);
 assert.equal(result.reviewAuthenticated,false);
 assert.equal(result.allowsRelease,false);
 for(const patch of [{headSha:S("f")},{openFindings:1},{fullCumulativeDiffReviewed:false},{dispositions:[]},{scopeSha256:"f".repeat(64)}]){
   assert.throws(()=>assess({scope,reportBody:report(scope,patch)}));
 }
 const tampered=structuredClone(scope);tampered.obligations.pop();
 assert.throws(()=>assess({scope:tampered,reportBody:report(tampered)}),/modified/);
});
test("missing ancestry, moved tree, wrong repository and truncated finding inventory stop",()=>{
 for(const change of [
  f=>f.segments=[],
  f=>{f.segments[0].pr.head.repo.full_name="foreign/repo";},
  f=>{const git=f.git;f.git=(...a)=>a[0]==="rev-parse"&&a[1]===oldHead+"^{tree}"?S("f"):git(...a);},
  f=>{f.segments[0].comments=Array.from({length:100},(_,i)=>({id:i+1}));},
  f=>{const git=f.git;f.git=(...a)=>a[0]==="rev-list"?previous+"\n"+S("f"):git(...a);},
 ]){
  const f=scopeArgs();change(f);assert.throws(()=>build(f));
 }
});
test("changed live finding invalidates the previously scoped report",()=>{
 const f=scopeArgs(),before=build(f);f.segments[0].comments[0].body="changed finding";
 const after=build(f);assert.notEqual(before.scopeSha256,after.scopeSha256);
 assert.throws(()=>assess({scope:after,reportBody:report(before)}));
});

import {selectRecoveryPRRunInventory,recoveryCanonicalRequired} from "./ulc-linz-production-only-review-recovery.mjs";
test("reused HEAD CI belongs to one exact PR lifetime; never discard repeated selected runs",()=>{
 const head={sha:"a".repeat(40),ref:"ap24-v28-final-release",repo:{full_name:"martinirrgeher-cloud/appbasis",owner:{login:"martinirrgeher-cloud"}}};
 const old={number:1072,head,base:{ref:"main"},state:"closed",created_at:"2026-12-28T10:00:00Z",closed_at:"2026-12-28T11:00:00Z",merged_at:null};
 const pr={...old,number:1073,created_at:"2026-12-28T11:01:00Z",closed_at:"2026-12-28T13:00:00Z",merged_at:"2026-12-28T13:00:00Z"};
 const r=(id,created_at)=>({id,created_at,head_sha:head.sha,head_branch:head.ref,event:"pull_request",pull_requests:[]});
 const earlier=r(1,"2026-12-28T10:01:00Z"),current=r(2,"2026-12-28T11:02:00Z"),repeat=r(3,"2026-12-28T11:03:00Z");
 const select=(workflow_runs,branchPrs=[old,pr])=>selectRecoveryPRRunInventory({pr,branchPrs,inventory:{total_count:workflow_runs.length,workflow_runs}});
 assert.deepEqual(select([current,earlier]).workflow_runs,[current]);
 assert.equal(select([current,earlier,repeat]).total_count,2);
 assert.throws(()=>select([current,earlier],[{...old,closed_at:pr.closed_at},pr]));
 assert.throws(()=>select([current,earlier],[{...old,merged_at:old.closed_at},pr]));
 assert.throws(()=>select([{...current,pull_requests:[{number:1072,head:{sha:head.sha}}]}]));
});
test("canonical CI required only for matching historical immutable path filters",()=>{
 const workflowText='on:\n  pull_request:\n    paths:\n      - "apps/ulc-linz/worker/**"\n      - "tooling/canonical.mjs"\n\npermissions:\n';
 const check=path=>recoveryCanonicalRequired({workflowText,changes:[{path,status:"M"}]});
 assert.equal(check("tooling/other.mjs"),false);
 assert.equal(check("apps/ulc-linz/worker/training-plan.ts"),true);
 assert.equal(check("tooling/canonical.mjs"),true);
 assert.throws(()=>recoveryCanonicalRequired({workflowText:workflowText.replace("worker/**","worker/*"),changes:[{path:"a"}]}));
});
