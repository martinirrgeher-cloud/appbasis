import { resolveUlcLinzModuleCapability } from "./scoped-module-authorization";
import type { PermissionStore } from "@appbasis/permissions";
import { UlcLinzAuthorizationDeniedError, type UlcLinzCurrentIdentity, type UlcLinzMembershipResolver, type UlcLinzSubjectScopeResolver } from "./authorization";
import { ULC_MODULE_ACCESS_POLICY, ULC_POLICY_MODULE_KEYS, ulcModuleScopeOptions, type UlcPolicyModule } from "./module-access-policy";

/** Compatibility export derived from the one central module data contract. */
export type AthleteScopedModule = UlcPolicyModule;
export const ATHLETE_SCOPED_MODULES = Object.freeze(Object.fromEntries(ULC_POLICY_MODULE_KEYS
  .map(key=>[key,ULC_MODULE_ACCESS_POLICY[key].data]))) as Readonly<Record<AthleteScopedModule,"subject"|"shared"|"personal">>;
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
  if (!ulcModuleScopeOptions(key).some(kind=>kind===input.kind)) return deny();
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

/** Common policy decision for explicit scopes, shared by individual targets
 * and collection SQL. Not an authorization for a whole collection or write.
 * The caller must enforce the resulting scope against the actual data. */
export async function resolveAthleteScopeAssignment(
  current: UlcLinzCurrentIdentity,
  dependencies: Pick<AthleteDataScopeDependencies,"permissions"|"memberships"|"readScopeAssignment">,
  input: Readonly<{organizationId:string;moduleKey:AthleteScopedModule;action:"view"|"edit"}>,
): Promise<AthleteScopeAssignment> {
  const identityId=id(current.identity.identityId);
  const organizationId=id(input.organizationId);
  const key=moduleKey(input.moduleKey);
  const authority=await resolveUlcLinzModuleCapability(current,dependencies,{organizationId,moduleKey:key,action:input.action},"strict");
  if(authority.sourceRole!=="athlete"&&authority.sourceRole!=="trainer")return deny();
  const assignment=parseAthleteScopeAssignment(await dependencies.readScopeAssignment({identityId,organizationId,moduleKey:key}));
  if(assignment.identityId!==identityId||assignment.organizationId!==organizationId||assignment.moduleKey!==key||(authority.sourceRole==="trainer"&&assignment.scope.kind==="own"))return deny();
  return assignment;
}

/** Authorization for one canonical data target. Do not treat successful checks
 * on a group or the caller's own subject as authorization to return an unfiltered
 * collection. Collection queries must enforce the same scope on every row.
 * The dependencies must read live, transaction-bound authoritative data for writes. */
export async function assertAthleteScopedModuleAccess(
  current: UlcLinzCurrentIdentity,
  dependencies: AthleteDataScopeDependencies,
  input: Readonly<{organizationId:string;moduleKey:AthleteScopedModule;action:"view"|"edit";target:AthleteDataTarget}>,
): Promise<void> {
  const assignment=await resolveAthleteScopeAssignment(current,dependencies,input);
  return assertAthleteTargetWithinAssignment(assignment,dependencies,input.target);
}

/** Scope containment only. Never an independent permission check. Callers must
 * resolve the authorized assignment first, with the same transaction-bound
 * capability/role/scope state; do not pass an HTTP-supplied assignment. */
export async function assertAthleteTargetWithinAssignment(
  verifiedAssignment:AthleteScopeAssignment,
  dependencies:Pick<AthleteDataScopeDependencies,"subjects"|"subjectScopes">,
  dataTarget:AthleteDataTarget,
):Promise<void>{
  const assignment=parseAthleteScopeAssignment(verifiedAssignment);
  const {identityId,organizationId}=assignment;
  const scope = assignment.scope;
  const target = record(dataTarget);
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
