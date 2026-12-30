import { delegatedSubjectModule } from "./athlete-subject-module-http";
import { createScopedAthletePlanRuntime } from "./athlete-subject-runtime";
import { createScopedAthleteYouthRuntime } from "./athlete-youth-runtime";
import { createUnifiedMasterdataRuntime } from "./unified-masterdata-runtime";
import { PostgresUlcRegistrationCalendarRepository } from "./registration-calendar-postgres";
import { PostgresUlcExerciseOptionRepository } from "./exercise-catalog-options";
import { resolveBoundUnifiedModuleAccess } from "./athlete-module-delegation-postgres";
import { sharedModuleKey, type SharedModuleAccess } from "./athlete-shared-module-http";
import { createAthleteSharedModuleRuntime } from "./athlete-shared-module-runtime";
import { athleteDelegationAdminHttp } from "./athlete-module-delegation-http";
import { AthleteVideoAccessError } from "./athlete-videolab-access";
import {
  ATHLETE_CAPABILITIES,
  ATHLETES_IMPORT_MAX_FILE_BYTES,
  ATHLETES_XLSX_CONTENT_TYPE,
  AthletesImportApplyError,
  AthletesImportFileError,
  MasterdataValidationError,
  applyAthletesImportPreview,
  createAthletesImportPreviewToken,
  createAthletesWorkbook,
  previewAthletesImport,
  type AthletesExchangeMode,
} from "@appbasis/athletes";
import {
  ExerciseCatalogValidationError as StandardExerciseCatalogValidationError,
  ExerciseCatalogUsageSubjectRequiredError,
  ExerciseCatalogFavoriteDeletedError,
} from "@appbasis/exercise-catalog";
import {
  COUNTDOWN_CAPABILITIES,
  createCountdownTimeline,
  normalizeCountdownConfiguration,
} from "@appbasis/countdown";
import {
  TRAINING_BLOCK_CAPABILITIES,
  TrainingBlockConflictError,
  TrainingBlockInactiveError,
  TrainingBlockInUseError,
  TrainingBlockValidationError,
} from "@appbasis/training-blocks";
import { createIdentityHttpHandlers } from "@appbasis/identity/http";
import { can, principalId, capabilityId } from "@appbasis/permissions";
import roleDataScope from "./role-data-scope.json";

import { createGeneratedApp } from "./app";
import { attendanceWeekDates, isScheduledAttendanceDate, selectAttendanceCalendarDates } from "./attendance-calendar";
import { registrationCalendarHttpResponse, scopedRegistrationCalendarHttpResponse } from "./registration-calendar-http";
import { isUlcG04ProtectedProductionOrigin } from "./registration-calendar-activation";
import { UlcLinzAuthorizationDeniedError } from "./authorization";
import { UlcLinzCountdownAccessDeniedError } from "./countdown-access";
import type { UlcLinzExerciseCatalogAccessScope } from "./exercise-catalog-access";
import {
  UlcExerciseCatalogValidationError,
  type CreateUlcExerciseCatalogItemInput,
} from "./exercise-catalog-domain";
import {
  createUlcExerciseCatalogWorkbook,
  ULC_EXERCISE_CATALOG_XLSX_CONTENT_TYPE,
  type UlcExerciseCatalogExchangeMode,
} from "./exercise-catalog-exchange";
import { createUlcExerciseCatalogSingleSheetWorkbook } from "./exercise-catalog-single-sheet";
import {
  readUlcFilteredExportItemIds,
  selectUlcFilteredExportCatalog,
} from "./exercise-catalog-filtered-export";
import {
  ULC_EXERCISE_CATALOG_IMPORT_MAX_FILE_BYTES,
  UlcExerciseCatalogImportFileError,
  createUlcExerciseCatalogImportPreviewToken,
  previewUlcExerciseCatalogImport,
} from "./exercise-catalog-import";
import {
  UlcExerciseCatalogImportApplyError,
  applyUlcExerciseCatalogImportPreview,
} from "./exercise-catalog-import-apply";
import {
  normalizedPrivateVideoContentType,
  normalizedPrivateVideoFileName,
  privateExerciseVideoStorageKey,
  readUlcPrivateExerciseMediaWithScope,
  resolveUlcExerciseCatalogObjectStore,
  ULC_EXERCISE_CATALOG_PRIVATE_VIDEO_MAX_BYTES,
} from "./exercise-catalog-private-media";
import { deleteUlcPrivateExerciseMediaWithConfirmation } from "./exercise-catalog-media-delete-confirmed";
import {
  UlcExerciseCatalogConflictError,
  UlcExerciseCatalogNotFoundError,
} from "./exercise-catalog-postgres";
import { UlcExerciseCatalogWriteQuiescedError } from "./exercise-catalog-runtime";
import { UlcExerciseOptionConflictError } from "./exercise-catalog-options";
import { UlcExerciseCatalogGroupNotFoundError } from "./exercise-catalog-service";
import type { UlcLinzKindertrainingAccessScope } from "./kindertraining-access";
import {
  UlcKindertrainingNotFoundError,
} from "./kindertraining-service";
import {
  UlcSelfRegistrationModeError,
  UlcSelfRegistrationNotFoundError,
  UlcSelfRegistrationWindowError,
} from "./self-registration-service";
import {
  UlcTrainingBlockParameterError,
  UlcTrainingBlockReferenceError,
} from "./training-blocks-service";
import { trainingPlansHttpResponse } from "./training-plans-http";
import { trainingDocumentationHttpResponse } from "./training-documentation-http";
import type { UlcLinzU12AccessScope } from "./u12-access";
import type { UlcLinzU14AccessScope } from "./u14-access";
import { UlcU12NotFoundError } from "./u12-service";
import { UlcTrainingValidationError } from "./training-session-domain";
import type { UlcYouthContentItem } from "./training-content-catalog";
import {
  UlcYouthCategoryValidationError,
  UlcYouthCategoryConflictError,
  safeYouthTrainingArea,
} from "./youth-category-postgres";
import { UlcTrainingSessionConflictError } from "./training-session-postgres";
import { trainingWriteGuardHttpResponse } from "./training-write-http-error";
import { ulcWriteLockConflictHttpResponse } from "./write-lock-conflict-http";
import { pilotTrainingGuardPreflightCode, pilotTrainingWriteGuardActivation } from "./pilot-training-write-guard";
import { validateU12StatisticsDateRange } from "./u12-statistics-postgres";
import {
  UlcLinzTrainerIdentityConflictError,
  UlcLinzTrainerIdentityNotFoundError,
} from "./trainer-identity-postgres";
import {
  UlcLinzTrainerUserProvisioningConflictError,
  UlcLinzTrainerUserProvisioningNotFoundError,
} from "./trainer-user-provisioning";
import {
  UlcLinzAthleteUserProvisioningConflictError,
  UlcLinzAthleteUserProvisioningNotFoundError,
} from "./athlete-user-provisioning";
import { recordUlcLinzSecurityEvent } from "./security-events";
import { UlcUserAccessError } from "./user-admin-access";
import { activeRoleProfiles, roleProfileOptions, UlcRoleProfileError } from "./role-profile-catalog";
import { UlcFunctionaryProvisioningError } from "./functionary-user-provisioning";
import { UlcUserAccountError } from "./user-admin-accounts";
import type { VideoLabCatalogDraft } from "./videolab-postgres";
import { videoLabHttpResponse, videoLabPreflightResponse } from "./videolab-http";
import { withAp15ImportActor } from "./ap15-import-actor";
import { AP15_PATHS, ap15HttpResponse, ap15Ready } from "./ap15-http";
import { saveAp15GuardedExistingOption, saveAp15GuardedExistingVideo } from "./ap15-legacy-guard";
import { Ap15ReviewConflict } from "./ap15-review-postgres";
import { Ap15AccessDenied } from "./ap15-access";
import { assertIdentityActionAllowed } from "@appbasis/identity/access";
import { generatedUiResponse } from "./ui";
import {
  createGeneratedPostgresApplicationRuntime,
  createTrainingPlanOverviewReader,
  type GeneratedPostgresApplicationRuntime,
  type GeneratedPostgresApplicationRuntimeOptions,
} from "./postgres";

type GeneratedRuntimeFactory = (
  options: GeneratedPostgresApplicationRuntimeOptions,
) =>
  | GeneratedPostgresApplicationRuntime
  | PromiseLike<GeneratedPostgresApplicationRuntime>;

type WorkerErrorKind =
  | "UNEXPECTED_RUNTIME_ERROR"
  | "SECURITY_EVENT_FLUSH_ERROR"
  | "RUNTIME_CLOSE_ERROR";

const AUDIT_CORRELATION_HEADER = "x-appbasis-audit-correlation";
const AUDIT_CORRELATION_PROOF_HEADER = "x-appbasis-audit-proof";
const AUDIT_CORRELATION_PATTERN = /^[a-f0-9]{32}$/;
const AUDIT_CORRELATION_PROOF_PATTERN = /^[a-f0-9]{64}$/;


/** K03b: Preview-only request lifecycle timing. Fixed phase names and
 * bounded durations; no SQL, identities, paths, cookies or payload values. */
export function ulcP03ServerTimingResponse(
  response: Response,
  values: { initMs: number; handlerMs: number; finalizeMs: number; totalMs: number },
): Response {
  const valuesToPublish=[values.initMs,values.handlerMs,
    values.finalizeMs,values.totalMs];
  if(valuesToPublish.some(v=>!Number.isFinite(v)||v<0))return response;
  const duration=(v:number)=>String(Math.max(0,
    Math.min(120000,Math.round(v*10)/10)));
  const headers=new Headers(response.headers);
  headers.set("server-timing",
    ["ulc_init","ulc_handler","ulc_finalize","ulc_total"]
      .map((key,i)=>key+";dur="+duration(valuesToPublish[i]!))
      .join(", "));
  // P03 verified contract: preserve status, body, cookies/security headers;
  // never cache a protected Preview API response.
  headers.set("cache-control","private, no-store");
  return new Response(response.body,{
    status:response.status,statusText:response.statusText,headers,
  });
}

/** B04: optional protected Production GET timings, never implicit for generic Workers. */
export interface UlcB04WorkerTimingOptions {
  readonly enableProtectedProductionReadTiming?: boolean;
}

const ULC_B04_PRODUCTION_ORIGIN =
  "https://appbasis-ulc-linz-production.martin-irrgeher.workers.dev";
const ULC_B04_PRODUCTION_READ_PATHS = new Set([
  "/api/modules/countdown",
  "/api/modules/kids/session",
  "/api/modules/kindertraining/calendar",
  "/api/modules/exercise-catalog",
  "/api/modules/training-plans",
]);

/**
 * Compile-time opt-in from the canonical entrypoint AND runtime origin gate.
 * Production has no Preview APPBASIS_RUNTIME_ENVIRONMENT/APP_ID variables.
 * Only five fixed protected GET routes qualify; query strings, cookies,
 * parameters, identities and response content are never inspected or recorded.
 */
export function ulcB04ProductionTimingRequested(
  request: Request,
  env: unknown,
  optedIn: boolean,
): boolean {
  if (!optedIn || request.method !== "GET" || !isRecord(env)) return false;
  const url = new URL(request.url);
  return url.origin === ULC_B04_PRODUCTION_ORIGIN &&
    env.APPBASIS_BASE_URL === ULC_B04_PRODUCTION_ORIGIN &&
    env.APPBASIS_RUNTIME_ENVIRONMENT === undefined &&
    env.APPBASIS_GENERATED_APP_ID === undefined &&
    env.APPBASIS_REGISTRATION_CALENDAR_V17 === undefined &&
    ULC_B04_PRODUCTION_READ_PATHS.has(url.pathname);
}

/** Never reveal timings for denied/failed or cookie-setting responses. */
export function ulcB04ProductionTimingResponse(
  response: Response,
  values: { initMs: number; handlerMs: number; finalizeMs: number; totalMs: number },
): Response {
  if (response.status !== 200 ||
      !response.headers.get("content-type")?.includes("application/json") ||
      response.headers.has("set-cookie") ||
      response.headers.has("server-timing")) return response;
  return ulcP03ServerTimingResponse(response, values);
}

export function createGeneratedWorker(
  runtimeFactory: GeneratedRuntimeFactory =
    createGeneratedPostgresApplicationRuntime,
  timingOptions: UlcB04WorkerTimingOptions = {},
) {
  return Object.freeze({
    async fetch(request: Request, env: unknown): Promise<Response> {
      const url = new URL(request.url);
      const videoPreflight = videoLabPreflightResponse(request, url);
      if (videoPreflight !== null) return videoPreflight;
      const staticUiResponse = generatedUiResponse(request);
      if (staticUiResponse !== null) {
        return staticUiResponse;
      }
      if (url.pathname === "/api/health") {
        return Response.json({ status: "ok", appId: "ulc-linz" });
      }
      if (url.pathname === "/api/health/b3-guard-preflight") {
        // This deliberately has no mutation, database connection or secret
        // disclosure. It is available only in our isolated preview when
        // the real write guard is OFF; production returns 404.
        if (!isRecord(env) ||
            env.APPBASIS_RUNTIME_ENVIRONMENT !== "generated-preview-ulc-linz" ||
            env.APPBASIS_GENERATED_APP_ID !== "ulc-linz" ||
            env.APPBASIS_ULC_PILOT_TRAINING_WRITE_GUARD !== "disabled") {
          return new Response(null, { status: 404 });
        }
        if (request.method !== "GET") {
          return new Response(null, { status: 405 });
        }
        const app = isRecord(env.HYPERDRIVE)
          ? env.HYPERDRIVE.connectionString : null;
        const securityLog = isRecord(env.SECURITY_LOG_HYPERDRIVE)
          ? env.SECURITY_LOG_HYPERDRIVE.connectionString : null;
        const reasonCode = pilotTrainingGuardPreflightCode(env, app, securityLog);
        return Response.json({
          status: reasonCode === "READY" ? "ready" : "blocked",
          reasonCode,
        }, {
          headers: {
            "cache-control": "no-store",
            "x-content-type-options": "nosniff",
          },
        });
      }

      const runtimeOptions = runtimeConfiguration(env);
      if (runtimeOptions === null) {
        return Response.json(
          {
            error: {
              code: "RUNTIME_NOT_CONFIGURED",
              message: "The generated application runtime is not configured.",
            },
          },
          { status: 503 },
        );
      }

      // Only the dedicated ULC Stage Worker exposes phase headers.
      // Production and unrelated generated applications remain unchanged.
      const ulcP03TimingEnabled = isRecord(env) &&
        env.APPBASIS_RUNTIME_ENVIRONMENT === "generated-preview-ulc-linz" &&
        env.APPBASIS_GENERATED_APP_ID === "ulc-linz" &&
        url.pathname.startsWith("/api/") &&
        !url.pathname.startsWith("/api/health");
      const ulcB04TimingEnabled = ulcB04ProductionTimingRequested(
        request, env, timingOptions.enableProtectedProductionReadTiming === true,
      );
      const ulcLifecycleTimingEnabled = ulcP03TimingEnabled || ulcB04TimingEnabled;
      const ulcP03Start = ulcLifecycleTimingEnabled ? performance.now() : 0;
      let ulcP03InitEnd = ulcP03Start;
      let ulcP03Ready = false;
      let runtime: GeneratedPostgresApplicationRuntime | null = null;
      let response: Response;
      try {
        runtime = await runtimeFactory(runtimeOptions);
        if (ulcLifecycleTimingEnabled) {
          ulcP03Ready = true;
          ulcP03InitEnd = performance.now();
        }
        const delegatedShared=sharedModuleKey(url.pathname)&&runtime.athleteSharedModuleHttp
          ? await delegatedSharedModuleResponse(request,runtime,url):null;
        const delegatedSubject=delegatedShared===null&&delegatedSubjectModule(url.pathname,url.searchParams.get("area"))&&runtime.athleteSubjectModuleHttp
          ? await delegatedSubjectModuleResponse(request,runtime,url):null;
        if(delegatedSubject!==null) {
          response=delegatedSubject;
        } else if(delegatedShared!==null) {
          response=delegatedShared;
        } else if (AP15_PATHS.has(url.pathname)) {
          if (!runtime.ap15Sql) {
            response = Response.json({error:{code:"AP15_NOT_AVAILABLE"}},{status:503,headers:{"cache-control":"private, no-store"}});
          } else {
            const identityHttp=createIdentityHttpHandlers({identity:runtime.identity,secureCookies:url.protocol==="https:"});
            const current=await identityHttp.resolveCurrentIdentity(request);
            if(current instanceof Response) response=current;
            else {
              try {
                assertIdentityActionAllowed(current,"application");
                response=await ap15HttpResponse(request,url,runtime.ap15Sql,current.identity.identityId,runtime.exerciseCatalogOptions!==undefined);
              } catch(error) {
                if(isPasswordChangeRequiredError(error))response=identityHttp.identityErrorResponse(error);
                else throw error;
              }
            }
          }
        } else if (url.pathname.startsWith("/api/modules/videolab/")) {
          const activeRuntime = runtime;
          const identityHttp = createIdentityHttpHandlers({
            identity: runtime.identity,
            secureCookies: url.protocol === "https:",
          });
          response = await activeRuntime.athleteVideoLabHttp?.handle(request,url,()=>identityHttp.resolveCurrentIdentity(request)) ?? await videoLabHttpResponse(request, url, {
            ...(activeRuntime.videoLab === undefined ? {} : { repository: activeRuntime.videoLab }),
            authorize: (mode) => authorizeAthletesRequest(request, activeRuntime, url, mode),
            authorizeStatistics: (mode) => authorizeAthletesRequest(request, activeRuntime, url, mode, "videolab_statistics"),
            currentIdentity: () => identityHttp.resolveCurrentIdentity(request),
            ...(activeRuntime.ap15Sql===undefined?{}:{saveCatalog:async(org:string,expected:number,draft:VideoLabCatalogDraft)=>{
              if(!activeRuntime.videoLab)return Response.json({error:"UNAVAILABLE"},{status:503});
              if(!(await ap15Ready(activeRuntime.ap15Sql!)))return activeRuntime.videoLab.saveCatalog(org,expected,draft);
              const current=await identityHttp.resolveCurrentIdentity(request);
              if(current instanceof Response)return current;
              assertIdentityActionAllowed(current,"application");
              return saveAp15GuardedExistingVideo(activeRuntime.ap15Sql!,current.identity.identityId,org,expected,draft);
            }}),
            grantCanReadMasterdata: async (grant) => (!activeRuntime.athleteVideoLabHttp || await activeRuntime.athleteVideoLabHttp.staffGrant(grant)) && can(activeRuntime.permissions, {
              principalId: principalId(grant.identityId),
              capability: capabilityId(
                roleDataScope.principalPermissionMapping.capabilityNamespace +
                ":athletes:" + roleDataScope.principalPermissionMapping.viewAction,
              ),
            }),
            grantCanEditStatistics: async (grant) => (!activeRuntime.athleteVideoLabHttp || await activeRuntime.athleteVideoLabHttp.staffGrant(grant)) && can(activeRuntime.permissions, {
              principalId: principalId(grant.identityId),
              capability: capabilityId("ulc-linz:module:videolab_statistics:edit"),
            }),
          });
        } else if (url.pathname === "/api/modules/countdown") {
          response = await countdownModuleResponse(
            request,
            runtime,
            url,
            runtimeOptions.secret,
          );
        } else if (url.pathname === "/api/modules/countdown/plan") {
          response = await countdownPlanResponse(
            request,
            runtime,
            url,
            runtimeOptions.secret,
          );
        } else if (url.pathname === "/api/modules/exercise-catalog") {
          response = await exerciseCatalogModuleResponse(request, runtime, url);
        } else if (url.pathname === "/api/modules/exercise-catalog/options") {
          response = await exerciseCatalogOptionsHttpResponse(request,runtime,url,"catalog");
        } else if (
          url.pathname === "/api/modules/exercise-catalog/export.xlsx" ||
          url.pathname === "/api/modules/exercise-catalog/template.xlsx"
        ) {
          response = await exerciseCatalogWorkbookResponse(
            request,
            runtime,
            url,
            url.pathname.endsWith("/template.xlsx") ? "template" : "export",
          );
        } else if (
          url.pathname === "/api/modules/exercise-catalog/import-preview"
        ) {
          response = await exerciseCatalogImportPreviewResponse(
            request,
            runtime,
            url,
          );
        } else if (
          url.pathname === "/api/modules/exercise-catalog/import-apply"
        ) {
          response = await exerciseCatalogImportApplyResponse(
            request,
            runtime,
            url,
          );
        } else if (
          url.pathname === "/api/modules/exercise-catalog/duplicates"
        ) {
          response = await exerciseCatalogDuplicateResponse(
            request,
            runtime,
            url,
          );
        } else if (
          url.pathname.startsWith("/api/modules/exercise-catalog/")
        ) {
          response = await exerciseCatalogItemResponse(request, runtime, url);
        } else if (url.pathname === "/api/modules/training-blocks") {
          response = await trainingBlocksModuleResponse(request, runtime, url);
        } else if (
          url.pathname.startsWith("/api/modules/training-blocks/")
        ) {
          response = await trainingBlocksItemResponse(request, runtime, url);
        } else if (
          url.pathname === "/api/modules/training-plans" ||
          url.pathname.startsWith("/api/modules/training-plans/")
        ) {
          response = await trainingPlansHttpResponse(request, runtime, url);
        } else if (
          url.pathname === "/api/modules/training-documentation" ||
          url.pathname.startsWith("/api/modules/training-documentation/")
        ) {
          response = await trainingDocumentationHttpResponse(
            request,
            runtime,
            url,
          );
        } else if (url.pathname === "/api/modules/kindertraining") {
          response = await kindertrainingModuleResponse(request, runtime, url);
        } else if (url.pathname === "/api/modules/kindertraining/calendar") {
          response = await kindertrainingCalendarResponse(request, runtime, url);
        } else if (url.pathname === "/api/modules/kindertraining/sessions") {
          response = await kindertrainingWeekSessionsResponse(request,runtime,url);
        } else if (url.pathname === "/api/modules/kindertraining/session") {
          response = await kindertrainingSessionResponse(request, runtime, url);
        } else if (
          url.pathname === "/api/modules/kindertraining/registration" ||
          url.pathname === "/api/modules/kindertraining/registration/proxy"
        ) {
          response = await selfRegistrationResponse(request, runtime, url);
        } else if (url.pathname === "/api/modules/youth-categories") {
          response = await youthCategoriesResponse(request, runtime, url);
        } else if (url.pathname === "/api/modules/u12") {
          response = await u12ModuleResponse(request, runtime, url);
        } else if (url.pathname === "/api/modules/u12/session") {
          response = await u12SessionResponse(request, runtime, url);
        } else if (url.pathname === "/api/modules/u12/statistics") {
          response = await u12StatisticsResponse(request, runtime, url);
        } else if (/^\/api\/modules\/(u14|kids)(?:\/(?:session|statistics))?$/.test(url.pathname)) {
          response = await detailedYouthAreaResponse(request, runtime, url);
        } else if (url.pathname === "/api/auth/sign-out") {
          response = await identitySignOutResponse(request, runtime, url);
        } else if (url.pathname === "/api/admin/role-profiles") {
          response = await roleProfileCatalogResponse(request, runtime, url);
        } else if (url.pathname === "/api/admin/users") {
          response = await userAdminOverviewResponse(request, runtime, url);
        } else if (/^\/api\/admin\/users\/[^/]+\/role-change$/.test(url.pathname)) {
          response = await userRoleChangeResponse(request,runtime,url);
        } else if (/^\/api\/admin\/users\/[^/]+\/module-delegation$/.test(url.pathname)) {
          const delegationRuntime = runtime;
          const identityHttp = createIdentityHttpHandlers({identity: delegationRuntime.identity, secureCookies: url.protocol === "https:"});
          response = await athleteDelegationAdminHttp(request, url, {
            authorize: async () => {
              const current = await identityHttp.resolveCurrentIdentity(request);
              if (current instanceof Response) return current;
              try {
                const access=await delegationRuntime.trainerIdentityAccess.assertAdminAccess(current);
                if(await delegationRuntime.athleteModuleDelegation?.unifiedSchemaPresent())return Response.json({error:"USE_UNIFIED_ACCESS"},{status:409});
                return access;
              }
              catch (error) {
                if (isPasswordChangeRequiredError(error)) return identityHttp.identityErrorResponse(error);
                throw error;
              }
            },
            service: delegationRuntime.athleteModuleDelegation,
          });
        } else if (/^\/api\/admin\/users\/[^/]+\/videolab-access$/.test(url.pathname)) {
          response = await athleteVideoLabAdminResponse(request,runtime,url);
        } else if (/^\/api\/admin\/users\/[^/]+\/access$/.test(url.pathname)) {
          response = await userAdminAccessResponse(request, runtime, url);
        } else if (/^\/api\/admin\/users\/[^/]+\/(password-reset|status)$/.test(url.pathname)) {
          response = await userAdminAccountsResponse(request, runtime, url);
        } else if (url.pathname === "/api/admin/athlete-users") {
          response = await athleteUserAdminResponse(request, runtime, url);
        } else if (url.pathname === "/api/admin/trainer-users") {
          response = await trainerUserAdminResponse(request, runtime, url);
        } else if (url.pathname === "/api/admin/functionary-users") {
          response = await functionaryUserAdminResponse(request, runtime, url);
        } else if (url.pathname === "/api/admin/trainer-identities") {
          response = await trainerIdentityAdminResponse(request, runtime, url);
        } else if (url.pathname === "/api/modules/athletes") {
          response = await athletesModuleResponse(request, runtime, url);
        } else if (
          url.pathname === "/api/modules/athletes/export.xlsx" ||
          url.pathname === "/api/modules/athletes/template.xlsx"
        ) {
          response = await athletesWorkbookResponse(
            request,
            runtime,
            url,
            url.pathname.endsWith("/template.xlsx") ? "template" : "export",
          );
        } else if (
          url.pathname === "/api/modules/athletes/import-preview"
        ) {
          response = await athletesImportPreviewResponse(
            request,
            runtime,
            url,
          );
        } else if (
          url.pathname === "/api/modules/athletes/import-apply"
        ) {
          response = await athletesImportApplyResponse(
            request,
            runtime,
            url,
          );
        } else if (
          url.pathname === "/api/modules/attendance/registration-calendar/groups" ||
          url.pathname === "/api/modules/attendance/registration-calendar/exception"
        ) {
          const identityHttp = createIdentityHttpHandlers({
            identity: runtime.identity, secureCookies: url.protocol === "https:",
          });
          const current = await identityHttp.resolveCurrentIdentity(request);
          if (current instanceof Response) response = current;
          else {
            try {
              assertIdentityActionAllowed(current, "application");
              response = await scopedRegistrationCalendarHttpResponse(
                request, runtime, url, current.identity.identityId,current,
              );
            } catch (error) {
              if (!isPasswordChangeRequiredError(error)) throw error;
              response = identityHttp.identityErrorResponse(error);
            }
          }
        } else if (
          url.pathname === "/api/modules/athletes/registration-calendar" ||
          url.pathname === "/api/modules/athletes/registration-calendar/exception"
        ) {
          response = await registrationCalendarHttpResponse(
            request, runtime, url, authorizeAthletesRequest,
          );
        } else if (url.pathname === "/api/modules/athletes/masterdata") {
          response = await athletesMasterdataResponse(request, runtime, url);
        } else if (url.pathname === "/api/modules/athletes/masterdata/exercise-options") {
          response = await exerciseCatalogOptionsHttpResponse(request,runtime,url,"masterdata");
        } else if (
          url.pathname.startsWith("/api/modules/athletes/masterdata/")
        ) {
          response = await athletesMasterdataMutationResponse(
            request,
            runtime,
            url,
          );
        } else {
          const app = createGeneratedApp({
            identity: runtime.identity,
            secureCookies: url.protocol === "https:",
            securityEvents: runtime.securityEvents,
          });
          response = await app.fetch(request);
        }
      } catch {
        if (ulcLifecycleTimingEnabled && !ulcP03Ready) {
          ulcP03InitEnd = performance.now();
        }
        logWorkerError("generated_worker_request_failed", "UNEXPECTED_RUNTIME_ERROR");
        response = Response.json(
          {
            error: {
              code: "INTERNAL_ERROR",
              message: "The generated application request failed.",
            },
          },
          { status: 500 },
        );
      }

      const ulcP03HandlerEnd = ulcLifecycleTimingEnabled ? performance.now() : 0;
      if (runtime !== null) {
        await flushSecurityEventsSafely(runtime);
        await closeRuntimeSafely(runtime);
      }
      if (ulcLifecycleTimingEnabled) {
        const finished = performance.now();
        const timing = {
          initMs: ulcP03InitEnd - ulcP03Start,
          handlerMs: ulcP03Ready ? ulcP03HandlerEnd - ulcP03InitEnd : 0,
          finalizeMs: finished - ulcP03HandlerEnd,
          totalMs: finished - ulcP03Start,
        };
        response = ulcP03TimingEnabled
          ? ulcP03ServerTimingResponse(response, timing)
          : ulcB04ProductionTimingResponse(response, timing);
      }
      return response;
    },
  });
}

export default createGeneratedWorker();


class InvalidTrainingBlockRequestError extends Error {}

const TRAINING_BLOCK_DRAFT_FIELDS = Object.freeze([
  "name",
  "audienceId",
  "audienceIds",
  "category",
  "durationMinutes",
  "note",
  "exercises",
]);

async function delegatedSubjectModuleResponse(request:Request,runtime:GeneratedPostgresApplicationRuntime,url:URL):Promise<Response|null>{
  const identityHttp=createIdentityHttpHandlers({identity:runtime.identity,secureCookies:url.protocol==="https:"});
  const current=await identityHttp.resolveCurrentIdentity(request);
  if(current instanceof Response)return null;
  return runtime.athleteSubjectModuleHttp!.handle(request,url,current,async(tx,assignment,assertTarget,canEdit)=>{
    const organizationId=assignment.organizationId,actorPrincipalId=assignment.identityId;
    const deny=()=>{throw new UlcLinzAuthorizationDeniedError();};
    const identity=(candidate:typeof current)=>{if(candidate.identity.identityId!==actorPrincipalId||candidate.access!=="full")deny();};
    const baseAccess={organizationId,actorPrincipalId,canEdit};
    const accessService={
      async assertViewAccess(candidate:typeof current){identity(candidate);return baseAccess;},
      async assertEditAccess(candidate:typeof current){identity(candidate);if(!canEdit)deny();return baseAccess;},
    };
    if(assignment.moduleKey==="athletes"){
      const services=await createUnifiedMasterdataRuntime(tx,assignment,assertTarget,canEdit,!!runtime.ap15Sql,current);
      const scopedRuntime:GeneratedPostgresApplicationRuntime={...runtime,athleteMasterdata:services.athleteMasterdata,
        athletesAccess:{
          async assertViewAccess(candidate){identity(candidate);return {...baseAccess,canEdit:services.whole&&canEdit};},
          async assertEditAccess(candidate){identity(candidate);if(!services.whole||!canEdit)deny();return baseAccess;},
        },
        registrationCalendar:services.whole&&runtime.registrationCalendar?new PostgresUlcRegistrationCalendarRepository(tx):null,
      };
      if(services.groupMasterdata)scopedRuntime.groupMasterdata=services.groupMasterdata;else delete scopedRuntime.groupMasterdata;
      if(runtime.ap15Sql)scopedRuntime.ap15Sql=services.bound;
      if(runtime.exerciseCatalogOptions)scopedRuntime.exerciseCatalogOptions=new PostgresUlcExerciseOptionRepository(services.bound);
      const path=url.pathname;
      if(path==="/api/modules/athletes"){
        if(url.searchParams.size)return invalidAthletesMasterdata();
        return Response.json({module:{moduleId:"athletes",capabilities:ATHLETE_CAPABILITIES,optionsEnabled:services.whole&&!!runtime.exerciseCatalogOptions},
          access:{view:true,edit:services.whole&&canEdit,organizationId,groupOnly:!services.whole,
            ...(!services.whole&&canEdit?{groupEdit:true,groupIds:services.groupIds}:{})}},{headers:{"cache-control":"private, no-store"}});
      }
      if(path==="/api/modules/athletes/masterdata"){
        if(url.searchParams.size)return invalidAthletesMasterdata();
        return athletesMasterdataResponse(request,scopedRuntime,url);
      }
      if(path==="/api/modules/athletes/export.xlsx"||path==="/api/modules/athletes/template.xlsx"){
        if(!services.whole)deny();
        return athletesWorkbookResponse(request,scopedRuntime,url,path.endsWith("template.xlsx")?"template":"export");
      }
      if(path==="/api/modules/athletes/import-preview"||path==="/api/modules/athletes/import-apply"){
        if(!services.whole||!canEdit)deny();
        return path.endsWith("import-preview")?athletesImportPreviewResponse(request,scopedRuntime,url):athletesImportApplyResponse(request,scopedRuntime,url);
      }
      if(path==="/api/modules/athletes/registration-calendar"||path==="/api/modules/athletes/registration-calendar/exception"){
        if(!services.whole)deny();
        return registrationCalendarHttpResponse(request,scopedRuntime,url,authorizeAthletesRequest);
      }
      if(path==="/api/modules/athletes/masterdata/exercise-options"){
        if(!services.whole)deny();
        return exerciseCatalogOptionsHttpResponse(request,scopedRuntime,url,"masterdata");
      }
      if(AP15_PATHS.has(path)){
        if(!services.whole||!scopedRuntime.ap15Sql)deny();
        return ap15HttpResponse(request,url,services.bound,actorPrincipalId,scopedRuntime.exerciseCatalogOptions!==undefined);
      }
      return athletesMasterdataMutationResponse(request,scopedRuntime,url,true);
    }
    if(assignment.moduleKey==="training_planning"||assignment.moduleKey==="training_documentation"){
      const services=await createScopedAthletePlanRuntime(tx,assignment,assertTarget,canEdit,runtime.exerciseCatalogRuntimeMode,runtime.athleteVerifiedPlanUsage===true,createTrainingPlanOverviewReader(tx));
      if(assignment.moduleKey==="training_planning"&&url.pathname.endsWith("/exercise-options")){
        if([...url.searchParams.keys()].length)return Response.json({error:{code:"INVALID_INPUT"}},{status:400});
        return Response.json({module:{moduleId:"exercise_catalog"},access:{view:true},catalog:await services.exerciseCatalog.list(organizationId,actorPrincipalId)},{headers:{"cache-control":"private, no-store"}});
      }
      const noOtherModule={async assertViewAccess(){return deny();},async assertEditAccess(){return deny();}};
      let maySaveTemplate=false;
      let registrationGroups:readonly string[]=[];
      if(assignment.moduleKey==="training_planning"){
        try{
          const scope=await resolveBoundUnifiedModuleAccess(tx,current,organizationId,"training_blocks","edit");
          maySaveTemplate=canEdit&&scope.scope.kind==="shared";
        }catch(error){if(!(error instanceof UlcLinzAuthorizationDeniedError)&&!(error instanceof AthleteVideoAccessError&&error.code==="DENIED"))throw error;}
        try{
          const scope=await resolveBoundUnifiedModuleAccess(tx,current,organizationId,"irrgeher","view");
          if(scope.scope.kind==="groups"&&scope.scope.groupIds.includes("ulc-linz-irg"))registrationGroups=["ulc-linz-irg"];
        }catch(error){if(!(error instanceof UlcLinzAuthorizationDeniedError)&&!(error instanceof AthleteVideoAccessError&&error.code==="DENIED"))throw error;}
      }
      const blocksAccess={async assertViewAccess(candidate:typeof current){identity(candidate);if(!maySaveTemplate)deny();return baseAccess;},
        async assertEditAccess(candidate:typeof current){identity(candidate);if(!maySaveTemplate)deny();return baseAccess;}};
      const registrationAccess={async assertViewAccess(candidate:typeof current){identity(candidate);if(!registrationGroups.length)deny();return {...baseAccess,scope:"trainer" as const,trainerId:actorPrincipalId,groupIds:registrationGroups};},
        async assertEditAccess(){return deny();}};
      const scopedRuntime={...runtime,...services,trainingPlansAccess:accessService,
        trainingDocumentationAccess:{
          async assertViewAccess(candidate:typeof current){return {...await accessService.assertViewAccess(candidate),subjectId:null};},
          async assertEditAccess(candidate:typeof current){return {...await accessService.assertEditAccess(candidate),subjectId:null};},
        },kindertrainingAccess:registrationAccess,trainingBlocksAccess:blocksAccess,exerciseCatalogAccess:noOtherModule};
      if(assignment.moduleKey==="training_planning"){
        const response=await trainingPlansHttpResponse(request,scopedRuntime,url);
        if(response.ok&&request.method==="GET"&&url.pathname==="/api/modules/training-plans"){
          const payload=await response.json() as {module:{features:Record<string,boolean>}};
          payload.module.features.delegatedSubject=true;payload.module.features.blockTemplateSaveBack=maySaveTemplate;
          return Response.json(payload,{headers:{"cache-control":"private, no-store"}});
        }
        return response;
      }
      return trainingDocumentationHttpResponse(request,scopedRuntime,url);
    }
    const youth=await createScopedAthleteYouthRuntime(tx,assignment,assertTarget,canEdit,!!runtime.registrationCalendar);
    // Existing group-limited HTTP DTO; no trainer identity or role is granted.
    const groupAccess={organizationId,actorPrincipalId,scope:"trainer" as const,trainerId:actorPrincipalId,groupIds:youth.groupIds};
    const groupService={
      async assertViewAccess(candidate:typeof current){identity(candidate);return groupAccess;},
      async assertEditAccess(candidate:typeof current){identity(candidate);if(!canEdit||assignment.scope.kind==="own")deny();return groupAccess;},
    };
    const scopedRuntime={...runtime,kindertraining:youth.kindertraining,u12:youth.u12,u14:youth.u14,kids:youth.kids,
      u12Statistics:youth.u12Statistics,u14Statistics:youth.u14Statistics,kidsStatistics:youth.kidsStatistics,
      athleteMasterdata:{...runtime.athleteMasterdata,...youth.masterdata},registrationCalendar:youth.calendar,
      kindertrainingAccess:groupService,u12Access:groupService,u14Access:groupService,youthCategories:youth.categories};
    const youthResponse=async()=>{
    if(url.pathname==="/api/modules/youth-categories")return youthCategoriesResponse(request,scopedRuntime,url);
    if(assignment.moduleKey==="u14"||assignment.moduleKey==="kindertraining")return detailedYouthAreaResponse(request,scopedRuntime,url);
    if(assignment.moduleKey==="u12")return url.pathname.endsWith("/session")?u12SessionResponse(request,scopedRuntime,url):url.pathname.endsWith("/statistics")?u12StatisticsResponse(request,scopedRuntime,url):u12ModuleResponse(request,scopedRuntime,url);
    if(url.pathname.endsWith("/session"))return kindertrainingSessionResponse(request,scopedRuntime,url);
    if(url.pathname.endsWith("/sessions"))return kindertrainingWeekSessionsResponse(request,scopedRuntime,url);
    if(url.pathname.endsWith("/calendar"))return kindertrainingCalendarResponse(request,scopedRuntime,url);
    if(url.pathname==="/api/modules/kindertraining")return kindertrainingModuleResponse(request,scopedRuntime,url);
    return Response.json({error:{code:"ULC_ACCESS_DENIED"}},{status:403});
    };
    const response=await youthResponse();
    if(response.ok&&request.method==="GET"&&/^\/api\/modules\/(u12|u14|kids|kindertraining)$/.test(url.pathname)){
      const payload=await response.json() as {access:Record<string,unknown>};
      payload.access.edit=canEdit&&assignment.scope.kind!=="own";payload.access.delegatedSubject=true;
      return Response.json(payload,{headers:{"cache-control":"private, no-store"}});
    }
    return response;
  });
}

async function delegatedSharedModuleResponse(request:Request,runtime:GeneratedPostgresApplicationRuntime,url:URL):Promise<Response|null>{
  const identityHttp=createIdentityHttpHandlers({identity:runtime.identity,secureCookies:url.protocol==="https:"});
  const current=await identityHttp.resolveCurrentIdentity(request);
  if(current instanceof Response)return null;
  return runtime.athleteSharedModuleHttp!.handle(request,url,current,async(tx,route,access)=>{
    const services=await createAthleteSharedModuleRuntime(tx,access.organizationId,runtime.exerciseCatalogRuntimeMode);
    const scopedRuntime={...runtime,...services};
    if(route.moduleKey==="training_blocks")return route.operation==="overview"
      ? trainingBlocksModuleResponse(request,scopedRuntime,url,access):trainingBlocksItemResponse(request,scopedRuntime,url,access);
    switch(route.operation){
      case "overview":return exerciseCatalogModuleResponse(request,scopedRuntime,url,access);
      case "item":return exerciseCatalogItemResponse(request,scopedRuntime,url,access);
      case "duplicate-check":return exerciseCatalogDuplicateResponse(request,scopedRuntime,url,access);
      case "workbook":return exerciseCatalogWorkbookResponse(request,scopedRuntime,url,url.pathname.endsWith("/template.xlsx")?"template":"export",access);
    }
  });
}

async function trainingBlocksModuleResponse(
  request: Request,
  runtime: GeneratedPostgresApplicationRuntime,
  url: URL,
  delegatedAccess?: SharedModuleAccess,
): Promise<Response> {
  if (request.method !== "GET" && request.method !== "POST") {
    return methodNotAllowedFor("GET, POST", "training blocks");
  }
  if ([...url.searchParams.keys()].length !== 0) {
    return invalidTrainingBlockInput();
  }

  const action = request.method === "GET" ? "view" : "edit";
  const access = delegatedAccess ?? await authorizeTrainingBlocksRequest(
    request,
    runtime,
    url,
    action,
  );
  if (access instanceof Response) return access;

  try {
    if (request.method === "GET") {
      const [audiences, blocks] = await Promise.all([
        runtime.trainingBlocks.listAudiences(access.organizationId),
        runtime.trainingBlocks.listOverview(
          access.organizationId,
          access.actorPrincipalId,
        ),
      ]);
      return Response.json(
        {
          ...(delegatedAccess===undefined?{}:{catalog:await runtime.exerciseCatalog.list(access.organizationId,access.actorPrincipalId)}),
          module: {
            moduleId: "training_blocks",
            capabilities: TRAINING_BLOCK_CAPABILITIES,
            features: {
              autosave: true,
              revisions: true,
              revisionComparison: true,
              favorites: true,
              usageSummary: delegatedAccess===undefined,
              ...(delegatedAccess===undefined?{}:{delegatedShared:true}),
              duplicate: true,
              multipleAudiences: true,
            },
          },
          access: { view: true, edit: access.canEdit },
          audiences,
          blocks: blocks.map(trainingBlockClientOverview),
        },
        { headers: { "cache-control": "private, no-store" } },
      );
    }

    const input = await trainingBlockDraftBody(request, false);
    const block = await runtime.trainingBlocks.create(
      access.organizationId,
      input,
    );
    return Response.json(
      {
        block: trainingBlockClientOverview({
          block,
          isFavorite: false,
          usageCount: 0,
          lastUsedAt: null,
        }),
      },
      {
        status: 201,
        headers: { "cache-control": "private, no-store" },
      },
    );
  } catch (error) {
    return trainingBlockErrorResponse(error);
  }
}

async function trainingBlocksItemResponse(
  request: Request,
  runtime: GeneratedPostgresApplicationRuntime,
  url: URL,
  delegatedAccess?: SharedModuleAccess,
): Promise<Response> {
  const base = "/api/modules/training-blocks/";
  const route = url.pathname.slice(base.length);
  const detail = /^([^/]+)$/.exec(route);
  const update = /^([^/]+)\/update$/.exec(route);
  const duplicate = /^([^/]+)\/duplicate$/.exec(route);
  const deleteUnused = /^([^/]+)\/delete-unused$/.exec(route);
  const deactivate = /^([^/]+)\/deactivate$/.exec(route);
  const reactivate = /^([^/]+)\/reactivate$/.exec(route);
  const favorite = /^([^/]+)\/favorite$/.exec(route);
  const revisions = /^([^/]+)\/revisions$/.exec(route);
  const revision = /^([^/]+)\/revisions\/([1-9][0-9]*)$/.exec(route);
  const compare = /^([^/]+)\/compare$/.exec(route);

  let action: "view" | "edit";
  if (
    request.method === "GET" &&
    (detail !== null ||
      revisions !== null ||
      revision !== null ||
      compare !== null)
  ) {
    action = "view";
  } else if (
    request.method === "POST" &&
    (update !== null ||
      duplicate !== null ||
      deleteUnused !== null ||
      deactivate !== null ||
      reactivate !== null)
  ) {
    action = "edit";
  } else if (
    favorite !== null &&
    (request.method === "PUT" || request.method === "DELETE")
  ) {
    action = "view";
  } else {
    return methodNotAllowedFor("GET, POST, PUT, DELETE", "training block");
  }

  if (
    compare === null &&
    [...url.searchParams.keys()].length !== 0
  ) {
    return invalidTrainingBlockInput();
  }

  const access = delegatedAccess ?? await authorizeTrainingBlocksRequest(
    request,
    runtime,
    url,
    action,
  );
  if (access instanceof Response) return access;

  try {
    if (detail !== null) {
      const id = decodeTrainingBlockPathIdentifier(detail[1]);
      const block = await runtime.trainingBlocks.findOverview(
        access.organizationId,
        access.actorPrincipalId,
        id,
      );
      if (block === undefined) return trainingBlockNotFound();
      return Response.json(
        { block: trainingBlockClientOverview(block) },
        { headers: { "cache-control": "private, no-store" } },
      );
    }

    if (update !== null) {
      const id = decodeTrainingBlockPathIdentifier(update[1]);
      const body = await trainingBlockDraftBody(request, true);
      const expectedRevision = body.expectedRevision;
      const block = await runtime.trainingBlocks.update(
        access.organizationId,
        id,
        expectedRevision,
        body.input,
      );
      if (block === undefined) return trainingBlockNotFound();
      const overview = await runtime.trainingBlocks.findOverview(
        access.organizationId,
        access.actorPrincipalId,
        block.id,
      );
      if (overview === undefined) return trainingBlockNotFound();
      return Response.json(
        {
          block: trainingBlockClientOverview({
            block,
            isFavorite: overview.isFavorite,
            usageCount: overview.usageCount,
            lastUsedAt: overview.lastUsedAt,
          }),
        },
        { headers: { "cache-control": "private, no-store" } },
      );
    }

    if (duplicate !== null) {
      const id = decodeTrainingBlockPathIdentifier(duplicate[1]);
      const body = await trainingBlockJsonObject(request, ["name"], []);
      const name = body.name;
      if (name !== undefined && typeof name !== "string") {
        throw new InvalidTrainingBlockRequestError();
      }
      const block = await runtime.trainingBlocks.duplicate(
        access.organizationId,
        id,
        name === undefined ? {} : { name },
      );
      if (block === undefined) return trainingBlockNotFound();
      return Response.json(
        {
          block: trainingBlockClientOverview({
            block,
            isFavorite: false,
            usageCount: 0,
            lastUsedAt: null,
          }),
        },
        {
          status: 201,
          headers: { "cache-control": "private, no-store" },
        },
      );
    }

    if (deleteUnused !== null) {
      const id = decodeTrainingBlockPathIdentifier(deleteUnused[1]);
      const expectedRevision = await trainingBlockExpectedRevisionBody(request);
      const deleted = await runtime.trainingBlocks.deleteUnused(
        access.organizationId,
        id,
        expectedRevision,
      );
      if (!deleted) return trainingBlockNotFound();
      return Response.json(
        { deleted: true },
        {
          headers: { "cache-control": "private, no-store" },
        },
      );
    }

    if (deactivate !== null) {
      const id = decodeTrainingBlockPathIdentifier(deactivate[1]);
      const expectedRevision = await trainingBlockExpectedRevisionBody(request);
      const block = await runtime.trainingBlocks.deactivate(
        access.organizationId,
        id,
        expectedRevision,
      );
      if (block === undefined) return trainingBlockNotFound();
      const overview = await runtime.trainingBlocks.findOverview(
        access.organizationId,
        access.actorPrincipalId,
        block.id,
      );
      if (overview === undefined) return trainingBlockNotFound();
      return Response.json(
        {
          deactivated: true,
          block: trainingBlockClientOverview({
            block,
            isFavorite: overview.isFavorite,
            usageCount: overview.usageCount,
            lastUsedAt: overview.lastUsedAt,
          }),
        },
        { headers: { "cache-control": "private, no-store" } },
      );
    }

    if (reactivate !== null) {
      const id = decodeTrainingBlockPathIdentifier(reactivate[1]);
      const expectedRevision = await trainingBlockExpectedRevisionBody(request);
      const block = await runtime.trainingBlocks.reactivate(
        access.organizationId, id, expectedRevision,
      );
      if (block === undefined) return trainingBlockNotFound();
      const overview = await runtime.trainingBlocks.findOverview(
        access.organizationId, access.actorPrincipalId, block.id,
      );
      if (overview === undefined) return trainingBlockNotFound();
      return Response.json(
        {
          reactivated: true,
          block: trainingBlockClientOverview({
            block,
            isFavorite: overview.isFavorite,
            usageCount: overview.usageCount,
            lastUsedAt: overview.lastUsedAt,
          }),
        },
        { headers: { "cache-control": "private, no-store" } },
      );
    }

    if (favorite !== null) {
      const id = decodeTrainingBlockPathIdentifier(favorite[1]);
      const changed = await runtime.trainingBlocks.setFavorite(
        access.organizationId,
        access.actorPrincipalId,
        id,
        request.method === "PUT",
      );
      if (!changed) return trainingBlockNotFound();
      const overview = await runtime.trainingBlocks.findOverview(
        access.organizationId,
        access.actorPrincipalId,
        id,
      );
      if (overview === undefined) return trainingBlockNotFound();
      return Response.json(
        { block: trainingBlockClientOverview(overview) },
        { headers: { "cache-control": "private, no-store" } },
      );
    }

    if (revisions !== null) {
      const id = decodeTrainingBlockPathIdentifier(revisions[1]);
      const values = await runtime.trainingBlocks.listRevisions(
        access.organizationId,
        id,
      );
      return Response.json(
        { revisions: values.map(trainingBlockClientRevision) },
        { headers: { "cache-control": "private, no-store" } },
      );
    }

    if (revision !== null) {
      const id = decodeTrainingBlockPathIdentifier(revision[1]);
      const revisionNumber = Number(revision[2]);
      const value = await runtime.trainingBlocks.findRevision(
        access.organizationId,
        id,
        revisionNumber,
      );
      if (value === undefined) return trainingBlockNotFound();
      return Response.json(
        { revision: trainingBlockClientRevision(value) },
        { headers: { "cache-control": "private, no-store" } },
      );
    }

    if (compare !== null) {
      const allowed = new Set(["from", "to"]);
      if (
        [...url.searchParams.keys()].some((key) => !allowed.has(key)) ||
        url.searchParams.getAll("from").length !== 1 ||
        url.searchParams.getAll("to").length !== 1
      ) {
        return invalidTrainingBlockInput();
      }
      const id = decodeTrainingBlockPathIdentifier(compare[1]);
      const from = trainingBlockRevisionQuery(url.searchParams.get("from"));
      const to = trainingBlockRevisionQuery(url.searchParams.get("to"));
      const comparison = await runtime.trainingBlocks.compareRevisions(
        access.organizationId,
        id,
        from,
        to,
      );
      if (comparison === undefined) return trainingBlockNotFound();
      return Response.json(
        { comparison },
        { headers: { "cache-control": "private, no-store" } },
      );
    }

    return trainingBlockNotFound();
  } catch (error) {
    return trainingBlockErrorResponse(error);
  }
}

async function authorizeTrainingBlocksRequest(
  request: Request,
  runtime: GeneratedPostgresApplicationRuntime,
  url: URL,
  action: "view" | "edit",
): Promise<
  | Response
  | Readonly<{
      organizationId: string;
      actorPrincipalId: string;
      canEdit: boolean;
    }>
> {
  const identityHttp = createIdentityHttpHandlers({
    identity: runtime.identity,
    secureCookies: url.protocol === "https:",
  });
  const current = await identityHttp.resolveCurrentIdentity(request);
  if (current instanceof Response) {
    if (current.status >= 400) {
      recordUlcLinzSecurityEvent(runtime.securityEvents, {
        eventType: "authorization.denied",
        actorPrincipalId: null,
        organizationId: null,
        action,
        targetId: "training_blocks",
        reasonCode: "identity-access-denied",
      });
    }
    return current;
  }

  try {
    return action === "view"
      ? await runtime.trainingBlocksAccess.assertViewAccess(current)
      : await runtime.trainingBlocksAccess.assertEditAccess(current);
  } catch (error) {
    if (error instanceof UlcLinzAuthorizationDeniedError) {
      return Response.json(
        {
          error: {
            code: error.code,
            message: "Training block access denied.",
          },
        },
        { status: 403 },
      );
    }
    if (isPasswordChangeRequiredError(error)) {
      return identityHttp.identityErrorResponse(error);
    }
    throw error;
  }
}

async function trainingBlockDraftBody(
  request: Request,
  update: false,
): Promise<{
  name: string;
  audienceId?: string | null;
  audienceIds?: readonly string[];
  category?: string | null;
  durationMinutes?: number | null;
  note?: string | null;
  exercises?: readonly {
    exerciseId: string;
    note?: string | null;
    parameterOverrides?: readonly { key: string; value: string }[];
  }[];
}>;
async function trainingBlockDraftBody(
  request: Request,
  update: true,
): Promise<{
  expectedRevision: number;
  input: {
    name: string;
    audienceId?: string | null;
    category?: string | null;
    durationMinutes?: number | null;
    note?: string | null;
    exercises?: readonly {
      itemId?: string | null;
      exerciseId: string;
      note?: string | null;
      parameterOverrides?: readonly { key: string; value: string }[];
    }[];
  };
}>;
async function trainingBlockDraftBody(
  request: Request,
  update: boolean,
): Promise<unknown> {
  const allowed = update
    ? [...TRAINING_BLOCK_DRAFT_FIELDS, "expectedRevision"]
    : [...TRAINING_BLOCK_DRAFT_FIELDS];
  const body = await trainingBlockJsonObject(request, allowed);
  const expectedRevision = update
    ? requiredTrainingBlockRevision(body.expectedRevision)
    : null;

  const audienceIds = body.audienceIds;
  if (
    audienceIds !== undefined &&
    (!Array.isArray(audienceIds) ||
      audienceIds.some((value) => typeof value !== "string"))
  ) {
    throw new InvalidTrainingBlockRequestError();
  }

  const exercises = body.exercises;
  if (exercises !== undefined) {
    if (!Array.isArray(exercises)) {
      throw new InvalidTrainingBlockRequestError();
    }
    for (const exercise of exercises) {
      assertTrainingBlockExerciseInput(exercise, update);
    }
  }

  const input = {
    name: body.name as string,
    ...(body.audienceId === undefined
      ? {}
      : { audienceId: body.audienceId as string | null }),
    ...(audienceIds === undefined
      ? {}
      : { audienceIds: audienceIds as readonly string[] }),
    ...(body.category === undefined
      ? {}
      : { category: body.category as string | null }),
    ...(body.durationMinutes === undefined
      ? {}
      : { durationMinutes: body.durationMinutes as number | null }),
    ...(body.note === undefined
      ? {}
      : { note: body.note as string | null }),
    ...(exercises === undefined ? {} : { exercises }),
  };

  return update
    ? { expectedRevision, input }
    : input;
}

async function trainingBlockExpectedRevisionBody(
  request: Request,
): Promise<number> {
  const body = await trainingBlockJsonObject(
    request,
    ["expectedRevision"],
    ["expectedRevision"],
  );
  return requiredTrainingBlockRevision(body.expectedRevision);
}

async function trainingBlockJsonObject(
  request: Request,
  allowedFields: readonly string[],
  requiredFields: readonly string[] = ["name"],
): Promise<Record<string, unknown>> {
  let value: unknown;
  try {
    value = await request.json();
  } catch {
    throw new InvalidTrainingBlockRequestError();
  }
  if (
    value === null ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    Object.getPrototypeOf(value) !== Object.prototype
  ) {
    throw new InvalidTrainingBlockRequestError();
  }
  const body = value as Record<string, unknown>;
  if (
    Object.keys(body).some((key) => !allowedFields.includes(key)) ||
    requiredFields.some(
      (key) => !Object.prototype.hasOwnProperty.call(body, key),
    ) ||
    Object.getOwnPropertySymbols(body).length !== 0
  ) {
    throw new InvalidTrainingBlockRequestError();
  }
  return body;
}

function assertTrainingBlockExerciseInput(
  value: unknown,
  allowItemId: boolean,
): void {
  if (
    value === null ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    Object.getPrototypeOf(value) !== Object.prototype
  ) {
    throw new InvalidTrainingBlockRequestError();
  }
  const exercise = value as Record<string, unknown>;
  const allowed = allowItemId
    ? ["itemId", "exerciseId", "note", "parameterOverrides"]
    : ["exerciseId", "note", "parameterOverrides"];
  if (
    Object.keys(exercise).some((key) => !allowed.includes(key)) ||
    !Object.prototype.hasOwnProperty.call(exercise, "exerciseId") ||
    Object.getOwnPropertySymbols(exercise).length !== 0
  ) {
    throw new InvalidTrainingBlockRequestError();
  }

  if (exercise.parameterOverrides !== undefined) {
    if (!Array.isArray(exercise.parameterOverrides)) {
      throw new InvalidTrainingBlockRequestError();
    }
    for (const value of exercise.parameterOverrides) {
      if (
        value === null ||
        typeof value !== "object" ||
        Array.isArray(value) ||
        Object.getPrototypeOf(value) !== Object.prototype
      ) {
        throw new InvalidTrainingBlockRequestError();
      }
      const override = value as Record<string, unknown>;
      if (
        Object.keys(override).some(
          (key) => key !== "key" && key !== "value",
        ) ||
        !Object.prototype.hasOwnProperty.call(override, "key") ||
        !Object.prototype.hasOwnProperty.call(override, "value") ||
        Object.getOwnPropertySymbols(override).length !== 0
      ) {
        throw new InvalidTrainingBlockRequestError();
      }
    }
  }
}

function requiredTrainingBlockRevision(value: unknown): number {
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < 1
  ) {
    throw new InvalidTrainingBlockRequestError();
  }
  return value;
}

function trainingBlockRevisionQuery(value: string | null): number {
  if (value === null || !/^[1-9][0-9]*$/.test(value)) {
    throw new InvalidTrainingBlockRequestError();
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) {
    throw new InvalidTrainingBlockRequestError();
  }
  return parsed;
}

function decodeTrainingBlockPathIdentifier(
  value: string | undefined,
): string {
  if (value === undefined) throw new InvalidTrainingBlockRequestError();
  try {
    const decoded = decodeURIComponent(value);
    if (
      decoded.length === 0 ||
      decoded.length > 200 ||
      decoded.trim() !== decoded ||
      decoded.includes("/")
    ) {
      throw new InvalidTrainingBlockRequestError();
    }
    return decoded;
  } catch (error) {
    if (error instanceof InvalidTrainingBlockRequestError) throw error;
    throw new InvalidTrainingBlockRequestError();
  }
}

function trainingBlockClientSnapshot(block: {
  id: string;
  isActive: boolean;
  currentRevision: number;
  createdAt: string;
  updatedAt: string;
  revision: Parameters<typeof trainingBlockClientRevision>[0];
}) {
  return {
    id: block.id,
    isActive: block.isActive,
    currentRevision: block.currentRevision,
    createdAt: block.createdAt,
    updatedAt: block.updatedAt,
    revision: trainingBlockClientRevision(block.revision),
  };
}

function trainingBlockClientOverview(value: {
  block: Parameters<typeof trainingBlockClientSnapshot>[0];
  isFavorite: boolean;
  usageCount: number;
  lastUsedAt: string | null;
}) {
  return {
    ...trainingBlockClientSnapshot(value.block),
    isFavorite: value.isFavorite,
    usageCount: value.usageCount,
    lastUsedAt: value.lastUsedAt,
  };
}

function trainingBlockClientRevision(revision: {
  revision: number;
  name: string;
  audienceId: string | null;
  audienceIds: readonly string[];
  category?: string | null;
  durationMinutes: number | null;
  note: string | null;
  exercises: readonly unknown[];
  createdAt: string;
}) {
  return {
    revision: revision.revision,
    name: revision.name,
    audienceId: revision.audienceId,
    audienceIds: revision.audienceIds,
    category: revision.category ?? null,
    durationMinutes: revision.durationMinutes,
    note: revision.note,
    exercises: revision.exercises,
    createdAt: revision.createdAt,
  };
}

function trainingBlockErrorResponse(error: unknown): Response {
  const transient = ulcWriteLockConflictHttpResponse(error);
  if (transient !== null) return transient;
  if (error instanceof TrainingBlockConflictError) {
    return Response.json(
      {
        error: {
          code: "TRAINING_BLOCK_CONFLICT",
          message: "The training block changed since it was loaded.",
          expectedRevision: error.expectedRevision,
          currentRevision: error.currentRevision,
        },
      },
      { status: 409 },
    );
  }
  if (error instanceof TrainingBlockInUseError) {
    return Response.json(
      {
        error: {
          code: "TRAINING_BLOCK_IN_USE",
          message: "The training block is already in use.",
        },
      },
      { status: 409 },
    );
  }
  if (error instanceof TrainingBlockInactiveError) {
    return Response.json(
      {
        error: {
          code: "TRAINING_BLOCK_INACTIVE",
          message: "The training block is inactive.",
          currentRevision: error.currentRevision,
        },
      },
      { status: 409 },
    );
  }
  if (error instanceof UlcTrainingBlockReferenceError) {
    return Response.json(
      {
        error: {
          code: error.code,
          message: error.message,
          referenceType: error.referenceType,
          referenceId: error.referenceId,
        },
      },
      { status: 400 },
    );
  }
  if (error instanceof UlcTrainingBlockParameterError) {
    return Response.json(
      {
        error: {
          code: error.code,
          message: error.message,
          exerciseId: error.exerciseId,
          parameterKey: error.parameterKey,
          reason: error.reason,
        },
      },
      { status: 400 },
    );
  }
  if (
    error instanceof TrainingBlockValidationError ||
    error instanceof InvalidTrainingBlockRequestError
  ) {
    return invalidTrainingBlockInput();
  }
  throw error;
}

function invalidTrainingBlockInput(): Response {
  return Response.json(
    {
      error: {
        code: "INVALID_TRAINING_BLOCK",
        message: "The training block input is invalid.",
      },
    },
    { status: 400 },
  );
}

function trainingBlockNotFound(): Response {
  return Response.json(
    {
      error: {
        code: "TRAINING_BLOCK_NOT_FOUND",
        message: "The training block was not found.",
      },
    },
    { status: 404 },
  );
}

async function selfRegistrationResponse(
  request: Request,
  runtime: GeneratedPostgresApplicationRuntime,
  url: URL,
): Promise<Response> {
  if (request.method !== "GET" && request.method !== "POST") {
    return methodNotAllowedFor("GET, POST", "training self-registration");
  }
  const proxy = url.pathname === "/api/modules/kindertraining/registration/proxy";

  const identityHttp = createIdentityHttpHandlers({
    identity: runtime.identity,
    secureCookies: url.protocol === "https:",
  });
  const current = await identityHttp.resolveCurrentIdentity(request);
  if (current instanceof Response) {
    if (current.status >= 400) {
      recordUlcLinzSecurityEvent(runtime.securityEvents, {
        eventType: "authorization.denied",
        actorPrincipalId: null,
        organizationId: null,
        action: request.method === "GET" ? "view" : "edit",
        targetId: "kindertraining",
        reasonCode: "identity-access-denied",
      });
    }
    return current;
  }

  let access;
  try {
    access =
      request.method === "GET"
        ? await runtime.selfRegistrationAccess.assertViewAccess(current)
        : await runtime.selfRegistrationAccess.assertEditAccess(current);
  } catch (error) {
    if (error instanceof UlcLinzAuthorizationDeniedError) {
      return Response.json(
        {
          error: {
            code: error.code,
            message: "Training self-registration access denied.",
          },
        },
        {
          status: 403,
          headers: { "cache-control": "private, no-store" },
        },
      );
    }
    if (isPasswordChangeRequiredError(error)) {
      return identityHttp.identityErrorResponse(error);
    }
    throw error;
  }

  try {
    if (request.method === "GET") {
      if (proxy) {
        const { groupId, sessionDate } = selfRegistrationProxyQuery(url);
        const roster = await runtime.selfRegistration.listProxyOptions(
          access.organizationId, access.athleteId, groupId, sessionDate,
        );
        return Response.json(
          { roster: access.canEdit === false ? {...roster,canEdit:false} : roster },
          { headers: { "cache-control": "private, no-store" } },
        );
      }
      if (url.searchParams.has("weekStart")) {
        if ([...url.searchParams].length !== 1) throw new InvalidSelfRegistrationRequestError();
        const week = await runtime.selfRegistration.listWeek(
          access.organizationId, access.athleteId, url.searchParams.get("weekStart")!,
        );
        const payload = access.canEdit === false ? {...week,weeks:week.weeks.map(group=>({...group,days:group.days.map(day=>({...day,options:day.options.map(option=>({...option,registrationWindow:{...option.registrationWindow,mayEdit:false}}))}))}))} : week;
        return Response.json(payload, { headers: { "cache-control": "private, no-store" } });
      }
      const sessionDate = selfRegistrationQuery(url);
      const options = access.athleteId === null ? [] : await runtime.selfRegistration.listOptions(
        access.organizationId,
        access.athleteId,
        sessionDate,
      );
      return Response.json(
        { sessionDate, options },
        { headers: { "cache-control": "private, no-store" } },
      );
    }

    if ([...url.searchParams.keys()].length !== 0) {
      throw new InvalidSelfRegistrationRequestError();
    }
    const body = await selfRegistrationJsonBody(request, proxy);
    if (!proxy && access.athleteId === null) throw new InvalidSelfRegistrationRequestError();
    const option = proxy
      ? await runtime.selfRegistration.saveProxy(
          access.organizationId,
          access.athleteId,
          access.actorPrincipalId,
          { ...body, targetAthleteId: body.targetAthleteId as string },
        )
      : await runtime.selfRegistration.save(
          access.organizationId,
          access.athleteId!,
          access.actorPrincipalId,
          body,
        );
    return Response.json(
      { option },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch (error) {
    const transient = ulcWriteLockConflictHttpResponse(error);
    if (transient !== null) return transient;
    if (
      error instanceof InvalidSelfRegistrationRequestError ||
      error instanceof UlcTrainingValidationError
    ) {
      return Response.json(
        {
          error: {
            code: "INVALID_TRAINING_REGISTRATION",
            message: "The training registration input is invalid.",
          },
        },
        {
          status: 400,
          headers: { "cache-control": "private, no-store" },
        },
      );
    }
    if (error instanceof Error && "code" in error &&
        (error.code === "ULC_TRAINING_ACTOR_WRITE_BLOCKED" || error.code === "ULC_TRAINING_SCOPE_WRITE_BLOCKED")) {
      return Response.json({ error: { code: "REGISTRATION_ACCESS_DENIED" } },
        { status: 403, headers: { "cache-control": "private, no-store" } });
    }
    if (error instanceof UlcSelfRegistrationNotFoundError) {
      return Response.json(
        {
          error: {
            code: error.code,
            message: "The training registration target was not found.",
          },
        },
        {
          status: 404,
          headers: { "cache-control": "private, no-store" },
        },
      );
    }
    if (error instanceof UlcSelfRegistrationWindowError) {
      return Response.json(
        { error: {
          code: error.code,
          reason: error.reason,
          message: "Training registration is outside the configured calendar.",
        } },
        { status: 409, headers: { "cache-control": "private, no-store" } },
      );
    }
    if (error instanceof UlcSelfRegistrationModeError) {
      return Response.json(
        {
          error: {
            code: error.code,
            message: "Self-registration is disabled for this group.",
          },
        },
        {
          status: 409,
          headers: { "cache-control": "private, no-store" },
        },
      );
    }
    if (error instanceof UlcTrainingSessionConflictError) {
      return Response.json(
        {
          error: {
            code: "TRAINING_REGISTRATION_CONFLICT",
            message: "The training registration changed concurrently.",
          },
        },
        {
          status: 409,
          headers: { "cache-control": "private, no-store" },
        },
      );
    }
    throw error;
  }
}

class InvalidSelfRegistrationRequestError extends Error {}

function selfRegistrationQuery(url: URL): string {
  const keys = [...url.searchParams.keys()];
  if (
    keys.some((key) => key !== "sessionDate") ||
    url.searchParams.getAll("sessionDate").length !== 1
  ) {
    throw new InvalidSelfRegistrationRequestError();
  }
  const sessionDate = url.searchParams.get("sessionDate");
  if (
    typeof sessionDate !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(sessionDate)
  ) {
    throw new InvalidSelfRegistrationRequestError();
  }
  return sessionDate;
}

function selfRegistrationProxyQuery(url: URL): {
  groupId: string;
  sessionDate: string;
} {
  const keys = [...url.searchParams.keys()].sort();
  if (
    JSON.stringify(keys) !== JSON.stringify(["groupId", "sessionDate"]) ||
    url.searchParams.getAll("groupId").length !== 1 ||
    url.searchParams.getAll("sessionDate").length !== 1
  ) {
    throw new InvalidSelfRegistrationRequestError();
  }
  const groupId = url.searchParams.get("groupId");
  const sessionDate = url.searchParams.get("sessionDate");
  if (
    typeof groupId !== "string" ||
    groupId.length === 0 ||
    groupId.length > 200 ||
    groupId.trim() !== groupId ||
    typeof sessionDate !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(sessionDate)
  ) {
    throw new InvalidSelfRegistrationRequestError();
  }
  return { groupId, sessionDate };
}

async function selfRegistrationJsonBody(
  request: Request,
  proxy = false,
): Promise<{
  groupId: string;
  sessionDate: string;
  intention: "unknown" | "attending" | "not_attending" | "maybe";
  expectedRevision: number | null;
  targetAthleteId?: string;
  note?: string | null;
}> {
  let value: unknown;
  try {
    value = await request.json();
  } catch {
    throw new InvalidSelfRegistrationRequestError();
  }
  if (
    value === null ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    Object.getPrototypeOf(value) !== Object.prototype
  ) {
    throw new InvalidSelfRegistrationRequestError();
  }
  const body = value as Record<string, unknown>;
  const expectedKeys = [
    "expectedRevision",
    "groupId",
    "intention",
    "sessionDate",
    ...(proxy ? ["targetAthleteId"] : []),
    ...("note" in body ? ["note"] : []),
  ].sort();
  if (
    JSON.stringify(Object.keys(body).sort()) !== JSON.stringify(expectedKeys) ||
    Object.getOwnPropertySymbols(body).length !== 0 ||
    (proxy && (
      typeof body.targetAthleteId !== "string" ||
      body.targetAthleteId.length === 0 ||
      body.targetAthleteId.length > 200 ||
      body.targetAthleteId.trim() !== body.targetAthleteId
    )) ||
    ("note" in body && !(
      body.note === null ||
      (typeof body.note === "string" &&
       body.note.length <= 160 &&
       !/[\x00-\x1f\x7f]/.test(body.note))
    )) ||
    typeof body.groupId !== "string" ||
    body.groupId.length === 0 ||
    body.groupId.length > 200 ||
    body.groupId.trim() !== body.groupId ||
    typeof body.sessionDate !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(body.sessionDate) ||
    !["unknown", "attending", "not_attending", "maybe"].includes(
      String(body.intention),
    ) ||
    !(
      body.expectedRevision === null ||
      (Number.isSafeInteger(body.expectedRevision) &&
        Number(body.expectedRevision) >= 1)
    )
  ) {
    throw new InvalidSelfRegistrationRequestError();
  }
  return {
    groupId: body.groupId,
    sessionDate: body.sessionDate,
    ...(proxy ? { targetAthleteId: body.targetAthleteId as string } : {}),
    ...("note" in body ? { note: body.note as string | null } : {}),
    intention: body.intention as
      | "unknown"
      | "attending"
      | "not_attending"
      | "maybe",
    expectedRevision:
      body.expectedRevision === null
        ? null
        : Number(body.expectedRevision),
  };
}

async function kindertrainingModuleResponse(
  request: Request,
  runtime: GeneratedPostgresApplicationRuntime,
  url: URL,
): Promise<Response> {
  if (request.method !== "GET") {
    return methodNotAllowedFor("GET", "Kindertraining");
  }

  const access = await authorizeKindertrainingRequest(
    request,
    runtime,
    url,
    "view",
  );
  if (access instanceof Response) return access;

  const availableTrainingGroups = await runtime.kindertraining.listGroups(
    access.organizationId,
  );
  const trainingGroups =
    access.scope === "organization"
      ? availableTrainingGroups
      : availableTrainingGroups.filter((group) =>
          access.groupIds.includes(group.id),
        );

  return Response.json({
    module: {
      moduleId: "kindertraining",
    },
    access: {
      view: true,
    },
    trainingGroups,
  });
}

async function kindertrainingCalendarResponse(
  request: Request,
  runtime: GeneratedPostgresApplicationRuntime,
  url: URL,
): Promise<Response> {
  if (request.method !== "GET") {
    return methodNotAllowedFor("GET", "Kindertraining calendar");
  }
  const access = await authorizeKindertrainingRequest(request, runtime, url, "view");
  if (access instanceof Response) return access;
  const keys = [...url.searchParams.keys()];
  // The 8-week dropdown gets one server read instead of eight concurrent
  // independently authorized HTTP/DB round trips. Each navigation still
  // revalidates its chosen week via the original two-param endpoint.
  const batched = url.searchParams.has("weeks");
  if (keys.length !== (batched ? 3 : 2) ||
      keys.some(key => key !== "groupId" && key !== "weekStart" &&
        !(batched && key === "weeks")) ||
      url.searchParams.getAll("groupId").length !== 1 ||
      url.searchParams.getAll("weekStart").length !== 1 ||
      (batched && (url.searchParams.getAll("weeks").length !== 1 ||
        url.searchParams.get("weeks") !== "8"))) {
    return Response.json({ error: { code: "INVALID_ATTENDANCE_CALENDAR" } },
      { status: 400 });
  }
  const groupId = url.searchParams.get("groupId") || "";
  const weekStart = url.searchParams.get("weekStart") || "";
  const weekCount = batched ? 8 : 1;
  let weekStarts: string[];
  let weekDates: readonly string[];
  try {
    // Validate that the anchor is a genuine Monday before building any range.
    attendanceWeekDates(weekStart);
    const monday = new Date(weekStart + "T12:00:00.000Z");
    weekStarts = Array.from({ length: weekCount }, (_, index) => {
      const current = new Date(monday);
      current.setUTCDate(current.getUTCDate() + 7 * index);
      return current.toISOString().slice(0, 10);
    });
    weekDates = weekStarts.flatMap((start) => attendanceWeekDates(start));
  } catch {
    return Response.json({ error: { code: "INVALID_ATTENDANCE_CALENDAR" } },
      { status: 400 });
  }
  if (!groupId || groupId.trim() !== groupId || groupId.length > 200 ||
      !kindertrainingGroupAllowed(access, groupId)) {
    return kindertrainingGroupScopeDenied(runtime, access, "view");
  }
  // The caller's DB-backed permissions and group-scope checks have already
  // passed. Start the remaining independent read-only queries together; the
  // group-existence fence still runs before exposing any calendar payload.
  // Never reuse a previous user's group/calendar snapshot across requests.
  const calendar = runtime.registrationCalendar;
  const [groups, calendarSnapshot] = await Promise.all([
    runtime.kindertraining.listGroups(access.organizationId),
    calendar
      ? Promise.all([
          calendar.readRule(access.organizationId, groupId),
          // Preserve the original single-week contract; only the eight-week
          // dropdown can use the existing bounded range read.
          batched
            ? calendar.readRangeExceptions(access.organizationId, groupId, weekStart, weekCount)
            : calendar.readWeekExceptions(access.organizationId, groupId, weekStart),
        ])
      : Promise.resolve(null),
  ]);
  if (!groups.some(group => group.id === groupId)) {
    return kindertrainingGroupNotFound();
  }
  if (calendarSnapshot === null) {
    return Response.json({
      groupId, weekStart, dates: weekDates, calendarEnabled: false, weekdays: null,
      ...(batched ? { weekCount } : {}),
    }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  }
  const [rule, exceptions] = calendarSnapshot;
  const dates = weekStarts.flatMap((monday) =>
    selectAttendanceCalendarDates({
      weekStart: monday,
      weekdays: rule?.schedule.weekdays ?? null,
      exceptions: attendanceWeekDates(monday).map((date) => ({
        date,
        kind: exceptions.get(date)?.kind ?? null,
      })),
    }),
  );
  // Keep rule/exception checks server-authoritative; no cross-request caching.
  return Response.json({
    groupId, weekStart, dates,
    calendarEnabled: true,
    weekdays: rule?.schedule.weekdays ?? null,
    ...(batched ? { weekCount } : {}),
  }, {
    headers: { "Cache-Control": "private, no-store" },
  });
}

/**
 * Check Kids writes against the current DB-backed calendar (not the browser
 * option list). Existing historical sessions remain readable via GET, but new
 * writes to a newly cancelled/non-training day are rejected. With no active
 * v17 repository the prior unrestricted attendance behavior remains valid.
 */
async function kindertrainingScheduleAllowsDate(
  runtime: GeneratedPostgresApplicationRuntime,
  organizationId: string,
  groupId: string,
  sessionDate: string,
): Promise<boolean> {
  const calendar = runtime.registrationCalendar;
  if (!calendar) return true;
  // Every mutation checks the *current* database-backed rule/exception.
  // No browser cache or stale already-listed option can override this.
  const [rule, exception] = await Promise.all([
    calendar.readRule(organizationId, groupId),
    calendar.readException(organizationId, groupId, sessionDate),
  ]);
  return isScheduledAttendanceDate(
    sessionDate, rule?.schedule.weekdays ?? null, exception?.kind ?? null,
  );
}

function kindertrainingUnscheduledDayResponse(): Response {
  return Response.json({ error: { code: "TRAINING_DAY_NOT_SCHEDULED" } }, {
    status: 422, headers: { "Cache-Control": "private, no-store" },
  });
}

/** P04a: exact, bounded, ordered weekdays of one ISO-Monday week.
 * The caller still fetches the authoritative calendar separately.
 * This pure parser does not grant access or query any data. */
export function parseP04WeekSessionsQuery(url: URL): {
  groupId: string; weekStart: string; dates: string[];
} {
  const keys=[...url.searchParams.keys()];
  if (keys.length!==3 ||
    new Set(keys).size!==3 ||
    keys.some(key=>!["groupId","weekStart","sessionDates"].includes(key))) {
    throw new InvalidKindertrainingRequestError();
  }
  const groupId=url.searchParams.get("groupId")||"";
  const weekStart=url.searchParams.get("weekStart")||"";
  const raw=url.searchParams.get("sessionDates")||"";
  if (!groupId || groupId.length>200 || groupId.trim()!==groupId ||
    !raw || raw.length>76) throw new InvalidKindertrainingRequestError();
  let allowed: readonly string[];
  try { allowed=attendanceWeekDates(weekStart); }
  catch { throw new InvalidKindertrainingRequestError(); }
  const dates=raw.split(",");
  if (dates.length<1 || dates.length>7 ||
      dates.some(day=>day.length!==10)) {
    throw new InvalidKindertrainingRequestError();
  }
  let last=-1;
  for (const date of dates) {
    const index=allowed.indexOf(date);
    if (index<=last) throw new InvalidKindertrainingRequestError();
    last=index;
  }
  return {groupId,weekStart,dates};
}

/** One identity/permission check and one runtime for <=7 authorized
 * read-only daily snapshots. Individual failures stay individual; never
 * expose errors, unauthorized group IDs or partial response outside scope. */
async function kindertrainingWeekSessionsResponse(
  request: Request, runtime: GeneratedPostgresApplicationRuntime,
  url: URL,
): Promise<Response> {
  if (request.method!=="GET") {
    return methodNotAllowedFor("GET","Kindertraining week sessions");
  }
  const access=await authorizeKindertrainingRequest(request,runtime,url,"view");
  if (access instanceof Response) return access;
  let query: ReturnType<typeof parseP04WeekSessionsQuery>;
  try { query=parseP04WeekSessionsQuery(url); }
  catch { return invalidKindertrainingSession(); }
  if (!kindertrainingGroupAllowed(access,query.groupId)) {
    return kindertrainingGroupScopeDenied(runtime,access,"view");
  }
  const available=await runtime.kindertraining.listGroups(access.organizationId);
  if (!available.some(group=>group.id===query.groupId)) {
    return kindertrainingGroupNotFound();
  }
  // The service shares one request-local masterdata read across the week.
  // Stored sessions and revisions remain fresh and independent per day.
  const settled=await runtime.kindertraining.readWeekSnapshots(
    access.organizationId,query.groupId,query.dates);
  const days=settled.map((result,index)=>({
    sessionDate:query.dates[index],
    status:result.status==="fulfilled" ? "ok" : "unavailable",
    snapshot:result.status==="fulfilled" ? result.value : null,
  }));
  return Response.json({groupId:query.groupId,
    weekStart:query.weekStart,days},{
    headers:{"cache-control":"private, no-store"},
  });
}

async function kindertrainingSessionResponse(
  request: Request,
  runtime: GeneratedPostgresApplicationRuntime,
  url: URL,
): Promise<Response> {
  if (request.method !== "GET" && request.method !== "POST") {
    return methodNotAllowedFor("GET, POST", "Kindertraining");
  }

  const action = request.method === "GET" ? "view" : "edit";
  const access = await authorizeKindertrainingRequest(
    request,
    runtime,
    url,
    action,
  );
  if (access instanceof Response) return access;

  try {
    if (request.method === "GET") {
      const query = kindertrainingSessionQuery(url);
      if (!kindertrainingGroupAllowed(access, query.groupId)) {
        return kindertrainingGroupScopeDenied(runtime, access, action);
      }
      const snapshot = await runtime.kindertraining.readSnapshot(
        access.organizationId,
        query.groupId,
        query.sessionDate,
      );
      return Response.json({ snapshot });
    }

    const body = await kindertrainingJsonBody(request);
    if (!kindertrainingGroupAllowed(access, body.groupId as string)) {
      return kindertrainingGroupScopeDenied(runtime, access, action);
    }
    if (!(await kindertrainingScheduleAllowsDate(runtime, access.organizationId,
      body.groupId as string, body.sessionDate as string))) {
      return kindertrainingUnscheduledDayResponse();
    }
    const snapshot = await runtime.kindertraining.saveSession(
      access.organizationId,
      {
        groupId: body.groupId as string,
        sessionDate: body.sessionDate as string,
        ...(body.state === undefined
          ? {}
          : { state: body.state as "scheduled" | "cancelled" }),
        ...(body.note === undefined
          ? {}
          : { note: body.note as string | null }),
        expectedRevision: body.expectedRevision as string | null,
        attendance: body.attendance as Array<{
          athleteId: string;
          status: "open" | "present" | "excused" | "absent";
        }>,
      },
      access.actorPrincipalId,
    );
    return Response.json({ snapshot });
  } catch (error) {
    const blocked = trainingWriteGuardHttpResponse(error);
    if (blocked) return blocked;
    if (error instanceof UlcTrainingSessionConflictError) {
      return kindertrainingSessionConflict();
    }
    if (error instanceof UlcTrainingValidationError) {
      return invalidKindertrainingSession();
    }
    if (error instanceof InvalidKindertrainingRequestError) {
      return invalidKindertrainingSession();
    }
    if (error instanceof UlcKindertrainingNotFoundError) {
      return kindertrainingGroupNotFound();
    }
    throw error;
  }
}

async function authorizeKindertrainingRequest(
  request: Request,
  runtime: GeneratedPostgresApplicationRuntime,
  url: URL,
  action: "view" | "edit",
): Promise<Response | UlcLinzKindertrainingAccessScope> {
  const identityHttp = createIdentityHttpHandlers({
    identity: runtime.identity,
    secureCookies: url.protocol === "https:",
  });
  const current = await identityHttp.resolveCurrentIdentity(request);
  if (current instanceof Response) {
    if (current.status >= 400) {
      recordUlcLinzSecurityEvent(runtime.securityEvents, {
        eventType: "authorization.denied",
        actorPrincipalId: null,
        organizationId: null,
        action,
        targetId: "kindertraining",
        reasonCode: "identity-access-denied",
      });
    }
    return current;
  }

  try {
    return action === "view"
      ? await runtime.kindertrainingAccess.assertViewAccess(current)
      : await runtime.kindertrainingAccess.assertEditAccess(current);
  } catch (error) {
    if (error instanceof UlcLinzAuthorizationDeniedError) {
      return Response.json(
        {
          error: {
            code: error.code,
            message: "Kindertraining access denied.",
          },
        },
        { status: 403 },
      );
    }
    if (isPasswordChangeRequiredError(error)) {
      return identityHttp.identityErrorResponse(error);
    }
    throw error;
  }
}

function kindertrainingGroupAllowed(
  access: UlcLinzKindertrainingAccessScope,
  groupId: string,
): boolean {
  return access.scope === "organization" || access.groupIds.includes(groupId);
}

function kindertrainingGroupScopeDenied(
  runtime: GeneratedPostgresApplicationRuntime,
  access: UlcLinzKindertrainingAccessScope,
  action: "view" | "edit",
): Response {
  recordUlcLinzSecurityEvent(runtime.securityEvents, {
    eventType: "authorization.denied",
    actorPrincipalId: access.actorPrincipalId,
    organizationId: access.organizationId,
    action,
    targetId: "kindertraining",
    reasonCode: "scope-denied",
  });
  return kindertrainingGroupNotFound();
}

class InvalidKindertrainingRequestError extends Error {}

function kindertrainingSessionQuery(url: URL): {
  groupId: string;
  sessionDate: string;
} {
  const keys = [...url.searchParams.keys()];
  if (
    keys.some((key) => key !== "groupId" && key !== "sessionDate") ||
    url.searchParams.getAll("groupId").length !== 1 ||
    url.searchParams.getAll("sessionDate").length !== 1
  ) {
    throw new InvalidKindertrainingRequestError();
  }
  const groupId = url.searchParams.get("groupId");
  const sessionDate = url.searchParams.get("sessionDate");
  if (
    typeof groupId !== "string" ||
    groupId.length === 0 ||
    groupId.length > 200 ||
    groupId.trim() !== groupId ||
    typeof sessionDate !== "string"
  ) {
    throw new InvalidKindertrainingRequestError();
  }
  return { groupId, sessionDate };
}

async function kindertrainingJsonBody(
  request: Request,
): Promise<Record<string, unknown>> {
  let value: unknown;
  try {
    value = await request.json();
  } catch {
    throw new InvalidKindertrainingRequestError();
  }
  if (
    value === null ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    Object.getPrototypeOf(value) !== Object.prototype
  ) {
    throw new InvalidKindertrainingRequestError();
  }
  const body = value as Record<string, unknown>;
  const allowed = [
    "groupId",
    "sessionDate",
    "state",
    "note",
    "expectedRevision",
    "attendance",
  ];
  if (
    Object.keys(body).some((key) => !allowed.includes(key)) ||
    !Object.prototype.hasOwnProperty.call(body, "groupId") ||
    !Object.prototype.hasOwnProperty.call(body, "sessionDate") ||
    !Object.prototype.hasOwnProperty.call(body, "expectedRevision") ||
    !Object.prototype.hasOwnProperty.call(body, "attendance") ||
    Object.getOwnPropertySymbols(body).length !== 0 ||
    typeof body.groupId !== "string" ||
    body.groupId.length === 0 ||
    body.groupId.length > 200 ||
    body.groupId.trim() !== body.groupId ||
    !Array.isArray(body.attendance) ||
    !(
      body.expectedRevision === null ||
      (typeof body.expectedRevision === "string" &&
        /^\d+$/.test(body.expectedRevision) &&
        body.expectedRevision.length <= 20)
    )
  ) {
    throw new InvalidKindertrainingRequestError();
  }
  for (const entry of body.attendance) {
    if (
      entry === null ||
      typeof entry !== "object" ||
      Array.isArray(entry) ||
      Object.getPrototypeOf(entry) !== Object.prototype ||
      JSON.stringify(Object.keys(entry).sort()) !==
        JSON.stringify(["athleteId", "status"])
    ) {
      throw new InvalidKindertrainingRequestError();
    }
  }
  return body;
}

function invalidKindertrainingSession(): Response {
  return Response.json(
    {
      error: {
        code: "INVALID_TRAINING_SESSION",
        message: "The Kindertraining input is invalid.",
      },
    },
    { status: 400 },
  );
}

function kindertrainingSessionConflict(): Response {
  return Response.json(
    {
      error: {
        code: "TRAINING_SESSION_CONFLICT",
        message: "The training session changed since it was loaded.",
      },
    },
    { status: 409 },
  );
}

function kindertrainingGroupNotFound(): Response {
  return Response.json(
    {
      error: {
        code: "TRAINING_GROUP_NOT_FOUND",
        message: "The training group was not found.",
      },
    },
    { status: 404 },
  );
}

async function youthCategoriesResponse(
  request: Request,
  runtime: GeneratedPostgresApplicationRuntime,
  url: URL,
): Promise<Response> {
  if (!["GET", "POST", "PATCH"].includes(request.method)) {
    return methodNotAllowedFor("GET, POST, PATCH", "Youth categories");
  }
  // The area is always explicit, including for writes. A U12 trainer must not
  // silently receive access to the independent Kindertraining category catalog.
  let area;
  try {
    area = safeYouthTrainingArea(url.searchParams.get("area"));
  } catch {
    return Response.json({ error: { code: "INVALID_YOUTH_CATEGORY",
      message: "Unknown training area." } }, { status: 400 });
  }
  const editing = request.method !== "GET";
  const action = editing ? "edit" : "view";
  // Every category catalog uses its OWN module entitlement. In particular
  // U12 and Kindertraining grants cannot authorize the separate U14 catalog.
  const access = area === "kindertraining"
    ? await authorizeKindertrainingRequest(request, runtime, url, action)
    : area === "u14"
      ? await authorizeDetailedYouthArea(request, runtime, url, "u14", action)
      : await authorizeU12Request(request, runtime, url, action);
  if (access instanceof Response) return access;
  if (editing && access.scope !== "organization") {
    recordUlcLinzSecurityEvent(runtime.securityEvents, {
      eventType: "authorization.denied",
      actorPrincipalId: access.actorPrincipalId,
      organizationId: access.organizationId,
      action: "edit",
      targetId: "youth-categories",
      reasonCode: "scope-denied",
    });
    return Response.json({ error: { code: "YOUTH_CATEGORY_FORBIDDEN",
      message: "Only organization administrators can edit training categories." } },
      { status: 403 });
  }

  try {
    if (request.method === "GET") {
      const categories = await runtime.youthCategories.list(access.organizationId, area);
      return Response.json({ categories, canManage: access.scope === "organization" });
    }
    let value: unknown;
    try { value = await request.json(); } catch { throw new UlcYouthCategoryValidationError(); }
    if (value === null || typeof value !== "object" || Array.isArray(value) ||
        Object.getPrototypeOf(value) !== Object.prototype) {
      throw new UlcYouthCategoryValidationError();
    }
    const body = value as Record<string, unknown>;
    if (request.method === "POST") {
      if (JSON.stringify(Object.keys(body).sort()) !== '["label"]') {
        throw new UlcYouthCategoryValidationError();
      }
      const category = await runtime.youthCategories.create(access.organizationId, area, body.label as string);
      return Response.json({ category }, { status: 201 });
    }
    if (JSON.stringify(Object.keys(body).sort()) !==
        '["code","expectedRevision","isActive","label"]') {
      throw new UlcYouthCategoryValidationError();
    }
    const category = await runtime.youthCategories.update(
      access.organizationId,
      area,
      body.code as string,
      {
        label: body.label as string,
        isActive: body.isActive as boolean,
        expectedRevision: body.expectedRevision as number,
      },
    );
    return Response.json({ category });
  } catch (error) {
    if (error instanceof UlcYouthCategoryValidationError) {
      return Response.json({ error: { code: error.code, message: "Invalid category." } },
        { status: 400 });
    }
    if (error instanceof UlcYouthCategoryConflictError) {
      return Response.json({ error: { code: error.code,
        message: "Category was changed or already exists. Reload the list." } },
        { status: 409 });
    }
    throw error;
  }
}

type DetailedYouthAccess = UlcLinzU12AccessScope | UlcLinzU14AccessScope | UlcLinzKindertrainingAccessScope;

async function authorizeDetailedYouthArea(
  request: Request, runtime: GeneratedPostgresApplicationRuntime, url: URL,
  area: "u14" | "kids", action: "view" | "edit",
): Promise<Response | DetailedYouthAccess> {
  if (area === "kids") return authorizeKindertrainingRequest(request, runtime, url, action);
  if (!runtime.u14Access) {
    return Response.json({ error: { code: "U14_UNAVAILABLE" } }, { status: 503 });
  }
  const identityHttp = createIdentityHttpHandlers({
    identity: runtime.identity, secureCookies: url.protocol === "https:",
  });
  const current = await identityHttp.resolveCurrentIdentity(request);
  if (current instanceof Response) return current;
  try {
    return action === "view"
      ? await runtime.u14Access.assertViewAccess(current)
      : await runtime.u14Access.assertEditAccess(current);
  } catch (error) {
    if (error instanceof UlcLinzAuthorizationDeniedError) {
      recordUlcLinzSecurityEvent(runtime.securityEvents, {
        eventType: "authorization.denied",
        actorPrincipalId: current.identity.identityId,
        organizationId: null,
        action,
        targetId: "u14",
        reasonCode: "scope-denied",
      });
      return Response.json({ error: { code: "ULC_ACCESS_DENIED" } }, { status: 403 });
    }
    if (isPasswordChangeRequiredError(error)) {
      return identityHttp.identityErrorResponse(error);
    }
    throw error;
  }
}

async function detailedYouthAreaResponse(
  request: Request, runtime: GeneratedPostgresApplicationRuntime, url: URL,
): Promise<Response> {
  const pieces = url.pathname.split("/");
  const area = pieces[3] === "u14" ? "u14" : "kids";
  const subroute = pieces[4] ?? "";
  if (request.method !== "GET" && !(subroute === "session" && request.method === "POST")) {
    return methodNotAllowedFor(subroute === "session" ? "GET, POST" : "GET", area);
  }
  if (subroute === "statistics" && request.method !== "GET") {
    return methodNotAllowedFor("GET", "youth statistics");
  }
  const action = request.method === "POST" ? "edit" : "view";
  const access = await authorizeDetailedYouthArea(request, runtime, url, area, action);
  if (access instanceof Response) return access;
  const service = area === "u14" ? runtime.u14 : runtime.kids;
  if (!service) {
    return Response.json({ error: { code: "YOUTH_AREA_UNAVAILABLE" } }, { status: 503 });
  }
  const groupAllowed = (groupId: string) => access.scope === "organization" ||
    access.groupIds.includes(groupId);
  const scopedGroups = async () => {
    const available = await service.listGroups(access.organizationId);
    return available.filter((group) => groupAllowed(group.id));
  };
  try {
    if (!subroute) {
      if ([...url.searchParams.keys()].length > 0) throw new InvalidU12RequestError();
      return Response.json({
        module: { moduleId: area },
        access: { view: true },
        trainingGroups: await scopedGroups(),
      }, { headers: { "Cache-Control": "private, no-store" } });
    }
    if (subroute === "session") {
      if (request.method === "GET") {
        const query = u12SessionQuery(url);
        // ANW-05A: the Kids readSnapshot performs the exact active-group
        // membership + mapping fence on its one fresh masterdata snapshot.
        // Repeating scopedGroups() here used to execute that expensive read
        // again (including an unrelated legacy module mapping).
        // U14 keeps its existing separate scopedGroups() check unchanged.
        if (!groupAllowed(query.groupId) ||
            (area === "u14" &&
              !(await scopedGroups()).some((group) => group.id === query.groupId))) {
          return Response.json({ error: { code: "YOUTH_GROUP_NOT_FOUND" } }, { status: 404 });
        }
        const snapshot = await service.readSnapshot(
          access.organizationId, query.groupId, query.sessionDate,
        );
        const calendarCancelled = area === "u14" && runtime.scopedRegistrationCalendar
          ? (await runtime.registrationCalendar?.readException(
              access.organizationId, query.groupId, query.sessionDate))?.kind === "cancelled"
          : false;
        return Response.json({ snapshot: runtime.scopedRegistrationCalendar ? { ...snapshot, calendarCancelled } : snapshot },
          { headers: { "Cache-Control": "private, no-store" } });
      }
      const body = await u12JsonBody(request);
      const groupId = body.groupId as string;
      if (!groupAllowed(groupId) ||
          !(await scopedGroups()).some((group) => group.id === groupId)) {
        return Response.json({ error: { code: "YOUTH_GROUP_NOT_FOUND" } }, { status: 404 });
      }
      if (area === "kids" && !(await kindertrainingScheduleAllowsDate(
        runtime, access.organizationId, groupId, body.sessionDate as string,
      ))) {
        return kindertrainingUnscheduledDayResponse();
      }
      const snapshot = await service.saveSession(access.organizationId, {
        groupId,
        sessionDate: body.sessionDate as string,
        ...(body.state === undefined ? {} : { state: body.state as "scheduled" | "cancelled" }),
        ...(body.note === undefined ? {} : { note: body.note as string | null }),
        expectedRevision: body.expectedRevision as string | null,
        ...(body.contentTitles === undefined ? {} : { contentTitles: body.contentTitles as string[] }),
        ...(body.contentItems === undefined ? {} : { contentItems: body.contentItems as UlcYouthContentItem[] }),
        ...(body.trainerIds === undefined ? {} : { trainerIds: body.trainerIds as string[] }),
        attendance: body.attendance as Array<{
          athleteId: string; status: "open" | "present" | "excused" | "absent";
          contentSlots?: number[];
        }>,
      }, access.actorPrincipalId);
      return Response.json({ snapshot }, { headers: { "Cache-Control": "private, no-store" } });
    }
    const groupId = url.searchParams.get("groupId");
    const from = url.searchParams.get("from");
    const to = url.searchParams.get("to");
    if (!groupId || !from || !to || [...url.searchParams.keys()].some(
      (key) => !["groupId", "from", "to"].includes(key),
    )) throw new InvalidU12RequestError();
    const interval = validateU12StatisticsDateRange(from, to);
    if (!groupAllowed(groupId) ||
        !(await scopedGroups()).some((group) => group.id === groupId)) {
      return Response.json({ error: { code: "YOUTH_GROUP_NOT_FOUND" } }, { status: 404 });
    }
    const statistics = area === "u14" ? runtime.u14Statistics : runtime.kidsStatistics;
    if (!statistics) {
      return Response.json({ error: { code: "YOUTH_STATISTICS_UNAVAILABLE" } }, { status: 503 });
    }
    const masterdata = await runtime.athleteMasterdata.readOrganizationSnapshot(access.organizationId);
    const members = new Set(masterdata.athleteGroupMemberships.filter((membership) =>
      membership.organizationId === access.organizationId &&
      membership.groupId === groupId &&
      membership.startedOn <= interval.to &&
      (membership.endedOn === null || membership.endedOn >= interval.from),
    ).map((membership) => membership.athleteId));
    const roster = masterdata.athletes.filter((athlete) =>
      athlete.organizationId === access.organizationId && members.has(athlete.id),
    ).map((athlete) => ({
      athleteId: athlete.id, firstName: athlete.firstName, lastName: athlete.lastName,
    }));
    // Resolve names only for trainer IDs actually observed in the authorized
    // group/module/date-scoped roll-call. The report never enumerates all org trainers.
    const trainerRoster = masterdata.trainers
      .filter((trainer) => trainer.organizationId === access.organizationId)
      .map((trainer) => ({
        trainerId: trainer.id, firstName: trainer.firstName, lastName: trainer.lastName,
      }));
    const report = await statistics.read(
      access.organizationId, groupId, interval.from, interval.to, roster, trainerRoster,
    );
    return Response.json({ report }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const blocked = trainingWriteGuardHttpResponse(error);
    if (blocked) return blocked;
    if (error instanceof UlcTrainingSessionConflictError) return u12SessionConflict();
    if (error instanceof UlcU12NotFoundError) {
      return Response.json({ error: { code: "YOUTH_GROUP_NOT_FOUND" } }, { status: 404 });
    }
    if (error instanceof UlcTrainingValidationError || error instanceof InvalidU12RequestError) {
      return invalidU12Session();
    }
    throw error;
  }
}

async function u12ModuleResponse(
  request: Request,
  runtime: GeneratedPostgresApplicationRuntime,
  url: URL,
): Promise<Response> {
  if (request.method !== "GET") {
    return methodNotAllowedFor("GET", "U12");
  }

  const access = await authorizeU12Request(
    request,
    runtime,
    url,
    "view",
  );
  if (access instanceof Response) return access;

  const availableTrainingGroups = await runtime.u12.listGroups(
    access.organizationId,
  );
  const trainingGroups =
    access.scope === "organization"
      ? availableTrainingGroups
      : availableTrainingGroups.filter((group) =>
          access.groupIds.includes(group.id),
        );

  return Response.json({
    module: {
      moduleId: "u12",
    },
    access: {
      view: true,
    },
    trainingGroups,
  });
}

async function u12SessionResponse(
  request: Request,
  runtime: GeneratedPostgresApplicationRuntime,
  url: URL,
): Promise<Response> {
  if (request.method !== "GET" && request.method !== "POST") {
    return methodNotAllowedFor("GET, POST", "U12");
  }

  const action = request.method === "GET" ? "view" : "edit";
  const access = await authorizeU12Request(
    request,
    runtime,
    url,
    action,
  );
  if (access instanceof Response) return access;

  try {
    if (request.method === "GET") {
      const query = u12SessionQuery(url);
      if (!u12GroupAllowed(access, query.groupId)) {
        return u12GroupScopeDenied(runtime, access, action);
      }
      const snapshot = await runtime.u12.readSnapshot(
        access.organizationId,
        query.groupId,
        query.sessionDate,
      );
      const calendarCancelled = runtime.scopedRegistrationCalendar
        ? (await runtime.registrationCalendar?.readException(
            access.organizationId, query.groupId, query.sessionDate))?.kind === "cancelled"
        : false;
      return Response.json({ snapshot: runtime.scopedRegistrationCalendar ? { ...snapshot, calendarCancelled } : snapshot },
        { headers: { "Cache-Control": "private, no-store" } });
    }

    const body = await u12JsonBody(request);
    if (!u12GroupAllowed(access, body.groupId as string)) {
      return u12GroupScopeDenied(runtime, access, action);
    }
    const snapshot = await runtime.u12.saveSession(
      access.organizationId,
      {
        groupId: body.groupId as string,
        sessionDate: body.sessionDate as string,
        ...(body.state === undefined
          ? {}
          : { state: body.state as "scheduled" | "cancelled" }),
        ...(body.note === undefined
          ? {}
          : { note: body.note as string | null }),
        expectedRevision: body.expectedRevision as string | null,
        ...(body.contentTitles === undefined
          ? {} : { contentTitles: body.contentTitles as string[] }),
        ...(body.contentItems === undefined
          ? {} : { contentItems: body.contentItems as UlcYouthContentItem[] }),
        ...(body.trainerIds === undefined ? {} : { trainerIds: body.trainerIds as string[] }),
        attendance: body.attendance as Array<{
          athleteId: string;
          status: "open" | "present" | "excused" | "absent";
          contentSlots?: number[];
        }>,
      },
      access.actorPrincipalId,
    );
    return Response.json({ snapshot });
  } catch (error) {
    const blocked = trainingWriteGuardHttpResponse(error);
    if (blocked) return blocked;
    if (error instanceof UlcTrainingSessionConflictError) {
      return u12SessionConflict();
    }
    if (error instanceof UlcTrainingValidationError) {
      return invalidU12Session();
    }
    if (error instanceof InvalidU12RequestError) {
      return invalidU12Session();
    }
    if (error instanceof UlcU12NotFoundError) {
      return u12GroupNotFound();
    }
    throw error;
  }
}

async function u12StatisticsResponse(
  request: Request,
  runtime: GeneratedPostgresApplicationRuntime,
  url: URL,
): Promise<Response> {
  if (request.method !== "GET") return methodNotAllowedFor("GET", "U12 statistics");
  const access = await authorizeU12Request(request, runtime, url, "view");
  if (access instanceof Response) return access;
  const groupId = url.searchParams.get("groupId");
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");
  if (!groupId || !from || !to || [...url.searchParams.keys()].some(
    (key) => !["groupId", "from", "to"].includes(key),
  )) {
    return Response.json({ error: { code: "INVALID_U12_STATISTICS_RANGE" } }, { status: 400 });
  }
  try {
    const interval = validateU12StatisticsDateRange(from, to);
    const groups = await runtime.u12.listGroups(access.organizationId);
    if (!groups.some((group) => group.id === groupId) ||
        !u12GroupAllowed(access, groupId)) {
      return u12GroupScopeDenied(runtime, access, "view");
    }
    // Scope every name to athletes who belonged to the authorized U12 group
    // within the requested interval; never return organization-wide masterdata.
    const masterdata = await runtime.athleteMasterdata.readOrganizationSnapshot(
      access.organizationId,
    );
    const ids = new Set(masterdata.athleteGroupMemberships.filter((membership) =>
      membership.organizationId === access.organizationId &&
      membership.groupId === groupId &&
      membership.startedOn <= interval.to &&
      (membership.endedOn === null || membership.endedOn >= interval.from),
    ).map((membership) => membership.athleteId));
    const roster = masterdata.athletes
      .filter((athlete) => athlete.organizationId === access.organizationId &&
        ids.has(athlete.id))
      .map((athlete) => ({
        athleteId: athlete.id, firstName: athlete.firstName, lastName: athlete.lastName,
      }));
    if (!runtime.u12Statistics) {
      return Response.json({ error: { code: "U12_STATISTICS_UNAVAILABLE" } }, { status: 503 });
    }
    // Trainer names are mapped only after the read has selected the exact
    // authorized session roll-call; no organization-wide trainer list is returned.
    const trainerRoster = masterdata.trainers
      .filter((trainer) => trainer.organizationId === access.organizationId)
      .map((trainer) => ({
        trainerId: trainer.id, firstName: trainer.firstName, lastName: trainer.lastName,
      }));
    const report = await runtime.u12Statistics.read(
      access.organizationId, groupId, interval.from, interval.to, roster, trainerRoster,
    );
    return Response.json({ report }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof UlcTrainingValidationError) {
      return Response.json({ error: { code: "INVALID_U12_STATISTICS_RANGE" } }, { status: 400 });
    }
    throw error;
  }
}

async function authorizeU12Request(
  request: Request,
  runtime: GeneratedPostgresApplicationRuntime,
  url: URL,
  action: "view" | "edit",
): Promise<Response | UlcLinzU12AccessScope> {
  const identityHttp = createIdentityHttpHandlers({
    identity: runtime.identity,
    secureCookies: url.protocol === "https:",
  });
  const current = await identityHttp.resolveCurrentIdentity(request);
  if (current instanceof Response) {
    if (current.status >= 400) {
      recordUlcLinzSecurityEvent(runtime.securityEvents, {
        eventType: "authorization.denied",
        actorPrincipalId: null,
        organizationId: null,
        action,
        targetId: "u12",
        reasonCode: "identity-access-denied",
      });
    }
    return current;
  }

  try {
    return action === "view"
      ? await runtime.u12Access.assertViewAccess(current)
      : await runtime.u12Access.assertEditAccess(current);
  } catch (error) {
    if (error instanceof UlcLinzAuthorizationDeniedError) {
      return Response.json(
        {
          error: {
            code: error.code,
            message: "U12 access denied.",
          },
        },
        { status: 403 },
      );
    }
    if (isPasswordChangeRequiredError(error)) {
      return identityHttp.identityErrorResponse(error);
    }
    throw error;
  }
}

function u12GroupAllowed(
  access: UlcLinzU12AccessScope,
  groupId: string,
): boolean {
  return access.scope === "organization" || access.groupIds.includes(groupId);
}

function u12GroupScopeDenied(
  runtime: GeneratedPostgresApplicationRuntime,
  access: UlcLinzU12AccessScope,
  action: "view" | "edit",
): Response {
  recordUlcLinzSecurityEvent(runtime.securityEvents, {
    eventType: "authorization.denied",
    actorPrincipalId: access.actorPrincipalId,
    organizationId: access.organizationId,
    action,
    targetId: "u12",
    reasonCode: "scope-denied",
  });
  return u12GroupNotFound();
}

class InvalidU12RequestError extends Error {}

function u12SessionQuery(url: URL): {
  groupId: string;
  sessionDate: string;
} {
  const keys = [...url.searchParams.keys()];
  if (
    keys.some((key) => key !== "groupId" && key !== "sessionDate") ||
    url.searchParams.getAll("groupId").length !== 1 ||
    url.searchParams.getAll("sessionDate").length !== 1
  ) {
    throw new InvalidU12RequestError();
  }
  const groupId = url.searchParams.get("groupId");
  const sessionDate = url.searchParams.get("sessionDate");
  if (
    typeof groupId !== "string" ||
    groupId.length === 0 ||
    groupId.length > 200 ||
    groupId.trim() !== groupId ||
    typeof sessionDate !== "string"
  ) {
    throw new InvalidU12RequestError();
  }
  return { groupId, sessionDate };
}

async function u12JsonBody(
  request: Request,
): Promise<Record<string, unknown>> {
  let value: unknown;
  try {
    value = await request.json();
  } catch {
    throw new InvalidU12RequestError();
  }
  if (
    value === null ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    Object.getPrototypeOf(value) !== Object.prototype
  ) {
    throw new InvalidU12RequestError();
  }
  const body = value as Record<string, unknown>;
  const allowed = [
    "groupId",
    "sessionDate",
    "state",
    "note",
    "expectedRevision",
    "attendance",
    "contentTitles",
    "contentItems",
    "trainerIds",
  ];
  if (
    Object.keys(body).some((key) => !allowed.includes(key)) ||
    !Object.prototype.hasOwnProperty.call(body, "groupId") ||
    !Object.prototype.hasOwnProperty.call(body, "sessionDate") ||
    !Object.prototype.hasOwnProperty.call(body, "expectedRevision") ||
    !Object.prototype.hasOwnProperty.call(body, "attendance") ||
    Object.getOwnPropertySymbols(body).length !== 0 ||
    typeof body.groupId !== "string" ||
    body.groupId.length === 0 ||
    body.groupId.length > 200 ||
    body.groupId.trim() !== body.groupId ||
    !Array.isArray(body.attendance) ||
    (body.trainerIds !== undefined &&
      (!Array.isArray(body.trainerIds) ||
        body.trainerIds.length > 100 ||
        body.trainerIds.some((id) => typeof id !== "string" ||
          id.length === 0 || id.length > 200 || id.trim() !== id) ||
        new Set(body.trainerIds).size !== body.trainerIds.length)) ||
    (body.contentTitles !== undefined &&
      (!Array.isArray(body.contentTitles) ||
        body.contentTitles.length > 5)) ||
    (body.contentItems !== undefined &&
      (!Array.isArray(body.contentItems) ||
        body.contentTitles === undefined ||
        body.contentItems.length !== (body.contentTitles as unknown[]).length)) ||
    !(
      body.expectedRevision === null ||
      (typeof body.expectedRevision === "string" &&
        /^\d+$/.test(body.expectedRevision) &&
        body.expectedRevision.length <= 20)
    )
  ) {
    throw new InvalidU12RequestError();
  }
  for (const entry of body.attendance) {
    if (
      entry === null ||
      typeof entry !== "object" ||
      Array.isArray(entry) ||
      Object.getPrototypeOf(entry) !== Object.prototype ||
      JSON.stringify(Object.keys(entry).sort()) !==
        JSON.stringify(body.contentTitles === undefined
          ? ["athleteId", "status"]
          : ["athleteId", "contentSlots", "status"]) ||
      (body.contentTitles !== undefined &&
        !Array.isArray((entry as Record<string, unknown>).contentSlots))
    ) {
      throw new InvalidU12RequestError();
    }
  }
  return body;
}

function invalidU12Session(): Response {
  return Response.json(
    {
      error: {
        code: "INVALID_TRAINING_SESSION",
        message: "The U12 input is invalid.",
      },
    },
    { status: 400 },
  );
}

function u12SessionConflict(): Response {
  return Response.json(
    {
      error: {
        code: "TRAINING_SESSION_CONFLICT",
        message: "The training session changed since it was loaded.",
      },
    },
    { status: 409 },
  );
}

function u12GroupNotFound(): Response {
  return Response.json(
    {
      error: {
        code: "TRAINING_GROUP_NOT_FOUND",
        message: "The training group was not found.",
      },
    },
    { status: 404 },
  );
}


async function identitySignOutResponse(
  request: Request,
  runtime: GeneratedPostgresApplicationRuntime,
  url: URL,
): Promise<Response> {
  if (request.method !== "POST") {
    return methodNotAllowedFor("POST", "sign-out");
  }
  if ([...url.searchParams.keys()].length !== 0) {
    return Response.json(
      {
        error: {
          code: "INVALID_REQUEST",
          message: "The sign-out request is invalid.",
        },
      },
      { status: 400 },
    );
  }

  const identityHttp = createIdentityHttpHandlers({
    identity: runtime.identity,
    secureCookies: url.protocol === "https:",
  });
  return identityHttp.signOut(request);
}

async function roleProfileCatalogResponse(
  request: Request,
  runtime: GeneratedPostgresApplicationRuntime,
  url: URL,
): Promise<Response> {
  if (request.method !== "GET" && request.method !== "POST")
    return methodNotAllowedFor("GET, POST", "Role profile administration");
  if ([...url.searchParams.keys()].length !== 0)
    return Response.json({error:{code:"INVALID_REQUEST"}},{status:400});
  const identityHttp=createIdentityHttpHandlers({identity:runtime.identity,secureCookies:url.protocol==="https:"});
  const current=await identityHttp.resolveCurrentIdentity(request);
  if(current instanceof Response)return current;
  let access:Readonly<{organizationId:string;actorPrincipalId:string}>;
  try {
    // Masterdata edit alone does not grant access.
    access=await runtime.trainerIdentityAccess.assertAdminAccess(current);
  } catch(error) {
    if(error instanceof UlcLinzAuthorizationDeniedError)
      return Response.json({error:{code:error.code}},{status:403});
    if(isPasswordChangeRequiredError(error))return identityHttp.identityErrorResponse(error);
    throw error;
  }
  if(!runtime.roleProfiles)return Response.json({error:{code:"ROLE_PROFILE_UNAVAILABLE"}},{status:503});
  try {
    if(request.method==="GET"){
      const catalog=await runtime.roleProfiles.read(access.organizationId);
      return Response.json({catalog,...roleProfileOptions()});
    }
    const origin=request.headers.get("origin");
    if(origin!==null&&origin!==url.origin)return Response.json({error:{code:"INVALID_ORIGIN"}},{status:403});
    if(request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase()!=="application/json"||
       Number(request.headers.get("content-length")||"0")>16384)
      return Response.json({error:{code:"INVALID_REQUEST"}},{status:400});
    const raw=await request.text();
    if(new TextEncoder().encode(raw).length>16384)
      return Response.json({error:{code:"INVALID_REQUEST"}},{status:400});
    const input:unknown=JSON.parse(raw);
    const catalog=await runtime.roleProfiles.save(access.organizationId,access.actorPrincipalId,input);
    return Response.json({catalog,...roleProfileOptions()});
  } catch(error) {
    if(error instanceof SyntaxError||error instanceof TypeError)
      return Response.json({error:{code:"INVALID_REQUEST"}},{status:400});
    if(error instanceof UlcRoleProfileError){
      const status=error.code==="DENIED"?403:error.code==="UNAVAILABLE"?503:
        error.code==="STALE"||error.code==="DUPLICATE"?409:400;
      return Response.json({error:{code:"ROLE_PROFILE_"+error.code}},{status});
    }
    throw error;
  }
}

async function athleteVideoLabAdminResponse(request:Request,runtime:GeneratedPostgresApplicationRuntime,url:URL):Promise<Response>{
  if(request.method!=="GET"&&request.method!=="POST")return methodNotAllowedFor("GET, POST","Athlete VideoLab access");
  if(request.headers.get("Origin")&&request.headers.get("Origin")!==url.origin)return Response.json({error:"ORIGIN_DENIED"},{status:403});
  if(url.search||!runtime.athleteVideoLabAccess)return Response.json({error:"UNAVAILABLE"},{status:503});
  const match=/^\/api\/admin\/users\/([^/]+)\/videolab-access$/.exec(url.pathname);
  if(!match)return Response.json({error:"NOT_FOUND"},{status:404});
  const identityHttp=createIdentityHttpHandlers({identity:runtime.identity,secureCookies:url.protocol==="https:"});
  const current=await identityHttp.resolveCurrentIdentity(request);if(current instanceof Response)return current;
  try{
    const access=await runtime.trainerIdentityAccess.assertAdminAccess(current);
    if(await runtime.athleteModuleDelegation?.unifiedSchemaPresent())return Response.json({error:"USE_UNIFIED_ACCESS"},{status:409});
    let input:unknown;
    if(request.method==="POST"){
      if(Number(request.headers.get("content-length")||"0")>32768)return Response.json({error:"TOO_LARGE"},{status:413});
      const raw=await request.text();if(raw.length>32768)return Response.json({error:"TOO_LARGE"},{status:413});
      input=JSON.parse(raw);if(input===undefined)return Response.json({error:"INVALID"},{status:400});
    }
    return Response.json(await runtime.athleteVideoLabAccess.admin(access.organizationId,access.actorPrincipalId,decodeURIComponent(match[1]!),input),{headers:{"Cache-Control":"private, no-store"}});
  }catch(error){
    if(error instanceof AthleteVideoAccessError)return Response.json({error:error.code},{status:error.code==="STALE"?409:error.code==="INVALID"?400:error.code==="UNAVAILABLE"?503:403});
    if(error instanceof UlcLinzAuthorizationDeniedError)return Response.json({error:error.code},{status:403});
    if(error instanceof SyntaxError||error instanceof URIError)return Response.json({error:"INVALID"},{status:400});
    if(isPasswordChangeRequiredError(error))return identityHttp.identityErrorResponse(error);
    throw error;
  }
}

async function userRoleChangeResponse(request:Request,runtime:GeneratedPostgresApplicationRuntime,url:URL):Promise<Response>{
  if(request.method!=="GET"&&request.method!=="POST")return methodNotAllowedFor("GET, POST","User role change");
  if(request.headers.get("Origin")&&request.headers.get("Origin")!==url.origin)return Response.json({error:"ORIGIN_DENIED"},{status:403});
  if(url.search||!runtime.userRoleChange)return Response.json({error:"UNAVAILABLE"},{status:503});
  const match=/^\/api\/admin\/users\/([^/]+)\/role-change$/.exec(url.pathname);
  if(!match)return Response.json({error:"NOT_FOUND"},{status:404});
  const identityHttp=createIdentityHttpHandlers({identity:runtime.identity,secureCookies:url.protocol==="https:"});
  const current=await identityHttp.resolveCurrentIdentity(request);if(current instanceof Response)return current;
  try{
    const access=await runtime.trainerIdentityAccess.assertAdminAccess(current);
    let input:unknown;
    if(request.method==="POST"){
      if(Number(request.headers.get("content-length")||"0")>32768)return Response.json({error:"TOO_LARGE"},{status:413});
      const raw=await request.text();if(raw.length>32768)return Response.json({error:"TOO_LARGE"},{status:413});
      input=JSON.parse(raw);if(input===undefined)return Response.json({error:"INVALID"},{status:400});
    }
    return Response.json(await runtime.userRoleChange.admin(access.organizationId,access.actorPrincipalId,decodeURIComponent(match[1]!),input),{headers:{"Cache-Control":"private, no-store"}});
  }catch(error){
    if(error instanceof AthleteVideoAccessError)return Response.json({error:error.code},{status:error.code==="STALE"?409:error.code==="INVALID"?400:error.code==="UNAVAILABLE"?503:403});
    if(error instanceof UlcLinzAuthorizationDeniedError)return Response.json({error:error.code},{status:403});
    if(error instanceof SyntaxError||error instanceof URIError)return Response.json({error:"INVALID"},{status:400});
    if(isPasswordChangeRequiredError(error))return identityHttp.identityErrorResponse(error);
    throw error;
  }
}

async function userAdminAccessResponse(
  request: Request,
  runtime: GeneratedPostgresApplicationRuntime,
  url: URL,
): Promise<Response> {
  if (request.method !== "GET" && request.method !== "POST") {
    return methodNotAllowedFor("GET, POST", "User permission administration");
  }
  if(request.headers.get("Origin")!==null&&request.headers.get("Origin")!==url.origin)return Response.json({error:{code:"ORIGIN_DENIED"}},{status:403});
  if ([...url.searchParams.keys()].length > 0) {
    return Response.json(
      { error: { code: "INVALID_REQUEST", message: "Unexpected query parameters." } },
      { status: 400 },
    );
  }
  const match = /^\/api\/admin\/users\/([^/]+)\/access$/.exec(url.pathname);
  if (!match) return Response.json({ error: { code: "NOT_FOUND" } }, { status: 404 });
  const userId = decodeURIComponent(match[1] || "");
  const identityHttp = createIdentityHttpHandlers({
    identity: runtime.identity,
    secureCookies: url.protocol === "https:",
  });
  const current = await identityHttp.resolveCurrentIdentity(request);
  if (current instanceof Response) return current;
  let access: Readonly<{ organizationId: string; actorPrincipalId: string }>;
  try {
    access = await runtime.trainerIdentityAccess.assertAdminAccess(current);
  } catch (error) {
    if (error instanceof UlcLinzAuthorizationDeniedError) {
      return Response.json(
        { error: { code: error.code, message: "User permissions access denied." } },
        { status: 403 },
      );
    }
    if (isPasswordChangeRequiredError(error)) {
      return identityHttp.identityErrorResponse(error);
    }
    throw error;
  }

  try {
    let body:unknown;
    if(request.method==="POST"){
      if(Number(request.headers.get("content-length")||"0")>65536)return Response.json({error:{code:"TOO_LARGE"}},{status:413});
      const raw=await request.text();if(new TextEncoder().encode(raw).byteLength>65536)return Response.json({error:{code:"TOO_LARGE"}},{status:413});
      body=JSON.parse(raw);
      if(!body||typeof body!=="object"||Array.isArray(body))return Response.json({error:{code:"INVALID_REQUEST"}},{status:400});
    }
    const unifiedCatalog=await runtime.roleProfiles?.read(access.organizationId);
    const unified=await runtime.athleteModuleDelegation?.unifiedAdminConfiguration(access.organizationId,access.actorPrincipalId,userId,body);
    if(unified){
      const catalog=unifiedCatalog;
      return Response.json({permissions:catalog?{...unified,profiles:activeRoleProfiles(catalog,unified.sourceRole)}:unified},{headers:{"Cache-Control":"private, no-store"}});
    }
    if (request.method === "GET") {
      const permissions = await runtime.userAdminAccess.read(access.organizationId, userId);
      const catalog = await runtime.roleProfiles?.read(access.organizationId);
      return Response.json({ permissions: catalog ? {...permissions, profiles: activeRoleProfiles(catalog, permissions.sourceRole)} : permissions });
    }
    // Resolve templates BEFORE the existing rights transaction.
    const catalog = await runtime.roleProfiles?.read(access.organizationId);
    const permissions = await runtime.userAdminAccess.update(
      access.organizationId,
      access.actorPrincipalId,
      userId,
      body as Parameters<GeneratedPostgresApplicationRuntime["userAdminAccess"]["update"]>[3],
    );
    return Response.json({ permissions: catalog ? {...permissions, profiles: activeRoleProfiles(catalog, permissions.sourceRole)} : permissions });
  } catch (error) {
    if(error instanceof AthleteVideoAccessError)return Response.json({error:{code:error.code}},{status:error.code==="STALE"?409:error.code==="INVALID"?400:error.code==="UNAVAILABLE"?503:403});
    if (error instanceof SyntaxError || error instanceof TypeError) {
      return Response.json({ error: { code: "INVALID_REQUEST" } }, { status: 400 });
    }
    if (error instanceof UlcUserAccessError) {
      const status = error.code === "NOT_FOUND" ? 404 :
        error.code === "DENIED" ? 403 :
        error.code === "STALE" ? 409 : 400;
      return Response.json({ error: { code: "USER_ACCESS_" + error.code } }, { status });
    }
    throw error;
  }
}

async function userAdminAccountsResponse(
  request: Request,
  runtime: GeneratedPostgresApplicationRuntime,
  url: URL,
): Promise<Response> {
  if (request.method !== "POST") {
    return methodNotAllowedFor("POST", "User account administration");
  }
  if ([...url.searchParams.keys()].length !== 0) {
    return Response.json({ error: { code: "INVALID_REQUEST" } }, { status: 400 });
  }
  const match = /^\/api\/admin\/users\/([^/]+)\/(password-reset|status)$/.exec(url.pathname);
  if (!match) return Response.json({ error: { code: "NOT_FOUND" } }, { status: 404 });
  const identityId = decodeURIComponent(match[1] || "");
  const mode = match[2];
  const identityHttp = createIdentityHttpHandlers({
    identity: runtime.identity,
    secureCookies: url.protocol === "https:",
  });
  const current = await identityHttp.resolveCurrentIdentity(request);
  if (current instanceof Response) return current;
  let access: Readonly<{ organizationId: string; actorPrincipalId: string }>;
  try {
    access = await runtime.trainerIdentityAccess.assertAdminAccess(current);
  } catch (error) {
    if (error instanceof UlcLinzAuthorizationDeniedError) {
      return Response.json({ error: { code: error.code } }, { status: 403 });
    }
    if (isPasswordChangeRequiredError(error)) return identityHttp.identityErrorResponse(error);
    throw error;
  }
  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed) ||
        Object.getPrototypeOf(parsed) !== Object.prototype) throw new Error("INVALID");
    body = parsed as Record<string, unknown>;
    const keys = Object.keys(body).sort();
    const expected = mode === "password-reset" ? ["temporaryPassword"] : ["action"];
    if (JSON.stringify(keys) !== JSON.stringify(expected)) throw new Error("INVALID");
  } catch {
    return Response.json({ error: { code: "INVALID_REQUEST" } }, { status: 400 });
  }
  try {
    if (mode === "password-reset") {
      const result = await runtime.userAdminAccounts.resetTemporaryPassword(
        access.organizationId, access.actorPrincipalId, identityId, body.temporaryPassword,
      );
      return Response.json({ identityId: result.identityId, username: result.username, passwordReset: true });
    }
    if (body.action !== "block" && body.action !== "unblock" &&
        body.action !== "reactivate") {
      return Response.json({ error: { code: "INVALID_REQUEST" } }, { status: 400 });
    }
    const result = await runtime.userAdminAccounts.changeStatus(
      access.organizationId, access.actorPrincipalId, identityId, body.action,
    );
    return Response.json({ identityId: result.identityId, action: result.action });
  } catch (error) {
    if (error instanceof UlcUserAccountError) {
      const status = error.code === "NOT_FOUND" ? 404 :
        error.code === "DENIED" ? 403 :
        error.code === "CONFLICT" ? 409 : 400;
      return Response.json({ error: { code: "USER_ACCOUNT_" + error.code } }, { status });
    }
    throw error;
  }
}

async function userAdminOverviewResponse(
  request: Request,
  runtime: GeneratedPostgresApplicationRuntime,
  url: URL,
): Promise<Response> {
  if (request.method !== "GET") {
    return methodNotAllowedFor("GET", "User administration");
  }
  if ([...url.searchParams.keys()].length !== 0) {
    return Response.json(
      { error: { code: "INVALID_REQUEST", message: "Invalid user directory query." } },
      { status: 400 },
    );
  }

  const identityHttp = createIdentityHttpHandlers({
    identity: runtime.identity,
    secureCookies: url.protocol === "https:",
  });
  const current = await identityHttp.resolveCurrentIdentity(request);
  if (current instanceof Response) {
    if (current.status >= 400) {
      recordUlcLinzSecurityEvent(runtime.securityEvents, {
        eventType: "authorization.denied",
        actorPrincipalId: null,
        organizationId: null,
        action: "view",
        targetId: "user-admin",
        reasonCode: "identity-access-denied",
      });
    }
    return current;
  }

  let access: Readonly<{ organizationId: string; actorPrincipalId: string }>;
  try {
    access = await runtime.trainerIdentityAccess.assertAdminAccess(current);
  } catch (error) {
    if (error instanceof UlcLinzAuthorizationDeniedError) {
      return Response.json(
        { error: { code: error.code, message: "User administration access denied." } },
        { status: 403 },
      );
    }
    if (isPasswordChangeRequiredError(error)) {
      return identityHttp.identityErrorResponse(error);
    }
    throw error;
  }
  const users = await runtime.userAdminOverview.listUsers(access.organizationId);
  return Response.json({ users });
}

async function athleteUserAdminResponse(
  request: Request,
  runtime: GeneratedPostgresApplicationRuntime,
  url: URL,
): Promise<Response> {
  if (request.method !== "POST") {
    return methodNotAllowedFor("POST", "Athlete user administration");
  }
  if ([...url.searchParams.keys()].length !== 0) {
    return invalidAthleteUserRequest();
  }

  const identityHttp = createIdentityHttpHandlers({
    identity: runtime.identity,
    secureCookies: url.protocol === "https:",
  });
  const current = await identityHttp.resolveCurrentIdentity(request);
  if (current instanceof Response) {
    if (current.status >= 400) {
      recordUlcLinzSecurityEvent(runtime.securityEvents, {
        eventType: "authorization.denied",
        actorPrincipalId: null,
        organizationId: null,
        action: "edit",
        targetId: "athlete-user-admin",
        reasonCode: "identity-access-denied",
      });
    }
    return current;
  }

  let access: Readonly<{ organizationId: string; actorPrincipalId: string }>;
  try {
    access = await runtime.trainerIdentityAccess.assertAdminAccess(current);
  } catch (error) {
    if (error instanceof UlcLinzAuthorizationDeniedError) {
      return Response.json(
        {
          error: {
            code: error.code,
            message: "Athlete user administration access denied.",
          },
        },
        { status: 403 },
      );
    }
    if (isPasswordChangeRequiredError(error)) {
      return identityHttp.identityErrorResponse(error);
    }
    throw error;
  }

  try {
    const body = await athleteUserJsonBody(request);
    const athleteUser = await runtime.athleteUserProvisioning.createAthleteUser({
      organizationId: access.organizationId,
      actorPrincipalId: access.actorPrincipalId,
      username: body.username as string,
      displayName: body.displayName as string,
      temporaryPassword: body.temporaryPassword as string,
      athleteId: body.athleteId as string,
      ...(body.contactEmail === undefined
        ? {}
        : { contactEmail: body.contactEmail as string }),
    });
    return Response.json({ athleteUser }, { status: 201 });
  } catch (error) {
    if (
      error instanceof InvalidAthleteUserRequestError ||
      error instanceof TypeError
    ) {
      return invalidAthleteUserRequest();
    }
    if (error instanceof UlcLinzAthleteUserProvisioningNotFoundError) {
      return Response.json(
        {
          error: {
            code: "ATHLETE_USER_TARGET_NOT_FOUND",
            message: "The selected athlete is no longer available.",
          },
        },
        { status: 404 },
      );
    }
    if (error instanceof UlcLinzAthleteUserProvisioningConflictError) {
      return Response.json(
        {
          error: {
            code: "ATHLETE_USER_CONFLICT",
            message: "The username or athlete conflicts with existing active state.",
          },
        },
        { status: 409 },
      );
    }
    throw error;
  }
}

function invalidAthleteUserRequest(): Response {
  return Response.json(
    {
      error: {
        code: "INVALID_ATHLETE_USER_REQUEST",
        message: "The athlete user input is invalid.",
      },
    },
    { status: 400 },
  );
}

class InvalidAthleteUserRequestError extends Error {}

async function athleteUserJsonBody(
  request: Request,
): Promise<Record<string, unknown>> {
  let value: unknown;
  try {
    value = await request.json();
  } catch {
    throw new InvalidAthleteUserRequestError();
  }
  if (
    value === null ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    Object.getPrototypeOf(value) !== Object.prototype
  ) {
    throw new InvalidAthleteUserRequestError();
  }
  const body = value as Record<string, unknown>;
  const keys = Object.keys(body).sort();
  const allowedWithoutEmail = ["athleteId", "displayName", "temporaryPassword", "username"];
  const allowedWithEmail = ["contactEmail", ...allowedWithoutEmail].sort();
  const validKeys =
    JSON.stringify(keys) === JSON.stringify(allowedWithoutEmail) ||
    JSON.stringify(keys) === JSON.stringify(allowedWithEmail);
  if (
    !validKeys ||
    Object.getOwnPropertySymbols(body).length !== 0 ||
    !validTrainerUsername(body.username) ||
    !validTrainerDisplayName(body.displayName) ||
    !validTemporaryPassword(body.temporaryPassword) ||
    !validRequestIdentifier(body.athleteId) ||
    (body.contactEmail !== undefined && !validContactEmail(body.contactEmail))
  ) {
    throw new InvalidAthleteUserRequestError();
  }
  return body;
}

async function functionaryUserAdminResponse(
  request: Request,
  runtime: GeneratedPostgresApplicationRuntime,
  url: URL,
): Promise<Response> {
  if (request.method !== "POST") {
    return methodNotAllowedFor("POST", "Functionary user administration");
  }
  if ([...url.searchParams.keys()].length !== 0) {
    return Response.json({ error: { code: "INVALID_FUNCTIONARY_USER_REQUEST" } }, { status: 400 });
  }
  const identityHttp = createIdentityHttpHandlers({
    identity: runtime.identity, secureCookies: url.protocol === "https:",
  });
  const current = await identityHttp.resolveCurrentIdentity(request);
  if (current instanceof Response) return current;
  let access: Readonly<{ organizationId: string; actorPrincipalId: string }>;
  try {
    access = await runtime.trainerIdentityAccess.assertAdminAccess(current);
  } catch (error) {
    if (error instanceof UlcLinzAuthorizationDeniedError) {
      return Response.json({ error: { code: error.code } }, { status: 403 });
    }
    if (isPasswordChangeRequiredError(error)) return identityHttp.identityErrorResponse(error);
    throw error;
  }

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed) ||
        Object.getPrototypeOf(parsed) !== Object.prototype) throw new Error("INVALID");
    body = parsed as Record<string, unknown>;
    const keys = Object.keys(body).sort();
    const base = ["displayName", "temporaryPassword", "username"];
    const withEmail = ["contactEmail", ...base].sort();
    if ((JSON.stringify(keys) !== JSON.stringify(base) &&
         JSON.stringify(keys) !== JSON.stringify(withEmail)) ||
        Object.getOwnPropertySymbols(body).length > 0 ||
        !validTrainerUsername(body.username) ||
        !validTrainerDisplayName(body.displayName) ||
        !validTemporaryPassword(body.temporaryPassword) ||
        (body.contactEmail !== undefined && !validContactEmail(body.contactEmail))) {
      throw new Error("INVALID");
    }
  } catch {
    return Response.json({ error: { code: "INVALID_FUNCTIONARY_USER_REQUEST" } }, { status: 400 });
  }
  try {
    const functionaryUser = await runtime.functionaryUserProvisioning.createFunctionaryUser({
      organizationId: access.organizationId,
      actorPrincipalId: access.actorPrincipalId,
      username: body.username as string,
      displayName: body.displayName as string,
      temporaryPassword: body.temporaryPassword as string,
      ...(body.contactEmail === undefined ? {} : { contactEmail: body.contactEmail as string }),
    });
    return Response.json({ functionaryUser }, { status: 201 });
  } catch (error) {
    if (error instanceof UlcFunctionaryProvisioningError) {
      const status = error.code === "INVALID" ? 400 : 409;
      return Response.json({ error: {
        code: error.code === "NOT_READY" ? "FUNCTIONARY_SCHEMA_NOT_READY" :
          error.code === "CONFLICT" ? "FUNCTIONARY_USER_CONFLICT" :
            "INVALID_FUNCTIONARY_USER_REQUEST",
      } }, { status });
    }
    throw error;
  }
}

async function trainerUserAdminResponse(
  request: Request,
  runtime: GeneratedPostgresApplicationRuntime,
  url: URL,
): Promise<Response> {
  if (request.method !== "POST") {
    return methodNotAllowedFor("POST", "Trainer user administration");
  }
  if ([...url.searchParams.keys()].length !== 0) {
    return invalidTrainerUserRequest();
  }

  const identityHttp = createIdentityHttpHandlers({
    identity: runtime.identity,
    secureCookies: url.protocol === "https:",
  });
  const current = await identityHttp.resolveCurrentIdentity(request);
  if (current instanceof Response) {
    if (current.status >= 400) {
      recordUlcLinzSecurityEvent(runtime.securityEvents, {
        eventType: "authorization.denied",
        actorPrincipalId: null,
        organizationId: null,
        action: "edit",
        targetId: "trainer-user-admin",
        reasonCode: "identity-access-denied",
      });
    }
    return current;
  }

  let access: Readonly<{ organizationId: string; actorPrincipalId: string }>;
  try {
    access = await runtime.trainerIdentityAccess.assertAdminAccess(current);
  } catch (error) {
    if (error instanceof UlcLinzAuthorizationDeniedError) {
      return Response.json(
        {
          error: {
            code: error.code,
            message: "Trainer user administration access denied.",
          },
        },
        { status: 403 },
      );
    }
    if (isPasswordChangeRequiredError(error)) {
      return identityHttp.identityErrorResponse(error);
    }
    throw error;
  }

  try {
    const body = await trainerUserJsonBody(request);
    const trainerUser = await runtime.trainerUserProvisioning.createTrainerUser({
      organizationId: access.organizationId,
      actorPrincipalId: access.actorPrincipalId,
      username: body.username as string,
      displayName: body.displayName as string,
      temporaryPassword: body.temporaryPassword as string,
      trainerId: body.trainerId as string,
      ...(body.contactEmail === undefined
        ? {}
        : { contactEmail: body.contactEmail as string }),
    });
    return Response.json({ trainerUser }, { status: 201 });
  } catch (error) {
    if (
      error instanceof InvalidTrainerUserRequestError ||
      error instanceof TypeError
    ) {
      return invalidTrainerUserRequest();
    }
    if (
      error instanceof UlcLinzTrainerUserProvisioningNotFoundError ||
      error instanceof UlcLinzTrainerIdentityNotFoundError
    ) {
      return Response.json(
        {
          error: {
            code: "TRAINER_USER_TARGET_NOT_FOUND",
            message: "The selected trainer is no longer available.",
          },
        },
        { status: 404 },
      );
    }
    if (
      error instanceof UlcLinzTrainerUserProvisioningConflictError ||
      error instanceof UlcLinzTrainerIdentityConflictError
    ) {
      return Response.json(
        {
          error: {
            code: "TRAINER_USER_CONFLICT",
            message: "The username or trainer conflicts with existing active state.",
          },
        },
        { status: 409 },
      );
    }
    throw error;
  }
}

function invalidTrainerUserRequest(): Response {
  return Response.json(
    {
      error: {
        code: "INVALID_TRAINER_USER_REQUEST",
        message: "The trainer user input is invalid.",
      },
    },
    { status: 400 },
  );
}

class InvalidTrainerUserRequestError extends Error {}

async function trainerUserJsonBody(
  request: Request,
): Promise<Record<string, unknown>> {
  let value: unknown;
  try {
    value = await request.json();
  } catch {
    throw new InvalidTrainerUserRequestError();
  }
  if (
    value === null ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    Object.getPrototypeOf(value) !== Object.prototype
  ) {
    throw new InvalidTrainerUserRequestError();
  }
  const body = value as Record<string, unknown>;
  const keys = Object.keys(body).sort();
  const allowedWithoutEmail = ["displayName", "temporaryPassword", "trainerId", "username"];
  const allowedWithEmail = ["contactEmail", ...allowedWithoutEmail].sort();
  const validKeys =
    JSON.stringify(keys) === JSON.stringify(allowedWithoutEmail) ||
    JSON.stringify(keys) === JSON.stringify(allowedWithEmail);
  if (
    !validKeys ||
    Object.getOwnPropertySymbols(body).length !== 0 ||
    !validTrainerUsername(body.username) ||
    !validTrainerDisplayName(body.displayName) ||
    !validTemporaryPassword(body.temporaryPassword) ||
    !validRequestIdentifier(body.trainerId) ||
    (body.contactEmail !== undefined && !validContactEmail(body.contactEmail))
  ) {
    throw new InvalidTrainerUserRequestError();
  }
  return body;
}

function validTrainerUsername(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length >= 3 &&
    value.length <= 30 &&
    value.trim() === value &&
    /^[a-z0-9._]+$/.test(value)
  );
}

function validTrainerDisplayName(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= 120 &&
    value.trim() === value
  );
}

function validTemporaryPassword(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length >= 8 &&
    value.length <= 128 &&
    value.trim().length > 0
  );
}

function validContactEmail(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length >= 3 &&
    value.length <= 320 &&
    value.trim() === value &&
    /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)
  );
}

async function trainerIdentityAdminResponse(
  request: Request,
  runtime: GeneratedPostgresApplicationRuntime,
  url: URL,
): Promise<Response> {
  if (request.method !== "GET" && request.method !== "POST") {
    return methodNotAllowedFor("GET, POST", "Trainer identity administration");
  }
  if ([...url.searchParams.keys()].length !== 0) {
    return invalidTrainerIdentityLink();
  }

  const identityHttp = createIdentityHttpHandlers({
    identity: runtime.identity,
    secureCookies: url.protocol === "https:",
  });
  const current = await identityHttp.resolveCurrentIdentity(request);
  if (current instanceof Response) {
    if (current.status >= 400) {
      recordUlcLinzSecurityEvent(runtime.securityEvents, {
        eventType: "authorization.denied",
        actorPrincipalId: null,
        organizationId: null,
        action: "edit",
        targetId: "trainer-identity-admin",
        reasonCode: "identity-access-denied",
      });
    }
    return current;
  }

  let access: Readonly<{ organizationId: string; actorPrincipalId: string }>;
  try {
    access = await runtime.trainerIdentityAccess.assertAdminAccess(current);
  } catch (error) {
    if (error instanceof UlcLinzAuthorizationDeniedError) {
      return Response.json(
        {
          error: {
            code: error.code,
            message: "Trainer identity administration access denied.",
          },
        },
        { status: 403 },
      );
    }
    if (isPasswordChangeRequiredError(error)) {
      return identityHttp.identityErrorResponse(error);
    }
    throw error;
  }

  if (request.method === "GET") {
    const trainerIdentities =
      await runtime.trainerIdentityLinks.listBindings(access.organizationId);
    return Response.json({ trainerIdentities });
  }

  try {
    const body = await trainerIdentityJsonBody(request);
    const trainerIdentity = await runtime.trainerIdentityLinks.bindTrainer({
      organizationId: access.organizationId,
      actorPrincipalId: access.actorPrincipalId,
      identityId: body.identityId as string,
      trainerId: body.trainerId as string,
    });
    return Response.json({ trainerIdentity });
  } catch (error) {
    if (error instanceof InvalidTrainerIdentityRequestError) {
      return invalidTrainerIdentityLink();
    }
    if (error instanceof UlcLinzTrainerIdentityNotFoundError) {
      return Response.json(
        {
          error: {
            code: "TRAINER_IDENTITY_NOT_FOUND",
            message: "The trainer identity or trainer was not found.",
          },
        },
        { status: 404 },
      );
    }
    if (error instanceof UlcLinzTrainerIdentityConflictError) {
      return Response.json(
        {
          error: {
            code: "TRAINER_IDENTITY_CONFLICT",
            message: "The trainer is already linked to another identity.",
          },
        },
        { status: 409 },
      );
    }
    throw error;
  }
}

function invalidTrainerIdentityLink(): Response {
  return Response.json(
    {
      error: {
        code: "INVALID_TRAINER_IDENTITY_LINK",
        message: "The trainer identity link input is invalid.",
      },
    },
    { status: 400 },
  );
}

class InvalidTrainerIdentityRequestError extends Error {}

async function trainerIdentityJsonBody(
  request: Request,
): Promise<Record<string, unknown>> {
  let value: unknown;
  try {
    value = await request.json();
  } catch {
    throw new InvalidTrainerIdentityRequestError();
  }
  if (
    value === null ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    Object.getPrototypeOf(value) !== Object.prototype
  ) {
    throw new InvalidTrainerIdentityRequestError();
  }
  const body = value as Record<string, unknown>;
  const keys = Object.keys(body).sort();
  if (
    JSON.stringify(keys) !== JSON.stringify(["identityId", "trainerId"]) ||
    Object.getOwnPropertySymbols(body).length !== 0 ||
    !validRequestIdentifier(body.identityId) ||
    !validRequestIdentifier(body.trainerId)
  ) {
    throw new InvalidTrainerIdentityRequestError();
  }
  return body;
}

function validRequestIdentifier(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= 200 &&
    value.trim() === value
  );
}

/**
 * T54 canonical endpoint: distinct catalog versus masterdata authorization.
 * Options are unavailable until an independently approved runtime binding
 * has passed its own database role/schema readiness attestation.
 */
async function exerciseCatalogOptionsHttpResponse(
  request:Request,
  runtime:GeneratedPostgresApplicationRuntime,
  url:URL,
  location:"catalog"|"masterdata",
):Promise<Response>{
  if(request.method!=="GET"&&request.method!=="POST")
    return methodNotAllowedFor("GET, POST","exercise catalog options");
  if([...url.searchParams.keys()].length!==0)return invalidExerciseCatalogInput();
  // Never authorize via an OR of another module's permissions.
  const access=location==="catalog"
    ? await authorizeExerciseCatalogRequest(
       request,runtime,url,request.method==="GET"?"view":"edit")
    : await authorizeAthletesRequest(
       request,runtime,url,request.method==="GET"?"view":"edit");
  if(access instanceof Response)return access;
  if(!runtime.exerciseCatalogOptions)return Response.json(
    {error:{code:"EXERCISE_OPTIONS_UNAVAILABLE"}},
    {status:503,headers:{"cache-control":"private, no-store"}});
  try {
    if(request.method==="GET")return Response.json({
      options:await runtime.exerciseCatalogOptions.list(access.organizationId),
      access:{view:true,edit:access.canEdit},
    },{headers:{"cache-control":"private, no-store"}});
    if(Number(request.headers.get("content-length")||"0")>4096)
      return invalidExerciseCatalogInput();
    const body=await exerciseCatalogJsonBody(
      request,["action","kind","key","label","parentKey","inputType","unit","expectedRevision"],
      ["action","kind","label"]);
    let option;
    if(runtime.ap15Sql&&await ap15Ready(runtime.ap15Sql)){
      const identityHttp=createIdentityHttpHandlers({identity:runtime.identity,secureCookies:url.protocol==="https:"});
      const current=await identityHttp.resolveCurrentIdentity(request);
      if(current instanceof Response)return current;
      assertIdentityActionAllowed(current,"application");
      option=await saveAp15GuardedExistingOption(runtime.ap15Sql,current.identity.identityId,access.organizationId,location==="catalog"?"exercise-catalog":"masterdata",body);
    }else option=await runtime.exerciseCatalogOptions.save(access.organizationId,body);
    return Response.json({
      option,
      options:await runtime.exerciseCatalogOptions.list(access.organizationId),
    },{status:body.action==="create"?201:200,
       headers:{"cache-control":"private, no-store"}});
  }catch(error){
    const conflict=ulcWriteLockConflictHttpResponse(error);
    if(conflict!==null)return conflict;
    if(error instanceof Ap15AccessDenied)return Response.json({error:{code:error.code}},{status:403,headers:{"cache-control":"private, no-store"}});
    if(error instanceof Ap15ReviewConflict)return Response.json({error:{code:error.code}},{status:409,headers:{"cache-control":"private, no-store"}});
    if(error instanceof UlcExerciseOptionConflictError)
      return Response.json({error:{code:error.code}},
        {status:409,headers:{"cache-control":"private, no-store"}});
    if(error instanceof UlcExerciseCatalogValidationError||
       error instanceof InvalidExerciseCatalogRequestError)
      return invalidExerciseCatalogInput();
    throw error;
  }
}

async function exerciseCatalogModuleResponse(
  request: Request,
  runtime: GeneratedPostgresApplicationRuntime,
  url: URL,
  delegatedAccess?: SharedModuleAccess,
): Promise<Response> {
  if (request.method !== "GET" && request.method !== "POST") {
    return methodNotAllowedFor("GET, POST", "exercise catalog");
  }
  if ([...url.searchParams.keys()].length !== 0) {
    return invalidExerciseCatalogInput();
  }

  const action = request.method === "GET" ? "view" : "edit";
  const access = delegatedAccess ?? await authorizeExerciseCatalogRequest(
    request,
    runtime,
    url,
    action,
  );
  if (access instanceof Response) return access;

  try {
    if (request.method === "GET") {
      const catalog = await runtime.exerciseCatalog.list(
        access.organizationId,
        access.actorPrincipalId,
      );
      return Response.json({
        module: {
          moduleId: "exercise_catalog",
          features: {
            difficulty:
              runtime.exerciseCatalogRuntimeMode === "standard-module",
            similarExercises:
              runtime.exerciseCatalogRuntimeMode === "standard-module",
            duplicateWarnings:
              runtime.exerciseCatalogRuntimeMode === "standard-module",
            usageHistory: delegatedAccess===undefined &&
              runtime.exerciseCatalogRuntimeMode === "standard-module",
            multipleExternalVideos:
              runtime.exerciseCatalogRuntimeMode === "standard-module",
            privateVideoUpload: delegatedAccess===undefined &&
              runtime.exerciseCatalogRuntimeMode === "standard-module" &&
              runtime.exerciseCatalogMediaStore !== null,
            // Optional extension; older and Production runtimes remain usable.
            optionManagement: runtime.exerciseCatalogOptions !== undefined,
            ...(delegatedAccess===undefined?{}:{delegatedShared:true}),
          },
        },
        access: { view: true, edit: access.canEdit },
        catalog,
      }, { headers: { "cache-control": "private, no-store" } });
    }

    const body = await exerciseCatalogJsonBody(
      request,
      EXERCISE_CREATE_FIELDS,
      ["name", "categoryKey"],
    );
    const item = await runtime.exerciseCatalog.create(
      access.organizationId,
      access.actorPrincipalId,
      body as unknown as CreateUlcExerciseCatalogItemInput,
    );
    return Response.json({ item }, { status: 201, headers: { "cache-control": "private, no-store" } });
  } catch (error) {
    return exerciseCatalogErrorResponse(error);
  }
}

async function exerciseCatalogWorkbookResponse(
  request: Request,
  runtime: GeneratedPostgresApplicationRuntime,
  url: URL,
  mode: UlcExerciseCatalogExchangeMode,
  delegatedAccess?: SharedModuleAccess,
): Promise<Response> {
  const isFilteredExport = mode === "export" && request.method === "POST";
  if (request.method !== "GET" && !isFilteredExport) {
    return methodNotAllowedFor(
      mode === "export" ? "GET, POST" : "GET",
      "exercise catalog workbook",
    );
  }
  if ([...url.searchParams.keys()].length !== 0) {
    return invalidExerciseCatalogInput();
  }

  // Always resolve the identity and authorization before consuming a POST
  // request body. Both full and filtered exports require current view access.
  const access = delegatedAccess ?? await authorizeExerciseCatalogRequest(
    request,
    runtime,
    url,
    "view",
  );
  if (access instanceof Response) return access;

  const itemIds = isFilteredExport
    ? await readUlcFilteredExportItemIds(request)
    : null;
  if (isFilteredExport && itemIds === null) {
    return invalidExerciseCatalogInput();
  }

  const catalog = await runtime.exerciseCatalog.list(
    access.organizationId,
    access.actorPrincipalId,
  );
  const selectedCatalog = itemIds === null
    ? catalog
    : selectUlcFilteredExportCatalog(catalog, itemIds);
  if (selectedCatalog === null) {
    return invalidExerciseCatalogInput();
  }
  const workbook = runtime.exerciseCatalogOptions===undefined
    ? createUlcExerciseCatalogWorkbook(selectedCatalog,mode)
    : createUlcExerciseCatalogSingleSheetWorkbook(catalog,mode,selectedCatalog.items);
  const responseBytes = new Uint8Array(workbook.byteLength);
  responseBytes.set(workbook);

  return new Response(responseBytes.buffer, {
    status: 200,
    headers: {
      "content-type": ULC_EXERCISE_CATALOG_XLSX_CONTENT_TYPE,
      "content-disposition":
        mode === "template"
          ? 'attachment; filename="ulc-uebungskatalog-importvorlage.xlsx"'
          : 'attachment; filename="ulc-uebungskatalog-export.xlsx"',
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}

function isExerciseCatalogImportContentType(value: string): boolean {
  return (
    value === ULC_EXERCISE_CATALOG_XLSX_CONTENT_TYPE ||
    value === "application/xml" ||
    value === "text/xml" ||
    value === "application/vnd.ms-excel"
  );
}

async function exerciseCatalogImportPreviewResponse(
  request: Request,
  runtime: GeneratedPostgresApplicationRuntime,
  url: URL,
): Promise<Response> {
  if (request.method !== "POST") {
    return methodNotAllowedFor("POST", "exercise catalog import preview");
  }
  if ([...url.searchParams.keys()].length !== 0) {
    return invalidExerciseCatalogInput();
  }

  const access = await authorizeExerciseCatalogRequest(
    request,
    runtime,
    url,
    "edit",
  );
  if (access instanceof Response) return access;

  const contentType = (request.headers.get("content-type") ?? "")
    .split(";", 1)[0]!
    .trim()
    .toLocaleLowerCase("en");
  if (!isExerciseCatalogImportContentType(contentType)) {
    return Response.json(
      {
        error: {
          code: "INVALID_IMPORT_CONTENT_TYPE",
          message: "Only XLSX or Excel XML files are supported for exercise catalog import preview.",
        },
      },
      {
        status: 415,
        headers: { "cache-control": "private, no-store" },
      },
    );
  }

  try {
    const bytes = await readRequestBytesLimited(
      request,
      ULC_EXERCISE_CATALOG_IMPORT_MAX_FILE_BYTES,
    );
    const catalog = await runtime.exerciseCatalog.list(
      access.organizationId,
      access.actorPrincipalId,
    );
    const preview = await previewUlcExerciseCatalogImport(bytes, catalog);
    const previewToken = await createUlcExerciseCatalogImportPreviewToken(
      bytes,
      catalog,
      access.organizationId,
    );
    return Response.json(
      {
        preview,
        apply: {
          available:
            preview.summary.errors === 0 &&
            (!preview.singleSheet || runtime.exerciseCatalogImportTransaction!==undefined) &&
            preview.summary.create + preview.summary.update > 0,
          previewToken,
        },
      },
      {
        headers: {
          "cache-control": "private, no-store",
          "x-content-type-options": "nosniff",
        },
      },
    );
  } catch (error) {
    if (error instanceof XlsxRequestBodyError) {
      return Response.json(
        { error: { code: error.code, message: error.message } },
        {
          status: error.code === "IMPORT_FILE_TOO_LARGE" ? 413 : 400,
          headers: {
            "cache-control": "private, no-store",
            "x-content-type-options": "nosniff",
          },
        },
      );
    }
    if (error instanceof UlcExerciseCatalogImportFileError) {
      return Response.json(
        {
          error: {
            code: error.code,
            message: error.message,
          },
        },
        {
          status: error.code === "IMPORT_FILE_TOO_LARGE" ? 413 : 400,
          headers: {
            "cache-control": "private, no-store",
            "x-content-type-options": "nosniff",
          },
        },
      );
    }
    throw error;
  }
}

async function exerciseCatalogImportApplyResponse(
  request: Request,
  runtime: GeneratedPostgresApplicationRuntime,
  url: URL,
): Promise<Response> {
  if (request.method !== "POST") {
    return methodNotAllowedFor("POST", "exercise catalog import apply");
  }
  if ([...url.searchParams.keys()].length !== 0) {
    return invalidExerciseCatalogInput();
  }

  const access = await authorizeExerciseCatalogRequest(
    request,
    runtime,
    url,
    "edit",
  );
  if (access instanceof Response) return access;

  const contentType = (request.headers.get("content-type") ?? "")
    .split(";", 1)[0]!
    .trim()
    .toLocaleLowerCase("en");
  if (!isExerciseCatalogImportContentType(contentType)) {
    return Response.json(
      {
        error: {
          code: "INVALID_IMPORT_CONTENT_TYPE",
          message: "Only XLSX or Excel XML files are supported for exercise catalog import apply.",
        },
      },
      {
        status: 415,
        headers: { "cache-control": "private, no-store" },
      },
    );
  }

  const expectedPreviewToken =
    request.headers.get("x-appbasis-import-preview-token") ?? "";

  try {
    const bytes = await readRequestBytesLimited(
      request,
      ULC_EXERCISE_CATALOG_IMPORT_MAX_FILE_BYTES,
    );
    const run=async(service:Pick<GeneratedPostgresApplicationRuntime["exerciseCatalog"],"list"|"create"|"update">,atomic:boolean)=>{
      const catalog=await service.list(access.organizationId,access.actorPrincipalId);
      const preview=await previewUlcExerciseCatalogImport(bytes,catalog);
      const actualPreviewToken=await createUlcExerciseCatalogImportPreviewToken(bytes,catalog,access.organizationId);
      return applyUlcExerciseCatalogImportPreview({
        preview,expectedPreviewToken,actualPreviewToken,organizationId:access.organizationId,
        actorPrincipalId:access.actorPrincipalId,service,atomic,
      });
    };
    const result=runtime.exerciseCatalogImportTransaction===undefined
      ? await run(runtime.exerciseCatalog,false)
      : await runtime.exerciseCatalogImportTransaction(access.organizationId,service=>run(service,true)).catch(error=>{
        if(error instanceof UlcExerciseCatalogImportFileError || error instanceof UlcExerciseCatalogImportApplyError)throw error;
        // Transport failure at COMMIT may have unknown outcome. Do not claim rollback.
        throw new UlcExerciseCatalogImportApplyError("INVALID_IMPORT_PREVIEW",
          "Der Import konnte nicht bestätigt werden. Bitte Katalog neu laden und Datei erneut prüfen.");
      });
    return Response.json(
      { result },
      {
        headers: {
          "cache-control": "private, no-store",
          "x-content-type-options": "nosniff",
        },
      },
    );
  } catch (error) {
    if (error instanceof XlsxRequestBodyError) {
      return Response.json(
        { error: { code: error.code, message: error.message } },
        {
          status: error.code === "IMPORT_FILE_TOO_LARGE" ? 413 : 400,
          headers: {
            "cache-control": "private, no-store",
            "x-content-type-options": "nosniff",
          },
        },
      );
    }
    if (error instanceof UlcExerciseCatalogImportFileError) {
      return Response.json(
        {
          error: {
            code: error.code,
            message: error.message,
          },
        },
        {
          status: error.code === "IMPORT_FILE_TOO_LARGE" ? 413 : 400,
          headers: {
            "cache-control": "private, no-store",
            "x-content-type-options": "nosniff",
          },
        },
      );
    }
    if (error instanceof UlcExerciseCatalogImportApplyError) {
      return Response.json(
        {
          error: {
            code: error.code,
            message: error.message,
          },
        },
        {
          status:
            error.code === "INVALID_IMPORT_TOKEN"
              ? 400
              : 409,
          headers: {
            "cache-control": "private, no-store",
            "x-content-type-options": "nosniff",
          },
        },
      );
    }
    throw error;
  }
}

class XlsxRequestBodyError extends Error {
  readonly code: "IMPORT_FILE_TOO_LARGE" | "INVALID_XLSX";

  constructor(
    code: "IMPORT_FILE_TOO_LARGE" | "INVALID_XLSX",
    message: string,
  ) {
    super(message);
    this.name = "XlsxRequestBodyError";
    this.code = code;
  }
}

async function readRequestBytesLimited(
  request: Request,
  maximumBytes: number,
): Promise<Uint8Array> {
  const declaredLength = request.headers.get("content-length");
  if (declaredLength !== null) {
    const parsed = Number(declaredLength);
    if (Number.isFinite(parsed) && parsed > maximumBytes) {
      throw new XlsxRequestBodyError(
        "IMPORT_FILE_TOO_LARGE",
        "Die XLSX-Datei überschreitet 5 MB.",
      );
    }
  }

  if (request.body === null) {
    throw new XlsxRequestBodyError(
      "INVALID_XLSX",
      "Die XLSX-Datei fehlt.",
    );
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const next = await reader.read();
    if (next.done) break;
    total += next.value.byteLength;
    if (total > maximumBytes) {
      await reader.cancel();
      throw new XlsxRequestBodyError(
        "IMPORT_FILE_TOO_LARGE",
        "Die XLSX-Datei überschreitet 5 MB.",
      );
    }
    chunks.push(next.value);
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

async function exerciseCatalogDuplicateResponse(
  request: Request,
  runtime: GeneratedPostgresApplicationRuntime,
  url: URL,
  delegatedAccess?: SharedModuleAccess,
): Promise<Response> {
  if (request.method !== "POST") {
    return methodNotAllowedFor("POST", "exercise catalog duplicate check");
  }
  if ([...url.searchParams.keys()].length !== 0) {
    return invalidExerciseCatalogInput();
  }
  const access = delegatedAccess ?? await authorizeExerciseCatalogRequest(
    request,
    runtime,
    url,
    "view",
  );
  if (access instanceof Response) return access;

  try {
    const body = await exerciseCatalogJsonBody(
      request,
      EXERCISE_DUPLICATE_FIELDS,
      ["name", "categoryKey"],
    );
    const excludeExerciseId =
      typeof body.excludeExerciseId === "string"
        ? body.excludeExerciseId
        : body.excludeExerciseId === undefined ||
            body.excludeExerciseId === null
          ? null
          : (() => {
              throw new InvalidExerciseCatalogRequestError();
            })();
    const { excludeExerciseId: _ignored, ...input } = body;
    const candidates = await runtime.exerciseCatalog.findDuplicateCandidates(
      access.organizationId,
      input as unknown as CreateUlcExerciseCatalogItemInput,
      excludeExerciseId,
    );
    return Response.json(
      { candidates },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch (error) {
    return exerciseCatalogErrorResponse(error);
  }
}

async function exerciseCatalogItemResponse(
  request: Request,
  runtime: GeneratedPostgresApplicationRuntime,
  url: URL,
  delegatedAccess?: SharedModuleAccess,
): Promise<Response> {
  if ([...url.searchParams.keys()].length !== 0) {
    return invalidExerciseCatalogInput();
  }

  const base = "/api/modules/exercise-catalog/";
  const route = url.pathname.slice(base.length);
  const detail = /^([^/]+)$/.exec(route);
  const update = /^([^/]+)\/update$/.exec(route);
  const deactivate = /^([^/]+)\/deactivate$/.exec(route);
  const reactivate = /^([^/]+)\/reactivate$/.exec(route);
  const favorite = /^([^/]+)\/favorite$/.exec(route);
  const usage = /^([^/]+)\/usage$/.exec(route);
  const privateMedia = /^([^/]+)\/private-media$/.exec(route);
  const privateMediaContent =
    /^([^/]+)\/private-media\/([^/]+)\/content$/.exec(route);
  const privateMediaDelete =
    /^([^/]+)\/private-media\/([^/]+)$/.exec(route);

  let action: "view" | "edit";
  if (
    (detail !== null ||
      (usage !== null && request.method === "GET") ||
      (privateMedia !== null && request.method === "GET") ||
      (privateMediaContent !== null && request.method === "GET")) &&
    request.method === "GET"
  ) {
    action = "view";
  } else if (
    ((update !== null || deactivate !== null || reactivate !== null || usage !== null) &&
      request.method === "POST") ||
    (privateMedia !== null && request.method === "POST") ||
    (privateMediaDelete !== null && request.method === "DELETE")
  ) {
    action = "edit";
  } else if (
    favorite !== null &&
    (request.method === "PUT" || request.method === "DELETE")
  ) {
    action = "view";
  } else {
    return methodNotAllowedFor(
      "GET, POST, PUT, DELETE",
      "exercise catalog item",
    );
  }

  const access = delegatedAccess ?? await authorizeExerciseCatalogRequest(
    request,
    runtime,
    url,
    action,
  );
  if (access instanceof Response) return access;

  try {
    if (detail !== null) {
      const id = decodeExerciseCatalogPathIdentifier(detail[1]);
      // Vocabulary and exercise item must be read in one rename-safe
      // snapshot once the explicitly reviewed T54 runtime is activated.
      // Keep the existing response for all legacy/production modes.
      if (runtime.exerciseCatalogOptions) {
        const snapshot = await runtime.exerciseCatalog.readWithVocabulary(
          access.organizationId,
          access.actorPrincipalId,
          id,
        );
        if (snapshot.item === null) return exerciseCatalogNotFound();
        return Response.json(snapshot, {
          headers: { "cache-control": "private, no-store" },
        });
      }
      const item = await runtime.exerciseCatalog.read(
        access.organizationId,
        access.actorPrincipalId,
        id,
      );
      if (item === null) return exerciseCatalogNotFound();
      return Response.json({ item }, { headers: { "cache-control": "private, no-store" } });
    }

    if (update !== null) {
      const id = decodeExerciseCatalogPathIdentifier(update[1]);
      const body = await exerciseCatalogJsonBody(
        request,
        EXERCISE_UPDATE_FIELDS,
        EXERCISE_UPDATE_FIELDS,
      );
      const item = await runtime.exerciseCatalog.update(
        access.organizationId,
        access.actorPrincipalId,
        id,
        body as unknown as CreateUlcExerciseCatalogItemInput,
      );
      return Response.json({ item }, { headers: { "cache-control": "private, no-store" } });
    }

    if (deactivate !== null) {
      const id = decodeExerciseCatalogPathIdentifier(deactivate[1]);
      await runtime.exerciseCatalog.deactivate(access.organizationId, id);
      return Response.json({ deactivated: true }, { headers: { "cache-control": "private, no-store" } });
    }

    if (reactivate !== null) {
      const id = decodeExerciseCatalogPathIdentifier(reactivate[1]);
      await runtime.exerciseCatalog.reactivate(access.organizationId, id);
      return Response.json({ reactivated: true }, { headers: { "cache-control": "private, no-store" } });
    }

    if (favorite !== null) {
      const id = decodeExerciseCatalogPathIdentifier(favorite[1]);
      const item = await runtime.exerciseCatalog.setFavorite(
        access.organizationId,
        access.actorPrincipalId,
        id,
        request.method === "PUT",
      );
      return Response.json({ item }, { headers: { "cache-control": "private, no-store" } });
    }

    if (usage !== null) {
      const id = decodeExerciseCatalogPathIdentifier(usage[1]);
      if (request.method === "GET") {
        const [events, summaries] = await Promise.all([
          runtime.exerciseCatalog.listUsage(access.organizationId, id, 100),
          runtime.exerciseCatalog.listUsageSummaries(access.organizationId),
        ]);
        const summary = summaries.find((entry) => entry.exerciseId === id) ?? {
          exerciseId: id,
          usageCount: 0,
          lastUsedAt: null,
        };
        return Response.json(
          { summary, events },
          { headers: { "cache-control": "private, no-store" } },
        );
      }
      const body = await exerciseCatalogJsonBody(
        request,
        EXERCISE_USAGE_FIELDS,
        ["sourceKind"],
      );
      const event = await runtime.exerciseCatalog.recordUsage(
        access.organizationId,
        id,
        body as {
          occurredAt?: string;
          sourceKind: string;
          sourceRef?: string | null;
          note?: string | null;
        },
      );
      if (event === undefined) return exerciseCatalogNotFound();
      return Response.json({ event }, { status: 201, headers: { "cache-control": "private, no-store" } });
    }

    if (privateMedia !== null) {
      const id = decodeExerciseCatalogPathIdentifier(privateMedia[1]);
      if (request.method === "GET") {
        const media = await runtime.exerciseCatalog.listPrivateMedia(
          access.organizationId,
          id,
        );
        return Response.json(
          {
            available: runtime.exerciseCatalogMediaStore !== null,
            maximumBytes: ULC_EXERCISE_CATALOG_PRIVATE_VIDEO_MAX_BYTES,
            media,
          },
          { headers: { "cache-control": "private, no-store" } },
        );
      }
      return uploadExerciseCatalogPrivateMedia(
        request,
        runtime,
        access.organizationId,
        access.actorPrincipalId,
        id,
      );
    }

    if (privateMediaContent !== null) {
      const exerciseId = decodeExerciseCatalogPathIdentifier(
        privateMediaContent[1],
      );
      const mediaId = decodeExerciseCatalogPathIdentifier(
        privateMediaContent[2],
      );
      return exerciseCatalogPrivateMediaContent(
        request,
        runtime,
        access.organizationId,
        exerciseId,
        mediaId,
      );
    }

    if (privateMediaDelete !== null) {
      const exerciseId = decodeExerciseCatalogPathIdentifier(
        privateMediaDelete[1],
      );
      const mediaId = decodeExerciseCatalogPathIdentifier(
        privateMediaDelete[2],
      );
      return deleteExerciseCatalogPrivateMedia(
        runtime,
        access.organizationId,
        exerciseId,
        mediaId,
      );
    }

    return exerciseCatalogNotFound();
  } catch (error) {
    if (error instanceof PrivateExerciseVideoRequestError) {
      return Response.json(
        { error: { code: error.code, message: error.message } },
        {
          status: error.code === "PRIVATE_VIDEO_TOO_LARGE" ? 413 : 400,
          headers: { "cache-control": "private, no-store" },
        },
      );
    }
    return exerciseCatalogErrorResponse(error);
  }
}

async function uploadExerciseCatalogPrivateMedia(
  request: Request,
  runtime: GeneratedPostgresApplicationRuntime,
  organizationId: string,
  actorPrincipalId: string,
  exerciseId: string,
): Promise<Response> {
  const store = runtime.exerciseCatalogMediaStore;
  if (store === null) return exerciseCatalogPrivateMediaUnavailable();

  const item = await runtime.exerciseCatalog.read(
    organizationId,
    actorPrincipalId,
    exerciseId,
  );
  if (item === null) return exerciseCatalogNotFound();

  let contentType: string;
  let fileName: string;
  try {
    contentType = normalizedPrivateVideoContentType(
      request.headers.get("content-type"),
    );
    fileName = normalizedPrivateVideoFileName(
      request.headers.get("x-appbasis-file-name"),
    );
  } catch {
    throw new PrivateExerciseVideoRequestError(
      "INVALID_PRIVATE_VIDEO",
      "Die private Videodatei oder ihre Metadaten sind ungültig.",
    );
  }
  const bytes = await readPrivateExerciseVideoBytes(request);
  const mediaId = crypto.randomUUID();
  const storageKey = privateExerciseVideoStorageKey(
    organizationId,
    exerciseId,
    mediaId,
  );

  await store.put(storageKey, bytes, {
    httpMetadata: { contentType },
    customMetadata: {
      exerciseId,
      organizationId,
      uploadedBy: actorPrincipalId,
    },
  });

  try {
    const media = await runtime.exerciseCatalog.registerPrivateMedia(
      organizationId,
      exerciseId,
      {
        id: mediaId,
        fileName,
        storageKey,
        contentType,
        sizeBytes: bytes.byteLength,
      },
    );
    if (media === undefined) {
      await store.delete(storageKey);
      return exerciseCatalogNotFound();
    }
    return Response.json({ media }, { status: 201, headers: { "cache-control": "private, no-store" } });
  } catch (error) {
    try {
      await store.delete(storageKey);
    } catch {
      // Preserve the metadata failure; orphan cleanup can be retried separately.
    }
    throw error;
  }
}

async function exerciseCatalogPrivateMediaContent(
  request: Request,
  runtime: GeneratedPostgresApplicationRuntime,
  organizationId: string,
  exerciseId: string,
  mediaId: string,
): Promise<Response> {
  const store = runtime.exerciseCatalogMediaStore;
  if (store === null) return exerciseCatalogPrivateMediaUnavailable();
  const media = (
    await runtime.exerciseCatalog.listPrivateMedia(organizationId, exerciseId)
  ).find((entry) => entry.id === mediaId);
  if (media === undefined) return exerciseCatalogNotFound();

  // Never trust storageKey from SQL as a provider access target.
  // Only the exact key derived from this authenticated tenant/request may be read.
  const stored = await readUlcPrivateExerciseMediaWithScope({
    organizationId, exerciseId, mediaId, media, store, range: request.headers,
  });
  if (stored === null) return exerciseCatalogPrivateMediaUnavailable();

  const headers = new Headers({
    "content-type": media.contentType,
    "content-disposition":
      "inline; filename*=UTF-8''" + encodeURIComponent(media.fileName),
    "cache-control": "private, no-store",
    "accept-ranges": "bytes",
    "x-content-type-options": "nosniff",
  });
  if (typeof stored.httpEtag === "string" && stored.httpEtag.length > 0) {
    headers.set("etag", stored.httpEtag);
  }

  let status = 200;
  if (
    request.headers.has("range") &&
    stored.range !== undefined &&
    typeof stored.range.offset === "number" &&
    typeof stored.range.length === "number" &&
    typeof stored.size === "number"
  ) {
    const start = stored.range.offset;
    const end = start + stored.range.length - 1;
    headers.set(
      "content-range",
      "bytes " + String(start) + "-" + String(end) + "/" + String(stored.size),
    );
    headers.set("content-length", String(stored.range.length));
    status = 206;
  } else if (typeof stored.size === "number") {
    headers.set("content-length", String(stored.size));
  }

  const responseBody =
    stored.body instanceof Uint8Array
      ? Uint8Array.from(stored.body).buffer
      : stored.body;
  return new Response(responseBody, { status, headers });
}

async function deleteExerciseCatalogPrivateMedia(
  runtime: GeneratedPostgresApplicationRuntime,
  organizationId: string,
  exerciseId: string,
  mediaId: string,
): Promise<Response> {
  const store = runtime.exerciseCatalogMediaStore;
  if (store === null) return exerciseCatalogPrivateMediaUnavailable();

  const result = await deleteUlcPrivateExerciseMediaWithConfirmation({
    organizationId,
    exerciseId,
    mediaId,
    catalog: runtime.exerciseCatalog,
    store,
  });
  if (result.status === "not-found") return exerciseCatalogNotFound();

  if (result.status !== "deleted") {
    // The media stays marked pending in SQL and hidden from normal reads;
    // the same DELETE can safely retry after independent provider proof.
    // Do not return HTTP 200 until provider absence and SQL finalize agree.
    return Response.json(
      {
        error: {
          code: "EXERCISE_CATALOG_MEDIA_DELETE_UNCONFIRMED",
          message: "Die vollständige Medienlöschung konnte noch nicht bestätigt werden.",
        },
      },
      {
        status: 503,
        headers: {
          "cache-control": "private, no-store",
          "retry-after": "60",
        },
      },
    );
  }
  return Response.json(
    { deleted: true },
    { headers: { "cache-control": "private, no-store" } },
  );
}

class PrivateExerciseVideoRequestError extends Error {
  readonly code: "INVALID_PRIVATE_VIDEO" | "PRIVATE_VIDEO_TOO_LARGE";

  constructor(
    code: "INVALID_PRIVATE_VIDEO" | "PRIVATE_VIDEO_TOO_LARGE",
    message: string,
  ) {
    super(message);
    this.name = "PrivateExerciseVideoRequestError";
    this.code = code;
  }
}

async function readPrivateExerciseVideoBytes(
  request: Request,
): Promise<Uint8Array> {
  const maximumBytes = ULC_EXERCISE_CATALOG_PRIVATE_VIDEO_MAX_BYTES;
  const declaredLength = request.headers.get("content-length");
  if (declaredLength !== null) {
    const parsed = Number(declaredLength);
    if (Number.isFinite(parsed) && parsed > maximumBytes) {
      throw new PrivateExerciseVideoRequestError(
        "PRIVATE_VIDEO_TOO_LARGE",
        "Das private Video darf höchstens 100 MB groß sein.",
      );
    }
  }
  if (request.body === null) {
    throw new PrivateExerciseVideoRequestError(
      "INVALID_PRIVATE_VIDEO",
      "Die Videodatei fehlt.",
    );
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const next = await reader.read();
    if (next.done) break;
    total += next.value.byteLength;
    if (total > maximumBytes) {
      await reader.cancel();
      throw new PrivateExerciseVideoRequestError(
        "PRIVATE_VIDEO_TOO_LARGE",
        "Das private Video darf höchstens 100 MB groß sein.",
      );
    }
    chunks.push(next.value);
  }
  if (total === 0) {
    throw new PrivateExerciseVideoRequestError(
      "INVALID_PRIVATE_VIDEO",
      "Die Videodatei ist leer.",
    );
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

function exerciseCatalogPrivateMediaUnavailable(): Response {
  return Response.json(
    {
      error: {
        code: "EXERCISE_CATALOG_PRIVATE_MEDIA_UNAVAILABLE",
        message: "Private exercise video storage is not configured.",
      },
    },
    {
      status: 503,
      headers: { "cache-control": "private, no-store" },
    },
  );
}

const EXERCISE_CREATE_FIELDS = Object.freeze([
  "name",
  "categoryKey",
  "subcategory",
  "difficultyKey",
  "goal",
  "description",
  "coachingCues",
  "commonMistakes",
  "equipment",
  "videoUrl",
  "videoUrls",
  "groupIds",
  "similarExerciseIds",
  "parameters",
]);

const EXERCISE_UPDATE_FIELDS = EXERCISE_CREATE_FIELDS;

const EXERCISE_DUPLICATE_FIELDS = Object.freeze([
  ...EXERCISE_CREATE_FIELDS,
  "excludeExerciseId",
]);

const EXERCISE_USAGE_FIELDS = Object.freeze([
  "occurredAt",
  "sourceKind",
  "sourceRef",
  "note",
]);

class InvalidExerciseCatalogRequestError extends Error {}

async function exerciseCatalogJsonBody(
  request: Request,
  allowedFields: readonly string[],
  requiredFields: readonly string[],
): Promise<Record<string, unknown>> {
  let value: unknown;
  try {
    value = await request.json();
  } catch {
    throw new InvalidExerciseCatalogRequestError();
  }
  if (
    value === null ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    Object.getPrototypeOf(value) !== Object.prototype
  ) {
    throw new InvalidExerciseCatalogRequestError();
  }
  const body = value as Record<string, unknown>;
  if (
    Object.keys(body).some((key) => !allowedFields.includes(key)) ||
    requiredFields.some(
      (key) => !Object.prototype.hasOwnProperty.call(body, key),
    ) ||
    Object.getOwnPropertySymbols(body).length !== 0
  ) {
    throw new InvalidExerciseCatalogRequestError();
  }
  return body;
}

function decodeExerciseCatalogPathIdentifier(value: string | undefined): string {
  if (value === undefined) throw new InvalidExerciseCatalogRequestError();
  try {
    const decoded = decodeURIComponent(value);
    if (
      decoded.length === 0 ||
      decoded.length > 200 ||
      decoded.trim() !== decoded ||
      decoded.includes("/")
    ) {
      throw new InvalidExerciseCatalogRequestError();
    }
    return decoded;
  } catch (error) {
    if (error instanceof InvalidExerciseCatalogRequestError) throw error;
    throw new InvalidExerciseCatalogRequestError();
  }
}

async function authorizeExerciseCatalogRequest(
  request: Request,
  runtime: GeneratedPostgresApplicationRuntime,
  url: URL,
  action: "view" | "edit",
): Promise<Response | UlcLinzExerciseCatalogAccessScope> {
  const identityHttp = createIdentityHttpHandlers({
    identity: runtime.identity,
    secureCookies: url.protocol === "https:",
  });
  const current = await identityHttp.resolveCurrentIdentity(request);
  if (current instanceof Response) {
    if (current.status >= 400) {
      recordUlcLinzSecurityEvent(runtime.securityEvents, {
        eventType: "authorization.denied",
        actorPrincipalId: null,
        organizationId: null,
        action,
        targetId: "exercise_catalog",
        reasonCode: "identity-access-denied",
      });
    }
    return current;
  }

  try {
    return action === "view"
      ? await runtime.exerciseCatalogAccess.assertViewAccess(current)
      : await runtime.exerciseCatalogAccess.assertEditAccess(current);
  } catch (error) {
    if (error instanceof UlcLinzAuthorizationDeniedError) {
      return Response.json(
        {
          error: {
            code: error.code,
            message: "Exercise catalog access denied.",
          },
        },
        { status: 403 },
      );
    }
    if (isPasswordChangeRequiredError(error)) {
      return identityHttp.identityErrorResponse(error);
    }
    throw error;
  }
}

function exerciseCatalogErrorResponse(error: unknown): Response {
  const transient = ulcWriteLockConflictHttpResponse(error);
  if (transient !== null) return transient;
  if (error instanceof ExerciseCatalogUsageSubjectRequiredError) {
    // No anonymous/direct usage recovery is available in the protected mode.
    return Response.json({
      error: {
        code: "EXERCISE_CATALOG_SUBJECT_REQUIRED",
        message: "Verified subject ownership is required for usage writes.",
      },
    }, { status: 409, headers: { "cache-control": "private, no-store" } });
  }
  if (error instanceof ExerciseCatalogFavoriteDeletedError) {
    return Response.json({
      error: {
        code: "EXERCISE_CATALOG_SUBJECT_DELETED",
        message: "Personal catalog changes are blocked by a deletion marker.",
      },
    }, { status: 409, headers: { "cache-control": "private, no-store" } });
  }
  if (error instanceof UlcExerciseCatalogWriteQuiescedError) {
    return Response.json(
      {
        error: {
          code: error.code,
          message:
            "Exercise catalog writes are temporarily blocked for the guarded runtime cutover.",
        },
      },
      {
        status: 503,
        headers: { "retry-after": "60" },
      },
    );
  }
  if (
    error instanceof UlcExerciseCatalogValidationError ||
    error instanceof StandardExerciseCatalogValidationError ||
    error instanceof InvalidExerciseCatalogRequestError
  ) {
    return invalidExerciseCatalogInput();
  }
  if (
    error instanceof UlcExerciseCatalogNotFoundError ||
    error instanceof UlcExerciseCatalogGroupNotFoundError
  ) {
    return exerciseCatalogNotFound();
  }
  if (error instanceof UlcExerciseCatalogConflictError) {
    return Response.json(
      {
        error: {
          code: error.code,
          message: "An exercise with this name already exists.",
        },
      },
      { status: 409 },
    );
  }
  throw error;
}

function invalidExerciseCatalogInput(): Response {
  return Response.json(
    {
      error: {
        code: "INVALID_EXERCISE_CATALOG_INPUT",
        message: "The exercise catalog input is invalid.",
      },
    },
    { status: 400 },
  );
}

function exerciseCatalogNotFound(): Response {
  return Response.json(
    {
      error: {
        code: "EXERCISE_CATALOG_NOT_FOUND",
        message: "The exercise or training group was not found.",
      },
    },
    { status: 404 },
  );
}

async function athletesModuleResponse(
  request: Request,
  runtime: GeneratedPostgresApplicationRuntime,
  url: URL,
): Promise<Response> {
  if (request.method !== "GET") {
    return athletesMethodNotAllowed();
  }

  const global = await authorizeAthletesRequest(request, runtime, url, "view");
  const scoped = (global instanceof Response ? global.status === 403 : !global.canEdit)
    ? await resolveGroupMasterdata(request, runtime, url) : null;
  if (global instanceof Response && (global.status !== 403 || scoped === null)) return global;
  const access = global instanceof Response ? {organizationId: scoped!.scope.organizationId, canEdit:false} : global;

  return Response.json({
    module: {
      moduleId: "athletes",
      capabilities: ATHLETE_CAPABILITIES,
      optionsEnabled: runtime.exerciseCatalogOptions !== undefined,
    },
    access: {
      view: true,
      edit: access.canEdit,
      organizationId: access.organizationId,
      ...(scoped === null ? {} : { groupEdit: true, groupIds: scoped.scope.groupIds, groupOnly: global instanceof Response }),
    },
  });
}

async function athletesWorkbookResponse(
  request: Request,
  runtime: GeneratedPostgresApplicationRuntime,
  url: URL,
  mode: AthletesExchangeMode,
): Promise<Response> {
  if (request.method !== "GET") {
    return methodNotAllowedFor("GET", "athletes workbook");
  }
  if ([...url.searchParams.keys()].length !== 0) {
    return invalidAthletesMasterdata();
  }

  const access = await authorizeAthletesRequest(request, runtime, url, "view");
  if (access instanceof Response) return access;

  const snapshot = await runtime.athleteMasterdata.readOrganizationSnapshot(
    access.organizationId,
  );
  const workbook = createAthletesWorkbook(snapshot, mode);
  const responseBytes = new Uint8Array(workbook.byteLength);
  responseBytes.set(workbook);

  return new Response(responseBytes.buffer, {
    status: 200,
    headers: {
      "content-type": ATHLETES_XLSX_CONTENT_TYPE,
      "content-disposition":
        mode === "template"
          ? 'attachment; filename="athleten-importvorlage.xlsx"'
          : 'attachment; filename="athleten-export.xlsx"',
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}

async function athletesImportPreviewResponse(
  request: Request,
  runtime: GeneratedPostgresApplicationRuntime,
  url: URL,
): Promise<Response> {
  if (request.method !== "POST") {
    return methodNotAllowedFor("POST", "athletes import preview");
  }
  if ([...url.searchParams.keys()].length !== 0) {
    return invalidAthletesMasterdata();
  }

  const access = await authorizeAthletesRequest(request, runtime, url, "edit");
  if (access instanceof Response) return access;

  const contentType = (request.headers.get("content-type") ?? "")
    .split(";", 1)[0]!
    .trim()
    .toLocaleLowerCase("en");
  if (contentType !== ATHLETES_XLSX_CONTENT_TYPE) {
    return Response.json(
      {
        error: {
          code: "INVALID_IMPORT_CONTENT_TYPE",
          message: "Only XLSX files are supported for athletes import preview.",
        },
      },
      {
        status: 415,
        headers: { "cache-control": "private, no-store" },
      },
    );
  }

  try {
    const bytes = await readRequestBytesLimited(
      request,
      ATHLETES_IMPORT_MAX_FILE_BYTES,
    );
    const snapshot = await runtime.athleteMasterdata.readOrganizationSnapshot(
      access.organizationId,
    );
    const preview = await previewAthletesImport(bytes, snapshot);
    const previewToken = await createAthletesImportPreviewToken(
      bytes,
      snapshot,
      access.organizationId,
    );
    return Response.json(
      {
        preview,
        apply: {
          available:
            preview.summary.errors === 0 &&
            preview.summary.create + preview.summary.update > 0,
          previewToken,
        },
      },
      {
        headers: {
          "cache-control": "private, no-store",
          "x-content-type-options": "nosniff",
        },
      },
    );
  } catch (error) {
    if (error instanceof XlsxRequestBodyError) {
      return Response.json(
        { error: { code: error.code, message: error.message } },
        {
          status: error.code === "IMPORT_FILE_TOO_LARGE" ? 413 : 400,
          headers: {
            "cache-control": "private, no-store",
            "x-content-type-options": "nosniff",
          },
        },
      );
    }
    if (error instanceof AthletesImportFileError) {
      return Response.json(
        { error: { code: error.code, message: error.message } },
        {
          status: error.code === "IMPORT_FILE_TOO_LARGE" ? 413 : 400,
          headers: {
            "cache-control": "private, no-store",
            "x-content-type-options": "nosniff",
          },
        },
      );
    }
    throw error;
  }
}

async function athletesImportApplyResponse(
  request: Request,
  runtime: GeneratedPostgresApplicationRuntime,
  url: URL,
): Promise<Response> {
  if (request.method !== "POST") {
    return methodNotAllowedFor("POST", "athletes import apply");
  }
  if ([...url.searchParams.keys()].length !== 0) {
    return invalidAthletesMasterdata();
  }

  const access = await authorizeAthletesRequest(request, runtime, url, "edit");
  if (access instanceof Response) return access;

  // Session-derived actor only. Preview does not create events; the import's
  // existing per-row create transaction records the event exactly once.
  let importActorId: string | undefined;
  if (runtime.ap15Sql) {
    const identityHttp = createIdentityHttpHandlers({ identity: runtime.identity, secureCookies: url.protocol === "https:" });
    const current = await identityHttp.resolveCurrentIdentity(request);
    if (current instanceof Response) return current;
    importActorId = current.identity.identityId;
  }
  const service = withAp15ImportActor(runtime.athleteMasterdata, importActorId);

  const contentType = (request.headers.get("content-type") ?? "")
    .split(";", 1)[0]!
    .trim()
    .toLocaleLowerCase("en");
  if (contentType !== ATHLETES_XLSX_CONTENT_TYPE) {
    return Response.json(
      {
        error: {
          code: "INVALID_IMPORT_CONTENT_TYPE",
          message: "Only XLSX files are supported for athletes import apply.",
        },
      },
      {
        status: 415,
        headers: { "cache-control": "private, no-store" },
      },
    );
  }

  const expectedPreviewToken =
    request.headers.get("x-appbasis-import-preview-token") ?? "";

  try {
    const bytes = await readRequestBytesLimited(
      request,
      ATHLETES_IMPORT_MAX_FILE_BYTES,
    );
    const snapshot = await runtime.athleteMasterdata.readOrganizationSnapshot(
      access.organizationId,
    );
    const preview = await previewAthletesImport(bytes, snapshot);
    const actualPreviewToken = await createAthletesImportPreviewToken(
      bytes,
      snapshot,
      access.organizationId,
    );
    const result = await applyAthletesImportPreview({
      preview,
      expectedPreviewToken,
      actualPreviewToken,
      organizationId: access.organizationId,
      service,
    });
    return Response.json(
      { result },
      {
        headers: {
          "cache-control": "private, no-store",
          "x-content-type-options": "nosniff",
        },
      },
    );
  } catch (error) {
    if (error instanceof XlsxRequestBodyError) {
      return Response.json(
        { error: { code: error.code, message: error.message } },
        {
          status: error.code === "IMPORT_FILE_TOO_LARGE" ? 413 : 400,
          headers: {
            "cache-control": "private, no-store",
            "x-content-type-options": "nosniff",
          },
        },
      );
    }
    if (error instanceof AthletesImportFileError) {
      return Response.json(
        { error: { code: error.code, message: error.message } },
        {
          status: error.code === "IMPORT_FILE_TOO_LARGE" ? 413 : 400,
          headers: {
            "cache-control": "private, no-store",
            "x-content-type-options": "nosniff",
          },
        },
      );
    }
    if (error instanceof AthletesImportApplyError) {
      return Response.json(
        { error: { code: error.code, message: error.message } },
        {
          status: error.code === "INVALID_IMPORT_TOKEN" ? 400 : 409,
          headers: {
            "cache-control": "private, no-store",
            "x-content-type-options": "nosniff",
          },
        },
      );
    }
    throw error;
  }
}

async function resolveGroupMasterdata(request:Request,runtime:GeneratedPostgresApplicationRuntime,url:URL) {
  if (!runtime.groupMasterdata) return null;
  const identityHttp=createIdentityHttpHandlers({identity:runtime.identity,secureCookies:url.protocol==="https:"});
  const current=await identityHttp.resolveCurrentIdentity(request);
  if(current instanceof Response)return null;
  try {
    return {current,scope:await runtime.groupMasterdata.access(current)};
  } catch(error) {
    if(error instanceof UlcLinzAuthorizationDeniedError || isPasswordChangeRequiredError(error))return null;
    throw error;
  }
}

async function athletesMasterdataResponse(
  request: Request,
  runtime: GeneratedPostgresApplicationRuntime,
  url: URL,
): Promise<Response> {
  if (request.method !== "GET") {
    return athletesMethodNotAllowed();
  }

  const access = await authorizeAthletesRequest(request, runtime, url, "view");
  if (access instanceof Response) {
    if (access.status !== 403) return access;
    const scoped = await resolveGroupMasterdata(request, runtime, url);
    if (!scoped) return access;
    try {
      const result = await runtime.groupMasterdata!.read(scoped.current);
      return Response.json({masterdata:result.masterdata}, {headers:{"cache-control":"private, no-store"}});
    } catch (error) {
      if (error instanceof UlcLinzAuthorizationDeniedError) return access;
      throw error;
    }
  }

  const masterdata = await runtime.athleteMasterdata.readOrganizationSnapshot(
    access.organizationId,
  );
  return Response.json({
    masterdata,
    ...(runtime.registrationCalendar ? { calendarAvailable: true } : {}),
  }, { headers: { "cache-control": "private, no-store" } });
}

async function athletesMasterdataMutationResponse(
  request: Request,
  runtime: GeneratedPostgresApplicationRuntime,
  url: URL,
  unifiedGroup=false,
): Promise<Response> {
  if (request.method !== "POST") {
    return athletesMutationMethodNotAllowed();
  }

  const global = await authorizeAthletesRequest(request, runtime, url, "edit");
  const base = "/api/modules/athletes/masterdata/";
  const route = url.pathname.slice(base.length);
  const scopedRoutes = new Set(["athletes/create-complete","trainers","athlete-contacts","athlete-group-memberships","athlete-group-memberships/end","trainer-group-memberships"]);
  const scopedAllowed = scopedRoutes.has(route) || /^(athletes|trainers|athlete-contacts)\/[^/]+\/update$/.test(route) ||
    unifiedGroup&&/^athlete-contacts\/[^/]+\/delete$/.test(route);
  const scoped = global instanceof Response && global.status === 403 && scopedAllowed
    ? await resolveGroupMasterdata(request, runtime, url) : null;
  if (global instanceof Response && scoped === null) return global;
  const access = global instanceof Response ? {organizationId:scoped!.scope.organizationId,canEdit:false} : global;
  const groupService = runtime.groupMasterdata;
  let ap15ActorIdentityId:string|undefined;
  if(runtime.ap15Sql&&!scoped&&["athletes/create-complete","athletes","trainers"].includes(route)){
    const identityHttp=createIdentityHttpHandlers({identity:runtime.identity,secureCookies:url.protocol==="https:"});
    const current=await identityHttp.resolveCurrentIdentity(request);
    if(current instanceof Response)return current;
    ap15ActorIdentityId=current.identity.identityId;
  }

  try {
    if (route === "training-groups") {
      const body = await athletesJsonBody(request, [
        "name",
        "shortName",
        "description",
        "attendanceMode",
        "sortOrder",
      ]);
      const trainingGroup = await runtime.athleteMasterdata.createTrainingGroup(
        access.organizationId,
        {
          name: body.name as string,
          ...(body.shortName === undefined
            ? {}
            : { shortName: body.shortName as string | null }),
          ...(body.description === undefined
            ? {}
            : { description: body.description as string | null }),
          ...(body.attendanceMode === undefined
            ? {}
            : {
                attendanceMode: body.attendanceMode as
                  | "trainer_roll_call"
                  | "self_registration",
              }),
          ...(body.sortOrder === undefined
            ? {}
            : { sortOrder: body.sortOrder as number }),
        },
      );
      return Response.json({ trainingGroup }, { status: 201 });
    }

    if (route === "athletes/create-complete") {
      const body = await athletesJsonBody(request, [
        "firstName", "lastName", "birthYear", "notes",
        "groupId", "startedOn", "contacts",
      ], ["firstName", "lastName", "groupId", "startedOn", "contacts"]);
      if (
        typeof body.firstName !== "string" ||
        typeof body.lastName !== "string" ||
        (body.birthYear !== undefined && body.birthYear !== null &&
          (typeof body.birthYear !== "number" || !Number.isInteger(body.birthYear))) ||
        (body.notes !== undefined && body.notes !== null &&
          typeof body.notes !== "string") ||
        (body.groupId !== null &&
          (typeof body.groupId !== "string" || !validRequestIdentifier(body.groupId))) ||
        (body.startedOn !== null &&
          (typeof body.startedOn !== "string" ||
            !/^\d{4}-\d{2}-\d{2}$/.test(body.startedOn))) ||
        (body.groupId === null) !== (body.startedOn === null) ||
        !Array.isArray(body.contacts) || body.contacts.length > 6 ||
        !body.contacts.every((entry: unknown) => {
          if (!entry || typeof entry !== "object" || Array.isArray(entry)) return false;
          const contact = entry as Record<string, unknown>;
          const keys = Object.keys(contact);
          return keys.every((key) => [
            "contactName", "relationship", "phone", "isEmergency", "priority", "notes",
          ].includes(key)) &&
            typeof contact.contactName === "string" &&
            typeof contact.phone === "string" &&
            (contact.relationship === undefined || contact.relationship === null ||
              typeof contact.relationship === "string") &&
            (contact.notes === undefined || contact.notes === null ||
              typeof contact.notes === "string") &&
            (contact.isEmergency === undefined || typeof contact.isEmergency === "boolean") &&
            (contact.priority === undefined ||
              (typeof contact.priority === "number" && Number.isInteger(contact.priority)));
        })
      ) throw new InvalidAthletesRequestError();
      const completeInput = {
          athlete: {
            firstName: body.firstName,
            lastName: body.lastName,
            ...(body.birthYear === undefined ? {} : { birthYear: body.birthYear as number | null }),
            ...(body.notes === undefined ? {} : { notes: body.notes as string | null }),
          },
          groupId: body.groupId as string | null,
          startedOn: body.startedOn as string | null,
          contacts: body.contacts as {
            contactName: string;
            relationship?: string | null;
            phone: string;
            isEmergency?: boolean;
            priority?: number;
            notes?: string | null;
          }[],
        };
      if (scoped && (completeInput.groupId === null || completeInput.startedOn === null)) return invalidAthletesMasterdata();
      const athlete = scoped ? await groupService!.createAthlete(scoped.current, {...completeInput,groupId:completeInput.groupId!,startedOn:completeInput.startedOn!}) :
        await (ap15ActorIdentityId===undefined?runtime.athleteMasterdata.createAthleteComplete(access.organizationId,completeInput):runtime.athleteMasterdata.createAthleteComplete(access.organizationId,completeInput,ap15ActorIdentityId));
      return Response.json(athlete, { status: 201 });
    }

    if (route === "athletes") {
      const body = await athletesJsonBody(request, [
        "firstName",
        "lastName",
        "birthYear",
        "notes",
      ]);
      const athlete = await runtime.athleteMasterdata.createAthlete(
        access.organizationId,
        {
          firstName: body.firstName as string,
          lastName: body.lastName as string,
          ...(body.birthYear === undefined
            ? {}
            : { birthYear: body.birthYear as number | null }),
          ...(body.notes === undefined
            ? {}
            : { notes: body.notes as string | null }),
        },
        ...((ap15ActorIdentityId===undefined?[]:[ap15ActorIdentityId]) as [string?]),
      );
      return Response.json({ athlete }, { status: 201 });
    }

    if (route === "trainers") {
      const body = await athletesJsonBody(request, [
        "firstName",
        "lastName",
        "phone",
        "email",
        "notes",
        ...(scoped ? ["groupId"] : []),
      ], scoped ? ["firstName","lastName","groupId"] : []);
      const trainerInput = {
          firstName: body.firstName as string,
          lastName: body.lastName as string,
          ...(body.phone === undefined
            ? {}
            : { phone: body.phone as string | null }),
          ...(body.email === undefined
            ? {}
            : { email: body.email as string | null }),
          ...(body.notes === undefined
            ? {}
            : { notes: body.notes as string | null }),
        };
      if (scoped) return Response.json(await groupService!.createTrainer(scoped.current,{trainer:trainerInput,groupId:body.groupId as string}),{status:201});
      const trainer = await (ap15ActorIdentityId===undefined?runtime.athleteMasterdata.createTrainer(access.organizationId,trainerInput):runtime.athleteMasterdata.createTrainer(access.organizationId,trainerInput,ap15ActorIdentityId));
      return Response.json({ trainer }, { status: 201 });
    }

    if (route === "athlete-contacts") {
      const body = await athletesJsonBody(
        request,
        [
          "athleteId",
          "contactName",
          "relationship",
          "phone",
          "isEmergency",
          "priority",
          "notes",
        ],
        ["athleteId", "contactName", "phone"],
      );
      const contactInput = {
          contactName: body.contactName as string,
          ...(body.relationship === undefined
            ? {}
            : { relationship: body.relationship as string | null }),
          phone: body.phone as string,
          ...(body.isEmergency === undefined
            ? {}
            : { isEmergency: body.isEmergency as boolean }),
          ...(body.priority === undefined
            ? {}
            : { priority: body.priority as number }),
          ...(body.notes === undefined
            ? {}
            : { notes: body.notes as string | null }),
        };
      const contact = scoped ? await groupService!.createContact(scoped.current,body.athleteId as string,contactInput) : await runtime.athleteMasterdata.createAthleteContact(access.organizationId,body.athleteId as string,contactInput);
      if (contact === null) return athletesNotFound();
      return Response.json({ contact }, { status: 201 });
    }

    if (route === "athlete-group-memberships/end") {
      const body = await athletesJsonBody(request, ["athleteId", "groupId"], ["athleteId", "groupId"]);
      if (typeof body.athleteId !== "string" || !validRequestIdentifier(body.athleteId) ||
          typeof body.groupId !== "string" || !validRequestIdentifier(body.groupId)) return invalidAthletesMasterdata();
      if (!runtime.athleteMasterdata.endAthleteGroupMembership) return Response.json({ error: "UNAVAILABLE" }, { status: 503 });
      const ended = scoped ? await groupService!.endAthleteGroup(scoped.current,body.athleteId,body.groupId) : await runtime.athleteMasterdata.endAthleteGroupMembership(access.organizationId, body.athleteId, body.groupId);
      return ended ? Response.json({ ended: true }) : athletesNotFound();
    }

    if (route === "athlete-group-memberships") {
      const body = await athletesJsonBody(request, [
        "athleteId",
        "groupId",
        "startedOn",
        "endedOn",
      ]);
      const input = {
            athleteId: body.athleteId as string,
            groupId: body.groupId as string,
            startedOn: body.startedOn as string,
            ...(body.endedOn === undefined
              ? {}
              : { endedOn: body.endedOn as string | null }),
          };
      const membership = scoped ? await groupService!.addAthleteGroup(scoped.current,input) : await runtime.athleteMasterdata.createAthleteGroupMembership(access.organizationId,input);
      return Response.json({ membership }, { status: 201 });
    }

    if (route === "trainer-group-memberships") {
      const body = await athletesJsonBody(request, [
        "trainerId",
        "groupId",
      ]);
      const input = {
            trainerId: body.trainerId as string,
            groupId: body.groupId as string,
          };
      const membership = scoped ? await groupService!.addTrainerGroup(scoped.current,input) : await runtime.athleteMasterdata.createTrainerGroupMembership(access.organizationId,input);
      return Response.json({ membership }, { status: 201 });
    }

    const contactUpdate = /^athlete-contacts\/([^/]+)\/update$/.exec(route);
    if (contactUpdate !== null) {
      const id = decodePathIdentifier(contactUpdate[1]);
      const body = await athletesJsonBody(
        request,
        [
          "athleteId",
          "contactName",
          "relationship",
          "phone",
          "isEmergency",
          "priority",
          "notes",
        ],
        [
          "athleteId",
          "contactName",
          "relationship",
          "phone",
          "isEmergency",
          "priority",
          "notes",
        ],
      );
      const input = {
          contactName: body.contactName as string,
          relationship: body.relationship as string | null,
          phone: body.phone as string,
          isEmergency: body.isEmergency as boolean,
          priority: body.priority as number,
          notes: body.notes as string | null,
        };
      const contact = scoped ? await groupService!.updateContact(scoped.current,body.athleteId as string,id,input) : await runtime.athleteMasterdata.updateAthleteContact(access.organizationId,body.athleteId as string,id,input);
      if (contact === null) return athletesNotFound();
      return Response.json({ contact });
    }

    const contactDelete = /^athlete-contacts\/([^/]+)\/delete$/.exec(route);
    if (contactDelete !== null) {
      const id = decodePathIdentifier(contactDelete[1]);
      const body = await athletesJsonBody(
        request,
        ["athleteId"],
        ["athleteId"],
      );
      const changed = scoped ? await groupService!.deleteContact(scoped.current,body.athleteId as string,id) : await runtime.athleteMasterdata.deleteAthleteContact(
        access.organizationId,
        body.athleteId as string,
        id,
      );
      if (!changed) return athletesNotFound();
      return Response.json({ deleted: true });
    }

    const update = /^(athletes|trainers|training-groups)\/([^/]+)\/update$/.exec(route);
    if (update !== null) {
      const id = decodePathIdentifier(update[2]);

      if (update[1] === "athletes") {
        const body = await athletesJsonBody(
          request,
          ["firstName", "lastName", "birthYear", "notes"],
          ["firstName", "lastName", "birthYear", "notes"],
        );
        const input = {
            firstName: body.firstName as string,
            lastName: body.lastName as string,
            birthYear: body.birthYear as number | null,
            notes: body.notes as string | null,
          };
        const athlete = scoped ? await groupService!.updateAthlete(scoped.current,id,input) : await runtime.athleteMasterdata.updateAthlete(access.organizationId,id,input);
        if (athlete === null) return athletesNotFound();
        return Response.json({ athlete });
      }

      if (update[1] === "trainers") {
        const body = await athletesJsonBody(
          request,
          ["firstName", "lastName", "phone", "email", "notes"],
          ["firstName", "lastName", "phone", "email", "notes"],
        );
        const input = {
            firstName: body.firstName as string,
            lastName: body.lastName as string,
            phone: body.phone as string | null,
            email: body.email as string | null,
            notes: body.notes as string | null,
          };
        const trainer = scoped ? await groupService!.updateTrainer(scoped.current,id,input) : await runtime.athleteMasterdata.updateTrainer(access.organizationId,id,input);
        if (trainer === null) return athletesNotFound();
        return Response.json({ trainer });
      }

      const body = await athletesJsonBody(
        request,
        ["name", "shortName", "description", "attendanceMode", "sortOrder"],
        ["name", "shortName", "description", "attendanceMode", "sortOrder"],
      );
      const trainingGroup =
        await runtime.athleteMasterdata.updateTrainingGroup(
          access.organizationId,
          id,
          {
            name: body.name as string,
            shortName: body.shortName as string | null,
            description: body.description as string | null,
            attendanceMode: body.attendanceMode as
              | "trainer_roll_call"
              | "self_registration",
            sortOrder: body.sortOrder as number,
          },
        );
      if (trainingGroup === null) return athletesNotFound();
      return Response.json({ trainingGroup });
    }

    const reactivate = /^(athletes|trainers)\/([^/]+)\/reactivate$/.exec(route);
    if (reactivate !== null) {
      const id = decodePathIdentifier(reactivate[2]);
      const changed =
        reactivate[1] === "athletes"
          ? await runtime.athleteMasterdata.reactivateAthlete(
              access.organizationId,
              id,
            )
          : await runtime.athleteMasterdata.reactivateTrainer(
              access.organizationId,
              id,
            );
      if (!changed) return athletesNotFound();
      return Response.json({ reactivated: true });
    }

    const deactivate = /^(athletes|trainers)\/([^/]+)\/deactivate$/.exec(route);
    if (deactivate !== null) {
      const id = decodePathIdentifier(deactivate[2]);
      const changed =
        deactivate[1] === "athletes"
          ? await runtime.athleteMasterdata.deactivateAthlete(
              access.organizationId,
              id,
            )
          : await runtime.athleteMasterdata.deactivateTrainer(
              access.organizationId,
              id,
            );
      if (!changed) return athletesNotFound();
      return Response.json({ deactivated: true });
    }

    return athletesNotFound();
  } catch (error) {
    if (error instanceof UlcLinzAuthorizationDeniedError && scoped) {
      recordUlcLinzSecurityEvent(runtime.securityEvents,{eventType:"authorization.denied",actorPrincipalId:scoped.current.identity.identityId,organizationId:access.organizationId,action:"edit",targetId:"athletes",reasonCode:"scope-denied"});
      return Response.json({error:{code:error.code,message:"Stammdaten access denied."}},{status:403});
    }
    if (error instanceof MasterdataValidationError) {
      return invalidAthletesMasterdata();
    }
    if (error instanceof InvalidAthletesRequestError) {
      return invalidAthletesMasterdata();
    }
    throw error;
  }
}

class InvalidAthletesRequestError extends Error {}

async function athletesJsonBody(
  request: Request,
  allowedFields: readonly string[],
  requiredFields: readonly string[] = [],
): Promise<Record<string, unknown>> {
  let value: unknown;
  try {
    value = await request.json();
  } catch {
    throw new InvalidAthletesRequestError();
  }
  if (
    value === null ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    Object.getPrototypeOf(value) !== Object.prototype
  ) {
    throw new InvalidAthletesRequestError();
  }
  const body = value as Record<string, unknown>;
  if (
    Object.keys(body).some((key) => !allowedFields.includes(key)) ||
    requiredFields.some(
      (key) => !Object.prototype.hasOwnProperty.call(body, key),
    ) ||
    Object.getOwnPropertySymbols(body).length !== 0
  ) {
    throw new InvalidAthletesRequestError();
  }
  return body;
}

function decodePathIdentifier(value: string | undefined): string {
  if (value === undefined) throw new InvalidAthletesRequestError();
  try {
    const decoded = decodeURIComponent(value);
    if (
      decoded.length === 0 ||
      decoded.length > 200 ||
      decoded.trim() !== decoded ||
      decoded.includes("/")
    ) {
      throw new InvalidAthletesRequestError();
    }
    return decoded;
  } catch (error) {
    if (error instanceof InvalidAthletesRequestError) throw error;
    throw new InvalidAthletesRequestError();
  }
}

function invalidAthletesMasterdata(): Response {
  return Response.json(
    {
      error: {
        code: "INVALID_MASTERDATA",
        message: "The Stammdaten input is invalid.",
      },
    },
    { status: 400 },
  );
}

function athletesNotFound(): Response {
  return Response.json(
    {
      error: {
        code: "MASTERDATA_NOT_FOUND",
        message: "The Stammdaten resource was not found.",
      },
    },
    { status: 404 },
  );
}

function athletesMutationMethodNotAllowed(): Response {
  return new Response(
    JSON.stringify({
      error: {
        code: "METHOD_NOT_ALLOWED",
        message: "Only POST is supported for this Stammdaten endpoint.",
      },
    }),
    {
      status: 405,
      headers: {
        "content-type": "application/json; charset=utf-8",
        allow: "POST",
      },
    },
  );
}

async function authorizeAthletesRequest(
  request: Request,
  runtime: GeneratedPostgresApplicationRuntime,
  url: URL,
  action: "view" | "edit",
  moduleKey: "athletes" | "videolab_statistics" = "athletes",
): Promise<
  Response |
  Readonly<{ organizationId: string; canEdit: boolean }>
> {
  const identityHttp = createIdentityHttpHandlers({
    identity: runtime.identity,
    secureCookies: url.protocol === "https:",
  });
  const current = await identityHttp.resolveCurrentIdentity(request);
  if (current instanceof Response) {
    if (current.status >= 400) {
      recordUlcLinzSecurityEvent(runtime.securityEvents, {
        eventType: "authorization.denied",
        actorPrincipalId: null,
        organizationId: null,
        action,
        targetId: moduleKey,
        reasonCode: "identity-access-denied",
      });
    }
    return current;
  }

  try {
    const service = moduleKey === "athletes" ? runtime.athletesAccess : runtime.videoLabStatisticsAccess;
    if (!service) return Response.json({ error: "STATISTICS_ACCESS_UNAVAILABLE" }, { status: 503 });
    return action === "view"
      ? await service.assertViewAccess(current)
      : await service.assertEditAccess(current);
  } catch (error) {
    if (error instanceof UlcLinzAuthorizationDeniedError) {
      return Response.json(
        {
          error: {
            code: error.code,
            message: moduleKey === "athletes" ? "Stammdaten access denied." : "Zeitmessung access denied.",
          },
        },
        { status: 403 },
      );
    }
    if (isPasswordChangeRequiredError(error)) {
      return identityHttp.identityErrorResponse(error);
    }
    throw error;
  }
}

async function countdownModuleResponse(
  request: Request,
  runtime: GeneratedPostgresApplicationRuntime,
  url: URL,
  secret: string,
): Promise<Response> {
  if (request.method !== "GET") {
    return methodNotAllowed("GET");
  }

  const denied = await authorizeCountdownRequest(request, runtime, url, secret);
  if (denied !== null) return denied;

  return Response.json({
    module: {
      moduleId: "countdown",
      capability: COUNTDOWN_CAPABILITIES.view,
    },
    access: {
      view: true,
    },
  });
}

async function countdownPlanResponse(
  request: Request,
  runtime: GeneratedPostgresApplicationRuntime,
  url: URL,
  secret: string,
): Promise<Response> {
  if (request.method !== "POST") {
    return methodNotAllowed("POST");
  }

  const denied = await authorizeCountdownRequest(request, runtime, url, secret);
  if (denied !== null) return denied;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return invalidCountdownConfiguration();
  }
  if (body === null || typeof body !== "object" || Array.isArray(body)) {
    return invalidCountdownConfiguration();
  }

  try {
    const input = body as {
      rounds?: unknown;
      workSeconds?: unknown;
      restSeconds?: unknown;
      workAnnouncementIntervalSeconds?: unknown;
      restAnnouncementIntervalSeconds?: unknown;
    };
    const configuration = normalizeCountdownConfiguration({
      rounds: input.rounds as number,
      workSeconds: input.workSeconds as number,
      restSeconds: input.restSeconds as number,
      ...(input.workAnnouncementIntervalSeconds === undefined
        ? {}
        : {
            workAnnouncementIntervalSeconds:
              input.workAnnouncementIntervalSeconds as number,
          }),
      ...(input.restAnnouncementIntervalSeconds === undefined
        ? {}
        : {
            restAnnouncementIntervalSeconds:
              input.restAnnouncementIntervalSeconds as number,
          }),
    });
    const timeline = createCountdownTimeline(configuration);
    return Response.json({ configuration, timeline });
  } catch {
    return invalidCountdownConfiguration();
  }
}

async function authorizeCountdownRequest(
  request: Request,
  runtime: GeneratedPostgresApplicationRuntime,
  url: URL,
  secret: string,
): Promise<Response | null> {
  const identityHttp = createIdentityHttpHandlers({
    identity: runtime.identity,
    secureCookies: url.protocol === "https:",
  });
  const current = await identityHttp.resolveCurrentIdentity(request);
  if (current instanceof Response) {
    if (current.status >= 400) {
      recordUlcLinzSecurityEvent(runtime.securityEvents, {
        eventType: "authorization.denied",
        actorPrincipalId: null,
        organizationId: null,
        action: "view",
        targetId: await countdownAuditTargetId(request, secret),
        reasonCode: "identity-access-denied",
      });
    }
    return current;
  }

  try {
    const delegated=await runtime.athleteModuleDelegation?.authorizePersonalCountdown(current);
    if(delegated===false)throw new UlcLinzCountdownAccessDeniedError();
    if(delegated!==true)await runtime.countdownAccess.assertViewAccess(current);
    return null;
  } catch (error) {
    if (error instanceof UlcLinzCountdownAccessDeniedError) {
      return Response.json(
        {
          error: {
            code: error.code,
            message: "Countdown access denied.",
          },
        },
        { status: 403 },
      );
    }
    if (isPasswordChangeRequiredError(error)) {
      return identityHttp.identityErrorResponse(error);
    }
    throw error;
  }
}

async function countdownAuditTargetId(
  request: Request,
  secret: string,
): Promise<string> {
  const correlation = request.headers.get(AUDIT_CORRELATION_HEADER);
  const proof = request.headers.get(AUDIT_CORRELATION_PROOF_HEADER);
  if (
    correlation === null ||
    proof === null ||
    !AUDIT_CORRELATION_PATTERN.test(correlation) ||
    !AUDIT_CORRELATION_PROOF_PATTERN.test(proof)
  ) {
    return "countdown";
  }

  try {
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"],
    );
    const verified = await crypto.subtle.verify(
      "HMAC",
      key,
      hexBytes(proof),
      new TextEncoder().encode(`ulc-linz-d4:${correlation}`),
    );
    return verified ? `countdown:smoke:${correlation}` : "countdown";
  } catch {
    return "countdown";
  }
}

function hexBytes(value: string): ArrayBuffer {
  const buffer = new ArrayBuffer(value.length / 2);
  const bytes = new Uint8Array(buffer);
  for (let index = 0; index < value.length; index += 2) {
    bytes[index / 2] = Number.parseInt(value.slice(index, index + 2), 16);
  }
  return buffer;
}

function invalidCountdownConfiguration(): Response {
  return Response.json(
    {
      error: {
        code: "INVALID_COUNTDOWN_CONFIGURATION",
        message: "The countdown configuration is invalid.",
      },
    },
    { status: 400 },
  );
}

function athletesMethodNotAllowed(): Response {
  return new Response(
    JSON.stringify({
      error: {
        code: "METHOD_NOT_ALLOWED",
        message: "Only GET is supported for this Stammdaten endpoint.",
      },
    }),
    {
      status: 405,
      headers: {
        "content-type": "application/json; charset=utf-8",
        allow: "GET",
      },
    },
  );
}

function methodNotAllowedFor(
  allow: string,
  label: string,
): Response {
  return new Response(
    JSON.stringify({
      error: {
        code: "METHOD_NOT_ALLOWED",
        message: `Only ${allow} is supported for this ${label} endpoint.`,
      },
    }),
    {
      status: 405,
      headers: {
        "content-type": "application/json; charset=utf-8",
        allow,
      },
    },
  );
}

function methodNotAllowed(method: "GET" | "POST"): Response {
  return new Response(
    JSON.stringify({
      error: {
        code: "METHOD_NOT_ALLOWED",
        message: `Only ${method} is supported for this countdown endpoint.`,
      },
    }),
    {
      status: 405,
      headers: {
        "content-type": "application/json; charset=utf-8",
        allow: method,
      },
    },
  );
}

function isPasswordChangeRequiredError(
  error: unknown,
): error is Error & { readonly code: "PASSWORD_CHANGE_REQUIRED" } {
  return (
    error instanceof Error &&
    error.name === "IdentityError" &&
    "code" in error &&
    (error as { readonly code?: unknown }).code === "PASSWORD_CHANGE_REQUIRED"
  );
}

function runtimeConfiguration(
  env: unknown,
): GeneratedPostgresApplicationRuntimeOptions | null {
  if (!isRecord(env)) return null;
  const hyperdrive = env.HYPERDRIVE;
  const securityLogHyperdrive = env.SECURITY_LOG_HYPERDRIVE;
  if (!isRecord(hyperdrive) || !isRecord(securityLogHyperdrive)) return null;

  const connectionString = normalizedPostgresConnectionString(
    hyperdrive.connectionString,
  );
  const securityLogConnectionString = normalizedPostgresConnectionString(
    securityLogHyperdrive.connectionString,
  );
  const baseURL = normalizedHttpsOrigin(env.APPBASIS_BASE_URL);
  const secret = normalizedSecret(env.BETTER_AUTH_SECRET);
  if (
    connectionString === null ||
    securityLogConnectionString === null ||
    connectionString === securityLogConnectionString ||
    baseURL === null ||
    secret === null
  ) {
    return null;
  }

  const pilotTrainingGuard = pilotTrainingWriteGuardActivation(
    env, connectionString, securityLogConnectionString,
  );
  if (pilotTrainingGuard === "invalid") return null;

  const exerciseCatalogMediaStore =
    resolveUlcExerciseCatalogObjectStore(env.EXERCISE_MEDIA);

  return Object.freeze({
    connectionString,
    securityLogConnectionString,
    baseURL,
    secret,
    ...(exerciseCatalogMediaStore === null
      ? {}
      : { exerciseCatalogMediaStore }),
    // Only a separately approved Preview Worker variable activates P03-I.
    // Wrong Preview identity or DB role returns 503, not legacy writes.
    ...(pilotTrainingGuard === "enabled"
      ? { trainingSessionWriteGuardMode: "require-live-training-actor-transaction" as const }
      : {}),
    // Preserve the established signed T15 production calendar without
    // adopting Preview flags. The exact existing production origin, four
    // production bindings, app role, active DB trigger and DML readiness
    // must independently pass before any calendar repository is constructed.
    ...(env.APPBASIS_REGISTRATION_CALENDAR_V17 === "enabled" &&
        env.APPBASIS_RUNTIME_ENVIRONMENT === "generated-preview-ulc-linz" &&
        env.APPBASIS_GENERATED_APP_ID === "ulc-linz"
      ? { registrationCalendarActivation: "isolated-preview-v17" as const }
      : isUlcG04ProtectedProductionOrigin(baseURL, env)
        ? { registrationCalendarActivation: "protected-production-v17" as const }
        : {}),
  });
}

async function flushSecurityEventsSafely(
  runtime: GeneratedPostgresApplicationRuntime,
): Promise<void> {
  try {
    await runtime.securityEvents.flush();
  } catch {
    logWorkerError(
      "generated_worker_security_event_flush_failed",
      "SECURITY_EVENT_FLUSH_ERROR",
    );
  }
}

async function closeRuntimeSafely(
  runtime: GeneratedPostgresApplicationRuntime,
): Promise<void> {
  try {
    await runtime.close();
  } catch {
    logWorkerError("generated_worker_runtime_close_failed", "RUNTIME_CLOSE_ERROR");
  }
}

function logWorkerError(event: string, errorKind: WorkerErrorKind): void {
  try {
    console.error(JSON.stringify({ event, errorKind }));
  } catch {
    // Logging must never replace an application response.
  }
}

function normalizedPostgresConnectionString(value: unknown): string | null {
  if (typeof value !== "string" || value.trim() !== value) return null;
  try {
    const url = new URL(value);
    if (
      (url.protocol !== "postgres:" && url.protocol !== "postgresql:") ||
      url.hostname.length === 0
    ) {
      return null;
    }
    return value;
  } catch {
    return null;
  }
}

function normalizedHttpsOrigin(value: unknown): string | null {
  if (typeof value !== "string" || value.trim() !== value) return null;
  try {
    const url = new URL(value);
    if (
      url.protocol !== "https:" ||
      url.hostname.length === 0 ||
      url.username.length > 0 ||
      url.password.length > 0 ||
      (url.pathname !== "" && url.pathname !== "/") ||
      url.search.length > 0 ||
      url.hash.length > 0
    ) {
      return null;
    }
    return url.origin;
  } catch {
    return null;
  }
}

function normalizedSecret(value: unknown): string | null {
  return typeof value === "string" &&
    value.trim() === value &&
    value.length >= 32
    ? value
    : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
