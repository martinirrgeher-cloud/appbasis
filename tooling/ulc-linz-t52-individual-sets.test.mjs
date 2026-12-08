import {test} from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {patchT51TrainingPlansUi} from "./ulc-linz-t51-compact-exercises.mjs";
import {patchT52TrainingPlansUi,assembleT52IndividualSets,cleanupT52IndividualSets} from "./ulc-linz-t52-individual-sets.mjs";

const PLAN=new URL("../apps/ulc-linz/worker/training-plans-ui.ts",import.meta.url);
async function compiled() {
  const base=await readFile(PLAN,"utf8");
  return patchT52TrainingPlansUi(patchT51TrainingPlansUi(base));
}
test("T52 preserves T51 and adds a compact, lossless individual-set editor",async()=>{
  const text=await compiled();
  assert.match(text,/T51_COMPACT_EXERCISE_FIELDS_V1/);
  assert.match(text,/T52_INDIVIDUAL_TRAINING_SETS_V1/);
  assert.match(text,/Sätze einzeln planen/);
  assert.match(text,/Zur einfachen Eingabe/);
  assert.match(text,/Sätze haben verschiedene Werte/);
  assert.match(text,/item\.setDetails\.push\(\{\.\.\.last\}\)/);
  assert.match(text,/trainingPlanDetailedNumericParameter\(item\)/);
  assert.match(text,/if \(unitControl\) unitControl.value =/);
  assert.match(text,/wrapper\.replaceWith\(trainingPlanExerciseFields\(item, editable, refreshSummary\)\)/);
  assert.match(text,/markTrainingPlanDirty\(\)/);
  assert.match(text,/training-plan-set-row input \{ min-width: 0; width: 100%; min-height: 40px/);
  assert.match(text,/trainingPlanCanSaveBlockTemplate\(item\)/);
  assert.match(text,/!item\.exercises\.some\(\(exercise\) => Array\.isArray\(exercise\.setDetails\)/);
  assert.throws(()=>patchT52TrainingPlansUi(text),/T52 SOURCE STOP/);
});
test("T52 serializes three different weights without rewriting legacy compact plans",async()=>{
  const text=await compiled();
  const start=text.indexOf("function trainingPlanExercisePayload(");
  const end=text.indexOf("function trainingPlanApplySavedIds(",start);
  assert.ok(start>0&&end>start,"serialized payload region exists");
  const code=text.slice(start,end);
  const payload=new Function(code+"return trainingPlanExercisePayload;")();
  const legacy=payload({itemId:null,sourceExerciseId:"a",name:"Squat",
    sets:"3",repetitions:"10",amount:"120",unit:"kg",comment:"Note"},false,true);
  assert.deepEqual(legacy,{
    kind:"exercise",sourceExerciseId:"a",name:"Squat",sets:"3",
    repetitions:"10",amount:"120",unit:"kg",comment:"Note",
  });
  const individual=payload({itemId:null,sourceExerciseId:"a",name:"Squat",
    sets:"3",repetitions:"",amount:"",unit:"",comment:"Note",
    setDetails:[
      {repetitions:"10",amount:"110",unit:"kg"},
      {repetitions:"10",amount:"120",unit:"kg"},
      {repetitions:"10",amount:"130",unit:"kg"},
    ]},false,true);
  assert.deepEqual(individual,{
    kind:"exercise",sourceExerciseId:"a",name:"Squat",sets:"3",
    repetitions:null,amount:null,unit:null,comment:"Note",
    setDetails:[
      {repetitions:"10",amount:"110",unit:"kg"},
      {repetitions:"10",amount:"120",unit:"kg"},
      {repetitions:"10",amount:"130",unit:"kg"},
    ],
  });
});

test("T52 reconstructs both signed T51 targets and overlays only the reviewed backend",async()=>{
  let source;
  try {
    source=await assembleT52IndividualSets({keepBuild:true});
    assert.equal(source.featureId,"ulc-t52-individual-training-sets");
    assert.equal(source.requiresTrainingPlanSchemaVersion,3);
    assert.equal(source.deployApproved,false);
    assert.equal(source.providerWrites,0);
    assert.equal(source.databaseMigrations,0);
    assert.equal(source.proposedDatabaseMigrations,1);
    for(const root of [source.stageRoot,source.productionRoot]){
      const {join}=await import("node:path");
      const ui=await readFile(join(root,"apps/ulc-linz/worker/training-plans-ui.ts"),"utf8");
      const data=await readFile(join(root,"modules/training-plans/src/training-plan.ts"),"utf8");
      const reviewed=await readFile(new URL("../apps/ulc-linz/proposals/t52/overlays/modules/training-plans/src/training-plan.ts",import.meta.url),"utf8");
      assert.equal(data,reviewed);
      const manifest=JSON.parse(await readFile(join(root,"modules/training-plans/appbasis.module.json"),"utf8"));
      assert.match(ui,/T52_INDIVIDUAL_TRAINING_SETS_V1/);
      assert.match(data,/MAX_DETAILED_SETS = 30/);
      const documentation=await readFile(join(root,"apps/ulc-linz/worker/training-documentation-service.ts"),"utf8");
      const documentationHttp=await readFile(join(root,"apps/ulc-linz/worker/training-documentation-http.ts"),"utf8");
      assert.match(documentation,/UlcTrainingDocumentationDetailedSetsUnsupportedError/);
      assert.match(documentation,/item\.exercises\.some\(\(exercise\) => Boolean\(exercise\.setDetails/);
      assert.match(documentationHttp,/Individual planned sets cannot yet be copied into training documentation/);
      assert.equal(manifest.database.schemaVersion,2);
      assert.equal(manifest.database.migrations.length,2);
    }
  }finally {
    if(source)await cleanupT52IndividualSets(source);
  }
});
