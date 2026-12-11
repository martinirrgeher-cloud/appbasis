import { describe, expect, it } from "vitest";

import {
  ULC_LINZ_APP_CSS,
  ULC_LINZ_APP_HTML,
  ULC_LINZ_APP_SCRIPT,
} from "../worker/ui";

describe("ULC Kindertraining weekly attendance UI", () => {
  it("ships a mobile weekly attendance workspace", () => {
    expect(ULC_LINZ_APP_HTML).toContain(
      'data-nav-view="attendance" data-nav-priority="2" aria-expanded="false"',
    );
    expect(ULC_LINZ_APP_HTML).toContain(
      'data-app-section="kindertraining"',
    );
    expect(ULC_LINZ_APP_HTML).toContain('id="kindertraining-group"');
    expect(ULC_LINZ_APP_HTML).toContain('id="kindertraining-week-prev"');
    expect(ULC_LINZ_APP_HTML).toContain('id="kindertraining-week-next"');
    expect(ULC_LINZ_APP_HTML).toContain('id="kindertraining-week-current"');
    expect(ULC_LINZ_APP_HTML).toContain('id="kindertraining-week-days"');
    expect(ULC_LINZ_APP_HTML).toContain('id="kindertraining-week-save"');
    expect(ULC_LINZ_APP_HTML).not.toContain('id="kindertraining-date"');
    expect(ULC_LINZ_APP_CSS).toContain(".kindertraining-statuses");
    expect(ULC_LINZ_APP_CSS).toContain(".kindertraining-week-savebar");
    expect(ULC_LINZ_APP_CSS).toContain(
      '.kindertraining-status[data-status="present"][aria-pressed="true"]',
    );
  });

  it("separates preregistration from actual trainer attendance", () => {
    expect(ULC_LINZ_APP_HTML).toContain("<h2>Anwesenheit</h2>");
    expect(ULC_LINZ_APP_HTML).toContain("Gruppe auswählen");
    expect(ULC_LINZ_APP_HTML).toContain("<h1>Anwesenheit</h1>");
    expect(ULC_LINZ_APP_HTML).toContain('id="kindertraining-categories"');
    expect(ULC_LINZ_APP_HTML).toContain('class="kindertraining-head"');
    expect(ULC_LINZ_APP_HTML).not.toContain("Die ganze Trainingswoche im Blick: Voranmeldungen prüfen");
    expect(ULC_LINZ_APP_HTML).toContain(
      "Änderungen werden automatisch gespeichert.",
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      '"Voranmeldung: " + kindertrainingRegistrationLabel(participant.intention)',
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain('"Noch offen"');
    expect(ULC_LINZ_APP_HTML).not.toContain("<h2>Kindertraining</h2>");
    expect(ULC_LINZ_APP_HTML).not.toContain("<h1>Kindertraining</h1>");
  });

  it("loads only group-calendar-authorized days using protected Kindertraining endpoints", () => {
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      'requestJson("/api/modules/kindertraining")',
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      '"/api/modules/kindertraining/session?groupId="',
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      '"/api/modules/kindertraining/calendar?groupId="',
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "const dates = calendar.dates;",
    );
    // K03b: the signed P04 single-read weekly batch replaces seven startup
    // calls, while the exact protected daily reads remain a safe fallback.
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      '"\/api/modules/kindertraining/sessions?groupId=" +',
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "const legacyDailyRead = () => Promise.allSettled(",
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "const responses = dates.length === 0 ? [] : await (async () => {",
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "if (error?.status === 401 || error?.status === 403) throw error;",
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain("kindertrainingWeekFailedDates = failedDates;");
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "for (const sessionDate of kindertrainingWeekCalendarDates)",
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "Die übrigen geplanten Tage bleiben sichtbar.",
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "kindertrainingWeekSnapshots = snapshots;",
    );
    expect(ULC_LINZ_APP_SCRIPT).not.toContain("organizationId:");
    expect(ULC_LINZ_APP_SCRIPT).not.toContain("moduleId:");
    expect(ULC_LINZ_APP_SCRIPT).not.toContain("innerHTML");
  });

  it("keeps touch status controls and saves only changed days as full snapshots", () => {
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      'for (const status of ["open", "present", "excused", "absent"])',
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      '["present", "Alle anwesend"]',
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      '["open", "Alle offen"]',
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "kindertrainingWeekDirtyDates.add(sessionDate);",
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "const dirtySnapshots = kindertrainingWeekSnapshots.filter",
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain("Promise.allSettled(");
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "expectedRevision: snapshot.session?.revision ?? null",
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "attendance: snapshot.participants.map",
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain("scheduleKindertrainingWeekAutosave();");
    expect(ULC_LINZ_APP_SCRIPT).toContain("await flushKindertrainingWeekChanges()");
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "const groupId = kindertrainingLoadedGroupId || elements.kindertrainingGroup?.value ||",
    );
    expect(ULC_LINZ_APP_SCRIPT).not.toContain("discardKindertrainingWeekChanges");
    expect(ULC_LINZ_APP_SCRIPT).not.toContain("Wirklich verwerfen?");
  });
  it("adds a permission-scoped, read-only preregistration matrix without changing trainer attendance", () => {
    expect(ULC_LINZ_APP_HTML).toContain('id="kindertraining-matrix-toggle"');
    expect(ULC_LINZ_APP_HTML).toContain('id="kindertraining-registration-matrix"');
    expect(ULC_LINZ_APP_HTML).toContain('id="kindertraining-registration-matrix-scroll"');
    expect(ULC_LINZ_APP_HTML).toContain('aria-controls="kindertraining-registration-matrix"');
    expect(ULC_LINZ_APP_CSS).toContain(".kindertraining-registration-matrix__scroll");
    expect(ULC_LINZ_APP_CSS).toContain("overflow-x: auto");
    expect(ULC_LINZ_APP_SCRIPT).toContain('group?.attendanceMode === "self_registration"');
    expect(ULC_LINZ_APP_SCRIPT).toContain("kindertrainingLoadedGroupId === groupId");
    expect(ULC_LINZ_APP_SCRIPT).toContain("scroll.replaceChildren(table)");
    expect(ULC_LINZ_APP_SCRIPT).not.toContain("innerHTML");
  });

  it("auto-saves after a quiet period, preserves manual retry, and flushes on navigation", () => {
    expect(ULC_LINZ_APP_HTML).toContain("💾 Jetzt speichern");
    expect(ULC_LINZ_APP_SCRIPT).toContain("kindertrainingWeekAutosaveTimer = window.setTimeout");
    expect(ULC_LINZ_APP_SCRIPT).toContain("}, 1200)");
    expect(ULC_LINZ_APP_SCRIPT).toContain("function clearKindertrainingWeekAutosave()");
    expect(ULC_LINZ_APP_SCRIPT).toContain("async function flushKindertrainingWeekChanges()");
    expect(ULC_LINZ_APP_SCRIPT).toContain("if (!(await flushKindertrainingWeekChanges())) return;");
    expect(ULC_LINZ_APP_SCRIPT).toContain("if (!(await flushKindertrainingWeekChanges())) {");
    expect(ULC_LINZ_APP_SCRIPT).toContain("return failedDates.length === 0");
    expect(ULC_LINZ_APP_SCRIPT).toContain("clearKindertrainingWeekAutosave();");
    expect(ULC_LINZ_APP_HTML).not.toContain("Woche speichern");
  });

});
