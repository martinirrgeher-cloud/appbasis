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
  it("F2 renders all statistics in one shared implementation, preserving independent DOM targets and area labels", () => {
    type Node = {
      tag: string; className: string; textContent: string; children: Node[];
      append: (...items: Node[]) => void; replaceChildren: () => void;
    };
    function node(tag: string): Node {
      return { tag, className: "", textContent: "", children: [],
        append(...items) { this.children.push(...items); },
        replaceChildren() { this.children = []; this.textContent = ""; } };
    }
    const document = { createElement: node };
    const makeUi = () => ({
      statsSummary: node("summary"), statsCompleteness: node("completeness"),
      statsMonths: node("months"), statsTrainings: node("trainings"),
      statsAthletes: node("athletes"), statsCategories: node("categories"),
      statsTrainers: node("trainers"),
    });
    const report = {
      summary: { trainings: 1, attendance: 1, trainerAttendances: 2, categories: 1,
        evaluatedStatuses: 2, openStatuses: 1, unidentifiedTrainerAttendances: 1 },
      months: [{ month: "2026-12", trainings: 1, attendance: 1, trainerAttendances: 2 }],
      trainings: [{ date: "2026-12-01", presentCount: 1, registeredCount: 3,
        openCount: 1, categoryCount: 1, trainerPresentCount: 2 }],
      athletes: [{ firstName: "A", lastName: "<Test>", attended: 1, evaluated: 2,
        attendancePercent: 50, openCount: 1, categories: [{ label: "Sprint", count: 1 }] }],
      categories: [{ label: "Sprint", trainings: 1, assignments: 1 }],
      trainers: [{ firstName: "B", lastName: "Trainer", attended: 1 }],
    };
    const empty = { ...report, summary: { ...report.summary, trainings: 0,
      attendance: 0, trainerAttendances: 0, categories: 0, evaluatedStatuses: 0,
      openStatuses: 0, unidentifiedTrainerAttendances: 0 },
      months: [], trainings: [], athletes: [], categories: [], trainers: [] };
    const views = [["u12", "U12", ULC_U12_SCRIPT], ["u14", "U14", ULC_U14_SCRIPT],
      ["kids", "Kids", ULC_KIDS_SCRIPT]] as const;
    const rendered = views.map(([prefix, label, script]) => {
      const ui = makeUi();
      const appendStart = script.indexOf("function append" + label + "StatisticsLine(");
      const appendEnd = script.indexOf("\nfunction " + prefix + "StatisticsCsvValue(", appendStart);
      const renderStart = script.indexOf("function render" + label + "Statistics(");
      const renderEnd = script.indexOf("\nasync function load" + label + "Statistics(", renderStart);
      expect(appendStart).toBeGreaterThanOrEqual(0);
      expect(appendEnd).toBeGreaterThan(appendStart);
      expect(renderStart).toBeGreaterThan(appendEnd);
      expect(renderEnd).toBeGreaterThan(renderStart);
      const render = new Function("document", prefix + "Ui", "germanDate",
        ULC_YOUTH_SHARED_SCRIPT + script.slice(appendStart, appendEnd) + "\n" +
        script.slice(renderStart, renderEnd) + "\nreturn render" + label + "Statistics;")(
          document, ui, (date: string) => date) as (report: unknown) => void;
      render(report);
      expect(ui.statsSummary.children).toHaveLength(4);
      expect(ui.statsSummary.children[0]?.className).toBe(prefix + "-statistics-kpi");
      expect(ui.statsCompleteness.textContent).toContain("2 von 3");
      expect(ui.statsMonths.children).toHaveLength(1);
      expect(ui.statsTrainings.children).toHaveLength(1);
      expect(ui.statsAthletes.children[0]?.className).toBe(prefix + "-statistics-athlete");
      expect(ui.statsAthletes.children[0]?.children[0]?.children[0]?.textContent).toBe("<Test> A");
      expect(ui.statsCategories.children).toHaveLength(1);
      expect(ui.statsTrainers.children).toHaveLength(2);
      expect(() => render(null)).toThrow(label + "_STATISTICS_INVALID");
      return { ui, label, render };
    });
    const first = rendered[0]!;
    first.render(empty);
    expect(first.ui.statsTrainings.children[0]?.textContent).toBe("Keine gespeicherten U12-Trainings im Zeitraum.");
    for (const other of rendered.slice(1)) {
      expect(other.ui.statsAthletes.children[0]?.tag).toBe("details");
      other.render(empty);
      expect(other.ui.statsAthletes.children[0]?.textContent).toBe("Keine " + other.label + "-Athleten im Zeitraum.");
    }
  });

});
