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
    expect(script.match(/const management=features\?\.optionManagement===true;/g))
      .toHaveLength(2);
    expect(script.match(/exerciseCatalogVocabulary=management\?vocabulary\.slice\(\):\[\];/g))
      .toHaveLength(2);
    expect(script).toContain("elements.exerciseCatalogOptionsManager.hidden=!management");
    expect(script).toContain("elements.exerciseCatalogOptionsManager.hidden=true");
    expect(ULC_EXERCISE_OPTIONS_CSS)
      .toContain(".exercise-options-manager[hidden]");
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
