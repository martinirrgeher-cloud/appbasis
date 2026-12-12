import { describe, expect, it } from "vitest";
import { ULC_LINZ_APP_SCRIPT, ULC_LINZ_APP_HTML } from "../worker/ui";
import { ULC_IRG_WEEKLY_CONTROLLER_SCRIPT } from "../worker/irrgeher-weekly-controller-script";
import { ULC_U12_SCRIPT } from "../worker/u12-ui";
import { ULC_YOUTH_CATEGORY_SCRIPT } from "../worker/youth-category-ui";

/** B11 removes only function declarations unreachable from the composed classic module script.
 * Signed weekly attendance, authorization, CAS and module availability remain intact.
 */
const obsoleteDailyFunctions = [
  "resetKindertrainingSelection",
  "loadKindertraining",
  "renderKindertrainingSnapshot",
  "renderKindertrainingParticipants",
  "markKindertrainingDirty",
  "handleKindertrainingStatusClick",
  "setAllKindertrainingStatuses",
  "updateKindertrainingSummary",
  "saveKindertraining",
  "setKindertrainingLoading"
] as const;

describe("B11 dead-code cleanup of superseded Kindertraining daily UI", () => {
  it("does not emit the ten orphan daily controller functions", () => {
    for (const name of obsoleteDailyFunctions) {
      expect(ULC_LINZ_APP_SCRIPT, "obsolete function still shipped: " + name)
        .not.toMatch(new RegExp("\\b(?:async\\s+)?function\\s+" + name + "\\s*\\("));
    }
  });

  it("preserves the separate live group-scoped weekly controller and its contracts", () => {
    expect(ULC_LINZ_APP_SCRIPT.split(ULC_IRG_WEEKLY_CONTROLLER_SCRIPT)).toHaveLength(2);
    for (const entry of [
      "async function bootstrapKindertraining()",
      "async function loadKindertrainingWeek(",
      "async function saveKindertrainingWeek()",
      "function markKindertrainingWeekDirty(",
      "function refreshKindertrainingWeekControls(",
      "function clearKindertrainingWeekAutosave()",
      "function isKindertrainingSnapshot(",
      "function renderKindertrainingGroups(",
    ]) expect(ULC_LINZ_APP_SCRIPT).toContain(entry);
    expect(ULC_LINZ_APP_SCRIPT).toContain("/api/modules/kindertraining/sessions");
    expect(ULC_LINZ_APP_HTML).toContain('data-app-section="kindertraining"');
    expect(ULC_LINZ_APP_SCRIPT).toContain("backgroundFlushAttendanceOnLeave");
    expect(() => new Function(ULC_LINZ_APP_SCRIPT)).not.toThrow();
  });

  it("retains the active cross-controller U12 category update entrypoint", () => {
    expect(ULC_U12_SCRIPT).toContain("function updateU12CategoryCatalog(categories)");
    expect(ULC_YOUTH_CATEGORY_SCRIPT).toContain("updateU12CategoryCatalog(");
  });
});
