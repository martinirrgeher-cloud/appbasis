import { describe, expect, it } from "vitest";

import {
  TrainingDocumentationValidationError,
  normalizeTrainingDocumentationDraft,
} from "../src";

describe("training documentation domain", () => {
  it("represents spontaneous documentation with null provenance, never invented plan IDs", () => {
    const manual = normalizeTrainingDocumentationDraft({
      subjectId: "athlete-1", sessionDate: "2026-12-03",
      note: "Spontan", items: [{ kind: "exercise", name: "Sprint", actualRepetitions: "4" }],
    });
    expect(manual).toMatchObject({
      sourcePlanId: null, sourcePlanRevision: null, note: "Spontan",
      items: [{ kind: "exercise", actualRepetitions: "4" }],
    });
    for (const invalid of [
      { sourcePlanId: "plan-1", sourcePlanRevision: null },
      { sourcePlanId: null, sourcePlanRevision: 1 },
    ]) {
      expect(() => normalizeTrainingDocumentationDraft({
        subjectId: "athlete-1", sessionDate: "2026-12-03", ...invalid,
      })).toThrow(TrainingDocumentationValidationError);
    }
  });
  it("normalizes a plan snapshot, actual values and attendance", () => {
    expect(
      normalizeTrainingDocumentationDraft({
        subjectId: "group-1",
        sessionDate: "2026-10-26",
        sourcePlanId: "plan-1",
        sourcePlanRevision: 4,
        note: "  Gute Einheit  ",
        items: [
          {
            kind: "block",
            sourceItemId: "item-block-1",
            sourceBlockId: "block-1",
            sourceBlockRevision: 3,
            name: "Sprint",
            plannedDurationMinutes: 20,
            performed: true,
            actualDurationMinutes: 18,
            exercises: [
              {
                sourceItemId: "item-exercise-1",
                sourceExerciseId: "exercise-1",
                name: "30 m Sprint",
                plannedRepetitions: "6",
                performed: true,
                actualRepetitions: "5",
              },
            ],
          },
        ],
        attendance: [
          {
            participantId: "athlete-1",
            displayName: "Anna Beispiel",
            status: "present",
          },
        ],
      }),
    ).toMatchObject({
      subjectId: "group-1",
      sessionDate: "2026-10-26",
      sourcePlanId: "plan-1",
      sourcePlanRevision: 4,
      note: "Gute Einheit",
      items: [
        {
          kind: "block",
          sortOrder: 0,
          actualDurationMinutes: 18,
          exercises: [
            {
              kind: "exercise",
              sortOrder: 0,
              actualRepetitions: "5",
            },
          ],
        },
      ],
      attendance: [
        {
          participantId: "athlete-1",
          status: "present",
        },
      ],
    });
  });

  it("defaults planned items to performed and rejects duplicate attendance", () => {
    const draft = normalizeTrainingDocumentationDraft({
      subjectId: "group-1",
      sessionDate: "2026-10-26",
      sourcePlanId: "plan-1",
      sourcePlanRevision: 1,
      items: [{ kind: "exercise", name: "Lauf" }],
    });
    expect(draft.items[0]).toMatchObject({ performed: true });

    expect(() =>
      normalizeTrainingDocumentationDraft({
        subjectId: "group-1",
        sessionDate: "2026-10-26",
        sourcePlanId: "plan-1",
        sourcePlanRevision: 1,
        attendance: [
          {
            participantId: "athlete-1",
            displayName: "A",
            status: "present",
          },
          {
            participantId: "athlete-1",
            displayName: "A",
            status: "absent",
          },
        ],
      }),
    ).toThrow(TrainingDocumentationValidationError);
  });
});
