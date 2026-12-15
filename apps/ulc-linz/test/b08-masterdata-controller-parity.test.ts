import { describe, expect, it, vi } from "vitest";
import { controllerScriptFingerprint } from "./helpers/controller-script-fingerprint";
import { ULC_LINZ_APP_SCRIPT } from "../worker/ui";
import { ULC_MASTERDATA_CATALOG_CONTROLLER_SCRIPT } from "../worker/masterdata-catalog-controller-script";
import { ULC_MASTERDATA_EDITOR_CONTROLLER_SCRIPT } from "../worker/masterdata-editor-controller-script";

/**
 * Exact fingerprints of evaluated Masterdata controller JS (AP4.5 approved list-only filtering).
 * The B08 assembly order and authenticated module boundaries are preserved.
 * Only unreachable list actions and repeated successful-write refresh logic
 * were refactored; source changes require independent behavior review.
 */
describe("B08 Masterdata controllers preserve original app script", () => {
  it.each([
    ["Stammdaten-Import und Traineridentität", ULC_MASTERDATA_CATALOG_CONTROLLER_SCRIPT, 49212, "229d21540887a122"],
    ["Stammdaten-Dialoge und Formulare", ULC_MASTERDATA_EDITOR_CONTROLLER_SCRIPT, 50302, "308decde378f0034"],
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
    expect(previous.length).toBe(48919);
    expect(controllerScriptFingerprint(previous)).toBe("e1f30cac056014be");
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

describe("F3.1 group assignment rejection remains visible inside the dialog", () => {
  const script = ULC_MASTERDATA_EDITOR_CONTROLLER_SCRIPT;
  const helper = script.slice(script.indexOf("function athleteGroupAssignmentMessageElement("),
    script.indexOf("function openNewMasterdataAthleteGroup("));
  const submit = script.slice(script.indexOf("async function submitMasterdataForm("),
    script.indexOf("function setMasterdataFormsDisabled("));
  function fixture(memberships: Array<{athleteId:string;groupId:string;startedOn:string;endedOn:string|null}>, status=400) {
    const global = {textContent:"",hidden:true};
    const inline = {textContent:"",hidden:true,id:"",className:"",setAttribute:vi.fn()};
    const actions = {};
    let inserted = false;
    const form = {
      querySelector: (selector:string) => selector === ".masterdata-form-actions" ? actions : inserted ? inline : null,
      insertBefore: vi.fn(()=>{inserted=true;}),
      reset: vi.fn(),
    };
    const elements = {athleteGroupForm:form,masterdataMessage:global,masterdataSuccess:{textContent:"",hidden:true}};
    const request = vi.fn(async()=>{throw Object.assign(new Error("rejected"),{status});});
    const saveState = vi.fn(), disabled = vi.fn();
    const show = (element:{textContent:string;hidden:boolean},message:string)=>{
      element.textContent=message;element.hidden=!message;
    };
    const run = new Function("elements","document","masterdataSnapshot","masterdataReady",
      "masterdataLoading","showMessage","requestJson","setMasterdataSaveState","setMasterdataFormsDisabled",
      helper+submit+";return submitMasterdataForm;")(
      elements,{createElement:()=>inline},{athleteGroupMemberships:memberships},true,false,
      show,request,saveState,disabled) as (path:string,body:object,form:object)=>Promise<boolean>;
    return {global,inline,form,request,saveState,disabled,run};
  }
  const route="/api/modules/athletes/masterdata/athlete-group-memberships";
  const body={athleteId:"a",groupId:"g",startedOn:"2026-12-31"};
  it("shows the inclusive end date and earliest new date in the open form after rejected save",async()=>{
    const f=fixture([{athleteId:"a",groupId:"g",startedOn:"2026-01-01",endedOn:"2026-12-31"}]);
    expect(await f.run(route,body,f.form)).toBe(false);
    expect(f.inline.hidden).toBe(false);
    expect(f.inline.textContent).toContain("31.12.2026");
    expect(f.inline.textContent).toContain("01.01.2027");
    expect(f.inline.setAttribute).toHaveBeenCalledWith("role","alert");
    expect(f.global.hidden).toBe(true);
    expect(f.form.reset).not.toHaveBeenCalled();
    expect(f.disabled).toHaveBeenLastCalledWith(false);
    expect(f.request).toHaveBeenCalledTimes(1);
  });
  it("does not claim overlap with another group or athlete and keeps all save errors visible",async()=>{
    const f=fixture([{athleteId:"a",groupId:"other",startedOn:"2026-01-01",endedOn:"2026-12-31"}]);
    expect(await f.run(route,body,f.form)).toBe(false);
    expect(f.inline.textContent).toContain("Bitte prüfe Trainingsgruppe");
    expect(f.inline.textContent).not.toContain("überschneidet");
    const denied=fixture([],403);
    expect(await denied.run(route,body,denied.form)).toBe(false);
    expect(denied.inline.textContent).toContain("nicht bearbeiten");
    const offline=fixture([],0);
    expect(await offline.run(route,body,offline.form)).toBe(false);
    expect(offline.inline.textContent).toContain("nicht gespeichert");
  });
});
