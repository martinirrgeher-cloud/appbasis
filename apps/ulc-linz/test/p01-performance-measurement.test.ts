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
  record(label: string, durationMs: number, failed?: boolean, startedInGeneration?: number): void;
  reset(): void;
  epoch(): number;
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
    expect(ULC_LINZ_APP_SCRIPT).toContain("ulcPerf.navigationLabel(target)");
    expect(ULC_LINZ_APP_SCRIPT).toContain("const navStartedAt = typeof ulcPerf !==");
    const nav = ULC_LINZ_APP_SCRIPT.slice(
      ULC_LINZ_APP_SCRIPT.indexOf("async function navigateAppSection("),
      ULC_LINZ_APP_SCRIPT.indexOf("for (const control of document.querySelectorAll", ULC_LINZ_APP_SCRIPT.indexOf("async function navigateAppSection(")),
    );
    expect(nav).not.toContain("ulcPerf.now()");
    expect(ULC_LINZ_APP_SCRIPT).toContain('showAppSection("training-documentation")');
    expect(ULC_LINZ_APP_SCRIPT).toContain("ulcPerf.apiLabel(path, init.method)");
    expect(ULC_LINZ_APP_SCRIPT).toContain("const metricGeneration = ulcPerf.epoch()");
    expect(ULC_LINZ_APP_SCRIPT).toContain("false, metricGeneration");
    expect(ULC_LINZ_APP_SCRIPT).toContain('ulcPerf.reset();\n    resetCountdown();');
    expect(() => new Function(ULC_LINZ_APP_SCRIPT)).not.toThrow();
  });

  it("reports bounded p50/p95 distributions for fixed, anonymized route groups", () => {
    const { api, browser, tick } = mount();
    const before = api.now();
    tick(42);
    api.record("startup.modules", api.now() - before);
    expect(api.apiLabel("/api/modules/kindertraining/session?sessionDate=2026-12-10&groupId=secret", "GET"))
      .toBe("api.get.kindertraining-session");
    expect(api.apiLabel("/api/modules/training-plans/abc?athleteId=private", "POST"))
      .toBe("api.write.training-plans");
    expect(api.navigationLabel("training-documentation")).toBe("nav.training-documentation");
    expect(api.navigationLabel("PRIVATE_ACCOUNT_IDENTIFIER")).toBe("nav.other");

    [12, 18, 30, 70].forEach((value, i) => {
      api.record("api.get.kindertraining-session", value, i === 3);
    });
    const report = browser.ulcPerformanceReport();
    expect(report.version).toBe(1);
    expect(report.metrics.find((row) => row.group === "startup.modules"))
      .toMatchObject({ calls: 1, p50Ms: 42, p95Ms: 42 });
    expect(report.metrics.find((row) => row.group === "api.get.kindertraining-session"))
      .toMatchObject({ calls: 4, errors: 1, meanMs: 32.5, p50Ms: 18, p95Ms: 70 });
    expect(Object.isFrozen(report)).toBe(true);
    expect(Object.isFrozen(report.metrics)).toBe(true);
  });

  it("separates Stammdaten permission probes from full tenant snapshots without personal labels", () => {
    const { api, browser } = mount();
    const access = "/api/modules/athletes?session=hidden-identity";
    const snapshot = "/api/modules/athletes/masterdata?athleteId=private-athlete";
    expect(api.apiLabel(access, "GET")).toBe("api.get.masterdata-access");
    expect(api.apiLabel(snapshot, "GET")).toBe("api.get.masterdata-snapshot");
    expect(api.apiLabel("/api/modules/athletes/masterdata/contacts/private-id", "POST"))
      .toBe("api.write.masterdata");
    api.record(api.apiLabel(access, "GET"), 50);
    api.record(api.apiLabel(snapshot, "GET"), 350);
    const report = browser.ulcPerformanceReport();
    expect(report.metrics).toEqual([
      { group: "api.get.masterdata-access", calls: 1, errors: 0,
        meanMs: 50, p50Ms: 50, p95Ms: 50 },
      { group: "api.get.masterdata-snapshot", calls: 1, errors: 0,
        meanMs: 350, p50Ms: 350, p95Ms: 350 },
    ]);
    expect(JSON.stringify(report)).not.toMatch(/hidden-identity|private-athlete|private-id/);
  });

  it("measures cold versus warm Stammdaten views with session-safe fixed labels", () => {
    const { api, browser } = mount();
    const before = api.epoch();
    api.record("interaction.masterdata-cold-visible", 420, false, before);
    api.record("interaction.masterdata-warm-visible", 8, false, before);
    api.record("interaction.masterdata-cold-visible.private-athlete", 500);
    const report = browser.ulcPerformanceReport();
    expect(report.metrics).toEqual([
      { group: "interaction.masterdata-cold-visible", calls: 1, errors: 0,
        meanMs: 420, p50Ms: 420, p95Ms: 420 },
      { group: "interaction.masterdata-warm-visible", calls: 1, errors: 0,
        meanMs: 8, p50Ms: 8, p95Ms: 8 },
    ]);
    api.reset();
    api.record("interaction.masterdata-cold-visible", 100, false, before);
    expect(browser.ulcPerformanceReport().metrics).toEqual([]);
  });

  it("measures complete Kids day interactions with an anonymous fixed label", () => {
    const { api, browser, tick } = mount();
    const started = api.now();
    tick(2500);
    api.record("interaction.kids-day-visible", api.now() - started);
    api.record("interaction.private-group-identifier", 100);
    expect(browser.ulcPerformanceReport().metrics).toEqual([
      { group: "interaction.kids-day-visible", calls: 1, errors: 0,
        meanMs: 2500, p50Ms: 2500, p95Ms: 2500 },
    ]);
  });

  it("uses P05's six distinct and anonymous exact endpoint labels without leaking IDs", () => {
    const { api, browser } = mount();
    const routes: [string, string][] = [
      ["/api/modules/kids/session", "kids-session"],
      ["/api/modules/youth-categories", "youth-categories"],
      ["/api/modules/kindertraining/calendar", "kindertraining-calendar"],
      ["/api/modules/kindertraining/session", "kindertraining-session"],
      ["/api/modules/kindertraining/sessions", "kindertraining-week"],
      ["/api/modules/kindertraining/registration", "kindertraining-registration"],
      ["/api/modules/kindertraining/registration/proxy", "kindertraining-registration"],
    ];
    routes.forEach(([path, label], index) => {
      const decorated = path + "?groupId=private-athlete-" + index + "&token=hidden";
      expect(api.apiLabel(decorated, "GET")).toBe("api.get." + label);
      api.record(api.apiLabel(decorated, "GET"), index + 10, index === 6);
    });
    // Unknown suffixes are still grouped by the existing module fallback.
    expect(api.apiLabel("/api/modules/kindertraining/unknown?key=private", "GET"))
      .toBe("api.get.kindertraining");
    expect(api.apiLabel("/api/modules/kids/session/unknown?key=private", "GET"))
      .toBe("api.get.kids");
    expect(api.apiLabel("/api/modules/kindertraining/session?groupId=private", "POST"))
      .toBe("api.write.kindertraining-session");
    const report = browser.ulcPerformanceReport();
    expect(report.metrics.find(row => row.group === "api.get.kindertraining-registration"))
      .toMatchObject({ calls: 2, errors: 1 });
    expect(report.metrics).toHaveLength(6);
    for (const forbidden of ["private-athlete", "token", "hidden", "groupId", "?"]) {
      expect(JSON.stringify(report)).not.toContain(forbidden);
    }
    api.record("api.get.private-athlete", 20);
    expect(browser.ulcPerformanceReport().metrics).toEqual(report.metrics);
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

  it("shows a read-only mobile report only in the authenticated app and copies safe aggregates", async () => {
    const { ULC_LINZ_APP_HTML, ULC_LINZ_APP_CSS } = await import("../worker/ui");
    const app = ULC_LINZ_APP_HTML.slice(ULC_LINZ_APP_HTML.indexOf('id="app-view"'));
    expect(app).toContain('id="app-performance-open"');
    expect(app).toContain('id="app-performance-dialog"');
    expect(app).toContain('id="app-performance-output" rows="12" readonly');
    expect(ULC_LINZ_APP_CSS).toContain("#app-performance-dialog { width: min(94vw, 42rem)");

    const start = ULC_LINZ_APP_SCRIPT.indexOf("// Local, read-only operator diagnostics");
    const end = ULC_LINZ_APP_SCRIPT.indexOf("// Browser installation:", start);
    expect(start).toBeGreaterThan(0);
    expect(end).toBeGreaterThan(start);
    const script = ULC_LINZ_APP_SCRIPT.slice(start, end);
    expect(script).not.toMatch(/fetch\(|localStorage|sessionStorage|sendBeacon|method: "POST"/);

    const events = new Map<string, () => void | Promise<void>>();
    const dialog = { open: false, showModal() { this.open = true; }, close() { this.open = false; } };
    const output = { value: "", focus() {}, select() {} };
    const button = (key: string) => ({
      addEventListener: (type: string, handler: () => void | Promise<void>) =>
        events.set(key + ":" + type, handler),
    });
    const report = () => ({
      version: 1, metrics: [{ group: "api.get.training-plans", calls: 2, p95Ms: 99 }],
    });
    const copyCalls: string[] = [];
    const document = {
      querySelector: (selector: string) => ({
        "#app-performance-dialog": dialog,
        "#app-performance-output": output,
        "#app-view": { hidden: false },
        "#app-performance-open": button("open"),
        "#app-performance-close": button("close"),
        "#app-performance-copy": button("copy"),
      } as Record<string, unknown>)[selector],
    };
    new Function("document", "window", "navigator", script)(
      document, { ulcPerformanceReport: report },
      { clipboard: { writeText: async (value: string) => { copyCalls.push(value); } } },
    );
    events.get("open:click")?.();
    expect(dialog.open).toBe(true);
    expect(JSON.parse(output.value)).toEqual(report());
    await events.get("copy:click")?.();
    expect(copyCalls).toEqual([output.value]);
    events.get("close:click")?.();
    expect(dialog.open).toBe(false);
  });

  it("does not revive an old request's measurements across logout or session change", () => {
    const { api, browser, tick } = mount();
    const previousEpoch = api.epoch();
    const started = api.now();
    tick(10);
    api.record("api.get.auth", 10, false, previousEpoch);
    api.reset();
    tick(30);
    api.record("api.get.training-plans", api.now() - started, false, previousEpoch);
    api.record("api.write.training-documentation", api.now() - started, true, previousEpoch);
    expect(browser.ulcPerformanceReport().metrics).toEqual([]);
    expect(api.epoch()).toBe(previousEpoch + 1);
    api.record("api.get.training-plans", 7, false, api.epoch());
    expect(browser.ulcPerformanceReport().metrics).toEqual([
      { group: "api.get.training-plans", calls: 1, errors: 0, meanMs: 7, p50Ms: 7, p95Ms: 7 },
    ]);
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
  it("B13 coalesces only simultaneously pending identical plain module GETs", async () => {
    const { api, browser } = mount();
    const begin = ULC_LINZ_APP_SCRIPT.indexOf("const ulcPendingModuleGetRequests = new Map();");
    const end = ULC_LINZ_APP_SCRIPT.indexOf("// Local, read-only operator diagnostics", begin);
    expect(begin).toBeGreaterThan(0);
    expect(end).toBeGreaterThan(begin);
    const requestSource = ULC_LINZ_APP_SCRIPT.slice(begin, end);
    const inFlight: Array<{ path: string; resolve: (value: Response) => void; reject: (error: Error) => void }> = [];
    const mockFetch = (path: string) => new Promise<Response>((resolve, reject) => {
      inFlight.push({ path, resolve, reject });
    });
    const requestJson = new Function("ulcPerf", "fetch", "Headers",
      requestSource + "\nreturn requestJson;",
    )(api, mockFetch, Headers) as (path: string, init?: RequestInit) => Promise<Record<string, unknown>>;
    const path = "/api/modules/kindertraining/calendar?weekStart=2026-12-07";
    const a = requestJson(path);
    const b = requestJson(path, { method: "GET" });
    expect(inFlight).toHaveLength(1);
    inFlight[0]!.resolve(new Response(JSON.stringify({ entries: [1, 2] }), {
      headers: { "content-type": "application/json" },
    }));
    const [first, second] = await Promise.all([a, b]);
    expect(first).toEqual({ entries: [1, 2] });
    expect(second).toEqual(first);
    expect(second).not.toBe(first); // clone+parse must not share a mutable object
    expect(browser.ulcPerformanceReport().metrics.find(x => x.group === "api.get.kindertraining-calendar")?.calls).toBe(2);

    // Re-opening the same URL after settlement is a NEW authenticated request,
    // never a persisted response cache.
    const reloaded = requestJson(path);
    expect(inFlight).toHaveLength(2);
    inFlight[1]!.resolve(new Response(JSON.stringify({ entries: [3] }), {
      headers: { "content-type": "application/json" },
    }));
    expect(await reloaded).toEqual({ entries: [3] });
  });

  it("B13 never shares writes, custom GETs, auth calls or another session epoch", async () => {
    const { api } = mount();
    const source = ULC_LINZ_APP_SCRIPT;
    const begin = source.indexOf("const ulcPendingModuleGetRequests = new Map();");
    const end = source.indexOf("// Local, read-only operator diagnostics", begin);
    const inFlight: Array<{ resolve: (response: Response) => void; reject: (error: Error) => void }> = [];
    const mockFetch = () => new Promise<Response>((resolve, reject) => inFlight.push({ resolve, reject }));
    const requestJson = new Function("ulcPerf", "fetch", "Headers",
      source.slice(begin, end) + "\nreturn requestJson;",
    )(api, mockFetch, Headers) as (path: string, init?: RequestInit) => Promise<unknown>;
    const path = "/api/modules/training-plans";
    const a = requestJson(path);
    api.reset(); // end of authenticated session; old in-flight read must not carry over
    const b = requestJson(path);
    const c = requestJson(path, { headers: { "x-test": "private" } });
    const d = requestJson(path, { method: "POST", body: "{}" });
    const e = requestJson(path, { method: "POST", body: "{}" });
    const f = requestJson("/api/auth/session");
    const g = requestJson("/api/auth/session");
    expect(inFlight).toHaveLength(7);
    for (const pending of inFlight) {
      pending.resolve(new Response(JSON.stringify({ ok: true }), {
        headers: { "content-type": "application/json" },
      }));
    }
    await Promise.all([a, b, c, d, e, f, g]);

    const failing = requestJson(path);
    const identicalFailing = requestJson(path);
    expect(inFlight).toHaveLength(8);
    inFlight[7]!.reject(new Error("temporary network error"));
    await expect(failing).rejects.toMatchObject({ status: 0 });
    await expect(identicalFailing).rejects.toMatchObject({ status: 0 });
    const retry = requestJson(path);
    expect(inFlight).toHaveLength(9);
    inFlight[8]!.resolve(new Response(JSON.stringify({ retried: true }), {
      headers: { "content-type": "application/json" },
    }));
    expect(await retry).toEqual({ retried: true });
  });

});
