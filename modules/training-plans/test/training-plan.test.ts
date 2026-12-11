import { describe, expect, it } from "vitest";

import {
  TrainingPlanValidationError,
  normalizeTrainingPlanDraft,
} from "../src/training-plan";

describe("training-plans domain", () => {
  it("normalizes independently planned repetitions and weights without changing old formats", () => {
    const draft = normalizeTrainingPlanDraft({
      subjectId: "athlete-1", planDate: "2026-10-12",
      items: [
        {kind: "exercise", name: "Kniebeugen", sets: "3",
          setDetails: [
            {repetitions: " 10 ", amount: " 110 ", unit: " kg "},
            {repetitions: "10", amount: "120", unit: "kg"},
            {repetitions: "10", amount: "130", unit: "kg"},
          ]},
        {kind: "exercise", name: "Alte Übung", sets: "3",
          repetitions: "10", amount: "120", unit: "kg"},
      ],
    });
    const [detailed, legacy] = draft.items;
    expect(detailed?.kind).toBe("exercise");
    if (detailed?.kind !== "exercise") throw new Error("Missing detailed plan");
    expect(detailed.setDetails).toEqual([
      {repetitions: "10", amount: "110", unit: "kg"},
      {repetitions: "10", amount: "120", unit: "kg"},
      {repetitions: "10", amount: "130", unit: "kg"},
    ]);
    expect(detailed.repetitions).toBeNull();
    expect(detailed.amount).toBeNull();
    expect(Object.isFrozen(detailed.setDetails)).toBe(true);
    expect(legacy?.kind === "exercise" && "setDetails" in legacy).toBe(false);
  });

  it("rejects malformed, oversized or mixed detailed/legacy prescriptions", () => {
    const exercise = (details: unknown, fields: Record<string, unknown> = {}) =>
      normalizeTrainingPlanDraft({
        subjectId: "athlete-1", planDate: "2026-10-12",
        items: [{kind: "exercise", name: "Kniebeugen", sets: "1",
          setDetails: details as readonly {repetitions?: string|null;amount?: string|null;unit?: string|null}[],
          ...fields}],
      });
    expect(() => exercise([{repetitions:"10",amount:"110",unit:"kg"}],
      {repetitions:"10"})).toThrow(TrainingPlanValidationError);
    expect(() => exercise([{repetitions:"10",amount:"110",unit:"kg"}],
      {sets:"2"})).toThrow(TrainingPlanValidationError);
    expect(() => exercise([])).toThrow(TrainingPlanValidationError);
    expect(() => exercise(Array.from({length:31},()=>({repetitions:"10"})),
      {sets:"31"})).toThrow(TrainingPlanValidationError);
    expect(() => exercise([{repetitions:"10",amount:null,unit:"kg"}])).toThrow(TrainingPlanValidationError);
    expect(() => exercise([{repetitions:"10",amount:"110",unit:"kg",extra:"bad"}]))
      .toThrow(TrainingPlanValidationError);
    expect(() => exercise(["not an object"])).toThrow(TrainingPlanValidationError);
  });

  it("normalizes one athlete/day plan with blocks and standalone exercises", () => {
    expect(
      normalizeTrainingPlanDraft({
        subjectId: "athlete-1",
        planDate: "2026-10-12",
        note: " Schwerpunkt Sprint ",
        items: [
          {
            kind: "block",
            sourceBlockId: "block-1",
            sourceBlockRevision: 4,
            name: " Beschleunigung ",
            durationMinutes: 35,
            note: " technisch sauber ",
            exercises: [
              {
                sourceExerciseId: "exercise-1",
                name: " 30 m Sprint ",
                sets: " 4 ",
                repetitions: " 3 ",
                amount: " 30 ",
                unit: " m ",
                comment: " lange Pause ",
              },
            ],
          },
          {
            kind: "exercise",
            name: " Auslaufen ",
            amount: " 10 ",
            unit: " min ",
          },
        ],
      }),
    ).toEqual({
      subjectId: "athlete-1",
      planDate: "2026-10-12",
      note: "Schwerpunkt Sprint",
      items: [
        {
          kind: "block",
          sourceBlockId: "block-1",
          sourceBlockRevision: 4,
          name: "Beschleunigung",
          durationMinutes: 35,
          note: "technisch sauber",
          sortOrder: 0,
          exercises: [
            {
              kind: "exercise",
              sourceExerciseId: "exercise-1",
              name: "30 m Sprint",
              sets: "4",
              repetitions: "3",
              amount: "30",
              unit: "m",
              comment: "lange Pause",
              sortOrder: 0,
            },
          ],
        },
        {
          kind: "exercise",
          sourceExerciseId: null,
          name: "Auslaufen",
          sets: null,
          repetitions: null,
          amount: "10",
          unit: "min",
          comment: null,
          sortOrder: 1,
        },
      ],
    });
  });

  it("keeps copied block provenance together and owns snapshot values", () => {
    const draft = normalizeTrainingPlanDraft({
      subjectId: "athlete-1",
      planDate: "2026-10-12",
      items: [
        {
          kind: "block",
          sourceBlockId: "block-1",
          sourceBlockRevision: 7,
          name: "Snapshot name",
          exercises: [
            {
              sourceExerciseId: "exercise-1",
              name: "Snapshot exercise",
              repetitions: "5",
            },
          ],
        },
      ],
    });

    expect(draft.items[0]).toMatchObject({
      sourceBlockId: "block-1",
      sourceBlockRevision: 7,
      name: "Snapshot name",
    });
    expect(
      draft.items[0]?.kind === "block"
        ? draft.items[0].exercises[0]
        : null,
    ).toMatchObject({
      sourceExerciseId: "exercise-1",
      name: "Snapshot exercise",
      repetitions: "5",
    });
  });

  it("allows catalog-backed and manual exercises", () => {
    const draft = normalizeTrainingPlanDraft({
      subjectId: "athlete-1",
      planDate: "2026-10-12",
      items: [
        {
          kind: "exercise",
          sourceExerciseId: "exercise-1",
          name: "Katalogübung",
        },
        {
          kind: "exercise",
          name: "Manuelle Übung",
        },
      ],
    });

    expect(draft.items.map((item) =>
      item.kind === "exercise" ? item.sourceExerciseId : null,
    )).toEqual(["exercise-1", null]);
  });

  it("requires block id and revision provenance together", () => {
    expect(() =>
      normalizeTrainingPlanDraft({
        subjectId: "athlete-1",
        planDate: "2026-10-12",
        items: [
          {
            kind: "block",
            sourceBlockId: "block-1",
            name: "Block",
          },
        ],
      }),
    ).toThrow(/id and revision must be provided together/);

    expect(() =>
      normalizeTrainingPlanDraft({
        subjectId: "athlete-1",
        planDate: "2026-10-12",
        items: [
          {
            kind: "block",
            sourceBlockRevision: 2,
            name: "Block",
          },
        ],
      }),
    ).toThrow(/id and revision must be provided together/);
  });

  it("rejects invalid dates and oversized plan contents", () => {
    expect(() =>
      normalizeTrainingPlanDraft({
        subjectId: "athlete-1",
        planDate: "2026-02-30",
      }),
    ).toThrow(TrainingPlanValidationError);

    expect(() =>
      normalizeTrainingPlanDraft({
        subjectId: "athlete-1",
        planDate: "0000-01-01",
      }),
    ).toThrow(TrainingPlanValidationError);

    expect(
      normalizeTrainingPlanDraft({
        subjectId: "athlete-1",
        planDate: "0001-01-01",
      }).planDate,
    ).toBe("0001-01-01");

    expect(() =>
      normalizeTrainingPlanDraft({
        subjectId: "athlete-1",
        planDate: "2026-10-12",
        items: Array.from({ length: 201 }, (_, index) => ({
          kind: "exercise" as const,
          name: `Exercise ${index}`,
        })),
      }),
    ).toThrow(/at most 200/);

    expect(() =>
      normalizeTrainingPlanDraft({
        subjectId: "athlete-1",
        planDate: "2026-10-12",
        items: [
          ...Array.from({ length: 2 }, (_, blockIndex) => ({
            kind: "block" as const,
            name: `Block ${blockIndex}`,
            exercises: Array.from({ length: 200 }, (_, exerciseIndex) => ({
              name: `B${blockIndex}-E${exerciseIndex}`,
            })),
          })),
          ...Array.from({ length: 101 }, (_, index) => ({
            kind: "exercise" as const,
            name: `Top ${index}`,
          })),
        ],
      }),
    ).toThrow(/at most 500/);
  });

  it("rejects PostgreSQL-incompatible text", () => {
    for (const invalid of ["A\0B", "\ud800", "\udc00"]) {
      expect(() =>
        normalizeTrainingPlanDraft({
          subjectId: "athlete-1",
          planDate: "2026-10-12",
          items: [{ kind: "exercise", name: invalid }],
        }),
      ).toThrow(TrainingPlanValidationError);
    }
  });
});
