import { UlcLinzAuthorizationDeniedError, type UlcLinzCurrentIdentity } from "./authorization";
import {
  assertAthleteScopedModuleAccess,
  resolveAthleteScopeAssignment,
  parseAthleteDataScope,
  type AthleteDataScope,
  type AthleteDataScopeDependencies,
  type AthleteDataTarget,
  type AthleteScopeAssignment,
} from "./athlete-module-scope";

import { ULC_V28_MODULE_KEYS, type UlcV28Module } from "./module-access-policy";

/** General module delegation; VideoLab retains its independently versioned V27 contract. */
export const ATHLETE_DELEGATION_MODULES = ULC_V28_MODULE_KEYS;
export type AthleteDelegationModule = UlcV28Module;
export type AthleteDelegationChoice =
  | Readonly<{ level: "none"; scope: null }>
  | Readonly<{ level: "view" | "edit"; scope: AthleteDataScope }>;
export type AthleteDelegationChange = Readonly<{
  moduleKey: AthleteDelegationModule;
  revision: number;
  roleRevision: number;
}> & AthleteDelegationChoice;
export type AthleteDelegationRevision = AthleteDelegationChange & Readonly<{
  identityId: string;
  organizationId: string;
}>;

function deny(): never { throw new UlcLinzAuthorizationDeniedError(); }
function exact(value: unknown, keys: readonly string[]): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return deny();
  const r = value as Record<string, unknown>;
  if (Object.keys(r).length !== keys.length || keys.some(k => !Object.hasOwn(r, k))) return deny();
  return r;
}
function identifier(value: unknown): string {
  if (typeof value !== "string" || !value || value.length > 200 || value.trim() !== value || /[\u0000-\u001f\u007f]/.test(value)) return deny();
  return value;
}
function revision(value: unknown, min: 0 | 1): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < min || value > 2147483647) return deny();
  return value;
}
function moduleKey(value: unknown): AthleteDelegationModule {
  if (typeof value !== "string" || !ATHLETE_DELEGATION_MODULES.some(key => key === value)) return deny();
  return value as AthleteDelegationModule;
}
function choice(key: AthleteDelegationModule, level: unknown, scope: unknown): AthleteDelegationChoice {
  if (level === "none" && scope === null) return Object.freeze({ level, scope: null });
  if (level !== "view" && level !== "edit") return deny();
  return Object.freeze({ level, scope: parseAthleteDataScope(key, scope) });
}

/** Administrative input is not authority: the future transaction must check the
 * administrator, target role, current role/revision, scope and actual groups. */
export function parseAthleteDelegationChange(raw: unknown): AthleteDelegationChange {
  const r = exact(raw, ["moduleKey", "revision", "roleRevision", "level", "scope"]);
  const key = moduleKey(r.moduleKey);
  return Object.freeze({ moduleKey: key, revision: revision(r.revision, 0),
    roleRevision: revision(r.roleRevision, 0), ...choice(key, r.level, r.scope) });
}

/** A stored row is always explicit (revision > 0). Missing rows never imply
 * delegated access. Existing legacy self-service routes stay independent. */
export function parseAthleteDelegationRevision(raw: unknown): AthleteDelegationRevision {
  const r = exact(raw, ["identityId", "organizationId", "moduleKey", "revision", "roleRevision", "level", "scope"]);
  const key = moduleKey(r.moduleKey);
  return Object.freeze({ identityId: identifier(r.identityId), organizationId: identifier(r.organizationId),
    moduleKey: key, revision: revision(r.revision, 1), roleRevision: revision(r.roleRevision, 0),
    ...choice(key, r.level, r.scope) });
}

export interface AthleteDelegationRead {
  /** All fields must be loaded from the authoritative current role/scope store,
   * not supplied by an HTTP client. For mutation, the caller must lock the
   * current role, latest revision and permission/member/target rows through commit.
   * The role revision invalidates assignments even after athlete→trainer→athlete. */
  readCurrentDelegation(input: { identityId: string; organizationId: string; moduleKey: AthleteDelegationModule }): Promise<{
    readonly currentRoleRevision: number;
    readonly latest: unknown;
  } | null>;
}

/** Convert only a currently permitted explicit delegation into an assignment.
 * This is not a permission grant; the existing scope authorization must also
 * validate effective capabilities and the actual subject/group/organization. */
function currentAssignment(
  result: Awaited<ReturnType<AthleteDelegationRead["readCurrentDelegation"]>>,
  expected: { identityId: string; organizationId: string; moduleKey: AthleteDelegationModule },
  action: "view" | "edit",
): AthleteScopeAssignment {
  if (!result) return deny();
  const row = parseAthleteDelegationRevision(result.latest);
  if (row.identityId !== expected.identityId || row.organizationId !== expected.organizationId ||
      row.moduleKey !== expected.moduleKey || row.roleRevision !== revision(result.currentRoleRevision, 0) ||
      row.level === "none" || (action === "edit" && row.level !== "edit")) return deny();
  return Object.freeze({ identityId: row.identityId, organizationId: row.organizationId,
    moduleKey: row.moduleKey, scope: row.scope });
}

/** Same revision/level/tenant check for single targets and collection reads. */
function delegationReader(dependencies:AthleteDelegationRead,key:AthleteDelegationModule,action:"view"|"edit"):AthleteDataScopeDependencies["readScopeAssignment"] {
  if(action!=="view"&&action!=="edit")return deny();
  return async expected=>{
    if(expected.moduleKey!==key)return deny();
    const bound={...expected,moduleKey:key};
    return currentAssignment(await dependencies.readCurrentDelegation(bound),bound,action);
  };
}

/** Central V28 policy decision for query adapters; never a grant of all rows. */
export async function resolveAthleteDelegatedScope(
  current:UlcLinzCurrentIdentity,
  dependencies:Pick<AthleteDataScopeDependencies,"permissions"|"memberships">&AthleteDelegationRead,
  input:Readonly<{organizationId:string;moduleKey:AthleteDelegationModule;action:"view"|"edit"}>,
):Promise<AthleteScopeAssignment>{
  const key=moduleKey(input.moduleKey);
  return resolveAthleteScopeAssignment(current,{...dependencies,readScopeAssignment:delegationReader(dependencies,key,input.action)},{...input,moduleKey:key});
}

/** Same central policy decision plus canonical per-target checks. No legacy
 * organization route may treat a delegation as blanket authorization. */
export async function assertAthleteDelegatedModuleAccess(
  current: UlcLinzCurrentIdentity,
  dependencies: Omit<AthleteDataScopeDependencies, "readScopeAssignment"> & AthleteDelegationRead,
  input: Readonly<{ organizationId: string; moduleKey: AthleteDelegationModule; action: "view" | "edit"; target: AthleteDataTarget }>,
): Promise<void> {
  const key = moduleKey(input.moduleKey);
  return assertAthleteScopedModuleAccess(current, {
    ...dependencies,readScopeAssignment:delegationReader(dependencies,key,input.action)
  }, { ...input, moduleKey: key });
}
