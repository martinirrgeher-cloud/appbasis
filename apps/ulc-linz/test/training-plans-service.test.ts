import { describe, expect, it, vi } from "vitest";

import type {
  Athlete,
  AthleteGroupMembership,
  AthleteMasterdataSnapshot,
  TrainingGroup,
} from "@appbasis/athletes";
import type {
  ExerciseCatalogItem,
  ExerciseCatalogParameter,
} from "@appbasis/exercise-catalog";
import type { TrainingBlockSnapshot } from "@appbasis/training-blocks";
import {
  InMemoryTrainingPlanRepository,
  TrainingPlanConflictError,
  TrainingPlanService,
} from "@appbasis/training-plans";

import {
  createUlcTrainingPlanService,
  UlcTrainingPlanReferenceError,
} from "../worker/training-plans-service";
import type { UlcTrainingAttendanceSummary } from "../worker/training-session-postgres";
import type { UlcTrainingPlanVerifiedUsageBooking } from "../worker/training-plan-verified-usage-booking";
import { trainingPlanUsageEventId } from "../worker/training-plans-service";

const ACTIVE_ATHLETE: Athlete = Object.freeze({
  id: "athlete-active",
  organizationId: "org-1",
  firstName: "Anna",
  lastName: "Ziel",
  birthYear: 2010,
  notes: null,
  isActive: true,
});

const SECOND_ATHLETE: Athlete = Object.freeze({
  id: "athlete-second",
  organizationId: "org-1",
  firstName: "Berta",
  lastName: "Alpha",
  birthYear: 2011,
  notes: null,
  isActive: true,
});

const INACTIVE_ATHLETE: Athlete = Object.freeze({
  id: "athlete-inactive",
  organizationId: "org-1",
  firstName: "Ines",
  lastName: "Inaktiv",
  birthYear: 2009,
  notes: null,
  isActive: false,
});

const FOREIGN_ATHLETE: Athlete = Object.freeze({
  id: "athlete-foreign",
  organizationId: "org-2",
  firstName: "Fremd",
  lastName: "Verein",
  birthYear: 2010,
  notes: null,
  isActive: true,
});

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
    defaultValue: null,
    minValue: null,
    maxValue: null,
    stepValue: null,
    isRequired: false,
    sortOrder: 10,
    ...overrides,
  });
}

function blockSnapshot(
  overrides: Partial<TrainingBlockSnapshot> = {},
): TrainingBlockSnapshot {
  const revision = overrides.revision ?? Object.freeze({
    organizationId: "org-1",
    blockId: overrides.id ?? "block-1",
    revision: overrides.currentRevision ?? 3,
    name: "Sprintblock",
    audienceId: "group-active",
    audienceIds: Object.freeze(["group-active"]),
    durationMinutes: 25,
    note: "Blocknotiz",
    exercises: Object.freeze([]),
    createdAt: "2026-10-10T11:00:00.000Z",
  });
  return Object.freeze({
    id: "block-1",
    organizationId: "org-1",
    isActive: true,
    currentRevision: 3,
    createdAt: "2026-10-10T10:00:00.000Z",
    updatedAt: "2026-10-10T11:00:00.000Z",
    ...overrides,
    revision,
  });
}

const EMPTY_BLOCK_READER = Object.freeze({
  async list() {
    return [] as readonly TrainingBlockSnapshot[];
  },
  async findCurrent() {
    return undefined;
  },
  async listAudiences() {
    return [];
  },
  async create() {
    throw new Error("Unexpected training block create.");
  },
  async recordUsageOnce() {
    return undefined;
  },
});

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
  categories?: string[];
  athletes?: readonly Athlete[];
  exercises?: readonly ExerciseCatalogItem[];
  ids?: readonly string[];
  attendance?: readonly UlcTrainingAttendanceSummary[];
  groups?: readonly TrainingGroup[];
  memberships?: readonly AthleteGroupMembership[];
  blocks?: readonly TrainingBlockSnapshot[];
  usageFailureCount?: number;
  usageDelayMs?: number;
  verifiedUsageBooking?: UlcTrainingPlanVerifiedUsageBooking;
  overviewSummaries?: readonly Readonly<{
    subjectId: string;
    planDate: string;
    planId: string;
    durationMinutes: number;
    exerciseCount: number;
  }>[];
  overviewAttendance?: readonly Readonly<{
    subjectId: string;
    sessionDate: string;
    status: "open" | "present" | "excused" | "absent";
  }>[];
} = {}) {
  const repository = new InMemoryTrainingPlanRepository();
  let idIndex = 0;
  let catalogReadCount = 0;
  let masterdataReadCount = 0;
  let attendanceReadCount = 0;
  let overviewReadCount = 0;
  const createdBlockInputs: unknown[] = [];
  const usageAttempts: unknown[] = [];
  let usageFailuresRemaining = input.usageFailureCount ?? 0;
  let usageInFlight = 0;
  let maxConcurrentUsage = 0;
  let createdBlockIndex = 0;
  const ids = input.ids ?? [
    "plan-1",
    "item-1",
    "item-2",
    "item-3",
    "copy-plan",
    "copy-item",
  ];
  const plans = new TrainingPlanService({
    repository,
    createId: () => ids[idIndex++] ?? `generated-${idIndex}`,
    now: () => new Date("2026-10-12T12:00:00.000Z"),
  });
  const athletes = input.athletes ?? [
    ACTIVE_ATHLETE,
    SECOND_ATHLETE,
    INACTIVE_ATHLETE,
    FOREIGN_ATHLETE,
  ];
  const exercises = input.exercises ?? [
    catalogItem("exercise-1"),
    catalogItem("exercise-2"),
  ];
  const groups = input.groups ?? [ACTIVE_GROUP, INACTIVE_GROUP];
  const blockRows = input.blocks ?? [];
  const memberships = input.memberships ?? [];
  const snapshot: Pick<
    AthleteMasterdataSnapshot,
    "athletes" | "trainingGroups" | "athleteGroupMemberships"
  > = {
    athletes,
    trainingGroups: groups,
    athleteGroupMemberships: memberships,
  };

  const attendanceRows = input.attendance ?? [];

  return {
    plans,
    getCatalogReadCount: () => catalogReadCount,
    getMasterdataReadCount: () => masterdataReadCount,
    getAttendanceReadCount: () => attendanceReadCount,
    getOverviewReadCount: () => overviewReadCount,
    getCreatedBlockInputs: () => createdBlockInputs.slice(),
    getUsageAttempts: () => usageAttempts.slice(),
    getMaxConcurrentUsage: () => maxConcurrentUsage,
    clearUsageAttempts: () => {
      usageAttempts.length = 0;
    },
    service: createUlcTrainingPlanService({
      ...(input.categories && {focusCategories: async () => input.categories!}),
      plans,
      ...(input.verifiedUsageBooking === undefined
        ? {}
        : { verifiedUsageBooking: input.verifiedUsageBooking }),
      masterdata: {
        async readOrganizationSnapshot() {
          masterdataReadCount += 1;
          return snapshot;
        },
      },
      exerciseCatalog: {
        async listItems() {
          catalogReadCount += 1;
          return exercises;
        },
      },
      attendance: {
        async listAttendanceForAthleteDateRange() {
          attendanceReadCount += 1;
          return attendanceRows;
        },
      },
      ...(input.overviewSummaries === undefined
        ? {}
        : {
            overview: {
              async listSummaries() {
                overviewReadCount += 1;
                return input.overviewSummaries ?? [];
              },
              async listAttendanceSummaries() {
                return input.overviewAttendance ?? [];
              },
            },
          }),
      blocks: {
        async list() {
          return blockRows;
        },
        async findCurrent(_organizationId, blockId) {
          return blockRows.find((block) => block.id === blockId);
        },
        async listAudiences(organizationId) {
          return groups
            .filter(
              (group) =>
                group.organizationId === organizationId &&
                group.isActive,
            )
            .map((group) => ({
              id: group.id,
              name: group.name,
              shortName: group.shortName,
            }));
        },
        async create(organizationId, input) {
          createdBlockInputs.push({ organizationId, input });
          createdBlockIndex += 1;
          const id = "saved-block-" + String(createdBlockIndex);
          const exercises = (input.exercises ?? []).map(
            (exercise, index) => ({
              itemId: id + "-item-" + String(index + 1),
              exerciseId: exercise.exerciseId,
              note: exercise.note ?? null,
              parameterOverrides: (exercise.parameterOverrides ?? []).map(
                (override, overrideIndex) => ({
                  key: override.key,
                  value: override.value,
                  sortOrder: overrideIndex,
                }),
              ),
              sortOrder: index,
            }),
          );
          return Object.freeze({
            id,
            organizationId,
            isActive: true,
            currentRevision: 1,
            createdAt: "2026-10-16T20:00:00.000Z",
            updatedAt: "2026-10-16T20:00:00.000Z",
            revision: Object.freeze({
              organizationId,
              blockId: id,
              revision: 1,
              name: input.name,
              audienceId:
                input.audienceIds?.[0] ?? input.audienceId ?? null,
              audienceIds: Object.freeze(
                input.audienceIds ??
                  (input.audienceId === undefined || input.audienceId === null
                    ? []
                    : [input.audienceId]),
              ),
              durationMinutes: input.durationMinutes ?? null,
              note: input.note ?? null,
              exercises: Object.freeze(exercises),
              createdAt: "2026-10-16T20:00:00.000Z",
            }),
          });
        },
        async recordUsageOnce(
          organizationId,
          blockId,
          eventId,
          usageInput,
        ) {
          usageAttempts.push({
            organizationId,
            blockId,
            eventId,
            input: usageInput,
          });
          usageInFlight += 1;
          maxConcurrentUsage = Math.max(
            maxConcurrentUsage,
            usageInFlight,
          );
          try {
            if ((input.usageDelayMs ?? 0) > 0) {
              await new Promise((resolve) =>
                setTimeout(resolve, input.usageDelayMs),
              );
            }
            if (usageFailuresRemaining > 0) {
              usageFailuresRemaining -= 1;
              throw new Error("Simulated usage write failure.");
            }
            return {
              id: eventId,
              organizationId,
              blockId,
              occurredAt: usageInput.occurredAt,
              sourceKind: usageInput.sourceKind,
              sourceRef: usageInput.sourceRef ?? null,
              note: usageInput.note ?? null,
            };
          } finally {
            usageInFlight -= 1;
          }
        },
      },
    }),
  };
}

describe("ULC training plan group week overview", () => {
  it("lists active groups and builds one seven-day row per active member", async () => {
    const memberships: readonly AthleteGroupMembership[] = [
      Object.freeze({
        organizationId: "org-1",
        athleteId: ACTIVE_ATHLETE.id,
        groupId: ACTIVE_GROUP.id,
        startedOn: "2026-01-01",
        endedOn: null,
      }),
      Object.freeze({
        organizationId: "org-1",
        athleteId: SECOND_ATHLETE.id,
        groupId: ACTIVE_GROUP.id,
        startedOn: "2026-01-01",
        endedOn: null,
      }),
    ];
    const base = createService({
      memberships,
      ids: [
        "overview-plan",
        "overview-block-item",
        "overview-exercise-item",
      ],
    });

    await base.plans.create("org-1", {
      subjectId: ACTIVE_ATHLETE.id,
      planDate: "2026-10-12",
      items: [
        {
          kind: "block",
          name: "Sprint",
          durationMinutes: 30,
          exercises: [
            {
              name: "30 m",
            },
          ],
        },
      ],
    });

    await expect(base.service.listOverviewGroups("org-1")).resolves.toEqual([
      {
        id: ACTIVE_GROUP.id,
        name: ACTIVE_GROUP.name,
        shortName: ACTIVE_GROUP.shortName,
      },
    ]);

    const overview = await base.service.groupWeekOverview(
      "org-1",
      ACTIVE_GROUP.id,
      "2026-10-12",
    );

    expect(overview.weekEnd).toBe("2026-10-18");
    expect(overview.dates).toHaveLength(7);
    expect(overview.rows.map((row) => row.subject.id)).toEqual([
      SECOND_ATHLETE.id,
      ACTIVE_ATHLETE.id,
    ]);
    const anna = overview.rows.find(
      (row) => row.subject.id === ACTIVE_ATHLETE.id,
    );
    expect(anna?.cells[0]).toEqual({
      planDate: "2026-10-12",
      planId: "overview-plan",
      durationMinutes: 30,
      exerciseCount: 1,
      attendanceStatuses: [],
    });
    expect(anna?.cells.slice(1).every((cell) => cell.planId === null)).toBe(
      true,
    );
  });

  it("uses the lightweight overview reader without reconstructing full plan revisions", async () => {
    const memberships: readonly AthleteGroupMembership[] = [
      Object.freeze({
        organizationId: "org-1",
        athleteId: ACTIVE_ATHLETE.id,
        groupId: ACTIVE_GROUP.id,
        startedOn: "2026-01-01",
        endedOn: null,
      }),
    ];
    const base = createService({
      memberships,
      overviewSummaries: [
        Object.freeze({
          subjectId: ACTIVE_ATHLETE.id,
          planDate: "2026-10-12",
          planId: "summary-plan",
          durationMinutes: 42,
          exerciseCount: 6,
        }),
      ],
      overviewAttendance: [
        Object.freeze({
          subjectId: ACTIVE_ATHLETE.id,
          sessionDate: "2026-10-12",
          status: "absent",
        }),
        Object.freeze({
          subjectId: ACTIVE_ATHLETE.id,
          sessionDate: "2026-10-12",
          status: "present",
        }),
        Object.freeze({
          subjectId: ACTIVE_ATHLETE.id,
          sessionDate: "2026-10-12",
          status: "present",
        }),
      ],
    });

    const overview = await base.service.groupWeekOverview(
      "org-1",
      ACTIVE_GROUP.id,
      "2026-10-12",
    );

    expect(base.getOverviewReadCount()).toBe(1);
    const anna = overview.rows.find(
      (row) => row.subject.id === ACTIVE_ATHLETE.id,
    );
    expect(anna?.cells[0]).toEqual({
      planDate: "2026-10-12",
      planId: "summary-plan",
      durationMinutes: 42,
      exerciseCount: 6,
      attendanceStatuses: ["present", "absent"],
    });
  });

  it("rejects non-Monday overview starts and unavailable groups", async () => {
    const base = createService();

    await expect(
      base.service.groupWeekOverview(
        "org-1",
        ACTIVE_GROUP.id,
        "2026-10-13",
      ),
    ).rejects.toThrow(/Monday/);

    await expect(
      base.service.groupWeekOverview(
        "org-1",
        "missing-group",
        "2026-10-12",
      ),
    ).rejects.toThrow(/unavailable/);
  });
});

describe("ULC training planning initial dependency read deduplication", () => {
  it("uses one organization-scoped masterdata read for the full initial module payload", async () => {
    const base = createService({blocks: [blockSnapshot()]});
    const result = await base.service.listModuleDependencies("org-1");

    expect(base.getMasterdataReadCount()).toBe(1);
    expect(base.getCatalogReadCount()).toBe(1);
    expect(result.subjects.map((subject) => subject.id)).toEqual([
      SECOND_ATHLETE.id, ACTIVE_ATHLETE.id,
    ]);
    expect(result.overviewGroups).toEqual([{
      id: ACTIVE_GROUP.id,
      name: ACTIVE_GROUP.name,
      shortName: ACTIVE_GROUP.shortName,
    }]);
    // Same view-model and active block-template filtering as before.
    expect(result.blockTemplates).toEqual(
      await base.service.listBlockTemplates("org-1"),
    );
    expect(result.subjects).toEqual(await base.service.listSubjects("org-1"));
    expect(result.overviewGroups).toEqual(
      await base.service.listOverviewGroups("org-1"),
    );
  });

  it("never mixes organization scopes when deriving the shared snapshot", async () => {
    const base = createService({
      blocks: [blockSnapshot()],
    });
    const result = await base.service.listModuleDependencies("org-2");
    expect(base.getMasterdataReadCount()).toBe(1);
    expect(result.subjects.map((subject) => subject.id)).toEqual([
      FOREIGN_ATHLETE.id,
    ]);
    expect(result.overviewGroups).toEqual([]);
    expect(result.blockTemplates).toEqual([]);
  });
});

describe("ULC training plan block template adoption", () => {
  it("lists only current active adoptable templates and materializes plan-owned values", async () => {
    const exercise = catalogItem("exercise-1", {
      name: "Fliegende 30 m",
      parameters: Object.freeze([
        parameter("sets", {
          label: "Sätze",
          defaultValue: "3",
          sortOrder: 10,
        }),
        parameter("repetitions", {
          label: "Wiederholungen",
          defaultValue: "4",
          sortOrder: 20,
        }),
        parameter("distance_m", {
          label: "Distanz",
          unit: "m",
          defaultValue: "30",
          sortOrder: 30,
        }),
        parameter("rest_s", {
          label: "Pause",
          unit: "s",
          defaultValue: "90",
          sortOrder: 40,
        }),
      ]),
    });
    const block = blockSnapshot({
      revision: Object.freeze({
        organizationId: "org-1",
        blockId: "block-1",
        revision: 3,
        name: "Sprintblock",
        audienceId: "group-active",
        audienceIds: Object.freeze(["group-active"]),
        durationMinutes: 25,
        note: "Blocknotiz",
        exercises: Object.freeze([
          {
            itemId: "block-exercise-1",
            exerciseId: "exercise-1",
            note: "Locker anlaufen",
            parameterOverrides: Object.freeze([
              { key: "sets", value: "5", sortOrder: 0 },
              { key: "distance_m", value: "40", sortOrder: 1 },
            ]),
            sortOrder: 0,
          },
        ]),
        createdAt: "2026-10-10T11:00:00.000Z",
      }),
    });
    const { service } = createService({
      exercises: [exercise],
      blocks: [
        block,
        blockSnapshot({
          id: "block-archived",
          isActive: false,
          revision: Object.freeze({
            ...block.revision,
            blockId: "block-archived",
            name: "Archiviert",
          }),
        }),
        blockSnapshot({
          id: "block-inactive-group",
          revision: Object.freeze({
            ...block.revision,
            blockId: "block-inactive-group",
            name: "Falsche Gruppe",
            audienceId: "group-inactive",
            audienceIds: Object.freeze(["group-inactive"]),
          }),
        }),
      ],
    });

    await expect(service.listBlockTemplates("org-1")).resolves.toEqual([
      {
        id: "block-1",
        currentRevision: 3,
        name: "Sprintblock",
        audienceName: "U16",
        durationMinutes: 25,
        exerciseCount: 1,
      },
    ]);

    await expect(
      service.findBlockTemplate("org-1", "block-1", 3),
    ).resolves.toEqual({
      id: "block-1",
      currentRevision: 3,
      item: {
        kind: "block",
        sourceBlockId: "block-1",
        sourceBlockRevision: 3,
        name: "Sprintblock",
        durationMinutes: 25,
        note: "Blocknotiz",
        exercises: [
          {
            sourceExerciseId: "exercise-1",
            name: "Fliegende 30 m",
            sets: "5",
            repetitions: "4",
            amount: "40",
            unit: "m",
            comment:
              "Locker anlaufen\nPlanwerte: Distanz: 40 m · Pause: 90 s",
          },
        ],
      },
    });
  });

  it("materializes block-level sets and repetitions without catalog definitions", async () => {
    const exercise = catalogItem("exercise-1", { name: "Sprünge" });
    const block = blockSnapshot({
      revision: Object.freeze({
        organizationId: "org-1",
        blockId: "block-1",
        revision: 3,
        name: "Sprungblock",
        audienceId: "group-active",
        audienceIds: Object.freeze(["group-active"]),
        durationMinutes: 20,
        note: null,
        exercises: Object.freeze([
          {
            itemId: "occurrence-prescription",
            exerciseId: "exercise-1",
            note: "Sauber landen",
            parameterOverrides: Object.freeze([
              { key: "sets", value: "4", sortOrder: 0 },
              { key: "repetitions", value: "6-8", sortOrder: 1 },
            ]),
            sortOrder: 0,
          },
        ]),
        createdAt: "2026-10-10T12:00:00.000Z",
      }),
    });
    const { service } = createService({
      exercises: [exercise],
      blocks: [block],
    });

    await expect(
      service.findBlockTemplate("org-1", "block-1", 3),
    ).resolves.toMatchObject({
      item: {
        exercises: [
          {
            sourceExerciseId: "exercise-1",
            sets: "4",
            repetitions: "6-8",
            comment: "Sauber landen",
          },
        ],
      },
    });
  });

  it("preserves long text parameters without forcing them into the compact amount field", async () => {
    const longNote = "x".repeat(500);
    const exercise = catalogItem("exercise-1", {
      parameters: Object.freeze([
        parameter("note_text", {
          label: "Zusatzhinweis",
          inputType: "text",
          defaultValue: null,
          sortOrder: 5,
        }),
        parameter("distance_m", {
          label: "Distanz",
          unit: "m",
          defaultValue: "30",
          sortOrder: 10,
        }),
      ]),
    });
    const block = blockSnapshot({
      revision: Object.freeze({
        organizationId: "org-1",
        blockId: "block-1",
        revision: 3,
        name: "Textblock",
        audienceId: "group-active",
        audienceIds: Object.freeze(["group-active"]),
        durationMinutes: null,
        note: null,
        exercises: Object.freeze([
          {
            itemId: "occurrence-long-text",
            exerciseId: "exercise-1",
            note: null,
            parameterOverrides: Object.freeze([
              { key: "note_text", value: longNote, sortOrder: 0 },
            ]),
            sortOrder: 0,
          },
        ]),
        createdAt: "2026-10-10T12:00:00.000Z",
      }),
    });
    const { service } = createService({
      exercises: [exercise],
      blocks: [block],
    });

    const template = await service.findBlockTemplate(
      "org-1",
      "block-1",
      3,
    );
    expect(template).toBeDefined();
    expect(template?.item.exercises?.[0]).toMatchObject({
      amount: "30",
      unit: "m",
    });
    expect(template?.item.exercises?.[0]?.comment).toContain(
      "Zusatzhinweis: " + longNote,
    );
    expect(template?.item.exercises?.[0]?.comment).toContain(
      "Distanz: 30 m",
    );
  });

  it("requires the exact current template revision for a new sourced plan block", async () => {
    const exercise = catalogItem("exercise-1");
    const block = blockSnapshot({
      currentRevision: 4,
      revision: Object.freeze({
        organizationId: "org-1",
        blockId: "block-1",
        revision: 4,
        name: "Aktuell",
        audienceId: "group-active",
        audienceIds: Object.freeze(["group-active"]),
        durationMinutes: null,
        note: null,
        exercises: Object.freeze([
          {
            itemId: "occurrence-1",
            exerciseId: "exercise-1",
            note: null,
            parameterOverrides: Object.freeze([]),
            sortOrder: 0,
          },
        ]),
        createdAt: "2026-10-10T12:00:00.000Z",
      }),
    });
    const { service } = createService({
      exercises: [exercise],
      blocks: [block],
    });

    await expect(
      service.create("org-1", {
        subjectId: ACTIVE_ATHLETE.id,
        planDate: "2026-10-12",
        items: [
          {
            kind: "block",
            sourceBlockId: "block-1",
            sourceBlockRevision: 3,
            name: "Client snapshot",
            exercises: [
              {
                sourceExerciseId: "exercise-1",
                name: "exercise-1",
              },
            ],
          },
        ],
      }),
    ).rejects.toMatchObject({
      referenceType: "block",
      referenceId: "block-1",
    });

    await expect(
      service.create("org-1", {
        subjectId: ACTIVE_ATHLETE.id,
        planDate: "2026-10-13",
        items: [
          {
            kind: "block",
            sourceBlockId: "block-1",
            sourceBlockRevision: 4,
            name: "Aktuell",
            durationMinutes: null,
            note: null,
            exercises: [
              {
                sourceExerciseId: "exercise-1",
                name: "exercise-1",
              },
            ],
          },
        ],
      }),
    ).resolves.toMatchObject({
      revision: {
        items: [
          {
            sourceBlockId: "block-1",
            sourceBlockRevision: 4,
          },
        ],
      },
    });

    await expect(
      service.create("org-1", {
        subjectId: ACTIVE_ATHLETE.id,
        planDate: "2026-10-14",
        items: [
          {
            kind: "block",
            sourceBlockId: "block-1",
            sourceBlockRevision: 4,
            name: "Inhalt manipuliert",
            durationMinutes: null,
            note: null,
            exercises: [
              {
                sourceExerciseId: "exercise-1",
                name: "exercise-1",
              },
            ],
          },
        ],
      }),
    ).rejects.toMatchObject({
      referenceType: "block",
      referenceId: "block-1",
    });
  });

  it("keeps an adopted snapshot editable after its template changes and rejects provenance tampering", async () => {
    const block = blockSnapshot();
    const base = createService({
      blocks: [block],
      ids: ["plan-block", "plan-block-item"],
    });
    const created = await base.service.create("org-1", {
      subjectId: ACTIVE_ATHLETE.id,
      planDate: "2026-10-12",
      items: [
        {
          kind: "block",
          sourceBlockId: "block-1",
          sourceBlockRevision: 3,
          name: "Sprintblock",
          durationMinutes: 25,
          note: "Blocknotiz",
          exercises: [],
        },
      ],
    });
    const saved = created.revision.items[0];
    if (saved?.kind !== "block") {
      throw new Error("Expected block fixture.");
    }

    const afterTemplateChange = createUlcTrainingPlanService({
      plans: base.plans,
      masterdata: {
        async readOrganizationSnapshot() {
          return {
            athletes: [ACTIVE_ATHLETE],
            trainingGroups: [ACTIVE_GROUP],
          };
        },
      },
      exerciseCatalog: {
        async listItems() {
          return [];
        },
      },
      attendance: {
        async listAttendanceForAthleteDateRange() {
          return [];
        },
      },
      blocks: EMPTY_BLOCK_READER,
    });

    await expect(
      afterTemplateChange.update("org-1", created.id, 1, {
        items: [
          {
            kind: "block",
            itemId: saved.itemId,
            sourceBlockId: "block-1",
            sourceBlockRevision: 3,
            name: "Snapshot lokal geändert",
            exercises: [],
          },
        ],
      }),
    ).resolves.toMatchObject({ currentRevision: 2 });

    await expect(
      afterTemplateChange.update("org-1", created.id, 2, {
        items: [
          {
            kind: "block",
            itemId: saved.itemId,
            sourceBlockId: "block-other",
            sourceBlockRevision: 3,
            name: "Manipuliert",
            exercises: [],
          },
        ],
      }),
    ).rejects.toMatchObject({
      referenceType: "block",
      referenceId: "block-other",
    });
  });
});

describe("ULC training plan block usage booking", () => {
  it("opt-in verified booking uses saved canonical plan metadata and never calls the legacy writer", async () => {
    const block = blockSnapshot();
    const book = vi.fn(async (
      organizationId: string,
      saved: import("@appbasis/training-plans").TrainingPlanSnapshot,
      itemId: string,
    ) => {
      const found = saved.revision.items.find(
        (item) => item.kind === "block" && item.itemId === itemId,
      );
      if (found?.kind !== "block" || found.sourceBlockId === null) {
        throw new Error("Missing verified block fixture.");
      }
      return {
        id: await trainingPlanUsageEventId(organizationId, saved.id, itemId),
        organizationId,
        blockId: found.sourceBlockId,
        occurredAt: saved.updatedAt,
        sourceKind: "training_plan",
        sourceRef: saved.id + ":" + itemId,
        note: null,
      };
    });
    const base = createService({
      blocks: [block],
      ids: ["verified-plan", "verified-item-a", "verified-item-b"],
      verifiedUsageBooking: { book },
    });
    const saved = await base.service.create("org-1", {
      subjectId: ACTIVE_ATHLETE.id,
      planDate: "2026-10-12",
      items: [
        {
          kind: "block", sourceBlockId: block.id,
          sourceBlockRevision: block.currentRevision,
          name: "Sprintblock", durationMinutes: 25,
          note: "Blocknotiz", exercises: [],
        },
        {
          kind: "block", sourceBlockId: block.id,
          sourceBlockRevision: block.currentRevision,
          name: "Sprintblock", durationMinutes: 25,
          note: "Blocknotiz", exercises: [],
        },
      ],
    });
    expect(saved.id).toBe("verified-plan");
    expect(book).toHaveBeenCalledTimes(2);
    expect(book.mock.calls.map((args) => args[2]).sort())
      .toEqual(["verified-item-a", "verified-item-b"]);
    expect(book.mock.calls.every(([org, plan]) =>
      org === "org-1" && plan.subjectId === ACTIVE_ATHLETE.id &&
      plan.id === saved.id && plan.currentRevision === 1
    )).toBe(true);
    expect(base.getUsageAttempts()).toEqual([]);
  });

  it("reports a committed plan with failed verified usage as incomplete, then safely finalizes", async () => {
    let failures = 2;
    const book = vi.fn(async (
      organizationId: string,
      saved: import("@appbasis/training-plans").TrainingPlanSnapshot,
      itemId: string,
    ) => {
      if (failures-- > 0) throw new Error("temporary verified owner failure");
      const item = saved.revision.items.find(
        (entry) => entry.kind === "block" && entry.itemId === itemId,
      );
      if (item?.kind !== "block" || item.sourceBlockId === null) {
        throw new Error("Invalid block fixture");
      }
      return {
        id: await trainingPlanUsageEventId(organizationId, saved.id, itemId),
        organizationId,
        blockId: item.sourceBlockId,
        occurredAt: saved.updatedAt,
        sourceKind: "training_plan",
        sourceRef: saved.id + ":" + itemId,
        note: null,
      };
    });
    const base = createService({
      blocks: [blockSnapshot()],
      verifiedUsageBooking: { book },
      ids: ["denied-plan", "denied-item"],
    });
    await expect(base.service.create("org-1", {
      subjectId: ACTIVE_ATHLETE.id,
      planDate: "2026-10-12",
      items: [{
        kind: "block", sourceBlockId: "block-1",
        sourceBlockRevision: 3, name: "Sprintblock",
        durationMinutes: 25, note: "Blocknotiz", exercises: [],
      }],
    })).rejects.toMatchObject({
      code: "ULC_TRAINING_PLAN_USAGE_INCOMPLETE",
      planId: "denied-plan",
      currentRevision: 1,
      failedBookings: 1,
    });
    // A failure is not an undo. Finish the actual saved plan, not a second create.
    const persisted = await base.service.findCurrent("org-1", "denied-plan");
    expect(persisted).toMatchObject({ currentRevision: 1 });
    await expect(base.service.finalizeVerifiedBlockUsage(
      "org-1", "denied-plan", 1,
    )).resolves.toMatchObject({ id: "denied-plan" });
    await expect(base.service.finalizeVerifiedBlockUsage(
      "org-1", "denied-plan", 1,
    )).resolves.toMatchObject({ id: "denied-plan" });
    expect(book).toHaveBeenCalledTimes(4);
    expect(base.getUsageAttempts()).toEqual([]);
    await expect(base.service.finalizeVerifiedBlockUsage(
      "org-1", "denied-plan", 2,
    )).rejects.toBeInstanceOf(TrainingPlanConflictError);
  });

  it("denies manual verified finalization when the legacy writer is active", async () => {
    const base = createService({ blocks: [blockSnapshot()] });
    await expect(base.service.finalizeVerifiedBlockUsage(
      "org-1", "unavailable", 1,
    )).rejects.toMatchObject({
      code: "ULC_TRAINING_PLAN_USAGE_RECONCILIATION_UNAVAILABLE",
    });
  });

  it("books every newly persisted sourced block exactly once with server-derived metadata", async () => {
    const block = blockSnapshot();
    const base = createService({
      blocks: [block],
      ids: ["usage-plan", "usage-item-a", "usage-item-b"],
    });

    const saved = await base.service.create("org-1", {
      subjectId: ACTIVE_ATHLETE.id,
      planDate: "2026-10-12",
      items: [
        {
          kind: "block",
          sourceBlockId: block.id,
          sourceBlockRevision: block.currentRevision,
          name: "Sprintblock",
          durationMinutes: 25,
          note: "Blocknotiz",
          exercises: [],
        },
        {
          kind: "block",
          sourceBlockId: block.id,
          sourceBlockRevision: block.currentRevision,
          name: "Sprintblock",
          durationMinutes: 25,
          note: "Blocknotiz",
          exercises: [],
        },
      ],
    });

    expect(saved.id).toBe("usage-plan");
    const attempts = (
      base.getUsageAttempts() as Array<{
        organizationId: string;
        blockId: string;
        eventId: string;
        input: {
          occurredAt: string;
          sourceKind: string;
          sourceRef: string;
        };
      }>
    ).sort((left, right) =>
      left.input.sourceRef.localeCompare(right.input.sourceRef),
    );
    expect(attempts).toHaveLength(2);
    expect(attempts).toEqual([
      expect.objectContaining({
        organizationId: "org-1",
        blockId: block.id,
        eventId: expect.stringMatching(/^training-plan-[0-9a-f]{64}$/),
        input: {
          occurredAt: "2026-10-12T12:00:00.000Z",
          sourceKind: "training_plan",
          sourceRef: "usage-plan:usage-item-a",
        },
      }),
      expect.objectContaining({
        organizationId: "org-1",
        blockId: block.id,
        eventId: expect.stringMatching(/^training-plan-[0-9a-f]{64}$/),
        input: {
          occurredAt: "2026-10-12T12:00:00.000Z",
          sourceKind: "training_plan",
          sourceRef: "usage-plan:usage-item-b",
        },
      }),
    ]);
    expect(attempts[0]?.eventId).not.toBe(attempts[1]?.eventId);
  });

  it("books only newly added sourced block item ids on later autosaves", async () => {
    const block = blockSnapshot();
    const base = createService({
      blocks: [block],
      ids: [
        "usage-update-plan",
        "usage-update-item",
        "usage-readded-item",
      ],
    });
    const created = await base.service.create("org-1", {
      subjectId: ACTIVE_ATHLETE.id,
      planDate: "2026-10-12",
      items: [],
    });
    expect(base.getUsageAttempts()).toEqual([]);

    const adopted = await base.service.update(
      "org-1",
      created.id,
      created.currentRevision,
      {
        items: [
          {
            kind: "block",
            sourceBlockId: block.id,
            sourceBlockRevision: block.currentRevision,
            name: "Sprintblock",
            durationMinutes: 25,
            note: "Blocknotiz",
            exercises: [],
          },
        ],
      },
    );
    expect(adopted?.currentRevision).toBe(2);
    expect(base.getUsageAttempts()).toHaveLength(1);
    const persistedBlock = adopted?.revision.items[0];
    if (persistedBlock?.kind !== "block") {
      throw new Error("Expected adopted block.");
    }

    await base.service.update("org-1", created.id, 2, {
      items: [
        {
          kind: "block",
          itemId: persistedBlock.itemId,
          sourceBlockId: block.id,
          sourceBlockRevision: block.currentRevision,
          name: "Lokal angepasst",
          durationMinutes: 30,
          note: "Neue Notiz",
          exercises: [],
        },
      ],
    });
    expect(base.getUsageAttempts()).toHaveLength(1);

    await base.service.update("org-1", created.id, 3, {
      items: [],
    });
    expect(base.getUsageAttempts()).toHaveLength(1);

    const readded = await base.service.update("org-1", created.id, 4, {
      items: [
        {
          kind: "block",
          sourceBlockId: block.id,
          sourceBlockRevision: block.currentRevision,
          name: "Sprintblock",
          durationMinutes: 25,
          note: "Blocknotiz",
          exercises: [],
        },
      ],
    });
    expect(readded?.currentRevision).toBe(5);
    expect(base.getUsageAttempts()).toHaveLength(2);
    expect(base.getUsageAttempts()[1]).toEqual(
      expect.objectContaining({
        blockId: block.id,
        input: expect.objectContaining({
          sourceRef: "usage-update-plan:usage-readded-item",
        }),
      }),
    );
  });

  it("books copied sourced blocks under their new plan and item identities", async () => {
    const block = blockSnapshot();
    const base = createService({
      blocks: [block],
      ids: [
        "usage-source-plan",
        "usage-source-item",
        "usage-copy-plan",
        "usage-copy-item",
      ],
    });
    const source = await base.service.create("org-1", {
      subjectId: ACTIVE_ATHLETE.id,
      planDate: "2026-10-12",
      items: [
        {
          kind: "block",
          sourceBlockId: block.id,
          sourceBlockRevision: block.currentRevision,
          name: "Sprintblock",
          durationMinutes: 25,
          note: "Blocknotiz",
          exercises: [],
        },
      ],
    });
    expect(base.getUsageAttempts()).toHaveLength(1);
    base.clearUsageAttempts();

    const copied = await base.service.copyCurrentTo(
      "org-1",
      source.id,
      source.currentRevision,
      SECOND_ATHLETE.id,
      "2026-10-13",
    );
    expect(copied?.id).toBe("usage-copy-plan");
    expect(base.getUsageAttempts()).toEqual([
      expect.objectContaining({
        organizationId: "org-1",
        blockId: block.id,
        eventId: expect.stringMatching(/^training-plan-[0-9a-f]{64}$/),
        input: expect.objectContaining({
          sourceKind: "training_plan",
          sourceRef: "usage-copy-plan:usage-copy-item",
        }),
      }),
    ]);
  });

  it("bounds post-write usage concurrency instead of serializing or flooding a large plan", async () => {
    const block = blockSnapshot();
    const itemIds = Array.from(
      { length: 20 },
      (_, index) => "usage-bulk-item-" + String(index + 1),
    );
    const base = createService({
      blocks: [block],
      ids: ["usage-bulk-plan", ...itemIds],
      usageDelayMs: 5,
    });

    await base.service.create("org-1", {
      subjectId: ACTIVE_ATHLETE.id,
      planDate: "2026-10-12",
      items: itemIds.map(() => ({
        kind: "block" as const,
        sourceBlockId: block.id,
        sourceBlockRevision: block.currentRevision,
        name: "Sprintblock",
        durationMinutes: 25,
        note: "Blocknotiz",
        exercises: [],
      })),
    });

    expect(base.getUsageAttempts()).toHaveLength(20);
    expect(base.getMaxConcurrentUsage()).toBeGreaterThan(1);
    expect(base.getMaxConcurrentUsage()).toBeLessThanOrEqual(8);
  });

  it("does not book usage when the plan write itself is rejected as stale", async () => {
    const block = blockSnapshot();
    const base = createService({
      blocks: [block],
      ids: ["usage-stale-plan", "usage-stale-item"],
    });
    const created = await base.service.create("org-1", {
      subjectId: ACTIVE_ATHLETE.id,
      planDate: "2026-10-12",
      items: [],
    });
    await base.plans.update("org-1", created.id, 1, {
      note: "Parallel geändert",
      items: [],
    });

    await expect(
      base.service.update("org-1", created.id, 1, {
        items: [
          {
            kind: "block",
            sourceBlockId: block.id,
            sourceBlockRevision: block.currentRevision,
            name: "Sprintblock",
            durationMinutes: 25,
            note: "Blocknotiz",
            exercises: [],
          },
        ],
      }),
    ).rejects.toBeInstanceOf(TrainingPlanConflictError);
    expect(base.getUsageAttempts()).toEqual([]);
  });

  it("retries the same idempotent usage event once without failing an already saved plan", async () => {
    const block = blockSnapshot();
    const base = createService({
      blocks: [block],
      ids: ["usage-failure-plan", "usage-failure-item"],
      usageFailureCount: 2,
    });
    const diagnostic = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    try {
      await expect(
        base.service.create("org-1", {
          subjectId: ACTIVE_ATHLETE.id,
          planDate: "2026-10-12",
          items: [
            {
              kind: "block",
              sourceBlockId: block.id,
              sourceBlockRevision: block.currentRevision,
              name: "Sprintblock",
              durationMinutes: 25,
              note: "Blocknotiz",
              exercises: [],
            },
          ],
        }),
      ).resolves.toMatchObject({ id: "usage-failure-plan" });
    } finally {
      diagnostic.mockRestore();
    }

    const attempts = base.getUsageAttempts() as Array<{
      eventId: string;
      input: { sourceRef: string };
    }>;
    expect(attempts).toHaveLength(2);
    expect(attempts[0]?.eventId).toBe(attempts[1]?.eventId);
    expect(attempts[0]?.input.sourceRef).toBe(
      "usage-failure-plan:usage-failure-item",
    );
  });
});

describe("ULC training plan block template save-back", () => {
  it("creates a new template from the exact persisted plan block and maps unambiguous plan values", async () => {
    const exercise = catalogItem("exercise-1", {
      parameters: Object.freeze([
        parameter("sets", {
          label: "Sätze",
          sortOrder: 10,
        }),
        parameter("repetitions", {
          label: "Wiederholungen",
          sortOrder: 20,
        }),
        parameter("distance_m", {
          label: "Distanz",
          unit: "m",
          sortOrder: 30,
        }),
      ]),
    });
    const base = createService({
      exercises: [exercise],
      ids: ["plan-save-back", "plan-block", "plan-exercise"],
    });
    const plan = await base.service.create("org-1", {
      subjectId: ACTIVE_ATHLETE.id,
      planDate: "2026-10-16",
      items: [
        {
          kind: "block",
          name: "Planblock",
          durationMinutes: 35,
          note: "Blocknotiz",
          exercises: [
            {
              sourceExerciseId: "exercise-1",
              name: "30 m",
              sets: "4",
              repetitions: "3",
              amount: "40",
              unit: "m",
              comment: "Locker anlaufen",
            },
          ],
        },
      ],
    });
    const block = plan.revision.items[0];
    if (block?.kind !== "block") {
      throw new Error("Expected persisted plan block.");
    }

    await expect(
      base.service.saveBlockAsTemplate("org-1", {
        planId: plan.id,
        blockItemId: block.itemId,
        expectedRevision: 1,
        audienceId: ACTIVE_GROUP.id,
        name: "Neue Sprintvorlage",
      }),
    ).resolves.toEqual({
      id: "saved-block-1",
      currentRevision: 1,
      name: "Neue Sprintvorlage",
      audienceId: ACTIVE_GROUP.id,
      audienceName: ACTIVE_GROUP.name,
      durationMinutes: 35,
      exerciseCount: 1,
    });
    expect(base.getCreatedBlockInputs()).toEqual([
      {
        organizationId: "org-1",
        input: {
          name: "Neue Sprintvorlage",
          audienceId: ACTIVE_GROUP.id,
          durationMinutes: 35,
          note: "Blocknotiz",
          exercises: [
            {
              exerciseId: "exercise-1",
              prescription: { name: "30 m", sets: "4", repetitions: "3", amount: "40", unit: "m" },
              note: "Locker anlaufen",
              parameterOverrides: [
                { key: "sets", value: "4" },
                { key: "repetitions", value: "3" },
                { key: "distance_m", value: "40" },
              ],
            },
          ],
        },
      },
    ]);
  });

  it("saves sets and repetitions back even when the catalog has no matching parameters", async () => {
    const exercise = catalogItem("exercise-plain");
    const base = createService({
      exercises: [exercise],
      ids: ["plan-standard-values", "plan-block", "plan-exercise"],
    });
    const plan = await base.service.create("org-1", {
      subjectId: ACTIVE_ATHLETE.id,
      planDate: "2026-10-16",
      items: [
        {
          kind: "block",
          name: "Planblock",
          exercises: [
            {
              sourceExerciseId: exercise.id,
              name: "Sprünge",
              sets: "5",
              repetitions: "6",
            },
          ],
        },
      ],
    });
    const block = plan.revision.items[0];
    if (block?.kind !== "block") throw new Error("Expected block.");

    await base.service.saveBlockAsTemplate("org-1", {
      planId: plan.id,
      blockItemId: block.itemId,
      expectedRevision: 1,
      audienceId: ACTIVE_GROUP.id,
    });

    expect(base.getCreatedBlockInputs()[0]).toMatchObject({
      input: {
        exercises: [
          {
            exerciseId: exercise.id,
            parameterOverrides: [
              { key: "sets", value: "5" },
              { key: "repetitions", value: "6" },
            ],
          },
        ],
      },
    });
  });

  it("uses the persisted block name by default and never updates source provenance", async () => {
    const exercise = catalogItem("exercise-1");
    const base = createService({
      exercises: [exercise],
      ids: ["plan-manual-block", "plan-block"],
    });
    const plan = await base.service.create("org-1", {
      subjectId: ACTIVE_ATHLETE.id,
      planDate: "2026-10-16",
      items: [
        {
          kind: "block",
          name: "Eigener Planblock",
          exercises: [],
        },
      ],
    });
    const block = plan.revision.items[0];
    if (block?.kind !== "block") throw new Error("Expected block.");

    const saved = await base.service.saveBlockAsTemplate("org-1", {
      planId: plan.id,
      blockItemId: block.itemId,
      expectedRevision: plan.currentRevision,
      audienceId: ACTIVE_GROUP.id,
    });
    expect(saved).toMatchObject({
      id: "saved-block-1",
      currentRevision: 1,
      name: "Eigener Planblock",
    });
    expect(base.getCreatedBlockInputs()[0]).toMatchObject({
      input: {
        name: "Eigener Planblock",
      },
    });
  });

  it("fails closed for manual exercises and ambiguous amount/unit mappings", async () => {
    const manual = createService({
      ids: ["plan-manual", "block-manual", "exercise-manual"],
    });
    const manualPlan = await manual.service.create("org-1", {
      subjectId: ACTIVE_ATHLETE.id,
      planDate: "2026-10-16",
      items: [
        {
          kind: "block",
          name: "Nicht wiederverwendbar",
          exercises: [
            {
              name: "Manuell",
              amount: "10",
              unit: "m",
            },
          ],
        },
      ],
    });
    const manualBlock = manualPlan.revision.items[0];
    if (manualBlock?.kind !== "block") throw new Error("Expected block.");
    await expect(
      manual.service.saveBlockAsTemplate("org-1", {
        planId: manualPlan.id,
        blockItemId: manualBlock.itemId,
        expectedRevision: 1,
        audienceId: ACTIVE_GROUP.id,
      }),
    ).rejects.toMatchObject({
      reason: "manual-exercise",
    });
    expect(manual.getCreatedBlockInputs()).toEqual([]);

    const ambiguousExercise = catalogItem("exercise-ambiguous", {
      parameters: Object.freeze([
        parameter("work_s", { unit: "s", sortOrder: 10 }),
        parameter("rest_s", { unit: "s", sortOrder: 20 }),
      ]),
    });
    const ambiguous = createService({
      exercises: [ambiguousExercise],
      ids: ["plan-ambiguous", "block-ambiguous", "exercise-ambiguous-item"],
    });
    const ambiguousPlan = await ambiguous.service.create("org-1", {
      subjectId: ACTIVE_ATHLETE.id,
      planDate: "2026-10-17",
      items: [
        {
          kind: "block",
          name: "Mehrdeutig",
          exercises: [
            {
              sourceExerciseId: "exercise-ambiguous",
              name: "Intervall",
              amount: "30",
              unit: "s",
            },
          ],
        },
      ],
    });
    const ambiguousBlock = ambiguousPlan.revision.items[0];
    if (ambiguousBlock?.kind !== "block") throw new Error("Expected block.");
    await expect(
      ambiguous.service.saveBlockAsTemplate("org-1", {
        planId: ambiguousPlan.id,
        blockItemId: ambiguousBlock.itemId,
        expectedRevision: 1,
        audienceId: ACTIVE_GROUP.id,
      }),
    ).rejects.toMatchObject({
      reason: "parameter-ambiguous",
      referenceId: "exercise-ambiguous",
    });
    expect(ambiguous.getCreatedBlockInputs()).toEqual([]);
  });

  it("rejects stale plan revisions before creating a template", async () => {
    const base = createService({
      ids: ["plan-stale-save", "block-stale-save"],
    });
    const plan = await base.service.create("org-1", {
      subjectId: ACTIVE_ATHLETE.id,
      planDate: "2026-10-16",
      items: [{ kind: "block", name: "Block", exercises: [] }],
    });
    const block = plan.revision.items[0];
    if (block?.kind !== "block") throw new Error("Expected block.");
    await base.plans.update("org-1", plan.id, 1, {
      items: [
        {
          kind: "block",
          itemId: block.itemId,
          name: "Geändert",
          exercises: [],
        },
      ],
    });

    await expect(
      base.service.saveBlockAsTemplate("org-1", {
        planId: plan.id,
        blockItemId: block.itemId,
        expectedRevision: 1,
        audienceId: ACTIVE_GROUP.id,
      }),
    ).rejects.toBeInstanceOf(TrainingPlanConflictError);
    expect(base.getCreatedBlockInputs()).toEqual([]);
  });
});

describe("ULC training plan adapter", () => {
  it("lists only active same-organization athletes in a stable display order", async () => {
    const { service } = createService();

    await expect(service.listSubjects("org-1")).resolves.toEqual([
      {
        id: "athlete-second",
        firstName: "Berta",
        lastName: "Alpha",
        displayName: "Alpha, Berta",
      },
      {
        id: "athlete-active",
        firstName: "Anna",
        lastName: "Ziel",
        displayName: "Ziel, Anna",
      },
    ]);
  });

  it("reads attendance only for an active same-organization subject", async () => {
    const { service, getAttendanceReadCount } = createService({
      attendance: [
        {
          sessionId: "session-1",
          sessionDate: "2026-10-12",
          status: "present",
        },
        {
          sessionId: "session-2",
          sessionDate: "2026-10-14",
          status: "excused",
        },
      ],
    });

    await expect(
      service.listAttendanceForSubjectDateRange(
        "org-1",
        ACTIVE_ATHLETE.id,
        "2026-10-12",
        "2026-10-18",
      ),
    ).resolves.toEqual([
      {
        sessionId: "session-1",
        sessionDate: "2026-10-12",
        status: "present",
      },
      {
        sessionId: "session-2",
        sessionDate: "2026-10-14",
        status: "excused",
      },
    ]);
    expect(getAttendanceReadCount()).toBe(1);

    await expect(
      service.listAttendanceForSubjectDateRange(
        "org-1",
        INACTIVE_ATHLETE.id,
        "2026-10-12",
        "2026-10-18",
      ),
    ).rejects.toMatchObject({
      referenceType: "subject",
      referenceId: INACTIVE_ATHLETE.id,
    });
    expect(getAttendanceReadCount()).toBe(1);
  });

  it("creates plans only for an active same-organization athlete and validates sourced catalog exercises", async () => {
    const { plans, service, getCatalogReadCount } = createService();

    await expect(
      service.create("org-1", {
        subjectId: ACTIVE_ATHLETE.id,
        planDate: "2026-10-12",
        items: [
          {
            kind: "exercise",
            sourceExerciseId: "exercise-1",
            name: "30 m",
            repetitions: "3",
          },
          {
            kind: "exercise",
            name: "Manuell",
            amount: "10",
            unit: "min",
          },
        ],
      }),
    ).resolves.toMatchObject({
      subjectId: ACTIVE_ATHLETE.id,
      revision: {
        items: [
          { sourceExerciseId: "exercise-1" },
          { sourceExerciseId: null },
        ],
      },
    });
    expect(getCatalogReadCount()).toBe(1);

    await expect(
      service.create("org-1", {
        subjectId: INACTIVE_ATHLETE.id,
        planDate: "2026-10-13",
      }),
    ).rejects.toMatchObject({
      name: "UlcTrainingPlanReferenceError",
      referenceType: "subject",
      referenceId: INACTIVE_ATHLETE.id,
    });
    await expect(
      service.create("org-1", {
        subjectId: FOREIGN_ATHLETE.id,
        planDate: "2026-10-14",
      }),
    ).rejects.toBeInstanceOf(UlcTrainingPlanReferenceError);

    await expect(
      plans.findCurrentBySubjectDate(
        "org-1",
        INACTIVE_ATHLETE.id,
        "2026-10-13",
      ),
    ).resolves.toBeUndefined();
  });

  it("rejects missing, inactive and foreign new exercise references before persistence", async () => {
    for (const item of [
      undefined,
      catalogItem("exercise-bad", { isActive: false }),
      catalogItem("exercise-bad", { organizationId: "org-2" }),
    ]) {
      const exercises = item === undefined ? [] : [item];
      const { plans, service } = createService({ exercises });
      await expect(
        service.create("org-1", {
          subjectId: ACTIVE_ATHLETE.id,
          planDate: "2026-10-12",
          items: [
            {
              kind: "exercise",
              sourceExerciseId: "exercise-bad",
              name: "Ungültig",
            },
          ],
        }),
      ).rejects.toMatchObject({
        referenceType: "exercise",
        referenceId: "exercise-bad",
      });
      await expect(
        plans.findCurrentBySubjectDate(
          "org-1",
          ACTIVE_ATHLETE.id,
          "2026-10-12",
        ),
      ).resolves.toBeUndefined();
    }
  });

  it("reports stale revisions before resolving changed catalog references", async () => {
    const base = createService();
    const created = await base.service.create("org-1", {
      subjectId: ACTIVE_ATHLETE.id,
      planDate: "2026-10-12",
      items: [
        {
          kind: "exercise",
          sourceExerciseId: "exercise-1",
          name: "30 m",
        },
      ],
    });
    await base.plans.update("org-1", created.id, 1, {
      items: [
        {
          kind: "exercise",
          itemId: created.revision.items[0]!.itemId,
          sourceExerciseId: "exercise-1",
          name: "30 m",
          repetitions: "4",
        },
      ],
    });

    let catalogReads = 0;
    const stale = createUlcTrainingPlanService({
      plans: base.plans,
      masterdata: {
        async readOrganizationSnapshot() {
          return {
            athletes: [ACTIVE_ATHLETE],
            trainingGroups: [ACTIVE_GROUP],
          };
        },
      },
      exerciseCatalog: {
        async listItems() {
          catalogReads += 1;
          return [];
        },
      },
      attendance: {
        async listAttendanceForAthleteDateRange() {
          return [];
        },
      },
      blocks: EMPTY_BLOCK_READER,
    });

    await expect(
      stale.update("org-1", created.id, 1, {
        items: [
          {
            kind: "exercise",
            itemId: created.revision.items[0]!.itemId,
            sourceExerciseId: "missing",
            name: "Stale",
          },
        ],
      }),
    ).rejects.toBeInstanceOf(TrainingPlanConflictError);
    expect(catalogReads).toBe(0);
  });

  it("keeps existing catalog provenance editable if the catalog item later becomes inactive, but validates changed provenance", async () => {
    const base = createService();
    const created = await base.service.create("org-1", {
      subjectId: ACTIVE_ATHLETE.id,
      planDate: "2026-10-12",
      items: [
        {
          kind: "exercise",
          sourceExerciseId: "exercise-1",
          name: "30 m",
          repetitions: "3",
        },
      ],
    });
    const exerciseItem = created.revision.items[0]!;
    if (exerciseItem.kind !== "exercise") {
      throw new Error("Expected exercise fixture.");
    }

    let catalogReads = 0;
    const lifecycleAware = createUlcTrainingPlanService({
      plans: base.plans,
      masterdata: {
        async readOrganizationSnapshot() {
          return {
            athletes: [ACTIVE_ATHLETE],
            trainingGroups: [ACTIVE_GROUP],
          };
        },
      },
      exerciseCatalog: {
        async listItems() {
          catalogReads += 1;
          return [catalogItem("exercise-1", { isActive: false })];
        },
      },
      attendance: {
        async listAttendanceForAthleteDateRange() {
          return [];
        },
      },
      blocks: EMPTY_BLOCK_READER,
    });

    const updated = await lifecycleAware.update("org-1", created.id, 1, {
      items: [
        {
          kind: "exercise",
          itemId: exerciseItem.itemId,
          sourceExerciseId: "exercise-1",
          name: "30 m angepasst",
          repetitions: "4",
        },
      ],
    });
    expect(updated?.currentRevision).toBe(2);
    expect(catalogReads).toBe(0);

    await expect(
      lifecycleAware.update("org-1", created.id, 2, {
        items: [
          {
            kind: "exercise",
            itemId: exerciseItem.itemId,
            sourceExerciseId: "exercise-new",
            name: "Neue Quelle",
          },
        ],
      }),
    ).rejects.toMatchObject({
      referenceType: "exercise",
      referenceId: "exercise-new",
    });
    expect(catalogReads).toBe(1);
  });

  it("copies an existing snapshot without revalidating old provenance, but requires an active target athlete", async () => {
    const base = createService({
      ids: [
        "source-plan",
        "source-item",
        "copy-plan",
        "copy-item",
      ],
    });
    const created = await base.service.create("org-1", {
      subjectId: ACTIVE_ATHLETE.id,
      planDate: "2026-10-12",
      items: [
        {
          kind: "exercise",
          sourceExerciseId: "exercise-1",
          name: "30 m",
        },
      ],
    });

    const lifecycleAware = createUlcTrainingPlanService({
      plans: base.plans,
      masterdata: {
        async readOrganizationSnapshot() {
          return {
            athletes: [ACTIVE_ATHLETE, SECOND_ATHLETE, INACTIVE_ATHLETE],
            trainingGroups: [ACTIVE_GROUP],
          };
        },
      },
      exerciseCatalog: {
        async listItems() {
          return [];
        },
      },
      attendance: {
        async listAttendanceForAthleteDateRange() {
          return [];
        },
      },
      blocks: EMPTY_BLOCK_READER,
    });

    await expect(
      lifecycleAware.copyCurrentTo(
        "org-1",
        created.id,
        created.currentRevision,
        SECOND_ATHLETE.id,
        "2026-10-13",
      ),
    ).resolves.toMatchObject({
      id: "copy-plan",
      subjectId: SECOND_ATHLETE.id,
      revision: {
        items: [{ sourceExerciseId: "exercise-1" }],
      },
    });

    await expect(
      lifecycleAware.copyCurrentTo(
        "org-1",
        created.id,
        created.currentRevision,
        INACTIVE_ATHLETE.id,
        "2026-10-14",
      ),
    ).rejects.toMatchObject({
      referenceType: "subject",
      referenceId: INACTIVE_ATHLETE.id,
    });
  });
});

it("AP13 selects only ordered exercises of one persisted focus and never mutates the source",async () => {
  const base = createService();
  const setDetails = [{amount:"12",unit:"kg",repetitions:"8"},{amount:"15",unit:"kg",repetitions:"6"}];
  const plan = await base.service.create("org-1",{subjectId:ACTIVE_ATHLETE.id,planDate:"2026-12-01",
    focuses:[{name:"A",start:0},{name:"B",start:2}],
    items:["Lift","Jump","Run"].map(name => ({kind:"exercise",name,sourceExerciseId:"exercise-1",sets:"2",setDetails}))});
  const [a,b,c] = plan.revision.items.map(i => i.itemId) as [string,string,string];
  const save = (exerciseIds:string[]) => base.service.saveBlockAsTemplate("org-1",{
    planId:plan.id,blockItemId:exerciseIds[0]!,expectedRevision:1,audienceId:ACTIVE_GROUP.id,exerciseIds});
  for (const invalid of [[a,c],[b,a],[a,a]]) await expect(save(invalid)).rejects.toThrow();
  await save([a,b]);
  expect(base.getCreatedBlockInputs()).toMatchObject([{input:{name:"A",exercises:[
    {prescription:{name:"Lift",setDetails}},{prescription:{name:"Jump",setDetails}}]}}]);
  expect(await base.plans.findCurrent("org-1",plan.id)).toEqual(plan);
  await expect(base.service.create("org-1",{subjectId:SECOND_ATHLETE.id,planDate:"2026-12-02",
    historySources:[{planId:plan.id,revision:1}]})).rejects.toThrow();
});

it("AP13.1 keeps historical focus labels but restricts new ones to active categories",async()=>{
  const categories=["Kraft","Tempo"];
  const {service}=createService({categories});
  const input={subjectId:ACTIVE_ATHLETE.id,planDate:"2026-12-10",focuses:[{name:"Tempo",start:0}]};
  const plan=await service.create("org-1",input);
  categories.pop();
  await expect(service.create("org-1",{...input,planDate:"2026-12-11"})).rejects.toThrow(/category/);
  const updated=await service.update("org-1",plan.id,1,{focuses:[...input.focuses,{name:"Kraft",start:0}]});
  expect(updated?.revision.focuses).toEqual([{name:"Tempo",start:0},{name:"Kraft",start:0}]);
  await expect(service.update("org-1",plan.id,2,{focuses:[...input.focuses,...input.focuses]})).rejects.toThrow(/category/);
});

it("AP13.1 binds transfers to active subjects, day, tenant and current revision",async()=>{
  const athletes=[ACTIVE_ATHLETE,SECOND_ATHLETE];
  const {service}=createService({athletes});
  const src=await service.create("org-1",{subjectId:ACTIVE_ATHLETE.id,planDate:"2026-12-10",
    items:[{kind:"exercise",name:"Lauf"}]});
  const ref={planId:src.id,revision:1,subjectId:src.subjectId,planDate:src.planDate};
  const target={subjectId:SECOND_ATHLETE.id,planDate:"2026-12-10",historySources:[ref],
    items:[{kind:"exercise" as const,name:"Lauf"}]};
  for(const patch of [{subjectId:FOREIGN_ATHLETE.id},{planDate:"2026-12-09"},{planId:"unknown"}])
    await expect(service.create("org-1",{...target,historySources:[{...ref,...patch}]})).rejects.toThrow();
  await expect(service.create("org-2",target)).rejects.toThrow();
  await expect(service.create("org-1",{...target,subjectId:src.subjectId})).rejects.toThrow(/history/);
  const saved=await service.create("org-1",target);
  expect(saved.revision.items[0]?.itemId).not.toBe(src.revision.items[0]?.itemId);
  await expect(service.copyCurrentTo("org-1",src.id,1,target.subjectId,target.planDate)).rejects.toThrow(/occupied/);
  await service.update("org-1",src.id,1,{note:"Neu"});
  await expect(service.update("org-1",saved.id,1,{historySources:[ref]})).rejects.toMatchObject({currentRevision:2});
  athletes.shift();
  await expect(service.copyCurrentTo("org-1",src.id,2,target.subjectId,"2026-12-11")).rejects.toMatchObject({referenceType:"subject"});
  await expect(service.update("org-1",saved.id,1,{historySources:[{...ref,revision:2}]})).rejects.toMatchObject({referenceType:"subject"});
});

it("AP13.1 filters memberships by organization, active groups and effective date",async()=>{
  const second={...ACTIVE_GROUP,id:"second"};
  const memberships=[ACTIVE_GROUP,second,INACTIVE_GROUP].map(g=>({organizationId:"org-1",groupId:g.id,
    athleteId:ACTIVE_ATHLETE.id,startedOn:"2026-01-01",endedOn:g===second?"2026-12-10":null}));
  const {service}=createService({groups:[ACTIVE_GROUP,second,INACTIVE_GROUP],memberships});
  for(const day of ["2026-12-10","2026-12-11"]){
    const people=await service.listSubjects("org-1",day);
    expect(people).toHaveLength(2);
    expect(people.find(p=>p.id===ACTIVE_ATHLETE.id)?.groupIds).toEqual(
      day==="2026-12-10"?[ACTIVE_GROUP.id,second.id]:[ACTIVE_GROUP.id]);
  }
});

it("AP13.1 saves ordered direct exercises across an existing block, with full metadata or clubwide",async()=>{
  const second={...ACTIVE_GROUP,id:"second",name:"Sprint"};
  const base=createService({groups:[ACTIVE_GROUP,second,INACTIVE_GROUP]});
  const setDetails=[{amount:"200",unit:"m",repetitions:"2"},{amount:"1",unit:"km",repetitions:"1"}];
  const exercise=(name:string)=>({kind:"exercise" as const,name,sourceExerciseId:"exercise-1",sets:"2",setDetails});
  const plan=await base.service.create("org-1",{subjectId:ACTIVE_ATHLETE.id,planDate:"2026-12-11",
    focuses:[{name:"Tempo",start:0}],items:[exercise("A"),{kind:"block",name:"Alt",exercises:[]},exercise("B"),exercise("C")]});
  const ids=plan.revision.items.filter(i=>i.kind==="exercise").map(i=>i.itemId);
  const save=(audienceIds:string[],exerciseIds=ids)=>base.service.saveBlockAsTemplate("org-1",{
    planId:plan.id,expectedRevision:1,blockItemId:exerciseIds[0]!,exerciseIds,audienceIds,
    name:"Intervalle",category:"speed",durationMinutes:17,note:"Pause"});
  await expect(save([INACTIVE_GROUP.id])).rejects.toThrow();
  await expect(save(["foreign"])).rejects.toThrow();
  await save([ACTIVE_GROUP.id,second.id]);
  await expect(save([],ids.slice(1))).resolves.toMatchObject({audienceId:null,exerciseCount:2});
  const [all,part]=base.getCreatedBlockInputs();
  expect(all).toMatchObject({input:{name:"Intervalle",category:"speed",durationMinutes:17,note:"Pause",
    audienceIds:[ACTIVE_GROUP.id,second.id],exercises:["A","B","C"].map(name=>({prescription:{name,setDetails}}))}});
  expect(part).toMatchObject({input:{audienceIds:[]}});
  expect(await base.plans.findCurrent("org-1",plan.id)).toEqual(plan);
});
