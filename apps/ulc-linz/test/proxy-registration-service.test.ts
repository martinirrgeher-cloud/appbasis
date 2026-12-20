import { describe, expect, it, vi } from "vitest";
import type { AthleteMasterdataSnapshot } from "@appbasis/athletes";
import {
  createUlcSelfRegistrationService,
  UlcSelfRegistrationModeError,
  UlcSelfRegistrationNotFoundError,
} from "../worker/self-registration-service";
import { UlcTrainingValidationError } from "../worker/training-session-domain";
import type { UlcTrainingSessionSnapshot } from "../worker/training-session-postgres";

const ORG = "verein-1";
const GROUP = "ulc-linz-irg";
const ACTOR = "athlete-actor";
const TARGET = "athlete-target";
const DATE = "2026-11-04";
const IDENTITY = "identity-actor";

function fixture(): AthleteMasterdataSnapshot {
  const person = (id: string, isActive = true, org = ORG) => ({
    id,
    organizationId: org,
    firstName: id,
    lastName: "Sport",
    birthYear: 2010,
    notes: null,
    isActive,
  });
  const membership = (athleteId: string, groupId = GROUP, endedOn: string | null = null) => ({
    organizationId: ORG, athleteId, groupId, startedOn: "2026-01-01", endedOn,
  });
  return {
    trainingGroups: [
      { id: GROUP, organizationId: ORG, name: "Leistungsgruppe",
        shortName: "LG", description: null, attendanceMode: "self_registration",
        isActive: true, sortOrder: 1 },
      { id: "other", organizationId: ORG, name: "Andere",
        shortName: null, description: null, attendanceMode: "self_registration",
        isActive: true, sortOrder: 2 },
      { id: "trainer", organizationId: ORG, name: "Trainer",
        shortName: null, description: null, attendanceMode: "trainer_roll_call",
        isActive: true, sortOrder: 3 },
    ],
    athletes: [
      person(ACTOR), person(TARGET), person("athlete-expired"),
      person("athlete-inactive", false), person("athlete-other"),
      person("athlete-foreign", true, "other-org"),
    ],
    athleteGroupMemberships: [
      membership(ACTOR), membership(TARGET), membership("athlete-expired", GROUP, "2026-10-31"),
      membership("athlete-inactive"), membership("athlete-other", "other"),
      membership("athlete-foreign"),
    ],
    trainers: [],
    trainerGroupMemberships: [],
    athleteContacts: [],
  };
}

function storedSession(
  state: "scheduled" | "cancelled" = "scheduled",
): UlcTrainingSessionSnapshot {
  return {
    session: {
      id: "session-1",
      organizationId: ORG,
      moduleId: "kindertraining",
      groupId: GROUP,
      sessionDate: DATE,
      state,
      note: null,
    },
    revision: "1",
    attendance: [],
    registrations: [{
      organizationId: ORG, sessionId: "session-1",
      athleteId: TARGET, intention: "maybe", revision: 3,
      updatedByIdentityId: "identity-target",
    }],
  };
}

describe("A02.2 athlete colleague proxy registration", () => {
  it("lists only active same-group colleagues on the requested training date", async () => {
    const service = createUlcSelfRegistrationService({
      masterdata: { async readOrganizationSnapshot() { return fixture(); } },
      sessions: {
        async readSession(org, module, group, date) {
          expect([org, module, group, date]).toEqual([ORG, "kindertraining", GROUP, DATE]);
          return storedSession();
        },
        async ensureScheduledSession() { throw new Error("read must not write"); },
        async saveRegistration() { throw new Error("read must not write"); },
      },
    });
    await expect(service.listProxyOptions(ORG, ACTOR, GROUP, DATE)).resolves.toEqual({
      group: { id: GROUP, name: "Leistungsgruppe", shortName: "LG" },
      sessionDate: DATE,
      sessionState: "scheduled",
      options: [{
        athlete: { id: TARGET, firstName: TARGET, lastName: "Sport" },
        intention: "maybe",
        revision: 3,
      }],
    });
  });

  it("writes a colleague revision under the real actor identity and actor athlete scope", async () => {
    const calls: unknown[] = [];
    const service = createUlcSelfRegistrationService({
      masterdata: { async readOrganizationSnapshot() { return fixture(); } },
      sessions: {
        async readSession() { return storedSession(); },
        async ensureScheduledSession() { return storedSession(); },
        async saveRegistration(...args) {
          calls.push(args);
          return {
            organizationId: ORG, sessionId: "session-1", athleteId: TARGET,
            intention: "attending" as const, revision: 4,
            updatedByIdentityId: IDENTITY,
          };
        },
      },
    });
    await expect(service.saveProxy(ORG, ACTOR, IDENTITY, {
      groupId: GROUP, targetAthleteId: TARGET, sessionDate: DATE,
      intention: "attending", expectedRevision: 3,
    })).resolves.toEqual({
      athlete: { id: TARGET, firstName: TARGET, lastName: "Sport" },
      intention: "attending", revision: 4,
    });
    expect(calls).toEqual([[
      ORG, "session-1", TARGET, "attending", 3, IDENTITY, ACTOR, undefined,
    ]]);
  });

  it("rejects expired, inactive, foreign, self and cross-group targets before DB writes", async () => {
    let writes = 0;
    const service = createUlcSelfRegistrationService({
      masterdata: { async readOrganizationSnapshot() { return fixture(); } },
      sessions: {
        async readSession() { return null; },
        async ensureScheduledSession() { writes++; throw new Error("should never write"); },
        async saveRegistration() { writes++; throw new Error("should never write"); },
      },
    });
    for (const targetAthleteId of [
      ACTOR, "athlete-expired", "athlete-inactive", "athlete-other",
      "athlete-foreign", "does-not-exist",
    ]) {
      await expect(service.saveProxy(ORG, ACTOR, IDENTITY, {
        groupId: GROUP, targetAthleteId, sessionDate: DATE,
        intention: "attending", expectedRevision: null,
      })).rejects.toBeInstanceOf(UlcSelfRegistrationNotFoundError);
    }
    await expect(service.saveProxy(ORG, ACTOR, IDENTITY, {
      groupId: "trainer", targetAthleteId: TARGET, sessionDate: DATE,
      intention: "attending", expectedRevision: null,
    })).rejects.toBeInstanceOf(UlcSelfRegistrationNotFoundError);
    expect(writes).toBe(0);
  });

  it("fails closed if the actor's membership expired or a session belongs to another group", async () => {
    const original = fixture();
    const expired: AthleteMasterdataSnapshot = {
      ...original,
      athleteGroupMemberships: original.athleteGroupMemberships.map((member) =>
        member.athleteId === ACTOR ? { ...member, endedOn: "2026-11-03" } : member),
    };
    const service = createUlcSelfRegistrationService({
      masterdata: { async readOrganizationSnapshot() { return expired; } },
      sessions: {
        async readSession() { return null; },
        async ensureScheduledSession() { throw new Error("should not write"); },
        async saveRegistration() { throw new Error("should not write"); },
      },
    });
    await expect(service.listProxyOptions(ORG, ACTOR, GROUP, DATE))
      .rejects.toBeInstanceOf(UlcSelfRegistrationNotFoundError);
    const wrongSession = createUlcSelfRegistrationService({
      masterdata: { async readOrganizationSnapshot() { return original; } },
      sessions: {
        async readSession() {
          return { ...storedSession(), session: { ...storedSession().session, groupId: "other" } };
        },
        async ensureScheduledSession() { throw new Error("not used"); },
        async saveRegistration() { throw new Error("not used"); },
      },
    });
    await expect(wrongSession.listProxyOptions(ORG, ACTOR, GROUP, DATE))
      .rejects.toBeInstanceOf(UlcTrainingValidationError);
  });

  it("never changes a cancelled session, even if the target is eligible", async () => {
    const service = createUlcSelfRegistrationService({
      masterdata: { async readOrganizationSnapshot() { return fixture(); } },
      sessions: {
        async readSession() { return storedSession("cancelled"); },
        async ensureScheduledSession() { throw new Error("cancelled sessions cannot be scheduled"); },
        async saveRegistration() { throw new Error("never save cancelled"); },
      },
    });
    await expect(service.listProxyOptions(ORG, ACTOR, GROUP, DATE))
      .resolves.toMatchObject({ sessionState: "cancelled" });
    await expect(service.saveProxy(ORG, ACTOR, IDENTITY, {
      groupId: GROUP, targetAthleteId: TARGET, sessionDate: DATE,
      intention: "maybe", expectedRevision: 3,
    })).rejects.toThrow("cancelled sessions");
  });
});

it("AP13 uses one roster snapshot for Irrgeher, excludes foreign athletes and checks current membership",async () => {
  vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-19T12:00Z"));
  try {
  const data = fixture();
  let reads = 0;
  let expired = false;
  const lookups: string[][] = [];
  const service = createUlcSelfRegistrationService({
    async actorNames(org,group,ids) {
      lookups.push([org,group,...ids]);
      return new Map([["identity-target",lookups.length === 1 ? "sport.test" : "private@example.invalid"]]);
    },
    masterdata:{async readOrganizationSnapshot() {
      reads++;
      return {...data,trainingGroups:data.trainingGroups.map(g => g.id === GROUP ? {...g,name:"Umbenannt"} : g),
        athleteGroupMemberships:data.athleteGroupMemberships.map(m => expired && m.athleteId === ACTOR ?
          {...m,endedOn:"2026-11-05"} : m)};
    }},
    sessions:{
      async readSession(_org,_module,_group,date) {
        const session = storedSession();
        return date === DATE ? {...session,registrations:session.registrations.map(r => ({
          ...r,updatedAt:"2026-11-04T10:00:00Z",note:"Später",
        }))} : null;
      },
      async ensureScheduledSession(){throw Error("unexpected write");},
      async saveRegistration(){throw Error("unexpected write");},
    },
  });
  const result = await service.listWeek(ORG,ACTOR,"2026-11-02");
  expect(reads).toBe(1);
  expect(result.weeks).toHaveLength(1);
  const week = result.weeks[0]!;
  expect(week.compact).toBe(true);
  expect(week.days).toHaveLength(7);
  expect(week.days[2]?.options.map(o => o.athlete.id)).toEqual([ACTOR,TARGET]);
  expect(week.days[2]?.options[1]).toMatchObject({intention:"maybe",actor:"sport.test",note:"Später"});
  expect(week.days[3]?.options[1]?.intention).toBe("unknown");
  const staff = await service.listWeek(ORG,null,"2026-11-02");
  expect(lookups).toEqual([[ORG,GROUP,"identity-target"],[ORG,GROUP,"identity-target"]]);
  expect(JSON.stringify(result)).not.toContain("identity-target");
  expect(JSON.stringify(staff)).not.toContain("@");
  expect(JSON.stringify(staff)).toContain("Benutzer nicht verfügbar");
  expect(staff.athleteId).toBeNull();
  expect(staff.weeks.map(w => w.group.id)).toEqual([GROUP]);
  expect(staff.weeks[0]?.days[2]?.options.map(o => o.athlete.id)).toEqual([ACTOR,TARGET]);
  await expect(service.listProxyOptions(ORG,null,"other",DATE)).rejects.toBeInstanceOf(UlcSelfRegistrationNotFoundError);
  expired = true;
  expect((await service.listWeek(ORG,ACTOR,"2026-11-02")).weeks).toEqual([]);
  await expect(service.listProxyOptions(ORG,ACTOR,GROUP,DATE)).rejects.toBeInstanceOf(UlcSelfRegistrationNotFoundError);
  } finally { vi.useRealTimers(); }
});

it("AP13.2 resolves self and proxy audit names only for the authorized group without leaking IDs", async () => {
  const updatedAt = "2026-11-04T10:00:00Z";
  const names = vi.fn(async (_org:string,_group:string,_ids:string[]) =>
    new Map([[IDENTITY,"sport.user"]]));
  const service = createUlcSelfRegistrationService({
    actorNames:names,
    masterdata:{async readOrganizationSnapshot(){ return fixture(); }},
    sessions:{
      async readSession(){ return storedSession(); },
      async ensureScheduledSession(){ return storedSession(); },
      async saveRegistration(organizationId,sessionId,athleteId,intention,_revision,updatedByIdentityId){
        return {organizationId,sessionId,athleteId,intention,revision:4,updatedByIdentityId,updatedAt};
      },
    },
  });
  const input = {groupId:GROUP,sessionDate:DATE,intention:"attending" as const,expectedRevision:3};
  const own = await service.save(ORG,ACTOR,IDENTITY,input);
  const proxy = await service.saveProxy(ORG,ACTOR,IDENTITY,{...input,targetAthleteId:TARGET});
  for (const result of [own,proxy]) {
    expect(result).toMatchObject({updatedAt,actor:"sport.user"});
    expect(JSON.stringify(result)).not.toContain(IDENTITY);
  }
  expect(names.mock.calls).toEqual([[ORG,GROUP,[IDENTITY]],[ORG,GROUP,[IDENTITY]]]);
  names.mockResolvedValueOnce(new Map()).mockRejectedValueOnce(Error("lookup unavailable"));
  for (let i=0;i<2;i++) {
    await expect(service.save(ORG,ACTOR,IDENTITY,input)).resolves.toMatchObject({
      actor:"Benutzer nicht verfügbar",updatedAt,
    });
  }
});
