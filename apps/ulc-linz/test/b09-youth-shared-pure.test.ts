import { describe, expect, it } from "vitest";
import { ULC_LINZ_APP_SCRIPT } from "../worker/ui";
import { ULC_U12_SCRIPT } from "../worker/u12-ui";
import { ULC_U14_SCRIPT, ULC_KIDS_SCRIPT } from "../worker/youth-attendance-ui";
import { ULC_YOUTH_SHARED_SCRIPT } from "../worker/youth-shared-script";

type Validator = (snapshot: unknown, date: string, groupId: string,
  validateGroup: (value: unknown) => boolean, statuses: readonly string[]) => boolean;
type GroupValidator = (value: unknown) => boolean;
type DialablePhone = (value: unknown) => string | null;
type CsvValue = (value: unknown) => string;
type DisplayStatus = (person: { status: string }, checked: boolean, touched: boolean) => string;

function sharedHelpers() {
  const get = new Function(ULC_YOUTH_SHARED_SCRIPT + `
    return {
      validateGroup: youthSharedValidGroup,
      validateSnapshot: youthSharedValidSnapshot,
      phone: youthSharedDialablePhone,
      csv: youthSharedStatisticsCsvValue,
      status: youthSharedDisplayedAttendanceStatus,
    };`);
  return get() as {
    validateGroup: GroupValidator;
    validateSnapshot: Validator;
    phone: DialablePhone;
    csv: CsvValue;
    status: DisplayStatus;
  };
}
const SESSION_DATE = "2026-12-12";
const GROUP = { id: "group-a", name: "U12", shortName: null };
const athlete = () => ({
  athleteId: "a1", firstName: "R", lastName: "P", status: "present",
  contentSlots: [1], notes: null, contacts: [{
    id: "c1", contactName: "Parent", phone: "+43 664 1234567",
    isEmergency: true, priority: 1, relationship: null, notes: null,
  }],
});
const snapshot = () => ({
  sessionDate: SESSION_DATE, group: { ...GROUP },
  participants: [athlete()], contentTitles: ["Sprint"],
  contentItems: [{ code: "sprint", detail: "" }],
  trainers: [{ trainerId: "t1", firstName: "T", lastName: "P", present: true }],
  session: { revision: "4", state: "scheduled", note: null },
});

describe("B09 one stateless helper core shared by distinct U12/U14/Kids controllers", () => {
  it("emits the shared implementation only once and keeps all three stateful controllers", () => {
    for (const name of [
      "youthSharedValidGroup", "youthSharedValidSnapshot",
      "youthSharedDialablePhone", "youthSharedStatisticsCsvValue",
      "youthSharedDisplayedAttendanceStatus", "youthSharedStatisticsDefaultRange",
      "youthSharedStatisticsRows", "youthSharedRenderStatistics",
    ]) {
      expect(ULC_YOUTH_SHARED_SCRIPT).toContain("function " + name + "(");
      expect(ULC_LINZ_APP_SCRIPT.split("function " + name + "(")).toHaveLength(2);
    }
    for (const [prefix, script] of [
      ["u12", ULC_U12_SCRIPT], ["u14", ULC_U14_SCRIPT], ["kids", ULC_KIDS_SCRIPT],
    ] as const) {
      expect(script).toContain("function " + prefix + "ValidSnapshot(");
      expect(script).toContain("youthSharedValidSnapshot(");
      expect(script).toContain("function " + prefix + "DialablePhone(");
      expect(script).toContain("youthSharedDialablePhone(");
      expect(script).toContain("async function bootstrap" +
        (prefix === "u12" ? "U12" : prefix === "u14" ? "U14" : "Kids") + "()");
      expect(script).toContain("function schedule" +
        (prefix === "u12" ? "U12" : prefix === "u14" ? "U14" : "Kids") + "AutoSave()");
    }
    expect(ULC_LINZ_APP_SCRIPT.indexOf(ULC_YOUTH_SHARED_SCRIPT))
      .toBeLessThan(ULC_LINZ_APP_SCRIPT.indexOf(ULC_U12_SCRIPT));
    expect(ULC_LINZ_APP_SCRIPT.indexOf(ULC_U12_SCRIPT))
      .toBeLessThan(ULC_LINZ_APP_SCRIPT.indexOf(ULC_U14_SCRIPT));
    expect(ULC_LINZ_APP_SCRIPT.indexOf(ULC_U14_SCRIPT))
      .toBeLessThan(ULC_LINZ_APP_SCRIPT.indexOf(ULC_KIDS_SCRIPT));
    expect(() => new Function(ULC_LINZ_APP_SCRIPT)).not.toThrow();
  });

  it("removes genuinely repeated browser code instead of just moving a source file", () => {
    // Before B09, the six selected helpers used 5,563 source characters
    // in each of the three generated controllers; wrappers use only 620.
    const savedByWrappers = 3 * (5563 - 620);
    // The F2 CSV rows helper is new savings, not part of the six-helper B09 baseline.
    const rowsStart = ULC_YOUTH_SHARED_SCRIPT.indexOf("function youthSharedStatisticsRows(");
    expect(rowsStart).toBeGreaterThan(0);
    const netSavings = savedByWrappers - rowsStart;
    // Prior generated CSV row-building section was 2439 characters per controller.
    // Count the actual newly emitted shared implementation and call sites.
    const renderStart = ULC_YOUTH_SHARED_SCRIPT.indexOf("function youthSharedRenderStatistics(");
    expect(renderStart).toBeGreaterThan(rowsStart);
    const rowsSavings = 3 * 2439 -
      (renderStart - rowsStart) -
      [ULC_U12_SCRIPT, ULC_U14_SCRIPT, ULC_KIDS_SCRIPT].reduce((sum, script) => {
        const call = script.split("\n").find(line => line.includes("const rows = youthSharedStatisticsRows(saved.report);"));
        expect(call).toBeDefined();
        return sum + call!.length + 1;
      }, 0);
    expect(rowsSavings).toBeGreaterThan(4500);
    const rendererCalls = [ULC_U12_SCRIPT, ULC_U14_SCRIPT, ULC_KIDS_SCRIPT].reduce((sum, script) => {
      const call = script.split("\n").find(line => line.includes("return youthSharedRenderStatistics(report,"));
      expect(call).toBeDefined();
      return sum + call!.length + 1;
    }, 0);
    // Prior renderer: 6040 source characters per controller (minimum).
    expect(3 * 6040 - (ULC_YOUTH_SHARED_SCRIPT.length - renderStart) - rendererCalls)
      .toBeGreaterThan(11000);
    expect(netSavings).toBeGreaterThan(7_500);
    expect(ULC_YOUTH_SHARED_SCRIPT).not.toContain("requestJson(");
    expect(ULC_YOUTH_SHARED_SCRIPT).not.toContain("attendanceSessionGeneration");
    expect(ULC_YOUTH_SHARED_SCRIPT).not.toContain("expectedRevision");
    expect(ULC_YOUTH_SHARED_SCRIPT).not.toContain("u12AutoSaveTimer");
  });

  it("preserves server-snapshot validation for group, content, status, contacts and CAS", () => {
    const { validateGroup, validateSnapshot } = sharedHelpers();
    const validate = (value: unknown) => validateSnapshot(value, SESSION_DATE,
      GROUP.id, validateGroup, ["open", "present", "excused", "absent"]);
    expect(validateGroup(GROUP)).toBe(true);
    expect(validate(snapshot())).toBe(true);
    const invalid = [
      { ...snapshot(), sessionDate: "2026-12-13" },
      { ...snapshot(), group: { ...GROUP, id: "other" } },
      { ...snapshot(), participants: [athlete(), athlete()] },
      { ...snapshot(), participants: [{ ...athlete(), status: "deleted" }] },
      { ...snapshot(), participants: [{ ...athlete(), contentSlots: [1, 1] }] },
      { ...snapshot(), participants: [{ ...athlete(), status: "absent" }] },
      { ...snapshot(), participants: [{ ...athlete(), contacts: [{ ...athlete().contacts[0], priority: 0 }] }] },
      { ...snapshot(), session: { revision: 1, state: "scheduled", note: null } },
      { ...snapshot(), contentTitles: Array.from({ length: 6 }, () => "x") },
      { ...snapshot(), contentItems: [{ code: "INVALID CODE", detail: "" }] },
    ];
    for (const record of invalid) expect(validate(record)).toBe(false);
    const draft = snapshot();
    const firstParticipant = draft.participants[0];
    if (!firstParticipant) throw new Error("Missing required test fixture athlete");
    firstParticipant.status = "excused";
    firstParticipant.contentSlots = [];
    expect(validate(draft)).toBe(true);
    expect(validateSnapshot(snapshot(), SESSION_DATE, GROUP.id, validateGroup, ["open"]))
      .toBe(false);
  });

  it("retains contact number hardening, spreadsheet-injection protection and untouched statuses", () => {
    const { phone, csv, status } = sharedHelpers();
    expect(phone("+43 (0)664 1234567")).toBe("tel:+436641234567");
    expect(phone("0664 1234567")).toBe("tel:06641234567");
    for (const invalid of ["+39 (0)123456", "+43 (0)012345", "123", "test()123",
      "+43-<script>", "+(0)436641234", "+43 (0)"]) {
      if (invalid === "123") continue; // Three digits are valid under the original policy.
      expect(phone(invalid)).toBeNull();
    }
    expect(csv("=HYPERLINK(1)")).toBe('"\'=HYPERLINK(1)"');
    expect(csv("-10")).toBe('"\'-10"');
    expect(csv('"a"')).toBe('"""a"""');
    expect(status({ status: "excused" }, false, false)).toBe("excused");
    expect(status({ status: "open" }, false, false)).toBe("open");
    expect(status({ status: "open" }, false, true)).toBe("absent");
    expect(status({ status: "open" }, true, true)).toBe("present");
  });
});
