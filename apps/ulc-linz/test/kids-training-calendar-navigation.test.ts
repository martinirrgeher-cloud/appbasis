import { describe, expect, it } from "vitest";
import { ULC_KIDS_HTML, ULC_KIDS_CSS, ULC_KIDS_SCRIPT, ULC_U14_SCRIPT } from "../worker/youth-attendance-ui";
import { ULC_U12_CSS, ULC_U12_SCRIPT } from "../worker/u12-ui";
import { ULC_LINZ_APP_HTML } from "../worker/ui";

function dateShift(date: string, days: number): string {
  const d = new Date(date + "T12:00:00.000Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function weekStart(date: Date): string {
  const d = new Date(date);
  const weekday = d.getUTCDay();
  d.setUTCDate(d.getUTCDate() + (weekday === 0 ? -6 : 1 - weekday));
  return d.toISOString().slice(0, 10);
}

function plannedDaysHarness(
  weeks: Record<string, string[]>,
  invalid = false,
  weekdays: number[] | null = [2],
  initiallyLoadedWeekdays: number[] | null = null,
  firstCalendarStatus: number | null = null,
) {
  const sourceStart = ULC_KIDS_SCRIPT.indexOf("function kidsCalendarWeekStart(");
  const sourceEnd = ULC_KIDS_SCRIPT.indexOf("async function loadKidsAttendance(", sourceStart);
  expect(sourceStart).toBeGreaterThan(0);
  expect(sourceEnd).toBeGreaterThan(sourceStart);
  const code = ULC_KIDS_SCRIPT.slice(sourceStart, sourceEnd);
  const requested: string[] = [];
  let calendarFailedOnce = false;
  const requestJson = async (url: string) => {
    const params = new URL(url, "https://example.org").searchParams;
    const monday = params.get("weekStart") || "";
    const batched = params.get("weeks") === "8";
    requested.push(monday + (batched ? "|8" : ""));
    if (firstCalendarStatus !== null && !calendarFailedOnce) {
      calendarFailedOnce = true;
      throw Object.assign(new Error("TRANSIENT_CALENDAR"), { status: firstCalendarStatus });
    }
    if (invalid) return { groupId: "some-other-group", weekStart: monday, dates: [],
      ...(batched ? { weekCount: 8 } : {}), calendarEnabled: true, weekdays };
    const dates = batched
      ? Array.from({ length: 8 }, (_, i) => weeks[dateShift(monday, i * 7)] || [])
        .flat()
      : weeks[monday] || [];
    return { groupId: params.get("groupId"), weekStart: monday,
      dates, ...(batched ? { weekCount: 8 } : {}), calendarEnabled: true, weekdays };
  };
  const selectedDate = {
    value: "",
    options: [] as Array<{ value: string; textContent: string }>,
    replaceChildren() { this.options = []; },
    append(option: { value: string; textContent: string }) { this.options.push(option); },
  };
  const moveStart = ULC_KIDS_SCRIPT.indexOf("async function kidsMoveDate(");
  const moveEnd = ULC_KIDS_SCRIPT.indexOf("async function kidsChangeDate(", moveStart);
  expect(moveStart).toBeGreaterThan(sourceEnd);
  expect(moveEnd).toBeGreaterThan(moveStart);
  const moveCode = ULC_KIDS_SCRIPT.slice(moveStart, moveEnd);
  const loadState = { calls: 0 };
  const factory = new Function(
    "requestJson", "localIsoDate", "localWeekStart",
    "registrationWeekDates", "shiftIsoDate",
    "kidsUi", "document", "germanWeekday", "germanDate", "kidsFollowGroupCalendar",
    "kidsFlushChanges", "refreshKidsControls", "loadKidsAttendance", "showMessage",
    "initiallyLoadedWeekdays",
    "let kidsCalendarWeekCache = new Map();\n" +
      "let kidsCalendarEnabled = true;\n" +
      "let kidsCalendarRuleWeekdays = initiallyLoadedWeekdays;\n" +
      "let kidsReady = true, kidsCalendarBusy = false, kidsLoading = false;\n" +
      "let kidsSaving = false, kidsLoadId = 0;\n" +
      "const attendanceSessionGeneration = 1;\n" + code + moveCode +
      "\nreturn { find: kidsFindCalendarDate, fetch: kidsFetchCalendarDates, populate: kidsPopulateCalendarChoices, move: kidsMoveDate };",
  ) as (...args: any[]) => {
    find: (groupId: string, anchor: string, direction: number, includeAnchor: boolean,
      onlyWeekday?: number | null) => Promise<string>;
    fetch: (groupId: string, start: string) => Promise<string[]>;
    populate: (groupId: string, selected: string, isCurrent: () => boolean) => Promise<void>;
    move: (offset: number) => Promise<void>;
  };
  const fns = factory(
    requestJson,
    (date: Date) => date.toISOString().slice(0, 10),
    weekStart,
    (monday: string) => Array.from({ length: 7 }, (_, i) => dateShift(monday, i)),
    dateShift,
    { date: selectedDate, group: { value: "kids-group" } },
    { createElement: () => ({ value: "", textContent: "" }) },
    (date: string) => date.slice(8), (date: string) => date, true,
    async () => true, () => {}, async () => { loadState.calls += 1; },
    () => {}, initiallyLoadedWeekdays,
  );
  return { ...fns, requested, selectedDate, loadState };
}

describe("G-04.11 Kindertraining day navigation obeys shared group calendar", () => {
  it("enables calendar gating only for Kindertraining, without changing U12 or U14", () => {
    expect(ULC_U12_SCRIPT).toContain("const u12FollowGroupCalendar = false;");
    expect(ULC_U14_SCRIPT).toContain("const u14FollowGroupCalendar = false;");
    expect(ULC_KIDS_SCRIPT).toContain("const kidsFollowGroupCalendar = true;");
    expect(ULC_KIDS_SCRIPT).toContain(
      '"/api/modules/kindertraining/calendar?groupId="',
    );
    expect(ULC_KIDS_SCRIPT).toContain("if (!dates.includes(selected))");
    expect(ULC_KIDS_SCRIPT).toContain("await kidsNavigateCalendarDate(");
    expect(ULC_KIDS_HTML).toContain('aria-label="Nächstes Training"');
    expect(ULC_KIDS_HTML).toContain('aria-label="Vorheriges Training"');
    expect(ULC_KIDS_HTML).toContain("Zum aktuellen Training");
    expect(ULC_KIDS_HTML).toContain('id="kids-calendar-hint"');
    expect(ULC_KIDS_CSS).toContain(".kids-calendar-hint[hidden]");
    expect(ULC_KIDS_HTML).toContain('<select id="kids-date"');
    expect(ULC_KIDS_HTML).not.toContain('<input type="date" id="kids-date"');
  });


  it("keeps Kids date, training navigation, current and reload on one narrow-screen row", () => {
    const mobile = ULC_KIDS_CSS.slice(ULC_KIDS_CSS.indexOf("/* Kids only: date, current-training"));
    expect(mobile).toContain("@media (max-width: 560px)");
    expect(mobile).toContain(".kids-date-toolbar {\n    grid-template-columns: minmax(0, 1fr) auto;");
    expect(mobile).toContain(".kids-date-nav {\n    grid-column: 1;\n    grid-row: 1;");
    expect(mobile).toContain(".kids-date-shortcuts {\n    grid-column: 2;\n    grid-row: 1;");
    expect(mobile).not.toContain("grid-row: 2;");
    expect(mobile).toContain(".kids-date-field select { font-size: .78rem;");
    expect(mobile).toContain(".kids-date-shortcuts #kids-reload { flex: 0 0 44px; width: 44px; min-height: 44px;");
    expect(ULC_U12_CSS).not.toContain(".kids-date-toolbar");
    expect(ULC_U14_SCRIPT).toContain("const u14FollowGroupCalendar = false;");
    expect(ULC_KIDS_HTML).toContain('id="kids-today" aria-label="Zum aktuellen Training" title="Zum aktuellen Training">Aktuell</button>');
  });

  it("does not reload eight calendar weeks after a guarded arrow navigation", () => {
    const nav = ULC_KIDS_SCRIPT.slice(
      ULC_KIDS_SCRIPT.indexOf("async function kidsNavigateCalendarDate("),
      ULC_KIDS_SCRIPT.indexOf("async function loadKidsAttendance("),
    );
    const load = ULC_KIDS_SCRIPT.slice(
      ULC_KIDS_SCRIPT.indexOf("async function loadKidsAttendance("),
      ULC_KIDS_SCRIPT.indexOf("async function saveKidsAttendance("),
    );
    expect(nav).toContain("await kidsPopulateCalendarChoices(");
    expect(nav).toContain("await loadKidsAttendance({");
    expect(nav).toContain("calendarChoicesReady: true, calendarDateVerified: true,");
    // Existing CAS/autosave guard must still lock the old draft.
    expect(nav).toContain("if (!(await kidsFlushChanges())) return;");
    expect(nav).toContain('showMessage(kidsUi.message, "Trainingstag wird geladen …");');
    expect(nav).toContain("kidsDayMetricComplete(dayMetric, groupId, chosen)");
    expect(ULC_KIDS_SCRIPT).toContain('"interaction.kids-day-visible"');
    // An arrow always checks the target week fresh in the guarded navigation.
    // The immediately following load can reuse ONLY that already checked date;
    // a stand-alone load still clears its old cache and rechecks the server.
    expect(load).toContain("if (!verifiedCalendarDate) kidsCalendarWeekCache = new Map();");
    expect(load).toContain("const verifiedCalendarDate = kidsHasVerifiedCalendarDateForLoad(");
    expect(load).toContain("const freshRangeDates = verifiedCalendarDate ? null :");
    expect(load).toContain("await kidsReadCalendarRange(");
    expect(load).toContain("kidsSetCalendarChoices(date, freshRangeDates)");
    expect(load).not.toContain("await kidsFetchCalendarDates(");
    expect(load).toContain("if (!dates.includes(date))");
    // A removed day must rebuild choices from current server-authorized dates.
    expect(load).toContain("if (!calendarChoicesReady || date !== requestedDate)");
  });


  it("uses one fresh authorized range request for a dropdown day change", () => {
    const source = ULC_KIDS_SCRIPT.slice(
      ULC_KIDS_SCRIPT.indexOf("async function kidsChangeDate("),
      ULC_KIDS_SCRIPT.indexOf("async function kidsChangeGroup("),
    );
    expect(source).toContain("const dates = await kidsReadCalendarRange(");
    expect(source).toContain("kidsSetCalendarChoices(selected, dates);");
    expect(source).toContain("calendarChoicesReady: true, calendarDateVerified: true,");
    expect(source).not.toContain("await kidsFetchCalendarDates(");
    // Drop-down selection is still backed by a new authenticated server read.
    expect(source).toContain("kidsCalendarWeekCache = new Map();");
    expect(source).toContain('if (!dates.includes(selected))');
  });

  it("loads eight authorized dropdown weeks in one request, not eight", async () => {
    const { populate, requested, selectedDate } = plannedDaysHarness({
      "2026-11-09": ["2026-11-10"],
      "2026-11-16": ["2026-11-17"],
    });
    await populate("kids-group", "2026-11-10", () => true);
    expect(requested).toEqual(["2026-10-19|8"]);
    expect(selectedDate.options.map(option => option.value)).toEqual([
      "2026-11-10", "2026-11-17",
    ]);
    await expect(plannedDaysHarness({}, true)
      .populate("kids-group", "2026-11-10", () => true))
      .rejects.toThrow("INVALID_CALENDAR_RANGE");
  });

  it("does not invalidate an in-flight calendar response when Kids view reopens", () => {
    const start = ULC_KIDS_SCRIPT.indexOf("function prepareKidsView()");
    const end = ULC_KIDS_SCRIPT.indexOf("// Only a confirmed offline state", start);
    expect(start).toBeGreaterThan(0);
    expect(end).toBeGreaterThan(start);
    const factory = new Function(
      "const kidsFollowGroupCalendar = true;\n" +
      "let kidsReady = true, kidsLoading = false, kidsSaving = false;\n" +
      "let kidsCalendarBusy = true;\n" +
      "let kidsCalendarWeekCache = new Map([['kids-group|2026-11-09', ['2026-11-10']]]);\n" +
      "const kidsDirtyDates = new Set();\n" +
      "const kidsUi = { group: { value: 'kids-group' }, date: { value: '2026-11-10' } };\n" +
      "let loads = 0; const loadKidsAttendance = () => { loads += 1; };\n" +
      ULC_KIDS_SCRIPT.slice(start, end) +
      "\nreturn { prepare: prepareKidsView, cache: () => kidsCalendarWeekCache," +
      " setBusy: (value) => { kidsCalendarBusy = value; }, loads: () => loads };",
    ) as () => {
      prepare: () => void;
      cache: () => Map<string, string[]>;
      setBusy: (busy: boolean) => void;
      loads: () => number;
    };
    const app = factory();
    const inFlight = app.cache();
    app.prepare();
    expect(app.cache()).toBe(inFlight);
    expect(app.loads()).toBe(0);
    app.setBusy(false);
    app.prepare();
    expect(app.cache()).not.toBe(inFlight);
    expect(app.loads()).toBe(1);
  });

  it("retries one transient calendar GET but never a permission denial", async () => {
    const weeks = { "2026-11-09": ["2026-11-10"] };
    const transient = plannedDaysHarness(weeks, false, [2], null, 503);
    expect(await transient.fetch("kids-group", "2026-11-09"))
      .toEqual(["2026-11-10"]);
    expect(transient.requested).toEqual(["2026-11-09", "2026-11-09"]);

    const forbidden = plannedDaysHarness(weeks, false, [2], null, 403);
    await expect(forbidden.fetch("kids-group", "2026-11-09"))
      .rejects.toMatchObject({ status: 403 });
    expect(forbidden.requested).toEqual(["2026-11-09"]);
  });

  it("reuses only the freshly verified Kids date and never another group or visit", () => {
    const sourceStart = ULC_KIDS_SCRIPT.indexOf("function kidsHasVerifiedCalendarDateForLoad(");
    const sourceEnd = ULC_KIDS_SCRIPT.indexOf("// An accessible, native select", sourceStart);
    expect(sourceStart).toBeGreaterThan(0);
    expect(sourceEnd).toBeGreaterThan(sourceStart);
    const factory = new Function(
      "calendar", "groupId", "date", "verified", "startOfWeek",
      "const kidsFollowGroupCalendar = true;\n" +
      "const kidsCalendarWeekCache = calendar;\n" +
      "const kidsCalendarWeekStart = (value) => startOfWeek(new Date(value + 'T12:00:00Z'));\n" +
      ULC_KIDS_SCRIPT.slice(sourceStart, sourceEnd) +
      "\nreturn kidsHasVerifiedCalendarDateForLoad(groupId, date, verified);",
    ) as (...args: any[]) => boolean;
    const calendar = new Map([["kids-group|2026-11-16", ["2026-11-17"]]]);
    expect(factory(calendar, "kids-group", "2026-11-17", true, weekStart)).toBe(true);
    expect(factory(calendar, "kids-group", "2026-11-17", false, weekStart)).toBe(false);
    expect(factory(calendar, "foreign-group", "2026-11-17", true, weekStart)).toBe(false);
    expect(factory(calendar, "kids-group", "2026-11-18", true, weekStart)).toBe(false);
    expect(factory(new Map(), "kids-group", "2026-11-17", true, weekStart)).toBe(false);
  });

  it("reuses the existing 8-week options on adjacent training arrows after fresh calendar reads", async () => {
    const weeks = {
      "2026-11-02": ["2026-11-03"],
      "2026-11-09": ["2026-11-10"],
      "2026-11-16": ["2026-11-17"],
      "2026-11-23": ["2026-11-24"],
    };
    const { move, populate, requested, selectedDate, loadState } =
      plannedDaysHarness(weeks);
    await populate("kids-group", "2026-11-10", () => true);
    const beforeMove = requested.length;
    await move(1);
    expect(selectedDate.value).toBe("2026-11-17");
    expect(loadState.calls).toBe(1);
    // A single fresh, authenticated 8-week GET covers both calendar weeks,
    // rather than two serialized 1-week requests.
    expect(requested.slice(beforeMove)).toEqual(["2026-10-19|8"]);
    const beforeReturn = requested.length;
    await move(-1);
    expect(selectedDate.value).toBe("2026-11-10");
    expect(requested.slice(beforeReturn)).toEqual(["2026-10-26|8"]);
    // The dropdown's previous eight-week window is shifted by one week.
    // Previously this triggered a second GET even without a rule change.
    const beforeSecondForward = requested.length;
    await move(1);
    expect(selectedDate.value).toBe("2026-11-17");
    expect(requested.slice(beforeSecondForward)).toEqual(["2026-10-19|8"]);
    const beforeThirdWeek = requested.length;
    await move(1);
    expect(selectedDate.value).toBe("2026-11-24");
    expect(requested.slice(beforeThirdWeek)).toEqual(["2026-10-26|8"]);
    expect(loadState.calls).toBe(4);
  });

  it("falls back to fresh one-week reads beyond the guarded eight-week range", async () => {
    const { move, selectedDate, requested, loadState } = plannedDaysHarness({
      "2027-01-11": ["2027-01-12"],
    }, false, [2], [2]);
    selectedDate.value = "2026-11-10";
    await move(1);
    expect(selectedDate.value).toBe("2027-01-12");
    expect(loadState.calls).toBe(1);
    expect(requested[0]).toBe("2026-10-19|8");
    expect(requested).toContain("2026-12-14");
  });

  it("refreshes the dropdown if the server added a training day in the destination week", async () => {
    const weeks = {
      "2026-11-09": ["2026-11-10"],
      "2026-11-16": ["2026-11-17"],
    };
    const { move, populate, requested, selectedDate } = plannedDaysHarness(weeks);
    await populate("kids-group", "2026-11-10", () => true);
    weeks["2026-11-16"] = ["2026-11-17", "2026-11-19"];
    const beforeMove = requested.length;
    await move(1);
    expect(selectedDate.value).toBe("2026-11-17");
    expect(selectedDate.options.map((option) => option.value))
      .toContain("2026-11-19");
    // Both the rule change and the refreshed dropdown must use the SAME
    // authoritative range; no duplicate calendar GET even for new extra days.
    expect(requested.slice(beforeMove)).toEqual(["2026-10-19|8"]);
  });

  it("never trusts a stale date after group-rule change or a cancelled destination", async () => {
    const weeks = {
      "2026-11-09": ["2026-11-10"],
      "2026-11-16": ["2026-11-17"],
      "2026-11-23": ["2026-11-24"],
    };
    const { move, populate, requested, selectedDate } = plannedDaysHarness(weeks);
    await populate("kids-group", "2026-11-10", () => true);
    // Cancellation of 17th must be discovered by the server during navigation.
    weeks["2026-11-16"] = [];
    const beforeMove = requested.length;
    await move(1);
    expect(selectedDate.value).toBe("2026-11-24");
    expect(requested.slice(beforeMove)).toEqual(["2026-10-19|8"]);
    // The removed day must not survive in the freshly rebuilt dropdown.
    expect(selectedDate.options.map((option) => option.value))
      .not.toContain("2026-11-17");
  });

  it("starts from the next Tuesday and skips other days with both arrows", async () => {
    const { find, requested } = plannedDaysHarness({
      "2026-11-02": ["2026-11-03"],
      "2026-11-09": ["2026-11-10"],
      "2026-11-16": ["2026-11-17"],
    });
    expect(await find("kids-group", "2026-11-08", 1, true)).toBe("2026-11-10");
    expect(await find("kids-group", "2026-11-10", 1, false)).toBe("2026-11-17");
    expect(await find("kids-group", "2026-11-17", -1, false)).toBe("2026-11-10");
    expect(requested).toContain("2026-11-09");
    expect(requested).toContain("2026-11-16");
  });

  it("one arrow click moves the actual Kids selector to the next Tuesday", async () => {
    const { move, selectedDate, loadState } = plannedDaysHarness({
      "2026-11-09": ["2026-11-10"],
      "2026-11-16": ["2026-11-17"],
      "2026-11-23": ["2026-11-24"],
    }, false, [2], [2]);
    selectedDate.value = "2026-11-10";
    await move(1);
    expect(selectedDate.value).toBe("2026-11-17");
    expect(loadState.calls).toBe(1);
    await move(-1);
    expect(selectedDate.value).toBe("2026-11-10");
    expect(loadState.calls).toBe(2);
    expect(ULC_KIDS_SCRIPT).toContain(
      'kidsUi.next?.addEventListener("click", () => void kidsMoveDate(1))',
    );
  });

  it("refreshes the server calendar before deciding which date the arrows select", async () => {
    // Existing dropdown was loaded when there was no rule (stale null).
    // Another editor has now added Tuesday and Thursday. Thursday must win.
    const { move, selectedDate, loadState } = plannedDaysHarness({
      "2026-11-09": ["2026-11-10", "2026-11-12"],
      "2026-11-16": ["2026-11-17", "2026-11-19"],
    }, false, [2, 4], null);
    selectedDate.value = "2026-11-10";
    await move(1);
    expect(selectedDate.value).toBe("2026-11-12");
    expect(loadState.calls).toBe(1);
  });

  it("uses one weekly arrow step if a fresh calendar read confirms no rule", async () => {
    const days = Array.from({ length: 7 }, (_, i) => dateShift("2026-11-09", i));
    const following = Array.from({ length: 7 }, (_, i) => dateShift("2026-11-16", i));
    const { move, selectedDate, loadState } = plannedDaysHarness({
      "2026-11-09": days,
      "2026-11-16": following,
    }, false, null, [2]);
    // The stale dropdown thought Tuesday-only; a newly unconfigured calendar
    // must not suddenly make seven arrow taps necessary.
    selectedDate.value = "2026-11-10";
    await move(1);
    expect(selectedDate.value).toBe("2026-11-17");
    expect(loadState.calls).toBe(1);
    expect(ULC_KIDS_SCRIPT).toContain("noch keine Wochenregel gespeichert");
  });

  it("only offers server-approved days in the Kids date select", async () => {
    const { populate, selectedDate } = plannedDaysHarness({
      "2026-11-09": ["2026-11-10", "2026-11-14"],
      "2026-11-16": ["2026-11-17"],
    });
    await populate("kids-group", "2026-11-10", () => true);
    expect(selectedDate.options.map(option => option.value)).toEqual([
      "2026-11-10", "2026-11-14", "2026-11-17",
    ]);
    expect(selectedDate.value).toBe("2026-11-10");
    expect(selectedDate.options).not.toContainEqual(
      expect.objectContaining({ value: "2026-11-11" }),
    );
  });

  it("ignores stale responses without changing options or the selected day", async () => {
    const { populate, selectedDate } = plannedDaysHarness({
      "2026-11-09": ["2026-11-10"],
    });
    selectedDate.value = "2026-11-03";
    await populate("kids-group", "2026-11-10", () => false);
    expect(selectedDate.value).toBe("2026-11-03");
    expect(selectedDate.options).toHaveLength(0);
  });

  it("includes extra days, excludes cancellations, and denies invalid calendar responses", async () => {
    const { find, fetch } = plannedDaysHarness({
      "2026-11-09": ["2026-11-14"],
      "2026-11-16": ["2026-11-17"],
    });
    expect(await fetch("kids-group", "2026-11-09")).toEqual(["2026-11-14"]);
    expect(await find("kids-group", "2026-11-10", 1, true)).toBe("2026-11-14");
    await expect(plannedDaysHarness({}, true).fetch("kids-group", "2026-11-09"))
      .rejects.toThrow("INVALID_CALENDAR_RESPONSE");
    await expect(plannedDaysHarness({ "2026-11-09": ["2026-11-17"] })
      .fetch("kids-group", "2026-11-09")).rejects.toThrow("INVALID_CALENDAR_DATES");
  });

  it("locks existing attendance drafts until calendar navigation and target load finish", () => {
    const refresh = ULC_KIDS_SCRIPT.slice(
      ULC_KIDS_SCRIPT.indexOf("function refreshKidsControls()"),
      ULC_KIDS_SCRIPT.indexOf("function renderKidsContentRows("),
    );
    const draft = ULC_KIDS_SCRIPT.slice(
      ULC_KIDS_SCRIPT.indexOf("function kidsEditableDraft()"),
      ULC_KIDS_SCRIPT.indexOf("function refreshKidsMatrixControls("),
    );
    const nav = ULC_KIDS_SCRIPT.slice(
      ULC_KIDS_SCRIPT.indexOf("async function kidsNavigateCalendarDate("),
      ULC_KIDS_SCRIPT.indexOf("async function loadKidsAttendance("),
    );
    const change = ULC_KIDS_SCRIPT.slice(
      ULC_KIDS_SCRIPT.indexOf("async function kidsChangeDate()"),
      ULC_KIDS_SCRIPT.indexOf("async function kidsChangeGroup("),
    );
    expect(refresh).toContain("!kidsCalendarBusy && !cancelled");
    expect(draft).toContain("!kidsLoading && !kidsCalendarBusy");
    // Inputs/handlers and delayed writes must all obey the same lock.
    const add = ULC_KIDS_SCRIPT.slice(ULC_KIDS_SCRIPT.indexOf("function addKidsContent("),
      ULC_KIDS_SCRIPT.indexOf("function kidsPresentAthletes("));
    const save = ULC_KIDS_SCRIPT.slice(ULC_KIDS_SCRIPT.indexOf("async function saveKidsAttendance("),
      ULC_KIDS_SCRIPT.indexOf("async function kidsFlushChanges("));
    const timer = ULC_KIDS_SCRIPT.slice(ULC_KIDS_SCRIPT.indexOf("function scheduleKidsAutoSave("),
      ULC_KIDS_SCRIPT.indexOf("function markKidsDraftDirty("));
    expect(add).toContain("kidsCalendarBusy");
    // Explicit CAS flush must still save a frozen draft; normal edits remain disabled.
    expect(save).toContain("if (!kidsSnapshot || kidsLoading || !kidsReady");
    expect(save).not.toContain("kidsLoading || kidsCalendarBusy || !kidsReady");
    expect(timer).toContain("kidsCalendarBusy");
    expect(ULC_KIDS_SCRIPT).toContain("kidsLoading || kidsCalendarBusy ||");
    expect(ULC_KIDS_SCRIPT).toContain("kidsLoading || kidsCalendarBusy || !kidsWriteAllowed");
    const populate = nav.indexOf("await kidsPopulateCalendarChoices(");
    const assignment = nav.indexOf("kidsUi.date.value = chosen");
    const load = nav.indexOf("await loadKidsAttendance({");
    const release = nav.indexOf("} finally {");
    const freeze = nav.indexOf("kidsCalendarBusy = true");
    const flush = nav.indexOf("await kidsFlushChanges()");
    expect(freeze).toBeGreaterThan(0);
    expect(flush).toBeGreaterThan(freeze);
    const selectionFreeze = change.indexOf("kidsCalendarBusy = true");
    const selectionFlush = change.indexOf("await kidsFlushChanges()");
    expect(selectionFreeze).toBeGreaterThan(0);
    expect(selectionFlush).toBeGreaterThan(selectionFreeze);
    const group = ULC_KIDS_SCRIPT.slice(
      ULC_KIDS_SCRIPT.indexOf("async function kidsChangeGroup()"),
      ULC_KIDS_SCRIPT.indexOf("async function kidsReloadAttendance()"),
    );
    expect(group.indexOf("kidsCalendarBusy = true")).toBeLessThan(
      group.indexOf("await kidsFlushChanges()"),
    );
    expect(populate).toBeGreaterThan(0);
    expect(assignment).toBeGreaterThan(populate);
    expect(load).toBeGreaterThan(assignment);
    expect(release).toBeGreaterThan(load);
    expect(change.indexOf("await loadKidsAttendance({ calendarDateVerified: true })")).toBeLessThan(
      change.indexOf("} finally {"),
    );
  });

  it("renders seven small accessible day choices and separate optional panels", () => {
    const section = ULC_LINZ_APP_HTML.split('id="group-calendar-panel"')[1]
      ?.split('id="group-calendar-back"')[0] || "";
    expect(section.match(/class="registration-calendar-day"/g)).toHaveLength(7);
    expect(section.match(/data-calendar-weekday="true"/g)).toHaveLength(7);
    expect(section).toContain('class="registration-calendar-details" id="group-calendar-registration-settings"');
    expect(section).toContain("Zusatztraining oder Ausfall erfassen");
    expect(section).toContain('id="group-calendar-exception"');
    expect(section).toContain('id="group-calendar-save"');
  });
});
