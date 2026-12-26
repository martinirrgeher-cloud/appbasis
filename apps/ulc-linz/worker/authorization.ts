import { assertIdentityActionAllowed } from "@appbasis/identity/access";
import {
  can,
  principalId,
  roleId,
  type PermissionStore,
} from "@appbasis/permissions";

import roleDataScope from "./role-data-scope.json";
import { ULC_MODULE_ACCESS_POLICY, ulcModuleCapability } from "./module-access-policy";
export { ulcModuleCapability } from "./module-access-policy";
import {
  recordUlcLinzSecurityEvent,
  type UlcLinzAuthorizationDenyReason,
  type UlcLinzSecurityEventLogger,
} from "./security-events";

type UlcLinzSourceRole = keyof typeof roleDataScope.runtimeRoleIds;
export type UlcLinzCurrentIdentity = Parameters<typeof assertIdentityActionAllowed>[0];
export type UlcLinzModuleAction = "view" | "edit";
export type UlcLinzSubjectRelation = "self" | "managed";

export interface UlcLinzMembershipResolution {
  organizationId: string;
  sourceRole: string;
  active: boolean;
}

export interface UlcLinzMembershipResolver {
  resolveMembership(input: {
    identityId: string;
    organizationId: string;
  }): Promise<UlcLinzMembershipResolution | null>;
}

export interface UlcLinzSubjectScopeResolver {
  hasRelation(input: {
    identityId: string;
    organizationId: string;
    subjectId: string;
    relationType: UlcLinzSubjectRelation;
  }): Promise<boolean>;
}

export interface UlcLinzAuthorizationDependencies {
  permissions: PermissionStore;
  memberships: UlcLinzMembershipResolver;
  subjectScopes: UlcLinzSubjectScopeResolver;
  securityEvents?: UlcLinzSecurityEventLogger;
}

export type UlcLinzCapabilityRequest = {
  organizationId: string;
  moduleKey: string;
  action: UlcLinzModuleAction;
};
export type UlcLinzModuleAccessRequest = UlcLinzCapabilityRequest & (
  | { scope: "organization" }
  | { scope: "subject"; subjectId: string }
);

export class UlcLinzAuthorizationDeniedError extends Error {
  readonly code = "ULC_LINZ_ACCESS_DENIED";

  constructor() {
    super("ULC Linz access denied.");
    this.name = "UlcLinzAuthorizationDeniedError";
  }
}

/** Shared capability boundary only, not a data-access grant. The caller must
 * enforce a target/data scope through one of the central policy adapters.
 * strict is for explicit V28/V27 scope assignments; legacy retains existing
 * app capability semantics without broadening their role/data restrictions. */
export async function resolveUlcLinzModuleCapability(
  current: UlcLinzCurrentIdentity,
  dependencies: Pick<UlcLinzAuthorizationDependencies,"permissions"|"memberships"|"securityEvents">,
  request: UlcLinzCapabilityRequest,
  mode: "legacy"|"strict" = "legacy",
): Promise<Readonly<{identityId:string;organizationId:string;sourceRole:UlcLinzSourceRole}>> {
  assertCanonicalRuntimePolicy();
  try {
    assertIdentityActionAllowed(current, "application");
  } catch (error) {
    recordAuthorizationDenial(
      dependencies.securityEvents,
      current,
      request,
      null,
      "identity-access-denied",
    );
    throw error;
  }

  const identityId = requiredIdentifier(current.identity.identityId, () =>
    deny(dependencies.securityEvents, current, request, null, "invalid-request"),
  );
  const organizationId = requiredIdentifier(request.organizationId, () =>
    deny(dependencies.securityEvents, current, request, null, "invalid-request"),
  );
  const moduleKey = requiredIdentifier(request.moduleKey, () =>
    deny(dependencies.securityEvents, current, request, null, "invalid-request"),
  );
  if (request.action !== "view" && request.action !== "edit") {
    deny(dependencies.securityEvents, current, request, null, "invalid-request");
  }

  const membership = await dependencies.memberships.resolveMembership({
    identityId,
    organizationId,
  });
  if (
    membership === null ||
    membership.active !== true ||
    membership.organizationId !== organizationId ||
    !isSourceRole(membership.sourceRole)
  ) {
    deny(dependencies.securityEvents, current, request, null, "membership-denied");
  }

  const expectedRoleId = roleDataScope.runtimeRoleIds[membership.sourceRole];
  const currentPrincipalId = principalId(identityId);
  const principal = await dependencies.permissions.findPrincipal(currentPrincipalId);
  if (
    principal === null ||
    principal.roleIds.length !== 1 ||
    principal.roleIds[0] !== roleId(expectedRoleId)
  ) {
    deny(
      dependencies.securityEvents,
      current,
      request,
      organizationId,
      "role-mismatch",
    );
  }

  if (mode==="strict" && (principal.principalId!==identityId ||
      (await dependencies.permissions.findRole(roleId(expectedRoleId)))?.roleId!==expectedRoleId ||
      current.access!=="full" || current.identity.accountStatus!=="active" ||
      current.identity.disabledAt!==null || current.identity.mustChangePassword!==false)) {
    deny(dependencies.securityEvents,current,request,organizationId,"role-mismatch");
  }
  const allowed = await can(dependencies.permissions, {
    principalId: currentPrincipalId,
    capability: ulcModuleCapability(moduleKey,request.action),
  });
  if (!allowed || (mode==="strict" && request.action==="edit" &&
      !await can(dependencies.permissions,{principalId:currentPrincipalId,capability:ulcModuleCapability(moduleKey,"view")}))) {
    deny(
      dependencies.securityEvents,
      current,
      request,
      organizationId,
      "capability-denied",
    );
  }

  return Object.freeze({identityId,organizationId,sourceRole:membership.sourceRole});
}

/** Personal data is never a club-wide grant. A canonical own-identity
 * target and a centrally classified personal module are mandatory. */
export async function assertUlcLinzPersonalModuleAccess(
  current:UlcLinzCurrentIdentity,
  dependencies:Pick<UlcLinzAuthorizationDependencies,"permissions"|"memberships"|"securityEvents">,
  request:UlcLinzCapabilityRequest & {targetIdentityId:string},
):Promise<void>{
  const authority=await resolveUlcLinzModuleCapability(current,dependencies,request);
  if(!Object.hasOwn(ULC_MODULE_ACCESS_POLICY,request.moduleKey)||
     ULC_MODULE_ACCESS_POLICY[request.moduleKey as keyof typeof ULC_MODULE_ACCESS_POLICY].data!=="personal"||
     request.targetIdentityId!==authority.identityId){
    deny(dependencies.securityEvents,current,request,authority.organizationId,"scope-denied");
  }
}

export async function assertUlcLinzModuleAccess(
  current: UlcLinzCurrentIdentity,
  dependencies: UlcLinzAuthorizationDependencies,
  request: UlcLinzModuleAccessRequest,
): Promise<void> {
  const {identityId,organizationId,sourceRole}=await resolveUlcLinzModuleCapability(current,dependencies,request);
  if (request.scope === "organization") {
    if (sourceRole === "athlete" || sourceRole === "parent") {
      deny(
        dependencies.securityEvents,
        current,
        request,
        organizationId,
        "scope-denied",
      );
    }
    return;
  }

  const subjectId = requiredIdentifier(request.subjectId, () =>
    deny(
      dependencies.securityEvents,
      current,
      request,
      organizationId,
      "invalid-request",
    ),
  );
  if (sourceRole === "athlete") {
    const related = await dependencies.subjectScopes.hasRelation({
      identityId,
      organizationId,
      subjectId,
      relationType: "self",
    });
    if (!related) {
      deny(
        dependencies.securityEvents,
        current,
        request,
        organizationId,
        "subject-relation-denied",
      );
    }
  } else if (sourceRole === "parent") {
    const related = await dependencies.subjectScopes.hasRelation({
      identityId,
      organizationId,
      subjectId,
      relationType: "managed",
    });
    if (!related) {
      deny(
        dependencies.securityEvents,
        current,
        request,
        organizationId,
        "subject-relation-denied",
      );
    }
  }
}

function assertCanonicalRuntimePolicy(): void {
  if (
    roleDataScope.id !== "ulc-linz-role-data-scope-v0.1" ||
    roleDataScope.dataScopes.organizationBoundary !== "same-organization-only" ||
    roleDataScope.dataScopes.inactiveMembership !== "deny" ||
    roleDataScope.dataScopes.unknownCapability !== "deny" ||
    roleDataScope.dataScopes.athleteLink.relationType !== "self" ||
    roleDataScope.dataScopes.athleteLink.explicitLinksOnly !== true ||
    roleDataScope.dataScopes.parentLink.relationType !== "managed" ||
    roleDataScope.dataScopes.parentLink.explicitLinksOnly !== true ||
    roleDataScope.principalPermissionMapping.targetMechanism !==
      "principal-grants-revokes" ||
    roleDataScope.principalPermissionMapping.unknownModule !== "deny"
  ) {
    throw new Error("ULC Linz runtime authorization policy is not canonical.");
  }
}

function isSourceRole(value: string): value is UlcLinzSourceRole {
  return Object.hasOwn(roleDataScope.runtimeRoleIds, value);
}

function requiredIdentifier(value: string, onInvalid: () => never): string {
  if (typeof value !== "string" || value.trim().length === 0) onInvalid();
  return value;
}

function deny(
  securityEvents: UlcLinzSecurityEventLogger | undefined,
  current: UlcLinzCurrentIdentity,
  request: UlcLinzCapabilityRequest,
  organizationId: string | null,
  reasonCode: UlcLinzAuthorizationDenyReason,
): never {
  recordAuthorizationDenial(
    securityEvents,
    current,
    request,
    organizationId,
    reasonCode,
  );
  throw new UlcLinzAuthorizationDeniedError();
}

function recordAuthorizationDenial(
  securityEvents: UlcLinzSecurityEventLogger | undefined,
  current: UlcLinzCurrentIdentity,
  request: UlcLinzCapabilityRequest,
  organizationId: string | null,
  reasonCode: UlcLinzAuthorizationDenyReason,
): void {
  recordUlcLinzSecurityEvent(securityEvents, {
    eventType: "authorization.denied",
    actorPrincipalId: current.identity.identityId,
    organizationId,
    action: request.action,
    targetId: request.moduleKey,
    reasonCode,
  });
}
