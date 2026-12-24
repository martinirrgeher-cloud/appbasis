/** AP20: pure review-risk and exact GitHub assessment verification.
 *  Never grants deployment or overrides the existing release-risk classifier.
 *  The protected runner supplies immutable tree/patch evidence and actual
 *  GitHub API comment/review inventories; a PR-authored file/label is not proof.
 */
import {createHash} from "node:crypto";
import {classifyReleaseChanges} from "./appbasis-release-v2-risk.mjs";

const SHA=/^[a-f0-9]{40}$/;
const HEX=/^[a-f0-9]{64}$/;
const PROTECTED=/^(?:tooling\/|\.github\/|core\/|packages\/)|(?:^|[\/._-])(?:auth|authentication|authorization|access|admin|identity|account|user|role|roles|permission|permissions|grant|revoke|scope|security|privacy|private|secret|credential|token|password|session|sessions|audit|actor|owner|guard|policy|production|preview|protected|release|deploy|backup|restore|recovery|retention|deletion|delete|erasure|migration|migrations|postgres|repository|persistence|database|sql|http|api|runtime|lifecycle)(?:[\/._-]|$)/i;
const ROOT_RUNTIME=new Set(["apps/ulc-linz/worker/app.ts","apps/ulc-linz/worker/index.ts","apps/ulc-linz/worker/ui.ts","apps/ulc-linz/worker/postgres.ts"]);
const UI=/^apps\/ulc-linz\/(?:src\/[a-zA-Z0-9_./-]+\.css|worker\/[a-z0-9-]+-(?:ui|controller-script|domain|format|view-model)\.ts)$/;
const DOMAIN=/^modules\/(?:exercise-catalog|training-blocks|training-plans)\/src\/(?:domain|format|presentation)\/[a-zA-Z0-9_./-]+\.(?:ts|tsx)$/;
const TEST=/^(?:apps\/ulc-linz\/test|modules\/(?:exercise-catalog|training-blocks|training-plans)\/test)\/[a-zA-Z0-9_./-]+\.test\.(?:ts|tsx|mjs)$/;
const FLAGS=["authorizationChanged","dataAccessChanged","dataWriteChanged","schemaChanged","securityControlsChanged","releasePolicyChanged","testProtectionReduced","uncertainScope"];
const critical=(reason,releaseRisk=null)=>Object.freeze({reviewRisk:"CRITICAL",releaseRisk,requiresIndependentReview:true,reason,deploymentAuthorized:false});
function scopePath(path){
  return typeof path==="string"&&!ROOT_RUNTIME.has(path)&&!PROTECTED.test(path)&&
    (UI.test(path)||DOMAIN.test(path)||TEST.test(path));
}
export const isAp20DeployablePath=path=>scopePath(path)&&(UI.test(path)||DOMAIN.test(path));
export const isAp20CssPath=path=>scopePath(path)&&/^apps\/ulc-linz\/src\/[^/].*\.css$/.test(path);
export function reviewInventoryDigest({baseSha,headSha,changes}={}){
  if(!SHA.test(baseSha||"")||!SHA.test(headSha||"")||baseSha===headSha||
    !Array.isArray(changes)||changes.length===0||changes.length>150)throw Error("invalid exact inventory");
  const files=changes.map(({path,status,beforeSha,afterSha,beforeMode,afterMode})=>{
    if(typeof path!=="string"||!scopePath(path)||!["A","M"].includes(status)||
      !SHA.test(afterSha||"")||afterMode!=="100644"||
      (status==="M"&&(!SHA.test(beforeSha||"")||beforeSha===afterSha||beforeMode!=="100644"))||
      (status==="A"&&(beforeSha!==null||beforeMode!==null)))
      throw Error("unproven or protected source inventory");
    return {path,status,beforeSha,afterSha,beforeMode,afterMode};
  }).sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
  if(new Set(files.map(x=>x.path)).size!==files.length)throw Error("duplicate source path");
  return createHash("sha256").update(JSON.stringify({baseSha,headSha,files})).digest("hex");
}
/**
 * 'assessment' is the targeted non-independent Chat/operator diff assessment.
 * Its authentication and production evidence binding are deliberately NOT
 * implemented here. Never use a PR-supplied JSON object as trusted evidence.
 */
export function classifyReviewCandidate({baseSha,headSha,changes,assessment}={}){
  let manifest;
  try{manifest=classifyReleaseChanges(changes,{baseSha,headSha});}
  catch{return critical("invalid or incomplete release classification");}
  if(!["FAST","STANDARD"].includes(manifest.risk))
    return critical("existing release classifier is not FAST/STANDARD",manifest.risk);
  let digest;
  try{digest=reviewInventoryDigest({baseSha,headSha,changes});}
  catch{return critical("protected/unknown path, status, mode or source identity",manifest.risk);}
  if(!assessment||!HEX.test(assessment.inventorySha256||"")||
    assessment.inventorySha256!==digest||assessment.baseSha!==baseSha||
    assessment.headSha!==headSha||
    FLAGS.some(key=>assessment[key]!==false)||
    assessment.diffReviewed!==true)
    return critical("missing, stale or adverse exact-scope assessment",manifest.risk);
  return Object.freeze({reviewRisk:manifest.risk,releaseRisk:manifest.risk,
    requiresIndependentReview:false,reason:"noncritical exact-scope candidate only",
    inventorySha256:digest,deploymentAuthorized:false});
}

export const AP20_POLICY_PATH="tooling/ulc-linz-production-only-ap20.mjs";
const OWNER="martinirrgeher-cloud";
const REPOSITORY=OWNER+"/appbasis";
const MARKER="<!-- ulc-ap20-scope:v1 ";
export const hasAp20Assessment=issueComments=>Array.isArray(issueComments)&&
  issueComments.some(c=>c?.user?.login===OWNER&&typeof c.body==="string"&&c.body.includes(MARKER));

// Defence in depth, NOT a proof of semantic safety. The exact-scope
// assessment is still required. Suspicious changed code uses CRITICAL review.
// Examine removed as well as added lines; a removed guard is equally sensitive.
const SENSITIVE_DIFF=/\b(?:auth(?:entication|orization|orize|orized|enticate)?|authorize[A-Z]\w*|assert\w*(?:Actor|Permission|Scope|Session|Owner)|permission\w*|scope\w*|membership\w*|isAdmin|isTrainer|canEdit|canView|hasPermission|capabilit\w*|role\w*|session\w*|credentials?\w*|password\w*|secrets?\w*|tokens?\w*|tenant\w*|organizationId|orgId|principal\w*|\w*Postgres\w*|\w*Sql\w*|\w*Sqlite\w*|fetch|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|indexedDB|document\.cookie|innerHTML|outerHTML|insertAdjacentHTML|eval|Function|dangerouslySetInnerHTML|require\s*\(|import\s*\(|GRANT|REVOKE|SELECT|INSERT|UPDATE|DELETE|TRUNCATE|DROP)\b|(?:\/api\/|\/auth\/)|\b(?:skip|only|todo)\s*\(/;
export function isAp20PatchNoncritical(patch){
  if(typeof patch!=="string"||patch.length===0||patch.length>1024*1024)return false;
  let inHunk=false,changes=0;
  for(const line of patch.split("\n")){
    if(line.startsWith("diff --git ")){inHunk=false;continue;}
    if(/^@@ -\d+(?:,\d+)? \+\d+(?:,\d+)? @@/.test(line)){inHunk=true;continue;}
    if(inHunk&&(line.startsWith("+")||line.startsWith("-"))){
      changes++;
      if(SENSITIVE_DIFF.test(line.slice(1)))return false;
    }
  }
  return changes>0;
}

const pairs=files=>Array.isArray(files)?JSON.stringify(files.map(({path,status})=>({path,status}))
  .sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0)):null;
// The authenticated OWNER comment is a targeted Chat/operator diff
// assessment, not an independent review. It cannot satisfy critical gates.
export function verifyAp20ReviewAdmission({pr,previousSha,mergedSha,changes,reviewEvidence,
  reviews,comments,issueComments}={}){
  if(!reviewEvidence||pr?.merged!==true||pr.merge_commit_sha!==mergedSha||
    !Number.isSafeInteger(pr.number)||pr.number<=0||pr.base?.ref!=="main"||
    pr.user?.login!==OWNER||pr.head?.repo?.full_name!==REPOSITORY||
    pr.head?.repo?.owner?.login!==OWNER||!SHA.test(pr.head?.sha||"")||
    !SHA.test(previousSha||"")||!SHA.test(mergedSha||"")||
    reviewEvidence.baseSha!==previousSha||reviewEvidence.headSha!==pr.head.sha||
    reviewEvidence.mergedSha!==mergedSha||reviewEvidence.verifiedTree!==true||
    reviewEvidence.verifiedPRGates!==true||reviewEvidence.policyAlreadyPresent!==true||
    pairs(changes)!==pairs(reviewEvidence.inventory)||
    !Array.isArray(reviewEvidence.patchProofs)||
    pairs(changes)!==pairs(reviewEvidence.patchProofs)||
    !reviewEvidence.patchProofs.every(x=>x.noncritical===true)||
    !Array.isArray(reviews)||reviews.length!==0||
    !Array.isArray(comments)||comments.length!==0||
    !Array.isArray(issueComments)||issueComments.length>=100||
    issueComments.some(x=>x.user?.login==="chatgpt-codex-connector[bot]"))
    return false;
  const markers=issueComments.filter(c=>c?.user?.login===OWNER&&
    typeof c.body==="string"&&c.body.includes(MARKER));
  if(!markers.length)return false;
  // API issues/comment order is chronological. An edited/stale last marker
  // cannot be replaced by an older successful assessment.
  const current=markers.at(-1),at=Date.parse(current.created_at||""),
    updated=Date.parse(current.updated_at||""),merged=Date.parse(pr.merged_at||""),
    created=Date.parse(pr.created_at||"");
  if(current.user.type!=="User"||current.author_association!=="OWNER"||
    !Number.isSafeInteger(current.id)||current.id<=0||
    !Number.isFinite(at)||!Number.isFinite(updated)||!Number.isFinite(merged)||
    !Number.isFinite(created)||created>at||at>merged||updated!==at)
    return false;
  const match=/^(?:AP20 gezielte Diff-Pruefung: PASS \(kein unabhaengiges Review\)\n\n)?<!-- ulc-ap20-scope:v1 ([^\n\r]+) -->$/.exec(current.body);
  if(!match)return false;
  let assessment;
  try{assessment=JSON.parse(match[1]);}catch{return false;}
  if(assessment?.prNumber!==pr.number)return false;
  const result=classifyReviewCandidate({baseSha:previousSha,headSha:pr.head.sha,
    changes:reviewEvidence.inventory,assessment});
  return result.requiresIndependentReview===false;
}

/** Build the owner-comment text after (not instead of) the targeted full diff
 * assessment. The GitHub author, actual tree, CI and patch are verified later.
 */
export function buildAp20AssessmentComment({prNumber,baseSha,headSha,changes,assessment}={}){
  if(!Number.isSafeInteger(prNumber)||prNumber<=0)throw Error("AP20 invalid PR identity");
  const inventorySha256=reviewInventoryDigest({baseSha,headSha,changes});
  const evidence={...assessment,prNumber,baseSha,headSha,inventorySha256};
  const result=classifyReviewCandidate({baseSha,headSha,changes,assessment:evidence});
  if(result.requiresIndependentReview)throw Error("AP20 critical or unassessed scope");
  return "AP20 gezielte Diff-Pruefung: PASS (kein unabhaengiges Review)\n\n"+
    MARKER+JSON.stringify(evidence)+" -->";
}
