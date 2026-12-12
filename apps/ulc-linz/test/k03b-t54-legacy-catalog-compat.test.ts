import { describe, expect, it } from "vitest";
import {
  ULC_EXERCISE_CATALOG_HTML,
  ULC_EXERCISE_CATALOG_SCRIPT,
} from "../worker/exercise-catalog-ui";
import { ULC_EXERCISE_OPTIONS_CSS } from "../worker/exercise-catalog-options-ui";
import { ULC_LINZ_APP_HTML, ULC_LINZ_APP_SCRIPT } from "../worker/ui";

describe("K03b T54: disabled-by-default catalog keeps full legacy edit contracts",()=>{
  it("preserves user-editable subcategories and comma-separated material",()=>{
    const script=ULC_EXERCISE_CATALOG_SCRIPT;
    expect(ULC_EXERCISE_CATALOG_HTML)
      .toContain('id="exercise-catalog-subcategory-legacy"');
    expect(ULC_EXERCISE_CATALOG_HTML)
      .toContain('id="exercise-catalog-equipment-legacy"');
    expect(script).toContain("function exerciseCatalogOptionManagementEnabled()");
    expect(script).toContain("return exerciseCatalogFeatures.optionManagement === true;");
    expect(script).toContain("if(!exerciseCatalogOptionManagementEnabled()){");
    expect(script).toContain("input.split(/[;,\\n]/)");
    expect(script).toContain('legacy.value=active?"":selected.join(", ");');
    expect(script).toContain('legacy.value=active?"":String(selected||"");');
    expect(script).toContain("subcategory: currentExerciseCatalogSubcategory() || null,");
    expect(script).toContain("equipment: parseExerciseEquipment(),");
    expect(script).toContain("return exerciseCatalogOptionManagementEnabled()?values:EXERCISE_CATEGORIES;");
    expect(script).toContain("return exerciseCatalogOptionManagementEnabled()?values:EXERCISE_PARAMETER_META;");
    expect(()=>new Function(script)).not.toThrow();
  });

  it("round-trips free-text material without loss or duplicate writes",()=>{
    const script=ULC_EXERCISE_CATALOG_SCRIPT;
    const start=script.indexOf("function parseExerciseEquipment() {");
    const end=script.indexOf("\nfunction exerciseCatalogFormPayload() {",start);
    expect(start).toBeGreaterThan(0);
    expect(end).toBeGreaterThan(start);
    const run=new Function("elements","exerciseCatalogOptionManagementEnabled",
      script.slice(start,end)+"\nreturn parseExerciseEquipment();") as
        (elements:Record<string,unknown>,enabled:()=>boolean)=>string[];
    expect(run({exerciseCatalogEquipmentLegacy:{
      value:" Hütchen; Minihürden\nHÜTCHEN,  Band "
    }},()=>false)).toEqual(["Hütchen","Minihürden","Band"]);
    expect(run({exerciseCatalogEquipment:{
      querySelectorAll:()=>[{value:"Minihürden"},{value:"Band"}],
    }},()=>true)).toEqual(["Minihürden","Band"]);
  });

  it("never substitutes a select value for legacy subcategory text",()=>{
    const script=ULC_EXERCISE_CATALOG_SCRIPT;
    const start=script.indexOf("function currentExerciseCatalogSubcategory() {");
    const end=script.indexOf("\nfunction exerciseCatalogCategories()",start);
    expect(start).toBeGreaterThan(0);
    expect(end).toBeGreaterThan(start);
    const run=new Function("elements","exerciseCatalogOptionManagementEnabled",
      script.slice(start,end)+"\nreturn currentExerciseCatalogSubcategory();") as
        (elements:Record<string,unknown>,enabled:()=>boolean)=>string;
    const fields={exerciseCatalogSubcategory:{value:"Auswahl"},
      exerciseCatalogSubcategoryLegacy:{value:"Eigene Unterkategorie"}};
    expect(run(fields,()=>false)).toBe("Eigene Unterkategorie");
    expect(run(fields,()=>true)).toBe("Auswahl");
  });

  it("keeps both bootstrap and post-import GET compatible with old contracts",()=>{
    const script=ULC_EXERCISE_CATALOG_SCRIPT;
    const validatorStart = script.indexOf(
      "function applyExerciseCatalogOverviewPayload(payload) {",
    );
    const bootstrapStart = script.indexOf(
      "async function bootstrapExerciseCatalog() {", validatorStart,
    );
    const importRefreshStart = script.indexOf(
      "async function refreshExerciseCatalogAfterImport() {", bootstrapStart,
    );
    const importApplyStart = script.indexOf(
      "async function applyExerciseCatalogImport() {", importRefreshStart,
    );
    expect(validatorStart).toBeGreaterThanOrEqual(0);
    expect(bootstrapStart).toBeGreaterThan(validatorStart);
    expect(importRefreshStart).toBeGreaterThan(bootstrapStart);
    expect(importApplyStart).toBeGreaterThan(importRefreshStart);

    const validator = script.slice(validatorStart, bootstrapStart);
    const bootstrap = script.slice(bootstrapStart, importRefreshStart);
    const importRefresh = script.slice(importRefreshStart, importApplyStart);
    // The old two validators must now both call ONE shared validator;
    // management and free-text legacy compatibility remain guarded.
    expect(validator).toContain("const management=features?.optionManagement===true;");
    expect(validator).toContain(
      "exerciseCatalogVocabulary=management?vocabulary.slice():[];",
    );
    expect(validator).toContain("vocabulary.every(isExerciseCatalogOption)");
    expect(validator).toContain('throw new Error("INVALID_EXERCISE_VOCABULARY")');
    expect(validator).toContain("exerciseCatalogReady = true;");
    expect(validator).toContain("exerciseCatalogCanEdit = edit;");
    expect(bootstrap).toContain("applyExerciseCatalogOverviewPayload(payload);");
    expect(importRefresh).toContain("applyExerciseCatalogOverviewPayload(payload);");
    expect(bootstrap).toContain(
      "if (generation !== exerciseCatalogSessionGeneration) return;",
    );
    expect(importRefresh).toContain("refreshAppAvailability();");
    expect(script).toContain("elements.exerciseCatalogOptionsManager.hidden=!management");
    expect(script).toContain("elements.exerciseCatalogOptionsManager.hidden=true");
    expect(ULC_EXERCISE_OPTIONS_CSS)
      .toContain(".exercise-options-manager[hidden]");
  });

  it("opens legacy {item} detail without vocabulary and validates T54 detail snapshots",async()=>{
    const script=ULC_EXERCISE_CATALOG_SCRIPT;
    const start=script.indexOf("async function openExerciseCatalogItem(id) {");
    const end=script.indexOf("\nfunction newExerciseCatalogItem()",start);
    expect(start).toBeGreaterThan(0);
    expect(end).toBeGreaterThan(start);
    const run=new Function("payload","enabled","effects",[
      "let exerciseCatalogReady=true,exerciseCatalogBusy=false,exerciseCatalogSessionGeneration=1;",
      "let exerciseCatalogSelectedId=null;",
      "const elements={exerciseCatalogMessage:{},exerciseCatalogSuccess:{}};",
      "function setExerciseCatalogBusy(value){exerciseCatalogBusy=value;}",
      "function showMessage(_element,message){if(message)effects.error=message;}",
      "async function requestJson(){return payload;}",
      "function exerciseCatalogOptionManagementEnabled(){return enabled;}",
      "function isExerciseCatalogOption(value){return value?.kind==='category'&&value.key==='strength';}",
      "function applyExerciseCatalogVocabulary(values){effects.vocabulary=values;}",
      "function isExerciseCatalogItem(value){return value?.id==='exercise-a';}",
      "function populateExerciseCatalogEditor(item){effects.item=item;}",
      script.slice(start,end),
      "return openExerciseCatalogItem('exercise-a').then(()=>({id:exerciseCatalogSelectedId,busy:exerciseCatalogBusy}));",
    ].join("\n")) as (payload:unknown,enabled:boolean,effects:Record<string,unknown>)=>
      Promise<{id:string|null,busy:boolean}>;
    const item={id:"exercise-a",name:"Historische Übung"};
    const legacy:Record<string,unknown>={};
    expect(await run({item},false,legacy)).toEqual({id:item.id,busy:false});
    expect(legacy.item).toEqual(item);
    expect(legacy.vocabulary).toBeUndefined();
    expect(legacy.error).toBeUndefined();
    const ignored:Record<string,unknown>={};
    await run({item,vocabulary:[{kind:"invalid"}]},false,ignored);
    expect(ignored.item).toEqual(item);
    expect(ignored.error).toBeUndefined();
    const vocabulary=[{kind:"category",key:"strength"}];
    const verified:Record<string,unknown>={};
    expect(await run({item,vocabulary},true,verified)).toEqual({id:item.id,busy:false});
    expect(verified.vocabulary).toEqual(vocabulary);
    expect(verified.item).toEqual(item);
    const invalid:Record<string,unknown>={};
    expect(await run({item},true,invalid)).toEqual({id:null,busy:false});
    expect(invalid.item).toBeUndefined();
    expect(invalid.error).toBe("Die Übung konnte nicht geladen werden.");
  });

  it("hides central masterdata options until existing auth bootstrap says enabled",()=>{
    const html=ULC_LINZ_APP_HTML;
    const script=ULC_LINZ_APP_SCRIPT;
    expect(html).toContain('data-masterdata-tab="options" hidden');
    expect(script).toContain("setMasterdataOptionsEnabled(payload?.module?.optionsEnabled===true)");
    expect(script).toContain("const available=masterdataOptionsEnabled");
    expect(script).toContain("setMasterdataOptionsEnabled(false)");
    expect(script).toContain("const order = masterdataOptionsEnabled");
    expect(()=>new Function(script)).not.toThrow();
  });
});
