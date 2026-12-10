import { describe, expect, it } from "vitest";
import { ULC_LINZ_APP_SCRIPT } from "../worker/ui";
import { ULC_PERFORMANCE_SCRIPT } from "../worker/performance-metrics";

type MetricRow = {
  group: string;
  calls: number;
  errors: number;
  meanMs: number;
  p50Ms: number;
  p95Ms: number;
};
type SafeReport = { version: number; scope: string; metrics: readonly MetricRow[] };
type MetricsClient = {
  now(): number;
  apiLabel(path: string, method?: string): string;
  navigationLabel(section: string): string;
  record(label: string, durationMs: number, failed?: boolean): void;
  reset(): void;
};
function mount() {
  let time = 0;
  const browser = {} as { ulcPerformanceReport(): SafeReport };
  const measure = { now: () => time };
  const api = new Function(
    "window",
    "performance",
    ULC_PERFORMANCE_SCRIPT + "\nreturn ulcPerf;",
  )(browser, measure) as MetricsClient;
  return { api, browser, tick: (ms: number) => { time += ms; } };
}

describe("ULC P01 browser latency baseline", () => {
  it("measures startup, navigation and request durations without changing the app workflow", () => {
    expect(ULC_LINZ_APP_SCRIPT).toContain(ULC_PERFORMANCE_SCRIPT);
    expect(ULC_LINZ_APP_SCRIPT).toContain('ulcPerf.record("startup.modules"');
    expect(ULC_LINZ_APP_SCRIPT).toContain("ulcPerf.navigationLabel(section)");
    expect(ULC_LINZ_APP_SCRIPT).toContain("ulcPerf.apiLabel(path, init.method)");
    expect(ULC_LINZ_APP_SCRIPT).toContain('ulcPerf.reset();\n    resetCountdown();');
    expect(() => new Function(ULC_LINZ_APP_SCRIPT)).not.toThrow();
  });

  it("reports bounded p50/p95 distributions for fixed, anonymized route groups", () => {
    const { api, browser, tick } = mount();
    const before = api.now();
    tick(42);
    api.record("startup.modules", api.now() - before);
    expect(api.apiLabel("/api/modules/kindertraining/session?sessionDate=2026-12-10&groupId=secret", "GET"))
      .toBe("api.get.kindertraining");
    expect(api.apiLabel("/api/modules/training-plans/abc?athleteId=private", "POST"))
      .toBe("api.write.training-plans");
    expect(api.navigationLabel("training-documentation")).toBe("nav.training-documentation");
    expect(api.navigationLabel("PRIVATE_ACCOUNT_IDENTIFIER")).toBe("nav.other");

    [12, 18, 30, 70].forEach((value, i) => {
      api.record("api.get.kindertraining", value, i === 3);
    });
    const report = browser.ulcPerformanceReport();
    expect(report.version).toBe(1);
    expect(report.metrics.find((row) => row.group === "startup.modules"))
      .toMatchObject({ calls: 1, p50Ms: 42, p95Ms: 42 });
    expect(report.metrics.find((row) => row.group === "api.get.kindertraining"))
      .toMatchObject({ calls: 4, errors: 1, meanMs: 32.5, p50Ms: 18, p95Ms: 70 });
    expect(Object.isFrozen(report)).toBe(true);
    expect(Object.isFrozen(report.metrics)).toBe(true);
  });

  it("drops user identifiers and never stores raw URLs, query strings, tokens or responses", () => {
    const { api, browser } = mount();
    const path = "/api/admin/users/private-account-422/access?token=secret&email=alice@example.net";
    api.record(api.apiLabel(path, "GET"), 16);
    api.record("api.get.private-account-422", 999);
    api.record("nav.secret", 100);
    api.record("startup.modules", Number.POSITIVE_INFINITY);
    api.record("startup.modules", -1);
    const report = browser.ulcPerformanceReport();
    const serialized = JSON.stringify(report);
    for (const forbidden of ["private-account-422", "token", "secret", "alice@example.net", "access?"]) {
      expect(serialized).not.toContain(forbidden);
    }
    expect(report.metrics).toEqual([
      { group: "api.get.users", calls: 1, errors: 0, meanMs: 16, p50Ms: 16, p95Ms: 16 },
    ]);
    expect(ULC_PERFORMANCE_SCRIPT).not.toMatch(
      /localStorage|sessionStorage|indexedDB|sendBeacon|XMLHttpRequest|fetch\(|console\.log|postMessage/,
    );
  });

  it("bounds its sample window and can clear all counters after sign-out", () => {
    const { api, browser } = mount();
    for (let i = 1; i <= 100; i++) api.record("api.get.u12", i);
    const [sample] = browser.ulcPerformanceReport().metrics;
    expect(sample).toMatchObject({
      group: "api.get.u12", calls: 100, p50Ms: 52, p95Ms: 96, meanMs: 50.5,
    });
    api.reset();
    expect(browser.ulcPerformanceReport().metrics).toEqual([]);
  });
});
