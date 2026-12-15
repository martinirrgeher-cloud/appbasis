import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { loadGeneratedAppPreviewContract } from "./generated-app-preview-contract.mjs";
import { buildGeneratedAppPreviewPlan } from "./generated-app-preview-plan.mjs";
import { buildUlcLinzD4PreviewPlan } from "./ulc-linz-d4-preview-plan.mjs";
import { loadGeneratedAppPreviewMigrationPlan } from "./generated-app-preview-migrate.mjs";
import { renderGeneratedPreviewWorker } from "./generated-preview-worker-template.mjs";

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

test("ULC Linz satisfies the canonical generated preview contract for D4", async () => {
  const contract = await loadGeneratedAppPreviewContract(
    repositoryRoot,
    "ulc-linz",
  );

  assert.equal(contract.definition.appId, "ulc-linz");
  assert.deepEqual(contract.definition.modules, [
    "countdown",
    "athletes",
    "exercise-catalog",
    "training-blocks",
    "training-plans",
    "training-documentation",
  ]);
  assert.equal(contract.target.environment, "generated-preview-ulc-linz");
  assert.equal(contract.target.workerName, "appbasis-ulc-linz");
  assert.equal(contract.target.database, "appbasis_ulc_linz_preview");
  assert.equal(contract.databaseManifest.application, "ulc-linz");
});

test("ULC Linz is excluded from the generic generated preview lifecycle", async () => {
  await assert.rejects(
    buildGeneratedAppPreviewPlan({ appId: "ulc-linz" }),
    /must use the dedicated D4 preview lifecycle/,
  );
});

test("ULC Linz D4 dedicated preview plan resolves the reserved ULC target", async () => {
  const plan = await buildUlcLinzD4PreviewPlan();

  assert.equal(plan.appId, "ulc-linz");
  assert.equal(plan.environment, "generated-preview-ulc-linz");
  assert.equal(plan.workerName, "appbasis-ulc-linz");
  assert.equal(plan.migrationTarget, "appbasis_ulc_linz_preview");
  assert.equal(plan.entrypoint, "./worker/preview.ts");
});

test("ULC Linz D4 migration plan includes all app-owned lifecycle and security migrations", async () => {
  const { plan } = await loadGeneratedAppPreviewMigrationPlan({
    appId: "ulc-linz",
  });

  assert.equal(plan.length, 51);
  assert.equal(plan.at(-1)?.relativePath, "apps/ulc-linz/migrations/0021_ulc_linz_videolab_statistics_permission.sql");
  assert.deepEqual(
    plan
      .filter(({ ownerId }) => ownerId === "identity")
      .map(({ relativePath }) => relativePath),
    [
      "packages/identity/drizzle/0000_appbasis_identity_foundation.sql",
      "packages/identity/drizzle/0001_appbasis_identity_foundation.sql",
      "packages/identity/drizzle/0002_appbasis_identity_provisioning_audit.sql",
    ],
  );
  assert.deepEqual(
    plan
      .filter(({ ownerId }) => ownerId === "athletes")
      .map(({ relativePath }) => relativePath),
    [
      "modules/athletes/migrations/0000_appbasis_athletes_foundation.sql",
      "modules/athletes/migrations/0001_appbasis_athletes_deletion_markers.sql",
      "modules/athletes/migrations/0002_appbasis_athlete_contacts.sql",
      "modules/athletes/migrations/0003_appbasis_training_group_attendance_mode.sql",
    ],
  );
  assert.deepEqual(
    plan
      .filter(({ ownerId }) => ownerId === "exercise-catalog")
      .map(({ relativePath }) => relativePath),
    [
      "modules/exercise-catalog/migrations/0000_appbasis_exercise_catalog_foundation.sql",
      "modules/exercise-catalog/migrations/0001_appbasis_exercise_catalog_tenant_identity.sql",
      "modules/exercise-catalog/migrations/0002_appbasis_exercise_catalog_parity.sql",
      "modules/exercise-catalog/migrations/0003_appbasis_exercise_catalog_private_media_delete_state.sql",
      "modules/exercise-catalog/migrations/0004_appbasis_exercise_catalog_subject_lifecycle.sql",
      "modules/exercise-catalog/migrations/0005_appbasis_exercise_catalog_subject_deletion_write_fence.sql",
    ],
  );
  assert.deepEqual(
    plan
      .filter(({ ownerId }) => ownerId === "training-blocks")
      .map(({ relativePath }) => relativePath),
    [
      "modules/training-blocks/migrations/0000_appbasis_training_blocks_foundation.sql",
      "modules/training-blocks/migrations/0001_appbasis_training_blocks_parity_metadata.sql",
      "modules/training-blocks/migrations/0002_appbasis_training_block_multi_audience.sql",
      "modules/training-blocks/migrations/0003_appbasis_training_block_category.sql",
      "modules/training-blocks/migrations/0004_appbasis_training_block_favorite_deletion.sql",
      "modules/training-blocks/migrations/0005_appbasis_training_block_usage_subject.sql",
      "modules/training-blocks/migrations/0006_appbasis_training_block_usage_subject_tombstone_guard.sql",
    ],
  );
  assert.deepEqual(
    plan
      .filter(({ ownerId }) => ownerId === "training-documentation")
      .map(({ relativePath }) => relativePath),
    [
      "modules/training-documentation/migrations/0000_appbasis_training_documentation_foundation.sql",
      "modules/training-documentation/migrations/0001_appbasis_training_documentation_subject_deletion.sql",
      "modules/training-documentation/migrations/0002_unplanned_training_documentation.sql",
    ],
  );
  assert.deepEqual(
    plan
      .filter(({ ownerId }) => ownerId === "training-plans")
      .map(({ relativePath }) => relativePath),
    [
      "modules/training-plans/migrations/0000_appbasis_training_plans_foundation.sql",
      "modules/training-plans/migrations/0001_appbasis_training_plan_subject_deletion.sql",
    ],
  );
  assert.deepEqual(
    plan
      .filter(({ ownerId }) => ownerId === "ulc-linz-lifecycle")
      .map(({ relativePath }) => relativePath),
    [
      "apps/ulc-linz/migrations/0000_ulc_linz_lifecycle_scope.sql",
      "apps/ulc-linz/migrations/0001_ulc_linz_retention_deletion_claim.sql",
      "apps/ulc-linz/migrations/0002_ulc_linz_security_event_log.sql",
      "apps/ulc-linz/migrations/0003_ulc_linz_security_event_access.sql",
      "apps/ulc-linz/migrations/0004_ulc_linz_training_sessions.sql",
      "apps/ulc-linz/migrations/0005_ulc_linz_trainer_identity_audit.sql",
      "apps/ulc-linz/migrations/0006_ulc_linz_training_module_groups.sql",
      "apps/ulc-linz/migrations/0007_ulc_linz_exercise_catalog.sql",
      "apps/ulc-linz/migrations/0008_ulc_linz_session_registration.sql",
      "apps/ulc-linz/migrations/0009_ulc_linz_functionary_role.sql",
      "apps/ulc-linz/migrations/0010_ulc_linz_registration_notes.sql",
      "apps/ulc-linz/migrations/0011_ulc_linz_youth_training_content.sql",
      "apps/ulc-linz/migrations/0012_ulc_linz_youth_training_catalog.sql",
      "apps/ulc-linz/migrations/0013_ulc_linz_youth_categories.sql",
      "apps/ulc-linz/migrations/0014_ulc_linz_youth_group_categories.sql",
      "apps/ulc-linz/migrations/0015_ulc_linz_training_trainer_attendance.sql",
      "apps/ulc-linz/migrations/0016_ulc_linz_registration_calendar.sql",
      "apps/ulc-linz/migrations/0017_ulc_linz_training_subject_write_fence.sql",
      "apps/ulc-linz/migrations/0018_ulc_linz_training_subject_isolation_reconciliation.sql",
      "apps/ulc-linz/migrations/0019_ulc_linz_video_measurements.sql",
      "apps/ulc-linz/migrations/0020_ulc_linz_videolab_athlete_selection.sql",
      "apps/ulc-linz/migrations/0021_ulc_linz_videolab_statistics_permission.sql",
    ],
  );
});

test("ULC Linz D4 uses the canonical generated preview wrapper without app-specific drift", async () => {
  const actual = await readFile(
    resolve(repositoryRoot, "apps/ulc-linz/worker/preview.ts"),
    "utf8",
  );
  const expected = renderGeneratedPreviewWorker({ appId: "ulc-linz" });

  assert.equal(actual, expected);
});
