import assert from "node:assert/strict";
import { resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  classifyUlcTrainingBlocksPreviewShape,
  loadUlcTrainingBlocksPreviewPlan,
  UlcTrainingBlocksPreviewExecutionError,
} from "./ulc-linz-training-blocks-preview.mjs";

const repositoryRoot = resolve(
  fileURLToPath(new URL("../", import.meta.url)),
);

const targetTables = [
  "appbasis_training_block",
  "appbasis_training_block_revision",
  "appbasis_training_block_revision_item",
  "appbasis_training_block_revision_item_parameter",
];

test("E7A5 historical plan fails closed after the repository advances beyond schema v1", async () => {
  await assert.rejects(
    loadUlcTrainingBlocksPreviewPlan({ repositoryRoot }),
    /FC6-B baseline migration contains a statement without a verifiable catalog marker/,
  );
});
test("E7A5 preview shape distinguishes absent and complete targets", () => {
  assert.equal(
    classifyUlcTrainingBlocksPreviewShape({ tables: [] }),
    "migration-required",
  );
  assert.equal(
    classifyUlcTrainingBlocksPreviewShape({ tables: targetTables }),
    "current",
  );
});

test("E7A5 preview shape fails closed on partial targets", () => {
  assert.throws(
    () =>
      classifyUlcTrainingBlocksPreviewShape({
        tables: targetTables.slice(0, 2),
      }),
    (error) =>
      error instanceof UlcTrainingBlocksPreviewExecutionError &&
      /partially applied or drifted/.test(error.message),
  );
});
