import { describe, expect, it } from 'vitest';

import { PostgresAthleteMasterdataRepository } from '../src/postgres-masterdata-repository';

describe('PostgresAthleteMasterdataRepository', () => {

  it('reads catalog training groups alone, in one tenant-scoped statement', async () => {
    const calls: Array<{ sql: string; params: readonly unknown[] }> = [];
    const row = {
      id: 'group-1', organization_id: 'verein-1', name: 'U14',
      short_name: 'U14', description: null, attendance_mode: 'trainer_roll_call',
      is_active: true, sort_order: 10,
    };
    let rows = [row, { ...row, id: 'archived', is_active: false }];
    const repository = new PostgresAthleteMasterdataRepository({
      async unsafe(sql, params) {
        calls.push({ sql, params: params ?? [] });
        return rows;
      },
    });
    const groups = await repository.readTrainingGroups('verein-1');
    expect(groups.map(group => [group.id, group.isActive])).toEqual([
      ['group-1', true], ['archived', false],
    ]);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.params).toEqual(['verein-1']);
    expect(calls[0]?.sql).toContain('FROM appbasis_training_group');
    expect(calls[0]?.sql).toContain('WHERE organization_id = $1');
    expect(calls[0]?.sql).not.toMatch(/appbasis_(athlete|trainer)/);
    await expect(repository.readTrainingGroups(' verein-1 ')).rejects.toThrow(/Organization id is invalid/);
    expect(calls).toHaveLength(1);
    rows = [{ ...row, organization_id: 'verein-2' }];
    await expect(repository.readTrainingGroups('verein-1')).rejects.toThrow(/invalid shape/);
    rows = [];
    await expect(repository.readTrainingGroups('verein-1')).resolves.toEqual([]);
  });

  it('uses the exact organization boundary when reactivating athletes and trainers', async () => {
    const calls: Array<{ sql: string; params: readonly unknown[] }> = [];
    const repository = new PostgresAthleteMasterdataRepository({
      async unsafe(sql, params) {
        calls.push({ sql, params: params ?? [] });
        return [];
      },
    });
    await expect(repository.reactivateAthlete('verein-1', 'athlete-1')).resolves.toBe(false);
    await expect(repository.reactivateTrainer('verein-1', 'trainer-1')).resolves.toBe(false);
    expect(calls).toHaveLength(2);
    for (const call of calls) {
      expect(call.sql).toContain('WHERE id = $1');
      expect(call.sql).toContain('AND organization_id = $2');
      expect(call.sql).toContain('AND is_active = false');
    }
    expect(calls[0]?.params).toEqual(['athlete-1', 'verein-1']);
    expect(calls[0]?.sql).not.toContain('appbasis_athlete_group_membership');
    expect(calls[1]?.params).toEqual(['trainer-1', 'verein-1']);
    expect(calls[1]?.sql).toContain('WHERE organization_id = $2');
    expect(calls[1]?.sql).toContain('trainer_id IN (SELECT id FROM activated)');
    expect(calls[1]?.sql).not.toContain('INSERT INTO appbasis_trainer_group_membership');
  });

  it('rejects missing organization and entity identity before any reactivation SQL', async () => {
    let calls = 0;
    const repository = new PostgresAthleteMasterdataRepository({
      async unsafe() { calls += 1; return []; },
    });
    await expect(repository.reactivateAthlete('', 'athlete-1')).rejects.toThrow();
    await expect(repository.reactivateAthlete('verein-1', '')).rejects.toThrow();
    await expect(repository.reactivateTrainer('', 'trainer-1')).rejects.toThrow();
    await expect(repository.reactivateTrainer('verein-1', '')).rejects.toThrow();
    expect(calls).toBe(0);
  });

  it('persists the two training-group attendance modes without weakening the tenant update guard', async () => {
    const calls: Array<{ sql: string; params: readonly unknown[] }> = [];
    const repository = new PostgresAthleteMasterdataRepository({
      async unsafe(sql, params) {
        const values = params ?? [];
        calls.push({ sql, params: values });
        return [{
          id: values[0],
          organization_id: values[1],
          name: values[2],
          short_name: values[3],
          description: values[4],
          attendance_mode: values[5],
          is_active: true,
          sort_order: values[values.length - 1],
        }];
      },
    }, () => 'group-1');
    const created = await repository.createTrainingGroup('verein-1', { name: 'U12' });
    expect(created.attendanceMode).toBe('trainer_roll_call');
    const updated = await repository.updateTrainingGroup('verein-1', 'group-1', {
      name: 'U12',
      shortName: null,
      description: null,
      attendanceMode: 'self_registration',
      sortOrder: 20,
    });
    expect(updated?.attendanceMode).toBe('self_registration');
    expect(calls).toHaveLength(2);
    expect(calls[0]?.sql).toContain('attendance_mode,');
    expect(calls[0]?.params[1]).toBe('verein-1');
    expect(calls[0]?.params[5]).toBe('trainer_roll_call');
    expect(calls[1]?.sql).toContain('attendance_mode = $6');
    expect(calls[1]?.sql).toContain('AND organization_id = $2');
    expect(calls[1]?.sql).toContain('AND is_active = true');
    expect(calls[1]?.params[5]).toBe('self_registration');
  });

  it('reactivates only inactive athletes in the authorized tenant without reopening memberships', async () => {
    const queries: string[] = [];
    const parameters: unknown[][] = [];
    const repository = new PostgresAthleteMasterdataRepository({
      async unsafe(sql, params) {
        queries.push(sql);
        parameters.push(params ?? []);
        return [{ id: 'athlete-1' }];
      },
    });
    await expect(repository.reactivateAthlete('verein-1', 'athlete-1')).resolves.toBe(true);
    expect(queries).toHaveLength(1);
    expect(queries[0]).toContain('UPDATE appbasis_athlete');
    expect(queries[0]).toContain('AND is_active = false');
    expect(queries[0]).not.toContain('appbasis_athlete_group_membership');
    expect(parameters[0]).toEqual(['athlete-1', 'verein-1']);
  });

  it('reactivates trainers without implicitly restoring old group memberships', async () => {
    const queries: string[] = [];
    const repository = new PostgresAthleteMasterdataRepository({
      async unsafe(sql, params) {
        queries.push(sql);
        expect(params).toEqual(['trainer-1', 'verein-1']);
        return [{ id: 'trainer-1' }];
      },
    });
    await expect(repository.reactivateTrainer('verein-1', 'trainer-1')).resolves.toBe(true);
    expect(queries[0]).toContain('is_active = false');
    expect(queries[0]).toContain('DELETE FROM appbasis_trainer_group_membership');
    expect(queries[0]).toContain('trainer_id IN (SELECT id FROM activated)');
  });

  it('does not reactivate a missing or already active tenant record', async () => {
    const repository = new PostgresAthleteMasterdataRepository({
      async unsafe() { return []; },
    });
    await expect(repository.reactivateAthlete('verein-1', 'athlete-1')).resolves.toBe(false);
    await expect(repository.reactivateTrainer('verein-1', 'trainer-1')).resolves.toBe(false);
  });


  it('reads every Stammdaten collection through the same organization boundary', async () => {
    const calls: Array<{ query: string; parameters: readonly unknown[] | undefined }> = [];
    const rows = [
      [
        {
          id: 'group-1',
          organization_id: 'verein-1',
          name: 'U14',
          short_name: 'U14',
          description: null,
          attendance_mode: 'trainer_roll_call',
          is_active: true,
          sort_order: 10,
        },
      ],
      [
        {
          id: 'athlete-1',
          organization_id: 'verein-1',
          first_name: 'Anna',
          last_name: 'Muster',
          birth_year: 2012,
          notes: null,
          is_active: true,
        },
      ],
      [
        {
          id: 'trainer-1',
          organization_id: 'verein-1',
          first_name: 'Max',
          last_name: 'Trainer',
          phone: null,
          email: 'max@example.test',
          notes: null,
          is_active: true,
        },
      ],
      [
        {
          organization_id: 'verein-1',
          athlete_id: 'athlete-1',
          group_id: 'group-1',
          started_on: '2026-09-01',
          ended_on: null,
        },
      ],
      [
        {
          organization_id: 'verein-1',
          trainer_id: 'trainer-1',
          group_id: 'group-1',
        },
      ],
    ];
    const repository = new PostgresAthleteMasterdataRepository({
      async unsafe(query, parameters) {
        calls.push({ query, parameters });
        return [{
          training_groups: rows[0],
          athletes: rows[1],
          trainers: rows[2],
          athlete_group_memberships: rows[3],
          trainer_group_memberships: rows[4],
          athlete_contacts: [],
        }];
      },
    });

    const snapshot = await repository.readOrganizationSnapshot('verein-1');

    expect(snapshot.trainingGroups).toHaveLength(1);
    expect(snapshot.athletes[0]?.firstName).toBe('Anna');
    expect(snapshot.athleteContacts).toEqual([]);
    expect(snapshot.trainers[0]?.email).toBe('max@example.test');
    expect(snapshot.athleteGroupMemberships[0]?.startedOn).toBe('2026-09-01');
    expect(snapshot.trainerGroupMemberships).toHaveLength(1);
    // Six tenant guards are executed in ONE PostgreSQL statement/round trip,
    // with an identical MVCC snapshot and no additional database connections.
    expect(calls).toHaveLength(1);
    expect(calls[0]?.parameters).toEqual(['verein-1']);
    expect(calls[0]?.query.match(/WHERE organization_id = \$1/g)).toHaveLength(6);
    for (const table of [
      'appbasis_training_group', 'appbasis_athlete', 'appbasis_trainer',
      'appbasis_athlete_group_membership', 'appbasis_trainer_group_membership',
      'appbasis_athlete_contact',
    ]) expect(calls[0]?.query).toContain('FROM ' + table);
  });

  it('rejects an invalid organization before issuing SQL', async () => {
    let calls = 0;
    const repository = new PostgresAthleteMasterdataRepository({
      async unsafe() {
        calls += 1;
        return [];
      },
    });

    await expect(repository.readOrganizationSnapshot(' verein-1 ')).rejects.toThrow(
      /Organization id is invalid/,
    );
    expect(calls).toBe(0);
  });

  it('fails closed on malformed database rows', async () => {
    const repository = new PostgresAthleteMasterdataRepository({
      async unsafe() {
        return [{
          training_groups: [{
            id: 'group-1',
            organization_id: 'verein-1',
            name: 'U14',
            short_name: null,
            description: null,
            is_active: 'yes',
            sort_order: 10,
          }],
          athletes: [], trainers: [], athlete_group_memberships: [],
          trainer_group_memberships: [], athlete_contacts: [],
        }];
      },
    });

    await expect(repository.readOrganizationSnapshot('verein-1')).rejects.toThrow(
      /invalid shape/,
    );
  });


  it('accepts empty tenant snapshots without additional SQL requests', async () => {
    let calls = 0;
    const repository = new PostgresAthleteMasterdataRepository({
      async unsafe(_query, params) {
        calls += 1;
        expect(params).toEqual(['verein-1']);
        return [{
          training_groups: [], athletes: [], trainers: [],
          athlete_group_memberships: [], trainer_group_memberships: [],
          athlete_contacts: [],
        }];
      },
    });
    const snapshot = await repository.readOrganizationSnapshot('verein-1');
    expect(Object.values(snapshot).every((collection) => collection.length === 0)).toBe(true);
    expect(calls).toBe(1);
  });

  it('rejects missing or malformed JSONB collections rather than returning partial masterdata', async () => {
    for (const broken of [
      { training_groups: [], athletes: [], trainers: [], athlete_group_memberships: [], trainer_group_memberships: [] },
      { training_groups: '[]', athletes: [], trainers: [], athlete_group_memberships: [], trainer_group_memberships: [], athlete_contacts: [] },
      { training_groups: [null], athletes: [], trainers: [], athlete_group_memberships: [], trainer_group_memberships: [], athlete_contacts: [] },
    ]) {
      const repository = new PostgresAthleteMasterdataRepository({
        async unsafe() { return [broken]; },
      });
      await expect(repository.readOrganizationSnapshot('verein-1')).rejects.toThrow(/invalid shape/);
    }
  });

  it('creates athletes with a server-generated id and server-provided organization', async () => {
    const calls: Array<{ query: string; parameters: readonly unknown[] | undefined }> = [];
    const repository = new PostgresAthleteMasterdataRepository(
      {
        async unsafe(query, parameters) {
          calls.push({ query, parameters });
          return [
            {
              id: 'athlete-server-1',
              organization_id: 'verein-1',
              first_name: 'Anna',
              last_name: 'Muster',
              birth_year: 2012,
              notes: null,
              is_active: true,
            },
          ];
        },
      },
      () => 'athlete-server-1',
    );

    const athlete = await repository.createAthlete('verein-1', {
      firstName: ' Anna ',
      lastName: ' Muster ',
      birthYear: 2012,
    });

    expect(athlete).toEqual({
      id: 'athlete-server-1',
      organizationId: 'verein-1',
      firstName: 'Anna',
      lastName: 'Muster',
      birthYear: 2012,
      notes: null,
      isActive: true,
    });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.parameters?.slice(0, 2)).toEqual([
      'athlete-server-1',
      'verein-1',
    ]);
  });

  it('creates, updates and deletes athlete contacts inside the athlete organization boundary', async () => {
    const calls: Array<{ query: string; parameters: readonly unknown[] | undefined }> = [];
    const repository = new PostgresAthleteMasterdataRepository(
      {
        async unsafe(query, parameters) {
          calls.push({ query, parameters });
          if (query.includes('INSERT INTO appbasis_athlete_contact')) {
            return [{
              id: 'contact-1',
              organization_id: 'verein-1',
              athlete_id: 'athlete-1',
              contact_name: 'Maria Muster',
              relationship: 'Mutter',
              phone: '+43 660 123',
              is_emergency: true,
              priority: 1,
              notes: null,
            }];
          }
          if (query.includes('UPDATE appbasis_athlete_contact')) {
            return [{
              id: 'contact-1',
              organization_id: 'verein-1',
              athlete_id: 'athlete-1',
              contact_name: 'Maria Beispiel',
              relationship: 'Mutter',
              phone: '+43 660 456',
              is_emergency: false,
              priority: 2,
              notes: 'neu',
            }];
          }
          if (query.includes('DELETE FROM appbasis_athlete_contact')) {
            return [{ id: 'contact-1' }];
          }
          return [];
        },
      },
      () => 'contact-1',
    );

    await expect(
      repository.createAthleteContact('verein-1', 'athlete-1', {
        contactName: ' Maria Muster ',
        relationship: ' Mutter ',
        phone: ' +43 660 123 ',
      }),
    ).resolves.toMatchObject({
      id: 'contact-1',
      athleteId: 'athlete-1',
      contactName: 'Maria Muster',
      isEmergency: true,
      priority: 1,
    });

    await expect(
      repository.updateAthleteContact('verein-1', 'athlete-1', 'contact-1', {
        contactName: ' Maria Beispiel ',
        relationship: ' Mutter ',
        phone: ' +43 660 456 ',
        isEmergency: false,
        priority: 2,
        notes: ' neu ',
      }),
    ).resolves.toMatchObject({
      contactName: 'Maria Beispiel',
      phone: '+43 660 456',
      isEmergency: false,
      priority: 2,
      notes: 'neu',
    });

    await expect(
      repository.deleteAthleteContact('verein-1', 'athlete-1', 'contact-1'),
    ).resolves.toBe(true);

    expect(calls[0]?.query).toContain('athlete.organization_id = $2');
    expect(calls[1]?.query).toContain('athlete.is_active = true');
    expect(calls[2]?.parameters).toEqual([
      'verein-1',
      'athlete-1',
      'contact-1',
    ]);
  });

  it('updates athletes only when id, organization and active lifecycle all match', async () => {
    const calls: Array<{ query: string; parameters: readonly unknown[] | undefined }> = [];
    const repository = new PostgresAthleteMasterdataRepository({
      async unsafe(query, parameters) {
        calls.push({ query, parameters });
        return [
          {
            id: 'athlete-1',
            organization_id: 'verein-1',
            first_name: 'Anna',
            last_name: 'Beispiel',
            birth_year: null,
            notes: 'neu',
            is_active: true,
          },
        ];
      },
    });

    await expect(
      repository.updateAthlete('verein-1', 'athlete-1', {
        firstName: ' Anna ',
        lastName: ' Beispiel ',
        birthYear: null,
        notes: ' neu ',
      }),
    ).resolves.toEqual({
      id: 'athlete-1',
      organizationId: 'verein-1',
      firstName: 'Anna',
      lastName: 'Beispiel',
      birthYear: null,
      notes: 'neu',
      isActive: true,
    });

    expect(calls).toHaveLength(1);
    expect(calls[0]?.query).toContain('WHERE id = $1');
    expect(calls[0]?.query).toContain('organization_id = $2');
    expect(calls[0]?.query).toContain('is_active = true');
    expect(calls[0]?.parameters).toEqual([
      'athlete-1',
      'verein-1',
      'Anna',
      'Beispiel',
      null,
      'neu',
    ]);
  });

  it('updates an athlete only when the previewed scalar state still matches atomically', async () => {
    const calls: Array<{ query: string; parameters: readonly unknown[] | undefined }> = [];
    const repository = new PostgresAthleteMasterdataRepository({
      async unsafe(query, parameters) {
        calls.push({ query, parameters });
        return [
          {
            id: 'athlete-1',
            organization_id: 'verein-1',
            first_name: 'Anna',
            last_name: 'Muster',
            birth_year: 2012,
            notes: 'neu',
            is_active: true,
          },
        ];
      },
    });

    await expect(
      repository.updateAthleteIfUnchanged(
        'verein-1',
        'athlete-1',
        {
          firstName: 'Anna',
          lastName: 'Muster',
          birthYear: 2012,
          notes: null,
        },
        {
          firstName: 'Anna',
          lastName: 'Muster',
          birthYear: 2012,
          notes: 'neu',
        },
      ),
    ).resolves.toEqual({
      id: 'athlete-1',
      organizationId: 'verein-1',
      firstName: 'Anna',
      lastName: 'Muster',
      birthYear: 2012,
      notes: 'neu',
      isActive: true,
    });

    expect(calls).toHaveLength(1);
    expect(calls[0]?.query).toContain('AND first_name = $7');
    expect(calls[0]?.query).toContain('AND last_name = $8');
    expect(calls[0]?.query).toContain(
      'AND birth_year IS NOT DISTINCT FROM $9',
    );
    expect(calls[0]?.query).toContain(
      'AND notes IS NOT DISTINCT FROM $10',
    );
    expect(calls[0]?.parameters).toEqual([
      'athlete-1',
      'verein-1',
      'Anna',
      'Muster',
      2012,
      'neu',
      'Anna',
      'Muster',
      2012,
      null,
    ]);
  });

  it('returns null from compare-and-update when the athlete changed after preview', async () => {
    const repository = new PostgresAthleteMasterdataRepository({
      async unsafe() {
        return [];
      },
    });

    await expect(
      repository.updateAthleteIfUnchanged(
        'verein-1',
        'athlete-1',
        {
          firstName: 'Anna',
          lastName: 'Muster',
          birthYear: 2012,
          notes: null,
        },
        {
          firstName: 'Anna',
          lastName: 'Muster',
          birthYear: 2012,
          notes: 'neu',
        },
      ),
    ).resolves.toBeNull();
  });

  it('returns null instead of mutating when an update target is absent, inactive or outside the organization', async () => {
    let calls = 0;
    const repository = new PostgresAthleteMasterdataRepository({
      async unsafe() {
        calls += 1;
        return [];
      },
    });

    await expect(
      repository.updateTrainer('verein-1', 'trainer-1', {
        firstName: 'Max',
        lastName: 'Trainer',
        phone: null,
        email: null,
        notes: null,
      }),
    ).resolves.toBeNull();
    await expect(
      repository.updateTrainingGroup('verein-1', 'group-1', {
        name: 'U14',
        shortName: 'U14',
        description: null,
        attendanceMode: 'trainer_roll_call',
        sortOrder: 10,
      }),
    ).resolves.toBeNull();
    expect(calls).toBe(2);
  });

  it('creates group memberships only through same-organization active references', async () => {
    const calls: Array<{ query: string; parameters: readonly unknown[] | undefined }> = [];
    const repository = new PostgresAthleteMasterdataRepository({
      async unsafe(query, parameters) {
        calls.push({ query, parameters });
        return [
          {
            organization_id: 'verein-1',
            athlete_id: 'athlete-1',
            group_id: 'group-1',
            started_on: '2026-09-01',
            ended_on: null,
          },
        ];
      },
    });

    await repository.createAthleteGroupMembership('verein-1', {
      athleteId: 'athlete-1',
      groupId: 'group-1',
      startedOn: '2026-09-01',
    });

    expect(calls[0]?.query).toContain('g.organization_id = $1');
    expect(calls[0]?.query).toContain('a.organization_id = $1');
    expect(calls[0]?.query).toContain('g.is_active = true');
    expect(calls[0]?.query).toContain('a.is_active = true');
    expect(calls[0]?.parameters).toEqual([
      'verein-1',
      'athlete-1',
      'group-1',
      '2026-09-01',
      null,
    ]);
  });

  it('re-reads an existing trainer-group membership after a duplicate insert loses a concurrent race', async () => {
    const calls: Array<{ query: string; parameters: readonly unknown[] | undefined }> = [];
    const repository = new PostgresAthleteMasterdataRepository({
      async unsafe(query, parameters) {
        calls.push({ query, parameters });
        if (calls.length === 1) return [];
        return [
          {
            organization_id: 'verein-1',
            trainer_id: 'trainer-1',
            group_id: 'group-1',
          },
        ];
      },
    });

    await expect(
      repository.createTrainerGroupMembership('verein-1', {
        trainerId: 'trainer-1',
        groupId: 'group-1',
      }),
    ).resolves.toEqual({
      organizationId: 'verein-1',
      trainerId: 'trainer-1',
      groupId: 'group-1',
    });

    expect(calls).toHaveLength(2);
    expect(calls[0]?.query).toContain('g.organization_id = $1');
    expect(calls[0]?.query).toContain('t.organization_id = $1');
    expect(calls[0]?.query).toContain('g.is_active = true');
    expect(calls[0]?.query).toContain('t.is_active = true');
    expect(calls[0]?.query).toContain(
      'ON CONFLICT (organization_id, trainer_id, group_id) DO NOTHING',
    );
    expect(calls[1]?.query).toContain('FROM appbasis_trainer_group_membership AS membership');
    expect(calls[1]?.query).toContain('trainer.is_active = true');
    expect(calls[1]?.query).toContain('training_group.is_active = true');
    expect(calls[0]?.parameters).toEqual([
      'verein-1',
      'trainer-1',
      'group-1',
    ]);
    expect(calls[1]?.parameters).toEqual(calls[0]?.parameters);
  });


  it('rejects cross-organization rows even if a SQL adapter returns them', async () => {
    const repository = new PostgresAthleteMasterdataRepository({
      async unsafe() {
        return [{
          training_groups: [{
            id: 'group-1',
            organization_id: 'verein-2',
            name: 'U14',
            short_name: null,
            description: null,
            is_active: true,
            sort_order: 10,
          }],
          athletes: [], trainers: [], athlete_group_memberships: [],
          trainer_group_memberships: [], athlete_contacts: [],
        }];
      },
    });

    await expect(repository.readOrganizationSnapshot('verein-1')).rejects.toThrow(
      /invalid shape/,
    );
  });

  it('deactivates personal masterdata only inside the requested organization', async () => {
    const calls: Array<{ query: string; parameters: readonly unknown[] | undefined }> = [];
    const repository = new PostgresAthleteMasterdataRepository({
      async unsafe(query, parameters) {
        calls.push({ query, parameters });
        return [{ id: 'athlete-1' }];
      },
    });

    await expect(
      repository.deactivateAthlete('verein-1', 'athlete-1'),
    ).resolves.toBe(true);
    expect(calls[0]?.query).toContain('organization_id = $2');
    expect(calls[0]?.query).toContain('is_active = true');
    expect(calls[0]?.query).toContain(
      'GREATEST(CURRENT_DATE, started_on)',
    );
    expect(calls[0]?.parameters).toEqual(['athlete-1', 'verein-1']);
  });

  it('purges only deactivated personal masterdata after the 12-month lifecycle ceiling', async () => {
    const calls: Array<{ query: string; parameters: readonly unknown[] | undefined }> = [];
    const repository = new PostgresAthleteMasterdataRepository({
      async unsafe(query, parameters) {
        calls.push({ query, parameters });
        return [
          {
            deleted_athletes: 2,
            deleted_trainers: 1,
            deleted_athlete_group_memberships: 3,
            deleted_trainer_group_memberships: 2,
          },
        ];
      },
    });

    const result = await repository.purgeDeactivatedPersonalData(
      new Date('2027-09-27T10:00:00.000Z'),
    );

    expect(result).toEqual({
      deletedAthletes: 2,
      deletedTrainers: 1,
      deletedAthleteGroupMemberships: 3,
      deletedTrainerGroupMemberships: 2,
    });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.query).toContain('is_active = false');
    expect(calls[0]?.query).toContain("updated_at + interval '12 months'");
    expect(calls[0]?.query).toContain('INSERT INTO appbasis_athletes_deletion');
    expect(calls[0]?.query).toContain("interval '35 days'");
    expect(calls[0]?.query).toContain('DELETE FROM appbasis_athlete_group_membership');
    expect(calls[0]?.query).toContain('DELETE FROM appbasis_trainer_group_membership');
    expect(calls[0]?.parameters).toEqual(['2027-09-27T10:00:00.000Z']);
  });

  it('keeps the server organization authoritative even for decorated internal membership input', async () => {
    const calls: Array<{ query: string; parameters: readonly unknown[] | undefined }> = [];
    const repository = new PostgresAthleteMasterdataRepository({
      async unsafe(query, parameters) {
        calls.push({ query, parameters });
        return [
          {
            organization_id: 'verein-1',
            athlete_id: 'athlete-1',
            group_id: 'group-1',
            started_on: '2026-09-01',
            ended_on: null,
          },
        ];
      },
    });

    await repository.createAthleteGroupMembership(
      'verein-1',
      {
        organizationId: 'verein-2',
        athleteId: 'athlete-1',
        groupId: 'group-1',
        startedOn: '2026-09-01',
      } as unknown as Parameters<
        PostgresAthleteMasterdataRepository['createAthleteGroupMembership']
      >[1],
    );

    expect(calls[0]?.parameters?.[0]).toBe('verein-1');
  });


  it('reads only current exact 35-day deletion markers', async () => {
    const calls: Array<{ query: string; parameters: readonly unknown[] | undefined }> = [];
    const completedAt = new Date('2026-09-01T10:00:00.000Z');
    const purgeAfter = new Date('2026-10-06T10:00:00.000Z');
    const repository = new PostgresAthleteMasterdataRepository({
      async unsafe(query, parameters) {
        calls.push({ query, parameters });
        return [
          {
            entity_type: 'athlete',
            entity_id: 'athlete-1',
            organization_id: 'verein-1',
            completed_at: completedAt,
            purge_after: purgeAfter,
            completed_not_future: true,
            retention_window_valid: true,
          },
        ];
      },
    });

    await expect(
      repository.listCurrentDeletionMarkers(
        new Date('2026-09-27T10:00:00.000Z'),
      ),
    ).resolves.toEqual([
      {
        entityType: 'athlete',
        entityId: 'athlete-1',
        organizationId: 'verein-1',
        completedAt,
        purgeAfter,
      },
    ]);
    expect(calls[0]?.query).toContain('WHERE purge_after >= $1::timestamptz');
    expect(calls[0]?.query).toContain(
      "purge_after = completed_at + interval '35 days'",
    );
  });

  it('fails closed when a deletion marker does not prove the exact retention window', async () => {
    const repository = new PostgresAthleteMasterdataRepository({
      async unsafe() {
        return [
          {
            entity_type: 'trainer',
            entity_id: 'trainer-1',
            organization_id: 'verein-1',
            completed_at: new Date('2026-09-01T10:00:00.000Z'),
            purge_after: new Date('2026-10-05T10:00:00.000Z'),
            completed_not_future: true,
            retention_window_valid: false,
          },
        ];
      },
    });

    await expect(
      repository.listCurrentDeletionMarkers(
        new Date('2026-09-27T10:00:00.000Z'),
      ),
    ).rejects.toThrow(/invalid shape/);
  });

  it('replays a same-organization deletion marker atomically', async () => {
    const calls: Array<{ query: string; parameters: readonly unknown[] | undefined }> = [];
    const repository = new PostgresAthleteMasterdataRepository({
      async unsafe(query, parameters) {
        calls.push({ query, parameters });
        return [
          {
            existing_marker_count: 0,
            live_entity_count: 1,
            existing_marker_org_matches: true,
            live_entity_org_matches: true,
            existing_marker_time_matches: true,
            inserted_marker_count: 1,
            replay_marker_count: 1,
            deleted_entity_count: 1,
            deleted_group_membership_count: 2,
          },
        ];
      },
    });

    await expect(
      repository.reconcileDeletionMarker({
        entityType: 'athlete',
        entityId: 'athlete-1',
        organizationId: 'verein-1',
        completedAt: new Date('2026-09-01T10:00:00.000Z'),
        purgeAfter: new Date('2026-10-06T10:00:00.000Z'),
      }),
    ).resolves.toEqual({
      markerInserted: true,
      deletedEntity: true,
      deletedGroupMemberships: 2,
    });
    expect(calls[0]?.query).toContain('live_entity_org_matches');
    expect(calls[0]?.query).toContain('DELETE FROM appbasis_athlete');
    expect(calls[0]?.query).toContain('DELETE FROM appbasis_trainer');
    expect(calls[0]?.parameters?.slice(0, 3)).toEqual([
      'athlete',
      'athlete-1',
      'verein-1',
    ]);
  });

  it('fails closed without mutating through a cross-organization restore marker', async () => {
    const repository = new PostgresAthleteMasterdataRepository({
      async unsafe() {
        return [
          {
            existing_marker_count: 0,
            live_entity_count: 1,
            existing_marker_org_matches: true,
            live_entity_org_matches: false,
            existing_marker_time_matches: true,
            inserted_marker_count: 0,
            replay_marker_count: 0,
            deleted_entity_count: 0,
            deleted_group_membership_count: 0,
          },
        ];
      },
    });

    await expect(
      repository.reconcileDeletionMarker({
        entityType: 'trainer',
        entityId: 'trainer-1',
        organizationId: 'verein-1',
        completedAt: new Date('2026-09-01T10:00:00.000Z'),
        purgeAfter: new Date('2026-10-06T10:00:00.000Z'),
      }),
    ).rejects.toThrow(/invalid shape/);
  });

  it('reads only one exact, unexpired athlete deletion marker and refuses a live athlete', async () => {
    const now = new Date('2026-11-03T05:00:00.000Z');
    const completedAt = new Date('2026-11-01T05:00:00.000Z');
    const purgeAfter = new Date('2026-12-06T05:00:00.000Z');
    const calls: Array<{ query: string; parameters: readonly unknown[] | undefined }> = [];
    let rows: readonly Record<string, unknown>[] = [{
      entity_type: 'athlete',
      entity_id: 'athlete-1',
      organization_id: 'verein-1',
      completed_at: completedAt,
      purge_after: purgeAfter,
      completed_not_future: true,
      retention_window_valid: true,
      still_live: false,
    }];
    const repository = new PostgresAthleteMasterdataRepository({
      async unsafe(query, parameters) {
        calls.push({ query, parameters });
        return rows;
      },
    });
    await expect(repository.findCurrentAthleteDeletionMarker(
      'verein-1', 'athlete-1', now,
    )).resolves.toEqual({
      entityType: 'athlete', entityId: 'athlete-1', organizationId: 'verein-1',
      completedAt, purgeAfter,
    });
    expect(calls[0]?.query).toContain("marker.entity_type = 'athlete'");
    expect(calls[0]?.query).toContain('marker.organization_id = $1');
    expect(calls[0]?.query).toContain('live.id = $2');
    expect(calls[0]?.query).toContain('marker.purge_after >= $3');
    expect(calls[0]?.parameters).toEqual([
      'verein-1', 'athlete-1', now.toISOString(),
    ]);
    rows = [];
    await expect(repository.findCurrentAthleteDeletionMarker(
      'verein-1', 'athlete-1', now,
    )).resolves.toBeNull();
    rows = [{
      entity_type: 'athlete',
      entity_id: 'athlete-1',
      organization_id: 'verein-1',
      completed_at: completedAt,
      purge_after: purgeAfter,
      completed_not_future: true,
      retention_window_valid: true,
      still_live: true,
    }];
    await expect(repository.findCurrentAthleteDeletionMarker(
      'verein-1', 'athlete-1', now,
    )).rejects.toThrow(/live data/);
    rows = [{ ...rows[0], still_live: false, retention_window_valid: false }];
    await expect(repository.findCurrentAthleteDeletionMarker(
      'verein-1', 'athlete-1', now,
    )).rejects.toThrow(/invalid shape/);
  });

});
