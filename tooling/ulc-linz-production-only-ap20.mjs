/** AP20: pure review-risk and exact GitHub assessment verification.
 *  Never grants deployment or overrides the existing release-risk classifier.
 *  The protected runner supplies immutable tree/patch evidence and actual
 *  GitHub API comment/review inventories; a PR-authored file/label is not proof.
 */
import {createHash} from "node:crypto";
import {classifyReleaseChanges} from "./appbasis-release-v2-risk.mjs";
import {AP202_VERSION,AP202_POLICY_PATH,validAp202Assessment,ap202PathKind,
  isAp202ReviewablePath,isAp202DeployablePath} from "./ulc-linz-production-only-ap202-risk.mjs";
export {AP202_VERSION,AP202_POLICY_PATH,validAp202Assessment};

const SHA=/^[a-f0-9]{40}$/;
const HEX=/^[a-f0-9]{64}$/;
const PROTECTED=/^(?:tooling\/|\.github\/|core\/|packages\/)|(?:^|[\/._-])(?:auth|authentication|authorization|access|admin|identity|account|user|role|roles|permission|permissions|grant|revoke|scope|security|privacy|private|secret|credential|token|password|session|sessions|audit|actor|owner|guard|policy|production|preview|protected|release|deploy|backup|restore|recovery|retention|deletion|delete|erasure|migration|migrations|postgres|repository|persistence|database|sql|http|api|runtime|lifecycle)(?:[\/._-]|$)/i;
const HELP_HTML="apps/ulc-linz/worker/start-help-ui.ts";
const DESIGN="apps/ulc-linz/worker/design-system.ts";
const CSS=/^apps\/ulc-linz\/src\/[a-zA-Z0-9_./-]+\.css$/;
const FLAGS=["authorizationChanged","dataAccessChanged","dataWriteChanged","schemaChanged","securityControlsChanged","releasePolicyChanged","testProtectionReduced","uncertainScope"];
const critical=(reason,releaseRisk=null)=>Object.freeze({reviewRisk:"CRITICAL",releaseRisk,requiresIndependentReview:true,reason,deploymentAuthorized:false});
function scopePath(path){
  return typeof path==="string"&&!PROTECTED.test(path)&&!path.includes("..")&&!path.includes("//")&&
    ([HELP_HTML,DESIGN].includes(path)||CSS.test(path));
}
export const isAp20ReviewablePath=path=>scopePath(path)||isAp202ReviewablePath(path);
export const isAp20DeployablePath=path=>scopePath(path)||isAp202DeployablePath(path);
export const isAp20InventoryPath=(path,policyVersion=2)=>policyVersion===2?scopePath(path):
  policyVersion===AP202_VERSION&&isAp202ReviewablePath(path);
export const isAp20CssPath=path=>scopePath(path)&&CSS.test(path);
// Mechanically bounded changes, not a filename/keyword security claim. Only
// already-reviewed files may use this lane. Unchanged bytes retain their
// independently reviewed meaning; all other source goes through CRITICAL.
const plainText=text=>!/[<>`\\${}\x00-\x08\x0b\x0c\x0e-\x1f]/.test(text)&&
  !/&(?!amp;|lt;|gt;|quot;|apos;|nbsp;)/.test(text);
function normalizeHelpHtml(source){
  const match=/(^|\n)export const ULC_START_HELP_HTML = `([^`]*)`;/.exec(source);
  if(!match||source.indexOf(match[0])!==source.lastIndexOf(match[0]))return null;
  const html=match[2];if(/[$\\]/.test(html))return null;
  const chunks=html.split(/(<[^>]*>)/);
  for(let i=0;i<chunks.length;i++){
    if(i%2===0){if(!plainText(chunks[i]))return null;}
    else if(!/^<\/?(?:section|header|span|div|p|h2|details|summary|strong|small|ol|li)(?: (?:class|id|aria-labelledby|aria-hidden)="[a-zA-Z0-9_ -]+")*>$/.test(chunks[i]))return null;
  }
  return source.replace(match[0],match[0].replace(html,chunks.map((x,i)=>i%2?x:"[TEXT]").join("")));
}
const normalizeSpacing=css=>css.replace(/([;{]\s*(?:gap|row-gap|column-gap|padding(?:-inline|-block|-top|-right|-bottom|-left)?|border-radius)\s*:\s*)(?:[0-9]|[12][0-9]|3[0-2])px(?=\s*[;}])/g,"$1[SPACING]px");
function normalizeCss(source){
  if(!/^[a-zA-Z0-9_ \t\r\n.#,:;{}%+\-]*$/.test(source))return null;
  return normalizeSpacing(source);
}
function normalizeDesign(source){
  // Only the existing literal CSS exports, including their unchanged
  // interpolation of a fixed selector. No changes to shared JS or selectors.
  const names=new Set(["ULC_DIALOG_CSS","ULC_PAGE_LAYOUT_CSS","ULC_LIST_INTERACTION_CSS","ULC_TRAINING_PAGE_HEADER_CSS"]);
  const seen=new Set();let invalid=false;
  const result=source.replace(/export const ([A-Z0-9_]+) = `([^`]*)`;/g,(all,name,css)=>{
    if(!names.has(name))return all;
    if(seen.has(name)||/[$\\]/.test(css.replaceAll("${ULC_DIALOG_CLOSE_SELECTOR}","")))invalid=true;
    seen.add(name);return all.replace(css,normalizeSpacing(css));
  });
  return !invalid&&seen.size===names.size?result:null;
}
export function isAp20SourceNoncritical(path,before,after){
  if(!scopePath(path)||typeof before!=="string"||typeof after!=="string"||before===after||
    before.length>1024*1024||after.length>1024*1024||before.includes("[SPACING]")||after.includes("[SPACING]"))return false;
  const normalize=path===HELP_HTML?normalizeHelpHtml:path===DESIGN?normalizeDesign:normalizeCss;
  const a=normalize(before),b=normalize(after);
  return a!==null&&a===b&&(path!==DESIGN||createHash("sha256").update(a.trim()).digest("hex")===
    "f27938541d2947391652c760222bbf8c026eec4a82325d966c7f7a1e317b3255");
}
export function reviewInventoryDigest({baseSha,headSha,changes,policyVersion=2}={}){
  if(![2,AP202_VERSION].includes(policyVersion)||!SHA.test(baseSha||"")||!SHA.test(headSha||"")||baseSha===headSha||
    !Array.isArray(changes)||changes.length===0||changes.length>150)throw Error("invalid exact inventory");
  const files=changes.map(({path,status,beforeSha,afterSha,beforeMode,afterMode})=>{
    if(!isAp20InventoryPath(path,policyVersion)||
      !(status==="M"||policyVersion===AP202_VERSION&&status==="A"&&ap202PathKind(path)!=="read-only-query")||
      !SHA.test(afterSha||"")||afterMode!=="100644"||
      (status==="M"?(!SHA.test(beforeSha||"")||beforeSha===afterSha||beforeMode!=="100644"):
        (beforeSha!==null||beforeMode!==null)))
      throw Error("unproven or protected source inventory");
    return {path,status,beforeSha,afterSha,beforeMode,afterMode};
  }).sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
  if(new Set(files.map(x=>x.path)).size!==files.length)throw Error("duplicate source path");
  return createHash("sha256").update(JSON.stringify(policyVersion===2?{baseSha,headSha,files}:{policyVersion,baseSha,headSha,files})).digest("hex");
}
/**
 * 'assessment' is the targeted non-independent Chat/operator diff assessment.
 * Its authentication and production evidence binding are deliberately NOT
 * implemented here. Never use a PR-supplied JSON object as trusted evidence.
 */
export function classifyReviewCandidate({baseSha,headSha,changes,assessment,sourceProofs}={}){
  let manifest;
  try{manifest=classifyReleaseChanges(changes,{baseSha,headSha});}
  catch{return critical("invalid or incomplete release classification");}
  const policyVersion=assessment?.policyVersion??2;
  if(![2,AP202_VERSION].includes(policyVersion))return critical("unknown policy version",manifest.risk);
  // Release risk is never reduced. A test-only source PR may be STANDARD for
  // review but NONE for deployment. CRITICAL release paths remain independent.
  if(!(policyVersion===2?["FAST","STANDARD"]:["NONE","FAST","STANDARD"]).includes(manifest.risk))
    return critical("existing release classifier is CRITICAL or unsupported",manifest.risk);
  let digest;
  try{digest=reviewInventoryDigest({baseSha,headSha,changes,policyVersion});}
  catch{return critical("protected/unknown path, status, mode or source identity",manifest.risk);}
  if(!Array.isArray(sourceProofs)||pairs(changes)!==pairs(sourceProofs)||!sourceProofs.every(x=>x.noncritical===true))
    return critical("missing structural source proof",manifest.risk);
  if(!assessment||!HEX.test(assessment.inventorySha256||"")||
    assessment.inventorySha256!==digest||assessment.baseSha!==baseSha||
    assessment.headSha!==headSha||
    FLAGS.some(key=>assessment[key]!==false)||
    assessment.diffReviewed!==true)
    return critical("missing, stale or adverse exact-scope assessment",manifest.risk);
  if(policyVersion===AP202_VERSION&&(!validAp202Assessment(assessment)||
    !sourceProofs.every(x=>x.kind===ap202PathKind(x.path)||x.kind==="layout"&&ap202PathKind(x.path)==="functional")||
    assessment.readOnlyQueryChanged!==sourceProofs.some(x=>x.kind==="read-only-query")))
    return critical("missing or adverse AP20.2 functional/read-contract/test assessment",manifest.risk);
  const reviewRisk=policyVersion===2?manifest.risk:
    sourceProofs.every(x=>x.kind==="layout"||x.kind==="docs")?"FAST":"STANDARD";
  return Object.freeze({reviewRisk,releaseRisk:manifest.risk,
    requiresIndependentReview:false,reason:"noncritical exact-scope candidate only",
    inventorySha256:digest,deploymentAuthorized:false});
}

export const AP20_POLICY_PATH="tooling/ulc-linz-production-only-ap20.mjs";
export const AP20_OWNER="martinirrgeher-cloud";
export const AP20_REPOSITORY=AP20_OWNER+"/appbasis";
const OWNER=AP20_OWNER,REPOSITORY=AP20_REPOSITORY;
export const AP20_WORKFLOW_PATH=".github/workflows/ulc-linz-production-only-ap20-decision.yml";
export const AP20_RECORDER_PATH="tooling/ulc-linz-production-only-ap20-decision.mjs";
// Fixed existing Main commit; one append-only status context per PR,
// independent of mutable PR branches and rebases. The digest binds exact HEAD.
export const AP20_LEDGER_SHA="648e5ea9093e6b362b3e8ef0b30106ef2f9e5cbe";
export const AP20_STATUS_ROOT="https://api.github.com/repos/"+REPOSITORY+"/statuses/"+AP20_LEDGER_SHA;
export const ap20Context=number=>"ulc-ap20/v2/pr-"+number;
const MARKER="<!-- ulc-ap20-scope:v2 ";
const MARKER3="<!-- ulc-ap20-scope:v3 ";
export const hasAp20Intent=issueComments=>Array.isArray(issueComments)&&
  issueComments.some(c=>c?.user?.login===OWNER&&typeof c.body==="string"&&
    /ulc-ap20-scope:|AP20 gezielte Diff-Pruefung/i.test(c.body));
export const hasAp20Assessment=issueComments=>Array.isArray(issueComments)&&
  issueComments.some(c=>c?.user?.login===OWNER&&typeof c.body==="string"&&(c.body.includes(MARKER)||c.body.includes(MARKER3)));

// Defence in depth, NOT a proof of semantic safety. The exact-scope
// assessment is still required. Suspicious changed code uses CRITICAL review.
// Examine removed as well as added lines; a removed guard is equally sensitive.
const SENSITIVE_DIFF=/\b\w*(?:CanEdit|CanView|HasPermission|CanWrite|CanRead|IsAdmin|IsTrainer|Permission|Authorization|DataScope)\w*\b|\b(?:auth(?:entication|orization|orize|orized|enticate)?|authorize[A-Z]\w*|assert\w*(?:Actor|Permission|Scope|Session|Owner)|permission\w*|scope\w*|membership\w*|isAdmin|isTrainer|canEdit|canView|hasPermission|capabilit\w*|role\w*|session\w*|credentials?\w*|password\w*|secrets?\w*|tokens?\w*|tenant\w*|organizationId|orgId|principal\w*|\w*Postgres\w*|\w*Sql\w*|\w*Sqlite\w*|fetch|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|indexedDB|document\.cookie|innerHTML|outerHTML|insertAdjacentHTML|eval|Function|dangerouslySetInnerHTML|require\s*\(|import\s*\(|GRANT|REVOKE|SELECT|INSERT|UPDATE|DELETE|TRUNCATE|DROP)\b|(?:\/api\/|\/auth\/)|\b(?:skip|only|todo)\s*\(/;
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
export function parseAp20AssessmentComment(body){
  if(typeof body!=="string")return null;
  const match=/^(?:AP20 gezielte Diff-Pruefung: PASS \(kein unabhaengiges Review\)\n\n)?<!-- ulc-ap20-scope:v([23]) ([^\n\r]+) -->$/.exec(body);
  if(!match)return null;
  try{
    const a=JSON.parse(match[2]);
    if(!a||typeof a!=="object"||Array.isArray(a))return null;
    return match[1]==="2"&&a.policyVersion===undefined||match[1]==="3"&&a.policyVersion===AP202_VERSION?a:null;
  }catch{return null;}
}
export const ap20DecisionDigest=(prNumber,comment)=>createHash("sha256")
  .update(JSON.stringify({prNumber,id:comment.id,body:comment.body,createdAt:comment.created_at})).digest("hex");
export const ap20RunTitle=(number,id,action,author,actor)=>`AP20 PR #${number} comment #${id} ${action} ${author} ${actor}`;
const validId=x=>Number.isSafeInteger(x)&&x>0;
const timestamp=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(x)?Date.parse(x):NaN;
const ownerComment=c=>c?.user?.login===OWNER;
// Status records are append-only under GitHub's public REST contract. One
// decision per PR ever, including prior/delayed/reordered revocations.
// A second record OR owner-event run blocks, even if its comment disappeared.
export function verifyAp20Decision({pr,previousSha,current,decision,externalWitness=false}={}){
  const at=timestamp(current?.created_at),merged=timestamp(pr?.merged_at),created=timestamp(pr?.created_at);
  if(!decision||!Number.isFinite(at)||!Number.isFinite(merged)||!Number.isFinite(created)||
    !(timestamp(decision.baseMergedAt)<created&&created<=at&&at<merged)||
    !Array.isArray(decision.statuses)||!Array.isArray(decision.runs)||!Array.isArray(decision.jobs)||decision.complete!==true)return false;
  const context=ap20Context(pr.number);
  const statuses=decision.statuses.filter(x=>typeof x?.context==="string"&&x.context.toLowerCase()===context);
  if(statuses.length!==1)return false;
  const row=statuses[0];
  const prefix=`AP20 PR #${pr.number} `;
  const runs=decision.runs.filter(r=>typeof r?.display_title==="string"&&r.display_title.startsWith(prefix)&&
    (r.actor?.login===OWNER||r.display_title.split(" ").slice(-2).includes(OWNER)));
  if(runs.length!==1)return false;
  const run=runs[0],job=decision.jobs[0],runAt=timestamp(run.created_at),runEnd=timestamp(run.updated_at),statusAt=timestamp(row.created_at);
  return decision.jobs.length===1&&validId(job?.id)&&job.run_id===run.id&&job.name==="append-decision"&&
    job.status==="completed"&&job.conclusion==="success"&&Array.isArray(job.steps)&&
    job.steps.filter(x=>x.name==="Append exact owner event to immutable status history"&&x.status==="completed"&&x.conclusion==="success").length===1&&
    validId(run.id)&&validId(row.id)&&row.context===context&&row.url===AP20_STATUS_ROOT&&
    row.creator?.login==="github-actions[bot]"&&row.creator?.type==="Bot"&&
    row.state===(externalWitness?"failure":"success")&&
    row.description===(externalWitness?"AP20 adverse owner event (permanent veto)":ap20DecisionDigest(pr.number,current))&&
    row.target_url===`https://github.com/${REPOSITORY}/actions/runs/${run.id}`&&
    row.created_at===row.updated_at&&at<=runAt&&runAt<=statusAt&&statusAt<=runEnd&&runEnd<merged&&
    run.display_title===ap20RunTitle(pr.number,current.id,"created",OWNER,OWNER)&&
    validId(decision.workflowId)&&run.workflow_id===decision.workflowId&&run.event==="issue_comment"&&run.path===AP20_WORKFLOW_PATH&&run.head_branch==="main"&&run.head_sha===previousSha&&
    run.actor?.login===OWNER&&run.actor?.type==="User"&&run.triggering_actor?.login===OWNER&&
    run.repository?.full_name===REPOSITORY&&run.head_repository?.full_name===REPOSITORY&&
    run.run_attempt===1&&run.status==="completed"&&run.conclusion==="success";
}
async function readAp20Pages(github,path,key){
    const records=[];let total=null,first=null;
    for(let page=1;page<=10;page++){
      const raw=await github(path+(path.includes("?")?"&":"?")+`per_page=100&page=${page}`);
      const rows=key?raw?.[key]:raw;
      if(!Array.isArray(rows)||rows.length>100||rows.some(r=>!validId(r?.id)))return null;
      if(key){if(!Number.isSafeInteger(raw.total_count)||raw.total_count<0||raw.total_count>999||total!==null&&raw.total_count!==total)return null;total=raw.total_count;}
      if(page===1)first=JSON.stringify(rows.map(r=>r.id));
      records.push(...rows);
      if(new Set(records.map(r=>r.id)).size!==records.length)return null;
      if(rows.length<100){
        if(total!==null&&records.length!==total)return null;
        if(page>1){const fresh=await github(path+(path.includes("?")?"&":"?")+"per_page=100&page=1");
          const f=key?fresh?.[key]:fresh;if(!Array.isArray(f)||JSON.stringify(f.map(r=>r.id))!==first||key&&fresh.total_count!==total)return null;}
        return records;
      }
    }
    return null;
  }
const statusPath=`/commits/${AP20_LEDGER_SHA}/statuses`;
export async function readAp20StatusHistory({github}={}){
  const statuses=await readAp20Pages(github,statusPath);
  return statuses&&statuses.every(x=>typeof x.context==="string")?statuses:undefined;
}
// Shared only within one freshly reconstructed plan. Check again after all
// segments so a new ledger event during the plan fails closed.
export async function assertAp20StatusHistoryUnchanged({github,statusHistory}={}){
  const fresh=await github(statusPath+"?per_page=100&page=1");
  if(!Array.isArray(statusHistory)||!Array.isArray(fresh)||
    JSON.stringify(fresh)!==JSON.stringify(statusHistory.slice(0,100)))throw Error("AP20 ledger changed during V28 source proof");
}
// The only API reader for both direct and cumulative lanes. No combined
// status (would hide prior revocations), no truncated or changing inventories.
export async function readAp20History({pr,issueComments,github,statusHistory}={}){
  if(typeof github!=="function"||!validId(pr?.number)||!Array.isArray(issueComments)||issueComments.length>=100)return undefined;
  const created=timestamp(pr.created_at);if(!Number.isFinite(created))return undefined;
  const workflowPath=`/actions/workflows/${AP20_WORKFLOW_PATH.split("/").at(-1)}`;
  const [statuses,runs,workflow]=await Promise.all([
    statusHistory===undefined?readAp20StatusHistory({github}):statusHistory,
    readAp20Pages(github,`${workflowPath}/runs?event=issue_comment&created=${encodeURIComponent(">="+pr.created_at)}`,"workflow_runs"),
    github(workflowPath),
  ]);
  if(!statuses||!runs||workflow?.state!=="active"||workflow.path!==AP20_WORKFLOW_PATH||!validId(workflow.id)||
    statuses.some(x=>typeof x.context!=="string")||
    runs.some(x=>typeof x.display_title!=="string"||typeof x.actor?.login!=="string"))return undefined;
  // The recorder observes all owner issue-comment events, including ordinary
  // comments. A visible owner event without its ledger row is also uncertain.
  const live=await github(`/issues/${pr.number}/comments?per_page=100`);
  const snapshot=rows=>JSON.stringify(rows.map(c=>[c.id,c.user?.login,c.body,c.created_at,c.updated_at]));
  if(!Array.isArray(live)||live.length>=100||snapshot(live)!==snapshot(issueComments))return undefined;
  return {complete:true,statuses,runs,workflowId:workflow.id};
}
const relevantAp20Runs=(runs,number)=>runs.filter(r=>r.display_title.startsWith(`AP20 PR #${number} `)&&
  (r.actor?.login===OWNER||r.display_title.split(" ").slice(-2).includes(OWNER)));
// Historical waivers may only be used with an authoritative absence of AP20
// events. A pending/failed recorder or any prior status permanently prevents
// fallback, even when the AP20 marker has disappeared.
export function isAp20HistoryClear({pr,issueComments,history}={}){
  return validId(pr?.number)&&Array.isArray(issueComments)&&issueComments.length<100&&
    !issueComments.some(ownerComment)&&history?.complete===true&&
    Array.isArray(history.statuses)&&Array.isArray(history.runs)&&
    history.statuses.every(x=>typeof x.context==="string"&&x.context.toLowerCase()!==ap20Context(pr.number))&&
    history.runs.every(x=>typeof x.display_title==="string"&&typeof x.actor?.login==="string")&&
    relevantAp20Runs(history.runs,pr.number).length===0;
}
export async function readAp20DecisionEvidence({pr,previousSha,issueComments,github,externalWitness=false,statusHistory}={}){
  if((!externalWitness&&!hasAp20Assessment(issueComments))||!SHA.test(previousSha||""))return undefined;
  const history=await readAp20History({pr,issueComments,github,statusHistory});
  if(!history)return undefined;
  const bases=await github(`/commits/${previousSha}/pulls?per_page=100`);
  if(!Array.isArray(bases)||bases.length>=100)return undefined;
  const exact=bases.filter(x=>x?.merge_commit_sha===previousSha&&x.base?.ref==="main"&&x.merged_at);
  if(exact.length!==1)return undefined;
  const relevant=relevantAp20Runs(history.runs,pr.number);
  if(relevant.length!==1)return undefined;
  const jobPage=await github(`/actions/runs/${relevant[0].id}/jobs?per_page=100&page=1`);
  if(jobPage?.total_count!==1||!Array.isArray(jobPage.jobs)||jobPage.jobs.length!==1)return undefined;
  const live=await github(`/issues/${pr.number}/comments?per_page=100`);
  const snapshot=rows=>JSON.stringify(rows.map(c=>[c.id,c.user?.login,c.body,c.created_at,c.updated_at]));
  if(!Array.isArray(live)||live.length>=100||snapshot(live)!==snapshot(issueComments))return undefined;
  return {...history,jobs:jobPage.jobs,baseMergedAt:exact[0].merged_at};
}
// The authenticated OWNER comment is a targeted Chat/operator diff
// assessment, not an independent review. It cannot satisfy critical gates.
export function verifyAp20ReviewAdmission({pr,previousSha,mergedSha,changes,reviewEvidence,
  reviews,comments,issueComments}={}){
  if(!reviewEvidence||pr?.merged!==true||pr.merge_commit_sha!==mergedSha||
    !validId(pr.number)||pr.base?.ref!=="main"||
    pr.user?.login!==OWNER||pr.head?.repo?.full_name!==REPOSITORY||
    pr.head?.repo?.owner?.login!==OWNER||!SHA.test(pr.head?.sha||"")||
    !SHA.test(previousSha||"")||!SHA.test(mergedSha||"")||
    reviewEvidence.baseSha!==previousSha||reviewEvidence.headSha!==pr.head.sha||
    reviewEvidence.mergedSha!==mergedSha||reviewEvidence.verifiedTree!==true||
    reviewEvidence.verifiedPRGates!==true||reviewEvidence.policyAlreadyPresent!==true||
    pairs(changes)!==pairs(reviewEvidence.inventory)||
    !Array.isArray(reviewEvidence.patchProofs)||pairs(changes)!==pairs(reviewEvidence.patchProofs)||
    !reviewEvidence.patchProofs.every(x=>x.noncritical===true)||
    !Array.isArray(reviews)||reviews.length!==0||!Array.isArray(comments)||comments.length!==0||
    !Array.isArray(issueComments)||issueComments.length>=100||
    issueComments.some(x=>x?.user?.login==="chatgpt-codex-connector[bot]"))return false;
  const ownerComments=issueComments.filter(ownerComment);
  if(ownerComments.length!==1)return false;
  const current=ownerComments[0],at=timestamp(current.created_at),updated=timestamp(current.updated_at),
    merged=timestamp(pr.merged_at),created=timestamp(pr.created_at);
  if(current.user.type!=="User"||current.author_association!=="OWNER"||!validId(current.id)||
    !(created<=at&&at<merged&&updated===at)||!verifyAp20Decision({pr,previousSha,current,decision:reviewEvidence.decision}))return false;
  const assessment=parseAp20AssessmentComment(current.body);
  if(assessment?.prNumber!==pr.number||
    (assessment.policyVersion===AP202_VERSION&&reviewEvidence.policyVersion!==AP202_VERSION)||
    (assessment.policyVersion===undefined&&reviewEvidence.policyVersion!==undefined&&reviewEvidence.policyVersion!==2))return false;
  const result=classifyReviewCandidate({baseSha:previousSha,headSha:pr.head.sha,
    changes:reviewEvidence.inventory,assessment,sourceProofs:reviewEvidence.patchProofs});
  return result.requiresIndependentReview===false;
}

/** Build the owner-comment text after (not instead of) the targeted full diff
 * assessment. The GitHub author, actual tree, CI and patch are verified later.
 */
export function buildAp20AssessmentComment({prNumber,baseSha,headSha,changes,assessment,sourceProofs}={}){
  if(!Number.isSafeInteger(prNumber)||prNumber<=0)throw Error("AP20 invalid PR identity");
  const policyVersion=assessment?.policyVersion??2;
  const inventorySha256=reviewInventoryDigest({baseSha,headSha,changes,policyVersion});
  const evidence={...assessment,prNumber,baseSha,headSha,inventorySha256};
  const result=classifyReviewCandidate({baseSha,headSha,changes,assessment:evidence,sourceProofs});
  if(result.requiresIndependentReview)throw Error("AP20 critical or unassessed scope");
  return "AP20 gezielte Diff-Pruefung: PASS (kein unabhaengiges Review)\n\n"+
    (policyVersion===AP202_VERSION?MARKER3:MARKER)+JSON.stringify(evidence)+" -->";
}
