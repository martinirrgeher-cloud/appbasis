import assert from "node:assert/strict";
import { resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  classifyUlcExerciseCatalogPreviewParityShape,
  loadUlcExerciseCatalogPreviewParityPlan,
  UlcExerciseCatalogPreviewParityExecutionError,
} from "./ulc-linz-exercise-catalog-preview-parity.mjs";

const repositoryRoot = resolve(
  fileURLToPath(new URL("../", import.meta.url)),
);

const baselineTables = [
  "appbasis_exercise_catalog_item",
  "appbasis_exercise_catalog_parameter",
  "appbasis_exercise_catalog_audience",
  "appbasis_exercise_catalog_favorite",
];

const v3ParityMarkers = [
  "difficulty-column",
  "difficulty-constraint",
  "video-table",
  "video-index",
  "similarity-table",
  "similarity-index",
  "usage-table",
  "usage-index",
  "private-media-table",
  "private-media-storage-index",
  "private-media-exercise-index",
];
const parityMarkers = [
  ...v3ParityMarkers,
  "private-media-deletion-column",
  "private-media-deletion-index",
];

test("P1: retired E6H v4-only Preview migrator rejects current v5 manifest", async () => {
  await assert.rejects(
    loadUlcExerciseCatalogPreviewParityPlan(),
    /E6H preview parity requires the canonical exercise-catalog schema-v4 repository contract/,
  );
});

test("E6H preview parity distinguishes v2, v3 and complete v4 targets", () => {
  assert.equal(
    classifyUlcExerciseCatalogPreviewParityShape({
      baselineTables,
      parityMarkers: [],
    }),
    "upgrade-required",
  );
  assert.equal(
    classifyUlcExerciseCatalogPreviewParityShape({
      baselineTables,
      parityMarkers: v3ParityMarkers,
    }),
    "upgrade-required",
  );
  assert.equal(
    classifyUlcExerciseCatalogPreviewParityShape({
      baselineTables,
      parityMarkers,
    }),
    "current",
  );
});

test("E6H preview parity fails closed on partial migration state or a missing v2 baseline", () => {
  assert.throws(
    () =>
      classifyUlcExerciseCatalogPreviewParityShape({
        baselineTables,
        parityMarkers: ["difficulty-column"],
      }),
    (error) =>
      error instanceof UlcExerciseCatalogPreviewParityExecutionError &&
      /partially applied or drifted/.test(error.message),
  );

  assert.throws(
    () =>
      classifyUlcExerciseCatalogPreviewParityShape({
        baselineTables: baselineTables.slice(0, 3),
        parityMarkers: [],
      }),
    (error) =>
      error instanceof UlcExerciseCatalogPreviewParityExecutionError &&
      /schema-v2 baseline/.test(error.message),
  );
});
