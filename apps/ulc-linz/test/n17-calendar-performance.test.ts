import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { assertUlcProtectedReadinessInPairs } from "../worker/postgres";
import {
  PostgresUlcRegistrationCalendarRepository,
  UlcRegistrationCalendarDataError,
  type UlcRegistrationCalendarSqlClient,
} from "../worker/registration-calendar-postgres";
import {
  ULC_U12_SCRIPT,
} from "../worker/u12-ui";
import {
  ULC_U14_SCRIPT,
  ULC_KIDS_SCRIPT,
} from "../worker/youth-attendance-ui";

describe("N17 calendar week batching and navigation critical path", () => {
  it("performs one bounded, organization-scoped query for seven dates", async () => {
    const queries: Array<{ statement: string; params: unknown[] }> = [];
    const sql: UlcRegistrationCalendarSqlClient = {
      unsafe: async (statement, params = []) => {
        queries.push({ statement, params });
        return [
          { session_date: "2026-11-10", kind: "extra", revision: 1 },
          { session_date: "2026-11-12", kind: "cancelled", revision: 2 },
          { session_date: "2026-11-14", kind: "none", revision: 3 },
        ];
      },
    };
    const calendar = new PostgresUlcRegistrationCalendarRepository(sql);
    const result = await calendar.readWeekExceptions("org-a", "kids-group", "2026-11-09");
    expect([...result.entries()]).toEqual([
      ["2026-11-10", { kind: "extra", revision: 1 }],
      ["2026-11-12", { kind: "cancelled", revision: 2 }],
      ["2026-11-14", { kind: null, revision: 3 }],
    ]);
    expect(queries).toHaveLength(1);
    expect(queries[0]?.statement).toContain("organization_id = $1 AND group_id = $2");
    expect(queries[0]?.statement).toContain("BETWEEN $3::date AND $4::date");
    expect(queries[0]?.params).toEqual([
      "org-a", "kids-group", "2026-11-09", "2026-11-15",
    ]);
  });

  it("reads eight Kids calendar weeks as one scoped SQL request", async () => {
    const queries: Array<{ statement: string; params: unknown[] }> = [];
    const calendar = new PostgresUlcRegistrationCalendarRepository({
      unsafe: async (statement, params = []) => {
        queries.push({ statement, params });
        return [
          { session_date: "2026-11-10", kind: "cancelled", revision: 1 },
          { session_date: "2026-12-25", kind: "extra", revision: 2 },
        ];
      },
    });
    const range = await calendar.readRangeExceptions(
      "org-a", "kids-group", "2026-11-09", 8);
    expect([...range.keys()]).toEqual(["2026-11-10", "2026-12-25"]);
    expect(queries).toHaveLength(1);
    expect(queries[0]?.statement).toContain(
      "organization_id = $1 AND group_id = $2");
    expect(queries[0]?.params).toEqual([
      "org-a", "kids-group", "2026-11-09", "2027-01-03",
    ]);
  });

  it("denies invalid or unbounded multiweek calendar reads", async () => {
    const calendar = new PostgresUlcRegistrationCalendarRepository({
      unsafe: async () => [],
    });
    for (const count of [0, 9, 1.5]) {
      await expect(calendar.readRangeExceptions(
        "org-a", "kids-group", "2026-11-09", count))
        .rejects.toBeInstanceOf(UlcRegistrationCalendarDataError);
    }
    await expect(calendar.readRangeExceptions(
      "org-a", "kids-group", "2026-11-10", 8))
      .rejects.toBeInstanceOf(UlcRegistrationCalendarDataError);
    const rogue = new PostgresUlcRegistrationCalendarRepository({
      unsafe: async () => [
        { session_date: "2027-01-04", kind: "extra", revision: 1 },
      ],
    });
    await expect(rogue.readRangeExceptions(
      "org-a", "kids-group", "2026-11-09", 8))
      .rejects.toBeInstanceOf(UlcRegistrationCalendarDataError);
  });

  it("fails closed on invalid week boundaries, cross-week dates and duplicates", async () => {
    const invalidWeek = new PostgresUlcRegistrationCalendarRepository({
      unsafe: async () => [],
    });
    await expect(invalidWeek.readWeekExceptions("org", "group", "2026-11-10"))
      .rejects.toBeInstanceOf(UlcRegistrationCalendarDataError);
    await expect(invalidWeek.readWeekExceptions("org", "group", "2026-02-30"))
      .rejects.toBeInstanceOf(UlcRegistrationCalendarDataError);

    const rogue = new PostgresUlcRegistrationCalendarRepository({
      unsafe: async () => [{ session_date: "2026-11-16", kind: "extra", revision: 1 }],
    });
    await expect(rogue.readWeekExceptions("org", "group", "2026-11-09"))
      .rejects.toBeInstanceOf(UlcRegistrationCalendarDataError);

    const duplicate = new PostgresUlcRegistrationCalendarRepository({
      unsafe: async () => [
        { session_date: "2026-11-10", kind: "extra", revision: 1 },
        { session_date: "2026-11-10", kind: "extra", revision: 2 },
      ],
    });
    await expect(duplicate.readWeekExceptions("org", "group", "2026-11-09"))
      .rejects.toBeInstanceOf(UlcRegistrationCalendarDataError);
  });

  it("loads the independent youth categories and attendance snapshot concurrently in all areas", () => {
    // The U12 script is the source for the generated U14/Kids variants.
    // This regression protects the measured network critical path without
    // weakening any per-session read, authorization or snapshot validation.
    for (const [area, source] of [
      ["u12", ULC_U12_SCRIPT],
      ["u14", ULC_U14_SCRIPT],
      ["kindertraining", ULC_KIDS_SCRIPT],
    ] as const) {
      const loadName = area === "kindertraining"
        ? "loadKidsAttendance"
        : area === "u14" ? "loadU14Attendance" : "loadU12Attendance";
      const section = source.slice(
        source.indexOf("async function " + loadName + "("),
      );
      expect(section, area).toContain("const [, payload] = await Promise.all([");
      expect(section, area).not.toMatch(/await refreshYouthCategoryCatalog\([^)]*\);/);
      expect(section, area).toContain("if (generation !== attendanceSessionGeneration");
    }
  });
  it("B13 overlaps only two per-request SQL readiness proofs and never skips subsequent checks", async () => {
    const started: number[] = [];
    let releaseFirst: () => void = () => { throw new Error("Missing first resolver"); };
    const first = new Promise<void>((resolve) => { releaseFirst = resolve; });
    const check = (number: number, promise: Promise<void> = Promise.resolve()) => () => {
      started.push(number);
      return promise;
    };
    const completion = assertUlcProtectedReadinessInPairs([
      check(1, first), check(2), check(3), check(4),
    ]);
    expect(started).toEqual([1, 2]);
    await Promise.resolve();
    expect(started).toEqual([1, 2]); // no third proof before first pair settles
    releaseFirst();
    await completion;
    expect(started).toEqual([1, 2, 3, 4]);
  });

  it("B13 fails closed, waits for sibling readiness cleanup and never starts a later pair", async () => {
    let finishSibling: () => void = () => { throw new Error("Missing sibling resolver"); };
    const pending = new Promise<void>((resolve) => { finishSibling = resolve; });
    const calls: string[] = [];
    const execution = assertUlcProtectedReadinessInPairs([
      () => { calls.push("failed"); return Promise.reject(new Error("ACL_NOT_READY")); },
      () => { calls.push("sibling"); return pending; },
      () => { calls.push("forbidden-next"); return Promise.resolve(); },
    ]);
    expect(calls).toEqual(["failed", "sibling"]);
    await Promise.resolve();
    expect(calls).toEqual(["failed", "sibling"]);
    finishSibling(); // protect DB client from cleanup while sibling check is still active
    await expect(execution).rejects.toThrow("ACL_NOT_READY");
    expect(calls).toEqual(["failed", "sibling"]);
  });

  it("B13 retains strict group scoping and a fresh group-existence fence before any calendar payload", () => {
    const source = readFileSync(new URL("../worker/index.ts", import.meta.url), "utf8");
    const start = source.indexOf("async function kindertrainingCalendarResponse(");
    const end = source.indexOf("async function kindertrainingScheduleAllowsDate(", start);
    expect(start).toBeGreaterThan(0);
    expect(end).toBeGreaterThan(start);
    const calendar = source.slice(start, end);
    const scoped = calendar.indexOf("!kindertrainingGroupAllowed(access, groupId)");
    const batch = calendar.indexOf("const [groups, calendarSnapshot] = await Promise.all([");
    const check = calendar.indexOf("if (!groups.some(group => group.id === groupId))");
    const content = calendar.indexOf("const dates = weekStarts.flatMap(");
    expect(scoped).toBeGreaterThan(0);
    expect(batch).toBeGreaterThan(scoped);
    expect(check).toBeGreaterThan(batch);
    expect(content).toBeGreaterThan(check);
    expect(calendar).toContain("calendar.readRangeExceptions(");
    expect(calendar).toContain("calendar.readWeekExceptions(");
    expect(calendar).toContain('headers: { "Cache-Control": "private, no-store" }');
  });

});
