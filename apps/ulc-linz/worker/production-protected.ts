import { createGeneratedWorker } from "./index";
import {
  createGeneratedPostgresApplicationRuntime,
  type GeneratedPostgresApplicationRuntimeOptions,
} from "./postgres";

/**
 * Explicit, fail-closed ULC production runtime.
 *
 * This entrypoint is used only by the existing M6 private production
 * refresh workflow. Preview workers and the generic test worker retain
 * their original runtime choices.
 *
 * The flags opt in to SQL-backed guards already tested independently.
 * They are not a privacy policy, legal approval, or release authorization.
 */
export function protectedUlcProductionRuntimeOptions(
  options: GeneratedPostgresApplicationRuntimeOptions,
): GeneratedPostgresApplicationRuntimeOptions {
  // Private exercise media is not yet approved for production. Even if a
  // Cloudflare R2 binding is configured, uploads/downloads/deletions via the
  // regular HTTP routes remain unavailable until provider-level erasure and
  // privacy evidence have been explicitly approved in a separate change.
  //
  // Preview-only activation flags must never be inherited by production.
  const {
    exerciseCatalogMediaStore: _unapprovedMediaStore,
    registrationCalendarActivation: _previewCalendar,
    trainingSessionWriteGuardMode: _previewTrainingWriteGuard,
    ...productionOptions
  } = options;
  return Object.freeze({
    ...productionOptions,
    exerciseCatalogMediaStore: null,
    exerciseCatalogRuntimeMode: "standard-module-protected-production" as const,
    trainingBlockUsageMode: "protected-production-verified-subject" as const,
    trainingDocumentationRuntimeMode: "protected-production" as const,
    // The live HTTP caller supplies trustedActorIdentityId only from the
    // authenticated access result. The repository rechecks the current
    // trainer/admin principal, role, capability and group membership under
    // the same PostgreSQL transaction that writes the training.
    // Do not inherit Preview's caller-supplied mode; production always uses
    // this explicit fail-closed guard when the private entrypoint is refreshed.
    trainingSessionWriteGuardMode: "require-live-training-actor-transaction" as const,
  });
}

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
    return protectedUlcProductionRuntimeOptions(options);
  }
  if (options.baseURL !==
    "https://appbasis-ulc-linz.martin-irrgeher.workers.dev") {
    throw new Error("Unreviewed canonical ULC runtime target.");
  }
  const {
    exerciseCatalogMediaStore: _unapprovedMediaStore,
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

export function createProtectedUlcProductionWorker() {
  return createGeneratedWorker(
    (options: GeneratedPostgresApplicationRuntimeOptions) =>
      createGeneratedPostgresApplicationRuntime(
        protectedUlcCanonicalRuntimeOptions(options),
      ),
  );
}

export default createProtectedUlcProductionWorker();
