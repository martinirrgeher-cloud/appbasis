import { describe, expect, it, vi } from "vitest";

import type {
  AthleteMasterdataSnapshot,
  TrainingGroup,
} from "@appbasis/athletes";
import type {
  ExerciseCatalogItem,
  ExerciseCatalogParameter,
} from "@appbasis/exercise-catalog";
import {
  InMemoryTrainingBlockRepository,
  TrainingBlockConflictError,
  TrainingBlockService,
} from "@appbasis/training-blocks";

import {
  createUlcTrainingBlockService,
  UlcTrainingBlockParameterError,
  UlcTrainingBlockReferenceError,
  UlcUnverifiedTrainingBlockUsageError,
} from "../worker/training-blocks-service";

const ACTIVE_GROUP: TrainingGroup = Object.freeze({
  id: "group-active",
  organizationId: "org-1",
  name: "U16",
  shortName: "U16",
  description: null,
  attendanceMode: "trainer_roll_call",
  isActive: true,
  sortOrder: 10,
});
const INACTIVE_GROUP: TrainingGroup = Object.freeze({
  ...ACTIVE_GROUP,
  id: "group-inactive",
  name: "Archiv",
  shortName: null,
  isActive: false,
});

function parameter(
  key: string,
  overrides: Partial<ExerciseCatalogParameter> = {},
): ExerciseCatalogParameter {
  return Object.freeze({
    key,
    label: key,
    unit: "",
    inputType: "number",
    defaultValue: "10",
    minValue: 5,
    maxValue: 20,
    stepValue: 5,
    isRequired: false,
    sortOrder: 10,
    ...overrides,
  });
}

function catalogItem(
  id: string,
  overrides: Partial<ExerciseCatalogItem> = {},
): ExerciseCatalogItem {
  return Object.freeze({
    id,
    organizationId: "org-1",
    name: id,
    categoryKey: "speed",
    subcategory: null,
    difficultyKey: null,
    goal: null,
    description: null,
    coachingCues: null,
    commonMistakes: null,
    equipment: Object.freeze([]),
    videoUrl: null,
    videoUrls: Object.freeze([]),
    audienceIds: Object.freeze([]),
    similarExerciseIds: Object.freeze([]),
    parameters: Object.freeze([]),
    isActive: true,
    ...overrides,
  });
}

function createService(input: {
  groups?: readonly TrainingGroup[];
  exercises?: readonly ExerciseCatalogItem[];
  usageWriteMode?: "legacy" | "verified-subject-only";
} = {}) {
  const repository = new InMemoryTrainingBlockRepository();
  let idIndex = 0;
  let catalogReadCount = 0;
  const ids = ["block-1", "item-1", "item-2", "item-3", "item-4"];
  const blocks = new TrainingBlockService({
    repository,
    createId: () => ids[idIndex++] ?? `id-${idIndex}`,
    now: () => new Date("2026-10-10T12:00:00.000Z"),
  });
  const groups = input.groups ?? [ACTIVE_GROUP, INACTIVE_GROUP];
  const exercises = input.exercises ?? [
    catalogItem("exercise-1"),
    catalogItem("exercise-2"),
  ];
  const snapshot: Pick<AthleteMasterdataSnapshot, "trainingGroups"> = {
    trainingGroups: groups,
  };

  return {
    blocks,
    getCatalogReadCount: () => catalogReadCount,
    service: createUlcTrainingBlockService({
      blocks,
      ...(input.usageWriteMode === undefined
        ? {}
        : { usageWriteMode: input.usageWriteMode }),
      masterdata: {
        async readOrganizationSnapshot() {
          return snapshot;
        },
      },
      exerciseCatalog: {
        async listItems() {
          catalogReadCount += 1;
          return exercises;
        },
      },
    }),
  };
}

describe("ULC training block adapter", () => {
  it("uses one catalog snapshot and accepts repeated valid catalog exercises", async () => {
    const { service, getCatalogReadCount } = createService();

    await expect(service.listAudiences("org-1")).resolves.toEqual([
      { id: "group-active", name: "U16", shortName: "U16" },
    ]);

    const created = await service.create("org-1", {
      name: "Sprint",
      audienceId: "group-active",
      exercises: [
        { exerciseId: "exercise-1" },
        { exerciseId: "exercise-2" },
        { exerciseId: "exercise-1" },
      ],
    });
    expect(getCatalogReadCount()).toBe(1);
    expect(created).toMatchObject({
      organizationId: "org-1",
      revision: {
        audienceId: "group-active",
        exercises: [
          { exerciseId: "exercise-1" },
          { exerciseId: "exercise-2" },
          { exerciseId: "exercise-1" },
        ],
      },
    });
  });

  it("allows club-wide and multiple active groups but rejects unavailable groups", async () => {
    const secondActiveGroup: TrainingGroup = Object.freeze({
      ...ACTIVE_GROUP,
      id: "group-second",
      name: "U18",
      shortName: "U18",
      sortOrder: 20,
    });
    const { service } = createService({
      groups: [ACTIVE_GROUP, secondActiveGroup, INACTIVE_GROUP],
    });

    await expect(
      service.create("org-1", {
        name: "Vereinsweit",
        audienceIds: [],
      }),
    ).resolves.toMatchObject({
      revision: {
        audienceId: null,
        audienceIds: [],
      },
    });

    await expect(
      service.create("org-1", {
        name: "Mehrgruppen",
        audienceIds: ["group-active", "group-second"],
      }),
    ).resolves.toMatchObject({
      revision: {
        audienceId: "group-active",
        audienceIds: ["group-active", "group-second"],
      },
    });

    await expect(
      service.create("org-1", {
        name: "Inactive",
        audienceIds: ["group-inactive"],
      }),
    ).rejects.toBeInstanceOf(UlcTrainingBlockReferenceError);
  });

  it("rejects missing, inactive and foreign exercises before persistence", async () => {
    for (const item of [
      undefined,
      catalogItem("exercise-bad", { isActive: false }),
      catalogItem("exercise-bad", { organizationId: "org-2" }),
    ]) {
      const exercises = item === undefined ? [] : [item];
      const { blocks, service } = createService({ exercises });
      await expect(
        service.create("org-1", {
          name: "Invalid exercise",
          audienceId: "group-active",
          exercises: [{ exerciseId: "exercise-bad" }],
        }),
      ).rejects.toMatchObject({
        referenceType: "exercise",
        referenceId: "exercise-bad",
      });
      await expect(blocks.list("org-1")).resolves.toEqual([]);
    }
  });

  it("validates parameter override keys and numeric constraints", async () => {
    const exercise = catalogItem("exercise-parameterized", {
      parameters: Object.freeze([parameter("distance")]),
    });

    const valid = createService({ exercises: [exercise] });
    await expect(
      valid.service.create("org-1", {
        name: "Valid override",
        audienceId: "group-active",
        exercises: [
          {
            exerciseId: exercise.id,
            parameterOverrides: [{ key: "distance", value: "15" }],
          },
        ],
      }),
    ).resolves.toMatchObject({
      revision: {
        exercises: [
          {
            parameterOverrides: [
              { key: "distance", value: "15", sortOrder: 0 },
            ],
          },
        ],
      },
    });

    for (const [key, value, reason] of [
      ["unknown", "15", "unknown-key"],
      ["distance", "abc", "invalid-number"],
      ["distance", "4", "below-minimum"],
      ["distance", "21", "above-maximum"],
      ["distance", "12", "step-mismatch"],
    ] as const) {
      const { blocks, service } = createService({ exercises: [exercise] });
      await expect(
        service.create("org-1", {
          name: "Invalid override",
          audienceId: "group-active",
          exercises: [
            {
              exerciseId: exercise.id,
              parameterOverrides: [{ key, value }],
            },
          ],
        }),
      ).rejects.toMatchObject({
        name: "UlcTrainingBlockParameterError",
        exerciseId: exercise.id,
        parameterKey: key,
        reason,
      });
      await expect(blocks.list("org-1")).resolves.toEqual([]);
    }
  });

  it("accepts standard sets and repetitions even without catalog definitions", async () => {
    const exercise = catalogItem("exercise-prescription");
    const { service } = createService({ exercises: [exercise] });

    await expect(
      service.create("org-1", {
        name: "Prescription",
        audienceId: "group-active",
        exercises: [
          {
            exerciseId: exercise.id,
            parameterOverrides: [
              { key: "sets", value: "4" },
              { key: "repetitions", value: "8-10" },
            ],
          },
        ],
      }),
    ).resolves.toMatchObject({
      revision: {
        exercises: [
          {
            parameterOverrides: [
              { key: "sets", value: "4", sortOrder: 0 },
              { key: "repetitions", value: "8-10", sortOrder: 1 },
            ],
          },
        ],
      },
    });
  });

  it("requires an override when a required catalog parameter has no default", async () => {
    const exercise = catalogItem("exercise-required", {
      parameters: Object.freeze([
        parameter("height", {
          defaultValue: null,
          isRequired: true,
          minValue: null,
          maxValue: null,
          stepValue: null,
        }),
      ]),
    });
    const { service } = createService({ exercises: [exercise] });

    await expect(
      service.create("org-1", {
        name: "Missing required value",
        audienceId: "group-active",
        exercises: [{ exerciseId: exercise.id }],
      }),
    ).rejects.toBeInstanceOf(UlcTrainingBlockParameterError);
    await expect(
      service.create("org-1", {
        name: "Has required value",
        audienceId: "group-active",
        exercises: [
          {
            exerciseId: exercise.id,
            parameterOverrides: [{ key: "height", value: "42" }],
          },
        ],
      }),
    ).resolves.toMatchObject({ currentRevision: 1 });
  });

  it("reuses the verified current block for update category checks without a redundant full read", async () => {
    const { blocks, service } = createService();
    const created = await service.create("org-1", {
      name: "Original block",
      audienceId: "group-active",
      exercises: [{ exerciseId: "exercise-1" }],
    });
    const readCurrent = vi.spyOn(blocks, "findCurrent");
    const result = await service.update("org-1", created.id, 1, {
      name: "Renamed block",
      audienceId: "group-active",
      exercises: [{
        itemId: created.revision.exercises[0]!.itemId,
        exerciseId: "exercise-1",
      }],
    });
    expect(result).toMatchObject({
      currentRevision: 2,
      revision: { name: "Renamed block" },
    });
    // The domain service still performs its own authoritative revision check.
    expect(readCurrent).toHaveBeenCalledTimes(1);
    expect(readCurrent).toHaveBeenCalledWith("org-1", created.id);
  });

  it("returns not-found without validating references or writing a revision", async () => {
    const { blocks, service, getCatalogReadCount } = createService();
    const readCurrent = vi.spyOn(blocks, "findCurrent");
    await expect(
      service.update("org-1", "missing-block", 1, {
        name: "Cannot update missing block",
        audienceId: "group-missing",
        exercises: [{ exerciseId: "missing-exercise" }],
      }),
    ).resolves.toBeUndefined();
    expect(readCurrent).toHaveBeenCalledTimes(1);
    expect(readCurrent).toHaveBeenCalledWith("org-1", "missing-block");
    expect(getCatalogReadCount()).toBe(0);
  });

  it("reports a stale revision before validating changed references", async () => {
    const { blocks, service } = createService();
    const created = await service.create("org-1", {
      name: "Initial",
      audienceId: "group-active",
      exercises: [{ exerciseId: "exercise-1" }],
    });
    await blocks.update("org-1", created.id, 1, {
      name: "Concurrent update",
      audienceId: "group-active",
      exercises: [
        {
          itemId: created.revision.exercises[0]!.itemId,
          exerciseId: "exercise-1",
        },
      ],
    });

    let catalogReads = 0;
    const staleService = createUlcTrainingBlockService({
      blocks,
      masterdata: {
        async readOrganizationSnapshot() {
          return { trainingGroups: [] };
        },
      },
      exerciseCatalog: {
        async listItems() {
          catalogReads += 1;
          return [];
        },
      },
    });

    await expect(
      staleService.update("org-1", created.id, 1, {
        name: "Stale autosave",
        audienceId: "missing-group",
        exercises: [{ exerciseId: "missing-exercise" }],
      }),
    ).rejects.toMatchObject({
      name: "TrainingBlockConflictError",
      expectedRevision: 1,
      currentRevision: 2,
    });
    expect(catalogReads).toBe(0);
    await expect(
      staleService.update("org-1", created.id, 1, {
        name: "Stale autosave",
        audienceId: "missing-group",
      }),
    ).rejects.toBeInstanceOf(TrainingBlockConflictError);
  });

  it("does not append a revision when an update introduces an invalid reference", async () => {
    const { blocks, service } = createService();
    const created = await service.create("org-1", {
      name: "Valid",
      audienceId: "group-active",
      exercises: [{ exerciseId: "exercise-1" }],
    });

    const invalidService = createUlcTrainingBlockService({
      blocks,
      masterdata: {
        async readOrganizationSnapshot() {
          return { trainingGroups: [ACTIVE_GROUP] };
        },
      },
      exerciseCatalog: {
        async listItems() {
          return [];
        },
      },
    });

    await expect(
      invalidService.update("org-1", created.id, 1, {
        name: "Invalid next",
        audienceId: "group-active",
        exercises: [
          {
            itemId: created.revision.exercises[0]!.itemId,
            exerciseId: "exercise-missing",
          },
        ],
      }),
    ).rejects.toMatchObject({
      referenceType: "exercise",
      referenceId: "exercise-missing",
    });

    await expect(service.listRevisions("org-1", created.id)).resolves.toHaveLength(1);
    await expect(service.findCurrent("org-1", created.id)).resolves.toMatchObject({
      currentRevision: 1,
      revision: { name: "Valid" },
    });
  });
});


describe("P02-C optional block usage legacy-writer cutoff", () => {
  const legacyEvent = Object.freeze({
    occurredAt: "2026-10-10T12:00:00.000Z",
    sourceKind: "training_plan",
    sourceRef: "old-plan:item",
    note: null,
  });

  it("rejects ALL old usage entrypoints in verified mode before any DB/service write", async () => {
    const { blocks, service } = createService({
      usageWriteMode: "verified-subject-only",
    });
    const write = vi.spyOn(blocks, "recordUsageOnce");
    expect(() =>
      service.recordUsageOnce("org-1", "block-1", "legacy-event", legacyEvent)
    ).toThrow(UlcUnverifiedTrainingBlockUsageError);
    expect(() =>
      service.recordUsageOnce(
        "org-other", "block-other", "apparently-canonical-event",
        { ...legacyEvent, sourceRef: "plan-real:item-real" },
      )
    ).toThrow(UlcUnverifiedTrainingBlockUsageError);
    expect(write).not.toHaveBeenCalled();

    // All existing, ordinary training-block operations remain available.
    await expect(service.list("org-1")).resolves.toEqual([]);
    await expect(service.create("org-1", {
      name: "Protected template remains editable",
      audienceId: "group-active",
      exercises: [{ exerciseId: "exercise-1" }],
    })).resolves.toMatchObject({
      organizationId: "org-1",
      revision: { name: "Protected template remains editable" },
    });
    expect(write).not.toHaveBeenCalled();
  });

  it("preserves existing legacy plan booking when opt-in is absent", async () => {
    const { blocks, service } = createService();
    const created = await service.create("org-1", {
      name: "Old preview compatibility",
      audienceId: "group-active",
      exercises: [],
    });
    const write = vi.spyOn(blocks, "recordUsageOnce");
    await service.recordUsageOnce(
      "org-1", created.id, "legacy-event", legacyEvent,
    );
    expect(write).toHaveBeenCalledTimes(1);
    expect(write).toHaveBeenCalledWith(
      "org-1", created.id, "legacy-event", legacyEvent,
    );
  });

  it("fails closed on unrecognized mode instead of selecting legacy", () => {
    const { blocks } = createService();
    expect(() => createUlcTrainingBlockService({
      blocks,
      masterdata: {
        async readOrganizationSnapshot() {
          return { trainingGroups: [ACTIVE_GROUP] };
        },
      },
      exerciseCatalog: { async listItems() { return []; } },
      usageWriteMode: "unknown" as never,
    })).toThrow(UlcUnverifiedTrainingBlockUsageError);
  });
});
