import { gzipSync } from "node:zlib";
import { describe, expect, it, vi } from "vitest";
import {
  ULC_LINZ_APP_CORE_CSS, ULC_LINZ_APP_CSS, ULC_LINZ_APP_SCRIPT,
  ULC_LINZ_DEFERRED_CSS, ULC_LINZ_DEFERRED_CSS_CHUNKS, ULC_LINZ_DEFERRED_CSS_ASSETS,
  ULC_LINZ_STATIC_ASSETS, generatedUiResponse,
} from "../worker/ui";
import { ULC_TRAINING_PAGE_HEADER_CSS } from "../worker/design-system";
import { ULC_U12_CSS } from "../worker/u12-ui";
import { ULC_U14_CSS, ULC_KIDS_CSS } from "../worker/youth-attendance-ui";

const base = "https://appbasis-ulc-linz-production.martin-irrgeher.workers.dev";
const fetchAsset = (path: string, method = "GET") =>
  generatedUiResponse(new Request(base + path, { method }));

function makeViewStyleLoader() {
  const start = ULC_LINZ_APP_SCRIPT.indexOf("const ulcDeferredStylePaths = ");
  const end = ULC_LINZ_APP_SCRIPT.indexOf("\nconst elements = {", start);
  expect(start).toBeGreaterThan(-1);
  expect(end).toBeGreaterThan(start);
  const links: Array<{
    rel: string; href: string; listeners: Record<string, () => void>; remove: ReturnType<typeof vi.fn>;
  }> = [];
  const targets = new Map<string, {
    setAttribute: ReturnType<typeof vi.fn>; removeAttribute: ReturnType<typeof vi.fn>;
  }>();
  const doc = {
    createElement() {
      return {
        rel: "", href: "", listeners: {} as Record<string, () => void>,
        remove: vi.fn(),
        addEventListener(type: string, handler: () => void) { this.listeners[type] = handler; },
      };
    },
    head: { appendChild(link: (typeof links)[number]) { links.push(link); } },
    querySelector(selector: string) {
      const key = selector.match(/data-app-section="([^"]+)"/)?.[1];
      if (!key) return null;
      if (!targets.has(key)) targets.set(key, { setAttribute: vi.fn(), removeAttribute: vi.fn() });
      return targets.get(key);
    },
  };
  const showMessage = vi.fn();
  const build = new Function("document", "elements", "showMessage",
    ULC_LINZ_APP_SCRIPT.slice(start, end) + "\nreturn {ulcPrepareViewStyles, ulcWarmViewStyles};");
  const api = build(doc, { appSessionMessage: {} }, showMessage) as {
    ulcPrepareViewStyles(section: string): void;
    ulcWarmViewStyles(section: string): void;
  };
  return { ...api, links, targets, showMessage };
}

describe("B06 modular CSS without feature loss", () => {
  it("reduces initial stylesheet bytes while preserving every original rule in the legacy alias", async () => {
    const initial = fetchAsset(ULC_LINZ_STATIC_ASSETS.css);
    const legacy = fetchAsset("/app.css");
    expect(initial?.status).toBe(200);
    expect(await initial?.text()).toBe(ULC_LINZ_APP_CORE_CSS);
    expect(await legacy?.text()).toBe(ULC_LINZ_APP_CSS);
    const deferred = Object.values(ULC_LINZ_DEFERRED_CSS).reduce((sum, css) => sum + css.length, 0);
    const saved = ULC_LINZ_APP_CSS.length - ULC_LINZ_APP_CORE_CSS.length;
    expect(saved).toBeGreaterThan(100_000);
    expect(saved).toBeGreaterThan(ULC_LINZ_APP_CSS.length * 0.4);
    expect(saved).toBeLessThan(deferred);
    for (const key of ["catalog", "training", "users", "youth"] as const) {
      const marker = "/* ulc-b06-css-slot-" + key + "-do-not-remove */";
      expect(ULC_LINZ_APP_CORE_CSS.split(marker)).toHaveLength(2);
      expect(ULC_LINZ_APP_CSS).not.toContain(marker);
      expect(ULC_LINZ_DEFERRED_CSS[key].length).toBeGreaterThan(1000);
    }
    expect(ULC_LINZ_APP_CSS).toContain(ULC_U12_CSS);
    expect(ULC_LINZ_APP_CSS).toContain(ULC_U14_CSS);
    expect(ULC_LINZ_APP_CSS).toContain(ULC_KIDS_CSS);
    expect(ULC_LINZ_APP_CORE_CSS).not.toContain(ULC_U12_CSS);
    expect(ULC_LINZ_APP_CORE_CSS).not.toContain(ULC_KIDS_CSS);
    expect(ULC_LINZ_APP_CORE_CSS).toContain(".app-nav__link.is-active");
    expect(ULC_LINZ_APP_CORE_CSS).toContain("data-css-pending");
    expect(legacy?.headers.get("cache-control")).toBe("no-store");
  });

  it("serves four immutable fingerprinted style chunks with exact CSS bytes and no API impact", async () => {
    const allPaths = Object.values(ULC_LINZ_DEFERRED_CSS_ASSETS);
    expect(new Set(allPaths).size).toBe(4);
    for (const key of ["catalog", "training", "users", "youth"] as const) {
      const path = ULC_LINZ_DEFERRED_CSS_ASSETS[key];
      expect(path).toMatch(new RegExp("^/assets/ulc-css-" + key + "-[a-z0-9-]+\\.css$"));
      const response = fetchAsset(path);
      expect(response?.status).toBe(200);
      expect(response?.headers.get("content-type")).toContain("text/css");
      expect(response?.headers.get("cache-control")).toContain("immutable");
      expect(response?.headers.get("x-content-type-options")).toBe("nosniff");
      expect(response?.headers.get("set-cookie")).toBeNull();
      expect(await response?.text()).toBe(ULC_LINZ_DEFERRED_CSS_CHUNKS[key]);
      expect((await fetchAsset(path, "HEAD")?.text())).toBe("");
      expect(fetchAsset(path, "POST")).toBeNull();
      expect(fetchAsset(path + "-wrong")).toBeNull();
    }
    expect(fetchAsset("/api/modules/kids/session")).toBeNull();
    const html = await fetchAsset("/")!.text();
    expect(html).toContain(ULC_LINZ_STATIC_ASSETS.css);
    expect(html).not.toContain(ULC_LINZ_DEFERRED_CSS_ASSETS.youth);
    expect(html).not.toContain("/app.css");
  });

  it("loads no feature CSS on home, one shared youth chunk on demand, without duplicate requests", async () => {
    const app = makeViewStyleLoader();
    app.ulcPrepareViewStyles("home");
    app.ulcPrepareViewStyles("registration");
    expect(app.links).toHaveLength(0);
    app.ulcPrepareViewStyles("kids");
    app.ulcPrepareViewStyles("u12");
    expect(app.links).toHaveLength(1);
    expect(app.links[0]?.href).toBe(ULC_LINZ_DEFERRED_CSS_ASSETS.youth);
    expect(app.targets.get("kids")?.setAttribute).toHaveBeenCalledWith("data-css-pending", "true");
    app.links[0]?.listeners.load?.();
    await vi.waitFor(() => {
      expect(app.targets.get("kids")?.removeAttribute).toHaveBeenCalledWith("data-css-pending");
      expect(app.targets.get("u12")?.removeAttribute).toHaveBeenCalledWith("data-css-pending");
    });
    app.ulcPrepareViewStyles("u14");
    expect(app.links).toHaveLength(1);
    expect(app.showMessage).not.toHaveBeenCalled();
  });

  it("loads catalog and training together and keeps a full no-store CSS fallback on failed chunks", async () => {
    const app = makeViewStyleLoader();
    app.ulcPrepareViewStyles("training-plans");
    expect(app.links.map(x => x.href)).toEqual([
      ULC_LINZ_DEFERRED_CSS_ASSETS.catalog,
      ULC_LINZ_DEFERRED_CSS_ASSETS.training,
    ]);
    app.links[0]?.listeners.error?.();
    app.links[1]?.listeners.load?.();
    await vi.waitFor(() => expect(app.links).toHaveLength(3));
    expect(app.links[2]?.href).toBe("/app.css");
    app.links[2]?.listeners.load?.();
    await vi.waitFor(() => expect(app.targets.get("training-plans")?.removeAttribute)
      .toHaveBeenCalledWith("data-css-pending"));
    expect(app.showMessage).not.toHaveBeenCalled();
    app.ulcPrepareViewStyles("users");
    expect(app.links).toHaveLength(3);
  });

  it("preserves original mobile page-header precedence after loading heavy feature CSS", () => {
    for (const key of ["catalog", "training"] as const) {
      expect(ULC_LINZ_DEFERRED_CSS_CHUNKS[key].endsWith(ULC_TRAINING_PAGE_HEADER_CSS))
        .toBe(true);
      expect(ULC_LINZ_DEFERRED_CSS_CHUNKS[key]).toContain(".ab-training-page-header");
    }
    // The full old stylesheet contains the shared override once in its original place.
    expect(ULC_LINZ_APP_CSS.split(ULC_TRAINING_PAGE_HEADER_CSS)).toHaveLength(2);
  });

  it("clears a stale pending view after double failure once shared CSS is later available", async () => {
    const app = makeViewStyleLoader();
    app.ulcPrepareViewStyles("kids");
    expect(app.links).toHaveLength(1);
    app.links[0]?.listeners.error?.();
    await vi.waitFor(() => expect(app.links).toHaveLength(2));
    expect(app.links[1]?.href).toBe("/app.css");
    app.links[1]?.listeners.error?.();
    await vi.waitFor(() => expect(app.showMessage).toHaveBeenCalledOnce());
    expect(app.targets.get("kids")?.removeAttribute).not.toHaveBeenCalledWith("data-css-pending");
    app.ulcPrepareViewStyles("u12");
    expect(app.links).toHaveLength(3);
    app.links[2]?.listeners.load?.();
    await vi.waitFor(() => expect(app.targets.get("u12")?.removeAttribute)
      .toHaveBeenCalledWith("data-css-pending"));
    app.ulcPrepareViewStyles("kids");
    expect(app.targets.get("kids")?.removeAttribute).toHaveBeenCalledWith("data-css-pending");
    expect(app.links).toHaveLength(3);
  });
  it("retains synchronous P07 navigation and all existing module JS/HTML", () => {
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      'if (typeof ulcPrepareViewStyles === "function") ulcPrepareViewStyles(section);');
    expect(ULC_LINZ_APP_SCRIPT).toContain("showAppSection(section);");
    expect(ULC_LINZ_APP_SCRIPT).not.toContain("await ulcEnsureViewStyles(section)");
    expect(ULC_LINZ_APP_SCRIPT).toContain("backgroundFlushAttendanceOnLeave");
    expect(ULC_LINZ_APP_SCRIPT).toContain("scheduleU12AutoSave");
    expect(ULC_LINZ_APP_SCRIPT).toContain("scheduleKidsAutoSave");
    expect(() => new Function(ULC_LINZ_APP_SCRIPT)).not.toThrow();
  });

  it("F2 shares the pending stylesheet fetch between intent and navigation", async () => {
    const app = makeViewStyleLoader();
    app.ulcWarmViewStyles("home");
    app.ulcWarmViewStyles("registration");
    app.ulcWarmViewStyles("attendance");
    expect(app.links).toHaveLength(0);
    app.ulcWarmViewStyles("training-plans");
    app.ulcWarmViewStyles("training-blocks");
    expect(app.links.map(link => link.href)).toEqual([
      ULC_LINZ_DEFERRED_CSS_ASSETS.catalog, ULC_LINZ_DEFERRED_CSS_ASSETS.training,
    ]);
    app.ulcPrepareViewStyles("training-plans");
    expect(app.links).toHaveLength(2);
    app.links[0]?.listeners.load?.();
    app.links[1]?.listeners.load?.();
    await vi.waitFor(() => expect(app.targets.get("training-plans")?.removeAttribute)
      .toHaveBeenCalledWith("data-css-pending"));
    app.ulcPrepareViewStyles("training-blocks");
    expect(app.links).toHaveLength(2);
  });

  it("F2 retries failed speculative prefetch through existing navigation", async () => {
    const app = makeViewStyleLoader();
    app.ulcWarmViewStyles("kids");
    expect(app.links).toHaveLength(1);
    app.links[0]?.listeners.error?.();
    await vi.waitFor(() => expect(app.links[0]?.remove).toHaveBeenCalledOnce());
    expect(app.showMessage).not.toHaveBeenCalled();
    app.ulcPrepareViewStyles("kids");
    expect(app.links).toHaveLength(2);
    app.links[1]?.listeners.load?.();
    await vi.waitFor(() => expect(app.targets.get("kids")?.removeAttribute)
      .toHaveBeenCalledWith("data-css-pending"));
  });

  it("F2 intent listeners stay outside the autosave navigation harness and only warm enabled destinations", () => {
    const start = ULC_LINZ_APP_SCRIPT.indexOf("function ulcWarmControlStyles(event) {");
    const last = 'elements.appView?.addEventListener("pointerdown", ulcWarmControlStyles, { passive: true });';
    const end = ULC_LINZ_APP_SCRIPT.indexOf(last, start) + last.length;
    expect(start).toBeGreaterThan(ULC_LINZ_APP_SCRIPT.indexOf(
      '\nfor (const control of document.querySelectorAll("[data-nav-view]"))',
      ULC_LINZ_APP_SCRIPT.indexOf("const backgroundAttendanceSaves = new Map();")));
    expect(end).toBeGreaterThan(start);
    const listeners = new Map<string, (event: unknown) => void>();
    const appView = {
      hidden: true,
      addEventListener(type: string, handler: (event: unknown) => void) {
        listeners.set(type, handler);
      },
    };
    const warm = vi.fn();
    new Function("elements", "ulcWarmViewStyles",
      ULC_LINZ_APP_SCRIPT.slice(start, end))({ appView }, warm);
    expect([...listeners.keys()]).toEqual(["pointerover", "focusin", "pointerdown"]);
    let ancestorHidden = false;
    const control = {
      disabled: false, hidden: false, dataset: { navView: "training-plans" },
      closest(selector: string) { return selector === "[hidden]" ? (ancestorHidden ? this : null) : this; },
    };
    const send = (type: string, extra = {}) => listeners.get(type)!({ type, target: control, ...extra });
    send("focusin");
    appView.hidden = false;
    send("pointerover", { pointerType: "touch" });
    send("pointerdown", { button: 2 });
    control.disabled = true;
    send("focusin");
    control.disabled = false;
    ancestorHidden = true;
    send("focusin");
    ancestorHidden = false;
    expect(warm).not.toHaveBeenCalled();
    send("pointerover", { pointerType: "mouse" });
    send("focusin");
    send("pointerdown", { button: 0, isPrimary: true });
    expect(warm.mock.calls).toEqual([
      ["training-plans"], ["training-plans"], ["training-plans"],
    ]);
    control.dataset.navView = "attendance";
    send("focusin");
    expect(warm).toHaveBeenCalledTimes(3);
  });
  it("F2 batches synchronous startup navigation resets and keeps asynchronous permission refresh immediate", async () => {
    const source = ULC_LINZ_APP_SCRIPT;
    const start = source.indexOf("let ulcBootstrapNavigationBatch = false;");
    const end = source.indexOf("async function bootstrapSelfRegistration()", start);
    const navigationStart = source.indexOf("function refreshAppNavigation() {");
    const guardEnd = source.indexOf("  const fixedSections", navigationStart);
    expect(start).toBeGreaterThan(0);
    expect(end).toBeGreaterThan(start);
    expect(guardEnd).toBeGreaterThan(navigationStart);
    const acceptEnd = source.indexOf("\n}\n", source.indexOf("async function acceptSession(next)", start)) + 2;
    const accept = source.slice(start, acceptEnd);
    const guard = source.slice(navigationStart, guardEnd) + "draw(); }";
    const bootstraps = ["Countdown", "Masterdata", "VideoLabStatistics", "UserAdmin",
      "SelfRegistration", "Kindertraining", "U12", "U14", "Kids", "ExerciseCatalog",
      "TrainingBlocks", "TrainingPlans", "TrainingDocumentation"];
    // The production UI now opens AP15 only after the async user-admin
    // bootstrap has established readiness. Simulate both permission outcomes.
    for (const adminReady of [false, true]) {
      const draw = vi.fn();
      const updateDependency = vi.fn();
      const document = { dispatchEvent: vi.fn() };
      const started: string[] = [];
      const releases: Array<() => void> = [];
      const build = new Function("draw", "started", "releases", "updateDependency", "document", "adminReady",
        accept + "\n" + guard + "\n" +
        "let userAdminReady = false; function setTrainingPlanSessionIdentity() {} function showView() {} function showAppSection() {} " +
        "const elements = {}; const ulcPerf = { now: () => 0, record() {} }; " +
        "function refreshTrainingBlockCatalogDependency() { updateDependency(); } " +
        bootstraps.map(name => "function bootstrap" + name + "() { started.push('" + name +
          "'); refreshAppNavigation(); return new Promise(resolve => releases.push(() => { " +
          (name === "UserAdmin" ? "userAdminReady=adminReady; " : "") +
          "refreshAppNavigation(); resolve(); })); }").join("\n") +
        "\nreturn acceptSession;");
      const login = build(draw, started, releases, updateDependency, document, adminReady) as (next: unknown) => Promise<void>;
      const pending = login({ identity: { identityId: "test" } });
      expect(started).toEqual(bootstraps);
      expect(draw).toHaveBeenCalledTimes(1);
      expect(updateDependency).not.toHaveBeenCalled();
      expect(document.dispatchEvent).not.toHaveBeenCalled();
      releases[0]!();
      expect(draw).toHaveBeenCalledTimes(2);
      for (const release of releases.slice(1)) release();
      await pending;
      expect(draw).toHaveBeenCalledTimes(14);
      expect(updateDependency).toHaveBeenCalledOnce();
      expect(document.dispatchEvent.mock.calls.map(call=>call[0]?.type)).toEqual(
        adminReady ? ["ulc-ap15-home-open"] : [],
      );
    }
  });

  it("F2 reports actual fingerprinted initial asset sizes without external services", async () => {
    const js = await fetchAsset(ULC_LINZ_STATIC_ASSETS.js)!.text();
    const css = await fetchAsset(ULC_LINZ_STATIC_ASSETS.css)!.text();
    const html = await fetchAsset("/")!.text();
    expect(js).toBe(ULC_LINZ_APP_SCRIPT);
    expect(css).toBe(ULC_LINZ_APP_CORE_CSS);
    expect(html).toContain(ULC_LINZ_STATIC_ASSETS.js);
    const bytes = (value: string) => Buffer.byteLength(value, "utf8");
    console.info("F2_INITIAL_ASSETS", JSON.stringify({
      jsUtf8Bytes: bytes(js), jsGzipBytes: gzipSync(js).length,
      cssUtf8Bytes: bytes(css), cssGzipBytes: gzipSync(css).length,
      htmlUtf8Bytes: bytes(html), htmlGzipBytes: gzipSync(html).length,
    }));
  });

});
