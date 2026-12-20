import type {
  Athlete,
  AthleteMasterdataSnapshot,
} from "@appbasis/athletes";
import type {
  ExerciseCatalogItem,
  ExerciseCatalogRepository,
} from "@appbasis/exercise-catalog";
import type {
  CreateTrainingBlockDraftInput,
  TrainingBlockSnapshot,
} from "@appbasis/training-blocks";
import {
  normalizeTrainingPlanDraft,
  TrainingPlanConflictError,
  TrainingPlanValidationError,
  type CreateTrainingPlanDraftInput,
  type TrainingPlanBlockDraft,
  type TrainingPlanBlockInput,
  type TrainingPlanDraft,
  type TrainingPlanExerciseRevision,
  type TrainingPlanItemDraft,
  type TrainingPlanRevision,
  type TrainingPlanService,
  type TrainingPlanSnapshot,
  type UpdateTrainingPlanDraftInput,
  type UpdateTrainingPlanItemInput,
} from "@appbasis/training-plans";
import type { UlcTrainingAttendanceSummary } from "./training-session-postgres";
import type { UlcTrainingPlanVerifiedUsageBooking } from "./training-plan-verified-usage-booking";

export interface UlcTrainingPlanSubject {
  readonly id: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly displayName: string;
  readonly groupIds?: readonly string[];
}

interface RegistrationSummary {
  readonly subjectId: string;
  readonly groupId: string;
  readonly groupName: string;
  readonly date: string;
  readonly intention: string;
}

export interface UlcTrainingPlanOverviewCell {
  readonly intention?: string;
  readonly focusNames?: readonly string[];
  readonly planDate: string;
  readonly planId: string | null;
  readonly durationMinutes: number;
  readonly exerciseCount: number;
  readonly attendanceStatuses: readonly UlcTrainingAttendanceSummary["status"][];
}

export interface UlcTrainingPlanOverviewSummary {
  readonly subjectId: string;
  readonly planDate: string;
  readonly planId: string;
  readonly durationMinutes: number;
  readonly exerciseCount: number;
  readonly focusNames?: readonly string[];
}

export interface UlcTrainingPlanOverviewReader {
  listSummaries(
    organizationId: string,
    subjectIds: readonly string[],
    fromDate: string,
    toDate: string,
  ): PromiseLike<readonly UlcTrainingPlanOverviewSummary[]>;
  listIntentions?(organizationId: string, groupIds: readonly string[], from: string, to: string,
    subjectId?: string): Promise<readonly RegistrationSummary[]>;
  listAttendanceSummaries(
    organizationId: string,
    groupId: string,
    subjectIds: readonly string[],
    fromDate: string,
    toDate: string,
  ): PromiseLike<
    readonly Readonly<{
      subjectId: string;
      sessionDate: string;
      status: UlcTrainingAttendanceSummary["status"];
    }>[]
  >;
}

export interface UlcTrainingPlanOverviewRow {
  readonly subject: UlcTrainingPlanSubject;
  readonly cells: readonly UlcTrainingPlanOverviewCell[];
}

export interface UlcTrainingPlanGroupWeekOverview {
  readonly group: Readonly<{
    id: string;
    name: string;
    shortName: string | null;
  }>;
  readonly weekStart: string;
  readonly weekEnd: string;
  readonly dates: readonly string[];
  readonly rows: readonly UlcTrainingPlanOverviewRow[];
}

export interface UlcTrainingPlanMasterdataReader {
  readOrganizationSnapshot(
    organizationId: string,
  ): PromiseLike<
    Pick<AthleteMasterdataSnapshot, "athletes" | "trainingGroups"> &
      Partial<Pick<AthleteMasterdataSnapshot, "athleteGroupMemberships">>
  >;
}

export interface UlcTrainingPlanExerciseReader {
  listItems: Pick<ExerciseCatalogRepository, "listItems">["listItems"];
}

export interface UlcTrainingPlanAttendanceReader {
  listAttendanceForAthleteDateRange(
    organizationId: string,
    athleteId: string,
    fromDate: string,
    toDate: string,
  ): PromiseLike<readonly UlcTrainingAttendanceSummary[]>;
}

export interface UlcTrainingPlanBlockReader {
  list(
    organizationId: string,
  ): PromiseLike<readonly TrainingBlockSnapshot[]>;
  findCurrent(
    organizationId: string,
    blockId: string,
  ): PromiseLike<TrainingBlockSnapshot | undefined>;
  listAudiences(
    organizationId: string,
  ): PromiseLike<
    readonly Readonly<{
      id: string;
      name: string;
      shortName: string | null;
    }>[]
  >;
  create(
    organizationId: string,
    input: CreateTrainingBlockDraftInput,
  ): PromiseLike<TrainingBlockSnapshot>;
  recordUsageOnce(
    organizationId: string,
    blockId: string,
    eventId: string,
    input: Readonly<{
      occurredAt: string;
      sourceKind: string;
      sourceRef?: string | null;
      note?: string | null;
    }>,
  ): PromiseLike<unknown>;
}

export interface UlcTrainingPlanBlockTemplateSummary {
  readonly id: string;
  readonly currentRevision: number;
  readonly name: string;
  readonly audienceName: string;
  readonly durationMinutes: number | null;
  readonly exerciseCount: number;
}

export interface UlcTrainingPlanBlockTemplate {
  readonly id: string;
  readonly currentRevision: number;
  readonly item: TrainingPlanBlockInput;
}

export interface UlcTrainingPlanBlockTemplateAudience {
  readonly id: string;
  readonly name: string;
  readonly shortName: string | null;
}

export interface HistorySources {
  readonly historySources?: readonly { planId: string; revision: number; subjectId?:string; planDate?:string }[];
}

export interface SaveTrainingPlanBlockTemplateInput {
  readonly planId: string;
  readonly blockItemId: string;
  readonly exerciseIds?: readonly string[];
  readonly expectedRevision: number;
  readonly audienceId?: string;
  readonly audienceIds?: readonly string[];
  readonly category?: string | null;
  readonly durationMinutes?: number | null;
  readonly note?: string | null;
  readonly name?: string;
}

export interface UlcTrainingPlanSavedBlockTemplate {
  readonly id: string;
  readonly currentRevision: number;
  readonly name: string;
  readonly audienceId: string | null;
  readonly note?: string | null;
  readonly audienceName: string;
  readonly durationMinutes: number | null;
  readonly exerciseCount: number;
}

export type UlcTrainingPlanTemplateSaveErrorReason =
  | "plan-block-not-found"
  | "manual-exercise"
  | "exercise-unavailable"
  | "audience-unavailable"
  | "parameter-unavailable"
  | "parameter-ambiguous"
  | "required-parameter-missing";

export class UlcTrainingPlanTemplateSaveError extends Error {
  readonly code = "ULC_TRAINING_PLAN_TEMPLATE_SAVE_INVALID";
  readonly reason: UlcTrainingPlanTemplateSaveErrorReason;
  readonly referenceId: string | null;

  constructor(
    reason: UlcTrainingPlanTemplateSaveErrorReason,
    referenceId: string | null = null,
  ) {
    super("Training plan block cannot be saved as a reusable template.");
    this.name = "UlcTrainingPlanTemplateSaveError";
    this.reason = reason;
    this.referenceId = referenceId;
  }
}

export class UlcTrainingPlanReferenceError extends Error {
  readonly code = "ULC_TRAINING_PLAN_REFERENCE_INVALID";
  readonly referenceType: "subject" | "exercise" | "block";
  readonly referenceId: string | null;

  constructor(
    referenceType: "subject" | "exercise" | "block",
    referenceId: string | null,
  ) {
    super(
      referenceType === "subject"
        ? "Training plan requires one active ULC athlete."
        : referenceType === "exercise"
          ? "Training plan references an unavailable exercise."
          : "Training plan references an unavailable block template.",
    );
    this.name = "UlcTrainingPlanReferenceError";
    this.referenceType = referenceType;
    this.referenceId = referenceId;
  }
}

/**
 * A plan was committed but one or more protected owner-bookings were not.
 * Callers must not show this response as a fully successful save.
 */
export class UlcTrainingPlanUsageIncompleteError extends Error {
  readonly code = "ULC_TRAINING_PLAN_USAGE_INCOMPLETE";

  constructor(
    readonly planId: string,
    readonly currentRevision: number,
    readonly failedBookings: number,
  ) {
    super("The training plan was saved but verified block usage is incomplete.");
    this.name = "UlcTrainingPlanUsageIncompleteError";
  }
}

export class UlcTrainingPlanUsageReconciliationUnavailableError extends Error {
  readonly code = "ULC_TRAINING_PLAN_USAGE_RECONCILIATION_UNAVAILABLE";

  constructor() {
    super("Verified block usage reconciliation is not enabled.");
    this.name = "UlcTrainingPlanUsageReconciliationUnavailableError";
  }
}

export interface UlcTrainingPlanService {
  /** Read the planning menu's subjects, groups and templates from one snapshot. */
  listModuleDependencies(
    organizationId: string,
  ): Promise<Readonly<{
    subjects: readonly UlcTrainingPlanSubject[];
    overviewGroups: readonly Readonly<{
      id: string;
      name: string;
      shortName: string | null;
    }>[];
    blockTemplates: readonly UlcTrainingPlanBlockTemplateSummary[];
  }>>;
  listSubjects(
    organizationId: string, date?: string,
  ): Promise<readonly UlcTrainingPlanSubject[]>;
  listOverviewGroups(
    organizationId: string,
  ): Promise<
    readonly Readonly<{
      id: string;
      name: string;
      shortName: string | null;
    }>[]
  >;
  listSubjectIntentions?(organization: string, groups: readonly string[], subject: string, start: string, end: string):
    Promise<readonly RegistrationSummary[]>;
  groupWeekOverview(
    organizationId: string,
    groupId: string,
    weekStart: string,
    includeRegistration?: boolean,
  ): Promise<UlcTrainingPlanGroupWeekOverview>;
  listForSubjectDateRange(
    organizationId: string,
    subjectId: string,
    fromDate: string,
    toDate: string,
  ): Promise<readonly TrainingPlanSnapshot[]>;
  listAttendanceForSubjectDateRange(
    organizationId: string,
    subjectId: string,
    fromDate: string,
    toDate: string,
  ): Promise<readonly UlcTrainingAttendanceSummary[]>;
  listBlockTemplates(
    organizationId: string,
  ): Promise<readonly UlcTrainingPlanBlockTemplateSummary[]>;
  findBlockTemplate(
    organizationId: string,
    blockId: string,
    revision: number,
  ): Promise<UlcTrainingPlanBlockTemplate | undefined>;
  listBlockTemplateAudiences(
    organizationId: string,
  ): Promise<readonly UlcTrainingPlanBlockTemplateAudience[]>;
  saveBlockAsTemplate(
    organizationId: string,
    input: SaveTrainingPlanBlockTemplateInput,
  ): Promise<UlcTrainingPlanSavedBlockTemplate | undefined>;
  findCurrent(
    organizationId: string,
    planId: string,
  ): Promise<TrainingPlanSnapshot | undefined>;
  findCurrentBySubjectDate(
    organizationId: string,
    subjectId: string,
    planDate: string,
  ): Promise<TrainingPlanSnapshot | undefined>;
  create(
    organizationId: string,
    input: CreateTrainingPlanDraftInput & HistorySources,
  ): Promise<TrainingPlanSnapshot>;
  update(
    organizationId: string,
    planId: string,
    expectedRevision: number,
    input: UpdateTrainingPlanDraftInput & HistorySources,
  ): Promise<TrainingPlanSnapshot | undefined>;
  copyCurrentTo(
    organizationId: string,
    sourcePlanId: string,
    expectedSourceRevision: number,
    targetSubjectId: string,
    targetDate: string,
  ): Promise<TrainingPlanSnapshot | undefined>;
  finalizeVerifiedBlockUsage(
    organizationId: string,
    planId: string,
    expectedRevision: number,
  ): Promise<TrainingPlanSnapshot | undefined>;
  listRevisions(
    organizationId: string,
    planId: string,
  ): Promise<readonly TrainingPlanRevision[]>;
  findRevision(
    organizationId: string,
    planId: string,
    revision: number,
  ): Promise<TrainingPlanRevision | undefined>;
}

export function createUlcTrainingPlanService({
  plans,
  masterdata,
  exerciseCatalog,
  attendance,
  blocks,
  overview,
  focusCategories,
  verifiedUsageBooking,
}: {
  plans: TrainingPlanService;
  masterdata: UlcTrainingPlanMasterdataReader;
  exerciseCatalog: UlcTrainingPlanExerciseReader;
  attendance: UlcTrainingPlanAttendanceReader;
  blocks: UlcTrainingPlanBlockReader;
  overview?: UlcTrainingPlanOverviewReader;
  focusCategories?: (organizationId:string)=>Promise<readonly string[]>;
  /** Deliberately absent from the current runtime until schema v6 and lifecycle gates pass. */
  verifiedUsageBooking?: UlcTrainingPlanVerifiedUsageBooking;
}): UlcTrainingPlanService {
  type OrganizationSnapshot = Awaited<ReturnType<
    UlcTrainingPlanMasterdataReader["readOrganizationSnapshot"]
  >>;

  function activeSubjects(
    snapshot: OrganizationSnapshot,
    organizationId: string,
  ): readonly UlcTrainingPlanSubject[] {
    return Object.freeze(
      snapshot.athletes
        .filter((athlete) =>
          athlete.organizationId === organizationId && athlete.isActive === true)
        .sort(compareAthletes)
        .map(subjectFromAthlete),
    );
  }

  function activeOverviewGroups(
    snapshot: OrganizationSnapshot,
    organizationId: string,
  ): readonly Readonly<{ id: string; name: string; shortName: string | null }>[] {
    return Object.freeze(
      snapshot.trainingGroups
        .filter((group) =>
          group.organizationId === organizationId && group.isActive === true)
        .map((group) => Object.freeze({
          id: group.id, name: group.name, shortName: group.shortName,
        }))
        .sort((left, right) =>
          left.name.localeCompare(right.name, "de", { sensitivity: "base" }) ||
          left.id.localeCompare(right.id)),
    );
  }

  async function listSubjects(organizationId: string, date?: string): Promise<readonly UlcTrainingPlanSubject[]> {
    const snapshot = await masterdata.readOrganizationSnapshot(organizationId);
    const subjects = activeSubjects(snapshot, organizationId);
    if (!date) return subjects;
    const groups = new Set(activeOverviewGroups(snapshot, organizationId).map(group => group.id));
    const byAthlete = new Map<string, Set<string>>();
    for (const m of snapshot.athleteGroupMemberships ?? []) {
      if (m.organizationId !== organizationId || !groups.has(m.groupId) ||
          m.startedOn > date || (m.endedOn !== null && m.endedOn < date)) continue;
      const ids = byAthlete.get(m.athleteId) ?? new Set<string>();
      ids.add(m.groupId);
      byAthlete.set(m.athleteId, ids);
    }
    return subjects.map(subject => ({...subject, groupIds:[...(byAthlete.get(subject.id) ?? [])]}));
  }

  async function listOverviewGroups(
    organizationId: string,
  ): Promise<readonly Readonly<{
    id: string;
    name: string;
    shortName: string | null;
  }>[]> {
    return activeOverviewGroups(
      await masterdata.readOrganizationSnapshot(organizationId), organizationId);
  }

  async function groupWeekOverview(
    organizationId: string,
    groupId: string,
    weekStart: string,
    includeRegistration = false,
  ): Promise<UlcTrainingPlanGroupWeekOverview> {
    const start = requiredOverviewMonday(weekStart);
    const weekEnd = addOverviewDays(start, 6);
    const dates = Object.freeze(
      Array.from({ length: 7 }, (_, index) => addOverviewDays(start, index)),
    );
    const snapshot = await masterdata.readOrganizationSnapshot(organizationId);
    const group = snapshot.trainingGroups.find(
      (candidate) =>
        candidate.id === groupId &&
        candidate.organizationId === organizationId &&
        candidate.isActive === true,
    );
    if (group === undefined) {
      throw new TrainingPlanValidationError(
        "Training plan overview group is unavailable.",
      );
    }

    const memberIds = new Set(
      (snapshot.athleteGroupMemberships ?? [])
        .filter(
          (membership) =>
            membership.organizationId === organizationId &&
            membership.groupId === groupId &&
            membership.startedOn <= weekEnd &&
            (membership.endedOn === null || membership.endedOn >= start),
        )
        .map((membership) => membership.athleteId),
    );
    const athletes = snapshot.athletes
      .filter(
        (athlete) =>
          athlete.organizationId === organizationId &&
          athlete.isActive === true &&
          memberIds.has(athlete.id),
      )
      .sort(compareAthletes);

    const athleteIds = athletes.map((athlete) => athlete.id);
    const [summaries, attendanceSummaries] = overview
      ? await Promise.all([
          overview.listSummaries(
            organizationId,
            athleteIds,
            start,
            weekEnd,
          ),
          overview.listAttendanceSummaries(
            organizationId,
            groupId,
            athleteIds,
            start,
            weekEnd,
          ),
        ])
      : [
          (await plans.listForSubjectsDateRange(
            organizationId,
            athleteIds,
            start,
            weekEnd,
          )).map((plan) =>
            Object.freeze({
              subjectId: plan.subjectId,
              planDate: plan.planDate,
              planId: plan.id,
              durationMinutes: trainingPlanTotalDuration(plan),
              focusNames: plan.revision.focuses?.map(f => f.name),
              exerciseCount: trainingPlanExerciseTotal(plan),
            }),
          ),
          Object.freeze([]),
        ];
    const registrations = includeRegistration && group.attendanceMode === "self_registration" &&
      overview?.listIntentions ? new Map((await overview.listIntentions(organizationId, [groupId], start, weekEnd))
        .map(row => [row.subjectId + "|" + row.date, row.intention])) : null;
    const plansBySubjectDate = new Map(
      summaries.map(
        (plan) => [plan.subjectId + "\u0000" + plan.planDate, plan] as const,
      ),
    );
    const attendanceStatusOrder: readonly UlcTrainingAttendanceSummary["status"][] =
      ["present", "excused", "absent", "open"];
    const attendanceBySubjectDate = new Map<
      string,
      UlcTrainingAttendanceSummary["status"][]
    >();
    for (const entry of attendanceSummaries) {
      const key = entry.subjectId + "\u0000" + entry.sessionDate;
      const statuses = attendanceBySubjectDate.get(key) ?? [];
      if (!statuses.includes(entry.status)) {
        statuses.push(entry.status);
        statuses.sort(
          (left, right) =>
            attendanceStatusOrder.indexOf(left) -
            attendanceStatusOrder.indexOf(right),
        );
      }
      attendanceBySubjectDate.set(key, statuses);
    }
    const planRows = athletes.map((athlete) =>
      Object.freeze({
        subject: subjectFromAthlete(athlete),
        cells: Object.freeze(
          dates.map((date) => {
            const plan =
              plansBySubjectDate.get(athlete.id + "\u0000" + date) ?? null;
            const attendanceStatuses = Object.freeze(
              (attendanceBySubjectDate.get(
                athlete.id + "\u0000" + date,
              ) ?? []).slice(),
            );
            return Object.freeze({
              planDate: date,
              planId: plan?.planId ?? null,
              durationMinutes: plan?.durationMinutes ?? 0,
              exerciseCount: plan?.exerciseCount ?? 0,
              ...(plan?.focusNames && { focusNames: plan.focusNames }),
              ...(registrations?.has(athlete.id + "|" + date) && snapshot.athleteGroupMemberships?.some(m =>
                m.organizationId === organizationId && m.groupId === groupId &&
                m.athleteId === athlete.id && m.startedOn <= date && (!m.endedOn || m.endedOn >= date))
                ? { intention: registrations.get(athlete.id + "|" + date) ?? "unknown" } : {}),
              attendanceStatuses,
            });
          }),
        ),
      }),
    );

    return Object.freeze({
      group: Object.freeze({
        id: group.id,
        name: group.name,
        shortName: group.shortName,
      }),
      weekStart: start,
      weekEnd,
      dates,
      rows: Object.freeze(planRows),
    });
  }

  async function assertActiveSubject(
    organizationId: string,
    subjectId: string,
  ): Promise<void> {
    const snapshot = await masterdata.readOrganizationSnapshot(organizationId);
    const subject = snapshot.athletes.find(
      (athlete) =>
        athlete.id === subjectId &&
        athlete.organizationId === organizationId &&
        athlete.isActive === true,
    );
    if (subject === undefined) {
      throw new UlcTrainingPlanReferenceError("subject", subjectId);
    }
  }

  async function assertExerciseReferences(
    organizationId: string,
    exerciseIds: ReadonlySet<string>,
  ): Promise<void> {
    if (exerciseIds.size === 0) return;

    const catalogItems = await exerciseCatalog.listItems(organizationId);
    const byId = new Map(
      catalogItems.map((item) => [item.id, item] as const),
    );
    for (const exerciseId of exerciseIds) {
      const exercise = byId.get(exerciseId);
      if (
        exercise === undefined ||
        exercise.organizationId !== organizationId ||
        exercise.isActive !== true
      ) {
        throw new UlcTrainingPlanReferenceError("exercise", exerciseId);
      }
    }
  }

  function blockTemplateContextFromSnapshot(
    organizationId: string,
    snapshot: OrganizationSnapshot,
    catalogItems: readonly ExerciseCatalogItem[],
  ): Readonly<{
    activeAudienceNames: ReadonlyMap<string, string>;
    catalogById: ReadonlyMap<string, ExerciseCatalogItem>;
  }> {
    const activeAudienceNames = new Map(
      snapshot.trainingGroups
        .filter(
          (group) =>
            group.organizationId === organizationId &&
            group.isActive === true,
        )
        .map((group) => [group.id, group.name] as const),
    );
    const catalogById = new Map(
      catalogItems
        .filter(
          (item) =>
            item.organizationId === organizationId &&
            item.isActive === true,
        )
        .map((item) => [item.id, item] as const),
    );
    return Object.freeze({ activeAudienceNames, catalogById });
   }

  async function blockTemplateContext(
    organizationId: string,
  ): Promise<ReturnType<typeof blockTemplateContextFromSnapshot>> {
    const [snapshot, catalogItems] = await Promise.all([
      masterdata.readOrganizationSnapshot(organizationId),
      exerciseCatalog.listItems(organizationId),
    ]);
    return blockTemplateContextFromSnapshot(organizationId, snapshot, catalogItems);
  }

  async function findBlockTemplate(
    organizationId: string,
    blockId: string,
    revision: number,
  ): Promise<UlcTrainingPlanBlockTemplate | undefined> {
    if (!Number.isSafeInteger(revision) || revision < 1) {
      throw new TrainingPlanValidationError(
        "Training block template revision is invalid.",
      );
    }
    const [block, context] = await Promise.all([
      blocks.findCurrent(organizationId, blockId),
      blockTemplateContext(organizationId),
    ]);
    if (
      block === undefined ||
      block.currentRevision !== revision
    ) {
      return undefined;
    }
    return materializeBlockTemplate(
      organizationId,
      block,
      context.activeAudienceNames,
      context.catalogById,
    )?.template;
  }

  async function assertNewBlockTemplateReferences(
    organizationId: string,
    current: TrainingPlanSnapshot | null,
    items: readonly TrainingPlanItemDraft[],
    rawItems: readonly UpdateTrainingPlanItemInput[] | null,
    history: readonly TrainingPlanRevision[],
  ): Promise<void> {
    const currentBlocks = new Map(
      current === null
        ? []
        : current.revision.items
            .filter((item) => item.kind === "block")
            .map((item) => [
              item.itemId,
              {
                sourceBlockId: item.sourceBlockId,
                sourceBlockRevision: item.sourceBlockRevision,
              },
            ] as const),
    );

    for (const [index, item] of items.entries()) {
      if (item.kind !== "block") continue;
      const raw =
        rawItems === null ? null : rawItems[index];
      const rawItemId =
        isRecord(raw) && typeof raw.itemId === "string"
          ? raw.itemId
          : null;
      const existing =
        rawItemId === null ? undefined : currentBlocks.get(rawItemId);

      if (existing !== undefined) {
        if (
          existing.sourceBlockId !== item.sourceBlockId ||
          existing.sourceBlockRevision !== item.sourceBlockRevision
        ) {
          throw new UlcTrainingPlanReferenceError(
            "block",
            item.sourceBlockId,
          );
        }
        continue;
      }

      if (
        item.sourceBlockId === null &&
        item.sourceBlockRevision === null
      ) {
        continue;
      }
      if (
        item.sourceBlockId === null ||
        item.sourceBlockRevision === null
      ) {
        throw new UlcTrainingPlanReferenceError(
          "block",
          item.sourceBlockId,
        );
      }

      // A historically edited block can differ from its original catalog revision.
      // Only accept the exact saved snapshot belonging to this athlete.
      if (history.some(rev => rev.items.some(old =>
        old.kind === "block" && blockDraftMatchesTemplate(item, old)))) continue;
      const template = await findBlockTemplate(
        organizationId,
        item.sourceBlockId,
        item.sourceBlockRevision,
      );
      if (
        template === undefined ||
        !blockDraftMatchesTemplate(item, template.item)
      ) {
        throw new UlcTrainingPlanReferenceError(
          "block",
          item.sourceBlockId,
        );
      }
    }
  }

  async function verifiedHistory(org: string, draft: TrainingPlanDraft, input: HistorySources,
    current?: TrainingPlanSnapshot) {
    const history: TrainingPlanRevision[] = [];
    for (const ref of input.historySources ?? []) {
      const source = await plans.findCurrent(org, ref.planId);
      // Old local backups only identified earlier plans of the same athlete.
      const legacy = ref.subjectId === undefined && ref.planDate === undefined;
      if (!source || source.organizationId !== org || source.id !== ref.planId ||
          (source.subjectId === draft.subjectId && source.planDate === draft.planDate) ||
          (legacy ? source.subjectId !== draft.subjectId || source.planDate >= draft.planDate :
            source.subjectId !== ref.subjectId || source.planDate !== ref.planDate)) {
        throw new TrainingPlanValidationError("Invalid history scope.");
      }
      await assertActiveSubject(org, source.subjectId);
      if (source.currentRevision !== ref.revision)
        throw new TrainingPlanConflictError(ref.revision, source.currentRevision);
      history.push(source.revision);
    }
    if (focusCategories && draft.focuses?.length) {
      const active = new Set(await focusCategories(org));
      // Preserve historical labels, but do not turn one old name into a new category.
      const retained = [current?.revision, ...history].flatMap(r => (r?.focuses ?? []).map(f => f.name));
      for (const {name} of draft.focuses) {
        if (active.has(name)) continue;
        const index = retained.indexOf(name);
        if (index < 0) throw new TrainingPlanValidationError("Unknown training focus category.");
        retained.splice(index, 1);
      }
    }
    return history;
  }

  async function listBlockTemplateAudiences(
    organizationId: string,
  ): Promise<readonly UlcTrainingPlanBlockTemplateAudience[]> {
    const audiences = await blocks.listAudiences(organizationId);
    return Object.freeze(
      audiences
        .map((audience) =>
          Object.freeze({
            id: audience.id,
            name: audience.name,
            shortName: audience.shortName,
          }),
        )
        .sort(
          (left, right) =>
            left.name.localeCompare(right.name, "de", {
              sensitivity: "base",
            }) || left.id.localeCompare(right.id),
        ),
    );
  }

  async function saveBlockAsTemplate(
    organizationId: string,
    input: SaveTrainingPlanBlockTemplateInput,
  ): Promise<UlcTrainingPlanSavedBlockTemplate | undefined> {
    if (input === null || typeof input !== "object" || Array.isArray(input)) {
      throw new TrainingPlanValidationError(
        "Training plan template save input is invalid.",
      );
    }
    const expected = requiredRevision(input.expectedRevision);
    const current = await plans.findCurrent(organizationId, input.planId);
    if (current === undefined) return undefined;
    if (current.currentRevision !== expected) {
      throw new TrainingPlanConflictError(
        expected,
        current.currentRevision,
      );
    }

    await assertActiveSubject(organizationId, current.subjectId);
    const planBlock = input.exerciseIds !== undefined
      ? selectedFocusExercises(current.revision, input.blockItemId, input.exerciseIds)
      : current.revision.items.find(
      (item) =>
        item.kind === "block" &&
        item.itemId === input.blockItemId,
    );
    if (planBlock === undefined || planBlock.kind !== "block") {
      throw new UlcTrainingPlanTemplateSaveError(
        "plan-block-not-found",
        input.blockItemId,
      );
    }

    const [catalogItems, audiences] = await Promise.all([
      exerciseCatalog.listItems(organizationId),
      listBlockTemplateAudiences(organizationId),
    ]);
    const catalogById = new Map(
      catalogItems
        .filter(
          (item) =>
            item.organizationId === organizationId &&
            item.isActive === true,
        )
        .map((item) => [item.id, item] as const),
    );
    const ids = input.audienceIds ?? (input.audienceId ? [input.audienceId] : undefined);
    if (!ids || (input.audienceIds && input.audienceId !== undefined) ||
        new Set(ids).size !== ids.length) throw new TrainingPlanValidationError("Invalid audiences.");
    const names = ids.map(id => {
      const audience = audiences.find(candidate => candidate.id === id);
      if (!audience) throw new UlcTrainingPlanTemplateSaveError("audience-unavailable", id);
      return audience.name;
    });

    const exercises = planBlock.exercises.map((exercise) =>
      trainingBlockExerciseFromPlan(
        exercise,
        catalogById,
      ),
    );
    const created = await blocks.create(organizationId, {
      name: input.name ?? planBlock.name,
      ...(input.audienceIds ? { audienceIds: ids } : { audienceId: ids[0]! }),
      ...(input.category !== undefined && { category: input.category }),
      durationMinutes: input.durationMinutes === undefined ? planBlock.durationMinutes : input.durationMinutes,
      note: input.note === undefined ? planBlock.note : input.note,
      exercises,
    });

    return Object.freeze({
      id: created.id,
      currentRevision: created.currentRevision,
      name: created.revision.name,
      audienceId: ids[0] ?? null,
      audienceName: names.join(", ") || "Vereinsweit",
      ...(input.audienceIds && {note:created.revision.note}),
      durationMinutes: created.revision.durationMinutes,
      exerciseCount: created.revision.exercises.length,
    });
  }

  async function bookNewBlockTemplateUsage(
    organizationId: string,
    previous: TrainingPlanSnapshot | null,
    saved: TrainingPlanSnapshot,
  ): Promise<void> {
    const previousBlockItemIds = new Set(
      previous === null
        ? []
        : previous.revision.items
            .filter((item) => item.kind === "block")
            .map((item) => item.itemId),
    );
    const newSourcedBlocks = saved.revision.items.filter(
      (item) =>
        item.kind === "block" &&
        item.sourceBlockId !== null &&
        !previousBlockItemIds.has(item.itemId),
    );
    if (newSourcedBlocks.length === 0) return;

    let failedBookings = 0;
    let nextIndex = 0;
    const workerCount = Math.min(8, newSourcedBlocks.length);

    async function bookNext(): Promise<void> {
      while (true) {
        const index = nextIndex;
        nextIndex += 1;
        if (index >= newSourcedBlocks.length) return;
        const item = newSourcedBlocks[index];
        if (item === undefined || item.kind !== "block") continue;
        if (item.sourceBlockId === null) continue;

        const sourceRef = saved.id + ":" + item.itemId;
        let eventId: string;
        try {
          eventId = await trainingPlanUsageEventId(
            organizationId,
            saved.id,
            item.itemId,
          );
        } catch {
          failedBookings += 1;
          continue;
        }

        let booked = false;
        for (let attempt = 0; attempt < 2 && !booked; attempt += 1) {
          try {
            if (verifiedUsageBooking !== undefined) {
              // Strict opt-in: do not fall back to a legacy, unattributed
              // write after an ownership or subject-tombstone failure.
              const recorded = await verifiedUsageBooking.book(
                organizationId,
                saved,
                item.itemId,
              );
              if (
                recorded.id !== eventId ||
                recorded.organizationId !== organizationId ||
                recorded.blockId !== item.sourceBlockId ||
                recorded.sourceRef !== sourceRef
              ) {
                throw new Error("Verified block usage returned an inconsistent event.");
              }
            } else {
              // Existing live writer is unchanged until the controlled cutover.
              const recorded = await blocks.recordUsageOnce(
                organizationId,
                item.sourceBlockId,
                eventId,
                {
                  occurredAt: saved.updatedAt,
                  sourceKind: "training_plan",
                  sourceRef,
                },
              );
              if (recorded === undefined) {
                throw new Error(
                  "Training block usage target disappeared.",
                );
              }
            }
            booked = true;
          } catch {
            if (attempt === 1) failedBookings += 1;
          }
        }
      }
    }

    await Promise.all(
      Array.from({ length: workerCount }, () => bookNext()),
    );
    if (failedBookings > 0) {
      if (verifiedUsageBooking !== undefined) {
        // The plan already exists. Expose a recoverable partial result rather
        // than silently reporting success or making a legacy fallback write.
        throw new UlcTrainingPlanUsageIncompleteError(
          saved.id, saved.currentRevision, failedBookings,
        );
      }
      // Preserve the existing live/legacy behavior until a separate cutover.
      console.error(
        "[ulc-linz] one or more training block usage bookings failed",
      );
    }
  }

  function blockTemplateSummaries(
    organizationId: string,
    currentBlocks: readonly TrainingBlockSnapshot[],
    context: ReturnType<typeof blockTemplateContextFromSnapshot>,
  ): readonly UlcTrainingPlanBlockTemplateSummary[] {
      return Object.freeze(
        currentBlocks
          .map((block) =>
            materializeBlockTemplate(
              organizationId,
              block,
              context.activeAudienceNames,
              context.catalogById,
            ),
          )
          .filter(
            (
              value,
            ): value is Readonly<{
              template: UlcTrainingPlanBlockTemplate;
              summary: UlcTrainingPlanBlockTemplateSummary;
            }> => value !== null,
          )
          .map((value) => value.summary)
          .sort(
            (left, right) =>
              left.name.localeCompare(right.name, "de", {
                sensitivity: "base",
              }) || left.id.localeCompare(right.id),
          ),
      );
  }

  async function listModuleDependencies(organizationId: string) {
    // All reads remain inside this single authorized request and organization.
    // Previously /api/modules/training-plans read the same masterdata snapshot
    // three times (subject list, group list, and block-template context).
    const [snapshot, catalogItems, currentBlocks] = await Promise.all([
      masterdata.readOrganizationSnapshot(organizationId),
      exerciseCatalog.listItems(organizationId),
      blocks.list(organizationId),
    ]);
    const context = blockTemplateContextFromSnapshot(
      organizationId, snapshot, catalogItems);
    return Object.freeze({
      subjects: activeSubjects(snapshot, organizationId),
      overviewGroups: activeOverviewGroups(snapshot, organizationId),
      blockTemplates: blockTemplateSummaries(
        organizationId, currentBlocks, context),
    });
  }

  return Object.freeze({
    listSubjects,
    listOverviewGroups,
    groupWeekOverview,
    async listSubjectIntentions(organization: string, groups: readonly string[], subject: string, start: string, end: string) {
      return await overview?.listIntentions?.(organization, groups, start, end, subject) ?? [];
    },
    listForSubjectDateRange(
      organizationId: string,
      subjectId: string,
      fromDate: string,
      toDate: string,
    ) {
      return plans.listForSubjectDateRange(
        organizationId,
        subjectId,
        fromDate,
        toDate,
      );
    },
    async listAttendanceForSubjectDateRange(
      organizationId: string,
      subjectId: string,
      fromDate: string,
      toDate: string,
    ) {
      await assertActiveSubject(organizationId, subjectId);
      return attendance.listAttendanceForAthleteDateRange(
        organizationId,
        subjectId,
        fromDate,
        toDate,
      );
    },
    listModuleDependencies,
    async listBlockTemplates(organizationId: string) {
      const [currentBlocks, context] = await Promise.all([
        blocks.list(organizationId),
        blockTemplateContext(organizationId),
      ]);
      return blockTemplateSummaries(organizationId, currentBlocks, context);
    },
    findBlockTemplate,
    listBlockTemplateAudiences,
    saveBlockAsTemplate,
    findCurrent(organizationId: string, planId: string) {
      return plans.findCurrent(organizationId, planId);
    },
    findCurrentBySubjectDate(
      organizationId: string,
      subjectId: string,
      planDate: string,
    ) {
      return plans.findCurrentBySubjectDate(
        organizationId,
        subjectId,
        planDate,
      );
    },
    async create(
      organizationId: string,
      input: CreateTrainingPlanDraftInput & HistorySources,
    ) {
      const draft = normalizeTrainingPlanDraft(input);
      await assertActiveSubject(organizationId, draft.subjectId);
      await assertExerciseReferences(
        organizationId,
        sourceExerciseIds(draft.items),
      );
      await assertNewBlockTemplateReferences(
        organizationId,
        null,
        draft.items,
        null,
        await verifiedHistory(organizationId, draft, input),
      );
      const saved = await plans.create(organizationId, input);
      await bookNewBlockTemplateUsage(organizationId, null, saved);
      return saved;
    },
    async update(
      organizationId: string,
      planId: string,
      expectedRevision: number,
      input: UpdateTrainingPlanDraftInput & HistorySources,
    ) {
      const expected = requiredRevision(expectedRevision);
      const current = await plans.findCurrent(organizationId, planId);
      if (current === undefined) return undefined;
      if (current.currentRevision !== expected) {
        throw new TrainingPlanConflictError(
          expected,
          current.currentRevision,
        );
      }
      if (input === null || typeof input !== "object" || Array.isArray(input)) {
        throw new TrainingPlanValidationError(
          "Training plan update input is invalid.",
        );
      }

      await assertActiveSubject(organizationId, current.subjectId);
      const rawItems = input.items ?? [];
      const draft = normalizeTrainingPlanDraft({
        subjectId: current.subjectId,
        planDate: current.planDate,
        ...(input.focuses && { focuses: input.focuses }),
        ...(input.note === undefined ? {} : { note: input.note }),
        items: rawItems,
      });
      await assertExerciseReferences(
        organizationId,
        changedSourceExerciseIds(current, draft, rawItems),
      );
      await assertNewBlockTemplateReferences(
        organizationId,
        current,
        draft.items,
        rawItems,
        await verifiedHistory(organizationId, draft, input, current),
      );
      const saved = await plans.update(
        organizationId,
        planId,
        expected,
        input,
      );
      if (saved !== undefined) {
        await bookNewBlockTemplateUsage(
          organizationId,
          current,
          saved,
        );
      }
      return saved;
    },
    async copyCurrentTo(
      organizationId: string,
      sourcePlanId: string,
      expectedSourceRevision: number,
      targetSubjectId: string,
      targetDate: string,
    ) {
      const source = await plans.findCurrent(organizationId, sourcePlanId);
      if (source === undefined) return undefined;
      if (source.currentRevision !== expectedSourceRevision) {
        throw new TrainingPlanConflictError(
          expectedSourceRevision,
          source.currentRevision,
        );
      }
      if (source.organizationId !== organizationId || source.id !== sourcePlanId)
        throw new TrainingPlanValidationError("Invalid copy source.");
      await assertActiveSubject(organizationId, source.subjectId);
      await assertActiveSubject(organizationId, targetSubjectId);
      const saved = await plans.copyCurrentTo(
        organizationId,
        sourcePlanId,
        expectedSourceRevision,
        targetSubjectId,
        targetDate,
      );
      if (saved !== undefined) {
        await bookNewBlockTemplateUsage(
          organizationId,
          null,
          saved,
        );
      }
      return saved;
    },
    async finalizeVerifiedBlockUsage(
      organizationId: string,
      planId: string,
      expectedRevision: number,
    ): Promise<TrainingPlanSnapshot | undefined> {
      if (verifiedUsageBooking === undefined) {
        throw new UlcTrainingPlanUsageReconciliationUnavailableError();
      }
      const expected = requiredRevision(expectedRevision);
      const current = await plans.findCurrent(organizationId, planId);
      if (current === undefined) return undefined;
      if (current.currentRevision !== expected) {
        throw new TrainingPlanConflictError(expected, current.currentRevision);
      }
      await assertActiveSubject(organizationId, current.subjectId);
      // The same deterministic event IDs, canonical owner proof, stable first
      // appearance timestamps and module idempotency gate are used again.
      // No new plan revision is created. Every sourced block is considered,
      // so previous partial booking failures can be completed.
      await bookNewBlockTemplateUsage(organizationId, null, current);
      return current;
    },
    listRevisions(organizationId: string, planId: string) {
      return plans.listRevisions(organizationId, planId);
    },
    findRevision(
      organizationId: string,
      planId: string,
      revision: number,
    ) {
      return plans.findRevision(organizationId, planId, revision);
    },
  });
}

export async function trainingPlanUsageEventId(
  organizationId: string,
  planId: string,
  itemId: string,
): Promise<string> {
  const bytes = new TextEncoder().encode(
    organizationId + "\u0000" + planId + "\u0000" + itemId,
  );
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const hex = Array.from(
    new Uint8Array(digest),
    (value) => value.toString(16).padStart(2, "0"),
  ).join("");
  return "training-plan-" + hex;
}

function selectedFocusExercises(revision: TrainingPlanRevision, first: string, ids: readonly string[]) {
  const index = revision.items.findIndex(item => item.itemId === first);
  const sections = revision.focuses ?? [];
  const focus = sections.find((entry, i) =>
    entry.start <= index && index < (sections[i + 1]?.start ?? revision.items.length));
  if (!focus || ids[0] !== first || ids.length > 200) return undefined;
  const end = sections[sections.indexOf(focus) + 1]?.start ?? revision.items.length;
  const exercises = revision.items.slice(focus.start, end)
    .filter((item): item is TrainingPlanExerciseRevision => item.kind === "exercise" && ids.includes(item.itemId));
  if (ids.length !== exercises.length || exercises.some((item, i) => item.itemId !== ids[i])) return undefined;
  return { kind: "block" as const, name: focus.name, exercises, durationMinutes: null, note: null };
}

function trainingBlockExerciseFromPlan(
  exercise: TrainingPlanExerciseRevision,
  catalogById: ReadonlyMap<string, ExerciseCatalogItem>,
): NonNullable<CreateTrainingBlockDraftInput["exercises"]>[number] {
  if (exercise.sourceExerciseId === null) {
    throw new UlcTrainingPlanTemplateSaveError(
      "manual-exercise",
      exercise.itemId ?? null,
    );
  }
  const catalog = catalogById.get(exercise.sourceExerciseId);
  if (catalog === undefined) {
    throw new UlcTrainingPlanTemplateSaveError(
      "exercise-unavailable",
      exercise.sourceExerciseId,
    );
  }

  const overrides: Array<{ key: string; value: string }> = [];

  addNamedPlanOverride(overrides, "sets", exercise.sets);
  addNamedPlanOverride(
    overrides,
    "repetitions",
    exercise.repetitions,
  );

  if (exercise.amount === null) {
    if (exercise.unit !== null) {
      throw new UlcTrainingPlanTemplateSaveError(
        "parameter-unavailable",
        catalog.id,
      );
    }
  } else {
    const expectedUnit = exercise.unit ?? "";
    const candidates = catalog.parameters.filter(
      (parameter) =>
        parameter.key !== "sets" &&
        parameter.key !== "repetitions" &&
        parameter.inputType === "number" &&
        parameter.unit === expectedUnit,
    );
    if (candidates.length === 0) {
      throw new UlcTrainingPlanTemplateSaveError(
        "parameter-unavailable",
        catalog.id,
      );
    }
    if (candidates.length !== 1) {
      throw new UlcTrainingPlanTemplateSaveError(
        "parameter-ambiguous",
        catalog.id,
      );
    }
    const parameter = candidates[0];
    if (parameter === undefined) {
      throw new UlcTrainingPlanTemplateSaveError(
        "parameter-unavailable",
        catalog.id,
      );
    }
    overrides.push({
      key: parameter.key,
      value: exercise.amount,
    });
  }

  for (const parameter of catalog.parameters) {
    if (
      parameter.isRequired &&
      parameter.defaultValue === null &&
      !exercise.setDetails &&
      !overrides.some((override) => override.key === parameter.key)
    ) {
      throw new UlcTrainingPlanTemplateSaveError(
        "required-parameter-missing",
        parameter.key,
      );
    }
  }

  return Object.freeze({
    exerciseId: catalog.id,
    note: exercise.comment,
    prescription: {
      name: exercise.name, sets: exercise.sets, repetitions: exercise.repetitions,
      amount: exercise.amount, unit: exercise.unit,
      ...(exercise.setDetails && { setDetails: exercise.setDetails }),
    },
    parameterOverrides: Object.freeze(
      overrides.map((override) => Object.freeze(override)),
    ),
  });
}

function addNamedPlanOverride(
  overrides: Array<{ key: string; value: string }>,
  key: "sets" | "repetitions",
  value: string | null,
): void {
  if (value === null) return;
  overrides.push({ key, value });
}

function isCompactTrainingPlanValue(value: string): boolean {
  return value.length <= 80;
}

function blockDraftMatchesTemplate(
  draft: TrainingPlanBlockDraft,
  template: TrainingPlanBlockInput,
): boolean {
  if (
    draft.sourceBlockId !== (template.sourceBlockId ?? null) ||
    draft.sourceBlockRevision !== (template.sourceBlockRevision ?? null) ||
    draft.name !== template.name ||
    draft.durationMinutes !== (template.durationMinutes ?? null) ||
    draft.note !== (template.note ?? null)
  ) {
    return false;
  }

  const exercises = template.exercises ?? [];
  if (draft.exercises.length !== exercises.length) return false;
  return draft.exercises.every((exercise, index) => {
    const expected = exercises[index];
    return expected !== undefined &&
      exercise.sourceExerciseId === (expected.sourceExerciseId ?? null) &&
      exercise.name === expected.name &&
      exercise.sets === (expected.sets ?? null) &&
      exercise.repetitions === (expected.repetitions ?? null) &&
      exercise.amount === (expected.amount ?? null) &&
      exercise.unit === (expected.unit ?? null) &&
      JSON.stringify(exercise.setDetails) === JSON.stringify(expected.setDetails) &&
      exercise.comment === (expected.comment ?? null);
  });
}

function materializeBlockTemplate(
  organizationId: string,
  block: TrainingBlockSnapshot,
  activeAudienceNames: ReadonlyMap<string, string>,
  catalogById: ReadonlyMap<string, ExerciseCatalogItem>,
): Readonly<{
  template: UlcTrainingPlanBlockTemplate;
  summary: UlcTrainingPlanBlockTemplateSummary;
}> | null {
  if (
    block.organizationId !== organizationId ||
    block.isActive !== true ||
    block.revision.organizationId !== organizationId ||
    block.revision.blockId !== block.id ||
    block.revision.revision !== block.currentRevision
  ) {
    return null;
  }

  const audienceNames = block.revision.audienceIds.map(
    (audienceId) => activeAudienceNames.get(audienceId),
  );
  if (audienceNames.some((name) => name === undefined)) return null;
  const audienceName =
    audienceNames.length === 0
      ? "Vereinsweit"
      : audienceNames.join(", ");

  const exercises: Array<
    NonNullable<TrainingPlanBlockInput["exercises"]>[number]
  > = [];
  for (const occurrence of block.revision.exercises) {
    const exercise = catalogById.get(occurrence.exerciseId);
    if (exercise === undefined) return null;

    if (occurrence.prescription) {
      exercises.push({ sourceExerciseId: exercise.id, ...occurrence.prescription, comment: occurrence.note });
      continue;
    }
    const overrides = new Map(
      occurrence.parameterOverrides.map((value) => [
        value.key,
        value.value,
      ] as const),
    );
    const definitions = new Map(
      exercise.parameters.map((value) => [value.key, value] as const),
    );
    if (
      occurrence.parameterOverrides.some(
        (value) =>
          !definitions.has(value.key) &&
          value.key !== "sets" &&
          value.key !== "repetitions",
      )
    ) {
      return null;
    }

    const effective = exercise.parameters
      .slice()
      .sort(
        (left, right) =>
          left.sortOrder - right.sortOrder ||
          left.key.localeCompare(right.key),
      )
      .map((parameter) => ({
        parameter,
        value: overrides.get(parameter.key) ?? parameter.defaultValue,
      }))
      .filter(
        (
          value,
        ): value is Readonly<{
          parameter: ExerciseCatalogItem["parameters"][number];
          value: string;
        }> => value.value !== null,
      );

    if (
      exercise.parameters.some(
        (parameter) =>
          parameter.isRequired &&
          !effective.some(
            (value) => value.parameter.key === parameter.key,
          ),
      )
    ) {
      return null;
    }

    const setsParameter =
      effective.find((value) => value.parameter.key === "sets") ?? null;
    const repetitionsParameter =
      effective.find(
        (value) => value.parameter.key === "repetitions",
      ) ?? null;
    const setsValue =
      overrides.get("sets") ?? setsParameter?.value ?? null;
    const repetitionsValue =
      overrides.get("repetitions") ?? repetitionsParameter?.value ?? null;
    const sets =
      setsValue !== null && isCompactTrainingPlanValue(setsValue)
        ? setsValue
        : null;
    const repetitions =
      repetitionsValue !== null && isCompactTrainingPlanValue(repetitionsValue)
        ? repetitionsValue
        : null;
    const planningValues = effective.filter(
      (value) =>
        value.parameter.key !== "sets" &&
        value.parameter.key !== "repetitions",
    );
    const primary =
      planningValues.find(
        (value) =>
          value.parameter.inputType === "number" &&
          isCompactTrainingPlanValue(value.value),
      ) ?? null;
    const summarizedValues = [
      ...(sets === null && setsParameter !== null
        ? [setsParameter]
        : []),
      ...(repetitions === null && repetitionsParameter !== null
        ? [repetitionsParameter]
        : []),
      ...planningValues,
    ];
    const parameterSummary = summarizedValues
      .map(
        ({ parameter, value }) =>
          parameter.label +
          ": " +
          value +
          (parameter.unit.length === 0 ? "" : " " + parameter.unit),
      )
      .join(" · ");
    const comment = [
      occurrence.note,
      parameterSummary.length === 0
        ? null
        : "Planwerte: " + parameterSummary,
    ]
      .filter((value): value is string => value !== null)
      .join("\n");

    exercises.push({
      sourceExerciseId: exercise.id,
      name: exercise.name,
      sets,
      repetitions,
      amount: primary?.value ?? null,
      unit:
        primary === null || primary.parameter.unit.length === 0
          ? null
          : primary.parameter.unit,
      comment: comment.length === 0 ? null : comment,
    });
  }

  const candidate: TrainingPlanBlockInput = {
    kind: "block",
    sourceBlockId: block.id,
    sourceBlockRevision: block.currentRevision,
    name: block.revision.name,
    durationMinutes: block.revision.durationMinutes,
    note: block.revision.note,
    exercises,
  };

  let normalized: TrainingPlanBlockDraft;
  try {
    const draft = normalizeTrainingPlanDraft({
      subjectId: "template-validation-subject",
      planDate: "2000-01-03",
      items: [candidate],
    });
    const item = draft.items[0];
    if (item === undefined || item.kind !== "block") return null;
    normalized = item;
  } catch (error) {
    if (error instanceof TrainingPlanValidationError) return null;
    throw error;
  }

  const item: TrainingPlanBlockInput = Object.freeze({
    kind: "block",
    sourceBlockId: normalized.sourceBlockId,
    sourceBlockRevision: normalized.sourceBlockRevision,
    name: normalized.name,
    durationMinutes: normalized.durationMinutes,
    note: normalized.note,
    exercises: Object.freeze(
      normalized.exercises.map((exercise) =>
        Object.freeze({
          sourceExerciseId: exercise.sourceExerciseId,
          name: exercise.name,
          sets: exercise.sets,
          repetitions: exercise.repetitions,
          amount: exercise.amount,
          unit: exercise.unit,
          ...(exercise.setDetails && { setDetails: exercise.setDetails }),
          comment: exercise.comment,
        }),
      ),
    ),
  });

  return Object.freeze({
    template: Object.freeze({
      id: block.id,
      currentRevision: block.currentRevision,
      item,
    }),
    summary: Object.freeze({
      id: block.id,
      currentRevision: block.currentRevision,
      name: normalized.name,
      audienceName,
      durationMinutes: normalized.durationMinutes,
      exerciseCount: normalized.exercises.length,
    }),
  });
}

function requiredRevision(value: number): number {
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new TrainingPlanValidationError(
      "Expected training plan revision is invalid.",
    );
  }
  return value;
}

function sourceExerciseIds(
  items: readonly TrainingPlanItemDraft[],
): ReadonlySet<string> {
  const result = new Set<string>();
  for (const item of items) {
    if (item.kind === "exercise") {
      if (item.sourceExerciseId !== null) result.add(item.sourceExerciseId);
      continue;
    }
    for (const exercise of item.exercises) {
      if (exercise.sourceExerciseId !== null) {
        result.add(exercise.sourceExerciseId);
      }
    }
  }
  return result;
}

function changedSourceExerciseIds(
  current: TrainingPlanSnapshot,
  draft: TrainingPlanDraft,
  rawItems: readonly UpdateTrainingPlanItemInput[],
): ReadonlySet<string> {
  const currentById = currentExerciseSources(current.revision.items);
  const result = new Set<string>();

  draft.items.forEach((item, index) => {
    const raw = rawItems[index];
    if (!isRecord(raw) || raw.kind !== item.kind) return;

    if (item.kind === "exercise") {
      collectChangedSource(
        result,
        currentById,
        raw.itemId,
        item.sourceExerciseId,
      );
      return;
    }

    const rawExercises = Array.isArray(raw.exercises) ? raw.exercises : [];
    item.exercises.forEach((exercise, exerciseIndex) => {
      const rawExercise = rawExercises[exerciseIndex];
      if (!isRecord(rawExercise)) return;
      collectChangedSource(
        result,
        currentById,
        rawExercise.itemId,
        exercise.sourceExerciseId,
      );
    });
  });

  return result;
}

function currentExerciseSources(
  items: TrainingPlanSnapshot["revision"]["items"],
): ReadonlyMap<string, string | null> {
  const result = new Map<string, string | null>();
  for (const item of items) {
    if (item.kind === "exercise") {
      result.set(item.itemId, item.sourceExerciseId);
      continue;
    }
    for (const exercise of item.exercises) {
      result.set(exercise.itemId, exercise.sourceExerciseId);
    }
  }
  return result;
}

function collectChangedSource(
  result: Set<string>,
  currentById: ReadonlyMap<string, string | null>,
  rawItemId: unknown,
  nextSourceExerciseId: string | null,
): void {
  if (nextSourceExerciseId === null) return;

  if (typeof rawItemId !== "string") {
    result.add(nextSourceExerciseId);
    return;
  }

  const currentSource = currentById.get(rawItemId);
  if (currentSource === undefined) {
    return;
  }
  if (currentSource !== nextSourceExerciseId) {
    result.add(nextSourceExerciseId);
  }
}

function requiredOverviewMonday(value: string): string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new TrainingPlanValidationError(
      "Training plan overview week start is invalid.",
    );
  }
  const parsed = new Date(value + "T00:00:00.000Z");
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== value ||
    parsed.getUTCDay() !== 1
  ) {
    throw new TrainingPlanValidationError(
      "Training plan overview week start must be a Monday.",
    );
  }
  return value;
}

function addOverviewDays(value: string, days: number): string {
  const date = new Date(value + "T00:00:00.000Z");
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function trainingPlanTotalDuration(plan: TrainingPlanSnapshot): number {
  return plan.revision.items.reduce(
    (total, item) =>
      total +
      (item.kind === "block" && item.durationMinutes !== null
        ? item.durationMinutes
        : 0),
    0,
  );
}

function trainingPlanExerciseTotal(plan: TrainingPlanSnapshot): number {
  return plan.revision.items.reduce(
    (total, item) =>
      total + (item.kind === "exercise" ? 1 : item.exercises.length),
    0,
  );
}

function compareAthletes(left: Athlete, right: Athlete): number {
  return (
    left.lastName.localeCompare(right.lastName, "de") ||
    left.firstName.localeCompare(right.firstName, "de") ||
    left.id.localeCompare(right.id)
  );
}

function subjectFromAthlete(athlete: Athlete): UlcTrainingPlanSubject {
  return Object.freeze({
    id: athlete.id,
    firstName: athlete.firstName,
    lastName: athlete.lastName,
    displayName: `${athlete.lastName}, ${athlete.firstName}`,
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
