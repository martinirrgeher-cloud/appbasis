import {
  createAthlete,
  createAthleteContact,
  createAthleteGroupMembership,
  createTrainer,
  createTrainerGroupMembership,
  createTrainingGroup,
  type Athlete,
  type AthleteContact,
  type AthleteContactInput,
  type AthleteGroupMembership,
  type CreateAthleteGroupMembershipInput,
  type CreateAthleteInput,
  type CreateTrainerGroupMembershipInput,
  type CreateTrainerInput,
  type CreateTrainingGroupInput,
  type Trainer,
  type TrainerGroupMembership,
  type TrainingGroup,
  type UpdateAthleteInput,
  type UpdateTrainerInput,
  type UpdateTrainingGroupInput,
  updateAthlete,
  updateTrainer,
  updateTrainingGroup,
} from './domain/masterdata';

export type AthleteMasterdataSqlParameter = string | number | boolean | null;

export interface AthleteMasterdataPostgresClient {
  unsafe(
    query: string,
    parameters?: AthleteMasterdataSqlParameter[],
  ): PromiseLike<readonly Record<string, unknown>[]>;
}

export interface AthleteMasterdataRetentionResult {
  readonly deletedAthletes: number;
  readonly deletedTrainers: number;
  readonly deletedAthleteGroupMemberships: number;
  readonly deletedTrainerGroupMemberships: number;
}

export type AthleteMasterdataDeletionEntityType = 'athlete' | 'trainer';

export interface AthleteMasterdataDeletionMarker {
  readonly entityType: AthleteMasterdataDeletionEntityType;
  readonly entityId: string;
  readonly organizationId: string;
  readonly completedAt: Date;
  readonly purgeAfter: Date;
}

export interface AthleteMasterdataDeletionReplayResult {
  readonly markerInserted: boolean;
  readonly deletedEntity: boolean;
  readonly deletedGroupMemberships: number;
}

export interface AthleteMasterdataSnapshot {
  readonly trainingGroups: readonly TrainingGroup[];
  readonly athletes: readonly Athlete[];
  readonly athleteContacts: readonly AthleteContact[];
  readonly trainers: readonly Trainer[];
  readonly athleteGroupMemberships: readonly AthleteGroupMembership[];
  readonly trainerGroupMemberships: readonly TrainerGroupMembership[];
}

/**
 * PostgreSQL read boundary owned by the athletes module.
 *
 * The application must supply the organization from its authenticated
 * authorization context. Every statement repeats that boundary in SQL so the
 * caller cannot accidentally turn an app-level authorization bug into a
 * cross-organization data read.
 */
export class PostgresAthleteMasterdataRepository {
  readonly #client: AthleteMasterdataPostgresClient;
  readonly #createId: () => string;

  constructor(
    client: AthleteMasterdataPostgresClient,
    createId: () => string = () => crypto.randomUUID(),
  ) {
    this.#client = client;
    this.#createId = createId;
  }

  async createTrainingGroup(
    organizationId: string,
    input: CreateTrainingGroupInput,
  ): Promise<TrainingGroup> {
    const normalizedOrganizationId = requiredIdentifier(
      organizationId,
      'Organization id',
    );
    const group = createTrainingGroup(input, {
      id: requiredGeneratedId(this.#createId()),
      organizationId: normalizedOrganizationId,
    });
    const rows = await this.#client.unsafe(
      `INSERT INTO appbasis_training_group (
         id, organization_id, name, short_name, description, attendance_mode,
         is_active, sort_order
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id, organization_id, name, short_name, description,
                 attendance_mode, is_active, sort_order`,
      [
        group.id,
        group.organizationId,
        group.name,
        group.shortName,
        group.description,
        group.attendanceMode,
        group.isActive,
        group.sortOrder,
      ],
    );
    return singleRow(rows, (row) =>
      trainingGroupFromRow(row, normalizedOrganizationId),
    );
  }

  async createAthlete(
    organizationId: string,
    input: CreateAthleteInput,
  ): Promise<Athlete> {
    const normalizedOrganizationId = requiredIdentifier(
      organizationId,
      'Organization id',
    );
    const athlete = createAthlete(input, {
      id: requiredGeneratedId(this.#createId()),
      organizationId: normalizedOrganizationId,
    });
    const rows = await this.#client.unsafe(
      `INSERT INTO appbasis_athlete (
         id, organization_id, first_name, last_name, birth_year, notes, is_active
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, organization_id, first_name, last_name, birth_year, notes, is_active`,
      [
        athlete.id,
        athlete.organizationId,
        athlete.firstName,
        athlete.lastName,
        athlete.birthYear,
        athlete.notes,
        athlete.isActive,
      ],
    );
    return singleRow(rows, (row) =>
      athleteFromRow(row, normalizedOrganizationId),
    );
  }

  async createAthleteContact(
    organizationId: string,
    athleteId: string,
    input: AthleteContactInput,
  ): Promise<AthleteContact | null> {
    const normalizedOrganizationId = requiredIdentifier(
      organizationId,
      'Organization id',
    );
    const normalizedAthleteId = requiredIdentifier(athleteId, 'Athlete id');
    const contact = createAthleteContact(input, {
      id: requiredGeneratedId(this.#createId()),
      organizationId: normalizedOrganizationId,
      athleteId: normalizedAthleteId,
    });
    const rows = await this.#client.unsafe(
      `INSERT INTO appbasis_athlete_contact (
         id, organization_id, athlete_id, contact_name, relationship,
         phone, is_emergency, priority, notes
       )
       SELECT $1, athlete.organization_id, athlete.id, $3, $4, $5, $6, $7, $8
       FROM appbasis_athlete AS athlete
       WHERE athlete.organization_id = $2
         AND athlete.id = $9
         AND athlete.is_active = true
       RETURNING id, organization_id, athlete_id, contact_name, relationship,
                 phone, is_emergency, priority, notes`,
      [
        contact.id,
        contact.organizationId,
        contact.contactName,
        contact.relationship,
        contact.phone,
        contact.isEmergency,
        contact.priority,
        contact.notes,
        contact.athleteId,
      ],
    );
    return optionalSingleRow(rows, (row) =>
      athleteContactFromRow(
        row,
        normalizedOrganizationId,
        normalizedAthleteId,
      ),
    );
  }

  async updateAthleteContact(
    organizationId: string,
    athleteId: string,
    contactId: string,
    input: AthleteContactInput,
  ): Promise<AthleteContact | null> {
    const normalizedOrganizationId = requiredIdentifier(
      organizationId,
      'Organization id',
    );
    const normalizedAthleteId = requiredIdentifier(athleteId, 'Athlete id');
    const normalizedContactId = requiredIdentifier(
      contactId,
      'Athlete contact id',
    );
    const contact = createAthleteContact(input, {
      id: normalizedContactId,
      organizationId: normalizedOrganizationId,
      athleteId: normalizedAthleteId,
    });
    const rows = await this.#client.unsafe(
      `UPDATE appbasis_athlete_contact AS contact
       SET contact_name = $4,
           relationship = $5,
           phone = $6,
           is_emergency = $7,
           priority = $8,
           notes = $9,
           updated_at = now()
       WHERE contact.organization_id = $1
         AND contact.athlete_id = $2
         AND contact.id = $3
         AND EXISTS (
           SELECT 1
           FROM appbasis_athlete AS athlete
           WHERE athlete.organization_id = $1
             AND athlete.id = $2
             AND athlete.is_active = true
         )
       RETURNING id, organization_id, athlete_id, contact_name, relationship,
                 phone, is_emergency, priority, notes`,
      [
        contact.organizationId,
        contact.athleteId,
        contact.id,
        contact.contactName,
        contact.relationship,
        contact.phone,
        contact.isEmergency,
        contact.priority,
        contact.notes,
      ],
    );
    return optionalSingleRow(rows, (row) =>
      athleteContactFromRow(
        row,
        normalizedOrganizationId,
        normalizedAthleteId,
      ),
    );
  }

  async deleteAthleteContact(
    organizationId: string,
    athleteId: string,
    contactId: string,
  ): Promise<boolean> {
    const normalizedOrganizationId = requiredIdentifier(
      organizationId,
      'Organization id',
    );
    const normalizedAthleteId = requiredIdentifier(athleteId, 'Athlete id');
    const normalizedContactId = requiredIdentifier(
      contactId,
      'Athlete contact id',
    );
    const rows = await this.#client.unsafe(
      `DELETE FROM appbasis_athlete_contact
       WHERE organization_id = $1
         AND athlete_id = $2
         AND id = $3
       RETURNING id`,
      [
        normalizedOrganizationId,
        normalizedAthleteId,
        normalizedContactId,
      ],
    );
    if (rows.length > 1) {
      throw new Error(
        'Athletes masterdata persistence returned an invalid row count.',
      );
    }
    return rows.length === 1;
  }

  async createTrainer(
    organizationId: string,
    input: CreateTrainerInput,
  ): Promise<Trainer> {
    const normalizedOrganizationId = requiredIdentifier(
      organizationId,
      'Organization id',
    );
    const trainer = createTrainer(input, {
      id: requiredGeneratedId(this.#createId()),
      organizationId: normalizedOrganizationId,
    });
    const rows = await this.#client.unsafe(
      `INSERT INTO appbasis_trainer (
         id, organization_id, first_name, last_name, phone, email, notes, is_active
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id, organization_id, first_name, last_name, phone, email, notes, is_active`,
      [
        trainer.id,
        trainer.organizationId,
        trainer.firstName,
        trainer.lastName,
        trainer.phone,
        trainer.email,
        trainer.notes,
        trainer.isActive,
      ],
    );
    return singleRow(rows, (row) =>
      trainerFromRow(row, normalizedOrganizationId),
    );
  }

  async updateTrainingGroup(
    organizationId: string,
    groupId: string,
    input: UpdateTrainingGroupInput,
  ): Promise<TrainingGroup | null> {
    const normalizedOrganizationId = requiredIdentifier(
      organizationId,
      'Organization id',
    );
    const normalizedGroupId = requiredIdentifier(groupId, 'Training group id');
    const group = updateTrainingGroup(input, {
      id: normalizedGroupId,
      organizationId: normalizedOrganizationId,
    });
    const rows = await this.#client.unsafe(
      `UPDATE appbasis_training_group
       SET name = $3,
           short_name = $4,
           description = $5,
           attendance_mode = $6,
           sort_order = $7,
           updated_at = now()
       WHERE id = $1
         AND organization_id = $2
         AND is_active = true
       RETURNING id, organization_id, name, short_name, description,
                 attendance_mode, is_active, sort_order`,
      [
        group.id,
        group.organizationId,
        group.name,
        group.shortName,
        group.description,
        group.attendanceMode,
        group.sortOrder,
      ],
    );
    return optionalSingleRow(rows, (row) =>
      trainingGroupFromRow(row, normalizedOrganizationId),
    );
  }

  async updateAthlete(
    organizationId: string,
    athleteId: string,
    input: UpdateAthleteInput,
  ): Promise<Athlete | null> {
    const normalizedOrganizationId = requiredIdentifier(
      organizationId,
      'Organization id',
    );
    const normalizedAthleteId = requiredIdentifier(athleteId, 'Athlete id');
    const athlete = updateAthlete(input, {
      id: normalizedAthleteId,
      organizationId: normalizedOrganizationId,
    });
    const rows = await this.#client.unsafe(
      `UPDATE appbasis_athlete
       SET first_name = $3,
           last_name = $4,
           birth_year = $5,
           notes = $6,
           updated_at = now()
       WHERE id = $1
         AND organization_id = $2
         AND is_active = true
       RETURNING id, organization_id, first_name, last_name, birth_year, notes, is_active`,
      [
        athlete.id,
        athlete.organizationId,
        athlete.firstName,
        athlete.lastName,
        athlete.birthYear,
        athlete.notes,
      ],
    );
    return optionalSingleRow(rows, (row) =>
      athleteFromRow(row, normalizedOrganizationId),
    );
  }

  async updateAthleteIfUnchanged(
    organizationId: string,
    athleteId: string,
    expected: Pick<
      Athlete,
      'firstName' | 'lastName' | 'birthYear' | 'notes'
    >,
    input: UpdateAthleteInput,
  ): Promise<Athlete | null> {
    const normalizedOrganizationId = requiredIdentifier(
      organizationId,
      'Organization id',
    );
    const normalizedAthleteId = requiredIdentifier(athleteId, 'Athlete id');
    const expectedAthlete = updateAthlete(
      {
        firstName: expected.firstName,
        lastName: expected.lastName,
        birthYear: expected.birthYear,
        notes: expected.notes,
      },
      {
        id: normalizedAthleteId,
        organizationId: normalizedOrganizationId,
      },
    );
    const athlete = updateAthlete(input, {
      id: normalizedAthleteId,
      organizationId: normalizedOrganizationId,
    });
    const rows = await this.#client.unsafe(
      `UPDATE appbasis_athlete
       SET first_name = $3,
           last_name = $4,
           birth_year = $5,
           notes = $6,
           updated_at = now()
       WHERE id = $1
         AND organization_id = $2
         AND is_active = true
         AND first_name = $7
         AND last_name = $8
         AND birth_year IS NOT DISTINCT FROM $9
         AND notes IS NOT DISTINCT FROM $10
       RETURNING id, organization_id, first_name, last_name, birth_year, notes, is_active`,
      [
        athlete.id,
        athlete.organizationId,
        athlete.firstName,
        athlete.lastName,
        athlete.birthYear,
        athlete.notes,
        expectedAthlete.firstName,
        expectedAthlete.lastName,
        expectedAthlete.birthYear,
        expectedAthlete.notes,
      ],
    );
    return optionalSingleRow(rows, (row) =>
      athleteFromRow(row, normalizedOrganizationId),
    );
  }

  async updateTrainer(
    organizationId: string,
    trainerId: string,
    input: UpdateTrainerInput,
  ): Promise<Trainer | null> {
    const normalizedOrganizationId = requiredIdentifier(
      organizationId,
      'Organization id',
    );
    const normalizedTrainerId = requiredIdentifier(trainerId, 'Trainer id');
    const trainer = updateTrainer(input, {
      id: normalizedTrainerId,
      organizationId: normalizedOrganizationId,
    });
    const rows = await this.#client.unsafe(
      `UPDATE appbasis_trainer
       SET first_name = $3,
           last_name = $4,
           phone = $5,
           email = $6,
           notes = $7,
           updated_at = now()
       WHERE id = $1
         AND organization_id = $2
         AND is_active = true
       RETURNING id, organization_id, first_name, last_name, phone, email, notes, is_active`,
      [
        trainer.id,
        trainer.organizationId,
        trainer.firstName,
        trainer.lastName,
        trainer.phone,
        trainer.email,
        trainer.notes,
      ],
    );
    return optionalSingleRow(rows, (row) =>
      trainerFromRow(row, normalizedOrganizationId),
    );
  }

  async createAthleteGroupMembership(
    organizationId: string,
    input: Omit<CreateAthleteGroupMembershipInput, 'organizationId'>,
  ): Promise<AthleteGroupMembership> {
    const normalizedOrganizationId = requiredIdentifier(
      organizationId,
      'Organization id',
    );
    const membership = createAthleteGroupMembership({
      ...input,
      organizationId: normalizedOrganizationId,
    });
    const rows = await this.#client.unsafe(
      `INSERT INTO appbasis_athlete_group_membership (
         organization_id, athlete_id, group_id, started_on, ended_on
       )
       SELECT $1, a.id, g.id, $4::date, $5::date
       FROM appbasis_athlete a
       INNER JOIN appbasis_training_group g
         ON g.id = $3 AND g.organization_id = $1 AND g.is_active = true
       WHERE a.id = $2
         AND a.organization_id = $1
         AND a.is_active = true
       RETURNING organization_id, athlete_id, group_id,
                 started_on::text AS started_on,
                 ended_on::text AS ended_on`,
      [
        normalizedOrganizationId,
        membership.athleteId,
        membership.groupId,
        membership.startedOn,
        membership.endedOn,
      ],
    );
    return singleRow(rows, (row) =>
      athleteGroupMembershipFromRow(row, normalizedOrganizationId),
    );
  }

  async createTrainerGroupMembership(
    organizationId: string,
    input: Omit<CreateTrainerGroupMembershipInput, 'organizationId'>,
  ): Promise<TrainerGroupMembership> {
    const normalizedOrganizationId = requiredIdentifier(
      organizationId,
      'Organization id',
    );
    const membership = createTrainerGroupMembership({
      ...input,
      organizationId: normalizedOrganizationId,
    });
    const parameters = [
      normalizedOrganizationId,
      membership.trainerId,
      membership.groupId,
    ];
    const inserted = await this.#client.unsafe(
      `INSERT INTO appbasis_trainer_group_membership (
         organization_id, trainer_id, group_id
       )
       SELECT $1, t.id, g.id
       FROM appbasis_trainer t
       INNER JOIN appbasis_training_group g
         ON g.id = $3 AND g.organization_id = $1 AND g.is_active = true
       WHERE t.id = $2
         AND t.organization_id = $1
         AND t.is_active = true
       ON CONFLICT (organization_id, trainer_id, group_id) DO NOTHING
       RETURNING organization_id, trainer_id, group_id`,
      parameters,
    );
    if (inserted.length === 1) {
      return trainerGroupMembershipFromRow(
        inserted[0] as Record<string, unknown>,
        normalizedOrganizationId,
      );
    }
    if (inserted.length !== 0) invalidRow();

    // A conflicting insert may have committed only after the first statement's
    // snapshot was taken. Re-read in a new statement so concurrent identical
    // submissions resolve to the already-existing active same-org membership.
    const existing = await this.#client.unsafe(
      `SELECT membership.organization_id,
              membership.trainer_id,
              membership.group_id
       FROM appbasis_trainer_group_membership AS membership
       INNER JOIN appbasis_trainer AS trainer
         ON trainer.id = membership.trainer_id
        AND trainer.organization_id = membership.organization_id
        AND trainer.is_active = true
       INNER JOIN appbasis_training_group AS training_group
         ON training_group.id = membership.group_id
        AND training_group.organization_id = membership.organization_id
        AND training_group.is_active = true
       WHERE membership.organization_id = $1
         AND membership.trainer_id = $2
         AND membership.group_id = $3`,
      parameters,
    );
    return singleRow(existing, (row) =>
      trainerGroupMembershipFromRow(row, normalizedOrganizationId),
    );
  }

  async deactivateAthlete(
    organizationId: string,
    athleteId: string,
  ): Promise<boolean> {
    const normalizedOrganizationId = requiredIdentifier(
      organizationId,
      'Organization id',
    );
    const normalizedAthleteId = requiredIdentifier(athleteId, 'Athlete id');
    const rows = await this.#client.unsafe(
      `WITH deactivated AS (
         UPDATE appbasis_athlete
         SET is_active = false, updated_at = now()
         WHERE id = $1
           AND organization_id = $2
           AND is_active = true
         RETURNING id
       ),
       closed_memberships AS (
         UPDATE appbasis_athlete_group_membership
         SET ended_on = COALESCE(
               ended_on,
               GREATEST(CURRENT_DATE, started_on)
             ),
             updated_at = now()
         WHERE organization_id = $2
           AND athlete_id IN (SELECT id FROM deactivated)
           AND ended_on IS NULL
       )
       SELECT id FROM deactivated`,
      [normalizedAthleteId, normalizedOrganizationId],
    );
    return rows.length === 1;
  }

  async deactivateTrainer(
    organizationId: string,
    trainerId: string,
  ): Promise<boolean> {
    const normalizedOrganizationId = requiredIdentifier(
      organizationId,
      'Organization id',
    );
    const normalizedTrainerId = requiredIdentifier(trainerId, 'Trainer id');
    const rows = await this.#client.unsafe(
      `UPDATE appbasis_trainer
       SET is_active = false, updated_at = now()
       WHERE id = $1
         AND organization_id = $2
         AND is_active = true
       RETURNING id`,
      [normalizedTrainerId, normalizedOrganizationId],
    );
    return rows.length === 1;
  }

  async reactivateAthlete(
    organizationId: string,
    athleteId: string,
  ): Promise<boolean> {
    const normalizedOrganizationId = requiredIdentifier(
      organizationId,
      'Organization id',
    );
    const normalizedAthleteId = requiredIdentifier(athleteId, 'Athlete id');
    const rows = await this.#client.unsafe(
      `UPDATE appbasis_athlete
       SET is_active = true, updated_at = now()
       WHERE id = $1
         AND organization_id = $2
         AND is_active = false
       RETURNING id`,
      [normalizedAthleteId, normalizedOrganizationId],
    );
    // Closed athlete memberships are intentionally not reopened.
    return rows.length === 1;
  }

  async reactivateTrainer(
    organizationId: string,
    trainerId: string,
  ): Promise<boolean> {
    const normalizedOrganizationId = requiredIdentifier(
      organizationId,
      'Organization id',
    );
    const normalizedTrainerId = requiredIdentifier(trainerId, 'Trainer id');
    const rows = await this.#client.unsafe(
      `WITH activated AS (
         UPDATE appbasis_trainer
         SET is_active = true, updated_at = now()
         WHERE id = $1
           AND organization_id = $2
           AND is_active = false
         RETURNING id
       ),
       removed_legacy_assignments AS (
         DELETE FROM appbasis_trainer_group_membership
         WHERE organization_id = $2
           AND trainer_id IN (SELECT id FROM activated)
         RETURNING trainer_id
       )
       SELECT id FROM activated`,
      [normalizedTrainerId, normalizedOrganizationId],
    );
    // Trainer memberships have no ended_on field: require explicit reassignment.
    return rows.length === 1;
  }

  async purgeDeactivatedPersonalData(
    now: Date = new Date(),
  ): Promise<AthleteMasterdataRetentionResult> {
    const retentionNow = requiredDate(now);
    const rows = await this.#client.unsafe(
      `WITH due_athletes AS MATERIALIZED (
         SELECT organization_id, id
         FROM appbasis_athlete
         WHERE is_active = false
           AND updated_at + interval '12 months' <= $1::timestamptz
         FOR UPDATE
       ),
       athlete_markers AS (
         INSERT INTO appbasis_athletes_deletion (
           entity_type, entity_id, organization_id, completed_at, purge_after
         )
         SELECT 'athlete', id, organization_id,
                $1::timestamptz,
                $1::timestamptz + interval '35 days'
         FROM due_athletes
         RETURNING entity_id, organization_id
       ),
       deleted_athlete_memberships AS (
         DELETE FROM appbasis_athlete_group_membership m
         USING athlete_markers marker
         WHERE m.organization_id = marker.organization_id
           AND m.athlete_id = marker.entity_id
         RETURNING 1
       ),
       deleted_athletes AS (
         DELETE FROM appbasis_athlete a
         USING athlete_markers marker
         WHERE a.organization_id = marker.organization_id
           AND a.id = marker.entity_id
         RETURNING a.id
       ),
       due_trainers AS MATERIALIZED (
         SELECT organization_id, id
         FROM appbasis_trainer
         WHERE is_active = false
           AND updated_at + interval '12 months' <= $1::timestamptz
         FOR UPDATE
       ),
       trainer_markers AS (
         INSERT INTO appbasis_athletes_deletion (
           entity_type, entity_id, organization_id, completed_at, purge_after
         )
         SELECT 'trainer', id, organization_id,
                $1::timestamptz,
                $1::timestamptz + interval '35 days'
         FROM due_trainers
         RETURNING entity_id, organization_id
       ),
       deleted_trainer_memberships AS (
         DELETE FROM appbasis_trainer_group_membership m
         USING trainer_markers marker
         WHERE m.organization_id = marker.organization_id
           AND m.trainer_id = marker.entity_id
         RETURNING 1
       ),
       deleted_trainers AS (
         DELETE FROM appbasis_trainer t
         USING trainer_markers marker
         WHERE t.organization_id = marker.organization_id
           AND t.id = marker.entity_id
         RETURNING t.id
       )
       SELECT
         (SELECT count(*)::int FROM deleted_athletes) AS deleted_athletes,
         (SELECT count(*)::int FROM deleted_trainers) AS deleted_trainers,
         (SELECT count(*)::int FROM deleted_athlete_memberships)
           AS deleted_athlete_group_memberships,
         (SELECT count(*)::int FROM deleted_trainer_memberships)
           AS deleted_trainer_group_memberships`,
      [retentionNow.toISOString()],
    );
    return retentionResult(singleRawRow(rows));
  }

  /**
   * Privileged, strictly scoped read for a POST-retention athlete deletion
   * follow-up. Deactivation alone can never authorize child-data erasure.
   * An expired/missing marker is NOT proof of a completed deletion.
   *
   * This is a current-state preflight, not a cross-module transaction lock.
   */
  async findCurrentAthleteDeletionMarker(
    organizationId: string,
    athleteId: string,
    now: Date,
  ): Promise<AthleteMasterdataDeletionMarker | null> {
    const organization = requiredIdentifier(organizationId, 'Organization id');
    const subject = requiredIdentifier(athleteId, 'Athlete id');
    const current = requiredDate(now);
    const rows = await this.#client.unsafe(
      `SELECT marker.entity_type,
              marker.entity_id,
              marker.organization_id,
              marker.completed_at,
              marker.purge_after,
              marker.completed_at <= $3::timestamptz AS completed_not_future,
              marker.purge_after = marker.completed_at + interval '35 days'
                AS retention_window_valid,
              EXISTS (
                SELECT 1 FROM appbasis_athlete AS live WHERE live.id = $2
              ) AS still_live
       FROM appbasis_athletes_deletion AS marker
       WHERE marker.entity_type = 'athlete'
         AND marker.entity_id = $2
         AND marker.organization_id = $1
         AND marker.purge_after >= $3::timestamptz`,
      [organization, subject, current.toISOString()],
    );
    if (rows.length === 0) return null;
    if (rows.length !== 1 || rows[0]?.still_live !== false) {
      throw new Error('Athlete deletion marker conflicts with live data.');
    }
    const marker = deletionMarkerFromRow(rows[0]!, current);
    if (
      marker.entityType !== 'athlete' ||
      marker.entityId !== subject ||
      marker.organizationId !== organization
    ) {
      invalidRow();
    }
    return marker;
  }

  async listCurrentDeletionMarkers(
    now: Date = new Date(),
  ): Promise<readonly AthleteMasterdataDeletionMarker[]> {
    const current = requiredDate(now);
    const rows = await this.#client.unsafe(
      `SELECT entity_type,
              entity_id,
              organization_id,
              completed_at,
              purge_after,
              completed_at <= $1::timestamptz AS completed_not_future,
              purge_after = completed_at + interval '35 days' AS retention_window_valid
       FROM appbasis_athletes_deletion
       WHERE purge_after >= $1::timestamptz
       ORDER BY completed_at ASC, entity_type ASC, entity_id ASC`,
      [current.toISOString()],
    );
    return Object.freeze(
      rows.map((row) => deletionMarkerFromRow(row, current)),
    );
  }

  async reconcileDeletionMarker(
    marker: AthleteMasterdataDeletionMarker,
  ): Promise<AthleteMasterdataDeletionReplayResult> {
    const normalized = requiredDeletionMarker(marker);
    const rows = await this.#client.unsafe(
      `WITH existing_marker AS MATERIALIZED (
         SELECT entity_type, entity_id, organization_id, completed_at, purge_after
         FROM appbasis_athletes_deletion
         WHERE entity_type = $1 AND entity_id = $2
       ),
       live_entity AS MATERIALIZED (
         SELECT organization_id
         FROM appbasis_athlete
         WHERE $1 = 'athlete' AND id = $2
         UNION ALL
         SELECT organization_id
         FROM appbasis_trainer
         WHERE $1 = 'trainer' AND id = $2
       ),
       state AS MATERIALIZED (
         SELECT
           (SELECT count(*)::int FROM existing_marker) AS existing_marker_count,
           (SELECT count(*)::int FROM live_entity) AS live_entity_count,
           COALESCE(
             (SELECT organization_id = $3 FROM existing_marker LIMIT 1),
             true
           ) AS existing_marker_org_matches,
           COALESCE(
             (SELECT organization_id = $3 FROM live_entity LIMIT 1),
             true
           ) AS live_entity_org_matches,
           COALESCE(
             (
               SELECT completed_at = $4::timestamptz
                 AND purge_after = $5::timestamptz
               FROM existing_marker
               LIMIT 1
             ),
             true
           ) AS existing_marker_time_matches
       ),
       inserted_marker AS (
         INSERT INTO appbasis_athletes_deletion (
           entity_type, entity_id, organization_id, completed_at, purge_after
         )
         SELECT $1, $2, $3, $4::timestamptz, $5::timestamptz
         FROM state
         WHERE existing_marker_count = 0
           AND live_entity_count <= 1
           AND live_entity_org_matches
         RETURNING entity_type, entity_id, organization_id
       ),
       replay_marker AS MATERIALIZED (
         SELECT entity_type, entity_id, organization_id
         FROM inserted_marker
         UNION ALL
         SELECT existing.entity_type, existing.entity_id, existing.organization_id
         FROM existing_marker existing
         CROSS JOIN state
         WHERE state.existing_marker_count = 1
           AND state.live_entity_count = 0
           AND state.existing_marker_org_matches
           AND state.existing_marker_time_matches
       ),
       deleted_athlete_memberships AS (
         DELETE FROM appbasis_athlete_group_membership m
         USING replay_marker marker
         WHERE marker.entity_type = 'athlete'
           AND m.organization_id = marker.organization_id
           AND m.athlete_id = marker.entity_id
         RETURNING 1
       ),
       deleted_trainer_memberships AS (
         DELETE FROM appbasis_trainer_group_membership m
         USING replay_marker marker
         WHERE marker.entity_type = 'trainer'
           AND m.organization_id = marker.organization_id
           AND m.trainer_id = marker.entity_id
         RETURNING 1
       ),
       deleted_athlete AS (
         DELETE FROM appbasis_athlete a
         USING replay_marker marker
         WHERE marker.entity_type = 'athlete'
           AND a.organization_id = marker.organization_id
           AND a.id = marker.entity_id
         RETURNING a.id
       ),
       deleted_trainer AS (
         DELETE FROM appbasis_trainer t
         USING replay_marker marker
         WHERE marker.entity_type = 'trainer'
           AND t.organization_id = marker.organization_id
           AND t.id = marker.entity_id
         RETURNING t.id
       )
       SELECT state.*,
              (SELECT count(*)::int FROM inserted_marker) AS inserted_marker_count,
              (SELECT count(*)::int FROM replay_marker) AS replay_marker_count,
              (
                (SELECT count(*)::int FROM deleted_athlete)
                + (SELECT count(*)::int FROM deleted_trainer)
              ) AS deleted_entity_count,
              (
                (SELECT count(*)::int FROM deleted_athlete_memberships)
                + (SELECT count(*)::int FROM deleted_trainer_memberships)
              ) AS deleted_group_membership_count
       FROM state`,
      [
        normalized.entityType,
        normalized.entityId,
        normalized.organizationId,
        normalized.completedAt.toISOString(),
        normalized.purgeAfter.toISOString(),
      ],
    );
    const row = singleRawRow(rows);
    const existingMarkerCount = rowNonNegativeInteger(
      row,
      'existing_marker_count',
    );
    const liveEntityCount = rowNonNegativeInteger(row, 'live_entity_count');
    const insertedMarkerCount = rowNonNegativeInteger(
      row,
      'inserted_marker_count',
    );
    const replayMarkerCount = rowNonNegativeInteger(row, 'replay_marker_count');
    const deletedEntityCount = rowNonNegativeInteger(
      row,
      'deleted_entity_count',
    );
    if (
      existingMarkerCount > 1 ||
      liveEntityCount > 1 ||
      insertedMarkerCount > 1 ||
      replayMarkerCount !== 1 ||
      row['existing_marker_org_matches'] !== true ||
      row['live_entity_org_matches'] !== true ||
      row['existing_marker_time_matches'] !== true ||
      (existingMarkerCount === 1 && liveEntityCount !== 0) ||
      (existingMarkerCount === 0 && insertedMarkerCount !== 1) ||
      deletedEntityCount !== liveEntityCount
    ) {
      invalidRow();
    }
    return Object.freeze({
      markerInserted: insertedMarkerCount === 1,
      deletedEntity: deletedEntityCount === 1,
      deletedGroupMemberships: rowNonNegativeInteger(
        row,
        'deleted_group_membership_count',
      ),
    });
  }

  async purgeExpiredDeletionMarkers(now: Date = new Date()): Promise<number> {
    const current = requiredDate(now);
    const rows = await this.#client.unsafe(
      `DELETE FROM appbasis_athletes_deletion
       WHERE purge_after < $1::timestamptz
       RETURNING entity_id`,
      [current.toISOString()],
    );
    return rows.length;
  }

  /** Shared catalog audience vocabulary without reading any athlete,
   * trainer, contact or membership records. */
  async readActiveTrainingGroups(organizationId: string): Promise<readonly TrainingGroup[]> {
    const org=requiredIdentifier(organizationId,"Organization id");
    const rows=await this.#client.unsafe(`SELECT id, organization_id, name, short_name, description,
      attendance_mode, is_active, sort_order FROM appbasis_training_group
      WHERE organization_id=$1 AND is_active ORDER BY sort_order,name,id`,[org]);
    return Object.freeze(rows.map(row=>trainingGroupFromRow(row,org)));
  }

  /** Explicit tenant-bound subset for authorized app-level subject adapters.
   * The caller resolves the IDs in its own authorization transaction. No
   * trainers, contacts or private notes are read on the minimal roster path. */
  async readAthleteSubset(organizationId:string,athleteIds:readonly string[],groupIds:readonly string[],includePersonalFields=false):Promise<AthleteMasterdataSnapshot>{
    const org=requiredIdentifier(organizationId,"Organization id");
    const ids=JSON.stringify(athleteIds.map(id=>requiredIdentifier(id,"Athlete id")));
    const groups=JSON.stringify(groupIds.map(id=>requiredIdentifier(id,"Group id")));
    const rows=await this.#client.unsafe(`SELECT
      COALESCE((SELECT jsonb_agg(to_jsonb(g) ORDER BY g.sort_order,g.name,g.id) FROM
        (SELECT id,organization_id,name,short_name,description,attendance_mode,is_active,sort_order
         FROM appbasis_training_group WHERE organization_id=$1 AND is_active AND id IN (SELECT jsonb_array_elements_text($3::jsonb))) g),'[]'::jsonb) AS training_groups,
      COALESCE((SELECT jsonb_agg(to_jsonb(a) ORDER BY a.last_name,a.first_name,a.id) FROM
        (SELECT id,organization_id,first_name,last_name,birth_year,CASE WHEN $4::boolean THEN notes ELSE NULL END AS notes,is_active
         FROM appbasis_athlete WHERE organization_id=$1 AND is_active AND id IN (SELECT jsonb_array_elements_text($2::jsonb))) a),'[]'::jsonb) AS athletes,
      COALESCE((SELECT jsonb_agg(to_jsonb(m) ORDER BY m.athlete_id,m.group_id,m.started_on) FROM
        (SELECT organization_id,athlete_id,group_id,started_on::text AS started_on,ended_on::text AS ended_on
         FROM appbasis_athlete_group_membership WHERE organization_id=$1 AND athlete_id IN (SELECT jsonb_array_elements_text($2::jsonb))
         AND group_id IN (SELECT jsonb_array_elements_text($3::jsonb))) m),'[]'::jsonb) AS athlete_group_memberships,
      COALESCE((SELECT jsonb_agg(to_jsonb(c) ORDER BY c.athlete_id,c.priority,c.id) FROM
        (SELECT id,organization_id,athlete_id,contact_name,relationship,phone,is_emergency,priority,notes
         FROM appbasis_athlete_contact WHERE $4::boolean AND organization_id=$1 AND athlete_id IN (SELECT jsonb_array_elements_text($2::jsonb))) c),'[]'::jsonb) AS athlete_contacts`,
      [org,ids,groups,includePersonalFields]);
    if(rows.length!==1||!rows[0])invalidRow();
    const row=rows[0]!;
    return Object.freeze({
      trainingGroups:Object.freeze(requiredSnapshotRows(row.training_groups).map(r=>trainingGroupFromRow(r,org))),
      athletes:Object.freeze(requiredSnapshotRows(row.athletes).map(r=>athleteFromRow(r,org))),
      athleteGroupMemberships:Object.freeze(requiredSnapshotRows(row.athlete_group_memberships).map(r=>athleteGroupMembershipFromRow(r,org))),
      athleteContacts:Object.freeze(requiredSnapshotRows(row.athlete_contacts).map(r=>athleteContactFromRow(r,org))),
      trainers:[],trainerGroupMemberships:[],
    });
  }

  async readOrganizationSnapshot(
    organizationId: string,
  ): Promise<AthleteMasterdataSnapshot> {
    const normalizedOrganizationId = requiredIdentifier(
      organizationId,
      'Organization id',
    );

    // B14.1: one statement (and one PostgreSQL MVCC snapshot) for all six
    // tenant-bound collections. Avoid six serial Hyperdrive round trips
    // without widening the tenant scope or opening parallel connections.
    const snapshotRows = await this.#client.unsafe(
      `SELECT
         COALESCE((
           SELECT jsonb_agg(to_jsonb(g) ORDER BY g.sort_order, g.name, g.id)
           FROM (SELECT id, organization_id, name, short_name, description,
                        attendance_mode, is_active, sort_order
                 FROM appbasis_training_group WHERE organization_id = $1) AS g
         ), '[]'::jsonb) AS training_groups,
         COALESCE((
           SELECT jsonb_agg(to_jsonb(a) ORDER BY a.last_name, a.first_name, a.id)
           FROM (SELECT id, organization_id, first_name, last_name, birth_year, notes, is_active
                 FROM appbasis_athlete WHERE organization_id = $1) AS a
         ), '[]'::jsonb) AS athletes,
         COALESCE((
           SELECT jsonb_agg(to_jsonb(t) ORDER BY t.last_name, t.first_name, t.id)
           FROM (SELECT id, organization_id, first_name, last_name, phone, email, notes, is_active
                 FROM appbasis_trainer WHERE organization_id = $1) AS t
         ), '[]'::jsonb) AS trainers,
         COALESCE((
           SELECT jsonb_agg(to_jsonb(am) ORDER BY am.athlete_id, am.started_on, am.group_id)
           FROM (SELECT organization_id, athlete_id, group_id,
                        started_on::text AS started_on, ended_on::text AS ended_on
                 FROM appbasis_athlete_group_membership WHERE organization_id = $1) AS am
         ), '[]'::jsonb) AS athlete_group_memberships,
         COALESCE((
           SELECT jsonb_agg(to_jsonb(tm) ORDER BY tm.trainer_id, tm.group_id)
           FROM (SELECT organization_id, trainer_id, group_id
                 FROM appbasis_trainer_group_membership WHERE organization_id = $1) AS tm
         ), '[]'::jsonb) AS trainer_group_memberships,
         COALESCE((
           SELECT jsonb_agg(to_jsonb(ac) ORDER BY ac.athlete_id, ac.priority, ac.contact_name, ac.id)
           FROM (SELECT id, organization_id, athlete_id, contact_name,
                        relationship, phone, is_emergency, priority, notes
                 FROM appbasis_athlete_contact WHERE organization_id = $1) AS ac
         ), '[]'::jsonb) AS athlete_contacts`,
      [normalizedOrganizationId],
    );
    if (snapshotRows.length !== 1) invalidRow();
    const snapshot = snapshotRows[0]!;
    // Keep every original strict row parser, including the independent
    // organization assertion. A malformed JSONB aggregate fails closed.
    const trainingGroups = requiredSnapshotRows(snapshot['training_groups'])
      .map((row) => trainingGroupFromRow(row, normalizedOrganizationId));
    const athletes = requiredSnapshotRows(snapshot['athletes'])
      .map((row) => athleteFromRow(row, normalizedOrganizationId));
    const trainers = requiredSnapshotRows(snapshot['trainers'])
      .map((row) => trainerFromRow(row, normalizedOrganizationId));
    const athleteGroupMemberships = requiredSnapshotRows(snapshot['athlete_group_memberships'])
      .map((row) => athleteGroupMembershipFromRow(row, normalizedOrganizationId));
    const trainerGroupMemberships = requiredSnapshotRows(snapshot['trainer_group_memberships'])
      .map((row) => trainerGroupMembershipFromRow(row, normalizedOrganizationId));
    const athleteContacts = requiredSnapshotRows(snapshot['athlete_contacts'])
      .map((row) => athleteContactFromRow(row, normalizedOrganizationId));

    return Object.freeze({
      trainingGroups: Object.freeze(trainingGroups),
      athletes: Object.freeze(athletes),
      athleteContacts: Object.freeze(athleteContacts),
      trainers: Object.freeze(trainers),
      athleteGroupMemberships: Object.freeze(athleteGroupMemberships),
      trainerGroupMemberships: Object.freeze(trainerGroupMemberships),
    });
  }
}

/** PostgreSQL jsonb arrays must contain only row-shaped objects. */
function requiredSnapshotRows(value: unknown): readonly Record<string, unknown>[] {
  if (!Array.isArray(value) || !value.every((row) =>
    row !== null && typeof row === 'object' && !Array.isArray(row))) invalidRow();
  return value as readonly Record<string, unknown>[];
}

function deletionMarkerFromRow(
  row: Record<string, unknown>,
  now: Date,
): AthleteMasterdataDeletionMarker {
  if (
    row['completed_not_future'] !== true ||
    row['retention_window_valid'] !== true
  ) {
    invalidRow();
  }
  const marker = requiredDeletionMarker({
    entityType: requiredDeletionEntityType(row['entity_type']),
    entityId: rowString(row, 'entity_id'),
    organizationId: rowString(row, 'organization_id'),
    completedAt: requiredStoredDate(row['completed_at']),
    purgeAfter: requiredStoredDate(row['purge_after']),
  });
  if (marker.purgeAfter.getTime() < now.getTime()) invalidRow();
  return marker;
}

function requiredDeletionMarker(
  marker: AthleteMasterdataDeletionMarker,
): AthleteMasterdataDeletionMarker {
  const entityType = requiredDeletionEntityType(marker.entityType);
  const entityId = requiredIdentifier(marker.entityId, 'Deletion entity id');
  const organizationId = requiredIdentifier(
    marker.organizationId,
    'Deletion organization id',
  );
  const completedAt = requiredDate(marker.completedAt);
  const purgeAfter = requiredDate(marker.purgeAfter);
  const expectedPurgeAfter = new Date(
    completedAt.getTime() + 35 * 24 * 60 * 60 * 1000,
  );
  if (purgeAfter.getTime() !== expectedPurgeAfter.getTime()) invalidRow();
  return Object.freeze({
    entityType,
    entityId,
    organizationId,
    completedAt,
    purgeAfter,
  });
}

function requiredDeletionEntityType(
  value: unknown,
): AthleteMasterdataDeletionEntityType {
  if (value !== 'athlete' && value !== 'trainer') invalidRow();
  return value;
}

function requiredGeneratedId(value: string): string {
  return requiredIdentifier(value, 'Generated entity id');
}

function requiredDate(value: Date): Date {
  if (!(value instanceof Date) || !Number.isFinite(value.getTime())) {
    throw new Error('Retention clock is invalid.');
  }
  return new Date(value.getTime());
}

function requiredStoredDate(value: unknown): Date {
  const date =
    value instanceof Date
      ? new Date(value.getTime())
      : typeof value === 'string'
        ? new Date(value)
        : null;
  if (date === null || !Number.isFinite(date.getTime())) {
    invalidRow();
  }
  return date;
}

function singleRawRow(
  rows: readonly Record<string, unknown>[],
): Record<string, unknown> {
  if (rows.length !== 1 || rows[0] === undefined) {
    throw new Error('Athletes masterdata persistence returned an invalid row count.');
  }
  return rows[0];
}

function singleRow<T>(
  rows: readonly Record<string, unknown>[],
  map: (row: Record<string, unknown>) => T,
): T {
  return map(singleRawRow(rows));
}

function optionalSingleRow<T>(
  rows: readonly Record<string, unknown>[],
  map: (row: Record<string, unknown>) => T,
): T | null {
  if (rows.length === 0) return null;
  if (rows.length !== 1 || rows[0] === undefined) {
    throw new Error('Athletes masterdata persistence returned an invalid row count.');
  }
  return map(rows[0]);
}

function retentionResult(
  row: Record<string, unknown>,
): AthleteMasterdataRetentionResult {
  return Object.freeze({
    deletedAthletes: rowNonNegativeInteger(row, 'deleted_athletes'),
    deletedTrainers: rowNonNegativeInteger(row, 'deleted_trainers'),
    deletedAthleteGroupMemberships: rowNonNegativeInteger(
      row,
      'deleted_athlete_group_memberships',
    ),
    deletedTrainerGroupMemberships: rowNonNegativeInteger(
      row,
      'deleted_trainer_group_memberships',
    ),
  });
}

function trainingGroupFromRow(
  row: Record<string, unknown>,
  expectedOrganizationId: string,
): TrainingGroup {
  const organizationId = rowOrganization(row, expectedOrganizationId);
  return {
    id: rowString(row, 'id'),
    organizationId,
    name: rowString(row, 'name'),
    shortName: rowNullableString(row, 'short_name'),
    description: rowNullableString(row, 'description'),
    attendanceMode: rowTrainingGroupAttendanceMode(row['attendance_mode']),
    isActive: rowBoolean(row, 'is_active'),
    sortOrder: rowInteger(row, 'sort_order'),
  };
}

function athleteFromRow(
  row: Record<string, unknown>,
  expectedOrganizationId: string,
): Athlete {
  const organizationId = rowOrganization(row, expectedOrganizationId);
  return {
    id: rowString(row, 'id'),
    organizationId,
    firstName: rowString(row, 'first_name'),
    lastName: rowString(row, 'last_name'),
    birthYear: rowNullableInteger(row, 'birth_year'),
    notes: rowNullableString(row, 'notes'),
    isActive: rowBoolean(row, 'is_active'),
  };
}

function athleteContactFromRow(
  row: Record<string, unknown>,
  expectedOrganizationId: string,
  expectedAthleteId?: string,
): AthleteContact {
  const organizationId = rowOrganization(row, expectedOrganizationId);
  const athleteId = rowString(row, 'athlete_id');
  if (expectedAthleteId !== undefined && athleteId !== expectedAthleteId) {
    invalidRow();
  }
  return {
    id: rowString(row, 'id'),
    organizationId,
    athleteId,
    contactName: rowString(row, 'contact_name'),
    relationship: rowNullableString(row, 'relationship'),
    phone: rowString(row, 'phone'),
    isEmergency: rowBoolean(row, 'is_emergency'),
    priority: rowInteger(row, 'priority'),
    notes: rowNullableString(row, 'notes'),
  };
}

function trainerFromRow(
  row: Record<string, unknown>,
  expectedOrganizationId: string,
): Trainer {
  const organizationId = rowOrganization(row, expectedOrganizationId);
  return {
    id: rowString(row, 'id'),
    organizationId,
    firstName: rowString(row, 'first_name'),
    lastName: rowString(row, 'last_name'),
    phone: rowNullableString(row, 'phone'),
    email: rowNullableString(row, 'email'),
    notes: rowNullableString(row, 'notes'),
    isActive: rowBoolean(row, 'is_active'),
  };
}

function athleteGroupMembershipFromRow(
  row: Record<string, unknown>,
  expectedOrganizationId: string,
): AthleteGroupMembership {
  return {
    organizationId: rowOrganization(row, expectedOrganizationId),
    athleteId: rowString(row, 'athlete_id'),
    groupId: rowString(row, 'group_id'),
    startedOn: rowString(row, 'started_on'),
    endedOn: rowNullableString(row, 'ended_on'),
  };
}

function trainerGroupMembershipFromRow(
  row: Record<string, unknown>,
  expectedOrganizationId: string,
): TrainerGroupMembership {
  return {
    organizationId: rowOrganization(row, expectedOrganizationId),
    trainerId: rowString(row, 'trainer_id'),
    groupId: rowString(row, 'group_id'),
  };
}

function requiredIdentifier(value: string, label: string): string {
  if (
    typeof value !== 'string' ||
    value.length === 0 ||
    value.length > 200 ||
    value.trim() !== value
  ) {
    throw new Error(`${label} is invalid.`);
  }
  return value;
}

function rowOrganization(
  row: Record<string, unknown>,
  expectedOrganizationId: string,
): string {
  const value = rowString(row, 'organization_id');
  if (value !== expectedOrganizationId) invalidRow();
  return value;
}

function rowString(row: Record<string, unknown>, key: string): string {
  const value = row[key];
  if (typeof value !== 'string') invalidRow();
  return value;
}

function rowNullableString(
  row: Record<string, unknown>,
  key: string,
): string | null {
  const value = row[key];
  if (value === null) return null;
  if (typeof value !== 'string') invalidRow();
  return value;
}

function rowTrainingGroupAttendanceMode(
  value: unknown,
): TrainingGroup['attendanceMode'] {
  if (value !== 'trainer_roll_call' && value !== 'self_registration') {
    invalidRow();
  }
  return value;
}

function rowBoolean(row: Record<string, unknown>, key: string): boolean {
  const value = row[key];
  if (typeof value !== 'boolean') invalidRow();
  return value;
}

function rowNonNegativeInteger(
  row: Record<string, unknown>,
  key: string,
): number {
  const value = rowInteger(row, key);
  if (value < 0) invalidRow();
  return value;
}

function rowInteger(row: Record<string, unknown>, key: string): number {
  const value = row[key];
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) invalidRow();
  return value;
}

function rowNullableInteger(
  row: Record<string, unknown>,
  key: string,
): number | null {
  const value = row[key];
  if (value === null) return null;
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) invalidRow();
  return value;
}

function invalidRow(): never {
  throw new Error('Athletes masterdata row has an invalid shape.');
}
