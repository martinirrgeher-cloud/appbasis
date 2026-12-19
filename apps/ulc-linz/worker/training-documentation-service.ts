import {
  TrainingDocumentationTargetOccupiedError,
  type TrainingDocumentationItemInput,
  type TrainingDocumentationService,
  type TrainingDocumentationSnapshot,
  type UpdateTrainingDocumentationInput,
} from "@appbasis/training-documentation";
import type { TrainingPlanSnapshot } from "@appbasis/training-plans";

import type {
  UlcTrainingPlanService,
  UlcTrainingPlanSubject,
} from "./training-plans-service";

export class UlcTrainingDocumentationPlanNotFoundError extends Error {
  readonly code = "ULC_TRAINING_DOCUMENTATION_PLAN_NOT_FOUND";

  constructor() {
    super("No training plan exists for this athlete and date.");
    this.name = "UlcTrainingDocumentationPlanNotFoundError";
  }
}

export class UlcTrainingDocumentationSubjectNotFoundError extends Error {
  readonly code = "ULC_TRAINING_DOCUMENTATION_SUBJECT_NOT_FOUND";

  constructor() {
    super("The training documentation subject is unavailable.");
    this.name = "UlcTrainingDocumentationSubjectNotFoundError";
  }
}

/** T52 fail-closed fence until documentation supports every individual set. */
export class UlcTrainingDocumentationDetailedSetsUnsupportedError extends Error {
  readonly code = "ULC_TRAINING_DOCUMENTATION_DETAILED_SETS_UNSUPPORTED";
  constructor() {
    super("A training plan with individual sets cannot be documented until per-set documentation is supported.");
    this.name = "UlcTrainingDocumentationDetailedSetsUnsupportedError";
  }
}

export interface UlcTrainingDocumentationDay {
  readonly subject: UlcTrainingPlanSubject;
  readonly plan: TrainingPlanSnapshot | null;
  readonly sourceFocuses?: TrainingPlanSnapshot["revision"]["focuses"];
  readonly documentation: TrainingDocumentationSnapshot | null;
  readonly attendanceStatus: "present" | "excused" | "absent" | "open";
}

export function createUlcTrainingDocumentationService({
  documentation,
  plans,
}: {
  documentation: TrainingDocumentationService;
  plans: UlcTrainingPlanService;
}) {
  async function subject(
    organizationId: string,
    subjectId: string,
  ): Promise<UlcTrainingPlanSubject> {
    const subjects = await plans.listSubjects(organizationId);
    const found = subjects.find((entry) => entry.id === subjectId);
    if (found === undefined) {
      throw new UlcTrainingDocumentationSubjectNotFoundError();
    }
    return found;
  }

  async function attendance(
    organizationId: string,
    subjectId: string,
    sessionDate: string,
  ): Promise<"present" | "excused" | "absent" | "open"> {
    const summaries = await plans.listAttendanceForSubjectDateRange(
      organizationId,
      subjectId,
      sessionDate,
      sessionDate,
    );
    const statuses = summaries
      .filter((entry) => entry.sessionDate === sessionDate)
      .map((entry) => entry.status);
    for (const status of ["present", "excused", "absent", "open"] as const) {
      if (statuses.includes(status)) return status;
    }
    return "open";
  }

  return Object.freeze({
    listSubjects(organizationId: string) {
      return plans.listSubjects(organizationId);
    },

    async readDay(
      organizationId: string,
      subjectId: string,
      sessionDate: string,
    ): Promise<UlcTrainingDocumentationDay> {
      const [selectedSubject, plan, existing, attendanceStatus] =
        await Promise.all([
          subject(organizationId, subjectId),
          plans.findCurrentBySubjectDate(
            organizationId,
            subjectId,
            sessionDate,
          ),
          documentation.findCurrentBySubjectDate(
            organizationId,
            subjectId,
            sessionDate,
          ),
          attendance(organizationId, subjectId, sessionDate),
        ]);
      const source = plan && existing?.sourcePlanId === plan.id && existing.sourcePlanRevision !== null
        ? existing.sourcePlanRevision === plan.currentRevision
          ? plan.revision : await plans.findRevision(organizationId, plan.id, existing.sourcePlanRevision)
        : undefined;
      return Object.freeze({
        ...(source?.focuses && { sourceFocuses: source.focuses }),
        subject: selectedSubject,
        plan: plan ?? null,
        documentation: existing ?? null,
        attendanceStatus,
      });
    },

    async start(
      organizationId: string,
      subjectId: string,
      sessionDate: string,
      authenticatedIdentityId?: string,
      individualSets = false,
    ): Promise<TrainingDocumentationSnapshot> {
      const [selectedSubject, plan, attendanceStatus] = await Promise.all([
        subject(organizationId, subjectId),
        plans.findCurrentBySubjectDate(
          organizationId,
          subjectId,
          sessionDate,
        ),
        attendance(organizationId, subjectId, sessionDate),
      ]);
      if (!individualSets && plan && hasDetailedSets(plan)) {
        // Preserve an already created document; do not silently create a
        // new one by flattening heterogeneous planned repetitions and loads.
        const existing = await documentation.findCurrentBySubjectDate(
          organizationId, subjectId, sessionDate,
        );
        if (existing !== undefined) return existing;
        throw new UlcTrainingDocumentationDetailedSetsUnsupportedError();
      }
      try {
        return await documentation.create(organizationId, {
          subjectId,
          sessionDate,
          sourcePlanId: plan?.id ?? null,
          sourcePlanRevision: plan?.currentRevision ?? null,
          note: plan?.revision.note ?? null,
          items: plan ? documentationItemsFromPlan(plan) : [],
          attendance: [
            {
              participantId: subjectId,
              displayName: selectedSubject.displayName,
              status: attendanceStatus,
            },
          ],
        }, authenticatedIdentityId);
      } catch (error) {
        if (error instanceof TrainingDocumentationTargetOccupiedError) {
          const existing = await documentation.findCurrentBySubjectDate(
            organizationId,
            subjectId,
            sessionDate,
          );
          if (existing !== undefined) return existing;
        }
        throw error;
      }
    },

    async update(
      organizationId: string,
      documentationId: string,
      expectedRevision: number,
      input: UpdateTrainingDocumentationInput,
      authenticatedIdentityId?: string,
    ) {
      return documentation.update(
        organizationId,
        documentationId,
        expectedRevision,
        input,
        authenticatedIdentityId,
      );
    },

    async refreshAttendance(
      organizationId: string,
      documentationId: string,
      expectedRevision: number,
      authenticatedIdentityId?: string,
    ) {
      const current = await documentation.findCurrent(
        organizationId,
        documentationId,
      );
      if (current === undefined) return undefined;
      const selectedSubject = await subject(
        organizationId,
        current.subjectId,
      );
      const status = await attendance(
        organizationId,
        current.subjectId,
        current.sessionDate,
      );
      return documentation.update(
        organizationId,
        documentationId,
        expectedRevision,
        {
          attendance: [
            {
              participantId: current.subjectId,
              displayName: selectedSubject.displayName,
              status,
            },
          ],
        },
        authenticatedIdentityId,
      );
    },

    complete(
      organizationId: string,
      documentationId: string,
      expectedRevision: number,
      authenticatedIdentityId?: string,
    ) {
      return documentation.complete(
        organizationId,
        documentationId,
        expectedRevision,
        authenticatedIdentityId,
      );
    },

    reopen(
      organizationId: string,
      documentationId: string,
      expectedRevision: number,
      authenticatedIdentityId?: string,
    ) {
      return documentation.reopen(
        organizationId,
        documentationId,
        expectedRevision,
        authenticatedIdentityId,
      );
    },
  });
}

function hasDetailedSets(plan: TrainingPlanSnapshot): boolean {
  return plan.revision.items.some((item) =>
    item.kind === "exercise"
      ? Boolean(item.setDetails?.length)
      : item.exercises.some((exercise) => Boolean(exercise.setDetails?.length)),
  );
}

function documentationItemsFromPlan(
  plan: TrainingPlanSnapshot,
): readonly TrainingDocumentationItemInput[] {
  return Object.freeze(
    plan.revision.items.map((item) => {
      if (item.kind === "exercise") {
        return Object.freeze({
          kind: "exercise" as const,
          sourceItemId: item.itemId,
          sourceExerciseId: item.sourceExerciseId,
          name: item.name,
          ...(item.setDetails && { plannedSetDetails: item.setDetails, actualSetDetails: item.setDetails }),
          plannedSets: item.sets,
          plannedRepetitions: item.repetitions,
          plannedAmount: item.amount,
          plannedUnit: item.unit,
          plannedComment: item.comment,
          performed: true,
          actualSets: item.sets,
          actualRepetitions: item.repetitions,
          actualAmount: item.amount,
          actualUnit: item.unit,
          actualComment: item.comment,
        });
      }
      return Object.freeze({
        kind: "block" as const,
        sourceItemId: item.itemId,
        sourceBlockId: item.sourceBlockId,
        sourceBlockRevision: item.sourceBlockRevision,
        name: item.name,
        plannedDurationMinutes: item.durationMinutes,
        plannedNote: item.note,
        performed: true,
        actualDurationMinutes: item.durationMinutes,
        actualNote: item.note,
        exercises: Object.freeze(
          item.exercises.map((exercise) =>
            Object.freeze({
              sourceItemId: exercise.itemId,
              sourceExerciseId: exercise.sourceExerciseId,
              name: exercise.name,
              ...(exercise.setDetails && { plannedSetDetails: exercise.setDetails, actualSetDetails: exercise.setDetails }),
              plannedSets: exercise.sets,
              plannedRepetitions: exercise.repetitions,
              plannedAmount: exercise.amount,
              plannedUnit: exercise.unit,
              plannedComment: exercise.comment,
              performed: true,
              actualSets: exercise.sets,
              actualRepetitions: exercise.repetitions,
              actualAmount: exercise.amount,
              actualUnit: exercise.unit,
              actualComment: exercise.comment,
            }),
          ),
        ),
      });
    }),
  );
}
