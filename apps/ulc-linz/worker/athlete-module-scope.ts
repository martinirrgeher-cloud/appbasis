import { assertIdentityActionAllowed } from "@appbasis/identity/access";
import { can, capabilityId, principalId, roleId, type PermissionStore } from "@appbasis/permissions";
import { UlcLinzAuthorizationDeniedError, type UlcLinzCurrentIdentity, type UlcLinzMembershipResolver, type UlcLinzSubjectScopeResolver } from "./authorization";
import roleDataScope from "./role-data-scope.json";

/** Explicit, ULC-owned scope contract for new athlete module access paths.
 * This is an additional restriction, NEVER a replacement for capability checks.
 * The existing staff, parent and athlete self-service authorization remains unchanged.
 */
export const ATHLETE_SCOPED_MODULES = Object.freeze({
  kindertraining: "subject",
  u12: "subject",
  u14: "subject",
  irrgeher: "subject",
  athletes: "subject",
  exercise_catalog: "shared",
  training_blocks: "shared",
  training_planning: "subject",
  training_documentation: "subject",
  countdown: "personal",
  videolab: "subject",
  videolab_statistics: "subject",
} as const);
export type AthleteScopedModule = keyof typeof ATHLETE_SCOPED_MODULES;
export type AthleteDataScope =
  | Readonly<{ kind: "own" }>
  | Readonly<{ kind: "groups"; groupIds: readonly string[] }>
  | Readonly<{ kind: "organization" }>
  | Readonly<{ kind: "shared" }>
  | Readonly<{ kind: "personal" }>;

export interface AthleteScopeAssignment {
  readonly organizationId: string;
  readonly identityId: string;
  readonly moduleKey: AthleteScopedModule;
  readonly scope: AthleteDataScope;
}

export interface AthleteDataScopeDependencies {
  readonly permissions: PermissionStore;
  readonly memberships: UlcLinzMembershipResolver;
  readonly subjectScopes: UlcLinzSubjectScopeResolver;
  /** Read an explicit persisted assignment; absence MUST NOT imply club-wide access. */
  readonly readScopeAssignment: (input: {
    organizationId: string; identityId: string; moduleKey: AthleteScopedModule;
  }) => Promise<unknown>;
  /** Resolve canonical data within the same tenant using the caller's transaction.
   * For writes, the caller must lock the scope, principal, identity, subject and
   * relevant current group memberships in the established lock order; the
   * operation must complete in that transaction. Never use request-supplied flags.
   */
  readonly subjects: {
    isActiveSubject(input: { organizationId: string; subjectId: string }): Promise<boolean>;
    isActiveGroup(input: { organizationId: string; groupId: string }): Promise<boolean>;
    isCurrentGroupMember(input: { organizationId: string; groupId: string; subjectId: string }): Promise<boolean>;
  };
}

export type AthleteDataTarget =
  | Readonly<{ kind: "subject"; subjectId: string }>
  | Readonly<{ kind: "group"; groupId: string }>
  | Readonly<{ kind: "organization" }>
  | Readonly<{ kind: "shared" }>
  | Readonly<{ kind: "personal"; identityId: string }>;

function deny(): never { throw new UlcLinzAuthorizationDeniedError(); }
function id(value: unknown): string {
  if (typeof value !== "string" || value.length < 1 || value.length > 200 ||
      value.trim() !== value || /[\u0000-\u001f\u007f]/.test(value)) return deny();
  return value;
}
function record(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return deny();
  return value as Record<string, unknown>;
}
function exactKeys(value: Record<string, unknown>, expected: readonly string[]): void {
  if (Object.keys(value).length !== expected.length ||
      expected.some(key => !Object.hasOwn(value, key))) deny();
}
function moduleKey(value: unknown): AthleteScopedModule {
  if (typeof value !== "string" || !Object.hasOwn(ATHLETE_SCOPED_MODULES, value)) return deny();
  return value as AthleteScopedModule;
}

/** Strict, canonical parser for both persisted and administrative scope inputs.
 * Group identifiers are explicit (not inferred from the athlete's own roster).
 */
export function parseAthleteDataScope(module: unknown, value: unknown): AthleteDataScope {
  const key = moduleKey(module);
  const mode = ATHLETE_SCOPED_MODULES[key];
  const input = record(value);
  if (mode === "shared" || mode === "personal") {
    exactKeys(input, ["kind"]);
    if (input.kind !== mode) return deny();
    return Object.freeze({ kind: mode });
  }
  if (input.kind === "own" || input.kind === "organization") {
    exactKeys(input, ["kind"]);
    return Object.freeze({ kind: input.kind });
  }
  if (input.kind !== "groups") return deny();
  exactKeys(input, ["kind", "groupIds"]);
  if (!Array.isArray(input.groupIds) || input.groupIds.length === 0 || input.groupIds.length > 100) return deny();
  const groupIds = Array.from(input.groupIds, (group: unknown) => id(group));
  if (new Set(groupIds).size !== groupIds.length) return deny();
  return Object.freeze({ kind: "groups", groupIds: Object.freeze(groupIds.sort()) });
}

export function parseAthleteScopeAssignment(value: unknown): AthleteScopeAssignment {
  const input = record(value);
  exactKeys(input, ["organizationId", "identityId", "moduleKey", "scope"]);
  const key = moduleKey(input.moduleKey);
  return Object.freeze({
    organizationId: id(input.organizationId),
    identityId: id(input.identityId),
    moduleKey: key,
    scope: parseAthleteDataScope(key, input.scope),
  });
}

/** Authorization for one canonical data target. Do not treat successful checks
 * on a group or the caller's own subject as authorization to return an unfiltered
 * collection. Collection queries must enforce the same scope on every row.
 * The dependencies must read live, transaction-bound authoritative data for writes.
 */
export async function assertAthleteScopedModuleAccess(
  current: UlcLinzCurrentIdentity,
  dependencies: AthleteDataScopeDependencies,
  input: Readonly<{
    organizationId: string;
    moduleKey: AthleteScopedModule;
    action: "view" | "edit";
    target: AthleteDataTarget;
  }>,
): Promise<void> {
  assertIdentityActionAllowed(current, "application");
  if (current.access !== "full" || current.identity.accountStatus !== "active" ||
      current.identity.disabledAt !== null || current.identity.mustChangePassword !== false) return deny();
  const identityId = id(current.identity.identityId);
  const organizationId = id(input.organizationId);
  const key = moduleKey(input.moduleKey);
  if (input.action !== "view" && input.action !== "edit") return deny();
  const membership = await dependencies.memberships.resolveMembership({ identityId, organizationId });
  if (membership?.organizationId !== organizationId || membership.active !== true || membership.sourceRole !== "athlete") return deny();
  const principal = await dependencies.permissions.findPrincipal(principalId(identityId));
  const athleteRole = roleId(roleDataScope.runtimeRoleIds.athlete);
  if (principal?.principalId !== identityId || principal.roleIds.length !== 1 || principal.roleIds[0] !== athleteRole) return deny();
  if ((await dependencies.permissions.findRole(athleteRole))?.roleId !== athleteRole) return deny();
  const capability = (action: "view" | "edit") => capabilityId(`${roleDataScope.principalPermissionMapping.capabilityNamespace}:${key}:${action}`);
  if (!(await can(dependencies.permissions, { principalId: principalId(identityId), capability: capability("view") }))) return deny();
  if (input.action === "edit" && !(await can(dependencies.permissions, { principalId: principalId(identityId), capability: capability("edit") }))) return deny();
  const assignment = parseAthleteScopeAssignment(await dependencies.readScopeAssignment({ identityId, organizationId, moduleKey: key }));
  if (assignment.identityId !== identityId || assignment.organizationId !== organizationId || assignment.moduleKey !== key) return deny();
  const scope = assignment.scope;
  const target = record(input.target);
  switch (target.kind) {
    case "personal":
      exactKeys(target, ["kind", "identityId"]);
      if (scope.kind !== "personal" || id(target.identityId) !== identityId) return deny();
      return;
    case "shared":
      exactKeys(target, ["kind"]);
      if (scope.kind !== "shared") return deny();
      return;
    case "organization":
      exactKeys(target, ["kind"]);
      if (scope.kind !== "organization") return deny();
      return;
    case "group": {
      exactKeys(target, ["kind", "groupId"]);
      const groupId = id(target.groupId);
      if (scope.kind !== "organization" && !(scope.kind === "groups" && scope.groupIds.includes(groupId))) return deny();
      if (!(await dependencies.subjects.isActiveGroup({ organizationId, groupId }))) return deny();
      return;
    }
    case "subject": {
      exactKeys(target, ["kind", "subjectId"]);
      const subjectId = id(target.subjectId);
      if (scope.kind === "shared" || scope.kind === "personal") return deny();
      if (!(await dependencies.subjects.isActiveSubject({ organizationId, subjectId }))) return deny();
      if (scope.kind === "organization") return;
      if (scope.kind === "own") {
        if (!(await dependencies.subjectScopes.hasRelation({ identityId, organizationId, subjectId, relationType: "self" }))) return deny();
        return;
      }
      for (const groupId of scope.groupIds) {
        if (await dependencies.subjects.isActiveGroup({ organizationId, groupId }) &&
            await dependencies.subjects.isCurrentGroupMember({ organizationId, groupId, subjectId })) return;
      }
      return deny();
    }
    default: return deny();
  }
}
