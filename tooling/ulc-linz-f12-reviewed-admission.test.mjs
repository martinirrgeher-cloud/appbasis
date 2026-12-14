import test from "node:test";
import assert from "node:assert/strict";
import {
  F12_SIGNED_LIVE,F12_APP_MERGE,F12_FINAL_HEAD,F12_REVIEWED_HEAD,
  F12_APP_CHANGES,F12_TAIL_CHANGES,F12_POLICY_CHANGES,
  isExactF12MainPrefix,verifyF12ReviewedTail,verifyReviewedF12SourceBridge,
} from "./ulc-linz-f12-reviewed-admission.mjs";
const finalMain="c".repeat(40);
const appPr={number:980,merged:true,merged_at:"2026-12-13T23:15:00Z",
  merge_commit_sha:F12_APP_MERGE,base:{ref:"main"},
  head:{sha:F12_FINAL_HEAD,repo:{full_name:"martinirrgeher-cloud/appbasis",
    owner:{login:"martinirrgeher-cloud"}}},
  user:{login:"martinirrgeher-cloud"}};
const finalPr={...appPr,number:1200,merge_commit_sha:finalMain,
  head:{...appPr.head,sha:"d".repeat(40)}};
const changes=xs=>xs.map(([path,status])=>({path,status}));
const segment={pr:appPr,previousSha:F12_SIGNED_LIVE,verifiedPRGates:true,
  verifiedMainCI:true,verifiedReview:false,verifiedF12ReviewedTail:true,
  changes:changes(F12_APP_CHANGES)};
const good={baseline:{sourceSha:F12_SIGNED_LIVE},
  mainSha:finalMain,firstParentShas:[F12_APP_MERGE,finalMain],
  segments:[segment],finalChanges:changes(F12_POLICY_CHANGES),finalPr};
const botReport=(head,findings=false)=>({
  user:{login:"chatgpt-codex-connector[bot]"},
  body:"<!-- codex-review-state:v1 "+
  JSON.stringify({code_review:{commit_sha:head,status:"completed",
    has_any_findings:findings,has_unresolved_findings:findings}})+" -->",
});
const tail={status:"ahead",ahead_by:1,behind_by:0,total_commits:1,
  commits:[{sha:F12_FINAL_HEAD,parents:[{sha:F12_REVIEWED_HEAD}]}],
  files:F12_TAIL_CHANGES.map(([filename,status,changes])=>({
    filename,status,changes,patch:filename.endsWith("/ui.ts")
      ?'-      ". Änderungen bitte im betroffenen Bereich prüfen.";\n'+
       '+      ". Zurückwechseln und Änderungen im betroffenen Bereich prüfen.";'
      :"@@ -1,1 +1,1 @@"}))};
const evidence={pr:appPr,reviews:[],comments:[],
  issueComments:[botReport(F12_REVIEWED_HEAD)],tail};
const reject=(x)=>assert.throws(()=>verifyReviewedF12SourceBridge({...good,...x}),
  /F12 RELEASE STOP/);
const rejectTail=(x)=>assert.throws(()=>verifyF12ReviewedTail({...evidence,...x}),
  /F12 RELEASE STOP/);
test("F12 exactly pins live source, one app merge and a sole policy merge",()=>{
  assert.equal(isExactF12MainPrefix(good),true);
  assert.equal(verifyReviewedF12SourceBridge(good).verifiedHistoricalPRs,1);
  reject({baseline:{sourceSha:"a".repeat(40)}});
  reject({firstParentShas:[F12_APP_MERGE,"a".repeat(40),finalMain]});
  reject({firstParentShas:["a".repeat(40),finalMain]});
  reject({segments:[]});
  reject({segments:[segment,segment]});
});
test("F12 admits no other PR, source file, missing CI or false review claim",()=>{
  reject({segments:[{...segment,verifiedPRGates:false}]});
  reject({segments:[{...segment,verifiedMainCI:false}]});
  reject({segments:[{...segment,verifiedF12ReviewedTail:false}]});
  reject({segments:[{...segment,verifiedReview:true}]});
  reject({segments:[{...segment,pr:{...appPr,head:{...appPr.head,
    sha:"a".repeat(40)}}}]});
  reject({segments:[{...segment,changes:[
    ...segment.changes,{path:"apps/ulc-linz/migrations/admin.sql",status:"A"}]}]});
  reject({segments:[{...segment,verifiedCancelledCI:true}]});
  reject({finalChanges:[...good.finalChanges,
    {path:".github/workflows/ci.yml",status:"M"}]});
  reject({finalChanges:good.finalChanges.slice(1)});
  reject({finalPr:{...finalPr,head:{...finalPr.head,sha:"broken"}}});
});
test("F12 after-review delta must be exactly two tests and one message",()=>{
  assert.equal(verifyF12ReviewedTail(evidence),true);
  rejectTail({issueComments:[]});
  rejectTail({issueComments:[botReport(F12_FINAL_HEAD)]});
  rejectTail({issueComments:[botReport(F12_REVIEWED_HEAD,true)]});
  rejectTail({tail:{...tail,ahead_by:2}});
  rejectTail({tail:{...tail,commits:[{...tail.commits[0],
    parents:[{sha:"a".repeat(40)}]}]}});
  rejectTail({tail:{...tail,files:[...tail.files,
    {filename:"apps/ulc-linz/worker/auth.ts",status:"modified",changes:3}]}});
  rejectTail({tail:{...tail,files:tail.files.map(x=>x.filename.endsWith("/ui.ts")
    ?{...x,changes:3}:x)}});
  rejectTail({tail:{...tail,files:tail.files.map(x=>x.filename.endsWith("/ui.ts")
    ?{...x,patch:"@@ altered logic @@"}:x)}});
  rejectTail({comments:[{original_commit_id:F12_FINAL_HEAD}]});
  rejectTail({reviews:[{state:"CHANGES_REQUESTED"}]});
});
