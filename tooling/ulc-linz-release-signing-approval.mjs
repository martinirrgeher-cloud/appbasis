/** N4.4g: source-only, bounded owner approval delivery. REST fixtures do
 * not authenticate anything. The real read-only adapter is in github-evidence.
 * No signing, writes, durable consumption ledger or release authorization.
 */
import {createHash} from "node:crypto";
import {isDeepStrictEqual} from "node:util";
import {readProvisionedSigningPolicy,inspectProvisionedSigningInputs,deriveCoordinatedDispatchGrant} from "./ulc-linz-release-signing-provision.mjs";
import {parseN46Confirmation} from './ulc-linz-release-n46-protocol.mjs';
import {parseSigningPolicy,isCoordinatedReleaseSigner,expectedSkippedSigningJobs} from "./ulc-linz-release-signing-inputs.mjs";

const REPO="martinirrgeher-cloud/appbasis",REPO_ID=1331284462,OWNER="martinirrgeher-cloud",OWNER_ID=237611517;
const API="https://api.github.com/repos/"+REPO;
const PREFIX="ULC_N4_SIGNING_APPROVAL_V1\n", PREFIX2="ULC_N4_SIGNING_APPROVAL_V2\n";
const stop=(ok,code)=>{if(!ok)throw Error("ULC signing approval STOP: "+code);};
const hash=x=>createHash("sha256").update(x).digest("hex");
const keys=(x,fields)=>x!==null&&typeof x==="object"&&!Array.isArray(x)&&isDeepStrictEqual(Object.keys(x).sort(),[...fields].sort());
const hex=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x)&&x!=="0".repeat(64);
const id=x=>Number.isSafeInteger(x)&&x>0;
const time=x=>{stop(typeof x==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(x),"TIME");const t=Date.parse(x);stop(Number.isFinite(t)&&new Date(t).toISOString()===(x.length===20?x.slice(0,-1)+".000Z":x),"TIME");return t;};
const owner=x=>x?.id===OWNER_ID&&x.login===OWNER&&x.type==="User";
const repo=x=>x?.id===REPO_ID&&x.full_name===REPO;
const names=["ULC_N4_SIGNING_APPROVAL_CHANNEL","ULC_N4_SIGNING_APPROVAL_CHANNEL_SHA256","ULC_N4_SIGNING_INTENT","ULC_N4_SIGNING_INTENT_SHA256",
  "ULC_N4_SIGNING_GRANT","ULC_N4_SIGNING_GRANT_SHA256","ULC_N4_PRIVATE_SIGNING_GRANT","ULC_N4_PRIVATE_SIGNING_GRANT_SHA256","ULC_N4_SIGNING_CONFIRMATION","ULC_N4_SIGNING_KIND",
  "GITHUB_REPOSITORY","GITHUB_REF","GITHUB_EVENT_NAME","GITHUB_SHA","GITHUB_WORKFLOW_SHA","GITHUB_WORKFLOW_REF","GITHUB_RUN_ID","GITHUB_JOB","GITHUB_RUN_ATTEMPT","GITHUB_ACTOR","GITHUB_TRIGGERING_ACTOR"];
export const snapshotSigningApprovalEnvironment=e=>Object.fromEntries(names.map(k=>[k,e?.[k]]));
function canonical(raw,max,code){
  stop(typeof raw==="string"&&raw.length>0&&raw.length<=max&&Buffer.byteLength(raw)<=max,code);
  let p;try{p=JSON.parse(raw);}catch{stop(false,code);}
  stop(JSON.stringify(p)===raw,code);return p;
}
/** Independently pinned channel: a dedicated locked owner-owned issue, not
 * an arbitrary candidate URL or mutable job environment grant. */
export function readSigningApprovalChannel(e){
  const raw=e?.ULC_N4_SIGNING_APPROVAL_CHANNEL,pin=e?.ULC_N4_SIGNING_APPROVAL_CHANNEL_SHA256;
  const c=canonical(raw,4096,"CHANNEL");
  stop(hex(pin)&&hash(raw)===pin&&keys(c,["format","repositoryId","ownerId","ownerLogin","issueId","issueNumber","intentSha256"])&&
    ["ulc-n44g-approval-channel-v1","ulc-n45-approval-channel-v2"].includes(c.format)&&c.repositoryId===REPO_ID&&c.ownerId===OWNER_ID&&c.ownerLogin===OWNER&&
    id(c.issueId)&&id(c.issueNumber)&&hex(c.intentSha256)&&c.intentSha256===e.ULC_N4_SIGNING_INTENT_SHA256,"CHANNEL_PIN");
  stop(typeof e.ULC_N4_SIGNING_INTENT==="string"&&e.ULC_N4_SIGNING_INTENT.length<=48000&&hash(e.ULC_N4_SIGNING_INTENT)===c.intentSha256,"INTENT_PIN");
  stop(e.ULC_N4_SIGNING_GRANT===undefined&&e.ULC_N4_SIGNING_GRANT_SHA256===undefined,"FOREIGN_GRANT_SOURCE");
  if(c.format==="ulc-n45-approval-channel-v2"){
    const raw=e.ULC_N4_PRIVATE_SIGNING_GRANT,pin=e.ULC_N4_PRIVATE_SIGNING_GRANT_SHA256;
    canonical(raw,48000,"PRIVATE_GRANT");
    stop(hex(pin)&&hash(raw)===pin,"PRIVATE_GRANT_PIN");
  }else stop(e.ULC_N4_PRIVATE_SIGNING_GRANT===undefined&&e.ULC_N4_PRIVATE_SIGNING_GRANT_SHA256===undefined,"FOREIGN_PRIVATE_GRANT");
  // Reject foreign invocations before a protected token is used.
  stop(e.GITHUB_REPOSITORY===REPO&&e.GITHUB_REF==="refs/heads/main"&&e.GITHUB_EVENT_NAME==="workflow_dispatch"&&
    e.GITHUB_RUN_ATTEMPT==="1"&&/^[1-9][0-9]{0,15}$/.test(e.GITHUB_RUN_ID??"")&&id(Number(e.GITHUB_RUN_ID))&&
    e.ULC_N4_SIGNING_CONFIRMATION==="PREPARE-ULC-N4-SIGNING-INPUTS-ONLY"&&["legacy","build"].includes(e.ULC_N4_SIGNING_KIND),"CONTEXT");
  const intent=canonical(e.ULC_N4_SIGNING_INTENT,48000,"INTENT");
  const s=intent[e.ULC_N4_SIGNING_KIND+"Signer"];
  stop(typeof s?.identity?.controllerSha==="string"&&/^[a-f0-9]{40}$/.test(s.identity.controllerSha)&&
    typeof s.identity.workflowPath==="string"&&/^\.github\/workflows\/[a-zA-Z0-9_-]+\.yml$/.test(s.identity.workflowPath)&&
    s.rule?.event==="workflow_dispatch"&&e.GITHUB_SHA===s.identity.controllerSha&&e.GITHUB_WORKFLOW_SHA===s.identity.controllerSha&&
    e.GITHUB_WORKFLOW_REF===REPO+"/"+s.identity.workflowPath+"@refs/heads/main"&&
    typeof s.rule.actor==="string"&&e.GITHUB_ACTOR===s.rule.actor&&(!isCoordinatedReleaseSigner(s)||e.GITHUB_TRIGGERING_ACTOR===s.rule.actor)&&typeof s.signingJobKey==="string"&&e.GITHUB_JOB===s.signingJobKey,"CONTEXT_PIN");
  return Object.freeze({...c,channelSha256:pin});
}
function issueSummary(c,issue){
  const url=API+"/issues/"+c.issueNumber;
  stop(issue?.id===c.issueId&&issue.number===c.issueNumber&&issue.url===url&&issue.repository_url===API&&
    issue.state==="open"&&issue.locked===true&&!Object.hasOwn(issue,"pull_request")&&owner(issue.user)&&
    Number.isSafeInteger(issue.comments)&&issue.comments>=0&&issue.comments<100,"ISSUE");
  return {id:issue.id,number:issue.number,comments:issue.comments};
}
function commentSummary(c,row,now,e){
  const v2=c.format==="ulc-n45-approval-channel-v2",prefix=v2?PREFIX2:PREFIX;
  const url=API+"/issues/"+c.issueNumber;
  stop(id(row?.id)&&row.url===API+"/issues/comments/"+row.id&&row.issue_url===url&&owner(row.user)&&
    row.author_association==="OWNER"&&!row.performed_via_github_app&&typeof row.body==="string"&&row.body.startsWith(prefix),"OWNER_APPROVAL");
  const created=time(row.created_at),updated=time(row.updated_at);
  stop(created===updated&&created<=now,"EDITED_OR_FUTURE");
  const envelope=v2?{grantJson:e.ULC_N4_PRIVATE_SIGNING_GRANT,grantSha256:row.body.slice(prefix.length)}:canonical(row.body.slice(prefix.length),52000,"APPROVAL_BODY");
  if(v2)stop(hex(envelope.grantSha256)&&envelope.grantSha256===e.ULC_N4_PRIVATE_SIGNING_GRANT_SHA256,"PUBLIC_GRANT_PIN");
  else stop(keys(envelope,["format","grantJson","grantSha256"])&&envelope.format==="ulc-n44g-owner-approval-v1"&&hex(envelope.grantSha256),"APPROVAL_FIELDS");
  const g=canonical(envelope.grantJson,48000,"GRANT_JSON");
  stop(hash(envelope.grantJson)===envelope.grantSha256&&g.intentSha256===c.intentSha256,"GRANT_PIN");
  const approved=time(g.approvedAt),observed=time(g.legacyObservedAt),issued=time(g.buildIssuedAt),expires=time(g.approvalExpiresAt);
  // GitHub timestamps have second precision. The claimed approval precedes
  // posting by at most 30 seconds; posting must not predate either claim.
  stop(observed<=issued&&issued<=approved&&approved<=created+999&&created-approved<=30000&&
    created<expires&&now<expires,"APPROVAL_CHRONOLOGY");
  const receipt={format:v2?"ulc-n45-approval-receipt-v2":"ulc-n44g-approval-receipt-v1",channelSha256:c.channelSha256,intentSha256:c.intentSha256,
    issueId:c.issueId,issueNumber:c.issueNumber,commentId:row.id,ownerId:c.ownerId,createdAt:row.created_at,
    bodySha256:hash(row.body),grantSha256:envelope.grantSha256};
  return {receipt,grantJson:envelope.grantJson,grantSha256:envelope.grantSha256};
}
function select(c,issue,comments,now,e){
  const i=issueSummary(c,issue);
  stop(Array.isArray(comments)&&comments.length===i.comments&&comments.length<100,"INCOMPLETE_COMMENTS");
  const seen=new Set();for(const x of comments){stop(id(x?.id)&&!seen.has(x.id)&&x.issue_url===API+"/issues/"+c.issueNumber&&typeof x.body==="string","COMMENT_INVENTORY");seen.add(x.id);}
  // Dedicated issue with exactly one machine approval. Do not select latest
  // or skip malformed/foreign grant-like records or conflicting approvals.
  const candidates=comments.filter(x=>x.body.includes("ULC_N4_SIGNING_APPROVAL_V"));
  stop(candidates.length===1,"MISSING_OR_AMBIGUOUS_APPROVAL");
  return commentSummary(c,candidates[0],now,e);
}
/** Validate one bounded listing and materialize the existing policy. This is
 * an internal candidate for selecting fixed REST read targets, not authority. */
export function inspectSigningApprovalCandidate({environment,issue,comments,inputs,now}){
  const e=snapshotSigningApprovalEnvironment(environment),c=readSigningApprovalChannel(e);
  stop(Number.isSafeInteger(now)&&now>0,"CLOCK");
  const a=select(c,issue,comments,now,e);
  const provision={...e,ULC_N4_SIGNING_GRANT:a.grantJson,ULC_N4_SIGNING_GRANT_SHA256:a.grantSha256};
  const unsigned=inspectProvisionedSigningInputs({...inputs,environment:provision,now});
  const p=readProvisionedSigningPolicy(provision),policy=parseSigningPolicy(p.policyBytes,p.expectedPolicySha256);
  return {receipt:a.receipt,unsigned,policy,approvalExpiresAt:JSON.parse(a.grantJson).approvalExpiresAt,grantJson:a.grantJson};
}
function active(s,claim,records,now){
  const {run,inventory}=records??{};
  stop(run?.id===s.runId&&run.workflow_id===s.rule.workflowId&&run.event===s.rule.event&&run.head_sha===s.identity.controllerSha&&
    run.head_branch==="main"&&run.path===s.identity.workflowPath&&repo(run.repository)&&repo(run.head_repository)&&
    run.actor?.login===s.rule.actor&&run.triggering_actor?.login===s.rule.actor&&run.run_attempt===1&&run.status==="in_progress"&&run.conclusion===null,"ACTIVE_RUN");
  if(isCoordinatedReleaseSigner(s))stop(owner(run.actor)&&owner(run.triggering_actor),"RELEASE_SIGNER_OWNER");
  const created=time(run.created_at),updated=time(run.updated_at),claimed=time(claim);
  stop(created<=claimed&&created<=updated&&updated<=now&&claimed<=now,"RUN_TIME");
  const jobs=inventory?.jobs;
  stop(Array.isArray(jobs)&&inventory.total_count===jobs.length&&jobs.length===s.rule.jobs.length+expectedSkippedSigningJobs(s).length&&jobs.length>0&&jobs.length<=20,"ACTIVE_JOB_INVENTORY");
  const names=new Set(),ids=new Set();
  for(const j of jobs){
    const skipped=expectedSkippedSigningJobs(s).includes(j.name);
    stop(id(j.id)&&!ids.has(j.id)&&typeof j.name==="string"&&!names.has(j.name)&&j.run_id===s.runId&&j.run_attempt===1&&
      j.head_sha===s.identity.controllerSha&&(skipped?
        j.status==="completed"&&j.conclusion==="skipped"&&Array.isArray(j.steps)&&j.steps.length===0:
        s.rule.jobs.some(x=>x.name===j.name)&&((j.status==="completed"&&j.conclusion==="success")||(j.status==="in_progress"&&j.conclusion===null))),"ACTIVE_JOB");
    ids.add(j.id);names.add(j.name);
  }
  const j=jobs.find(x=>x.name===s.signingJob),expected=s.rule.jobs.find(x=>x.name===s.signingJob);
  stop(j?.status==="in_progress"&&j.conclusion===null&&j.completed_at===null&&Array.isArray(j.steps)&&j.steps.length<=200,"SIGNING_JOB");
  const started=time(j.started_at);
  stop(created<=started&&started<=claimed,"SIGNING_JOB_TIME");
  const activeStep=isCoordinatedReleaseSigner(s)?s.approvalStep:s.signingStep;
  const index=expected.steps.indexOf(activeStep);
  let prev=0,previousEnd=started;
  stop(index>=0&&j.steps.every(x=>id(x.number))&&new Set(j.steps.map(x=>x.number)).size===j.steps.length,"SIGNING_STEP_INVENTORY");
  for(let n=0;n<=index;n++){
    const matches=j.steps.filter(x=>x.name===expected.steps[n]);
    stop(matches.length===1&&id(matches[0].number)&&matches[0].number>prev,"SIGNING_STEP_ORDER");const step=matches[0];prev=step.number;
    if(n===index){
      const start=time(step.started_at);
      stop(step.status==="in_progress"&&step.conclusion===null&&step.completed_at===null&&previousEnd<=start&&start<=claimed,"SIGNING_STEP_ACTIVE");
    }else{
      const start=time(step.started_at),end=time(step.completed_at);
      stop(step.status==="completed"&&step.conclusion==="success"&&previousEnd<=start&&start<=end&&end<=claimed,"SIGNING_PREREQUISITE");
      previousEnd=end;
    }
  }
  for(const name of expected.steps.slice(index+1)){
    const steps=j.steps.filter(x=>x.name===name);
    stop(steps.length<=1&&steps.every(x=>x.status==="queued"&&x.conclusion===null&&x.number>prev),"SIGNING_STEP_ADVANCED");
  }
  return {runId:s.runId,jobId:j.id,signingStep:s.signingStep};
}
/** Both active signer runs and two identical channel snapshots + direct
 * comment read. A repeated read of the same grant is permitted; this is
 * not a signing-once ledger. Cross-run/attempt/stale replay fails closed. */
export function inspectSigningApprovalDelivery({environment,firstIssue,firstComments,directComment,lastIssue,lastComments,records,inputs,now}){
  const e=snapshotSigningApprovalEnvironment(environment),c=readSigningApprovalChannel(e);
  const first=inspectSigningApprovalCandidate({environment:e,issue:firstIssue,comments:firstComments,inputs,now}),
    last=inspectSigningApprovalCandidate({environment:e,issue:lastIssue,comments:lastComments,inputs,now});
  const direct=commentSummary(c,directComment,now,e);
  stop(isDeepStrictEqual(first.receipt,last.receipt)&&isDeepStrictEqual(first.receipt,direct.receipt)&&
    isDeepStrictEqual(issueSummary(c,firstIssue),issueSummary(c,lastIssue)),"APPROVAL_DRIFT");
  const p=last.policy;
  const legacy=active(p.legacySigner,p.legacyObservedAt,records?.legacy,now),build=active(p.buildSigner,p.buildIssuedAt,records?.build,now);
  const selected=last.unsigned.kind==="legacy"?legacy:build;
  stop(selected.runId===last.unsigned.runId,"RUN_BINDING");
  const receipt=Object.freeze({...last.receipt,policySha256:last.unsigned.policySha256,legacyRunId:legacy.runId,legacyJobId:legacy.jobId,
    buildRunId:build.runId,buildJobId:build.jobId});
  return Object.freeze({format:"ulc-n44g-signing-approval-delivery-v1",receipt,receiptSha256:hash(JSON.stringify(receipt)),
    unsigned:last.unsigned,approvalExpiresAt:last.approvalExpiresAt,policyJson:JSON.stringify(last.policy),intentJson:e.ULC_N4_SIGNING_INTENT,grantJson:last.grantJson,approvalReadVerified:false,activeRunReadVerified:false,policyAuthenticated:false,
    signatureVerified:false,runEvidenceVerified:false,consumptionVerified:false,allowsRelease:false,deploymentAuthorized:false});
}

/** A protected exact owner dispatch is the independent intent approval.
 * The run's display title is set from the dispatch input by the reviewed
 * workflow. The private intent itself is never published. The actual
 * fresh observation fixes dynamic timestamps only after the owner GO.
 * Pure fixture input never claims real API authentication.
 */
export function inspectCoordinatedDispatchApproval({environment,records,inputs,now}){
  const e=snapshotSigningApprovalEnvironment(environment);
  stop(e.GITHUB_REPOSITORY===REPO&&e.GITHUB_REF==='refs/heads/main'&&e.GITHUB_EVENT_NAME==='workflow_dispatch'&&
    e.GITHUB_ACTOR===OWNER&&e.GITHUB_TRIGGERING_ACTOR===OWNER&&e.GITHUB_RUN_ATTEMPT==='1'&&
    e.GITHUB_SHA===e.GITHUB_WORKFLOW_SHA&&e.GITHUB_JOB==='n4-release-signing'&&hex(e.ULC_N4_SIGNING_INTENT_SHA256),'DISPATCH_CONTEXT');
  stop(e.ULC_N4_SIGNING_APPROVAL_CHANNEL===undefined&&e.ULC_N4_SIGNING_APPROVAL_CHANNEL_SHA256===undefined&&
    e.ULC_N4_PRIVATE_SIGNING_GRANT===undefined&&e.ULC_N4_PRIVATE_SIGNING_GRANT_SHA256===undefined,'FOREIGN_APPROVAL_MODE');
  const baseTitle='ULC-N4-RELEASE-SIGN:'+e.GITHUB_SHA+':'+e.ULC_N4_SIGNING_INTENT_SHA256;
  const title=environment.ULC_N4_RELEASE_SIGNING_CONFIRMATION,mode=parseN46Confirmation(title,e.GITHUB_SHA);
  stop((title===baseTitle||mode?.mode==='sign'&&mode.intentSha256===e.ULC_N4_SIGNING_INTENT_SHA256)&&records?.run?.display_title===title,'OWNER_DISPATCH_PIN');
  const grant=deriveCoordinatedDispatchGrant({environment:e,legacyObservation:inputs.legacyObservation,now});
  const unsigned=inspectProvisionedSigningInputs({...inputs,environment:grant.provision,now});
  const p=grant.policy,legacy=active(p.legacySigner,p.legacyObservedAt,records,now),build=active(p.buildSigner,p.buildIssuedAt,records,now);
  stop(legacy.runId===build.runId&&legacy.jobId===build.jobId&&unsigned.runId===legacy.runId,'DISPATCH_RUN_BINDING');
  const receipt={format:'ulc-n46-dispatch-receipt-v1',intentSha256:unsigned.intentSha256,grantSha256:unsigned.grantSha256,
    policySha256:unsigned.policySha256,ownerId:OWNER_ID,createdAt:records.run.created_at,dispatchSha256:hash(title),
    ...(mode?{preparationRunId:mode.preparationRunId,candidatePackageSha256:mode.packageSha256}:{}),
    legacyRunId:legacy.runId,legacyJobId:legacy.jobId,buildRunId:build.runId,buildJobId:build.jobId};
  return {format:'ulc-n46-dispatch-delivery-v1',receipt,receiptSha256:hash(JSON.stringify(receipt)),unsigned,
    approvalExpiresAt:grant.approvalExpiresAt,policyJson:JSON.stringify(p),intentJson:e.ULC_N4_SIGNING_INTENT,
    grantJson:grant.grantJson,approvalReadVerified:false,activeRunReadVerified:false,policyAuthenticated:false,
    signatureVerified:false,allowsRelease:false,deploymentAuthorized:false};
}
