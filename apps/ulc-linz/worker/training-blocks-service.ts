import type {
  AthleteMasterdataSnapshot,
  TrainingGroup,
} from "@appbasis/athletes";
import type {
  ExerciseCatalogItem,
  ExerciseCatalogParameter,
  ExerciseCatalogRepository,
} from "@appbasis/exercise-catalog";
import {
  normalizeTrainingBlockDraft,
  TrainingBlockConflictError,
  TrainingBlockInactiveError,
  TrainingBlockValidationError,
  type CreateTrainingBlockDraftInput,
  type DuplicateTrainingBlockInput,
  type RecordTrainingBlockUsageInput,
  type TrainingBlockExerciseDraft,
  type TrainingBlockOverviewItem,
  type TrainingBlockRevision,
  type TrainingBlockRevisionComparison,
  type TrainingBlockService,
  type TrainingBlockSnapshot,
  type UpdateTrainingBlockDraftInput,
} from "@appbasis/training-blocks";
import type {PostgresUlcExerciseOptionRepository} from "./exercise-catalog-options";

export interface UlcTrainingBlockAudience {
  readonly id: string;
  readonly name: string;
  readonly shortName: string | null;
}

export interface UlcTrainingBlockMasterdataReader {
  readOrganizationSnapshot(
    organizationId: string,
  ): PromiseLike<Pick<AthleteMasterdataSnapshot, "trainingGroups">>;
}

export interface UlcTrainingBlockExerciseReader {
  listItems: Pick<ExerciseCatalogRepository, "listItems">["listItems"];
}

export class UlcTrainingBlockReferenceError extends Error {
  readonly code = "ULC_TRAINING_BLOCK_REFERENCE_INVALID";
  readonly referenceType: "audience" | "exercise";
  readonly referenceId: string | null;

  constructor(
    referenceType: "audience" | "exercise",
    referenceId: string | null,
  ) {
    super(
      referenceType === "audience"
        ? "Training block references an unavailable ULC training group."
        : "Training block references an unavailable exercise.",
    );
    this.name = "UlcTrainingBlockReferenceError";
    this.referenceType = referenceType;
    this.referenceId = referenceId;
  }
}

export type UlcTrainingBlockParameterErrorReason =
  | "unknown-key"
  | "required-value-missing"
  | "invalid-number"
  | "below-minimum"
  | "above-maximum"
  | "step-mismatch";

export class UlcTrainingBlockParameterError extends Error {
  readonly code = "ULC_TRAINING_BLOCK_PARAMETER_INVALID";
  readonly exerciseId: string;
  readonly parameterKey: string;
  readonly reason: UlcTrainingBlockParameterErrorReason;

  constructor(
    exerciseId: string,
    parameterKey: string,
    reason: UlcTrainingBlockParameterErrorReason,
  ) {
    super("Training block exercise parameter override is invalid.");
    this.name = "UlcTrainingBlockParameterError";
    this.exerciseId = exerciseId;
    this.parameterKey = parameterKey;
    this.reason = reason;
  }
}

export interface UlcTrainingBlockService {
  listAudiences(organizationId: string): Promise<readonly UlcTrainingBlockAudience[]>;
  list(organizationId: string): Promise<readonly TrainingBlockSnapshot[]>;
  listOverview(
    organizationId: string,
    principalId: string,
  ): Promise<readonly TrainingBlockOverviewItem[]>;
  findCurrent(
    organizationId: string,
    blockId: string,
  ): Promise<TrainingBlockSnapshot | undefined>;
  findOverview(
    organizationId: string,
    principalId: string,
    blockId: string,
  ): Promise<TrainingBlockOverviewItem | undefined>;
  setFavorite(
    organizationId: string,
    principalId: string,
    blockId: string,
    favorite: boolean,
  ): Promise<boolean>;
  recordUsageOnce(
    organizationId: string,
    blockId: string,
    eventId: string,
    input: RecordTrainingBlockUsageInput,
  ): ReturnType<TrainingBlockService["recordUsageOnce"]>;
  create(
    organizationId: string,
    input: CreateTrainingBlockDraftInput,
  ): Promise<TrainingBlockSnapshot>;
  duplicate(
    organizationId: string,
    blockId: string,
    input?: DuplicateTrainingBlockInput,
  ): Promise<TrainingBlockSnapshot | undefined>;
  update(
    organizationId: string,
    blockId: string,
    expectedRevision: number,
    input: UpdateTrainingBlockDraftInput,
  ): Promise<TrainingBlockSnapshot | undefined>;
  deactivate(
    organizationId: string,
    blockId: string,
    expectedRevision: number,
  ): Promise<TrainingBlockSnapshot | undefined>;
  reactivate(
    organizationId: string,
    blockId: string,
    expectedRevision: number,
  ): Promise<TrainingBlockSnapshot | undefined>;
  deleteUnused(
    organizationId: string,
    blockId: string,
    expectedRevision: number,
  ): ReturnType<TrainingBlockService["deleteUnused"]>;
  listRevisions(
    organizationId: string,
    blockId: string,
  ): Promise<readonly TrainingBlockRevision[]>;
  findRevision(
    organizationId: string,
    blockId: string,
    revision: number,
  ): Promise<TrainingBlockRevision | undefined>;
  compareRevisions(
    organizationId: string,
    blockId: string,
    fromRevision: number,
    toRevision: number,
  ): Promise<TrainingBlockRevisionComparison | undefined>;
}

export class UlcUnverifiedTrainingBlockUsageError extends Error {
  readonly code = "ULC_BLOCK_UNVERIFIED_USAGE_DENIED";

  constructor() {
    super("ULC training block usage must have a verified plan subject.");
    this.name = "UlcUnverifiedTrainingBlockUsageError";
  }
}

export function createUlcTrainingBlockService({
  blocks,
  masterdata,
  exerciseCatalog,
  usageWriteMode = "legacy",
  vocabulary,
}: {
  blocks: TrainingBlockService;
  masterdata: UlcTrainingBlockMasterdataReader;
  exerciseCatalog: UlcTrainingBlockExerciseReader;
  vocabulary?:Pick<PostgresUlcExerciseOptionRepository,"list"|"withWriteLock">;
  /**
   * Opt-in P02-C: refuse every legacy/unattributed usage write.
   * Only the separate, owner-verified plan booking boundary can write.
   */
  usageWriteMode?: "legacy" | "verified-subject-only";
}): UlcTrainingBlockService {
  if (usageWriteMode !== "legacy" && usageWriteMode !== "verified-subject-only") {
    throw new UlcUnverifiedTrainingBlockUsageError();
  }
  async function listAudiences(
    organizationId: string,
  ): Promise<readonly UlcTrainingBlockAudience[]> {
    const snapshot = await masterdata.readOrganizationSnapshot(organizationId);
    return Object.freeze(
      snapshot.trainingGroups
        .filter(
          (group) =>
            group.organizationId === organizationId && group.isActive === true,
        )
        .map((group) => audienceFromGroup(group)),
    );
  }

  async function assertUpdatePrecondition(
    organizationId: string,
    blockId: string,
    expectedRevision: number,
  ): Promise<TrainingBlockSnapshot | undefined> {
    if (
      !Number.isSafeInteger(expectedRevision) ||
      expectedRevision < 1
    ) {
      throw new TrainingBlockValidationError(
        "Expected training block revision is invalid.",
      );
    }
    const current = await blocks.findCurrent(organizationId, blockId);
    if (current === undefined) return undefined;
    if (current.currentRevision !== expectedRevision) {
      throw new TrainingBlockConflictError(
        expectedRevision,
        current.currentRevision,
      );
    }
    if (!current.isActive) {
      throw new TrainingBlockInactiveError(
        current.id,
        current.currentRevision,
      );
    }
    return current;
  }

  async function withCategoryWriteLock<T>(org:string,operation:()=>Promise<T>):Promise<T>{
    return vocabulary ? await vocabulary.withWriteLock(org,async()=>operation()) : operation();
  }
  async function assertReferences(
    organizationId: string,
    input: CreateTrainingBlockDraftInput | UpdateTrainingBlockDraftInput,
    retainedCategory:string|null=null,
  ): Promise<void> {
    const draft = normalizeTrainingBlockDraft(input);
    if(vocabulary&&draft.category!==null){
      const categories=await vocabulary.list(organizationId);
      const match=categories.find(o=>o.kind==="category"&&o.key===draft.category);
      // UPDATE may retain the exact historical category, never choose
      // another inactive/deleted one or duplicate an inactive category.
      if((!match||!match.isActive)&&retainedCategory!==draft.category)
        throw new TrainingBlockValidationError("Training block category is unavailable.");
    }

    const [snapshot, catalogItems] = await Promise.all([
      masterdata.readOrganizationSnapshot(organizationId),
      exerciseCatalog.listItems(organizationId),
    ]);
    const activeAudienceIds = new Set(
      snapshot.trainingGroups
        .filter(
          (group) =>
            group.organizationId === organizationId &&
            group.isActive === true,
        )
        .map((group) => group.id),
    );
    for (const audienceId of draft.audienceIds) {
      if (!activeAudienceIds.has(audienceId)) {
        throw new UlcTrainingBlockReferenceError(
          "audience",
          audienceId,
        );
      }
    }

    const byId = new Map(
      catalogItems.map((exercise) => [exercise.id, exercise] as const),
    );
    for (const occurrence of draft.exercises) {
      const exercise = byId.get(occurrence.exerciseId);
      if (
        exercise === undefined ||
        exercise.organizationId !== organizationId ||
        exercise.isActive !== true
      ) {
        throw new UlcTrainingBlockReferenceError(
          "exercise",
          occurrence.exerciseId,
        );
      }
      validateParameterOverrides(occurrence, exercise);
    }
  }

  return Object.freeze({
    listAudiences,
    list(organizationId: string) {
      return blocks.list(organizationId);
    },
    listOverview(organizationId: string, principalId: string) {
      return blocks.listOverview(organizationId, principalId);
    },
    findCurrent(organizationId: string, blockId: string) {
      return blocks.findCurrent(organizationId, blockId);
    },
    findOverview(
      organizationId: string,
      principalId: string,
      blockId: string,
    ) {
      return blocks.findOverview(organizationId, principalId, blockId);
    },
    setFavorite(
      organizationId: string,
      principalId: string,
      blockId: string,
      favorite: boolean,
    ) {
      return blocks.setFavorite(
        organizationId,
        principalId,
        blockId,
        favorite,
      );
    },
    recordUsageOnce(
      organizationId: string,
      blockId: string,
      eventId: string,
      input: RecordTrainingBlockUsageInput,
    ) {
      if (usageWriteMode === "verified-subject-only") {
        // Fail before delegating to the old plan->blocks writer, even if the
        // request looks like a canonical training-plan event.
        throw new UlcUnverifiedTrainingBlockUsageError();
      }
      return blocks.recordUsageOnce(
        organizationId,
        blockId,
        eventId,
        input,
      );
    },
    async create(
      organizationId: string,
      input: CreateTrainingBlockDraftInput,
    ) {
      return withCategoryWriteLock(organizationId,async()=>{
        await assertReferences(organizationId, input);
        return blocks.create(organizationId, input);
      });
    },
    async duplicate(
      organizationId: string,
      blockId: string,
      input: DuplicateTrainingBlockInput = {},
    ) {
      return withCategoryWriteLock(organizationId,async()=>{
      const source = await blocks.findCurrent(organizationId, blockId);
      if (source === undefined) return undefined;
      await assertReferences(organizationId, {
        name: input.name ?? source.revision.name,
        audienceIds: source.revision.audienceIds,
        category: source.revision.category ?? null,
        durationMinutes: source.revision.durationMinutes,
        note: source.revision.note,
        exercises: source.revision.exercises.map((exercise) => ({
          exerciseId: exercise.exerciseId,
          ...(exercise.prescription && { prescription: exercise.prescription }),
          note: exercise.note,
          parameterOverrides: exercise.parameterOverrides.map((override) => ({
            key: override.key,
            value: override.value,
          })),
        })),
      });
      return blocks.duplicate(organizationId, blockId, input);
      });
    },
    async update(
      organizationId: string,
      blockId: string,
      expectedRevision: number,
      input: UpdateTrainingBlockDraftInput,
    ) {
      return withCategoryWriteLock(organizationId,async()=>{
      const previous = await assertUpdatePrecondition(
        organizationId,
        blockId,
        expectedRevision,
      );
      if (previous === undefined) return undefined;
      const retained = new Map(previous.revision.exercises.map(item => [item.itemId, item.prescription]));
      await assertReferences(
        organizationId,
        { ...input, exercises: (input.exercises ?? []).map(item => {
          const prescription = item.itemId && retained.get(item.itemId);
          return prescription ? { ...item, prescription } : item;
        }) },
        previous.revision.category ?? null,
      );
      return blocks.update(
        organizationId,
        blockId,
        expectedRevision,
        input,
      );
      });
    },
    deactivate(
      organizationId: string,
      blockId: string,
      expectedRevision: number,
    ) {
      return blocks.deactivate(organizationId, blockId, expectedRevision);
    },
    reactivate(
      organizationId: string,
      blockId: string,
      expectedRevision: number,
    ) {
      return blocks.reactivate(organizationId, blockId, expectedRevision);
    },
    deleteUnused(
      organizationId: string,
      blockId: string,
      expectedRevision: number,
    ) {
      return blocks.deleteUnused(organizationId, blockId, expectedRevision);
    },
    listRevisions(organizationId: string, blockId: string) {
      return blocks.listRevisions(organizationId, blockId);
    },
    findRevision(
      organizationId: string,
      blockId: string,
      revision: number,
    ) {
      return blocks.findRevision(organizationId, blockId, revision);
    },
    compareRevisions(
      organizationId: string,
      blockId: string,
      fromRevision: number,
      toRevision: number,
    ) {
      return blocks.compareRevisions(
        organizationId,
        blockId,
        fromRevision,
        toRevision,
      );
    },
  });
}

function validateParameterOverrides(
  occurrence: TrainingBlockExerciseDraft,
  exercise: ExerciseCatalogItem,
): void {
  const definitions = new Map(
    exercise.parameters.map((parameter) => [parameter.key, parameter] as const),
  );
  const overrides = new Map(
    occurrence.parameterOverrides.map((override) => [override.key, override.value] as const),
  );

  for (const override of occurrence.parameterOverrides) {
    const definition = definitions.get(override.key);
    if (definition === undefined) {
      if (
        override.key === "sets" ||
        override.key === "repetitions"
      ) {
        continue;
      }
      throw new UlcTrainingBlockParameterError(
        exercise.id,
        override.key,
        "unknown-key",
      );
    }
    validateParameterValue(exercise.id, definition, override.value);
  }

  for (const definition of exercise.parameters) {
    const rows = occurrence.prescription?.setDetails;
    if (rows && !overrides.has(definition.key) &&
        (definition.key === "repetitions" ||
          (definition.inputType === "number" && definition.key !== "sets" &&
            exercise.parameters.filter(p => p.inputType === "number" && p.unit === definition.unit &&
              p.key !== "sets" && p.key !== "repetitions").length === 1))) {
      const values = rows.map(row => definition.key === "repetitions" ? row.repetitions :
        (row.unit ?? "") === definition.unit ? row.amount : null);
      for (const value of values) if (value !== null) validateParameterValue(exercise.id, definition, value);
      if (values.every(value => value !== null)) continue;
    }
    if (
      definition.isRequired &&
      definition.defaultValue === null &&
      !overrides.has(definition.key)
    ) {
      throw new UlcTrainingBlockParameterError(
        exercise.id,
        definition.key,
        "required-value-missing",
      );
    }
  }
}

function validateParameterValue(
  exerciseId: string,
  definition: ExerciseCatalogParameter,
  value: string,
): void {
  if (definition.inputType !== "number") return;

  const numericValue = Number(value);
  if (!Number.isFinite(numericValue)) {
    throw new UlcTrainingBlockParameterError(
      exerciseId,
      definition.key,
      "invalid-number",
    );
  }
  if (definition.minValue !== null && numericValue < definition.minValue) {
    throw new UlcTrainingBlockParameterError(
      exerciseId,
      definition.key,
      "below-minimum",
    );
  }
  if (definition.maxValue !== null && numericValue > definition.maxValue) {
    throw new UlcTrainingBlockParameterError(
      exerciseId,
      definition.key,
      "above-maximum",
    );
  }
  if (
    definition.stepValue !== null &&
    !isStepAligned(
      numericValue,
      definition.minValue ?? 0,
      definition.stepValue,
    )
  ) {
    throw new UlcTrainingBlockParameterError(
      exerciseId,
      definition.key,
      "step-mismatch",
    );
  }
}

function isStepAligned(value: number, base: number, step: number): boolean {
  const quotient = (value - base) / step;
  const nearest = Math.round(quotient);
  const tolerance = Number.EPSILON * 16 * Math.max(1, Math.abs(quotient));
  return Math.abs(quotient - nearest) <= tolerance;
}

function audienceFromGroup(group: TrainingGroup): UlcTrainingBlockAudience {
  return Object.freeze({
    id: group.id,
    name: group.name,
    shortName: group.shortName,
  });
}
