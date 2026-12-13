import { describe, expect, it } from "vitest";

import type { AthleteMasterdataSnapshot } from "@appbasis/athletes";

import {
  createUlcKindertrainingService,
  UlcKindertrainingNotFoundError,
} from "../worker/kindertraining-service";
import { UlcTrainingValidationError } from "../worker/training-session-domain";
import type {
  UlcTrainingSessionSnapshot,
} from "../worker/training-session-postgres";

const ORGANIZATION_ID = "verein-1";
const GROUP_ID = "gruppe-1";
const DATE = "2026-09-27";

function masterdataSnapshot(): AthleteMasterdataSnapshot {
  return {
    trainingGroups: [
      {
        id: GROUP_ID,
        organizationId: ORGANIZATION_ID,
        name: "Kindertraining",
        shortName: "KT",
        description: null,
        attendanceMode: "trainer_roll_call",
        isActive: true,
        sortOrder: 10,
      },
    ],
    athletes: [
      {
        id: "athlete-2",
        organizationId: ORGANIZATION_ID,
        firstName: "Berta",
        lastName: "Zeller",
        birthYear: 2016,
        notes: null,
        isActive: true,
      },
      {
        id: "athlete-1",
        organizationId: ORGANIZATION_ID,
        firstName: "Anna",
        lastName: "Auer",
        birthYear: 2017,
        notes: null,
        isActive: true,
      },
      {
        id: "athlete-old",
        organizationId: ORGANIZATION_ID,
        firstName: "Franz",
        lastName: "Alt",
        birthYear: 2015,
        notes: null,
        isActive: false,
      },
    ],
    athleteContacts: [],
    trainers: [],
    athleteGroupMemberships: [
      {
        organizationId: ORGANIZATION_ID,
        athleteId: "athlete-1",
        groupId: GROUP_ID,
        startedOn: "2026-01-01",
        endedOn: null,
      },
      {
        organizationId: ORGANIZATION_ID,
        athleteId: "athlete-2",
        groupId: GROUP_ID,
        startedOn: "2026-09-01",
        endedOn: "2026-10-31",
      },
      {
        organizationId: ORGANIZATION_ID,
        athleteId: "athlete-old",
        groupId: GROUP_ID,
        startedOn: "2025-01-01",
        endedOn: "2026-08-31",
      },
    ],
    trainerGroupMemberships: [],
  };
}

function storedSession(): UlcTrainingSessionSnapshot {
  return {
    session: {
      id: "session-1",
      organizationId: ORGANIZATION_ID,
      moduleId: "kindertraining",
      groupId: GROUP_ID,
      sessionDate: DATE,
      state: "scheduled",
      note: "Halle",
    },
    revision: "41",
    attendance: [
      {
        organizationId: ORGANIZATION_ID,
        sessionId: "session-1",
        athleteId: "athlete-1",
        status: "present",
      },
      {
        organizationId: ORGANIZATION_ID,
        sessionId: "session-1",
        athleteId: "athlete-2",
        status: "excused",
      },
    ],
    registrations: [
      {
        organizationId: ORGANIZATION_ID,
        sessionId: "session-1",
        athleteId: "athlete-1",
        intention: "attending",
        revision: 2,
        updatedByIdentityId: "identity-athlete-1",
      },
      {
        organizationId: ORGANIZATION_ID,
        sessionId: "session-1",
        athleteId: "athlete-2",
        intention: "not_attending",
        revision: 1,
        updatedByIdentityId: "identity-athlete-2",
      },
    ],
  };
}

describe("ULC Kindertraining service", () => {
  it("lists only active groups from the server-owned organization snapshot", async () => {
    const snapshot = masterdataSnapshot();
    const service = createUlcKindertrainingService({
      masterdata: {
        async readOrganizationSnapshot(organizationId) {
          expect(organizationId).toBe(ORGANIZATION_ID);
          return {
            ...snapshot,
            trainingGroups: [
              ...snapshot.trainingGroups,
              {
                id: "inactive-group",
                organizationId: ORGANIZATION_ID,
                name: "Altgruppe",
                shortName: null,
                description: null,
                attendanceMode: "trainer_roll_call",
                isActive: false,
                sortOrder: 20,
              },
            ],
          };
        },
      },
      sessions: {
        async readSession() {
          return null;
        },
        async saveSession() {
          throw new Error("not used");
        },
      },
    });

    await expect(service.listGroups(ORGANIZATION_ID)).resolves.toEqual([
      {
        id: GROUP_ID,
        name: "Kindertraining",
        shortName: "KT",
        attendanceMode: "trainer_roll_call",
      },
    ]);
  });

  it("builds the participant snapshot from the athletes module at the training date", async () => {
    const service = createUlcKindertrainingService({
      masterdata: {
        async readOrganizationSnapshot() {
          return masterdataSnapshot();
        },
      },
      sessions: {
        async readSession() {
          return storedSession();
        },
        async saveSession() {
          throw new Error("not used");
        },
      },
    });

    await expect(
      service.readSnapshot(ORGANIZATION_ID, GROUP_ID, DATE),
    ).resolves.toEqual({
      group: {
        id: GROUP_ID,
        name: "Kindertraining",
        shortName: "KT",
        attendanceMode: "trainer_roll_call",
      },
      sessionDate: DATE,
      session: {
        id: "session-1",
        revision: "41",
        state: "scheduled",
        note: "Halle",
      },
      participants: [
        {
          athleteId: "athlete-1",
          firstName: "Anna",
          lastName: "Auer",
          birthYear: 2017,
          intention: "attending",
          registrationRevision: 2,
          status: "present",
        },
        {
          athleteId: "athlete-2",
          firstName: "Berta",
          lastName: "Zeller",
          birthYear: 2016,
          intention: "not_attending",
          registrationRevision: 1,
          status: "excused",
        },
      ],
    });
  });

  it("forces Kindertraining and saves only an exact participant set", async () => {
    let received:
      | {
          organizationId: string;
          moduleId: string;
          groupId: string;
          sessionDate: string;
          attendance: readonly unknown[];
          expectedRevision: string | null;
        }
      | undefined;

    const service = createUlcKindertrainingService({
      masterdata: {
        async readOrganizationSnapshot() {
          return masterdataSnapshot();
        },
      },
      sessions: {
        async readSession() {
          return null;
        },
        async saveSession(organizationId, input, attendance, expectedRevision) {
          received = {
            organizationId,
            moduleId: input.moduleId,
            groupId: input.groupId,
            sessionDate: input.sessionDate,
            attendance,
            expectedRevision,
          };
          return {
            session: {
              id: "session-new",
              organizationId,
              moduleId: input.moduleId,
              groupId: input.groupId,
              sessionDate: input.sessionDate,
              state: input.state ?? "scheduled",
              note: input.note ?? null,
            },
            revision: "42",
            attendance: attendance.map((entry) => ({
              organizationId,
              sessionId: "session-new",
              athleteId: entry.athleteId,
              status: entry.status,
            })),
            registrations: [],
          };
        },
      },
    });

    const result = await service.saveSession(ORGANIZATION_ID, {
      groupId: GROUP_ID,
      sessionDate: DATE,
      note: "  Halle  ",
      expectedRevision: "41",
      attendance: [
        { athleteId: "athlete-1", status: "present" },
        { athleteId: "athlete-2", status: "absent" },
      ],
    });

    expect(received).toMatchObject({
      organizationId: ORGANIZATION_ID,
      moduleId: "kindertraining",
      groupId: GROUP_ID,
      sessionDate: DATE,
      expectedRevision: "41",
    });
    expect(result.session?.id).toBe("session-new");
    expect(result.participants.map((entry) => entry.status)).toEqual([
      "present",
      "absent",
    ]);
  });

  it("rejects omitted, foreign and duplicate participant attendance", async () => {
    const service = createUlcKindertrainingService({
      masterdata: {
        async readOrganizationSnapshot() {
          return masterdataSnapshot();
        },
      },
      sessions: {
        async readSession() {
          return null;
        },
        async saveSession() {
          throw new Error("must not save invalid input");
        },
      },
    });

    for (const attendance of [
      [{ athleteId: "athlete-1", status: "present" as const }],
      [
        { athleteId: "athlete-1", status: "present" as const },
        { athleteId: "foreign", status: "present" as const },
      ],
      [
        { athleteId: "athlete-1", status: "present" as const },
        { athleteId: "athlete-1", status: "absent" as const },
      ],
    ]) {
      await expect(
        service.saveSession(ORGANIZATION_ID, {
          groupId: GROUP_ID,
          sessionDate: DATE,
          expectedRevision: null,
          attendance,
        }),
      ).rejects.toBeInstanceOf(UlcTrainingValidationError);
    }
  });

  it("fails closed for missing or inactive groups on save", async () => {
    const snapshot = masterdataSnapshot();
    const inactive: AthleteMasterdataSnapshot = {
      ...snapshot,
      trainingGroups: snapshot.trainingGroups.map((group) => ({
        ...group,
        isActive: false,
      })),
    };
    const service = createUlcKindertrainingService({
      masterdata: {
        async readOrganizationSnapshot() {
          return inactive;
        },
      },
      sessions: {
        async readSession() {
          return null;
        },
        async saveSession() {
          throw new Error("must not save");
        },
      },
    });

    await expect(
      service.saveSession(ORGANIZATION_ID, {
        groupId: GROUP_ID,
        sessionDate: DATE,
        expectedRevision: null,
        attendance: [],
      }),
    ).rejects.toBeInstanceOf(UlcKindertrainingNotFoundError);
  });

  it("ANW-02 shares masterdata for a week but preserves date-specific membership", async () => {
    let masterdataReads = 0;
    const sessionReads: string[] = [];
    const service = createUlcKindertrainingService({
      masterdata: {
        async readOrganizationSnapshot() {
          masterdataReads += 1;
          return masterdataSnapshot();
        },
      },
      sessions: {
        async readSession(_organizationId, _moduleId, _groupId, sessionDate) {
          sessionReads.push(sessionDate);
          return null;
        },
        async saveSession() { throw new Error("read-only"); },
      },
    });
    const dates = ["2026-10-31", "2026-11-01"];
    const results = await service.readWeekSnapshots(ORGANIZATION_ID, GROUP_ID, dates);
    expect(masterdataReads).toBe(1);
    expect(sessionReads).toEqual(dates);
    expect(results.map((entry) => entry.status)).toEqual(["fulfilled", "fulfilled"]);
    if (results[0]?.status !== "fulfilled" || results[1]?.status !== "fulfilled") {
      throw new Error("Expected two valid daily snapshots");
    }
    expect(results[0].value.participants.map((p) => p.athleteId))
      .toEqual(["athlete-1", "athlete-2"]);
    expect(results[1].value.participants.map((p) => p.athleteId))
      .toEqual(["athlete-1"]);
    // No cross-request or cross-session masterdata cache.
    await service.readWeekSnapshots(ORGANIZATION_ID, GROUP_ID, dates);
    expect(masterdataReads).toBe(2);
  });

  it("ANW-02 isolates failed days and never fetches a foreign group's sessions", async () => {
    let sessionReads = 0;
    const service = createUlcKindertrainingService({
      masterdata: {
        async readOrganizationSnapshot() { return masterdataSnapshot(); },
      },
      sessions: {
        async readSession(_org, _module, _group, day) {
          sessionReads += 1;
          if (day === "2026-11-01") throw new Error("one day unavailable");
          return null;
        },
        async saveSession() { throw new Error("read-only"); },
      },
    });
    const dates = ["2026-10-31", "2026-11-01"];
    const partial = await service.readWeekSnapshots(ORGANIZATION_ID, GROUP_ID, dates);
    expect(partial.map((entry) => entry.status)).toEqual(["fulfilled", "rejected"]);
    expect(sessionReads).toBe(2);
    const foreign = await service.readWeekSnapshots(ORGANIZATION_ID, "another-group", dates);
    expect(foreign.every((entry) => entry.status === "rejected")).toBe(true);
    expect(sessionReads).toBe(2);
    await expect(service.readWeekSnapshots(ORGANIZATION_ID, GROUP_ID, Array(8).fill(DATE)))
      .rejects.toBeInstanceOf(UlcTrainingValidationError);
  });
});
