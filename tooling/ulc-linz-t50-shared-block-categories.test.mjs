import {test} from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {
  patchT50TrainingBlocksUi,patchT50ExerciseCatalogUi,
} from "./ulc-linz-t50-shared-block-categories.mjs";

const BLOCK_FILE=new URL("../apps/ulc-linz/worker/training-blocks-ui.ts",import.meta.url);

test("T50 shared exercise categories preserve historical block records and independent group filters",async()=>{
  const base=await readFile(BLOCK_FILE,"utf8");
  const actual=patchT50TrainingBlocksUi(base);
  assert.match(actual,/T50_SHARED_BLOCK_CATEGORIES_V1/);
  assert.equal((actual.match(/for \(const category of exerciseCatalogCategories\(\)\)/g)||[]).length,2);
  assert.equal((actual.match(/exerciseCatalogCategories\(\)\.some\(/g)||[]).length,2);
  assert.doesNotMatch(actual,/for \(const category of EXERCISE_CATEGORIES\)/);
  assert.match(actual,/const existing = \[\.\.\.new Set\(\[/);
  assert.match(actual,/trainingBlocks\.map\(\(block\) => block\.revision\.category/);
  assert.match(actual,/block\.revision\.category !== category/);
  assert.match(actual,/const create = document\.createElement\("option"\)/);
  assert.match(actual,/Gemeinsame Kategorie anlegen/);
  assert.match(actual,/if \(trainingBlockDraft && !trainingBlockSaveBusy/);
  assert.match(actual,/trainingBlockElements\.category\?\.value !== "__new__"/);
});

test("T50 custom block categories create catalog options BEFORE a block write and preserve failure semantics",async()=>{
  const text=patchT50TrainingBlocksUi(await readFile(BLOCK_FILE,"utf8"));
  const start=text.indexOf("async function saveTrainingBlock() {");
  const save=text.slice(start,text.indexOf("function syncTrainingBlockItemIds(",start));
  assert.ok(start>0);
  assert.match(save,/if \(!exerciseCatalogCanEdit\)/);
  assert.match(save,/\/api\/modules\/exercise-catalog\/options/);
  assert.match(save,/action: "create", kind: "category", label/);
  assert.match(save,/created\.options\.every\(isExerciseCatalogOption\)/);
  assert.match(save,/resolvedPayload = \{\.\.\.payload,category:category\.key\}/);
  assert.match(save,/applyExerciseCatalogVocabulary\(created\.options\)/);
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
  const base=await readFile(BLOCK_FILE,"utf8");
  const actual=patchT50TrainingBlocksUi(base);
  assert.match(actual,/grid-template-columns: repeat\(5, minmax\(0, 1fr\)\)/);
  assert.match(actual,/\.training-block-info-tabs button \{\n  min-width: 0;\n  white-space: nowrap;/);
  for(const tab of ["basis","hinweise","zuordnung","parameter","videos"])
    assert.match(actual,new RegExp('data-training-block-info-tab=\\\\"'+tab+'\\\\"'));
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
