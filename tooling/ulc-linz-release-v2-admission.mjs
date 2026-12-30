import {assertV28NotGenericallyAdmitted} from "./ulc-linz-v28-source-fence.mjs";
import {V27_MODE,verifyV27Admission} from "./ulc-linz-production-only-v27.mjs";
/**
 * V2 admission: one independently reviewed squash PR since the last signed
 * Production release. This is pure; GitHub/Cloudflare calls are in the runner.
 * No new release manifest, no database or provider write.
 */
import {AP18_MODE,verifyAp18Chain} from "./ulc-linz-production-only-ap18.mjs";
import {createHash} from "node:crypto";
import {classifyReleaseChanges} from "./appbasis-release-v2-risk.mjs";
import {verifyAp20ReviewAdmission,verifyAp20Decision,AP20_LEDGER_SHA,hasAp20Intent,isAp20ReviewablePath,isAp20DeployablePath} from "./ulc-linz-production-only-ap20.mjs";
import {AP12_MODE,ap12Docs,verifyAp12Recovery} from "./ulc-linz-production-only-ap12.mjs";
import {OPS_MODE,verifyReviewedOpsChain,REVIEWED_UI_PATH,verifiedUiComposition,exactCriticalGo} from "./ulc-linz-production-only-maintenance.mjs";
import {verifyReviewedRetirementBridge} from "./ulc-linz-v2-reviewed-retirement-bridge.mjs";
import {verifyReviewedF11CumulativeBridge}
  from "./ulc-linz-f11-reviewed-cumulative-bridge.mjs";
import {verifyVl05ReviewedChain} from "./ulc-linz-production-only-vl05.mjs";
import {isExactVl06Release,VL06_MODE} from "./ulc-linz-production-only-vl06.mjs";
import {verifyF3ReviewedChain,F3_MODE,verifyF31RetryChain,F31_RETRY_MODE} from "./ulc-linz-production-only-f3.mjs";
import {verifyF2ReviewedChain,F2_MODE} from "./ulc-linz-production-only-f2.mjs";
import {verifyReusableAdditive,verifyV23Bootstrap,V23_BOOTSTRAP_MODE,verifyV24Bootstrap,V24_BOOTSTRAP_MODE,ADDITIVE_DECLARATION} from "./ulc-linz-production-only-additive.mjs";
// B35: historical one-off B14–B25 source-admission exceptions retired.
// Immutable signed production receipts, reviewed PRs and V2 CI remain mandatory.
const SHA=/^[a-f0-9]{40}$/;
const VERSION=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const fail=reason=>{throw Error("ULC RELEASE V2 STOP: "+reason);};
const must=(condition,reason)=>{if(!condition)fail(reason);};
const uniqueSorted=values=>Array.isArray(values)&&values.length>0&&
  JSON.stringify(values)===JSON.stringify([...new Set(values)].sort());
// Central request routing, SQL connection and bootstrap are authorization-
// sensitive even when their filenames contain no auth/security keyword.
const PROTECTED_RUNTIME=Object.freeze(new Set([
  "apps/ulc-linz/worker/app.ts",
  "apps/ulc-linz/worker/index.ts",
  "apps/ulc-linz/worker/postgres.ts",
  "apps/ulc-linz/worker/ui.ts",
  "apps/ulc-linz/worker/preview.ts",
  "apps/ulc-linz/worker/lifecycle.ts",
  "apps/ulc-linz/worker/retention.ts",
  "apps/ulc-linz/worker/canonical-protected.ts",
  "apps/ulc-linz/worker/production-protected.ts",
]));
// A component filename can hide identity/ACL or high-privacy logic even
// when it lives under /worker or a functional module source directory.
// Keep these security boundaries on the separately reviewed critical path.
const SENSITIVE_COMPONENT=/(^|[\\/._-])(?:admin|provisioning|provision|protected|private|privacy|erasure|delete|deletion|recovery|restore|retention|policy|scope|security|session|auth|access|login|credentials?|identity|rls|acl|roles?|permissions?|backup|guard|owner|operator|actor|preview|production|release|deploy|audit)([\\/._-]|$)/i;
const safePath=path=>typeof path==="string"&&
  !SENSITIVE_COMPONENT.test(path)&&
  !path.includes("data-export")&&
  !PROTECTED_RUNTIME.has(path)&&
  !/(^|\/)(?:migrations?|secrets?|proposals?|private)(\/|$)/i.test(path)&&
  !/(^|\/)\.env(?:\.|$)/i.test(path)&&
  !/\.(?:sql|key|pem|p12|toml|jsonc?)$/i.test(path)&&
  !/(^|\/)(?:auth(?:entication|orization|orize)?|login|sessions?|identity|permissions?|roles?|acl|rls|secrets?|security|access|credentials?)(?:[./_-]|$)/i.test(path)&&
  !/wrangler/i.test(path)&&
  (/^apps\/ulc-linz\/(?:worker|test)\/[a-zA-Z0-9_./-]+\.(?:ts|tsx|js|mjs)$/.test(path)||
   /^modules\/(?:exercise-catalog|athletes|training-blocks|training-plans)\/(?:src|test)\/[a-zA-Z0-9_./-]+\.(?:ts|tsx|js|mjs)$/.test(path)||
   /^docs\/ulc-linz\/[a-zA-Z0-9_.-]+\.md$/.test(path))&&
  !path.includes("//")&&!path.split("/").includes("..");
// Exact existing process-only Markdown, not arbitrary docs/, AGENTS,
// release contracts, new files, renames, deletions or executable paths.
// The runner must separately prove unchanged regular-blob mode and
// equality of the complete reviewed and squashed change inventory.
const INERT_DOCS=new Set([
  ".github/PULL_REQUEST_TEMPLATE.md",
  "docs/ULC-LINZ-PLUS-DELIVERY.md",
]);
export const isInertDocumentationChanges=changes=>
  Array.isArray(changes)&&changes.length>0&&changes.length<=INERT_DOCS.size&&
  new Set(changes.map(x=>x?.path)).size===changes.length&&
  changes.every(x=>x?.status==="M"&&INERT_DOCS.has(x.path));
// AP17 changes review requirements only. Compare immutable blobs, never PR patches.
export const presentationPath=path=>typeof path==="string"&&!SENSITIVE_COMPONENT.test(path)&&
  !path.includes("..")&&!path.includes("//")&&
  /^apps\/ulc-linz\/(?:src\/[a-zA-Z0-9_./-]+\.css|worker\/[a-z0-9-]+-ui\.ts)$/.test(path);

function layoutOnly(path,before,after){
  if(typeof before!=="string"||typeof after!=="string"||before===after)return false;
  function normalize(source){
    // Deliberately narrow grammar: no strings, comments, escapes, functions,
    // at-rules or nested blocks. Unknown syntax requires independent review.
    let css=source, prefix="", suffix="";
    if(!path.endsWith(".css")){
      const match=/^(\s*export const [A-Z0-9_]+_CSS = \x60)([^\x60]*)(\x60;\s*)$/.exec(source);
      if(!match)return null;
      [,prefix,css,suffix]=match;
    }
    if(!/^[a-zA-Z0-9_ \t\r\n.#,:;{}%+\-]*$/.test(css))return null;
    const rules=/\s*[^{};:]+(?:[:][^{};]+)?\{([^{}]*)\}/gy;
    let pos=0, match;
    while(pos<css.length&&css.slice(pos).trim()){
      rules.lastIndex=pos;
      match=rules.exec(css);
      if(!match)return null;
      for(const declaration of match[1].split(";")){
        if(declaration.trim()&&!/^\s*[a-zA-Z-]+\s*:\s*[a-zA-Z0-9_.#%+\- \t\r\n]+\s*$/.test(declaration))return null;
      }
      pos=rules.lastIndex;
    }
    return prefix+css.replace(/([;{]\s*(?:gap|row-gap|column-gap|padding|border-radius)\s*:\s*)(?:[0-9]|[12][0-9]|3[0-2])px(?=\s*[;}])/g,"$1\x00px")+suffix;
  }
  const normalized=normalize(before);
  return normalized!==null&&normalized===normalize(after);
}

// QA-05: mechanically verified functional UI changes, not a path-based
// exemption. Only finite sorting alternatives on already-authorized lists.
// The digest pins EVERY other byte of the complete existing TS/template file.
// A different file, extra statement, changed filter/ID, escaped syntax or
// previously reviewed surrounding source edit requires independent review.
const FUNCTIONAL_SORT_RULES=Object.freeze({
  "apps/ulc-linz/worker/exercise-catalog-ui.ts":Object.freeze({
    digest:"346602067b479ea4e2b7396ef0ee30f5263929d84f06020c8336c4fdfa1402a3",
    variants:()=>["left","right"].flatMap(first=>["base","accent","case","variant"].flatMap(sensitivity=>["",", numeric: true",", numeric: false"].map(numeric=>`function sortedExerciseCatalogItems(items) {
  return items.slice().sort(
    (left, right) =>
      Number(right.isActive) - Number(left.isActive) ||
      ${first}.name.localeCompare(${first==="left"?"right":"left"}.name, "de", { sensitivity: "${sensitivity}"${numeric} }) ||
      left.id.localeCompare(right.id),
  );
}`))),
  }),
  "apps/ulc-linz/worker/training-blocks-ui.ts":Object.freeze({
    digest:"22781454742fc7d1af82aa00bb176cab750c52bdad825c85cb234bbc31997e5e",
    variants:()=>["left","right"].flatMap(first=>["base","accent","case","variant"].flatMap(sensitivity=>["","\n        numeric: true,","\n        numeric: false,"].map(numeric=>`  filtered
    .slice()
    .sort((left, right) =>
      ${first}.revision.name.localeCompare(${first==="left"?"right":"left"}.revision.name, "de", {
        sensitivity: "${sensitivity}",${numeric}
      }),
    )
    .forEach((block) => {`))),
  }),
});
function functionalSortOnly(path,before,after){
  const rule=Object.hasOwn(FUNCTIONAL_SORT_RULES,path)?FUNCTIONAL_SORT_RULES[path]:null;
  if(!rule||typeof before!=="string"||typeof after!=="string"||before===after||before.length>1024*1024||after.length>1024*1024)return false;
  const normalize=source=>{
    const matching=rule.variants().filter(variant=>source.includes(variant));
    if(matching.length!==1||source.indexOf(matching[0])!==source.lastIndexOf(matching[0]))return null;
    return source.replace(matching[0],"[QA05-PROVEN-SORT]");
  };
  const a=normalize(before),b=normalize(after);
  return a!==null&&a===b&&createHash("sha256").update(a).digest("hex")===rule.digest;
}

export function requiresIndependentReview(changes,sources){
  if(!Array.isArray(changes)||changes.length===0||changes.length>150)return true;
  try{
    if(isInertDocumentationChanges(changes))return false;
    if(classifyReleaseChanges(changes).risk!=="FAST"||
      new Set(changes.map(x=>x.path)).size!==changes.length)return true;
    return !changes.every(({status,path})=>status==="M"&&presentationPath(path)&&
      layoutOnly(path,sources?.[path]?.before,sources?.[path]?.after))&&
      !changes.every(({status,path})=>status==="M"&&presentationPath(path)&&
        functionalSortOnly(path,sources?.[path]?.before,sources?.[path]?.after));
  }catch{return true;}
}
// Operator-authenticated independent external review, NOT a review waiver.
// The immutable squash message pins one exact pre-merge owner attestation.
// Deleting/editing that attestation revokes it; a different comment can never
// replace it without changing the already merged Git commit.
const EXTERNAL_MARKER="<!-- ulc-independent-review:v1 ";
export const hasExternalReviewIntent=rows=>Array.isArray(rows)&&rows.some(c=>
  c?.user?.login==="martinirrgeher-cloud"&&typeof c.body==="string"&&c.body.includes(EXTERNAL_MARKER));
const reviewTimestamp=value=>typeof value==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(value)?Date.parse(value):NaN;
export function externalReviewPin({prNumber,baseSha,headSha,comment}={}){
  return "ULC-INDEPENDENT-REVIEW-V1:"+prNumber+":"+baseSha+":"+headSha+":"+comment.id+":"+
    createHash("sha256").update(comment.body,"utf8").digest("hex");
}
// Only the immutable #1080 owner report used a descriptive final verdict
// rather than the canonical standalone REVIEW PASS. Its original P2 report
// remains intact; the separately recorded final review closed it. No mutable
// comment, future PR, different tree or different report bytes are admitted.
export function isPinnedV28ControllerReviewRecovery({pr,previousSha,mergedSha,comment,report}={}){
  return pr?.number===1080&&previousSha==="8797fd5dd0cd9b8d936b4b9878921c6b5ef1f601"&&
    mergedSha==="eb504032b1d9bf5d53d554c0457c9c30085abe42"&&pr.head?.sha==="f5be6e648b1b3201e509fe61d054f377d3aec611"&&
    comment?.id===8226433857&&typeof comment.body==="string"&&
    createHash("sha256").update(comment.body,"utf8").digest("hex")==="99fdbf708fb9a5323fe6ede23e03ca8638c3f39c0d43818cab81f7deecdb10d0"&&
    typeof report==="string"&&report.trimEnd().endsWith("\nAP24.1 RELEASE CONTROLLER REVIEW PASS");
}
// Reused by the live verifier and pre-merge report construction checks.
export function hasCanonicalExternalReviewPass(report){
  return typeof report==="string"&&/^(?:AP[0-9]+(?:\.[0-9]+)? )?REVIEW PASS$/m.test(report)&&
    !/^(?:AP[0-9]+(?:\.[0-9]+)? )?REVIEW FAIL$/m.test(report);
}
export function verifyOwnerConfirmedReview({pr,previousSha,mergedSha,issueComments,evidence}={}){
  const owner="martinirrgeher-cloud",repo=owner+"/appbasis";
  if(!evidence||evidence.verifiedTree!==true||evidence.verifiedPRGates!==true||!SHA.test(previousSha||"")||!SHA.test(mergedSha||"")||
    evidence.baseSha!==previousSha||evidence.mergedSha!==mergedSha||evidence.headSha!==pr?.head?.sha||
    !SHA.test(pr?.head?.sha||"")||!Number.isSafeInteger(pr.number)||pr.number<=0||
    pr.merged!==true||pr.merge_commit_sha!==mergedSha||pr.base?.ref!=="main"||
    pr.user?.login!==owner||pr.head.repo?.full_name!==repo||pr.head.repo?.owner?.login!==owner||
    pr.merged_by?.login!==owner||pr.merged_by?.type!=="User"||
    !Array.isArray(issueComments)||issueComments.length>=100||typeof evidence.mergeMessage!=="string")return false;
  const candidates=issueComments.filter(c=>c?.user?.login===owner&&typeof c.body==="string"&&c.body.includes(EXTERNAL_MARKER));
  if(candidates.length!==1)return false;
  const c=candidates[0],at=reviewTimestamp(c.created_at),created=reviewTimestamp(pr.created_at),merged=reviewTimestamp(pr.merged_at);
  if(!Number.isSafeInteger(c.id)||c.id<=0||c.user.type!=="User"||c.author_association!=="OWNER"||
    !(created<=at&&at<merged)||c.updated_at!==c.created_at||
    issueComments.some(x=>x?.user?.login===owner&&x.id!==c.id&&
      (!Number.isSafeInteger(x.id)||!Number.isFinite(reviewTimestamp(x.created_at))||x.id>c.id||reviewTimestamp(x.created_at)>at)))return false;
  const m=/^<!-- ulc-independent-review:v1 ([^\r\n]+) -->\n\n([\s\S]+)$/.exec(c.body);
  if(!m||m[2].length<40||!m[2].includes(pr.head.sha)||
    /^(?:AP[0-9]+(?:\.[0-9]+)? )?REVIEW FAIL$/m.test(m[2])||
    !(hasCanonicalExternalReviewPass(m[2])||isPinnedV28ControllerReviewRecovery({pr,previousSha,mergedSha,comment:c,report:m[2]})))return false;
  let a;try{a=JSON.parse(m[1]);}catch{return false;}
  if(a?.prNumber!==pr.number||a.baseSha!==previousSha||a.headSha!==pr.head.sha||a.provider!=="codex-chat"||
    a.verdict!=="PASS"||a.independent!==true||a.noOpenFindings!==true||a.ownerConfirmed!==true)return false;
  // Only the exact initial AP20 PR may predate the recorder. Its explicit
  // external review and human merge are still mandatory; not a waiver.
  if(evidence.bootstrap===true){
    if(pr.number!==1048||previousSha!==AP20_LEDGER_SHA||evidence.decision!==undefined)return false;
  }else if(evidence.bootstrap!==false||issueComments.filter(x=>x?.user?.login===owner).length!==1||
    !verifyAp20Decision({pr,previousSha,current:c,decision:evidence.decision,externalWitness:true}))return false;
  const lines=evidence.mergeMessage.split("\n").filter(x=>x.startsWith("ULC-INDEPENDENT-REVIEW-V1:"));
  return lines.length===1&&lines[0]===externalReviewPin({prNumber:pr.number,baseSha:previousSha,headSha:pr.head.sha,comment:c});
}
const reviewOk=({pr,reviews,comments,issueComments,externalReview,previousSha,mergedSha})=>{
  must(Array.isArray(reviews)&&reviews.length<100&&
    Array.isArray(comments)&&comments.length<100&&
    Array.isArray(issueComments)&&issueComments.length<100,
    "independent PR review/comment inventory unavailable or truncated");
  must(!reviews.some(r=>r.state==="CHANGES_REQUESTED"),
    "unresolved review changes requested");
  // Findings on a superseded PR commit stay in GitHub history. Only active
  // HEAD findings block here; the current bot state must separately attest
  // that NO unresolved findings remain on the exact final commit.
  const head=pr.head.sha;
  // GitHub may update "commit_id" when an old comment's diff is remapped
  // onto a newer PR commit. "original_commit_id" identifies the immutable
  // source HEAD on which the finding was actually submitted.
  must(comments.every(x=>SHA.test(x.original_commit_id||""))&&
    !comments.some(x=>x.original_commit_id===head),
    "inline review findings on final HEAD require correction");
  // Codex can report NO findings via a bot-authored issue-comment summary
  // without posting a GitHub PullRequestReview object (as in B14.1 PR #908).
  const botReports=issueComments.filter(x=>
    x.user?.login==="chatgpt-codex-connector[bot]"&&
    typeof x.body==="string"&&x.body.includes("<!-- codex-review-state:v1 "));
  const latest=botReports.at(-1);
  const reviewed=latest!==undefined&&[latest].some(x=>{
    const token=x.body.match(/<!-- codex-review-state:v1 ([^\n]*?) -->/);
    if(!token)return false;
    try{
      const data=JSON.parse(token[1]),s=data?.code_review;
      return s?.commit_sha===head&&s.status==="completed"&&
        s.has_any_findings===false&&s.has_unresolved_findings===false;
    }catch{return false;}
  });
  if(reviewed)return true;
  // Never reinterpret a same-HEAD bot finding, failed review, or malformed
  // report as an absent check. Old reviewed heads may have been corrected.
  if(botReports.some(x=>{
    try{const state=JSON.parse(x.body.match(/<!-- codex-review-state:v1 ([^\n]*?) -->/)?.[1]||"").code_review;
      return !SHA.test(state?.commit_sha||"")||state.commit_sha===head;
    }catch{return true;}
  }))return false;
  return verifyOwnerConfirmedReview({pr,previousSha,mergedSha,issueComments,evidence:externalReview});
};
// No mandatory bot review for independently proven inert docs only.
// Existing objections must never be treated as an absent review.
export function verifyInertDocumentationReview({pr,reviews,comments,issueComments}={}){
  must(SHA.test(pr?.head?.sha||"")&&Array.isArray(reviews)&&reviews.length<100&&
    Array.isArray(comments)&&comments.length===0&&
    Array.isArray(issueComments)&&issueComments.length<100&&
    !reviews.some(r=>r.state==="CHANGES_REQUESTED"),"inert docs have unresolved review evidence");
  const reports=issueComments.some(x=>x.user?.login==="chatgpt-codex-connector[bot]"&&
    typeof x.body==="string"&&x.body.includes("<!-- codex-review-state:v1 "));
  return !reports||reviewOk({pr,reviews,comments,issueComments});
}
// Generic, bounded maintenance is permitted only for independently
// reviewed non-executable ULC tests/docs followed by a reviewed deployable
// noncritical app update. Historical B26–B31 one-off release exceptions have
// already been signed and are deliberately NOT accepted from today's live
// Production baseline. Never admit workflow, schema or protected-runtime
// changes through this generic maintenance path.
// One-time migration of the already reviewed V3 release controller itself.
// This is not a generic tooling allowlist: exact F2 signed baseline, PR,
// three modified files, all existing gates, and a subsequent real app PR.
export const V3_POLICY_BASE="d2ee9496f8b9071e083cb1a3778f14ef669265af";
export const V3_POLICY_PATHS=Object.freeze([
  "tooling/ulc-linz-production-only-release.mjs",
  "tooling/ulc-linz-release-v2-admission.mjs",
  "tooling/ulc-linz-release-v2-admission.test.mjs",
].sort());
export const isV3PolicyBaseline=b=>b?.sourceSha===V3_POLICY_BASE&&b.runId===49641519903;
const exactV3PolicyPaths=changes=>Array.isArray(changes)&&
  changes.every(x=>x.status==="M")&&
  JSON.stringify(changes.map(x=>x.path).sort())===JSON.stringify(V3_POLICY_PATHS);
export function verifyV2MaintenancePrefix({
  baseline,mainSha,compare,segments,finalChanges,finalPr,reviewedAppSafePath,
  allowReviewedAppPrefix=false,allowV3Transition=false,finalAp20Review=false,
}={}){
  must(typeof reviewedAppSafePath==="function"&&
    baseline&&SHA.test(baseline.sourceSha||"")&&SHA.test(mainSha||"")&&
    baseline.sourceSha!==mainSha&&
    compare?.status==="ahead"&&Number.isInteger(compare.total_commits)&&
    compare.total_commits>=2&&compare.total_commits<=7&&
    Array.isArray(compare.commits)&&compare.commits.length===compare.total_commits&&
    compare.commits.at(-1)?.sha===mainSha&&
    Array.isArray(segments)&&segments.length===compare.total_commits-1&&
    Array.isArray(finalChanges)&&finalChanges.length>0&&
    finalPr?.merged===true&&typeof finalPr.merged_at==="string"&&
    finalPr.merge_commit_sha===mainSha&&finalPr.base?.ref==="main",
    "maintenance needs 1-6 independently reviewed squashes and final safe app");
  must(typeof allowReviewedAppPrefix==="boolean", "invalid reviewed prefix mode");
  if(allowReviewedAppPrefix){
    must(finalPr.head?.repo?.full_name==="martinirrgeher-cloud/appbasis"&&
      finalPr.head?.repo?.owner?.login==="martinirrgeher-cloud"&&
      finalPr.user?.login==="martinirrgeher-cloud"&&SHA.test(finalPr.head?.sha||""),
      "final reviewed app PR identity invalid");
  }
  let previous=baseline.sourceSha;
  let appPrefix=false,policyTransition=false,docsPrefix=false;
  const ap20Paths=new Set();
  for(let i=0;i<segments.length;i++){
    const s=segments[i],commit=compare.commits[i]?.sha,pr=s?.pr;
    const inertDocs=allowReviewedAppPrefix&&!allowV3Transition&&
      isInertDocumentationChanges(s?.changes)&&s?.verifiedDocumentationTree===true&&
      s?.verifiedDocumentationReview===true;
    const ap20=allowReviewedAppPrefix&&!allowV3Transition&&s?.ap20Review&&s.verifiedSourceTree===true&&
      verifyAp20ReviewAdmission({...s.ap20Review,pr,previousSha:previous,mergedSha:commit,changes:s.changes});
    must(SHA.test(commit||"")&&commit!==previous&&s?.previousSha===previous&&
      pr?.merged===true&&typeof pr.merged_at==="string"&&
      pr.merge_commit_sha===commit&&pr.base?.ref==="main"&&
      pr.head?.repo?.full_name==="martinirrgeher-cloud/appbasis"&&
      pr.head?.repo?.owner?.login==="martinirrgeher-cloud"&&
      pr.user?.login==="martinirrgeher-cloud"&&SHA.test(pr.head?.sha||"")&&
      s.verifiedPRGates===true&&(s.verifiedReview===true||inertDocs||ap20)&&
      s.verifiedMainCI===true,
      "maintenance PR identity, linear ancestry, exact-head review or CI invalid");
    const testOnly=Array.isArray(s.changes)&&s.changes.length>0&&s.changes.length<=25&&
      (s.changes.every(x=>
        (x.status==="A"||x.status==="M")&&
        reviewedAppSafePath(x.path)&&
        (/^apps\/ulc-linz\/test\/[a-zA-Z0-9_./-]+\.test\.(?:ts|tsx)$/.test(x.path)||
         /^docs\/ulc-linz\/[a-zA-Z0-9_.-]+\.md$/.test(x.path)))&&
      s.changes.some(x=>x.path.startsWith("apps/ulc-linz/test/"))||
      ap20&&s.changes.every(x=>isAp20ReviewablePath(x.path)&&!isAp20DeployablePath(x.path)));
    const reviewedApp=allowReviewedAppPrefix&&Array.isArray(s.changes)&&
      s.changes.length>0&&s.changes.length<=60&&s.changes.every(x=>
        (x.status==="A"||x.status==="M")&&(reviewedAppSafePath(x.path)||(ap20&&isAp20ReviewablePath(x.path))))&&
      s.changes.some(x=>(ap20&&isAp20DeployablePath(x.path))||/^apps\/ulc-linz\/worker\//.test(x.path)||
        /^modules\/(?:exercise-catalog|athletes|training-blocks|training-plans)\/src\//.test(x.path))&&
      ["FAST","STANDARD"].includes(classifyReleaseChanges(s.changes,{
        baseSha:previous,headSha:commit,
      }).risk);
    const transition=allowV3Transition&&allowReviewedAppPrefix&&i===0&&
      isV3PolicyBaseline(baseline)&&pr.number===996&&
      pr.head?.ref==="audit/ulc-release-v3-reviewed-app-chain-20261215"&&
      exactV3PolicyPaths(s.changes);
    must(testOnly||reviewedApp||transition||inertDocs,
      "prefix must be proven inert docs or independently reviewed safe ULC tests/app source");
    if(ap20&&(reviewedApp||testOnly))for(const x of s.changes)ap20Paths.add(x.path);
    docsPrefix ||= inertDocs;
    appPrefix ||= reviewedApp||Boolean(ap20&&testOnly);
    policyTransition ||= transition;
    previous=commit;
  }
  must(finalChanges.length<=60&&
    finalChanges.every(x=>
      (x.status==="A"||x.status==="M")&&(reviewedAppSafePath(x.path)||
        (finalAp20Review&&!allowV3Transition&&isAp20ReviewablePath(x.path)))),
    "final maintenance PR contains forbidden protected source, workflow or deletions");
  if(finalAp20Review&&!allowV3Transition)for(const x of finalChanges)ap20Paths.add(x.path);
  const risk=classifyReleaseChanges(finalChanges,{
    baseSha:previous,headSha:mainSha,
  }).risk;
  must((risk==="FAST"||risk==="STANDARD")&&
    finalChanges.some(x=>(x.status==="M"&&/^apps\/ulc-linz\/worker\//.test(x.path))||
      (finalAp20Review&&!allowV3Transition&&isAp20DeployablePath(x.path))),
    "maintenance must terminate in noncritical deployable app source");
  return Object.freeze({
    version:1,lastLiveSource:baseline.sourceSha,
    sourceCommits:Object.freeze(segments.map(s=>s.pr.merge_commit_sha)),
    latestSource:mainSha,
    sourceMode:policyTransition?"reviewed-v3-policy-transition":
      docsPrefix?"reviewed-inert-docs-and-app-chain":
      appPrefix?"reviewed-bounded-app-chain":"reviewed-source-only-maintenance-then-app",
    ...(ap20Paths.size?{ap20Paths:Object.freeze([...ap20Paths].sort())}:{}),
    seed:false,noProviderMutation:true,
  });
}


// One-time coordinated V3 transition. These two independently reviewed packages
// predate the new generic policy and contain protected UI / retired operator
// files. Do not generalize this exception. It expires on the next live receipt.
export const V3_COORDINATED_MODE="reviewed-v3-coordinated-transition";
const pathPairs=(modified,removed=[])=>Object.freeze([
  ...modified.map(path=>Object.freeze({path,status:"M"})),
  ...removed.map(path=>Object.freeze({path,status:"D"})),
]);
const normalizedPaths=xs=>Array.isArray(xs)?xs.map(x=>({path:x.path,status:x.status}))
  .sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0):null;
const exactPairs=(actual,expected)=>JSON.stringify(normalizedPaths(actual))===
  JSON.stringify(normalizedPaths(expected));
const exactPinnedChanges=(actual,pin)=>Array.isArray(actual)&&
  (pin.paths?exactPairs(actual,pin.paths):
    actual.length===pin.changeCount&&
    createHash("sha256").update(JSON.stringify(normalizedPaths(actual)),"utf8")
      .digest("hex")===pin.changesSha256);
export const V3_COORDINATED_PREFIX=Object.freeze([
  Object.freeze({number:996,head:"330bffe77f51e71dd6b31f5d7b18413c3e10c2bb",
    merge:"1cd0ee2f0dcb99c82c347435c864fee4869929bb",paths:pathPairs(V3_POLICY_PATHS)}),
  Object.freeze({number:995,head:"43daab8be4180e0187d3054b864d83a2b3d204d8",merge:"19eff4396f235a78f5a2e1259da88c6753dd305d",
    paths:pathPairs([
      "apps/ulc-linz/test/b08-masterdata-controller-parity.test.ts",
      "apps/ulc-linz/test/mobile-feedback-round4.test.ts",
      "apps/ulc-linz/test/technical-admin-list-hidden.test.ts",
      "apps/ulc-linz/test/training-block-filters-ui.test.ts",
      "apps/ulc-linz/test/ui-design-foundation.test.ts",
      "apps/ulc-linz/test/user-admin-invitations-ui.test.ts",
      "apps/ulc-linz/worker/design-system.ts",
      "apps/ulc-linz/worker/exercise-catalog-ui.ts",
      "apps/ulc-linz/worker/masterdata-catalog-controller-script.ts",
      "apps/ulc-linz/worker/training-blocks-ui.ts",
      "apps/ulc-linz/worker/training-plans-ui.ts",
      "apps/ulc-linz/worker/ui.ts",
      "apps/ulc-linz/worker/user-admin-ui.ts",
    ],[

    ])}),
  Object.freeze({number:994,head:"deda2a2f6fb59896604f87d797dcd82c708d0f04",merge:"5dcf5ed71c71710a5449bbbcfb9ee227800a5553",
    // Exact 31 path/status pairs from the immutable, reviewed AP8 squash.
    // Keep retired paths in Git history, not as live source references.
    changeCount:31,changesSha256:"9f739c167bbc7ae85692de1d23383c0095d6f6307d900b16db0a017570722164"}),
]);
export const V3_COORDINATED_FINAL=pathPairs([...V3_POLICY_PATHS,
  ".github/workflows/ci.yml","tooling/ci-exact-head-contract.test.mjs"]);
const v3CoordinatedIdentity=(p,sha)=>p?.merged===true&&
  typeof p.merged_at==="string"&&p.merge_commit_sha===sha&&
  p.base?.ref==="main"&&p.user?.login==="martinirrgeher-cloud"&&
  p.head?.repo?.full_name==="martinirrgeher-cloud/appbasis"&&
  p.head?.repo?.owner?.login==="martinirrgeher-cloud"&&SHA.test(p.head?.sha||"");
export function verifyV3CoordinatedTransition({baseline,mainSha,compare,
  finalPr,segments,finalChanges,verifiedFinalSourceTree,changes}={}){
  must(isV3PolicyBaseline(baseline)&&SHA.test(mainSha||"")&&
    compare?.status==="ahead"&&compare.total_commits===4&&
    Array.isArray(compare.commits)&&compare.commits.length===4&&
    compare.commits[3]?.sha===mainSha&&
    Array.isArray(segments)&&segments.length===3&&
    finalPr?.number===997&&
    finalPr.head?.ref==="audit/ulc-r3-r4-scoped-ci-20261215"&&
    v3CoordinatedIdentity(finalPr,mainSha)&&verifiedFinalSourceTree===true&&
    exactPairs(finalChanges,V3_COORDINATED_FINAL),
    "coordinated V3 transition requires exact F2 baseline, three prior PRs and reviewed final CI/policy PR");
  let previous=baseline.sourceSha;
  const seen=new Set([previous,mainSha]);
  for(let i=0;i<segments.length;i++){
    const s=segments[i],pin=V3_COORDINATED_PREFIX[i],sha=compare.commits[i]?.sha;
    must(SHA.test(sha||"")&&!seen.has(sha)&&s?.previousSha===previous&&
      (!pin.merge||sha===pin.merge)&&s.pr?.number===pin.number&&
      s.pr?.head?.sha===pin.head&&v3CoordinatedIdentity(s.pr,sha)&&
      s.verifiedPRGates===true&&s.verifiedReview===true&&
      s.verifiedMainCI===true&&s.verifiedSourceTree===true&&
      exactPinnedChanges(s.changes,pin),
      "coordinated V3 predecessor differs from pinned reviewed source, CI or ancestry");
    seen.add(sha);previous=sha;
  }
  const expected=new Map();
  for(const entry of [...segments.flatMap(segment=>segment.changes),...V3_COORDINATED_FINAL]){
    must(!expected.has(entry.path)||expected.get(entry.path)===entry.status,
      "coordinated V3 overlapping path status drift");
    expected.set(entry.path,entry.status);
  }
  must(exactPairs(changes,[...expected].map(([path,status])=>({path,status}))),
    "coordinated V3 cumulative exact path/status mismatch");
  return Object.freeze({sourceMode:V3_COORDINATED_MODE});
}

/** One coordinated AP5/AP7 release from the signed V3 production receipt.
 * No general protected-path exemption. The docs PR is independently
 * proven inert; both functional PRs and final policy require full review.
 * After the next signed receipt this exact baseline is inapplicable. */
export const AP57_MODE="reviewed-ap5-ap7-coordinated";
export const AP57_BASELINE=Object.freeze({
  sourceSha:"87d8a198990708225b4c5dd8f5e07e15b3684b51",runId:49660673710,deploymentReceiptId:8582757564,
  productionVersion:"98efce95-f25d-4699-9aab-35bff3011de1",
  environment:"ulc-linz-production-only-evidence",
});
export const AP57_PREFIX=Object.freeze([
  Object.freeze({number:998,head:"ab2192540609370f1b67fd0a071264992a782315",
    branch:"audit/ulc-r5-r8-delivery-20261215",documentation:true,
    paths:Object.freeze([
      Object.freeze({path:".github/PULL_REQUEST_TEMPLATE.md",status:"M"}),
      Object.freeze({path:"docs/ULC-LINZ-PLUS-DELIVERY.md",status:"M"}),
    ])}),
  Object.freeze({number:999,head:"19ddc175346cd332ef22f33ea9a2bc6ace15d7cc",
    branch:"ulc/ap5-user-permissions",documentation:false,
    paths:Object.freeze([
      Object.freeze({path:"apps/ulc-linz/test/technical-admin-list-hidden.test.ts",status:"M"}),
      Object.freeze({path:"apps/ulc-linz/test/user-admin-access-roles.test.ts",status:"M"}),
      Object.freeze({path:"apps/ulc-linz/test/user-admin-invitations-ui.test.ts",status:"M"}),
      Object.freeze({path:"apps/ulc-linz/test/user-admin-ui.test.ts",status:"M"}),
      Object.freeze({path:"apps/ulc-linz/worker/user-admin-permission-profiles.ts",status:"M"}),
      Object.freeze({path:"apps/ulc-linz/worker/user-admin-ui.ts",status:"M"}),
    ])}),
  Object.freeze({number:1001,head:"a87d849377ce635a19e4e13e9e8e70d80f76daba",
    branch:"feat/ulc-ap7-excel-cross-references-20261215",documentation:false,
    paths:Object.freeze([
      Object.freeze({path:"apps/ulc-linz/test/exercise-catalog-import-ap7.test.ts",status:"A"}),
      Object.freeze({path:"apps/ulc-linz/test/exercise-catalog-import-similarities.test.ts",status:"A"}),
      Object.freeze({path:"apps/ulc-linz/test/exercise-catalog.postgres.e2e.test.ts",status:"M"}),
      Object.freeze({path:"apps/ulc-linz/worker/exercise-catalog-import-apply.ts",status:"M"}),
      Object.freeze({path:"apps/ulc-linz/worker/exercise-catalog-import-similarities.ts",status:"A"}),
      Object.freeze({path:"apps/ulc-linz/worker/exercise-catalog-import.ts",status:"M"}),
      Object.freeze({path:"apps/ulc-linz/worker/exercise-catalog-options.ts",status:"M"}),
      Object.freeze({path:"apps/ulc-linz/worker/exercise-catalog-runtime.ts",status:"M"}),
      Object.freeze({path:"apps/ulc-linz/worker/exercise-catalog-service.ts",status:"M"}),
      Object.freeze({path:"apps/ulc-linz/worker/exercise-catalog-single-sheet.ts",status:"M"}),
      Object.freeze({path:"apps/ulc-linz/worker/index.ts",status:"M"}),
      Object.freeze({path:"apps/ulc-linz/worker/postgres.ts",status:"M"}),
      Object.freeze({path:"modules/athletes/src/index.ts",status:"M"}),
      Object.freeze({path:"modules/athletes/src/postgres-training-group-lock.ts",status:"A"}),
      Object.freeze({path:"modules/athletes/test/postgres-training-group-lock.test.ts",status:"A"}),
      Object.freeze({path:"modules/exercise-catalog/src/postgres-repository.ts",status:"M"}),
      Object.freeze({path:"tooling/ulc-linz-k03c-canonical-parity.test.mjs",status:"M"}),
    ])}),
]);
export const AP57_FINAL=pathPairs([
  "tooling/ulc-linz-production-only-release.mjs",
  "tooling/ulc-linz-release-v2-admission.mjs",
  "tooling/ulc-linz-release-v2-admission.test.mjs",
]);
export function isAp57CoordinatedCandidate({baseline,mainSha,compare,finalPr}={}){
  return Object.entries(AP57_BASELINE).every(([key,value])=>baseline?.[key]===value)&&
    SHA.test(mainSha||"")&&compare?.status==="ahead"&&compare.total_commits===4&&
    Array.isArray(compare.commits)&&compare.commits.length===4&&
    compare.commits[3]?.sha===mainSha&&finalPr?.number===1000&&
    finalPr.head?.ref==="audit/ulc-r7-docs-admission-20261215"&&
    v3CoordinatedIdentity(finalPr,mainSha);
}
export function verifyAp57CoordinatedTransition({baseline,mainSha,compare,
  finalPr,segments,finalChanges,verifiedFinalSourceTree,changes}={}){
  must(isAp57CoordinatedCandidate({baseline,mainSha,compare,finalPr})&&
    Array.isArray(segments)&&segments.length===AP57_PREFIX.length&&
    verifiedFinalSourceTree===true&&exactPairs(finalChanges,AP57_FINAL),
    "AP5/AP7 requires exact signed V3 baseline, three pinned PRs and final reviewed R7 policy");
  let previous=baseline.sourceSha;
  const seen=new Set([previous,mainSha]);
  for(let i=0;i<AP57_PREFIX.length;i++){
    const s=segments[i],pin=AP57_PREFIX[i],sha=compare.commits[i]?.sha;
    must(SHA.test(sha||"")&&!seen.has(sha)&&s?.previousSha===previous&&
      s.pr?.number===pin.number&&s.pr?.head?.sha===pin.head&&
      s.pr.head.ref===pin.branch&&v3CoordinatedIdentity(s.pr,sha)&&
      s.verifiedPRGates===true&&s.verifiedMainCI===true&&s.verifiedSourceTree===true&&
      exactPairs(s.changes,pin.paths),
      "AP5/AP7 predecessor differs from pinned PR, source tree, CI or ancestry");
    must(pin.documentation
      ?isInertDocumentationChanges(s.changes)&&s.verifiedDocumentationTree===true&&
        s.verifiedDocumentationReview===true&&s.verifiedReview===false
      :s.verifiedReview===true&&s.verifiedDocumentationTree!==true&&
        s.verifiedDocumentationReview!==true,
      "AP5/AP7 requires exact documentation proof or independent code review");
    seen.add(sha);previous=sha;
  }
  const expected=[...AP57_PREFIX.flatMap(pin=>pin.paths),...AP57_FINAL];
  must(new Set(expected.map(x=>x.path)).size===expected.length&&
    exactPairs(changes,expected),"AP5/AP7 cumulative exact path/status mismatch");
  return Object.freeze({sourceMode:AP57_MODE});
}

import {AP13_MODE,verifyAp13Admission,verifyAp13Recovery} from "./ulc-linz-production-only-ap13.mjs";

export const AP131_MODE="reviewed-ap13-1-single-squash";
export const AP131_BRANCH="codex/ap13-1";
export const AP131_BASE=Object.freeze({
  sourceSha:"ca0bea4301824d7297f77f39e8a0f5873e636b43",
  productionVersion:"33c45711-676d-43b4-885f-a9505f99062d",
  deploymentReceiptId:8700055529,runId:50589909395,
  environment:"ulc-linz-production-only-evidence",
});
// Pin app content independently of the full reviewed PR/squash tree comparison.
export const AP131_APP_TREE="f5df9c552362f76077fd94880daefeea32b8f0f5";
export const AP131_PATHS=Object.freeze([
  "apps/ulc-linz/test/attendance-overlay-navigation.test.ts",
  "apps/ulc-linz/test/compact-ui.test.ts",
  "apps/ulc-linz/test/irrgeher-attendance-self-registration-nav.test.ts",
  "apps/ulc-linz/test/training-plans-service.test.ts",
  "apps/ulc-linz/test/training-plans-ui.test.ts",
  "apps/ulc-linz/test/u12-ui.test.ts",
  "apps/ulc-linz/test/worker.test.ts",
  "apps/ulc-linz/worker/postgres.ts",
  "apps/ulc-linz/worker/training-blocks-ui.ts",
  "apps/ulc-linz/worker/training-plan-editor-controller-script.ts",
  "apps/ulc-linz/worker/training-plan-model-controller-script.ts",
  "apps/ulc-linz/worker/training-plan-persistence-controller-script.ts",
  "apps/ulc-linz/worker/training-plans-http.ts",
  "apps/ulc-linz/worker/training-plans-service.ts",
  "apps/ulc-linz/worker/training-plans-ui.ts",
  "apps/ulc-linz/worker/ui.ts",
  "tooling/ulc-linz-production-only-release.mjs",
  "tooling/ulc-linz-release-v2-admission.mjs",
  "tooling/ulc-linz-release-v2-admission.test.mjs",
]);

export const AP132_MODE="reviewed-ap13-2-single-squash";
export const AP132_BRANCH="codex/ap13-2";
export const AP132_BASE=Object.freeze({
  sourceSha:"e6214378b599302623b7b47bb61dcf20de072672",
  productionVersion:"e4998999-cfd1-44f4-948d-a5a3c803255c",
  deploymentReceiptId:8703936321,runId:50620828401,
  environment:"ulc-linz-production-only-evidence",
});
export const AP132_APP_TREE="f11146baeb0d5f68c7a3b5f71e6d36ccf518549d";
export const AP132_PATHS=Object.freeze([
  "apps/ulc-linz/test/b07-controller-source-parity.test.ts",
  "apps/ulc-linz/test/irrgeher-attendance-self-registration-nav.test.ts",
  "apps/ulc-linz/test/mobile-list-layout.test.ts",
  "apps/ulc-linz/test/proxy-registration-service.test.ts",
  "apps/ulc-linz/test/self-registration-ui.test.ts",
  "apps/ulc-linz/test/training-plans-ui.test.ts",
  "apps/ulc-linz/test/u12-ui.test.ts",
  "apps/ulc-linz/test/youth-operator-ux-a043.test.ts",
  "apps/ulc-linz/worker/postgres.ts",
  "apps/ulc-linz/worker/self-registration-controller-script.ts",
  "apps/ulc-linz/worker/self-registration-service.ts",
  "apps/ulc-linz/worker/training-plan-persistence-controller-script.ts",
  "apps/ulc-linz/worker/training-plans-ui.ts",
  "apps/ulc-linz/worker/ui.ts",
  "tooling/ulc-linz-g02-2-registration-planning-browser.test.mjs",
  "tooling/ulc-linz-production-only-release.mjs",
  "tooling/ulc-linz-release-v2-admission.mjs",
  "tooling/ulc-linz-release-v2-admission.test.mjs",
]);

// One-time reviewed policy bootstrap: exact signed AP13.2 predecessor, no
// app, schema, package or provider-source changes. Subsequent policy changes
// are not admitted by this exception.
export const AP17_MODE="reviewed-ap17-policy-single-squash";
export const AP17_BRANCH="ap17/risk-based-development";
export const AP17_BASE=Object.freeze({
  sourceSha:"2c63723b10211b2b1d7b19e4549546dfe2832206",
  productionVersion:"6a911bf7-0ab4-45a6-91f4-d5e38f228a9d",
  deploymentReceiptId:8707466160,runId:50648586961,
  environment:"ulc-linz-production-only-evidence",
});
export const AP17_PATHS=Object.freeze([
  Object.freeze({path:".github/workflows/ci.yml",status:"M"}),
  Object.freeze({path:"AGENTS.md",status:"M"}),
  Object.freeze({path:"docs/ulc-linz/AP17-CI-SCOPE-PLAN.md",status:"A"}),
  Object.freeze({path:"tooling/ap17-ci-scope-preview.mjs",status:"A"}),
  Object.freeze({path:"tooling/ap17-ci-scope-preview.test.mjs",status:"A"}),
  Object.freeze({path:"tooling/ci-exact-head-contract.test.mjs",status:"M"}),
  Object.freeze({path:"tooling/ulc-linz-production-only-release.mjs",status:"M"}),
  Object.freeze({path:"tooling/ulc-linz-release-v2-admission.mjs",status:"M"}),
  Object.freeze({path:"tooling/ulc-linz-release-v2-admission.test.mjs",status:"M"}),
]);

// AP14 Worker-first: exact already-reviewed app squash plus one policy-only squash.
// V25 remains a proposal. No SQL or permission activation through this admission.
export const AP14_MODE="reviewed-ap14-worker-first";
export const AP14_BRANCH="ap14/worker-release-policy";
export const AP14_BASE=Object.freeze({
  sourceSha:"5bb76c007605af96de4ee36a51198511144e1465",
  productionVersion:"47a91537-c7b9-411f-979d-329c296bb858",
  deploymentReceiptId:8708433480,runId:50656280260,
  environment:"ulc-linz-production-only-evidence",
});
export const AP14_MAIN="5ac857ba9d3884b3a67e2cbb12995f5626348aa5";
export const AP14_HEAD="a9d93119ea60058891f490d166b6799ab595a24a";
export const AP14_APP_TREE="9bcf74dce45ede8124a3c0c936e2d4531d813c36";
export const AP14_SOURCE_PATHS=Object.freeze([
  {
    "path": "apps/ulc-linz/package.json",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/proposals/ap14/README.md",
    "status": "A"
  },
  {
    "path": "apps/ulc-linz/proposals/ap14/migrations/0024_ulc_linz_irrgeher_staff_permission.sql",
    "status": "A"
  },
  {
    "path": "apps/ulc-linz/test/ap14.postgres.e2e.test.ts",
    "status": "A"
  },
  {
    "path": "apps/ulc-linz/test/b07-controller-source-parity.test.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/test/b08-masterdata-controller-parity.test.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/test/group-masterdata-postgres.test.ts",
    "status": "A"
  },
  {
    "path": "apps/ulc-linz/test/group-masterdata-ui.test.ts",
    "status": "A"
  },
  {
    "path": "apps/ulc-linz/test/role-profile-catalog.test.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/test/self-registration-access.test.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/test/trainer-user-provisioning.test.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/test/u12-athlete-return.test.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/test/user-admin-access-roles.test.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/test/user-admin-invitations-ui.test.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/test/videolab-sync.test.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/worker/group-masterdata-postgres.ts",
    "status": "A"
  },
  {
    "path": "apps/ulc-linz/worker/index.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/worker/irrgeher-permissions.ts",
    "status": "A"
  },
  {
    "path": "apps/ulc-linz/worker/masterdata-catalog-controller-script.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/worker/masterdata-editor-controller-script.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/worker/postgres.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/worker/role-profile-catalog.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/worker/self-registration-access.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/worker/self-registration-controller-script.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/worker/trainer-user-provisioning.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/worker/training-session-write-actor.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/worker/training-session-write-scope.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/worker/ui.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/worker/user-admin-access.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/worker/user-admin-permission-profiles.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/worker/user-admin-ui.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/worker/videolab-http.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/worker/videolab-ui.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/worker/youth-module-access.ts",
    "status": "M"
  }
].map(Object.freeze));
export const AP14_POLICY_PATHS=Object.freeze([
  {
    "path": "tooling/ULC-LINZ-RELEASE.md",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-production-only-release.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-release-v2-admission.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-release-v2-admission.test.mjs",
    "status": "M"
  }
].map(Object.freeze));
function ap14ExactPaths(actual,expected){
  return Array.isArray(actual)&&actual.length===expected.length&&
    expected.every(x=>actual.some(y=>y.path===x.path&&y.status===x.status));
}
function verifyAp14WorkerAdmission({baseline,mainSha,pr,compare,changes,confirmation,evidence}){
  must(Object.entries(AP14_BASE).every(([key,value])=>baseline[key]===value)&&
    compare?.status==="ahead"&&compare.total_commits===2&&compare.commits?.length===2&&
    compare.commits[0]?.sha===AP14_MAIN&&compare.commits[1]?.sha===mainSha&&
    compare.commits[0].parents?.length===1&&compare.commits[0].parents[0]?.sha===AP14_BASE.sourceSha&&
    compare.commits[1].parents?.length===1&&compare.commits[1].parents[0]?.sha===AP14_MAIN&&
    confirmation==="ULC-PRODUCTION-ONLY-APPROVED:"+mainSha&&pr?.head?.ref===AP14_BRANCH,
    "AP14 requires exact signed predecessor, two squashes and SHA GO");
  const s=evidence?.segments?.[0];
  must(evidence?.segments?.length===1&&s?.pr?.number===1027&&
    s.pr.head?.sha===AP14_HEAD&&s.pr.head?.ref==="ap14-ap15/masterdata"&&
    s.pr.merged===true&&s.pr.merge_commit_sha===AP14_MAIN&&s.pr.base?.ref==="main"&&
    s.pr.user?.login==="martinirrgeher-cloud"&&s.previousSha===AP14_BASE.sourceSha&&
    s.verifiedReview===true&&s.verifiedPRGates===true&&s.verifiedMainCI===true&&
    s.verifiedSourceTree===true&&ap14ExactPaths(s.changes,AP14_SOURCE_PATHS)&&
    evidence.verifiedFinalSourceTree===true&&evidence.verifiedFinalPRGates===true&&
    evidence.finalPolicyRequired===true&&evidence.appTree===AP14_APP_TREE&&
    evidence.verifiedOwnerContract===true&&
    evidence.reviewBase===AP14_MAIN&&evidence.squashParent===AP14_MAIN&&
    ap14ExactPaths(evidence.finalChanges,AP14_POLICY_PATHS)&&
    ap14ExactPaths(changes,[...AP14_SOURCE_PATHS,...AP14_POLICY_PATHS]),
    "AP14 reviewed source or policy, tree, gates or path inventory drift");
}

// AP15: V25 source-only squash, AP15 source squash, then policy-only squash.
// V26 is never applied or activated by this Worker admission.
export const AP15_MODE="reviewed-ap15-worker-first";
export const AP15_BRANCH="ap15/worker-release-policy";
export const AP15_BASE=Object.freeze({
  sourceSha:"6ae58cd5ebe58eec2813f0f66370730ee899737c",productionVersion:"44fe75a1-b724-449d-aa33-b650da3bf90c",
  deploymentReceiptId:8711345243,runId:50679122678,environment:"ulc-linz-production-only-evidence",
});
export const AP15_MAIN="7102cf1e36ae16a51add0f4045cacb9754b30b13";
export const AP15_APP_TREE="acb5098bf41789f02be035349ab5f2d978de81b3";
export const AP15_PREDECESSORS=Object.freeze([
  {number:1029,sha:"ee2c5e91c99594c30ac0f0f7b4812a9a1860102f",head:"3070012395f66f3d042be7cc292789ad6c9a6568",branch:"ap14/v25-migration-admission",changes:[
  {
    "path": "apps/ulc-linz/proposals/ap14/README.md",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/proposals/ap14/compatibility.json",
    "status": "A"
  },
  {
    "path": "apps/ulc-linz/proposals/ap14/migrations/0024_ulc_linz_irrgeher_staff_permission.sql",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/test/ap14.postgres.e2e.test.ts",
    "status": "M"
  }
]},
  {number:1030,sha:AP15_MAIN,head:"5c91566bbf299848ede8ee6596d7a92ecf7977d0",branch:"ap15/masterdata-review",changes:[
  {
    "path": "apps/ulc-linz/package.json",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/proposals/ap15/README.md",
    "status": "A"
  },
  {
    "path": "apps/ulc-linz/proposals/ap15/acl-contract.json",
    "status": "A"
  },
  {
    "path": "apps/ulc-linz/proposals/ap15/compatibility.json",
    "status": "A"
  },
  {
    "path": "apps/ulc-linz/proposals/ap15/migrations/0025_ulc_linz_masterdata_review.sql",
    "status": "A"
  },
  {
    "path": "apps/ulc-linz/proposals/ap15/privacy-overlay.json",
    "status": "A"
  },
  {
    "path": "apps/ulc-linz/test/ap15-access.test.ts",
    "status": "A"
  },
  {
    "path": "apps/ulc-linz/test/ap15-admin-ui.test.ts",
    "status": "A"
  },
  {
    "path": "apps/ulc-linz/test/ap15-import-actor.test.ts",
    "status": "A"
  },
  {
    "path": "apps/ulc-linz/test/ap15-option-merge.test.ts",
    "status": "A"
  },
  {
    "path": "apps/ulc-linz/test/ap15-review-postgres.test.ts",
    "status": "A"
  },
  {
    "path": "apps/ulc-linz/test/ap15-schema-readiness.test.ts",
    "status": "A"
  },
  {
    "path": "apps/ulc-linz/test/ap15-videolab-catalog.test.ts",
    "status": "A"
  },
  {
    "path": "apps/ulc-linz/test/ap15.postgres.e2e.test.ts",
    "status": "A"
  },
  {
    "path": "apps/ulc-linz/test/b06-deferred-view-css.test.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/test/exercise-catalog-protected-runtime-readiness.test.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/test/p3-protected-production-role-admission.test.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/test/permission-independent-signout-ui.test.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/worker/ap15-access.ts",
    "status": "A"
  },
  {
    "path": "apps/ulc-linz/worker/ap15-admin-ui.ts",
    "status": "A"
  },
  {
    "path": "apps/ulc-linz/worker/ap15-http.ts",
    "status": "A"
  },
  {
    "path": "apps/ulc-linz/worker/ap15-import-actor.ts",
    "status": "A"
  },
  {
    "path": "apps/ulc-linz/worker/ap15-legacy-guard.ts",
    "status": "A"
  },
  {
    "path": "apps/ulc-linz/worker/ap15-masterdata-service.ts",
    "status": "A"
  },
  {
    "path": "apps/ulc-linz/worker/ap15-option-merge.ts",
    "status": "A"
  },
  {
    "path": "apps/ulc-linz/worker/ap15-review-postgres.ts",
    "status": "A"
  },
  {
    "path": "apps/ulc-linz/worker/ap15-schema-readiness.ts",
    "status": "A"
  },
  {
    "path": "apps/ulc-linz/worker/ap15-videolab-catalog.ts",
    "status": "A"
  },
  {
    "path": "apps/ulc-linz/worker/exercise-catalog-options-ui.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/worker/exercise-catalog-protected-runtime-readiness.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/worker/group-masterdata-postgres.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/worker/index.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/worker/postgres.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/worker/retention.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/worker/scope-persistence.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/worker/training-block-verified-runtime-readiness.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/worker/training-documentation-production-readiness.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/worker/ui.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/worker/videolab-catalog-ui.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/worker/videolab-http.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/worker/videolab-schema-readiness.ts",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-b36-runtime-delete-predicate.test.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-k03c-canonical-parity.test.mjs",
    "status": "M"
  }
]},
].map(x=>Object.freeze({...x,changes:Object.freeze(x.changes.map(Object.freeze))})));
export const AP15_POLICY_PATHS=AP14_POLICY_PATHS;
function verifyAp15WorkerAdmission({baseline,mainSha,pr,compare,changes,confirmation,evidence}){
  const chain=[AP15_BASE.sourceSha,...AP15_PREDECESSORS.map(x=>x.sha),mainSha];
  must(Object.entries(AP15_BASE).every(([key,value])=>baseline[key]===value)&&
    compare?.status==="ahead"&&compare.total_commits===3&&compare.commits?.length===3&&
    compare.commits.every((x,i)=>x.sha===chain[i+1]&&x.parents?.length===1&&x.parents[0]?.sha===chain[i])&&
    confirmation==="ULC-PRODUCTION-ONLY-APPROVED:"+mainSha&&pr?.head?.ref===AP15_BRANCH,
    "AP15 requires exact signed predecessor, three squashes and SHA GO");
  must(evidence?.segments?.length===2&&AP15_PREDECESSORS.every((p,i)=>{
    const s=evidence.segments[i];
    return s?.pr?.number===p.number&&s.pr.head?.sha===p.head&&s.pr.head?.ref===p.branch&&
      s.pr.merged===true&&s.pr.merge_commit_sha===p.sha&&s.pr.base?.ref==="main"&&
      s.pr.user?.login==="martinirrgeher-cloud"&&s.previousSha===chain[i]&&
      s.verifiedReview===true&&s.verifiedPRGates===true&&s.verifiedMainCI===true&&
      s.verifiedSourceTree===true&&ap14ExactPaths(s.changes,p.changes);
  })&&evidence.verifiedFinalSourceTree===true&&evidence.verifiedFinalPRGates===true&&
    evidence.finalPolicyRequired===true&&evidence.appTree===AP15_APP_TREE&&
    evidence.verifiedOwnerContract===true&&evidence.reviewBase===AP15_MAIN&&evidence.squashParent===AP15_MAIN&&
    ap14ExactPaths(evidence.finalChanges,AP15_POLICY_PATHS)&&
    ap14ExactPaths(changes,[...AP15_PREDECESSORS.flatMap(x=>x.changes),...AP15_POLICY_PATHS]),
    "AP15 reviewed source or policy, tree, gates or path inventory drift");
}

// AP22: one combined independently reviewed source + policy squash, tied
// to the last signed AP22/AP23 receipt and the exact already-tested app blobs.
// No generic central-shell allowlist or AP20 review waiver is introduced.
export const AP22_MENU_MODE="ap22-critical-menu";
export const AP22_MENU_PR=1061;
export const AP22_MENU_BRANCH="ap22-countdown-videolab-menu-20261226";
export const AP22_MENU_SOURCE_HEAD="439f9e4d5b6097d92ee7220aa8d0858601349b4d";
export const AP22_MENU_BASE=Object.freeze({
  "sourceSha": "3bec09b769bf1a59e42b1b4dad7053b1d0c7b444",
  "productionVersion": "3526ffe9-031d-4ae9-8817-9df1b5304cc5",
  "deploymentReceiptId": 8860305143,
  "runId": 51934167599,
  "environment": "ulc-linz-production-only-evidence"
});
export const AP22_MENU_APP_BLOBS=Object.freeze([
  {
    "path": "apps/ulc-linz/test/ap22-menu-navigation.test.ts",
    "status": "A",
    "blob": "e1da053b607401b09cbbbfee058218b7cf0f2a6b"
  },
  {
    "path": "apps/ulc-linz/test/countdown-settings-overlay-ui.test.ts",
    "status": "M",
    "blob": "795f9186484deb05e79fe670d9141496412c6f9a"
  },
  {
    "path": "apps/ulc-linz/worker/help-catalog.ts",
    "status": "M",
    "blob": "2e9a55bca9036023008b09678aa238db613c2504"
  },
  {
    "path": "apps/ulc-linz/worker/ui.ts",
    "status": "M",
    "blob": "877bb8dcaf5b9707873872c8922b7540378d82c1"
  }
].map(Object.freeze));
export const AP22_MENU_PATHS=Object.freeze([
  ...AP22_MENU_APP_BLOBS.map(({path,status})=>Object.freeze({path,status})),
  ...["tooling/ulc-linz-release-v2-admission.mjs",
    "tooling/ulc-linz-production-only-release.mjs",
    "tooling/ulc-linz-release-v2-admission.test.mjs"].map(path=>Object.freeze({path,status:"M"})),
]);
// AP22.1: independent critical review of the exact VideoLab page and
// deterministic T07 test fix, on the signed AP22 Production predecessor.
export const AP221_MENU_MODE="ap221-critical-videolab-page";
export const AP221_MENU_PR=1062;
export const AP221_MENU_BRANCH="ap221-videolab-page-20261226";
export const AP221_MENU_SOURCE_HEAD="be6ce5b343b2210d676de7c75bd9f4002736f514";
export const AP221_MENU_BASE=Object.freeze({
  sourceSha:"9b88ad6aa761c83e8a316b1b9aaed9521fc9a436",
  productionVersion:"5603b803-5511-42a4-9cef-0aa351fc02ac",
  deploymentReceiptId:8861816403,
  runId:51947037541,
  environment:"ulc-linz-production-only-evidence",
});
export const AP221_MENU_APP_BLOBS=Object.freeze([
  {path:"apps/ulc-linz/test/ap22-menu-navigation.test.ts",status:"M",blob:"49e7cc91bd072e0b208e2485040a04853f925284"},
  {path:"apps/ulc-linz/test/ap221-videolab-page.test.ts",status:"A",blob:"086206802a5af9d50c7bba60688d46c223e30079"},
  {path:"apps/ulc-linz/test/protected-athlete-erasure-operation.test.ts",status:"M",blob:"eade3aa2a09097e329a0910e88e5c74377097be4"},
  {path:"apps/ulc-linz/worker/help-catalog.ts",status:"M",blob:"687cb5cac4d9929b6729e8e1c6700ace6bf2320d"},
  {path:"apps/ulc-linz/worker/ui.ts",status:"M",blob:"6b9661c5b57776df447787b1cb3d5a84b958deb8"},
].map(Object.freeze));
export const AP221_MENU_PATHS=Object.freeze([
  ...AP221_MENU_APP_BLOBS.map(({path,status})=>Object.freeze({path,status})),
  ...["tooling/ulc-linz-release-v2-admission.mjs",
    "tooling/ulc-linz-production-only-release.mjs",
    "tooling/ulc-linz-release-v2-admission.test.mjs"].map(path=>Object.freeze({path,status:"M"})),
]);
// Only these two immutable one-off contracts are eligible. Match either
// identifier to enter the fail-closed lane; both must match to pass it.
const ap22MenuPins=Object.freeze([
  Object.freeze({mode:AP22_MENU_MODE,pr:AP22_MENU_PR,branch:AP22_MENU_BRANCH,base:AP22_MENU_BASE,
    sourceHead:AP22_MENU_SOURCE_HEAD,appBlobs:AP22_MENU_APP_BLOBS,paths:AP22_MENU_PATHS}),
  Object.freeze({mode:AP221_MENU_MODE,pr:AP221_MENU_PR,branch:AP221_MENU_BRANCH,base:AP221_MENU_BASE,
    sourceHead:AP221_MENU_SOURCE_HEAD,appBlobs:AP221_MENU_APP_BLOBS,paths:AP221_MENU_PATHS}),
]);
export const selectAp22MenuPin=pr=>ap22MenuPins.find(pin=>
  pr?.number===pin.pr||pr?.head?.ref===pin.branch);
function verifyAp22MenuAdmission({baseline,mainSha,pr,compare,changes,confirmation,evidence,independentReview,pin}){
  must(Object.entries(pin.base).every(([key,value])=>baseline[key]===value)&&
    pr.number===pin.pr&&pr.head.ref===pin.branch&&
    pr.head.repo?.full_name==="martinirrgeher-cloud/appbasis"&&
    pr.head.repo?.owner?.login==="martinirrgeher-cloud"&&
    compare.status==="ahead"&&compare.total_commits===1&&compare.commits.length===1&&
    compare.commits[0].sha===mainSha&&compare.commits[0].parents?.length===1&&
    compare.commits[0].parents[0].sha===baseline.sourceSha&&
    exactCriticalGo(confirmation,mainSha)&&independentReview===true,
    "AP22 requires exact signed predecessor, independent exact-head review, one squash and SHA GO");
  must(ap14ExactPaths(changes,pin.paths)&&
    evidence?.prNumber===pr.number&&evidence.reviewHead===pr.head.sha&&
    evidence.reviewBase===baseline.sourceSha&&evidence.squashParent===baseline.sourceSha&&
    evidence.verifiedFinalSourceTree===true&&evidence.verifiedFinalPRGates===true&&
    evidence.finalPolicyRequired===true&&evidence.uniqueFinalPR===true&&
    evidence.originalSourceAncestor===pin.sourceHead&&
    Array.isArray(evidence.appBlobs)&&evidence.appBlobs.length===pin.appBlobs.length&&
    pin.appBlobs.every(pin=>evidence.appBlobs.filter(x=>x.path===pin.path&&
      x.status===pin.status&&x.blob===pin.blob&&x.mode==="100644").length===1),
    "AP22 exact path, source blobs, reviewed tree or CI proof drift");
}

export function admitV2Release({baseline,mainSha,pr,compare,changes,
  reviews,comments,issueComments,mainCiPassed,maintenanceEvidence,additiveEvidence,ap13Evidence,ap131Evidence,ap132Evidence,ap17Evidence,v27Evidence,confirmation,presentation,ap20Review,externalReview,uiComposition,ap22MenuEvidence}={}){
  must(SHA.test(mainSha||"")&&baseline&&SHA.test(baseline.sourceSha||"")&&
    VERSION.test(baseline.productionVersion||"")&&
    Number.isSafeInteger(baseline.deploymentReceiptId)&&
    baseline.deploymentReceiptId>0&&
    Number.isSafeInteger(baseline.runId)&&baseline.runId>0&&
    baseline.environment==="ulc-linz-production-only-evidence"&&
    baseline.sourceSha!==mainSha,
    "signed previous release and new main must be distinct");
  assertV28NotGenericallyAdmitted({pr,changes});
  const v27=v27Evidence!==undefined;
  if(v27){
    must(!maintenanceEvidence&&!additiveEvidence&&!ap13Evidence&&!ap131Evidence&&!ap132Evidence&&!ap17Evidence&&!presentation,"V27 evidence must be isolated");
    verifyV27Admission({baseline,mainSha,pr,compare,changes,confirmation,evidence:v27Evidence});
  }
  const oneSquash=compare?.status==="ahead"&&compare.total_commits===1&&
    Array.isArray(compare.commits)&&compare.commits.length===1&&
    compare.commits[0]?.sha===mainSha;
  const ap20Eligible=(!maintenanceEvidence&&oneSquash)||
    maintenanceEvidence?.mode==="reviewed-bounded-app-chain"||
    (maintenanceEvidence?.mode===OPS_MODE&&maintenanceEvidence.postV27===true);
  const ap20Previous=maintenanceEvidence?compare?.commits?.at(-2)?.sha:baseline.sourceSha;
  const ap20=ap20Review!==undefined&&ap20Eligible&&!v27&&!additiveEvidence&&!ap13Evidence&&
    !ap131Evidence&&!ap132Evidence&&!ap17Evidence&&!presentation&&
    verifyAp20ReviewAdmission({pr,previousSha:ap20Previous,mergedSha:mainSha,
      changes:maintenanceEvidence?.finalChanges??changes,reviewEvidence:ap20Review,
      reviews,comments,issueComments});
  must(ap20Review===undefined||ap20,"AP20 evidence is not authorized for this exact review scope");
  // One signed-source PR, or a bounded independently reviewed noncritical chain.
  const retirement=maintenanceEvidence?.mode==="tp01-reviewed-critical-retirement"
    ?verifyReviewedRetirementBridge({
      baseline,mainSha,compare,finalPr:pr,
      segments:maintenanceEvidence.segments,
      finalChanges:maintenanceEvidence.finalChanges,
    }):null;
  const f11=maintenanceEvidence?.mode==="f11-reviewed-cumulative"
    ?verifyReviewedF11CumulativeBridge({
      baseline,mainSha,firstParentShas:maintenanceEvidence.firstParentShas,
      segments:maintenanceEvidence.segments,
      finalChanges:maintenanceEvidence.finalChanges,
      predecessorChanges:maintenanceEvidence.predecessorChanges,
      finalPr:pr,
    }):null;
  const vl05=maintenanceEvidence?.mode==="vl05-reviewed-additive"
    ?verifyVl05ReviewedChain({baseline,compare,mainSha,
      segments:maintenanceEvidence.segments,finalChanges:maintenanceEvidence.finalChanges,
      finalPr:pr,changes}):null;
  const f3=maintenanceEvidence?.mode===F3_MODE
    ?verifyF3ReviewedChain({baseline,compare,mainSha,segments:maintenanceEvidence.segments,
      finalChanges:maintenanceEvidence.finalChanges,finalPr:pr,changes}):null;
  const f31Retry=maintenanceEvidence?.mode===F31_RETRY_MODE
    ?verifyF31RetryChain({baseline,compare,mainSha,segments:maintenanceEvidence.segments,
      finalChanges:maintenanceEvidence.finalChanges,finalPr:pr,changes,
      failedAttemptVerified:maintenanceEvidence.failedAttemptVerified}):null;
  const f2=maintenanceEvidence?.mode===F2_MODE
    ?verifyF2ReviewedChain({baseline,compare,mainSha,segments:maintenanceEvidence.segments,
      finalChanges:maintenanceEvidence.finalChanges,finalPr:pr,changes}):null;
  const coordinated=maintenanceEvidence?.mode===V3_COORDINATED_MODE
    ?verifyV3CoordinatedTransition({baseline,mainSha,compare,finalPr:pr,
      segments:maintenanceEvidence.segments,finalChanges:maintenanceEvidence.finalChanges,
      verifiedFinalSourceTree:maintenanceEvidence.verifiedFinalSourceTree,changes}):null;
  const ap57=maintenanceEvidence?.mode===AP57_MODE
    ?verifyAp57CoordinatedTransition({baseline,mainSha,compare,finalPr:pr,
      segments:maintenanceEvidence.segments,finalChanges:maintenanceEvidence.finalChanges,
      verifiedFinalSourceTree:maintenanceEvidence.verifiedFinalSourceTree,changes}):null;
  const additive=maintenanceEvidence?.mode===V24_BOOTSTRAP_MODE
    ?verifyV24Bootstrap({baseline,compare,mainSha,finalPr:pr,changes,
      segments:maintenanceEvidence.segments,finalChanges:maintenanceEvidence.finalChanges,
      verifiedFinalSourceTree:maintenanceEvidence.verifiedFinalSourceTree})
    :maintenanceEvidence?.mode===V23_BOOTSTRAP_MODE
    ?verifyV23Bootstrap({baseline,compare,mainSha,finalPr:pr,changes,
      segments:maintenanceEvidence.segments,finalChanges:maintenanceEvidence.finalChanges,
      verifiedFinalSourceTree:maintenanceEvidence.verifiedFinalSourceTree})
    :Array.isArray(changes)&&changes.some(x=>ADDITIVE_DECLARATION.test(x.path))
      ?verifyReusableAdditive({baseline,compare,mainSha,finalPr:pr,changes,evidence:additiveEvidence,safePath}):null;
  const ops=maintenanceEvidence?.mode===AP12_MODE
    ?verifyAp12Recovery({baseline,mainSha,compare,pr,changes,maintenanceEvidence,confirmation})
    :maintenanceEvidence?.mode===OPS_MODE?verifyReviewedOpsChain({
    baseline,mainSha,compare,segments:maintenanceEvidence.segments,finalPr:pr,
    finalChanges:maintenanceEvidence.finalChanges,verifiedFinalSourceTree:maintenanceEvidence.verifiedFinalSourceTree,
    postV27:maintenanceEvidence.postV27,verifiedFinalPRGates:maintenanceEvidence.verifiedFinalPRGates,
    changes,safePath,isInertDocs:isInertDocumentationChanges,confirmation,finalAp20Review:ap20,
    finalUiComposition:uiComposition,finalIndependentReview:uiComposition!==undefined&&reviewOk({pr,reviews,comments,issueComments,externalReview,previousSha:ap20Previous,mergedSha:mainSha})}):null;
  const ap13Recovery=maintenanceEvidence?.mode===AP13_MODE;
  if(ap13Recovery){
    must(!additiveEvidence&&!ap13Evidence,"AP13 recovery must be isolated");
    verifyAp13Recovery({baseline,mainSha,pr,compare,changes,confirmation,evidence:maintenanceEvidence});
  }
  const ap14=maintenanceEvidence?.mode===AP14_MODE;
  if(ap14){
    must(!additiveEvidence&&!ap13Evidence&&!ap131Evidence&&!ap132Evidence&&!ap17Evidence&&!presentation,"AP14 evidence must be isolated");
    verifyAp14WorkerAdmission({baseline,mainSha,pr,compare,changes,confirmation,evidence:maintenanceEvidence});
  }
  const ap15=maintenanceEvidence?.mode===AP15_MODE;
  if(ap15){
    must(!additiveEvidence&&!ap13Evidence&&!ap131Evidence&&!ap132Evidence&&!ap17Evidence&&!presentation,"AP15 evidence must be isolated");
    verifyAp15WorkerAdmission({baseline,mainSha,pr,compare,changes,confirmation,evidence:maintenanceEvidence});
  }
  const ap18=maintenanceEvidence?.mode===AP18_MODE;
  if(ap18){
    must(!additiveEvidence&&!ap13Evidence&&!ap131Evidence&&!ap132Evidence&&!ap17Evidence&&!presentation,"AP18 evidence must be isolated");
    verifyAp18Chain({baseline,mainSha,pr,compare,changes,confirmation,evidence:maintenanceEvidence});
  }
  const maintenance=ap18||ap15||ap14||ap13Recovery||maintenanceEvidence===undefined||ops!==null||additive!==null||
    retirement!==null||f11!==null||vl05!==null||f3!==null||f31Retry!==null||f2!==null||coordinated!==null||ap57!==null?null:
    verifyV2MaintenancePrefix({
      baseline,mainSha,compare,finalPr:pr,
      segments:maintenanceEvidence.segments,
      finalChanges:maintenanceEvidence.finalChanges,
      reviewedAppSafePath:safePath,
      allowReviewedAppPrefix:maintenanceEvidence.mode==="reviewed-bounded-app-chain"||
        maintenanceEvidence.mode==="reviewed-v3-policy-transition",
      allowV3Transition:maintenanceEvidence.mode==="reviewed-v3-policy-transition",finalAp20Review:ap20,
    });
  must(oneSquash||ap18||ap15||ap14||ap13Recovery||ops!==null||additive!==null||maintenance!==null||retirement!==null||f11!==null||vl05!==null||f3!==null||f31Retry!==null||f2!==null||coordinated!==null||ap57!==null,
    "only independently reviewed single-source or exact pinned cumulative Main can release");
  must(pr&&Number.isSafeInteger(pr.number)&&pr.number>0&&
    pr.merged===true&&typeof pr.merged_at==="string"&&
    pr.merge_commit_sha===mainSha&&pr.base?.ref==="main"&&
    SHA.test(pr.head?.sha||"")&&
    pr.user?.login==="martinirrgeher-cloud"&&mainCiPassed===true,
    "merged single-source PR and complete main CI required");
  const layout=oneSquash&&!maintenanceEvidence&&!additiveEvidence&&!ap13Evidence&&!ap131Evidence&&!ap132Evidence&&!ap17Evidence&&
    presentation?.verifiedTree===true&&presentation.verifiedPRGates===true&&
    presentation.base===baseline.sourceSha&&presentation.head===pr.head.sha&&presentation.main===mainSha&&
    !isInertDocumentationChanges(changes)&&!requiresIndependentReview(changes,presentation.sources);
  const externalEligible=ap20Eligible&&!v27&&!additiveEvidence&&!ap13Evidence&&!ap131Evidence&&!ap132Evidence&&!ap17Evidence;
  const independentReview=reviewOk({pr,reviews,comments,issueComments,
    externalReview:externalEligible?externalReview:undefined,previousSha:ap20Previous,mergedSha:mainSha});
  const ap22Menu=selectAp22MenuPin(pr);
  must(ap22Menu||ap22MenuEvidence===undefined,"AP22 evidence outside pinned PR");
  if(ap22Menu){
    must(oneSquash&&!maintenanceEvidence&&!additiveEvidence&&!ap13Evidence&&!ap131Evidence&&
      !ap132Evidence&&!ap17Evidence&&!v27Evidence&&!presentation&&!ap20Review&&!uiComposition,
      "AP22 must use only its exact independent critical admission");
    verifyAp22MenuAdmission({baseline,mainSha,pr,compare,changes,confirmation,
      evidence:ap22MenuEvidence,independentReview,pin:ap22Menu});
  }
  const reviewedUi=oneSquash&&!maintenanceEvidence&&!ap20&&!v27&&!additiveEvidence&&!ap13Evidence&&!ap131Evidence&&!ap132Evidence&&!ap17Evidence&&
    independentReview&&exactCriticalGo(confirmation,mainSha)&&
    verifiedUiComposition({proof:uiComposition,previous:baseline.sourceSha,head:pr.head.sha,main:mainSha,changes,safePath});
  const layoutWaiver=layout&&presentation.ap20HistoryClear===true&&!hasAp20Intent(issueComments)&&!hasExternalReviewIntent(issueComments)&&!externalReview&&
    comments.length===0&&reviews.length===0&&
    !issueComments.some(x=>x.user?.login==="chatgpt-codex-connector[bot]");
  must(independentReview||ap20||layoutWaiver,
    "missing independent review of exact merged PR head");
  must(Array.isArray(changes)&&changes.length>0&&changes.length<=150,
    "missing or excessive release diff");
  const paths=changes.map(x=>x.path).sort();
  must(uniqueSorted(paths)&&changes.every(x=>
    /^[AMD]$/.test(x.status||"")&&typeof x.path==="string"&&
    !x.path.startsWith("/")&&!x.path.includes("..")),
    "unexpected changed source path/status");
  const v3Transition=maintenance?.sourceMode==="reviewed-v3-policy-transition";
  const docsPrefix=maintenance?.sourceMode==="reviewed-inert-docs-and-app-chain";
  if(maintenance?.sourceMode==="reviewed-bounded-app-chain"||v3Transition||docsPrefix){
    const policyChanges=v3Transition?changes.filter(x=>V3_POLICY_PATHS.includes(x.path)):[];
    if(v3Transition)must(exactV3PolicyPaths(policyChanges),
      "exact reviewed V3 policy transition missing from cumulative diff");
    const inertPaths=new Set(docsPrefix?maintenanceEvidence.segments
      .filter(s=>isInertDocumentationChanges(s.changes)&&
        s.verifiedDocumentationTree===true&&s.verifiedDocumentationReview===true)
      .flatMap(s=>s.changes.map(x=>x.path)):[]);
    // Only the independently proven exact M-only docs are exempt from the
    // app-path check; the full raw risk and all provider fences remain.
    must(changes.every(x=>!inertPaths.has(x.path)||x.status==="M"),
      "inert documentation has unexpected cumulative status");
    const appChanges=changes.filter(x=>!policyChanges.includes(x)&&!inertPaths.has(x.path));
    const ap20Paths=new Set(maintenance.ap20Paths??[]);
    must(appChanges.every(x=>(x.status==="A"||x.status==="M")&&
      (safePath(x.path)||(ap20Paths.has(x.path)&&isAp20ReviewablePath(x.path)))),
      "cumulative reviewed app chain contains a protected path or deletion");
    must(appChanges.some(x=>/^apps\/ulc-linz\/worker\//.test(x.path)||
      (ap20Paths.has(x.path)&&isAp20DeployablePath(x.path)))&&
      ["FAST","STANDARD"].includes(classifyReleaseChanges(appChanges,{
      baseSha:baseline.sourceSha,headSha:mainSha,
    }).risk), "cumulative reviewed app chain is not a noncritical app release");
    const segmentPaths=new Set([...maintenanceEvidence.segments.flatMap(s=>s.changes),
      ...maintenanceEvidence.finalChanges].map(x=>x.path));
    must(changes.every(x=>segmentPaths.has(x.path)),
      "cumulative changed paths missing from exact reviewed segments");
  }
  const ap13=pr.number===1021||ap13Recovery;
  if(pr.number===1021){
    must(!maintenanceEvidence&&!additiveEvidence&&oneSquash,"AP13 requires a single isolated squash");
    verifyAp13Admission({baseline,mainSha,pr,compare,changes,confirmation,evidence:ap13Evidence});
  }
  const ap131=pr.head.ref===AP131_BRANCH;
  const ap132=pr.head.ref===AP132_BRANCH;
  if(ap131||ap132){
    const e=ap132?ap132Evidence:ap131Evidence;
    const pin=ap132?AP132_BASE:AP131_BASE;
    const inventory=ap132?AP132_PATHS:AP131_PATHS;
    must(!(ap132?ap131Evidence:ap132Evidence),"mixed AP13 patch evidence");
    must(!ap13&&!ap13Evidence&&!maintenanceEvidence&&!additiveEvidence&&oneSquash&&
      Object.entries(pin).every(([key,value])=>baseline[key]===value)&&
      compare.commits[0].parents?.length===1&&compare.commits[0].parents[0].sha===baseline.sourceSha&&
      confirmation==="ULC-PRODUCTION-ONLY-APPROVED:"+mainSha,
      "AP13 patch requires exact signed predecessor, isolated squash and SHA GO");
    must(e?.prNumber===pr.number&&e.reviewHead===pr.head.sha&&
      (ap132?e.reviewBase:e.reviewParent)===baseline.sourceSha&&
      e.squashParent===baseline.sourceSha&&e.appTree===(ap132?AP132_APP_TREE:AP131_APP_TREE)&&
      e.verifiedFinalPRGates===true&&e.verifiedFinalSourceTree===true&&e.finalPolicyRequired===true&&
      paths.length===inventory.length&&paths.every((path,i)=>path===inventory[i])&&
      changes.every(x=>x.status==="M"),"AP13 patch PR, source tree, gates or inventory drift");
  }
  const ap17=pr.head.ref===AP17_BRANCH;
  if(ap17){
    must(!maintenanceEvidence&&!additiveEvidence&&!ap13Evidence&&!ap131Evidence&&!ap132Evidence&&!presentation&&
      oneSquash&&Object.entries(AP17_BASE).every(([key,value])=>baseline[key]===value)&&
      compare.commits[0].parents?.length===1&&compare.commits[0].parents[0].sha===baseline.sourceSha&&
      confirmation==="ULC-PRODUCTION-ONLY-APPROVED:"+mainSha,
      "AP17 requires exact signed predecessor, direct reviewed squash and SHA GO");
    must(ap17Evidence?.prNumber===pr.number&&ap17Evidence.reviewHead===pr.head.sha&&
      ap17Evidence.reviewBase===baseline.sourceSha&&ap17Evidence.squashParent===baseline.sourceSha&&
      ap17Evidence.appTree===AP132_APP_TREE&&ap17Evidence.verifiedFinalSourceTree===true&&
      ap17Evidence.verifiedFinalPRGates===true&&ap17Evidence.finalPolicyRequired===true&&
      changes.length===AP17_PATHS.length&&AP17_PATHS.every(expected=>
        changes.some(actual=>actual.path===expected.path&&actual.status===expected.status)),
      "AP17 policy PR, source tree, gates or inventory drift");
  }else must(ap17Evidence===undefined,"AP17 evidence outside pinned branch");
  const vl06=isExactVl06Release({baseline,oneSquash,changes});
  if(!ap22Menu&&!v27&&!ap18&&!ap15&&!ap14&&!ap17&&!ap132&&!ap131&&!ap13&&!ops&&!additive&&!maintenance&&!retirement&&!f11&&!vl05&&!vl06&&!f3&&!f31Retry&&!f2&&!coordinated&&!ap57){
    must(changes.every(x=>safePath(x.path)||(reviewedUi&&x.path===REVIEWED_UI_PATH)||(layout&&(independentReview||layoutWaiver)&&x.path.endsWith(".css"))||
      (ap20&&isAp20ReviewablePath(x.path))),
      "ordinary app update modifies protected source, schema, auth, secrets or workflow");
    const classification=classifyReleaseChanges(changes,{
      baseSha:baseline.sourceSha,headSha:mainSha,
    });
    must(classification.risk!=="CRITICAL",
      "critical update requires separately reviewed security/migration release");
  }
  const risk=classifyReleaseChanges(changes,{
    baseSha:baseline.sourceSha,headSha:mainSha,
  }).risk;
  must(!ap20||ap20Review.policyVersion!==3||maintenanceEvidence||
    risk!=="NONE"&&changes.some(x=>isAp20DeployablePath(x.path)),
    "AP20.2 test/docs-only source cannot authorize a Worker release");
  must(!ap22Menu||risk==="CRITICAL","AP22 must retain CRITICAL release risk");
  must(!v27||risk==="CRITICAL","V27 must retain CRITICAL risk");
  must(!ap18||risk==="CRITICAL","AP18 must retain CRITICAL risk");
  must(!ap15||risk==="CRITICAL","AP15 must retain CRITICAL risk");
  must(!ap14||risk==="CRITICAL","AP14 must retain CRITICAL risk");
  must(!ap17||risk==="CRITICAL","AP17 policy must retain CRITICAL risk");
  must(!ap132||risk==="CRITICAL","AP13.2 must retain CRITICAL risk");
  must(!ap131||risk==="CRITICAL","AP13.1 must retain CRITICAL risk");
  must(!ap13||risk==="CRITICAL","AP13 must retain CRITICAL risk");
  must(!ops||risk==="CRITICAL"||(ops.reviewedUiOnlyChain===true&&risk==="STANDARD"),"reviewed maintenance must preserve CRITICAL release risk");
  must(!retirement||risk==="CRITICAL",
    "pinned historical critical workflow and security changes must remain CRITICAL");
  must(!f11||risk==="CRITICAL",
    "F11 cumulative workflow retirement must retain CRITICAL release risk");
  must(!vl06||risk==="CRITICAL","VL06 must retain CRITICAL release risk");
  must(!f3||risk==="CRITICAL","F3 must retain CRITICAL release risk");
  must(!f31Retry||risk==="CRITICAL","F3.1 recovery policy must retain CRITICAL release risk");
  must(!f2||risk==="CRITICAL","F2 exact policy bridge must retain CRITICAL release risk");
  must((!v3Transition&&!coordinated)||risk==="CRITICAL","V3 policy transition must retain CRITICAL release risk");
  must(!ap57||risk==="CRITICAL","AP5/AP7 must retain CRITICAL release risk");
  must(!additive||risk==="CRITICAL","migration-first must retain CRITICAL release risk");
  must(!vl05||risk==="CRITICAL",
    "VL05 additive schema chain must retain CRITICAL release risk");
  must(risk!=="NONE"||changes.some(x=>
    /^apps\/ulc-linz\/worker\//.test(x.path)),
    "no deployable application changes");
  return Object.freeze({
    version:2,releaseId:"ulc-v2-"+mainSha.slice(0,16),
    baseline:Object.freeze({...baseline}),
    reviewed:Object.freeze({sourceSha:mainSha,pullRequest:pr.number,
      reviewHeadSha:pr.head.sha}),
    sourceDiffPaths:Object.freeze(paths),risk,
    ...(ap20?{reviewBasis:ap20Review.policyVersion===3?"verified-ap202-risk-assessment":"verified-ap20-exact-scope"}:{}),
    ...(externalEligible&&externalReview&&independentReview&&
      verifyOwnerConfirmedReview({pr,previousSha:ap20Previous,mergedSha:mainSha,issueComments,evidence:externalReview})&&
      !reviewOk({pr,reviews,comments,issueComments})?{reviewBasis:"owner-confirmed-independent-codex-chat"}:{}),
    ...(layoutWaiver?{reviewBasis:changes.every(({path})=>functionalSortOnly(path,presentation.sources[path]?.before,presentation.sources[path]?.after))
      ?"verified-functional-sort-diff":"verified-layout-diff"}:{}),
    ...(additive?{additiveMigration:additive.migration}:{}),
    sourceMode:ap22Menu?ap22Menu.mode:v27?V27_MODE:ap18?AP18_MODE:ap15?AP15_MODE:ap14?AP14_MODE:ap17?AP17_MODE:ap132?AP132_MODE:ap131?AP131_MODE:ap13?AP13_MODE:ops?ops.sourceMode:additive?additive.sourceMode:retirement?retirement.sourceMode:
      f11?f11.sourceMode:vl05?vl05.sourceMode:
      vl06?VL06_MODE:f3?f3.sourceMode:f31Retry?f31Retry.sourceMode:f2?f2.sourceMode:coordinated?coordinated.sourceMode:ap57?ap57.sourceMode:maintenance?maintenance.sourceMode:"reviewed-app-only",
  });
}

/** Verify exact PR-head GitHub Actions; successful MAIN CI is not a
 * substitute for failed, skipped or incomplete pull_request checks. */
const WORKFLOW_RUNS=Object.freeze({
  ci:{path:".github/workflows/ci.yml",
    names:["PR scope","Quality gate","Identity PostgreSQL E2E"]},
  risk:{path:".github/workflows/appbasis-release-v2-policy.yml",
    names:["Classify actual Git diff, verify tests (NO PROVIDER WRITE)"]},
  canonical:{path:".github/workflows/ulc-linz-k03c-canonical-build.yml",
    names:["Canonical Stage/Production Wrangler bundles (NO PROVIDER)"]},
  policy:{path:".github/workflows/ulc-linz-production-only-source-policy.yml",
    names:["source-policy-no-provider"]},
});
function verifyV2Run({pr,inventory,jobs,kind,required,branchPrs,docsOnly=false}){
  const cfg=WORKFLOW_RUNS[kind];
  must(cfg&&inventory&&Number.isSafeInteger(inventory.total_count)&&
    Array.isArray(inventory.workflow_runs)&&
    inventory.total_count===inventory.workflow_runs.length&&
    inventory.total_count<100,
    "PR workflow history not exact or truncated: "+kind);
  if(!required&&inventory.total_count===0)return true;
  must(inventory.total_count===1,"PR workflow missing or repeated: "+kind);
  const run=inventory.workflow_runs[0];
  // Run.pull_requests is mutable and can become [] AFTER squash merge.
  // Independently identify exactly ONE historical PR that owned this
  // repository/branch/SHA at the moment this particular run was created.
  // Do not separately search for the number in the full inventory: the
  // numbered PR must itself be the unique eligible historical candidate.
  const atRun=Date.parse(run?.created_at||"");
  const historic=Array.isArray(branchPrs)&&branchPrs.length>0&&
    branchPrs.length<100
    ?branchPrs.filter(candidate=>
      candidate.head?.ref===pr.head.ref&&
      candidate.head?.sha===pr.head.sha&&
      candidate.head?.repo?.full_name==="martinirrgeher-cloud/appbasis"&&
      candidate.head?.repo?.owner?.login==="martinirrgeher-cloud"&&
      candidate.base?.ref==="main"&&
      Number.isFinite(Date.parse(candidate.created_at||""))&&
      Date.parse(candidate.created_at)<=atRun&&
      (candidate.closed_at===null||
        (Number.isFinite(Date.parse(candidate.closed_at||""))&&
          Date.parse(candidate.closed_at)>=atRun)))
    :[];
  const linkedToExactPr=historic.length===1&&
    historic[0]?.number===pr.number&&
    historic[0]?.created_at===pr.created_at;
  must(run?.event==="pull_request"&&
    run.path===cfg.path&&run.head_sha===pr.head.sha&&
    run.head_branch===pr.head.ref&&
    run.status==="completed"&&run.conclusion==="success"&&
    run.run_attempt===1&&Number.isSafeInteger(run.id)&&run.id>0&&
    Array.isArray(run.pull_requests)&&
    (run.pull_requests.length===1
      ? run.pull_requests[0]?.number===pr.number&&
        run.pull_requests[0]?.head?.sha===pr.head.sha
      : run.pull_requests.length===0&&
        pr.merged===true&&
        Number.isFinite(atRun)&&
        Number.isFinite(Date.parse(pr.created_at||""))&&
        Number.isFinite(Date.parse(pr.merged_at||""))&&
        Date.parse(pr.created_at)<=atRun&&
        atRun<Date.parse(pr.merged_at)&&
        linkedToExactPr),
    "required PR workflow not completed/success on reviewed HEAD: "+kind);
  must(jobs&&Array.isArray(jobs.jobs)&&
    jobs.total_count===jobs.jobs.length&&jobs.total_count<100,
    "PR workflow jobs not complete: "+kind);
  for(const name of cfg.names){
    const hits=jobs.jobs.filter(x=>x.name===name);
    const expected=docsOnly&&kind==="ci"&&name!=="PR scope"?"skipped":"success";
    must(hits.length===1&&hits[0].run_id===run.id&&
      hits[0].status==="completed"&&hits[0].conclusion===expected&&
      hits[0].run_attempt===1,
      "mandatory PR test failed/skipped/incomplete: "+name);
  }
  must(jobs.jobs.every(x=>x.conclusion==="success"||
    x.conclusion==="skipped"),
    "PR workflow contains failed or pending jobs: "+kind);
  return true;
}
// Export the same independent review contract for each historical source-only
// PR; the protected release runner always reads the actual GitHub evidence.
export const verifyV2SourceChainReview=evidence=>reviewOk(evidence);
export function verifyV2PRGates({pr,checks,requirePolicy,branchPrs,
  documentationChanges,verifiedDocumentationTree,requireCanonical=false}={}){
  must(pr&&SHA.test(pr.head?.sha||"")&&
    typeof pr.head.ref==="string"&&pr.head.ref.length>0&&
    checks&&typeof checks==="object"&&
    typeof requirePolicy==="boolean",
    "PR evidence or policy applicability missing");
  const docsOnly=documentationChanges!==undefined||verifiedDocumentationTree!==undefined;
  must(!docsOnly||((isInertDocumentationChanges(documentationChanges)||ap12Docs(pr,documentationChanges))&&
    verifiedDocumentationTree===true&&requirePolicy===false),
    "skipped jobs require independently verified inert documentation tree");
  verifyV2Run({pr,kind:"ci",required:true,branchPrs,...checks.ci,docsOnly});
  verifyV2Run({pr,kind:"risk",required:true,branchPrs,...checks.risk});
  verifyV2Run({pr,kind:"policy",required:requirePolicy,
    branchPrs,...checks.policy});
  if(requireCanonical)verifyV2Run({pr,kind:"canonical",required:true,branchPrs,...checks.canonical});
  return true;
}
