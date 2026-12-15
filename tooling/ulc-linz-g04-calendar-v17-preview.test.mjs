import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

import {
  classifyG04CalendarPreview,
  classifyG04CalendarOwner,
  loadG04CalendarPreviewPlan,
  migrateG04CalendarPreview,
  UlcG04CalendarPreviewError,
} from "./ulc-linz-g04-calendar-v17-preview.mjs";

const root = resolve(fileURLToPath(new URL("../", import.meta.url)));
const prereq = [
  "ulc_linz_training_session",
  "ulc_linz_training_registration",
  "ulc_linz_training_trainer_attendance",
];
const rules = "ulc_linz_registration_calendar_rule";
const exceptions = "ulc_linz_registration_calendar_exception";
const ruleColumns = [
  "organization_id", "group_id", "weekdays_mask", "weeks_ahead",
  "deadline_days_before", "deadline_local_time", "late_mode",
  "revision", "updated_at",
];
const exceptionColumns = [
  "organization_id", "group_id", "session_date", "kind",
  "revision", "updated_at",
];
const base = {
  tables: prereq,
  columns: [], constraints: [], triggers: [], functions: [],
};
const current = {
  tables: [...prereq, rules, exceptions],
  columns: [
    ...ruleColumns.map((column_name) => ({ table_name: rules, column_name })),
    ...exceptionColumns.map((column_name) => ({ table_name: exceptions, column_name })),
  ],
  constraints: [
    { table_name: rules, contype: "p", convalidated: true,
      key_columns: ["organization_id", "group_id"] },
    { table_name: exceptions, contype: "p", convalidated: true,
      key_columns: ["organization_id", "group_id", "session_date"] },
    ...[rules, exceptions].map((table_name) => ({
      table_name, contype: "f", convalidated: true, confdeltype: "c",
      foreign_table: "appbasis_training_group", foreign_schema: "public",
      key_columns: ["group_id"], referenced_columns: ["id"],
    })),
  ],
  triggers: [{
    tgname: "ulc_linz_registration_calendar_guard_trg",
    tgenabled: "O",
    table_name: "ulc_linz_training_registration",
    function_name: "ulc_linz_registration_calendar_guard",
  }],
  functions: [{
    proname: "ulc_linz_registration_calendar_guard", schema_name: "public",
  }],
};

test("G-04.2c plan retains exact v17 DDL for canonical published schema", async () => {
  const plan = await loadG04CalendarPreviewPlan({ repositoryRoot: root });
  assert.equal(plan.schemaVersion, 17);
  assert.equal(plan.environment, "generated-preview-ulc-linz");
  assert.equal(plan.database, "appbasis_ulc_linz_preview");
  assert.equal(plan.migrationRole, "appbasis_ulc_linz_preview_migration");
  assert.equal(plan.productionChanged, false);
  assert.equal(plan.canonicalPublished, true);
  assert.equal(plan.statements.length, 5);
  assert.match(plan.statements[0], /CREATE TABLE ulc_linz_registration_calendar_rule/);
  assert.match(plan.statements[1], /CREATE TABLE ulc_linz_registration_calendar_exception/);
  assert.match(plan.statements[2], /CREATE FUNCTION ulc_linz_registration_calendar_guard/);
  assert.match(plan.statements[3], /REVOKE ALL ON FUNCTION/);
  assert.match(plan.statements[4], /CREATE TRIGGER ulc_linz_registration_calendar_guard_trg/);
  const manifest = JSON.parse(await readFile(resolve(
    root, "apps/ulc-linz/appbasis.database.json",
  ), "utf8"));
  const owner = manifest.owners.find((item) => item.id === "ulc-linz-lifecycle");
  assert.equal(classifyG04CalendarOwner(owner), "published");
  assert.equal(owner.migrations[16], plan.migrationPath);
  const extended = {...owner, schemaVersion: owner.schemaVersion + 1,
    migrations: [...owner.migrations,
      "apps/ulc-linz/migrations/" + String(owner.schemaVersion).padStart(4, "0") + "_unrelated_feature.sql"]};
  assert.equal(classifyG04CalendarOwner(extended), "published");
  assert.equal(classifyG04CalendarOwner({...extended, schemaVersion: owner.schemaVersion}), "invalid");
  assert.equal(classifyG04CalendarOwner({...extended, migrations: extended.migrations.map((p,i) =>
    i === 16 ? "apps/ulc-linz/migrations/0016_wrong.sql" : p)}), "invalid");
  assert.equal(classifyG04CalendarOwner({...extended, migrations: extended.migrations.map((p,i) =>
    i === 17 ? "apps/ulc-linz/migrations/0017_wrong.sql" : p)}), "invalid");
  assert.equal(classifyG04CalendarOwner({...extended, migrations: extended.migrations.map((p,i) =>
    i === 18 ? "apps/ulc-linz/migrations/0018_wrong.sql" : p)}), "invalid");
  assert.equal(classifyG04CalendarOwner({...extended, migrations: extended.migrations.map((p,i) =>
    i === 19 ? extended.migrations[18] : p)}), "invalid");
  for (const statement of plan.statements) {
    assert.doesNotMatch(statement, /\b(?:DROP|TRUNCATE|DELETE\s+FROM|ALTER\s+TABLE)\b/i);
  }
});

test("G-04.2e requires group-delete CASCADE in both candidate tables and no automatic purge", async () => {
  const plan = await loadG04CalendarPreviewPlan({ repositoryRoot: root });
  for (const statement of plan.statements.slice(0, 2)) {
    assert.match(statement,
      /group_id\s+text\s+NOT NULL\s+REFERENCES\s+appbasis_training_group\(id\)\s+ON DELETE CASCADE/i);
  }
  const policy = JSON.parse(await readFile(resolve(
    root, "apps/ulc-linz/privacy/g04-v17-calendar-lifecycle-proposal.json",
  ), "utf8"));
  assert.equal(policy.status, "technical-candidate-controller-retention-decision-pending");
  assert.equal(policy.technicalLifecycle.onGroupDeactivated,
    "retain-configuration-and-CAS-revisions-no-deletion");
  assert.equal(policy.technicalLifecycle.backgroundPurge, "disabled");
  assert.equal(policy.technicalLifecycle.scheduledTimeBasedDeletion, "disabled");
  assert.equal(policy.privacyStatus.retentionDuration, "UNDECIDED_BY_CONTROLLER");
  assert.equal(policy.productionApproved, false);
});

test("G-04.2c rejects incomplete v16, partial v17, broken guard, or metadata drift", () => {
  assert.equal(classifyG04CalendarPreview(base), "migration-required");
  assert.equal(classifyG04CalendarPreview(current), "current");
  const broken = [
    { ...base, tables: [] },
    { ...current, tables: [rules, ...prereq] },
    { ...current, columns: current.columns.filter((x) =>
      !(x.table_name === exceptions && x.column_name === "kind")) },
    { ...current, constraints: current.constraints.slice(0, 1) },
    { ...current, constraints: current.constraints.filter((x) =>
      !(x.table_name === rules && x.contype === "f")) },
    { ...current, constraints: current.constraints.map((x) =>
      x.contype === "f" && x.table_name === exceptions
        ? { ...x, confdeltype: "a" } : x) },
    { ...current, constraints: current.constraints.map((x) =>
      x.contype === "f" && x.table_name === rules
        ? { ...x, foreign_table: "unrelated_group" } : x) },
    { ...current, constraints: current.constraints.map((x) =>
      x.contype === "f" && x.table_name === rules
        ? { ...x, key_columns: ["organization_id"] } : x) },
    { ...current, constraints: current.constraints.map((x) =>
      x.contype === "f" && x.table_name === rules
        ? { ...x, referenced_columns: ["organization_id"] } : x) },
    { ...current, constraints: current.constraints.concat({
      table_name: exceptions, contype: "f", convalidated: true, confdeltype: "c",
      foreign_table: "appbasis_training_group", foreign_schema: "public",
      key_columns: ["group_id"], referenced_columns: ["id"],
    }) },
    { ...current, constraints: current.constraints.map((c) =>
      c.table_name === exceptions
        ? { ...c, key_columns: ["organization_id", "group_id"] }
        : c) },
    { ...current, constraints: current.constraints.map((c) =>
      c.table_name === rules
        ? { ...c, key_columns: ["group_id", "organization_id"] }
        : c) },
    { ...current, constraints: current.constraints.map((c) =>
      c.table_name === exceptions
        ? { ...c, key_columns: [...c.key_columns, "revision"] }
        : c) },
    { ...current, constraints: current.constraints.map((c) =>
      c.table_name === rules
        ? { ...c, key_columns: [] }
        : c) },
    { ...current, triggers: [] },
    { ...current, triggers: current.triggers.map((x) => ({ ...x, tgenabled: "D" })) },
    { ...current, triggers: current.triggers.map((x) => ({ ...x, function_name: "unrelated" })) },
    { ...current, functions: [] },
    { ...current, functions: current.functions.map((x) => ({ ...x, schema_name: "pg_temp" })) },
  ];
  for (const state of broken) {
    assert.throws(() => classifyG04CalendarPreview(state), UlcG04CalendarPreviewError);
  }
});

test("G-04.2c refuses apply without approval before opening any database", async () => {
  let calls = 0;
  await assert.rejects(
    migrateG04CalendarPreview({ apply: false }, {
      databaseFactory() { calls++; throw Error("unreachable"); },
    }), UlcG04CalendarPreviewError,
  );
  assert.equal(calls, 0);
});

test("G-04.2d refuses even explicitly requested apply until privacy and restore evidence exist", async () => {
  let factoryCalls = 0;
  await assert.rejects(migrateG04CalendarPreview({ apply: true }, {
    repositoryRoot: root,
    now: new Date("2026-11-08T12:00:00.000Z"),
    databaseFactory() { factoryCalls++; throw Error("must never open DB"); },
  }), /migration evidence|pending|Preview/i);
  assert.equal(factoryCalls, 0);
});

test("G-04.2d published schema refuses old one-off migrate, even with apply=true",async()=> {
  let connections=0;
  await assert.rejects(
    migrateG04CalendarPreview({apply:true}, {
      repositoryRoot:root,
      databaseFactory() { connections++; throw Error("no DB allowed"); },
    }),
    /already registered|no SQL replay/i,
  );
  assert.equal(connections,0);
});

test("G-04.2c Preview workflow is manual, environment locked and requires explicit independent gates", async () => {
  const text = await readFile(resolve(
    root, ".github/workflows/ulc-linz-g04-v17-preview.yml",
  ), "utf8");
  for (const assertion of [
    /workflow_dispatch:/,
    /options: \[inspect, migrate\]/,
    /name: generated-preview-ulc-linz/,
    /refs\/heads\/main/,
    /APPBASIS_APPLY_G04_V17_PREVIEW: "1"/,
    /APPBASIS_APPLY_MIGRATIONS: "1"/,
    /G04_BACKUP_CONFIRMED/,
    /G04_RESTORE_CONFIRMED/,
    /G04_PRIVACY_CONFIRMED/,
    /ulc-linz-g04-v17-activation-readiness\.mjs/,
    /ulc-linz-youth-trainers-preview\.mjs verify/,
    /ulc-linz-g04-calendar-v17-preview\.mjs inspect/,
    /ulc-linz-g04-calendar-v17-preview\.mjs apply/,
    /ulc-linz-g04-calendar-v17-preview\.mjs verify/,
    /ulc-linz-d4-preview-database-access\.mjs reconcile/,
  ]) assert.match(text, assertion);
  assert.doesNotMatch(text, /schedule:|push:|pull_request:|production-runtime|APPBASIS_REGISTRATION_CALENDAR_V17: "enabled"/);
});
