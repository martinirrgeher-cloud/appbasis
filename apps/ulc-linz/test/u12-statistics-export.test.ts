import { describe, expect, it } from "vitest";
import { ULC_LINZ_APP_HTML, ULC_LINZ_APP_SCRIPT } from "../worker/ui";
import { ULC_YOUTH_SHARED_SCRIPT } from "../worker/youth-shared-script";
import { ULC_U12_SCRIPT } from "../worker/u12-ui";
import { ULC_U14_SCRIPT, ULC_KIDS_SCRIPT } from "../worker/youth-attendance-ui";

describe("ULC Nachwuchsstatistik CSV-Export", () => {
  it("exposes a disabled export until the requested report is loaded", () => {
    expect(ULC_LINZ_APP_HTML).toContain('id="u12-statistics-export" disabled');
    expect(ULC_LINZ_APP_SCRIPT).toContain('u12StatisticsExport = { groupId, from, to, report: payload.report }');
    expect(ULC_LINZ_APP_SCRIPT).toContain('saved.groupId !== u12Ui.group?.value');
    expect(ULC_LINZ_APP_SCRIPT).toContain('saved.from !== u12Ui.statsFrom?.value');
    expect(ULC_LINZ_APP_SCRIPT).toContain('saved.to !== u12Ui.statsTo?.value');
  });

  it("exports all five report views, including incomplete and unidentified records", () => {
    for (const field of [
      "report.months", "report.trainings", "report.athletes", "report.categories",
      "report.trainers", "report.summary.openStatuses",
      "report.summary.unidentifiedTrainerAttendances", "athlete.categories",
    ]) expect(ULC_LINZ_APP_SCRIPT).toContain(field);
    expect(ULC_LINZ_APP_SCRIPT).toContain('type: "text/csv;charset=utf-8"');
    expect(ULC_LINZ_APP_SCRIPT).toContain('u12Ui.statsExport?.addEventListener("click", exportU12StatisticsCsv)');
  });

  it("quotes CSV cells, protects formula values, and invalidates export on logout, reload and close", () => {
    expect(ULC_LINZ_APP_SCRIPT).toContain("function u12StatisticsCsvValue(value)");
    expect(ULC_LINZ_APP_SCRIPT).toContain('safe.replace(/"/g,');
    expect(ULC_LINZ_APP_SCRIPT).toContain('u12StatisticsExport = null;');
    expect(ULC_LINZ_APP_SCRIPT).toContain('URL.revokeObjectURL(url)');
    expect(ULC_LINZ_APP_SCRIPT).toContain('link.remove()');
  });
  it("emits real BOM and CRLF delimiters instead of literal backslash sequences", () => {
    // Extract the actual generated worker code so escaped template-string output
    // cannot accidentally satisfy a superficial source assertion.
    const csvLine = ULC_LINZ_APP_SCRIPT.split("\n").find(line => line.includes("const csv = "));
    expect(csvLine).toBeDefined();
    const makeCsv = new Function("rows", "u12StatisticsCsvValue", csvLine! + "\nreturn csv;");
    const csv = makeCsv([["Bereich", "Wert"], ["Trainer", "Müller"]], (value: unknown) =>
      '"' + String(value).replace(/"/g, '""') + '"') as string;
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain("\r\n");
    expect(csv).not.toContain(String.raw`\\uFEFF`);
    expect(csv).not.toContain(String.raw`\\r\\n`);
  });

  it("prevents spreadsheet formula execution even after leading whitespace", () => {
    const start = ULC_LINZ_APP_SCRIPT.indexOf("function u12StatisticsCsvValue(value)");
    const end = ULC_LINZ_APP_SCRIPT.indexOf("\nfunction exportU12StatisticsCsv()", start);
    expect(start).toBeGreaterThanOrEqual(0);
    expect(end).toBeGreaterThan(start);
    const csvValue = new Function(
      ULC_YOUTH_SHARED_SCRIPT + "\n" + ULC_LINZ_APP_SCRIPT.slice(start, end) +
        "\nreturn u12StatisticsCsvValue;",
    )() as (value: unknown) => string;
    for (const input of ["=1+1", "+SUM(A1)", "-1+2", "@cmd", " \t=1+1", "\r+1"]) {
      expect(csvValue(input)).toBe('"' + "'" + input + '"');
    }
    expect(csvValue('Müller "Test"')).toBe('"Müller ""Test"""');
    expect(csvValue("Trainer")).toBe('"Trainer"');
  });


  it("F2 shares the entire report-row construction with byte-compatible CSV contents in all three views", () => {
    const report = {"summary":{"trainings":2,"attendance":3,"trainerAttendances":4,"categories":1,"evaluatedStatuses":5,"openStatuses":2,"unidentifiedTrainerAttendances":1},"months":[{"month":"2026-12","trainings":2,"attendance":3,"trainerAttendances":4}],"trainings":[{"date":"2026-12-01","presentCount":3,"registeredCount":5,"openCount":2,"categoryCount":1,"trainerPresentCount":2}],"athletes":[{"lastName":"Müller","firstName":"A","attended":1,"evaluated":2,"openCount":1,"attendancePercent":50,"categories":[{"label":"Sprint","count":1}]},{"lastName":"=1+1","firstName":"B","attended":0,"evaluated":0,"openCount":1,"attendancePercent":null}],"categories":[{"label":"Sprint","trainings":2,"assignments":3}],"trainers":[{"lastName":"Test","firstName":"C","attended":2}]};
    const rows = new Function(ULC_YOUTH_SHARED_SCRIPT + "\nreturn youthSharedStatisticsRows;")() as
      (report: unknown) => unknown[][];
    const expected = [["Bereich","Datum/Monat","Name/Kategorie","Kennzahl","Wert","Zusatz"],["Übersicht","","","Trainings",2,""],["Übersicht","","","Anwesenheiten",3,""],["Übersicht","","","Trainer-Einsätze",4,""],["Übersicht","","","Kategorien",1,""],["Übersicht","","","Geklärte Status",5,""],["Übersicht","","","Offene Status",2,""],["Monate","2026-12","","Trainings",2,""],["Monate","2026-12","","Anwesenheiten",3,""],["Monate","2026-12","","Trainer-Einsätze",4,""],["Trainings","2026-12-01","","Anwesende",3,""],["Trainings","2026-12-01","","Erfasste",5,""],["Trainings","2026-12-01","","Offene",2,""],["Trainings","2026-12-01","","Kategorien",1,""],["Trainings","2026-12-01","","Trainer",2,""],["Athleten","","Müller A","Anwesend",1,""],["Athleten","","Müller A","Gewertet",2,""],["Athleten","","Müller A","Offen",1,""],["Athleten","","Müller A","Quote (%)",50,""],["Athleten-Kategorien","","Müller A","Sprint",1,""],["Athleten","","=1+1 B","Anwesend",0,""],["Athleten","","=1+1 B","Gewertet",0,""],["Athleten","","=1+1 B","Offen",1,""],["Athleten","","=1+1 B","Quote (%)","",""],["Kategorien","","Sprint","Trainings",2,""],["Kategorien","","Sprint","Zuordnungen",3,""],["Trainer","","Test C","Einsätze",2,""],["Trainer","","Nicht mehr zuordenbar","Einsätze",1,""]];
    expect(rows(report)).toEqual(expected);
    for (const script of [ULC_U12_SCRIPT, ULC_U14_SCRIPT, ULC_KIDS_SCRIPT]) {
      expect(script).toContain("const rows = youthSharedStatisticsRows(saved.report);");
      expect(script).not.toContain('const rows = [["Bereich", "Datum/Monat"');
    }
    expect(ULC_LINZ_APP_SCRIPT.split("function youthSharedStatisticsRows(")).toHaveLength(2);
  });
});
