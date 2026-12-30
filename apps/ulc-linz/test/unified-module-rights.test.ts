import {describe,it,expect} from "vitest";
import {ULC_V28_MODULE_KEYS} from "../worker/module-access-policy";
import {unifiedScopeOptions,parseUnifiedModuleInputs,materializeUnifiedScope,validUnifiedStoredScope,IRRGEHER_TRAINING_GROUP} from "../worker/unified-module-rights";
const blank=()=>ULC_V28_MODULE_KEYS.map(moduleKey=>({moduleKey,revision:0,level:"none",scope:null}));
const withChoice=(moduleKey:string,level:string,scope:unknown)=>blank().map(row=>row.moduleKey===moduleKey?{...row,level,scope}:row);
describe("AP24.1 common rights policy",()=>{
  it("only exposes meaningful scope choices",()=>{
    for(const role of ["athlete","trainer"] as const){
      for(const key of ["kindertraining","u12","u14","irrgeher","exercise_catalog","training_blocks","countdown"] as const)expect(unifiedScopeOptions(role,key)).toEqual([]);
      expect(unifiedScopeOptions(role,"athletes")).toEqual(["groups","organization"]);
    }
    expect(unifiedScopeOptions("trainer","training_planning")).toEqual([]);
    expect(unifiedScopeOptions("athlete","training_documentation")).toEqual(["own","groups"]);
    expect(unifiedScopeOptions("trainer","videolab")).toEqual(["groups","organization"]);
    expect(unifiedScopeOptions("athlete","videolab_statistics")).toEqual(["own","groups","organization"]);
  });
  it("rejects incomplete or duplicate batches and arbitrary fixed-group scope",()=>{
    expect(()=>parseUnifiedModuleInputs("athlete",blank().slice(1))).toThrow();
    expect(()=>parseUnifiedModuleInputs("athlete",[...blank().slice(1),blank()[1]])).toThrow();
    expect(()=>parseUnifiedModuleInputs("trainer",withChoice("u12","edit",{kind:"organization"}))).toThrow();
    expect(()=>parseUnifiedModuleInputs("athlete",withChoice("u14","view",{kind:"groups",groupIds:["x"]}))).toThrow();
    expect(()=>parseUnifiedModuleInputs("athlete",withChoice("athletes","view",{kind:"own"}))).toThrow();
  });
  it("only offers Irrgeher group planning and documentation, not unrelated youth groups",()=>{
    expect(()=>parseUnifiedModuleInputs("athlete",withChoice("training_planning","view",{kind:"groups",groupIds:["u12"]}))).toThrow();
    expect(()=>parseUnifiedModuleInputs("trainer",withChoice("training_documentation","view",{kind:"own"}))).toThrow();
    const trainer=parseUnifiedModuleInputs("trainer",withChoice("training_planning","edit",null)).find(x=>x.moduleKey==="training_planning")!;
    expect(materializeUnifiedScope(trainer)).toEqual({kind:"groups",groupIds:[IRRGEHER_TRAINING_GROUP]});
    const athlete=parseUnifiedModuleInputs("athlete",withChoice("training_documentation","view",{kind:"own"})).find(x=>x.moduleKey==="training_documentation")!;
    expect(materializeUnifiedScope(athlete)).toEqual({kind:"own"});
  });
  it("derives fixed scope on server; rejects stale broad or incompatible historical scopes",()=>{
    const entry=parseUnifiedModuleInputs("athlete",withChoice("u12","edit",null)).find(x=>x.moduleKey==="u12")!;
    expect(()=>materializeUnifiedScope(entry)).toThrow();
    expect(materializeUnifiedScope(entry,"canonical-u12")).toEqual({kind:"groups",groupIds:["canonical-u12"]});
    expect(validUnifiedStoredScope("athlete","u12",{kind:"organization"},"canonical-u12")).toBe(false);
    expect(validUnifiedStoredScope("trainer","training_planning",{kind:"groups",groupIds:["u14"]})).toBe(false);
    expect(validUnifiedStoredScope("trainer","training_documentation",{kind:"own"})).toBe(false);
    expect(validUnifiedStoredScope("athlete","countdown",{kind:"personal"})).toBe(true);
  });
});
