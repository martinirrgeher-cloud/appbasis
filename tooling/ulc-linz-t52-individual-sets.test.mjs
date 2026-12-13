import {test} from "node:test";
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {join} from "node:path";
import {createHash} from "node:crypto";
import {patchT52TrainingPlansUi,assembleT52IndividualSets,cleanupT52IndividualSets} from "./ulc-linz-t52-individual-sets.mjs";

async function compiled() {
  let source;
  try {
    // Reconstruct from the immutable, reviewed T51/T52 source lineage.
    // The current consolidated UI intentionally no longer accepts this historical patch.
    source=await assembleT52IndividualSets({keepBuild:true});
    assert.equal(source.providerWrites,0);
    assert.equal(source.databaseMigrations,0);
    const ui=await readFile(join(source.stageRoot,"apps/ulc-linz/worker/training-plans-ui.ts"),"utf8");
    assert.match(ui,/T51_COMPACT_EXERCISE_FIELDS_V1/);
    assert.match(ui,/T52_INDIVIDUAL_TRAINING_SETS_V1/);
    assert.throws(()=>patchT52TrainingPlansUi(ui),/T52 SOURCE STOP/);
    return ui;
  }finally {
    if(source)await cleanupT52IndividualSets(source);
  }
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
      const reviewed=await readFile(new URL("../modules/training-plans/src/training-plan.ts",import.meta.url),"utf8");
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
      const candidatePath="apps/ulc-linz/proposals/t52/migrations/training-plans-v3/0002_appbasis_training_plan_individual_sets.sql";
      assert.equal(manifest.database.migrations.includes(candidatePath),false);
      assert.match(await readFile(join(root,candidatePath),"utf8"),/ADD COLUMN set_details jsonb/);
    }
  }finally {
    if(source)await cleanupT52IndividualSets(source);
  }
});

test("T52 proposes only additive v3 migration after exactly 48 historical migrations",async()=>{
  const read=path=>readFile(new URL("../"+path,import.meta.url),"utf8");
  const candidatePath="apps/ulc-linz/proposals/t52/migrations/training-plans-v3/0002_appbasis_training_plan_individual_sets.sql";
  const candidate=await read(candidatePath);
  // TP-04: move the immutable T52/v3 SQL blob proof out of the retired
  // one-shot T54 Production uploader into a still-running source test.
  const bytes=Buffer.from(candidate,"utf8");
  const blob=createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex");
  assert.equal(blob,"97ce7a43b3bfce84a4a4c2f238a6ca80020a3afb",
    "T52 reviewed v3 migration blob changed");
  const proposal=await read("apps/ulc-linz/proposals/t52-training-plan-individual-sets.sql");
  const normalized=sql=>sql.split("\n").filter(line=>!line.trimStart().startsWith("--")).join("\n").trim();
  assert.equal(normalized(candidate),normalized(proposal));
  const statements=normalized(candidate).split(";").map(s=>s.trim()).filter(Boolean);
  assert.equal(statements.length,3,"Neon cannot split on semicolons inside string literals");
  assert.match(statements[0],/^ALTER TABLE appbasis_training_plan_revision_item\s+ADD COLUMN set_details jsonb$/);
  assert.match(statements[1],/^ALTER TABLE appbasis_training_plan_revision_item\s+ADD CONSTRAINT appbasis_training_plan_set_details_valid\s+CHECK\s*\(/);
  assert.match(statements[2],/^COMMENT ON COLUMN appbasis_training_plan_revision_item\.set_details\s+IS /);
  assert.match(statements[1],/jsonb_array_length\(set_details\) BETWEEN 1 AND 30/);
  assert.match(statements[1],/sets_value = jsonb_array_length\(set_details\)::text/);
  assert.match(statements[1],/item_kind = 'exercise'/);
  assert.doesNotMatch(normalized(candidate),/\b(?:DROP|TRUNCATE|DELETE|UPDATE|INSERT|GRANT|REVOKE)\b/i);
  const app=JSON.parse(await read("apps/ulc-linz/appbasis.database.json"));
  const module=JSON.parse(await read("modules/training-plans/appbasis.module.json"));
  const all=app.owners.flatMap(owner=>owner.migrations);
  assert.equal(all.length,48);
  assert.equal(new Set(all).size,48);
  assert.equal(all.includes(candidatePath),false);
  const plan=app.owners.find(owner=>owner.id==="training-plans");
  assert.equal(plan.schemaVersion,2);
  assert.deepEqual(plan.migrations,module.database.migrations);
  assert.equal(module.database.schemaVersion,2);
  assert.equal(module.database.migrations.length,2);
  // An unregistered SQL file inside the ACTIVE module/migrations folder
  // would break module-definition registry and all other apps.
  const activeMigrationFiles=(await readdir(new URL("../modules/training-plans/migrations/",import.meta.url)))
    .filter(name=>name.endsWith(".sql")).sort();
  assert.deepEqual(activeMigrationFiles,
    module.database.migrations.map(path=>path.split("/").at(-1)).sort());
  const v3=structuredClone(app);
  const future=v3.owners.find(owner=>owner.id==="training-plans");
  future.schemaVersion=3;
  future.migrations.push(candidatePath);
  assert.equal(v3.owners.flatMap(owner=>owner.migrations).length,49);
  assert.deepEqual(future.migrations,[...plan.migrations,candidatePath]);
});

test("TP-02 eliminates exact T52 copies while preserving the two divergent historical snapshots",async()=>{
  const base=new URL("../apps/ulc-linz/proposals/t52/overlays/",import.meta.url);
  const collect=async(dir,prefix="")=>{
    const found=[];
    for(const entry of await readdir(dir,{withFileTypes:true})){
      if(entry.isDirectory()) found.push(...await collect(new URL(entry.name+"/",dir),prefix+entry.name+"/"));
      else if(entry.isFile()) found.push(prefix+entry.name);
    }
    return found;
  };
  assert.deepEqual((await collect(base)).sort(),[
    "apps/ulc-linz/worker/training-plans-http.ts",
    "apps/ulc-linz/worker/training-plans-service.ts",
  ]);
  const worker=await readFile(new URL("./ulc-linz-t52-individual-sets.mjs",import.meta.url),"utf8");
  assert.match(worker,/HISTORICAL_T52_ONLY/);
  assert.match(worker,/join\(process\.cwd\(\),path\)/);
});
