import { describe, expect, it } from "vitest";
import { ULC_LINZ_APP_SCRIPT } from "../worker/ui";
import { ULC_TRAINING_PLANS_SCRIPT, ULC_TRAINING_PLANS_HTML,
  ULC_TRAINING_PLANS_CSS } from "../worker/training-plans-ui";
import { ULC_TRAINING_PLANS_CORE_SCRIPT } from "../worker/training-plans-controller-core-script";
import { ULC_TRAINING_PLANS_WEEK_SCRIPT } from "../worker/training-plans-controller-week-script";
import { ULC_TRAINING_PLANS_EDITOR_SCRIPT } from "../worker/training-plans-controller-editor-script";
import { ULC_TRAINING_PLANS_SAVE_SCRIPT } from "../worker/training-plans-controller-save-script";
import { controllerScriptFingerprint } from "./helpers/controller-script-fingerprint";

/**
 * Fixed baseline from B09 HEAD b38fc6ed (before B10 extraction).
 * This is the emitted, evaluated browser string, NOT the TypeScript source.
 */
describe("B10 training plan controller boundaries: strict emitted-script parity", () => {
  it("preserves the complete pre-extraction JavaScript byte-for-byte", () => {
    expect(ULC_TRAINING_PLANS_SCRIPT.length).toBe(147937);
    expect(controllerScriptFingerprint(ULC_TRAINING_PLANS_SCRIPT))
      .toBe("f15df5db6dc22981");
    expect(ULC_TRAINING_PLANS_SCRIPT).toBe(
      ULC_TRAINING_PLANS_CORE_SCRIPT + ULC_TRAINING_PLANS_WEEK_SCRIPT +
      ULC_TRAINING_PLANS_EDITOR_SCRIPT + ULC_TRAINING_PLANS_SAVE_SCRIPT,
    );
    expect(ULC_LINZ_APP_SCRIPT.split(ULC_TRAINING_PLANS_SCRIPT)).toHaveLength(2);
    expect(() => new Function(ULC_LINZ_APP_SCRIPT)).not.toThrow();
  });

  it("keeps all editors, async autosave, distribution, recovery and DOM listeners", () => {
    for (const token of [
      "function isTrainingPlanSubject(", "async function bootstrapTrainingPlans(",
      "function renderTrainingPlanBlockTemplates(", "function trainingPlanTextField(",
      "function trainingPlanDraftPayload(", "saveTrainingPlanUntilClean(",
      "requestTrainingPlanCopyWithUsageRecovery(", "trainingPlanSessionIdentityId",
      "persistTrainingPlanOnPageHide(", "window.addEventListener(\"beforeunload\"",
    ]) expect(ULC_TRAINING_PLANS_SCRIPT).toContain(token);
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain("/api/modules/training-plans/");
    expect(ULC_TRAINING_PLANS_HTML).toContain('id="training-plan-editor"');
    expect(ULC_TRAINING_PLANS_CSS).toContain(".training-plan-day-tabs");
    for (const fragment of [
      ULC_TRAINING_PLANS_CORE_SCRIPT, ULC_TRAINING_PLANS_WEEK_SCRIPT,
      ULC_TRAINING_PLANS_EDITOR_SCRIPT, ULC_TRAINING_PLANS_SAVE_SCRIPT,
    ]) expect(fragment.length).toBeLessThan(45000);
  });
});
