// Bounded VL06 admission from the signed VL05 live baseline. No DDL or provider write.
// All independent exact-head review, PR gates, main CI and signed-live checks remain mandatory.
export const VL06_BASE="1a71e2bc02c055194ecc613fa4ad074b6cc65756";
export const VL06_MODE="reviewed-videolab-opt-in-worker-first";
export const VL06_PATHS=Object.freeze([
  {
    "path": "apps/ulc-linz/appbasis.database.json",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/appbasis.production.json",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/migrations/0020_ulc_linz_videolab_athlete_selection.sql",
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
    "path": "apps/ulc-linz/test/athletes-masterdata.postgres.e2e.test.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/test/athletes-restore-reconciliation.postgres.e2e.test.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/test/b08-masterdata-controller-parity.test.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/test/data-export.postgres.e2e.test.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/test/exercise-catalog-schema.test.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/test/kindertraining.postgres.e2e.test.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/test/lifecycle-persistence.postgres.e2e.test.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/test/lifecycle.postgres.e2e.test.ts",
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
    "path": "apps/ulc-linz/test/p03-draft-subject-write-fence.postgres.e2e.test.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/test/p03-live-training-session-actor-permission.postgres.e2e.test.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/test/p03-live-training-session-writer-guard.postgres.e2e.test.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/test/p03-live-training-session-writer-scope.postgres.e2e.test.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/test/p06-fresh-restore-fence-v19.postgres.e2e.test.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/test/p07-catalog-erasure-fence.postgres.e2e.test.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/test/p3-cross-owner-current69.postgres.e2e.test.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/test/p4-documentation-real-membership.postgres.e2e.test.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/test/p4-three-protected-modules-real-role.postgres.e2e.test.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/test/p5-one-pass-http-functional.postgres.e2e.test.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/test/privacy-schema-manifest-coverage.test.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/test/registration-calendar.postgres.e2e.test.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/test/retention-claim.postgres.e2e.test.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/test/trainer-identity.postgres.e2e.test.ts",
    "status": "M"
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
    "path": "apps/ulc-linz/test/videolab-session-isolation.test.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/test/videolab-sync.test.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/worker/exercise-catalog-protected-runtime-readiness.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/worker/masterdata-editor-controller-script.ts",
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
    "path": "apps/ulc-linz/worker/videolab-postgres.ts",
    "status": "M"
  },
  {
    "path": "apps/ulc-linz/worker/videolab-schema-readiness.ts",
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
    "path": "tooling/module-update-plan.test.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-app-generation.test.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-d4-preview-contract.test.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-d4-preview-migrate.test.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-database-contract.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-e2b-masterdata.postgres.test.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-g04-calendar-v17-preview.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-g04-calendar-v17-preview.test.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-g04-v17-activation-readiness.test.mjs",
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
    "path": "tooling/ulc-linz-k2-restore-integrity.postgres.test.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-lifecycle-schema-reconcile.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-lifecycle-schema-reconcile.postgres.test.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-p02-h-application-acl.test.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-p02-j-manifest-reconciliation.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-p02-j-manifest-reconciliation.test.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-p02-parity-rehearsal.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-p03-d-subject-fence.test.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-p03-e-marked-erasure.test.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-p24-favorites-deadlock-safe.postgres.test.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-p24-lock-order-concurrency.postgres.test.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-p3-release-inventory.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-p3-release-inventory.test.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-production-only-release.mjs",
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
    "path": "tooling/ulc-linz-production-only-vl06.mjs",
    "status": "A"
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
    "path": "tooling/ulc-linz-t52-individual-sets.test.mjs",
    "status": "M"
  }
].map(Object.freeze));
export function isExactVl06Release({baseline,oneSquash,changes}){
  if(baseline?.sourceSha!==VL06_BASE||!oneSquash||
      !Array.isArray(changes)||changes.length!==VL06_PATHS.length)return false;
  const expected=new Map(VL06_PATHS.map(x=>[x.path,x.status]));
  for(const x of changes){
    if(expected.get(x.path)!==x.status)return false;
    expected.delete(x.path);
  }
  return expected.size===0;
}
