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
    // The historical T15 production-protected.ts blob must remain immutable.
    // Keep its Preview stripping, and add ONLY its already signed production
    // calendar option here in the single canonical target-specific adapter.
    // index.ts admits that option solely for the exact existing production
    // origin/bindings; Postgres independently verifies production role/guard.
    const requestedProductionCalendar = options.registrationCalendarActivation;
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
      ...(requestedProductionCalendar === "protected-production-v17"
        ? { registrationCalendarActivation: "protected-production-v17" as const }
        : {}),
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
    // Preserve ONLY the explicitly requested v17 Preview calendar activation
    // for the reviewed Stage origin. The HTTP env resolver requires the exact
    // Preview/app ID and the separate "enabled" flag, while Postgres validates
    // the Preview application role, tables, trigger and DML rights READ ONLY.
    // The historical T19 "t19-stage-protected" marker does NOT activate v17.
    // Production goes through protectedUlcProductionRuntimeOptions and always
    // strips this Preview-only option; no implicit defaults or fallback.
    ...(_previewCalendar === "isolated-preview-v17"
      ? { registrationCalendarActivation: "isolated-preview-v17" as const }
      : {}),
    trainingBlockUsageMode: "isolated-preview-verified-subject" as const,
    // Same live actor guard as Production, different READ-ONLY Stage readiness.
    trainingDocumentationRuntimeMode: "protected-stage" as const,
    trainingSessionWriteGuardMode: "require-live-training-actor-transaction" as const,
  });
}


/**
 * A version-bound canary: the first K04 Stage cutover passed a transient
 * old-version HTTP smoke. The old Worker has NO such route, and a response
 * from this new route proves the edge ran the reviewed canonical entrypoint.
 * Public Git commit hashes are not secrets. Never expose DB/secret bindings.
 */
export function createCanonicalUlcWorker() {
  const delegate=createGeneratedWorker(
    (options: GeneratedPostgresApplicationRuntimeOptions) =>
      createGeneratedPostgresApplicationRuntime(
        protectedUlcCanonicalRuntimeOptions(options),
      ),
    // B04 is a source-only preparation. No live effect without a separately
    // approved canonical Worker release; Stage keeps its existing phase gate.
    { enableProtectedProductionReadTiming: true },
  );
  return Object.freeze({
    async fetch(request:Request,env:unknown):Promise<Response> {
      const url=new URL(request.url);
      if(url.pathname!=="/api/health/canonical-build")
        return delegate.fetch(request,env);
      if(request.method!=="GET")
        return new Response(null,{status:405,headers:{"allow":"GET",
          "cache-control":"no-store"}});
      const vars=env!==null&&typeof env==="object"&&!Array.isArray(env)
        ? env as Record<string,unknown>:null;
      const sha=vars?.APPBASIS_BUILD_SHA;
      const origin=vars?.APPBASIS_BASE_URL;
      if(typeof sha!=="string"||!/^[a-f0-9]{40}$/.test(sha)||
        (origin!=="https://appbasis-ulc-linz.martin-irrgeher.workers.dev"&&
          origin!=="https://appbasis-ulc-linz-production.martin-irrgeher.workers.dev"))
        return Response.json({error:{code:"CANONICAL_BUILD_NOT_CONFIGURED"}},
          {status:503,headers:{"cache-control":"no-store"}});
      return Response.json({kind:"ulc-linz-k04-canonical",gitSha:sha},
        {headers:{"cache-control":"no-store",
          "x-content-type-options":"nosniff"}});
    },
  });
}

export default createCanonicalUlcWorker();
