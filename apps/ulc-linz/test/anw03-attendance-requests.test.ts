import { describe, expect, it } from "vitest";
import { ULC_IRG_WEEKLY_CONTROLLER_SCRIPT } from "../worker/irrgeher-weekly-controller-script";
import { ULC_KIDS_SCRIPT, ULC_U14_SCRIPT } from "../worker/youth-attendance-ui";
import { ULC_U12_SCRIPT } from "../worker/u12-ui";

type Draft = {
  sessionDate: string;
  session: { revision: string; state: string; note: string };
  draftState: string;
  draftNote: string;
  participants: Array<{ athleteId: string; status: string }>;
};
type Counters = { autosaves: number; renders: number };
type WeeklyHarness = {
  click: (event: unknown) => void;
  change: (event: unknown) => void;
  input: (event: unknown) => void;
  dirty: () => string[];
  snapshots: () => Draft[];
};
const date = "2026-12-08";
function initialDraft(): Draft {
  return {
    sessionDate: date,
    session: { revision: "42", state: "scheduled", note: "Original" },
    draftState: "scheduled",
    draftNote: "Original",
    participants: [
      { athleteId: "athlete-1", status: "present" },
      { athleteId: "athlete-2", status: "open" },
    ],
  };
}
function weeklyHarness(draft = initialDraft(), writable = true) {
  const script = ULC_IRG_WEEKLY_CONTROLLER_SCRIPT;
  const start = script.indexOf("function updateKindertrainingWeekSnapshot(");
  const end = script.indexOf("async function saveKindertrainingWeek()", start);
  expect(start).toBeGreaterThan(0);
  expect(end).toBeGreaterThan(start);
  const counters: Counters = { autosaves: 0, renders: 0 };
  const make = new Function("draft", "counters", "kindertrainingWriteAllowed", [
    "let kindertrainingWeekSnapshots = [draft];",
    "let kindertrainingWeekDirtyDates = new Set();",
    "const kindertrainingLoading = false, kindertrainingWeekSaving = false;",
    "const elements = { kindertrainingSuccess: {}, kindertrainingWeekDays: { contains: () => true } };",
    "const showMessage = () => {};",
    "const scheduleKindertrainingWeekAutosave = () => { counters.autosaves++; };",
    "const refreshKindertrainingWeekControls = () => {};",
    "const renderKindertrainingWeek = () => { counters.renders++; };",
    script.slice(start, end),
    "return { click: handleKindertrainingWeekClick, change: handleKindertrainingWeekChange,",
    "  input: handleKindertrainingWeekInput,",
    "  dirty: () => Array.from(kindertrainingWeekDirtyDates),",
    "  snapshots: () => kindertrainingWeekSnapshots };",
  ].join("\n")) as (draft: Draft, counters: Counters, writable: boolean) => WeeklyHarness;
  return { ...make(draft, counters, writable), counters };
}
function clickEvent(
  kind: "bulk" | "single", status: string,
  sessionDate = date, athleteId = "athlete-1",
) {
  const selected = {
    dataset: kind === "bulk"
      ? { kindertrainingBulkDate: sessionDate, status }
      : { kindertrainingDate: sessionDate, athleteId, status },
  };
  return { target: { closest(selector: string) {
    return kind === "bulk"
      ? selector.startsWith("[data-kindertraining-bulk-date]") ? selected : null
      : selector.startsWith("[data-kindertraining-date]") ? selected : null;
  } } };
}

describe("ANW-03: unchanged weekly attendance drafts do not trigger POST autosave", () => {
  it("does not mark identical statuses, states, notes or unknown rows dirty", () => {
    const h = weeklyHarness();
    const original = h.snapshots()[0];
    h.click(clickEvent("single", "present"));
    h.click(clickEvent("bulk", "present", "2026-12-09"));
    h.click(clickEvent("single", "absent", date, "foreign-athlete"));
    h.click(clickEvent("single", "absent", "2026-12-09"));
    h.change({ target: { dataset: { kindertrainingStateDate: date }, value: "scheduled" } });
    h.input({ target: { dataset: { kindertrainingNoteDate: date }, value: "Original" } });
    expect(h.dirty()).toEqual([]);
    expect(h.counters).toEqual({ autosaves: 0, renders: 0 });
    expect(h.snapshots()[0]).toBe(original);
    expect(h.snapshots()[0]?.session.revision).toBe("42");
  });

  it("read-only delegated weekly attendance does not mutate a draft or schedule autosave", () => {
    const h = weeklyHarness(initialDraft(), false);
    const original=h.snapshots()[0];
    h.click(clickEvent("single","absent"));
    h.click(clickEvent("bulk","present"));
    h.change({target:{dataset:{kindertrainingStateDate:date},value:"cancelled"}});
    h.input({target:{dataset:{kindertrainingNoteDate:date},value:"changed"}});
    expect(h.snapshots()[0]).toBe(original);
    expect(h.dirty()).toEqual([]);
    expect(h.counters).toEqual({autosaves:0,renders:0});
  });

  it("preserves actual edits, CAS revision and existing dirty state", () => {
    const h = weeklyHarness();
    h.click(clickEvent("single", "absent"));
    expect(h.dirty()).toEqual([date]);
    expect(h.counters).toEqual({ autosaves: 1, renders: 1 });
    expect(h.snapshots()[0]?.participants[0]?.status).toBe("absent");
    expect(h.snapshots()[0]?.session.revision).toBe("42");

    h.click(clickEvent("single", "absent"));
    expect(h.counters).toEqual({ autosaves: 1, renders: 1 });
    expect(h.dirty()).toEqual([date]);

    h.click(clickEvent("bulk", "present"));
    expect(h.snapshots()[0]?.participants.map(p => p.status)).toEqual([
      "present", "present",
    ]);
    expect(h.counters).toEqual({ autosaves: 2, renders: 2 });
    h.click(clickEvent("bulk", "present"));
    expect(h.counters.autosaves).toBe(2);

    h.change({ target: { dataset: { kindertrainingStateDate: date }, value: "cancelled" } });
    h.input({ target: { dataset: { kindertrainingNoteDate: date }, value: "Neue Notiz" } });
    expect(h.counters.autosaves).toBe(4);
    h.change({ target: { dataset: { kindertrainingStateDate: date }, value: "cancelled" } });
    h.input({ target: { dataset: { kindertrainingNoteDate: date }, value: "Neue Notiz" } });
    expect(h.counters.autosaves).toBe(4);
    expect(h.dirty()).toEqual([date]);
    expect(h.snapshots()[0]).toMatchObject({
      session: { revision: "42" },
      draftState: "cancelled",
      draftNote: "Neue Notiz",
    });
    expect(ULC_IRG_WEEKLY_CONTROLLER_SCRIPT).toContain(
      "expectedRevision: snapshot.session?.revision ?? null",
    );
    expect(ULC_IRG_WEEKLY_CONTROLLER_SCRIPT).toContain(
      "const results = await Promise.allSettled(",
    );
    expect(ULC_IRG_WEEKLY_CONTROLLER_SCRIPT).toContain(
      "if (result.reason?.status === 409) conflictCount += 1;",
    );
  });
});

type CalendarCounters = {
  range: number;
  singleWeek: number;
  find: number;
  populate: number;
  setOptions: number;
};
function calendarHarness(
  authorizedDates: string[], replacementDate: string | null = null,
) {
  const source = ULC_KIDS_SCRIPT;
  const loadStart = source.indexOf("async function loadKidsAttendance(");
  const start = source.indexOf("  if (kidsFollowGroupCalendar) {", loadStart);
  const end = source.indexOf("  kidsLoadedGroupId = groupId;", start);
  expect(loadStart).toBeGreaterThan(0);
  expect(start).toBeGreaterThan(loadStart);
  expect(end).toBeGreaterThan(start);
  const counts: CalendarCounters = {
    range: 0, singleWeek: 0, find: 0, populate: 0, setOptions: 0,
  };
  const make = new Function("authorizedDates", "replacementDate", "counts", [
    "const attendanceSessionGeneration = 1;",
    "let kidsLoadId = 1, kidsCalendarBusy = false;",
    "let kidsCalendarWeekCache = new Map();",
    "const kidsFollowGroupCalendar = true;",
    "const kidsUi = { group: { value: 'kids-group' }, date: { value: '' }, message: {} };",
    "const refreshKidsControls = () => {}, showMessage = () => {}, renderKidsAttendance = () => {};",
    "let kidsSnapshot = null;",
    "const kidsHasVerifiedCalendarDateForLoad = () => false;",
    "function kidsCalendarWeekStart(value) {",
    "  const x = new Date(value + 'T12:00:00Z');",
    "  x.setUTCDate(x.getUTCDate() - ((x.getUTCDay()+6)%7));",
    "  return x.toISOString().slice(0,10);",
    "}",
    "function shiftIsoDate(value, days) {",
    "  const x = new Date(value + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate()+days);",
    "  return x.toISOString().slice(0,10);",
    "}",
    "async function kidsReadCalendarRange(groupId, firstWeek, isCurrent) {",
    "  counts.range++; if (!isCurrent()) return null;",
    "  const week = kidsCalendarWeekStart(kidsUi.date.value);",
    "  kidsCalendarWeekCache.set(groupId + '|' + week,",
    "    authorizedDates.filter(d => d>=week && d<=shiftIsoDate(week,6)));",
    "  return authorizedDates;",
    "}",
    "async function kidsFetchCalendarDates() { counts.singleWeek++; throw Error('Duplicate GET'); }",
    "async function kidsFindCalendarDate() {",
    "  counts.find++; if (replacementDate===null) throw Error('No replacement');",
    "  return replacementDate;",
    "}",
    "function kidsSetCalendarChoices(date, dates) {",
    "  counts.setOptions++; kidsUi.date.value=date;",
    "  if (!dates.includes(date)) throw Error('Unscheduled choice');",
    "}",
    "async function kidsPopulateCalendarChoices(groupId, date) {",
    "  counts.populate++; if(groupId!=='kids-group') throw Error('Wrong group');",
    "  kidsUi.date.value = date;",
    "}",
    "return async function enter(dateValue) {",
    "  kidsUi.date.value = dateValue;",
    "  const groupId = 'kids-group'; let date = dateValue;",
    "  const generation=attendanceSessionGeneration, loadId=kidsLoadId;",
    "  const calendarChoicesReady=false, calendarDateVerified=false;",
    source.slice(start, end),
    "  return date;",
    "};",
  ].join("\n")) as (dates: string[], replacement: string | null, counters: CalendarCounters) =>
    (date: string) => Promise<string | undefined>;
  return { enter: make(authorizedDates, replacementDate, counts), counts };
}

describe("ANW-03: independent Kindertraining entry performs one fresh calendar range GET", () => {
  it("reuses authorized range for the selected date and dropdown, but never across visits", async () => {
    const h = calendarHarness(["2026-11-10", "2026-11-17"]);
    expect(await h.enter("2026-11-10")).toBe("2026-11-10");
    expect(h.counts).toEqual({
      range: 1, singleWeek: 0, find: 0, populate: 0, setOptions: 1,
    });
    expect(await h.enter("2026-11-10")).toBe("2026-11-10");
    expect(h.counts.range).toBe(2);
    expect(h.counts.singleWeek).toBe(0);
  });

  it("uses a freshly authorized replacement day inside the same range", async () => {
    const h = calendarHarness(["2026-11-17"], "2026-11-17");
    expect(await h.enter("2026-11-10")).toBe("2026-11-17");
    expect(h.counts).toEqual({
      range: 1, singleWeek: 0, find: 1, populate: 0, setOptions: 1,
    });
  });

  it("revalidates the dropdown when replacement date is outside the first range", async () => {
    const h = calendarHarness([], "2027-01-05");
    expect(await h.enter("2026-11-10")).toBe("2027-01-05");
    expect(h.counts).toEqual({
      range: 1, singleWeek: 0, find: 1, populate: 1, setOptions: 0,
    });
  });

  it("keeps stale-session and failed-calendar safety fences", () => {
    const start = ULC_KIDS_SCRIPT.indexOf("async function loadKidsAttendance(");
    const end = ULC_KIDS_SCRIPT.indexOf("async function saveKidsAttendance(", start);
    const load = ULC_KIDS_SCRIPT.slice(start, end);
    expect(load).toContain("kidsReadCalendarRange(");
    expect(load).toContain("if (!verifiedCalendarDate) kidsCalendarWeekCache = new Map();");
    expect(load).toContain("if (!verifiedCalendarDate && freshRangeDates === null) return;");
    expect(load).toContain("generation !== attendanceSessionGeneration");
    expect(load).toContain("Trainingskalender nicht verfügbar. Anwesenheit wurde nicht geladen.");
    expect(load).not.toContain("await kidsFetchCalendarDates(");
  });
});


type DayEditState = { saves: number; touched: boolean; checked: boolean };
function kidsDayStatus(
  status: string, initialChecked: boolean, selectedChecked: boolean,
  alreadyTouched = false, calendarCancelled = false,
): DayEditState {
  const script = ULC_KIDS_SCRIPT;
  const start = script.indexOf('kidsUi.days?.addEventListener("change", (event) => {');
  const end = script.indexOf("\n});", start) + 4;
  expect(start).toBeGreaterThan(0);
  expect(end).toBeGreaterThan(start);
  const cancellationGuard = script.match(/function kidsSessionCancelled\(\) \{[\s\S]*?\n\}/)?.[0];
  expect(cancellationGuard).toBeDefined();
  const factory = new Function("status", "initialChecked", "selectedChecked", "alreadyTouched", "calendarCancelled", [
    "let dispatch;",
    "let saves = 0;",
    "const kidsUi = { days: { addEventListener: (_type, callback) => { dispatch = callback; } } };",
    "const kidsSnapshot = { calendarCancelled, session: { state: 'scheduled' },",
    "  participants: [{ athleteId: 'athlete-1', status }] };",
    "let kidsLoading = false, kidsCalendarBusy = false, kidsWriteAllowed = true;",
    "let kidsConflict = false;",
    "const kidsPresent = new Map([['athlete-1', initialChecked]]);",
    "const kidsTouchedAthletes = new Set(alreadyTouched ? ['athlete-1'] : []);",
    "const kidsContentAssignments = new Map([['athlete-1', new Set([0])]]);",
    "const renderKidsAssignmentMatrix = () => {};",
    "const markKidsDraftDirty = () => { saves++; };",
    cancellationGuard,
    script.slice(start, end),
    "dispatch({ target: { dataset: { kidsAthleteId: 'athlete-1' },",
    "  checked: selectedChecked, type: 'checkbox' } });",
    "return { saves, touched: kidsTouchedAthletes.has('athlete-1'),",
    "  checked: kidsPresent.get('athlete-1') };",
  ].join("\n")) as (
    status: string, initialChecked: boolean, selectedChecked: boolean,
    alreadyTouched: boolean, calendarCancelled: boolean,
  ) => DayEditState;
  return factory(status, initialChecked, selectedChecked, alreadyTouched, calendarCancelled);
}

describe("ANW-03: measured Kids daily POST is not scheduled for a no-op", () => {
  it("preserves explicit absent answers for previously open or excused athletes", () => {
    expect(kidsDayStatus("open", false, false)).toEqual({
      saves: 1, touched: true, checked: false,
    });
    expect(kidsDayStatus("excused", false, false)).toEqual({
      saves: 1, touched: true, checked: false,
    });
  });
  it("ignores identical confirmed or already-touched status but saves actual changes", () => {
    expect(kidsDayStatus("present", true, true)).toEqual({
      saves: 0, touched: false, checked: true,
    });
    expect(kidsDayStatus("absent", false, false)).toEqual({
      saves: 0, touched: false, checked: false,
    });
    expect(kidsDayStatus("open", false, false, true)).toEqual({
      saves: 0, touched: true, checked: false,
    });
    expect(kidsDayStatus("present", true, false)).toEqual({
      saves: 1, touched: true, checked: false,
    });
  });
  it("does not mutate attendance or schedule an autosave on a calendar-cancelled day", () => {
    expect(kidsDayStatus("present", true, false, false, true)).toEqual({
      saves: 0, touched: false, checked: true,
    });
  });
  it("retains the same guard for U12 and U14, note, trainer and content changes", () => {
    for (const prefix of ["u12", "u14", "kids"]) {
      // The three generated editors intentionally share the canonical source.
      const source = prefix === "kids" ? ULC_KIDS_SCRIPT :
        prefix === "u14" ? ULC_U14_SCRIPT : ULC_U12_SCRIPT;
      expect(source).toContain("if (" + prefix + "TouchedAthletes.has(athleteId)");
      expect(source).toContain(
        ': checked ? person.status === "present" : person.status === "absent") return;',
      );
      expect(source).toContain(
        "if (" + prefix + "Note === event.target.value) return;",
      );
      expect(source).toContain(
        "if (" + prefix + "TrainerPresent.has(trainerId) === (input.checked === true)) return;",
      );
      expect(source).toContain(
        "if (" + prefix + "ContentItems[index].detail === input.value) return;",
      );
    }
    const source = ULC_KIDS_SCRIPT;
    expect(source).toContain("expectedRevision: kidsSnapshot.session?.revision ?? null");
    expect(source).toContain("if (error?.status === 409)");
    expect(source).toContain("if (kidsDirtyDates.size === 0) return true;");
  });
});


type DeferredKidsNav = {
  queue: (kind: "select" | "move" | "today", value?: string | number) => boolean;
  finishSave: (ok: boolean) => void;
  expireSession: () => void;
  state: () => { busy: boolean; date: string; actions: string[]; messages: string[] };
};
function deferredKidsNavigationHarness(selected = "2026-12-15"): DeferredKidsNav {
  const script = ULC_KIDS_SCRIPT;
  const start = script.indexOf("function kidsQueueCalendarNavigation(");
  const end = script.indexOf("async function kidsNavigateCalendarDate(", start);
  expect(start).toBeGreaterThan(0);
  expect(end).toBeGreaterThan(start);
  const make = new Function([
    "let attendanceSessionGeneration = 1;",
    "const kidsFollowGroupCalendar = true;",
    "let kidsSaving = true, kidsLoading = false, kidsCalendarBusy = false, kidsReady = true;",
    "let kidsLoadedDate = '2026-12-08', kidsLoadedGroupId = 'g';",
    "const kidsUi = { date: { value: " + JSON.stringify(selected) + " },",
    "  group: { value: 'g' }, message: {} };",
    "let finishSave; const actions = [], messages = [];",
    "const kidsFlushChanges = () => new Promise(resolve => { finishSave = resolve; });",
    "const refreshKidsControls = () => {};",
    "const showMessage = (_el, message) => { messages.push(message); };",
    "async function kidsChangeDate() { actions.push('select'); }",
    "async function kidsMoveDate(offset) { actions.push('move:' + offset); }",
    "async function kidsGoToday() { actions.push('today'); }",
    script.slice(start, end),
    "return {",
    "  queue: kidsQueueCalendarNavigation,",
    "  finishSave: ok => { kidsSaving = false; finishSave(ok); },",
    "  expireSession: () => { attendanceSessionGeneration++; },",
    "  state: () => ({ busy: kidsCalendarBusy, date: kidsUi.date.value,",
    "    actions: [...actions], messages: [...messages] })",
    "};",
  ].join("\n")) as () => DeferredKidsNav;
  return make();
}
const settleDeferredKidsNavigation = () => new Promise<void>(
  (resolve) => setTimeout(resolve, 0),
);

describe("ANW-04: Kids date click during an in-flight CAS save", () => {
  it("accepts a calendar dropdown click immediately and navigates exactly once after save", async () => {
    const h = deferredKidsNavigationHarness();
    expect(h.queue("select", "2026-12-15")).toBe(true);
    expect(h.state()).toMatchObject({ busy: true, actions: [] });
    expect(h.state().messages.at(-1)).toContain("Wird gespeichert");
    expect(h.queue("select", "2026-12-22")).toBe(false); // locked once captured
    h.finishSave(true);
    await settleDeferredKidsNavigation();
    expect(h.state()).toMatchObject({
      busy: false, date: "2026-12-15", actions: ["select"],
    });
  });
  it("preserves old date and never loads another day after failed or ambiguous save", async () => {
    const h = deferredKidsNavigationHarness();
    expect(h.queue("select", "2026-12-15")).toBe(true);
    h.finishSave(false);
    await settleDeferredKidsNavigation();
    expect(h.state()).toMatchObject({
      busy: false, date: "2026-12-08", actions: [],
    });
  });
  it("supports arrows/today but never navigates a stale signed-in session", async () => {
    const arrow = deferredKidsNavigationHarness("2026-12-08");
    expect(arrow.queue("move", 1)).toBe(true);
    arrow.finishSave(true);
    await settleDeferredKidsNavigation();
    expect(arrow.state().actions).toEqual(["move:1"]);

    const today = deferredKidsNavigationHarness("2026-12-08");
    expect(today.queue("today")).toBe(true);
    today.finishSave(true);
    await settleDeferredKidsNavigation();
    expect(today.state().actions).toEqual(["today"]);

    const stale = deferredKidsNavigationHarness();
    expect(stale.queue("select", "2026-12-15")).toBe(true);
    stale.expireSession();
    stale.finishSave(true);
    await settleDeferredKidsNavigation();
    expect(stale.state().actions).toEqual([]);
  });
  it("keeps U12/U14 saving controls unchanged, and Kids connects all three date actions", () => {
    expect(ULC_KIDS_SCRIPT).toContain(
      "(!kidsFollowGroupCalendar && kidsSaving)",
    );
    for (const [prefix, script] of [
      ["u12", ULC_U12_SCRIPT],
      ["u14", ULC_U14_SCRIPT],
    ] as const) {
      expect(script).toContain(
        "(!" + prefix + "FollowGroupCalendar && " + prefix + "Saving)",
      );
      expect(script).toContain(
        "if (" + prefix + "Saving && " + prefix + "QueueCalendarNavigation",
      );
    }
    for (const action of [
      'kidsQueueCalendarNavigation("select", kidsUi.date?.value)',
      'kidsQueueCalendarNavigation("move", offset)',
      'kidsQueueCalendarNavigation("today")',
    ]) expect(ULC_KIDS_SCRIPT).toContain(action);
    expect(ULC_KIDS_SCRIPT).toContain("await kidsFlushChanges()");
    expect(ULC_KIDS_SCRIPT).toContain("generation !== attendanceSessionGeneration");
  });
});
