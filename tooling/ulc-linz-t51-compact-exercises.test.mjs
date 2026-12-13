import {test} from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {assembleT52IndividualSets,cleanupT52IndividualSets} from "./ulc-linz-t52-individual-sets.mjs";
import {
  patchT51TrainingPlansUi,patchT51TrainingBlocksUi,
} from "./ulc-linz-t51-compact-exercises.mjs";
// Use the immutable, reviewed T51/T52 fixture, never patch today's consolidated UI.
let signedFixturePromise;
async function signedFixture() {
  signedFixturePromise??=(async()=>{
    let source;
    try {
      source=await assembleT52IndividualSets({keepBuild:true});
      assert.equal(source.providerWrites,0);
      assert.equal(source.databaseMigrations,0);
      const plan=await readFile(join(source.stageRoot,"apps/ulc-linz/worker/training-plans-ui.ts"),"utf8");
      const blocks=await readFile(join(source.stageRoot,"apps/ulc-linz/worker/training-blocks-ui.ts"),"utf8");
      assert.match(plan,/T51_COMPACT_EXERCISE_FIELDS_V1/);
      assert.match(plan,/T52_INDIVIDUAL_TRAINING_SETS_V1/);
      assert.match(blocks,/T51_COMPACT_BLOCK_EXERCISES_V1/);
      return {plan,blocks};
    }finally{
      if(source)await cleanupT52IndividualSets(source);
    }
  })();
  return signedFixturePromise;
}
async function signedOrCanonicalT51Plan() {
  const {plan}=await signedFixture();
  assert.throws(()=>patchT51TrainingPlansUi(plan),/T51 SOURCE STOP/);
  return plan;
}

test("T51 names the sole numeric planning field by its catalog label and unit, even without a default",async()=>{
  const text=await signedOrCanonicalT51Plan();
  assert.match(text,/T51_COMPACT_EXERCISE_FIELDS_V1/);
  assert.match(text,/function trainingPlanNumericCatalogParameter\(item\)/);
  assert.match(text,/if \(item.amount\) return null/);
  assert.match(text,/numericParameter.label \+/);
  assert.match(text,/numericParameter.unit/);
  assert.match(text,/const primary = withDefault\[0\] \|\|/);
  assert.match(text,/numeric.length === 1 \? numeric\[0\] : null/);
  assert.match(text,/item.unit = value.trim\(\) \? numericParameter.unit : ""/);
  assert.match(text,/if \(unit\) grid.append\(unit\)/);
  assert.doesNotMatch(text,/grid.append\(name, sets, repetitions, amount, unit, comment\)/);
  assert.throws(()=>patchT51TrainingPlansUi(text),/T51 SOURCE STOP/);
});
test("T51 never guesses among multiple numeric parameters or overwrites legacy units",async()=>{
  const text=await signedOrCanonicalT51Plan();
  const begin=text.indexOf("function trainingPlanNumericCatalogParameter(item) {");
  const end=text.indexOf("function trainingPlanExerciseFields(",begin);
  const resolver=text.slice(begin,end);
  assert.match(resolver,/if \(item.unit\)/);
  assert.match(resolver,/matches.length === 1 \? matches\[0\] : null/);
  assert.match(resolver,/if \(item.amount\) return null/);
  assert.match(resolver,/return numeric.length === 1 \? numeric\[0\] : null/);
  assert.match(resolver,/return null;/);
  assert.match(text,/const unit = numericParameter \? null : trainingPlanTextField/);
  assert.match(text,/amount: primary \? defaults.get\(primary.key\) \|\| "" : ""/);
  assert.match(text,/unit: primary && defaults.get\(primary.key\) \? primary.unit : ""/);
  assert.doesNotMatch(text,/unit: primary\?\.unit \|\| ""/);
  assert.match(text,/function trainingPlanExercisePayload\(/);
  assert.match(text,/amount: Array\.isArray\(item\.setDetails\) \? null : trainingPlanOptionalText\(item\.amount\)/);
  assert.match(text,/unit: Array\.isArray\(item\.setDetails\) \? null : trainingPlanOptionalText\(item\.unit\)/);
  assert.match(text,/function trainingPlanDraftFromSnapshot\(/);
  assert.match(text,/function trainingPlanCloneItem\(/);
});
test("T51 mobile exercise UI is compact without discarding editor or video and info actions",async()=>{
  const plans=await signedOrCanonicalT51Plan();
  const blocks=(await signedFixture()).blocks;
  assert.match(plans,/\.training-plan-child-list \{ gap: 5px; padding-left: 0; border-left: 0; \}/);
  assert.match(plans,/\.training-plan-exercise-grid textarea \{ min-height: 40px; \}/);
  assert.match(plans,/if \(commentArea\) commentArea.rows = 1/);
  assert.match(plans,/trainingPlanActionButtons\(/);
  assert.match(plans,/trainingPlanTextField\("Name"/);
  assert.match(blocks,/T51_COMPACT_BLOCK_EXERCISES_V1/);
  assert.match(blocks,/training-block-exercise__meta::before/);
  assert.match(blocks,/training-block-parameter input \{ min-height: 40px; \}/);
  assert.match(blocks,/trainingBlockActionButton\("ⓘ"/);
  assert.match(blocks,/trainingBlockExerciseCompactSummary\(/);
  assert.match(blocks,/trainingBlockInfoPrivateMedia/);
  assert.throws(()=>patchT51TrainingBlocksUi(blocks),/T51 SOURCE STOP/);
});

test("T51 dynamic numeric parameter binding preserves filled unitted and unitless legacy amounts",async()=>{
  const text=await signedOrCanonicalT51Plan();
  const start=text.indexOf("function trainingPlanNumericCatalogParameter(item) {");
  const end=text.indexOf("function trainingPlanExerciseFields(",start);
  assert.ok(start>0&&end>start);
  const resolver=new Function("exerciseCatalogItems",
    text.slice(start,end)+"\nreturn trainingPlanNumericCatalogParameter;")([
    {id:"strength",parameters:[
      {key:"sets",inputType:"number",unit:"",label:"Sätze",defaultValue:"3"},
      {key:"weight",inputType:"number",unit:"kg",label:"Gewicht",defaultValue:null},
    ]},
    {id:"two",parameters:[
      {key:"weight",inputType:"number",unit:"kg",label:"Gewicht",defaultValue:null},
      {key:"power",inputType:"number",unit:"W",label:"Leistung",defaultValue:null},
    ]},
  ]);
  assert.equal(resolver({sourceExerciseId:"strength",amount:"",unit:""})?.label,
    "Gewicht", "blank weight should show the correct optional field");
  assert.equal(resolver({sourceExerciseId:"strength",amount:"70",unit:"kg"})?.key,
    "weight","already unit-bound weight remains correctly labeled");
  assert.equal(resolver({sourceExerciseId:"strength",amount:"10 m",unit:""}),null,
    "unitless legacy distance must not become weight in kilograms");
  assert.equal(resolver({sourceExerciseId:"strength",amount:"10",unit:""}),null,
    "all filled unitless legacy values preserve the generic editor");
  assert.equal(resolver({sourceExerciseId:"strength",amount:"",unit:"kg"}),null,
    "orphan legacy units remain visible, never silently hidden");
  assert.equal(resolver({sourceExerciseId:"strength",amount:"10",unit:"m"}),null,
    "unknown legacy units may not be rewritten");
  assert.equal(resolver({sourceExerciseId:"two",amount:"",unit:""}),null,
    "two empty numeric parameters cannot be saved in one legacy amount slot");
  assert.equal(resolver({sourceExerciseId:"two",amount:"75",unit:"kg"})?.key,
    "weight", "unambiguous existing catalog unit still maps correctly");
  assert.equal(resolver({sourceExerciseId:null,amount:"",unit:""}),null);
  assert.equal(resolver({sourceExerciseId:"missing",amount:"",unit:""}),null);
});
