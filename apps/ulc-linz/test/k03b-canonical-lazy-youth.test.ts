import { describe, expect, it } from "vitest";
import { ULC_U12_SCRIPT } from "../worker/u12-ui";
import { ULC_U14_SCRIPT, ULC_KIDS_SCRIPT } from "../worker/youth-attendance-ui";
import { ULC_LINZ_APP_SCRIPT } from "../worker/ui";

describe("K03b: P05 lazy youth loading from canonical worker source", () => {
  for (const [label, script, section] of [
    ["U12", ULC_U12_SCRIPT, "u12"],
    ["U14", ULC_U14_SCRIPT, "u14"],
    ["Kindertraining (Kids)", ULC_KIDS_SCRIPT, "kids"],
  ] as const) {
    it(label + " retains permission checks at login and loads session only if visible", () => {
      const area = section.charAt(0).toUpperCase() + section.slice(1);
      const start = script.indexOf("async function bootstrap" + area + "()");
      const end = script.indexOf("// Older ", start);
      expect(start).toBeGreaterThan(0);
      expect(end).toBeGreaterThan(start);
      const bootstrap = script.slice(start, end);
      expect(bootstrap).toContain('requestJson("/api/modules/' + section + '")');
      expect(bootstrap).toContain("payload?.access?.view !== true");
      expect(bootstrap).toContain("P05_SESSION_LAZY_BOOT");
      expect(bootstrap).toContain(
        "[data-app-section='" + section + "']:not([hidden])",
      );
      expect(bootstrap).toContain("await load" + area + "Attendance()");
      const prepare = "function prepare" + area + "View()";
      const prepareAt = script.indexOf(prepare);
      expect(prepareAt).toBeGreaterThan(0);
      expect(script.slice(prepareAt, prepareAt + 1300))
        .toContain("load" + area + "Attendance()");
      expect(script).toContain("async function save" + area + "Attendance()");
      expect(script).toContain("schedule" + area + "AutoSave()");
      expect(script).toContain("expectedRevision");
      expect(script).toContain("attendanceSessionGeneration");
      expect(() => new Function(script)).not.toThrow();
    });
  }

  it("embeds the same deferred code into the full UI for all three areas", () => {
    expect(ULC_LINZ_APP_SCRIPT).toContain("P05_SESSION_LAZY_BOOT");
    for (const section of ["u12", "u14", "kids"]) {
      expect(ULC_LINZ_APP_SCRIPT).toContain(
        "[data-app-section='" + section + "']:not([hidden])",
      );
    }
    expect(ULC_LINZ_APP_SCRIPT).toContain("resetU12SessionState");
    expect(ULC_LINZ_APP_SCRIPT).toContain("refreshAppAvailability");
  });
});
