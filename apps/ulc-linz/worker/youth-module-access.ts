import { assertIdentityActionAllowed } from "@appbasis/identity/access";
import type { PermissionStore } from "@appbasis/permissions";

import {
  assertUlcLinzModuleAccess,
  UlcLinzAuthorizationDeniedError,
  type UlcLinzCurrentIdentity,
  type UlcLinzMembershipResolver,
  type UlcLinzSubjectScopeResolver,
} from "./authorization";
import roleDataScope from "./role-data-scope.json";
import {
  recordUlcLinzSecurityEvent,
  type UlcLinzAuthorizationDenyReason,
  type UlcLinzSecurityEventLogger,
} from "./security-events";

export type UlcLinzYouthModuleId = "u12" | "u14" | "irrgeher";

type SqlParameter = string | number | boolean | null;

export interface UlcLinzYouthModuleAccessSqlClient {
  unsafe(
    query: string,
    parameters?: SqlParameter[],
  ): PromiseLike<readonly Record<string, unknown>[]>;
}

export type UlcLinzYouthModuleAccessScope =
  | Readonly<{
      organizationId: string;
      actorPrincipalId: string;
      scope: "organization";
    }>
  | Readonly<{
      organizationId: string;
      actorPrincipalId: string;
      scope: "trainer";
      trainerId: string;
      groupIds: readonly string[];
    }>;

export interface UlcLinzYouthModuleAccessService {
  assertViewAccess(
    current: UlcLinzCurrentIdentity,
  ): Promise<UlcLinzYouthModuleAccessScope>;
  assertEditAccess(
    current: UlcLinzCurrentIdentity,
  ): Promise<UlcLinzYouthModuleAccessScope>;
}

export function createUlcLinzYouthModuleAccessService(moduleId: UlcLinzYouthModuleId, {
  sql,
  permissions,
  memberships,
  subjectScopes,
  securityEvents,
}: {
  sql: UlcLinzYouthModuleAccessSqlClient;
  permissions: PermissionStore;
  memberships: UlcLinzMembershipResolver;
  subjectScopes: UlcLinzSubjectScopeResolver;
  securityEvents?: UlcLinzSecurityEventLogger;
}): UlcLinzYouthModuleAccessService {
  assertYouthCapabilityContract(moduleId);

  async function assertAccess(
    current: UlcLinzCurrentIdentity,
    action: "view" | "edit",
  ): Promise<UlcLinzYouthModuleAccessScope> {
    const identityId = optionalIdentifier(current.identity.identityId);
    if (identityId === null) {
      deny(moduleId, securityEvents, null, null, action, "identity-access-denied");
    }

    try {
      assertIdentityActionAllowed(current, "application");
    } catch (error) {
      recordUlcLinzSecurityEvent(securityEvents, {
        eventType: "authorization.denied",
        actorPrincipalId: identityId,
        organizationId: null,
        action,
        targetId: moduleId,
        reasonCode: "identity-access-denied",
      });
      throw error;
    }

    const rows = await sql.unsafe(
      `SELECT membership.organization_id,
              membership.source_role,
              membership.active,
              trainer.id AS trainer_id,
              trainer_group.group_id
       FROM ulc_linz_membership AS membership
       LEFT JOIN appbasis_trainer AS trainer
         ON membership.source_role = 'trainer'
        AND trainer.id = membership.subject_id
        AND trainer.organization_id = membership.organization_id
        AND trainer.is_active = true
       LEFT JOIN appbasis_trainer_group_membership AS trainer_group
         ON trainer_group.organization_id = membership.organization_id
        AND trainer_group.trainer_id = trainer.id
       WHERE membership.identity_id = $1
       ORDER BY trainer_group.group_id ASC`,
      [identityId],
    );
    if (rows.length === 0) {
      deny(moduleId, securityEvents, identityId, null, action, "membership-denied");
    }

    const first = rows[0];
    const organizationId = optionalIdentifier(first?.["organization_id"]);
    const sourceRole = first?.["source_role"];
    const membershipActive = first?.["active"];
    if (
      organizationId === null ||
      membershipActive !== true ||
      typeof sourceRole !== "string" ||
      rows.some(
        (row) =>
          row["organization_id"] !== organizationId ||
          row["source_role"] !== sourceRole ||
          row["active"] !== true,
      )
    ) {
      deny(
        moduleId, securityEvents,
        identityId,
        organizationId,
        action,
        "membership-denied",
      );
    }

    await assertUlcLinzModuleAccess(
      current,
      {
        permissions,
        memberships,
        subjectScopes,
        ...(securityEvents === undefined ? {} : { securityEvents }),
      },
      {
        organizationId,
        moduleKey: moduleId,
        action,
        scope: "organization",
      },
    );

    if (sourceRole === "admin") {
      return Object.freeze({
        organizationId,
        actorPrincipalId: identityId,
        scope: "organization",
      });
    }
    if (sourceRole !== "trainer") {
      deny(moduleId, securityEvents, identityId, organizationId, action, "scope-denied");
    }

    const trainerId = optionalIdentifier(first?.["trainer_id"]);
    if (
      trainerId === null ||
      rows.some((row) => row["trainer_id"] !== trainerId)
    ) {
      deny(moduleId, securityEvents, identityId, organizationId, action, "scope-denied");
    }

    const groupIds: string[] = [];
    const seen = new Set<string>();
    for (const row of rows) {
      const rawGroupId = row["group_id"];
      if (rawGroupId === null) continue;
      const groupId = optionalIdentifier(rawGroupId);
      if (groupId === null || seen.has(groupId)) {
        deny(moduleId, securityEvents, identityId, organizationId, action, "scope-denied");
      }
      seen.add(groupId);
      groupIds.push(groupId);
    }

    return Object.freeze({
      organizationId,
      actorPrincipalId: identityId,
      scope: "trainer",
      trainerId,
      groupIds: Object.freeze(groupIds),
    });
  }

  return Object.freeze({
    assertViewAccess(current: UlcLinzCurrentIdentity) {
      return assertAccess(current, "view");
    },
    assertEditAccess(current: UlcLinzCurrentIdentity) {
      return assertAccess(current, "edit");
    },
  });
}

function assertYouthCapabilityContract(moduleId: UlcLinzYouthModuleId): void {
  const mapping = roleDataScope.principalPermissionMapping;
  const templateModuleId = moduleId === "irrgeher" ? "kindertraining" : moduleId;
  if (
    !roleDataScope.permissionTemplates.kindertrainer.view.includes(
      templateModuleId,
    ) ||
    !roleDataScope.permissionTemplates.kindertrainer.edit.includes(
      templateModuleId,
    ) ||
    mapping.capabilityNamespace !== "ulc-linz:module" ||
    mapping.viewAction !== "view" ||
    mapping.editAction !== "edit"
  ) {
    throw new Error(`ULC Linz ${moduleId.toUpperCase()} permission mapping drifted.`);
  }
}

function optionalIdentifier(value: unknown): string | null {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.length > 200 ||
    value.trim() !== value
  ) {
    return null;
  }
  return value;
}

function deny(
  moduleId: UlcLinzYouthModuleId,
  securityEvents: UlcLinzSecurityEventLogger | undefined,
  identityId: string | null,
  organizationId: string | null,
  action: "view" | "edit",
  reasonCode: UlcLinzAuthorizationDenyReason,
): never {
  recordUlcLinzSecurityEvent(securityEvents, {
    eventType: "authorization.denied",
    actorPrincipalId: identityId,
    organizationId,
    action,
    targetId: moduleId,
    reasonCode,
  });
  throw new UlcLinzAuthorizationDeniedError();
}
