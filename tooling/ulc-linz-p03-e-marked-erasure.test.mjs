import assert from "node:assert/strict";
import { readFile, mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { selectPostgresTests } from "../apps/ulc-linz/postgres-test-selection.ts";
import { test } from "node:test";

test("P03-E canonical-erasure rehearsal stays completely disconnected from live ULC runtime", async () => {
  const read = async path => readFile(new URL("../" + path, import.meta.url), "utf8");
  const [rehearsal, entry, manifest, script, guard] = await Promise.all([
    read("apps/ulc-linz/worker/training-subject-marked-history-rehearsal.ts"),
    read("apps/ulc-linz/worker/index.ts"),
    read("apps/ulc-linz/appbasis.database.json"),
    read("apps/ulc-linz/package.json"),
    read("apps/ulc-linz/test/fixtures/p03-d-training-subject-write-fence.candidate.sql"),
  ]);
  assert.match(rehearsal, /class PostgresUlcMarkedTrainingHistoryRehearsalRepository/);
  assert.match(rehearsal, /SET TRANSACTION ISOLATION LEVEL READ COMMITTED/);
  assert.match(rehearsal, /pg_advisory_xact_lock/);
  assert.match(rehearsal, /hashtextextended/);
  assert.match(rehearsal, /FROM appbasis_athletes_deletion/);
  assert.match(rehearsal, /entity_type = 'athlete'/);
  assert.match(rehearsal, /FOR SHARE/);
  assert.match(rehearsal, /ON CONFLICT \(organization_id, athlete_id\) DO NOTHING/);
  assert.match(rehearsal, /AND canonical\.completed_at = app\.completed_at/);
  assert.match(rehearsal, /AND canonical\.purge_after = app\.purge_after/);
  for (const table of [
    "ulc_linz_training_attendance",
    "ulc_linz_training_registration",
    "ulc_linz_training_registration_change",
  ]) {
    assert.match(rehearsal, new RegExp("DELETE FROM " + table));
  }
  assert.doesNotMatch(entry, /training-subject-marked-history-rehearsal/);
  assert.doesNotMatch(entry, /PostgresUlcMarkedTrainingHistoryRehearsalRepository/);
  assert.equal(JSON.parse(script).scripts["test:postgres"], "vitest run --config vitest.postgres.config.ts");
  assert.ok(selectPostgresTests().includes("test/p03-e-marked-training-history.postgres.e2e.test.ts"),
    "P03-E real PostgreSQL regression must be selected by the regular runner");
  assert.match(guard, /UNREGISTERED/);
  const db = JSON.parse(manifest);
  const lifecycle = db.owners.find(owner => owner.id === "ulc-linz-lifecycle");
  assert.ok(lifecycle.schemaVersion >= 19);
  assert.equal(lifecycle.migrations.length, lifecycle.schemaVersion);
  assert.equal(lifecycle.migrations[17],
    "apps/ulc-linz/migrations/0017_ulc_linz_training_subject_write_fence.sql");
  assert.equal(lifecycle.migrations[18],
    "apps/ulc-linz/migrations/0018_ulc_linz_training_subject_isolation_reconciliation.sql");
  assert.ok(db.owners.every(owner =>
    owner.migrations.every(path => !path.includes("p03-d-training-subject-write-fence"))
  ));
});

test("regular PostgreSQL discovery includes new nested tests, excludes specialist fixtures and rejects an empty selection", async () => {
  const root = await mkdtemp(join(tmpdir(), "ulc-postgres-selection-"));
  try {
    assert.throws(() => selectPostgresTests(root), /Missing or unsafe/);
    const ordinary = "test/new-module/new.postgres.e2e.test.ts";
    await mkdir(join(root, "test/new-module"), { recursive: true });
    await writeFile(join(root, ordinary), "");
    for (const name of ["athlete-v28-functional", "athlete-v28-operational", "registration-calendar", "restored-production", "restored-production-export"]) {
      await writeFile(join(root, "test", name + ".postgres.e2e.test.ts"), "");
    }
    await writeFile(join(root, "test/ordinary.test.ts"), "");
    assert.deepEqual(selectPostgresTests(root), [ordinary]);
    await writeFile(join(root, "test", "bad[glob].postgres.e2e.test.ts"), "");
    assert.throws(() => selectPostgresTests(root), /Missing or unsafe/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
