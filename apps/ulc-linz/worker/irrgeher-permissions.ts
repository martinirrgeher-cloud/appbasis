import { capabilityId, type PermissionStore } from "@appbasis/permissions";

/** The new staff-only capability becomes authoritative only after both IDs
 * are present. A partially applied migration is an error, never a fallback. */
export const IRG_PERMISSION_MODULE = "irrgeher";
export async function irrgeherPermissionReady(permissions: PermissionStore): Promise<boolean> {
  const view = await permissions.isKnownCapability(capabilityId("ulc-linz:module:irrgeher:view"));
  const edit = await permissions.isKnownCapability(capabilityId("ulc-linz:module:irrgeher:edit"));
  if (view !== edit) throw new Error("Irrgeher permission migration incomplete.");
  return view;
}
export function legacyIrrgeherStaffLevel(view: boolean, edit: boolean): "none"|"view"|"edit" {
  // AP13 allowed a matrix GET only when both Kindertraining rights were effective.
  return view && edit ? "edit" : "none";
}
