import { describe, expect, it } from "vitest";
import { controllerScriptFingerprint } from "./helpers/controller-script-fingerprint";
import { ULC_LINZ_APP_SCRIPT } from "../worker/ui";
import { ULC_MASTERDATA_CATALOG_CONTROLLER_SCRIPT } from "../worker/masterdata-catalog-controller-script";
import { ULC_MASTERDATA_EDITOR_CONTROLLER_SCRIPT } from "../worker/masterdata-editor-controller-script";

/**
 * Exact fingerprints of evaluated B14.1 Masterdata controller JS.
 * The B08 assembly order and authenticated module boundaries are preserved.
 * Only unreachable list actions and repeated successful-write refresh logic
 * were refactored; source changes require independent behavior review.
 */
describe("B08 Masterdata controllers preserve original app script", () => {
  it.each([
    ["Stammdaten-Import und Traineridentität", ULC_MASTERDATA_CATALOG_CONTROLLER_SCRIPT, 45393, "7683dbfde7ca6003"],
    ["Stammdaten-Dialoge und Formulare", ULC_MASTERDATA_EDITOR_CONTROLLER_SCRIPT, 48115, "c52abdc8bb059282"],
  ] as const)("pins emitted content of %s", (_area, script, count, checksum) => {
    expect(script.length).toBe(count);
    expect(controllerScriptFingerprint(script)).toBe(checksum);
    expect(ULC_LINZ_APP_SCRIPT.split(script)).toHaveLength(2);
  });

  it("VL-04 adds only the two central catalog tabs and their open event to the existing controller", () => {
    const script = ULC_MASTERDATA_CATALOG_CONTROLLER_SCRIPT;
    const tabs = ',"video-disciplines","video-schemas"';
    const open = '  if(target==="video-disciplines" || target==="video-schemas") document.dispatchEvent(new CustomEvent("ulc-videolab-catalog-open",{detail:target}));\n';
    expect(script.split(tabs)).toHaveLength(5); // both permission variants, both navigation paths
    expect(script.split(open)).toHaveLength(2);
    const previous = script.replaceAll(tabs, "").replace(open, "");
    expect(previous.length).toBe(45100);
    expect(controllerScriptFingerprint(previous)).toBe("89eb72e54826d9bf");
  });

  it("F3 exposes removal of active group assignments and prevents duplicate active memberships", () => {
    const script = ULC_MASTERDATA_EDITOR_CONTROLLER_SCRIPT;
    expect(script).toContain('"/api/modules/athletes/masterdata/athlete-group-memberships/end"');
    expect(script).toContain('group.name + " entfernen"');
    expect(script).toContain('Bisherige Trainingsdaten bleiben erhalten.');
    expect(script).toContain('m.athleteId === athleteId && m.groupId === groupId && m.endedOn == null');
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

  it("removes unreachable inline list actions, retaining overlays and committed-write reloads", () => {
    const list = ULC_MASTERDATA_CATALOG_CONTROLLER_SCRIPT.slice(
      ULC_MASTERDATA_CATALOG_CONTROLLER_SCRIPT.indexOf("function renderMasterdataList("),
    );
    expect(list).toContain("openMasterdataEntityOverlay(description.open)");
    expect(list).not.toContain("description.edit");
    expect(list).not.toContain("description.deactivate");
    expect(ULC_MASTERDATA_CATALOG_CONTROLLER_SCRIPT)
      .toContain("async function refreshMasterdataAfterMutation()");
    expect(ULC_MASTERDATA_CATALOG_CONTROLLER_SCRIPT.match(/refreshMasterdataAfterMutation\(\)/g))
      .toHaveLength(3); // declaration + Import apply + Contact deletion
    expect(ULC_MASTERDATA_EDITOR_CONTROLLER_SCRIPT.match(/refreshMasterdataAfterMutation\(\)/g))
      .toHaveLength(4); // quick create, reactivate, deactivate, generic form submit
    expect(ULC_MASTERDATA_CATALOG_CONTROLLER_SCRIPT)
      .toContain('ulcPerf.record("interaction.masterdata-cold-visible"');
    expect(ULC_MASTERDATA_CATALOG_CONTROLLER_SCRIPT)
      .toContain('ulcPerf.record("interaction.masterdata-warm-visible"');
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
