import { describe, expect, it } from "vitest";
import { controllerScriptFingerprint } from "./helpers/controller-script-fingerprint";
import { ULC_TRAINING_PLANS_SCRIPT } from "../worker/training-plans-ui";
import { ULC_LINZ_APP_SCRIPT } from "../worker/ui";
import { ULC_TRAINING_PLAN_MODEL_SCRIPT } from "../worker/training-plan-model-controller-script";
import { ULC_TRAINING_PLAN_OVERVIEW_SCRIPT } from "../worker/training-plan-overview-controller-script";
import { ULC_TRAINING_PLAN_EDITOR_SCRIPT } from "../worker/training-plan-editor-controller-script";
import { ULC_TRAINING_PLAN_PICKER_SCRIPT } from "../worker/training-plan-picker-controller-script";
import { ULC_TRAINING_PLAN_PERSISTENCE_SCRIPT } from "../worker/training-plan-persistence-controller-script";

describe("B10 training-plan controller boundaries and actual runtime deduplication", () => {
  it("preserves the B09 output except the proven duplicate group validator", () => {
    const pieces = [ULC_TRAINING_PLAN_MODEL_SCRIPT, ULC_TRAINING_PLAN_OVERVIEW_SCRIPT, ULC_TRAINING_PLAN_EDITOR_SCRIPT, ULC_TRAINING_PLAN_PICKER_SCRIPT, ULC_TRAINING_PLAN_PERSISTENCE_SCRIPT];
    expect(pieces.every(piece => piece.length > 5000)).toBe(true);
    expect(pieces.join("")).toBe(ULC_TRAINING_PLANS_SCRIPT);
    expect(ULC_TRAINING_PLANS_SCRIPT.length).toBe(147612);
    expect(controllerScriptFingerprint(ULC_TRAINING_PLANS_SCRIPT)).toBe("9437687ee8457d40");
    expect(ULC_LINZ_APP_SCRIPT.split(ULC_TRAINING_PLANS_SCRIPT)).toHaveLength(2);
    expect(() => new Function(ULC_TRAINING_PLANS_SCRIPT)).not.toThrow();
  });
  it("removes the duplicate validation body rather than carrying an inactive alias", () => {
    expect(ULC_TRAINING_PLANS_SCRIPT.split("function isTrainingPlanOverviewGroup(")).toHaveLength(2);
    expect(ULC_TRAINING_PLANS_SCRIPT).not.toContain("isTrainingPlanBlockTemplateAudience");
    const start = ULC_TRAINING_PLANS_SCRIPT.indexOf("function isTrainingPlanOverviewGroup(");
    const stop = ULC_TRAINING_PLANS_SCRIPT.indexOf("\n}", start);
    expect(start).toBeGreaterThanOrEqual(0);
    expect(stop).toBeGreaterThan(start);
    const validate = new Function(
      ULC_TRAINING_PLANS_SCRIPT.slice(start, stop + 2) +
      "\nreturn isTrainingPlanOverviewGroup;"
    )() as (value: unknown) => boolean;
    expect(validate({ id: "g1", name: "U14", shortName: null })).toBe(true);
    expect(validate({ id: "g1", name: "U14", shortName: "Team" })).toBe(true);
    for (const invalid of [null, {}, { id: "", name: "Team", shortName: null },
      { id: "g1", name: "", shortName: null },
      { id: "g1", name: "Team", shortName: 1 }]) expect(validate(invalid)).toBe(false);
  });
  it("does not separate lexical scope, session state, Autosave, CAS, or listeners", () => {
    for (const token of ["async function bootstrapTrainingPlans()", 
      "function resetTrainingPlanSessionState()", 
      "async function saveTrainingPlanUntilClean()", 
      "expectedRevision: existing.currentRevision", 
      "window.addEventListener(\"pagehide\", persistTrainingPlanOnPageHide)"]) {
      expect(ULC_TRAINING_PLANS_SCRIPT).toContain(token);
    }
    const parts = [ULC_TRAINING_PLAN_MODEL_SCRIPT, ULC_TRAINING_PLAN_OVERVIEW_SCRIPT, ULC_TRAINING_PLAN_EDITOR_SCRIPT, ULC_TRAINING_PLAN_PICKER_SCRIPT, ULC_TRAINING_PLAN_PERSISTENCE_SCRIPT];
    expect(parts[0]).toContain("function isTrainingPlanOverviewGroup(");
    expect(parts[1]).toContain("async function bootstrapTrainingPlans()");
    expect(parts[2]).toContain("function renderTrainingPlanItems(");
    expect(parts[3]).toContain("async function openTrainingPlanPicker(");
    expect(parts[4]).toContain("function markTrainingPlanDirty(");
  });
});
