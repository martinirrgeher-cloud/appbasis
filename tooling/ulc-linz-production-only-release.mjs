import {V28_ACTIVATION,verifyV28ActivationAnchor,regularV28SourceAnchor,verifyV28UpdateBuildEvidence,verifyV28FunctionalAcceptance,requiresV28FunctionalAcceptance,verifyV28UnifiedRightsEvidence,signedV28LiveCompiled,regularV28SquashChain,readRegularV28PRChecks} from "./ulc-linz-production-only-v28-update.mjs";
import {AP26_BASE,AP26_HEAD,AP26_HISTORY,AP26_CHECKPOINT_MARKER,assertAP26History,assertAP26HistoricalIdentity,isAP26CheckpointDelta,splitAP26PendingChain,reviewInventoryDigest as ap26ReviewInventoryDigest,makeAP26CheckpointProof,readAP26CheckpointProof} from "./ulc-linz-production-only-ap26-maintenance.mjs";
import {V28_MIGRATION_BASE,V28_MIGRATION_ENV,assertV28MigrationOperator,assertV28MigrationReceipt,assertV28MigrationPaths,applyV28MigrationInTransaction,assertV28RuntimePost} from "./ulc-linz-production-only-v28-migration.mjs";
import {V27_MODE,V27_BRANCH,V27_PR,V27_BASE,V27_REVIEWED_HEAD,V27_REVIEWED_TREE,V27_POLICY_PATHS,V27_ROLES,verifyV27ReleaseDatabase,verifyV27ReleaseDatabaseForV28WorkerFirst,verifyV27ReleaseDatabaseForV28Update} from "./ulc-linz-production-only-v27.mjs";
import {verifyV28WorkerFirstCheckpoint,verifyV28WorkerFirstCompiled,assertV28WorkerFirstBuild,assertV28UploadedVersion} from "./ulc-linz-production-only-v28-controller.mjs";
import {readV28RestBudget} from "./ulc-linz-production-only-v28-api-budget.mjs";
import {verifyV28MigrationSource} from "./ulc-linz-v28-admission-candidate.mjs";
import {buildCumulativeReviewRecoveryScope,assertCumulativeReviewReport,selectRecoveryPRRunInventory,recoveryCanonicalRequired} from "./ulc-linz-production-only-review-recovery.mjs";
import {ULC_PROVIDER_INVENTORY_PATH,requireCurrentUlcProviderAdmissionEvidence} from "./ulc-linz-production-only-provider-admission.mjs";
import {RESTORE_PROVENANCE_PATHS,restoreSchemaChanges,readK2RestoreJob,readK2RestoreMarker,verifyK2RestoreAdmission,fetchK2RestoreJobLog} from "./ulc-linz-production-only-restore-admission.mjs";
import {verifyV27SourceContract} from "./ulc-linz-v27-release-readiness.mjs";
import {resolveRetentionBindings} from "./ulc-linz-v27-retention-hyperdrive.mjs";
/**
 * PERMANENT Production-only Worker release; new reviewed plan on each update.
 *
 * Not a K04 recovery or a Stage release. Fail closed on old PROD ingress,
 * unreviewed sources, CI, provider/role/Hyperdrive drift, missing backup,
 * secret HMAC, unexpected source bundles or partial/cross-target deploys.
 * Actual Cloudflare mutation is possible only from separately approved
 * protected m4-dr workflow_dispatch and after all read-only gates.
 *
 * CLI: preflight | build | upload | deploy | record | cleanup
 */
import {createHash,createHmac} from "node:crypto";
import {AP51_LIVE,RECONCILE_KIND,RECONCILE_WORKFLOW,RECONCILE_PATHS,assertReconcileOperator,
  assertReconcileOriginalRun,assertReconcileJournal,assertReconcilePolicy,assertReconcileTraffic,
  isRetryableRolloutRuntime} from "./ulc-linz-production-only-reconcile.mjs";
import {classifyReleaseChanges} from "./appbasis-release-v2-risk.mjs";
import {AP20_POLICY_PATH,AP20_WORKFLOW_PATH,AP20_RECORDER_PATH,AP202_POLICY_PATH,AP202_VERSION,isAp20InventoryPath,parseAp20AssessmentComment,hasAp20Assessment,hasAp20Intent,readAp20History,readAp20StatusHistory,assertAp20StatusHistoryUnchanged,isAp20HistoryClear,reviewInventoryDigest,isAp20PatchNoncritical,isAp20SourceNoncritical,readAp20DecisionEvidence,verifyAp20ReviewAdmission} from "./ulc-linz-production-only-ap20.mjs";
import {ap202SourceProof} from "./ulc-linz-production-only-ap202-risk.mjs";
import {AP18_MODE,AP18_BRANCH,AP18_BASE,AP18_PARENT,AP18_HISTORY,
  AP18_CALENDAR_HEAD,AP18_CALENDAR_TREE,AP18_APP_TREE,AP18_POLICY_PATHS,
  ap18ExactPaths,isAp18RetiredHistory,ap18ProductionDbShape}
  from "./ulc-linz-production-only-ap18.mjs";
import {AP18_RECOVERY_KIND,AP18_UPLOAD,AP18_RECOVERY_BRANCH,isAp18RecoveryGo,
  assertAp18RecoveryPolicy,assertAp18OriginalRun,assertAp18UploadJournal,assertAp18RecoveryState,requiresAp18V26}
  from "./ulc-linz-production-only-ap18-recovery.mjs";
import {ULC_AP15_SCHEMA_PROBE_SQL} from "../apps/ulc-linz/worker/ap15-schema-readiness.ts";
import {ULC_AP15_RESTORE_STRUCTURE_SQL} from "./ulc-linz-ap15-restore-shape.mjs";
import {verifyUlcG04ProductionCalendarReadiness} from "../apps/ulc-linz/worker/registration-calendar-activation.ts";
import {AP13_MODE,AP13_SQUASH,AP13_RECOVERY_BRANCH,ap13OwnerContract,verifyAp13Ready} from "./ulc-linz-production-only-ap13.mjs";
import {AP12_HISTORY,AP12_MODE,ap12Docs,isAp12QuotaOnly,isAp12Recovery,
  requiresSourcePolicyAt,verifyAp12Segment} from "./ulc-linz-production-only-ap12.mjs";
import {OPS_MODE,maybeOpsMaintenance,isReviewedSourceMaintenance,REVIEWED_CHAIN_LIMIT,REVIEWED_UI_PATH} from "./ulc-linz-production-only-maintenance.mjs";
import {spawnSync} from "node:child_process";
import {mkdir,readFile,readdir,rm,writeFile} from "node:fs/promises";
import {join,resolve,relative} from "node:path";
import {fileURLToPath} from "node:url";
import {createPostgresDatabase} from "../packages/database/src/node-runtime.mjs";
import {verifyGreenMainCI} from "./ulc-linz-release-provenance.mjs";
import {presentationPath,requiresIndependentReview,hasExternalReviewIntent,AP15_MODE,AP15_BRANCH,AP15_BASE,AP15_MAIN,AP15_PREDECESSORS,AP14_MODE,AP14_BRANCH,AP14_MAIN,AP14_BASE,AP17_MODE,AP17_BRANCH,AP132_MODE,AP132_BRANCH,AP131_MODE,AP131_BRANCH,admitV2Release,verifyV2PRGates,verifyV2SourceChainReview,verifyOwnerConfirmedReview,isV3PolicyBaseline,V3_COORDINATED_MODE,
  isInertDocumentationChanges,verifyInertDocumentationReview,
  AP57_MODE,AP57_BASELINE,isAp57CoordinatedCandidate,
  selectAp22MenuPin}
  from "./ulc-linz-release-v2-admission.mjs";
import {
  isExactRetirementPrefix,RETIREMENT_CANCELLED_CI,RETIREMENT_P1_RECOVERY,
  verifyPinnedCancelledCI,
} from "./ulc-linz-v2-reviewed-retirement-bridge.mjs";
import {
  isExactF11MainPrefix,F11_FLAWED_MAIN,F11_LAST_REVIEWED_MAIN,
  F11_SOURCE_PREDECESSORS,F11_CANCELLED_MAIN_CI,verifyF11CancelledMainCI,
  verifyF11KnownP1Finding,
} from "./ulc-linz-f11-reviewed-cumulative-bridge.mjs";
import {
  isExactVl05Chain,verifyVl05F1Review,verifyVl05KnownFindings,
  VL05_F1_REVIEWED_HEAD,VL05_MODE,permanentProductionDbShape,readVl05F1Compare,
} from "./ulc-linz-production-only-vl05.mjs";
import {isExactF3Chain,verifyF3KnownFinding,F3_MODE,
  isExactF31RetryChain,verifyF31FailedAttempt,F31_FAILED_RUN,F31_RETRY_MODE}
  from "./ulc-linz-production-only-f3.mjs";
import {isExactF2Chain,F2_MODE} from "./ulc-linz-production-only-f2.mjs";
import {isV23BootstrapCandidate,V23_BOOTSTRAP_MODE,isV24BootstrapCandidate,V24_BOOTSTRAP_MODE,V24_MIGRATION,V24_PRIVACY_MAIN,V24_FAILED_PREFLIGHT_RUN,isV24OldWorkerRecovery,isV24OldWorkerDenied,ADDITIVE_DECLARATION,ADDITIVE_MIGRATION_PATH,
  exactPaths,verifyAppliedAdditiveMigration,verifyV24ProfileReady,isV24BackupCandidate,assertAdditiveState,APPEND_ONLY_SCHEMA_FILES}
  from "./ulc-linz-production-only-additive.mjs";
import {ULC_VIDEOLAB_SCHEMA_PROBE_SQL,ULC_VIDEOLAB_SELECTION_PROBE_SQL,ULC_VIDEOLAB_STATISTICS_PROBE_SQL}
  from "../apps/ulc-linz/worker/videolab-schema-readiness.ts";
import {ULC_ROLE_PROFILE_SCHEMA_PROBE_SQL,ULC_ROLE_PROFILE_BACKUP_PROBE_SQL} from "../apps/ulc-linz/worker/role-profile-schema-readiness.ts";
import {verifyT41EncryptedBackupJobs,verifyT41PinnedBackupJobs,verifyT41ExactProductionUrls} from
  "./ulc-linz-t41-production-evidence.mjs";
import {assertT54ProductionHyperdriveReadback} from
  "./ulc-linz-t54-production-readiness.mjs";
import {trafficVersion,providerOrigin,parseUpload} from
  "./ulc-linz-t45-worker-only-release.mjs";
import {
  K04_PRODUCTION_URL,K04_STAGE_URL,K04_PRODUCTION_WORKER,
  K04_STAGE_WORKER,normalizeK04LiveWorkerBindings,
  renderK04CanonicalWorkerConfigs,renderK04StageCalendarRestoreConfig,
  K04_STAGE_CALENDAR_RESTORE_GO,
} from "./ulc-linz-k04-canonical-release-adapter.mjs";
import {
  PERMANENT_WORKFLOW,PERMANENT_EVIDENCE,
  assertPermanentOperator,assertPreviousProductionReceipt,
  assertPermanentLiveBaseline,assertPermanentCanonicalCandidate,
  assertPermanentImmutableLive,assertPermanentStageOriginIsolation,
  assertPermanentNewBindings,assertPermanentAfterDeploy,
  classifyPermanentCanary,createPermanentRecoveryJournal,
} from "./ulc-linz-production-only-contract.mjs";

import {readN46HistoricalReceipt} from "./ulc-linz-release-n46-successor.mjs";
import {protectedN46Mode,protectedN46ControllerMode,inspectN46DispatchHistory} from "./ulc-linz-release-n46-protocol.mjs";
import {captureN46CandidateArtifact,retainN46Candidate,loadN46SignedForApply,withN46Observation,inspectN46ProviderModules,uploadN46ExactMultipart,stageN46Receipt,sealN46Receipt,readN46RetainedReceipt,verifyN46PostActivation,cleanupN46Runtime} from "./ulc-linz-release-n46-runtime.mjs";
import {retainN46DurableReceipt} from "./ulc-linz-release-n46-durable.mjs";
import {verifyProtectedFinalReadback,prepareProtectedFinalUpload,startProtectedFinalActivation,commitProtectedFinalCutover} from "./ulc-linz-release-final-controller.mjs";
const ROOT=resolve(fileURLToPath(new URL("../",import.meta.url)));
const APP=join(ROOT,"apps/ulc-linz");
const REFERENCE=join(ROOT,"apps/reference");
const DIR=join(process.env.RUNNER_TEMP||"/tmp","ulc-production-only");
const STATE=join(DIR,"state.json");
const JOURNAL=join(DIR,"recovery-journal.json");
const STAGE_CONFIG="wrangler.production-only-stage.OFFLINE.generated.json";
const PROD_CONFIG="wrangler.production-only-production.generated.json";
const SHA=/^[a-f0-9]{40}$/;
const HEX64=/^[a-f0-9]{64}$/;
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const EXPECTED_AUTH_HMAC=
  "0fc9e37061dccdfd34333d0378bdb20e55084d4455fcbc89d09ebba3eb5bd100";
const stop=why=>{throw Error("PERMANENT PROD FIRST STOP: "+why);};
const must=(v,why)=>{if(!v)stop(why);};
const env=k=>{const s=process.env[k];must(typeof s==="string"&&s.length>0,"missing "+k);return s;};
const n46=()=>protectedN46Mode(process.env);
const guard=()=>{
  const mode=protectedN46ControllerMode(process.env);
  if(mode!=="ap18-recovery")return true;
  must(recoveryRequested(),"Only exact historical AP18 recovery may use legacy controller admission");
  return assertPermanentOperator(process.env);
};
// Old admission is reused only after the new exact owner dispatch is
// authenticated by firstAttemptOnly. This is source admission, not a way
// for preparation mode to invoke any provider mutation.
const sourceOperatorGo=()=>n46()?"ULC-PRODUCTION-ONLY-APPROVED:"+env("GITHUB_SHA"):env("PRODUCTION_OPERATOR_GO");
const requireMutationMode=()=>must(["apply","ap18-recovery"].includes(protectedN46ControllerMode(process.env)),"N4 preparation cannot mutate production");
const recoveryRequested=()=>isAp18RecoveryGo(env("PRODUCTION_OPERATOR_GO"),env("GITHUB_SHA"));
const targetSource=s=>s.recoveryPolicySha?AP18_UPLOAD.sourceSha:env("GITHUB_SHA");
function run(bin,args,{cwd=ROOT,extras={},timeout=180000}={}){
  const child=spawnSync(bin,args,{cwd,encoding:"utf8",timeout,
    maxBuffer:16*1024*1024,env:{...process.env,...extras},
    stdio:["ignore","pipe","pipe"]});
  must(!child.error&&child.status===0,
    bin+" failed ("+String(child.status)+"): "+String(child.stderr||child.error?.message||"").slice(-1800));
  return String(child.stdout||"")+"\n"+String(child.stderr||"");
}
function git(...args){return run("git",args).trim();}
/**
 * One canonical, no-rename Git path inventory for BOTH source admission and
 * the independent pre-upload/pre-deploy drift fence. A rename is represented
 * as D(old path)+A(new path), never just the destination path.
 */
export function readChangedPaths(range,runGit=git){
  const raw=runGit("diff","--name-status","--no-renames",range);
  return raw.split("\n").filter(Boolean).map(line=>{
    const cells=line.split("\t");
    must(cells.length===2&&/^[AMD]$/.test(cells[0]),
      "V2 changed-file diff ambiguous");
    return {status:cells[0],path:cells[1]};
  });
}
// Squash merges do not retain PR HEAD objects in the main ancestry.
// Fetch GitHub's retained pull ref, not a mutable source branch, with a
// read-only token scoped to this fixed repository and no persisted credentials.
function fetchReviewedPullRef(ref){
  must(/^refs\/pull\/[1-9][0-9]*\/head$/.test(ref),"invalid reviewed pull ref");
  const url="https://github.com/martinirrgeher-cloud/appbasis.git";
  const token=env("GH_TOKEN");
  const child=spawnSync("git",["fetch","--no-tags","--no-recurse-submodules",
    "--no-auto-maintenance","--refmap=",url,ref],{
    cwd:ROOT,encoding:"utf8",timeout:180000,maxBuffer:16*1024*1024,
    stdio:["ignore","pipe","pipe"],env:{...process.env,
      GIT_TERMINAL_PROMPT:"0",GIT_TRACE:"0",GIT_TRACE_CURL:"0",GIT_CURL_VERBOSE:"0",
      GIT_CONFIG_COUNT:"4",
      GIT_CONFIG_KEY_0:"http.extraHeader",GIT_CONFIG_VALUE_0:"",
      GIT_CONFIG_KEY_1:"http."+url+".extraHeader",
      GIT_CONFIG_VALUE_1:"Authorization: Basic "+Buffer.from("x-access-token:"+token).toString("base64"),
      GIT_CONFIG_KEY_2:"http.followRedirects",GIT_CONFIG_VALUE_2:"false",
      GIT_CONFIG_KEY_3:"credential.helper",GIT_CONFIG_VALUE_3:"",
    },
  });
  // Do not emit transport diagnostics or derived credentials into Actions logs.
  must(!child.error&&child.status===0,"cannot fetch retained reviewed PR ref: "+ref);
}
export function verifyReviewedSourceTree({prNumber,reviewHead,mergedSha,files,
  runGit=git,fetchPullRef=fetchReviewedPullRef}={}){
  must(Number.isSafeInteger(prNumber)&&prNumber>0&&SHA.test(reviewHead||"")&&
    SHA.test(mergedSha||"")&&Array.isArray(files)&&files.length>0&&files.length<=150&&
    files.every(x=>typeof x.path==="string"&&x.path.length>0&&
      !x.path.startsWith("/")&&!x.path.split("/").includes("..")&&/^[AMD]$/.test(x.status)),
    "V3 source tree inventory invalid");
  fetchPullRef("refs/pull/"+prNumber+"/head");
  // FETCH_HEAD is local, ephemeral and never changes the checked-out source.
  // A stale/moved pull ref is a hard STOP even if the old object exists.
  must(runGit("rev-parse","--verify","FETCH_HEAD^{commit}").trim()===reviewHead,
    "retained reviewed PR ref SHA differs: #"+prNumber);
  return runGit("--literal-pathspecs","diff","--name-only","--no-renames",
    "--no-ext-diff","--ignore-submodules=none",reviewHead,mergedSha,"--",
    ...files.map(x=>x.path)).trim()==="";
}

/** Migration-first admits only identical complete reviewed and squash trees,
 * exact linear ancestry, and regular source blobs. No mutable branch lookup. */
export function verifyAdditiveSourceTree({prNumber,reviewHead,mergedSha,previousSha,files,
  runGit=git,fetchPullRef=fetchReviewedPullRef}={}){
  must(SHA.test(previousSha||"")&&Array.isArray(files)&&files.length>0&&files.every(x=>x.status==="A"||x.status==="M"),
    "additive reviewed source inventory invalid");
  must(verifyReviewedSourceTree({prNumber,reviewHead,mergedSha,files,runGit,fetchPullRef})&&
    runGit("merge-base","--all",previousSha,reviewHead).trim()===previousSha&&
    runGit("rev-parse",reviewHead+"^{tree}").trim()===runGit("rev-parse",mergedSha+"^{tree}").trim()&&
    exactPaths(readChangedPaths(previousSha+".."+reviewHead,runGit),files)&&
    exactPaths(readChangedPaths(previousSha+".."+mergedSha,runGit),files),
    "additive review base, entire tree or path inventory differs");
  for(const {path,status} of files)for(const [sha,present] of [[previousSha,status==="M"],[reviewHead,true],[mergedSha,true]]){
    const entry=runGit("--literal-pathspecs","ls-tree",sha,"--",path).trim();
    must(present?/^100644 blob [a-f0-9]{40}\t/.test(entry)&&entry.split("\t")[1]===path:entry==="",
      "additive migration requires regular non-executable source blobs");
  }
  return true;
}
// The noncritical lane can only be used after the exact policy source
// exists on the preceding Main commit. The introducing PR cannot waive its
// own review, nor can this rule be retroactively applied to old PRs.
export function readAp20ReviewEvidence({pr,previousSha,mergedSha,files,targetSha,
  verifiedPRGates,reviews,comments,issueComments,decision,runGit=git,readBlob=readExactAp20BlobText,fetchPullRef=fetchReviewedPullRef}={}){
  if(!decision||!hasAp20Assessment(issueComments)||verifiedPRGates!==true||
    !Array.isArray(reviews)||reviews.length!==0||!Array.isArray(comments)||comments.length!==0||
    issueComments.length>=100||issueComments.some(x=>x.user?.login==="chatgpt-codex-connector[bot]")||
    !SHA.test(previousSha||"")||!SHA.test(mergedSha||"")||!SHA.test(targetSha||"")||
    !Array.isArray(files)||files.length===0||files.length>150)return undefined;
  const entry=(sha,path)=>{
    const row=runGit("--literal-pathspecs","ls-tree",sha,"--",path).trim();
    if(row==="")return null;
    const match=/^(100644) blob ([a-f0-9]{40})\t([^\n]+)$/.exec(row);
    must(match&&match[3]===path,"AP20 non-regular or ambiguous source blob");
    return {mode:match[1],sha:match[2]};
  };
  const assessments=issueComments.filter(c=>c?.user?.login==="martinirrgeher-cloud").map(c=>parseAp20AssessmentComment(c.body));
  if(assessments.length!==1||!assessments[0])return undefined;
  const policyVersion=assessments[0].policyVersion??2;
  // A v3 waiver requires the exact new policy on the preceding Main, not
  // merely a marker in the candidate PR. v2 remains strictly on its original
  // narrow proof and can survive the independently reviewed v3 transition.
  const legacyPins=new Map([
    [AP20_POLICY_PATH,"576c208d1d8697f4df2acac8f259d407170037fa"],
    [AP20_RECORDER_PATH,"75a8a323676a0829d80b3612f091634a4cc89aa8"],
    [AP20_WORKFLOW_PATH,"c21c505e633b7645e4ea4588cef8284602fc7029"],
  ]);
  const paths=[AP20_POLICY_PATH,AP20_WORKFLOW_PATH,AP20_RECORDER_PATH];
  if(policyVersion===AP202_VERSION)paths.push(AP202_POLICY_PATH);
  const oldV2=policyVersion===2&&paths.every(path=>entry(previousSha,path)?.sha===legacyPins.get(path));
  for(const path of paths){
    const priorPolicy=entry(previousSha,path),targetPolicy=entry(targetSha,path);
    if(!priorPolicy||!targetPolicy||(!oldV2&&priorPolicy.sha!==targetPolicy.sha))return undefined;
  }
  if(runGit("show","-s","--format=%P",mergedSha).trim()!==previousSha)return undefined;
  // Validate path/status/type and compute the exact immutable assessment
  // inventory from the preceding Main and the merged candidate.
  const inventory=files.map(({path,status})=>{
    if(!["A","M"].includes(status)||typeof path!=="string"||
      !/^[a-zA-Z0-9_./-]+$/.test(path)||path.includes("..")||path.startsWith("/"))
      return {path,status};
    const before=entry(previousSha,path),after=entry(mergedSha,path);
    return {path,status,beforeSha:before?.sha??null,afterSha:after?.sha??null,
      beforeMode:before?.mode??null,afterMode:after?.mode??null};
  });
  try{reviewInventoryDigest({baseSha:previousSha,headSha:pr.head.sha,changes:inventory,policyVersion});}
  catch{return undefined;}
  const verifiedTree=verifyAdditiveSourceTree({prNumber:pr.number,reviewHead:pr.head.sha,
    mergedSha,previousSha,files,runGit,fetchPullRef});
  const patchProofs=inventory.map(({path,status,beforeSha,afterSha})=>{
    const before=status==="A"?null:readBlob(beforeSha),after=readBlob(afterSha);
    const patch=runGit("--literal-pathspecs","diff","--no-renames","--no-ext-diff","--no-textconv","--no-color",
      "--unified=0","--diff-algorithm=myers","--no-indent-heuristic",previousSha,mergedSha,"--",path);
    const legacyLayout=isAp20SourceNoncritical(path,before,after)&&isAp20PatchNoncritical(patch);
    return {path,status,...(policyVersion===AP202_VERSION?
      ap202SourceProof({path,status,before,after,patch,legacyLayout}):{noncritical:legacyLayout})};
  });
  const reviewEvidence={baseSha:previousSha,headSha:pr.head.sha,mergedSha,inventory,patchProofs,policyVersion,
    verifiedTree,verifiedPRGates,policyAlreadyPresent:true,decision};
  return verifyAp20ReviewAdmission({pr,previousSha,mergedSha,changes:files,reviewEvidence,
    reviews,comments,issueComments})?reviewEvidence:undefined;
}
// Read raw Git bytes, without the generic command helper's trimming or
// stderr concatenation. Verify the object's SHA before strict UTF-8 decoding.
export function readExactAp20BlobText(blobSha,{cwd=ROOT}={}){
  if(!SHA.test(blobSha||""))return null;
  const r=spawnSync("git",["cat-file","blob",blobSha],{cwd,encoding:null,timeout:10000,
    maxBuffer:1024*1024,stdio:["ignore","pipe","pipe"]});
  if(r.error||r.status!==0||!Buffer.isBuffer(r.stdout)||r.stderr?.length)return null;
  const digest=createHash("sha1").update("blob "+r.stdout.length+"\0").update(r.stdout).digest("hex");
  if(digest!==blobSha)return null;
  try{return new TextDecoder("utf-8",{fatal:true,ignoreBOM:true}).decode(r.stdout);}catch{return null;}
}
// This single absence check gates *all generic historical waivers* after
// AP20 activation. Pre-policy immutable historical segments are unaffected.
export async function historicalAp20Clear({pr,previousSha,issueComments,runGit=git,github:readGithub=github}={}){
  if(!SHA.test(previousSha||"")||!Array.isArray(issueComments)||issueComments.length>=100||hasAp20Intent(issueComments)||hasExternalReviewIntent(issueComments))return false;
  const rows=[AP20_POLICY_PATH,AP20_WORKFLOW_PATH,AP20_RECORDER_PATH].map(path=>
    [path,runGit("--literal-pathspecs","ls-tree",previousSha,"--",path).trim()]);
  if(rows.every(([,row])=>row===""))return true;
  if(!rows.every(([path,row])=>/^100644 blob [a-f0-9]{40}\t/.test(row)&&row.split("\t")[1]===path))return false;
  const history=await readAp20History({pr,issueComments,github:readGithub});
  return isAp20HistoryClear({pr,issueComments,history});
}
// Independent external review uses a personal owner attestation sealed by
// the exact squash commit message. Never fabricate a bot summary. Reading
// the complete source tree is mandatory, including for routine app changes.
export async function readExternalReviewEvidence({pr,previousSha,mergedSha,files,issueComments,verifiedPRGates,
  runGit=git,fetchPullRef=fetchReviewedPullRef,readMessage=readExactMergeMessage,github:readGithub=github,statusHistory}={}){
  if(!hasExternalReviewIntent(issueComments)||verifiedPRGates!==true||!SHA.test(previousSha||"")||!SHA.test(mergedSha||"")||
    !Array.isArray(files)||files.length===0||files.length>150||!files.every(x=>x.status==="A"||x.status==="M"))return undefined;
  const mergeMessage=readMessage(mergedSha);
  if(typeof mergeMessage!=="string"||!mergeMessage.includes("ULC-INDEPENDENT-REVIEW-V1:"))return undefined;
  const verifiedTree=verifyAdditiveSourceTree({prNumber:pr.number,reviewHead:pr.head.sha,mergedSha,previousSha,files,runGit,fetchPullRef});
  if(runGit("show","-s","--format=%P",mergedSha).trim()!==previousSha)return undefined;
  const policies=[AP20_POLICY_PATH,AP20_WORKFLOW_PATH,AP20_RECORDER_PATH];
  const rows=policies.map(path=>runGit("--literal-pathspecs","ls-tree",previousSha,"--",path).trim());
  const bootstrap=pr.number===1048&&previousSha==="648e5ea9093e6b362b3e8ef0b30106ef2f9e5cbe"&&
    rows.every(row=>row==="")&&policies.every(path=>files.some(x=>x.path===path&&x.status==="A"));
  if(!bootstrap&&!rows.every((row,i)=>/^100644 blob [a-f0-9]{40}\t/.test(row)&&row.split("\t")[1]===policies[i]))return undefined;
  const decision=bootstrap?undefined:await readAp20DecisionEvidence({pr,previousSha,issueComments,github:readGithub,externalWitness:true,statusHistory});
  if(!bootstrap&&!decision)return undefined;
  return {baseSha:previousSha,headSha:pr.head.sha,mergedSha,mergeMessage,verifiedTree,verifiedPRGates,bootstrap,decision};
}
export function readExactMergeMessage(sha,{cwd=ROOT}={}){
  if(!SHA.test(sha||""))return null;
  const r=spawnSync("git",["show","-s","--format=%B",sha],{cwd,encoding:null,timeout:10000,
    maxBuffer:1024*1024,stdio:["ignore","pipe","pipe"]});
  if(r.error||r.status!==0||!Buffer.isBuffer(r.stdout)||r.stderr?.length)return null;
  try{return new TextDecoder("utf-8",{fatal:true,ignoreBOM:true}).decode(r.stdout);}catch{return null;}
}
// Both automatic runner selection branches use this identical adapter. If
// any existing mode/CI gate is not satisfied, never inspect/accept a waiver.
export async function resolveAp20ReviewEvidence({eligible,github:readGithub=github,...request}={}){
  if(eligible!==true||request.verifiedPRGates!==true||!hasAp20Assessment(request.issueComments)||
    !Array.isArray(request.files)||request.files.length===0||request.files.length>150||
    !request.files.every(x=>{
      const a=request.issueComments.filter(c=>c?.user?.login==="martinirrgeher-cloud").map(c=>parseAp20AssessmentComment(c.body));
      if(a.length!==1||!a[0])return false;
      const version=a[0].policyVersion??2;
      return (x.status==="M"||version===AP202_VERSION&&x.status==="A")&&isAp20InventoryPath(x.path,version);
    })||
    !Array.isArray(request.reviews)||request.reviews.length!==0||!Array.isArray(request.comments)||request.comments.length!==0||
    request.issueComments.length>=100||request.issueComments.some(x=>x?.user?.login==="chatgpt-codex-connector[bot]"))return undefined;
  const decision=await readAp20DecisionEvidence({...request,github:readGithub});
  return readAp20ReviewEvidence({...request,decision});
}
// Actual automatic runner selection, shared by production and integration
// tests. AP20 must win over (or veto) a competing historical waiver.
export async function selectAutomaticReviewRoute({pr,baseline,sha,compare,changes,postV27Maintenance,
  reconciled,maintenanceEvidence,additiveEvidence,ap13Evidence,ap131Evidence,ap132Evidence,
  ap17Evidence,v27Evidence,declarations,mainCiPassed,verifiedFinalPRGates,reviews,comments,issueComments,externalReview,
  runGit=git,readBlob=readExactAp20BlobText,readText=exactGitText,fetchPullRef=fetchReviewedPullRef,github:readGithub=github}={}){
  const oneSquash=compare?.status==="ahead"&&compare.total_commits===1&&
    compare.commits?.length===1&&compare.commits[0]?.sha===sha;
  const ap20Mode=(!maintenanceEvidence&&oneSquash)||
    (maintenanceEvidence?.mode===OPS_MODE&&postV27Maintenance)||
    maintenanceEvidence?.mode==="reviewed-bounded-app-chain";
  const ap20Base=maintenanceEvidence?compare.commits.at(-2)?.sha:baseline.sourceSha;
  const ap20Review=await resolveAp20ReviewEvidence({eligible:postV27Maintenance&&!reconciled&&ap20Mode&&!additiveEvidence&&
    !ap13Evidence&&!ap131Evidence&&!ap132Evidence&&!ap17Evidence&&!v27Evidence&&
    declarations.length===0&&mainCiPassed,
    pr,previousSha:ap20Base,mergedSha:sha,targetSha:sha,files:maintenanceEvidence?.finalChanges??changes,
    verifiedPRGates:verifiedFinalPRGates,reviews,comments,issueComments,runGit,readBlob,fetchPullRef,github:readGithub});
  if(ap20Review)return {ap20Review};
  if(!reconciled&&!maintenanceEvidence&&!additiveEvidence&&!ap13Evidence&&!ap131Evidence&&!ap132Evidence&&!ap17Evidence&&
    !v27Evidence&&oneSquash&&changes.length>0&&changes.length<=150&&changes.every(x=>x.status==="M"&&presentationPath(x.path))){
    const base=baseline.sourceSha,head=pr.head.sha;
    const sources=Object.fromEntries(changes.map(({path})=>[path,{
      before:readText(base,path),after:readText(sha,path),
    }]));
    if(!requiresIndependentReview(changes,sources)){
      // Mechanical CSS admission and review exemption are separate. A valid
      // independent review may use the proof even if AP20 was vetoed. Only
      // a review-free route needs a proven absence of AP20 history.
      const independentReview=verifyV2SourceChainReview({pr,reviews,comments,issueComments,externalReview,previousSha:base,mergedSha:sha});
      const ap20HistoryClear=!independentReview&&reviews.length===0&&comments.length===0&&
        !issueComments.some(x=>x?.user?.login==="chatgpt-codex-connector[bot]")&&
        await historicalAp20Clear({pr,previousSha:base,issueComments,runGit,github:readGithub});
      if(independentReview||ap20HistoryClear){
        return {presentation:{base,head,main:sha,sources,verifiedPRGates:verifiedFinalPRGates,ap20HistoryClear,
          verifiedTree:verifyAdditiveSourceTree({prNumber:pr.number,reviewHead:head,mergedSha:sha,
            previousSha:base,files:changes,runGit,fetchPullRef})}};
      }
    }
  }
  return {};
}
// Independent external review belongs to both generic cumulative modes.
// Legacy/pinned/migration/recovery modes retain their original contracts.
// This is the actual predecessor selection used by the automatic runner.
export async function selectAutomaticIndependentPredecessorReview({
  maintenanceCandidate,postV27Maintenance,reconciled,opsCandidate,
  ap18Candidate,ap15Candidate,ap14Candidate,ap13Recovery,ap12Candidate,v27Candidate,
  v3Candidate,v3CoordinatedCandidate,reviewedRetirementCandidate,f11Candidate,vl05Candidate,
  f3Candidate,f31RetryCandidate,f2Candidate,ap57Candidate,v24BootstrapCandidate,additiveBootstrapCandidate,
  verifiedRetiredHistory,inertDocs,knownP1,knownF11Finding,verifiedVl05F1,verifiedVl05Findings,verifiedF3Finding,
  declarations,oldMainCi,...request}={}){
  if(verifiedRetiredHistory||inertDocs||knownP1||knownF11Finding||verifiedVl05F1||verifiedVl05Findings||verifiedF3Finding)return false;
  const botOnly={pr:request.pr,reviews:request.reviews,comments:request.comments,issueComments:request.issueComments};
  if(verifyV2SourceChainReview(botOnly))return true;
  // With no special candidate, the actual maintenance-mode selection is
  // OPS_MODE if operations/source maintenance exists, otherwise the generic
  // reviewed-bounded-app-chain. Neither mode needs another bot review.
  const genericMode=maintenanceCandidate===true&&!ap18Candidate&&!ap15Candidate&&!ap14Candidate&&
    !ap13Recovery&&!ap12Candidate&&!v27Candidate&&!v3Candidate&&!v3CoordinatedCandidate&&
    !reviewedRetirementCandidate&&!f11Candidate&&!vl05Candidate&&!f3Candidate&&!f31RetryCandidate&&
    !f2Candidate&&!ap57Candidate&&!v24BootstrapCandidate&&!additiveBootstrapCandidate
    ?(opsCandidate?OPS_MODE:"reviewed-bounded-app-chain"):undefined;
  if(!genericMode||postV27Maintenance!==true||reconciled||!Array.isArray(declarations)||declarations.length!==0||
    oldMainCi!==true||request.verifiedPRGates!==true)return false;
  const externalReview=await readExternalReviewEvidence(request);
  return verifyV2SourceChainReview({...botOnly,previousSha:request.previousSha,mergedSha:request.mergedSha,externalReview});
}
// The cumulative predecessor eligibility is also derived inside the actual
// runner adapter, never supplied as a fixture-only "eligible" boolean.
export async function selectAutomaticPredecessorReview({verifiedReview,postV27Maintenance,reconciled,
  ap18Candidate,ap15Candidate,ap14Candidate,ap13Recovery,ap12Candidate,v27Candidate,v3Candidate,v3CoordinatedCandidate,reviewedRetirementCandidate,
  f11Candidate,vl05Candidate,f3Candidate,f31RetryCandidate,f2Candidate,ap57Candidate,v24BootstrapCandidate,additiveBootstrapCandidate,
  declarations,oldMainCi,...request}={}){
  return resolveAp20ReviewEvidence({...request,eligible:!verifiedReview&&postV27Maintenance&&!reconciled&&
    !ap18Candidate&&!ap15Candidate&&!ap14Candidate&&!ap13Recovery&&!ap12Candidate&&
    !v27Candidate&&!v3Candidate&&!v3CoordinatedCandidate&&!reviewedRetirementCandidate&&!f11Candidate&&!vl05Candidate&&
    !f3Candidate&&!f31RetryCandidate&&!f2Candidate&&!ap57Candidate&&!v24BootstrapCandidate&&!additiveBootstrapCandidate&&
    declarations.length===0&&oldMainCi===true});
}
/** AP13.2 may have multiple reviewed PR commits; the release itself still
 * requires one direct, identical squash of the signed production baseline. */
export function verifyAp132ReviewBase(request={}){
  must(verifyAdditiveSourceTree(request),"AP13.2 reviewed source tree mismatch");
  const runGit=request.runGit??git;
  must(runGit("show","-s","--format=%P",request.mergedSha).trim()===request.previousSha,
    "AP13.2 squash parent differs from signed review base");
  return runGit("merge-base","--all",request.previousSha,request.reviewHead).trim();
}
// AP18 retired workflows include two D entries. This path is confined to the
// pinned historical PRs and never permits a new deletion in the final PR.
function verifyAp18HistorySourceTree({prNumber,reviewHead,mergedSha,previousSha,files}){
  const pin=AP18_HISTORY.find(x=>x.number===prNumber);
  must(pin&&pin.head===reviewHead&&pin.sha===mergedSha&&ap18ExactPaths(files,pin.changes),
    "AP18 historical inventory drift");
  must(verifyReviewedSourceTree({prNumber,reviewHead,mergedSha,files})&&
    git("merge-base","--all",previousSha,reviewHead).trim()===previousSha&&
    git("rev-parse",reviewHead+"^{tree}").trim()===pin.tree&&
    git("rev-parse",mergedSha+"^{tree}").trim()===pin.tree&&
    ap18ExactPaths(readChangedPaths(previousSha+".."+reviewHead),files)&&
    ap18ExactPaths(readChangedPaths(previousSha+".."+mergedSha),files),
    "AP18 historical PR and complete squash trees differ");
  for(const {path,status} of files)for(const [sha,present] of [
    [previousSha,status!=="A"],[reviewHead,status!=="D"],[mergedSha,status!=="D"]]){
    const entry=git("--literal-pathspecs","ls-tree",sha,"--",path).trim();
    must(present?/^100644 blob [a-f0-9]{40}\t/.test(entry)&&entry.split("\t")[1]===path:entry==="",
      "AP18 history regular non-executable blob mode or deletion drift");
  }
  return true;
}
// Runtime evidence comes only from immutable retained PR / Main Git objects.
export function readAp22MenuEvidence({pr,previousSha,mergedSha,files,branchPrs,
  verifiedFinalPRGates,requirePolicy,runGit=git,fetchPullRef=fetchReviewedPullRef}={}){
  const pin=selectAp22MenuPin(pr);
  must(pin&&pr?.number===pin.pr&&pr.head?.ref===pin.branch&&
    previousSha===pin.base.sourceSha&&verifiedFinalPRGates===true&&requirePolicy===true&&
    branchPrs?.length===1&&branchPrs[0].number===pr.number&&branchPrs[0].head?.sha===pr.head.sha,
    "AP22 exact source PR and full CI including source policy required");
  const verifiedFinalSourceTree=verifyAdditiveSourceTree({prNumber:pr.number,
    reviewHead:pr.head.sha,mergedSha,previousSha,files,runGit,fetchPullRef});
  const originalSourceAncestor=runGit("merge-base","--all",pin.sourceHead,pr.head.sha).trim();
  must(originalSourceAncestor===pin.sourceHead,"AP22 original source ancestry drift");
  const appBlobs=pin.appBlobs.map(appPin=>{
    const row=runGit("--literal-pathspecs","ls-tree",mergedSha,"--",appPin.path).trim();
    const [modeBlob,path]=row.split("\t");
    const [mode,type,blob]=modeBlob.split(" ");
    must(mode==="100644"&&type==="blob"&&blob===appPin.blob&&path===appPin.path,
      "AP22 exact application blob drift: "+appPin.path);
    return {path,status:appPin.status,blob,mode};
  });
  return {prNumber:pr.number,reviewHead:pr.head.sha,
    reviewBase:runGit("merge-base","--all",previousSha,pr.head.sha).trim(),
    squashParent:runGit("show","-s","--format=%P",mergedSha).trim(),
    verifiedFinalSourceTree,verifiedFinalPRGates,finalPolicyRequired:requirePolicy,
    uniqueFinalPR:true,originalSourceAncestor,appBlobs};
}

function exactGitText(sha,path){
  must(SHA.test(sha)&&typeof path==="string"&&/^[a-zA-Z0-9_./-]+$/.test(path)&&!path.includes(".."),
    "invalid immutable migration source locator");
  const result=spawnSync("git",["show",sha+":"+path],{cwd:ROOT,encoding:"utf8",timeout:10000,
    maxBuffer:1024*1024,stdio:["ignore","pipe","pipe"]});
  must(!result.error&&result.status===0&&typeof result.stdout==="string","immutable migration file missing");
  return result.stdout;
}
// Only immutable Git blobs are used, after the complete reviewed and
// squashed source inventory (including regular blob modes) has been checked.
function readUiComposition({pr,previousSha,mergedSha,files,verifiedPRGates,verifiedTree}){
  if(verifiedPRGates!==true||!files.some(x=>x.path===REVIEWED_UI_PATH&&x.status==="M"))return undefined;
  must(git("show","-s","--format=%P",mergedSha)===previousSha,"UI composition must be a linear squash");
  const tree=verifiedTree===true||verifyAdditiveSourceTree({prNumber:pr.number,
    reviewHead:pr.head.sha,mergedSha,previousSha,files});
  return {base:previousSha,head:pr.head.sha,main:mergedSha,verifiedTree:tree,verifiedPRGates,
    before:exactGitText(previousSha,REVIEWED_UI_PATH),after:exactGitText(mergedSha,REVIEWED_UI_PATH)};
}
/** Exact reviewed-vs-squashed inventory and regular blob modes for the
 * AP5/AP7 code and final policy PRs. Retained pull ref must still match. */
export function verifyAp57SourceTree({prNumber,reviewHead,mergedSha,previousSha,files,
  runGit=git,fetchPullRef=fetchReviewedPullRef}={}){
  must(SHA.test(previousSha||"")&&Array.isArray(files)&&files.length>0&&
    files.every(x=>x.status==="M"||x.status==="A"),"AP5/AP7 source inventory invalid");
  must(verifyReviewedSourceTree({prNumber,reviewHead,mergedSha,files,runGit,fetchPullRef}),
    "AP5/AP7 source tree mismatch");
  const base=runGit("merge-base","--all",previousSha,reviewHead).trim();
  must(base===AP57_BASELINE.sourceSha,"AP5/AP7 original review base differs");
  const pairs=list=>JSON.stringify(list.map(x=>[x.path,x.status])
    .sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0));
  const reviewed=readChangedPaths(base+".."+reviewHead,runGit);
  const merged=readChangedPaths(previousSha+".."+mergedSha,runGit);
  must(pairs(reviewed)===pairs(files)&&pairs(merged)===pairs(files),
    "AP5/AP7 reviewed or merged inventory differs");
  for(const {path,status} of files){
    for(const [sha,present] of [[base,status==="M"],[previousSha,status==="M"],
      [reviewHead,true],[mergedSha,true]]){
      const entry=runGit("--literal-pathspecs","ls-tree",sha,"--",path).trim();
      must(present?/^100644 blob [a-f0-9]{40}\t/.test(entry)&&entry.split("\t")[1]===path:
        entry==="","AP5/AP7 source must be a regular non-executable blob with exact add/modify status");
    }
  }
  return true;
}
export function verifyInertDocumentationTree({prNumber,reviewHead,mergedSha,previousSha,files,
  runGit=git,fetchPullRef=fetchReviewedPullRef}={}){
  must(SHA.test(previousSha||"")&&isInertDocumentationChanges(files),
    "R7 inert documentation inventory invalid");
  must(verifyReviewedSourceTree({prNumber,reviewHead,mergedSha,files,runGit,fetchPullRef}),
    "R7 inert documentation source tree mismatch");
  const base=runGit("merge-base","--all",previousSha,reviewHead).trim();
  must(SHA.test(base),"R7 ambiguous reviewed documentation base");
  const pairs=list=>JSON.stringify(list.map(x=>[x.path,x.status]).sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0));
  const reviewed=readChangedPaths(base+".."+reviewHead,runGit);
  const merged=readChangedPaths(previousSha+".."+mergedSha,runGit);
  must(isInertDocumentationChanges(reviewed)&&isInertDocumentationChanges(merged)&&
    pairs(reviewed)===pairs(files)&&pairs(merged)===pairs(files),
    "R7 reviewed or merged documentation includes additional source changes");
  for(const sha of [base,previousSha,reviewHead,mergedSha]){
    for(const {path} of files){
      const entry=runGit("--literal-pathspecs","ls-tree",sha,"--",path).trim();
      must(/^100644 blob [a-f0-9]{40}\t/.test(entry)&&entry.split("\t")[1]===path,
        "R7 inert documentation must remain a regular non-executable blob");
    }
  }
  return true;
}
async function get(url,token){
  const response=await fetch(url,{headers:{
    Authorization:"Bearer "+token,Accept:"application/vnd.github+json",
    "X-GitHub-Api-Version":"2022-11-28"},
    signal:AbortSignal.timeout(30000)});
  must(response.ok,"read-only provider HTTP "+response.status+" "+new URL(url).pathname);
  return response.json();
}
async function github(path,{method="GET",body}={}){
  const response=await fetch("https://api.github.com/repos/"+
    env("GITHUB_REPOSITORY")+path,{
      method,headers:{Authorization:"Bearer "+env("GH_TOKEN"),
        Accept:"application/vnd.github+json",
        "X-GitHub-Api-Version":"2022-11-28",
        ...(body?{"Content-Type":"application/json"}:{})},
      ...(body?{body:JSON.stringify(body)}:{}),
      signal:AbortSignal.timeout(30000)});
  must(response.ok,"GitHub request "+method+" "+path.split("?")[0]+
    " HTTP "+response.status);
  return response.json();
}
async function cf(route){
  const url="https://api.cloudflare.com/client/v4/accounts/"+
    env("CLOUDFLARE_ACCOUNT_ID")+route;
  const response=await fetch(url,{headers:{
    Authorization:"Bearer "+env("CLOUDFLARE_API_TOKEN")},
    signal:AbortSignal.timeout(30000)});
  must(response.ok,"Cloudflare GET "+route.split("?")[0]+" HTTP "+response.status);
  const x=await response.json();
  must(x?.success===true,"Cloudflare GET unsuccessful: "+route.split("?")[0]);
  return x;
}
function authSecret(){
  const s=env("ULC_LINZ_PRODUCTION_BETTER_AUTH_SECRET");
  must(s.length>=32&&s.trim()===s,"Production auth secret contract invalid");
  const h=createHmac("sha256",s)
    .update("appbasis:ulc-linz:production:better-auth-secret:v1").digest("hex");
  must(h===EXPECTED_AUTH_HMAC,
    "signed Production Better Auth secret fingerprint changed");
  return s;
}
/** Read-only preparation of the exact range for a NEW independent cumulative
 * review. This is intentionally not an automatic release-plan branch. */
export async function readProductionReviewRecoveryScope(candidatePrNumber){
  must(env("GITHUB_REPOSITORY")==="martinirrgeher-cloud/appbasis"&&
    Number.isSafeInteger(candidatePrNumber)&&candidatePrNumber>0&&git("status","--porcelain")==="",
    "recovery review requires exact clean repository checkout");
  const headSha=git("rev-parse","HEAD");
  const previousSha=(await github("/branches/main"))?.commit?.sha;
  const candidate=await github("/pulls/"+candidatePrNumber);
  must(SHA.test(headSha)&&SHA.test(previousSha||"")&&candidate?.state==="open"&&candidate.merged===false&&
    candidate.head?.sha===headSha&&candidate.base?.ref==="main"&&candidate.base.sha===previousSha&&
    candidate.head?.repo?.full_name===env("GITHUB_REPOSITORY")&&candidate.head.repo.owner?.login==="martinirrgeher-cloud",
    "recovery review candidate must be based on current Main and exact PR head");
  const history=await github("/deployments?environment="+encodeURIComponent(PERMANENT_EVIDENCE)+"&per_page=1&page=1");
  must(Array.isArray(history)&&history.length===1,"latest signed production receipt required");
  const receipt=history[0],payload=typeof receipt.payload==="string"?JSON.parse(receipt.payload):receipt.payload;
  const liveBaseline={sourceSha:receipt.sha,productionVersion:payload?.productionVersion,
    deploymentReceiptId:receipt.id,runId:payload?.runId,environment:PERMANENT_EVIDENCE};
  must(SHA.test(receipt.sha||"")&&UUID.test(payload?.productionVersion||"")&&Number.isSafeInteger(receipt.id)&&receipt.id>0&&
    Number.isSafeInteger(payload?.runId)&&payload.runId>0&&payload.kind==="ulc-permanent-production-worker-live",
    "recovery source requires actual canonical signed production predecessor");
  const [statuses,run,jobs]=await Promise.all([
    github("/deployments/"+receipt.id+"/statuses?per_page=100"),github("/actions/runs/"+payload.runId),
    github("/actions/runs/"+payload.runId+"/jobs?per_page=100&page=1")]);
  assertPreviousProductionReceipt({plan:{baseline:liveBaseline},receipt,statuses,run,jobs});
  const scope=await collectProductionReviewRecoveryScope({baseSha:receipt.sha,previousSha,headSha});
  must((await github("/branches/main"))?.commit?.sha===previousSha&&
    (await github("/pulls/"+candidatePrNumber))?.head?.sha===headSha,"source drift during cumulative review readback");
  return scope;
}
async function collectProductionReviewRecoveryScope({baseSha,previousSha,headSha}){
  must(git("merge-base","--all",baseSha,previousSha)===baseSha,"signed predecessor is not Main ancestry");
  const shas=git("rev-list","--first-parent","--reverse",baseSha+".."+previousSha).split("\n").filter(Boolean);
  must(shas.length>0&&shas.length<=31&&shas.every(x=>SHA.test(x)),"recovery history outside bounded source corridor");
  const configs={ci:"ci.yml",risk:"appbasis-release-v2-policy.yml",policy:"ulc-linz-production-only-source-policy.yml",canonical:"ulc-linz-k03c-canonical-build.yml"};
  const segments=[];
  for(const mergeSha of shas){
    const linked=await github("/commits/"+mergeSha+"/pulls?per_page=100");
    must(Array.isArray(linked)&&linked.length===1&&linked[0].merge_commit_sha===mergeSha&&linked[0].merged_at!==null,
      "recovery segment lacks unique merged PR");
    const pr=await github("/pulls/"+linked[0].number);
    must(pr?.merged===true&&pr.merge_commit_sha===mergeSha&&SHA.test(pr.head?.sha||"")&&
      pr.head?.repo?.full_name===env("GITHUB_REPOSITORY")&&pr.head.repo.owner?.login==="martinirrgeher-cloud"&&pr.base?.ref==="main",
      "recovery segment identity drift");
    fetchReviewedPullRef("refs/pull/"+pr.number+"/head");
    must(git("rev-parse","--verify","FETCH_HEAD^{commit}")===pr.head.sha,"retained reviewed PR head drift");
    const [reviews,comments,issueComments,branchPrs]=await Promise.all([
      github("/pulls/"+pr.number+"/reviews?per_page=100"),github("/pulls/"+pr.number+"/comments?per_page=100"),
      github("/issues/"+pr.number+"/comments?per_page=100"),
      github("/pulls?state=all&head="+encodeURIComponent("martinirrgeher-cloud:"+pr.head.ref)+"&per_page=100&page=1")]);
    const checks=Object.fromEntries(await Promise.all(Object.entries(configs).map(async([key,file])=>{
      const raw=await github("/actions/workflows/"+file+"/runs?event=pull_request&head_sha="+pr.head.sha+"&per_page=100&page=1");
      const inventory=selectRecoveryPRRunInventory({pr,branchPrs,inventory:raw});
      must(inventory.total_count<=1,"recovery PR workflow repeated");
      const jobs=inventory.total_count===1?await github("/actions/runs/"+inventory.workflow_runs[0].id+"/jobs?per_page=100&page=1"):{jobs:[],total_count:0};
      return [key,{inventory,jobs}];
    })));
    const parent=git("show","-s","--format=%P",mergeSha);
    const delta=readChangedPaths(parent+".."+mergeSha);
    const requireCanonical=recoveryCanonicalRequired({workflowText:exactGitText(pr.head.sha,".github/workflows/ulc-linz-k03c-canonical-build.yml"),changes:delta});
    const requirePolicy=requiresSourcePolicyAt(delta,mergeSha,(a,b)=>git("merge-base","--all",a,b));
    must((requireCanonical||checks.canonical.inventory.total_count===0)&&
      verifyV2PRGates({pr,checks,requirePolicy,requireCanonical,branchPrs})&&
      await verifyGreenMainCI({repo:env("GITHUB_REPOSITORY"),sha:mergeSha,token:env("GH_TOKEN")}),
      "historic PR or Main CI failed");
    segments.push({pr,mergeSha,reviews,comments,issueComments});
  }
  return buildCumulativeReviewRecoveryScope({baseSha,headSha,previousSha,segments,git});
}
// Existing CI only: authenticate every exact historical maintenance PR and
// its applicable PR/Main CI gates. No deployment, provider or DB access.
// This proof is never a release receipt and cannot by itself authorize an app update.
export async function replayAP26TechnicalMaintenance(candidateSha,baseSha){
  must(env("GITHUB_REPOSITORY")==="martinirrgeher-cloud/appbasis"&&env("GITHUB_EVENT_NAME")==="pull_request"&&
    baseSha===AP26_HEAD&&candidateSha===git("rev-parse","HEAD")&&
    git("merge-base","--all",baseSha,candidateSha)===baseSha&&
    isAP26CheckpointDelta(baseSha,readChangedPaths(baseSha+".."+candidateSha)),"exact AP26 maintenance checkpoint PR required");
  const main=await github("/git/ref/heads/main");
  must(main.object?.sha===baseSha,"maintenance Main drift");
  const chain=regularV28SquashChain({baseSha:AP26_BASE,headSha:AP26_HEAD,git,maintenanceBridge:true});
  assertAP26History(chain);
  await readV28RestBudget({token:env("GH_TOKEN"),historicalSegments:chain.length,phase:"checkpoint",mode:"ap26-maintenance-checkpoint"});
  const segments=[];
  for(const segment of chain){
    const expected=AP26_HISTORY[segments.length];
    const linked=await github("/commits/"+segment.mergedSha+"/pulls?per_page=100");
    must(Array.isArray(linked)&&linked.length<100&&linked.filter(x=>x.merge_commit_sha===segment.mergedSha&&x.merged_at!==null).length===1&&
      linked.some(x=>x.number===expected.pr&&x.merge_commit_sha===segment.mergedSha&&x.merged_at!==null),"maintenance unique merged PR missing");
    const pr=await github("/pulls/"+expected.pr);
    must(pr.merged===true&&pr.base?.ref==="main"&&pr.user?.login==="martinirrgeher-cloud"&&pr.head?.repo?.full_name===env("GITHUB_REPOSITORY")&&
      pr.head.repo.owner?.login==="martinirrgeher-cloud","maintenance PR identity drift");
    const files=readChangedPaths(segment.previousSha+".."+segment.mergedSha);
    assertAP26HistoricalIdentity(segment,pr,files);
    must(verifyAdditiveSourceTree({prNumber:pr.number,reviewHead:pr.head.sha,mergedSha:segment.mergedSha,previousSha:segment.previousSha,files})&&restoreSchemaChanges(files).length===0,
      "maintenance exact reviewed tree or schema drift");
    const [reviews,comments,issueComments,branchPrs]=await Promise.all([
      github("/pulls/"+pr.number+"/reviews?per_page=100"),github("/pulls/"+pr.number+"/comments?per_page=100"),
      github("/issues/"+pr.number+"/comments?per_page=100"),github("/pulls?state=all&head="+encodeURIComponent("martinirrgeher-cloud:"+pr.head.ref)+"&per_page=100&page=1")]);
    const requireCanonical=recoveryCanonicalRequired({workflowText:exactGitText(pr.head.sha,".github/workflows/ulc-linz-k03c-canonical-build.yml"),changes:files});
    const requirePolicy=requiresSourcePolicyAt(files,segment.mergedSha,(a,b)=>git("merge-base","--all",a,b));
    const checks=await readRegularV28PRChecks({pr,branchPrs,github,requireCanonical,requirePolicy});
    must((requireCanonical||checks.canonical.inventory.total_count===0)&&verifyV2PRGates({pr,checks,requirePolicy,branchPrs,requireCanonical}),"historical maintenance PR gates failed");
    // Every AP26 historical segment had a clean independent bot review; no
    // review exemption, synthetic owner acceptance or external fallback.
    must(!hasExternalReviewIntent(issueComments)&&verifyV2SourceChainReview({pr,reviews,comments,issueComments,previousSha:segment.previousSha,mergedSha:segment.mergedSha}),"maintenance independent review missing #"+pr.number);
    const mainCiRun=await verifyGreenMainCI({repo:env("GITHUB_REPOSITORY"),sha:segment.mergedSha,token:env("GH_TOKEN")});
    if(requireCanonical){
      const run=checks.canonical.inventory.workflow_runs[0],job=checks.canonical.jobs.jobs.find(j=>j.name==="Canonical Stage/Production Wrangler bundles (NO PROVIDER)");
      must(job,"maintenance canonical job missing");
      verifyV28UpdateBuildEvidence({head:pr.head.sha,run,job,log:await fetchK2RestoreJobLog({repo:env("GITHUB_REPOSITORY"),jobId:job.id,token:env("GH_TOKEN"),maxBytes:32*1024*1024})});
    }
    segments.push({...expected,reviewDigest:ap26ReviewInventoryDigest(reviews,comments,issueComments),mainCiRun,
      prRunIds:Object.values(checks).flatMap(x=>x.inventory.workflow_runs.map(r=>r.id))});
    console.log("AP26 independently verified maintenance segment #"+pr.number);
  }
  must((await github("/git/ref/heads/main")).object?.sha===baseSha,"maintenance Main drift during proof");
  const proof=makeAP26CheckpointProof({candidateSha,treeSha:git("rev-parse",candidateSha+"^{tree}"),runId:Number(env("GITHUB_RUN_ID")),segments});
  console.log(AP26_CHECKPOINT_MARKER+JSON.stringify(proof));
  return proof;
}
// Checkpoint publication is source-only; current review inventories are
// re-read at every source fence so later findings/edits cannot be hidden.
async function revalidateAP26MaintenanceReviews(proof){
  for(const segment of proof.segments){
    const [reviews,comments,issueComments]=await Promise.all([
      github("/pulls/"+segment.pr+"/reviews?per_page=100"),github("/pulls/"+segment.pr+"/comments?per_page=100"),github("/issues/"+segment.pr+"/comments?per_page=100")]);
    must(ap26ReviewInventoryDigest(reviews,comments,issueComments)===segment.reviewDigest,"AP26 historical review inventory changed #"+segment.pr);
  }
}
async function automaticV2Plan(sha=env("GITHUB_SHA"),originalUploadVerified=false,{sourceReplay=false}={}){
  // No handwritten follow-up manifest: derive the source and release baseline
  // only from the latest GitHub bot-signed successful live deployment.
  must(SHA.test(sha),"V2 main SHA missing");
  if(sourceReplay)must(!originalUploadVerified&&env("GITHUB_EVENT_NAME")==="pull_request"&&env("GITHUB_REPOSITORY")==="martinirrgeher-cloud/appbasis","read-only source replay context required");
  if(originalUploadVerified)must(recoveryRequested()&&sha===AP18_UPLOAD.sourceSha,"historical GO proof only in recovery");
  const history=await github("/deployments?environment="+
    encodeURIComponent(PERMANENT_EVIDENCE)+"&per_page=1&page=1");
  must(Array.isArray(history)&&history.length===1,
    "V2 previous signed Production receipt not found");
  const receipt=history[0];
  const payload=typeof receipt.payload==="string"
    ?JSON.parse(receipt.payload):receipt.payload;
  const isGeneric=payload?.kind==="ulc-generic-release-live-v1";
  const priorVersion=isGeneric?payload.activeWorkerVersion:payload?.productionVersion;
  must(receipt.creator?.login==="github-actions[bot]"&&
    receipt.environment===PERMANENT_EVIDENCE&&
    SHA.test(receipt.sha||"")&&UUID.test(priorVersion||"")&&
    Number.isSafeInteger(receipt.id)&&receipt.id>0&&
    Number.isSafeInteger(payload?.runId)&&payload.runId>0,
    "V2 last Production receipt lacks signed identity");
  const liveBaseline={sourceSha:receipt.sha,
    productionVersion:priorVersion,
    deploymentReceiptId:receipt.id,runId:payload.runId,...(isGeneric?{genericReceiptSha256:payload.receiptSha256}:{}),
    environment:PERMANENT_EVIDENCE};
  const [statuses,run,jobs,associated]=await Promise.all([
    github("/deployments/"+receipt.id+"/statuses?per_page=100"),
    github("/actions/runs/"+payload.runId),
    github("/actions/runs/"+payload.runId+"/jobs?per_page=100&page=1"),
    github("/commits/"+sha+"/pulls?per_page=100"),
  ]);
  let generic;
  if(isGeneric){
    must(n46()&&!sourceReplay&&!originalUploadVerified,"generic receipt requires protected N4 release mode");
    generic=await readN46HistoricalReceipt({sourceSha:liveBaseline.sourceSha,activeWorkerVersion:liveBaseline.productionVersion,deploymentId:receipt.id,runId:payload.runId,receiptSha256:payload.receiptSha256});
    must(generic.proof.receiptSha256===payload.receiptSha256&&git("rev-parse",liveBaseline.sourceSha+"^{tree}")===generic.receipt.treeSha,"generic signed source tree differs");
    must(generic.sourceRuntime.v27Phase==="post"&&SHA.test(generic.sourceRuntime.v27WorkerSourceSha),"generic follow-up requires established V27/V28 runtime");
  }else assertPreviousProductionReceipt({plan:{baseline:liveBaseline},receipt,statuses,run,jobs});
  // A receipt-only policy commit is NOT deployed code. Prove its entire
  // exact reviewed tooling-only tree separately before treating it as the
  // source-admission anchor. Retain the actual live SHA for all provider
  // and cumulative-diff fences; never rewrite the signed live baseline.
  if(isGeneric||payload.v28WorkerFirstSourceSha!==undefined){
    let anchor,previousSha=liveBaseline.sourceSha;
    const v27Source=generic?generic.sourceRuntime.v27WorkerSourceSha:payload.v27WorkerSourceSha;
    if(!generic||generic.sourceRuntime.v28Anchor){
    const a=V28_ACTIVATION,b=V28_MIGRATION_BASE;
    const [activation,activationStatuses,activationRun,activationJobs,original,originalStatuses,originalRun,originalJobs]=await Promise.all([
      github("/deployments/"+a.receiptId),github("/deployments/"+a.receiptId+"/statuses?per_page=100"),
      github("/actions/runs/"+a.runId),github("/actions/runs/"+a.runId+"/jobs?per_page=100"),
      github("/deployments/"+b.receiptId),github("/deployments/"+b.receiptId+"/statuses?per_page=100"),
      github("/actions/runs/"+b.runId),github("/actions/runs/"+b.runId+"/jobs?per_page=100")]);
    assertPreviousProductionReceipt({plan:{baseline:{sourceSha:b.sourceSha,productionVersion:b.productionVersion,
      deploymentReceiptId:b.receiptId,runId:b.runId,environment:PERMANENT_EVIDENCE}},receipt:original,
      statuses:originalStatuses,run:originalRun,jobs:originalJobs});
    const originalPayload=typeof original.payload==="string"?JSON.parse(original.payload):original.payload;
    must(SHA.test(originalPayload?.v27WorkerSourceSha||"")&&v27Source===originalPayload.v27WorkerSourceSha,
      "V28 signed V27 predecessor identity drift");
    anchor=verifyV28ActivationAnchor({workerReceipt:original,workerPayload:originalPayload,receipt:activation,
      statuses:activationStatuses,run:activationRun,jobs:activationJobs});
    if(generic)must(JSON.stringify(anchor)===JSON.stringify(generic.sourceRuntime.v28Anchor),"generic V28 activation lineage drift");
    else previousSha=regularV28SourceAnchor({activation:anchor,live:liveBaseline,payload});
    must(git("merge-base","--all",anchor.sourceAnchor,previousSha)===anchor.sourceAnchor,"V28 signed source anchor drift");
    }
    if(!sourceReplay)must(!originalUploadVerified&&!recoveryRequested()&&env("GITHUB_ACTOR")==="martinirrgeher-cloud"&&
      sourceOperatorGo()==="ULC-PRODUCTION-ONLY-APPROVED:"+sha,"V28 requires owner SHA-specific Production GO");
    const cumulativeFiles=readChangedPaths(previousSha+".."+sha);
    must(cumulativeFiles.some(x=>isGeneric||n46()?/^(?:apps\/ulc-linz\/(?:worker|src|public)\/|packages\/|modules\/)/.test(x.path):x.path.startsWith("apps/ulc-linz/worker/"))&&restoreSchemaChanges(cumulativeFiles).length===0,
      "V28 update requires actual Worker change without schema/restore changes");
    const bridging=previousSha===AP26_BASE&&Boolean(n46());
    const allChain=regularV28SquashChain({baseSha:previousSha,headSha:sha,git,maintenanceBridge:bridging});
    const {pending:chain}=bridging?splitAP26PendingChain(previousSha,allChain):{pending:allChain};
    if(bridging&&process.argv[2]==="preflight")await readV28RestBudget({token:env("GH_TOKEN"),historicalSegments:chain.length,phase:"admission",mode:"regular-update-ap26-checkpoint"});
    let maintenanceCheckpoint;
    const statusHistory=await readAp20StatusHistory({github});
    must(Array.isArray(statusHistory),"V28 complete AP20 status history required");
    const segments=[];
    for(const segment of chain){
      const {previousSha:parent,mergedSha}=segment;
      const linked=mergedSha===sha?associated:await github("/commits/"+mergedSha+"/pulls?per_page=100");
      must(Array.isArray(linked)&&linked.length<100,"V28 merged PR inventory unavailable");
      const matches=linked.filter(x=>x.merge_commit_sha===mergedSha&&x.merged_at!==null);
      must(matches.length===1,"V28 requires one exact merged PR per squash");
      const pr=await github("/pulls/"+matches[0].number);
      must(pr.merged===true&&pr.merge_commit_sha===mergedSha&&pr.base?.ref==="main"&&
        pr.user?.login==="martinirrgeher-cloud"&&pr.head?.repo?.full_name===env("GITHUB_REPOSITORY")&&
        pr.head.repo.owner?.login==="martinirrgeher-cloud","V28 PR identity drift");
      const files=readChangedPaths(parent+".."+mergedSha);
      const checkpoint=bridging&&parent===AP26_HEAD;
      if(checkpoint)must(isAP26CheckpointDelta(parent,files),"AP26 checkpoint exact source-only scope missing");
      must(verifyAdditiveSourceTree({prNumber:pr.number,reviewHead:pr.head.sha,mergedSha,previousSha:parent,files})&&
        restoreSchemaChanges(files).length===0&&
        files.every(x=>!/(?:migration|schema-contract|privacy-overlay|acl-contract|appbasis\.database|protected-lifecycle|retention-binding)/i.test(x.path)),
        "V28 regular update must be reviewed Worker-only source; no schema/ACL/restore contract change");
      const [reviews,comments,issueComments,branchPrs]=await Promise.all([
        github("/pulls/"+pr.number+"/reviews?per_page=100"),github("/pulls/"+pr.number+"/comments?per_page=100"),
        github("/issues/"+pr.number+"/comments?per_page=100"),github("/pulls?state=all&head="+encodeURIComponent("martinirrgeher-cloud:"+pr.head.ref)+"&per_page=100&page=1")]);
      must([reviews,comments,issueComments,branchPrs].every(x=>Array.isArray(x)&&x.length<100),"V28 review evidence incomplete");
      const requirePolicy=requiresSourcePolicyAt(files,mergedSha,(a,b)=>git("merge-base","--all",a,b));
      const checks=await readRegularV28PRChecks({pr,branchPrs,github,requirePolicy});
      const verifiedPRGates=verifyV2PRGates({pr,checks,requirePolicy,branchPrs,requireCanonical:true});
      must(verifiedPRGates&&await verifyGreenMainCI({repo:env("GITHUB_REPOSITORY"),sha:mergedSha,token:env("GH_TOKEN")}),"V28 segment PR or Main CI missing");
      if(checkpoint)must(!hasExternalReviewIntent(issueComments),"AP26 checkpoint requires independent bot review");
      const externalReview=await readExternalReviewEvidence({pr,previousSha:parent,mergedSha,files,issueComments,verifiedPRGates,statusHistory});
      const unifiedRightsUpdate=!checkpoint&&requiresV28FunctionalAcceptance(files);
      const ap20Review=!hasExternalReviewIntent(issueComments)&&!unifiedRightsUpdate&&!checkpoint&&await resolveAp20ReviewEvidence({eligible:true,pr,previousSha:parent,mergedSha,
        targetSha:mergedSha,files,verifiedPRGates,reviews,comments,issueComments,statusHistory});
      must(ap20Review||verifyV2SourceChainReview({pr,reviews,comments,issueComments,externalReview,previousSha:parent,mergedSha}),"V28 exact segment review evidence missing: PR #"+pr.number);
      if(unifiedRightsUpdate)verifyV28FunctionalAcceptance({comments:issueComments,head:pr.head.sha,pr});
      const pgRun=checks.ci.inventory.workflow_runs[0],pgJobs=checks.ci.jobs.jobs.filter(j=>j.name==="Identity PostgreSQL E2E");
      must(pgJobs.length===1,"V28 isolated PostgreSQL job missing");
      let functional;
      if(checkpoint){
        must(!hasExternalReviewIntent(issueComments),"AP26 checkpoint requires independent bot review");
        const quality=checks.ci.jobs.jobs.find(j=>j.name==="Quality gate");
        must(quality,"checkpoint quality job missing");
        const proof=readAP26CheckpointProof({head:pr.head.sha,tree:git("rev-parse",pr.head.sha+"^{tree}"),run:pgRun,job:quality,
          log:await fetchK2RestoreJobLog({repo:env("GITHUB_REPOSITORY"),jobId:quality.id,token:env("GH_TOKEN"),maxBytes:32*1024*1024})});
        await revalidateAP26MaintenanceReviews(proof);
        maintenanceCheckpoint=Object.freeze({sourceSha:mergedSha,reviewHeadSha:pr.head.sha,proofSha256:proof.proofSha256,runId:pgRun.id});
        functional=Object.freeze({technicalMaintenance:true,allowsRelease:false});
      }else{
        const pgLog=await fetchK2RestoreJobLog({repo:env("GITHUB_REPOSITORY"),jobId:pgJobs[0].id,token:env("GH_TOKEN"),maxBytes:32*1024*1024});
        functional=verifyV28UnifiedRightsEvidence({head:pr.head.sha,run:pgRun,job:pgJobs[0],log:pgLog});
      }
      const canonicalRun=checks.canonical.inventory.workflow_runs[0],job=checks.canonical.jobs.jobs.find(j=>j.name==="Canonical Stage/Production Wrangler bundles (NO PROVIDER)");
      must(job,"V28 canonical build job missing");
      const log=await fetchK2RestoreJobLog({repo:env("GITHUB_REPOSITORY"),jobId:job.id,token:env("GH_TOKEN"),maxBytes:32*1024*1024});
      const compiled=verifyV28UpdateBuildEvidence({head:pr.head.sha,run:canonicalRun,job,log});
      segments.push(Object.freeze({sourceSha:mergedSha,pullRequest:pr.number,reviewHeadSha:pr.head.sha,compiled,functional}));
      console.log("V28 verified source segment #"+pr.number+" "+mergedSha);
    }
    await assertAp20StatusHistoryUnchanged({github,statusHistory});
    const final=segments.at(-1);
    if(bridging)must(maintenanceCheckpoint&&chain.length>=2&&segments.at(-1).functional?.technicalMaintenance!==true,"AP26 checkpoint is not an app release");
    if(anchor)verifyV28MigrationSource();
    return Object.freeze({version:2,releaseId:"ulc-v2-"+sha.slice(0,16),baseline:Object.freeze(liveBaseline),
      reviewed:Object.freeze({sourceSha:final.sourceSha,pullRequest:final.pullRequest,reviewHeadSha:final.reviewHeadSha}),
      risk:classifyReleaseChanges(cumulativeFiles,{baseSha:previousSha,headSha:sha}).risk,
      ...(anchor?{sourceMode:"reviewed-v28-update"}:{sourceMode:"reviewed-n4-generic"}),sourceDiffPaths:Object.freeze(readChangedPaths(liveBaseline.sourceSha+".."+sha).map(x=>x.path).sort()),
      v27Phase:"post",v27WorkerSourceSha:v27Source,...(generic?{n46GenericCompiled:final.compiled}:{}),
      ...(anchor?{v28Update:Object.freeze({anchor,previousSha,segments:Object.freeze(segments),...(maintenanceCheckpoint?{maintenanceCheckpoint}:{}),compiled:final.compiled,functional:final.functional,liveCompiled:generic?{status:"verified-isolated",reviewHead:generic.receipt.sourceSha,candidateJsFileSha256:generic.candidateJsFileSha256}:signedV28LiveCompiled(payload)})}:{})});
  }
  must(!sourceReplay,"source replay is not a regular V28 release");
  must(git("merge-base","--all",V28_ACTIVATION.policySha,liveBaseline.sourceSha)!==V28_ACTIVATION.policySha,
    "missing signed V28 lineage after schema activation");
  const ap18Recovered=payload.kind===AP18_RECOVERY_KIND;
  const reconciled=payload.kind===RECONCILE_KIND||ap18Recovered;
  const policySha=ap18Recovered?payload.recoveryPolicySha:reconciled?payload.reconciliationSourceSha:null;
  if(reconciled){
    if(ap18Recovered)await verifyAp18RecoveryPolicy(policySha);
    else await verifyReconciliationPolicy(policySha);
    must(git("merge-base","--all",policySha,sha)===policySha,"reviewed receipt-only policy is not an ancestor of target");
  }
  const baseline=reconciled?{...liveBaseline,sourceSha:policySha}:liveBaseline;
  const compare=await github("/compare/"+baseline.sourceSha+"..."+sha);
  must(Array.isArray(associated)&&associated.length<100,
    "V2 merged PR inventory unavailable or truncated");
  const matches=associated.filter(x=>x.merge_commit_sha===sha&&
    x.merged_at!==null);
  must(matches.length===1,"V2 HEAD is not exactly one merged source PR");
  const pr=await github("/pulls/"+matches[0].number);
  const [reviews,comments,issueComments]=await Promise.all([
    github("/pulls/"+pr.number+"/reviews?per_page=100"),
    github("/pulls/"+pr.number+"/comments?per_page=100"),
    github("/issues/"+pr.number+"/comments?per_page=100"),
  ]);
  must(Array.isArray(reviews)&&reviews.length<100&&
    Array.isArray(comments)&&comments.length<100&&
    Array.isArray(issueComments)&&issueComments.length<100,
    "V2 independent review evidence incomplete");
  const changes=readChangedPaths(baseline.sourceSha+".."+sha);
  // B35: historic B14–B25 source-bridge / pre-provider recovery admission is retired.
  // The latest independently verified signed live receipt anchors source ancestry.
  // Mandatory PR checks MUST pass on the final reviewed PR HEAD. A clean
  // main push CI does not prove a failing PR was ever safe to merge.
  // GitHub filters the policy workflow by PR, independently of cumulative risk.
  const v3Candidate=isV3PolicyBaseline(baseline)&&compare.status==="ahead"&&
    compare.total_commits>=2&&compare.total_commits<=7;
  const v3CoordinatedCandidate=v3Candidate&&pr.number===997&&compare.total_commits===4;
  const ap57Candidate=isAp57CoordinatedCandidate({baseline,mainSha:sha,compare,finalPr:pr});
  const v24BootstrapCandidate=isV24BootstrapCandidate({baseline,mainSha:sha,compare,finalPr:pr});
  const additiveBootstrapCandidate=v24BootstrapCandidate||isV23BootstrapCandidate({baseline,mainSha:sha,compare,finalPr:pr});
  const declarations=changes.filter(x=>ADDITIVE_DECLARATION.test(x.path));
  let additiveEvidence;
  if(declarations.length){
    must(declarations.length===1&&declarations[0].status==="A"&&compare.status==="ahead"&&
      compare.total_commits===1&&compare.commits?.[0]?.sha===sha,"one new additive declaration and one squash required");
    const declarationPath=declarations[0].path;
    const declaration=JSON.parse(exactGitText(sha,declarationPath));
    must(ADDITIVE_MIGRATION_PATH.test(declaration?.migrationPath||""),"invalid migration path");
    additiveEvidence={declarationPath,declaration,
      baseManifest:JSON.parse(exactGitText(baseline.sourceSha,"apps/ulc-linz/appbasis.database.json")),
      targetManifest:JSON.parse(exactGitText(sha,"apps/ulc-linz/appbasis.database.json")),
      migrationText:exactGitText(sha,declaration.migrationPath),
      schemaSources:Object.fromEntries(APPEND_ONLY_SCHEMA_FILES.filter(path=>changes.some(x=>x.path===path))
        .map(path=>[path,{before:exactGitText(baseline.sourceSha,path),after:exactGitText(sha,path)}])),
      verifiedSourceTree:verifyAdditiveSourceTree({prNumber:pr.number,reviewHead:pr.head.sha,
        mergedSha:sha,previousSha:baseline.sourceSha,files:changes})};
  }
  // Actual reviewed-vs-squashed source trees are checked after retrieving
  // each retained PR ref; branch deletion cannot silently skip this fence.
  const ap12Candidate=reconciled&&isAp12Recovery({baseline,compare,mainSha:sha});
  // Do not reclassify any historical pre-AP10 migration/recovery chain.
  const opsBaseline=(reconciled&&baseline.sourceSha==="6b778225fac98965d0186da29846462e1bf488b2")||
    git("merge-base","--all","e3337f0d4f66d018f062224532d91df04d998934",baseline.sourceSha)==="e3337f0d4f66d018f062224532d91df04d998934";
  const ap13Recovery=pr.head?.ref===AP13_RECOVERY_BRANCH;
  if(ap13Recovery)must(!reconciled&&compare.total_commits===2&&
    compare.commits?.[0]?.sha===AP13_SQUASH&&compare.commits[1]?.sha===sha&&
    pr.number===matches[0].number&&pr.head.sha===matches[0].head?.sha,"AP13 recovery requires the exact source PR and first squash");
  const v27Candidate=pr.number===V27_PR||pr.head.ref===V27_BRANCH;
  if(v27Candidate)must(ap18Recovered&&policySha===V27_BASE.sourceSha&&
    Object.entries(V27_BASE).every(([k,v])=>baseline[k]===v)&&
    liveBaseline.sourceSha===AP18_UPLOAD.sourceSha&&pr.number===V27_PR&&pr.head.ref===V27_BRANCH&&
    compare.status==="ahead"&&compare.total_commits===1&&compare.commits?.[0]?.sha===sha&&
    !payload.v27WorkerSourceSha,"V27 exact signed AP18 predecessor and one squash required");
  // A signed Worker-first receipt is the only transition to the V27 schema.
  let v27Marker=payload.v27WorkerSourceSha;
  if(v27Marker!==undefined){
    const original=await github("/pulls/"+V27_PR);
    must(SHA.test(v27Marker)&&original.merged===true&&original.merge_commit_sha===v27Marker&&
      original.head?.ref===V27_BRANCH&&original.base?.ref==="main"&&
      git("merge-base","--all",v27Marker,liveBaseline.sourceSha)===v27Marker&&
      ["V26","V27"].includes(payload.v27SchemaAtRelease),"signed V27 lineage drift");
  }else if(!v27Candidate&&git("merge-base","--all",V27_BASE.sourceSha,liveBaseline.sourceSha)===V27_BASE.sourceSha){
    // No unsigned schema transition after the recovery anchor.
    const original=await github("/pulls/"+V27_PR);
    must(!original.merged||!SHA.test(original.merge_commit_sha||"")||
      git("merge-base","--all",original.merge_commit_sha,liveBaseline.sourceSha)!==original.merge_commit_sha,
      "missing signed V27 lineage");
  }
  const ap18Candidate=pr.number===1036||pr.head.ref===AP18_BRANCH;
  if(ap18Candidate)must(!reconciled&&pr.number===1036&&pr.head.ref===AP18_BRANCH&&
    Object.entries(AP18_BASE).every(([k,v])=>baseline[k]===v)&&compare.status==="ahead"&&
    compare.total_commits===5&&compare.commits?.length===5&&
    AP18_HISTORY.every((x,i)=>compare.commits[i]?.sha===x.sha)&&compare.commits[4]?.sha===sha,
    "AP18 exact signed predecessor and final combined PR required");
  // The marker above is validated against the original V27 merged source
  // and the signed live receipt. Never use an operator-supplied flag or
  // reconciliation-only policy as the post-V27 anchor.
  const postV27Maintenance=Boolean(v27Marker)&&!reconciled;
  const opsCandidate=opsBaseline&&!ap18Candidate&&!ap13Recovery&&!v3Candidate&&!ap57Candidate&&!additiveBootstrapCandidate&&
    declarations.length===0&&compare.status==="ahead"&&Number.isSafeInteger(compare.total_commits)&&
    compare.total_commits>=2&&compare.total_commits<=(postV27Maintenance?REVIEWED_CHAIN_LIMIT:7)&&Array.isArray(compare.commits)&&
    compare.commits.length===compare.total_commits&&compare.commits.at(-1)?.sha===sha&&
    (postV27Maintenance?compare.commits:compare.commits.slice(0,-1)).some((commit,i)=>{
      const paths=readChangedPaths((i===0?baseline.sourceSha:compare.commits[i-1].sha)+".."+commit.sha);
      return maybeOpsMaintenance(paths)||(postV27Maintenance&&(isReviewedSourceMaintenance(paths)||
        paths.some(x=>x.path===REVIEWED_UI_PATH&&x.status==="M")));
    });
  // Each protected predecessor still requires its own source-policy run below.
  const requirePolicy=requiresSourcePolicyAt(readChangedPaths(sha+"^1.."+sha),sha,
    (a,b)=>git("merge-base","--all",a,b));
  const ap22MenuCandidate=Boolean(selectAp22MenuPin(pr));
  const v28WorkerFirstCandidate=pr.head.ref==="ap24-v28-release-controller";
  const checkConfigs={
    ci:"ci.yml",risk:"appbasis-release-v2-policy.yml",
    policy:"ulc-linz-production-only-source-policy.yml",
  };
  if(ap18Candidate||v27Candidate||ap22MenuCandidate||v28WorkerFirstCandidate)checkConfigs.canonical="ulc-linz-k03c-canonical-build.yml";
  const priorCheckConfigs=Object.fromEntries(Object.entries(checkConfigs).filter(([key])=>key!=="canonical"));
  const inventories=await Promise.all(Object.values(checkConfigs).map(
    filename=>github("/actions/workflows/"+filename+
      "/runs?event=pull_request&head_sha="+pr.head.sha+"&per_page=100&page=1")));
  const checks=Object.fromEntries(await Promise.all(
    Object.keys(checkConfigs).map(async (key,i)=>{
      const inventory=inventories[i];
      must(inventory&&Array.isArray(inventory.workflow_runs)&&
        inventory.total_count===inventory.workflow_runs.length&&
        inventory.total_count<100,
        "V2 PR workflow inventory not complete: "+key);
      const run=inventory.workflow_runs[0];
      const jobs=run
        ?await github("/actions/runs/"+run.id+"/jobs?per_page=100&page=1")
        :{jobs:[],total_count:0};
      return [key,{inventory,jobs}];
    })));
  // This independent PR inventory survives Github's post-squash clearing
  // of workflow_runs[].pull_requests. Require the exact owner/repo, branch,
  // full head SHA, base main and unique PR lifetime across each checked run.
  must(pr.head?.repo?.full_name===env("GITHUB_REPOSITORY")&&
    pr.head?.repo?.owner?.login==="martinirrgeher-cloud",
    "V2 reviewed source PR must come from the trusted repository");
  const branchPrs=await github("/pulls?state=all&head="+
    encodeURIComponent("martinirrgeher-cloud:"+pr.head.ref)+
    "&per_page=100&page=1");
  must(Array.isArray(branchPrs)&&branchPrs.length>0&&
    branchPrs.length<100,
    "V2 historical PR identity inventory empty or truncated");
  const verifiedFinalPRGates=verifyV2PRGates({pr,checks,requirePolicy,branchPrs,requireCanonical:ap18Candidate||v27Candidate||ap22MenuCandidate||v28WorkerFirstCandidate});
  if(v28WorkerFirstCandidate){
    must(!reconciled&&!originalUploadVerified&&v27Marker&&payload.kind==="ulc-permanent-production-worker-live"&&
      payload.v27SchemaAtRelease==="V27"&&declarations.length===0&&
      compare.status==="ahead"&&Number.isSafeInteger(compare.total_commits)&&compare.total_commits>=2&&compare.total_commits<=32&&
      compare.commits?.length===compare.total_commits&&compare.commits.at(-1)?.sha===sha&&
      env("GITHUB_ACTOR")==="martinirrgeher-cloud"&&sourceOperatorGo()==="ULC-PRODUCTION-ONLY-APPROVED:"+sha&&
      requirePolicy===true&&verifiedFinalPRGates===true&&classifyReleaseChanges(changes,{baseSha:liveBaseline.sourceSha,headSha:sha}).risk==="CRITICAL",
      "V28 Worker-first requires exact signed V27 predecessor, critical gates and owner SHA-specific GO");
    const previousSha=git("show","-s","--format=%P",sha);
    must(SHA.test(previousSha)&&compare.commits.at(-2)?.sha===previousSha&&
      await verifyGreenMainCI({repo:env("GITHUB_REPOSITORY"),sha,token:env("GH_TOKEN")}),"V28 final Main CI or linear squash missing");
    const finalChanges=readChangedPaths(previousSha+".."+sha);
    const externalReview=await readExternalReviewEvidence({pr,previousSha,mergedSha:sha,files:finalChanges,issueComments,verifiedPRGates:verifiedFinalPRGates});
    must(verifyOwnerConfirmedReview({pr,previousSha,mergedSha:sha,issueComments,evidence:externalReview})&&
      verifyV2SourceChainReview({pr,reviews,comments,issueComments,externalReview,previousSha,mergedSha:sha}),
      "V28 final authenticated independent review missing");
    const scope=await collectProductionReviewRecoveryScope({baseSha:liveBaseline.sourceSha,previousSha,headSha:pr.head.sha});
    must(scope.tree===git("rev-parse",sha+"^{tree}")&&scope.segments.length===compare.total_commits-1&&
      scope.segments.every((segment,i)=>segment.mergeSha===compare.commits[i]?.sha),"V28 cumulative ancestry or final tree drift");
    const review=issueComments.find(c=>c.user?.login==="martinirrgeher-cloud"&&c.body?.includes("<!-- ulc-independent-review:v1 "));
    const report=assertCumulativeReviewReport({scope,reportBody:review?.body});
    verifyV28MigrationSource();
    const ciRun=checks.ci.inventory.workflow_runs[0];
    const pgJobs=checks.ci.jobs.jobs.filter(j=>j.name==="Identity PostgreSQL E2E");
    must(pgJobs.length===1,"exact V28 compiled job missing");
    const log=await fetchK2RestoreJobLog({repo:env("GITHUB_REPOSITORY"),jobId:pgJobs[0].id,token:env("GH_TOKEN"),maxBytes:32*1024*1024});
    const compiled=verifyV28WorkerFirstCompiled({reviewHead:pr.head.sha,run:ciRun,job:pgJobs[0],log});
    return Object.freeze({version:2,releaseId:"ulc-v2-"+sha.slice(0,16),baseline:Object.freeze(liveBaseline),
      reviewed:Object.freeze({sourceSha:sha,pullRequest:pr.number,reviewHeadSha:pr.head.sha}),risk:"CRITICAL",
      sourceMode:"reviewed-v28-worker-first",sourceDiffPaths:Object.freeze(changes.map(x=>x.path).sort()),
      v27Phase:"post",v27WorkerSourceSha:v27Marker,v28WorkerFirst:Object.freeze({scopeSha256:report.scopeSha256,historicalSegments:scope.segments.length,compiled})});
  }
  // Permanent, bounded source-only maintenance prefix. This is only READ
  // operations: prove every squash parent, independently reviewed GitHub PR,
  // completed PR gates and green push/main CI BEFORE build/provider access.
  // An exact critical recovery never extends the generic maintenance bound.
  const reviewedRetirementCandidate=
    isExactRetirementPrefix({baseline,compare})&&
    compare.commits.at(-1)?.sha===sha;
  // A normal GitHub merge adds branch-local commits to compare.total_commits.
  // F11 is a strict, one-time FIRST-PARENT recovery from the latest signed
  // Production. Its exact source commits are pinned by the pure bridge.
  const firstParentShas=git("rev-list","--first-parent","--reverse",
    baseline.sourceSha+".."+sha).split("\n").filter(Boolean);
  const f11Candidate=isExactF11MainPrefix({
    baseline,firstParentShas,mainSha:sha,
  });
  const vl05Candidate=isExactVl05Chain({baseline,compare,mainSha:sha});
  const f3Candidate=isExactF3Chain({baseline,compare,mainSha:sha});
  const f31RetryCandidate=isExactF31RetryChain({baseline,compare,mainSha:sha});
  const f2Candidate=isExactF2Chain({baseline,compare,mainSha:sha});
  const failedAttemptVerified=f31RetryCandidate?verifyF31FailedAttempt({
    run:await github("/actions/runs/"+F31_FAILED_RUN),
    jobs:await github("/actions/runs/"+F31_FAILED_RUN+"/jobs?per_page=100&page=1"),
  }):false;
  const ap14Candidate=pr.head.ref===AP14_BRANCH;
  if(ap14Candidate)must(!reconciled&&requirePolicy&&baseline.sourceSha===AP14_BASE.sourceSha&&compare.status==="ahead"&&compare.total_commits===2&&compare.commits?.[0]?.sha===AP14_MAIN&&compare.commits?.[1]?.sha===sha&&branchPrs.length===1&&branchPrs[0].number===pr.number&&branchPrs[0].head?.sha===pr.head.sha,"AP14 requires unique policy PR after exact source squash");
  const ap15Candidate=pr.head.ref===AP15_BRANCH;
  if(ap15Candidate)must(!reconciled&&requirePolicy&&Object.entries(AP15_BASE).every(([k,v])=>baseline[k]===v)&&compare.status==="ahead"&&compare.total_commits===3&&compare.commits?.length===3&&AP15_PREDECESSORS.every((x,i)=>compare.commits[i]?.sha===x.sha)&&compare.commits[2]?.sha===sha&&branchPrs.length===1&&branchPrs[0].number===pr.number&&branchPrs[0].head?.sha===pr.head.sha,"AP15 requires unique policy PR after exact V25 and AP15 source squashes");
  const maintenanceCandidate=ap18Candidate||ap15Candidate||ap14Candidate||ap12Candidate||f11Candidate||vl05Candidate||f3Candidate||f31RetryCandidate||f2Candidate||
    (compare.status==="ahead"&&Number.isInteger(compare.total_commits)&&
    ((compare.total_commits>=2&&compare.total_commits<=7)||opsCandidate||
      reviewedRetirementCandidate)&&
    Array.isArray(compare.commits)&&
    compare.commits.length===compare.total_commits&&
    compare.commits.at(-1)?.sha===sha);
  const fullChanges=readChangedPaths(liveBaseline.sourceSha+".."+sha);
  let maintenanceEvidence;
  if(maintenanceCandidate){
    const chain=f11Candidate
      ?[baseline.sourceSha,...firstParentShas]
      :[baseline.sourceSha,...compare.commits.map(x=>x.sha)];
    for(let i=1;i<chain.length;i++){
      const parents=git("rev-list","--parents","-n","1",chain[i])
        .trim().split(/\s+/);
      const f11MergedSource=f11Candidate&&
        chain[i]===F11_FLAWED_MAIN&&
        parents.length===3&&
        parents[2]===F11_SOURCE_PREDECESSORS.find(x=>x.pr===975).head;
      const f11MergedPolicy=f11Candidate&&
        i===chain.length-1&&parents.length===3&&
        parents[2]===pr.head.sha;
      must(parents[0]===chain[i]&&parents[1]===chain[i-1]&&
        (parents.length===2||f11MergedSource||f11MergedPolicy),
        "V2 predecessor Main ancestry or merge parents do not match review");
    }
    const segments=[];
    for(let i=0;i<chain.length-2;i++){
      const segmentSha=chain[i+1];
      const preceding=chain[i];
      const linked=await github("/commits/"+segmentSha+"/pulls?per_page=100");
      must(Array.isArray(linked)&&linked.length===1&&
        linked[0]?.merge_commit_sha===segmentSha&&
        linked[0]?.merged_at!==null,
        "V2 maintenance commit must belong to exactly one merged PR");
      const prior=await github("/pulls/"+linked[0].number);
      must(prior?.merged===true&&prior.merge_commit_sha===segmentSha&&
        prior.base?.ref==="main"&&
        prior.head?.repo?.full_name===env("GITHUB_REPOSITORY")&&
        prior.head.repo.owner?.login==="martinirrgeher-cloud",
        "V2 maintenance PR source identity differs");
      const priorChanges=readChangedPaths(preceding+".."+segmentSha);
      const [oldReviews,oldComments,oldIssueComments,oldBranchPrs,
        oldInventories]=await Promise.all([
        github("/pulls/"+prior.number+"/reviews?per_page=100"),
        github("/pulls/"+prior.number+"/comments?per_page=100"),
        github("/issues/"+prior.number+"/comments?per_page=100"),
        github("/pulls?state=all&head="+
          encodeURIComponent("martinirrgeher-cloud:"+prior.head.ref)+
          "&per_page=100&page=1"),
        Promise.all(Object.values(priorCheckConfigs).map(filename=>
          github("/actions/workflows/"+filename+
            "/runs?event=pull_request&head_sha="+prior.head.sha+
            "&per_page=100&page=1"))),
      ]);
      // Exact historic cancelled CI is reported as cancelled, not PASS.
      // Subsequent current Main CI and all PR-head gates remain mandatory.
      const cancellationPin=RETIREMENT_CANCELLED_CI[prior.number];
      const f11CancelledPin=f11Candidate
        ?F11_CANCELLED_MAIN_CI[prior.number]:undefined;
      let oldMainCi=false,verifiedCancelledCI=false;
      if(cancellationPin||f11CancelledPin){
        const pin=cancellationPin||f11CancelledPin;
        const [historicRun,historicJobs]=await Promise.all([
          github("/actions/runs/"+pin.runId),
          github("/actions/runs/"+pin.runId+
            "/jobs?per_page=100&page=1"),
        ]);
        verifiedCancelledCI=cancellationPin
          ?verifyPinnedCancelledCI({
            prNumber:prior.number,mergeSha:segmentSha,
            run:historicRun,jobs:historicJobs,
          })
          :verifyF11CancelledMainCI({
            prNumber:prior.number,mergeSha:segmentSha,
            run:historicRun,jobs:historicJobs,
          });
      }else{
        oldMainCi=Boolean(await verifyGreenMainCI({
          repo:env("GITHUB_REPOSITORY"),
          sha:segmentSha,token:env("GH_TOKEN"),
        }));
      }
      must(Array.isArray(oldBranchPrs)&&oldBranchPrs.length>0&&
        oldBranchPrs.length<100,
        "V2 maintenance historical PR branch inventory invalid");
      const oldChecks=Object.fromEntries(await Promise.all(
        Object.keys(priorCheckConfigs).map(async (key,j)=>{
          const inventory=oldInventories[j];
          must(inventory&&Array.isArray(inventory.workflow_runs)&&
            inventory.total_count===inventory.workflow_runs.length&&
            inventory.total_count<100,
            "V2 maintenance PR test inventory missing/incomplete");
          const oldRun=inventory.workflow_runs[0];
          const jobs=oldRun
            ?await github("/actions/runs/"+oldRun.id+
              "/jobs?per_page=100&page=1")
            :{jobs:[],total_count:0};
          return [key,{inventory,jobs}];
        })));
      const priorPolicy=requiresSourcePolicyAt(priorChanges,segmentSha,
        (a,b)=>git("merge-base","--all",a,b));
      // The documentation exception is available only in the generic bounded
      // app chain or the specifically pinned AP5/AP7 documentation PR;
      // never in the other exact historical/critical transition modes.
      const inertDocs=!ap18Candidate&&!ap15Candidate&&!v3Candidate&&!reviewedRetirementCandidate&&!f11Candidate&&
        !vl05Candidate&&!f3Candidate&&!f31RetryCandidate&&!f2Candidate&&
        (!ap57Candidate||prior.number===998)&&isInertDocumentationChanges(priorChanges);
      const pinnedDocs=ap12Candidate&&ap12Docs(prior,priorChanges);
      const verifiedDocumentationTree=pinnedDocs
        ?verifyAdditiveSourceTree({prNumber:prior.number,reviewHead:prior.head.sha,
          mergedSha:segmentSha,previousSha:preceding,files:priorChanges})
        :inertDocs&&verifyInertDocumentationTree({
        prNumber:prior.number,reviewHead:prior.head.sha,mergedSha:segmentSha,
        previousSha:preceding,files:priorChanges,
      });
      const verifiedDocumentationReview=inertDocs&&verifyInertDocumentationReview({
        pr:prior,reviews:oldReviews,comments:oldComments,issueComments:oldIssueComments,
      })&&(verifyV2SourceChainReview({pr:prior,reviews:oldReviews,comments:oldComments,issueComments:oldIssueComments})||
        await historicalAp20Clear({pr:prior,previousSha:preceding,issueComments:oldIssueComments}));
      const verifiedPRGates=verifyV2PRGates({
        pr:prior,checks:oldChecks,requirePolicy:priorPolicy,
        branchPrs:oldBranchPrs,
        ...(inertDocs||pinnedDocs?{documentationChanges:priorChanges,verifiedDocumentationTree}:{}),
      });
      // PR #955 has one historic P1. Do NOT pass it as clean review:
      // permit only this immutable, independently remediated finding,
      // and the pure bridge separately requires reviewed #960 later.
      const knownP1=prior.number===RETIREMENT_P1_RECOVERY.findingPr&&
        prior.head.sha===RETIREMENT_P1_RECOVERY.findingHead&&
        Array.isArray(oldReviews)&&
        !oldReviews.some(x=>x.state==="CHANGES_REQUESTED")&&
        oldComments.length===2&&
        oldComments.filter(x=>
          x.user?.login==="chatgpt-codex-connector[bot]"&&
          x.original_commit_id===RETIREMENT_P1_RECOVERY.findingHead&&
          x.body?.includes("Retain a successful canonical admission-boundary check")
        ).length===1&&
        oldComments.filter(x=>
          x.user?.login==="martinirrgeher-cloud"&&
          x.original_commit_id===RETIREMENT_P1_RECOVERY.findingHead&&
          x.body?.includes("PR #960")
        ).length===1&&
        oldIssueComments.some(x=>
          x.user?.login==="chatgpt-codex-connector[bot]"&&
          x.body?.includes('"commit_sha":"'+RETIREMENT_P1_RECOVERY.findingHead+'"')&&
          x.body?.includes('"has_any_findings":true')&&
          x.body?.includes('"has_unresolved_findings":true'));
      // Preserve the actual #975 P1; the bridge demands the separately
      // reviewed, exact source-only remediation #979 as the next Main merge.
      const knownF11Finding=f11Candidate&&prior.number===975
        ?verifyF11KnownP1Finding({
          pr:prior,reviews:oldReviews,comments:oldComments,
          issueComments:oldIssueComments,
        }):false;
      const verifiedVl05F1=vl05Candidate&&prior.number===980
        ?verifyVl05F1Review({pr:prior,reviews:oldReviews,comments:oldComments,
          issueComments:oldIssueComments,
          ...readVl05F1Compare(await github("/compare/"+
            VL05_F1_REVIEWED_HEAD+"..."+prior.head.sha))})
        :false;
      const verifiedVl05Findings=vl05Candidate&&prior.number===982
        ?verifyVl05KnownFindings({pr:prior,reviews:oldReviews,comments:oldComments,
          issueComments:oldIssueComments}):false;
      const verifiedF3Finding=f3Candidate&&prior.number===986
        ?verifyF3KnownFinding({pr:prior,reviews:oldReviews,comments:oldComments,issueComments:oldIssueComments}):false;
      const verifiedRetiredHistory=ap18Candidate&&isAp18RetiredHistory({
        pr:prior,previousSha:preceding,changes:priorChanges,
        reviews:oldReviews,comments:oldComments,issueComments:oldIssueComments,
      });
      const verifiedMergedReview=false;
      const verifiedReview=await selectAutomaticIndependentPredecessorReview({
        maintenanceCandidate,postV27Maintenance,reconciled,opsCandidate,
        ap18Candidate,ap15Candidate,ap14Candidate,ap13Recovery,ap12Candidate,v27Candidate,
        v3Candidate,v3CoordinatedCandidate,reviewedRetirementCandidate,f11Candidate,vl05Candidate,
        f3Candidate,f31RetryCandidate,f2Candidate,ap57Candidate,v24BootstrapCandidate,additiveBootstrapCandidate,
        verifiedRetiredHistory,inertDocs,knownP1,knownF11Finding,verifiedVl05F1,verifiedVl05Findings,verifiedF3Finding,
        declarations,oldMainCi,pr:prior,previousSha:preceding,mergedSha:segmentSha,
        files:priorChanges,verifiedPRGates,reviews:oldReviews,comments:oldComments,issueComments:oldIssueComments});
      const ap20ReviewEvidence=await selectAutomaticPredecessorReview({
        verifiedReview,postV27Maintenance,reconciled,ap18Candidate,ap15Candidate,ap14Candidate,ap13Recovery,ap12Candidate,v27Candidate,
        v3Candidate,v3CoordinatedCandidate,reviewedRetirementCandidate,f11Candidate,vl05Candidate,f3Candidate,f31RetryCandidate,
        f2Candidate,ap57Candidate,v24BootstrapCandidate,additiveBootstrapCandidate,declarations,oldMainCi,
        pr:prior,previousSha:preceding,mergedSha:segmentSha,
        targetSha:sha,files:priorChanges,verifiedPRGates,reviews:oldReviews,
        comments:oldComments,issueComments:oldIssueComments});
      const ap20Review=ap20ReviewEvidence?{reviewEvidence:ap20ReviewEvidence,
        reviews:oldReviews,comments:oldComments,issueComments:oldIssueComments}:undefined;
      const quotaOnly=pinnedDocs&&isAp12QuotaOnly({pr:prior,changes:priorChanges,
        reviews:oldReviews,comments:oldComments,issueComments:oldIssueComments});
      must(verifiedPRGates===true&&
        (verifiedReview===true||verifiedRetiredHistory===true||verifiedMergedReview===true||ap20Review!==undefined||quotaOnly||
          (verifiedDocumentationTree===true&&verifiedDocumentationReview===true)||
          knownP1===true||knownF11Finding===true||
          verifiedVl05F1===true||verifiedVl05Findings===true||verifiedF3Finding===true)&&
        (oldMainCi===true||verifiedCancelledCI===true),
        "V2 predecessor #"+String(prior.number)+
          " lacks exact-head/merged-Main independent review, PR gates or valid Main-CI");
      const verifiedSourceTree=ap20Review?true:ap18Candidate
        ?verifyAp18HistorySourceTree({prNumber:prior.number,reviewHead:prior.head.sha,
          mergedSha:segmentSha,previousSha:preceding,files:priorChanges})
        :pinnedDocs||(opsCandidate&&inertDocs)
        ?verifiedDocumentationTree
        :ap15Candidate||ap14Candidate||ap13Recovery||ap12Candidate||opsCandidate||additiveBootstrapCandidate
        ?verifyAdditiveSourceTree({prNumber:prior.number,reviewHead:prior.head.sha,
          mergedSha:segmentSha,previousSha:preceding,files:priorChanges})
        :ap57Candidate
        ?(inertDocs?verifiedDocumentationTree:verifyAp57SourceTree({prNumber:prior.number,
          reviewHead:prior.head.sha,mergedSha:segmentSha,previousSha:preceding,files:priorChanges}))
        :v3CoordinatedCandidate
          ?verifyReviewedSourceTree({prNumber:prior.number,reviewHead:prior.head.sha,
            mergedSha:segmentSha,files:priorChanges}):false;
      segments.push({pr:prior,previousSha:preceding,
        changes:priorChanges,verifiedSourceTree,
        ...(opsCandidate&&postV27Maintenance&&verifiedReview===true&&!ap20Review?{uiComposition:readUiComposition({pr:prior,previousSha:preceding,mergedSha:segmentSha,files:priorChanges,verifiedPRGates,verifiedTree:verifiedSourceTree})}:{}),
        ...(ap18Candidate?{verifiedRetiredHistory,tree:git("rev-parse",segmentSha+"^{tree}").trim()}:{}),
        ...(ap13Recovery||ap12Candidate?{quotaOnly,policyRequired:priorPolicy,tree:git("rev-parse",segmentSha+"^{tree}")}:{}),
        verifiedDocumentationTree,verifiedDocumentationReview,
        verifiedPRGates,verifiedReview,verifiedMergedReview,...(ap20Review?{ap20Review}:{}),
        verifiedKnownP1:knownP1,verifiedKnownF11Finding:knownF11Finding,
        verifiedVl05F1,verifiedVl05Findings,verifiedF3Finding,
        verifiedMainCI:oldMainCi,verifiedCancelledCI});
    }
    maintenanceEvidence={
      ...(!reviewedRetirementCandidate&&!f11Candidate&&!vl05Candidate&&
        !f3Candidate&&!f31RetryCandidate&&!f2Candidate
        ?{mode:ap18Candidate?AP18_MODE:ap15Candidate?AP15_MODE:ap14Candidate?AP14_MODE:ap13Recovery?AP13_MODE:ap12Candidate?AP12_MODE:opsCandidate?OPS_MODE:v24BootstrapCandidate?V24_BOOTSTRAP_MODE:additiveBootstrapCandidate?V23_BOOTSTRAP_MODE:ap57Candidate?AP57_MODE:v3CoordinatedCandidate?V3_COORDINATED_MODE:
          v3Candidate&&segments[0]?.pr?.number===996
          ?"reviewed-v3-policy-transition":"reviewed-bounded-app-chain"}:{}),
      ...(ap12Candidate?{liveSourceSha:liveBaseline.sourceSha,liveChanges:fullChanges,
        finalTree:git("rev-parse",sha+"^{tree}"),finalPolicyRequired:requirePolicy,verifiedFinalPRGates}:{}),
      ...(opsCandidate?{postV27:postV27Maintenance,verifiedFinalPRGates}:{}),
      ...(ap13Recovery||ap12Candidate||opsCandidate?{verifiedFinalSourceTree:verifyAdditiveSourceTree({
        prNumber:pr.number,reviewHead:pr.head.sha,mergedSha:sha,previousSha:chain.at(-2),
        files:readChangedPaths(chain.at(-2)+".."+sha)})}:{}),
      ...(additiveBootstrapCandidate?{verifiedFinalSourceTree:verifyAdditiveSourceTree({
        prNumber:pr.number,reviewHead:pr.head.sha,mergedSha:sha,previousSha:chain.at(-2),
        files:readChangedPaths(chain.at(-2)+".."+sha)})}:{}),
      ...(ap57Candidate?{verifiedFinalSourceTree:verifyAp57SourceTree({
        prNumber:pr.number,reviewHead:pr.head.sha,mergedSha:sha,previousSha:chain.at(-2),
        files:readChangedPaths(chain.at(-2)+".."+sha)})}:{}),
      ...(v3CoordinatedCandidate?{verifiedFinalSourceTree:verifyReviewedSourceTree({
        prNumber:pr.number,reviewHead:pr.head.sha,mergedSha:sha,
        files:readChangedPaths(chain.at(-2)+".."+sha)})}:{}),
      ...(reviewedRetirementCandidate
        ?{mode:"tp01-reviewed-critical-retirement"}:{}),
      ...(vl05Candidate?{mode:"vl05-reviewed-additive"}:{}),
      ...(f3Candidate?{mode:F3_MODE}:{}),
      ...(f31RetryCandidate?{mode:F31_RETRY_MODE,failedAttemptVerified}:{}),
      ...(f2Candidate?{mode:F2_MODE}:{}),
      ...(f11Candidate?{mode:"f11-reviewed-cumulative",
        firstParentShas,
        predecessorChanges:readChangedPaths(
          baseline.sourceSha+".."+F11_LAST_REVIEWED_MAIN),
      }:{}),
      segments,
      finalChanges:readChangedPaths(chain.at(-2)+".."+sha),
    };
  }
  if(ap18Candidate){
    must(requirePolicy&&branchPrs.length===1&&branchPrs[0].number===1036&&
      branchPrs[0].head?.sha===pr.head.sha,"AP18 unique final reviewed source-policy PR required");
    ap13OwnerContract(path=>exactGitText(sha,path));
    const verifiedFinalSourceTree=verifyAdditiveSourceTree({prNumber:pr.number,
      reviewHead:pr.head.sha,mergedSha:sha,previousSha:AP18_PARENT,
      files:maintenanceEvidence.finalChanges});
    must(git("merge-base","--all",AP18_CALENDAR_HEAD,pr.head.sha).trim()===AP18_CALENDAR_HEAD&&
      git("rev-parse",AP18_CALENDAR_HEAD+"^{tree}").trim()===AP18_CALENDAR_TREE&&
      git("rev-parse",sha+":apps/ulc-linz").trim()===AP18_APP_TREE&&
      ap18ExactPaths(readChangedPaths(AP18_CALENDAR_HEAD+".."+pr.head.sha),AP18_POLICY_PATHS)&&
      ap18ExactPaths(readChangedPaths(AP18_CALENDAR_HEAD+".."+sha),AP18_POLICY_PATHS),
      "AP18 already reviewed calendar source must remain unchanged");
    maintenanceEvidence={...maintenanceEvidence,verifiedFinalPRGates,finalPolicyRequired:requirePolicy,
      verifiedFinalSourceTree,verifiedCalendarTree:true,verifiedOwnerContract:true,uniqueFinalPR:true,
      reviewBase:git("merge-base","--all",AP18_PARENT,pr.head.sha).trim(),
      squashParent:git("show","-s","--format=%P",sha).trim()};
  }
  if(ap15Candidate){
    ap13OwnerContract(path=>exactGitText(sha,path));
    maintenanceEvidence={...maintenanceEvidence,verifiedFinalPRGates,finalPolicyRequired:requirePolicy,
      verifiedOwnerContract:true,reviewBase:git("merge-base","--all",AP15_MAIN,pr.head.sha).trim(),
      squashParent:git("show","-s","--format=%P",sha).trim(),
      appTree:git("rev-parse",sha+":apps/ulc-linz").trim(),
      verifiedFinalSourceTree:verifyAdditiveSourceTree({prNumber:pr.number,reviewHead:pr.head.sha,
        mergedSha:sha,previousSha:AP15_MAIN,files:maintenanceEvidence.finalChanges})};
  }
  if(ap14Candidate){
    ap13OwnerContract(path=>exactGitText(sha,path));
    maintenanceEvidence={...maintenanceEvidence,verifiedFinalPRGates,finalPolicyRequired:requirePolicy,
      verifiedOwnerContract:true,reviewBase:git("merge-base","--all",AP14_MAIN,pr.head.sha).trim(),
      squashParent:git("show","-s","--format=%P",sha).trim(),
      appTree:git("rev-parse",sha+":apps/ulc-linz").trim(),
      verifiedFinalSourceTree:verifyAdditiveSourceTree({prNumber:pr.number,reviewHead:pr.head.sha,
        mergedSha:sha,previousSha:AP14_MAIN,files:maintenanceEvidence.finalChanges})};
  }
  if(ap13Recovery){
    must(maintenanceEvidence?.mode===AP13_MODE&&branchPrs.length===1&&
      branchPrs[0].number===pr.number&&branchPrs[0].head?.sha===pr.head.sha,
      "AP13 recovery branch must identify one PR");
    ap13OwnerContract(path=>exactGitText(sha,path));
    maintenanceEvidence={...maintenanceEvidence,recoveryPr:branchPrs[0].number,
      reviewHead:branchPrs[0].head.sha,reviewParent:git("show","-s","--format=%P",pr.head.sha),
      finalPolicyRequired:requirePolicy,verifiedFinalPRGates,verifiedOwnerContract:true};
  }
  const mainCiPassed=Boolean(await verifyGreenMainCI({
    repo:env("GITHUB_REPOSITORY"),sha,token:env("GH_TOKEN"),
  }));
  let v27Evidence;
  if(v27Candidate){
    must(requirePolicy&&branchPrs.length===1&&branchPrs[0].number===V27_PR&&
      branchPrs[0].head?.sha===pr.head.sha,"V27 unique final reviewed source-policy PR required");
    const verifiedFinalSourceTree=verifyAdditiveSourceTree({prNumber:pr.number,
      reviewHead:pr.head.sha,mergedSha:sha,previousSha:V27_BASE.sourceSha,files:changes});
    must(git("merge-base","--all",V27_REVIEWED_HEAD,pr.head.sha)===V27_REVIEWED_HEAD&&
      git("rev-parse",V27_REVIEWED_HEAD+"^{tree}")===V27_REVIEWED_TREE&&
      ap18ExactPaths(readChangedPaths(V27_REVIEWED_HEAD+".."+pr.head.sha),V27_POLICY_PATHS)&&
      ap18ExactPaths(readChangedPaths(V27_REVIEWED_HEAD+".."+sha),V27_POLICY_PATHS),
      "V27 previously reviewed app tree or policy inventory drift");
    verifyV27SourceContract();
    ap13OwnerContract(path=>exactGitText(sha,path));
    v27Evidence={verifiedRecoveryReceipt:true,verifiedFinalPRGates,finalPolicyRequired:requirePolicy,
      uniqueFinalPR:true,verifiedFinalSourceTree,verifiedOriginalTree:true,verifiedContract:true,
      reviewBase:git("merge-base","--all",V27_BASE.sourceSha,pr.head.sha),
      squashParent:git("show","-s","--format=%P",sha),
      policyChanges:readChangedPaths(V27_REVIEWED_HEAD+".."+sha)};
  }
  let ap13Evidence;
  if(pr.number===1021){
    must(!reconciled&&requirePolicy,"AP13 requires direct signed baseline and source policy");
    const verifiedFinalSourceTree=verifyAdditiveSourceTree({prNumber:pr.number,reviewHead:pr.head.sha,
      mergedSha:sha,previousSha:baseline.sourceSha,files:changes});
    const start="c410cce0ffef0624c36815126c7315775c84fc78";
    must(git("merge-base","--all",start,pr.head.sha)===start&&
      readChangedPaths(start+".."+pr.head.sha).every(x=>x.path.startsWith("tooling/")||
        x.path.startsWith("apps/ulc-linz/proposals/ap13/")),"AP13 approved app source drift");
    ap13OwnerContract(path=>exactGitText(sha,path));
    ap13Evidence={verifiedFinalPRGates,verifiedFinalSourceTree,verifiedOwnerContract:true};
  }
  let ap131Evidence,ap132Evidence;
  if(pr.head.ref===AP131_BRANCH||pr.head.ref===AP132_BRANCH){
    must(!reconciled&&requirePolicy&&pr.number===matches[0].number&&pr.head.sha===matches[0].head?.sha&&
      branchPrs.length===1&&branchPrs[0].number===pr.number&&branchPrs[0].head?.sha===pr.head.sha,
      "AP13 patch requires one unambiguous source PR and direct signed baseline");
    const sourceRequest={prNumber:pr.number,reviewHead:pr.head.sha,
      mergedSha:sha,previousSha:baseline.sourceSha,files:changes};
    const ap132=pr.head.ref===AP132_BRANCH;
    const reviewBase=ap132?verifyAp132ReviewBase(sourceRequest):undefined;
    const verifiedFinalSourceTree=ap132?reviewBase===baseline.sourceSha:verifyAdditiveSourceTree(sourceRequest);
    const patchEvidence={verifiedFinalPRGates,verifiedFinalSourceTree,finalPolicyRequired:requirePolicy,
      prNumber:branchPrs[0].number,reviewHead:branchPrs[0].head.sha,
      ...(ap132?{reviewBase}:{reviewParent:git("show","-s","--format=%P",pr.head.sha)}),
      squashParent:git("show","-s","--format=%P",sha),
      appTree:git("rev-parse",sha+":apps/ulc-linz")};
    if(ap132)ap132Evidence=patchEvidence;
    else ap131Evidence=patchEvidence;
  }
  let ap17Evidence;
  if(pr.head.ref===AP17_BRANCH){
    must(!reconciled&&requirePolicy&&pr.number===matches[0].number&&pr.head.sha===matches[0].head?.sha&&
      branchPrs.length===1&&branchPrs[0].number===pr.number&&branchPrs[0].head?.sha===pr.head.sha,
      "AP17 policy requires unique reviewed source PR and direct signed baseline");
    const verifiedFinalSourceTree=verifyAdditiveSourceTree({prNumber:pr.number,reviewHead:pr.head.sha,
      mergedSha:sha,previousSha:baseline.sourceSha,files:changes});
    ap17Evidence={prNumber:pr.number,reviewHead:pr.head.sha,verifiedFinalSourceTree,
      reviewBase:git("merge-base","--all",baseline.sourceSha,pr.head.sha),
      squashParent:git("show","-s","--format=%P",sha),appTree:git("rev-parse",sha+":apps/ulc-linz"),
      verifiedFinalPRGates,finalPolicyRequired:requirePolicy};
    ap13OwnerContract(path=>exactGitText(sha,path));
  }
  const externalReview=postV27Maintenance&&!reconciled&&declarations.length===0&&
    !additiveEvidence&&!ap13Evidence&&!ap131Evidence&&!ap132Evidence&&!ap17Evidence&&!v27Evidence&&
    (!maintenanceEvidence||maintenanceEvidence.mode===OPS_MODE||maintenanceEvidence.mode==="reviewed-bounded-app-chain")&&
    !verifyV2SourceChainReview({pr,reviews,comments,issueComments})
    ?await readExternalReviewEvidence({pr,previousSha:maintenanceEvidence?compare.commits.at(-2)?.sha:baseline.sourceSha,
      mergedSha:sha,files:maintenanceEvidence?.finalChanges??changes,issueComments,verifiedPRGates:verifiedFinalPRGates}):undefined;
  const ap22MenuEvidence=ap22MenuCandidate
    ?readAp22MenuEvidence({pr,previousSha:baseline.sourceSha,mergedSha:sha,files:changes,
      branchPrs,verifiedFinalPRGates,requirePolicy}):undefined;
  if(ap22MenuCandidate)must(!reconciled&&postV27Maintenance&&!maintenanceEvidence,
    "AP22 requires direct signed post-V27 baseline and one squash");
  const {presentation,ap20Review}=await selectAutomaticReviewRoute({
    pr,baseline,sha,compare,changes,postV27Maintenance,reconciled,maintenanceEvidence,
    additiveEvidence,ap13Evidence,ap131Evidence,ap132Evidence,ap17Evidence,v27Evidence,
    declarations,mainCiPassed,verifiedFinalPRGates,reviews,comments,issueComments,externalReview});
  const finalPrevious=maintenanceEvidence?compare.commits.at(-2)?.sha:baseline.sourceSha;
  const finalUiFiles=maintenanceEvidence?.finalChanges??changes;
  const uiComposition=!ap22MenuCandidate&&postV27Maintenance&&!ap20Review&&finalUiFiles.some(x=>x.path===REVIEWED_UI_PATH&&x.status==="M")&&
    ((!maintenanceEvidence&&compare.total_commits===1)||maintenanceEvidence?.mode===OPS_MODE)&&
    verifyV2SourceChainReview({pr,reviews,comments,issueComments,externalReview,previousSha:finalPrevious,mergedSha:sha})
    ?readUiComposition({pr,previousSha:finalPrevious,mergedSha:sha,
      files:finalUiFiles,verifiedPRGates:verifiedFinalPRGates,
      verifiedTree:maintenanceEvidence?.verifiedFinalSourceTree}):undefined;
  const admission=admitV2Release({baseline,mainSha:sha,pr,compare,changes,presentation,ap20Review,externalReview,uiComposition,ap22MenuEvidence,
    reviews,comments,issueComments,mainCiPassed,maintenanceEvidence,additiveEvidence,ap13Evidence,ap131Evidence,ap132Evidence,ap17Evidence,v27Evidence,
    confirmation:env("PRODUCTION_OPERATOR_GO"),
    ...(n46()?{confirmation:sourceOperatorGo()}:{}),
    // The historical successful preflight itself proved the original exact
    // AP18 SHA-specific GO. Revalidate that admission only after the new
    // recovery policy and original protected run/artifact have been verified.
    ...(originalUploadVerified?{confirmation:"ULC-PRODUCTION-ONLY-APPROVED:"+AP18_UPLOAD.sourceSha}:{})});
  const admitted=Object.freeze({...admission,...(v27Candidate
    ?{v27WorkerSourceSha:sha,v27Phase:"pre"}
    :v27Marker?{v27WorkerSourceSha:v27Marker,v27Phase:"post"}:{})});
  if(!reconciled)return admitted;
  // Preserve all cumulative paths and critical risk; only the proven
  // tooling-only predecessor is excluded from app-source classification.
  return Object.freeze({...admitted,baseline:Object.freeze(liveBaseline),
    admissionPolicySha:policySha,sourceDiffPaths:Object.freeze(fullChanges.map(x=>x.path).sort()),
    risk:classifyReleaseChanges(fullChanges,{baseSha:liveBaseline.sourceSha,headSha:sha}).risk});

}
// CI-only replay of already merged source evidence before another squash.
// Deliberately no operator GO, provider credentials, database or release state.
export async function replayPendingV28SourceEvidence(baseSha){
  must(SHA.test(baseSha)&&env("GITHUB_EVENT_NAME")==="pull_request"&&env("GITHUB_REPOSITORY")==="martinirrgeher-cloud/appbasis","read-only source replay context required");
  const main=await github("/git/ref/heads/main");
  must(main.object?.sha===baseSha&&git("merge-base","--all",baseSha,git("rev-parse","HEAD"))===baseSha,"source replay requires exact current Main ancestor");
  const plan=await automaticV2Plan(baseSha,false,{sourceReplay:true});
  must(plan.sourceMode==="reviewed-v28-update"&&plan.reviewed.sourceSha===baseSha&&plan.v28Update?.segments.length>0,"source replay did not verify regular V28 chain");
  const proof={baseSha,segments:plan.v28Update.segments.map(x=>({pullRequest:x.pullRequest,sourceSha:x.sourceSha,reviewHeadSha:x.reviewHeadSha})),allowsRelease:false};
  console.log("V28 REAL SOURCE REPLAY PASS "+JSON.stringify(proof));
  return Object.freeze(proof);
}
async function readPlan(){
  // B33: the operator explicitly opts into V2. No historical V1 manifest
  // fallback is permitted if the environment or signed-source plan is missing.
  must(process.env.ULC_RELEASE_V2_PLAN==="1",
    "V2 source admission required; V1 manifest fallback retired");
  if(recoveryRequested()){
    const policySha=env("GITHUB_SHA");
    await verifyAp18RecoveryPolicy(policySha);
    await ap18OriginalEvidence();
    const plan=await automaticV2Plan(AP18_UPLOAD.sourceSha,true);
    must(plan.sourceMode===AP18_MODE&&plan.reviewed.sourceSha===AP18_UPLOAD.sourceSha&&
      plan.reviewed.reviewHeadSha===AP18_UPLOAD.reviewedHead&&
      Object.entries(AP18_BASE).every(([k,v])=>plan.baseline[k]===v),"original AP18 signed admission drift");
    return Object.freeze({...plan,recoveryPolicySha:policySha,
      sourceDiffPaths:Object.freeze(readChangedPaths(plan.baseline.sourceSha+".."+policySha).map(x=>x.path).sort())});
  }
  must(git("show","-s","--format=%P",env("GITHUB_SHA"))!==AP18_UPLOAD.sourceSha,"AP18 immediate recovery successor requires distinct recovery GO");
  const plan=await automaticV2Plan();
  must(plan?.version===2,"invalid signed automatic V2 source plan");
  return plan;
}
async function sourceAndMainFence(allowGenerated=false,preflightPlan){
  const sha=env("GITHUB_SHA");
  must(SHA.test(sha)&&git("rev-parse","HEAD")===sha,
    "checkout must equal approved immutable main HEAD");
  const branch=await github("/branches/main");
  must(branch?.commit?.sha===sha,"main drifted since approval");
  const plan=preflightPlan??await readPlan();
  // AutomaticV2Plan re-verifies exact reviewed PR, risk classification,
  // source ancestry, bot-signed latest live receipt and successful Main-CI.
  // This gate is repeated before each provider-write boundary.
  must((plan.recoveryPolicySha===sha&&recoveryRequested()&&plan.reviewed.sourceSha===AP18_UPLOAD.sourceSha||!plan.recoveryPolicySha&&plan.reviewed.sourceSha===sha)&&
    plan.baseline.sourceSha!==sha&&plan.sourceDiffPaths.length>0,
    "V2 exact new main and signed baseline required");
  const actual=readChangedPaths(plan.baseline.sourceSha+".."+sha)
    .map(change=>change.path).sort();
  must(JSON.stringify(actual)===JSON.stringify(plan.sourceDiffPaths),
    "V2 reviewed source drift");
  must((await github("/branches/main")).commit?.sha===sha,"main drifted during source checks");
  const dirty=git("status","--porcelain").split("\n").filter(Boolean);
  const expected="?? apps/ulc-linz/"+PROD_CONFIG;
  must(dirty.length===0||(allowGenerated&&dirty.length===1&&
    dirty[0]===expected),
    "V2 source was modified after independent review");
  return plan;
}
async function firstAttemptOnly(){
  // A fresh reviewed main is reusable; a failed/partial release is never
  // automatically repeated on the same main SHA.
  const sha=env("GITHUB_SHA");
  const runs=await github("/actions/workflows/"+PERMANENT_WORKFLOW+
    "/runs?event=workflow_dispatch&head_sha="+sha+"&per_page=100");
  if(n46())inspectN46DispatchHistory(runs,n46(),Number(env("GITHUB_RUN_ID")));
  else must(Array.isArray(runs?.workflow_runs)&&
    runs.workflow_runs.length===1&&
    runs.workflow_runs[0].id===Number(env("GITHUB_RUN_ID"))&&
    runs.workflow_runs[0].run_attempt===1,
    "duplicate or retried Production dispatch on exact main SHA");
  const receipts=await github("/deployments?environment="+
    encodeURIComponent(PERMANENT_EVIDENCE)+"&per_page=100");
  must(Array.isArray(receipts)&&
    !receipts.some(x=>x.sha===sha||(recoveryRequested()&&x.sha===AP18_UPLOAD.sourceSha)),
    "signed Production deployment for this main SHA already exists");
}
async function recentBackup({v24=false}={}){
  const data=await github("/actions/workflows/ulc-linz-k2-encrypted-backup.yml"+
    "/runs?branch=main&status=completed&per_page=20");
  must(Array.isArray(data?.workflow_runs),"K2 source backup history unavailable");
  for(const run of data.workflow_runs){
    const age=Date.now()-Date.parse(run.created_at);
    if(run?.conclusion!=="success"||!Number.isFinite(age)||
       age<0||age>48*60*60*1000||
       (v24&&!isV24BackupCandidate(run)))continue;
    const jobs=await github("/actions/runs/"+run.id+"/jobs?per_page=100&page=1");
    try{
      const proof=verifyT41PinnedBackupJobs({expectedRunId:run.id,run,jobs});
      if(proof.encryptedR2BackupVerified===true){
        console.log("BACKUP_SOURCE_EVIDENCE "+JSON.stringify(proof));
        return run.id;
      }
    }catch{ /* Not every successful job proves a real Production R2 upload. */ }
  }
  stop("no fresh K2 encrypted EU-R2 Production-origin backup in 48h");
}
async function requirePinnedBackupEvidence(id,{v24=false}={}){
  must(Number.isSafeInteger(id)&&id>0,"invalid preflight K2 backup run ID");
  const [run,jobs]=await Promise.all([
    github("/actions/runs/"+id),github("/actions/runs/"+id+"/jobs?per_page=100&page=1"),
  ]);
  must(!v24||isV24BackupCandidate(run),"V24 selected backup contract changed");
  const proof=verifyT41PinnedBackupJobs({expectedRunId:id,run,jobs});
  console.log("BACKUP_SOURCE_EVIDENCE "+JSON.stringify(proof));
  return proof;
}
async function worker(name){
  return cf("/workers/workers/"+name);
}
async function version(name){
  return trafficVersion(await cf("/workers/scripts/"+name+"/deployments"));
}
async function bindings(name,id){
  return normalizeK04LiveWorkerBindings(
    await cf("/workers/scripts/"+name+"/versions/"+id));
}
async function canary(url){
  const response=await fetch(url+"/api/health/canonical-build",{
    headers:{"Cache-Control":"no-cache"},signal:AbortSignal.timeout(30000)});
  must(response.status===200,"canonical-build canary unavailable");
  return response.json().catch(()=>null);
}
async function protectedHttp(url,{expectNew=false,requireVideoLab=false,requireRoleProfiles=false,requireAp18=false,v24OldWorkerRecovery=false,retryTransientRuntime=false}={}){
  must(!retryTransientRuntime||expectNew,"transient runtime retry is only permitted in new Worker smoke");
  must(!expectNew||!v24OldWorkerRecovery,"old Worker recovery must never apply to new Worker smoke");
  const ask=async path=>fetch(url+path,{
    headers:{"Cache-Control":"no-cache"},signal:AbortSignal.timeout(30000)});
  must((await ask("/api/health")).status===200,"live /api/health not 200");
  const routes=["/api/modules/training-plans",
    "/api/modules/training-documentation",
    "/api/modules/exercise-catalog/options",
    "/api/modules/kindertraining/calendar",
    "/api/modules/kids/session",
    ...(expectNew&&requireVideoLab?["/api/modules/videolab/statistics"]:[]),
    ...(expectNew&&requireRoleProfiles?["/api/admin/role-profiles"]:[]),
    ...(expectNew&&requireAp18?["/api/modules/attendance/registration-calendar/groups","/api/modules/attendance/registration-calendar/exception"]:[])];
  for(const path of routes){
    const response=await ask(path);
    const body=(v24OldWorkerRecovery||retryTransientRuntime)&&response.status===500&&
      response.headers.get("content-type")?.includes("application/json")
      ?await response.json().catch(()=>null):null;
    if(isRetryableRolloutRuntime({status:response.status,body,expectNew,retryTransientRuntime})){
      console.log("New Worker runtime not yet ready: "+path+" HTTP 500; reset stable count, NOT LIVE PASS");
      return false;
    }
    must(isV24OldWorkerDenied({status:response.status,body,recovery:v24OldWorkerRecovery,expectNew}),
      "unauthenticated protected API regression "+path+" HTTP "+response.status);
    if(v24OldWorkerRecovery&&response.status===500)
      console.log("AP5.1 exact OLD V23 Worker fails closed on V24: "+path+" HTTP 500; NOT LIVE PASS");
  }
  const appJs=await ask("/app.js");
  must(appJs.status===200,"Production app.js missing");
  const js=await appJs.text();
  must(js.includes("T52_INDIVIDUAL_TRAINING_SETS_V1")&&
    js.includes("P05_SESSION_LAZY_BOOT"),
    "canonical Production browser source missing accepted functionality");
  // A globally propagated Worker can serve the previously accepted HTML/JS
  // briefly after the deployment API shows 100%. Never accept it as PASS,
  // but do not cause an unnecessary permanent one-shot failure either.
  return !expectNew||(js.includes("interaction.kids-day-visible")&&
    js.includes("youthSharedStatisticsDefaultRange")&&
    !js.includes("function resetKindertrainingSelection(")&&
    (!requireRoleProfiles||js.includes("ulc-role-profiles-session-reset"))&&
    (!requireAp18||js.includes("/api/modules/attendance/registration-calendar/exception")));
}
async function dbReadOnly({ap18V26=false,ap15WorkerFirst=false,ap13=false,workerFirst=false,f3WorkerFirst=false,additiveMigration=null,v27Phase=null,v28WorkerFirst=false,v28Update=false}={}){
  must(!v28Update||!v28WorkerFirst&&ap18V26&&v27Phase==="post"&&additiveMigration===null,"V28 update requires authenticated V28 phase");
  must(!v28WorkerFirst||ap18V26&&v27Phase==="post"&&additiveMigration===null,"V28 predecessor requires authenticated V27 post phase");
  must(v27Phase===null||(["pre","post"].includes(v27Phase)&&ap18V26),"V27 requires inherited AP18 checks");
  const manifest=JSON.parse(exactGitText(env("GITHUB_SHA"),"apps/ulc-linz/appbasis.database.json"));
  const owner=manifest.owners.find(x=>x.id==="ulc-linz-lifecycle");
  const schemaVersion=v27Phase==="post"?27:26;
  const ap18OwnerModel=ap18V26?ap13OwnerContract(path=>exactGitText(env("GITHUB_SHA"),path),schemaVersion):null;
  const profilesRequired=owner?.migrations?.includes(V24_MIGRATION.migrationPath)===true;
  const app=env("ULC_LINZ_PRODUCTION_DATABASE_URL");
  must(verifyT41ExactProductionUrls({
    applicationUrl:app,
    migrationUrl:env("ULC_LINZ_PRODUCTION_MIGRATION_DATABASE_URL"),
    securityLogUrl:env("ULC_LINZ_SECURITY_LOG_INGEST_DATABASE_URL"),
  }).exactProductionOriginVerified===true,"Production Neon origin/role URLs differ");
  const db=createPostgresDatabase(app);
  try{
    return await db.client.begin(async tx=>{
      await tx.unsafe("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY");
      const rows=await tx.unsafe([
        "SELECT current_database() AS database, current_user AS role,",
        "(SELECT count(*)::int FROM pg_catalog.pg_tables WHERE schemaname='public') AS tables,",
        "to_regclass('public.ulc_linz_exercise_option') IS NOT NULL AS options,",
        "to_regclass('public.ulc_linz_registration_calendar_rule') IS NOT NULL AS rules,",
        "to_regclass('public.ulc_linz_registration_calendar_exception') IS NOT NULL AS exceptions,",
        "has_table_privilege(current_user,'public.ulc_linz_exercise_option','INSERT') AS opt_insert,",
        "has_table_privilege(current_user,'public.ulc_linz_exercise_option','DELETE') AS opt_delete,",
        "(" + ULC_VIDEOLAB_SCHEMA_PROBE_SQL + ") AS video_ready,",
        "(" + ULC_VIDEOLAB_SELECTION_PROBE_SQL + ") AS selection_ready,",
        "(" + ULC_VIDEOLAB_STATISTICS_PROBE_SQL + ") AS statistics_ready,",
        "(" + ULC_ROLE_PROFILE_SCHEMA_PROBE_SQL + ") AS role_profiles_ready,",
        "(" + ULC_ROLE_PROFILE_BACKUP_PROBE_SQL + ") AS role_profiles_backup_ready,",
        "CASE WHEN to_regclass('public.ulc_linz_video_statistic_deleted') IS NULL OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='ulc_linz_backup') THEN false ELSE has_table_privilege('ulc_linz_backup','public.ulc_linz_video_statistic_deleted','SELECT') AND NOT has_table_privilege('ulc_linz_backup','public.ulc_linz_video_statistic_deleted','INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') END AS statistics_backup_ready,",
        "to_regclass('public.ulc_linz_video_athlete_selection') IS NOT NULL AS selection_exists,",
        "CASE WHEN to_regclass('public.ulc_linz_video_athlete_selection') IS NULL OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='ulc_linz_backup') THEN false ELSE has_table_privilege('ulc_linz_backup','public.ulc_linz_video_athlete_selection','SELECT') END AS selection_backup_ready,",
        "(SELECT count(*)::int FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname IN ('ulc_linz_video_catalog','ulc_linz_video_measurement','ulc_linz_video_sync_grant','ulc_video_measurement_org_date_idx','ulc_video_measurement_org_athlete_idx','ulc_video_sync_grant_expiry_idx')) +",
        "(SELECT count(*)::int FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname IN ('ulc_linz_video_measurement_write_fence','ulc_linz_video_erase_marked_athlete')) +",
        "(SELECT count(*)::int FROM pg_catalog.pg_trigger t JOIN pg_catalog.pg_class c ON c.oid=t.tgrelid JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND NOT t.tgisinternal AND t.tgname IN ('ulc_linz_video_measurement_subject_fence','ulc_linz_video_delete_on_athlete_marker','ulc_linz_video_delete_on_training_subject_marker')) AS video_objects,",
        "CASE WHEN to_regclass('public.ulc_linz_video_catalog') IS NULL OR to_regclass('public.ulc_linz_video_measurement') IS NULL OR to_regclass('public.ulc_linz_video_sync_grant') IS NULL OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='ulc_linz_backup') THEN false ELSE",
        "has_table_privilege('ulc_linz_backup','public.ulc_linz_video_catalog','SELECT') AND has_table_privilege('ulc_linz_backup','public.ulc_linz_video_measurement','SELECT') AND has_table_privilege('ulc_linz_backup','public.ulc_linz_video_sync_grant','SELECT') END AS video_backup_ready",
      ].join(" "));
      const x=rows?.[0];
      let tableCount;
      if(ap18V26){
        must(rows.length===1&&x?.tables===ap18OwnerModel.catalog[schemaVersion].tableCount+(v28Update?1:0)&&profilesRequired&&ap13&&
          !workerFirst&&!f3WorkerFirst&&!ap15WorkerFirst&&additiveMigration===null,
          "AP18 requires exact existing V26/78-table runtime");
        // Both existing V26 predicates are needed: runtime grants plus full
        // structure (including exact CHECK/index definitions). No role changes.
        const v26=await tx.unsafe("SELECT ("+ULC_AP15_SCHEMA_PROBE_SQL+
          ") AS schema, ("+ULC_AP15_RESTORE_STRUCTURE_SQL+
          ") AS structure, (SELECT count(*)::int FROM public.appbasis_permission_capability WHERE capability_id IN ('ulc-linz:module:irrgeher:view','ulc-linz:module:irrgeher:edit'))=2 AS capabilities");
        must(v26.length===1,"AP18 V26 probe missing");
        const acl=await tx.unsafe(`SELECT c.relname, r.rolname, a.privilege_type,
          a.grantor=c.relowner AND NOT a.is_grantable AS valid
          FROM pg_class c CROSS JOIN LATERAL aclexplode(c.relacl) a
          LEFT JOIN pg_roles r ON r.oid=a.grantee
          WHERE c.relnamespace='public'::regnamespace
          AND c.relname IN ('ulc_linz_masterdata_review','ulc_linz_person_created_event')
          AND a.grantee<>c.relowner`);
        const rights=acl.map(r=>r.relname+":"+r.rolname+":"+r.privilege_type).sort();
        const expected=[
          ...["INSERT","SELECT","UPDATE"].map(p=>"ulc_linz_masterdata_review:ulc_linz_application:"+p),
          ...["DELETE","INSERT","SELECT"].map(p=>"ulc_linz_person_created_event:ulc_linz_application:"+p),
          "ulc_linz_masterdata_review:ulc_linz_backup:SELECT",
          "ulc_linz_person_created_event:ulc_linz_backup:SELECT",
          ...(v27Phase?[
            ...["SELECT","UPDATE"].map(p=>"ulc_linz_masterdata_review:"+V27_ROLES.retentionRole+":"+p),
            ...["SELECT","DELETE"].map(p=>"ulc_linz_person_created_event:"+V27_ROLES.retentionRole+":"+p),
          ]:[]),
        ].sort();
        const effective=await tx.unsafe(`SELECT count(*)::int=2 AND bool_and(
          has_table_privilege('ulc_linz_backup',c.oid,'SELECT')
          AND NOT has_table_privilege('ulc_linz_backup',c.oid,'SELECT WITH GRANT OPTION,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
          AND NOT EXISTS (SELECT FROM pg_attribute a WHERE a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped AND a.attacl IS NOT NULL)
          ) AS ready FROM pg_class c WHERE c.relnamespace='public'::regnamespace
          AND c.relname IN ('ulc_linz_masterdata_review','ulc_linz_person_created_event')`);
        const exactAcl=acl.every(r=>r.valid===true)&&JSON.stringify(rights)===JSON.stringify(expected)&&
          effective.length===1&&effective[0].ready===true;
        await verifyUlcG04ProductionCalendarReadiness(tx);
        if(v28Update)await verifyV27ReleaseDatabaseForV28Update(tx);
        else if(v28WorkerFirst)await verifyV27ReleaseDatabaseForV28WorkerFirst(tx);
        else if(v27Phase)await verifyV27ReleaseDatabase(tx,v27Phase);
        if(v27Phase==="post"){
          await verifyAp13Ready(tx,ap18OwnerModel,{ap18V26:true,v27:true,v28:v28Update});
          const v26Count=ap18OwnerModel.catalog[26].tableCount;
          tableCount=ap18ProductionDbShape({...x,tables:v26Count},{...v26[0],exactAcl,calendar:true,ownerInventory:true})===v26Count?ap18OwnerModel.catalog[27].tableCount+(v28Update?1:0):null;
        }else{
          await verifyAp13Ready(tx,ap18OwnerModel,{ap18V26:true});
          tableCount=ap18ProductionDbShape(x,{...v26[0],exactAcl,calendar:true,ownerInventory:true});
        }
      }else tableCount=permanentProductionDbShape(x,{workerFirst,f3WorkerFirst});
      must(rows.length===1&&tableCount!==null&&profilesRequired===(tableCount===76||(ap18V26&&tableCount===ap18OwnerModel.catalog[schemaVersion].tableCount+(v28Update?1:0))),
        "Production DB70/73/74/75/76 exact role/calendar/option/VideoLab/profile ACL or source schema drift");
      if(profilesRequired&&additiveMigration===null)await verifyV24ProfileReady(tx);
      if(ap13&&!ap18V26){
        must(tableCount===76&&profilesRequired&&additiveMigration===null,"AP13 requires V24 and 76 tables");
        await verifyAp13Ready(tx,ap13OwnerContract(path=>exactGitText(env("GITHUB_SHA"),path)));
      }
      if(ap15WorkerFirst){
        must(tableCount===76&&profilesRequired&&additiveMigration===null,"AP15 Worker-first requires V25 with 76 tables");
        const ap15=await tx.unsafe("SELECT (SELECT count(*)::int FROM public.appbasis_permission_capability WHERE capability_id IN ('ulc-linz:module:irrgeher:view','ulc-linz:module:irrgeher:edit'))=2 AS v25, to_regclass('public.ulc_linz_masterdata_review') IS NULL AND to_regclass('public.ulc_linz_person_created_event') IS NULL AS v26_absent");
        must(ap15.length===1&&ap15[0].v25===true&&ap15[0].v26_absent===true,"AP15 requires active V25 capabilities and no V26 tables");
      }
      const days=await tx.unsafe([
        "SELECT EXISTS (SELECT 1 FROM public.ulc_linz_registration_calendar_rule r",
        "JOIN public.appbasis_training_group g ON g.id=r.group_id",
        "AND g.organization_id=r.organization_id",
        "WHERE r.organization_id='ulc-linz'",
        "AND g.name='Kindertraining' AND g.is_active=TRUE",
        "AND r.weekdays_mask=2) AS tuesday",
      ].join(" "));
      must(days.length===1&&days[0].tuesday===true,
        "Production Kindertraining Tuesday schedule not authorized");
      const additiveMigrationVerified=additiveMigration!==null
        ?await verifyAppliedAdditiveMigration(tx,{migration:additiveMigration,tableCount}):false;
      return {tableCount,role:"ulc_linz_application",tuesday:true,additiveMigrationVerified};
    });
  }finally{await db.client.end().catch(()=>{});}
}
async function assertSignedPreviousProductionVersion(plan,liveVersion){
  const b=plan.baseline;
  must(liveVersion===b.productionVersion,
    "live Production does not match last approved signed version");
  if(b.genericReceiptSha256){
    const prior=await readN46HistoricalReceipt({sourceSha:b.sourceSha,activeWorkerVersion:b.productionVersion,deploymentId:b.deploymentReceiptId,runId:b.runId,receiptSha256:b.genericReceiptSha256});
    inspectN46ProviderModules(await readV28VersionModules(liveVersion),liveVersion,prior);
    return;
  }
  const [receipt,statuses,run,jobs]=await Promise.all([
    github("/deployments/"+b.deploymentReceiptId),
    github("/deployments/"+b.deploymentReceiptId+"/statuses?per_page=100"),
    github("/actions/runs/"+b.runId),
    github("/actions/runs/"+b.runId+"/jobs?per_page=100&page=1"),
  ]);
  assertPreviousProductionReceipt({plan,receipt,statuses,run,jobs});
}
// Use the plan just revalidated by this phase's source fence. A second full
// historical walk here would exhaust the Actions token on long chains. Recheck
// latest receipt identity before the independent signed receipt/live proof.
async function liveSnapshot(plan){
  const latest=await github("/deployments?environment="+
    encodeURIComponent(PERMANENT_EVIDENCE)+"&per_page=1&page=1");
  must(Array.isArray(latest)&&latest.length===1&&latest[0].id===plan.baseline.deploymentReceiptId&&
    latest[0].sha===plan.baseline.sourceSha,"signed baseline changed during source checks");
  const [stageWorker,productionWorker,stageVersion,productionVersion,
    prodCanary]=await Promise.all([
    worker(K04_STAGE_WORKER),worker(K04_PRODUCTION_WORKER),
    version(K04_STAGE_WORKER),version(K04_PRODUCTION_WORKER),
    canary(K04_PRODUCTION_URL),
  ]);
  const [stageBindings,productionBindings]=await Promise.all([
    bindings(K04_STAGE_WORKER,stageVersion),
    bindings(K04_PRODUCTION_WORKER,productionVersion),
  ]);
  assertPermanentLiveBaseline({plan,stageWorker,productionWorker,
    stageVersion,productionVersion,stageBindings,productionBindings,prodCanary});
  await assertSignedPreviousProductionVersion(plan,productionVersion);
  const ids=[
    stageBindings.find(x=>x.name==="HYPERDRIVE")?.id,
    stageBindings.find(x=>x.name==="SECURITY_LOG_HYPERDRIVE")?.id,
    productionBindings.find(x=>x.name==="HYPERDRIVE")?.id,
    productionBindings.find(x=>x.name==="SECURITY_LOG_HYPERDRIVE")?.id,
  ];
  must(ids.every(x=>typeof x==="string"&&x.length>0)&&
    new Set(ids).size===4,
    "four distinct live Hyperdrive IDs required");
  const [a,b,c,d]=await Promise.all(ids.map(id=>
    cf("/hyperdrive/configs/"+id).then(providerOrigin)));
  const stageOrigins=[a,b],productionOrigins=[c,d];
  assertPermanentStageOriginIsolation({stageBindings,productionBindings,
    stageOrigins,productionOrigins});
  return {stageVersion,productionVersion,stageBindings,productionBindings,
    stageOrigins,productionOrigins,prodCanary};
}
async function readState(){
  const s=JSON.parse(await readFile(STATE,"utf8"));
  must(s?.releaseSha===env("GITHUB_SHA")&&
    ["preflight","built","uploaded","deployed"].includes(s?.phase),
    "missing or stale K05 release state");
  return s;
}
async function save(s){await writeFile(STATE,JSON.stringify(s)+"\n",{mode:0o600});}
/** Retain ONLY whitelisted operational metadata in Actions logs/artifact.
 * Never persist Worker bindings, access tokens, DB URLs, auth secrets, PII
 * or complete serialized private state. This survives partial upload/deploy
 * failure because the workflow uploads it BEFORE private cleanup. */
async function journal(s,phase){
  const scrubbed=createPermanentRecoveryJournal({
    phase,runId:Number(env("GITHUB_RUN_ID")),sourceSha:targetSource(s),
    previousVersion:s.productionVersion,stageVersion:s.stageVersion,
    newVersion:s.newVersion||null,bundleDigest:s.bundleDigest||null,
    backupRunId:s.backupRunId||null,receiptId:s.receiptId||null,
    observedAt:new Date().toISOString(),
  });
  await writeFile(JOURNAL,JSON.stringify(scrubbed)+"\n",{mode:0o600});
  console.log("PERMANENT_PRODUCTION_RECOVERY_JOURNAL "+JSON.stringify(scrubbed));
}
async function assertOriginsStillBound(s) {
  const identities=[
    s.stageBindings.find(x=>x.name==="HYPERDRIVE")?.id,
    s.stageBindings.find(x=>x.name==="SECURITY_LOG_HYPERDRIVE")?.id,
    s.productionBindings.find(x=>x.name==="HYPERDRIVE")?.id,
    s.productionBindings.find(x=>x.name==="SECURITY_LOG_HYPERDRIVE")?.id,
  ];
  must(identities.every(x=>typeof x==="string"&&x.length>0)&&
    new Set(identities).size===4,
    "one of four verified Hyperdrive identities changed");
  const actual=await Promise.all(identities.map(id=>
    cf("/hyperdrive/configs/"+id).then(providerOrigin)));
  // Re-validate exact T54 Preview DB/roles/origins on every pre-upload
  // and pre-traffic fence, even if the earlier snapshot is unchanged.
  assertPermanentStageOriginIsolation({
    stageBindings:s.stageBindings,productionBindings:s.productionBindings,
    stageOrigins:actual.slice(0,2),productionOrigins:actual.slice(2),
  });
  must(JSON.stringify(actual.slice(0,2))===
      JSON.stringify(s.stageOrigins)&&
    JSON.stringify(actual.slice(2))===
      JSON.stringify(s.productionOrigins),
    "live Stage/Production application or audit origin changed");
  return true;
}
async function liveFence(s,{useV28PreflightPlan=false}={}){
  if(useV28PreflightPlan)must(s.phase==="preflight"&&(s.v28WorkerFirst||s.v28Update)&&(s.v28SourcePlan?.v28WorkerFirst||s.v28SourcePlan?.v28Update)&&
    s.v28SourcePlanRunId===env("GITHUB_RUN_ID"),"V28 preflight source plan not bound to this run");
  const plan=await sourceAndMainFence(s.phase==="built"||
    s.phase==="uploaded"||s.phase==="deployed",useV28PreflightPlan?s.v28SourcePlan:undefined);
  assertAdditiveState(plan,s);
  must(plan.v27Phase===s.v27Phase&&plan.v27WorkerSourceSha===s.v27WorkerSourceSha,"V27 preflight lineage drift");
  must(JSON.stringify(plan.v28Update)===JSON.stringify(s.v28Update),"V28 update plan drift");
  must(JSON.stringify(plan.n46GenericCompiled)===JSON.stringify(s.n46GenericCompiled),"N4 generic compiled source drift");
  must(JSON.stringify(plan.v28WorkerFirst)===JSON.stringify(s.v28WorkerFirst),"V28 compiled/review binding drift");
  if(s.v28WorkerFirst||s.v28Update)must(JSON.stringify(plan)===JSON.stringify(s.v28SourcePlan)&&s.v28SourcePlanRunId===env("GITHUB_RUN_ID"),"V28 complete source plan drift");
  await firstAttemptOnly();
  const actual=await liveSnapshot(plan);
  assertPermanentImmutableLive({before:s,after:actual});
  await assertOriginsStillBound(s);
  return plan;
}
async function requireV28ApiBudget(v28WorkerFirst,phase,v28Update){
  if(!v28WorkerFirst&&!v28Update)return;
  must(!(v28WorkerFirst&&v28Update),"ambiguous V28 budget lane");
  const proof=await readV28RestBudget({token:env("GH_TOKEN"),historicalSegments:v28Update?v28Update.segments.length:v28WorkerFirst.historicalSegments,phase,mode:v28Update?.maintenanceCheckpoint?"regular-update-ap26-checkpoint":v28Update?"regular-update":"worker-first"});
  console.log("V28 API BUDGET "+JSON.stringify(proof));
}
function requireCurrentProviderEvidence(phase){
  const sha=env("GITHUB_SHA");
  must(SHA.test(sha)&&git("rev-parse","HEAD")===sha,"provider evidence source SHA drift");
  const result=requireCurrentUlcProviderAdmissionEvidence(exactGitText(sha,ULC_PROVIDER_INVENTORY_PATH));
  console.log("Current provider source evidence verified: "+phase+" "+result.evaluatedAt+"; NOT legal or release GO");
}
// Read only, no restore execution. Compare immutable source content, not
// historical version names or green job totals.
function verifyRestoreSources(proof,sha){
  must(SHA.test(proof?.runnerSha||"")&&SHA.test(proof?.backupSourceSha||"")&&SHA.test(sha),"restore source SHA invalid");
  must(git("merge-base","--all",proof.runnerSha,sha)===proof.runnerSha&&
    git("merge-base","--all",proof.backupSourceSha,proof.runnerSha)===proof.backupSourceSha,
    "restore/backup source is not reviewed Main ancestry");
  for(const path of RESTORE_PROVENANCE_PATHS){
    const from=git("--literal-pathspecs","ls-tree",proof.runnerSha,"--",path);
    const to=git("--literal-pathspecs","ls-tree",sha,"--",path);
    must(/^100644 blob [a-f0-9]{40}\t/.test(from)&&from.split("\t")[1]===path&&from===to,
      "restore validator blob/mode changed: "+path);
  }
  const changed=restoreSchemaChanges(readChangedPaths(proof.backupSourceSha+".."+sha));
  must(changed.length===0,"backup schema sources changed; new isolated restore evidence required");
  return true;
}
async function currentRestoreTableCount(){
  const db=createPostgresDatabase(env("ULC_LINZ_PRODUCTION_DATABASE_URL"));
  try{
    return await db.client.begin(async tx=>{
      await tx.unsafe("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY");
      const rows=await tx.unsafe("SELECT count(*)::int AS count FROM pg_catalog.pg_tables WHERE schemaname='public'");
      must(rows.length===1&&Number.isSafeInteger(Number(rows[0].count))&&Number(rows[0].count)>0,"restore live table count unavailable");
      return Number(rows[0].count);
    });
  }finally{await db.client.end().catch(()=>{});}
}
async function requireRestoreEvidence(tableCount,expected){
  const sha=env("GITHUB_SHA");
  must(SHA.test(sha)&&git("rev-parse","HEAD")===sha,"restore evidence source SHA drift");
  const list=await github("/actions/workflows/ulc-linz-k2-offline-restore.yml/runs?branch=main&per_page=1");
  must(Array.isArray(list?.workflow_runs)&&list.workflow_runs.length===1,"latest isolated restore run unavailable");
  const run=list.workflow_runs[0];
  must(Number.isSafeInteger(run.id)&&run.id>0&&(!expected||run.id===expected.runId),"selected restore run changed or invalid");
  const jobs=await github("/actions/runs/"+run.id+"/jobs?per_page=100&page=1");
  const job=readK2RestoreJob({run,jobs});
  const log=await fetchK2RestoreJobLog({repo:env("GITHUB_REPOSITORY"),jobId:job.id,token:env("GH_TOKEN")});
  const proof=readK2RestoreMarker(log);
  const sourceVerified=verifyRestoreSources(proof,sha);
  const verified=verifyK2RestoreAdmission({run,jobs,log,tableCount,sourceVerified,expected});
  console.log("RESTORE_SOURCE_EVIDENCE "+JSON.stringify(verified));
  return verified;
}
// Only the V27 predecessor is admitted by this Worker-first controller.
// No migration credentials or writes are used by this additional fence.
async function requireV28PredecessorSchema(){
  const db=createPostgresDatabase(env("ULC_LINZ_PRODUCTION_DATABASE_URL"));
  try{
    await db.client.begin(async tx=>{
      await tx.unsafe("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY");
      const rows=await tx.unsafe("SELECT (SELECT count(*)::int FROM pg_catalog.pg_tables WHERE schemaname='public')=81 AND to_regclass('public.ulc_linz_athlete_module_delegation') IS NULL AND to_regclass('public.ulc_linz_membership_identity_org_v28_uidx') IS NULL AS ready");
      must(rows.length===1&&rows[0].ready===true,"V28 Worker-first requires complete V27 and no partial V28 installation");
      await verifyV27ReleaseDatabaseForV28WorkerFirst(tx);
    });
  }finally{await db.client.end().catch(()=>{});}
}
async function requireV28CheckpointEvidence(expected,tableCount=81){
  const sourceSha=env("GITHUB_SHA");
  const list=await github("/actions/workflows/ulc-linz-k2-offline-restore.yml/runs?branch=main&per_page=1");
  must(list?.workflow_runs?.length===1,"latest isolated restore unavailable");
  const run=list.workflow_runs[0];
  const jobs=await github("/actions/runs/"+run.id+"/jobs?per_page=100&page=1");
  const job=readK2RestoreJob({run,jobs});
  const log=await fetchK2RestoreJobLog({repo:env("GITHUB_REPOSITORY"),jobId:job.id,token:env("GH_TOKEN")});
  const sourceVerified=verifyRestoreSources(readK2RestoreMarker(log),sourceSha);
  let backups;
  if(expected)backups=[await github("/actions/runs/"+expected.backupRunId)];
  else{
    const inventory=await github("/actions/workflows/ulc-linz-k2-encrypted-backup.yml/runs?branch=main&event=workflow_dispatch&status=completed&head_sha="+sourceSha+"&per_page=100&page=1");
    must(Array.isArray(inventory?.workflow_runs)&&inventory.total_count===inventory.workflow_runs.length&&inventory.total_count<100,"checkpoint inventory unavailable or truncated");
    backups=inventory.workflow_runs;
  }
  const matches=[];
  for(const backup of backups){
    if(backup.head_sha!==sourceSha||backup.conclusion!=="success"||backup.event!=="workflow_dispatch")continue;
    const backupJobs=await github("/actions/runs/"+backup.id+"/jobs?per_page=100&page=1");
    try{matches.push(verifyV28WorkerFirstCheckpoint({sourceSha,backup:{run:backup,jobs:backupJobs},restore:{run,jobs,log},sourceVerified,tableCount}));}
    catch{/* unrelated or ineligible checkpoint is not evidence */}
  }
  must(matches.length===1&&(!expected||JSON.stringify(matches[0])===JSON.stringify(expected)),"unique fresh same-key V28 release checkpoint/restore required");
  console.log("V28 CHECKPOINT EVIDENCE "+JSON.stringify(matches[0]));
  return matches[0];
}
async function readV28VersionModules(versionId){
  must(UUID.test(versionId||""),"invalid version for provider module readback");
  return cf("/workers/workers/"+encodeURIComponent(K04_PRODUCTION_WORKER)+"/versions/"+encodeURIComponent(versionId)+"?include=modules");
}
async function requireV28UploadedBytes(s,versionId){
  const lane=s.v28Update??s.v28WorkerFirst;if(!lane)return;
  const response=await readV28VersionModules(versionId);
  assertV28UploadedVersion({response,versionId,compiled:lane.compiled});
}
async function requireV28WriteBoundary(s){
  if(!s.v28WorkerFirst&&!s.v28Update)return;
  must(s.v28Checkpoint&&s.backupRunId===s.v28Checkpoint.backupRunId,"V28 checkpoint state missing");
  await requireV28CheckpointEvidence(s.v28Checkpoint,s.v28Update?82:81);
  if(s.v28Update){
    const db=createPostgresDatabase(env("ULC_LINZ_PRODUCTION_DATABASE_URL"));
    try{await db.client.begin(async tx=>{await tx.unsafe("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY");await verifyV27ReleaseDatabaseForV28Update(tx);});}
    finally{await db.client.end().catch(()=>{});}
  }else await requireV28PredecessorSchema();
}
async function preflight(){
  guard();requireCurrentProviderEvidence("preflight");if(n46())await firstAttemptOnly();const plan=await sourceAndMainFence();if(!n46())await firstAttemptOnly();
  if(n46())must(plan.v27Phase==="post"&&!plan.v28WorkerFirst&&!plan.additiveMigration&&!plan.recoveryPolicySha&&restoreSchemaChanges(readChangedPaths(plan.baseline.sourceSha+".."+env("GITHUB_SHA"))).length===0,
    "N4 first successor is worker-only; database/schema/recovery changes require their separate path");
  authSecret();
  let backupRunId=plan.v28WorkerFirst||plan.v28Update?null:await recentBackup({v24:plan.sourceMode===V24_BOOTSTRAP_MODE});
  const live=await liveSnapshot(plan);
  const ap18V26=requiresAp18V26(plan,(a,b)=>git("merge-base","--all",a,b));
  const dbOptions={ap18V26,ap13:ap18V26||plan.sourceMode===AP13_MODE||plan.sourceMode===AP131_MODE||plan.sourceMode===AP132_MODE||plan.sourceMode===AP17_MODE||plan.sourceMode===AP14_MODE||plan.sourceMode===AP15_MODE,
    ap15WorkerFirst:plan.sourceMode===AP15_MODE,
    workerFirst:plan.sourceMode===VL05_MODE,
    f3WorkerFirst:plan.sourceMode===F3_MODE,additiveMigration:plan.additiveMigration??null,v27Phase:plan.v27Phase??null,v28WorkerFirst:Boolean(plan.v28WorkerFirst),v28Update:Boolean(plan.v28Update)};
  let dbEvidence;
  // Only the exact fifth reviewed AP5.1 squash can enter this recovery:
  // old signed V23 refuses 76 tables, even for unauthenticated requests.
  // Never weaken normal baseline checks or the new-Worker LIVE checks.
  if(plan.sourceMode===V24_BOOTSTRAP_MODE&&git("rev-parse","HEAD^").trim()===V24_PRIVACY_MAIN){
    dbEvidence=await dbReadOnly(dbOptions);
    const [run,jobs]=await Promise.all([
      github("/actions/runs/"+V24_FAILED_PREFLIGHT_RUN),
      github("/actions/runs/"+V24_FAILED_PREFLIGHT_RUN+"/jobs?per_page=100&page=1"),
    ]);
    const v24OldWorkerRecovery=isV24OldWorkerRecovery({plan,live,dbEvidence,previousMainSha:git("rev-parse","HEAD^").trim(),run,jobs});
    must(v24OldWorkerRecovery,"AP5.1 exact prior failed preflight / signed old Worker / applied V24 proof missing");
    await protectedHttp(K04_PRODUCTION_URL,{v24OldWorkerRecovery});
  }else{
    [dbEvidence]=await Promise.all([dbReadOnly(dbOptions),protectedHttp(K04_PRODUCTION_URL)]);
  }
  let v28Checkpoint;
  if(plan.v28WorkerFirst||plan.v28Update){
    must(dbEvidence.tableCount===(plan.v28Update?82:81),"V28 exact live schema count required");
    if(plan.v28WorkerFirst)await requireV28PredecessorSchema();
    const existingVersion=await readV28VersionModules(live.productionVersion);
    must(existingVersion?.result?.id===live.productionVersion&&Array.isArray(existingVersion.result.modules)&&
      existingVersion.result.modules.some(m=>m.name===existingVersion.result.main_module&&typeof m.content_base64==="string"&&m.content_base64.length>0),
      "provider executable readback unavailable before upload");
    if(plan.v28Update)assertV28UploadedVersion({response:existingVersion,versionId:live.productionVersion,compiled:plan.v28Update.liveCompiled});
    v28Checkpoint=await requireV28CheckpointEvidence(undefined,plan.v28Update?82:81);
    backupRunId=v28Checkpoint.backupRunId;
  }
  const restoreEvidence=await requireRestoreEvidence(dbEvidence.tableCount);
  must(!v28Checkpoint||restoreEvidence.runId===v28Checkpoint.restoreRunId&&restoreEvidence.proofSha256===v28Checkpoint.restoreProofSha256,"V28 restore selection drift");
  const ids=[
    live.productionBindings.find(x=>x.name==="HYPERDRIVE")?.id,
    live.productionBindings.find(x=>x.name==="SECURITY_LOG_HYPERDRIVE")?.id,
  ];
  const [appConfig,auditConfig]=await Promise.all(ids.map(id=>
    cf("/hyperdrive/configs/"+id)));
  assertT54ProductionHyperdriveReadback({
    applicationResponse:appConfig,securityLogResponse:auditConfig,
    applicationUrl:env("ULC_LINZ_PRODUCTION_DATABASE_URL"),
    securityLogUrl:env("ULC_LINZ_SECURITY_LOG_INGEST_DATABASE_URL"),
    applicationId:ids[0],securityLogId:ids[1],
  });
  if(plan.v27Phase){
    const retention=await resolveRetentionBindings({
      applicationUrl:env("ULC_LINZ_PRODUCTION_DATABASE_URL"),
      retentionUrl:env("ULC_LINZ_PROTECTED_RETENTION_DATABASE_URL"),
      accountId:env("CLOUDFLARE_ACCOUNT_ID"),apiToken:env("CLOUDFLARE_API_TOKEN")});
    must(retention.runtimeRole===V27_ROLES.runtimeRole&&retention.applicationId===ids[0]&&
      retention.retentionId!==ids[1],"V27 distinct protected retention Hyperdrive required");
    const retentionDb=createPostgresDatabase(env("ULC_LINZ_PROTECTED_RETENTION_DATABASE_URL"));
    try{
      await retentionDb.client.begin(async tx=>{
        await tx.unsafe("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY");
        const rows=await tx.unsafe("SELECT current_database() AS database, current_user AS role, session_user AS login");
        must(rows.length===1&&rows[0].database===V27_ROLES.databaseName&&
          rows[0].role===V27_ROLES.retentionRole&&rows[0].login===V27_ROLES.retentionRole,"V27 protected retention login drift");
      });
    }finally{await retentionDb.client.end().catch(()=>{});}
  }
  const copiedStage=live.stageBindings.map(x=>
    x.name==="APPBASIS_REGISTRATION_CALENDAR_V17"
      ?{...x,text:"t19-stage-protected"}:x);
  const configs=renderK04CanonicalWorkerConfigs({
    buildSha:plan.reviewed.sourceSha,stageBindings:copiedStage,
    productionBindings:live.productionBindings,
  });
  const checked=renderK04StageCalendarRestoreConfig({
    configs,operatorGo:K04_STAGE_CALENDAR_RESTORE_GO});
  await mkdir(DIR,{recursive:true,mode:0o700});
  const preflightState={...live,releaseSha:env("GITHUB_SHA"),
    ...(plan.recoveryPolicySha?{recoveryPolicySha:plan.recoveryPolicySha,targetSourceSha:plan.reviewed.sourceSha}:{}),
    baselineSha:plan.baseline.sourceSha,
    reviewedSourceSha:plan.recoveryPolicySha?plan.reviewed.reviewHeadSha:plan.reviewed.sourceSha,releaseId:plan.releaseId,
    sourceMode:plan.sourceMode,
    ...(plan.v27Phase?{v27Phase:plan.v27Phase,v27WorkerSourceSha:plan.v27WorkerSourceSha}:{}),
    ...(plan.additiveMigration?{additiveMigration:plan.additiveMigration,
      additiveMigrationVerified:dbEvidence.additiveMigrationVerified}:{}),
    ...((plan.v28WorkerFirst||plan.v28Update)?{v28WorkerFirst:plan.v28WorkerFirst,v28Update:plan.v28Update,v28Checkpoint,v28SourcePlan:plan,v28SourcePlanRunId:env("GITHUB_RUN_ID")}:{}),
    ...(plan.n46GenericCompiled?{n46GenericCompiled:plan.n46GenericCompiled}:{}),
    backupRunId,restoreEvidence,stageConfig:checked.stage,
    productionConfig:checked.production,phase:"preflight"};
  if(recoveryRequested())assertAp18RecoveryState(preflightState,{policySha:env("GITHUB_SHA"),phase:"preflight"});
  await requireV28ApiBudget(plan.v28WorkerFirst,"preflight",plan.v28Update);
  await writeFile(STATE,JSON.stringify(preflightState)+"\n",
    {flag:"wx",mode:0o600});
  await journal(preflightState,"preflight");
  console.log("PERMANENT Production-only: source/CI, canonical PROD K04 baseline, "+
    "Stage isolation, fresh K2 backup, exact Neon70/73/G04, Hyperdrives, auth, "+
    "live ingress/protected browser preflight READ-ONLY PASS; 0 writes");
}
async function digest(dir){
  const entries=await readdir(dir,{recursive:true,withFileTypes:true});
  const files=[];
  for(const x of entries){
    if(!x.isFile()||!/\.(?:m?js)$/.test(x.name))continue;
    const pathname=join(x.parentPath||x.path,x.name);
    const bytes=await readFile(pathname);
    files.push({path:relative(dir,pathname),
      hash:createHash("sha256").update(bytes).digest("hex")});
  }
  files.sort((a,b)=>a.path.localeCompare(b.path,"en"));
  must(files.length>0&&new Set(files.map(x=>x.path)).size===files.length,
    "compiled JS bundle incomplete or ambiguous");
  return createHash("sha256").update(JSON.stringify(files)).digest("hex");
}
async function build(){
  guard();must(!recoveryRequested(),"recovery must never rebuild or upload");if(n46())must(n46().mode==="prepare","N4 apply must never rebuild");const s=await readState();
  must(s.phase==="preflight","cannot build without exact preflight");
  await liveFence(s,{useV28PreflightPlan:Boolean(s.v28WorkerFirst||s.v28Update)});
  // Only runtime source and tests from the current reviewed main are built.
  // Typecheck/Vitest run without inherited Cloudflare, Neon, DB or GitHub
  // credentials even inside the separately approved protected Actions job.
  const offlineSecrets=Object.fromEntries([
    "GH_TOKEN","GITHUB_TOKEN","CLOUDFLARE_API_TOKEN",
    "CLOUDFLARE_API_WRITE_TOKEN","CLOUDFLARE_ACCOUNT_ID",
    "ULC_LINZ_PRODUCTION_DATABASE_URL",
    "ULC_LINZ_PRODUCTION_MIGRATION_DATABASE_URL",
    "ULC_LINZ_SECURITY_LOG_INGEST_DATABASE_URL",
    "ULC_LINZ_PRODUCTION_BETTER_AUTH_SECRET","NEON_API_KEY",
  ].map(name=>[name,""]));
  if(n46())for(const k of Object.keys(process.env))if(!["PATH","HOME","TMPDIR","CI","NODE_ENV","PNPM_HOME"].includes(k))offlineSecrets[k]="";
  run("pnpm",["--filter","@appbasis/app-ulc-linz","typecheck"],
    {extras:offlineSecrets});
  run("pnpm",["--filter","@appbasis/app-ulc-linz","exec","vitest",
    "run","test/b11-unused-daily-attendance.test.ts",
    "test/b09-youth-shared-pure.test.ts",
    "test/b10-training-plan-boundaries.test.ts",
    "test/kids-training-calendar-navigation.test.ts",
    "test/p01-performance-measurement.test.ts"],{extras:offlineSecrets});
  const stageFile=join(APP,STAGE_CONFIG),prodFile=join(APP,PROD_CONFIG);
  const clean=n46()?{PATH:process.env.PATH,HOME:join(DIR,"offline-home"),CI:"true",WRANGLER_SEND_METRICS:"false",CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV:"false",CLOUDFLARE_INCLUDE_PROCESS_ENV:"false"}:{...process.env};
  if(n46())await mkdir(clean.HOME,{recursive:true,mode:0o700});
  for(const key of ["GH_TOKEN","GITHUB_TOKEN","CLOUDFLARE_API_TOKEN",
    "CLOUDFLARE_API_WRITE_TOKEN","CLOUDFLARE_ACCOUNT_ID",
    "ULC_LINZ_PRODUCTION_DATABASE_URL",
    "ULC_LINZ_PRODUCTION_MIGRATION_DATABASE_URL",
    "ULC_LINZ_SECURITY_LOG_INGEST_DATABASE_URL",
    "ULC_LINZ_PRODUCTION_BETTER_AUTH_SECRET","NEON_API_KEY"])
    delete clean[key];
  try{
    await writeFile(stageFile,JSON.stringify(s.stageConfig,null,2)+"\n",
      {flag:"wx",mode:0o600});
    await writeFile(prodFile,JSON.stringify(s.productionConfig,null,2)+"\n",
      {flag:"wx",mode:0o600});
    const hashes=[];let n46Captured;
    for(const [kind,file] of [["stage",stageFile],["production",prodFile]]){
      const out=join(DIR,"bundle-"+kind);
      await mkdir(out,{recursive:true});
      const capture=n46()?.mode==="prepare"&&kind==="production";
      const outfile=join(DIR,"n46-upload.bin");
      const args=capture?["exec","wrangler","versions","upload","--cwd","../ulc-linz","--config",file.split("/").at(-1),
        "--dry-run","--outfile",outfile,"--tag","ulc-linz-permanent-production-only","--message","Permanent Production-only reviewed "+env("GITHUB_SHA"),
        "--experimental-provision=false","--experimental-auto-create=false"]:["exec","wrangler","deploy",
        "--cwd","../ulc-linz","--config",file.split("/").at(-1),
        "--dry-run","--outdir",out,
        "--experimental-provision=false","--experimental-auto-create=false"];
      const p=spawnSync("pnpm",args,{
          cwd:REFERENCE,encoding:"utf8",env:clean,
          timeout:180000,maxBuffer:16*1024*1024,
        });
      must(!p.error&&p.status===0&&
        /dry.run|dry run/i.test(String(p.stdout)+"\n"+String(p.stderr)),
        kind+" canonical Wrangler OFFLINE dry-run failed");
      if(capture){
        const raw=await readFile(outfile);must(raw.length>0&&raw.length<=33*1024*1024,"N4 production upload artifact size");
        n46Captured=await captureN46CandidateArtifact(raw,s.productionConfig,env("GITHUB_SHA"),git("rev-parse","HEAD^{tree}"));
        hashes.push(n46Captured.bundleDigest);await rm(outfile,{force:true});
      }else hashes.push(await digest(out));
    }
    assertPermanentCanonicalCandidate({mainSha:env("GITHUB_SHA"),
      stage:s.stageConfig,production:s.productionConfig,
      stageDigest:hashes[0],productionDigest:hashes[1]});
    if(s.v28WorkerFirst||s.v28Update||s.n46GenericCompiled){const compiled=s.n46GenericCompiled??(s.v28Update??s.v28WorkerFirst).compiled;assertV28WorkerFirstBuild({compiled,reviewHead:compiled.reviewHead,bundleSha256:hashes[1]});}
    await save({...s,bundleDigest:hashes[0],phase:"built"});
    await journal({...s,bundleDigest:hashes[0]},"built");
    if(n46()?.mode==="prepare"){
      must(n46Captured,"N4 actual production capture missing");
      const plan=await readPlan();
      await retainN46Candidate({...n46Captured,productionConfig:s.productionConfig,baseline:plan.baseline});
    }
    console.log("PERMANENT Production-only canonical dual JS byte parity PASS, "+
      "no Stage deploy, no provider write");
  }finally{
    await rm(stageFile,{force:true});
    const current=await readFile(STATE,"utf8").then(JSON.parse).catch(()=>null);
    if(current?.phase!=="built")await rm(prodFile,{force:true});
  }
}
async function prepareN46Apply(){
  guard();must(n46()?.mode==="apply","N4 apply only");const s=await readState();
  must(s.phase==="preflight","N4 exact current preflight required");
  await liveFence(s,{useV28PreflightPlan:Boolean(s.v28WorkerFirst||s.v28Update)});
  const c=await loadN46SignedForApply();
  must(JSON.stringify(c.productionConfig)===JSON.stringify(s.productionConfig)&&c.intent.candidate.sourceSha===env("GITHUB_SHA")&&
    c.intent.candidate.treeSha===git("rev-parse","HEAD^{tree}")&&c.package.legacyTrust.sourceSha===s.baselineSha&&
    c.package.legacyTrust.activeWorkerVersion===s.productionVersion,"N4 signed candidate differs from current preflight");
  const checked=await verifyProtectedFinalReadback({inputs:c,legacyBundleBytes:c.legacyBundleBytes,buildBundleBytes:c.buildBundleBytes});
  must(checked.signatureVerified&&checked.runEvidenceVerified,"N4 completed signer proof missing");
  if(s.v28Update||s.n46GenericCompiled){const compiled=s.n46GenericCompiled??s.v28Update.compiled;assertV28WorkerFirstBuild({compiled,reviewHead:compiled.reviewHead,bundleSha256:c.package.bundleDigest});}
  await writeFile(join(APP,PROD_CONFIG),JSON.stringify(s.productionConfig,null,2)+"\n",{flag:"wx",mode:0o600});
  await save({...s,bundleDigest:c.package.bundleDigest,phase:"built",n46SignerRunId:c.pins.signerRunId});
  await journal({...s,bundleDigest:c.package.bundleDigest},"built");
}
async function n46Upload(s,plan){
  const c=await loadN46SignedForApply();
  must(c.pins.signerRunId===s.n46SignerRunId&&c.package.bundleDigest===s.bundleDigest&&
    JSON.stringify(c.productionConfig)===JSON.stringify(s.productionConfig),"N4 candidate state drift");
  await journal(s,"upload-started");
  await requirePinnedBackupEvidence(s.backupRunId,{v24:s.sourceMode===V24_BOOTSTRAP_MODE});
  must(s.restoreEvidence,"missing preflight restore proof");
  await requireRestoreEvidence(await currentRestoreTableCount(),s.restoreEvidence);
  await requireV28WriteBoundary(s);requireCurrentProviderEvidence("upload");await requireV28ApiBudget(s.v28WorkerFirst,"upload",s.v28Update);
  const request=await withN46Observation(c.package.legacyTrust,observationInputs=>prepareProtectedFinalUpload({inputs:c,legacyBundleBytes:c.legacyBundleBytes,buildBundleBytes:c.buildBundleBytes,observationInputs}));
  const newVersion=await uploadN46ExactMultipart(request);
  await journal({...s,newVersion},"upload-version-observed");
  must(newVersion!==s.productionVersion,"N4 uploaded live version is not new");
  inspectN46ProviderModules(await readV28VersionModules(newVersion),newVersion,c);
  await requireV28UploadedBytes(s,newVersion);
  const current=await liveSnapshot(plan);assertPermanentImmutableLive({before:s,after:current});
  assertPermanentNewBindings({before:s.productionBindings,after:await bindings(K04_PRODUCTION_WORKER,newVersion),buildSha:env("GITHUB_SHA")});
  await writeFile(join(DIR,"new-version"),newVersion,{flag:"wx",mode:0o600});
  const next={...s,newVersion,phase:"uploaded",n46ReadbackSha256:request.readbackSha256,n46UploadStartSha256:request.uploadStartSha256};
  await save(next);await journal(next,"uploaded");
}
async function upload(){
  guard();requireMutationMode();must(!recoveryRequested(),"recovery must never upload");const s=await readState();
  must(s.phase==="built"&&HEX64.test(s.bundleDigest||""),
    "source not compiled and accepted");
  const plan=await liveFence(s);
  if(n46())return n46Upload(s,plan);
  if(s.v28WorkerFirst||s.v28Update){
    must(await digest(join(DIR,"bundle-production"))===s.bundleDigest,"V28 local production bundle changed");
    const compiled=(s.v28Update??s.v28WorkerFirst).compiled;
    assertV28WorkerFirstBuild({compiled,reviewHead:compiled.reviewHead,bundleSha256:s.bundleDigest});
  }
  const file=join(APP,PROD_CONFIG);
  must(JSON.stringify(JSON.parse(await readFile(file,"utf8")))===
    JSON.stringify(s.productionConfig),"Production config changed since build");
  const secretFile=join(DIR,"auth.json"),output=join(DIR,"upload.jsonl");
  await writeFile(secretFile,JSON.stringify({
    BETTER_AUTH_SECRET:authSecret()})+"\n",{flag:"wx",mode:0o600});
  await journal(s,"upload-started");
  try{
    await requirePinnedBackupEvidence(s.backupRunId,{v24:s.sourceMode===V24_BOOTSTRAP_MODE});
    must(s.restoreEvidence,"missing preflight restore proof");
    await requireRestoreEvidence(await currentRestoreTableCount(),s.restoreEvidence);
    await requireV28WriteBoundary(s);
    requireCurrentProviderEvidence("upload");
    await requireV28ApiBudget(s.v28WorkerFirst,"upload",s.v28Update);
    run("pnpm",["exec","wrangler","versions","upload",
      "--cwd","../ulc-linz","--config",PROD_CONFIG,
      "--name",K04_PRODUCTION_WORKER,"--secrets-file",secretFile,
      "--strict","--tag","ulc-linz-permanent-production-only",
      "--message","Permanent Production-only reviewed "+env("GITHUB_SHA"),
      "--experimental-provision=false","--experimental-auto-create=false"],{
        cwd:REFERENCE,
        extras:{CLOUDFLARE_API_TOKEN:env("CLOUDFLARE_API_WRITE_TOKEN"),
          WRANGLER_OUTPUT_FILE_PATH:output},
      });
    await journal(s,"upload-command-returned");
    const newVersion=parseUpload(await readFile(output,"utf8"));
    await journal({...s,newVersion},"upload-version-observed");
    must(UUID.test(newVersion)&&newVersion!==s.productionVersion,
      "new uploaded Production Worker version invalid");
    await requireV28UploadedBytes(s,newVersion);
    const current=await liveSnapshot(s.v28WorkerFirst||s.v28Update?plan:await readPlan());
    assertPermanentImmutableLive({before:s,after:current});
    const newBindings=await bindings(K04_PRODUCTION_WORKER,newVersion);
    assertPermanentNewBindings({before:s.productionBindings,
      after:newBindings,buildSha:env("GITHUB_SHA")});
    await writeFile(join(DIR,"new-version"),newVersion,
      {flag:"wx",mode:0o600});
    await save({...s,newVersion,phase:"uploaded"});
    await journal({...s,newVersion},"uploaded");
    console.log("Permanent Production new Worker version UPLOADED only, "+
      "live traffic/Stage/ingress unchanged, auth/bindings PASS");
  }finally{await rm(secretFile,{force:true});}
}
async function deploy(){
  guard();requireMutationMode();let s=await readState();
  if(recoveryRequested())assertAp18RecoveryState(s,{policySha:env("GITHUB_SHA"),phase:"uploaded"});
  else must(!s.recoveryPolicySha,"recovery state outside recovery operator GO");
  must(s.phase==="uploaded"&&UUID.test(s.newVersion||"")&&
    HEX64.test(s.bundleDigest||""),"new reviewed Worker version absent");
  await liveFence(s);
  const newBindings=recoveryRequested()?await readAp18UploadedBindings():await bindings(K04_PRODUCTION_WORKER,s.newVersion);
  assertPermanentNewBindings({before:s.productionBindings,
    after:newBindings,buildSha:targetSource(s)});
  await journal(s,"traffic-switch-started");
  await requirePinnedBackupEvidence(s.backupRunId,{v24:s.sourceMode===V24_BOOTSTRAP_MODE});
  must(s.restoreEvidence,"missing preflight restore proof");
  await requireRestoreEvidence(await currentRestoreTableCount(),s.restoreEvidence);
  await requireV28WriteBoundary(s);
  await requireV28UploadedBytes(s,s.newVersion);
  requireCurrentProviderEvidence("deploy");
  await requireV28ApiBudget(s.v28WorkerFirst,"deploy",s.v28Update);
  if(n46()){
    const c=await loadN46SignedForApply();
    must(c.pins.signerRunId===s.n46SignerRunId,"N4 signer state drift");
    inspectN46ProviderModules(await readV28VersionModules(s.newVersion),s.newVersion,c);
    const predecessor=await withN46Observation(c.package.legacyTrust,observationInputs=>startProtectedFinalActivation({inputs:c,uploadedWorkerVersion:s.newVersion,
      readbackSha256:s.n46ReadbackSha256,uploadStartSha256:s.n46UploadStartSha256,observationInputs}));
    s={...s,n46Predecessor:predecessor};await save(s);
  }
  run("pnpm",["exec","wrangler","versions","deploy",
    s.newVersion+"@100%","--name",K04_PRODUCTION_WORKER,
    "--message","Permanent Production-only "+targetSource(s),
    "--experimental-provision=false","--experimental-auto-create=false","-y"],{
      cwd:REFERENCE,extras:{CLOUDFLARE_API_TOKEN:env("CLOUDFLARE_API_WRITE_TOKEN")},
    });
  await journal(s,"traffic-command-returned");
  let stablePasses=0;
  // A 100%-version readback can precede edge/browser-code propagation.
  // Require TWO consecutive fully verified read-only snapshots, while a
  // transient, KNOWN old K04 canary/JS is never mistaken for K05 success.
  for(let n=0;n<16;n++){
    const prod=await version(K04_PRODUCTION_WORKER);
    must(prod===s.newVersion||prod===s.productionVersion,
      "unexpected Production traffic version during rollout");
    if(prod===s.newVersion){
      const [stageVersion,stageBindings,prodBindings,
        stageWorker,prodWorker]=await Promise.all([
        version(K04_STAGE_WORKER),bindings(K04_STAGE_WORKER,s.stageVersion),
        bindings(K04_PRODUCTION_WORKER,s.newVersion),
        worker(K04_STAGE_WORKER),worker(K04_PRODUCTION_WORKER),
      ]);
      must(stageWorker?.result?.name===K04_STAGE_WORKER&&
        stageWorker.result.subdomain?.enabled===true&&
        stageWorker.result.subdomain.previews_enabled===false&&
        Array.isArray(stageWorker.result.references?.domains)&&
        stageWorker.result.references.domains.length===0&&
        prodWorker?.result?.name===K04_PRODUCTION_WORKER&&
        prodWorker.result.subdomain?.enabled===true&&
        prodWorker.result.subdomain.previews_enabled===false&&
        Array.isArray(prodWorker.result.references?.domains)&&
        prodWorker.result.references.domains.length===0,
        "production workers.dev route unexpectedly disabled");
      const snapshot={stageVersion,productionVersion:prod,
        stageBindings,productionBindings:prodBindings};
      const verifiedCanary=await canary(K04_PRODUCTION_URL);
      const visibility=classifyPermanentCanary({
        canary:verifiedCanary,targetSha:targetSource(s),
        oldSha:s.baselineSha});
      if(visibility==="new"){
        assertPermanentAfterDeploy({before:s,after:snapshot,
          version:s.newVersion,mainSha:targetSource(s),
          canary:verifiedCanary});
        await assertOriginsStillBound(s);
        const browserVisible=await protectedHttp(K04_PRODUCTION_URL,{
          expectNew:true,retryTransientRuntime:true,requireAp18:s.sourceMode===AP18_MODE||Boolean(s.v27Phase),requireVideoLab:Boolean(s.v27Phase)||s.sourceMode===VL05_MODE||s.sourceMode===F3_MODE||s.additiveMigration?.kind==="v23-complex"||s.additiveMigration?.kind==="v24-role-profiles",
          requireRoleProfiles:JSON.parse(exactGitText(env("GITHUB_SHA"),"apps/ulc-linz/appbasis.database.json")).owners.find(x=>x.id==="ulc-linz-lifecycle")?.migrations?.includes(V24_MIGRATION.migrationPath)===true});
        stablePasses=browserVisible?stablePasses+1:0;
        if(stablePasses>=2)break;
      }else stablePasses=0;
    }else stablePasses=0;
    await new Promise(resolve=>setTimeout(resolve,2000));
  }
  must(stablePasses===2,
    "two stable Production LIVE source/auth/route checks not proven; DO NOT rerun");
  await save({...s,phase:"deployed"});
  await journal(s,"live-verified");
  console.log("PERMANENT PROD technical LIVE PASS: canonical canary, P05/Kids JS, "+
    "protected APIs, route ON, source and binding freeze, Stage unchanged; "+
    (s.v28Update?"required source functional acceptance verified before release; Stage mirror separate GO":"operator functional acceptance remains outstanding"));
}
async function record(){
  guard();requireMutationMode();const s=await readState();
  if(recoveryRequested())assertAp18RecoveryState(s,{policySha:env("GITHUB_SHA"),phase:"deployed"});
  else must(!s.recoveryPolicySha,"recovery state outside recovery operator GO");
  must(s.phase==="deployed"&&UUID.test(s.newVersion||""),
    "unverified Permanent production cannot be signed");
  const plan=await sourceAndMainFence(true);await firstAttemptOnly();
  must(plan.v27Phase===s.v27Phase&&plan.v27WorkerSourceSha===s.v27WorkerSourceSha,"V27 receipt lineage drift");
  must(JSON.stringify(plan.v28Update)===JSON.stringify(s.v28Update),"V28 update plan drift");
  must(JSON.stringify(plan.n46GenericCompiled)===JSON.stringify(s.n46GenericCompiled),"N4 generic compiled source drift");
  must(JSON.stringify(plan.v28WorkerFirst)===JSON.stringify(s.v28WorkerFirst),"V28 receipt compiled/review binding drift");
  if(s.v28WorkerFirst||s.v28Update)must(JSON.stringify(plan)===JSON.stringify(s.v28SourcePlan)&&s.v28SourcePlanRunId===env("GITHUB_RUN_ID"),"V28 receipt complete source plan drift");
  await requireV28WriteBoundary(s);
  await requireV28UploadedBytes(s,s.newVersion);
  const [stage,prod,prodBindings,stageBindings,prodCanary]=await Promise.all([
    version(K04_STAGE_WORKER),version(K04_PRODUCTION_WORKER),
    bindings(K04_PRODUCTION_WORKER,s.newVersion),
    bindings(K04_STAGE_WORKER,s.stageVersion),
    canary(K04_PRODUCTION_URL),
  ]);
  assertPermanentAfterDeploy({before:s,after:{
    stageVersion:stage,productionVersion:prod,productionBindings:prodBindings,
    stageBindings},version:s.newVersion,
    mainSha:targetSource(s),canary:prodCanary});
  await assertOriginsStillBound(s);
  if(n46()){
    const c=await loadN46SignedForApply();
    must(c.pins.signerRunId===s.n46SignerRunId&&s.n46Predecessor,"N4 activation lineage missing");
    inspectN46ProviderModules(await readV28VersionModules(s.newVersion),s.newVersion,c);
    await stageN46Receipt(c,s.n46Predecessor,s.newVersion,{v27Phase:s.v27Phase??null,v27WorkerSourceSha:s.v27WorkerSourceSha??null,v28Anchor:s.v28Update?.anchor??null});
    return;
  }
  const body={
    ref:targetSource(s),auto_merge:false,required_contexts:[],
    environment:PERMANENT_EVIDENCE,
    description:"ULC permanent Production-only verified Worker release",
    transient_environment:false,production_environment:true,
    payload:{
      kind:s.recoveryPolicySha?AP18_RECOVERY_KIND:"ulc-permanent-production-worker-live",
      mainSha:targetSource(s),runId:Number(env("GITHUB_RUN_ID")),
      ...(s.recoveryPolicySha?{recoveryPolicySha:s.recoveryPolicySha,originalFailedRunId:AP18_UPLOAD.runId,
        originalArtifactDigest:AP18_UPLOAD.artifactDigest,workerUploads:0,productionTrafficChanges:1}:{}),
      ...(s.v27Phase?{v27WorkerSourceSha:s.v27WorkerSourceSha,v27SchemaAtRelease:s.v27Phase==="pre"?"V26":"V27"}:{}),
      ...(s.v28WorkerFirst?{v28WorkerFirstSourceSha:targetSource(s),v28SchemaAtRelease:"V27",
        v28CheckpointBackupRunId:s.v28Checkpoint.backupRunId,v28CheckpointRestoreRunId:s.v28Checkpoint.restoreRunId,
        v28CompiledReviewHead:s.v28WorkerFirst.compiled.reviewHead,v28CompiledJsFileSha256:s.v28WorkerFirst.compiled.candidateJsFileSha256,
        v28RecoveryScopeSha256:s.v28WorkerFirst.scopeSha256,allowsMigration:false,allowsLegacyRollback:false}:{}),
      ...(s.v28Update?{v28WorkerFirstSourceSha:s.v28Update.anchor.actualLiveSource,v28SchemaAtRelease:"V28",
        v28SchemaReceiptId:s.v28Update.anchor.schemaReceiptId,v28CheckpointBackupRunId:s.v28Checkpoint.backupRunId,
        v28CheckpointRestoreRunId:s.v28Checkpoint.restoreRunId,v28CompiledReviewHead:s.v28Update.compiled.reviewHead,
        v28CompiledJsFileSha256:s.v28Update.compiled.candidateJsFileSha256,allowsMigration:false,allowsLegacyRollback:false}:{}),
      priorProductionVersion:s.productionVersion,
      productionVersion:s.newVersion,stageVersion:s.stageVersion,
      stageUnchanged:true,sourceReviewedSha:s.reviewedSourceSha,
      sourceMode:"canonical-protected-one-worker",
      bundleDigest:s.bundleDigest,existingBackupRunId:s.backupRunId,
      databaseWrites:0,roleChanges:0,secretChanges:0,
      prodIngressWorkersDev:true,stageTrafficChanges:0,
      pending:s.v28Update?"Stage mirror separate GO":"Production user functional acceptance; Stage mirror separate GO",
    },
  };
  const receipt=await github("/deployments",{method:"POST",body});
  must(Number.isSafeInteger(receipt?.id)&&receipt.id>0&&
    receipt.sha===targetSource(s)&&
    receipt.environment===PERMANENT_EVIDENCE,
    "Permanent production receipt mutation failed");
  await github("/deployments/"+receipt.id+"/statuses",{
    method:"POST",body:{state:"success",auto_inactive:false,
      description:"Permanent Production-only technical LIVE PASS; awaiting Fachabnahme",
      environment_url:K04_PRODUCTION_URL},
  });
  await journal({...s,receiptId:receipt.id},"receipt-signed");
  console.log("PERMANENT PRODUKTION WORKER VERIFIED "+JSON.stringify({
    newProductionVersion:s.newVersion,
    priorProductionVersion:s.productionVersion,
    stageUnchanged:true,bundleDigest:s.bundleDigest,
    receiptId:receipt.id,backupRunId:s.backupRunId,
    databaseWrites:0,pending:"User Production Functional Acceptance",
  }));
}
// Receipt-only policy admission: a single, exactly reviewed non-runtime
// squash immediately after the actually deployed source. It can never
// grant a new release on its own.
async function verifyAp18RecoveryPolicy(sha){
  must(SHA.test(sha||"")&&sha!==AP18_UPLOAD.sourceSha,"invalid recovery policy SHA");
  const linked=await github("/commits/"+sha+"/pulls?per_page=100");
  must(Array.isArray(linked)&&linked.length===1&&linked[0].merge_commit_sha===sha,"unique merged AP18 recovery PR required");
  const pr=await github("/pulls/"+linked[0].number);
  const changes=readChangedPaths(AP18_UPLOAD.sourceSha+".."+sha);
  const parents=git("rev-list","--parents","-n","1",sha).split(/\s+/);
  const [reviews,comments,issueComments,branchPrs]=await Promise.all([
    github("/pulls/"+pr.number+"/reviews?per_page=100"),
    github("/pulls/"+pr.number+"/comments?per_page=100"),
    github("/issues/"+pr.number+"/comments?per_page=100"),
    github("/pulls?state=all&head="+encodeURIComponent("martinirrgeher-cloud:"+AP18_RECOVERY_BRANCH)+"&per_page=100"),
  ]);
  must(branchPrs.length===1&&branchPrs[0].number===pr.number&&branchPrs[0].head?.sha===pr.head.sha,"unique recovery branch PR required");
  const configs={ci:"ci.yml",risk:"appbasis-release-v2-policy.yml",policy:"ulc-linz-production-only-source-policy.yml"};
  const checks=Object.fromEntries(await Promise.all(Object.entries(configs).map(async([key,file])=>{
    const inventory=await github("/actions/workflows/"+file+"/runs?event=pull_request&head_sha="+pr.head.sha+"&per_page=100&page=1");
    must(inventory.total_count===1&&inventory.workflow_runs?.length===1,"exact recovery PR check inventory required");
    const jobs=await github("/actions/runs/"+inventory.workflow_runs[0].id+"/jobs?per_page=100&page=1");
    return [key,{inventory,jobs}];
  })));
  const prGates=verifyV2PRGates({pr,checks,requirePolicy:true,branchPrs});
  const review=verifyV2SourceChainReview({pr,reviews,comments,issueComments});
  const treeVerified=verifyAdditiveSourceTree({prNumber:pr.number,reviewHead:pr.head.sha,mergedSha:sha,previousSha:AP18_UPLOAD.sourceSha,files:changes});
  const mainCI=Boolean(await verifyGreenMainCI({repo:env("GITHUB_REPOSITORY"),sha,token:env("GH_TOKEN")}));
  const policy=await github("/actions/workflows/ulc-linz-production-only-source-policy.yml/runs?event=push&head_sha="+sha+"&per_page=100&page=1");
  const run=policy?.workflow_runs?.[0];
  must(policy?.total_count===1&&policy.workflow_runs.length===1&&run.head_sha===sha&&run.head_branch==="main"&&run.event==="push"&&run.status==="completed"&&run.conclusion==="success"&&run.run_attempt===1&&run.path===".github/workflows/ulc-linz-production-only-source-policy.yml","recovery Main Source-Policy not green");
  const jobs=await github("/actions/runs/"+run.id+"/jobs?per_page=100&page=1");
  const j=jobs?.jobs?.[0];
  const sourcePolicyCI=jobs?.total_count===1&&jobs.jobs.length===1&&j.name==="source-policy-no-provider"&&j.run_id===run.id&&j.run_attempt===1&&j.status==="completed"&&j.conclusion==="success";
  assertAp18RecoveryPolicy({sha,parents,pr,changes,treeVerified,prGates,review,mainCI,sourcePolicyCI,
    originalTree:git("rev-parse",AP18_UPLOAD.sourceSha+"^{tree}"),
    appTreeUnchanged:git("rev-parse",sha+":apps/ulc-linz")===AP18_APP_TREE});
  return true;
}
async function ap18OriginalEvidence(){
  const p=AP18_UPLOAD;
  const [run,jobs,artifact]=await Promise.all([
    github("/actions/runs/"+p.runId),github("/actions/runs/"+p.runId+"/jobs?per_page=100&page=1"),
    github("/actions/artifacts/"+p.artifactId),
  ]);
  assertAp18OriginalRun({run,jobs,artifact});
  return artifact;
}
async function readAp18UploadedBindings(){
  const p=AP18_UPLOAD,current=await cf("/workers/scripts/"+K04_PRODUCTION_WORKER+"/versions/"+p.version);
  must(current?.result?.id===p.version,"AP18 uploaded version identity not returned");
  return normalizeK04LiveWorkerBindings(current);
}
async function recoveryPrepare(){
  guard();must(recoveryRequested(),"AP18 recovery GO required");
  const s=await readState(),p=AP18_UPLOAD;
  assertAp18RecoveryState(s,{policySha:env("GITHUB_SHA"),phase:"preflight"});
  await liveFence(s);
  const artifact=await ap18OriginalEvidence();
  const response=await fetch("https://api.github.com/repos/"+env("GITHUB_REPOSITORY")+
    "/actions/artifacts/"+p.artifactId+"/zip",{headers:{Authorization:"Bearer "+env("GH_TOKEN"),
      Accept:"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28"},
      redirect:"follow",signal:AbortSignal.timeout(30000)});
  must(response.ok,"AP18 original artifact download failed");
  const bytes=Buffer.from(await response.arrayBuffer());
  must(bytes.length===artifact.size_in_bytes&&"sha256:"+createHash("sha256").update(bytes).digest("hex")===p.artifactDigest,"AP18 archive digest mismatch");
  const zip=join(DIR,"ap18-original.zip");
  try{
    await writeFile(zip,bytes,{flag:"wx",mode:0o600});
    must(runCommandZip(zip,"-Z1").trim()==="recovery-journal.json","unexpected AP18 archive member");
    assertAp18UploadJournal(JSON.parse(runCommandZip(zip,"-p","recovery-journal.json")));
  }finally{await rm(zip,{force:true});}
  // Both the original uploaded-only journal and current exact Worker version
  // are required. No substitute version, no retry after a missing readback.
  assertPermanentNewBindings({before:s.productionBindings,after:await readAp18UploadedBindings(),buildSha:p.sourceSha});
  const recovered={...s,newVersion:p.version,bundleDigest:p.bundleDigest,originalUploadVerified:true,phase:"uploaded"};
  assertAp18RecoveryState(recovered,{policySha:env("GITHUB_SHA"),phase:"uploaded"});
  await save(recovered);
  await journal(recovered,"uploaded");
  console.log("AP18 existing upload and original journal verified: no new Worker upload or traffic switch");
}
async function verifyReconciliationPolicy(sha){
  const linked=await github("/commits/"+sha+"/pulls?per_page=100");
  must(Array.isArray(linked)&&linked.length===1&&linked[0].merge_commit_sha===sha,"unique merged reconciliation PR required");
  const pr=await github("/pulls/"+linked[0].number);
  const changes=readChangedPaths(AP51_LIVE.sourceSha+".."+sha);
  const parents=git("rev-list","--parents","-n","1",sha).split(/\s+/);
  const [reviews,comments,issueComments,branchPrs]=await Promise.all([
    github("/pulls/"+pr.number+"/reviews?per_page=100"),
    github("/pulls/"+pr.number+"/comments?per_page=100"),
    github("/issues/"+pr.number+"/comments?per_page=100"),
    github("/pulls?state=all&head="+encodeURIComponent("martinirrgeher-cloud:"+pr.head.ref)+"&per_page=100&page=1"),
  ]);
  const configs={ci:"ci.yml",risk:"appbasis-release-v2-policy.yml",policy:"ulc-linz-production-only-source-policy.yml"};
  const checks=Object.fromEntries(await Promise.all(Object.entries(configs).map(async([key,file])=>{
    const inventory=await github("/actions/workflows/"+file+"/runs?event=pull_request&head_sha="+pr.head.sha+"&per_page=100&page=1");
    must(inventory.total_count===1&&inventory.workflow_runs?.length===1,"exact reconciliation PR check inventory required");
    const jobs=await github("/actions/runs/"+inventory.workflow_runs[0].id+"/jobs?per_page=100&page=1");
    return [key,{inventory,jobs}];
  })));
  const prGates=verifyV2PRGates({pr,checks,requirePolicy:true,branchPrs});
  const review=verifyV2SourceChainReview({pr,reviews,comments,issueComments});
  const treeVerified=verifyAdditiveSourceTree({prNumber:pr.number,reviewHead:pr.head.sha,mergedSha:sha,previousSha:AP51_LIVE.sourceSha,files:changes});
  const mainCI=Boolean(await verifyGreenMainCI({repo:env("GITHUB_REPOSITORY"),sha,token:env("GH_TOKEN")}));
  assertReconcilePolicy({sha,parents,pr,changes,treeVerified,prGates,review,mainCI});
  if(sha===AP12_HISTORY[0].merge){
    verifyAp12Segment(AP12_HISTORY[0],{pr,previousSha:AP51_LIVE.sourceSha,changes,
      tree:git("rev-parse",sha+"^{tree}"),verifiedSourceTree:treeVerified,
      verifiedPRGates:prGates,verifiedMainCI:mainCI,verifiedReview:review,policyRequired:true});
  }
  return true;
}
async function readReconcileJournal(){
  const p=AP51_LIVE;
  const [run,jobs,artifact]=await Promise.all([
    github("/actions/runs/"+p.originalRunId),
    github("/actions/runs/"+p.originalRunId+"/jobs?per_page=100&page=1"),
    github("/actions/artifacts/"+p.artifactId),
  ]);
  assertReconcileOriginalRun({run,jobs,artifact});
  const response=await fetch("https://api.github.com/repos/"+env("GITHUB_REPOSITORY")+
    "/actions/artifacts/"+p.artifactId+"/zip",{headers:{Authorization:"Bearer "+env("GH_TOKEN"),
      Accept:"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28"},
      redirect:"follow",signal:AbortSignal.timeout(30000)});
  must(response.ok,"original recovery artifact download failed");
  const bytes=Buffer.from(await response.arrayBuffer());
  must(bytes.length===artifact.size_in_bytes&&"sha256:"+createHash("sha256").update(bytes).digest("hex")===p.artifactDigest,
    "original recovery artifact archive digest differs");
  await mkdir(DIR,{recursive:true,mode:0o700});
  const zip=join(DIR,"reconcile-original.zip");
  try{
    await writeFile(zip,bytes,{mode:0o600});
    must(runCommandZip(zip,"-Z1").trim()==="recovery-journal.json","unexpected archive member");
    const journal=JSON.parse(runCommandZip(zip,"-p","recovery-journal.json"));
    assertReconcileJournal(journal);
  }finally{await rm(zip,{force:true});}
}
function runCommandZip(path,flag,member){
  return run("unzip",[flag,path,...(member?[member]:[])],{timeout:10000});
}
async function reconcileLiveSnapshot(){
  const p=AP51_LIVE;
  const [prodTraffic,stageTraffic,stageWorker,productionWorker,stageBindings,productionBindings,oldBindings,prodCanary]=await Promise.all([
    cf("/workers/scripts/"+K04_PRODUCTION_WORKER+"/deployments"),
    cf("/workers/scripts/"+K04_STAGE_WORKER+"/deployments"),
    worker(K04_STAGE_WORKER),worker(K04_PRODUCTION_WORKER),
    bindings(K04_STAGE_WORKER,p.stageVersion),bindings(K04_PRODUCTION_WORKER,p.productionVersion),
    bindings(K04_PRODUCTION_WORKER,p.priorProductionVersion),canary(K04_PRODUCTION_URL),
  ]);
  assertReconcileTraffic({production:prodTraffic,stage:stageTraffic});
  const stageVersion=trafficVersion(stageTraffic),productionVersion=trafficVersion(prodTraffic);
  assertPermanentLiveBaseline({plan:{baseline:{sourceSha:p.sourceSha,productionVersion:p.productionVersion}},
    stageWorker,productionWorker,stageVersion,productionVersion,stageBindings,productionBindings,prodCanary});
  assertPermanentAfterDeploy({before:{stageVersion:p.stageVersion,productionVersion:p.priorProductionVersion,stageBindings,productionBindings:oldBindings},
    after:{stageVersion,productionVersion,stageBindings,productionBindings},version:p.productionVersion,mainSha:p.sourceSha,canary:prodCanary});
  const ids=[...["HYPERDRIVE","SECURITY_LOG_HYPERDRIVE"].map(n=>stageBindings.find(x=>x.name===n)?.id),
    ...["HYPERDRIVE","SECURITY_LOG_HYPERDRIVE"].map(n=>productionBindings.find(x=>x.name===n)?.id)];
  must(ids.every(x=>typeof x==="string"&&x.length>0)&&new Set(ids).size===4,"four exact Hyperdrives required");
  const origins=await Promise.all(ids.map(id=>cf("/hyperdrive/configs/"+id)));
  const stageOrigins=origins.slice(0,2).map(providerOrigin),productionOrigins=origins.slice(2).map(providerOrigin);
  assertPermanentStageOriginIsolation({stageBindings,productionBindings,stageOrigins,productionOrigins});
  assertT54ProductionHyperdriveReadback({applicationResponse:origins[2],securityLogResponse:origins[3],
    applicationUrl:env("ULC_LINZ_PRODUCTION_DATABASE_URL"),securityLogUrl:env("ULC_LINZ_SECURITY_LOG_INGEST_DATABASE_URL"),
    applicationId:ids[2],securityLogId:ids[3]});
  return {stageVersion,productionVersion,stageBindings,productionBindings,stageOrigins,productionOrigins,prodCanary};
}
async function reconcileProof(){
  assertReconcileOperator(process.env);
  const p=AP51_LIVE,sha=env("GITHUB_SHA");
  must(git("rev-parse","HEAD")===sha&&git("status","--porcelain")===""&&
    (await github("/branches/main"))?.commit?.sha===sha,"reconciliation checkout/main drift");
  await verifyReconciliationPolicy(sha);
  // Prove the original exact five-squash source independently against the
  // last genuine signed V23 release. A new/partial receipt is a STOP.
  const original=await automaticV2Plan(p.sourceSha);
  must(original.reviewed.sourceSha===p.sourceSha&&original.reviewed.reviewHeadSha===p.reviewedHead&&
    original.baseline.deploymentReceiptId===p.priorReceiptId&&original.baseline.sourceSha===p.priorSourceSha&&
    original.baseline.productionVersion===p.priorProductionVersion&&original.sourceMode===V24_BOOTSTRAP_MODE&&
    JSON.stringify(original.additiveMigration)===JSON.stringify(V24_MIGRATION),"original reviewed release or prior receipt differs");
  await readReconcileJournal();
  const [backupRun,backupJobs]=await Promise.all([github("/actions/runs/"+p.backupRunId),github("/actions/runs/"+p.backupRunId+"/jobs?per_page=100&page=1")]);
  must(isV24BackupCandidate(backupRun)&&verifyT41EncryptedBackupJobs({run:backupRun,jobs:backupJobs}).encryptedR2BackupVerified===true,"original release backup not verified");
  const freshBackup=await recentBackup({v24:true});
  authSecret();
  const db=await dbReadOnly({additiveMigration:V24_MIGRATION});
  must(db.tableCount===76&&db.additiveMigrationVerified===true,"V24 live DB evidence missing");
  const before=await reconcileLiveSnapshot();
  must(await protectedHttp(K04_PRODUCTION_URL,{expectNew:true,requireVideoLab:true,requireRoleProfiles:true}),"first strict LIVE browser/API check failed");
  await new Promise(resolve=>setTimeout(resolve,3000));
  const after=await reconcileLiveSnapshot();
  assertPermanentImmutableLive({before,after});
  must(await protectedHttp(K04_PRODUCTION_URL,{expectNew:true,requireVideoLab:true,requireRoleProfiles:true}),"second strict LIVE browser/API check failed");
  assertPermanentImmutableLive({before:after,after:await reconcileLiveSnapshot()});
  must((await github("/branches/main"))?.commit?.sha===sha,"main drift before receipt");
  const history=await github("/deployments?environment="+encodeURIComponent(PERMANENT_EVIDENCE)+"&per_page=1&page=1");
  must(Array.isArray(history)&&history.length===1&&history[0].id===p.priorReceiptId,"receipt baseline changed; no duplicate or partial receipt retry");
  console.log("AP5.1 exact already deployed Worker, 2 strict LIVE API/browser passes, V24 DB, source, original artifact, auth, backup, Stage and origins verified; no provider writes");
  return freshBackup;
}
async function reconcileCheck(){await reconcileProof();}
async function reconcileRecord(){
  const freshBackup=await reconcileProof(),p=AP51_LIVE;
  // The only write in this entire workflow is a new GitHub evidence
  // record for the actual deployed source, never the tooling-only SHA.
  const receipt=await github("/deployments",{method:"POST",body:{
    ref:p.sourceSha,auto_merge:false,required_contexts:[],environment:PERMANENT_EVIDENCE,
    description:"AP5.1 exact already deployed Worker; verified receipt-only reconciliation",transient_environment:false,production_environment:true,
    payload:{kind:RECONCILE_KIND,mainSha:p.sourceSha,runId:Number(env("GITHUB_RUN_ID")),
      reconciliationSourceSha:env("GITHUB_SHA"),priorProductionVersion:p.priorProductionVersion,
      productionVersion:p.productionVersion,stageVersion:p.stageVersion,stageUnchanged:true,
      sourceReviewedSha:p.reviewedHead,bundleDigest:p.bundleDigest,existingBackupRunId:p.backupRunId,reconciliationBackupRunId:freshBackup,
      originalFailedRunId:p.originalRunId,originalArtifactDigest:p.artifactDigest,originalDeploymentId:p.deploymentId,priorReceiptId:p.priorReceiptId,
      databaseWrites:0,roleChanges:0,secretChanges:0,stageTrafficChanges:0,workerUploads:0,productionTrafficChanges:0,prodIngressWorkersDev:true,
      pending:"Operator Fachabnahme 10/10 PASS; Stage mirror separate GO"},
  }});
  must(Number.isSafeInteger(receipt?.id)&&receipt.id>0&&receipt.sha===p.sourceSha&&receipt.environment===PERMANENT_EVIDENCE&&receipt.creator?.login==="github-actions[bot]","receipt-only evidence creation failed");
  await github("/deployments/"+receipt.id+"/statuses",{method:"POST",body:{state:"success",auto_inactive:false,
    description:"AP5.1 existing Production Worker verified LIVE (receipt only)",environment_url:K04_PRODUCTION_URL}});
  console.log("AP5.1 RECEIPT ONLY SIGNED "+JSON.stringify({receiptId:receipt.id,sourceSha:p.sourceSha,productionVersion:p.productionVersion,reconciliationSourceSha:env("GITHUB_SHA"),providerWrites:0}));
}
// AP24: distinct one-shot schema activation on the exact signed Worker-first
// receipt. No new Worker build, upload, traffic, role or secret change.
async function readV28MigrationPolicy(){
  assertV28MigrationOperator(process.env);
  const sha=env("GITHUB_SHA"),previousSha=V28_MIGRATION_BASE.sourceSha;
  must(git("rev-parse","HEAD")===sha&&git("status","--porcelain")===""&&
    git("show","-s","--format=%P",sha)===previousSha&&
    (await github("/branches/main"))?.commit?.sha===sha,"V28 migration policy must be one clean squash after the signed Worker");
  const files=readChangedPaths(previousSha+".."+sha);
  assertV28MigrationPaths(files);
  must(classifyReleaseChanges(files,{baseSha:previousSha,headSha:sha}).risk==="CRITICAL","V28 migration policy must be critical");
  const associated=await github("/commits/"+sha+"/pulls?per_page=100");
  must(Array.isArray(associated)&&associated.length<100,"migration PR inventory unavailable");
  const matches=associated.filter(p=>p.merge_commit_sha===sha&&p.merged_at);
  must(matches.length===1,"migration policy must be a single merged PR");
  const pr=await github("/pulls/"+matches[0].number);
  must(pr.merged===true&&pr.merge_commit_sha===sha&&pr.head?.ref==="ap24-v28-migration-controller"&&
    pr.base?.ref==="main"&&pr.head.repo?.full_name===env("GITHUB_REPOSITORY")&&
    pr.head.repo?.owner?.login==="martinirrgeher-cloud","wrong migration controller PR");
  const [reviews,comments,issueComments,branchPrs]=await Promise.all([
    github("/pulls/"+pr.number+"/reviews?per_page=100"),github("/pulls/"+pr.number+"/comments?per_page=100"),
    github("/issues/"+pr.number+"/comments?per_page=100"),
    github("/pulls?state=all&head="+encodeURIComponent("martinirrgeher-cloud:"+pr.head.ref)+"&per_page=100&page=1")
  ]);
  const configs={ci:"ci.yml",risk:"appbasis-release-v2-policy.yml",policy:"ulc-linz-production-only-source-policy.yml",canonical:"ulc-linz-k03c-canonical-build.yml"};
  const checks=Object.fromEntries(await Promise.all(Object.entries(configs).map(async ([key,file])=>{
    const inventory=await github("/actions/workflows/"+file+"/runs?event=pull_request&head_sha="+pr.head.sha+"&per_page=100&page=1");
    must(inventory?.total_count===1&&inventory.workflow_runs?.length===1,"migration PR CI inventory drift: "+key);
    const jobs=await github("/actions/runs/"+inventory.workflow_runs[0].id+"/jobs?per_page=100&page=1");
    return [key,{inventory,jobs}];
  })));
  const verifiedPRGates=verifyV2PRGates({pr,checks,requirePolicy:true,requireCanonical:true,branchPrs});
  must(verifiedPRGates&&await verifyGreenMainCI({repo:env("GITHUB_REPOSITORY"),sha,token:env("GH_TOKEN")}),"migration policy CI not green");
  const mainPolicy=await github("/actions/workflows/ulc-linz-production-only-source-policy.yml/runs?event=push&head_sha="+sha+"&per_page=100&page=1");
  must(mainPolicy?.total_count===1&&mainPolicy.workflow_runs?.length===1,"migration Main source policy inventory drift");
  const policyRun=mainPolicy.workflow_runs[0];
  must(policyRun.head_sha===sha&&policyRun.head_branch==="main"&&policyRun.event==="push"&&policyRun.run_attempt===1&&
    policyRun.status==="completed"&&policyRun.conclusion==="success","migration Main source policy not green");
  const policyJobs=await github("/actions/runs/"+policyRun.id+"/jobs?per_page=100&page=1");
  must(policyJobs?.total_count===1&&policyJobs.jobs?.length===1&&policyJobs.jobs[0].name==="source-policy-no-provider"&&
    policyJobs.jobs[0].conclusion==="success","migration Main source policy job not green");
  const externalReview=await readExternalReviewEvidence({pr,previousSha,mergedSha:sha,files,issueComments,verifiedPRGates});
  must(verifyOwnerConfirmedReview({pr,previousSha,mergedSha:sha,issueComments,evidence:externalReview})&&
    verifyV2SourceChainReview({pr,reviews,comments,issueComments,externalReview,previousSha,mergedSha:sha}),"migration policy independent review/owner pin missing");
  return {sha,reviewHead:pr.head.sha,prNumber:pr.number};
}
async function migrationLiveProof(){
  const b=V28_MIGRATION_BASE;
  const receipts=await github("/deployments?environment="+encodeURIComponent(PERMANENT_EVIDENCE)+"&per_page=1&page=1");
  must(Array.isArray(receipts)&&receipts.length===1,"latest Worker receipt missing");
  const receipt=receipts[0],payload=typeof receipt.payload==="string"?JSON.parse(receipt.payload):receipt.payload;
  const compiled=assertV28MigrationReceipt({receipt,payload});
  const plan={baseline:{sourceSha:b.sourceSha,productionVersion:b.productionVersion,
    deploymentReceiptId:b.receiptId,runId:b.runId,environment:PERMANENT_EVIDENCE}};
  const live=await liveSnapshot(plan);
  must(live.stageVersion===b.stageVersion,"Stage changed since signed Worker-first receipt");
  assertV28UploadedVersion({response:await readV28VersionModules(live.productionVersion),versionId:live.productionVersion,compiled});
  return {plan,live};
}
async function migrateV28(){
  assertV28MigrationOperator(process.env);
  const policy=await readV28MigrationPolicy(),b=V28_MIGRATION_BASE;
  await firstAttemptOnly();
  const receipts=await github("/deployments?environment="+encodeURIComponent(V28_MIGRATION_ENV)+"&per_page=1&page=1");
  must(Array.isArray(receipts)&&receipts.length===0,"V28 migration receipt already exists; no retry");
  requireCurrentProviderEvidence("V28 migration");authSecret();
  const {plan,live}=await migrationLiveProof();
  const checkpoint=await requireV28CheckpointEvidence();
  must(checkpoint.sourceSha===policy.sha&&checkpoint.restoredTables===81,"fresh policy-specific checkpoint required");
  const db=await dbReadOnly({ap18V26:true,ap13:true,v27Phase:"post",v28WorkerFirst:true});
  must(db.tableCount===81,"V28 migration requires V27");
  await requireV28PredecessorSchema();
  await protectedHttp(K04_PRODUCTION_URL);
  const ids=[live.productionBindings.find(x=>x.name==="HYPERDRIVE")?.id,live.productionBindings.find(x=>x.name==="SECURITY_LOG_HYPERDRIVE")?.id];
  const [app,audit]=await Promise.all(ids.map(id=>cf("/hyperdrive/configs/"+id)));
  assertT54ProductionHyperdriveReadback({applicationResponse:app,securityLogResponse:audit,
    applicationUrl:env("ULC_LINZ_PRODUCTION_DATABASE_URL"),securityLogUrl:env("ULC_LINZ_SECURITY_LOG_INGEST_DATABASE_URL"),applicationId:ids[0],securityLogId:ids[1]});
  const retention=await resolveRetentionBindings({applicationUrl:env("ULC_LINZ_PRODUCTION_DATABASE_URL"),
    retentionUrl:env("ULC_LINZ_PROTECTED_RETENTION_DATABASE_URL"),accountId:env("CLOUDFLARE_ACCOUNT_ID"),apiToken:env("CLOUDFLARE_API_TOKEN")});
  must(retention.runtimeRole===V27_ROLES.runtimeRole&&retention.applicationId===ids[0]&&retention.retentionId!==ids[1],"protected retention origin drift");
  const retained=createPostgresDatabase(env("ULC_LINZ_PROTECTED_RETENTION_DATABASE_URL"));
  try{await retained.client.begin(async tx=>{
    await tx.unsafe("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY");
    const rows=await tx.unsafe("SELECT current_database() AS database, current_user AS role, session_user AS login");
    must(rows.length===1&&rows[0].database==="neondb"&&rows[0].role===V27_ROLES.retentionRole&&rows[0].login===V27_ROLES.retentionRole,"protected retention login drift");
  });}finally{await retained.client.end().catch(()=>{});}
  // Recheck the live version, origin and the same fresh checkpoint immediately
  // before the sole write. Reserve time/quota for the subsequent signed receipt.
  const current=await migrationLiveProof();
  assertPermanentImmutableLive({before:live,after:current.live});
  await assertOriginsStillBound(live);
  await requireV28CheckpointEvidence(checkpoint);
  must(verifyT41ExactProductionUrls({applicationUrl:env("ULC_LINZ_PRODUCTION_DATABASE_URL"),
    migrationUrl:env("ULC_LINZ_PRODUCTION_MIGRATION_DATABASE_URL"),securityLogUrl:env("ULC_LINZ_SECURITY_LOG_INGEST_DATABASE_URL")}).exactProductionOriginVerified===true,"migration origin drift");
  const rate=await get("https://api.github.com/rate_limit",env("GH_TOKEN"));
  must(Number.isSafeInteger(rate?.resources?.core?.remaining)&&rate.resources.core.remaining>=64,"insufficient API budget before migration");
  must((await github("/branches/main"))?.commit?.sha===policy.sha&&git("status","--porcelain")==="","main or checkout drift before migration");
  const owner=createPostgresDatabase(env("ULC_LINZ_PRODUCTION_MIGRATION_DATABASE_URL"));
  let transactionProof;
  console.log("V28 MIGRATION TRANSACTION STARTED "+JSON.stringify({policySha:policy.sha,workerReceiptId:b.receiptId,runId:Number(env("GITHUB_RUN_ID"))}));
  try{
    transactionProof=await owner.client.begin(async tx=>{
      await tx.unsafe("SET TRANSACTION ISOLATION LEVEL SERIALIZABLE, READ WRITE");
      const login=await tx.unsafe("SELECT current_database()='neondb' AND current_user='neondb_owner' AND session_user=current_user AS ready");
      must(login.length===1&&login[0].ready===true,"exact production owner login required");
      return applyV28MigrationInTransaction(tx,{databaseName:"neondb"});
    });
  }catch(error){
    console.error("V28 MIGRATION TRANSACTION OUTCOME NOT CONFIRMED; DO NOT RETRY; READ-ONLY STATE RECONCILIATION REQUIRED");
    throw Error("V28 transaction did not return a confirmed commit; code="+(/^[A-Z0-9]{5}$/.test(error?.code||"")?error.code:"UNKNOWN"));
  }finally{await owner.client.end().catch(()=>{});}
  console.log("V28 MIGRATION COMMITTED "+JSON.stringify(transactionProof));
  // Once committed, any later failure means a committed migration with
  // incomplete evidence. Never retry SQL or silently return to V27.
  const runtime=createPostgresDatabase(env("ULC_LINZ_PRODUCTION_DATABASE_URL"));
  try{await runtime.client.begin(async tx=>{
    await tx.unsafe("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY");
    await assertV28RuntimePost(tx);
  });}finally{await runtime.client.end().catch(()=>{});}
  const after=await migrationLiveProof();
  assertPermanentImmutableLive({before:live,after:after.live});
  await assertOriginsStillBound(live);
  must(await protectedHttp(K04_PRODUCTION_URL,{expectNew:true,requireVideoLab:true,requireRoleProfiles:true,requireAp18:true}),"post-migration live HTTP probe failed");
  must((await github("/branches/main"))?.commit?.sha===policy.sha,"main drift after committed migration");
  const signed=await github("/deployments",{method:"POST",body:{
    ref:policy.sha,auto_merge:false,required_contexts:[],environment:V28_MIGRATION_ENV,
    description:"ULC V28 verified atomic schema activation only",transient_environment:false,production_environment:true,
    payload:{kind:"ulc-v28-schema-migration",policySha:policy.sha,policyReviewedHead:policy.reviewHead,
      policyPr:policy.prNumber,runId:Number(env("GITHUB_RUN_ID")),workerSourceSha:b.sourceSha,workerReceiptId:b.receiptId,
      productionVersion:b.productionVersion,stageVersion:b.stageVersion,backupRunId:checkpoint.backupRunId,
      restoreRunId:checkpoint.restoreRunId,restoreProofSha256:checkpoint.restoreProofSha256,
      ...transactionProof,status:"committed-runtime-verified",schema:"V28",aclChanges:true,workerUploads:0,trafficChanges:0,roleChanges:0,
      secretChanges:0,fullErasureVerified:false,allowsLegacyRollback:false,allowsRestorePromotion:false,allowsRelease:false,
      pending:"V28 functional acceptance and post-migration K2 backup/restore"}
  }});
  must(Number.isSafeInteger(signed?.id)&&signed.id>0&&signed.sha===policy.sha&&signed.environment===V28_MIGRATION_ENV&&signed.creator?.login==="github-actions[bot]","committed migration receipt creation failed");
  await github("/deployments/"+signed.id+"/statuses",{method:"POST",body:{state:"success",auto_inactive:false,
    description:"ULC V28 committed and live runtime verified",environment_url:K04_PRODUCTION_URL}});
  console.log("V28 MIGRATION RECEIPT SIGNED "+JSON.stringify({receiptId:signed.id,policySha:policy.sha,workerReceiptId:b.receiptId,postTables:82,workerUploads:0,trafficChanges:0}));
}
// Read-only final fence: the archived bytes must still describe the live system.
async function assertN46FinalLivePublication(s,c,{native}){
  await requireV28UploadedBytes(s,s.newVersion);
  inspectN46ProviderModules(await readV28VersionModules(s.newVersion),s.newVersion,c);
  if(native){
    await requireV28WriteBoundary(s);
    await verifyN46PostActivation(c,s.newVersion);
  }
  const [stage,prod,prodBindings,stageBindings,prodCanary]=await Promise.all([
    version(K04_STAGE_WORKER),version(K04_PRODUCTION_WORKER),
    bindings(K04_PRODUCTION_WORKER,s.newVersion),bindings(K04_STAGE_WORKER,s.stageVersion),
    canary(K04_PRODUCTION_URL),
  ]);
  assertPermanentAfterDeploy({before:s,after:{stageVersion:stage,productionVersion:prod,
    productionBindings:prodBindings,stageBindings},version:s.newVersion,mainSha:targetSource(s),canary:prodCanary});
  await assertOriginsStillBound(s);
  must((await github("/branches/main"))?.commit?.sha===env("GITHUB_SHA"),"N4 final publication main drift");
}
async function publishN46Receipt(){
  guard();must(n46()?.mode==="apply","N4 apply only");const s=await readState();
  must(s.phase==="deployed"&&s.n46Predecessor,"N4 verified activation missing");
  await sourceAndMainFence(true);await firstAttemptOnly();
  await requireV28WriteBoundary(s);await requireV28UploadedBytes(s,s.newVersion);
  const final=await readN46RetainedReceipt();
  must(JSON.stringify(final.predecessor)===JSON.stringify(s.n46Predecessor)&&final.c.pins.signerRunId===s.n46SignerRunId,"N4 receipt state drift");
  inspectN46ProviderModules(await readV28VersionModules(s.newVersion),s.newVersion,final.c);
  await verifyN46PostActivation(final.c,s.newVersion);
  await assertOriginsStillBound(s);
  const v=await commitProtectedFinalCutover({inputs:final.c,predecessor:final.predecessor,receiptBytes:final.receiptBytes,receiptBundleBytes:final.receiptBundleBytes,receiptPackageSha256:final.receiptPackageSha256});
  must(v.signatureVerified&&v.receipt.activeWorkerVersion===s.newVersion,"N4 signed final receipt missing");
  const archive=await retainN46DurableReceipt({raw:final.rawPackage,expected:{sourceSha:v.receipt.sourceSha,runId:v.receipt.runId,jobId:final.receiptJobId,
    anchorSha256:final.c.intent.legacyAnchorSha256,receiptSha256:v.receiptSha256,receiptPackageSha256:final.receiptPackageSha256,cutoverSha256:v.cutoverSha256}});
  must(archive.archiveVerified===true,"N4 durable receipt archive missing");
  await firstAttemptOnly();
  await sourceAndMainFence(true);
  await assertN46FinalLivePublication(s,final.c,{native:false});
  const body={ref:env("GITHUB_SHA"),auto_merge:false,required_contexts:[],environment:PERMANENT_EVIDENCE,description:"ULC generic release LIVE verified",
    transient_environment:false,production_environment:true,payload:{kind:"ulc-generic-release-live-v1",receiptSha256:v.receiptSha256,previousReceiptSha256:v.receipt.previousReceiptSha256,
      sourceSha:v.receipt.sourceSha,targetSha256:v.receipt.targetSha256,activeWorkerVersion:v.receipt.activeWorkerVersion,runId:v.receipt.runId,receiptPackageSha256:final.receiptPackageSha256,cutoverSha256:v.cutoverSha256,anchorSha256:final.c.intent.legacyAnchorSha256,signerRunId:final.c.pins.signerRunId,receiptArchiveSha256:archive.receiptArchiveSha256}};
  const row=await github("/deployments",{method:"POST",body});
  must(Number.isSafeInteger(row?.id)&&row.id>0&&row.sha===env("GITHUB_SHA")&&row.environment===PERMANENT_EVIDENCE&&row.creator?.login==="github-actions[bot]","N4 receipt publication unknown");
  // The new deployment is not successful yet. Recheck live after its creation;
  // failure leaves only incomplete evidence, never a successful receipt.
  await assertN46FinalLivePublication(s,final.c,{native:true});
  await github("/deployments/"+row.id+"/statuses",{method:"POST",body:{state:"success",auto_inactive:false,description:"ULC generic release LIVE verified",
    environment_url:K04_PRODUCTION_URL,log_url:"https://github.com/"+env("GITHUB_REPOSITORY")+"/actions/runs/"+env("GITHUB_RUN_ID")}});
  const [latest,statuses]=await Promise.all([github("/deployments?environment="+encodeURIComponent(PERMANENT_EVIDENCE)+"&per_page=1&page=1"),
    github("/deployments/"+row.id+"/statuses?per_page=1&page=1")]);
  const payload=typeof latest?.[0]?.payload==="string"?JSON.parse(latest[0].payload):latest?.[0]?.payload;
  must(latest?.length===1&&latest[0].id===row.id&&JSON.stringify(payload)===JSON.stringify(body.payload)&&statuses?.length===1&&statuses[0].state==="success"&&statuses[0].creator?.login==="github-actions[bot]"&&
    statuses[0].description===body.description&&statuses[0].log_url==="https://github.com/"+env("GITHUB_REPOSITORY")+"/actions/runs/"+env("GITHUB_RUN_ID"),"N4 final publication readback STOP");
  await journal({...s,receiptId:row.id},"receipt-signed");
  console.log("N4_PRODUCTION_GENERIC_RECEIPT_PASS "+JSON.stringify({deploymentId:row.id,receiptSha256:v.receiptSha256,cutoverSha256:v.cutoverSha256,receiptPackageSha256:final.receiptPackageSha256,receiptArchiveSha256:archive.receiptArchiveSha256}));
}
async function cleanup(){
  for(const name of [STAGE_CONFIG,PROD_CONFIG])
    await rm(join(APP,name),{force:true});
  await rm(join(DIR,"auth.json"),{force:true});
  await rm(DIR,{recursive:true,force:true});
  if(n46())cleanupN46Runtime();
}
const modes=Object.freeze({"migrate-v28":migrateV28,preflight,build,upload,"n46-apply-inputs":prepareN46Apply,"n46-seal-receipt":sealN46Receipt,"n46-publish-receipt":publishN46Receipt,"recovery-prepare":recoveryPrepare,deploy,record,cleanup,"reconcile-check":reconcileCheck,"reconcile-record":reconcileRecord});
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const name=process.argv[2];must(Object.hasOwn(modes,name),"unknown mode");
  if(name==="migrate-v28")assertV28MigrationOperator(process.env);
  else if(name==="reconcile-check"||name==="reconcile-record")assertReconcileOperator(process.env);
  else if(name!=="cleanup")guard();
  await modes[name]();
}
