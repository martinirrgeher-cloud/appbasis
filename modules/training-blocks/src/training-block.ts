export interface TrainingBlockParameterOverrideInput {
  readonly key: string;
  readonly value: string;
}

export interface TrainingBlockParameterOverride {
  readonly key: string;
  readonly value: string;
  readonly sortOrder: number;
}

export interface BlockPrescription {
  readonly name: string;
  readonly sets: string | null;
  readonly repetitions: string | null;
  readonly amount: string | null;
  readonly unit: string | null;
  readonly setDetails?: readonly Readonly<{
    repetitions: string | null; amount: string | null; unit: string | null;
  }>[];
}

function prescription(value: BlockPrescription): BlockPrescription {
  const invalid = () => { throw new TrainingBlockValidationError("Invalid block prescription."); };
  const values = (row: Omit<BlockPrescription, "sets" | "name">) => {
    if (!row || typeof row !== "object" || Array.isArray(row)) invalid();
    return Object.freeze({
      repetitions: optionalText(row.repetitions, "Repetitions", 80),
      amount: optionalText(row.amount, "Amount", 80),
      unit: optionalText(row.unit, "Unit", 80),
    });
  };
  const compact = values(value);
  const sets = optionalText(value.sets, "Sets", 80);
  const rows = value.setDetails;
  if (rows !== undefined && (!Array.isArray(rows) || rows.length < 1 || rows.length > 30 ||
      String(rows.length) !== sets || Object.values(compact).some(v => v !== null))) invalid();
  if (rows?.some(row => !row || (row.unit && !row.amount))) invalid();
  return Object.freeze({
    name: requiredText(value.name, "Exercise", 160), sets, ...compact,
    ...(rows && { setDetails: Object.freeze(rows.map(values)) }),
  });
}

export interface TrainingBlockExerciseInput {
  readonly prescription?: BlockPrescription;
  readonly exerciseId: string;
  readonly note?: string | null;
  readonly parameterOverrides?: readonly TrainingBlockParameterOverrideInput[];
}

export interface TrainingBlockExerciseDraft {
  readonly prescription?: BlockPrescription;
  readonly exerciseId: string;
  readonly note: string | null;
  readonly parameterOverrides: readonly TrainingBlockParameterOverride[];
  readonly sortOrder: number;
}

export interface CreateTrainingBlockDraftInput {
  readonly name: string;
  /**
   * Compatibility primary audience. New callers should prefer audienceIds.
   * When both are supplied, audienceId must equal the first audienceIds entry.
   */
  readonly audienceId?: string | null;
  readonly audienceIds?: readonly string[];
  readonly category?: string | null;
  readonly durationMinutes?: number | null;
  readonly note?: string | null;
  readonly exercises?: readonly TrainingBlockExerciseInput[];
}

export interface TrainingBlockDraft {
  readonly name: string;
  readonly audienceId: string | null;
  readonly audienceIds: readonly string[];
  readonly category: string | null;
  readonly durationMinutes: number | null;
  readonly note: string | null;
  readonly exercises: readonly TrainingBlockExerciseDraft[];
}

export class TrainingBlockValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TrainingBlockValidationError";
  }
}

export function normalizeTrainingBlockDraft(
  input: CreateTrainingBlockDraftInput,
): TrainingBlockDraft {
  if (!isRecord(input)) {
    throw new TrainingBlockValidationError(
      "Training block input must be an object.",
    );
  }

  const exercises = input.exercises ?? [];
  if (!Array.isArray(exercises) || exercises.length > 200) {
    throw new TrainingBlockValidationError(
      "Training block exercises must contain at most 200 entries.",
    );
  }

  const audiences = normalizeAudiences(input.audienceId, input.audienceIds);

  return Object.freeze({
    name: requiredText(input.name, "Training block name", 120),
    audienceId: audiences[0] ?? null,
    audienceIds: audiences,
    category: optionalText(input.category, "Training block category", 80),
    durationMinutes: optionalDuration(input.durationMinutes),
    note: optionalText(input.note, "Training block note", 3000),
    exercises: Object.freeze(
      exercises.map((exercise, index) =>
        normalizeExercise(exercise, index),
      ),
    ),
  });
}

function normalizeExercise(
  input: TrainingBlockExerciseInput,
  sortOrder: number,
): TrainingBlockExerciseDraft {
  if (!isRecord(input)) {
    throw new TrainingBlockValidationError(
      "Training block exercise must be an object.",
    );
  }

  const parameterOverrides = input.parameterOverrides ?? [];
  if (!Array.isArray(parameterOverrides) || parameterOverrides.length > 50) {
    throw new TrainingBlockValidationError(
      "Training block exercise parameter overrides must contain at most 50 entries.",
    );
  }

  const normalizedOverrides = parameterOverrides.map((override, index) =>
    normalizeParameterOverride(override, index),
  );
  const keys = normalizedOverrides.map((override) => override.key);
  if (new Set(keys).size !== keys.length) {
    throw new TrainingBlockValidationError(
      "Training block exercise contains a duplicate parameter override.",
    );
  }

  return Object.freeze({
    ...(input.prescription !== undefined && { prescription: prescription(input.prescription) }),
    exerciseId: requiredIdentifier(
      input.exerciseId,
      "Training block exercise id",
    ),
    note: optionalText(input.note, "Training block exercise note", 2000),
    parameterOverrides: Object.freeze(normalizedOverrides),
    sortOrder,
  });
}

function normalizeParameterOverride(
  input: TrainingBlockParameterOverrideInput,
  sortOrder: number,
): TrainingBlockParameterOverride {
  if (!isRecord(input)) {
    throw new TrainingBlockValidationError(
      "Training block parameter override must be an object.",
    );
  }
  return Object.freeze({
    key: requiredText(input.key, "Training block parameter key", 80),
    value: requiredText(input.value, "Training block parameter value", 500),
    sortOrder,
  });
}

function normalizeAudiences(
  compatibilityAudienceId: unknown,
  audienceIds: unknown,
): readonly string[] {
  const compatibility =
    compatibilityAudienceId === undefined
      ? undefined
      : optionalIdentifier(
          compatibilityAudienceId,
          "Training block audience",
        );

  if (audienceIds === undefined) {
    return Object.freeze(
      compatibility === undefined || compatibility === null
        ? []
        : [compatibility],
    );
  }
  if (!Array.isArray(audienceIds) || audienceIds.length > 100) {
    throw new TrainingBlockValidationError(
      "Training block audiences must contain at most 100 entries.",
    );
  }
  const normalized = audienceIds.map((value) =>
    requiredIdentifier(value, "Training block audience"),
  );
  if (new Set(normalized).size !== normalized.length) {
    throw new TrainingBlockValidationError(
      "Training block audiences contain a duplicate entry.",
    );
  }
  const primary = normalized[0] ?? null;
  if (
    compatibility !== undefined &&
    compatibility !== primary
  ) {
    throw new TrainingBlockValidationError(
      "Training block compatibility audience must match the first audience.",
    );
  }
  return Object.freeze(normalized);
}

function optionalDuration(value: unknown): number | null {
  if (value === undefined || value === null) return null;
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < 1 ||
    value > 2_147_483_647
  ) {
    throw new TrainingBlockValidationError(
      "Training block duration must be a positive whole number of minutes.",
    );
  }
  return value;
}

function optionalIdentifier(value: unknown, label: string): string | null {
  if (value === undefined || value === null) return null;
  return requiredIdentifier(value, label);
}

export function normalizeTrainingBlockIdentifier(
  value: unknown,
  label: string,
): string {
  return requiredIdentifier(value, label);
}

function requiredIdentifier(value: unknown, label: string): string {
  if (
    typeof value !== "string" ||
    !isPostgresTextCompatible(value) ||
    codePointLength(value) === 0 ||
    codePointLength(value) > 200 ||
    value.trim() !== value
  ) {
    throw new TrainingBlockValidationError(`${label} is invalid.`);
  }
  return value;
}

function requiredText(
  value: unknown,
  label: string,
  maximumLength: number,
): string {
  if (typeof value !== "string") {
    throw new TrainingBlockValidationError(`${label} must be text.`);
  }
  if (!isPostgresTextCompatible(value)) {
    throw new TrainingBlockValidationError(
      `${label} contains unsupported characters.`,
    );
  }
  const normalized = value.trim();
  const length = codePointLength(normalized);
  if (length === 0 || length > maximumLength) {
    throw new TrainingBlockValidationError(
      `${label} must contain between 1 and ${maximumLength} characters.`,
    );
  }
  return normalized;
}

function optionalText(
  value: unknown,
  label: string,
  maximumLength: number,
): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") {
    throw new TrainingBlockValidationError(`${label} must be text.`);
  }
  if (!isPostgresTextCompatible(value)) {
    throw new TrainingBlockValidationError(
      `${label} contains unsupported characters.`,
    );
  }
  const normalized = value.trim();
  const length = codePointLength(normalized);
  if (length === 0) return null;
  if (length > maximumLength) {
    throw new TrainingBlockValidationError(
      `${label} must contain at most ${maximumLength} characters.`,
    );
  }
  return normalized;
}

function codePointLength(value: string): number {
  return Array.from(value).length;
}

function isPostgresTextCompatible(value: string): boolean {
  if (value.includes("\0")) return false;

  for (let index = 0; index < value.length; index += 1) {
    const codeUnit = value.charCodeAt(index);

    if (codeUnit >= 0xd800 && codeUnit <= 0xdbff) {
      const nextCodeUnit = value.charCodeAt(index + 1);
      if (!(nextCodeUnit >= 0xdc00 && nextCodeUnit <= 0xdfff)) {
        return false;
      }
      index += 1;
      continue;
    }

    if (codeUnit >= 0xdc00 && codeUnit <= 0xdfff) {
      return false;
    }
  }

  return true;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}
