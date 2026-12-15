import test from "node:test";
import assert from "node:assert/strict";
import {F3_BASE,F3_MAIN,F3_HEAD,F3_MODE,F3_PREDECESSOR_PATHS,F3_RECOVERY_PATHS,F3_CUMULATIVE_PATHS,
  isExactF3Chain,verifyF3KnownFinding,verifyF3ReviewedChain} from "./ulc-linz-production-only-f3.mjs";
const sha="a".repeat(40);
const trusted=(number,merge,head)=>({number,merged:true,merged_at:"2026-12-15T12:00:00Z",
  merge_commit_sha:merge,base:{ref:"main"},head:{sha:head,repo:{
    full_name:"martinirrgeher-cloud/appbasis",owner:{login:"martinirrgeher-cloud"}}},
  user:{login:"martinirrgeher-cloud"}});
const pr=trusted(986,F3_MAIN,F3_HEAD);
const comments=[{id:4928456486,path:"apps/ulc-linz/worker/athlete-group-assignment-postgres.ts",
  original_commit_id:F3_HEAD,user:{login:"chatgpt-codex-connector[bot]"},
  body:"Prevent overlapping memberships when reassigning an ended group"}];
const summary=has=>({user:{login:"chatgpt-codex-connector[bot]"},
  body:"<!-- codex-review-state:v1 "+JSON.stringify({code_review:{commit_sha:F3_HEAD,
    status:"completed",has_any_findings:has,has_unresolved_findings:has}})+" -->"});
const evidence={pr,reviews:[],comments,issueComments:[summary(true)]};
const segment={pr,previousSha:F3_BASE,changes:F3_PREDECESSOR_PATHS,verifiedPRGates:true,
  verifiedMainCI:true,verifiedReview:false,verifiedF3Finding:true};
const good={baseline:{sourceSha:F3_BASE},compare:{status:"ahead",total_commits:2,
  commits:[{sha:F3_MAIN},{sha}]},mainSha:sha,segments:[segment],
  finalChanges:F3_RECOVERY_PATHS,finalPr:trusted(987,sha,"b".repeat(40)),changes:F3_CUMULATIVE_PATHS};
test("F3 known P1 stays a failed review; only exact independent recovery may proceed",()=>{
  assert.equal(verifyF3KnownFinding(evidence),true);
  assert.equal(isExactF3Chain(good),true);
  assert.equal(verifyF3ReviewedChain(good).sourceMode,F3_MODE);
  for(const x of [{...evidence,comments:[]},{...evidence,issueComments:[summary(false)]},
    {...evidence,comments:[{...comments[0],id:1}]},{...evidence,reviews:[{state:"CHANGES_REQUESTED"}]}])
    assert.throws(()=>verifyF3KnownFinding(x),/F3 RELEASE STOP/);
  for(const x of [{segments:[{...segment,verifiedF3Finding:false}]},{segments:[{...segment,verifiedReview:true}]},
    {segments:[{...segment,verifiedMainCI:false}]},{segments:[{...segment,verifiedPRGates:false}]},
    {finalPr:trusted(988,sha,"b".repeat(40))},{finalChanges:F3_RECOVERY_PATHS.slice(1)},
    {changes:[...F3_CUMULATIVE_PATHS,{path:"unexpected.sql",status:"A"}]},
    {compare:{...good.compare,total_commits:3}},{baseline:{sourceSha:sha}}])
    assert.throws(()=>verifyF3ReviewedChain({...good,...x}),/F3 RELEASE STOP/);
});
