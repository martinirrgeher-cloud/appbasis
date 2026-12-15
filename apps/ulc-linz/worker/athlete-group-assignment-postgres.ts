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
  const values = [membership.organizationId, membership.athleteId, membership.groupId,
    membership.startedOn, membership.endedOn];
  // End dates are inclusive. Undo a same-day removal by reopening its original
  // interval, including memberships that started before today. Never insert an
  // overlapping interval or reopen across another historical/future assignment.
  const reopened = await transaction.unsafe(
    `UPDATE appbasis_athlete_group_membership old
      SET ended_on=NULL, updated_at=now()
      WHERE old.organization_id=$1 AND old.athlete_id=$2 AND old.group_id=$3
        AND $4::date=CURRENT_DATE AND $5::date IS NULL
        AND old.ended_on=CURRENT_DATE AND old.started_on<=CURRENT_DATE
        AND EXISTS (SELECT 1 FROM appbasis_athlete a
          WHERE a.organization_id=$1 AND a.id=$2 AND a.is_active=true)
        AND EXISTS (SELECT 1 FROM appbasis_training_group g
          WHERE g.organization_id=$1 AND g.id=$3 AND g.is_active=true)
        AND NOT EXISTS (
          SELECT 1 FROM appbasis_athlete_group_membership other
          WHERE other.organization_id=$1 AND other.athlete_id=$2 AND other.group_id=$3
            AND other.started_on<>old.started_on
            AND (other.ended_on IS NULL OR other.ended_on>=old.started_on)
        )
      RETURNING to_char(old.started_on,'YYYY-MM-DD') AS started_on`,
    values,
  );
  if (reopened.length === 1) return createAthleteGroupMembership({
    ...input, organizationId, startedOn: String(reopened[0]?.started_on),
  });
  const rows = await transaction.unsafe(
    `INSERT INTO appbasis_athlete_group_membership (
      organization_id, athlete_id, group_id, started_on, ended_on
    )
    SELECT $1,a.id,g.id,$4::date,$5::date
    FROM appbasis_athlete a
    JOIN appbasis_training_group g ON g.id=$3 AND g.organization_id=$1 AND g.is_active=true
    WHERE a.id=$2 AND a.organization_id=$1 AND a.is_active=true
      AND NOT EXISTS (
        SELECT 1 FROM appbasis_athlete_group_membership existing
        WHERE existing.organization_id=$1 AND existing.athlete_id=$2
          AND existing.group_id=$3
          AND existing.started_on<=COALESCE($5::date,'infinity'::date)
          AND (existing.ended_on IS NULL OR existing.ended_on>=$4::date)
      )
    ON CONFLICT (organization_id, athlete_id, group_id, started_on) DO NOTHING
    RETURNING athlete_id`,
    values,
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
