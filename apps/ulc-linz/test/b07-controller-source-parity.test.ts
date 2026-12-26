import { describe, expect, it } from "vitest";
import { ULC_LINZ_APP_SCRIPT } from "../worker/ui";
import { controllerScriptFingerprint } from "./helpers/controller-script-fingerprint";
import { ULC_SELF_REGISTRATION_CONTROLLER_SCRIPT } from "../worker/self-registration-controller-script";
import { ULC_IRG_WEEKLY_CONTROLLER_SCRIPT } from "../worker/irrgeher-weekly-controller-script";

/**
 * B07 extraction originally preserved emitted browser JS byte-for-byte.
 * AP24 intentionally adds the delegated read-only weekly gate.
 * AP14 adds the independent roster edit gate.
 * AP12 adds registration day disclosures and the weekly save-state marker.
 * ANW-01 changed
 * the weekly controller to defer its first read until view navigation.
 * Pin BOTH reviewed emitted fragments and their order in the shared scope.
 * These FNV checks detect accidental drift, not cryptographic signing.
 */

describe("B07/ANW-01 canonical controller integrity", () => {
  it.each([
    ["Selbstanmeldung", ULC_SELF_REGISTRATION_CONTROLLER_SCRIPT, 46568, "cad997a8e94a3bee"],
    ["Irrgeher-Wochenanwesenheit", ULC_IRG_WEEKLY_CONTROLLER_SCRIPT, 37466, "d52bac65b2276b5f"],
  ] as const)("pins reviewed emitted controller bytes for %s", (_name, script, count, hash) => {
    expect(script.length).toBe(count);
    expect(controllerScriptFingerprint(script)).toBe(hash);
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
      "async function loadSelfRegistration(",
      "async function saveSelfRegistrationProxy(",
      "function prepareSelfRegistrationView()",
      "function shiftIsoDate(",
      "function germanWeekday(",
    ]) expect(ULC_SELF_REGISTRATION_CONTROLLER_SCRIPT).toContain(token);
    for (const token of [
      "async function bootstrapKindertraining()",
      "async function loadKindertrainingWeek(",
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
