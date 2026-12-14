import assert from "node:assert/strict";
import test from "node:test";

import {
  applyUlcLinzD4PreviewMigrations,
  assertUlcLinzD4PreviewMigrationEnvironment,
  loadUlcLinzD4PreviewMigrationPlan,
} from "./ulc-linz-d4-preview-migrate.mjs";

const DATABASE_URL =
  "postgresql://preview_owner:secret@example.test/appbasis_ulc_linz_preview";

test("accepts only the dedicated ULC preview database as migration target", async () => {
  const contract = await assertUlcLinzD4PreviewMigrationEnvironment({
    APPBASIS_GENERATED_APP_ID: "ulc-linz",
    APPBASIS_MIGRATION_TARGET: "appbasis_ulc_linz_preview",
    APPBASIS_APPLY_MIGRATIONS: "1",
  });

  assert.equal(contract.definition.appId, "ulc-linz");
  assert.equal(contract.target.database, "appbasis_ulc_linz_preview");
});

test("rejects the generic preview environment as ULC migration target", async () => {
  await assert.rejects(
    assertUlcLinzD4PreviewMigrationEnvironment({
      APPBASIS_GENERATED_APP_ID: "ulc-linz",
      APPBASIS_MIGRATION_TARGET: "generated-preview-ulc-linz",
      APPBASIS_APPLY_MIGRATIONS: "1",
    }),
    /does not match the dedicated ULC preview database/,
  );
});

test("appends the preview-only security isolation after the canonical ULC migrations", async () => {
  const { plan } = await loadUlcLinzD4PreviewMigrationPlan();

  assert.equal(plan.length, 50);
  assert.ok(
    plan.some(
      ({ relativePath }) =>
        relativePath ===
        "modules/athletes/migrations/0003_appbasis_training_group_attendance_mode.sql",
    ),
  );
  assert.equal(
    plan.at(-18)?.relativePath,
    "apps/ulc-linz/migrations/0003_ulc_linz_security_event_access.sql",
  );
  assert.equal(
    plan.at(-17)?.relativePath,
    "apps/ulc-linz/migrations/0004_ulc_linz_training_sessions.sql",
  );
  assert.equal(
    plan.at(-16)?.relativePath,
    "apps/ulc-linz/migrations/0005_ulc_linz_trainer_identity_audit.sql",
  );
  assert.equal(
    plan.at(-15)?.relativePath,
    "apps/ulc-linz/migrations/0006_ulc_linz_training_module_groups.sql",
  );
  assert.equal(
    plan.at(-14)?.relativePath,
    "apps/ulc-linz/migrations/0007_ulc_linz_exercise_catalog.sql",
  );
  assert.equal(
    plan.at(-13)?.relativePath,
    "apps/ulc-linz/migrations/0008_ulc_linz_session_registration.sql",
  );
  assert.equal(
    plan.at(-12)?.relativePath,
    "apps/ulc-linz/migrations/0009_ulc_linz_functionary_role.sql",
  );
  assert.equal(
    plan.at(-11)?.relativePath,
    "apps/ulc-linz/migrations/0010_ulc_linz_registration_notes.sql",
  );
  assert.equal(
    plan.at(-10)?.relativePath,
    "apps/ulc-linz/migrations/0011_ulc_linz_youth_training_content.sql",
  );
  assert.equal(
    plan.at(-9)?.relativePath,
    "apps/ulc-linz/migrations/0012_ulc_linz_youth_training_catalog.sql",
  );
  assert.equal(
    plan.at(-8)?.relativePath,
    "apps/ulc-linz/migrations/0013_ulc_linz_youth_categories.sql",
  );
  assert.equal(
    plan.at(-7)?.relativePath,
    "apps/ulc-linz/migrations/0014_ulc_linz_youth_group_categories.sql",
  );
  assert.equal(
    plan.at(-6)?.relativePath,
    "apps/ulc-linz/migrations/0015_ulc_linz_training_trainer_attendance.sql",
  );
  assert.equal(
    plan.at(-5)?.relativePath,
    "apps/ulc-linz/migrations/0016_ulc_linz_registration_calendar.sql",
  );
  assert.equal(
    plan.at(-4)?.relativePath,
    "apps/ulc-linz/migrations/0017_ulc_linz_training_subject_write_fence.sql",
  );
  assert.equal(
    plan.at(-3)?.relativePath,
    "apps/ulc-linz/migrations/0018_ulc_linz_training_subject_isolation_reconciliation.sql",
  );
  assert.equal(
    plan.at(-2)?.relativePath,
    "apps/ulc-linz/migrations/0019_ulc_linz_video_measurements.sql",
    "apps/ulc-linz/migrations/0020_ulc_linz_videolab_athlete_selection.sql",
  );
  assert.equal(
    plan.at(-1)?.relativePath,
    "apps/ulc-linz/preview-migrations/0000_d4_security_role_isolation.sql",
  );

  const sql = plan.at(-1)?.statements.join("\n") ?? "";
  assert.match(
    sql,
    /rolname = 'appbasis_ulc_linz_preview_security_ingest'/,
  );
  assert.match(sql, /already exists/);
  assert.match(
    sql,
    /CREATE ROLE appbasis_ulc_linz_preview_security_ingest\s+NOLOGIN/,
  );
  for (const sharedRole of [
    "ulc_linz_security_event_ingest",
    "ulc_linz_security_event_cleanup",
    "ulc_linz_security_event_read",
  ]) {
    assert.match(sql, new RegExp(sharedRole));
  }
  assert.match(
    sql,
    /TO appbasis_ulc_linz_preview_security_ingest/,
  );
  assert.match(
    sql,
    /GRANT USAGE ON SCHEMA public\s+TO appbasis_ulc_linz_preview_security_ingest/,
  );
  assert.match(
    sql,
    /GRANT USAGE ON SEQUENCE public\.ulc_linz_security_event_log_id_seq/,
  );
});

test("executes canonical migrations and preview isolation in one transaction", async () => {
  let beginCount = 0;
  const statements = [];
  const createDatabase = () => ({
    client: {
      async begin(callback) {
        beginCount += 1;
        const transaction = async (strings) => {
          const sql = Array.isArray(strings) ? strings.join("?") : String(strings);
          if (sql.includes("current_database()")) {
            return [{ database_name: "appbasis_ulc_linz_preview" }];
          }
          if (sql.includes("public_objects")) return [];
          throw new Error("Unexpected tagged SQL: " + sql);
        };
        transaction.unsafe = async (sql) => {
          statements.push(sql);
          return [];
        };
        return callback(transaction);
      },
      async end() {},
    },
  });

  const result = await applyUlcLinzD4PreviewMigrations(
    { connectionString: DATABASE_URL },
    { createDatabase },
  );

  assert.equal(beginCount, 1);
  assert.equal(result.migrationCount, 50);
  const canonicalIndex = statements.findIndex((sql) =>
    sql.includes("GRANT INSERT (") &&
    sql.includes("TO ulc_linz_security_event_ingest"),
  );
  const previewIndex = statements.findIndex((sql) =>
    sql.includes("CREATE ROLE appbasis_ulc_linz_preview_security_ingest"),
  );
  assert.ok(canonicalIndex >= 0);
  assert.ok(previewIndex > canonicalIndex);
});
