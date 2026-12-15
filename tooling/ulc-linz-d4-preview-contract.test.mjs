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

  // Independently reviewed owner inventory, not the planner's own output.
  const inventory = JSON.parse(await readFile(
    new URL("../apps/ulc-linz/privacy/m5-data-inventory.json", import.meta.url), "utf8"));
  const expected = inventory.persistentOwners.flatMap(owner =>
    owner.migrations.map(relativePath => ({ ownerId: owner.id, relativePath })));
  assert.equal(new Set(expected.map(x => x.relativePath)).size, expected.length);
  assert.deepEqual(plan.map(({ ownerId, relativePath }) => ({ ownerId, relativePath })), expected);
});

test("ULC Linz D4 uses the canonical generated preview wrapper without app-specific drift", async () => {
  const actual = await readFile(
    resolve(repositoryRoot, "apps/ulc-linz/worker/preview.ts"),
    "utf8",
  );
  const expected = renderGeneratedPreviewWorker({ appId: "ulc-linz" });

  assert.equal(actual, expected);
});
