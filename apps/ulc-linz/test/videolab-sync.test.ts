import { describe, expect, it, vi } from "vitest";
import {
  parseVideoLabMeasurement,
  VideoLabValidationError,
  type VideoLabMeasurement,
  type PostgresUlcVideoLabRepository,
} from "../worker/videolab-postgres";
import {
  videoLabHttpResponse,
  videoLabPreflightResponse,
} from "../worker/videolab-http";

const valid: VideoLabMeasurement = {
  id: "run-123",
  athleteId: "athlete-123",
  discipline: "60 m",
  schemaId: "sprint60",
  schemaName: "60 m Sprint",
  recordedAt: "2026-12-14T16:00:00.000Z",
  recordedSource: "metadata",
  durationMs: 2000,
  revisionMs: 1765728000000,
  note: "",
  marks: [
    { id: "mark-start", type: "start", label: "Start", comment: "", videoMs: 1500, cumulativeMs: 0, segmentMs: 0 },
    { id: "mark-10m", type: "split", label: "10 m", comment: "", videoMs: 2000, cumulativeMs: 500, segmentMs: 500 },
    { id: "mark-finish", type: "finish", label: "Ziel", comment: "", videoMs: 3500, cumulativeMs: 2000, segmentMs: 1500 },
  ],
};

describe("VideoLab result contract", () => {
  it("accepts frame-derived cumulative and segment timings", () => {
    expect(parseVideoLabMeasurement(valid)).toEqual(valid);
  });
  it("rejects mismatched segment durations", () => {
    expect(() => parseVideoLabMeasurement({
      ...valid,
      marks: valid.marks.map((m, i) => i === 1 ? { ...m, segmentMs: 480 } : m),
    })).toThrow(VideoLabValidationError);
  });
  it("rejects reordered or forged video positions", () => {
    expect(() => parseVideoLabMeasurement({
      ...valid,
      marks: valid.marks.map((m, i) => i === 2 ? { ...m, videoMs: 1999 } : m),
    })).toThrow(VideoLabValidationError);
  });
  it("requires a real athlete id, discipline, completed run and valid ISO recording timestamp", () => {
    for (const altered of [
      { ...valid, athleteId: "" },
      { ...valid, discipline: "" },
      { ...valid, recordedAt: "2026-12-14" },
      { ...valid, marks: valid.marks.slice(0, 1) },
    ]) expect(() => parseVideoLabMeasurement(altered)).toThrow();
  });
});

describe("VideoLab endpoint isolation", () => {
  const url = new URL("https://ulc.example/api/modules/videolab/measurements");
  const repository = {
    authorize: vi.fn(async () => ({ organizationId: "club", identityId: "trainer" })),
    save: vi.fn(async () => true),
  } as unknown as PostgresUlcVideoLabRepository;
  const deps = {
    repository,
    authorize: vi.fn(async () => ({ organizationId: "club", canEdit: true })),
    currentIdentity: vi.fn(async () => ({ identity: { identityId: "trainer" } })),
    grantCanEdit: vi.fn(async () => true),
  };
  it("rejects unapproved preflight origins", () => {
    const response = videoLabPreflightResponse(new Request(url, {
      method: "OPTIONS",
      headers: { Origin: "https://evil.example", "Access-Control-Request-Method": "POST" },
    }), url);
    expect(response?.status).toBe(403);
  });
  it("requires a bearer token before writes", async () => {
    const response = await videoLabHttpResponse(new Request(url, {
      method: "POST",
      body: JSON.stringify(valid),
    }), url, deps);
    expect(response.status).toBe(401);
  });
  it("refuses expired or revoked grants", async () => {
    const revoked = {
      ...deps,
      repository: {
        authorize: vi.fn(async () => null),
      } as unknown as PostgresUlcVideoLabRepository,
    };
    const response = await videoLabHttpResponse(new Request(url, {
      method: "POST",
      headers: { Authorization: "Bearer " + "b".repeat(64), Origin: "https://holy-base-908c.martin-irrgeher.workers.dev" },
      body: JSON.stringify(valid),
    }), url, revoked);
    expect(response.status).toBe(401);
    expect(response.headers.get("Access-Control-Allow-Origin"))
      .toBe("https://holy-base-908c.martin-irrgeher.workers.dev");
  });

  it("blocks an already-paired device when the athlete edit grant is revoked", async () => {
    const response = await videoLabHttpResponse(new Request(url, {
      method: "POST",
      headers: { Authorization: "Bearer " + "b".repeat(64), Origin: "https://holy-base-908c.martin-irrgeher.workers.dev" },
      body: JSON.stringify(valid),
    }), url, { ...deps, grantCanEdit: vi.fn(async () => false) });
    expect(response.status).toBe(403);
    expect((await response.json() as { error: string }).error)
      .toBe("LINK_PERMISSION_REVOKED");
  });

  it("refuses unapproved origins even with a bearer token", async () => {
    const response = await videoLabHttpResponse(new Request(url, {
      method: "POST",
      headers: { Authorization: "Bearer " + "b".repeat(64), Origin: "https://foreign.example" },
      body: JSON.stringify(valid),
    }), url, deps);
    expect(response.status).toBe(403);
  });

  it("pairs a first-party authenticated editor with the correct organization", async () => {
    const linkRepo = {
      issueGrant: vi.fn(async () => ({
        token: "c".repeat(64),
        expiresAt: "2026-12-15T12:00:00.000Z",
      })),
    } as unknown as PostgresUlcVideoLabRepository;
    const linkUrl = new URL("https://ulc.example/api/modules/videolab/link");
    const response = await videoLabHttpResponse(new Request(linkUrl, { method: "POST" }), linkUrl, {
      ...deps,
      repository: linkRepo,
    });
    expect(response.status).toBe(200);
    const payload = await response.json() as { url: string };
    const fragment = new URLSearchParams(new URL(payload.url).hash.slice(1));
    expect(fragment.get("ulcSyncOrganization")).toBe("club");
    expect(fragment.get("ulcSyncApi")).toBe("https://ulc.example");
    expect(fragment.get("ulcSyncToken")).toBe("c".repeat(64));
  });

  it("allows explicit bearer-grant writes for a checked organization only", async () => {
    const response = await videoLabHttpResponse(new Request(url, {
      method: "POST",
      headers: { Authorization: "Bearer " + "a".repeat(64), Origin: "https://holy-base-908c.martin-irrgeher.workers.dev" },
      body: JSON.stringify(valid),
    }), url, deps);
    expect(response.status).toBe(200);
    expect((repository.save as ReturnType<typeof vi.fn>).mock.calls.at(-1)?.[0]).toBe("club");
  });
});
