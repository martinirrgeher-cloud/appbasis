import test from "node:test";
import assert from "node:assert/strict";
import {runInNewContext} from "node:vm";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {spawnSync} from "node:child_process";
import {
  t46OrderUlcLabelOptions,T46_BROWSER_SCRIPT,
  assembleT46AlphabeticDropdowns,cleanupT46AlphabeticDropdowns,
} from "./ulc-linz-t46-alphabetic-dropdowns.mjs";

const option=(value,textContent,selected=false)=>({
  tagName:"OPTION",nodeType:1,value,textContent,selected,
});
function names(items){return items.map(item=>item.textContent);}
function worktrees(){
  const proc=spawnSync("git",["worktree","list","--porcelain"],{encoding:"utf8"});
  assert.ifError(proc.error);
  assert.equal(proc.status,0);
  return proc.stdout.split("\n").filter(x=>x.startsWith("worktree ")).sort();
}
test("Alphabetical de-AT choices preserve placeholder and create-new action",()=>{
  const values=[
    option("all","Alle Kategorien"),
    option("z","Zebra"),
    option("a10","Übung 10"),
    option("a2","Übung 2"),
    option("b","Banane"),
    option("apfel","Äpfel"),
    option("new","Abschluss"),
    option("__new__","＋ Neue Kategorie anlegen"),
  ];
  const before=values.map(x=>x.value);
  const sorted=t46OrderUlcLabelOptions(values);
  assert.deepEqual(names(sorted),[
    "Alle Kategorien","Abschluss","Äpfel","Banane","Übung 2","Übung 10","Zebra",
    "＋ Neue Kategorie anlegen",
  ]);
  assert.deepEqual(values.map(x=>x.value),before,"do not mutate saved or source order");
  assert.deepEqual(sorted.map(x=>x.value).sort(),values.map(x=>x.value).sort());
});
test("Empty label and alphabetical ties keep deterministic IDs",()=>{
  const values=[option("z","Test"),option("a","Test"),option("b","Äpfel")];
  assert.deepEqual(t46OrderUlcLabelOptions(values).map(x=>x.value),["b","a","z"]);
});
function fakeSelect(id,options,multiple=false){
  return {
    id,name:"",tagName:"SELECT",nodeType:1,dataset:{},multiple,children:[...options],
    get options(){return this.children;},
    get selectedOptions(){return this.options.filter(x=>x.selected);},
    contains(child){return this.children.includes(child);},
    append(child){
      const old=this.children.indexOf(child);
      if(old>=0)this.children.splice(old,1);
      this.children.push(child);
    },
    closest(sel){return sel==="select"?this:null;},
    querySelectorAll(){return [];},
  };
}
test("Actual injected browser code sorts existing and newly added items without changing selection",()=>{
  const selected=option("z","Zebra",true);
  const select=fakeSelect("exercise-catalog-category",[
    option("","Kategorie auswählen"),selected,option("a","Äpfel"),
    option("b","Banane"),
  ]);
  const chronological=fakeSelect("training-plan-week-picker",[
    option("2026-12-09","Mittwoch",true),option("2026-12-08","Dienstag"),
  ]);
  let mutation=null;
  class MockMutationObserver {
    constructor(callback){mutation=callback;}
    observe(){}
  }
  runInNewContext(T46_BROWSER_SCRIPT,{
    document:{body:{},querySelectorAll(){return [select,chronological];}},
    MutationObserver:MockMutationObserver,
    Intl,Set,Array,String,
  });
  assert.equal(typeof mutation,"function","one observer registered");
  assert.deepEqual(names(select.children),[
    "Kategorie auswählen","Äpfel","Banane","Zebra",
  ]);
  assert.equal(select.selectedOptions[0],selected,"selected value remains selected");
  assert.deepEqual(names(chronological.children),["Mittwoch","Dienstag"],
    "date/week selections are intentionally chronological");
  const newlyCreated=option("aa","Adler");
  select.append(newlyCreated);
  mutation([{target:select,addedNodes:[newlyCreated]}]);
  assert.deepEqual(names(select.children),[
    "Kategorie auswählen","Adler","Äpfel","Banane","Zebra",
  ]);
  assert.equal(select.selectedOptions[0],selected);
  const before=select.children.slice();
  mutation([{target:select,addedNodes:[]}]);
  assert.deepEqual(select.children,before,"already sorted select never mutates again");
});
test("Native multi-select keeps all selected options",()=>{
  const a=option("a","A",true),b=option("b","B"),z=option("z","Z",true);
  const select=fakeSelect("ulc-materials",[z,b,a],true);
  let dispatch;
  class M{constructor(f){dispatch=f;} observe(){}}
  runInNewContext(T46_BROWSER_SCRIPT,{
    document:{body:{},querySelectorAll(){return [select];}},
    MutationObserver:M,Intl,Set,Array,String,
  });
  assert.deepEqual(names(select.options),["A","B","Z"]);
  assert.deepEqual(select.selectedOptions.map(x=>x.value),["a","z"]);
  assert.equal(typeof dispatch,"function");
});
test("T46 source-only rebuild modifies only the script in the already signed T45 Stage/Prod",async()=>{
  const existing=worktrees();
  let owned;
  try {
    owned=await assembleT46AlphabeticDropdowns({keepBuild:true});
    assert.equal(owned.featureId,"ulc-t46-alphabetical-named-dropdowns");
    assert.equal(owned.baseFeatureId,"ulc-t45-catalog-import-repair");
    assert.equal(owned.databaseMigrations,0);
    assert.equal(owned.providerWrites,0);
    assert.equal(owned.deployApproved,false);
    assert.equal(owned.requires70TableSchema,true);
    assert.equal(owned.separateProductionGoRequired,true);
    const path="apps/ulc-linz/worker/ui.ts";
    const prod=await readFile(join(owned.productionRoot,path),"utf8");
    const stage=await readFile(join(owned.stageRoot,path),"utf8");
    assert.equal(stage,prod,"the exact same sorting implementation in both environments");
    assert.match(prod,/T46_ALPHABETISCHE_DROPDOWNS_V1/);
    assert.match(prod,/MutationObserver/);
    const catalog=await readFile(join(owned.productionRoot,
      "apps/ulc-linz/worker/exercise-catalog-ui.ts"),"utf8");
    assert.match(catalog,/T42_STAGE_IMPORT_PREVIEW_DIAGNOSTICS_V1/);
    assert.match(catalog,/appbasis\.exercise-catalog\.exchange\/v3/);
  }finally {
    if(owned)await cleanupT46AlphabeticDropdowns(owned);
    assert.deepEqual(worktrees(),existing,"do not leak protected source worktrees");
  }
});
