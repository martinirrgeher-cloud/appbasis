import type { IdentityHttpService } from "@appbasis/identity/http";
import type { UlcLinzAthletesAccessService } from "./athletes-access";
import type { UlcLinzCurrentIdentity } from "./authorization";
import type { AthleteMasterdataSnapshot } from "@appbasis/athletes";
import type { VideoLabCatalog } from "./videolab-postgres";

export const audience = "ulc-linz:timinglab:v1";
export const prefix = "/api/modules/timinglab";
export type Binding = { identityId: string; sessionHash: string };
export type Grant = Binding & {
  organizationId: string; audience: string; origin: string; issuer: string; expires: number;
  partitionId: string; groupIds: string[];
};

// The operator must supply a live, independent TimingLab allowlist. Neither
// athlete edit nor the VideoLab selection constitutes TimingLab consent.
export interface Scope extends Binding {
  organizationId: string;
  partitionId: string;
  groupIds: readonly string[];
  athleteIds: readonly string[];
  read: boolean;
  publish: boolean;
  current: UlcLinzCurrentIdentity;
  today: string;
}
export interface Sources {
  videoLabStatisticsAccess: UlcLinzAthletesAccessService;
  resolve(binding: Binding): Promise<Scope | null>;
  readOrganizationSnapshot(org: string): PromiseLike<Pick<AthleteMasterdataSnapshot,
    "athletes" | "trainingGroups" | "athleteGroupMemberships">>;
  listCatalog(org: string): Promise<VideoLabCatalog>;
}
export type Attempt = {
  id: string; organizationId: string; groupId: string; athleteId: string;
  date: string; disciplineId: string; catalogRevision: number;
  schemaId: string; distanceSchemaId: string | null; courseMm: number;
  generalNote: string; individualNote: string;
  source: "light-gate"; assignment: "athlete";
  splits: {distanceMm: number; elapsedMs: number; sectionMs: number}[];
};
export type Measurement = Attempt & {
  method: "Lichtschranke"; discipline: string; schema: string; distanceSchema: string | null;
};
export interface Transaction extends Sources {
  link(hash: string, grant: Grant): Promise<void>;
  grant(hash: string): Promise<Grant | null>;
  revoke(binding: Binding): Promise<void>;
  find(org: string, id: string): Promise<Measurement | "deleted" | null>;
  insert(value: Measurement): Promise<void>;
  list(org: string, groups: string[], athletes: string[], from: string, to: string): Promise<Measurement[]>;
  remove(org: string, id: string): Promise<void>;
}
export interface TimingLab {
  appOrigin: string;
  ulcOrigin: string;
  identity: IdentityHttpService;
  // Resolve session/status, policy, memberships and catalog within this
  // transaction. A concurrent write must serialize or abort (safe retry).
  transaction<T>(work: (tx: Transaction) => Promise<T>): Promise<T>;
}
export function day(x: unknown): x is string {
  return typeof x === "string" && /^\d{4}-\d\d-\d\d$/.test(x) &&
    Number.isFinite(Date.parse(x)) && new Date(x).toISOString().slice(0,10) === x;
}
export function identifier(x: unknown): x is string {
  return typeof x === "string" && /^[a-zA-Z0-9_-]{1,120}$/.test(x);
}
export function exact(x: unknown, keys: string): x is Record<string,unknown> {
  return !!x && typeof x === "object" && !Array.isArray(x) &&
    Object.keys(x).every(k => identifier(k)) && Object.keys(x).sort().join(" ") === keys;
}
function positive(x: unknown, max: number): x is number {
  return typeof x === "number" && Number.isSafeInteger(x) && x > 0 && x <= max;
}
function note(x: unknown): x is string {
  return typeof x === "string" && x.length <= 1000 && !/[\x00-\x08\x0b-\x1f\x7f]/.test(x);
}
export function validAttempt(x: unknown): x is Attempt {
  if (!exact(x,"assignment athleteId catalogRevision courseMm date disciplineId distanceSchemaId generalNote groupId id individualNote organizationId schemaId source splits") ||
    x.source !== "light-gate" || x.assignment !== "athlete" ||
    ![x.id,x.organizationId,x.athleteId,x.groupId,x.schemaId,x.disciplineId].every(identifier) ||
    !(x.distanceSchemaId === null || identifier(x.distanceSchemaId)) ||
    !note(x.generalNote) || !note(x.individualNote) || !day(x.date) ||
    !positive(x.catalogRevision,2147483647) || !positive(x.courseMm,100000000) ||
    !Array.isArray(x.splits) || !x.splits.length || x.splits.length > 99) return false;
  let mm = 0, ms = 0;
  for (const split of x.splits) {
    if (!exact(split,"distanceMm elapsedMs sectionMs") ||
        !positive(split.distanceMm,x.courseMm) || split.distanceMm <= mm ||
        !positive(split.elapsedMs,86400000) || split.elapsedMs <= ms ||
        split.sectionMs !== split.elapsedMs - ms) return false;
    mm = split.distanceMm;
    ms = split.elapsedMs;
  }
  return true;
}

type Snapshot = Awaited<ReturnType<Sources["readOrganizationSnapshot"]>>;
export function roster(scope: Scope, snapshot: Snapshot) {
  const org = scope.organizationId;
  const groups = snapshot.trainingGroups.filter(g => g.organizationId === org &&
    g.isActive && scope.groupIds.includes(g.id)).map(({id,name}) => ({id,name}));
  const memberships = snapshot.athleteGroupMemberships.filter(m =>
    m.organizationId === org && groups.some(g => g.id === m.groupId) &&
    m.startedOn <= scope.today && (!m.endedOn || m.endedOn >= scope.today));
  const athletes = snapshot.athletes.flatMap(a => {
    if (a.organizationId !== org || !a.isActive || !scope.athleteIds.includes(a.id)) return [];
    const groupIds = [...new Set(memberships.filter(m => m.athleteId === a.id).map(m => m.groupId))];
    return groupIds.length ? [{id:a.id,firstName:a.firstName,lastName:a.lastName,groupIds}] : [];
  });
  return {groups,athletes,memberships};
}
export function activeCatalog(c: VideoLabCatalog) {
  const disciplines = c.disciplines.filter(d => d.active);
  function active<T extends {active:boolean; disciplineIds:string[]}>(items: T[]) {
    return items.flatMap(s => {
      const disciplineIds = s.disciplineIds.filter(id => disciplines.some(d => d.id === id));
      return s.active && (!s.disciplineIds.length || disciplineIds.length) ? [{...s,disciplineIds}] : [];
    });
  }
  return {revision:c.revision,disciplines,schemas:active(c.schemas),distanceSchemas:active(c.distanceSchemas ?? [])};
}
export function visible(value: Attempt, scope: Scope, data: ReturnType<typeof roster>) {
  return value.organizationId === scope.organizationId && value.date <= scope.today &&
    data.athletes.some(a => a.id === value.athleteId && a.groupIds.includes(value.groupId)) &&
    data.memberships.some(m => m.groupId === value.groupId && m.athleteId === value.athleteId &&
      m.startedOn <= value.date && (!m.endedOn || m.endedOn >= value.date));
}

export async function publish(tx: Transaction, scope: Scope, data: ReturnType<typeof roster>,
  catalog: ReturnType<typeof activeCatalog>, raw: unknown) {
  if (!validAttempt(raw)) return "invalid";
  if (!visible(raw,scope,data)) return "denied";
  const previous = await tx.find(scope.organizationId,raw.id);
  if (previous === "deleted") return "denied";
  if (previous) {
    if (!visible(previous,scope,data)) return "denied";
    // JSONB object ordering is not stable. Compare every validated field,
    // including the ordered splits, before accepting a lost-response retry.
    const same = (Object.keys(raw) as (keyof Attempt)[]).every(k => previous[k] === raw[k] ||
      (k === "splits" && previous.splits.length === raw.splits.length && raw.splits.every((s,i) =>
        s.distanceMm === previous.splits[i]?.distanceMm && s.elapsedMs === previous.splits[i]?.elapsedMs &&
        s.sectionMs === previous.splits[i]?.sectionMs)));
    return same ? "duplicate" : "conflict";
  }
  const matches = (s: {disciplineIds:string[]}) =>
    !s.disciplineIds.length || s.disciplineIds.includes(raw.disciplineId);
  const discipline = catalog.disciplines.find(d => d.id === raw.disciplineId);
  const schema = catalog.schemas.find(s => s.id === raw.schemaId && matches(s));
  const distance = catalog.distanceSchemas.find(s => s.id === raw.distanceSchemaId && matches(s));
  if (catalog.revision !== raw.catalogRevision || !discipline || !schema ||
      (raw.distanceSchemaId !== null && !distance) || (schema.labels.length > 0 && schema.labels.length !== raw.splits.length))
    return "catalog";
  await tx.insert({...raw,method:"Lichtschranke",discipline:discipline.name,
    schema:schema.name,distanceSchema:distance?.name ?? null});
  return "created";
}
