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
    expect(ULC_TRAINING_DOCUMENTATION_SCRIPT).toContain("day.plan?.planDate || trainingDocumentationElements.date?.value");
    expect(ULC_TRAINING_DOCUMENTATION_SCRIPT).toContain("Spontantraining gestartet.");
    expect(ULC_TRAINING_DOCUMENTATION_SCRIPT).not.toContain("!day.plan ||");
  });

  it("fails closed if a plan-to-documentation handoff overlaps a busy request or unauthorized subject", () => {
    const script = ULC_TRAINING_DOCUMENTATION_SCRIPT;
    expect(script).toContain(
      "if (!trainingDocumentationReady || trainingDocumentationBusy) return false;",
    );
    expect(script).toContain(
      "if (trainingDocumentationBusy || !trainingDocumentationReady) return false;",
    );
    expect(script).toContain(
      "trainingDocumentationSubjects.some((entry) => entry.id === subjectId)",
    );
    expect(script).toContain(
      "if (trainingDocumentationGroupRequired && !member) return false;",
    );
    expect(script).toContain(
      "return loadTrainingDocumentationDay(true);",
    );
    expect(script).not.toContain(
      "await loadTrainingDocumentationDay(true);\\n  return true;",
    );
  });

  it("keeps manual save controls above mobile safe areas", () => {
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

  it("supports plan handoff, explicit manual save and completion lifecycle", () => {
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
    expect(ULC_TRAINING_DOCUMENTATION_SCRIPT).not.toContain(
      "scheduleTrainingDocumentationSave",
    );
    expect(ULC_TRAINING_DOCUMENTATION_SCRIPT).toContain(
      "Bitte zuerst die offenen Änderungen speichern, bevor du die Dokumentation abschließt.",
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
      "if (trainingDocumentationDirty)",
    );
    expect(ULC_TRAINING_DOCUMENTATION_SCRIPT).toContain(
      "Bitte zuerst die offenen Änderungen speichern",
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
