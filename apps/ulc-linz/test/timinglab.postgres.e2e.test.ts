import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { createGeneratedWorker } from "../worker/index";
import { audience, prefix, type Attempt, type Sources, type TimingLab } from "../worker/timinglab";
import { timingDigest } from "../worker/timinglab-http";
import { timingTransaction, eraseTimingAthlete } from "../worker/timinglab-postgres";
import { timingQueue } from "../worker/timinglab-queue";
import fixtures from "../proposals/tl-s06/fixtures.json";

const appOrigin = "https://timing.invalid", ulcOrigin = "https://ulc.invalid";
const cookie = "better-auth.session_token=synthetic";
const org = "org-test", now = new Date("2026-12-20T12:00:00Z");
const identity = {identityId:"trainer",username:"synthetic",displayName:"Test",contactEmail:null,
  personId:null,mustChangePassword:false,createdAt:now,updatedAt:now,passwordChangedAt:now,
  disabledAt:null,accountStatus:"active" as const};
const initial = {identityId:identity.identityId,sessionHash:"",organizationId:org,today:"2026-12-20",
  groupIds:["g1","g2"],partitionId:"synthetic-session",athleteIds:["a1","a2","a3","a4","a5"],
  read:true,publish:true,statisticsView:true,statisticsEdit:true};
let scope = {...initial};
const base = fixtures.masterdata;
const groups = [...base.groups,{id:"g3",name:"Fremd"},{id:"g4",name:"Inaktiv"}];
const memberships = [["a1","g1"],["a1","g2"],["a2","g3"],["a3","g1"],["a4","g1"],["a5","g4"],["a6","g1"]];
const sources: Sources = {
  videoLabStatisticsAccess:{
    async assertViewAccess() {
      if (!scope.statisticsView) throw Error("denied");
      return {organizationId:org,canEdit:scope.statisticsEdit};
    },
    async assertEditAccess() {
      if (!scope.statisticsEdit) throw Error("denied");
      return {organizationId:org,canEdit:true};
    },
  },
  async resolve() { return {...scope,current:{identity,access:"full",sessionToken:cookie}}; },
  async listCatalog() {
    return {...base.catalog,disciplines:[...base.catalog.disciplines,{id:"old",name:"Alt",active:false}],
      schemas:[...base.catalog.schemas,{...base.catalog.schemas[0]!,id:"old-only",disciplineIds:["old"]}]};
  },
  async readOrganizationSnapshot() {
    return {
      athletes:["a1","a2","a3","a4","a5","a6"].map(id => ({
        ...base.athletes[0],id,isActive:id !== "a3",organizationId:id === "a4" ? "other" : org,
      })),
      trainingGroups:groups.map(g => ({...g,organizationId:org,isActive:g.id !== "g4"})),
      athleteGroupMemberships:memberships.map(([athleteId,groupId]) =>
        ({athleteId,groupId,organizationId:org,startedOn:"2026-01-01",endedOn:null})),
    } as unknown as Awaited<ReturnType<Sources["readOrganizationSnapshot"]>>;
  },
};

// Embedded PostgreSQL, no environment variables, disk directory, network or shared cluster.
let db: PGlite;
const backend: TimingLab = {
  appOrigin,ulcOrigin,
  identity:{
    async signInWithUsername(){ throw Error(); },
    async changeRequiredPassword(){ throw Error(); },
    async getCurrentIdentity(sessionToken) {
      return sessionToken === cookie ? {identity,sessionToken,access:"full"} : null;
    },
  },
  transaction: work => db.transaction(async client => {
    await client.exec("SET TRANSACTION ISOLATION LEVEL SERIALIZABLE");
    return work(timingTransaction({unsafe: async (sql,args) =>
      (await client.query<Record<string,unknown>>(sql,args)).rows},sources));
  }),
};
const worker = createGeneratedWorker(undefined,{},backend);
let token = "";
function request(path:string, data?:unknown, extra:Record<string,string>={}) {
  const external = ["/publish","/masterdata","/revoke"].includes(path);
  const headers = new Headers({"content-type":"application/json"});
  if (external) {
    headers.set("origin",appOrigin);
    headers.set("authorization","Bearer "+token);
  } else {
    headers.set("origin",ulcOrigin);
    headers.set("cookie",cookie);
  }
  for (const [k,v] of Object.entries(extra)) headers.set(k,v);
  return new Request(ulcOrigin+prefix+path,{headers,...(data === undefined ? {} :
    {method:"POST",body:JSON.stringify(data)})});
}
const run = (path:string, data?:unknown, extra?:Record<string,string>) =>
  worker.fetch(request(path,data,extra),{});
const attempt = fixtures.publish.attempts[0] as Attempt;
const submit = async (...attempts: unknown[]) =>
  (await run("/publish",{...fixtures.publish,attempts})).json() as Promise<typeof fixtures.created>;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(await readFile(new URL("../proposals/tl-s06/timinglab-v1.sql",import.meta.url),"utf8"));
  initial.sessionHash = await timingDigest(cookie);
},30000);
afterAll(async () => { await db.close(); });
beforeEach(async () => {
  await db.exec("TRUNCATE ulc_linz_timing_grant, ulc_linz_timing_attempt");
  scope = {...initial};
  const link = await run("/link",{});
  expect(link.status).toBe(200);
  const grant = await link.json() as {token:string; audience:string};
  token = grant.token;
  expect(grant.audience).toBe(audience);
  expect(token).toMatch(/^tl1_[a-f0-9]{64}$/);
});

it("keeps the production factory closed, enforces both origins, cookies, audience and exact CORS",async () => {
  expect((await createGeneratedWorker().fetch(request("/link",{}),{})).status).toBe(503);
  expect((await run("/link",{},{cookie:"unknown"})).status).toBe(403);
  expect((await run("/link",{},{origin:appOrigin})).status).toBe(403);
  for (const origin of [ulcOrigin,"https://holy-base-908c.martin-irrgeher.workers.dev",appOrigin+".invalid","null"]) {
    const bad = await run("/masterdata",undefined,{origin});
    expect(bad.status).toBe(403);
    expect(bad.headers.has("access-control-allow-origin")).toBe(false);
  }
  const preflight = await worker.fetch(new Request(ulcOrigin+prefix+"/publish",{
    method:"OPTIONS",headers:{origin:appOrigin,"access-control-request-method":"POST",
      "access-control-request-headers":"authorization,content-type"}}),{});
  expect(preflight.status).toBe(204);
  expect(preflight.headers.get("access-control-allow-origin")).toBe(appOrigin);
  expect((await run("/masterdata",undefined,{cookie})).status).toBe(403);
  expect((await run("/masterdata",undefined,{authorization:"Bearer video"})).status).toBe(403);
  expect((await run("/publish",{...fixtures.publish,audience:"videolab"})).status).toBe(400);
  expect((await run("/publish",{...fixtures.publish,confirm:false})).status).toBe(400);
  const stored = JSON.stringify((await db.query("SELECT * FROM ulc_linz_timing_grant")).rows);
  expect(stored).not.toContain(token);
  expect(stored).not.toContain(cookie);
});

it("projects active permitted groups, memberships and catalog, rechecking live session and revocation",async () => {
  const result = await run("/masterdata");
  expect(result.headers.get("cache-control")).toBe("no-store");
  expect(await result.json()).toEqual(base);
  for (const patch of [{read:false},{identityId:"other"},{sessionHash:"other"},{organizationId:"other"},
    {partitionId:"other"},{groupIds:["g3"]}]) {
    scope = {...initial,...patch};
    expect((await run("/masterdata")).status).toBe(403);
    expect((await run("/publish",fixtures.publish)).status).toBe(403);
  }
  scope = {...initial,groupIds:["g2","g3"]};
  expect(await (await run("/masterdata")).json()).toMatchObject({athletes:[{id:"a1",groupIds:["g2"]}]});
  expect((await submit(attempt)).results[0]?.status).toBe("denied");
  await run("/revoke",{});
  expect((await run("/masterdata")).status).toBe(403);
});

it("rejects replaced, unlinked or expired grants",async () => {
  const next = await (await run("/link",{})).json() as {token:string};
  expect((await run("/masterdata")).status).toBe(403);
  token = next.token;
  await run("/unlink",{});
  expect((await run("/masterdata")).status).toBe(403);
  token = (await (await run("/link",{})).json() as {token:string}).token;
  await db.exec("UPDATE ulc_linz_timing_grant SET expires_ms=1");
  expect((await run("/masterdata")).status).toBe(403);
});

it("publishes once, preserves splits and both notes, prevents overwrite and resurrection",async () => {
  expect(await submit(attempt)).toEqual(fixtures.created);
  expect(await submit(attempt)).toEqual(fixtures.retry);
  expect((await submit({...attempt,individualNote:"different"})).results[0]?.status).toBe("conflict");
  expect(await (await run("/statistics",fixtures.range)).json()).toEqual(fixtures.statistics);
  scope.statisticsEdit = false;
  expect((await run("/delete",fixtures.delete)).status).toBe(403);
  expect((await run("/publish",fixtures.publish)).status).toBe(403);
  scope.statisticsView = false;
  expect((await run("/statistics",fixtures.range)).status).toBe(403);
  scope = {...initial,athleteIds:[]};
  expect(await (await run("/statistics",fixtures.range)).json()).toMatchObject({measurements:[]});
  expect((await submit(attempt)).results[0]?.status).toBe("denied");
  scope = {...initial};
  expect((await run("/delete",fixtures.delete)).status).toBe(200);
  expect((await submit(attempt)).results[0]?.status).toBe("denied");
  await submit({...attempt,id:"two"});
  await eraseTimingAthlete({unsafe:async (sql,args) => (await db.query<Record<string,unknown>>(sql,args)).rows},org,"a1");
  expect((await db.query("SELECT measurement FROM ulc_linz_timing_attempt")).rows)
    .toEqual([{measurement:null},{measurement:null}]);
});

it("rejects malformed, local-only, inaccessible and stale measurements independently",async () => {
  const invalid = [{source:"simulation"},{source:"test"},{assignment:"guest"},{assignment:null},
    {athleteId:null},{simulation:true},{courseMm:100000001},{date:"2026-02-29"},
    {generalNote:"x".repeat(1001)},...[
      {sectionMs:0},{elapsedMs:3012},{elapsedMs:86400001,sectionMs:86396989},
      {distanceMm:20000},{distanceMm:60001},{distanceMm:2.5},
    ].map(p => ({splits:[attempt.splits[0],{...attempt.splits[1],...p}]}))];
  const denied = [{groupId:"g3"},{organizationId:"other"},{date:"2025-01-01"},{date:"2026-12-21"},
    ...["a2","a3","a4","a5","a6"].map(athleteId => ({athleteId}))];
  const catalog = [{catalogRevision:8},{schemaId:"other"},{disciplineId:"old"},
    {distanceSchemaId:"other"},{splits:attempt.splits.slice(0,1)}];
  for (const [status,cases] of Object.entries({invalid,denied,catalog})) {
    const response = await submit(...cases.map((p,i) => ({...attempt,id:"attempt-"+i,...p})));
    expect(response.results.map(r => r.status)).toEqual(cases.map(() => status));
  }
  expect((await db.query("SELECT * FROM ulc_linz_timing_attempt")).rows).toEqual([]);
  const free = createGeneratedWorker(undefined,{},{
    ...backend,
    transaction:work => backend.transaction(tx => work({...tx,async listCatalog() {
      return {...base.catalog,schemas:[{...base.catalog.schemas[0]!,labels:[]}]};
    }})),
  });
  const result = await free.fetch(request("/publish",fixtures.publish),{});
  expect(await result.json()).toEqual(fixtures.created);
});

it("queues locally across disconnect, requires manual selection and isolates scope changes",async () => {
  const map = new Map<string,string>();
  let context = {...initial,groupId:"g1"};
  const queue = timingQueue({getItem:k=>map.get(k) ?? null,setItem:(k,v)=>map.set(k,v),
    removeItem:k=>map.delete(k)},()=>context);
  expect(() => queue.enqueue({...attempt,source:"test"} as unknown as Attempt)).toThrow();
  queue.enqueue(attempt);
  const ids = [attempt.id];
  await expect(queue.confirmCompletion(ids,async payload => {
    await run("/publish",payload);
    throw Error("offline");
  })).rejects.toThrow("offline");
  const original = context;
  for (const patch of [{groupId:"g2"},{partitionId:"other"},{organizationId:"other"}]) {
    context = {...original,...patch};
    expect(queue.pending()).toEqual([]);
  }
  context = original;
  expect(queue.pending()).toEqual([attempt]);
  expect(await queue.confirmCompletion(ids,async payload =>
    (await run("/publish",payload)).json() as Promise<typeof fixtures.retry>)).toEqual(fixtures.retry);
  expect(queue.pending()).toEqual([]);
});

it("reports mixed batches, enforces issuer and blocks stale deletion context",async () => {
  const response = await submit(attempt,{...attempt,id:"two",source:"guest"},{...attempt,id:"three",groupId:"g2"});
  expect(response.results.map(r => r.status)).toEqual(["created","invalid","created"]);
  expect((await run("/delete",{...fixtures.delete,partitionId:"other"})).status).toBe(403);
  expect((await run("/delete",{...fixtures.delete,organizationId:"other"})).status).toBe(403);
  scope.publish = false;
  expect((await run("/publish",fixtures.publish)).status).toBe(403);
  await db.exec(`UPDATE ulc_linz_timing_grant SET context=jsonb_set(context,'{issuer}','"https://other.invalid"')`);
  expect((await run("/masterdata")).status).toBe(403);
});

it("rolls back interrupted batches before acknowledging any attempt",async () => {
  const broken = createGeneratedWorker(undefined,{},{
    ...backend,
    transaction:work => backend.transaction(async tx => {
      await work(tx);
      throw Error("synthetic disconnect");
    }),
  });
  const result = await broken.fetch(request("/publish",fixtures.publish),{});
  expect(result.status).toBe(503);
  expect(await result.json()).toEqual({error:"unavailable"});
  expect(await submit(attempt)).toEqual(fixtures.created);
});

it("verifies the live statistics edit contract separately from TimingLab consent",async () => {
  const blocked = createGeneratedWorker(undefined,{},{
    ...backend,
    transaction:work => backend.transaction(tx => work({...tx,videoLabStatisticsAccess:{
      ...tx.videoLabStatisticsAccess,
      async assertEditAccess() { return {organizationId:"other",canEdit:true}; },
    }})),
  });
  expect((await blocked.fetch(request("/publish",fixtures.publish),{})).status).toBe(403);
  expect((await db.query("SELECT * FROM ulc_linz_timing_attempt")).rows).toEqual([]);
});
