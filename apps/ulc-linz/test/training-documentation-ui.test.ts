import { describe, expect, it } from "vitest";

import {
  ULC_TRAINING_DOCUMENTATION_CSS,
  ULC_TRAINING_DOCUMENTATION_HTML,
  ULC_TRAINING_DOCUMENTATION_SCRIPT,
} from "../worker/training-documentation-ui";
import {
  ULC_TRAINING_PLANS_HTML,
  ULC_TRAINING_PLANS_SCRIPT,
} from "../worker/training-plans-ui";
import {
  ULC_LINZ_APP_HTML,
  ULC_LINZ_APP_SCRIPT,
} from "../worker/ui";

describe("ULC training documentation UI", () => {
  it("filters available athletes by group and supports actual-only documentation", () => {
    expect(ULC_TRAINING_DOCUMENTATION_HTML).toContain('id="training-documentation-group"');
    expect(ULC_TRAINING_DOCUMENTATION_HTML).toContain('id="training-documentation-add-exercise"');
    expect(ULC_TRAINING_DOCUMENTATION_SCRIPT).toContain("trainingDocumentationVisibleSubjects");
    expect(ULC_TRAINING_DOCUMENTATION_SCRIPT).toContain("trainingDocumentationGroupRequired");
    // The start POST uses the loaded day, not the current picker or a stale plan.
    expect(ULC_TRAINING_DOCUMENTATION_SCRIPT).toContain("const sessionDate = day.sessionDate;");
    expect(ULC_TRAINING_DOCUMENTATION_SCRIPT).toContain("trainingDocumentationSelectionMatchesLoadedDay()");
    expect(ULC_TRAINING_DOCUMENTATION_SCRIPT).not.toContain("day.plan?.planDate || trainingDocumentationElements.date?.value");
    expect(ULC_TRAINING_DOCUMENTATION_SCRIPT).toContain("Spontantraining gestartet.");
    expect(ULC_TRAINING_DOCUMENTATION_SCRIPT).not.toContain("!day.plan ||");
  });

  it("keeps autosave fallback controls above mobile safe areas", () => {
    expect(ULC_TRAINING_DOCUMENTATION_CSS).toContain("bottom: max(8px, env(safe-area-inset-bottom));");
    expect(ULC_TRAINING_DOCUMENTATION_CSS).toContain(".training-documentation-save-actions { flex-wrap: nowrap; gap: 6px; }");
    expect(ULC_TRAINING_DOCUMENTATION_HTML).toContain('id="training-documentation-complete"');
    expect(ULC_TRAINING_DOCUMENTATION_HTML).toContain('id="training-documentation-save"');
  });

  it("is a dedicated factory-composed app section and dashboard entry", () => {
    expect(ULC_LINZ_APP_HTML).toContain(
      'data-nav-view="training-documentation"',
    );
    expect(ULC_LINZ_APP_HTML).toContain(
      'id="training-documentation-quick-action"',
    );
    expect(ULC_TRAINING_DOCUMENTATION_HTML).toContain(
      'data-app-section="training-documentation"',
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "bootstrapTrainingDocumentation()",
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      'if (section === "training-documentation") return trainingDocumentationReady;',
    );
  });

  it("supports plan handoff, autosave with manual fallback and completion lifecycle", () => {
    expect(ULC_TRAINING_PLANS_HTML).toContain(
      'id="training-plan-document-open"',
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "openTrainingDocumentationFromPlan",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "saveTrainingPlanUntilClean()",
    );
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain(
      "openTrainingDocumentationForDay(subjectId, sessionDate)",
    );
    expect(ULC_TRAINING_DOCUMENTATION_HTML).toContain(
      'id="training-documentation-save"',
    );
    expect(ULC_TRAINING_DOCUMENTATION_HTML).toContain(
      'id="training-documentation-complete"',
    );
    expect(ULC_TRAINING_DOCUMENTATION_HTML).toContain(
      'id="training-documentation-reopen"',
    );
    expect(ULC_TRAINING_DOCUMENTATION_SCRIPT).toContain(
      '"/complete"',
    );
    expect(ULC_TRAINING_DOCUMENTATION_SCRIPT).toContain(
      '"/reopen"',
    );
    expect(ULC_TRAINING_DOCUMENTATION_SCRIPT).toContain(
      "scheduleTrainingDocumentationSave",
    );
    expect(ULC_TRAINING_DOCUMENTATION_SCRIPT).toContain(
      "saveTrainingDocumentationUntilClean()",
    );
    expect(ULC_TRAINING_DOCUMENTATION_HTML).toContain(
      "Änderungen werden automatisch gespeichert.",
    );
  });

  it("keeps attendance import explicit and never silently overwrites it", () => {
    expect(ULC_TRAINING_DOCUMENTATION_HTML).toContain(
      'id="training-documentation-refresh-attendance"',
    );
    expect(ULC_TRAINING_DOCUMENTATION_SCRIPT).toContain(
      '"/refresh-attendance"',
    );
    expect(ULC_TRAINING_DOCUMENTATION_SCRIPT).toContain(
      "trainingDocumentationDirty || trainingDocumentationSaveInFlight",
    );
    expect(ULC_TRAINING_DOCUMENTATION_SCRIPT).toContain(
      "saveTrainingDocumentationUntilClean()",
    );
    expect(ULC_TRAINING_DOCUMENTATION_SCRIPT).not.toContain(
      "trainingDocumentationDirty && !(await saveTrainingDocumentation())",
    );
  });

  it("prompts before discarding unsaved documentation", () => {
    expect(ULC_TRAINING_DOCUMENTATION_HTML).toContain(
      'id="training-documentation-leave-dialog"',
    );
    expect(ULC_TRAINING_DOCUMENTATION_HTML).toContain(
      "Speichern &amp; verlassen",
    );
    expect(ULC_TRAINING_DOCUMENTATION_SCRIPT).toContain(
      "requestTrainingDocumentationLeaveDecision",
    );
    expect(ULC_TRAINING_DOCUMENTATION_SCRIPT).toContain(
      "prepareTrainingDocumentationForLeave",
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      'current === "training-documentation"',
    );
  });

  it("edits actual values separately from immutable planned labels", () => {
    expect(ULC_TRAINING_DOCUMENTATION_SCRIPT).toContain(
      "plannedRepetitions",
    );
    expect(ULC_TRAINING_DOCUMENTATION_SCRIPT).toContain(
      "actualRepetitions",
    );
    expect(ULC_TRAINING_DOCUMENTATION_SCRIPT).toContain(
      "actualDurationMinutes",
    );
    expect(ULC_TRAINING_DOCUMENTATION_SCRIPT).toContain(
      '"Durchgeführt"',
    );
    expect(ULC_TRAINING_DOCUMENTATION_CSS).toContain(
      ".training-documentation-planned",
    );
  });

  it("presents documentation with a compact progress and planned-vs-actual hierarchy", () => {
    expect(ULC_TRAINING_DOCUMENTATION_HTML).toContain(
      'id="training-documentation-progress"',
    );
    expect(ULC_TRAINING_DOCUMENTATION_HTML).toContain(
      "Übungen &amp; Blöcke",
    );
    expect(ULC_TRAINING_DOCUMENTATION_SCRIPT).toContain(
      "renderTrainingDocumentationProgress",
    );
    expect(ULC_TRAINING_DOCUMENTATION_SCRIPT).toContain(
      'actualLabel.textContent = "Tatsächlich"',
    );
    expect(ULC_TRAINING_DOCUMENTATION_CSS).toContain(
      ".training-documentation-section-heading",
    );
    expect(ULC_TRAINING_DOCUMENTATION_CSS).toContain(
      "grid-template-columns: repeat(2, minmax(0, 1fr));",
    );
  });

  it("never sends client-owned organization or actor scope", () => {
    expect(ULC_TRAINING_DOCUMENTATION_SCRIPT).not.toContain(
      "organizationId",
    );
    expect(ULC_TRAINING_DOCUMENTATION_SCRIPT).not.toContain(
      "actorPrincipalId",
    );
  });
});

describe("Training documentation item sections", () => {
  it("uses one planned/actual section renderer for blocks and exercises", () => {
    const script = ULC_TRAINING_DOCUMENTATION_SCRIPT;
    const start = script.indexOf("function trainingDocumentationItemSections(");
    const block = script.indexOf("function trainingDocumentationBlockElement(", start);
    const exercise = script.indexOf("function trainingDocumentationExerciseElement(", block);
    const end = script.indexOf("function trainingDocumentationPerformedControl(", exercise);
    expect(start).toBeGreaterThan(-1);
    expect(block).toBeGreaterThan(start);
    expect(exercise).toBeGreaterThan(block);
    expect(end).toBeGreaterThan(exercise);
    const shared = script.slice(start, block);
    const blockRenderer = script.slice(block, exercise);
    const exerciseRenderer = script.slice(exercise, end);
    expect(shared).toContain('planned.className = "training-documentation-planned"');
    expect(shared).toContain('actualLabel.textContent = "Tatsächlich"');
    expect(shared).toContain("actual.append(actualLabel, grid)");
    expect(blockRenderer).toContain("trainingDocumentationItemSections(");
    expect(blockRenderer).toContain('"training-documentation-grid"');
    expect(exerciseRenderer).toContain("trainingDocumentationItemSections(");
    expect(exerciseRenderer).toContain('"training-documentation-actual-grid"');
    expect(blockRenderer).not.toContain('actualLabel.textContent = "Tatsächlich"');
    expect(exerciseRenderer).not.toContain('actualLabel.textContent = "Tatsächlich"');
  });
});
