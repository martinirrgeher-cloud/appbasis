/** AP18 one-time calendar release. No general critical-path exemption.
 * The two temporary workflow additions and their retirement are immutable
 * historical evidence, NOT independently reviewed PRs. Their exact net
 * removal and empty review inventories are checked separately, and the
 * combined final policy + calendar PR must have a genuine clean bot review.
 */
import {permanentProductionDbShape} from "./ulc-linz-production-only-vl05.mjs";

const SHA=/^[a-f0-9]{40}$/;
const must=(ok,why)=>{if(!ok)throw Error("AP18 admission STOP: "+why);};
const repo="martinirrgeher-cloud/appbasis";
export const AP18_MODE="reviewed-ap18-calendar-v26";
export const AP18_BRANCH="ap18-calendar-source";
export const AP18_BASE=Object.freeze({
  sourceSha:"06f9fb925fdeb4672247888287c79a6b071463ba",
  productionVersion:"a3efe11d-a003-4878-a76a-3a9d9916979b",
  deploymentReceiptId:8721472156,runId:50760867740,
  environment:"ulc-linz-production-only-evidence",
});
const paths=lines=>Object.freeze(lines.trim().split("\n").map(line=>Object.freeze({
  status:line[0],path:line.slice(2),
})));
const inventory=".github/workflows/ap18-branch-inventory.yml";
const cleanup=".github/workflows/ap18-branch-cleanup.yml";
export const AP18_HISTORY=Object.freeze([
  {number:1032,branch:"ap15/v26-k2-restore-admission",sha:"f5050d93e1b548cf2e2108be3dd7075e60d4f6e2",head:"f57e76ec90483c1cd83dbde7ad6af5523280bed7",tree:"9c53e0208719a3779c2504dd901a5156aea6fafd",
    changes:paths(`M tooling/ULC-LINZ-RELEASE.md
A tooling/ulc-linz-ap15-restore-shape.mjs
M tooling/ulc-linz-k2-backup-plan.mjs
M tooling/ulc-linz-k2-backup-plan.test.mjs
M tooling/ulc-linz-k2-restore-integrity.postgres.test.mjs`)},
  {number:1033,branch:"ap18/branch-inventory",sha:"75186f2139c73553a211de98f90a59baeb65bf1b",head:"9d3f1280dc4a8133ebf9deeb20537c8c2e3b0c98",tree:"98af2cd329e093463ad9899d9a746b04595f3bb8",changes:paths("A "+inventory)},
  {number:1034,branch:"ap18/branch-cleanup",sha:"1f301b97f73dddee5a7e85e2a64cfac5115d5373",head:"65fdb8ffed05d8d3518a29940b22f4bc674994ff",tree:"4c31d25509bc0b65322fd110b01c2381d8dc746f",changes:paths("A "+cleanup)},
  {number:1035,branch:"ap18/docs-workflow-cleanup",sha:"3623f92f0ca35db57eab294136d5d0eb7580a1c4",head:"35a6d207d5efb55dbfc637027d79c2c94e99c027",tree:"b84827cc5f93cf8f83259a3f3ee029d4e369bb00",changes:paths("D "+cleanup+"\nD "+inventory+"\nM CURRENT-GATE.md")},
].map(Object.freeze));
export const AP18_PARENT=AP18_HISTORY.at(-1).sha;
export const AP18_CALENDAR_HEAD="10d27a74400e48483ef314236849a85c0b3fe855";
export const AP18_CALENDAR_TREE="58ddda06de2fe954424bb1acad399e4d70f9e363";
export const AP18_APP_TREE="a5fe755fef51100137ee950cdb1ab5a57b9e9486";
const calendarPaths=paths(`M apps/ulc-linz/test/anw03-attendance-requests.test.ts
M apps/ulc-linz/test/p03-live-training-session-actor-permission.postgres.e2e.test.ts
M apps/ulc-linz/test/registration-calendar-http.test.ts
M apps/ulc-linz/test/u12-content-matrix.test.ts
M apps/ulc-linz/test/u12-ui.test.ts
M apps/ulc-linz/worker/index.ts
M apps/ulc-linz/worker/postgres.ts
M apps/ulc-linz/worker/registration-calendar-http.ts
M apps/ulc-linz/worker/registration-calendar-ui.ts
A apps/ulc-linz/worker/scoped-registration-calendar.ts
M apps/ulc-linz/worker/training-session-postgres.ts
M apps/ulc-linz/worker/training-session-write-actor.ts
M apps/ulc-linz/worker/training-write-http-error.ts
M apps/ulc-linz/worker/u12-ui.ts
M apps/ulc-linz/worker/ui.ts
M tooling/ulc-linz-g02-browser-smoke.test.mjs`);
export const AP18_POLICY_PATHS=paths(`M tooling/ULC-LINZ-RELEASE.md
M tooling/ulc-linz-production-only-ap13.mjs
A tooling/ulc-linz-production-only-ap18.mjs
M tooling/ulc-linz-production-only-release.mjs
M tooling/ulc-linz-release-v2-admission.mjs
M tooling/ulc-linz-release-v2-admission.test.mjs`);
export const AP18_FINAL_PATHS=Object.freeze([...calendarPaths,...AP18_POLICY_PATHS]);
export const AP18_CUMULATIVE_PATHS=Object.freeze([
  ...AP18_HISTORY[0].changes.filter(x=>x.path!=="tooling/ULC-LINZ-RELEASE.md"),
  ...paths("M CURRENT-GATE.md"),...AP18_FINAL_PATHS,
]);
export const ap18ExactPaths=(a,b)=>Array.isArray(a)&&a.length===b.length&&
  JSON.stringify(a.map(x=>x.status+"\t"+x.path).sort())===
  JSON.stringify(b.map(x=>x.status+"\t"+x.path).sort());
const samePr=(pr,pin)=>pr?.number===pin.number&&pr.merged===true&&
  typeof pr.merged_at==="string"&&pr.merge_commit_sha===pin.sha&&
  pr.user?.login==="martinirrgeher-cloud"&&pr.base?.ref==="main"&&
  pr.head?.ref===pin.branch&&pr.head.sha===pin.head&&
  pr.head.repo?.full_name===repo&&pr.head.repo.owner?.login==="martinirrgeher-cloud";
export function isAp18RetiredHistory({pr,previousSha,changes,reviews,comments,issueComments}={}){
  const i=AP18_HISTORY.findIndex(x=>x.number===pr?.number);
  return i>0&&samePr(pr,AP18_HISTORY[i])&&previousSha===AP18_HISTORY[i-1].sha&&
    ap18ExactPaths(changes,AP18_HISTORY[i].changes)&&
    [reviews,comments,issueComments].every(x=>Array.isArray(x)&&x.length===0);
}
export function verifyAp18Chain({baseline,mainSha,pr,compare,changes,confirmation,evidence}={}){
  must(Object.entries(AP18_BASE).every(([k,v])=>baseline?.[k]===v)&&SHA.test(mainSha||"")&&
    confirmation==="ULC-PRODUCTION-ONLY-APPROVED:"+mainSha&&
    samePr(pr,{number:1036,branch:AP18_BRANCH,sha:mainSha,head:pr?.head?.sha})&&
    SHA.test(pr.head.sha)&&pr.head.sha!==AP18_CALENDAR_HEAD&&
    compare?.status==="ahead"&&compare.total_commits===5&&compare.commits?.length===5,
    "signed receipt, exact final PR or critical SHA GO drift");
  const chain=[...AP18_HISTORY.map(x=>x.sha),mainSha];
  must(compare.commits.every((x,i)=>x.sha===chain[i]&&x.parents?.length===1&&
    x.parents[0].sha===(i===0?AP18_BASE.sourceSha:chain[i-1])),
    "exact linear five-squash ancestry required");
  must(evidence?.verifiedFinalPRGates===true&&evidence.finalPolicyRequired===true&&
    evidence.verifiedFinalSourceTree===true&&evidence.verifiedCalendarTree===true&&
    evidence.reviewBase===AP18_PARENT&&evidence.squashParent===AP18_PARENT&&
    evidence.uniqueFinalPR===true&&evidence.verifiedOwnerContract===true&&
    ap18ExactPaths(evidence.finalChanges,AP18_FINAL_PATHS)&&
    ap18ExactPaths(changes,AP18_CUMULATIVE_PATHS),"final reviewed source, policy or inventory drift");
  must(evidence.segments?.length===4&&evidence.segments.every((s,i)=>{
    const pin=AP18_HISTORY[i];
    return samePr(s.pr,pin)&&s.previousSha===(i===0?AP18_BASE.sourceSha:chain[i-1])&&
      s.tree===pin.tree&&ap18ExactPaths(s.changes,pin.changes)&&
      s.verifiedSourceTree===true&&s.verifiedPRGates===true&&s.verifiedMainCI===true&&
      (i===0?s.verifiedReview===true:s.verifiedRetiredHistory===true&&s.verifiedReview===false);
  }),"exact historical K2 review or retired-workflow evidence missing");
  // The caller MUST still enforce genuine final bot review + Main CI.
  return true;
}

/** Preserve the V24/V25 baseline predicates: only the exact additional V26
 * pair, independently proven by the full live schema + ACL checks, can
 * map a 78-table row to the prior 76-table structure. No other release mode
 * accepts 78 through this function. */
export function ap18ProductionDbShape(row,proof){
  if(row?.tables!==78||proof?.schema!==true||proof.structure!==true||
    proof.capabilities!==true||proof.exactAcl!==true||proof.calendar!==true||
    proof.ownerInventory!==true)return null;
  return permanentProductionDbShape({...row,tables:76})===76?78:null;
}
