/** Migration-first Worker admission. No DDL, credential or provider writes.
 * A reusable, deliberately narrow v1 lane accepts only new nullable columns
 * on ordinary ULC-owned tables. New tables, ACLs, existing-object changes,
 * arbitrary SQL and release infrastructure remain on separate critical gates.
 * The already reviewed complex V23 is a one-time exact signed-base bootstrap.
 */
import {createHash} from "node:crypto";
import {ULC_ROLE_PROFILE_SCHEMA_PROBE_SQL,ULC_ROLE_PROFILE_BACKUP_PROBE_SQL} from "../apps/ulc-linz/worker/role-profile-schema-readiness.ts";
export const ADDITIVE_MODE="reviewed-additive-column-migration-first";
export const V23_BOOTSTRAP_MODE="reviewed-v23-additive-bootstrap";
export const V23_BASELINE=Object.freeze({
  sourceSha:"0f09ccaf76d7fe2987ac07c6dfd155b47a4164c7",runId:49885751192,
  deploymentReceiptId:8611172822,productionVersion:"a92511dc-10c2-4885-a007-0ff735bb5553",
  environment:"ulc-linz-production-only-evidence",
});
export const V23_MAIN="f00200e014d82031b6374309885236c04ee969f9";
export const V23_HEAD="3f150277fe88696c59fa8ec91abc88014fe6c45c";
export const V23_BRANCH="feat/ulc-videolab-distance-v23-20261216";
export const V23_POLICY_BRANCH="security/ulc-additive-release-admission-20261216";
export const V23_PATHS=Object.freeze([
  {
    "path": ".github/workflows/ci.yml",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/appbasis.database.json",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/docs/VL-M02-M05-DISTANCE.md",
    "status": "A"
  },
  {
    "path": "apps/ulc-linz/migrations/0022_ulc_linz_videolab_distance.sql",
    "status": "A"
  },
  {
    "path": "apps/ulc-linz/privacy/m5-data-inventory.json",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/test/athletes-masterdata.postgres.e2e.test.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/test/b08-masterdata-controller-parity.test.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/test/exercise-catalog-schema.test.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/test/m5-data-inventory.test.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/test/videolab-postgres.postgres.e2e.test.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/test/videolab-sync.test.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/worker/masterdata-catalog-controller-script.ts",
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
    "path": "apps/ulc-linz/worker/videolab-postgres.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/worker/videolab-ui.ts",
    "status": "M"
  },
  {
    "path": "tooling/generated-database-manifest.mjs",
    "status": "M"
  },
  {
    "path": "tooling/postgres-test-image.mjs",
    "status": "A"
  },
  {
    "path": "tooling/ulc-linz-database-contract.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-g04-v17-recovery-fixture.postgres.test.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-k2-backup-plan.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-k2-backup-plan.test.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-k2-offline-restore-workflow.test.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-k2-restore-integrity.postgres.test.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-lifecycle-schema-reconcile.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-m5-exported-snapshot.postgres.test.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-m5-portable-restore-list.postgres.test.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-p02-j-manifest-reconciliation.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-p02-parity-rehearsal.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-videolab-restore-reconciliation.mjs",
    "status": "M"
  }
].map(Object.freeze));
export const V23_POLICY_PATHS=Object.freeze([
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
  },
  {
    "path": "tooling/ULC-LINZ-RELEASE.md",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-production-only-additive.mjs",
    "status": "A"
  },
  {
    "path": "tooling/ulc-linz-production-only-additive.test.mjs",
    "status": "A"
  },
  {
    "path": "tooling/test-fixtures/ulc-linz-reviewed-lifecycle.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-lifecycle-schema-reconcile.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-lifecycle-schema-reconcile.test.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-lifecycle-schema-reconcile.postgres.test.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-p02-parity-rehearsal.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-k2-restore-integrity.postgres.test.mjs",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/test/exercise-catalog-schema.test.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/test/m5-data-inventory.test.ts",
    "status": "M"
  },
  {
    "path": "tooling/test-fixtures/ulc-linz-v23-historical-manifest.json",
    "status": "A"
  }
].map(Object.freeze));
export const V23_MIGRATION=Object.freeze({kind:"v23-complex",fromSchemaVersion:22,
  toSchemaVersion:23,migrationPath:"apps/ulc-linz/migrations/0022_ulc_linz_videolab_distance.sql",
  migrationBlob:"2a5808c67c139649f28bd6c4ebc4ac3cede5ee6e"});
const SHA=/^[a-f0-9]{40}$/;
const HEX=/^[a-f0-9]{64}$/;
const stop=reason=>{throw Error("ULC RELEASE V2 STOP: additive: "+reason);};
const must=(v,s)=>{if(!v)stop(s);};
const pairs=xs=>Array.isArray(xs)?xs.map(x=>[x?.path,x?.status]).sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0):null;
export const exactPaths=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&
  a.length===b.length&&new Set(a.map(x=>x?.path)).size===a.length&&
  JSON.stringify(pairs(a))===JSON.stringify(pairs(b));
const trusted=p=>p?.merged===true&&typeof p.merged_at==="string"&&p.base?.ref==="main"&&
  p.head?.repo?.full_name==="martinirrgeher-cloud/appbasis"&&
  p.head.repo.owner?.login==="martinirrgeher-cloud"&&p.user?.login==="martinirrgeher-cloud"&&SHA.test(p.head.sha||"");
export function isV23BootstrapCandidate({baseline,compare,mainSha,finalPr}={}){
  return Object.entries(V23_BASELINE).every(([key,value])=>baseline?.[key]===value)&&
    SHA.test(mainSha||"")&&mainSha!==V23_MAIN&&
    compare?.status==="ahead"&&compare.total_commits===2&&
    Array.isArray(compare.commits)&&compare.commits.length===2&&
    compare.commits[0]?.sha===V23_MAIN&&compare.commits[1]?.sha===mainSha&&
    trusted(finalPr)&&finalPr.head.ref===V23_POLICY_BRANCH&&finalPr.merge_commit_sha===mainSha;
}
export function verifyV23Bootstrap({baseline,compare,mainSha,finalPr,segments,finalChanges,verifiedFinalSourceTree,changes}={}){
  must(isV23BootstrapCandidate({baseline,compare,mainSha,finalPr})&&Array.isArray(segments)&&segments.length===1,
    "signed base or exact V23 two-squash ancestry differs");
  const s=segments[0],p=s?.pr;
  must(trusted(p)&&p.number===1002&&p.head.sha===V23_HEAD&&p.head.ref===V23_BRANCH&&p.merge_commit_sha===V23_MAIN&&
    s.previousSha===V23_BASELINE.sourceSha&&s.verifiedPRGates===true&&s.verifiedMainCI===true&&
    s.verifiedReview===true&&s.verifiedSourceTree===true&&exactPaths(s.changes,V23_PATHS),
    "V23 predecessor needs its exact reviewed and merged source tree and all CI");
  must(verifiedFinalSourceTree===true&&exactPaths(finalChanges,V23_POLICY_PATHS)&&
    exactPaths(changes,[...new Map([...V23_POLICY_PATHS,...V23_PATHS].map(x=>[x.path,x])).values()]),"V23 bootstrap policy scope/source tree differs");
  return Object.freeze({sourceMode:V23_BOOTSTRAP_MODE,migration:V23_MIGRATION});
}
// AP5.1 critical, one-time transition. No general new-table admission.
export const V24_BOOTSTRAP_MODE="reviewed-ap51-v24-migration-first";
export const V24_BASELINE=Object.freeze({
  "sourceSha": "ce5643856b343c4e8a3bfda44c8ccfbf9087507a",
  "runId": 49914303634,
  "deploymentReceiptId": 8614605535,
  "productionVersion": "ef8a6821-8f67-4ad8-a814-2638f49de605",
  "environment": "ulc-linz-production-only-evidence"
});
// The last signed V23 deployment completed at this exact timestamp. An older
// backup cannot prove the V23 source schema even if it is less than 48h old.
export const V24_BACKUP_NOT_BEFORE="2026-12-16T21:56:30.841Z";
export function isV24BackupCandidate(run){
  const created=Date.parse(run?.created_at);
  return run?.conclusion==="success"&&Number.isFinite(created)&&created>Date.parse(V24_BACKUP_NOT_BEFORE);
}
export const V24_MAIN="d1fb84d8a3df13a7cfa516d3377bf874d794d7ac";
export const V24_HEAD="d8ab0fbdd8b1c17317d8a0fd276d0c7630578d7d";
export const V24_BRANCH="feat/ulc-ap5-1-role-profile-management";
export const V24_POLICY_BRANCH="security/ulc-ap51-v24-release-admission-20261217";
export const V24_PATHS=Object.freeze([
  {
    "path": "apps/ulc-linz/appbasis.database.json",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/appbasis.production.json",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/migrations/0023_ulc_linz_permission_profile_catalog.sql",
    "status": "A"
  },
  {
    "path": "apps/ulc-linz/privacy/m5-data-inventory.json",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/privacy/m5-export-contract.json",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/test/b08-masterdata-controller-parity.test.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/test/m5-data-inventory.test.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/test/m5-export-contract.test.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/test/permission-independent-signout-ui.test.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/test/role-profile-catalog.test.ts",
    "status": "A"
  },
  {
    "path": "apps/ulc-linz/test/videolab-postgres.postgres.e2e.test.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/test/videolab-schema-readiness.test.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/worker/exercise-catalog-protected-runtime-readiness.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/worker/index.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/worker/masterdata-catalog-controller-script.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/worker/postgres.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/worker/role-profile-catalog.ts",
    "status": "A"
  },
  {
    "path": "apps/ulc-linz/worker/role-profile-schema-readiness.ts",
    "status": "A"
  },
  {
    "path": "apps/ulc-linz/worker/role-profile-ui.ts",
    "status": "A"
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
    "path": "apps/ulc-linz/worker/videolab-schema-readiness.ts",
    "status": "M"
  },
  {
    "path": "tooling/generated-database-manifest.mjs",
    "status": "M"
  },
  {
    "path": "tooling/production-contract.test.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-b36-runtime-delete-predicate.test.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-database-contract.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-k03c-canonical-parity.test.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-k2-backup-plan.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-k2-backup-plan.test.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-lifecycle-schema-reconcile.mjs",
    "status": "M"
  }
].map(Object.freeze));
export const V24_POLICY_PATHS=Object.freeze([
  {
    "path": "tooling/ulc-linz-production-only-additive.mjs",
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
    "path": "tooling/ulc-linz-production-only-vl05.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-production-only-vl05.test.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ULC-LINZ-RELEASE.md",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-production-only-additive.test.mjs",
    "status": "M"
  }
].map(Object.freeze));
export const V24_MIGRATION=Object.freeze({kind:"v24-role-profiles",fromSchemaVersion:23,toSchemaVersion:24,
  migrationPath:"apps/ulc-linz/migrations/0023_ulc_linz_permission_profile_catalog.sql",
  migrationBlob:"32b468e9deaa27f2365569a149e85ae9bc309dd7"});
export const V24_POLICY_MAIN="8037da81fa11cea2ce8c2006a2a479ad8c7eeb05";
export const V24_POLICY_HEAD="59bbeb260b596404330f1d18debb06656bf53778";
export const V24_RESTORE_RECOVERY_BRANCH="security/ulc-ap51-k2-offline-restore-recovery-20261217";
export const V24_RESTORE_RECOVERY_PATHS=Object.freeze([
  {
    "path": "tooling/ulc-linz-k2-backup-plan.mjs",
    "status": "M"
  },
  {
    "path": ".github/workflows/ulc-linz-k2-offline-restore.yml",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-k2-offline-restore-workflow.test.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-k2-restore-integrity.postgres.test.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-production-only-additive.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-production-only-additive.test.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ULC-LINZ-RELEASE.md",
    "status": "M"
  }
].map(Object.freeze));
export const V24_RESTORE_RECOVERY_MAIN="f0798a783472b393f3f1a42dcb9e3951beb87a5f";
export const V24_RESTORE_RECOVERY_HEAD="2d09c01675abc16e7dcd348b051e8b4d99fd9995";
export const V24_PRIVACY_BRANCH="security/ulc-ap51-privacy-retention-20261217";
export const V24_PRIVACY_PATHS=Object.freeze([
  {
    "path": "tooling/ulc-linz-role-profile-retention.mjs",
    "status": "A"
  },
  {
    "path": "apps/ulc-linz/privacy/AP51-ROLLENVORLAGEN-DATENSCHUTZ-20261217.md",
    "status": "A"
  },
  {
    "path": "apps/ulc-linz/privacy/m5-data-inventory.json",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-k2-restore-integrity.postgres.test.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ULC-LINZ-RELEASE.md",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-production-only-additive.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-production-only-additive.test.mjs",
    "status": "M"
  }
].map(Object.freeze));
export const V24_PRIVACY_MAIN="9f0b731c7f30c4acbb185b6cd5f067f571dd96d8";
export const V24_PRIVACY_HEAD="667e37255d09e0be0fd41dde30c4114b635ceb58";
export const V24_WORKER_RECOVERY_BRANCH="security/ulc-ap51-v24-worker-transition-recovery-20261217";
export const V24_WORKER_RECOVERY_PATHS=Object.freeze([
  {
    "path": "tooling/ulc-linz-production-only-additive.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-production-only-additive.test.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-production-only-release.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-production-only-workflow.test.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ULC-LINZ-RELEASE.md",
    "status": "M"
  }
].map(Object.freeze));
export const V24_FAILED_PREFLIGHT_RUN=50136613090;
export const V24_FAILED_PREFLIGHT_JOB=154597754032;

// One-time, exact failed attempt: no upload, traffic change or new receipt.
// This is NOT a successful old Worker health check and is not used after
// switching traffic. Source/DB/origin/backup/receipt fences remain required.
export function isV24OldWorkerRecovery({plan,live,dbEvidence,previousMainSha,run,jobs}={}){
  if(plan?.sourceMode!==V24_BOOTSTRAP_MODE||
    !Object.entries(V24_BASELINE).every(([key,value])=>plan?.baseline?.[key]===value)||
    JSON.stringify(plan.additiveMigration)!==JSON.stringify(V24_MIGRATION)||
    previousMainSha!==V24_PRIVACY_MAIN||!SHA.test(plan.reviewed?.sourceSha||"")||
    plan.reviewed.sourceSha===V24_PRIVACY_MAIN||
    live?.productionVersion!==V24_BASELINE.productionVersion||
    dbEvidence?.tableCount!==76||dbEvidence.role!=="ulc_linz_application"||
    dbEvidence.additiveMigrationVerified!==true||
    run?.id!==V24_FAILED_PREFLIGHT_RUN||run.head_sha!==V24_PRIVACY_MAIN||
    run.path!==".github/workflows/ulc-linz-production-only-release.yml"||
    run.repository?.full_name!=="martinirrgeher-cloud/appbasis"||
    run.head_branch!=="main"||run.event!=="workflow_dispatch"||run.run_attempt!==1||
    run.status!=="completed"||run.conclusion!=="failure"||
    jobs?.total_count!==1||jobs.jobs?.length!==1)return false;
  const job=jobs.jobs[0];
  if(job.id!==V24_FAILED_PREFLIGHT_JOB||job.run_id!==run.id||
    job.head_sha!==V24_PRIVACY_MAIN||job.name!=="production-only-worker"||
    job.status!=="completed"||job.conclusion!=="failure"||
    !Array.isArray(job.steps))return false;
  const exactStep=(number,name,conclusion)=>job.steps.filter(s=>s.number===number&&s.name===name&&s.status==="completed"&&s.conclusion===conclusion).length===1;
  return exactStep(6,"Offline Admission, source pins, exact permanent tests and Wrangler CLI syntax","success")&&
    exactStep(7,"READ-ONLY live Production latest signed Production baseline, source+main-CI, auth, Hyperdrives, G04-v17 Neon70 and existing K2 backup","failure")&&
    exactStep(8,"OFFLINE build reviewed permanent canonical JS for both Stage and Production; byte-identical with route ON (NO PROVIDER WRITE)","skipped")&&
    exactStep(9,"Upload single NEW Production Worker version WITHOUT changing traffic; recheck every binding (NO STAGE)","skipped")&&
    exactStep(10,"Immutable pre-deploy source/live fence; deploy ONLY checked Production version to 100%; smoke and URL ON","skipped")&&
    exactStep(11,"Sign independent Permanent Production-only LIVE receipt; user Fachabnahme and Stage mirroring still separate","skipped");
}
// Only the existing old Worker's exact generic fail-closed JSON envelope.
// No 2xx, redirect, HTML/CDN error, 502/503 or arbitrary response accepted.
export function isV24OldWorkerDenied({status,body,recovery=false,expectNew=false}={}){
  if(status===401||status===403)return true;
  return recovery===true&&expectNew===false&&status===500&&
    body!==null&&typeof body==="object"&&!Array.isArray(body)&&Object.keys(body).length===1&&
    body.error!==null&&typeof body.error==="object"&&!Array.isArray(body.error)&&
    Object.keys(body.error).length===2&&body.error.code==="INTERNAL_ERROR"&&
    body.error.message==="The generated application request failed.";
}
export function isV24BootstrapCandidate({baseline,compare,mainSha,finalPr}={}){
  if(!Object.entries(V24_BASELINE).every(([key,value])=>baseline?.[key]===value)||
    !SHA.test(mainSha||"")||mainSha===V24_MAIN||compare?.status!=="ahead"||
    !Array.isArray(compare.commits)||compare.commits.length!==compare.total_commits||
    compare.commits[0]?.sha!==V24_MAIN||compare.commits.at(-1)?.sha!==mainSha||
    !trusted(finalPr)||finalPr.merge_commit_sha!==mainSha)return false;
  return (compare.total_commits===2&&finalPr.head.ref===V24_POLICY_BRANCH)||
    (compare.total_commits===3&&compare.commits[1]?.sha===V24_POLICY_MAIN&&
      mainSha!==V24_POLICY_MAIN&&finalPr.head.ref===V24_RESTORE_RECOVERY_BRANCH)||
    (compare.total_commits===4&&compare.commits[1]?.sha===V24_POLICY_MAIN&&compare.commits[2]?.sha===V24_RESTORE_RECOVERY_MAIN&&
      mainSha!==V24_RESTORE_RECOVERY_MAIN&&finalPr.head.ref===V24_PRIVACY_BRANCH)||
    (compare.total_commits===5&&compare.commits[1]?.sha===V24_POLICY_MAIN&&compare.commits[2]?.sha===V24_RESTORE_RECOVERY_MAIN&&
      compare.commits[3]?.sha===V24_PRIVACY_MAIN&&mainSha!==V24_PRIVACY_MAIN&&finalPr.head.ref===V24_WORKER_RECOVERY_BRANCH);
}
export function verifyV24Bootstrap({baseline,compare,mainSha,finalPr,segments,finalChanges,verifiedFinalSourceTree,changes}={}){
  must(isV24BootstrapCandidate({baseline,compare,mainSha,finalPr})&&Array.isArray(segments)&&segments.length===compare.total_commits-1,
    "signed base or exact AP5.1 V24 reviewed ancestry differs");
  const s=segments[0],p=s?.pr;
  must(trusted(p)&&p.number===1004&&p.head.sha===V24_HEAD&&p.head.ref===V24_BRANCH&&p.merge_commit_sha===V24_MAIN&&
    s.previousSha===V24_BASELINE.sourceSha&&s.verifiedPRGates===true&&s.verifiedMainCI===true&&
    s.verifiedReview===true&&s.verifiedSourceTree===true&&exactPaths(s.changes,V24_PATHS),
    "AP5.1 predecessor needs exact reviewed and merged source tree and all CI");
  const recovery=compare.total_commits>=3;
  const privacy=compare.total_commits>=4;
  const workerRecovery=compare.total_commits===5;
  if(recovery){
    const t=segments[1],q=t?.pr;
    must(trusted(q)&&q.number===1007&&q.head.sha===V24_POLICY_HEAD&&q.head.ref===V24_POLICY_BRANCH&&q.merge_commit_sha===V24_POLICY_MAIN&&
      t.previousSha===V24_MAIN&&t.verifiedPRGates===true&&t.verifiedMainCI===true&&t.verifiedReview===true&&
      t.verifiedSourceTree===true&&exactPaths(t.changes,V24_POLICY_PATHS),
      "AP5.1 recovery requires exact independently reviewed prior policy and all CI");
  }
  if(privacy){
    const t=segments[2],q=t?.pr;
    must(trusted(q)&&q.number===1008&&q.head.sha===V24_RESTORE_RECOVERY_HEAD&&q.head.ref===V24_RESTORE_RECOVERY_BRANCH&&q.merge_commit_sha===V24_RESTORE_RECOVERY_MAIN&&
      t.previousSha===V24_POLICY_MAIN&&t.verifiedPRGates===true&&t.verifiedMainCI===true&&t.verifiedReview===true&&
      t.verifiedSourceTree===true&&exactPaths(t.changes,V24_RESTORE_RECOVERY_PATHS),
      "AP5.1 privacy requires exact independently reviewed prior restore recovery and all CI");
  }
  if(workerRecovery){
    const t=segments[3],q=t?.pr;
    must(trusted(q)&&q.number===1009&&q.head.sha===V24_PRIVACY_HEAD&&q.head.ref===V24_PRIVACY_BRANCH&&q.merge_commit_sha===V24_PRIVACY_MAIN&&
      t.previousSha===V24_RESTORE_RECOVERY_MAIN&&t.verifiedPRGates===true&&t.verifiedMainCI===true&&t.verifiedReview===true&&
      t.verifiedSourceTree===true&&exactPaths(t.changes,V24_PRIVACY_PATHS),
      "AP5.1 Worker recovery requires exact independently reviewed privacy predecessor and all CI");
  }
  const expectedFinal=workerRecovery?V24_WORKER_RECOVERY_PATHS:privacy?V24_PRIVACY_PATHS:recovery?V24_RESTORE_RECOVERY_PATHS:V24_POLICY_PATHS;
  const expected=[...V24_PATHS,...V24_POLICY_PATHS,...(recovery?V24_RESTORE_RECOVERY_PATHS:[]),...(privacy?V24_PRIVACY_PATHS:[]),...(workerRecovery?V24_WORKER_RECOVERY_PATHS:[])];
  must(verifiedFinalSourceTree===true&&exactPaths(finalChanges,expectedFinal)&&
    exactPaths(changes,[...new Map(expected.map(x=>[x.path,x])).values()]),
    "AP5.1 critical transition policy scope/source tree differs");
  return Object.freeze({sourceMode:V24_BOOTSTRAP_MODE,migration:V24_MIGRATION});
}

export const ADDITIVE_DECLARATION=/^apps\/ulc-linz\/release-admissions\/v[1-9][0-9]{0,3}\.json$/;
export const ADDITIVE_MIGRATION_PATH=/^apps\/ulc-linz\/migrations\/[0-9]{4}_ulc_linz_[a-z0-9_]+\.sql$/;
const SENSITIVE=/(?:^|_)(?:auth|identity|permissions?|roles?|users?|accounts?|admin|access|audit|security|logs?|tokens?|grants?|credentials?|secrets?|privacy|retention|deletions?|deleted|erase|markers?|fences?|scope|sessions?|passwords?|recovery)(?:_|$)/i;
const TYPE_NAMES=Object.freeze({text:"text",uuid:"uuid",integer:"integer",bigint:"bigint",boolean:"boolean",date:"date",timestamptz:"timestamp with time zone",jsonb:"jsonb",numeric:"numeric"});
// Strict grammar, no parser fallback, no defaults, no writes, no dollar bodies,
// no SQL identifiers supplied by an operator, no existing-object mutation.
export function parseAdditiveColumns(sql){
  must(typeof sql==="string"&&sql.length>0&&sql.length<=65536,"migration text missing or excessive");
  const normalized=sql.split(/\r?\n/).map(line=>line.replace(/--.*$/,"")).join("\n").trim();
  must(normalized.endsWith(";"),"every DDL statement must be terminated");
  const parts=normalized.slice(0,-1).split(";").map(x=>x.trim());
  must(parts.length>0&&parts.length<=20&&parts.every(Boolean),"one to twenty exact column additions required");
  const result=parts.map(part=>{
    const m=/^ALTER\s+TABLE\s+public\.(ulc_linz_[a-z][a-z0-9_]{0,52})\s+ADD\s+COLUMN\s+([a-z][a-z0-9_]{0,62})\s+(text|uuid|integer|bigint|boolean|date|timestamptz|jsonb|numeric)(?:\s+NULL)?$/i.exec(part);
    must(m&&m[1]===m[1].toLowerCase()&&m[2]===m[2].toLowerCase()&&!SENSITIVE.test(m[1])&&!SENSITIVE.test(m[2])&&!K2_EXACT_TABLE.test(m[1]),
      "only ordinary ULC-owned nullable column additions without defaults are supported");
    return Object.freeze({table:m[1],column:m[2],type:TYPE_NAMES[m[3].toLowerCase()]});
  });
  must(new Set(result.map(x=>x.table+"."+x.column)).size===result.length,"duplicate column");
  return Object.freeze(result);
}
const MANIFEST="apps/ulc-linz/appbasis.database.json";
export const APPEND_ONLY_SCHEMA_FILES=Object.freeze(["tooling/generated-database-manifest.mjs","tooling/ulc-linz-database-contract.mjs"]);
const CATALOG_FILES=new Set([MANIFEST,"apps/ulc-linz/privacy/m5-data-inventory.json",...APPEND_ONLY_SCHEMA_FILES]);
const SCHEMA_TEST_FILES=new Set(["tooling/ulc-linz-app-generation.test.mjs","tooling/module-update-plan.test.mjs",
  "tooling/ulc-linz-d4-preview-contract.test.mjs"]);
// Existing exact K2 table contracts cannot be altered through this lane.
const K2_EXACT_TABLE=/^ulc_linz_(?:video_|exercise_option$)/;
const plainObject=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
export function verifyManifestAppend({baseManifest,targetManifest,migrationPath,fromSchemaVersion,toSchemaVersion}={}){
  must(plainObject(baseManifest)&&plainObject(targetManifest)&&
    baseManifest.application==="ulc-linz"&&baseManifest.manifestVersion===1&&baseManifest.dialect==="postgresql"&&
    Array.isArray(baseManifest.owners)&&baseManifest.owners.filter(x=>x.id==="ulc-linz-lifecycle").length===1,
    "invalid base owner manifest");
  const owner=baseManifest.owners.find(x=>x.id==="ulc-linz-lifecycle");
  must(owner.root==="apps/ulc-linz"&&owner.schemaVersion===fromSchemaVersion&&
    Number.isInteger(fromSchemaVersion)&&fromSchemaVersion>=23&&fromSchemaVersion<9999&&
    toSchemaVersion===fromSchemaVersion+1&&Array.isArray(owner.migrations)&&
    owner.migrations.length===fromSchemaVersion&&!owner.migrations.includes(migrationPath)&&
    ADDITIVE_MIGRATION_PATH.test(migrationPath)&&
    migrationPath.startsWith("apps/ulc-linz/migrations/"+String(fromSchemaVersion).padStart(4,"0")+"_"),
    "expected exact next ULC owner migration");
  const expected={...baseManifest,owners:baseManifest.owners.map(o=>o===owner?
    {...o,schemaVersion:toSchemaVersion,migrations:[...o.migrations,migrationPath]}:o)};
  must(JSON.stringify(expected)===JSON.stringify(targetManifest),"other owners or existing migrations changed");
  return true;
}
// Executable schema support files may change only by an exact version
// increment and a new SQL path appended after the previous path.
export function verifyAppendOnlySchemaSource({before,after,fromSchemaVersion,toSchemaVersion,previousMigration,migrationPath}={}){
  must(typeof before==="string"&&typeof after==="string"&&ADDITIVE_MIGRATION_PATH.test(previousMigration||"")&&
    ADDITIVE_MIGRATION_PATH.test(migrationPath||""),"schema support source evidence missing");
  const marker="schemaVersion: "+fromSchemaVersion+",";
  must(before.split(marker).length===2,"schema support version anchor is ambiguous");
  const last='"'+previousMigration+'",';
  must(before.split(last).length===2,"schema support migration anchor is ambiguous");
  const line=before.split("\n").find(x=>x.trim()===last);
  must(typeof line==="string","schema support append anchor must be a complete line");
  const expected=before.replace(marker,"schemaVersion: "+toSchemaVersion+",")
    .replace(line,line+"\n"+line.slice(0,line.indexOf('"'))+'"'+migrationPath+'",');
  must(after===expected,"schema support code may only append the migration and increment owner version");
  return true;
}
export function verifyReusableAdditive({baseline,compare,mainSha,finalPr,changes,evidence,safePath}={}){
  must(typeof safePath==="function"&&trusted(finalPr)&&finalPr.merge_commit_sha===mainSha&&
    SHA.test(baseline?.sourceSha||"")&&compare?.status==="ahead"&&compare.total_commits===1&&
    Array.isArray(compare.commits)&&compare.commits.length===1&&compare.commits[0]?.sha===mainSha&&
    evidence?.verifiedSourceTree===true,"exact reviewed one-squash source tree required");
  const d=evidence.declaration;
  must(plainObject(d)&&Object.keys(d).sort().join(",")==="fromSchemaVersion,kind,migrationPath,migrationSha256,toSchemaVersion,version"&&
    d.version===1&&d.kind==="ulc-additive-column-v1"&&HEX.test(d.migrationSha256||"")&&
    typeof evidence.migrationText==="string"&&createHash("sha256").update(evidence.migrationText).digest("hex")===d.migrationSha256,
    "migration declaration or actual immutable SQL digest differs");
  const decl="apps/ulc-linz/release-admissions/v"+d.toSchemaVersion+".json";
  must(evidence.declarationPath===decl&&ADDITIVE_DECLARATION.test(decl),"wrong versioned declaration path");
  verifyManifestAppend({...d,baseManifest:evidence.baseManifest,targetManifest:evidence.targetManifest});
  const required=[{path:decl,status:"A"},{path:d.migrationPath,status:"A"},{path:MANIFEST,status:"M"}];
  must(Array.isArray(changes)&&changes.length>=4&&changes.length<=150&&new Set(changes.map(x=>x.path)).size===changes.length&&
    required.every(r=>changes.some(x=>x.path===r.path&&x.status===r.status)),
    "required exact added migration/declaration and modified owner manifest");
  must(changes.some(x=>/^apps\/ulc-linz\/worker\//.test(x.path)&&safePath(x.path))&&
    changes.every(x=>required.some(r=>r.path===x.path&&r.status===x.status)||
      ((x.status==="A"||x.status==="M")&&(
        (/^apps\/ulc-linz\/worker\//.test(x.path)&&safePath(x.path))||
        /^apps\/ulc-linz\/test\/[a-zA-Z0-9_./-]+\.(?:ts|mjs)$/.test(x.path)||
        /^apps\/ulc-linz\/docs\/[a-zA-Z0-9_-]+\.md$/.test(x.path)||
        (x.status==="M"&&SCHEMA_TEST_FILES.has(x.path))||
        (x.status==="M"&&CATALOG_FILES.has(x.path))
      ))),"unrelated, protected, deleted, workflow or policy source in additive release");
  const previousMigration=evidence.baseManifest.owners.find(x=>x.id==="ulc-linz-lifecycle").migrations.at(-1);
  for(const path of APPEND_ONLY_SCHEMA_FILES.filter(path=>changes.some(x=>x.path===path))){
    verifyAppendOnlySchemaSource({...d,previousMigration,before:evidence.schemaSources?.[path]?.before,after:evidence.schemaSources?.[path]?.after});
  }
  const columns=parseAdditiveColumns(evidence.migrationText);
  return Object.freeze({sourceMode:ADDITIVE_MODE,migration:Object.freeze({
    kind:d.kind,fromSchemaVersion:d.fromSchemaVersion,toSchemaVersion:d.toSchemaVersion,
    migrationPath:d.migrationPath,migrationSha256:d.migrationSha256,columns})});
}

// Exact already reviewed PostgreSQL V23 capability query. Deliberately not a
// configurable SQL probe or a query loaded from a future migration declaration.
export const V23_DISTANCE_READY_SQL = String.raw`SELECT
      EXISTS (SELECT 1 FROM pg_catalog.pg_attribute a WHERE a.attrelid=to_regclass('public.ulc_linz_video_measurement') AND a.attname='distance_result' AND a.atttypid='jsonb'::regtype AND a.attnum>0 AND NOT a.attisdropped AND NOT a.attnotnull)
      AND EXISTS (SELECT 1 FROM pg_catalog.pg_constraint c WHERE c.conrelid=to_regclass('public.ulc_linz_video_measurement') AND c.conname='ulc_video_distance_shape' AND c.contype='c' AND c.convalidated AND pg_catalog.regexp_replace(pg_catalog.pg_get_constraintdef(c.oid,true),'[[:space:]]+(?=(?:[^'']*''[^'']*'')*[^'']*$)','','g')='CHECK(distance_resultISNULLOR(jsonb_typeof(distance_result)=''object''::textANDdistance_result?&ARRAY[''schemaId''::text,''schemaName''::text,''meters''::text]AND(distance_result-ARRAY[''schemaId''::text,''schemaName''::text,''meters''::text])=''{}''::jsonbANDjsonb_typeof(distance_result->''schemaId''::text)=''string''::textAND(distance_result->>''schemaId''::text)~''^[a-zA-Z0-9_-]{1,120}$''::textANDjsonb_typeof(distance_result->''schemaName''::text)=''string''::textANDlength(btrim(distance_result->>''schemaName''::text))>=1ANDlength(btrim(distance_result->>''schemaName''::text))<=100ANDCASEWHENjsonb_typeof(distance_result->''meters''::text)=''number''::textTHEN((distance_result->>''meters''::text)::numeric)>0::numericAND((distance_result->>''meters''::text)::numeric)<=100000::numericELSEfalseEND)ISTRUE)')
      AND EXISTS (SELECT 1 FROM pg_catalog.pg_constraint c WHERE c.conrelid=to_regclass('public.ulc_linz_video_catalog') AND c.conname='ulc_video_distance_catalog_shape' AND c.contype='c' AND c.convalidated AND pg_catalog.regexp_replace(pg_catalog.pg_get_constraintdef(c.oid,true),'[[:space:]]+(?=(?:[^'']*''[^'']*'')*[^'']*$)','','g')='CHECK(NOTcatalog?''distanceSchemas''::textOR(jsonb_typeof(catalog->''distanceSchemas''::text)=''array''::textANDjsonb_array_length(catalog->''distanceSchemas''::text)<=250)ISTRUE)')
      AND (SELECT count(*) FROM pg_catalog.pg_trigger t JOIN pg_catalog.pg_proc f ON f.oid=t.tgfoid WHERE NOT t.tgisinternal AND t.tgenabled IN ('O','A') AND NOT f.prosecdef AND f.proconfig @> ARRAY['search_path=pg_catalog, pg_temp'] AND NOT has_function_privilege('public',f.oid,'EXECUTE') AND ((t.tgrelid=to_regclass('public.ulc_linz_video_measurement') AND t.tgname='ulc_video_distance_fence' AND t.tgtype=23 AND f.oid=to_regprocedure('public.ulc_video_distance_fence()') AND pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(f.prosrc,'UTF8')),'hex')='1c16cd1c8c354f75c0cdf12038b9f47e7e8f8bcf1e5f995ffe82cdb6393b26b7') OR (t.tgrelid=to_regclass('public.ulc_linz_video_catalog') AND t.tgname='ulc_video_distance_catalog_fence' AND t.tgtype=7 AND f.oid=to_regprocedure('public.ulc_video_distance_catalog_fence()') AND pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(f.prosrc,'UTF8')),'hex')='7e3b5913d0c4112b3761393b2018ddd789aa1b5a2474325d05d58a033fd62dd2')))=2 AS ready`;

export const ADDITIVE_COLUMN_PROBE_SQL=String.raw`
SELECT EXISTS (
  SELECT 1 FROM pg_catalog.pg_class c
  JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
  JOIN pg_catalog.pg_attribute a ON a.attrelid=c.oid
  WHERE n.nspname='public' AND c.relname=$1 AND c.relkind='r'
    AND pg_catalog.pg_get_userbyid(c.relowner)='neondb_owner'
    AND a.attname=$2 AND a.attnum>0 AND NOT a.attisdropped
    AND pg_catalog.format_type(a.atttypid,a.atttypmod)=$3
    AND NOT a.attnotnull AND NOT a.atthasdef AND a.attgenerated='' AND a.attidentity=''
    AND pg_catalog.has_column_privilege(current_user,c.oid,a.attname,'SELECT')
    AND pg_catalog.has_column_privilege(current_user,c.oid,a.attname,'INSERT')
    AND pg_catalog.has_column_privilege(current_user,c.oid,a.attname,'UPDATE')
) AS ready`;
// Additional V24 exact ownership and ACL metadata; the runtime probe also
// attests the unchanged V23 distance predicates. Never read profile rows.
export const V24_PROFILE_READY_SQL=String.raw`SELECT
  (${ULC_ROLE_PROFILE_SCHEMA_PROBE_SQL}) IS TRUE
  AND (${ULC_ROLE_PROFILE_BACKUP_PROBE_SQL}) IS TRUE
  AND EXISTS (SELECT 1 FROM pg_catalog.pg_class c
    WHERE c.oid=to_regclass('public.ulc_linz_permission_profile_catalog')
      AND pg_catalog.pg_get_userbyid(c.relowner)='neondb_owner'
      AND NOT c.relrowsecurity AND NOT c.relforcerowsecurity
      AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_inherits i WHERE i.inhrelid=c.oid OR i.inhparent=c.oid)
      AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_attribute a WHERE a.attrelid=c.oid AND a.attacl IS NOT NULL)
      AND (SELECT count(*) FROM pg_catalog.aclexplode(COALESCE(c.relacl,pg_catalog.acldefault('r',c.relowner))) a
        WHERE a.grantee<>c.relowner)=3
      AND (SELECT count(*) FROM pg_catalog.aclexplode(COALESCE(c.relacl,pg_catalog.acldefault('r',c.relowner))) a
        WHERE a.grantor=c.relowner AND NOT a.is_grantable
          AND ((a.grantee=to_regrole('ulc_linz_application') AND a.privilege_type IN ('SELECT','INSERT'))
            OR (a.grantee=to_regrole('ulc_linz_backup') AND a.privilege_type='SELECT')))=3
  ) AS ready`;
export async function verifyV24ProfileReady(tx){
  const rows=await tx.unsafe(V24_PROFILE_READY_SQL,[]);
  must(Array.isArray(rows)&&rows.length===1&&rows[0].ready===true,"live V24 profile structure/owner/ACL attestation failed");
  return true;
}

export async function verifyAppliedAdditiveMigration(tx,{migration,tableCount}={}){
  must(migration&&[75,76].includes(tableCount),"current production exact 75/76-table shape required");
  if(migration.kind==="v24-role-profiles"){
    must(tableCount===76&&JSON.stringify(migration)===JSON.stringify(V24_MIGRATION),"exact V24 migration proof required");
    return verifyV24ProfileReady(tx);
  }
  if(migration.kind==="v23-complex")must(tableCount===75,"V23 requires exactly 75 tables");
  must(migration.kind==="v23-complex"?
    JSON.stringify(migration)===JSON.stringify(V23_MIGRATION):
    migration.kind==="ulc-additive-column-v1"&&Array.isArray(migration.columns)&&migration.columns.length>0&&migration.columns.length<=20,
    "unrecognized or incomplete migration proof");
  const ready=async(sql,params)=>{const rows=await tx.unsafe(sql,params);
    must(Array.isArray(rows)&&rows.length===1&&rows[0].ready===true,"live migration attestation failed");};
  await ready(V23_DISTANCE_READY_SQL,[]);
  if(tableCount===76)await verifyV24ProfileReady(tx);
  if(migration.kind==="ulc-additive-column-v1"){
    for(const c of migration.columns)await ready(ADDITIVE_COLUMN_PROBE_SQL,[c.table,c.column,c.type]);
  }
  return true;
}
export function assertAdditiveState(plan,state){
  const migration=plan?.additiveMigration??null;
  must(JSON.stringify(migration)===JSON.stringify(state?.additiveMigration??null)&&
    (migration===null||state?.additiveMigrationVerified===true),"live preflight proof is missing or differs from reviewed source");
  return true;
}
