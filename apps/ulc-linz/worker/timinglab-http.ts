import { createIdentityHttpHandlers } from "@appbasis/identity/http";
import {
  activeCatalog, audience, day, exact, identifier, prefix, publish, roster, visible,
  type Binding, type TimingLab,
} from "./timinglab";

const ttl = 600000;
export async function timingDigest(value: string) {
  const hash = await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value));
  return Array.from(new Uint8Array(hash),b => b.toString(16).padStart(2,"0")).join("");
}

async function body(request: Request) {
  if (request.headers.get("content-type")?.split(";")[0]?.trim() !== "application/json") return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder("utf-8",{fatal:true});
  let bytes = 0, json = "";
  try {
    for (;;) {
      const {done,value} = await reader.read();
      if (done) return JSON.parse(json + decoder.decode()) as unknown;
      bytes += value.byteLength;
      if (bytes > 262144) { await reader.cancel(); return null; }
      json += decoder.decode(value,{stream:true});
    }
  } catch { return null; }
}

export async function timingLabHttp(request: Request, backend?: TimingLab): Promise<Response> {
  const headers = new Headers({"cache-control":"no-store",vary:"Origin","x-content-type-options":"nosniff"});
  const reply = (data: unknown,status = 200) => Response.json(data,{headers,status});
  const deny = () => reply({error:"denied"},403);
  const closed = () => reply({error:"unavailable"},503);
  if (!backend) return closed();
  try {
    const {appOrigin,ulcOrigin} = backend;
    const url = new URL(request.url);
    const origin = request.headers.get("origin");
    const path = url.pathname.slice(prefix.length);
    const external = ["/masterdata","/publish","/revoke"].includes(path);
    if (!url.pathname.startsWith(prefix+"/") || url.search || url.origin !== ulcOrigin ||
        appOrigin === ulcOrigin || ![appOrigin,ulcOrigin].every(o => new URL(o).origin === o &&
          o.startsWith("https://") && o !== "https://holy-base-908c.martin-irrgeher.workers.dev") ||
        origin !== (external ? appOrigin : ulcOrigin)) return deny();
    const method = path === "/masterdata" ? "GET" : "POST";
    if (external) {
      if (request.headers.has("cookie")) return deny();
      headers.set("access-control-allow-origin",appOrigin);
      if (request.method === "OPTIONS") {
        if (request.headers.get("access-control-request-method") !== method ||
          (request.headers.get("access-control-request-headers") ?? "").toLowerCase().split(",")
            .some(h => !["authorization","content-type"].includes(h.trim()))) return deny();
        headers.set("access-control-allow-methods",method);
        headers.set("access-control-allow-headers","Authorization, Content-Type");
        return new Response(null,{status:204,headers});
      }
    }
    if (request.method !== method) return deny();
    const token = /^Bearer (tl1_[a-f0-9]{64})$/.exec(request.headers.get("authorization") ?? "")?.[1];
    if (external ? !token : request.headers.has("authorization")) return deny();
    const input = method === "POST" ? await body(request) : null;
    if (method === "POST" && !input) return reply({error:"invalid"},400);
    let first: Binding | null = null;
    if (!external) {
      const current = await createIdentityHttpHandlers({identity:backend.identity,secureCookies:true})
        .resolveCurrentIdentity(request);
      if (current instanceof Response || current.access !== "full" ||
          current.identity.accountStatus !== "active" || current.identity.mustChangePassword) return deny();
      first = {identityId:current.identity.identityId,sessionHash:await timingDigest(current.sessionToken)};
    }
    const hash = token ? await timingDigest(token) : null;
    return await backend.transaction(async tx => {
      const grant = hash ? await tx.grant(hash) : null;
      if (external && (!grant || grant.audience !== audience || grant.origin !== appOrigin || grant.issuer !== ulcOrigin ||
          !Number.isSafeInteger(grant.expires) || grant.expires <= Date.now())) return deny();
      const binding: Binding | null = grant ?? first;
      if (!binding) return deny();
      if (path === "/unlink" && first && exact(input,"")) {
        await tx.revoke(binding);
        return reply({revoked:true});
      }
      const live = await tx.resolve(binding);
      if (!live || live.current.identity.identityId !== binding.identityId ||
          live.current.identity.accountStatus !== "active" || live.current.identity.mustChangePassword ||
          !live.current.sessionToken || await timingDigest(live.current.sessionToken) !== binding.sessionHash ||
          live.current.access !== "full" || live.identityId !== binding.identityId || live.sessionHash !== binding.sessionHash ||
          !identifier(live.organizationId) || !identifier(live.partitionId) || !day(live.today) ||
          live.read !== true || (grant && (live.organizationId !== grant.organizationId ||
          live.partitionId !== grant.partitionId))) return deny();
      const scope = {...live,groupIds:live.groupIds.filter(id => !grant || grant.groupIds.includes(id))};
      if (!scope.groupIds.length) return deny();
      const org = scope.organizationId;
      const data = roster(scope,await tx.readOrganizationSnapshot(org));
      if (!data.groups.length) return deny();
      if (path === "/revoke" && grant && exact(input,"")) {
        await tx.revoke(binding);
        return reply({revoked:true});
      }
      if (path === "/link" && first && exact(input,"")) {
        const secret = "tl1_" + Array.from(crypto.getRandomValues(new Uint8Array(32)),
          b => b.toString(16).padStart(2,"0")).join("");
        const expires = Date.now()+ttl;
        await tx.revoke(first);
        await tx.link(await timingDigest(secret),{identityId:first.identityId,sessionHash:first.sessionHash,
          expires,organizationId:org,partitionId:scope.partitionId,groupIds:data.groups.map(g=>g.id),
          audience,origin:appOrigin,issuer:ulcOrigin});
        return reply({token:secret,expires,organizationId:org,partitionId:scope.partitionId,audience,appOrigin});
      }
      // A TimingLab allowlist never substitutes for the existing statistics gates.
      let view = false, edit = false;
      try {
        const access = await tx.videoLabStatisticsAccess.assertViewAccess(scope.current);
        view = access.organizationId === org;
        if (view && access.canEdit && (path === "/publish" || path === "/delete")) {
          const write = await tx.videoLabStatisticsAccess.assertEditAccess(scope.current);
          edit = write.organizationId === org && write.canEdit === true;
        } else if (view) edit = access.canEdit === true;
      } catch { edit = false; }
      if (path === "/statistics" && view && exact(input,"from to") &&
          day(input.from) && day(input.to) && input.from <= input.to) {
        const rows = await tx.list(org,data.groups.map(g=>g.id),data.athletes.map(a=>a.id),input.from,input.to);
        return reply({organizationId:org,partitionId:scope.partitionId,measurements:rows.filter(r => visible(r,scope,data) && r.method === "Lichtschranke")
          .map(r => {
            const a = data.athletes.find(a => a.id === r.athleteId)!;
            return {...r,firstName:a.firstName,lastName:a.lastName};
          }),canDelete:edit});
      }
      if (path === "/delete" && view && edit &&
          exact(input,"confirm id organizationId partitionId") && input.organizationId === org &&
          input.partitionId === scope.partitionId && input.confirm === true && identifier(input.id)) {
        const row = await tx.find(org,input.id);
        if (!row || row === "deleted" || !visible(row,scope,data)) return deny();
        await tx.remove(org,input.id);
        return reply({deleted:true});
      }
      if (path === "/masterdata") return reply({organizationId:org,partitionId:scope.partitionId,
        audience,groups:data.groups,athletes:data.athletes,catalog:activeCatalog(await tx.listCatalog(org)),
        canPublish:scope.publish === true && edit && view});
      if (path !== "/publish" || scope.publish !== true || !edit ||
          !view) return deny();
      if (!exact(input,"attempts audience confirm") || input.audience !== audience ||
          input.confirm !== "training-complete" || !Array.isArray(input.attempts) ||
          input.attempts.length < 1 || input.attempts.length > 25) return reply({error:"invalid"},400);
      const catalog = activeCatalog(await tx.listCatalog(org));
      const results = [];
      for (const raw of input.attempts) {
        const status = await publish(tx,scope,data,catalog,raw);
        results.push({id:identifier(raw?.id) ? raw.id : null,status});
      }
      if (!grant || grant.expires <= Date.now()) throw Error("expired");
      return reply({results});
    });
  } catch { return closed(); }
}
