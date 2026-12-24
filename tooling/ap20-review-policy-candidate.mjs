/**
 * AP20 source candidate. Pure review classification, never release authorization.
 * A caller must derive the inventory from immutable Git objects and authenticate
 * the exact-scope diff assessment. Until the runner integrates those proofs,
 * existing admission and review rules are authoritative.
 */
import {createHash} from "node:crypto";
import {classifyReleaseChanges} from "./appbasis-release-v2-risk.mjs";

const SHA=/^[a-f0-9]{40}$/;
const HEX=/^[a-f0-9]{64}$/;
const PROTECTED=/^(?:tooling\/|\.github\/|core\/|packages\/)|(?:^|[\/._-])(?:auth|authentication|authorization|access|admin|identity|account|user|role|roles|permission|permissions|grant|revoke|scope|security|privacy|private|secret|credential|token|password|session|sessions|audit|actor|owner|guard|policy|production|preview|protected|release|deploy|backup|restore|recovery|retention|deletion|delete|erasure|migration|migrations|postgres|repository|persistence|database|sql|http|api|runtime|lifecycle)(?:[\/._-]|$)/i;
const ROOT_RUNTIME=new Set(["apps/ulc-linz/worker/app.ts","apps/ulc-linz/worker/index.ts","apps/ulc-linz/worker/ui.ts","apps/ulc-linz/worker/postgres.ts"]);
const UI=/^apps\/ulc-linz\/(?:src\/[a-zA-Z0-9_./-]+\.(?:css|tsx|jsx|ts|js)|worker\/[a-z0-9-]+-(?:ui|controller-script|domain|format|view-model)\.ts)$/;
const DOMAIN=/^modules\/(?:exercise-catalog|training-blocks|training-plans)\/src\/(?:domain|format|presentation)\/[a-zA-Z0-9_./-]+\.(?:ts|tsx)$/;
const TEST=/^(?:apps\/ulc-linz\/test|modules\/(?:exercise-catalog|training-blocks|training-plans)\/test)\/[a-zA-Z0-9_./-]+\.test\.(?:ts|tsx|mjs)$/;
const FLAGS=["authorizationChanged","dataAccessChanged","dataWriteChanged","schemaChanged","securityControlsChanged","releasePolicyChanged","testProtectionReduced","uncertainScope"];
const critical=(reason,releaseRisk=null)=>Object.freeze({reviewRisk:"CRITICAL",releaseRisk,requiresIndependentReview:true,reason,deploymentAuthorized:false});
function scopePath(path){
  return typeof path==="string"&&!ROOT_RUNTIME.has(path)&&!PROTECTED.test(path)&&
    (UI.test(path)||DOMAIN.test(path)||TEST.test(path));
}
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
