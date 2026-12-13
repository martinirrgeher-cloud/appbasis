import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import type { AthleteMasterdataSnapshot } from "@appbasis/athletes";
import {
  createUlcYouthAreaService,
  UlcYouthAreaMappingError,
} from "../worker/youth-area-service";
import { UlcU12NotFoundError } from "../worker/u12-service";

const ORGANIZATION = "verein-1";
const GROUP = "gruppe-kindertraining";
const DATE = "2026-12-15";

function organizationSnapshot({
  active = true,
  duplicate = false,
  groupName = "Kindertraining",
}: {
  active?: boolean;
  duplicate?: boolean;
  groupName?: string;
} = {}): AthleteMasterdataSnapshot {
  return {
    trainingGroups: [
      { id: GROUP, organizationId: ORGANIZATION,
        name: groupName, shortName: "KT",
        description: null, attendanceMode: "trainer_roll_call",
        isActive: active, sortOrder: 1 },
      { id: "gruppe-irrgeher", organizationId: ORGANIZATION,
        name: "Irrgeher", shortName: "IRG",
        description: null, attendanceMode: "trainer_roll_call",
        isActive: true, sortOrder: 2 },
      ...(duplicate ? [{
        id: "duplicate-kids", organizationId: ORGANIZATION,
        name: "kindertraining", shortName: "DUP",
        description: null, attendanceMode: "trainer_roll_call" as const,
        isActive: true, sortOrder: 3,
      }] : []),
    ],
    athletes: [
      { id: "kids-athlete", organizationId: ORGANIZATION,
        firstName: "Anna", lastName: "Kind", birthYear: 2017,
        notes: "Allergie", isActive: true },
      { id: "other-athlete", organizationId: ORGANIZATION,
        firstName: "Berta", lastName: "Andere", birthYear: 2016,
        notes: "nicht freigeben", isActive: true },
    ],
    athleteContacts: [
      { id: "contact-kids", organizationId: ORGANIZATION,
        athleteId: "kids-athlete", contactName: "Kontakt Kind",
        relationship: "Eltern", phone: "0123",
        isEmergency: true, priority: 1, notes: null },
      { id: "contact-other", organizationId: ORGANIZATION,
        athleteId: "other-athlete", contactName: "Fremder Kontakt",
        relationship: "Eltern", phone: "0000",
        isEmergency: true, priority: 1, notes: null },
    ],
    trainers: [],
    athleteGroupMemberships: [
      { organizationId: ORGANIZATION, athleteId: "kids-athlete",
        groupId: GROUP, startedOn: "2026-01-01", endedOn: null },
      { organizationId: ORGANIZATION, athleteId: "other-athlete",
        groupId: "gruppe-irrgeher", startedOn: "2026-01-01", endedOn: null },
    ],
    trainerGroupMemberships: [],
  };
}

function fixture(reader: (organizationId: string) => Promise<AthleteMasterdataSnapshot>) {
  const snapshotReads = vi.fn(reader);
  const legacyMapping = vi.fn(async () => {
    // Must never determine the Kindertraining group; legacy IRG mapping differs.
    return "gruppe-irrgeher";
  });
  const sessionReads = vi.fn(async () => null);
  const sessionWrites = vi.fn(async () => {
    throw new Error("read-only test: a session write is forbidden");
  });
  const service = createUlcYouthAreaService({
    area: "kindertraining",
    masterdata: { readOrganizationSnapshot: snapshotReads },
    sessions: { readSession: sessionReads, saveSession: sessionWrites },
    moduleGroups: { readGroupId: legacyMapping },
    categories: { async validateSessionContents() {} },
  });
  return { service, snapshotReads, legacyMapping, sessionReads, sessionWrites };
}

describe("ANW-05A: request-local single snapshot for Kids session GET", () => {
  it("uses exactly one fresh full organization read for both mapping and dated roster", async () => {
    const h = fixture(async (org) => {
      expect(org).toBe(ORGANIZATION);
      return organizationSnapshot();
    });
    const first = await h.service.readSnapshot(ORGANIZATION, GROUP, DATE);
    expect(h.snapshotReads).toHaveBeenCalledTimes(1);
    expect(h.legacyMapping).not.toHaveBeenCalled();
    expect(h.sessionReads).toHaveBeenCalledOnce();
    expect(h.sessionReads).toHaveBeenCalledWith(
      ORGANIZATION, "kindertraining", GROUP, DATE,
    );
    expect(first.group.id).toBe(GROUP);
    expect(first.sessionDate).toBe(DATE);
    expect(first.participants.map((p) => p.athleteId)).toEqual(["kids-athlete"]);
    expect(first.participants[0]?.contacts.map((c) => c.contactName))
      .toEqual(["Kontakt Kind"]);
    expect(JSON.stringify(first)).not.toContain("Fremder Kontakt");
    expect(JSON.stringify(first)).not.toContain("nicht freigeben");
    expect(h.sessionWrites).not.toHaveBeenCalled();

    // Separate HTTP requests must never share tenant-sensitive snapshots.
    await h.service.readSnapshot(ORGANIZATION, GROUP, "2026-12-22");
    expect(h.snapshotReads).toHaveBeenCalledTimes(2);
    expect(h.sessionReads).toHaveBeenCalledTimes(2);
  });

  it("keeps live group deactivation authoritative for the next request", async () => {
    let count = 0;
    const h = fixture(async () => organizationSnapshot({ active: ++count === 1 }));
    await expect(h.service.readSnapshot(ORGANIZATION, GROUP, DATE))
      .resolves.toMatchObject({ group: { id: GROUP } });
    await expect(h.service.readSnapshot(ORGANIZATION, GROUP, DATE))
      .rejects.toBeInstanceOf(UlcU12NotFoundError);
    expect(h.snapshotReads).toHaveBeenCalledTimes(2);
    expect(h.sessionReads).toHaveBeenCalledTimes(1);
    expect(h.legacyMapping).not.toHaveBeenCalled();
  });

  it("rejects foreign, unrelated, renamed and ambiguous Kindertraining groups", async () => {
    const good = fixture(async () => organizationSnapshot());
    for (const id of ["gruppe-irrgeher", "unbekannt"]) {
      await expect(good.service.readSnapshot(ORGANIZATION, id, DATE))
        .rejects.toBeInstanceOf(UlcU12NotFoundError);
    }
    await expect(good.service.readSnapshot("anderer-verein", GROUP, DATE))
      .rejects.toBeInstanceOf(UlcU12NotFoundError);
    expect(good.sessionReads).not.toHaveBeenCalled();

    const renamed = fixture(async () =>
      organizationSnapshot({ groupName: "Kindertraining Alt" }));
    await expect(renamed.service.readSnapshot(ORGANIZATION, GROUP, DATE))
      .rejects.toBeInstanceOf(UlcU12NotFoundError);
    expect(renamed.sessionReads).not.toHaveBeenCalled();

    const ambiguous = fixture(async () => organizationSnapshot({ duplicate: true }));
    await expect(ambiguous.service.readSnapshot(ORGANIZATION, GROUP, DATE))
      .rejects.toBeInstanceOf(UlcYouthAreaMappingError);
    expect(ambiguous.sessionReads).not.toHaveBeenCalled();
  });

  it("keeps concurrent requests isolated and does not cache their results", async () => {
    let releaseFirst!: (value: AthleteMasterdataSnapshot) => void;
    let reads = 0;
    const h = fixture(async () => {
      reads += 1;
      if (reads === 1) return new Promise<AthleteMasterdataSnapshot>((resolve) => {
        releaseFirst = resolve;
      });
      return organizationSnapshot({ active: false });
    });
    const first = h.service.readSnapshot(ORGANIZATION, GROUP, DATE);
    // Allow first request to reach the async group-snapshot reader.
    for (let i = 0; i < 10 && reads === 0; i++) await Promise.resolve();
    expect(reads).toBe(1);
    await expect(h.service.readSnapshot(ORGANIZATION, GROUP, DATE))
      .rejects.toBeInstanceOf(UlcU12NotFoundError);
    releaseFirst(organizationSnapshot());
    await expect(first).resolves.toMatchObject({ group: { id: GROUP } });
    expect(h.snapshotReads).toHaveBeenCalledTimes(2);
    expect(h.sessionReads).toHaveBeenCalledTimes(1);
  });

  it("does not bypass legacy U14 configured group mapping or its normal checks", async () => {
    const legacy = vi.fn(async () => "gruppe-u14");
    const read = vi.fn(async () => ({
      ...organizationSnapshot({ groupName: "U14" }),
      trainingGroups: [{
        ...organizationSnapshot().trainingGroups[0]!,
        name: "U14", id: "gruppe-u14", shortName: "U14",
      }],
    }));
    const service = createUlcYouthAreaService({
      area: "u14", masterdata: { readOrganizationSnapshot: read },
      sessions: {
        async readSession() { return null; },
        async saveSession() { throw new Error("no write"); },
      },
      moduleGroups: { readGroupId: legacy },
      categories: { async validateSessionContents() {} },
    });
    await expect(service.readSnapshot(ORGANIZATION, "gruppe-u14", DATE))
      .resolves.toMatchObject({ group: { id: "gruppe-u14" } });
    expect(legacy).toHaveBeenCalled();
    expect(read).toHaveBeenCalled();
  });

  it("preserves the HTTP controller's explicit scope fence and U14 group check", () => {
    const source = readFileSync(
      new URL("../worker/index.ts", import.meta.url), "utf8",
    );
    const handler = source.slice(source.indexOf("async function detailedYouthAreaResponse("));
    expect(handler).toContain("if (!groupAllowed(query.groupId) ||");
    expect(handler).toContain('(area === "u14" &&');
    expect(handler).toContain("!(await scopedGroups()).some((group) => group.id === query.groupId)");
    expect(handler).toContain("const snapshot = await service.readSnapshot(");
  });
});
