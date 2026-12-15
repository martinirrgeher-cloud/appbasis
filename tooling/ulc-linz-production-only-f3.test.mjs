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

import {F31_LIVE_BASE,F31_LIVE_VERSION,F31_FAILED_MAIN,F31_REVIEWED_HEAD,F31_FAILED_RUN,
  F31_RETRY_MODE,F31_APP_PATHS,F31_RETRY_PATHS,F31_CUMULATIVE_PATHS,isExactF31RetryChain,
  verifyF31FailedAttempt,verifyF31RetryChain} from "./ulc-linz-production-only-f3.mjs";
const failedRun={id:F31_FAILED_RUN,head_sha:F31_FAILED_MAIN,head_branch:"main",
  event:"workflow_dispatch",run_attempt:1,workflow_id:451191301,status:"completed",conclusion:"failure"};
const failedSteps=[
  ["Offline Admission, source pins, exact permanent tests and Wrangler CLI syntax","success"],
  ["READ-ONLY live Production latest signed Production baseline, source+main-CI, auth, Hyperdrives, G04-v17 Neon70 and existing K2 backup","success"],
  ["OFFLINE build reviewed permanent canonical JS for both Stage and Production; byte-identical with route ON (NO PROVIDER WRITE)","success"],
  ["Upload single NEW Production Worker version WITHOUT changing traffic; recheck every binding (NO STAGE)","success"],
  ["Immutable pre-deploy source/live fence; deploy ONLY checked Production version to 100%; smoke and URL ON","failure"],
  ["Sign independent Permanent Production-only LIVE receipt; user Fachabnahme and Stage mirroring still separate","skipped"],
  ["Preserve scrubbed permanent recovery journal in signed Actions artifact even on upload/traffic FAIL","success"],
].map(([name,conclusion])=>({name,conclusion,status:"completed"}));
const failedJob={id:152794116468,run_id:F31_FAILED_RUN,name:"production-only-worker",
  status:"completed",conclusion:"failure",steps:failedSteps};
const failedEvidence={run:failedRun,jobs:{total_count:1,jobs:[failedJob]}};
test("F3.1 retry only recognizes exact failed provider activation; no prior successful receipt",()=>{
  assert.equal(verifyF31FailedAttempt(failedEvidence),true);
  for(const x of [{run:{...failedRun,conclusion:"success"}},{run:{...failedRun,run_attempt:2}},
    {run:{...failedRun,head_sha:sha}},{jobs:{total_count:2,jobs:[failedJob]}},
    {jobs:{total_count:1,jobs:[{...failedJob,steps:failedSteps.slice(0,-1)}]}},
    {jobs:{total_count:1,jobs:[{...failedJob,steps:failedSteps.map((s,i)=>i===4?{...s,conclusion:"success"}:s)}]}}])
    assert.throws(()=>verifyF31FailedAttempt({...failedEvidence,...x}),/F3 RELEASE STOP/);
});
test("F3.1 recovery preserves both independent reviews and exact two-squash source",()=>{
  const prior={pr:trusted(988,F31_FAILED_MAIN,F31_REVIEWED_HEAD),previousSha:F31_LIVE_BASE,
    changes:F31_APP_PATHS,verifiedPRGates:true,verifiedMainCI:true,verifiedReview:true};
  const retry={baseline:{sourceSha:F31_LIVE_BASE,productionVersion:F31_LIVE_VERSION,
    deploymentReceiptId:8575924190,runId:49606038217},
    compare:{status:"ahead",total_commits:2,commits:[{sha:F31_FAILED_MAIN},{sha}]},
    mainSha:sha,segments:[prior],finalChanges:F31_RETRY_PATHS,
    finalPr:trusted(989,sha,"b".repeat(40)),changes:F31_CUMULATIVE_PATHS,failedAttemptVerified:true};
  assert.equal(isExactF31RetryChain(retry),true);
  assert.equal(verifyF31RetryChain(retry).sourceMode,F31_RETRY_MODE);
  for(const x of [{failedAttemptVerified:false},{baseline:{...retry.baseline,productionVersion:"other"}},
    {segments:[{...prior,verifiedReview:false}]},{segments:[{...prior,verifiedMainCI:false}]},
    {segments:[{...prior,verifiedPRGates:false}]},{finalChanges:[...F31_RETRY_PATHS,...F31_APP_PATHS]},
    {changes:[...F31_CUMULATIVE_PATHS,{path:"unexpected.sql",status:"A"}]},
    {mainSha:F31_FAILED_MAIN},{compare:{...retry.compare,total_commits:3}}])
    assert.throws(()=>verifyF31RetryChain({...retry,...x}),/F3 RELEASE STOP/);
});
