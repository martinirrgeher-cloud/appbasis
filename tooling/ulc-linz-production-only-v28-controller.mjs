/** V28 Worker-first evidence controller.
 * It authenticates no external data itself; only the protected caller may
 * supply actual GitHub logs/API and exact Git/live readback. The existing
 * production-only operator remains the sole mutation authority. */
import {createHash} from "node:crypto";
import {verifyT41PinnedBackupJobs} from "./ulc-linz-t41-production-evidence.mjs";
import {verifyK2RestoreAdmission,readK2RestoreMarker} from "./ulc-linz-production-only-restore-admission.mjs";
import {ulcReleaseBackupPlan} from "./ulc-linz-k2-backup-plan.mjs";
import {assessV28RunEvidence,buildV28TransitionPlan} from "./ulc-linz-v28-admission-candidate.mjs";
const must=(v,why)=>{if(!v)throw Error("V28 WORKER-FIRST STOP: "+why);};
const sha=v=>typeof v==="string"&&/^[a-f0-9]{40}$/.test(v);
const hex=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const hash=v=>createHash("sha256").update(v).digest("hex");
const owner="martinirrgeher-cloud";
const utc=v=>typeof v==="string"?Date.parse(v):NaN;

/** Require exact fresh on-demand release checkpoint, not a daily backup,
 * and prove that the *same* run-scoped immutable archive was restored.
 * The K2 verifier still explicitly disclaims original ACL/data parity. */
export function verifyV28WorkerFirstCheckpoint({sourceSha,backup,restore,sourceVerified,now=Date.now()}={}){
  must(sha(sourceSha)&&Number.isFinite(now),"invalid checkpoint source or clock");
  const b=backup?.run,r=restore?.run;
  must(b?.head_sha===sourceSha&&r?.head_sha===sourceSha&&
    b.event==="workflow_dispatch"&&b.run_attempt===1&&b.actor?.login===owner&&
    r.event==="workflow_dispatch"&&r.run_attempt===1&&r.actor?.login===owner,
    "checkpoint/restore must be explicitly dispatched on exact reviewed Main");
  const backupProof=verifyT41PinnedBackupJobs({expectedRunId:b.id,run:b,jobs:backup.jobs,now});
  must(backup.jobs.jobs[0].run_attempt===1&&backup.jobs.jobs[0].head_sha===sourceSha,"checkpoint job attempt drift");
  const restored=verifyK2RestoreAdmission({run:r,jobs:restore.jobs,log:restore.log,
    tableCount:81,sourceVerified,now});
  const marker=readK2RestoreMarker(restore.log);
  const started=utc(backup.jobs.jobs[0].started_at),ended=utc(backup.jobs.jobs[0].completed_at);
  const created=utc(marker.backupCreatedAt),restoreStarted=utc(restore.jobs.jobs[0].started_at),completed=utc(marker.completedAt);
  must([started,ended,created,restoreStarted,completed].every(Number.isFinite)&&
    started<=created&&created<=ended&&ended<=restoreStarted&&restoreStarted<=completed&&completed<=now&&
    now-created<=48*60*60*1000,"checkpoint/restore chronology or freshness invalid");
  must(marker.backupSourceSha===sourceSha&&restored.runnerSha===sourceSha,
    "backup/restore source does not match exact reviewed Main");
  const expectedKey=ulcReleaseBackupPlan(new Date(created),"neondb",sourceSha,String(b.id)).key;
  must(marker.backupKeySha256===hash(expectedKey),"restore was not of the selected immutable release checkpoint");
  return Object.freeze({status:"verified-limited",sourceSha,backupRunId:backupProof.runId,backupJobId:backupProof.jobId,
    restoreRunId:restored.runId,restoreJobId:restored.jobId,restoreProofSha256:restored.proofSha256,
    ciphertextSha256:marker.ciphertextSha256,expiresAt:new Date(created+48*60*60*1000).toISOString(),
    restoredTables:81,originalAclParityProven:false,sourceRowParityProven:false,allowsRelease:false,allowsMigration:false});
}
/** Exact final PR-head compiled proof. The actual release build must compare
 * its JS manifest to candidateJsManifestSha256; no old signature or synthetic receipt
 * can be promoted to proof of provider traffic. */
export function verifyV28WorkerFirstCompiled({reviewHead,run,job,log,now=Date.now()}={}){
  must(sha(reviewHead)&&run?.conclusion==="success"&&job?.conclusion==="success"&&job.run_attempt===1,
    "required exact compiled CI did not pass");
  const evidence=assessV28RunEvidence({sourceSha:reviewHead,run,job,log,now});
  const binding=evidence.offlineRecoveryBinding;
  must(binding?.sourceSha===reviewHead&&hex(binding.candidateJsSha256)&&hex(binding.manifestSha256)&&
    binding.candidatePreCompatible===true&&binding.candidatePostCompatible===true&&binding.candidateRestoredPostCompatible===true,
    "exact compiled bridge proof and manifest required");
  const rows=log.split(/\r?\n/).filter(l=>l.includes("AP24 COMPILED HTTP MATRIX {"));
  must(rows.length===1,"compiled HTTP proof missing or duplicated");
  const matrix=JSON.parse(rows[0].slice(rows[0].indexOf("AP24 COMPILED HTTP MATRIX ")+"AP24 COMPILED HTTP MATRIX ".length));
  assertV28WorkerFirstMatrix(matrix,buildV28TransitionPlan(reviewHead));
  must(evidence.checks.some(c=>c.id==="restore:acl-and-tenant-fence"&&c.status==="reported-pass"),
    "restore role and tenant fence unproven");
  return Object.freeze({status:"verified-isolated",reviewHead,runId:run.id,jobId:job.id,
    candidateJsFileSha256:binding.candidateJsSha256,
    candidateJsManifestSha256:hash(JSON.stringify([{path:"canonical-protected.js",hash:binding.candidateJsSha256}])),manifestSha256:binding.manifestSha256,
    planSha256:binding.planSha256,allowsLegacyRollback:false,allowsRelease:false,allowsMigration:false});
}
/** Extra HTTP contract not inferred from generic matrix status. */
export function assertV28WorkerFirstMatrix(matrix,plan){
    const pre=matrix.matrix.filter(x=>x.bundle==="candidate"&&x.schema===plan.preTables);
  const post=matrix.matrix.filter(x=>x.bundle==="candidate"&&x.schema===plan.postTables);
  must(pre.length===2&&pre.every(x=>x.delegation===503)&&post.length===2&&post[0].restored===undefined&&post[1].restored===true,
    "predecessor/target/restore phase mismatch");
  must(post[0].noncanonicalDelegation===503&&post[1].noncanonicalDelegation===undefined&&
    post.every(x=>x.delegation===200&&
    x.canonicalDelegation?.foreignDenied===true&&Number.isSafeInteger(x.canonicalDelegation.initialRevision)&&
    x.canonicalDelegation.initialRevision>=0&&x.canonicalDelegation.revokedRevision===x.canonicalDelegation.initialRevision+2)&&
    post[0].canonicalDelegation.initialRevision===0&&
    post[1].canonicalDelegation.initialRevision===post[0].canonicalDelegation.revokedRevision,
    "canonical positive grant/revoke or negative tenant/owner proof missing");
  return true;
}
export function assertV28WorkerFirstBuild({compiled,reviewHead,bundleSha256}={}){
  must(compiled?.status==="verified-isolated"&&compiled.reviewHead===reviewHead&&sha(reviewHead)&&
    hex(bundleSha256)&&hex(compiled.candidateJsFileSha256)&&
    compiled.candidateJsManifestSha256===hash(JSON.stringify([{path:"canonical-protected.js",hash:compiled.candidateJsFileSha256}]))&&
    bundleSha256===compiled.candidateJsManifestSha256,"actual built JS differs from exact tested candidate");
  return true;
}

/** Actual provider version readback, not a local manifest or upload claim.
 * Only the one tested executable module and an optional non-executable
 * sourcemap are accepted. Never print provider module contents. */
export function assertV28UploadedVersion({response,versionId,compiled}={}){
  const v=response?.result;
  must(response?.success===true&&typeof versionId==="string"&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(versionId)&&
    v?.id===versionId&&v.main_module==="canonical-protected.js"&&Array.isArray(v.modules)&&
    v.modules.length>=1&&v.modules.length<=2&&compiled?.status==="verified-isolated"&&sha(compiled.reviewHead)&&hex(compiled.candidateJsFileSha256),
    "provider version or main module identity missing");
  const executable=v.modules.filter(x=>x?.name==="canonical-protected.js");
  must(executable.length===1&&executable[0].content_type==="application/javascript+module"&&
    v.modules.every(x=>x===executable[0]||x?.name==="canonical-protected.js.map"&&
      ["application/source-map","application/json"].includes(x.content_type)),
    "unexpected executable or auxiliary provider module");
  const encoded=executable[0].content_base64;
  must(typeof encoded==="string"&&encoded.length>0&&encoded.length<=32*1024*1024,
    "provider executable bytes unavailable");
  const bytes=Buffer.from(encoded,"base64");
  must(bytes.toString("base64")===encoded&&hash(bytes)===compiled.candidateJsFileSha256,
    "uploaded executable differs from tested JS");
  return true;
}
