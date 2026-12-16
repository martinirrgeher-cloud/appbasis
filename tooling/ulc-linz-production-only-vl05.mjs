/**
 * VL05 exact, one-time reviewed CRITICAL source chain.
 * No general protected-source exception, no SQL execution, no provider write.
 * Historical review failures remain failures, with an independently reviewed fix.
 */
export const VL05_LIVE_BASE="9789e44f6b7e336356347c741438ae45458e9b7c";
export const VL05_CHAIN=Object.freeze([
  Object.freeze({pr:980,merge:"84339673d7702c9c9dd865f7bb952722b3e274e4",head:"e372257c0421875b579416f7363de0fab74d0163"}),
  Object.freeze({pr:982,merge:"d755bbfc99230e6d03ff3907c2f8610cc3502d47",head:"5dc0de1934f17b5e440d0001fb2f922f9daa0705"}),
  Object.freeze({pr:983,merge:"3e9b04cefbf981c2ce2e940360907c2e26a46942",head:"35d762717d7c836dc28b0193802dd87398b44fc5"}),
]);
export const VL05_F1_REVIEWED_HEAD="58fd46e120f8972e532201fc85dcfdb5dea65a21";
export const VL05_MODE="one-time-reviewed-VL05-additive-schema-worker-first";
const MIGRATION="apps/ulc-linz/migrations/0019_ulc_linz_video_measurements.sql";
const SHA=/^[a-f0-9]{40}$/;
const must=(v,s)=>{if(!v)throw Error("VL05 RELEASE STOP: "+s);};
const ordered=xs=>Array.isArray(xs)?xs.map(x=>({path:x.path,status:x.status})).sort((a,b)=>a.path.localeCompare(b.path)):null;
const eq=(a,b)=>JSON.stringify(ordered(a))===JSON.stringify(ordered(b));
const mod=path=>({path,status:"M"}),add=path=>({path,status:"A"});
export const VL05_F1_REVIEW_DELTA=Object.freeze([
  mod("apps/ulc-linz/test/p07-background-attendance-navigation.test.ts"),
  mod("apps/ulc-linz/test/u12-ui.test.ts"),
  mod("apps/ulc-linz/worker/ui.ts"),
]);
export const VL05_REPAIR_PATHS=Object.freeze([
  mod("apps/ulc-linz/test/videolab-postgres.postgres.e2e.test.ts"),
  add("apps/ulc-linz/test/videolab-session-isolation.test.ts"),
  mod("apps/ulc-linz/test/videolab-sync.test.ts"),
  mod("apps/ulc-linz/worker/ui.ts"),
  mod("apps/ulc-linz/worker/videolab-catalog-ui.ts"),
  mod("apps/ulc-linz/worker/videolab-http.ts"),
  mod("apps/ulc-linz/worker/videolab-postgres.ts"),
  mod("apps/ulc-linz/worker/videolab-ui.ts"),
]);
export const VL05_FINAL_PATHS=Object.freeze([
  add("docs/ulc-linz/VL05-PRODUCTION-ACTIVATION.md"),
  mod("tooling/ulc-linz-production-only-release.mjs"),
  add("tooling/ulc-linz-production-only-vl05.mjs"),
  add("tooling/ulc-linz-production-only-vl05.test.mjs"),
  mod("tooling/ulc-linz-release-v2-admission.mjs"),
  mod("tooling/ulc-linz-release-v2-admission.test.mjs"),
]);
const trusted=p=>p?.merged===true&&typeof p.merged_at==="string"&&p.base?.ref==="main"&&
  p.head?.repo?.full_name==="martinirrgeher-cloud/appbasis"&&
  p.head.repo.owner?.login==="martinirrgeher-cloud"&&p.user?.login==="martinirrgeher-cloud";
const exact=(pr,i)=>trusted(pr)&&pr.number===VL05_CHAIN[i].pr&&
  pr.merge_commit_sha===VL05_CHAIN[i].merge&&pr.head.sha===VL05_CHAIN[i].head;
const inventory=xs=>Array.isArray(xs)&&xs.length<100;
function reviewState(issueComments){
  must(inventory(issueComments),"review summary inventory incomplete");
  const latest=issueComments.filter(x=>x.user?.login==="chatgpt-codex-connector[bot]"&&
    typeof x.body==="string"&&x.body.includes("<!-- codex-review-state:v1 ")).at(-1);
  try{return JSON.parse(latest?.body.match(/<!-- codex-review-state:v1 ([^\n]*?) -->/)?.[1]||"").code_review;}
  catch{return null;}
}
export function isExactVl05Chain({baseline,compare,mainSha}={}){
  return baseline?.sourceSha===VL05_LIVE_BASE&&SHA.test(mainSha||"")&&
    compare?.status==="ahead"&&compare.total_commits===4&&
    Array.isArray(compare.commits)&&compare.commits.length===4&&
    VL05_CHAIN.every((x,i)=>compare.commits[i]?.sha===x.merge)&&
    compare.commits[3]?.sha===mainSha&&!VL05_CHAIN.some(x=>x.merge===mainSha);
}
/** Read the pinned historical objects from GitHub compare, not from local
 * Git: a squash merge and deleted PR branch need not retain those objects
 * in a full-depth checkout. Exactly one direct child, exact base, complete
 * three-file delta, and no rename or unexpected status are accepted. */
export function readVl05F1Compare(compare){
  const reviewed=VL05_F1_REVIEWED_HEAD,head=VL05_CHAIN[0].head;
  must(compare?.status==="ahead"&&compare.ahead_by===1&&compare.behind_by===0&&
    compare.total_commits===1&&compare.base_commit?.sha===reviewed&&
    compare.merge_base_commit?.sha===reviewed&&
    Array.isArray(compare.commits)&&compare.commits.length===1&&
    compare.commits[0]?.sha===head&&
    Array.isArray(compare.commits[0].parents)&&compare.commits[0].parents.length===1&&
    compare.commits[0].parents[0]?.sha===reviewed&&
    Array.isArray(compare.files)&&compare.files.length===3&&
    compare.files.every(x=>x.status==="modified"&&typeof x.filename==="string"&&
      x.previous_filename===undefined),
    "#980 historical GitHub compare missing, ambiguous or incomplete");
  const delta=compare.files.map(x=>({path:x.filename,status:"M"}));
  must(eq(delta,VL05_F1_REVIEW_DELTA),"#980 exact historical compare paths differ");
  return {delta,parents:[head,reviewed]};
}
/** #980's bot reviewed the previous head. Its single immutable follow-up
 * changes only two test fixtures and one German status message (1 line).
 * This is not a fabricated final-head bot review. Any other delta fails. */
export function verifyVl05F1Review({pr,reviews,comments,issueComments,delta,parents}={}){
  const s=reviewState(issueComments);
  must(exact(pr,0)&&inventory(reviews)&&!reviews.some(x=>x.state==="CHANGES_REQUESTED")&&
    inventory(comments)&&comments.length===0&&
    s?.commit_sha===VL05_F1_REVIEWED_HEAD&&s.status==="completed"&&
    s.has_any_findings===false&&s.has_unresolved_findings===false&&
    Array.isArray(parents)&&parents.length===2&&parents[0]===VL05_CHAIN[0].head&&
    parents[1]===VL05_F1_REVIEWED_HEAD&&eq(delta,VL05_F1_REVIEW_DELTA),
    "#980 earlier clean review or exact message/test-only follow-up differs");
  return true;
}
/** Keep #982's genuine P1/P2 findings as immutable unresolved history.
 * Only clean, exact #983 plus all current CI may remediate the chain. */
export function verifyVl05KnownFindings({pr,reviews,comments,issueComments}={}){
  const s=reviewState(issueComments);
  const known=[
    [4919854073,"apps/ulc-linz/worker/videolab-postgres.ts","Revalidate account security state for existing sync grants"],
    [4919854083,"apps/ulc-linz/worker/videolab-ui.ts","Discard statistics responses from previous login sessions"],
  ];
  must(exact(pr,1)&&inventory(reviews)&&!reviews.some(x=>x.state==="CHANGES_REQUESTED")&&
    inventory(comments)&&comments.length===known.length&&
    known.every(([id,path,title])=>comments.some(x=>x.id===id&&x.path===path&&
      x.original_commit_id===VL05_CHAIN[1].head&&x.user?.login==="chatgpt-codex-connector[bot]"&&
      x.body?.includes(title)&&x.body?.includes("<!-- codex-code-review-finding:v1 -->")))&&
    s?.commit_sha===VL05_CHAIN[1].head&&s.status==="completed"&&
    s.has_any_findings===true&&s.has_unresolved_findings===true,
    "#982 P1/P2 immutable review evidence differs");
  return true;
}
export function verifyVl05ReviewedChain({baseline,compare,mainSha,segments,finalChanges,finalPr,changes}={}){
  must(isExactVl05Chain({baseline,compare,mainSha})&&
    Array.isArray(segments)&&segments.length===VL05_CHAIN.length,
    "signed base or exact predecessor history differs");
  let previous=VL05_LIVE_BASE;
  for(let i=0;i<segments.length;i++){
    const s=segments[i];
    must(s?.previousSha===previous&&exact(s.pr,i)&&
      s.verifiedPRGates===true&&s.verifiedMainCI===true&&
      Array.isArray(s.changes)&&s.changes.length>0&&s.changes.length<=90&&
      (i===0?s.verifiedVl05F1===true&&s.verifiedReview===false:
       i===1?s.verifiedVl05Findings===true&&s.verifiedReview===false:
       s.verifiedReview===true&&eq(s.changes,VL05_REPAIR_PATHS)),
      "predecessor proof incomplete: #"+VL05_CHAIN[i].pr);
    previous=VL05_CHAIN[i].merge;
  }
  must(trusted(finalPr)&&finalPr.merge_commit_sha===mainSha&&
    SHA.test(finalPr.head?.sha||"")&&eq(finalChanges,VL05_FINAL_PATHS),
    "final policy must be the exact six-file source-only change");
  must(Array.isArray(changes)&&changes.length>=85&&changes.length<=100&&
    changes.filter(x=>x.path.endsWith(".sql")).length===1&&
    changes.some(x=>x.path===MIGRATION&&x.status==="A")&&
    changes.every(x=>/^[AM]$/.test(x.status)&&!x.path.includes("..")&&
      !x.path.startsWith(".github/workflows/")),
    "unexpected SQL, deletion or workflow changes in VL05 release");
  return Object.freeze({sourceMode:VL05_MODE,noProviderMutation:true,strictSourceReview:true});
}
/** Runtime role + exact v19/v20 metadata. 70 is permitted only with ZERO
 * VideoLab schema objects; 73 requires all eleven canonical objects and
 * the shared full v20 ACL/trigger/FK/index proof, including backup SELECT. */
export function permanentProductionDbShape(row,{workerFirst=false,f3WorkerFirst=false}={}){
  if(row?.database!=="neondb"||row.role!=="ulc_linz_application"||
    row.options!==true||row.rules!==true||row.exceptions!==true||
    row.opt_insert!==true||row.opt_delete!==true)return null;
  // F3 must deploy against exact v21, before the separately authorized
  // additive v22 migration. No partial statistics schema can pass.
  const statisticsAbsent=row.statistics_ready==null&&row.statistics_backup_ready!==true;
  // AP5.1: no arbitrary extra relation, partial schema or widened ACL.
  const profilesAbsent=row.role_profiles_ready==null&&row.role_profiles_backup_ready!==true;
  if(!profilesAbsent){
    return !workerFirst&&!f3WorkerFirst&&row.tables===76&&row.video_objects===11&&
      row.video_ready===true&&row.video_backup_ready===true&&row.selection_exists===true&&
      row.selection_ready===true&&row.selection_backup_ready===true&&row.statistics_ready===true&&
      row.statistics_backup_ready===true&&row.role_profiles_ready===true&&row.role_profiles_backup_ready===true?76:null;
  }
  if(f3WorkerFirst){
    return !workerFirst&&row.tables===74&&row.video_objects===11&&row.video_ready===true&&
      row.video_backup_ready===true&&row.selection_exists===true&&row.selection_ready===true&&
      row.selection_backup_ready===true&&statisticsAbsent?74:null;
  }
  if(row.tables===70&&row.video_objects===0&&row.video_ready===false&&row.selection_exists!==true&&row.selection_ready!==true&&statisticsAbsent)return 70;
  if(!workerFirst&&row.video_objects===11&&row.video_ready===true&&row.video_backup_ready===true){
    if(row.tables===73&&row.selection_exists!==true&&row.selection_ready!==true&&statisticsAbsent)return 73;
    if(row.tables===74&&row.selection_exists===true&&row.selection_ready===true&&row.selection_backup_ready===true&&statisticsAbsent)return 74;
    if(row.tables===75&&row.selection_exists===true&&row.selection_ready===true&&row.selection_backup_ready===true&&row.statistics_ready===true&&row.statistics_backup_ready===true)return 75;
  }
  return null;
}
