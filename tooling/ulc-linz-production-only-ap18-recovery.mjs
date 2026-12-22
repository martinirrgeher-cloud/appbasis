/** One-time resume of the already uploaded AP18 Worker. No upload permission
 * is inferred from this evidence. The failed run stopped BEFORE traffic; its
 * immutable Actions journal and the live provider readback are both required. */
import {AP18_BASE,AP18_MODE,ap18ExactPaths} from "./ulc-linz-production-only-ap18.mjs";
const SHA=/^[a-f0-9]{40}$/;
const repo="martinirrgeher-cloud/appbasis",actor="martinirrgeher-cloud";
const workflow=".github/workflows/ulc-linz-production-only-release.yml";
const must=(v,m)=>{if(!v)throw Error("AP18 RECOVERY STOP: "+m);};
export const AP18_RECOVERY_KIND="ulc-ap18-existing-upload-live";
export const AP18_RECOVERY_BRANCH="ap18-calendar-recovery";
export const AP18_RECOVERY_PREFIX="ULC-AP18-RECOVERY-APPROVED:";
export const AP18_UPLOAD=Object.freeze({
  sourceSha:"075a9beef4b62bdb83a3372ebf1601b330fc77e9",
  tree:"7e712df8f5ab4b9d5b5fa3514d1d706af25cc084",
  reviewedHead:"717d4670f55aa94fee455ae2d04c894d0d4ccdcd",
  runId:51135964864,jobId:157918787275,artifactId:17580326655,
  artifactDigest:"sha256:e72660d9c46b70a34c8c905beb6a838a1338d4b86a7d3c3c15cde62acddef587",
  previousVersion:"a3efe11d-a003-4878-a76a-3a9d9916979b",
  stageVersion:"b091944a-501b-4518-9ed4-2af0fc432e77",
  version:"cc3c30f9-39e3-4c1b-a1bd-dfd091011d33",
  bundleDigest:"3d7c95b74b1f86bad3b0a40c75179721b410df6b481a726cb2d6ca241095bd3c",
  backupRunId:51032531536,observedAt:"2026-12-22T18:29:07.611Z",
});
const paths=`M .github/workflows/ulc-linz-production-only-release.yml
M tooling/ULC-LINZ-RELEASE.md
A tooling/ulc-linz-production-only-ap18-recovery.mjs
M tooling/ulc-linz-production-only-contract.mjs
M tooling/ulc-linz-production-only-release.mjs
M tooling/ulc-linz-production-only-workflow.test.mjs
M tooling/ulc-linz-release-v2-admission.test.mjs`;
export const AP18_RECOVERY_PATHS=Object.freeze(paths.split("\n").map(x=>Object.freeze({status:x[0],path:x.slice(2)})));
// The caller supplies the actual live baseline from sourceAndMainFence, after
// independent signed-receipt verification (never the receipt-only policy SHA).
// AP18 itself requires V26; all subsequent signed AP18 descendants retain the
// same exact read-only schema/ACL/owner checks, even after an ordinary receipt
// replaces the special recovery receipt. Unknown ancestry must fail closed.
export function requiresAp18V26(plan,mergeBase){
  must(SHA.test(plan?.baseline?.sourceSha||""),"verified live baseline required for V26 selection");
  if(plan.sourceMode===AP18_MODE)return true;
  const ancestor=mergeBase(AP18_UPLOAD.sourceSha,plan.baseline.sourceSha);
  must(SHA.test(ancestor||""),"unambiguous signed baseline ancestry required for V26 selection");
  return ancestor===AP18_UPLOAD.sourceSha;
}
export const isAp18RecoveryGo=(go,sha)=>SHA.test(sha||"")&&go===AP18_RECOVERY_PREFIX+sha&&sha!==AP18_UPLOAD.sourceSha;
export function assertAp18RecoveryPolicy({sha,parents,pr,changes,treeVerified,prGates,review,mainCI,sourcePolicyCI,originalTree,appTreeUnchanged}={}){
  must(SHA.test(sha||"")&&sha!==AP18_UPLOAD.sourceSha&&Array.isArray(parents)&&parents.length===2&&parents[0]===sha&&parents[1]===AP18_UPLOAD.sourceSha&&
    Number.isSafeInteger(pr?.number)&&pr.number>0&&pr.merged===true&&typeof pr.merged_at==="string"&&pr.merge_commit_sha===sha&&pr.base?.ref==="main"&&pr.head?.ref===AP18_RECOVERY_BRANCH&&
    pr.head?.repo?.full_name===repo&&pr.head.repo.owner?.login===actor&&pr.user?.login===actor&&SHA.test(pr.head.sha||"")&&
    ap18ExactPaths(changes,AP18_RECOVERY_PATHS)&&treeVerified===true&&prGates===true&&review===true&&mainCI===true&&sourcePolicyCI===true&&
    originalTree===AP18_UPLOAD.tree&&appTreeUnchanged===true,"exact independently reviewed recovery policy squash required");
  return true;
}
const step=(j,n,prefix,result)=>Array.isArray(j?.steps)&&j.steps.filter(s=>s.number===n&&s.name?.startsWith(prefix)&&s.status==="completed"&&s.conclusion===result).length===1;
export function assertAp18OriginalRun({run,jobs,artifact}={}){
  const p=AP18_UPLOAD,j=jobs?.jobs?.[0];
  must(run?.id===p.runId&&run.head_sha===p.sourceSha&&run.head_branch==="main"&&run.repository?.full_name===repo&&run.actor?.login===actor&&run.path===workflow&&
    run.event==="workflow_dispatch"&&run.run_attempt===1&&run.status==="completed"&&run.conclusion==="failure"&&
    jobs?.total_count===1&&jobs.jobs?.length===1&&j?.id===p.jobId&&j.run_id===p.runId&&j.head_sha===p.sourceSha&&
    j.name==="production-only-worker"&&j.run_attempt===1&&j.status==="completed"&&j.conclusion==="failure"&&
    step(j,2,"Require independent Production GO","success")&&step(j,6,"Offline Admission","success")&&
    step(j,7,"READ-ONLY live Production","success")&&step(j,8,"OFFLINE build","success")&&
    step(j,9,"Upload single NEW Production Worker version","success")&&step(j,10,"Immutable pre-deploy source/live fence","failure")&&
    step(j,11,"Sign independent Permanent Production-only LIVE receipt","skipped")&&step(j,12,"Preserve scrubbed permanent recovery journal","success")&&
    artifact?.id===p.artifactId&&artifact.name==="ulc-permanent-production-recovery-"+p.runId&&artifact.digest===p.artifactDigest&&artifact.expired===false&&
    artifact.size_in_bytes===515&&artifact.workflow_run?.id===p.runId&&artifact.workflow_run.head_sha===p.sourceSha&&artifact.workflow_run.head_branch==="main",
    "original failed upload/traffic/receipt job and exact unexpired artifact required");
  return true;
}
export function assertAp18UploadJournal(j){
  const p=AP18_UPLOAD,e={schema:1,kind:"ulc-permanent-production-recovery",worker:"appbasis-ulc-linz-production",phase:"uploaded",
    runId:p.runId,sourceSha:p.sourceSha,previousProductionVersion:p.previousVersion,stageVersion:p.stageVersion,newProductionVersion:p.version,
    bundleDigest:p.bundleDigest,backupRunId:p.backupRunId,receiptId:null,observedAt:p.observedAt};
  must(j&&Object.keys(j).length===Object.keys(e).length&&Object.entries(e).every(([k,v])=>j[k]===v),"original immutable journal is not uploaded-only");
  return true;
}
export function assertAp18RecoveryState(s,{policySha,phase}={}){
  const p=AP18_UPLOAD;
  must(SHA.test(policySha||"")&&s?.releaseSha===policySha&&s.recoveryPolicySha===policySha&&s.targetSourceSha===p.sourceSha&&s.reviewedSourceSha===p.reviewedHead&&
    s.sourceMode==="reviewed-ap18-calendar-v26"&&s.phase===phase&&s.baselineSha===AP18_BASE.sourceSha&&Number.isSafeInteger(s.backupRunId)&&s.backupRunId>0&&s.productionVersion===p.previousVersion&&s.stageVersion===p.stageVersion&&
    (phase==="preflight"?(s.newVersion===undefined&&s.bundleDigest===undefined):
      s.newVersion===p.version&&s.bundleDigest===p.bundleDigest&&s.originalUploadVerified===true),"recovery state/target/version drift");
  return true;
}
/** Subsequent releases must anchor to the actual live source, not the recovery
 * policy SHA. Its distinct protected run proves reuse, not a second upload. */
export function assertAp18RecoveryReceipt({plan,receipt,statuses,run,jobs}={}){
  const p=AP18_UPLOAD,b=plan?.baseline,d=receipt?.payload,j=jobs?.jobs?.[0];
  const success=prefix=>j?.steps?.findIndex(s=>s.name?.startsWith(prefix)&&s.status==="completed"&&s.conclusion==="success")??-1;
  const skipped=prefix=>j?.steps?.filter(s=>s.name?.startsWith(prefix)&&s.status==="completed"&&s.conclusion==="skipped").length===1;
  const order=["READ-ONLY live Production","AP18 verify existing upload","Immutable pre-deploy source/live fence","Sign independent Permanent Production-only LIVE receipt"].map(success);
  must(b?.sourceSha===p.sourceSha&&b.productionVersion===p.version&&b.environment==="ulc-linz-production-only-evidence"&&
    Number.isSafeInteger(b.deploymentReceiptId)&&b.deploymentReceiptId>0&&receipt?.id===b.deploymentReceiptId&&receipt.sha===p.sourceSha&&receipt.environment===b.environment&&receipt.creator?.login==="github-actions[bot]"&&
    d?.kind===AP18_RECOVERY_KIND&&d.mainSha===p.sourceSha&&d.productionVersion===p.version&&d.priorProductionVersion===p.previousVersion&&d.stageVersion===p.stageVersion&&
    d.sourceReviewedSha===p.reviewedHead&&d.bundleDigest===p.bundleDigest&&d.originalFailedRunId===p.runId&&d.originalArtifactDigest===p.artifactDigest&&
    d.workerUploads===0&&d.productionTrafficChanges===1&&d.stageUnchanged===true&&d.databaseWrites===0&&d.roleChanges===0&&d.secretChanges===0&&d.stageTrafficChanges===0&&d.prodIngressWorkersDev===true&&
    Number.isSafeInteger(d.existingBackupRunId)&&d.existingBackupRunId>0&&SHA.test(d.recoveryPolicySha||"")&&d.recoveryPolicySha!==p.sourceSha&&
    Number.isSafeInteger(b.runId)&&b.runId>0&&d.runId===b.runId&&Array.isArray(statuses)&&statuses[0]?.state==="success"&&statuses[0].creator?.login==="github-actions[bot]"&&
    run?.id===b.runId&&run.head_sha===d.recoveryPolicySha&&run.head_branch==="main"&&run.path===workflow&&run.actor?.login===actor&&run.repository?.full_name===repo&&
    run.status==="completed"&&run.conclusion==="success"&&run.run_attempt===1&&run.event==="workflow_dispatch"&&
    jobs?.total_count===1&&jobs.jobs?.length===1&&j?.name==="production-only-worker"&&j.run_attempt===1&&j.conclusion==="success"&&
    skipped("OFFLINE build")&&skipped("Upload single NEW Production Worker version")&&order.every((n,i)=>n>=0&&(i===0||n>order[i-1])),
    "unverified existing-upload recovery receipt");
  return true;
}
