/* VL-01: minimal VideoLab API, separate from training session statistics.
 * Only opaque short-lived grants are accepted cross-origin. */
import {
  PostgresUlcVideoLabRepository,
  VideoLabValidationError,
  VideoLabMeasurementDeletedError,
  parseVideoLabMeasurement,
  parseVideoLabCatalog,
  VIDEO_LAB_DISTANCE_POLICY,
  type VideoLabCatalogDraft,
  type VideoLabCatalog,
} from "./videolab-postgres";
import { Ap15ReviewConflict } from "./ap15-review-postgres";
import { Ap15AccessDenied } from "./ap15-access";

const VIDEO_LAB_ORIGIN = "https://holy-base-908c.martin-irrgeher.workers.dev";
export const VIDEO_LAB_API_PREFIX = "/api/modules/videolab";

type Scope = Readonly<{ organizationId: string; canEdit: boolean }>;
type Current = { identity: { identityId: string } };

export interface VideoLabHttpDependencies {
  repository?: PostgresUlcVideoLabRepository;
  authorize(mode: "view" | "edit"): Promise<Response | Scope>;
  authorizeStatistics?(mode: "view" | "edit"): Promise<Response | Scope>;
  currentIdentity(): Promise<Response | Current>;
  saveCatalog?(organizationId:string,expectedRevision:number,draft:VideoLabCatalogDraft):Promise<VideoLabCatalog|null|Response>;
  grantCanReadMasterdata(grant: { organizationId: string; identityId: string }): Promise<boolean>;
  grantCanEditStatistics?(grant: { organizationId: string; identityId: string }): Promise<boolean>;
}

export function videoLabReply(payload: unknown, status = 200, origin?: string | null): Response {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  });
  if (origin === VIDEO_LAB_ORIGIN) {
    headers.set("Access-Control-Allow-Origin", VIDEO_LAB_ORIGIN);
    headers.set("Vary", "Origin");
  }
  return Response.json(payload, { status, headers });
}

const reply = videoLabReply;

export function videoLabPreflightResponse(request: Request, url: URL): Response | null {
  if (!url.pathname.startsWith(VIDEO_LAB_API_PREFIX + "/") || request.method !== "OPTIONS")
    return null;
  if (request.headers.get("Origin") !== VIDEO_LAB_ORIGIN)
    return new Response(null, { status: 403 });
  const requestedMethod = request.headers.get("Access-Control-Request-Method");
  if (!["GET", "POST", "DELETE"].includes(String(requestedMethod)))
    return new Response(null, { status: 405 });
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": VIDEO_LAB_ORIGIN,
      "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Authorization, Content-Type",
      "Access-Control-Max-Age": "300",
      "Vary": "Origin",
    },
  });
}

function dateParam(raw: string | null, fallback: string): string | null {
  if (raw === null) return fallback;
  if (!/^\d{4}-\d\d-\d\d$/.test(raw)) return null;
  const parsed = new Date(raw + "T00:00:00Z");
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== raw) return null;
  return raw;
}

export async function videoLabHttpResponse(
  request: Request,
  url: URL,
  deps: VideoLabHttpDependencies,
): Promise<Response> {
  const origin = request.headers.get("Origin");
  if (origin && origin !== url.origin && origin !== VIDEO_LAB_ORIGIN)
    return reply({ error: "ORIGIN_DENIED" }, 403);
  const external = origin === VIDEO_LAB_ORIGIN ? origin : null;
  const repo = deps.repository;
  if (!repo) return reply({ error: "VIDEOLAB_UNAVAILABLE" }, 503, external);
  const sub = url.pathname.slice(VIDEO_LAB_API_PREFIX.length);

  if (sub === "/link/access" && request.method === "GET") {
    if (origin === VIDEO_LAB_ORIGIN) return reply({error:"ORIGIN_DENIED"},403);
    const scope=await deps.authorize("view");
    return scope instanceof Response?scope:reply({view:true});
  }

  if (sub === "/link" && request.method === "POST") {
    // Pairing reads only already-authorized masterdata; publishing and catalog edits remain separate.
    if (origin === VIDEO_LAB_ORIGIN) return reply({ error: "ORIGIN_DENIED" }, 403);
    const scope = await deps.authorize("view");
    if (scope instanceof Response) return scope;
    const current = await deps.currentIdentity();
    if (current instanceof Response) return current;
    const identityId = current.identity.identityId;
    if (typeof identityId !== "string" || !identityId) return reply({ error: "IDENTITY_DENIED" }, 403);
    if (!(await deps.grantCanReadMasterdata({ organizationId: scope.organizationId, identityId })))
      return reply({ error: "LINK_PERMISSION_REVOKED" }, 403);
    const grant = await repo.issueGrant(scope.organizationId, identityId);
    if (!grant) return reply({ error: "ACCOUNT_NOT_ELIGIBLE" }, 403);
    const fragment = new URLSearchParams({
      ulcSyncToken: grant.token,
      ulcSyncApi: url.origin,
      ulcSyncOrganization: scope.organizationId,
    });
    return reply({
      url: VIDEO_LAB_ORIGIN + "/#" + fragment.toString(),
      expiresAt: grant.expiresAt,
    });
  }

  if (sub === "/catalog" && (request.method==="GET" || request.method==="POST")) {
    if (origin === VIDEO_LAB_ORIGIN) return reply({error:"ORIGIN_DENIED"},403);
    const scope=await deps.authorize(request.method==="POST"?"edit":"view");
    if(scope instanceof Response)return scope;
    if(request.method==="GET"){
      const catalog=await repo.listCatalog(scope.organizationId);
      const ready=await repo.distanceAvailable();
      return reply({catalog:ready?{...catalog,distanceSchemas:catalog.distanceSchemas??[]}:catalog,canEdit:scope.canEdit,...(ready?{distancePolicy:VIDEO_LAB_DISTANCE_POLICY}:{})});
    }
    if(!scope.canEdit)return reply({error:"PERMISSION_DENIED"},403);
    if(Number(request.headers.get("content-length")||"0")>262144)return reply({error:"TOO_LARGE"},413);
    const raw=await request.text();
    if(raw.length>262144)return reply({error:"TOO_LARGE"},413);
    try {
      const body=JSON.parse(raw);
      const catalog=parseVideoLabCatalog(body);
      const saved=deps.saveCatalog?await deps.saveCatalog(scope.organizationId,body.revision,catalog):await repo.saveCatalog(scope.organizationId,body.revision,catalog);
      if(saved instanceof Response)return saved;
      if(!saved)return reply({error:"CATALOG_REVISION_CONFLICT"},409);
      const ready=await repo.distanceAvailable();
      return reply({catalog:ready?{...saved,distanceSchemas:saved.distanceSchemas??[]}:saved,canEdit:true,...(ready?{distancePolicy:VIDEO_LAB_DISTANCE_POLICY}:{})});
    } catch(error) {
      if(error instanceof Ap15ReviewConflict)return reply({error:error.code},409);
      if(error instanceof Ap15AccessDenied)return reply({error:error.code},403);
      if(error instanceof VideoLabValidationError || error instanceof SyntaxError)
        return reply({error:error instanceof VideoLabValidationError?error.code:"INVALID_JSON"},400);
      throw error;
    }
  }

  // Only first-party athlete masterdata editors may change this preference.
  if(sub==="/athlete-selection"&&(request.method==="GET"||request.method==="POST")){
    if(origin===VIDEO_LAB_ORIGIN)return reply({error:"ORIGIN_DENIED"},403);
    const scope=await deps.authorize(request.method==="POST"?"edit":"view");
    if(scope instanceof Response)return scope;
    if(!(await repo.selectionAvailable()))return reply({error:"VIDEOLAB_SELECTION_MIGRATION_REQUIRED"},503);
    const validId=(x:unknown):x is string=>typeof x==="string"&&x.length>0&&x.length<=200&&x.trim()===x;
    if(request.method==="GET"){
      const id=url.searchParams.get("athleteId");
      if(!validId(id))return reply({error:"INVALID_ID"},400);
      const enabled=await repo.athleteSelection(scope.organizationId,id);
      return enabled===null?reply({error:"ATHLETE_NOT_FOUND"},404):reply({enabled,canEdit:scope.canEdit});
    }
    if(!scope.canEdit)return reply({error:"PERMISSION_DENIED"},403);
    if(Number(request.headers.get("content-length")||"0")>2048)return reply({error:"TOO_LARGE"},413);
    const raw=await request.text();if(raw.length>2048)return reply({error:"TOO_LARGE"},413);
    let body:unknown;try{body=JSON.parse(raw);}catch{return reply({error:"INVALID_JSON"},400);}
    if(!body||typeof body!=="object"||Array.isArray(body))return reply({error:"INVALID_SELECTION"},400);
    const {athleteId,enabled,expectedEnabled}=body as Record<string,unknown>;
    if(!validId(athleteId)||typeof enabled!=="boolean"||typeof expectedEnabled!=="boolean")return reply({error:"INVALID_SELECTION"},400);
    const saved=await repo.setAthleteSelection(scope.organizationId,athleteId,enabled,expectedEnabled);
    return saved?reply({enabled,canEdit:true}):reply({error:"ATHLETE_SELECTION_CONFLICT"},409);
  }

  if (sub === "/statistics/access" && request.method === "GET") {
    if (origin === VIDEO_LAB_ORIGIN) return reply({ error: "ORIGIN_DENIED" }, 403);
    if (!deps.authorizeStatistics) return reply({ error: "STATISTICS_ACCESS_UNAVAILABLE" }, 503);
    const scope = await deps.authorizeStatistics("view");
    if (scope instanceof Response) return scope;
    return reply({ view: true, edit: scope.canEdit });
  }

  if (sub === "/statistics" && request.method === "GET") {
    if (origin === VIDEO_LAB_ORIGIN) return reply({ error: "ORIGIN_DENIED" }, 403);
    if (!deps.authorizeStatistics) return reply({ error: "STATISTICS_ACCESS_UNAVAILABLE" }, 503);
    const scope = await deps.authorizeStatistics("view");
    if (scope instanceof Response) return scope;
    const today = new Date();
    const to = dateParam(url.searchParams.get("to"), today.toISOString().slice(0, 10));
    const threeMonthsAgo = new Date(today);
    threeMonthsAgo.setUTCMonth(threeMonthsAgo.getUTCMonth() - 3);
    const from = dateParam(url.searchParams.get("from"), threeMonthsAgo.toISOString().slice(0, 10));
    if (!from || !to || from > to || new Date(to).getTime() - new Date(from).getTime() > 5 * 366 * 86400000)
      return reply({ error: "INVALID_RANGE" }, 400);
    const results = await repo.list(scope.organizationId, from, to);
    return reply({ results, from, to, canEdit: scope.canEdit });
  }

  // First-party statistics deletion is separate from bearer-token sync.
  if (sub.startsWith("/statistics/") && request.method === "DELETE") {
    if (origin === VIDEO_LAB_ORIGIN) return reply({ error: "ORIGIN_DENIED" }, 403);
    if (!deps.authorizeStatistics) return reply({ error: "STATISTICS_ACCESS_UNAVAILABLE" }, 503);
    const scope = await deps.authorizeStatistics("edit");
    if (scope instanceof Response) return scope;
    if (!scope.canEdit) return reply({ error: "PERMISSION_DENIED" }, 403);
    const id = sub.slice("/statistics/".length);
    if (!/^[a-zA-Z0-9_-]{1,120}$/.test(id)) return reply({ error: "INVALID_ID" }, 400);
    if (Number(request.headers.get("content-length") || "0") > 1024) return reply({ error: "TOO_LARGE" }, 413);
    const raw = await request.text();
    if (raw.length > 1024) return reply({ error: "TOO_LARGE" }, 413);
    let input;
    try { input = JSON.parse(raw); } catch { return reply({ error: "EXPLICIT_STATISTICS_REQUIRED" }, 400); }
    if (input?.removeFromStatistics !== true) return reply({ error: "EXPLICIT_STATISTICS_REQUIRED" }, 400);
    await repo.removePermanently(scope.organizationId, id);
    return reply({ deleted: true });
  }

  const match = /^Bearer ([0-9a-f]{64})$/.exec(request.headers.get("Authorization") || "");
  if (!match || !match[1]) return reply({ error: "LINK_REQUIRED" }, 401, external);
  const grant = await repo.authorize(match[1]);
  if (!grant) return reply({ error: "LINK_EXPIRED" }, 401, external);
  if (!(await deps.grantCanReadMasterdata(grant))) return reply({ error: "LINK_PERMISSION_REVOKED" }, 403, external);

  if (sub === "/masterdata" && request.method === "GET") {
    if(!(await repo.selectionAvailable()))return reply({error:"VIDEOLAB_SELECTION_MIGRATION_REQUIRED"},503,external);
    const [athletes,catalog,distanceReady]=await Promise.all([
      repo.listAthletes(grant.organizationId),repo.listCatalog(grant.organizationId),repo.distanceAvailable(),
    ]);
    return reply({organizationId:grant.organizationId,athletes,catalog:distanceReady?{...catalog,distanceSchemas:catalog.distanceSchemas??[]}:catalog,selectionPolicy:"explicit-athlete-opt-in-v1",statisticsPolicy:"explicit-publish-v1",...(distanceReady?{distancePolicy:VIDEO_LAB_DISTANCE_POLICY}:{})},200,external);
  }
  if (sub === "/athletes" && request.method === "GET") {
    if(!(await repo.selectionAvailable()))return reply({error:"VIDEOLAB_SELECTION_MIGRATION_REQUIRED"},503,external);
    return reply({ athletes: await repo.listAthletes(grant.organizationId) }, 200, external);
  }
  if (sub === "/measurements" && request.method === "POST") {
    if (!deps.grantCanEditStatistics || !(await deps.grantCanEditStatistics(grant))) return reply({ error: "STATISTICS_PERMISSION_DENIED" }, 403, external);
    if (Number(request.headers.get("content-length") || "0") > 25000)
      return reply({ error: "TOO_LARGE" }, 413, external);
    const raw = await request.text();
    if (raw.length > 25000) return reply({ error: "TOO_LARGE" }, 413, external);
    try {
      const input=JSON.parse(raw);
      // A stale v13 client must never upload every completed run implicitly.
      if(input?.includeInStatistics!==true)return reply({error:"EXPLICIT_STATISTICS_REQUIRED"},426,external);
      const measurement = parseVideoLabMeasurement(input);
      if(!(await repo.selectionAvailable()))return reply({error:"VIDEOLAB_SELECTION_MIGRATION_REQUIRED"},503,external);
      if(measurement.distancePolicy===VIDEO_LAB_DISTANCE_POLICY&&!(await repo.distanceAvailable()))
        return reply({error:"DISTANCE_MIGRATION_REQUIRED"},426,external);
      const saved = await repo.save(grant.organizationId, measurement);
      if (!saved) return reply({ error: "ATHLETE_OR_CATALOG_MISMATCH_OR_OLD_REVISION" }, 409, external);
      return reply({ saved: true, id: measurement.id,...(measurement.distancePolicy===VIDEO_LAB_DISTANCE_POLICY?{distancePolicy:VIDEO_LAB_DISTANCE_POLICY}:{}) }, 200, external);
    } catch (error) {
      if (error instanceof VideoLabMeasurementDeletedError)
        return reply({ error: "MEASUREMENT_PERMANENTLY_DELETED" }, 410, external);
      if (error instanceof VideoLabValidationError || error instanceof SyntaxError)
        return reply({ error: error instanceof VideoLabValidationError ? error.code : "INVALID_JSON" }, 400, external);
      throw error;
    }
  }
  if (sub.startsWith("/measurements/") && request.method === "DELETE") {
    if (!deps.grantCanEditStatistics || !(await deps.grantCanEditStatistics(grant))) return reply({ error: "STATISTICS_PERMISSION_DENIED" }, 403, external);
    const id = sub.slice("/measurements/".length);
    if (!/^[a-zA-Z0-9_-]{1,120}$/.test(id)) return reply({ error: "INVALID_ID" }, 400, external);
    if(Number(request.headers.get("content-length")||"0")>1024)return reply({error:"TOO_LARGE"},413,external);
    const raw=await request.text();if(raw.length>1024)return reply({error:"TOO_LARGE"},413,external);
    let input;try{input=JSON.parse(raw);}catch{return reply({error:"EXPLICIT_STATISTICS_REQUIRED"},426,external);}
    if(input?.removeFromStatistics!==true)return reply({error:"EXPLICIT_STATISTICS_REQUIRED"},426,external);
    await repo.remove(grant.organizationId, id);
    return reply({ deleted: true }, 200, external);
  }
  if (sub === "/disconnect" && request.method === "POST") {
    await repo.revoke(match[1], grant.organizationId);
    return reply({ disconnected: true }, 200, external);
  }
  return reply({ error: "NOT_FOUND" }, 404, external);
}
