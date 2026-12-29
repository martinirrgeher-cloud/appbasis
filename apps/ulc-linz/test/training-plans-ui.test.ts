import { describe, expect, it } from "vitest";

import {
  ULC_TRAINING_PLANS_CSS,
  ULC_TRAINING_PLANS_HTML,
  ULC_TRAINING_PLANS_SCRIPT,
} from "../worker/training-plans-ui";
import {
  ULC_LINZ_APP_HTML,
  ULC_LINZ_APP_SCRIPT,
} from "../worker/ui";

describe("ULC E7B6 training plan block template UI", () => {
  it("keeps planning accessible in the permission-gated Mehr menu", () => {
    expect(ULC_LINZ_APP_HTML).toContain(
      'data-nav-view="training-plans" data-nav-priority="3" hidden disabled>Planung',
    );
    expect(ULC_LINZ_APP_HTML).toContain(
      'id="training-plan-quick-action"',
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      '"training-plans") return trainingPlansReady;',
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain("bootstrapTrainingPlans()");
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      'if (section === "training-plans") return trainingPlansReady;',
    );
  });

  it("reuses login dependencies for one immediate opening, never after expiry or session reset", () => {
    const script = ULC_TRAINING_PLANS_SCRIPT;
    const begin = script.indexOf("function consumeTrainingPlanBootstrapDependencies(");
    const end = script.indexOf("\nfunction prepareTrainingPlansView()", begin);
    expect(begin).toBeGreaterThanOrEqual(0);
    expect(end).toBeGreaterThan(begin);
    const build = new Function(
      "timestamp",
      "let trainingPlanBootstrapDependenciesAt = timestamp;" +
        "const TRAINING_PLAN_BOOTSTRAP_REUSE_MS = 10000;" +
        script.slice(begin, end) +
        "\nreturn {" +
        "consume: consumeTrainingPlanBootstrapDependencies," +
        "timestamp: () => trainingPlanBootstrapDependenciesAt};",
    ) as (timestamp: number) => {
      consume: (now: number) => boolean;
      timestamp: () => number;
    };
    const recent = build(100000);
    expect(recent.consume(105000)).toBe(true);
    expect(recent.timestamp()).toBe(0);
    expect(recent.consume(105001)).toBe(false); // one-time only
    expect(build(100000).consume(110001)).toBe(false); // stale
    expect(build(100000).consume(99999)).toBe(false); // clock moved backwards
    expect(build(0).consume(100000)).toBe(false); // reset/logout
    expect(script).toContain("trainingPlanBootstrapDependenciesAt = Date.now();");
    expect(script).toContain("if (!consumeTrainingPlanBootstrapDependencies())");
    expect(script).toContain("void refreshTrainingPlanDependencies();");
    expect(script).toContain("void loadTrainingPlanActiveView();");
    expect(script).toContain("trainingPlanBootstrapDependenciesAt = 0;");
    expect(ULC_LINZ_APP_SCRIPT).toContain("bootstrapTrainingPlans()");
    expect(ULC_LINZ_APP_SCRIPT).toContain('if (target === "training-plans") prepareTrainingPlansView();');
  });

  it("refreshes staff and delegated planning dependencies from the current response, preserving invalid or stale snapshots", async () => {
    const script = ULC_TRAINING_PLANS_SCRIPT;
    const begin = script.indexOf("async function refreshTrainingPlanDependencies()");
    const end = script.indexOf("\nfunction refreshTrainingPlanControls()", begin);
    expect(begin).toBeGreaterThanOrEqual(0);
    expect(end).toBeGreaterThan(begin);

    const build = new Function("requestJson", "stale", "initialDelegated", [
      'let trainingPlanSessionGeneration = 1;',
      'let trainingPlansCanEdit = true, trainingPlanDelegatedSubject = initialDelegated;',
      'let trainingPlanSubjects = [{id:"old-subject"}], trainingPlanOverviewGroups = [{id:"old-group"}], trainingPlanBlockTemplates = [{id:"old-template"}];',
      'let trainingPlanSelectedSubjectId = "old-subject", trainingPlanSelectedOverviewGroupId = "old-group";',
      'let trainingPlanWeekPlans = [1], trainingPlanWeekAttendance = [1], trainingPlanRegistrations = [1], trainingPlanWeekLoaded = true, trainingPlanOverview = {old:true};',
      'let trainingPlanPickerMode = "block", renders = 0;',
      'const isTrainingPlanSubject = v => typeof v?.id === "string";',
      'const isTrainingPlanOverviewGroup = isTrainingPlanSubject, isTrainingPlanBlockTemplateSummary = isTrainingPlanSubject;',
      'const renderTrainingPlanSubjects = () => ++renders, renderTrainingPlanOverviewGroups = renderTrainingPlanSubjects, renderTrainingPlanBlockTemplates = renderTrainingPlanSubjects, renderTrainingPlanPicker = renderTrainingPlanSubjects;',
      script.slice(begin, end),
      'const snapshot = () => ({edit:trainingPlansCanEdit, delegated:trainingPlanDelegatedSubject, subjects:trainingPlanSubjects, groups:trainingPlanOverviewGroups, templates:trainingPlanBlockTemplates, subject:trainingPlanSelectedSubjectId, group:trainingPlanSelectedOverviewGroupId, weekLoaded:trainingPlanWeekLoaded, overview:trainingPlanOverview, renders});',
      'return {snapshot, run: () => { const result = refreshTrainingPlanDependencies(); if (stale) ++trainingPlanSessionGeneration; return result; }};',
    ].join("\n"));

    for (const delegated of [undefined, false, true]) {
      const expectedDelegated = delegated === true;
      const fixture = {
        module: { moduleId: "training_planning", features: delegated === undefined ? undefined : { delegatedSubject: delegated } },
        access: { view: true, edit: expectedDelegated },
        subjects: [{ id: "new-subject" }],
        overviewGroups: [{ id: "new-group" }],
        blockTemplates: [{ id: "new-template" }],
      };
      const refreshed = build(async () => fixture, false, !expectedDelegated);
      await refreshed.run();
      expect(refreshed.snapshot()).toEqual({
        edit: expectedDelegated, delegated: expectedDelegated, subjects: fixture.subjects, groups: fixture.overviewGroups,
        templates: fixture.blockTemplates, subject: "new-subject", group: "new-group",
        weekLoaded: false, overview: null, renders: 4,
      });
      for (const [response, stale] of [
        [{ ...fixture, blockTemplates: null }, false],
        [fixture, true],
      ] as const) {
        const retained = build(async () => response, stale, !expectedDelegated);
        const initial = retained.snapshot();
        await retained.run();
        expect(retained.snapshot()).toEqual(initial);
      }
    }
  });

  it("explains automatic saving and keeps a resilient compact editor heading", () => {
    expect(ULC_TRAINING_PLANS_HTML).toContain(
      "Änderungen werden automatisch gespeichert.",
    );
    expect(ULC_TRAINING_PLANS_HTML).not.toContain(
      "konfliktfestem Autosave",
    );
    expect(ULC_TRAINING_PLANS_CSS).toContain(
      ".training-plan-header > div:first-child { min-width: 0; }",
    );
  });

  it("preserves accessible icon actions in a wrapping mobile header", () => {
    expect(ULC_TRAINING_PLANS_HTML).toContain('id="training-plan-distribute-open">Kopieren nach');
    expect(ULC_TRAINING_PLANS_HTML).toContain('aria-label="Training dokumentieren"');
    expect(ULC_TRAINING_PLANS_HTML).toContain('id="training-plan-save"');
    expect(ULC_TRAINING_PLANS_HTML).toContain('id="training-plan-close"');
    expect(ULC_TRAINING_PLANS_CSS).toContain(".training-plan-header-actions {\n    justify-content: flex-start;\n    flex-wrap: wrap;");
    expect(ULC_TRAINING_PLANS_CSS).toContain(".training-plan-document-button span:last-child { display: none; }");
  });

  it("renders one mobile-friendly seven-day week with a focused editor overlay", () => {
    expect(ULC_TRAINING_PLANS_HTML).toContain(
      'data-app-section="training-plans"',
    );
    expect(ULC_TRAINING_PLANS_HTML).toContain('id="training-plan-week"');
    expect(ULC_TRAINING_PLANS_HTML).toContain('id="training-plan-editor" hidden');
    expect(ULC_TRAINING_PLANS_HTML).toContain('id="training-plan-add-exercise"');
    expect(ULC_TRAINING_PLANS_HTML).toContain('id="training-plan-add-block"');
    expect(ULC_TRAINING_PLANS_HTML).toContain(
      'id="training-plan-attendance-filter"',
    );
    expect(ULC_TRAINING_PLANS_CSS).toMatch(/\.training-plan-week \{[^}]*grid-template-columns: minmax\(0, 1fr\)/);
    expect(ULC_TRAINING_PLANS_CSS).not.toMatch(/\.training-plan-week \{[^}]*(repeat\(7|grid-auto-columns)/);
    expect(ULC_TRAINING_PLANS_HTML.indexOf('id="training-plan-distribute-confirm"'))
      .toBeLessThan(ULC_TRAINING_PLANS_HTML.indexOf('id="training-plan-distribute-list"'));
    expect(ULC_TRAINING_PLANS_CSS).toContain("min-height: var(--touch);");
  });

  it("adds the old group-week overview inside the existing training-plans module", () => {
    expect(ULC_TRAINING_PLANS_HTML).toContain(
      'id="training-plan-overview-group"',
    );
    expect(ULC_TRAINING_PLANS_HTML).toContain(
      'id="training-plan-overview"',
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "features?.groupWeekOverview !== true",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "!Array.isArray(payload?.overviewGroups)",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      '"/api/modules/training-plans/overview?groupId="',
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "trainingPlanOverview.rows",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "cell.durationMinutes",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "cell.exerciseCount",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "openTrainingPlanFromOverview",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).not.toContain(
      "/api/modules/training-registration",
    );
  });

  it("uses a group-first mobile planning flow with day tabs and a separate athlete view", () => {
    expect(ULC_TRAINING_PLANS_HTML).toContain('data-training-plan-mode="group"');
    expect(ULC_TRAINING_PLANS_HTML).toContain('data-training-plan-mode="athlete"');
    expect(ULC_TRAINING_PLANS_HTML).toContain('id="training-plan-overview-days"');
    expect(ULC_TRAINING_PLANS_HTML).toContain('id="training-plan-group-panel"');
    expect(ULC_TRAINING_PLANS_HTML).toContain('id="training-plan-athlete-panel"');
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain('let trainingPlanViewMode = "group";');
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain("showTrainingPlanMode");
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain("training-plan-group-row");
    expect(ULC_TRAINING_PLANS_CSS).toContain(".training-plan-day-tabs");
    expect(ULC_TRAINING_PLANS_CSS).toContain("height: 100dvh");
  });

  it("keeps the add picker open for multi-add and offers exercise category filtering", () => {
    expect(ULC_TRAINING_PLANS_HTML).toContain('id="training-plan-picker-category"');
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain("renderTrainingPlanPickerCategories");
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain('item.categoryKey === categoryKey');
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain("Die Auswahl bleibt offen");
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain("trainingPlanItemCompactSummary");
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain("trainingPlanPickerAddedCounts");
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain('"✓ " + String(addedCount) + "×"');
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      '"/api/modules/training-plans/day?subjectId="',
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "openTrainingPlanEditor(date, payload.plan)",
    );
  });

  it("supports attendance-focused group planning, athlete navigation and plan distribution", () => {
    expect(ULC_TRAINING_PLANS_HTML).toContain(
      'id="training-plan-overview-attendance-filter"',
    );
    expect(ULC_TRAINING_PLANS_HTML).toContain(
      'id="training-plan-prev-athlete"',
    );
    expect(ULC_TRAINING_PLANS_HTML).toContain(
      'id="training-plan-next-athlete"',
    );
    expect(ULC_TRAINING_PLANS_HTML).toContain(
      'id="training-plan-distribute"',
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "trainingPlanAttendanceCompactLabel",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "cell.attendanceStatuses.includes",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "navigateTrainingPlanGroupAthlete",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      '"/copy"',
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      '"TRAINING_PLAN_TARGET_OCCUPIED"',
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "requestTrainingPlanCopyWithUsageRecovery(",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      '"ULC_TRAINING_PLAN_USAGE_INCOMPLETE"',
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "if (trainingPlanDistributeBusy) return false;",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "const sourcePlanId = trainingPlanSelected.id;",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "const expectedSourceRevision = trainingPlanSelected.currentRevision;",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "expectedSourceRevision,\n          targetSubjectId: subjectId,",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "if (completed) {",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "} else {\n      renderTrainingPlanDistribution();",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "Verteilung erst nach erfolgreichem Speichern möglich.",
    );
    const distributionStart = ULC_TRAINING_PLANS_SCRIPT.indexOf(
      "async function openTrainingPlanDistribution()",
    );
    const distributionEnd = ULC_TRAINING_PLANS_SCRIPT.indexOf(
      "async function distributeTrainingPlan()",
      distributionStart,
    );
    expect(
      ULC_TRAINING_PLANS_SCRIPT.slice(distributionStart, distributionEnd),
    ).toContain("saveTrainingPlanUntilClean()");
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "trainingPlanAutoSavePaused = true;",
    );
  });

  it("loads only Monday-based week data without client-owned organization scope", () => {
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      '"/api/modules/training-plans/week?subjectId="',
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "let trainingPlanWeekStart = trainingPlanMonday(new Date());",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "trainingPlanAddDays(trainingPlanWeekStart, 6)",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).not.toContain("organizationId");
  });

  it("emits valid ISO date validators for the browser script", () => {
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "/^\\d{4}-\\d{2}-\\d{2}$/",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).not.toContain(
      "/^d{4}-d{2}-d{2}$/",
    );
  });

  it("scopes recovered leave drafts to the authenticated identity", () => {
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "setTrainingPlanSessionIdentity(next?.identity?.identityId);",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      'let trainingPlanSessionIdentityId = "";',
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "value.identityId !== trainingPlanSessionIdentityId",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "identityId: trainingPlanSessionIdentityId,",
    );
    // v3 recovery is deliberately unreadable by stale T51 tabs.
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      '"appbasis.training-plan.leave-backup.v3"',
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      '"appbasis.training-plan.leave-backup.v1"',
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain("version: 3,");
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "trainingPlanLegacyBackupHasIndividualSets(value.draft.items)",
    );
    // Deletion now covers BOTH v3 and legacy storage keys; precise
    // identity/subject/date scoping is also exercised by the v3 recovery
    // behavior tests rather than assuming an obsolete single-key command.
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "localStorage.removeItem(key);",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "backup.identityId === trainingPlanSessionIdentityId",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "backup.subjectId === subjectId",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "backup.planDate === planDate",
    );
  });

  it("uses automatic saving, prompts on failed leave and keeps optimistic concurrency", () => {
    expect(ULC_TRAINING_PLANS_HTML).toContain('id="training-plan-save"');
    expect(ULC_TRAINING_PLANS_HTML).toContain('id="training-plan-leave-dialog"');
    expect(ULC_TRAINING_PLANS_HTML).toContain("Speichern &amp; verlassen");
    expect(ULC_TRAINING_PLANS_HTML).toContain("Änderungen verwerfen");
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain("requestTrainingPlanLeaveDecision");
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain('decision === "discard"');
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "features?.confirmOnLeave !== true",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).not.toContain(
      "features?.saveOnLeave !== true",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "expectedRevision: existing.currentRevision",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      '"TRAINING_PLAN_CONFLICT"',
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      '"TRAINING_PLAN_TARGET_OCCUPIED"',
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "scheduleTrainingPlanSave",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "async function saveTrainingPlanUntilClean()",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "while (trainingPlanDirty)",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      'window.addEventListener("pagehide", persistTrainingPlanOnPageHide)',
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).not.toContain("keepalive: true");
    expect(ULC_TRAINING_PLANS_SCRIPT).not.toContain(
      "TRAINING_PLAN_KEEPALIVE_LIMIT_BYTES",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "trainingPlanWriteLeaveBackup(trainingPlanSelected);",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "trainingPlanRestoreLeaveBackup(plan, date)",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "localStorage.setItem(",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "trainingPlanElements.editor.inert = false;",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "trainingPlanSaveBusy = true;\n  refreshTrainingPlanEditorState();",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "!trainingPlanSaveBackBusy &&\n    !trainingPlanDistributeBusy",
    );
  });

  it("discards stale group overview responses and reloads the current week", () => {
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "trainingPlanSelectedOverviewGroupId !== groupId ||\n      trainingPlanWeekStart !== weekStart",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "requestOutdated &&\n      trainingPlanViewMode === \"group\"",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "void loadTrainingPlanOverview();",
    );
  });

  it("rejects superseded day-plan and athlete-week responses", () => {
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "let trainingPlanWeekRequestId = 0;",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "let trainingPlanDayRequestId = 0;",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "trainingPlanWeekRequestId += 1;\n  trainingPlanViewMode = next;",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "requestId !== trainingPlanDayRequestId ||\n      trainingPlanSelectedSubjectId !== subjectId",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "if (trainingPlanSelectedSubjectId !== subjectId) {\n    trainingPlanWeekRequestId += 1;\n    trainingPlanWeekPlans = [];\n    trainingPlanWeekAttendance = [];\n    trainingPlanWeekLoaded = false;",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "requestId !== trainingPlanWeekRequestId ||\n      trainingPlanSelectedSubjectId !== subjectId ||\n      trainingPlanWeekStart !== weekStart",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "trainingPlanDayRequestId += 1;\n  closeTrainingPlanPicker();",
    );
  });

  it("blocks stale week cards while a new subject or week is loading", () => {
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "button.disabled = trainingPlanWeekLoading || !trainingPlanWeekLoaded;",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      'if (trainingPlanWeekLoading || !trainingPlanWeekLoaded) return;\n  const control = event.target?.closest?.("[data-training-plan-day]");',
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      'trainingPlanWeekLoading\n      ? "Woche wird geladen …"',
    );
  });

  it("keeps week cards disabled when the authoritative week load failed", () => {
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "let trainingPlanWeekLoaded = false;",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "trainingPlanWeekPlans = payload.plans.slice();\n    trainingPlanWeekAttendance = payload.attendance.slice();\n    trainingPlanWeekLoaded = true;",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "button.disabled = trainingPlanWeekLoading || !trainingPlanWeekLoaded;",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      '"Woche ist derzeit nicht verfügbar."',
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      ': "Anwesenheit nicht verfügbar"',
    );
  });

  it("re-renders week cards only after clearing the loading flag", () => {
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "trainingPlanWeekLoading = false;\n    refreshTrainingPlanControls();\n    renderTrainingPlanWeek();",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).not.toContain(
      "trainingPlanWeekPlans = payload.plans.slice();\n    renderTrainingPlanWeek();",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).not.toContain(
      "trainingPlanWeekPlans = [];\n    renderTrainingPlanWeek();\n    showMessage(",
    );
  });

  it("shows comments and block exercise names in compact summaries", () => {
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain("names.slice(0, 3).join");
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain("item.comment || null");
    expect(ULC_TRAINING_PLANS_HTML).toContain("training-plan-save-icon");
    expect(ULC_TRAINING_PLANS_HTML).toContain("Übernehmen von");
    expect(ULC_TRAINING_PLANS_HTML).toContain(
      'id="training-plan-document-open"',
    );
  });

  it("refreshes compact item summaries without remounting the editor", () => {
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "const refreshSummary = () => {",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "const refreshChildSummary = () => {",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "trainingPlanExerciseFields(item, editable, refreshSummary)",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "refreshSummary();\n    markTrainingPlanDirty();",
    );
  });

  it("keeps active draft inputs mounted across successful automatic save", () => {
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "trainingPlanApplySavedIds(draft, saved.revision.items);",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).not.toContain(
      "trainingPlanDraft = trainingPlanDraftFromSnapshot(saved);",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "if (trainingPlanConflict) {\n        renderTrainingPlanItems();\n      }",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).not.toContain(
      "trainingPlanChangeVersion === version\n    ) {\n      renderTrainingPlanItems();",
    );
  });

  it("fails closed if saved item identity shape cannot be reconciled", () => {
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      'if (draft.items.length !== savedItems.length) {\n    throw new Error("INVALID_TRAINING_PLAN_SAVE");',
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      'item.exercises.length !== saved.exercises.length',
    );
  });

  it("preserves the conflicting dirty draft when a reload fails", () => {
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "const reloaded = await loadTrainingPlanWeek();",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "if (!reloaded) {\n    trainingPlanConflict = true;\n    trainingPlanDirty = true;",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "Deine Änderungen bleiben erhalten.",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "trainingPlanConflict = false;\n  trainingPlanDirty = false;\n  trainingPlanChangeVersion = 0;",
    );
  });

  it("requires the explicit read-only attendance contract for E7B5", () => {
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "features?.attendanceSummary !== true",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "features?.attendanceFilter !== true",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "!Array.isArray(payload?.attendance)",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "!payload.attendance.every(isTrainingPlanAttendance)",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "trainingPlanWeekAttendance = payload.attendance.slice();",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).not.toContain("organizationId");
  });

  it("offers all attendance filters and applies them locally without writes", () => {
    for (const option of [
      '<option value="all">Alle</option>',
      '<option value="present">Anwesend</option>',
      '<option value="excused">Entschuldigt</option>',
      '<option value="absent">Abwesend</option>',
      '<option value="open">Offen</option>',
      '<option value="none">Kein Eintrag</option>',
    ]) {
      expect(ULC_TRAINING_PLANS_HTML).toContain(option);
    }
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      'if (trainingPlanAttendanceFilter === "none") return entries.length === 0;',
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "return entries.some(\n    (entry) => entry.status === trainingPlanAttendanceFilter,\n  );",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      'trainingPlanElements.attendanceFilter?.addEventListener("change"',
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "renderTrainingPlanWeek();\n});\ntrainingPlanElements.week?.addEventListener",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).not.toContain(
      "/api/modules/training-attendance",
    );
  });

  it("shows compact status badges and preserves planning provenance safely", () => {
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "trainingPlanAttendanceSummaryElement(attendance)",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      'for (const status of ["present", "excused", "absent", "open"])',
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      '(count > 1 ? " ×" + String(count) : "")',
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain("sourceExerciseId");
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain("sourceBlockId");
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain("sourceBlockRevision");
    expect(ULC_TRAINING_PLANS_SCRIPT).not.toContain(
      "/api/modules/training-blocks",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).not.toContain("innerHTML");
  });
  it("renders and validates the block template picker contract", () => {
    expect(ULC_TRAINING_PLANS_HTML).toContain('id="training-plan-block-template"');
    expect(ULC_TRAINING_PLANS_HTML).toContain('id="training-plan-add-template"');
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain("features?.blockTemplateAdoption !== true");
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain("!Array.isArray(payload?.blockTemplates)");
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain("!payload.blockTemplates.every(isTrainingPlanBlockTemplateSummary)");
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain("trainingPlanBlockTemplates = payload.blockTemplates.slice();");
  });

  it("loads an exact template revision and clones independent plan item ids", () => {
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain('"/api/modules/training-plans/block-templates/"');
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain('"?revision="');
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain("template.currentRevision !== summary.currentRevision");
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain("sourceBlockId: template.item.sourceBlockId");
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain("sourceBlockRevision: template.item.sourceBlockRevision");
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain("itemId: null");
    expect(ULC_TRAINING_PLANS_SCRIPT).not.toContain("/api/modules/training-blocks");
  });

  it("serializes template adoption and defers autosave until template operations finish", () => {
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain("let trainingPlanTemplateBusy = false;");
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "trainingPlanSaveBusy ||\n    trainingPlanTemplateBusy ||\n    trainingPlanSaveBackBusy",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "editable &&\n    !trainingPlanSaveBusy &&\n    !trainingPlanTemplateBusy &&\n    !trainingPlanSaveBackBusy;",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain("trainingPlanBlockDraftFromTemplate(template)");
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain("if (trainingPlanTemplateBusy || trainingPlanSaveBackBusy ||\n        trainingPlanPickerMode !== null) {");
  });


  it("offers E7B7 save-back only for a clean persisted block", () => {
    expect(ULC_TRAINING_PLANS_HTML).toContain(
      'id="training-plan-save-template"',
    );
    expect(ULC_TRAINING_PLANS_HTML).toContain(
      "Als neue Vorlage speichern",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "features?.blockTemplateSaveBack !== true",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "!trainingPlanDirty",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "trainingPlanSelected !== null",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      'typeof item.itemId === "string"',
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      'saveTemplate.textContent = "Als Vorlage speichern";',
    );
  });

  it("loads server-authorized groups and sends only save-back references, not block content", () => {
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      '"/api/modules/training-plans/block-template-save-options"',
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      '"/api/modules/training-plans/block-templates"',
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "planId: selectedPlan.id",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "blockItemId: itemId",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "expectedRevision: selectedPlan.currentRevision",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "audienceIds: [...planAudienceIds],",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).not.toContain(
      "organizationId",
    );
  });

  it("adds a successfully created template to the live picker without mutating the current plan", () => {
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "currentRevision: template.currentRevision",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "renderTrainingPlanBlockTemplates();",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      'trainingPlanSetSaveState("saved", "Vorlage angelegt");',
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).not.toContain(
      "trainingPlanDraft.items.push(template",
    );
  });

  it("guards save-back option and create races with an operation token", () => {
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "let trainingPlanSaveBackOperation = 0;",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "const operation = ++trainingPlanSaveBackOperation;",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "operation !== trainingPlanSaveBackOperation",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "trainingPlanSaveBackOperation += 1;",
    );
  });


  it("enables save-back after autosave assigns a previously missing block item id", () => {
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "saveTemplate.dataset.trainingPlanSaveTemplateIndex = String(itemIndex);",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "trainingPlanDraft?.items[itemIndex]",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "button.dataset.trainingPlanSaveTemplate = item.itemId;",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "trainingPlanApplySavedIds(draft, saved.revision.items);",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "refreshTrainingPlanSaveBackButtons();",
    );
  });


  it("re-enables block-template adoption controls after save-back completes", () => {
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "trainingPlanSaveBackBusy = false;\n  trainingPlanSaveBackItemId = null;",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      'showMessage(trainingPlanElements.saveTemplateMessage, "");\n  refreshTrainingPlanTemplateControls();',
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "trainingPlanSaveBackBusy = true;\n  refreshTrainingPlanTemplateControls();",
    );
  });

  it("invalidates organization-scoped planning reads across account switches", () => {
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "let trainingPlanSessionGeneration = 0;",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "trainingPlanSessionGeneration += 1;",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "generation !== trainingPlanSessionGeneration",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "trainingPlanWeekRequestId += 1;",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "trainingPlanDayRequestId += 1;",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "trainingPlanSubjects = [];",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "trainingPlanOverviewGroups = [];",
    );
  });

});

it("AP13.1 uses only a valid context or an unambiguous membership for both transfers", () => {
  const script = ULC_LINZ_APP_SCRIPT;
  const choose = new Function(script.slice(script.indexOf("function defaultTransferGroup("),
    script.indexOf("async function installPlanTransferFilter(")) + "\nreturn defaultTransferGroup;")();
  const groups = [{id:"A"}, {id:"B"}];
  const multi = {groupIds:["A","B"]};
  expect(choose(groups,multi,"B")).toBe("B");
  expect(choose(groups,multi,"")).toBe("");
  expect(choose(groups,multi,"foreign")).toBe("");
  expect(choose(groups,{groupIds:["A"]},"B")).toBe("A");
  expect(choose(groups,undefined,"A")).toBe("");
  expect(script.match(/void installPlanTransferFilter\(/g)).toHaveLength(2);
});
