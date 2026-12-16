import type { AthleteMasterdataPostgresClient } from "./postgres-masterdata-repository";

/** Read lock for a caller-owned transaction spanning a dependent write.
 * This is a separate read-only group boundary, not a lifecycle mutation.
 * Hold the transaction until the dependent write commits or rolls back. */
export async function lockTrainingGroupsForRead(
  transaction: AthleteMasterdataPostgresClient,
  organizationId: string,
): Promise<void> {
  if(typeof organizationId!=="string" || organizationId.length===0 ||
    organizationId.length>200 || organizationId.trim()!==organizationId)
    throw new Error("Training group lock organization invalid.");
  await transaction.unsafe(
    "SELECT id FROM appbasis_training_group WHERE organization_id = $1 ORDER BY id FOR SHARE",
    [organizationId],
  );
}
