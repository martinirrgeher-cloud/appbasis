import { createGeneratedWorker } from "./index";
import { createGeneratedPostgresApplicationRuntime,
  type GeneratedPostgresApplicationRuntimeOptions } from "./postgres";
import { protectedUlcProductionRuntimeOptions } from "./production-protected";

/**
 * One compiled canonical Worker serves two strictly isolated bindings.
 * Runtime admission is target-specific; production's strict original policy
 * remains unchanged. Stage must never be treated as a Production database.
 */
export function protectedUlcCanonicalRuntimeOptions(
  options: GeneratedPostgresApplicationRuntimeOptions,
): GeneratedPostgresApplicationRuntimeOptions {
  if (options.baseURL ===
    "https://appbasis-ulc-linz-production.martin-irrgeher.workers.dev") {
    const {
      exerciseOptionsPreviewActivation: _unreviewedStageOptions,
      exerciseOptionsProductionActivation: _unreviewedProductionOptions,
      ...production
    } = protectedUlcProductionRuntimeOptions(options);
    // M6's historical Production entrypoint/69-table policy is untouched.
    // Only this separate canonical entrypoint activates the signed T54 70-
    // table role/DELETE-no-TRUNCATE admission for all protected modules.
    return Object.freeze({
      ...production,
      exerciseOptionsProductionActivation: "t54-verified-protected-production" as const,
    });
  }
  if (options.baseURL !==
    "https://appbasis-ulc-linz.martin-irrgeher.workers.dev") {
    throw new Error("Unreviewed canonical ULC runtime target.");
  }
  const {
    exerciseCatalogMediaStore: _unapprovedMediaStore,
    exerciseOptionsProductionActivation: _unreviewedProductionOptions,
    registrationCalendarActivation: _previewCalendar,
    trainingSessionWriteGuardMode: _requestedWriteMode,
    ...stageOptions
  } = options;
  return Object.freeze({
    ...stageOptions,
    exerciseCatalogMediaStore: null,
    exerciseCatalogRuntimeMode: "standard-module-protected-preview" as const,
    // Requires the actual 70-table Preview role, DELETE-but-not-TRUNCATE,
    // validated DB rights and all existing subject/erasure protections.
    exerciseOptionsPreviewActivation: "t54-verified-isolated-preview" as const,
    trainingBlockUsageMode: "isolated-preview-verified-subject" as const,
    // Same live actor guard as Production, different READ-ONLY Stage readiness.
    trainingDocumentationRuntimeMode: "protected-stage" as const,
    trainingSessionWriteGuardMode: "require-live-training-actor-transaction" as const,
  });
}


export function createCanonicalUlcWorker() {
  return createGeneratedWorker(
    (options: GeneratedPostgresApplicationRuntimeOptions) =>
      createGeneratedPostgresApplicationRuntime(
        protectedUlcCanonicalRuntimeOptions(options),
      ),
  );
}

export default createCanonicalUlcWorker();
