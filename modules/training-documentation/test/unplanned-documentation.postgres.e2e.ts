import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createPostgresDatabase } from "@appbasis/database/postgres-provisioning";
import { PostgresTrainingDocumentationRepository, TrainingDocumentationService } from "../src/index";

/**
 * Dedicated v3 additive-migration proof. The signed historical v2 test and its
 * production evidence SHA must remain exactly unchanged.
 */
const databaseUrl = process.env.DATABASE_URL;
const suite = databaseUrl ? describe : describe.skip;
if (databaseUrl) {
  const host = new URL(databaseUrl);
  if (!["localhost", "127.0.0.1", "::1"].includes(host.hostname) ||
      host.port !== "5432" || host.username !== "postgres" ||
      host.pathname !== "/appbasis_identity_e2e") {
    throw new Error("Documentation v3 proof requires disposable localhost PostgreSQL.");
  }
}
const admin = databaseUrl ? createPostgresDatabase(databaseUrl) : null;
const databaseName = "ulc_tdoc_v3_" + randomUUID().replaceAll("-", "").slice(0, 12);
const target = databaseUrl ? new URL(databaseUrl) : null;
if (target) target.pathname = "/" + databaseName;
let isolated: ReturnType<typeof createPostgresDatabase> | null = null;
let created = false;

suite("documentation v3 nullable source provenance in real PostgreSQL", () => {
beforeAll(async () => {
  if (!admin || !target) throw new Error("Disposable documentation PostgreSQL unavailable.");
  await admin.client.unsafe("CREATE DATABASE " + databaseName);
  created = true;
  isolated = createPostgresDatabase(target.toString());
  for (const migration of [
    "0000_appbasis_training_documentation_foundation.sql",
    "0001_appbasis_training_documentation_subject_deletion.sql",
    "0002_unplanned_training_documentation.sql",
  ]) {
    const body = await readFile(new URL("../migrations/" + migration, import.meta.url), "utf8");
    for (const sql of body.split("--> statement-breakpoint")) {
      if (sql.trim()) await db().client.unsafe(sql);
    }
  }
});

afterAll(async () => {
  if (isolated !== null) await isolated.client.end();
  if (admin !== null) {
    if (created) await admin.client.unsafe("DROP DATABASE " + databaseName + " WITH (FORCE)");
    await admin.client.end();
  }
});

function db() {
  if (isolated === null) throw new Error("Disposable DB not initialized.");
  return isolated;
}

function service() {
  const repository = new PostgresTrainingDocumentationRepository({
    unsafe(query, params) {
      return db().client.unsafe(query, params);
    },
    begin(callback) {
      return db().client.begin(async transaction =>
        callback({ unsafe(query, params) { return transaction.unsafe(query, params); } }),
      );
    },
  });
  return new TrainingDocumentationService({
    repository,
    createId: () => "v3-doc-" + randomUUID(),
    now: () => new Date("2026-12-03T08:30:00.000Z"),
  });
}

  it("round-trips an actual-only day and its revision without manufacturing a plan", async () => {
    const docs = service();
    const created = await docs.create("org-one", {
      subjectId: "athlete-one", sessionDate: "2026-12-03",
      sourcePlanId: null, sourcePlanRevision: null,
      note: "Spontantraining",
      items: [{ kind: "exercise", name: "30 m Sprint", actualRepetitions: "4" }],
      attendance: [{ participantId: "athlete-one", displayName: "Synthetic Athlete", status: "present" }],
    });
    expect(created).toMatchObject({
      sourcePlanId: null, sourcePlanRevision: null, currentRevision: 1,
      revision: { note: "Spontantraining", items: [{ actualRepetitions: "4" }] },
    });
    const reloaded = await docs.findCurrent("org-one", created.id);
    expect(reloaded?.sourcePlanId).toBeNull();
    expect(reloaded?.revision.attendance).toHaveLength(1);
    const changed = await docs.update("org-one", created.id, 1, {
      note: "Abschlussnotiz", items: [{ kind: "exercise", name: "30 m Sprint", actualRepetitions: "5" }],
    });
    expect(changed?.sourcePlanRevision).toBeNull();
    expect((await docs.findCurrent("org-one", created.id))?.revision.note).toBe("Abschlussnotiz");
    await expect(docs.complete("org-one", created.id, 2))
      .resolves.toMatchObject({ status: "completed", sourcePlanId: null });
    await expect(docs.reopen("org-one", created.id, 3))
      .resolves.toMatchObject({ status: "draft", sourcePlanRevision: null });
  });

  it("preserves existing planned provenance while rejecting mismatched null pairs in SQL", async () => {
    const docs = service();
    const planned = await docs.create("org-planned", {
      subjectId: "athlete-planned", sessionDate: "2026-12-03",
      sourcePlanId: "existing-plan", sourcePlanRevision: 7,
    });
    expect((await docs.findCurrent("org-planned", planned.id))).toMatchObject({
      sourcePlanId: "existing-plan", sourcePlanRevision: 7,
    });
    await expect(db().client.unsafe(
      `INSERT INTO appbasis_training_documentation
        (id, organization_id, subject_id, session_date, source_plan_id, source_plan_revision)
       VALUES ($1, 'org-planned', 'athlete-extra', '2026-12-03', 'plan-extra', NULL)`,
      ["invalid-null-provenance-" + randomUUID()],
    )).rejects.toThrow(/plan_provenance_pair_check/);
    const persisted = await db().client.unsafe(
      "SELECT source_plan_id, source_plan_revision FROM appbasis_training_documentation WHERE id = $1",
      [planned.id],
    );
    expect(persisted).toEqual([{ source_plan_id: "existing-plan", source_plan_revision: 7 }]);
  });
});
