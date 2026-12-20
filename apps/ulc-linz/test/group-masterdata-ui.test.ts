import { describe, expect, it } from "vitest";
import { ULC_MASTERDATA_EDITOR_CONTROLLER_SCRIPT } from "../worker/masterdata-editor-controller-script";

function controls(global:boolean, groupIds:string[]) {
  // Execute the actual shared browser controller helpers, without a DOM.
  const source = ULC_MASTERDATA_EDITOR_CONTROLLER_SCRIPT.split("function openMasterdataEntityOverlay")[0];
  return new Function("masterdataCanEdit","masterdataGroupEditIds","masterdataSnapshot","localDateValue",
    source + "\nreturn {masterdataCanCreatePerson,masterdataCanEditGroup,masterdataCanEditPerson};")
    (global,groupIds,{
      athleteGroupMemberships:[
        {athleteId:"shared",groupId:"own",startedOn:"2026-01-01",endedOn:null},
        {athleteId:"shared",groupId:"foreign",startedOn:"2026-01-01",endedOn:null},
        {athleteId:"foreign",groupId:"foreign",startedOn:"2026-01-01",endedOn:null},
        {athleteId:"past",groupId:"own",startedOn:"2026-01-01",endedOn:"2026-12-19"},
      ],
      trainerGroupMemberships:[{trainerId:"t",groupId:"own"}],
    },()=> "2026-12-20");
}
describe("AP14 scoped UI controls",()=>{
  it("allows own and shared people but not foreign, inactive or expired people",()=>{
    const ui=controls(false,["own"]);
    expect(ui.masterdataCanCreatePerson()).toBe(true);
    expect(ui.masterdataCanEditGroup("foreign")).toBe(false);
    expect(ui.masterdataCanEditPerson("athlete",{id:"shared",isActive:true})).toBe(true);
    expect(ui.masterdataCanEditPerson("athlete",{id:"foreign",isActive:true})).toBe(false);
    expect(ui.masterdataCanEditPerson("athlete",{id:"past",isActive:true})).toBe(false);
    expect(ui.masterdataCanEditPerson("athlete",{id:"shared",isActive:false})).toBe(false);
    expect(ui.masterdataCanEditPerson("trainer",{id:"t",isActive:true})).toBe(true);
  });
  it("preserves organization-wide editors and read-only users without own groups",()=>{
    expect(controls(true,[]).masterdataCanEditPerson("athlete",{id:"foreign",isActive:true})).toBe(true);
    expect(controls(false,[]).masterdataCanCreatePerson()).toBe(false);
  });
});