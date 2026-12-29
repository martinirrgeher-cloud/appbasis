import { AthleteVideoAccessError } from "./athlete-videolab-access";
import { UlcLinzAuthorizationDeniedError } from "./authorization";
import type { PostgresAthleteModuleDelegation } from "./athlete-module-delegation-postgres";

const MAX_BYTES = 16384;
const headers = { "Cache-Control": "private, no-store" };
function reply(code: string, status: number): Response {
  return Response.json({ error: code }, { status, headers });
}

/** V28 draft configuration only. No capability changes or activation here. */
export async function athleteDelegationAdminHttp(
  request: Request,
  url: URL,
  dependencies: {
    authorize(): Promise<Response | Readonly<{organizationId:string;actorPrincipalId:string}>>;
    service: Pick<PostgresAthleteModuleDelegation, "adminConfiguration"> | undefined;
  },
): Promise<Response> {
  const match = /^\/api\/admin\/users\/([^/]+)\/module-delegation$/.exec(url.pathname);
  if (!match) return reply("NOT_FOUND", 404);
  if (request.method !== "GET" && request.method !== "POST")
    return Response.json({error:"METHOD_NOT_ALLOWED"}, {status:405, headers:{...headers, Allow:"GET, POST"}});
  if (url.search) return reply("INVALID", 400);
  const origin = request.headers.get("Origin");
  if (origin !== null && origin !== url.origin) return reply("DENIED", 403);
  try {
    const access = await dependencies.authorize();
    if (access instanceof Response) return access;
    if (!dependencies.service) return reply("UNAVAILABLE", 503);
    const target = decodeURIComponent(match[1]!);
    let input: unknown;
    if (request.method === "POST") {
      if (request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !== "application/json")
        return reply("INVALID", 415);
      const length = request.headers.get("content-length");
      if (length !== null && (!/^\d+$/.test(length) || Number(length) > MAX_BYTES))
        return reply("TOO_LARGE", 413);
      const reader = request.body?.getReader();
      if (!reader) return reply("INVALID", 400);
      const decoder = new TextDecoder("utf-8", {fatal:true});
      let size = 0, raw = "";
      try {
        for (;;) {
          const {done, value} = await reader.read();
          if (done) break;
          size += value.byteLength;
          if (size > MAX_BYTES) { await reader.cancel(); return reply("TOO_LARGE",413); }
          raw += decoder.decode(value,{stream:true});
        }
        raw += decoder.decode();
        input = JSON.parse(raw);
      } catch {
        return reply("INVALID",400);
      } finally { reader.releaseLock(); }
      if (!input || typeof input !== "object" || Array.isArray(input)) return reply("INVALID",400);
    }
    const result = await dependencies.service.adminConfiguration(access.organizationId,access.actorPrincipalId,target,input);
    return Response.json(result,{headers});
  } catch (error) {
    if (error instanceof AthleteVideoAccessError) return reply(error.code,
      error.code === "STALE" ? 409 : error.code === "INVALID" ? 400 : error.code === "UNAVAILABLE" ? 503 : 403);
    if (error instanceof UlcLinzAuthorizationDeniedError) return reply("DENIED",403);
    if (error instanceof URIError) return reply("INVALID",400);
    throw error;
  }
}
