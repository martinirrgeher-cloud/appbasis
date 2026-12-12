import { describe, expect, it } from "vitest";
import {
  ulcB04ProductionTimingRequested,
  ulcB04ProductionTimingResponse,
  createGeneratedWorker,
} from "../worker/index";
import { createCanonicalUlcWorker } from "../worker/canonical-protected";
import { ULC_PERFORMANCE_SCRIPT } from "../worker/performance-metrics";

const PROD = "https://appbasis-ulc-linz-production.martin-irrgeher.workers.dev";
const STAGE = "https://appbasis-ulc-linz.martin-irrgeher.workers.dev";
const validEnv = Object.freeze({ APPBASIS_BASE_URL: PROD });
const requested = (path: string, method = "GET", env: unknown = validEnv, optIn = true) =>
  ulcB04ProductionTimingRequested(new Request(PROD + path, { method }), env, optIn);

describe("B04 isolated Production GET lifecycle timing preparation", () => {
  it("only observes five explicitly selected protected Production reads", () => {
    for (const path of [
      "/api/modules/kids/session?groupId=private&date=2026-12-12",
      "/api/modules/kindertraining/calendar?groupId=secret",
      "/api/modules/exercise-catalog",
      "/api/modules/training-plans",
      "/api/modules/countdown",
    ]) {
      expect(requested(path)).toBe(true);
    }
    for (const path of [
      "/api/auth/session", "/api/auth/sign-in", "/api/health",
      "/api/admin/users", "/api/modules/kindertraining/registration",
      "/api/modules/kids", "/api/modules/kids/session/more",
      "/api/modules/training-plans/secret-id",
    ]) {
      expect(requested(path)).toBe(false);
    }
    expect(requested("/api/modules/kids/session", "POST")).toBe(false);
    expect(requested("/api/modules/kids/session", "PUT")).toBe(false);
    expect(requested("/api/modules/kids/session", "GET", validEnv, false)).toBe(false);
  });

  it("rejects Stage, altered origins and Preview flags even with an explicit opt-in", () => {
    const path = "/api/modules/kids/session";
    expect(ulcB04ProductionTimingRequested(new Request(STAGE + path),
      { APPBASIS_BASE_URL: STAGE }, true)).toBe(false);
    expect(ulcB04ProductionTimingRequested(new Request(PROD + path),
      { APPBASIS_BASE_URL: STAGE }, true)).toBe(false);
    expect(ulcB04ProductionTimingRequested(new Request("https://example.com" + path),
      validEnv, true)).toBe(false);
    expect(requested(path, "GET", { ...validEnv,
      APPBASIS_RUNTIME_ENVIRONMENT: "generated-preview-ulc-linz" })).toBe(false);
    expect(requested(path, "GET", { ...validEnv,
      APPBASIS_GENERATED_APP_ID: "ulc-linz" })).toBe(false);
    expect(requested(path, "GET", { ...validEnv,
      APPBASIS_REGISTRATION_CALENDAR_V17: "enabled" })).toBe(false);
    expect(requested(path, "GET", null)).toBe(false);
  });

  it("publishes only fixed numeric phases on successful JSON without changing response", async () => {
    const raw = new Response(JSON.stringify({ value: "private-body" }), {
      status: 200, headers: {
        "content-type": "application/json",
        "x-content-type-options": "nosniff",
        "x-custom": "still-here",
      },
    });
    const output = ulcB04ProductionTimingResponse(raw, {
      initMs: 111.14, handlerMs: 234.23,
      finalizeMs: 6.05, totalMs: 351.42,
    });
    expect(output.status).toBe(200);
    expect(output.headers.get("server-timing")).toBe(
      "ulc_init;dur=111.1, ulc_handler;dur=234.2, " +
      "ulc_finalize;dur=6.1, ulc_total;dur=351.4",
    );
    expect(output.headers.get("cache-control")).toBe("private, no-store");
    expect(output.headers.get("x-custom")).toBe("still-here");
    expect(output.headers.get("x-content-type-options")).toBe("nosniff");
    expect(await output.json()).toEqual({ value: "private-body" });
    const header = output.headers.get("server-timing") || "";
    expect(header).not.toContain("private-body");
    expect(header).not.toContain("groupId");
    expect(header).not.toContain("sessionDate");
  });

  it("never adds timing on errors, denial, cookie setting or non-JSON", () => {
    const t = { initMs: 1, handlerMs: 2, finalizeMs: 3, totalMs: 6 };
    for (const status of [201, 204, 301, 400, 401, 403, 404, 409, 429, 500, 503]) {
      const response = new Response(null, { status });
      expect(ulcB04ProductionTimingResponse(response, t)).toBe(response);
    }
    const cookie = new Response("{}", { status: 200, headers: {
      "content-type": "application/json", "set-cookie": "session=private",
    } });
    expect(ulcB04ProductionTimingResponse(cookie, t)).toBe(cookie);
    const plain = new Response("hello", { status: 200 });
    expect(ulcB04ProductionTimingResponse(plain, t)).toBe(plain);
    const already = new Response("{}", { status: 200, headers: {
      "content-type": "application/json", "server-timing": "existing;dur=9",
    } });
    expect(ulcB04ProductionTimingResponse(already, t)).toBe(already);
  });

  it("preserves generic Worker defaults, and canonical entrypoint opt-in is compile-time only", () => {
    expect(createGeneratedWorker.toString()).toContain("enableProtectedProductionReadTiming");
    expect(createGeneratedWorker.toString()).toContain("generated-preview-ulc-linz");
    expect(createCanonicalUlcWorker.toString()).toContain(
      "enableProtectedProductionReadTiming: true",
    );
  });

  it("keeps all results anonymous, bounded, in-memory, and without SQL attribution", () => {
    const window = {} as { ulcPerformanceReport(): {
      scope: string; metrics: Array<{ group: string; calls: number; p95Ms: number }>;
    }};
    const perf = new Function("window", "performance", ULC_PERFORMANCE_SCRIPT +
      "\nreturn ulcPerf;")(window, { now: () => 10 }) as {
      recordStageTiming(path: string, header: string): void;
    };
    perf.recordStageTiming("/api/modules/kids/session?athleteId=private",
      "ulc_init;dur=120, ulc_handler;dur=230, " +
      "ulc_finalize;dur=5, ulc_total;dur=355");
    const report = window.ulcPerformanceReport();
    expect(report.scope).toContain("Production GET");
    expect(report.scope).toContain("no SQL");
    expect(report.metrics.find(x => x.group === "server.total.kids-session"))
      .toMatchObject({ calls: 1, p95Ms: 355 });
    expect(JSON.stringify(report)).not.toContain("athleteId");
    expect(JSON.stringify(report)).not.toContain("private");
    expect(ULC_PERFORMANCE_SCRIPT).not.toMatch(
      /localStorage|sessionStorage|indexedDB|sendBeacon|XMLHttpRequest|fetch\(|console\.log|postMessage/,
    );
  });
});
