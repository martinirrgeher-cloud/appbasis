import { readFile } from "node:fs/promises";

import { describe, expect, it } from "vitest";

type AppManifest = {
  appId: string;
  modules: string[];
  platformServices: string[];
};

type PersistentOwnerContract = {
  id: string;
  schemaVersion: number;
  migrations: string[];
};

type DatabaseManifest = {
  application: string;
  owners: PersistentOwnerContract[];
};

type PersistentTableInventory = {
  id: string;
  owner: string;
  privacyClass: string;
  retentionPolicy: string;
  deletionEvidence: string;
  retentionEvidence: string;
};

type DataInventory = {
  schemaVersion: number;
  application: string;
  scope: string;
  persistentOwners: Array<
    PersistentOwnerContract & {
      lifecycleStatus: string;
      notes: string[];
    }
  >;
  persistentTables: PersistentTableInventory[];
  runtimeModules: string[];
  backingStores: {
    memberships: {
      status: string;
      sourceContract: string;
      owner: string;
      table: string;
    };
    subjectScopes: {
      status: string;
      sourceContract: string;
      owner: string;
      table: string;
    };
  };
  objectStorage: {
    status: string;
    futureIntroduction: string;
  };
  m5: Record<string, string>;
  staging: {
    activation: string;
    controllerApproval: string;
    productionReady: boolean;
  };
};

const inventoryUrl = new URL("../privacy/m5-data-inventory.json", import.meta.url);
const appManifestUrl = new URL("../appbasis.app.json", import.meta.url);
const databaseManifestUrl = new URL("../appbasis.database.json", import.meta.url);
const authorizationUrl = new URL("../worker/authorization.ts", import.meta.url);
const scopePersistenceUrl = new URL("../worker/scope-persistence.ts", import.meta.url);
const lifecycleServiceUrl = new URL("../worker/lifecycle-service.ts", import.meta.url);
const retentionUrl = new URL("../worker/retention.ts", import.meta.url);
const athleteRepositoryUrl = new URL(
  "../../../modules/athletes/src/postgres-masterdata-repository.ts",
  import.meta.url,
);
const protectedLifecycleUrl = new URL(
  "../worker/protected-lifecycle-operations.ts",
  import.meta.url,
);
const restoreUrl = new URL("../worker/restore-reconciliation.ts", import.meta.url);
const repoRootUrl = new URL("../../../", import.meta.url);

async function readJson<T>(url: URL): Promise<T> {
  return JSON.parse(await readFile(url, "utf8")) as T;
}

function sorted(values: string[]): string[] {
  return [...values].sort((left, right) => left.localeCompare(right));
}

function sortedOwnerContracts(
  owners: readonly PersistentOwnerContract[],
): PersistentOwnerContract[] {
  return owners
    .map((owner) => ({
      id: owner.id,
      schemaVersion: owner.schemaVersion,
      migrations: [...owner.migrations],
    }))
    .sort((left, right) => left.id.localeCompare(right.id));
}

function createdTableNames(sql: string): string[] {
  const names: string[] = [];
  const pattern = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:"?public"?\.)?"?([A-Za-z0-9_]+)"?/gi;
  for (const match of sql.matchAll(pattern)) {
    const name = match[1];
    if (name !== undefined) names.push(name);
  }
  return names;
}

async function persistentTablesFromMigrations(
  databaseManifest: DatabaseManifest,
): Promise<Array<{ owner: string; id: string }>> {
  const tables: Array<{ owner: string; id: string }> = [];
  for (const owner of databaseManifest.owners) {
    for (const migration of owner.migrations) {
      const sql = await readFile(new URL(migration, repoRootUrl), "utf8");
      for (const id of createdTableNames(sql)) tables.push({ owner: owner.id, id });
    }
  }
  return tables;
}

function sortedTableKeys(tables: readonly { owner: string; id: string }[]): string[] {
  return sorted(tables.map((table) => `${table.owner}:${table.id}`));
}

describe("ULC Linz M5 C/D data inventory", () => {
  it("tracks the exact current persistent owners and invalidates future persistence by default", async () => {
    const [inventory, appManifest, databaseManifest] = await Promise.all([
      readJson<DataInventory>(inventoryUrl),
      readJson<AppManifest>(appManifestUrl),
      readJson<DatabaseManifest>(databaseManifestUrl),
    ]);

    expect(inventory.schemaVersion).toBe(2);
    expect(inventory.application).toBe("ulc-linz");
    const currentVersion=databaseManifest.owners.find(owner=>owner.id==="ulc-linz-lifecycle")?.schemaVersion;
    expect(currentVersion).toBeGreaterThanOrEqual(23);
    expect(inventory.scope).toBe(`repository-declared-schema-v${currentVersion}-review-not-runtime-evidence`);
    expect(databaseManifest.application).toBe(inventory.application);
    expect(appManifest.appId).toBe(inventory.application);
    expect(appManifest.modules).toEqual([
      "countdown",
      "athletes",
      "exercise-catalog",
      "training-blocks",
      "training-plans",
      "training-documentation",
    ]);
    expect(inventory.runtimeModules).toEqual([
      "countdown",
      "athletes",
      "exercise-catalog",
      "training-blocks",
      "training-plans",
      "training-documentation",
    ]);
    expect(inventory.runtimeModules).toEqual(appManifest.modules);
    expect(inventory.m5.unknownRuntimeModule).toBe("fail-closed");

    // The inventory now tracks the published repository manifest exactly.
    // The prior seven v9→v16 changes remain historical; the three v18 additions are now registered.
    // Any FUTURE
    // migration must update the inventory rather than silently pass CI.
    // This says nothing about what schema has actually been deployed.
    const inventoryOwners = sortedOwnerContracts(inventory.persistentOwners);
    const publishedOwners = sortedOwnerContracts(databaseManifest.owners);
    expect(publishedOwners).toEqual(inventoryOwners);
    // The v19 inventory must retain lifecycle status and evidence notes
    // for every owner; copying only the migration manifest silently drops
    // the privacy contract even when the table count is correct.
    expect(inventory.persistentOwners).toHaveLength(8);
    for (const owner of inventory.persistentOwners) {
      expect(owner.lifecycleStatus).toBeTruthy();
      expect(owner.notes.length).toBeGreaterThan(0);
    }
    expect(inventory.staging).toMatchObject({
      activation: "blocked",
      controllerApproval: "pending",
      productionReady: false,
    });

    const ulcOwner = inventoryOwners.find((owner) =>
      owner.id === "ulc-linz-lifecycle"
    );
    expect(ulcOwner).toBeDefined();
    expect(ulcOwner?.schemaVersion).toBe(currentVersion);
    expect(ulcOwner?.migrations).toHaveLength(currentVersion!);
    expect(new Set(ulcOwner?.migrations).size).toBe(currentVersion);
    expect(ulcOwner?.migrations.slice(9,23)).toEqual([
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
    ]);
    expect(ulcOwner?.migrations[23]).toBe("apps/ulc-linz/migrations/0023_ulc_linz_permission_profile_catalog.sql");
    expect(databaseManifest.owners.map((owner) => owner.id)).toEqual([
      "identity",
      "permissions",
      "athletes",
      "exercise-catalog",
      "training-blocks",
      "training-documentation",
      "training-plans",
      "ulc-linz-lifecycle",
    ]);
    expect(appManifest.platformServices).toEqual(["identity", "permissions"]);
    expect(
      inventory.persistentOwners
        .filter(
          (owner) =>
            owner.id !== "athletes" &&
            owner.id !== "exercise-catalog" &&
            owner.id !== "training-blocks" &&
            owner.id !== "training-documentation" &&
            owner.id !== "training-plans" &&
            owner.id !== "ulc-linz-lifecycle",
        )
        .every((owner) => owner.lifecycleStatus === "verified-current-scope"),
    ).toBe(true);
    expect(
      inventory.persistentOwners.find(
        (owner) => owner.id === "ulc-linz-lifecycle",
      ),
    ).toMatchObject({
      schemaVersion: currentVersion,
      lifecycleStatus: "training-and-catalog-data-lifecycle-pending",
      notes: expect.arrayContaining([
        "app-owned-training-session-and-attendance-lifecycle-pending",
        "app-owned-training-registration-and-change-history-lifecycle-pending",
        "app-owned-exercise-catalog-configuration-not-personal",
        "exercise-favorite-lifecycle-pending",
      ]),
    });
    expect(
      inventory.persistentOwners.find((owner) => owner.id === "athletes"),
    ).toMatchObject({
      lifecycleStatus:
        "deletion-retention-restore-repository-verified-production-activation-pending",
      notes: expect.arrayContaining([
        "repository-retention-deletes-personal-masterdata-and-group-memberships-after-12-calendar-months",
        "production-retention-activation-pending-athletes-schema-deploy",
        "restore-reconciliation-repository-verified-production-activation-pending",
      ]),
    });


    expect(
      inventory.persistentOwners.find(
        (owner) => owner.id === "training-blocks",
      ),
    ).toMatchObject({
      schemaVersion: 7,
      lifecycleStatus: "training-block-data-lifecycle-pending",
      notes: expect.arrayContaining([
        "training-block-template-revision-favorite-usage-lifecycle-pending",
        "training-block-notes-may-contain-user-entered-content",
        "ulc-preview-schema-v6-migration-and-verification-pending",
        "ulc-preview-v7-db-tombstone-guard-migration-and-verification-pending",
        "production-lifecycle-activation-not-authorized",
      ]),
    });

    expect(
      inventory.persistentOwners.find(
        (owner) => owner.id === "training-documentation",
      ),
    ).toMatchObject({
      schemaVersion: 3,
      lifecycleStatus: "training-documentation-data-lifecycle-pending",
      notes: expect.arrayContaining([
        "training-documentation-revision-and-attendance-lifecycle-pending",
        "training-documentation-notes-may-contain-user-entered-content",
        "preview-and-production-lifecycle-activation-not-authorized",
      ]),
    });

    expect(
      inventory.persistentOwners.find(
        (owner) => owner.id === "training-plans",
      ),
    ).toMatchObject({
      schemaVersion: 2,
      lifecycleStatus:
        "subject-deletion-marker-repository-verified-app-activation-pending",
      notes: expect.arrayContaining([
        "training-plan-subject-revision-and-item-purge-repository-verified",
        "training-plan-deletion-marker-retention-35-days",
        "training-plan-restore-reconciliation-repository-verified",
        "training-plan-notes-and-comments-may-contain-user-entered-content",
        "preview-and-production-lifecycle-activation-not-authorized",
      ]),
    });

    expect(
      inventory.persistentOwners.find(
        (owner) => owner.id === "exercise-catalog",
      ),
    ).toMatchObject({
      schemaVersion: 6,
      lifecycleStatus: "repository-schema-v6-published-preview-v5-privacy-activation-pending",
      notes: expect.arrayContaining([
        "standard-module-target-schema-v6-published-in-repository",
        "ulc-preview-v5-schema-69-installed-runtime-abnahme-pending",
        "production-runtime-cutover-not-authorized",
        "exercise-catalog-configuration-not-personal",
        "exercise-favorite-lifecycle-pending",
      ]),
    });

    expect(inventory.objectStorage).toEqual({
      status: "not-configured",
      futureIntroduction: "invalidates-current-evidence",
    });
    expect(inventory.m5).toEqual({
      deletionPolicy: "fail-closed-pending-training-and-catalog-data-lifecycle",
      retentionPolicy: "fail-closed-pending-training-and-catalog-data-lifecycle",
      restoreReconciliation: "fail-closed-pending-training-and-catalog-data-lifecycle",
      unknownPersistentOwner: "fail-closed",
      unknownPersistentTable: "fail-closed",
      unknownRuntimeModule: "fail-closed",
      unknownBackingStore: "fail-closed",
      futureObjectStorage: "fail-closed",
    });
  });

  it("classifies every currently created PostgreSQL table with no open or unmapped lifecycle", async () => {
    const [inventory, databaseManifest] = await Promise.all([
      readJson<DataInventory>(inventoryUrl),
      readJson<DatabaseManifest>(databaseManifestUrl),
    ]);
    const migrationTables = await persistentTablesFromMigrations(databaseManifest);

    expect(sortedTableKeys(inventory.persistentTables)).toEqual(
      sortedTableKeys(migrationTables),
    );
    expect(inventory.persistentTables).toHaveLength(75);
    for (const table of inventory.persistentTables) {
      expect(table.privacyClass.length).toBeGreaterThan(0);
      expect(table.retentionPolicy.length).toBeGreaterThan(0);
      expect(table.retentionPolicy).not.toBe("unmapped");
      expect(table.deletionEvidence).not.toBe("open");
      expect(table.retentionEvidence).not.toBe("open");
    }

    expect(
      inventory.persistentTables.find(
        (table) => table.owner === "training-blocks" &&
          table.id === "appbasis_training_block_usage_subject",
      ),
    ).toMatchObject({
      privacyClass: "personal-training-plan-subject-attribution",
      deletionEvidence: "repository-verified-app-integration-pending",
      retentionEvidence: "fail-closed-retention-not-activated",
    });
    expect(
      inventory.persistentTables.find(
        (table) => table.owner === "training-blocks" &&
          table.id === "appbasis_training_block_usage_subject_deletion",
      ),
    ).toMatchObject({
      privacyClass: "minimal-delete-reconciliation-state",
      retentionPolicy: "35-days-after-subject-deletion",
      retentionEvidence: "fail-closed-purge-not-implemented",
    });

    expect(
      inventory.persistentTables.find(
        (table) =>
          table.owner === "training-blocks" &&
          table.id === "appbasis_training_block_favorite_deletion",
      ),
    ).toMatchObject({
      privacyClass: "minimal-delete-reconciliation-state",
      retentionPolicy: "35-days-after-subject-deletion",
      deletionEvidence: "repository-verified-marker-write-activation-pending",
      retentionEvidence: "fail-closed-purge-not-implemented",
    });

    expect(
      inventory.persistentTables.find(
        (table) =>
          table.owner === "training-plans" &&
          table.id === "appbasis_training_plan_subject_deletion",
      ),
    ).toMatchObject({
      privacyClass: "minimal-delete-reconciliation-state",
      retentionPolicy: "35-days-after-subject-deletion",
      deletionEvidence: "repository-verified-production-activation-pending",
      retentionEvidence: "repository-verified-production-activation-pending",
    });

    expect(
      inventory.persistentTables.find((table) => table.id === "appbasis_athlete"),
    ).toMatchObject({
      privacyClass: "athlete-master-data",
      retentionPolicy: "12-months-after-deactivation",
      deletionEvidence: "verified",
      retentionEvidence: "verified",
    });
    expect(
      inventory.persistentTables.find((table) => table.id === "appbasis_trainer"),
    ).toMatchObject({
      privacyClass: "trainer-master-data",
      retentionPolicy: "12-months-after-deactivation",
      deletionEvidence: "verified",
      retentionEvidence: "verified",
    });
    expect(
      inventory.persistentTables.find(
        (table) => table.id === "appbasis_athlete_group_membership",
      ),
    ).toMatchObject({
      privacyClass: "athlete-training-membership",
      retentionPolicy: "delete-with-athlete-after-12-months-deactivation",
      deletionEvidence: "verified",
      retentionEvidence: "verified",
    });
    expect(
      inventory.persistentTables.find(
        (table) => table.id === "appbasis_trainer_group_membership",
      ),
    ).toMatchObject({
      privacyClass: "trainer-training-membership",
      retentionPolicy: "delete-with-trainer-after-12-months-deactivation",
      deletionEvidence: "verified",
      retentionEvidence: "verified",
    });
    expect(
      inventory.persistentTables.find((table) => table.id === "appbasis_training_group"),
    ).toMatchObject({
      privacyClass: "training-group-configuration",
      deletionEvidence: "not-personal",
      retentionEvidence: "not-personal",
    });
    expect(
      inventory.persistentTables.find(
        (table) => table.id === "appbasis_athletes_deletion",
      ),
    ).toMatchObject({
      privacyClass: "minimal-delete-reconciliation-state",
      retentionPolicy: "35-days",
      deletionEvidence: "retained-by-policy",
      retentionEvidence: "verified",
    });

    expect(
      inventory.persistentTables.find((table) => table.id === "appbasis_person"),
    ).toMatchObject({
      retentionPolicy: "12-months-after-exit-or-purpose-end",
      deletionEvidence: "verified",
      retentionEvidence: "verified",
    });
    expect(
      inventory.persistentTables.find(
        (table) => table.id === "appbasis_permission_administration_audit",
      ),
    ).toMatchObject({
      retentionPolicy: "12-months",
      deletionEvidence: "retained-by-policy",
      retentionEvidence: "verified",
    });
    expect(
      inventory.persistentTables.find(
        (table) => table.id === "ulc_linz_lifecycle_deletion",
      ),
    ).toMatchObject({
      retentionPolicy: "35-days",
      deletionEvidence: "retained-by-policy",
      retentionEvidence: "verified",
    });
    expect(
      inventory.persistentTables.find(
        (table) => table.id === "ulc_linz_lifecycle_audit",
      ),
    ).toMatchObject({
      privacyClass: "audit-security-data",
      retentionPolicy: "12-months",
      deletionEvidence: "retained-by-policy",
      retentionEvidence: "verified",
    });
    expect(
      inventory.persistentTables.find(
        (table) => table.id === "ulc_linz_security_event_log",
      ),
    ).toMatchObject({
      privacyClass: "audit-security-data",
      retentionPolicy: "12-months",
      deletionEvidence: "retained-by-policy",
      retentionEvidence: "verified",
    });
    expect(
      inventory.persistentTables.find(
        (table) => table.id === "ulc_linz_trainer_identity_audit",
      ),
    ).toMatchObject({
      privacyClass: "audit-security-data",
      retentionPolicy: "12-months",
      deletionEvidence: "retained-by-policy",
      retentionEvidence: "fail-closed-pending-purge-activation",
    });
    expect(
      inventory.persistentTables.find(
        (table) => table.id === "ulc_linz_training_session",
      ),
    ).toMatchObject({
      privacyClass: "training-session-data",
      retentionPolicy: "pending-training-data-lifecycle-contract",
      deletionEvidence: "fail-closed-pending-lifecycle",
      retentionEvidence: "fail-closed-pending-lifecycle",
    });
    expect(
      inventory.persistentTables.find(
        (table) => table.id === "ulc_linz_training_attendance",
      ),
    ).toMatchObject({
      privacyClass: "athlete-training-attendance",
      retentionPolicy: "pending-training-data-lifecycle-contract",
      deletionEvidence: "fail-closed-pending-lifecycle",
      retentionEvidence: "fail-closed-pending-lifecycle",
    });
    expect(
      inventory.persistentTables.find(
        (table) => table.id === "ulc_linz_training_module_group",
      ),
    ).toMatchObject({
      privacyClass: "training-module-configuration",
      retentionPolicy: "configuration-lifecycle-not-personal",
      deletionEvidence: "not-personal",
      retentionEvidence: "not-personal",
    });
    for (const id of [
      "ulc_linz_exercise_catalog_item",
      "ulc_linz_exercise_parameter",
      "ulc_linz_exercise_group",
    ]) {
      expect(
        inventory.persistentTables.find((table) => table.id === id),
      ).toMatchObject({
        privacyClass: "exercise-catalog-configuration",
        retentionPolicy: "configuration-lifecycle-not-personal",
        deletionEvidence: "not-personal",
        retentionEvidence: "not-personal",
      });
    }

    for (const id of [
      "appbasis_exercise_catalog_item",
      "appbasis_exercise_catalog_parameter",
      "appbasis_exercise_catalog_audience",
    ]) {
      expect(
        inventory.persistentTables.find((table) => table.id === id),
      ).toMatchObject({
        owner: "exercise-catalog",
        privacyClass: "exercise-catalog-configuration",
        retentionPolicy: "configuration-lifecycle-not-personal",
        deletionEvidence: "not-personal",
        retentionEvidence: "not-personal",
      });
    }
    expect(
      inventory.persistentTables.find(
        (table) => table.id === "appbasis_exercise_catalog_favorite",
      ),
    ).toMatchObject({
      owner: "exercise-catalog",
      privacyClass: "exercise-catalog-user-preference",
      retentionPolicy: "pending-exercise-catalog-user-preference-lifecycle",
      deletionEvidence: "fail-closed-pending-lifecycle",
      retentionEvidence: "fail-closed-pending-lifecycle",
    });
    expect(
      inventory.persistentTables.find(
        (table) => table.id === "ulc_linz_exercise_favorite",
      ),
    ).toMatchObject({
      privacyClass: "exercise-catalog-user-preference",
      retentionPolicy: "pending-exercise-catalog-user-preference-lifecycle",
      deletionEvidence: "fail-closed-pending-lifecycle",
      retentionEvidence: "fail-closed-pending-lifecycle",
    });

    for (const id of [
      "appbasis_training_block",
      "appbasis_training_block_revision",
      "appbasis_training_block_revision_item",
      "appbasis_training_block_revision_item_parameter",
    ]) {
      expect(
        inventory.persistentTables.find((table) => table.id === id),
      ).toMatchObject({
        owner: "training-blocks",
        privacyClass: "training-block-data",
        retentionPolicy: "pending-training-data-lifecycle-contract",
        deletionEvidence: "fail-closed-pending-lifecycle",
        retentionEvidence: "fail-closed-pending-lifecycle",
      });
    }

    expect(
      inventory.persistentTables.find(
        (table) => table.id === "appbasis_training_block_favorite",
      ),
    ).toMatchObject({
      owner: "training-blocks",
      privacyClass: "training-block-user-preference",
      retentionPolicy: "pending-training-block-user-preference-lifecycle",
      deletionEvidence: "fail-closed-pending-lifecycle",
      retentionEvidence: "fail-closed-pending-lifecycle",
    });
    expect(
      inventory.persistentTables.find(
        (table) => table.id === "appbasis_training_block_usage",
      ),
    ).toMatchObject({
      owner: "training-blocks",
      privacyClass: "training-block-training-usage-metadata",
      retentionPolicy: "pending-training-data-lifecycle-contract",
      deletionEvidence: "fail-closed-pending-lifecycle",
      retentionEvidence: "fail-closed-pending-lifecycle",
    });

    for (const id of [
      "appbasis_training_documentation",
      "appbasis_training_documentation_revision",
    ]) {
      expect(
        inventory.persistentTables.find((table) => table.id === id),
      ).toMatchObject({
        owner: "training-documentation",
        privacyClass: "training-documentation-data",
        retentionPolicy: "pending-training-data-lifecycle-contract",
        deletionEvidence: "fail-closed-pending-lifecycle",
        retentionEvidence: "fail-closed-pending-lifecycle",
      });
    }

    for (const id of [
      "appbasis_training_plan",
      "appbasis_training_plan_revision",
      "appbasis_training_plan_revision_item",
    ]) {
      expect(
        inventory.persistentTables.find((table) => table.id === id),
      ).toMatchObject({
        owner: "training-plans",
        privacyClass: "training-plan-data",
        retentionPolicy: "pending-training-data-lifecycle-contract",
        deletionEvidence: "fail-closed-pending-lifecycle",
        retentionEvidence: "fail-closed-pending-lifecycle",
      });
    }

    expect(
      inventory.persistentTables.find((table) => table.id === "verification"),
    ).toMatchObject({
      deletionEvidence: "fail-closed-unused",
      retentionEvidence: "fail-closed-unused",
    });
  });

  it("binds membership and subject-scope resolver ports to the ULC app-owned PostgreSQL owner", async () => {
    const [
      inventory,
      authorizationSource,
      scopePersistenceSource,
      lifecycleServiceSource,
    ] = await Promise.all([
      readJson<DataInventory>(inventoryUrl),
      readFile(authorizationUrl, "utf8"),
      readFile(scopePersistenceUrl, "utf8"),
      readFile(lifecycleServiceUrl, "utf8"),
    ]);

    expect(inventory.backingStores.memberships).toEqual({
      status: "bound",
      sourceContract: "UlcLinzMembershipResolver",
      owner: "ulc-linz-lifecycle",
      table: "ulc_linz_membership",
    });
    expect(inventory.backingStores.subjectScopes).toEqual({
      status: "bound",
      sourceContract: "UlcLinzSubjectScopeResolver",
      owner: "ulc-linz-lifecycle",
      table: "ulc_linz_subject_scope",
    });
    expect(authorizationSource).toContain("export interface UlcLinzMembershipResolver");
    expect(authorizationSource).toContain("export interface UlcLinzSubjectScopeResolver");
    expect(scopePersistenceSource).toContain("implements UlcLinzMembershipResolver, UlcLinzSubjectScopeResolver");
    expect(lifecycleServiceSource).toContain("actorMembership.sourceRole !== \"admin\"");
    expect(lifecycleServiceSource).toContain("target.sourceRole === \"admin\"");
  });

  it("pins deletion/retention while keeping athletes restore reconciliation fail-closed", async () => {
    const [
      scopePersistenceSource,
      retentionSource,
      athleteRepositorySource,
      protectedLifecycleSource,
      restoreSource,
    ] = await Promise.all([
      readFile(scopePersistenceUrl, "utf8"),
      readFile(retentionUrl, "utf8"),
      readFile(athleteRepositoryUrl, "utf8"),
      readFile(protectedLifecycleUrl, "utf8"),
      readFile(restoreUrl, "utf8"),
    ]);

    expect(scopePersistenceSource).toContain("addCalendarMonthsClamped(target.endedAt, 12)");
    expect(scopePersistenceSource).toContain("interval '35 days'");
    expect(scopePersistenceSource).toContain("WHERE purge_after < $1");
    expect(scopePersistenceSource).toContain("retention.exception.set");
    expect(scopePersistenceSource).toContain("identity.delete.completed");
    expect(scopePersistenceSource).toContain("interval '12 months'");
    expect(retentionSource).toContain("status === \"exception\"");
    expect(retentionSource).toContain("deleteUlcLinzIdentity(");
    expect(retentionSource).toContain("purgeExpiredLifecycleAuditEvents");
    expect(retentionSource).not.toContain("purgeDeactivatedPersonalData");
    expect(athleteRepositorySource).toContain("is_active = false");
    expect(athleteRepositorySource).toContain("updated_at + interval '12 months'");
    expect(athleteRepositorySource).toContain(
      "DELETE FROM appbasis_athlete_group_membership",
    );
    expect(athleteRepositorySource).toContain(
      "DELETE FROM appbasis_trainer_group_membership",
    );
    expect(athleteRepositorySource).toContain(
      "INSERT INTO appbasis_athletes_deletion",
    );
    expect(athleteRepositorySource).toContain(
      "listCurrentDeletionMarkers",
    );
    expect(athleteRepositorySource).toContain(
      "reconcileDeletionMarker",
    );
    expect(protectedLifecycleSource).not.toContain(
      "PostgresAthleteMasterdataRepository",
    );
    expect(restoreSource).toContain("WHERE purge_after >= $1");
    expect(restoreSource).toContain("reconcileUlcLinzRestoredDatabase");
    expect(restoreSource).toContain("restoredMembership.sourceRole !== marker.sourceRole");
    expect(restoreSource).not.toContain("appbasis_athlete");
    expect(restoreSource).not.toContain("appbasis_trainer");
  });
});
