import {
  TRAINING_PLAN_CAPABILITIES,
  TrainingPlanConflictError,
  TrainingPlanGeneratedIdConflictError,
  TrainingPlanSubjectDeletedError,
  TrainingPlanTargetOccupiedError,
  TrainingPlanValidationError,
  normalizeTrainingPlanDate,
  normalizeTrainingPlanIdentifier,
  type CreateTrainingPlanDraftInput,
  type TrainingPlanItemInput,
  type TrainingPlanSnapshot,
  type UpdateTrainingPlanDraftInput,
} from "@appbasis/training-plans";
import {
  TrainingBlockValidationError,
} from "@appbasis/training-blocks";
import { createIdentityHttpHandlers } from "@appbasis/identity/http";

import { UlcLinzAuthorizationDeniedError } from "./authorization";
import {
  UlcTrainingBlockParameterError,
  UlcTrainingBlockReferenceError,
} from "./training-blocks-service";
import {
  type HistorySources,
  UlcTrainingPlanUsageIncompleteError,
  UlcTrainingPlanUsageReconciliationUnavailableError,
  UlcTrainingPlanReferenceError,
  UlcTrainingPlanTemplateSaveError,
} from "./training-plans-service";
import { recordUlcLinzSecurityEvent } from "./security-events";
import type { GeneratedPostgresApplicationRuntime } from "./postgres";

class InvalidTrainingPlanRequestError extends Error {}

const CREATE_FIELDS = Object.freeze([
  "subjectId",
  "planDate",
  "note",
  "historySources",
  "focuses",
  "items",
]);
const UPDATE_FIELDS = Object.freeze([
  "expectedRevision",
  "note",
  "historySources",
  "focuses",
  "items",
]);
const COPY_FIELDS = Object.freeze([
  "expectedSourceRevision",
  "targetSubjectId",
  "targetDate",
]);
const SAVE_BLOCK_TEMPLATE_FIELDS = Object.freeze([
  "planId",
  "blockItemId",
  "exerciseIds",
  "expectedRevision",
  "audienceId", "audienceIds", "category", "durationMinutes", "note",
  "name",
]);

export async function trainingPlansHttpResponse(
  request: Request,
  runtime: GeneratedPostgresApplicationRuntime,
  url: URL,
): Promise<Response> {
  if (url.pathname === "/api/modules/training-plans") {
    return trainingPlansModuleResponse(request, runtime, url);
  }
  if (url.pathname === "/api/modules/training-plans/transfer-options") {
    if (request.method !== "GET") return methodNotAllowedFor("GET", "transfer options");
    const access = await authorizeTrainingPlansRequest(request, runtime, url, "edit");
    if (access instanceof Response) return access;
    try {
      if ([...url.searchParams.keys()].length !== 1) return invalidTrainingPlanInput();
      const date = normalizeTrainingPlanDate(url.searchParams.get("date"));
      return privateJson({date, subjects:await runtime.trainingPlans.listSubjects(access.organizationId,date)});
    } catch (error) { return trainingPlanErrorResponse(error); }
  }
  if (url.pathname === "/api/modules/training-plans/week") {
    return trainingPlansWeekResponse(request, runtime, url);
  }
  if (url.pathname === "/api/modules/training-plans/day") {
    return trainingPlansDayResponse(request, runtime, url);
  }
  if (url.pathname === "/api/modules/training-plans/overview") {
    return trainingPlansOverviewResponse(request, runtime, url);
  }
  if (
    url.pathname ===
    "/api/modules/training-plans/block-template-save-options"
  ) {
    return trainingPlanBlockTemplateSaveOptionsResponse(
      request,
      runtime,
      url,
    );
  }
  if (url.pathname === "/api/modules/training-plans/block-templates") {
    return trainingPlanBlockTemplateSaveResponse(request, runtime, url);
  }
  if (
    url.pathname.startsWith(
      "/api/modules/training-plans/block-templates/",
    )
  ) {
    return trainingPlanBlockTemplateResponse(request, runtime, url);
  }

  const base = "/api/modules/training-plans/";
  if (!url.pathname.startsWith(base)) {
    return trainingPlanNotFound();
  }
  const route = url.pathname.slice(base.length);
  const update = /^([^/]+)\/update$/.exec(route);
  const copy = /^([^/]+)\/copy$/.exec(route);
  const finalize = /^([^/]+)\/finalize-usage$/.exec(route);
  if (update === null && copy === null && finalize === null) {
    return trainingPlanNotFound();
  }
  if (request.method !== "POST") {
    return methodNotAllowedFor("POST", "training plan");
  }
  if ([...url.searchParams.keys()].length !== 0) {
    return invalidTrainingPlanInput();
  }

  const access = await authorizeTrainingPlansRequest(
    request,
    runtime,
    url,
    "edit",
  );
  if (access instanceof Response) return access;

  try {
    const encodedPlanId = update?.[1] ?? copy?.[1] ?? finalize?.[1];
    if (encodedPlanId === undefined) return trainingPlanNotFound();
    const planId = decodeIdentifier(encodedPlanId);

    if (finalize !== null) {
      const body = await trainingPlanJsonObject(
        request,
        ["expectedRevision"],
        ["expectedRevision"],
      );
      const plan = await runtime.trainingPlans.finalizeVerifiedBlockUsage(
        access.organizationId,
        planId,
        requiredRevision(body.expectedRevision),
      );
      return plan === undefined
        ? trainingPlanNotFound()
        : privateJson({
            plan: trainingPlanClientSnapshot(plan),
            usageReconciled: true,
          });
    }

    if (copy !== null) {
      const body = await trainingPlanJsonObject(
        request,
        COPY_FIELDS,
        ["expectedSourceRevision", "targetSubjectId", "targetDate"],
      );
      if (
        typeof body.targetSubjectId !== "string" ||
        typeof body.targetDate !== "string"
      ) {
        throw new InvalidTrainingPlanRequestError();
      }
      const plan = await runtime.trainingPlans.copyCurrentTo(
        access.organizationId,
        planId,
        requiredRevision(body.expectedSourceRevision),
        normalizeTrainingPlanIdentifier(
          body.targetSubjectId,
          "Training plan copy target subject",
        ),
        normalizeTrainingPlanDate(body.targetDate),
      );
      if (plan === undefined) return trainingPlanNotFound();
      return privateJson(
        { plan: trainingPlanClientSnapshot(plan) },
        { status: 201 },
      );
    }

    const body = await trainingPlanUpdateBody(request);
    const denied = await authorizeHistory(request, runtime, url, access, body.input);
    if (denied) return denied;
    const current = await runtime.trainingPlans.findCurrent(
      access.organizationId,
      planId,
    );
    if (current === undefined) return trainingPlanNotFound();
    if (current.currentRevision !== body.expectedRevision) {
      throw new TrainingPlanConflictError(
        body.expectedRevision,
        current.currentRevision,
      );
    }
    /* ULC_T54_V3_CLIENT_CONTRACT_GUARD_V1 */
    const hasDetailedSets = current.revision.items.some((item) =>
      item.kind === "exercise"
        ? Array.isArray(item.setDetails) && item.setDetails.length > 0
        : item.exercises.some((exercise) =>
            Array.isArray(exercise.setDetails) && exercise.setDetails.length > 0,
          ),
    );
    if ((current.revision.focuses && body.input.focuses === undefined) ||
        hasDetailedSets && request.headers.get("X-ULC-Training-Plan-Contract") !== "t52-v3") {
      return privateJson({
        error: {
          code: "ULC_TRAINING_PLAN_CLIENT_UPDATE_REQUIRED",
          message: "Diese App-Version ist veraltet. Bitte die Seite neu laden, bevor du den Plan speicherst.",
        },
      }, { status: 409 });
    }
    const plan = await runtime.trainingPlans.update(
      access.organizationId,
      planId,
      body.expectedRevision,
      body.input,
    );
    if (plan === undefined) return trainingPlanNotFound();
    return privateJson({ plan: trainingPlanClientSnapshot(plan) });
  } catch (error) {
    return trainingPlanErrorResponse(error);
  }
}

async function trainingPlansModuleResponse(
  request: Request,
  runtime: GeneratedPostgresApplicationRuntime,
  url: URL,
): Promise<Response> {
  if (request.method !== "GET" && request.method !== "POST") {
    return methodNotAllowedFor("GET, POST", "training plans");
  }
  if ([...url.searchParams.keys()].length !== 0) {
    return invalidTrainingPlanInput();
  }

  const access = await authorizeTrainingPlansRequest(
    request,
    runtime,
    url,
    request.method === "GET" ? "view" : "edit",
  );
  if (access instanceof Response) return access;

  try {
    if (request.method === "GET") {
      const { subjects, overviewGroups, blockTemplates } =
        await runtime.trainingPlans.listModuleDependencies(access.organizationId);
      return privateJson({
        module: {
          moduleId: "training_planning",
          capabilities: TRAINING_PLAN_CAPABILITIES,
          features: {
            weekView: true,
            autosave: true,
            manualSave: true,
            confirmOnLeave: true,
            optimisticConcurrency: true,
            attendanceSummary: true,
            attendanceFilter: true,
            groupWeekOverview: true,
            planCopy: true,
            blockTemplateAdoption: true,
            blockTemplateSaveBack: true,
          },
        },
        access: { view: true, edit: access.canEdit },
        subjects,
        overviewGroups,
        blockTemplates,
      });
    }

    const input = await trainingPlanCreateBody(request);
    const denied = await authorizeHistory(request, runtime, url, access, input);
    if (denied) return denied;
    const plan = await runtime.trainingPlans.create(
      access.organizationId,
      input,
    );
    return privateJson(
      { plan: trainingPlanClientSnapshot(plan) },
      { status: 201 },
    );
  } catch (error) {
    return trainingPlanErrorResponse(error);
  }
}

async function trainingPlanBlockTemplateSaveOptionsResponse(
  request: Request,
  runtime: GeneratedPostgresApplicationRuntime,
  url: URL,
): Promise<Response> {
  if (request.method !== "GET") {
    return methodNotAllowedFor(
      "GET",
      "training plan block template save options",
    );
  }
  if ([...url.searchParams.keys()].length !== 0) {
    return invalidTrainingPlanInput();
  }

  const access = await authorizeTrainingPlansRequest(
    request,
    runtime,
    url,
    "edit",
    true,
  );
  if (access instanceof Response) return access;

  try {
    const audiences =
      await runtime.trainingPlans.listBlockTemplateAudiences(
        access.organizationId,
      );
    return privateJson({ audiences });
  } catch (error) {
    return trainingPlanErrorResponse(error);
  }
}

async function trainingPlanBlockTemplateSaveResponse(
  request: Request,
  runtime: GeneratedPostgresApplicationRuntime,
  url: URL,
): Promise<Response> {
  if (request.method !== "POST") {
    return methodNotAllowedFor(
      "POST",
      "training plan block template save",
    );
  }
  if ([...url.searchParams.keys()].length !== 0) {
    return invalidTrainingPlanInput();
  }

  const access = await authorizeTrainingPlansRequest(
    request,
    runtime,
    url,
    "edit",
    true,
  );
  if (access instanceof Response) return access;

  try {
    const body = await trainingPlanJsonObject(
      request,
      SAVE_BLOCK_TEMPLATE_FIELDS,
      [
        "planId",
        "blockItemId",
        "expectedRevision",
      ],
    );
    if (
      typeof body.planId !== "string" ||
      typeof body.blockItemId !== "string" ||
      (body.audienceIds === undefined ? typeof body.audienceId !== "string" :
        body.audienceId !== undefined || !Array.isArray(body.audienceIds) ||
        body.audienceIds.length > 100 || body.audienceIds.some(id => typeof id !== "string")) ||
      (body.note != null && typeof body.note !== "string") ||
      (body.durationMinutes != null && typeof body.durationMinutes !== "number") ||
      (body.category != null && typeof body.category !== "string") ||
      (body.name !== undefined && typeof body.name !== "string")
    ) {
      throw new InvalidTrainingPlanRequestError();
    }
    const template = await runtime.trainingPlans.saveBlockAsTemplate(
      access.organizationId,
      {
        planId: normalizeTrainingPlanIdentifier(
          body.planId,
          "Training plan id",
        ),
        ...(body.exerciseIds === undefined ? {} : {
          exerciseIds: Array.isArray(body.exerciseIds)
            ? body.exerciseIds.map(id => normalizeTrainingPlanIdentifier(id, "Exercise item id"))
            : [],
        }),
        blockItemId: normalizeTrainingPlanIdentifier(
          body.blockItemId,
          "Training plan block item id",
        ),
        expectedRevision: requiredRevision(body.expectedRevision),
        ...(Array.isArray(body.audienceIds)
          ? { audienceIds:body.audienceIds.map(id=>normalizeTrainingPlanIdentifier(id,"Audience")) }
          : { audienceId:normalizeTrainingPlanIdentifier(body.audienceId,"Audience") }),
        ...(body.category !== undefined && {category:body.category}),
        ...(body.durationMinutes !== undefined && {durationMinutes:body.durationMinutes}),
        ...(body.note !== undefined && {note:body.note}),
        ...(body.name === undefined ? {} : { name: body.name }),
      },
    );
    if (template === undefined) return trainingPlanNotFound();
    return privateJson({ template }, { status: 201 });
  } catch (error) {
    return trainingPlanErrorResponse(error);
  }
}

async function trainingPlanBlockTemplateResponse(
  request: Request,
  runtime: GeneratedPostgresApplicationRuntime,
  url: URL,
): Promise<Response> {
  if (request.method !== "GET") {
    return methodNotAllowedFor("GET", "training plan block template");
  }

  const prefix = "/api/modules/training-plans/block-templates/";
  const encodedId = url.pathname.slice(prefix.length);
  if (encodedId.length === 0 || encodedId.includes("/")) {
    return trainingPlanBlockTemplateNotFound();
  }
  if (
    url.searchParams.getAll("revision").length !== 1 ||
    [...url.searchParams.keys()].some((key) => key !== "revision")
  ) {
    return invalidTrainingPlanInput();
  }

  const access = await authorizeTrainingPlansRequest(
    request,
    runtime,
    url,
    "view",
  );
  if (access instanceof Response) return access;

  try {
    const blockId = decodeIdentifier(encodedId);
    const revisionRaw = url.searchParams.get("revision");
    if (
      revisionRaw === null ||
      !/^[1-9]\d*$/.test(revisionRaw)
    ) {
      throw new InvalidTrainingPlanRequestError();
    }
    const revision = requiredRevision(Number(revisionRaw));
    const template = await runtime.trainingPlans.findBlockTemplate(
      access.organizationId,
      blockId,
      revision,
    );
    if (template === undefined) {
      return trainingPlanBlockTemplateNotFound();
    }
    return privateJson({ template });
  } catch (error) {
    return trainingPlanErrorResponse(error);
  }
}

async function trainingPlansOverviewResponse(
  request: Request,
  runtime: GeneratedPostgresApplicationRuntime,
  url: URL,
): Promise<Response> {
  if (request.method !== "GET") {
    return methodNotAllowedFor("GET", "training plan overview");
  }

  const access = await authorizeTrainingPlansRequest(
    request,
    runtime,
    url,
    "view",
  );
  if (access instanceof Response) return access;

  try {
    const { groupId, weekStart } = trainingPlanOverviewQuery(url);
    const overview = await runtime.trainingPlans.groupWeekOverview(
      access.organizationId,
      groupId,
      weekStart,
      access.registrationGroups?.includes(groupId) ?? false,
    );
    return privateJson({ overview });
  } catch (error) {
    return trainingPlanErrorResponse(error);
  }
}

async function trainingPlansDayResponse(
  request: Request,
  runtime: GeneratedPostgresApplicationRuntime,
  url: URL,
): Promise<Response> {
  if (request.method !== "GET") {
    return methodNotAllowedFor("GET", "training plan day");
  }

  const access = await authorizeTrainingPlansRequest(
    request,
    runtime,
    url,
    "view",
  );
  if (access instanceof Response) return access;

  try {
    const { subjectId, planDate } = trainingPlanDayQuery(url);
    const subjects = await runtime.trainingPlans.listSubjects(
      access.organizationId,
    );
    if (!subjects.some((subject) => subject.id === subjectId)) {
      throw new UlcTrainingPlanReferenceError("subject", subjectId);
    }
    const plan = await runtime.trainingPlans.findCurrentBySubjectDate(
      access.organizationId,
      subjectId,
      planDate,
    );
    return privateJson({
      subjectId,
      planDate,
      plan: plan === undefined ? null : trainingPlanClientSnapshot(plan),
    });
  } catch (error) {
    return trainingPlanErrorResponse(error);
  }
}

async function trainingPlansWeekResponse(
  request: Request,
  runtime: GeneratedPostgresApplicationRuntime,
  url: URL,
): Promise<Response> {
  if (request.method !== "GET") {
    return methodNotAllowedFor("GET", "training plan week");
  }

  const access = await authorizeTrainingPlansRequest(
    request,
    runtime,
    url,
    "view",
  );
  if (access instanceof Response) return access;

  try {
    const { subjectId, weekStart } = trainingPlanWeekQuery(url);
    const subjects = await runtime.trainingPlans.listSubjects(
      access.organizationId,
    );
    if (!subjects.some((subject) => subject.id === subjectId)) {
      throw new UlcTrainingPlanReferenceError("subject", subjectId);
    }
    const weekEnd = addCalendarDays(weekStart, 6);
    const [plans, attendance, registrations] = await Promise.all([
      runtime.trainingPlans.listForSubjectDateRange(
        access.organizationId,
        subjectId,
        weekStart,
        weekEnd,
      ),
      runtime.trainingPlans.listAttendanceForSubjectDateRange(
        access.organizationId,
        subjectId,
        weekStart,
        weekEnd,
      ),
      access.registrationGroups?.length ? runtime.trainingPlans.listSubjectIntentions?.(
        access.organizationId, access.registrationGroups, subjectId, weekStart, weekEnd,
      ) : undefined,
    ]);
    return privateJson({
      ...(registrations && { registrations }),
      subjectId,
      weekStart,
      weekEnd,
      plans: plans.map(trainingPlanClientSnapshot),
      attendance,
    });
  } catch (error) {
    return trainingPlanErrorResponse(error);
  }
}

async function authorizeHistory(request: Request, runtime: GeneratedPostgresApplicationRuntime,
  url: URL, target: { organizationId:string; actorPrincipalId:string }, input: HistorySources) {
  if (!input.historySources?.length) return;
  const source = await authorizeTrainingPlansRequest(request, runtime, url, "view");
  if (source instanceof Response) return source;
  if (source.organizationId !== target.organizationId || source.actorPrincipalId !== target.actorPrincipalId)
    return privateJson({error:{code:"ULC_AUTHORIZATION_DENIED"}},{status:403});
}

async function authorizeTrainingPlansRequest(
  request: Request,
  runtime: GeneratedPostgresApplicationRuntime,
  url: URL,
  action: "view" | "edit",
  requireTrainingBlocksEdit = false,
): Promise<
  | Response
  | Readonly<{
      organizationId: string;
      actorPrincipalId: string;
      canEdit: boolean;
      registrationGroups?: readonly string[];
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
        targetId: "training_planning",
        reasonCode: "identity-access-denied",
      });
    }
    return current;
  }

  try {
    const trainingPlanAccess =
      action === "view"
        ? await runtime.trainingPlansAccess.assertViewAccess(current)
        : await runtime.trainingPlansAccess.assertEditAccess(current);
    // Planning has organization scope. A transfer requires both permissions
    // for the same principal, independently of any client-side group filter.
    if (action === "edit" && (url.pathname.endsWith("/copy") || url.pathname.endsWith("/transfer-options"))) {
      const view = await runtime.trainingPlansAccess.assertViewAccess(current);
      if (view.organizationId !== trainingPlanAccess.organizationId ||
          view.actorPrincipalId !== trainingPlanAccess.actorPrincipalId)
        return privateJson({error:{code:"ULC_AUTHORIZATION_DENIED"}},{status:403});
    }
    if (["/api/modules/training-plans/overview","/api/modules/training-plans/week"].includes(url.pathname) && runtime.kindertrainingAccess) {
      try {
        const scope = await runtime.kindertrainingAccess.assertViewAccess(current);
        if (scope.organizationId === trainingPlanAccess.organizationId &&
            scope.actorPrincipalId === trainingPlanAccess.actorPrincipalId) {
          return { ...trainingPlanAccess, registrationGroups: scope.scope === "trainer" ? scope.groupIds : ["ulc-linz-irg"] };
        }
      } catch (error) {
        if (!(error instanceof UlcLinzAuthorizationDeniedError)) throw error;
      }
    }
    if (!requireTrainingBlocksEdit) return trainingPlanAccess;

    const trainingBlockAccess =
      await runtime.trainingBlocksAccess.assertEditAccess(current);
    if (
      trainingBlockAccess.organizationId !==
        trainingPlanAccess.organizationId ||
      trainingBlockAccess.actorPrincipalId !==
        trainingPlanAccess.actorPrincipalId
    ) {
      recordUlcLinzSecurityEvent(runtime.securityEvents, {
        eventType: "authorization.denied",
        actorPrincipalId: trainingPlanAccess.actorPrincipalId,
        organizationId: trainingPlanAccess.organizationId,
        action: "edit",
        targetId: "training_planning:block_template_save",
        reasonCode: "scope-denied",
      });
      return Response.json(
        {
          error: {
            code: "ULC_AUTHORIZATION_DENIED",
            message: "Training plan access denied.",
          },
        },
        { status: 403 },
      );
    }
    return trainingPlanAccess;
  } catch (error) {
    if (error instanceof UlcLinzAuthorizationDeniedError) {
      return Response.json(
        {
          error: {
            code: error.code,
            message: "Training plan access denied.",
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

function trainingPlanOverviewQuery(
  url: URL,
): Readonly<{ groupId: string; weekStart: string }> {
  const allowed = new Set(["groupId", "weekStart"]);
  if (
    [...url.searchParams.keys()].some((key) => !allowed.has(key)) ||
    url.searchParams.getAll("groupId").length !== 1 ||
    url.searchParams.getAll("weekStart").length !== 1
  ) {
    throw new InvalidTrainingPlanRequestError();
  }

  const groupId = normalizeTrainingPlanIdentifier(
    url.searchParams.get("groupId"),
    "Training plan overview group",
  );
  const weekStart = normalizeTrainingPlanDate(
    url.searchParams.get("weekStart"),
  );
  const parsed = new Date(weekStart + "T00:00:00.000Z");
  if (parsed.getUTCDay() !== 1) {
    throw new InvalidTrainingPlanRequestError();
  }
  return Object.freeze({ groupId, weekStart });
}

function trainingPlanDayQuery(
  url: URL,
): Readonly<{ subjectId: string; planDate: string }> {
  const allowed = new Set(["subjectId", "planDate"]);
  if (
    [...url.searchParams.keys()].some((key) => !allowed.has(key)) ||
    url.searchParams.getAll("subjectId").length !== 1 ||
    url.searchParams.getAll("planDate").length !== 1
  ) {
    throw new InvalidTrainingPlanRequestError();
  }
  return Object.freeze({
    subjectId: normalizeTrainingPlanIdentifier(
      url.searchParams.get("subjectId"),
      "Training plan subject",
    ),
    planDate: normalizeTrainingPlanDate(url.searchParams.get("planDate")),
  });
}

function trainingPlanWeekQuery(
  url: URL,
): Readonly<{ subjectId: string; weekStart: string }> {
  const allowed = new Set(["subjectId", "weekStart"]);
  if (
    [...url.searchParams.keys()].some((key) => !allowed.has(key)) ||
    url.searchParams.getAll("subjectId").length !== 1 ||
    url.searchParams.getAll("weekStart").length !== 1
  ) {
    throw new InvalidTrainingPlanRequestError();
  }

  const subjectId = normalizeTrainingPlanIdentifier(
    url.searchParams.get("subjectId"),
    "Training plan subject",
  );
  const weekStart = normalizeTrainingPlanDate(
    url.searchParams.get("weekStart"),
  );
  const parsed = new Date(weekStart + "T00:00:00.000Z");
  if (parsed.getUTCDay() !== 1) {
    throw new InvalidTrainingPlanRequestError();
  }
  return Object.freeze({ subjectId, weekStart });
}

function historySources(value: unknown): HistorySources {
  if (value === undefined) return {};
  if (!Array.isArray(value) || value.length > 12) throw new InvalidTrainingPlanRequestError();
  return { historySources: value.map(ref => {
    if (!isPlainObject(ref) || Object.keys(ref).some(k=>!["planId","revision","subjectId","planDate"].includes(k)) || typeof ref.planId !== "string") {
      throw new InvalidTrainingPlanRequestError();
    }
    return { planId: normalizeTrainingPlanIdentifier(ref.planId,"Source plan"), revision: requiredRevision(ref.revision),
      ...(ref.subjectId !== undefined || ref.planDate !== undefined ? {
        subjectId: normalizeTrainingPlanIdentifier(ref.subjectId,"Source athlete"),
        planDate: normalizeTrainingPlanDate(ref.planDate),
      } : {}) };
  }) };
}

async function trainingPlanCreateBody(
  request: Request,
): Promise<CreateTrainingPlanDraftInput & HistorySources> {
  const body = await trainingPlanJsonObject(
    request,
    CREATE_FIELDS,
    ["subjectId", "planDate"],
  );
  if ("focuses" in body && !Array.isArray(body.focuses)) throw new InvalidTrainingPlanRequestError();
  assertTrainingPlanItems(body.items, false);
  return {
    subjectId: body.subjectId as string,
    planDate: body.planDate as string,
    ...historySources(body.historySources),
    ...(Array.isArray(body.focuses) && { focuses: body.focuses as NonNullable<CreateTrainingPlanDraftInput["focuses"]> }),
    ...(body.note === undefined ? {} : { note: body.note as string | null }),
    ...(body.items === undefined
      ? {}
      : { items: body.items as readonly TrainingPlanItemInput[] }),
  };
}

async function trainingPlanUpdateBody(
  request: Request,
): Promise<{
  readonly expectedRevision: number;
  readonly input: UpdateTrainingPlanDraftInput & HistorySources;
}> {
  const body = await trainingPlanJsonObject(
    request,
    UPDATE_FIELDS,
    ["expectedRevision", "note", "items"],
  );
  if ("focuses" in body && !Array.isArray(body.focuses)) throw new InvalidTrainingPlanRequestError();
  assertTrainingPlanItems(body.items, true);
  return Object.freeze({
    expectedRevision: requiredRevision(body.expectedRevision),
    input: {
      ...historySources(body.historySources),
      ...(Array.isArray(body.focuses) && { focuses: body.focuses as NonNullable<CreateTrainingPlanDraftInput["focuses"]> }),
      note: body.note as string | null,
      items:
        body.items as NonNullable<UpdateTrainingPlanDraftInput["items"]>,
    },
  });
}

async function trainingPlanJsonObject(
  request: Request,
  allowedFields: readonly string[],
  requiredFields: readonly string[],
): Promise<Record<string, unknown>> {
  let value: unknown;
  try {
    value = await request.json();
  } catch {
    throw new InvalidTrainingPlanRequestError();
  }
  if (!isPlainObject(value)) {
    throw new InvalidTrainingPlanRequestError();
  }
  const body = value as Record<string, unknown>;
  if (
    Object.keys(body).some((key) => !allowedFields.includes(key)) ||
    requiredFields.some(
      (key) => !Object.prototype.hasOwnProperty.call(body, key),
    ) ||
    Object.getOwnPropertySymbols(body).length !== 0
  ) {
    throw new InvalidTrainingPlanRequestError();
  }
  return body;
}

function assertTrainingPlanItems(
  value: unknown,
  allowItemId: boolean,
): void {
  if (value === undefined) return;
  if (!Array.isArray(value)) {
    throw new InvalidTrainingPlanRequestError();
  }
  for (const item of value) {
    if (!isPlainObject(item)) {
      throw new InvalidTrainingPlanRequestError();
    }
    const kind = item.kind;
    if (kind === "exercise") {
      assertExerciseItem(item, allowItemId, true);
      continue;
    }
    if (kind === "block") {
      assertBlockItem(item, allowItemId);
      continue;
    }
    throw new InvalidTrainingPlanRequestError();
  }
}

function assertBlockItem(
  item: Record<string, unknown>,
  allowItemId: boolean,
): void {
  const allowed = new Set([
    "kind",
    ...(allowItemId ? ["itemId"] : []),
    "sourceBlockId",
    "sourceBlockRevision",
    "name",
    "durationMinutes",
    "note",
    "exercises",
  ]);
  assertExactObject(item, allowed, ["kind", "name"]);
  if (item.exercises === undefined) return;
  if (!Array.isArray(item.exercises)) {
    throw new InvalidTrainingPlanRequestError();
  }
  for (const exercise of item.exercises) {
    if (!isPlainObject(exercise)) {
      throw new InvalidTrainingPlanRequestError();
    }
    assertExerciseItem(exercise, allowItemId, false);
  }
}

function assertExerciseItem(
  item: Record<string, unknown>,
  allowItemId: boolean,
  requireKind: boolean,
): void {
  const allowed = new Set([
    ...(requireKind ? ["kind"] : []),
    ...(allowItemId ? ["itemId"] : []),
    "sourceExerciseId",
    "name",
    "sets",
    "repetitions",
    "amount",
    "unit",
    "setDetails",
    "comment",
  ]);
  assertExactObject(
    item,
    allowed,
    requireKind ? ["kind", "name"] : ["name"],
  );
  if (item.setDetails !== undefined && item.setDetails !== null) {
    if (!Array.isArray(item.setDetails) ||
        item.setDetails.length < 1 || item.setDetails.length > 30) {
      throw new InvalidTrainingPlanRequestError();
    }
    const allowedSet = new Set(["repetitions", "amount", "unit"]);
    for (const set of item.setDetails) {
      if (!isPlainObject(set)) {
        throw new InvalidTrainingPlanRequestError();
      }
      assertExactObject(set, allowedSet, []);
    }
  }
}

function assertExactObject(
  value: Record<string, unknown>,
  allowed: ReadonlySet<string>,
  required: readonly string[],
): void {
  if (
    Object.keys(value).some((key) => !allowed.has(key)) ||
    required.some(
      (key) => !Object.prototype.hasOwnProperty.call(value, key),
    ) ||
    Object.getOwnPropertySymbols(value).length !== 0
  ) {
    throw new InvalidTrainingPlanRequestError();
  }
}

function requiredRevision(value: unknown): number {
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < 1
  ) {
    throw new InvalidTrainingPlanRequestError();
  }
  return value;
}

function decodeIdentifier(value: string | undefined): string {
  if (value === undefined) throw new InvalidTrainingPlanRequestError();
  try {
    const decoded = decodeURIComponent(value);
    if (decoded.includes("/")) {
      throw new InvalidTrainingPlanRequestError();
    }
    return normalizeTrainingPlanIdentifier(
      decoded,
      "Training plan id",
    );
  } catch (error) {
    if (
      error instanceof TrainingPlanValidationError ||
      error instanceof URIError
    ) {
      throw new InvalidTrainingPlanRequestError();
    }
    throw error;
  }
}

function addCalendarDays(date: string, days: number): string {
  const value = new Date(date + "T00:00:00.000Z");
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

function trainingPlanClientSnapshot(
  plan: TrainingPlanSnapshot,
): Readonly<Record<string, unknown>> {
  return Object.freeze({
    id: plan.id,
    subjectId: plan.subjectId,
    planDate: plan.planDate,
    currentRevision: plan.currentRevision,
    createdAt: plan.createdAt,
    updatedAt: plan.updatedAt,
    revision: Object.freeze({
      revision: plan.revision.revision,
      note: plan.revision.note,
      focuses: plan.revision.focuses,
      items: plan.revision.items,
      createdAt: plan.revision.createdAt,
    }),
  });
}

function trainingPlanErrorResponse(error: unknown): Response {
  if (error instanceof UlcTrainingPlanUsageIncompleteError) {
    return privateJson(
      {
        error: {
          code: error.code,
          message: "Plan saved; verified block usage is incomplete. Finalize this exact revision.",
          planId: error.planId,
          currentRevision: error.currentRevision,
          failedBookings: error.failedBookings,
        },
      },
      { status: 409 },
    );
  }
  if (error instanceof UlcTrainingPlanUsageReconciliationUnavailableError) {
    return trainingPlanNotFound();
  }
  if (error instanceof TrainingPlanConflictError) {
    return Response.json(
      {
        error: {
          code: "TRAINING_PLAN_CONFLICT",
          message: "The training plan changed since it was loaded.",
          expectedRevision: error.expectedRevision,
          currentRevision: error.currentRevision,
        },
      },
      { status: 409 },
    );
  }
  if (error instanceof TrainingPlanTargetOccupiedError) {
    return Response.json(
      {
        error: {
          code: "TRAINING_PLAN_TARGET_OCCUPIED",
          message: "A training plan already exists for this subject and date.",
          existingPlanId: error.existingPlanId,
          currentRevision: error.currentRevision,
        },
      },
      { status: 409 },
    );
  }
  if (error instanceof TrainingPlanGeneratedIdConflictError) {
    return Response.json(
      {
        error: {
          code: "TRAINING_PLAN_ID_CONFLICT",
          message: "The generated training plan id is already in use.",
        },
      },
      { status: 409 },
    );
  }
  if (error instanceof TrainingPlanSubjectDeletedError) {
    return Response.json(
      {
        error: {
          code: "TRAINING_PLAN_SUBJECT_DELETED",
          message: "This training plan subject is no longer writable.",
        },
      },
      { status: 409 },
    );
  }
  if (error instanceof UlcTrainingPlanTemplateSaveError) {
    return Response.json(
      {
        error: {
          code: error.code,
          message: error.message,
          reason: error.reason,
          referenceId: error.referenceId,
        },
      },
      {
        status:
          error.reason === "plan-block-not-found" ? 404 : 400,
      },
    );
  }
  if (
    error instanceof UlcTrainingBlockReferenceError ||
    error instanceof UlcTrainingBlockParameterError
  ) {
    return Response.json(
      {
        error: {
          code: error.code,
          message: error.message,
        },
      },
      { status: 400 },
    );
  }
  if (error instanceof UlcTrainingPlanReferenceError) {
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
  if (
    error instanceof TrainingPlanValidationError ||
    error instanceof TrainingBlockValidationError ||
    error instanceof InvalidTrainingPlanRequestError
  ) {
    return invalidTrainingPlanInput();
  }
  throw error;
}

function privateJson(
  body: unknown,
  init: ResponseInit = {},
): Response {
  const headers = new Headers(init.headers);
  headers.set("cache-control", "private, no-store");
  return Response.json(body, { ...init, headers });
}

function invalidTrainingPlanInput(): Response {
  return Response.json(
    {
      error: {
        code: "INVALID_TRAINING_PLAN",
        message: "The training plan input is invalid.",
      },
    },
    { status: 400 },
  );
}

function trainingPlanNotFound(): Response {
  return Response.json(
    {
      error: {
        code: "TRAINING_PLAN_NOT_FOUND",
        message: "The training plan was not found.",
      },
    },
    { status: 404 },
  );
}

function trainingPlanBlockTemplateNotFound(): Response {
  return Response.json(
    {
      error: {
        code: "TRAINING_PLAN_BLOCK_TEMPLATE_NOT_FOUND",
        message: "The training plan block template is not available.",
      },
    },
    { status: 404 },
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

function isPasswordChangeRequiredError(
  error: unknown,
): error is Error & { readonly code: "PASSWORD_CHANGE_REQUIRED" } {
  return (
    error instanceof Error &&
    error.name === "IdentityError" &&
    "code" in error &&
    (error as { readonly code?: unknown }).code ===
      "PASSWORD_CHANGE_REQUIRED"
  );
}

function isPlainObject(
  value: unknown,
): value is Record<string, unknown> {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.getPrototypeOf(value) === Object.prototype
  );
}
