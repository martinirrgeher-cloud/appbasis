import {
  createAthleteGroupMembership,
  MasterdataValidationError,
  type AthleteGroupMembership,
  type AthleteMasterdataPostgresClient,
  type CreateAthleteGroupMembershipInput,
} from "@appbasis/athletes";

/** ULC-specific assignment policy; callers must supply one READ COMMITTED transaction.
 * Lock the athlete before reading assignments, so simultaneous ULC adds and removals serialize.
 * The generic, reviewed Athletes module and historical dated-membership contract remain unchanged.
 */
export async function createUlcAthleteGroupAssignment(
  transaction: AthleteMasterdataPostgresClient,
  organizationId: string,
  input: Omit<CreateAthleteGroupMembershipInput, "organizationId">,
): Promise<AthleteGroupMembership> {
  const membership = createAthleteGroupMembership({ ...input, organizationId });
  await transaction.unsafe(
    "SELECT id FROM appbasis_athlete WHERE organization_id=$1 AND id=$2 FOR UPDATE",
    [membership.organizationId, membership.athleteId],
  );
  const rows = await transaction.unsafe(
    `INSERT INTO appbasis_athlete_group_membership (
      organization_id, athlete_id, group_id, started_on, ended_on
    )
    SELECT $1,a.id,g.id,$4::date,$5::date
    FROM appbasis_athlete a
    JOIN appbasis_training_group g ON g.id=$3 AND g.organization_id=$1 AND g.is_active=true
    WHERE a.id=$2 AND a.organization_id=$1 AND a.is_active=true
      AND ($5::date IS NOT NULL OR NOT EXISTS (
        SELECT 1 FROM appbasis_athlete_group_membership existing
        WHERE existing.organization_id=$1 AND existing.athlete_id=$2
          AND existing.group_id=$3 AND existing.ended_on IS NULL
      ))
    ON CONFLICT (organization_id, athlete_id, group_id, started_on) DO UPDATE
      SET ended_on=NULL, updated_at=now()
      WHERE appbasis_athlete_group_membership.ended_on=CURRENT_DATE
        AND appbasis_athlete_group_membership.started_on=CURRENT_DATE
        AND EXCLUDED.ended_on IS NULL
    RETURNING athlete_id`,
    [membership.organizationId, membership.athleteId, membership.groupId,
      membership.startedOn, membership.endedOn],
  );
  if (rows.length !== 1) throw new MasterdataValidationError("Group membership unavailable or already active.");
  return membership;
}

export async function endUlcAthleteGroupAssignment(
  transaction: AthleteMasterdataPostgresClient,
  organizationId: string,
  athleteId: string,
  groupId: string,
): Promise<boolean> {
  for (const id of [organizationId, athleteId, groupId]) {
    if (typeof id !== "string" || !id || id.length > 200 || id.trim() !== id)
      throw new MasterdataValidationError("Invalid group membership identifier.");
  }
  await transaction.unsafe(
    "SELECT id FROM appbasis_athlete WHERE organization_id=$1 AND id=$2 FOR UPDATE",
    [organizationId, athleteId],
  );
  const rows = await transaction.unsafe(
    `UPDATE appbasis_athlete_group_membership
     SET ended_on=GREATEST(CURRENT_DATE,started_on), updated_at=now()
     WHERE organization_id=$1 AND athlete_id=$2 AND group_id=$3 AND ended_on IS NULL
     RETURNING athlete_id`,
    [organizationId, athleteId, groupId],
  );
  return rows.length > 0;
}
