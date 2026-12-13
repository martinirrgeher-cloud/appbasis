import {test} from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {execFileSync} from "node:child_process";
import {
  patchT50TrainingBlocksUi,patchT50ExerciseCatalogUi,patchT50TrainingBlocksRouter,
  t50ResolveCreatedCategoryKey,
} from "./ulc-linz-t50-shared-block-categories.mjs";

// T50 is a historical one-time overlay. Assert its exact old source contract
// against the immutable Git predecessor, never against the evolving live UI.
// Both CI and the protected Source Policy check out complete Git history.
const HISTORICAL_BLOCKS_COMMIT="56d534ef5d4d060bfdca6bdf7a35c098355a21b1";
const HISTORICAL_BLOCKS_PATH="apps/ulc-linz/worker/training-blocks-ui.ts";
function signedT50Input() {
  const source=execFileSync("git",
    ["show",HISTORICAL_BLOCKS_COMMIT+":"+HISTORICAL_BLOCKS_PATH],
    {encoding:"utf8",maxBuffer:2*1024*1024});
  assert.equal((source.match(/for \\(const category of EXERCISE_CATEGORIES\\)/g)||[]).length,2,
    "Immutable T50 compatibility fixture must retain exactly two old category lists");
  return source;
}

test("T50 shared exercise categories preserve historical block records and independent group filters",async()=>{
  const base=signedT50Input();
  const actual=patchT50TrainingBlocksUi(base);
  assert.match(actual,/T50_SHARED_BLOCK_CATEGORIES_V1/);
  assert.equal((actual.match(/for \(const category of exerciseCatalogCategories\(\)\)/g)||[]).length,2);
  assert.equal((actual.match(/exerciseCatalogCategories\(\)\.some\(/g)||[]).length,2);
  assert.doesNotMatch(actual,/for \(const category of EXERCISE_CATEGORIES\)/);
  assert.match(actual,/const existing = \[\.\.\.new Set\(\[/);
  assert.match(actual,/\.map\(\(block\) => block\.revision\.category\?\.trim\(\)/);
  assert.match(actual,/block\.revision\.category !== category/);
  assert.match(actual,/const create = document\.createElement\("option"\)/);
  assert.match(actual,/Gemeinsame Kategorie anlegen/);
  assert.match(actual,/if \(trainingBlockDraft && !trainingBlockSaveBusy/);
  assert.match(actual,/trainingBlockElements\.category\?\.value !== "__new__"/);
});

test("T50 custom block categories create catalog options BEFORE a block write and preserve failure semantics",async()=>{
  const text=patchT50TrainingBlocksUi(signedT50Input());
  const start=text.indexOf("async function saveTrainingBlock() {");
  const save=text.slice(start,text.indexOf("function syncTrainingBlockItemIds(",start));
  assert.ok(start>0);
  assert.doesNotMatch(save,/if \(!exerciseCatalogCanEdit\)/);
  assert.match(save,/\/api\/modules\/training-blocks\/categories/);
  assert.match(save,/action: "create", kind: "category", label/);
  assert.match(save,/created\.options\.every\(isExerciseCatalogOption\)/);
  assert.match(save,/t50ResolveCreatedCategoryKey\(created\)/);
  assert.match(save,/resolvedPayload = \{\.\.\.payload,category:categoryKey\}/);
  assert.doesNotMatch(save,/created\.options\.find\(option =>[\s\S]*?option\.label/);
  assert.match(save,/applyExerciseCatalogVocabulary\(created\.options\)/);
  assert.ok(save.indexOf("refreshTrainingBlockEditorLock();") <
    save.indexOf("const created = await requestJson("),
    "Editor must lock before the first awaited category write");
  assert.ok(save.indexOf("applyExerciseCatalogVocabulary(created.options)")<
    save.indexOf("blockWriteStarted = true;"));
  assert.match(save,/body: JSON\.stringify\(resolvedPayload\)/);
  assert.match(save,/expectedRevision: trainingBlockSelected\.currentRevision/);
  assert.match(save,/creating && blockWriteStarted/);
  assert.match(save,/Kategorie nicht gespeichert/);
  assert.match(save,/trainingBlockChangeVersion !== saveVersion/);
  assert.match(save,/TRAINING_BLOCK_CONFLICT/);
  assert.match(save,/trainingBlockCreateUncertain = true/);
});

test("T50 info overlay keeps all five sections in one row and safe media links",async()=>{
  const base=signedT50Input();
  const actual=patchT50TrainingBlocksUi(base);
  assert.match(actual,/grid-template-columns: repeat\(5, minmax\(0, 1fr\)\)/);
  assert.match(actual,/\.training-block-info-tabs button \{\n  min-width: 0;\n  white-space: nowrap;/);
  for(const tab of ["basis","hinweise","zuordnung","parameter","videos"])
    assert.ok(actual.includes('data-training-block-info-tab="'+tab+'"'));
  assert.match(actual,/link\.rel = "noopener noreferrer"/);
  assert.match(actual,/video\.preload = "metadata"/);
  assert.match(actual,/trainingBlockInfoPrivateMedia/);
});

test("T50 vocabulary refresh applies after catalog bootstrap and live option changes",()=>{
  const base=[
    "T48_FILTERED_XLSX_EXPORT_V1",
    "T47_CATALOG_DEPENDENT_FILTERS_V1",
    "function applyExerciseCatalogVocabulary(options) {",
    "  exerciseCatalogVocabulary=options.slice();",
    "  if(exerciseCatalogReady){",
    "    initializeExerciseCatalogFilters();",
    "    renderExerciseCatalogList();",
  ].join("\n");
  const result=patchT50ExerciseCatalogUi(base);
  assert.equal((result.match(/refreshTrainingBlockSharedCategories\(\)/g)||[]).length,2);
  assert.match(result,/applyExerciseCatalogVocabulary\(options\) \{/);
  assert.match(result,/T50_SHARED_BLOCK_CATEGORIES_V1/);
  assert.throws(()=>patchT50ExerciseCatalogUi(result),/T50 SOURCE STOP/);
});

test("T50 shared category GET/POST uses the block module authorization, not catalog edit",async()=>{
  const base=await readFile(new URL("../apps/ulc-linz/worker/index.ts",import.meta.url),"utf8");
  // The actual signed T29 options code is applied in the immutable T48 builder.
  const source=base.replace("async function trainingBlocksModuleResponse(",
    'async function exerciseCatalogOptionsHttpResponse() {} \n'+
    'async function trainingBlocksModuleResponse(').replace(
    'async function trainingBlocksModuleResponse(',
    '/* runtime.exerciseCatalogOptions */\nasync function authorizeTrainingBlocksRequest() {}\n'+
    'async function trainingBlocksModuleResponse(');
  const compiled=patchT50TrainingBlocksRouter(source);
  const start=compiled.indexOf("async function trainingBlockSharedCategoriesResponse(");
  const end=compiled.indexOf("async function trainingBlocksModuleResponse(",start);
  const handler=compiled.slice(start,end);
  assert.ok(start>0);
  assert.match(handler,/authorizeTrainingBlocksRequest\(/);
  assert.match(handler,/request.method==="GET"\?"view":"edit"/);
  assert.match(handler,/body.action!=="create"\|\|body.kind!=="category"/);
  assert.match(handler,/exerciseCatalogOptions.save\(access.organizationId,body\)/);
  assert.match(handler,/UlcExerciseOptionConflictError/);
  assert.doesNotMatch(handler,/authorizeExerciseCatalogRequest/);
  assert.doesNotMatch(handler,/authorizeAthletesRequest/);
  assert.ok(compiled.indexOf('url.pathname === "/api/modules/training-blocks/categories"')<
    compiled.indexOf('url.pathname === "/api/modules/training-blocks"'));
  assert.throws(()=>patchT50TrainingBlocksRouter(compiled),/T50 SOURCE STOP/);
});

test("T50 blocks always load the current shared vocabulary even without catalog view",async()=>{
  const s=patchT50TrainingBlocksUi(signedT50Input());
  assert.equal((s.match(/requestJson\("\/api\/modules\/training-blocks\/categories"\)/g)||[]).length,2);
  assert.equal((s.match(/applyExerciseCatalogVocabulary\(categoriesPayload.options\)/g)||[]).length,2);
  assert.match(s,/INVALID_SHARED_TRAINING_BLOCK_CATEGORIES/);
  assert.match(s,/trainingBlockSessionGeneration/);
});

test("T50 reconciles category rename/reused labels by immutable server key",()=>{
  const existing={kind:"category",key:"x_original",label:"Neu benannt",isActive:true};
  const renamedResult={
    option:{kind:"category",key:"x_original",label:"Ursprünglicher Name",isActive:true},
    options:[
      {kind:"category",key:"x_duplicate",label:"Ursprünglicher Name",isActive:true},
      existing,
    ],
  };
  assert.equal(t50ResolveCreatedCategoryKey(renamedResult),"x_original",
    "rename must not select a different item with the old label");
  const noRename={option:existing,options:[existing]};
  assert.equal(t50ResolveCreatedCategoryKey(noRename),"x_original");
  for (const invalid of [
    {...renamedResult,option:undefined},
    {...renamedResult,option:{...renamedResult.option,key:"x_missing"}},
    {...renamedResult,option:{...renamedResult.option,kind:"material"}},
    {...renamedResult,options:[{...existing,isActive:false}]},
    {...renamedResult,options:[{...existing,kind:"subcategory"}]},
    {...renamedResult,options:null},
  ]) assert.throws(()=>t50ResolveCreatedCategoryKey(invalid),
    /SHARED_BLOCK_CATEGORY_NOT_RETURNED/);
});
