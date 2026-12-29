import { describe, expect, it } from "vitest";
import { capabilityId, InMemoryPermissionStore, principalId, roleId } from "@appbasis/permissions";
import {
  ATHLETE_DELEGATION_MODULES, assertAthleteDelegatedModuleAccess, parseAthleteDelegationChange,
  parseAthleteDelegationRevision, type AthleteDelegationModule,
} from "../worker/athlete-module-delegation";
import { UlcLinzAuthorizationDeniedError, type UlcLinzCurrentIdentity } from "../worker/authorization";
import type { AthleteDataTarget } from "../worker/athlete-module-scope";

const identityId = "athlete-id", organizationId = "ulc", self = "self", member = "teammate", other = "other";
const current: UlcLinzCurrentIdentity = {
  identity: { identityId, username: "athlet", displayName: "Athlet", contactEmail: null, personId: null,
    mustChangePassword: false, createdAt: new Date(0), updatedAt: new Date(0), passwordChangedAt: new Date(0), disabledAt: null, accountStatus: "active" },
  sessionToken: "fixture", access: "full",
};
const subject = (subjectId: string): AthleteDataTarget => ({ kind: "subject", subjectId });
const base = { identityId, organizationId, moduleKey: "training_planning", revision: 1, roleRevision: 0, level: "edit", scope: { kind: "own" } };
const denied = (p: Promise<void>) => expect(p).rejects.toBeInstanceOf(UlcLinzAuthorizationDeniedError);
function fixture(opts: { moduleKey?: AthleteDelegationModule; row?: unknown; roleRevision?: number; grants?: string[]; revokes?: string[]; active?: boolean; groupActive?: boolean; currentMember?: boolean } = {}) {
  const moduleKey = opts.moduleKey ?? "training_planning";
  const role = roleId("ulc-linz:athlete");
  const view = `ulc-linz:module:${moduleKey}:view`, edit = `ulc-linz:module:${moduleKey}:edit`;
  const permissions = new InMemoryPermissionStore({
    knownCapabilities: [view, edit].map(capabilityId), roles: [{ roleId: role, capabilities: [] }],
    principals: [{ principalId: principalId(identityId), roleIds: [role], grants: (opts.grants ?? [view, edit]).map(capabilityId), revokes: (opts.revokes ?? []).map(capabilityId) }],
  });
  const deps = {
    permissions,
    memberships: { async resolveMembership() { return { organizationId, sourceRole: "athlete", active: opts.active ?? true }; } },
    subjectScopes: { async hasRelation(q: { subjectId: string; identityId: string; organizationId: string; relationType: string }) {
      return q.identityId === identityId && q.organizationId === organizationId && q.subjectId === self && q.relationType === "self";
    } },
    async readCurrentDelegation() { return { latest: Object.hasOwn(opts, "row") ? opts.row : { ...base, moduleKey }, currentRoleRevision: opts.roleRevision ?? 0 }; },
    subjects: {
      async isActiveSubject(q: { organizationId: string; subjectId: string }) { return q.organizationId === organizationId && [self, member, other].includes(q.subjectId); },
      async isActiveGroup(q: { organizationId: string; groupId: string }) { return q.organizationId === organizationId && q.groupId === "g1" && (opts.groupActive ?? true); },
      async isCurrentGroupMember(q: { organizationId: string; groupId: string; subjectId: string }) { return q.organizationId === organizationId && q.groupId === "g1" && q.subjectId === member && (opts.currentMember ?? true); },
    },
  };
  return (target: AthleteDataTarget, action: "view" | "edit" = "view", org = organizationId) =>
    assertAthleteDelegatedModuleAccess(current, deps, { moduleKey, organizationId: org, action, target });
}

describe("AP24 explicit non-VideoLab module delegation foundation", () => {
  it("includes trainer modules without user management or duplicating V27 VideoLab", () => {
    expect(ATHLETE_DELEGATION_MODULES).toEqual(["kindertraining", "u12", "u14", "irrgeher", "athletes", "exercise_catalog", "training_blocks", "training_planning", "training_documentation", "countdown"]);
    for (const moduleKey of ["videolab", "videolab_statistics", "user_admin", "__proto__"]) {
      expect(() => parseAthleteDelegationRevision({ ...base, moduleKey })).toThrow(UlcLinzAuthorizationDeniedError);
    }
  });
  it("validates level, revision, canonical group scope and fixed shared/personal scope", () => {
    expect(parseAthleteDelegationChange({ moduleKey: "u12", level: "view", scope: { kind: "groups", groupIds: ["b", "a"] }, revision: 0, roleRevision: 0 }).scope).toEqual({ kind: "groups", groupIds: ["a", "b"] });
    expect(parseAthleteDelegationRevision({ ...base, level: "none", scope: null }).scope).toBeNull();
    for (const patch of [{ level: "none" }, { scope: null }, { scope: { kind: "groups", groupIds: [] } }, { revision: 0 }, { roleRevision: -1 }, { extra: true }, { moduleKey: "countdown" }, { moduleKey: "exercise_catalog" }]) {
      expect(() => parseAthleteDelegationRevision({ ...base, ...patch })).toThrow(UlcLinzAuthorizationDeniedError);
    }
    for (const moduleKey of ["exercise_catalog", "training_blocks"]) expect(parseAthleteDelegationRevision({ ...base, moduleKey, scope: { kind: "shared" } }).scope).toEqual({ kind: "shared" });
    expect(parseAthleteDelegationRevision({ ...base, moduleKey: "countdown", scope: { kind: "personal" } }).scope).toEqual({ kind: "personal" });
  });
  it("enforces own, selected current groups and whole organization independently", async () => {
    for (const moduleKey of ["kindertraining", "u12", "u14", "irrgeher", "athletes", "training_planning", "training_documentation"] as const) {
      const own = fixture({ moduleKey, row: { ...base, moduleKey } });
      await expect(own(subject(self), "edit")).resolves.toBeUndefined();
      await denied(own(subject(member)));
      const row = { ...base, moduleKey, scope: { kind: "groups", groupIds: ["g1"] } };
      const group = fixture({ moduleKey, row });
      await expect(group(subject(member), "edit")).resolves.toBeUndefined();
      await denied(group(subject(other)));
      await denied(fixture({ moduleKey, row, groupActive: false })(subject(member)));
      await denied(fixture({ moduleKey, row, currentMember: false })(subject(member)));
      const club = fixture({ moduleKey, row: { ...base, moduleKey, scope: { kind: "organization" } } });
      await expect(club(subject(other), "edit")).resolves.toBeUndefined();
      await denied(club(subject(other), "view", "foreign"));
    }
  });
  it("denies missing or stale delegation, including a return to the athlete role", async () => {
    for (const row of [null, undefined, { ...base, revision: 0 }, { ...base, level: "none", scope: null }, { ...base, identityId: "different" }, { ...base, organizationId: "different" }, { ...base, moduleKey: "athletes" }]) await denied(fixture({ row })(subject(self)));
    await denied(fixture({ roleRevision: 2 })(subject(self)));
    await expect(fixture({ roleRevision: 2, row: { ...base, roleRevision: 2 } })(subject(self))).resolves.toBeUndefined();
    await denied(fixture({ active: false })(subject(self)));
  });
  it("requires both effective capabilities and the separately stored level", async () => {
    const read = fixture({ row: { ...base, level: "view" } });
    await expect(read(subject(self))).resolves.toBeUndefined();
    await denied(read(subject(self), "edit"));
    await denied(fixture({ grants: [] })(subject(self)));
    await denied(fixture({ revokes: ["ulc-linz:module:training_planning:edit"] })(subject(self), "edit"));
    await denied(fixture({ revokes: ["ulc-linz:module:training_planning:view"] })(subject(self), "edit"));
  });
  it("keeps shared and personal data scopes narrow", async () => {
    const catalog = fixture({ moduleKey: "exercise_catalog", row: { ...base, moduleKey: "exercise_catalog", scope: { kind: "shared" } } });
    await expect(catalog({ kind: "shared" }, "edit")).resolves.toBeUndefined();
    await denied(catalog(subject(self)));
    const countdown = fixture({ moduleKey: "countdown", row: { ...base, moduleKey: "countdown", scope: { kind: "personal" } } });
    await expect(countdown({ kind: "personal", identityId })).resolves.toBeUndefined();
    await denied(countdown({ kind: "personal", identityId: "other" }));
  });
});
