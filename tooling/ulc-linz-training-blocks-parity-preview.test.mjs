import assert from "node:assert/strict";
import { resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  classifyUlcTrainingBlocksParityPreviewShape,
  loadUlcTrainingBlocksParityPreviewPlan,
  UlcTrainingBlocksParityPreviewExecutionError,
  UlcTrainingBlocksParityPreviewConfigurationError,
} from "./ulc-linz-training-blocks-parity-preview.mjs";

const repositoryRoot = resolve(
  fileURLToPath(new URL("../", import.meta.url)),
);

const baselineTables = [
  "appbasis_training_block",
  "appbasis_training_block_revision",
  "appbasis_training_block_revision_item",
  "appbasis_training_block_revision_item_parameter",
];
const targetTables = [
  "appbasis_training_block_favorite",
  "appbasis_training_block_usage",
];

test("historical v2 parity plan fails closed when published owner advances to v4", async () => {
  await assert.rejects(
    loadUlcTrainingBlocksParityPreviewPlan({ repositoryRoot }),
    /FC6-B baseline migration contains a statement without a verifiable catalog marker/,
  );
});

test("E7A6 preview shape requires the complete E7A5 baseline", () => {
  assert.throws(
    () =>
      classifyUlcTrainingBlocksParityPreviewShape({
        tables: baselineTables.slice(0, 3),
      }),
    (error) =>
      error instanceof UlcTrainingBlocksParityPreviewExecutionError &&
      /complete E7A5/.test(error.message),
  );
  assert.equal(
    classifyUlcTrainingBlocksParityPreviewShape({ tables: baselineTables }),
    "migration-required",
  );
});

test("E7A6 preview shape distinguishes complete and partial schema-v2 targets", () => {
  assert.equal(
    classifyUlcTrainingBlocksParityPreviewShape({
      tables: [...baselineTables, ...targetTables],
    }),
    "current",
  );
  assert.throws(
    () =>
      classifyUlcTrainingBlocksParityPreviewShape({
        tables: [...baselineTables, targetTables[0]],
      }),
    (error) =>
      error instanceof UlcTrainingBlocksParityPreviewExecutionError &&
      /partially applied or drifted/.test(error.message),
  );
});
