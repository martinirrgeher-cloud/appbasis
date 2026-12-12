import { describe, expect, it } from "vitest";
import { ULC_LINZ_APP_SCRIPT } from "../worker/ui";
import { ULC_SELF_REGISTRATION_CONTROLLER_SCRIPT } from "../worker/self-registration-controller-script";
import { ULC_IRG_WEEKLY_CONTROLLER_SCRIPT } from "../worker/irrgeher-weekly-controller-script";

/**
 * These checks pin the actual emitted JavaScript fragments from B06 HEAD
 * 2eec933f9410c4460c7f246b00b21d0b2238cabb. Extracted modules MUST
 * remain byte-identical to their pre-extraction runtime code, including
 * escaped string literals and exact whitespace. Neither an AST diff nor
 * the source character count alone proves generated string parity.
 */
function textFingerprint(value: string): string {
  const hash = (seed: number) => {
    let result = seed;
    for (let index = 0; index < value.length; index += 1) {
      result = Math.imul(result ^ value.charCodeAt(index), 0x01000193);
    }
    return (result >>> 0).toString(16).padStart(8, "0");
  };
  return hash(0x811c9dc5) + hash(0x7dc4e1f3);
}

describe("B07 canonical controller separation, no emitted JS change", () => {
  it.each([
    ["Selbstanmeldung", ULC_SELF_REGISTRATION_CONTROLLER_SCRIPT, 30948, "64e4ef67daf8f7e1"],
    ["Irrgeher-Wochenanwesenheit", ULC_IRG_WEEKLY_CONTROLLER_SCRIPT, 35697, "1e2a62fe707041b8"],
  ] as const)("preserves exact pre-extraction bytes for %s", (_name, script, count, hash) => {
    expect(script.length).toBe(count);
    expect(textFingerprint(script)).toBe(hash);
    expect(ULC_LINZ_APP_SCRIPT.split(script)).toHaveLength(2);
  });

  it("retains the original ordering in the same one-script lexical scope", () => {
    const first = ULC_LINZ_APP_SCRIPT.indexOf(ULC_SELF_REGISTRATION_CONTROLLER_SCRIPT);
    const second = ULC_LINZ_APP_SCRIPT.indexOf(ULC_IRG_WEEKLY_CONTROLLER_SCRIPT);
    const countdown = ULC_LINZ_APP_SCRIPT.indexOf("async function bootstrapCountdown() {");
    expect(first).toBeGreaterThan(0);
    expect(second).toBeGreaterThan(first);
    expect(countdown).toBe(second + ULC_IRG_WEEKLY_CONTROLLER_SCRIPT.length);
    expect(ULC_LINZ_APP_SCRIPT.slice(first + ULC_SELF_REGISTRATION_CONTROLLER_SCRIPT.length, second))
      .toBe("");
    expect(() => new Function(ULC_LINZ_APP_SCRIPT)).not.toThrow();
  });

  it("preserves weekly group membership, guarded save, navigation and write boundaries", () => {
    for (const token of [
      "async function bootstrapSelfRegistration()",
      "async function loadSelfRegistration()",
      "async function saveSelfRegistrationProxy(",
      "function prepareSelfRegistrationView()",
      "function shiftIsoDate(",
      "function germanWeekday(",
    ]) expect(ULC_SELF_REGISTRATION_CONTROLLER_SCRIPT).toContain(token);
    for (const token of [
      "async function bootstrapKindertraining()",
      "async function loadKindertrainingWeek()",
      "async function saveKindertrainingWeek()",
      "function markKindertrainingWeekDirty(",
      "function refreshKindertrainingWeekControls(",
      "function clearKindertrainingWeekAutosave()",
    ]) expect(ULC_IRG_WEEKLY_CONTROLLER_SCRIPT).toContain(token);
    // The existing group-specific weekly flow is NOT interchangeable with
    // the separate U12/U14/Kids session models and must not be deleted.
    expect(ULC_IRG_WEEKLY_CONTROLLER_SCRIPT).toContain("/api/modules/kindertraining/sessions");
    expect(ULC_LINZ_APP_SCRIPT).toContain("bootstrapU12()");
    expect(ULC_LINZ_APP_SCRIPT).toContain("bootstrapU14()");
    expect(ULC_LINZ_APP_SCRIPT).toContain("bootstrapKids()");
  });
});
