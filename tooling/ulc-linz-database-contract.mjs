import { isDeepStrictEqual } from "node:util";

import { createGeneratedDatabaseManifest } from "./generated-database-manifest.mjs";

const ULC_LINZ_MODULE_DATABASE_DEFINITIONS = Object.freeze([
  Object.freeze({
    moduleId: "countdown",
    database: null,
  }),
  Object.freeze({
    moduleId: "athletes",
    database: Object.freeze({
      schemaVersion: 4,
      migrations: Object.freeze([
        "modules/athletes/migrations/0000_appbasis_athletes_foundation.sql",
        "modules/athletes/migrations/0001_appbasis_athletes_deletion_markers.sql",
        "modules/athletes/migrations/0002_appbasis_athlete_contacts.sql",
        "modules/athletes/migrations/0003_appbasis_training_group_attendance_mode.sql",
      ]),
    }),
  }),
]);

export const ULC_LINZ_LIFECYCLE_DATABASE_OWNER = Object.freeze({
  id: "ulc-linz-lifecycle",
  root: "apps/ulc-linz",
  schemaVersion: 24,
  migrations: Object.freeze([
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
    "apps/ulc-linz/migrations/0022_ulc_linz_videolab_distance.sql",
    "apps/ulc-linz/migrations/0023_ulc_linz_permission_profile_catalog.sql",
  ]),
});

/**
 * ULC's app-owned database contract is emitted by createAppSkeleton() through
 * the canonical generated database manifest. This helper validates that the
 * generated manifest still contains exactly the ULC owner expected by M5/M6;
 * it does not append or maintain a second generator path.
 */
export function createExpectedUlcLinzDatabaseManifest(definition) {
  if (definition?.appId !== "ulc-linz") {
    throw new Error("ULC Linz database contract requires appId ulc-linz.");
  }
  const generated = createGeneratedDatabaseManifest(definition, {
    moduleDefinitions: ULC_LINZ_MODULE_DATABASE_DEFINITIONS,
  });
  if (generated === null) {
    throw new Error("ULC Linz database contract requires generated platform owners.");
  }
  const owner = generated.owners.find(
    (candidate) => candidate.id === ULC_LINZ_LIFECYCLE_DATABASE_OWNER.id,
  );
  if (!isDeepStrictEqual(owner, ULC_LINZ_LIFECYCLE_DATABASE_OWNER)) {
    throw new Error("Canonical ULC Linz database owner drifted.");
  }
  return generated;
}
