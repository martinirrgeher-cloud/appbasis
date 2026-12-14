import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";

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

  // Check every canonical path, its owner and its execution order. No
  // negative array offsets that need hand-maintenance after a new migration.
  const manifest = JSON.parse(await readFile(
    new URL("../apps/ulc-linz/appbasis.database.json", import.meta.url), "utf8",
  ));
  const canonical = manifest.owners.flatMap(owner =>
    owner.migrations.map(relativePath => ({ownerId:owner.id, relativePath})),
  );
  assert.equal(new Set(canonical.map(x=>x.relativePath)).size,canonical.length);
  assert.deepEqual(plan.map(({ownerId,relativePath})=>({ownerId,relativePath})),[
    ...canonical,
    {ownerId:"ulc-linz-d4-preview-security-isolation",relativePath:
      "apps/ulc-linz/preview-migrations/0000_d4_security_role_isolation.sql"},
  ]);
  assert.ok(plan.every(entry=>entry.statements.length>0));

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
  const manifest=JSON.parse(await readFile(
    new URL("../apps/ulc-linz/appbasis.database.json",import.meta.url),"utf8",
  ));
  assert.equal(result.migrationCount,manifest.owners.flatMap(o=>o.migrations).length+1);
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
