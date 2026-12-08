import test from "node:test";
import assert from "node:assert/strict";
import {runInNewContext} from "node:vm";
import {spawnSync} from "node:child_process";
import {join} from "node:path";
import {readFile} from "node:fs/promises";
import {
  t47CatalogFilterChoices,t47CatalogMatchesOptionFilters,
  T47_CLIENT_SCRIPT,patchT47CatalogFilters,
  assembleT47CatalogFilters,cleanupT47CatalogFilters,
} from "./ulc-linz-t47-catalog-filters.mjs";

const voc=[
  {kind:"category",key:"cat-l",label:"Laufen",isActive:true},
  {kind:"category",key:"cat-k",label:"Kraft",isActive:true},
  {kind:"subcategory",key:"sub-l-abc",parentKey:"cat-l",label:"ABC",isActive:true},
  {kind:"subcategory",key:"sub-l-drills",parentKey:"cat-l",label:"Drills",isActive:true},
  {kind:"subcategory",key:"sub-k-drills",parentKey:"cat-k",label:"Drills",isActive:true},
  {kind:"subcategory",key:"sub-k-old",parentKey:"cat-k",label:"Inaktiv",isActive:false},
  {kind:"material",key:"mat-h",label:"Hürden",isActive:true},
  {kind:"material",key:"mat-m",label:"Minihürden",isActive:true},
  {kind:"material",key:"mat-a",label:"Äpfel",isActive:true},
  {kind:"material",key:"mat-old",label:"Alter Typ",isActive:false},
];
const categoryLabel=key=>voc.find(x=>x.kind==="category"&&x.key===key)?.label||key;
const values=arr=>[...arr].map(x=>x.value);
test("No category shows all active subcategories, with readable category disambiguation",()=>{
  assert.deepEqual(t47CatalogFilterChoices(voc,"subcategory","",categoryLabel).map(x=>x.label),[
    "Kraft · Drills","Laufen · ABC","Laufen · Drills",
  ]);
  assert.deepEqual(values(t47CatalogFilterChoices(voc,"subcategory","",categoryLabel)),[
    "sub-k-drills","sub-l-abc","sub-l-drills",
  ]);
});
test("Category narrows to its own subcategories and does not reuse same-label name",()=>{
  assert.deepEqual(values(t47CatalogFilterChoices(voc,"subcategory","cat-l",categoryLabel)),
    ["sub-l-abc","sub-l-drills"]);
  assert.deepEqual(values(t47CatalogFilterChoices(voc,"subcategory","cat-k",categoryLabel)),
    ["sub-k-drills"]);
  assert.deepEqual(values(t47CatalogFilterChoices(voc,"subcategory","missing",categoryLabel)),[]);
});
test("Material types come only from centrally registered active vocabulary, alphabetically",()=>{
  assert.deepEqual(t47CatalogFilterChoices(voc,"material","",categoryLabel).map(x=>x.label),
    ["Äpfel","Hürden","Minihürden"]);
  assert.deepEqual(values(t47CatalogFilterChoices(voc,"material","",categoryLabel)),
    ["mat-a","mat-h","mat-m"]);
  assert.equal(voc[0].label,"Laufen","never mutate server vocabulary");
});
test("Exact case-insensitive material membership, never substring search",()=>{
  const item={categoryKey:"cat-l",subcategory:"Drills",equipment:["Minihürden","ÄPFEL"]};
  assert.equal(t47CatalogMatchesOptionFilters(item,"","mat-h",voc),false,
    "Hürden must not match Minihürden");
  assert.equal(t47CatalogMatchesOptionFilters(item,"","mat-m",voc),true);
  assert.equal(t47CatalogMatchesOptionFilters(item,"","mat-a",voc),true);
  assert.equal(t47CatalogMatchesOptionFilters(item,"","mat-old",voc),false);
  assert.equal(t47CatalogMatchesOptionFilters(item,"","unknown",voc),false);
});
test("Subcategory requires matching parent category; combined filters are AND",()=>{
  const item={categoryKey:"cat-l",subcategory:"DRILLS",equipment:["Minihürden"]};
  assert.equal(t47CatalogMatchesOptionFilters(item,"sub-l-drills","mat-m",voc),true);
  assert.equal(t47CatalogMatchesOptionFilters(item,"sub-k-drills","mat-m",voc),false);
  assert.equal(t47CatalogMatchesOptionFilters(item,"sub-l-abc","mat-m",voc),false);
  assert.equal(t47CatalogMatchesOptionFilters(item,"sub-l-drills","mat-h",voc),false);
  assert.equal(t47CatalogMatchesOptionFilters(item,"","",voc),true);
});
test("Real browser filter functions preserve matching keys and reset obsolete subcategory on category change",()=>{
  const selected={
    category:"",sub:"sub-l-drills",material:"mat-h",
  };
  const selects={
    category:{get value(){return selected.category;}},
    sub:{value:selected.sub,options:[]},
    material:{value:selected.material,options:[]},
  };
  function replace(select,options){
    const was=select.value;
    select.options=options;
    select.value=options.some(o=>o.value===was)?was:options[0].value;
  }
  const context={
    elements:{
      exerciseCatalogCategoryFilter:selects.category,
      exerciseCatalogSubcategoryFilter:selects.sub,
      exerciseCatalogMaterialFilter:selects.material,
    },
    exerciseCatalogVocabulary:voc,
    categoryLabel,
    replaceExerciseCatalogSelectOptions:replace,
  };
  runInNewContext(T47_CLIENT_SCRIPT,context);
  runInNewContext("renderT47CatalogFilters()",context);
  assert.equal(selects.sub.value,"sub-l-drills");
  assert.equal(selects.material.value,"mat-h");
  selected.category="cat-k";
  runInNewContext("renderT47CatalogFilters()",context);
  assert.equal(selects.sub.value,"","stale subcategory must be cleared");
  assert.equal(selects.material.value,"mat-h","unrelated material stays selected");
  assert.deepEqual(values(selects.sub.options),["","sub-k-drills"]);
  assert.equal(selects.sub.options[0].label,"Alle Unterkategorien");
  assert.equal(selects.material.options[0].label,"Alle Materialien");
  selected.category="";
  selects.sub.value="";
  runInNewContext("renderT47CatalogFilters()",context);
  assert.deepEqual(values(selects.sub.options),[
    "","sub-k-drills","sub-l-abc","sub-l-drills",
  ],"resetting category must again expose all subcategories");
});
test("Fail closed when the UI is already patched or lacks a signed insertion anchor",()=>{
  assert.throws(()=>patchT47CatalogFilters("unrelated"),/T47 SOURCE STOP/);
  assert.throws(()=>patchT47CatalogFilters("T47_CATALOG_DEPENDENT_FILTERS_V1"),
    /T47 SOURCE STOP/);
});
function worktrees(){
  const p=spawnSync("git",["worktree","list","--porcelain"],{encoding:"utf8"});
  assert.ifError(p.error);
  assert.equal(p.status,0);
  return p.stdout.split("\n").filter(x=>x.startsWith("worktree ")).sort();
}
test("T47 signed 70-table Stage and Production overlays match and retain full XLSX v3 import",async()=>{
  const earlier=worktrees();
  let owned;
  try{
    owned=await assembleT47CatalogFilters({keepBuild:true});
    assert.equal(owned.featureId,"ulc-t47-dependent-subcategory-and-material-filters");
    assert.equal(owned.baseFeatureId,"ulc-t46-alphabetical-named-dropdowns");
    assert.equal(owned.databaseMigrations,0);
    assert.equal(owned.providerWrites,0);
    assert.equal(owned.deployApproved,false);
    assert.equal(owned.requires70TableSchema,true);
    const path="apps/ulc-linz/worker/exercise-catalog-ui.ts";
    const prod=await readFile(join(owned.productionRoot,path),"utf8");
    const stage=await readFile(join(owned.stageRoot,path),"utf8");
    assert.equal(prod,stage);
    assert.match(prod,/id="exercise-catalog-subcategory-filter"/);
    assert.match(prod,/<select id="exercise-catalog-material-filter"/);
    assert.doesNotMatch(prod,/<input id="exercise-catalog-material-filter"/);
    assert.match(prod,/T47_CATALOG_DEPENDENT_FILTERS_V1/);
    assert.match(prod,/renderT47CatalogFilters\(\)/);
    assert.match(prod,/exerciseCatalogVideoFilter\.value = "all";\n  renderT47CatalogFilters\(\);\n  updateExerciseCatalogFilterBadge\(\)/,
      "reset must rebuild subcategory choices after clearing category");
    assert.match(prod,/t47CatalogMatchesOptionFilters\(item,subcategoryKey,materialKey,exerciseCatalogVocabulary\)/);
    assert.match(prod,/appbasis\.exercise-catalog\.exchange\/v3/);
    assert.match(prod,/T42_STAGE_IMPORT_PREVIEW_DIAGNOSTICS_V1/);
    assert.match(prod,/isExerciseCatalogImportApplyEnvelope\(payload\?\.apply\)/);
    assert.match(prod,/renderExerciseCatalogSubcategoryOptions/);
    assert.match(prod,/renderExerciseCatalogEquipmentChoices/);
    const global=await readFile(join(owned.productionRoot,
      "apps/ulc-linz/worker/ui.ts"),"utf8");
    assert.match(global,/T46_ALPHABETISCHE_DROPDOWNS_V1/,
      "alphabetical menu implementation must remain present");
  }finally{
    if(owned)await cleanupT47CatalogFilters(owned);
    assert.deepEqual(worktrees(),earlier,"no protected worktree leak");
  }
});
