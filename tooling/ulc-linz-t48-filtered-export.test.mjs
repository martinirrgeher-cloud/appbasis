import test from "node:test";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {runInNewContext} from "node:vm";
import {spawnSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {
  t48ValidateVisibleExportSelection,T48_SERVER_VALIDATOR,
  patchT48CatalogUi,patchT48CatalogRouter,patchT48SingleSheetWorkbook,
  assembleT48FilteredCatalogExport,cleanupT48FilteredCatalogExport,
} from "./ulc-linz-t48-filtered-export.mjs";
import {overlaySignedT30Tests} from "./ulc-linz-t30-test-fixture.mjs";

const requireApp=createRequire(new URL("../apps/ulc-linz/package.json",import.meta.url));
const ts=requireApp("typescript");
const compile=source=>ts.transpileModule(source,{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
  reportDiagnostics:true,
});
const allowed=["a","b","z"];
test("Read-only POST subset validates a single, bounded, unique, authorized ID list",()=>{
  assert.deepEqual(t48ValidateVisibleExportSelection({itemIds:["z","a"]},allowed),["z","a"]);
  for(const payload of [
    null,{},[],{itemIds:[]},{itemIds:["a","a"]},{itemIds:["foreign"]},
    {itemIds:[7]},{itemIds:[""]},{itemIds:["a"],includeAll:true},
    {itemIds:Array.from({length:4001},()=> "a")},
  ])assert.throws(()=>t48ValidateVisibleExportSelection(payload,allowed),/T48/);
  const bytes="x".repeat(129);
  assert.throws(()=>t48ValidateVisibleExportSelection({itemIds:[bytes]},[bytes]),/T48/);
});
test("The exact generated TypeScript backend validator matches the JS-tested contract",()=>{
  const text=compile(T48_SERVER_VALIDATOR+"\nexports.validate=t48ValidateVisibleExportSelection;").outputText;
  const exports={};
  runInNewContext(text,{exports,Set,Object,Array,Error});
  assert.deepEqual([...exports.validate({itemIds:["z","a"]},allowed)],["z","a"]);
  assert.throws(()=>exports.validate({itemIds:["z","z"]},allowed),/T48 INVALID EXPORT IDS/);
  assert.throws(()=>exports.validate({itemIds:["foreign"]},allowed),/T48 ID NOT IN AUTHORIZED/);
});
test("Always reject attempts to patch wrong, unrelated or already changed sources",()=>{
  assert.throws(()=>patchT48CatalogUi("unrelated"),/T48 SOURCE STOP/);
  assert.throws(()=>patchT48CatalogRouter("unrelated"),/T48 SOURCE STOP/);
  assert.throws(()=>patchT48SingleSheetWorkbook("unrelated"),/T48 SOURCE STOP/);
});
function worktrees(){
  const p=spawnSync("git",["worktree","list","--porcelain"],{encoding:"utf8"});
  assert.ifError(p.error);
  assert.equal(p.status,0);
  return p.stdout.split("\n").filter(x=>x.startsWith("worktree ")).sort();
}
test("Signed T48 source changes only bounded authenticated export while retaining T45/T46/T47",async()=>{
  const before=worktrees();
  let owned;
  try{
    owned=await assembleT48FilteredCatalogExport({keepBuild:true});
    assert.equal(owned.featureId,"ulc-t48-filtered-catalog-export");
    assert.equal(owned.baseFeatureId,"ulc-t47-dependent-subcategory-and-material-filters");
    assert.equal(owned.databaseMigrations,0);
    assert.equal(owned.providerWrites,0);
    assert.equal(owned.deployApproved,false);
    assert.equal(owned.requires70TableSchema,true);
    assert.equal(owned.separateProductionGoRequired,true);
    const paths=[
      "apps/ulc-linz/worker/exercise-catalog-ui.ts",
      "apps/ulc-linz/worker/exercise-catalog-single-sheet.ts",
      "apps/ulc-linz/worker/index.ts",
    ];
    for(const path of paths){
      const stage=await readFile(join(owned.stageRoot,path),"utf8");
      const prod=await readFile(join(owned.productionRoot,path),"utf8");
      assert.equal(stage,prod,"one exact signed export implementation in both environments: "+path);
      assert.match(prod,/T48_FILTERED_XLSX_EXPORT_V1/);
      const diagnostics=compile(prod).diagnostics||[];
      assert.deepEqual(diagnostics.filter(x=>x.category===ts.DiagnosticCategory.Error)
        .map(x=>ts.flattenDiagnosticMessageText(x.messageText,"\n")),[],
        "transpilation must have no syntax errors: "+path);
    }
    const ui=await readFile(join(owned.productionRoot,paths[0]),"utf8");
    assert.match(ui,/T47_CATALOG_DEPENDENT_FILTERS_V1/);
    assert.match(ui,/T42_STAGE_IMPORT_PREVIEW_DIAGNOSTICS_V1/);
    assert.match(ui,/exerciseCatalogFilteredItems\(\)/);
    assert.match(ui,/visible\.map\(item => item\.id\)/);
    assert.match(ui,/method: filtered \? "POST" : "GET"/);
    assert.match(ui,/String\(visible\.length\) \+ " gefilterte Übungen/);
    assert.match(ui,/Keine Übungen entsprechen der aktuellen Suche/);
    assert.match(ui,/appbasis\.exercise-catalog\.exchange\/v3/);
    const router=await readFile(join(owned.productionRoot,paths[2]),"utf8");
    assert.match(router,/authorizeExerciseCatalogRequest\([\s\S]*?"view"/);
    assert.match(router,/t48ValidateVisibleExportSelection\([\s\S]*?catalog\.items\.map\(item=>item\.id\)/);
    assert.match(router,/readRequestBytesLimited\(request, 300000\)/);
    assert.match(router,/if \(request\.method !== "GET" && \(mode === "template" \|\| request\.method !== "POST"\)\)/);
    assert.match(router,/createUlcExerciseCatalogSingleSheetWorkbook\(catalog, mode, selectedIds\)/);
    const writer=await readFile(join(owned.productionRoot,paths[1]),"utf8");
    assert.match(writer,/selectedItemIds\?:readonly string\[\]/);
    assert.match(writer,/\.filter\(item=>!visible\|\|visible\.has\(item\.id\)\)/);
    assert.match(writer,/const similar=catalog\.items\.find\(x=>x\.id===id\)/);
    assert.match(writer,/uniq\(catalog\.items\.map\(x=>x\.name\)\)/);
    const sortUi=await readFile(join(owned.productionRoot,
      "apps/ulc-linz/worker/ui.ts"),"utf8");
    assert.match(sortUi,/T46_ALPHABETISCHE_DROPDOWNS_V1/);
    // Compile the actual reconstructed 70-table Worker, not only the
    // unpatched repository. This catches TypeScript API/signature drift before
    // any Cloudflare release or database connection.
    const runOffline=(args)=>{
      const p=spawnSync("pnpm",args,{
        cwd:owned.productionRoot,encoding:"utf8",timeout:180000,
        env:{...process.env,CLOUDFLARE_API_TOKEN:"",
          CLOUDFLARE_API_WRITE_TOKEN:"",DATABASE_URL:""},
      });
      assert.ifError(p.error);
      assert.equal(p.status,0,
        "offline signed Worker check failed: pnpm "+args.join(" ")+"\n"+
        (p.stdout||"").slice(-5000)+"\n"+(p.stderr||"").slice(-2500));
    };
    // This historical signed T29 snapshot needs the exact T30 test-only
    // interface mock used by the already successful T45 release build.
    await overlaySignedT30Tests(owned.productionRoot);
    runOffline(["install","--frozen-lockfile"]);
    runOffline(["--filter","@appbasis/app-ulc-linz","typecheck"]);
    runOffline(["--filter","@appbasis/app-ulc-linz","exec","vitest","run",
      "test/exercise-catalog-single-sheet.test.ts",
      "test/exercise-catalog-import.test.ts",
      "test/exercise-catalog-ui.test.ts"]);
    // Inspect the final executable XLSX writer with a stub ZIP implementation
    // to assert data rows, not just text-patch markers.
    const realZip=[];
    const fakeModule={exports:{}};
    const cjs=compile(writer).outputText;
    const fakeReq=name=>{
      if(name==="@appbasis/xlsx")return {
        createStoredXlsxZip(files){realZip.push(files);return new Uint8Array();},
        xlsxColumnName(n){let out="";for(n++;n>0;n=Math.floor((n-1)/26))out=String.fromCharCode(65+(n-1)%26)+out;return out;},
        xlsxUtf8(s){return s;},
        xlsxXmlEscape(s){return String(s).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll('"',"&quot;");},
      };
      if(name.endsWith("exercise-catalog-domain"))return {ULC_EXERCISE_DIFFICULTIES:[
        {key:"easy",label:"Leicht"},
      ]};
      if(name.endsWith("exercise-catalog-options"))return {ULC_EXERCISE_DEFAULT_OPTIONS:[]};
      if(name.endsWith("exercise-catalog-exchange"))return {};
      throw Error("Unexpected import "+name);
    };
    runInNewContext(cjs,{module:fakeModule,exports:fakeModule.exports,require:fakeReq,
      Buffer,TextEncoder,Uint8Array,Math,Set,Map,Array,Object,String,Number,Error});
    const makeItem=(id,name,similarExerciseIds=[])=>({
      id,name,categoryKey:"run",subcategory:null,difficultyKey:null,
      goal:null,description:null,coachingCues:null,commonMistakes:null,
      isActive:true,equipment:[],groupIds:[],videoUrls:[],
      similarExerciseIds,parameters:[],
    });
    const data={items:[
      makeItem("a","Alpha",["b"]),
      makeItem("b","Beta",["a"]),
      makeItem("z","Zebra",[]),
    ],trainingGroups:[],vocabulary:[
      {kind:"category",key:"run",label:"Laufen",isActive:true},
    ]};
    fakeModule.exports.createUlcExerciseCatalogSingleSheetWorkbook(data,"export",["a"]);
    const selectedSheet=String(realZip.at(-1).find(x=>x.name==="xl/worksheets/sheet1.xml").content);
    assert.match(selectedSheet,/<c r="A2"[^>]*>[\s\S]*?Alpha<\/t>/);
    assert.doesNotMatch(selectedSheet,/<c r="A3"[^>]*>/);
    assert.match(selectedSheet,/>Beta<\/t>/,
      "similar exercise name stays valid even when referenced exercise isn't exported");
    fakeModule.exports.createUlcExerciseCatalogSingleSheetWorkbook(data,"export");
    const fullSheet=String(realZip.at(-1).find(x=>x.name==="xl/worksheets/sheet1.xml").content);
    assert.match(fullSheet,/<c r="A3"[^>]*>[\s\S]*?Beta<\/t>/);
    assert.match(fullSheet,/<c r="A4"[^>]*>[\s\S]*?Zebra<\/t>/);
    assert.throws(()=>
      fakeModule.exports.createUlcExerciseCatalogSingleSheetWorkbook(data,"export",["unknown"]),
      /T48 INVALID EXPORT SELECTION/);
  }finally{
    if(owned)await cleanupT48FilteredCatalogExport(owned);
    assert.deepEqual(worktrees(),before,"no leaked signed historical worktrees");
  }
});
