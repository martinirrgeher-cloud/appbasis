import {
  ExerciseCatalogService,
  PostgresExerciseCatalogRepository,
  createExerciseCatalogDefinition,
  type ExerciseCatalogDuplicateCandidate,
  type ExerciseCatalogItem,
  type ExerciseCatalogPrivateMedia,
  type ExerciseCatalogRepository,
  type ExerciseCatalogPostgresClient,
  type ExerciseCatalogPostgresQueryClient,
  type ExerciseCatalogUsageEvent,
  type ExerciseCatalogUsageSummary,
  type RecordExerciseCatalogUsageInput,
  type RegisterExerciseCatalogPrivateMediaInput,
} from "@appbasis/exercise-catalog";

import {
  ULC_EXERCISE_CATEGORIES,
  ULC_EXERCISE_DIFFICULTIES,
  ULC_EXERCISE_PARAMETER_KEYS,
  createUlcExerciseCatalogItem,
  type CreateUlcExerciseCatalogItemInput,
  type UlcExerciseCatalogItem,
} from "./exercise-catalog-domain";
import {
  PostgresUlcExerciseCatalogRepository,
  UlcExerciseCatalogConflictError,
  UlcExerciseCatalogNotFoundError,
  type UlcExerciseCatalogRecord,
  type UlcExerciseCatalogSqlClient,
} from "./exercise-catalog-postgres";
import type { UlcExerciseCatalogRepository } from "./exercise-catalog-service";
import type { UlcExerciseOption } from "./exercise-catalog-options";

export type UlcExerciseCatalogRuntimeMode =
  | "legacy"
  | "legacy-read-writes-blocked"
  | "standard-module"
  | "standard-module-protected-preview"
  | "standard-module-protected-production";

export class UlcExerciseCatalogWriteQuiescedError extends Error {
  readonly code = "EXERCISE_CATALOG_WRITE_QUIESCED";

  constructor() {
    super("Exercise catalog source writes are quiesced for runtime cutover.");
    this.name = "UlcExerciseCatalogWriteQuiescedError";
  }
}

export function createUlcExerciseCatalogRuntimeRepository({
  mode,
  sql,
  vocabulary,
  catalogImportTransaction,
}: {
  readonly mode: UlcExerciseCatalogRuntimeMode;
  readonly sql: UlcExerciseCatalogSqlClient & ExerciseCatalogPostgresClient;
  readonly vocabulary?: {list(org:string):Promise<readonly UlcExerciseOption[]>};
  readonly catalogImportTransaction?: ExerciseCatalogPostgresQueryClient;
}): UlcExerciseCatalogRepository {
  if(catalogImportTransaction && mode!=="standard-module-protected-preview" && mode!=="standard-module-protected-production")
    throw new Error("Atomic import requires protected catalog mode.");
  if (mode === "legacy") {
    return new PostgresUlcExerciseCatalogRepository(sql);
  }
  if (mode === "legacy-read-writes-blocked") {
    return new QuiescedUlcExerciseCatalogRepository(
      new PostgresUlcExerciseCatalogRepository(sql),
    );
  }
  if (mode === "standard-module") {
    return new StandardModuleUlcExerciseCatalogRepository(
      new PostgresExerciseCatalogRepository(sql),
      vocabulary,
    );
  }
  if (mode === "standard-module-protected-preview" ||
      mode === "standard-module-protected-production") {
    // P2-A / P3-B opt-in: allow fenced personal favorites, but no legacy
    // unattributed usage. Verified subject usage has no HTTP writer yet.
    return new StandardModuleUlcExerciseCatalogRepository(
      new PostgresExerciseCatalogRepository(sql, {
        favoriteFenceMode: "require-catalog-erasure-marker",
        usageWriteMode: "require-explicit-subject",
        ...(catalogImportTransaction===undefined?{}:{catalogImportTransaction}),
      }),
      vocabulary,
    );
  }
  return unsupportedMode(mode);
}

export class QuiescedUlcExerciseCatalogRepository
  implements UlcExerciseCatalogRepository
{
  readonly #legacy: UlcExerciseCatalogRepository;

  constructor(legacy: UlcExerciseCatalogRepository) {
    this.#legacy = legacy;
  }

  list(
    organizationId: string,
    identityId: string,
  ): Promise<readonly UlcExerciseCatalogRecord[]> {
    return this.#legacy.list(organizationId, identityId);
  }

  read(
    organizationId: string,
    identityId: string,
    exerciseId: string,
  ): Promise<UlcExerciseCatalogRecord | null> {
    return this.#legacy.read(organizationId, identityId, exerciseId);
  }

  create(_item: UlcExerciseCatalogItem): Promise<void> {
    return quiesced();
  }

  update(_item: UlcExerciseCatalogItem): Promise<void> {
    return quiesced();
  }

  deactivate(
    _organizationId: string,
    _exerciseId: string,
  ): Promise<void> {
    return quiesced();
  }

  reactivate(
    _organizationId: string,
    _exerciseId: string,
  ): Promise<void> {
    return quiesced();
  }

  setFavorite(
    _organizationId: string,
    _identityId: string,
    _exerciseId: string,
    _favorite: boolean,
  ): Promise<void> {
    return quiesced();
  }

  findDuplicateCandidates(
    organizationId: string,
    input: CreateUlcExerciseCatalogItemInput,
    excludeExerciseId?: string | null,
  ): Promise<readonly ExerciseCatalogDuplicateCandidate[]> {
    return this.#legacy.findDuplicateCandidates(
      organizationId,
      input,
      excludeExerciseId,
    );
  }

  listUsageSummaries(
    organizationId: string,
  ): Promise<readonly ExerciseCatalogUsageSummary[]> {
    return this.#legacy.listUsageSummaries(organizationId);
  }

  listUsage(
    organizationId: string,
    exerciseId: string,
    limit?: number,
  ): Promise<readonly ExerciseCatalogUsageEvent[]> {
    return this.#legacy.listUsage(organizationId, exerciseId, limit);
  }

  recordUsage(
    _organizationId: string,
    _exerciseId: string,
    _input: RecordExerciseCatalogUsageInput,
  ): Promise<ExerciseCatalogUsageEvent | undefined> {
    return quiesced();
  }

  listPrivateMedia(
    organizationId: string,
    exerciseId: string,
  ): Promise<readonly ExerciseCatalogPrivateMedia[]> {
    return this.#legacy.listPrivateMedia(organizationId, exerciseId);
  }

  registerPrivateMedia(
    _organizationId: string,
    _exerciseId: string,
    _input: RegisterExerciseCatalogPrivateMediaInput,
  ): Promise<ExerciseCatalogPrivateMedia | undefined> {
    return quiesced();
  }

  requestPrivateMediaDeletion(
    _organizationId: string,
    _exerciseId: string,
    _mediaId: string,
  ): Promise<ExerciseCatalogPrivateMedia | undefined> {
    return quiesced();
  }

  completePrivateMediaDeletion(
    _organizationId: string,
    _exerciseId: string,
    _mediaId: string,
  ): Promise<boolean> {
    return quiesced();
  }
}

export class StandardModuleUlcExerciseCatalogRepository
  implements UlcExerciseCatalogRepository
{
  readonly #standard: ExerciseCatalogRepository;
  readonly #service: ExerciseCatalogService;
  readonly #vocabulary: {list(org:string):Promise<readonly UlcExerciseOption[]>} | undefined;

  constructor(standard: ExerciseCatalogRepository,
    vocabulary?: {list(org:string):Promise<readonly UlcExerciseOption[]>}) {
    this.#standard = standard;
    this.#vocabulary=vocabulary;
    this.#service = new ExerciseCatalogService({
      repository: standard,
      definition: createExerciseCatalogDefinition({
        categories: ULC_EXERCISE_CATEGORIES,
        difficulties: ULC_EXERCISE_DIFFICULTIES,
        parameterKeys: ULC_EXERCISE_PARAMETER_KEYS,
      }),
    });
  }

  async list(
    organizationId: string,
    identityId: string,
  ): Promise<readonly UlcExerciseCatalogRecord[]> {
    const snapshot = await this.#standard.listItemsWithFavorites(
      organizationId,
      identityId,
    );
    const favorites = new Set(snapshot.favoriteExerciseIds);
    return Object.freeze(
      snapshot.items.map((item) =>
        standardItemToUlcRecord(item, favorites.has(item.id)),
      ),
    );
  }

  async read(
    organizationId: string,
    identityId: string,
    exerciseId: string,
  ): Promise<UlcExerciseCatalogRecord | null> {
    const {item, isFavorite} = await this.#standard.findItemByIdWithFavorite(
      organizationId,
      identityId,
      exerciseId,
    );
    return item === undefined ? null : standardItemToUlcRecord(item, isFavorite);
  }

  async create(item: UlcExerciseCatalogItem): Promise<void> {
    try {
      await this.#standard.createItem(ulcItemToStandardItem(item));
    } catch (error) {
      throwTranslatedConflict(error);
    }
  }

  async update(item: UlcExerciseCatalogItem): Promise<void> {
    try {
      const updated = await this.#standard.updateItemFromCurrent(
        item.organizationId,
        item.id,
        (current) => {
          if (current.isActive !== true) {
            throw new UlcExerciseCatalogNotFoundError();
          }
          return ulcItemToStandardItem(item);
        },
      );
      if (updated === undefined) throw new UlcExerciseCatalogNotFoundError();
    } catch (error) {
      throwTranslatedConflict(error);
    }
  }

  async deactivate(
    organizationId: string,
    exerciseId: string,
  ): Promise<void> {
    const updated = await this.#standard.updateItemFromCurrent(
      organizationId,
      exerciseId,
      (current) => {
        if (current.isActive !== true) {
          throw new UlcExerciseCatalogNotFoundError();
        }
        return Object.freeze({ ...current, isActive: false });
      },
    );
    if (updated === undefined) throw new UlcExerciseCatalogNotFoundError();
  }

  async reactivate(
    organizationId: string,
    exerciseId: string,
  ): Promise<void> {
    const updated = await this.#standard.updateItemFromCurrent(
      organizationId,
      exerciseId,
      (current) => {
        if (current.isActive !== false) {
          throw new UlcExerciseCatalogNotFoundError();
        }
        return Object.freeze({ ...current, isActive: true });
      },
    );
    if (updated === undefined) throw new UlcExerciseCatalogNotFoundError();
  }

  async #serviceFor(organizationId:string):Promise<ExerciseCatalogService>{
    if(this.#vocabulary===undefined)return this.#service;
    const selected=await this.#vocabulary.list(organizationId);
    return new ExerciseCatalogService({
      repository:this.#standard,
      definition:createExerciseCatalogDefinition({
        categories:selected.filter(option=>option.kind==="category")
          .map(option=>({key:option.key,label:option.label})),
        difficulties:ULC_EXERCISE_DIFFICULTIES,
        parameterKeys:selected.filter(option=>option.kind==="parameter")
          .map(option=>option.key),
      }),
    });
  }

  async findDuplicateCandidates(
    organizationId: string,
    input: CreateUlcExerciseCatalogItemInput,
    excludeExerciseId?: string | null,
  ): Promise<readonly ExerciseCatalogDuplicateCandidate[]> {
    return (await this.#serviceFor(organizationId)).findDuplicateCandidates(
      organizationId,ulcInputToStandardInput(input),excludeExerciseId);
  }

  async listUsageSummaries(
    organizationId: string,
  ): Promise<readonly ExerciseCatalogUsageSummary[]> {
    return (await this.#serviceFor(organizationId)).listUsageSummaries(organizationId);
  }

  async listUsage(
    organizationId: string,
    exerciseId: string,
    limit?: number,
  ): Promise<readonly ExerciseCatalogUsageEvent[]> {
    return (await this.#serviceFor(organizationId)).listUsage(organizationId, exerciseId, limit);
  }

  async recordUsage(
    organizationId: string,
    exerciseId: string,
    input: RecordExerciseCatalogUsageInput,
  ): Promise<ExerciseCatalogUsageEvent | undefined> {
    return (await this.#serviceFor(organizationId)).recordUsage(organizationId, exerciseId, input);
  }

  async listPrivateMedia(
    organizationId: string,
    exerciseId: string,
  ): Promise<readonly ExerciseCatalogPrivateMedia[]> {
    return (await this.#serviceFor(organizationId)).listPrivateMedia(organizationId, exerciseId);
  }

  async registerPrivateMedia(
    organizationId: string,
    exerciseId: string,
    input: RegisterExerciseCatalogPrivateMediaInput,
  ): Promise<ExerciseCatalogPrivateMedia | undefined> {
    return (await this.#serviceFor(organizationId)).registerPrivateMedia(
      organizationId,
      exerciseId,
      input,
    );
  }

  async requestPrivateMediaDeletion(
    organizationId: string,
    exerciseId: string,
    mediaId: string,
  ): Promise<ExerciseCatalogPrivateMedia | undefined> {
    return (await this.#serviceFor(organizationId)).requestPrivateMediaDeletion(
      organizationId,
      exerciseId,
      mediaId,
    );
  }

  async completePrivateMediaDeletion(
    organizationId: string,
    exerciseId: string,
    mediaId: string,
  ): Promise<boolean> {
    return (await this.#serviceFor(organizationId)).completePrivateMediaDeletion(
      organizationId,
      exerciseId,
      mediaId,
    );
  }

  async setFavorite(
    organizationId: string,
    identityId: string,
    exerciseId: string,
    favorite: boolean,
  ): Promise<void> {
    const item = await this.#standard.findItemById(
      organizationId,
      exerciseId,
    );
    if (item === undefined) throw new UlcExerciseCatalogNotFoundError();
    await this.#standard.setFavorite(
      organizationId,
      identityId,
      exerciseId,
      favorite,
    );
  }
}

function ulcInputToStandardInput(
  input: CreateUlcExerciseCatalogItemInput,
) {
  const videoUrls =
    input.videoUrls ??
    (input.videoUrl === undefined || input.videoUrl === null
      ? []
      : [input.videoUrl]);
  const videoUrl =
    input.videoUrl === undefined ? videoUrls[0] ?? null : input.videoUrl;

  return {
    name: input.name,
    categoryKey: input.categoryKey,
    subcategory: input.subcategory ?? null,
    difficultyKey: input.difficultyKey ?? null,
    goal: input.goal ?? null,
    description: input.description ?? null,
    coachingCues: input.coachingCues ?? null,
    commonMistakes: input.commonMistakes ?? null,
    equipment: input.equipment ?? [],
    videoUrl,
    videoUrls,
    audienceIds: input.groupIds ?? [],
    similarExerciseIds: input.similarExerciseIds ?? [],
    parameters: input.parameters ?? [],
    isActive: input.isActive ?? true,
  };
}

function ulcItemToStandardItem(
  item: UlcExerciseCatalogItem,
): ExerciseCatalogItem {
  return Object.freeze({
    id: item.id,
    organizationId: item.organizationId,
    name: item.name,
    categoryKey: item.categoryKey,
    subcategory: item.subcategory,
    difficultyKey: item.difficultyKey,
    goal: item.goal,
    description: item.description,
    coachingCues: item.coachingCues,
    commonMistakes: item.commonMistakes,
    equipment: Object.freeze([...item.equipment]),
    videoUrl: item.videoUrl,
    videoUrls: Object.freeze([...item.videoUrls]),
    audienceIds: Object.freeze([...item.groupIds]),
    similarExerciseIds: Object.freeze([...item.similarExerciseIds]),
    parameters: Object.freeze(
      item.parameters.map((parameter) =>
        Object.freeze({ ...parameter }),
      ),
    ),
    isActive: item.isActive,
  });
}

function standardItemToUlcRecord(
  item: ExerciseCatalogItem,
  isFavorite: boolean,
): UlcExerciseCatalogRecord {
  const normalized = createUlcExerciseCatalogItem(
    {
      name: item.name,
      categoryKey: item.categoryKey as UlcExerciseCatalogItem["categoryKey"],
      subcategory: item.subcategory,
      difficultyKey:
        item.difficultyKey as UlcExerciseCatalogItem["difficultyKey"],
      goal: item.goal,
      description: item.description,
      coachingCues: item.coachingCues,
      commonMistakes: item.commonMistakes,
      equipment: item.equipment,
      videoUrl: item.videoUrl,
      videoUrls: item.videoUrls,
      groupIds: item.audienceIds,
      similarExerciseIds: item.similarExerciseIds,
      parameters: item.parameters.map((parameter) => ({
        key: parameter.key as UlcExerciseCatalogItem["parameters"][number]["key"],
        label: parameter.label,
        unit: parameter.unit,
        inputType: parameter.inputType,
        defaultValue: parameter.defaultValue,
        minValue: parameter.minValue,
        maxValue: parameter.maxValue,
        stepValue: parameter.stepValue,
        isRequired: parameter.isRequired,
        sortOrder: parameter.sortOrder,
      })),
      isActive: item.isActive,
    },
    {
      id: item.id,
      organizationId: item.organizationId,
      allowStoredDynamicOptions:true,
    },
  );
  return Object.freeze({ ...normalized, isFavorite });
}

function throwTranslatedConflict(error: unknown): never {
  if (error instanceof UlcExerciseCatalogNotFoundError) throw error;
  if (postgresErrorCode(error) === "23505") {
    throw new UlcExerciseCatalogConflictError();
  }
  throw error;
}

function postgresErrorCode(error: unknown): string | null {
  let current: unknown = error;
  for (let depth = 0; depth < 3; depth += 1) {
    if (
      current === null ||
      typeof current !== "object" ||
      Array.isArray(current)
    ) {
      return null;
    }
    const code = (current as { readonly code?: unknown }).code;
    if (typeof code === "string") return code;
    current = (current as { readonly cause?: unknown }).cause;
  }
  return null;
}

function quiesced(): Promise<never> {
  return Promise.reject(new UlcExerciseCatalogWriteQuiescedError());
}

function unsupportedMode(value: never): never {
  throw new Error(
    "Unsupported ULC exercise catalog runtime mode: " + String(value),
  );
}
