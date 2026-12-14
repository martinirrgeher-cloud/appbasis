/**
 * Single-use F1.2/F1.3 signed-source admission.
 * This never makes protected worker/ui.ts a generically safe source file.
 * No cloud/provider write can occur here.
 */
export const F12_SIGNED_LIVE="9789e44f6b7e336356347c741438ae45458e9b7c";
export const F12_APP_MERGE="84339673d7702c9c9dd865f7bb952722b3e274e4";
export const F12_REVIEWED_HEAD="58fd46e120f8972e532201fc85dcfdb5dea65a21";
export const F12_FINAL_HEAD="e372257c0421875b579416f7363de0fab74d0163";
export const F12_APP_CHANGES=Object.freeze([
  ["apps/ulc-linz/test/f1-save-state-clarity.test.ts","M"],
  ["apps/ulc-linz/test/p07-background-attendance-navigation.test.ts","M"],
  ["apps/ulc-linz/test/u12-ui.test.ts","M"],
  ["apps/ulc-linz/worker/training-blocks-ui.ts","M"],
  ["apps/ulc-linz/worker/training-documentation-ui.ts","M"],
  ["apps/ulc-linz/worker/training-plan-persistence-controller-script.ts","M"],
  ["apps/ulc-linz/worker/training-plans-ui.ts","M"],
  ["apps/ulc-linz/worker/u12-ui.ts","M"],
  ["apps/ulc-linz/worker/ui.ts","M"],
]);
export const F12_TAIL_CHANGES=Object.freeze([
  ["apps/ulc-linz/test/p07-background-attendance-navigation.test.ts","modified",23],
  ["apps/ulc-linz/test/u12-ui.test.ts","modified",5],
  ["apps/ulc-linz/worker/ui.ts","modified",2],
]);
export const F12_POLICY_CHANGES=Object.freeze([
  ["docs/ulc-linz/F12-F13-RELEASE-ADMISSION.md","A"],
  ["tooling/ulc-linz-f12-reviewed-admission.mjs","A"],
  ["tooling/ulc-linz-f12-reviewed-admission.test.mjs","A"],
  ["tooling/ulc-linz-production-only-release.mjs","M"],
  ["tooling/ulc-linz-release-v2-admission.mjs","M"],
  ["tooling/ulc-linz-release-v2-admission.test.mjs","M"],
]);
const SHA=/^[a-f0-9]{40}$/;
const must=(v,s)=>{if(!v)throw Error("F12 RELEASE STOP: "+s);};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const sorted=changes=>Array.isArray(changes)?changes.map(x=>[x.path,x.status])
  .sort((a,b)=>a[0].localeCompare(b[0])):null;
export function isExactF12MainPrefix({baseline,firstParentShas,mainSha}={}){
  return baseline?.sourceSha===F12_SIGNED_LIVE&&SHA.test(mainSha||"")&&
    mainSha!==F12_APP_MERGE&&Array.isArray(firstParentShas)&&
    firstParentShas.length===2&&firstParentShas[0]===F12_APP_MERGE&&
    firstParentShas[1]===mainSha;
}
/** Review was on the pinned original HEAD, not on the final HEAD.
 * Permit only the exact one-commit follow-up affecting two retained test
 * fixtures and a single text line. Do not label the final HEAD "reviewed". */
export function verifyF12ReviewedTail({pr,reviews,comments,issueComments,tail}={}){
  must(pr?.number===980&&pr.merged===true&&
    pr.merge_commit_sha===F12_APP_MERGE&&pr.head?.sha===F12_FINAL_HEAD&&
    typeof pr.merged_at==="string","corrected #980 PR identity drift");
  must(Array.isArray(reviews)&&reviews.length<100&&
    !reviews.some(x=>x.state==="CHANGES_REQUESTED")&&
    Array.isArray(comments)&&comments.length<100&&
    comments.every(x=>SHA.test(x.original_commit_id||"")&&
      x.original_commit_id!==F12_FINAL_HEAD)&&
    Array.isArray(issueComments)&&issueComments.length<100,
    "historical review inventory missing or not clean");
  const reports=issueComments.filter(x=>
    x.user?.login==="chatgpt-codex-connector[bot]"&&
    typeof x.body==="string"&&x.body.includes("<!-- codex-review-state:v1 "));
  let state;
  try{
    const token=reports.at(-1)?.body.match(/<!-- codex-review-state:v1 ([^\n]*?) -->/);
    state=JSON.parse(token?.[1]||"").code_review;
  }catch{state=null;}
  must(state?.commit_sha===F12_REVIEWED_HEAD&&
    state.status==="completed"&&state.has_any_findings===false&&
    state.has_unresolved_findings===false,
    "latest original-head bot review must be clean");
  must(tail?.status==="ahead"&&tail.ahead_by===1&&tail.behind_by===0&&
    tail.total_commits===1&&Array.isArray(tail.commits)&&
    tail.commits.length===1&&tail.commits[0]?.sha===F12_FINAL_HEAD&&
    tail.commits[0]?.parents?.length===1&&
    tail.commits[0]?.parents?.[0]?.sha===F12_REVIEWED_HEAD&&
    Array.isArray(tail.files)&&tail.files.length===F12_TAIL_CHANGES.length,
    "post-review commits or ancestry differ");
  const files=tail.files.map(x=>[x.filename,x.status,x.changes])
    .sort((a,b)=>a[0].localeCompare(b[0]));
  must(same(files,F12_TAIL_CHANGES),"post-review file/line inventory differs");
  const ui=tail.files.find(x=>x.filename==="apps/ulc-linz/worker/ui.ts");
  must(typeof ui?.patch==="string"&&
    ui.patch.includes('-      ". Änderungen bitte im betroffenen Bereich prüfen.";')&&
    ui.patch.includes('+      ". Zurückwechseln und Änderungen im betroffenen Bereich prüfen.";'),
    "the only non-test correction must be exact UI message wording");
  return true;
}
export function verifyReviewedF12SourceBridge({
  baseline,mainSha,firstParentShas,segments,finalChanges,finalPr,
}={}){
  must(isExactF12MainPrefix({baseline,firstParentShas,mainSha}),
    "signed previous release or first-parent main chain changed");
  must(Array.isArray(segments)&&segments.length===1,
    "only #980 may precede the final reviewed admission PR");
  const s=segments[0],p=s?.pr;
  must(s?.previousSha===F12_SIGNED_LIVE&&
    p?.number===980&&p.merged===true&&typeof p.merged_at==="string"&&
    p.merge_commit_sha===F12_APP_MERGE&&p.base?.ref==="main"&&
    p.head?.sha===F12_FINAL_HEAD&&
    p.head?.repo?.full_name==="martinirrgeher-cloud/appbasis"&&
    p.head?.repo?.owner?.login==="martinirrgeher-cloud"&&
    p.user?.login==="martinirrgeher-cloud"&&
    s.verifiedPRGates===true&&s.verifiedMainCI===true&&
    (s.verifiedReview===true||s.verifiedF12ReviewedTail===true)&&
    !(s.verifiedReview===true&&s.verifiedF12ReviewedTail===true)&&
    s.verifiedCancelledCI!==true&&s.verifiedKnownP1!==true&&
    s.verifiedKnownF11Finding!==true&&
    same(sorted(s.changes),F12_APP_CHANGES),
    "source #980 scope, CI or narrowly bounded review invalid");
  must(same(sorted(finalChanges),F12_POLICY_CHANGES),
    "final admission PR altered unapproved runtime/schema/workflow");
  must(finalPr?.merged===true&&typeof finalPr.merged_at==="string"&&
    finalPr.merge_commit_sha===mainSha&&finalPr.base?.ref==="main"&&
    SHA.test(finalPr.head?.sha||"")&&
    finalPr.head?.repo?.full_name==="martinirrgeher-cloud/appbasis"&&
    finalPr.head?.repo?.owner?.login==="martinirrgeher-cloud"&&
    finalPr.user?.login==="martinirrgeher-cloud",
    "final independently reviewed policy PR identity invalid");
  return Object.freeze({version:1,
    sourceMode:"one-time-reviewed-F12-F13-ui-admission",
    lastLiveSource:F12_SIGNED_LIVE,latestSource:mainSha,
    verifiedHistoricalPRs:1,noProviderMutation:true,strictSourceReview:true});
}
