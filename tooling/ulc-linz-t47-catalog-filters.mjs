/**
 * T47: dependent subcategory and registered-material filters in catalog.
 * Pure source overlay of already signed T45/T46 70-table Stage and Production.
 */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {
  assembleT46AlphabeticDropdowns,cleanupT46AlphabeticDropdowns,
} from "./ulc-linz-t46-alphabetic-dropdowns.mjs";

export function t47CatalogFilterChoices(vocabulary,kind,categoryKey,categoryLabel){
  const values=vocabulary.filter(option=>option.kind===kind&&option.isActive===true&&
    (kind!=="subcategory"||!categoryKey||option.parentKey===categoryKey));
  return values.map(option=>({
    value:option.key,
    label:kind==="subcategory"&&!categoryKey
      ?categoryLabel(option.parentKey)+" · "+option.label:option.label,
  })).sort((a,b)=>
    a.label.localeCompare(b.label,"de-AT",{sensitivity:"base",numeric:true})||
    a.value.localeCompare(b.value,"de-AT"));
}
export function t47CatalogMatchesOptionFilters(item,subcategoryKey,materialKey,vocabulary){
  if(subcategoryKey){
    const sub=vocabulary.find(option=>option.kind==="subcategory"&&
      option.isActive===true&&option.key===subcategoryKey);
    if(!sub||item.categoryKey!==sub.parentKey||
      String(item.subcategory||"").trim().toLocaleLowerCase("de")!==
      sub.label.trim().toLocaleLowerCase("de"))return false;
  }
  if(materialKey){
    const material=vocabulary.find(option=>option.kind==="material"&&
      option.isActive===true&&option.key===materialKey);
    if(!material||!Array.isArray(item.equipment)||
      !item.equipment.some(value=>
        String(value).trim().toLocaleLowerCase("de")===
        material.label.trim().toLocaleLowerCase("de")))return false;
  }
  return true;
}
const CLIENT=[
  "/* T47_CATALOG_DEPENDENT_FILTERS_V1 */",
  t47CatalogFilterChoices.toString(),
  t47CatalogMatchesOptionFilters.toString(),
  "function renderT47CatalogFilters(){\n  const category=elements.exerciseCatalogCategoryFilter?.value||\"\";\n  replaceExerciseCatalogSelectOptions(elements.exerciseCatalogSubcategoryFilter,\n    [{value:\"\",label:\"Alle Unterkategorien\"}].concat(\n      t47CatalogFilterChoices(exerciseCatalogVocabulary,\n        \"subcategory\",category,categoryLabel)));\n  replaceExerciseCatalogSelectOptions(elements.exerciseCatalogMaterialFilter,\n    [{value:\"\",label:\"Alle Materialien\"}].concat(\n      t47CatalogFilterChoices(exerciseCatalogVocabulary,\n        \"material\",\"\",categoryLabel)));\n}",
].join("\n");
export const T47_CLIENT_SCRIPT=CLIENT;
const ensure=(value,message)=>{
  if(!value)throw Error("T47 SOURCE STOP: "+message);
};
function exactly(text,before,after,description){
  ensure(text.split(before).length===2,"missing/ambiguous "+description);
  return text.replace(before,after);
}
export function patchT47CatalogFilters(source){
  ensure(typeof source==="string"&&
    !source.includes("T47_CATALOG_DEPENDENT_FILTERS_V1")&&
    !CLIENT.includes(String.fromCharCode(96))&&
    !CLIENT.includes("$"+"{"),"unsafe script or wrong baseline");
  source=exactly(source,
    '                <label>Kategorie\n                  <select id="exercise-catalog-category-filter"></select>\n                </label>',
    '                <label>Kategorie\n                  <select id="exercise-catalog-category-filter"></select>\n                </label>\n                <label>Unterkategorie\n                  <select id="exercise-catalog-subcategory-filter" aria-label="Unterkategorie filtern"></select>\n                </label>',
    "subcategory HTML after category");
  source=exactly(source,
    '                <label>Material\n                  <input id="exercise-catalog-material-filter" maxlength="80" placeholder="z. B. Hürden" autocomplete="off" />\n                </label>',
    '                <label>Material\n                  <select id="exercise-catalog-material-filter" aria-label="Material filtern"></select>\n                </label>',
    "material registered dropdown HTML");
  source=exactly(source,
    '  exerciseCatalogCategoryFilter: document.querySelector("#exercise-catalog-category-filter"),',
    '  exerciseCatalogCategoryFilter: document.querySelector("#exercise-catalog-category-filter"),\n  exerciseCatalogSubcategoryFilter: document.querySelector("#exercise-catalog-subcategory-filter"),',
    "subcategory element binding");
  source=exactly(source,
    "function exerciseCatalogActiveFilterCount() {",
    CLIENT+"\nfunction exerciseCatalogActiveFilterCount() {",
    "dependency/filter functions");
  source=exactly(source,
    "  renderExerciseCatalogGroupChecks([]);\n  renderExerciseCatalogParameterSelect();",
    "  renderT47CatalogFilters();\n  renderExerciseCatalogGroupChecks([]);\n  renderExerciseCatalogParameterSelect();",
    "initialize filter after vocabulary");
  source=exactly(source,
    "    Boolean(elements.exerciseCatalogCategoryFilter?.value),\n    Boolean(elements.exerciseCatalogDifficultyFilter?.value),",
    "    Boolean(elements.exerciseCatalogCategoryFilter?.value),\n    Boolean(elements.exerciseCatalogSubcategoryFilter?.value),\n    Boolean(elements.exerciseCatalogDifficultyFilter?.value),",
    "active badge");
  source=exactly(source,
    '  if (elements.exerciseCatalogCategoryFilter) elements.exerciseCatalogCategoryFilter.value = "";\n  if (elements.exerciseCatalogDifficultyFilter)',
    '  if (elements.exerciseCatalogCategoryFilter) elements.exerciseCatalogCategoryFilter.value = "";\n  if (elements.exerciseCatalogSubcategoryFilter) elements.exerciseCatalogSubcategoryFilter.value = "";\n  if (elements.exerciseCatalogDifficultyFilter)',
    "reset subcategory");
  source=exactly(source,
    '  const category = elements.exerciseCatalogCategoryFilter?.value || "";\n  const difficulty = elements.exerciseCatalogDifficultyFilter?.value || "";',
    '  const category = elements.exerciseCatalogCategoryFilter?.value || "";\n  const subcategoryKey = elements.exerciseCatalogSubcategoryFilter?.value || "";\n  const difficulty = elements.exerciseCatalogDifficultyFilter?.value || "";',
    "read subcategory selection");
  source=exactly(source,
    '  const material = (elements.exerciseCatalogMaterialFilter?.value || "").trim().toLocaleLowerCase("de");',
    '  const materialKey = elements.exerciseCatalogMaterialFilter?.value || "";',
    "read material key instead of fuzzy text");
  source=exactly(source,
    '  if (elements.exerciseCatalogVideoFilter) elements.exerciseCatalogVideoFilter.value = "all";\n  updateExerciseCatalogFilterBadge();\n  renderExerciseCatalogList();',
    '  if (elements.exerciseCatalogVideoFilter) elements.exerciseCatalogVideoFilter.value = "all";\n  renderT47CatalogFilters();\n  updateExerciseCatalogFilterBadge();\n  renderExerciseCatalogList();',
    "rebuild all subcategories after filter reset");
  source=exactly(source,
    '    if (category && item.categoryKey !== category) return false;',
    '    if (category && item.categoryKey !== category) return false;\n    if (!t47CatalogMatchesOptionFilters(item,subcategoryKey,materialKey,exerciseCatalogVocabulary)) return false;',
    "exact subcategory and material match");
  source=exactly(source,
    '    if (\n      material &&\n      !item.equipment.some((value) =>\n        value.toLocaleLowerCase("de").includes(material),\n      )\n    ) return false;\n',
    "",
    "remove obsolete fuzzy material filter");
  source=exactly(source,
    "for (const control of [\n  elements.exerciseCatalogSearch,\n  elements.exerciseCatalogCategoryFilter,\n  elements.exerciseCatalogDifficultyFilter,",
    "for (const control of [\n  elements.exerciseCatalogSearch,\n  elements.exerciseCatalogCategoryFilter,\n  elements.exerciseCatalogSubcategoryFilter,\n  elements.exerciseCatalogDifficultyFilter,",
    "reactive subcategory filter");
  source=exactly(source,
    '  control?.addEventListener("change", renderExerciseCatalogList);\n}\nelements.exerciseCatalogFilterToggle?.addEventListener("click",',
    '  control?.addEventListener("change", renderExerciseCatalogList);\n}\nelements.exerciseCatalogCategoryFilter?.addEventListener("change", () => {\n  renderT47CatalogFilters();\n  renderExerciseCatalogList();\n});\nelements.exerciseCatalogFilterToggle?.addEventListener("click",',
    "reset dependent selection when category changes");
  ensure(source.includes("T42_STAGE_IMPORT_PREVIEW_DIAGNOSTICS_V1")&&
    source.includes("appbasis.exercise-catalog.exchange/v3")&&
    source.includes("isExerciseCatalogImportApplyEnvelope(payload?.apply)")&&
    source.includes("renderExerciseCatalogEquipmentChoices")&&
    source.includes("renderExerciseCatalogSubcategoryOptions"),
    "existing signed import or dynamic editor would regress");
  return source;
}
const UI="apps/ulc-linz/worker/exercise-catalog-ui.ts";
export async function assembleT47CatalogFilters({keepBuild=false}={}){
  ensure(typeof keepBuild==="boolean","invalid keepBuild argument");
  let source,retained=false;
  try{
    source=await assembleT46AlphabeticDropdowns({keepBuild:true});
    ensure(source.featureId==="ulc-t46-alphabetical-named-dropdowns"&&
      source.databaseMigrations===0&&source.providerWrites===0&&
      source.deployApproved===false&&source.requires70TableSchema===true&&
      source.stageAndProductionImportPreviewContract==="v3",
      "not signed protected T45/T46 70-table baseline");
    let identical="";
    for(const root of [source.stageRoot,source.productionRoot]){
      const file=join(root,UI);
      const old=await readFile(file,"utf8");
      const next=patchT47CatalogFilters(old);
      await writeFile(file,next,{mode:0o644});
      assert.equal(await readFile(file,"utf8"),next);
      if(identical)assert.equal(identical,next,"Stage/Prod filters drift");
      identical=next;
      const globalUI=await readFile(join(root,"apps/ulc-linz/worker/ui.ts"),"utf8");
      ensure(globalUI.includes("T46_ALPHABETISCHE_DROPDOWNS_V1"),
        "global alphabetic sorting would regress");
    }
    const proof=Object.freeze({
      featureId:"ulc-t47-dependent-subcategory-and-material-filters",
      baseFeatureId:source.featureId,
      subcategoryByCategory:true,materialFromActiveVocabulary:true,
      exactMaterialLabelMatch:true,stableOptionKeys:true,
      changedUiFilesPerTarget:1,changedDatabaseTables:0,
      databaseMigrations:0,providerWrites:0,deployApproved:false,
      requires70TableSchema:true,separateStageGoRequired:true,
      separateProductionGoRequired:true,
    });
    retained=keepBuild;
    return keepBuild?{...source,...proof}:proof;
  }finally{
    if(source&&!retained)await cleanupT46AlphabeticDropdowns(source);
  }
}
export async function cleanupT47CatalogFilters(source){
  await cleanupT46AlphabeticDropdowns(source);
}
if(process.argv[1]&&import.meta.url===new URL("file://"+process.argv[1]).href){
  process.stdout.write(JSON.stringify(await assembleT47CatalogFilters())+"\n");
}
