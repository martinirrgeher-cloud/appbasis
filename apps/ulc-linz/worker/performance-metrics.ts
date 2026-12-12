/**
 * P01: local, privacy-preserving ULC latency sampling.
 *
 * Kept inside the existing browser bundle; it has no network sender, persistent
 * storage, cookies, user IDs, query strings, request bodies or raw URLs.
 * All timings are approximate browser wall-clock measurements, NOT server SQL time.
 * P50/P95 use a bounded window of the last 96 samples for each fixed group.
 */
export const ULC_PERFORMANCE_SCRIPT = `
const ulcPerf = (() => {
  const SAMPLE_LIMIT = 96;
  const buckets = new Map();
  let generation = 0;
  const moduleNames = new Set([
    "home", "countdown", "masterdata", "masterdata-access", "masterdata-snapshot",
    "masterdata-cold-visible", "masterdata-warm-visible", "users", "registration",
    "kindertraining", "u12", "u14", "kids", "exercise-catalog",
    "training-blocks", "training-plans", "training-documentation",
    "auth", "other",
    "kids-session", "youth-categories", "kids-day-visible",
    "kindertraining-calendar", "kindertraining-session",
    "kindertraining-week", "kindertraining-registration",
  ]);

  function now() {
    return performance.now();
  }

  function groupForRequest(path) {
    // All dynamic IDs and query strings are discarded before aggregation.
    const route = String(path || "").split("?", 1)[0];
    // K03b: P05's exact, privacy-preserving endpoint labels are canonical.
    // These are static group names, never path parameters, dates, or IDs.
    // Keep the broader legacy module grouping below for other endpoints.
    if (route === "/api/modules/kindertraining/sessions")
      return "kindertraining-week";
    if (route === "/api/modules/kindertraining/session")
      return "kindertraining-session";
    if (route === "/api/modules/kindertraining/calendar")
      return "kindertraining-calendar";
    if (route === "/api/modules/kindertraining/registration" ||
        route === "/api/modules/kindertraining/registration/proxy")
      return "kindertraining-registration";
    // B14.1: distinguish lightweight module capability from the full
    // six-collection Stammdaten read; keep IDs and query strings suppressed.
    if (route === "/api/modules/athletes") return "masterdata-access";
    if (route === "/api/modules/athletes/masterdata") return "masterdata-snapshot";
    if (route === "/api/modules/kids/session") return "kids-session";
    if (route === "/api/modules/youth-categories")
      return "youth-categories";
    if (route.startsWith("/api/auth/")) return "auth";
    if (route.startsWith("/api/admin/")) return "users";
    for (const [prefix, group] of [
      ["/api/modules/training-documentation", "training-documentation"],
      ["/api/modules/training-plans", "training-plans"],
      ["/api/modules/training-blocks", "training-blocks"],
      ["/api/modules/exercise-catalog", "exercise-catalog"],
      ["/api/modules/kindertraining", "kindertraining"],
      ["/api/modules/athletes", "masterdata"],
      ["/api/modules/countdown", "countdown"],
      ["/api/modules/u12", "u12"],
      ["/api/modules/u14", "u14"],
      ["/api/modules/kids", "kids"],
      ["/api/modules/youth-categories", "kids"],
    ]) {
      if (route === prefix || route.startsWith(prefix + "/")) return group;
    }
    return "other";
  }

  function apiLabel(path, method) {
    const operation = String(method || "GET").toUpperCase() === "GET"
      ? "get" : "write";
    return "api." + operation + "." + groupForRequest(path);
  }

  function navigationLabel(section) {
    return moduleNames.has(section) ? "nav." + section : "nav.other";
  }

  function isAllowedLabel(label) {
    if (label === "startup.modules") return true;
    const stage = /^(server\\.(?:init|handler|finalize|total)|status\\.(?:401|403|404|409|429|5xx|network|other))\\.([a-z0-9-]+)$/.exec(label);
    if (stage) return moduleNames.has(stage[2]);
    const match = /^(nav|interaction|api\\.get|api\\.write)\\.([a-z0-9-]+)$/.exec(label);
    return !!match && moduleNames.has(match[2]);
  }

  function record(label, durationMs, failed = false, startedInGeneration = generation) {
    // Drop completions from requests begun before sign-out/session-reset.
    if (startedInGeneration !== generation) return;
    if (typeof label !== "string" || !isAllowedLabel(label) ||
        !Number.isFinite(durationMs) || durationMs < 0) return;
    let bucket = buckets.get(label);
    if (!bucket) {
      bucket = { calls: 0, errors: 0, totalMs: 0, samples: [] };
      buckets.set(label, bucket);
    }
    bucket.calls += 1;
    bucket.errors += failed === true ? 1 : 0;
    bucket.totalMs += durationMs;
    if (bucket.samples.length >= SAMPLE_LIMIT) bucket.samples.shift();
    bucket.samples.push(durationMs);
  }

  /** K03b: only four fixed lifecycle phases; dynamic IDs, arbitrary timing
   * names/descriptions and pathological values are discarded. */
  function recordStageTiming(path, header, startedInGeneration = generation) {
    if (typeof header !== "string" || header.length > 200) return;
    const group = groupForRequest(path);
    const seen = new Set();
    for (const component of header.split(",")) {
      const match = /^\\s*(ulc_init|ulc_handler|ulc_finalize|ulc_total);dur=(\\d{1,6}(?:\\.\\d)?)\\s*$/.exec(component);
      if (!match || seen.has(match[1])) continue;
      seen.add(match[1]);
      const n = Number(match[2]);
      if (!Number.isFinite(n) || n < 0 || n > 120000) continue;
      const phase = {
        ulc_init: "init", ulc_handler: "handler",
        ulc_finalize: "finalize", ulc_total: "total",
      }[match[1]];
      if (phase) record("server." + phase + "." + group,
        n, false, startedInGeneration);
    }
  }

  function recordStageStatus(path, status, startedInGeneration = generation) {
    const category = status === "network" ? "network"
      : status === 401 || status === 403 || status === 404 ||
        status === 409 || status === 429 ? String(status)
      : status >= 500 && status <= 599 ? "5xx" : "other";
    record("status." + category + "." + groupForRequest(path),
      0, false, startedInGeneration);
  }

  function percentile(samples, ratio) {
    if (samples.length === 0) return 0;
    const sorted = samples.slice().sort((a, b) => a - b);
    return sorted[Math.max(0, Math.ceil(sorted.length * ratio) - 1)];
  }

  function report() {
    const round = (value) => Math.round(value * 10) / 10;
    return Object.freeze({
      version: 1,
      scope: "Browser and Stage Worker lifecycle timings, plus protected Production GET phases when released; no SQL or database attribution",
      metrics: Object.freeze([...buckets.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([group, bucket]) => Object.freeze({
          group,
          calls: bucket.calls,
          errors: bucket.errors,
          meanMs: round(bucket.totalMs / bucket.calls),
          p50Ms: round(percentile(bucket.samples, 0.5)),
          p95Ms: round(percentile(bucket.samples, 0.95)),
        }))),
    });
  }

  // Read only. The only exported browser surface contains fixed aggregate
  // groups and counts; it cannot enumerate URLs, IDs or response bodies.
  Object.defineProperty(window, "ulcPerformanceReport", {
    configurable: false, enumerable: false, writable: false, value: report,
  });
  return Object.freeze({
    now, apiLabel, navigationLabel, record, recordStageTiming, recordStageStatus,
    epoch: () => generation,
    reset: () => { generation++; buckets.clear(); },
  });
})();
`;
