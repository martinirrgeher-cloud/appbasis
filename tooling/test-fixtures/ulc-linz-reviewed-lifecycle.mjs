import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

export async function reviewedLifecycleOwner() {
  const inventory = JSON.parse(await readFile(
    new URL("../../apps/ulc-linz/privacy/m5-data-inventory.json", import.meta.url), "utf8"));
  const matches = inventory.persistentOwners.filter(owner => owner.id === "ulc-linz-lifecycle");
  assert.equal(matches.length, 1);
  const { id, root, schemaVersion, migrations } = matches[0];
  assert.equal(root, "apps/ulc-linz");
  assert.equal(migrations.length, schemaVersion);
  assert.equal(new Set(migrations).size, migrations.length);
  return { id, root, schemaVersion, migrations };
}
