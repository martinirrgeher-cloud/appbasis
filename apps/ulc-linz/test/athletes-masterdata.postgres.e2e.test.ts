import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { PostgresAthleteMasterdataRepository, type CreateAthleteGroupMembershipInput } from "@appbasis/athletes";
import { createUlcAthleteGroupAssignment, endUlcAthleteGroupAssignment } from "../worker/athlete-group-assignment-postgres";
import { createPostgresDatabase } from "../../../packages/database/src/client.ts";

const databaseUrl = process.env.DATABASE_URL;

type DatabaseManifest = {
  owners: readonly {
    migrations: readonly string[];
  }[];
};

if (databaseUrl === undefined || databaseUrl.trim().length === 0) {
  describe.skip("ULC Stammdaten PostgreSQL E2E", () => {
    it("requires DATABASE_URL", () => {});
  });
} else {
  describe("ULC Stammdaten PostgreSQL E2E", () => {
    const administrativeConnection = createPostgresDatabase(databaseUrl);
    const isolatedDatabaseName =
      "appbasis_ulc_masterdata_" + randomUUID().replaceAll("-", "").slice(0, 12);
    const isolatedDatabaseUrl = databaseUrlForName(
      databaseUrl,
      isolatedDatabaseName,
    );
    let isolatedConnection: ReturnType<typeof createPostgresDatabase> | null = null;
    let isolatedDatabaseCreated = false;

    beforeAll(async () => {
      await administrativeConnection.client.unsafe(
        "CREATE DATABASE " + isolatedDatabaseName,
      );
      isolatedDatabaseCreated = true;
      isolatedConnection = createPostgresDatabase(isolatedDatabaseUrl);
      await applyManifestMigrations(requiredConnection().client);
    });

    afterAll(async () => {
      if (isolatedConnection !== null) {
        await isolatedConnection.client.end();
        isolatedConnection = null;
      }
      if (isolatedDatabaseCreated) {
        await administrativeConnection.client.unsafe(
          "DROP DATABASE " + isolatedDatabaseName + " WITH (FORCE)",
        );
      }
      await administrativeConnection.client.end();
    });

    it("enforces organization isolation, same-org memberships and 12-month personal-data retention", async () => {
      const connection = requiredConnection();
      const repository = new PostgresAthleteMasterdataRepository(
        connection.client,
      );
      const assign = (org: string, input: Omit<CreateAthleteGroupMembershipInput,"organizationId">) =>
        connection.client.begin(tx => createUlcAthleteGroupAssignment(tx,org,input));
      const end = (org: string, athleteId: string, groupId: string) =>
        connection.client.begin(tx => endUlcAthleteGroupAssignment(tx,org,athleteId,groupId));

      const groupOne = await repository.createTrainingGroup("verein-1", {
        name: "U14",
        shortName: "U14",
        sortOrder: 10,
      });
      const groupTwo = await repository.createTrainingGroup("verein-2", {
        name: "U14",
        shortName: "U14",
        sortOrder: 10,
      });
      const athleteOne = await repository.createAthlete("verein-1", {
        firstName: "Anna",
        lastName: "Muster",
        birthYear: 2012,
      });
      const athleteTwo = await repository.createAthlete("verein-2", {
        firstName: "Berta",
        lastName: "Beispiel",
        birthYear: 2011,
      });
      const activeAthlete = await repository.createAthlete("verein-1", {
        firstName: "Clara",
        lastName: "Aktiv",
        birthYear: 2013,
      });
      const trainerOne = await repository.createTrainer("verein-1", {
        firstName: "Max",
        lastName: "Trainer",
        email: "max@example.test",
      });

      await expect(
        assign("verein-1", {
          athleteId: athleteOne.id,
          groupId: groupOne.id,
          startedOn: "2026-09-01",
        }),
      ).resolves.toMatchObject({
        organizationId: "verein-1",
        athleteId: athleteOne.id,
        groupId: groupOne.id,
      });

      await expect(
        repository.createTrainerGroupMembership("verein-1", {
          trainerId: trainerOne.id,
          groupId: groupOne.id,
        }),
      ).resolves.toMatchObject({
        organizationId: "verein-1",
        trainerId: trainerOne.id,
        groupId: groupOne.id,
      });

      await expect(
        repository.createTrainerGroupMembership("verein-1", {
          trainerId: trainerOne.id,
          groupId: groupOne.id,
        }),
      ).resolves.toMatchObject({
        organizationId: "verein-1",
        trainerId: trainerOne.id,
        groupId: groupOne.id,
      });

      const trainerMembershipRows = await connection.client.unsafe(
        `SELECT organization_id, trainer_id, group_id
         FROM appbasis_trainer_group_membership
         WHERE organization_id = $1 AND trainer_id = $2 AND group_id = $3`,
        ["verein-1", trainerOne.id, groupOne.id],
      );
      expect(trainerMembershipRows).toEqual([
        {
          organization_id: "verein-1",
          trainer_id: trainerOne.id,
          group_id: groupOne.id,
        },
      ]);

      await expect(
        assign("verein-1", {
          athleteId: athleteOne.id,
          groupId: groupOne.id,
          startedOn: "2099-01-01",
        }),
      ).rejects.toThrow(/already active/);
      await expect(end("verein-2", athleteOne.id, groupOne.id)).resolves.toBe(false);
      await expect(end("verein-1", athleteOne.id, groupOne.id)).resolves.toBe(true);
      await expect(end("verein-1", athleteOne.id, groupOne.id)).resolves.toBe(false);
      const ended = await repository.readOrganizationSnapshot("verein-1");
      expect(ended.athleteGroupMemberships.find(m=>m.athleteId===athleteOne.id && m.groupId===groupOne.id)?.endedOn).not.toBeNull();
      // Reassigning after an ended membership retains the original membership history.
      await expect(
        assign("verein-1", {
          athleteId: athleteOne.id,
          groupId: groupOne.id,
          startedOn: "2099-01-01",
        }),
      ).resolves.toMatchObject({
        organizationId: "verein-1",
        athleteId: athleteOne.id,
        groupId: groupOne.id,
        startedOn: "2099-01-01",
      });

      await expect(
        assign("verein-1", {
          athleteId: athleteOne.id,
          groupId: groupTwo.id,
          startedOn: "2026-09-01",
        }),
      ).rejects.toThrow(/unavailable/);

      const snapshot = await repository.readOrganizationSnapshot("verein-1");
      expect(snapshot.trainingGroups.map((entry) => entry.id)).toEqual([
        groupOne.id,
      ]);
      expect(snapshot.athletes.map((entry) => entry.id)).toHaveLength(2);
      expect(snapshot.athletes.map((entry) => entry.id)).toEqual(
        expect.arrayContaining([athleteOne.id, activeAthlete.id]),
      );
      expect(snapshot.trainers.map((entry) => entry.id)).toEqual([
        trainerOne.id,
      ]);
      expect(JSON.stringify(snapshot)).not.toContain(athleteTwo.id);
      expect(JSON.stringify(snapshot)).not.toContain(groupTwo.id);

      await expect(
        repository.deactivateAthlete("verein-1", athleteOne.id),
      ).resolves.toBe(true);
      await expect(
        repository.deactivateTrainer("verein-1", trainerOne.id),
      ).resolves.toBe(true);
      await expect(
        repository.deactivateAthlete("verein-2", athleteTwo.id),
      ).resolves.toBe(true);

      await connection.client.unsafe(
        `UPDATE appbasis_athlete
         SET updated_at = '2025-09-26T09:00:00.000Z'::timestamptz
         WHERE id = $1 AND organization_id = 'verein-1'`,
        [athleteOne.id],
      );
      await connection.client.unsafe(
        `UPDATE appbasis_trainer
         SET updated_at = '2025-09-26T09:00:00.000Z'::timestamptz
         WHERE id = $1 AND organization_id = 'verein-1'`,
        [trainerOne.id],
      );
      await connection.client.unsafe(
        `UPDATE appbasis_athlete
         SET updated_at = '2026-09-01T09:00:00.000Z'::timestamptz
         WHERE id = $1 AND organization_id = 'verein-2'`,
        [athleteTwo.id],
      );
      await connection.client.unsafe(
        `UPDATE appbasis_athlete
         SET updated_at = '2020-01-01T00:00:00.000Z'::timestamptz
         WHERE id = $1 AND organization_id = 'verein-1'`,
        [activeAthlete.id],
      );

      await expect(
        repository.purgeDeactivatedPersonalData(
          new Date("2026-09-27T10:00:00.000Z"),
        ),
      ).resolves.toEqual({
        deletedAthletes: 1,
        deletedTrainers: 1,
        deletedAthleteGroupMemberships: 2,
        deletedTrainerGroupMemberships: 1,
      });

      const remaining = await connection.client.unsafe(
        `SELECT organization_id, id, is_active
         FROM appbasis_athlete
         ORDER BY organization_id, id`,
      );
      expect(remaining).toHaveLength(2);
      expect(remaining).toEqual(
        expect.arrayContaining([
          {
            organization_id: "verein-1",
            id: activeAthlete.id,
            is_active: true,
          },
          {
            organization_id: "verein-2",
            id: athleteTwo.id,
            is_active: false,
          },
        ]),
      );

      const memberships = await connection.client.unsafe(
        `SELECT
           (SELECT count(*)::int FROM appbasis_athlete_group_membership)
             AS athlete_memberships,
           (SELECT count(*)::int FROM appbasis_trainer_group_membership)
             AS trainer_memberships`,
      );
      expect(memberships[0]).toEqual({
        athlete_memberships: 0,
        trainer_memberships: 0,
      });
    });

    it("F3 prevents inclusive date overlaps and reopens the original interval on same-day reassignment", async () => {
      const connection = requiredConnection();
      const repository = new PostgresAthleteMasterdataRepository(connection.client);
      const org = "f3-membership-intervals";
      const group = await repository.createTrainingGroup(org, {name:"U14",shortName:"U14",sortOrder:1});
      const athlete = await repository.createAthlete(org, {firstName:"Test",lastName:"Interval",birthYear:2012});
      const [dates] = await connection.client.unsafe(
        "SELECT to_char(CURRENT_DATE,'YYYY-MM-DD') AS today, to_char(CURRENT_DATE-1,'YYYY-MM-DD') AS yesterday, to_char(CURRENT_DATE+1,'YYYY-MM-DD') AS tomorrow");
      if (!dates) throw new Error("Missing database date fixture");
      const date = String(dates.today), old = String(dates.yesterday), next = String(dates.tomorrow);
      const input = {athleteId:athlete.id, groupId:group.id};
      const assign = (startedOn:string, endedOn?:string) => connection.client.begin(
        tx => createUlcAthleteGroupAssignment(tx,org,{...input,startedOn,...(endedOn === undefined ? {} : {endedOn})}));
      const end = () => connection.client.begin(tx=>endUlcAthleteGroupAssignment(tx,org,athlete.id,group.id));
      await assign(old);
      await expect(assign(date,date)).rejects.toThrow(/already active/);
      expect(await end()).toBe(true);
      const results = await Promise.allSettled([assign(date),assign(date)]);
      expect(results.filter(x=>x.status==="fulfilled")).toHaveLength(1);
      expect(results.filter(x=>x.status==="rejected")).toHaveLength(1);
      expect(results.find(x=>x.status==="fulfilled")).toMatchObject({
        value:{startedOn:old,endedOn:null},
      });
      const snapshot = await repository.readOrganizationSnapshot(org);
      expect(snapshot.athleteGroupMemberships.filter(m=>m.athleteId===athlete.id&&m.groupId===group.id))
        .toEqual([expect.objectContaining({startedOn:old,endedOn:null})]);
      expect(await end()).toBe(true);
      // A different group may start on the inclusive final day of the old one.
      const other = await repository.createTrainingGroup(org, {name:"U12",shortName:"U12",sortOrder:2});
      await expect(connection.client.begin(tx=>createUlcAthleteGroupAssignment(tx,org,{
        athleteId:athlete.id,groupId:other.id,startedOn:date,
      }))).resolves.toMatchObject({groupId:other.id,startedOn:date,endedOn:null});
      await expect(assign(date,date)).rejects.toThrow(/already active/);
      await expect(assign(old,date)).rejects.toThrow(/already active/);
      await expect(assign(next)).resolves.toMatchObject({startedOn:next,endedOn:null});
      await expect(assign(date)).rejects.toThrow(/already active/);
    });

    it("reactivates archived athletes without reopening group history or changing contacts or other tenants", async () => {
      const repository = new PostgresAthleteMasterdataRepository(requiredConnection().client);
      const tenant = "verein-restoration";
      const otherTenant = "verein-unrelated";
      const group = await repository.createTrainingGroup(tenant, {
        name: "U12 Wiederaufnahme", shortName: "U12R", sortOrder: 1,
      });
      const athlete = await repository.createAthlete(tenant, {
        firstName: "Mia", lastName: "Testfall", birthYear: 2014,
        notes: "Sicher erhalten",
      });
      const contact = await repository.createAthleteContact(tenant, athlete.id, {
        contactName: "Kontaktperson",
        relationship: "Erziehungsberechtigt",
        phone: "06640000000",
        priority: 1,
        isEmergency: true,
        notes: "Notruf",
      });
      expect(contact?.id).toBeTruthy();
      const membership = await repository.createAthleteGroupMembership(tenant, {
        athleteId: athlete.id,
        groupId: group.id,
        startedOn: "2026-09-01",
      });
      expect(membership.endedOn).toBeNull();
      const before = await repository.readOrganizationSnapshot(tenant);
      expect(before.athletes.find((entry) => entry.id === athlete.id)?.isActive).toBe(true);

      expect(await repository.deactivateAthlete(tenant, athlete.id)).toBe(true);
      expect(await repository.deactivateAthlete(tenant, athlete.id)).toBe(false);
      const archived = await repository.readOrganizationSnapshot(tenant);
      expect(archived.athletes.find((entry) => entry.id === athlete.id)?.isActive).toBe(false);
      expect(archived.athleteGroupMemberships.filter(
        (item) => item.athleteId === athlete.id && item.endedOn === null,
      )).toHaveLength(0);
      expect(archived.athleteContacts.find((item) => item.id === contact?.id)).toBeDefined();

      expect(await repository.reactivateAthlete(otherTenant, athlete.id)).toBe(false);
      expect(await repository.reactivateAthlete(tenant, athlete.id)).toBe(true);
      expect(await repository.reactivateAthlete(tenant, athlete.id)).toBe(false);
      const restored = await repository.readOrganizationSnapshot(tenant);
      expect(restored.athletes.find((item) => item.id === athlete.id)).toMatchObject({
        firstName: "Mia",
        lastName: "Testfall",
        birthYear: 2014,
        notes: "Sicher erhalten",
        isActive: true,
      });
      expect(restored.athleteContacts.find((item) => item.id === contact?.id)).toMatchObject({
        contactName: "Kontaktperson",
        isEmergency: true,
        notes: "Notruf",
      });
      expect(restored.athleteGroupMemberships.filter(
        (item) => item.athleteId === athlete.id && item.endedOn === null,
      )).toHaveLength(0);
      expect(restored.athleteGroupMemberships.filter(
        (item) => item.athleteId === athlete.id,
      )).toHaveLength(1);

      const closedMembership = restored.athleteGroupMemberships.find(
        (item) => item.athleteId === athlete.id,
      );
      const endedOn = closedMembership?.endedOn;
      if (typeof endedOn !== "string") throw new Error("Archived membership must be closed.");
      const nextAssignment = new Date(endedOn + "T12:00:00Z");
      nextAssignment.setUTCDate(nextAssignment.getUTCDate() + 1);
      await repository.createAthleteGroupMembership(tenant, {
        athleteId: athlete.id,
        groupId: group.id,
        startedOn: nextAssignment.toISOString().slice(0, 10),
      });
      const reassigned = await repository.readOrganizationSnapshot(tenant);
      expect(reassigned.athleteGroupMemberships.filter(
        (item) => item.athleteId === athlete.id && item.endedOn === null,
      )).toHaveLength(1);
    });

    it("benchmarks six historic SQL reads versus one snapshot read on isolated PostgreSQL", async () => {
      // Read-only timings from disposable PostgreSQL 18, NOT live latency or
      // Hyperdrive latency. Both versions use the SAME authenticated-tenant
      // fixture and the same database connection; no benchmark assertion on
      // wall-clock speed (runner contention makes that flaky).
      const tenant = "verein-b14-isolated-benchmark";
      const client = requiredConnection().client;
      const repository = new PostgresAthleteMasterdataRepository(client);
      const groups = [];
      for (let i = 0; i < 3; i += 1) {
        groups.push(await repository.createTrainingGroup(tenant, {
          name: "Synthetic " + i, sortOrder: i + 1,
        }));
        const trainer = await repository.createTrainer(tenant, {
          firstName: "Synthetic", lastName: "Trainer" + i,
        });
        await repository.createTrainerGroupMembership(tenant, {
          trainerId: trainer.id, groupId: groups[i]!.id,
        });
      }
      for (let i = 0; i < 18; i += 1) {
        const athlete = await repository.createAthlete(tenant, {
          firstName: "Synthetic", lastName: "Athlete" + i, birthYear: 2011,
        });
        await repository.createAthleteContact(tenant, athlete.id, {
          contactName: "Synthetic contact", phone: "06640000000", priority: 1,
        });
        await repository.createAthleteGroupMembership(tenant, {
          athleteId: athlete.id, groupId: groups[i % groups.length]!.id,
          startedOn: "2026-09-01",
        });
      }

      // Exact historic six SELECT shapes / field lists, retained only INSIDE
      // the isolated E2E test; production repository has ONE canonical read.
      const legacySql = [
        "SELECT id, organization_id, name, short_name, description, attendance_mode, is_active, sort_order FROM appbasis_training_group WHERE organization_id = $1 ORDER BY sort_order ASC, name ASC, id ASC",
        "SELECT id, organization_id, first_name, last_name, birth_year, notes, is_active FROM appbasis_athlete WHERE organization_id = $1 ORDER BY last_name ASC, first_name ASC, id ASC",
        "SELECT id, organization_id, first_name, last_name, phone, email, notes, is_active FROM appbasis_trainer WHERE organization_id = $1 ORDER BY last_name ASC, first_name ASC, id ASC",
        "SELECT organization_id, athlete_id, group_id, started_on::text AS started_on, ended_on::text AS ended_on FROM appbasis_athlete_group_membership WHERE organization_id = $1 ORDER BY athlete_id ASC, started_on ASC, group_id ASC",
        "SELECT organization_id, trainer_id, group_id FROM appbasis_trainer_group_membership WHERE organization_id = $1 ORDER BY trainer_id ASC, group_id ASC",
        "SELECT id, organization_id, athlete_id, contact_name, relationship, phone, is_emergency, priority, notes FROM appbasis_athlete_contact WHERE organization_id = $1 ORDER BY athlete_id ASC, priority ASC, contact_name ASC, id ASC",
      ];
      const legacyRead = async () => {
        const collections = [];
        for (const query of legacySql) collections.push(
          await client.unsafe(query, [tenant]),
        );
        return collections;
      };
      const consolidatedRead = () => repository.readOrganizationSnapshot(tenant);
      expect((await legacyRead()).map((rows) => rows.length))
        .toEqual([3, 18, 3, 18, 3, 18]);
      const snapshot = await consolidatedRead();
      expect([
        snapshot.trainingGroups.length, snapshot.athletes.length,
        snapshot.trainers.length, snapshot.athleteGroupMemberships.length,
        snapshot.trainerGroupMemberships.length, snapshot.athleteContacts.length,
      ]).toEqual([3, 18, 3, 18, 3, 18]);
      const measure = async (fn: () => Promise<unknown>) => {
        const started = performance.now();
        await fn();
        return performance.now() - started;
      };
      // Warmup prevents connection/JIT setup from dominating samples.
      for (let i = 0; i < 5; i += 1) {
        await legacyRead();
        await consolidatedRead();
      }
      const sequentialMs: number[] = [];
      const consolidatedMs: number[] = [];
      for (let i = 0; i < 30; i += 1) {
        // Alternate ordering to reduce systematic server/client warm-cache bias.
        if (i % 2 === 0) {
          sequentialMs.push(await measure(legacyRead));
          consolidatedMs.push(await measure(consolidatedRead));
        } else {
          consolidatedMs.push(await measure(consolidatedRead));
          sequentialMs.push(await measure(legacyRead));
        }
      }
      const percentile = (values: number[], p: number) => {
        const sorted = [...values].sort((a, b) => a - b);
        return sorted[Math.ceil(p * sorted.length) - 1]!;
      };
      const round = (value: number) => Math.round(value * 1000) / 1000;
      const oldP50 = percentile(sequentialMs, 0.5);
      const newP50 = percentile(consolidatedMs, 0.5);
      // Log ONLY aggregated timings and request counts, never personal data,
      // snapshot rows, tenant IDs, SQL text or connection information.
      console.info("B14_MASTERDATA_PG_BENCHMARK " + JSON.stringify({
        version: 1,
        environment: "isolated-ci-postgresql",
        sampleCountPerVariant: 30,
        fixture: { trainingGroups: 3, athletes: 18, trainers: 3, contacts: 18 },
        legacy: {
          sqlCallsPerSnapshot: 6,
          p50Ms: round(oldP50),
          p95Ms: round(percentile(sequentialMs, 0.95)),
        },
        candidate: {
          sqlCallsPerSnapshot: 1,
          p50Ms: round(newP50),
          p95Ms: round(percentile(consolidatedMs, 0.95)),
        },
        p50ReductionPercent: round((1 - newP50 / oldP50) * 100),
        caveat: "CI/local PostgreSQL, not production or Hyperdrive; legacy raw SQL vs new parsed snapshot",
      }));
    }, 60_000);

    function requiredConnection() {
      if (isolatedConnection === null) {
        throw new Error("The isolated ULC Stammdaten PostgreSQL database is not ready.");
      }
      return isolatedConnection;
    }
  });
}

async function applyManifestMigrations(
  client: ReturnType<typeof createPostgresDatabase>["client"],
) {
  const manifest = JSON.parse(
    await readFile(new URL("../appbasis.database.json", import.meta.url), "utf8"),
  ) as DatabaseManifest;
  const migrations = manifest.owners.flatMap((owner) => owner.migrations);
  if (migrations.length !== 51 || new Set(migrations).size !== migrations.length) {
    throw new Error("ULC Stammdaten E2E requires the exact manifest-owned migration set.");
  }

  for (const migration of migrations) {
    const sql = await readFile(
      new URL(`../../../${migration}`, import.meta.url),
      "utf8",
    );
    for (const statement of sql.split("--> statement-breakpoint")) {
      if (statement.trim() !== "") await client.unsafe(statement);
    }
  }
}

function databaseUrlForName(connectionString: string, databaseName: string) {
  const url = new URL(connectionString);
  url.pathname = "/" + databaseName;
  return url.toString();
}
