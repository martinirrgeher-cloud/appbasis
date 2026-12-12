import { describe, expect, it } from "vitest";

import {
  capabilityId,
  InMemoryPermissionStore,
  principalId,
  roleId,
} from "@appbasis/permissions";

import {
  createUlcLinzU12AccessService,
  type UlcLinzU12AccessSqlClient,
} from "../worker/u12-access";
import { createUlcLinzU14AccessService, type UlcLinzU14AccessSqlClient } from "../worker/u14-access";
import type { UlcLinzSecurityEventLogger } from "../worker/security-events";
import {
  UlcLinzAuthorizationDeniedError,
  type UlcLinzCurrentIdentity,
} from "../worker/authorization";

const IDENTITY_ID = "identity-u12-1";
const ORGANIZATION_ID = "verein-1";
const TRAINER_ID = "trainer-1";

function currentIdentity(): UlcLinzCurrentIdentity {
  return {
    identity: {
      identityId: IDENTITY_ID,
      username: "trainer.user",
      displayName: "Trainer User",
      contactEmail: null,
      personId: null,
      mustChangePassword: false,
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      updatedAt: new Date("2026-01-01T00:00:00.000Z"),
      passwordChangedAt: new Date("2026-01-01T00:00:00.000Z"),
      disabledAt: null,
      accountStatus: "active",
    },
    sessionToken: "appbasis.session=u12-test",
    access: "full",
  };
}

function serviceForModule(moduleId: "u12" | "u14", input: {
  sourceRole?: "admin" | "trainer" | "athlete" | "parent";
  active?: boolean;
  grants?: Array<ReturnType<typeof capabilityId>>;
  revokes?: Array<ReturnType<typeof capabilityId>>;
  roleCapabilities?: Array<ReturnType<typeof capabilityId>>;
  linkedTrainerId?: string | null;
  trainerActive?: boolean;
  groupIds?: readonly string[];
  securityEvents?: UlcLinzSecurityEventLogger;
}) {
  const sourceRole = input.sourceRole ?? "trainer";
  const runtimeRoleId = roleId(`ulc-linz:${sourceRole}`);
  const view = capabilityId(`ulc-linz:module:${moduleId}:view`);
  const edit = capabilityId(`ulc-linz:module:${moduleId}:edit`);
  const groupIds = input.groupIds ?? ["group-1", "group-2"];
  const linkedTrainerId =
    input.linkedTrainerId === undefined ? TRAINER_ID : input.linkedTrainerId;
  const trainerId =
    sourceRole === "trainer" &&
    linkedTrainerId !== null &&
    input.trainerActive !== false
      ? linkedTrainerId
      : null;
  const sql: UlcLinzU12AccessSqlClient | UlcLinzU14AccessSqlClient = {
    async unsafe(query, parameters) {
      expect(query).toContain("LEFT JOIN appbasis_trainer AS trainer");
      expect(query).toContain(
        "LEFT JOIN appbasis_trainer_group_membership AS trainer_group",
      );
      expect(query).toContain("trainer.is_active = true");
      expect(parameters).toEqual([IDENTITY_ID]);
      const base = {
        organization_id: ORGANIZATION_ID,
        source_role: sourceRole,
        active: input.active ?? true,
        trainer_id: trainerId,
      };
      if (sourceRole !== "trainer" || groupIds.length === 0) {
        return [{ ...base, group_id: null }];
      }
      return groupIds.map((groupId) => ({ ...base, group_id: groupId }));
    },
  };

  const dependencies: Parameters<typeof createUlcLinzU12AccessService>[0] = {
    sql,
    permissions: new InMemoryPermissionStore({
      knownCapabilities: [
        view,
        edit,
        capabilityId(`ulc-linz:module:${moduleId === "u12" ? "u14" : "u12"}:view`),
      ],
      roles: [
        {
          roleId: runtimeRoleId,
          capabilities: input.roleCapabilities ?? [],
        },
      ],
      principals: [
        {
          principalId: principalId(IDENTITY_ID),
          roleIds: [runtimeRoleId],
          grants: input.grants ?? [],
          revokes: input.revokes ?? [],
        },
      ],
    }),
    memberships: {
      async resolveMembership({ organizationId }) {
        return {
          organizationId,
          sourceRole,
          active: input.active ?? true,
        };
      },
    },
    subjectScopes: {
      async hasRelation() {
        return false;
      },
    },
    ...(input.securityEvents === undefined ? {} : { securityEvents: input.securityEvents }),
  };
  return moduleId === "u12"
    ? createUlcLinzU12AccessService(dependencies)
    : createUlcLinzU14AccessService(dependencies);
}

for (const moduleId of ["u12", "u14"] as const) {
  const service = (input: Parameters<typeof serviceForModule>[1]) =>
    serviceForModule(moduleId, input);
  describe(`ULC Linz ${moduleId.toUpperCase()} access`, () => {
  it("resolves an active linked trainer to exactly the assigned groups", async () => {
    const view = capabilityId(`ulc-linz:module:${moduleId}:view`);
    const access = service({ grants: [view], groupIds: ["group-1", "group-2"] });

    await expect(access.assertViewAccess(currentIdentity())).resolves.toEqual({
      organizationId: ORGANIZATION_ID,
      actorPrincipalId: IDENTITY_ID,
      scope: "trainer",
      trainerId: TRAINER_ID,
      groupIds: ["group-1", "group-2"],
    });
    await expect(access.assertEditAccess(currentIdentity())).rejects.toBeInstanceOf(
      UlcLinzAuthorizationDeniedError,
    );
  });

  it("keeps parent and athlete roles out of the organization-wide participant snapshot", async () => {
    const view = capabilityId(`ulc-linz:module:${moduleId}:view`);

    for (const sourceRole of ["athlete", "parent"] as const) {
      const access = service({ sourceRole, grants: [view] });
      await expect(access.assertViewAccess(currentIdentity())).rejects.toBeInstanceOf(
        UlcLinzAuthorizationDeniedError,
      );
    }
  });

  it("keeps a canonical admin organization-wide", async () => {
    const edit = capabilityId(`ulc-linz:module:${moduleId}:edit`);
    const access = service({
      sourceRole: "admin",
      roleCapabilities: [edit],
    });

    await expect(access.assertEditAccess(currentIdentity())).resolves.toEqual({
      organizationId: ORGANIZATION_ID,
      actorPrincipalId: IDENTITY_ID,
      scope: "organization",
    });
  });

  it("denies a trainer without a valid active trainer identity link", async () => {
    const view = capabilityId(`ulc-linz:module:${moduleId}:view`);

    for (const input of [
      { linkedTrainerId: null },
      { linkedTrainerId: TRAINER_ID, trainerActive: false },
    ]) {
      const access = service({ grants: [view], ...input });
      await expect(access.assertViewAccess(currentIdentity())).rejects.toBeInstanceOf(
        UlcLinzAuthorizationDeniedError,
      );
    }
  });

  it("allows a linked trainer with no assigned group but resolves an empty scope", async () => {
    const view = capabilityId(`ulc-linz:module:${moduleId}:view`);
    const access = service({ grants: [view], groupIds: [] });

    await expect(access.assertViewAccess(currentIdentity())).resolves.toEqual({
      organizationId: ORGANIZATION_ID,
      actorPrincipalId: IDENTITY_ID,
      scope: "trainer",
      trainerId: TRAINER_ID,
      groupIds: [],
    });
  });

  it("fails closed for inactive memberships and explicit revocation", async () => {
    const view = capabilityId(`ulc-linz:module:${moduleId}:view`);

    await expect(
      service({ grants: [view], active: false }).assertViewAccess(
        currentIdentity(),
      ),
    ).rejects.toBeInstanceOf(UlcLinzAuthorizationDeniedError);

    await expect(
      service({ grants: [view], revokes: [view] }).assertViewAccess(
        currentIdentity(),
      ),
    ).rejects.toBeInstanceOf(UlcLinzAuthorizationDeniedError);
  });
  it("rejects duplicated or malformed trainer group identifiers and logs the correct module", async () => {
    const view = capabilityId(`ulc-linz:module:${moduleId}:view`);
    for (const groupIds of [
      ["group-1", "group-1"],
      [" group-1"],
    ]) {
      const events: Array<{ targetId: string | null; reasonCode: string }> = [];
      const securityEvents: UlcLinzSecurityEventLogger = {
        record(event) {
          if (event.eventType === "authorization.denied") {
            events.push({ targetId: event.targetId, reasonCode: event.reasonCode });
          }
        },
      };
      await expect(
        service({ grants: [view], groupIds, securityEvents })
          .assertViewAccess(currentIdentity()),
      ).rejects.toBeInstanceOf(UlcLinzAuthorizationDeniedError);
      expect(events).toEqual([{ targetId: moduleId, reasonCode: "scope-denied" }]);
    }
  });

  it("preserves module-specific audit targets on inactive membership and missing identity", async () => {
    const view = capabilityId(`ulc-linz:module:${moduleId}:view`);
    const events: Array<{ targetId: string | null; reasonCode: string }> = [];
    const securityEvents: UlcLinzSecurityEventLogger = {
      record(event) {
        if (event.eventType === "authorization.denied") {
          events.push({ targetId: event.targetId, reasonCode: event.reasonCode });
        }
      },
    };
    await expect(
      service({ grants: [view], active: false, securityEvents })
        .assertViewAccess(currentIdentity()),
    ).rejects.toBeInstanceOf(UlcLinzAuthorizationDeniedError);
    const validIdentity = currentIdentity();
    const invalidIdentity = {
      ...validIdentity,
      identity: { ...validIdentity.identity, identityId: "" },
    };
    await expect(
      service({ grants: [view], securityEvents })
        .assertViewAccess(invalidIdentity),
    ).rejects.toBeInstanceOf(UlcLinzAuthorizationDeniedError);
    expect(events).toEqual([
      { targetId: moduleId, reasonCode: "membership-denied" },
      { targetId: moduleId, reasonCode: "identity-access-denied" },
    ]);
  });

  it("keeps grants for the other youth module isolated", async () => {
    const otherModule = moduleId === "u12" ? "u14" : "u12";
    const otherView = capabilityId(`ulc-linz:module:${otherModule}:view`);
    await expect(
      service({ grants: [otherView] }).assertViewAccess(currentIdentity()),
    ).rejects.toBeInstanceOf(UlcLinzAuthorizationDeniedError);
  });
  });
}
