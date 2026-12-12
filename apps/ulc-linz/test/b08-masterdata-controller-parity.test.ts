import { describe, expect, it } from "vitest";
import { controllerScriptFingerprint } from "./helpers/controller-script-fingerprint";
import { ULC_LINZ_APP_SCRIPT } from "../worker/ui";
import { ULC_MASTERDATA_CATALOG_CONTROLLER_SCRIPT } from "../worker/masterdata-catalog-controller-script";
import { ULC_MASTERDATA_EDITOR_CONTROLLER_SCRIPT } from "../worker/masterdata-editor-controller-script";

/**
 * Exact fingerprints of evaluated Masterdata controller JS from prior B07
 * HEAD ba6eed97a9b1ed3dc7732a63c52227f7298a6f26 (before B08).
 * Extraction may change source-file organization but NOT runtime behavior.
 */
describe("B08 Masterdata controllers preserve original app script", () => {
  it.each([
    ["Stammdaten-Import und Traineridentität", ULC_MASTERDATA_CATALOG_CONTROLLER_SCRIPT, 45572, "ec479905e2d1c343"],
    ["Stammdaten-Dialoge und Formulare", ULC_MASTERDATA_EDITOR_CONTROLLER_SCRIPT, 44964, "9fb1161e42aac064"],
  ] as const)("pins emitted content of %s", (_area, script, count, checksum) => {
    expect(script.length).toBe(count);
    expect(controllerScriptFingerprint(script)).toBe(checksum);
    expect(ULC_LINZ_APP_SCRIPT.split(script)).toHaveLength(2);
  });

  it("keeps the original order in one lexical JS scope without separate browser modules", () => {
    const catalogStart = ULC_LINZ_APP_SCRIPT.indexOf(ULC_MASTERDATA_CATALOG_CONTROLLER_SCRIPT);
    const editingStart = ULC_LINZ_APP_SCRIPT.indexOf(ULC_MASTERDATA_EDITOR_CONTROLLER_SCRIPT);
    const countdownStart = ULC_LINZ_APP_SCRIPT.indexOf("function openCountdownSettings(");
    expect(catalogStart).toBeGreaterThan(0);
    expect(editingStart).toBe(catalogStart + ULC_MASTERDATA_CATALOG_CONTROLLER_SCRIPT.length);
    expect(countdownStart).toBe(editingStart + ULC_MASTERDATA_EDITOR_CONTROLLER_SCRIPT.length);
    expect(() => new Function(ULC_LINZ_APP_SCRIPT)).not.toThrow();
  });

  it("retains all independently permissioned Masterdata/Trainer interfaces", () => {
    for (const token of [
      "function setMasterdataOptionsEnabled(",
      "function showMasterdataTab(",
      "async function previewMasterdataImportFile(",
      "async function applyMasterdataImport(",
      "async function loadMasterdata(",
      "function renderMasterdataList(",
      "async function loadTrainerIdentityAdmin(",
    ]) expect(ULC_MASTERDATA_CATALOG_CONTROLLER_SCRIPT).toContain(token);
    for (const token of [
      "function openMasterdataEntityOverlay(",
      "function openNewMasterdataAthlete(",
      "function openMasterdataTrainerOverlay(",
      "function openMasterdataGroupOverlay(",
      "function replaceSelectOptions(",
      "async function createMasterdataAthlete(",
      "async function submitMasterdataForm(",
      "function emptyToNull(",
    ]) expect(ULC_MASTERDATA_EDITOR_CONTROLLER_SCRIPT).toContain(token);
    expect(ULC_LINZ_APP_SCRIPT).toContain("bootstrapSelfRegistration()");
    expect(ULC_LINZ_APP_SCRIPT).toContain("bootstrapKindertraining()");
    expect(ULC_LINZ_APP_SCRIPT).toContain("bootstrapKids()");
    expect(ULC_LINZ_APP_SCRIPT).toContain("bootstrapU12()");
    expect(ULC_LINZ_APP_SCRIPT).toContain("bootstrapU14()");
  });
});
