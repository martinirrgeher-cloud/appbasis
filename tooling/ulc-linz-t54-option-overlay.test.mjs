import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {assembleT54VocabularyCandidate,patchT54CatalogService,
  patchT54CatalogUi,patchT54CatalogRuntime,patchT54SingleSheet,patchT54TrainingBlocksUi,patchT54TrainingBlocksService,
  patchT54PostgresWiring,patchT54StageDeleteReadiness} from "./ulc-linz-t54-option-overlay.mjs";
import {cleanupT52IndividualSets} from "./ulc-linz-t52-individual-sets.mjs";

const source=path=>readFile(new URL("../"+path,import.meta.url),"utf8");
const proposal="apps/ulc-linz/proposals/t54/";
test("T54 deletion is explicitly guarded by existing and standard schema references",async()=>{
 const code=await source(proposal+"overlays/apps/ulc-linz/worker/exercise-catalog-options.ts");
 for(const fragment of [
  'action:"rename"|"activate"|"deactivate"|"delete"',
  'action:"updateUnit"',
  'WHERE organization_id=$1',
  "is_active=$5,revision=revision+1",
  "unit=$5,revision=revision+1",
  "FOR UPDATE",
  "LOCK TABLE public.ulc_linz_exercise_catalog_item,",
  "public.appbasis_exercise_catalog_item,",
  "public.ulc_linz_exercise_parameter,",
  "public.appbasis_exercise_catalog_parameter,",
  "public.appbasis_training_block_revision,",
  "public.appbasis_training_block_revision_item_parameter IN SHARE MODE",
  "bp.parameter_key=$3",
  "b.category=$3",
  "lower(e.subcategory)=lower($4)",
  "lower(v.material)=lower($4)",
  "AND child.kind='subcategory'",
  "throw new UlcExerciseOptionConflictError()",
  "previous?.categoryKey===input.categoryKey",
  "previous?.equipment?.includes(label)",
 ])assert.ok(code.includes(fragment),fragment);
 const deletePos=code.indexOf('DELETE FROM public.ulc_linz_exercise_option');
 const usagePos=code.indexOf(') AS in_use');
 assert.ok(usagePos>0&&deletePos>usagePos,"usage check before deletion");
 assert.doesNotMatch(code,/DELETE FROM public\.ulc_linz_exercise_catalog_item/);
 assert.doesNotMatch(code,/ALTER TABLE|DROP TABLE|TRUNCATE/);
});
test("T54 unit changes preserve old exercise units and only alter option metadata",async()=>{
 const code=await source(proposal+"overlays/apps/ulc-linz/worker/exercise-catalog-options.ts");
 assert.match(code,/SET unit=\$5,revision=revision\+1/);
 assert.doesNotMatch(code,/SET unit=\$5,revision=revision\+1[\s\S]{0,200}UPDATE public\.appbasis_exercise_catalog_parameter/);
 assert.match(code,/previous\?:Pick<CreateUlcExerciseCatalogItemInput,/);
 assert.match(code,/wasPreviouslyAssigned:boolean/);
 assert.match(code,/option\.isActive\|\|wasPreviouslyAssigned/);
 assert.match(code,/typeof x\.unit!=="string"/);
});
test("T54 minimal privilege is separately approved and never applied by builder",async()=>{
 const sql=await source(proposal+"migrations/option-delete-privilege.sql");
 assert.match(sql,/GRANT DELETE ON TABLE public\.ulc_linz_exercise_option/);
 assert.match(sql,/current_database\(\)/);
 assert.match(sql,/appbasis_ulc_linz_preview_application/);
 assert.match(sql,/ulc_linz_application/);
 assert.doesNotMatch(sql,/GRANT ALL|ALTER ROLE|CREATE ROLE|DROP TABLE|TRUNCATE/);
 const runner=await source("tooling/ulc-linz-t54-option-overlay.mjs");
 assert.doesNotMatch(runner,/wrangler deploy|workflow_dispatch|CLOUDFLARE_API_TOKEN/);
 assert.match(runner,/requiresSeparateStagePermissionGo:true/);
 assert.match(runner,/requiresSeparateProductionPermissionGo:true/);
});
test("T54 both module and central masterdata editors expose all actions",async()=>{
 const client=await source(proposal+"overlays/apps/ulc-linz/worker/exercise-catalog-options-ui.ts");
 for(const name of ["data-exercise-options-edit-unit",
  "data-exercise-options-edit-unit-submit","data-exercise-options-toggle",
  "data-exercise-options-delete","Wieder aktivieren","updateUnit",
  "deactivate","activate","delete","window.confirm"]){
  assert.ok(client.includes(name),"missing UI "+name);
 }
 assert.equal((client.match(/data-exercise-options-delete>/g)||[]).length,2);
 assert.match(client,/renderExerciseOptionsPanel\(root\)/);
});
test("T54 refuses unexpected patch context; never silently drop T47/T52 behavior",()=>{
 assert.throws(()=>patchT54CatalogService("not a real service"),/STOP/);
 assert.throws(()=>patchT54CatalogUi("not a real catalog UI"),/STOP/);
 assert.throws(()=>patchT54CatalogRuntime("not actual standard catalog runtime"),/STOP/);
 assert.throws(()=>patchT54SingleSheet("not the approved single-sheet importer"),/STOP/);
 assert.throws(()=>patchT54TrainingBlocksService("invalid block adapter"),/STOP/);
 assert.throws(()=>patchT54TrainingBlocksUi("invalid block UI"),/STOP/);
 assert.throws(()=>patchT54PostgresWiring("invalid DB wiring"),/STOP/);
});

test("T54 Stage-only DELETE grant does not make all T29/T52 runtime readiness checks fail",()=>{
 const before="AND NOT has_table_privilege(current_user,'public.ulc_linz_exercise_option','DELETE,TRUNCATE')";
 const afterDelete="AND has_table_privilege(current_user,'public.ulc_linz_exercise_option','DELETE')";
 const afterTruncate="AND NOT has_table_privilege(current_user,'public.ulc_linz_exercise_option','TRUNCATE')";
 const t29="row?.public_tables === 70 && row?.t29_option_schema_ready === true";
 for(const [name,marker] of [
  ["exercise-catalog-protected-runtime-readiness.ts",
   'return assertProtectedCatalogReadiness(applicationSql, "preview");'],
  ["training-block-verified-runtime-readiness.ts",
   'return assertVerifiedBlockUsageReadiness(applicationSql, "preview");'],
 ]){
  const stage=marker+"\n"+t29+"\n"+before;
  const patched=patchT54StageDeleteReadiness(stage,name);
  assert.ok(patched.includes(afterDelete),name);
  assert.ok(patched.includes(afterTruncate),name);
  assert.ok(!patched.includes(before),name);
  assert.throws(()=>patchT54StageDeleteReadiness(
   stage.replace('"preview"','"production"'),name),/STOP/);
  assert.throws(()=>patchT54StageDeleteReadiness(
   patched,name),/STOP/,"patch must not silently apply twice");
 }
 const documentation=[
  'row?.database_name !== "appbasis_ulc_linz_preview"',
  'row?.principal_name !== "appbasis_ulc_linz_preview_application"',
  t29,
  '"  '+before+'",',
 ].join("\n");
 const patched=patchT54StageDeleteReadiness(
  documentation,"training-documentation-production-readiness.ts");
 assert.ok(patched.includes('"  '+afterDelete+'",'));
 assert.ok(patched.includes('"  '+afterTruncate+'",'));
 assert.throws(()=>patchT54StageDeleteReadiness(
  documentation.replace("appbasis_ulc_linz_preview_application","ulc_linz_application"),
  "training-documentation-production-readiness.ts"),/STOP/);
 assert.throws(()=>patchT54StageDeleteReadiness(
  documentation,"unrecognized-stage-guard.ts"),/STOP/);
});

test("T54 reconstructs both T52 full sources and safely preserves all existing features",async()=>{
 let proof;
 try{
  proof=await assembleT54VocabularyCandidate({keepBuild:true});
  assert.equal(proof.featureId,"ulc-t54-option-lifecycle-and-units");
  assert.equal(proof.candidateRevision,"ulc-t54-option-lifecycle-unit-stage");
  assert.match(proof.candidateDigest,/^[a-f0-9]{64}$/);
  assert.equal(proof.requiresTrainingPlanSchemaVersion,3);
  assert.equal(proof.databaseMigrations,0);
  assert.equal(proof.providerWrites,0);
  assert.equal(proof.deployApproved,false);
  for(const root of [proof.stageRoot,proof.productionRoot]){
   const service=await readFile(join(root,"apps/ulc-linz/worker/exercise-catalog-service.ts"),"utf8");
   const ui=await readFile(join(root,"apps/ulc-linz/worker/exercise-catalog-ui.ts"),"utf8");
   const runtime=await readFile(join(root,"apps/ulc-linz/worker/exercise-catalog-runtime.ts"),"utf8");
   const options=await readFile(join(root,"apps/ulc-linz/worker/exercise-catalog-options.ts"),"utf8");
   const optionUi=await readFile(join(root,"apps/ulc-linz/worker/exercise-catalog-options-ui.ts"),"utf8");
   const sheet=await readFile(join(root,"apps/ulc-linz/worker/exercise-catalog-single-sheet.ts"),"utf8");
   const blockSvc=await readFile(join(root,"apps/ulc-linz/worker/training-blocks-service.ts"),"utf8");
   const blockUi=await readFile(join(root,"apps/ulc-linz/worker/training-blocks-ui.ts"),"utf8");
   const pgWiring=await readFile(join(root,"apps/ulc-linz/worker/postgres.ts"),"utf8");
   const plan=await readFile(join(root,"apps/ulc-linz/worker/training-plans-ui.ts"),"utf8");
   assert.match(service,/previous=await repository\.read\(organizationId,identityId,exerciseId\)/);
   assert.match(service,/assertUlcExerciseItemVocabulary\(input,allowed,previous\?\?undefined\)/);
   assert.match(ui,/T47_CATALOG_DEPENDENT_FILTERS_V1/);
   assert.match(runtime,/const selected=await this.#vocabulary.list\(organizationId\)/);
   assert.doesNotMatch(runtime,/const selected=\(await this.#vocabulary.list\(organizationId\)\)\s*\.filter\(option=>option.isActive\)/);
   assert.match(ui,/unit: previous.unit,/);
   assert.doesNotMatch(ui,/unit: previous.unit \|\| meta.unit,/);
   assert.match(ui,/rebuild active\+previous categories/);
   assert.match(pgWiring,/vocabulary: exerciseCatalogOptions/);
   assert.match(blockSvc,/withCategoryWriteLock/);
   assert.match(blockSvc,/retainedCategory!==draft.category/);
   assert.match(blockSvc,/(!match||!match.isActive)/);
   assert.match(blockUi,/Only this opened historic block/);
   assert.doesNotMatch(blockUi,/...trainingBlocks.map((block) => block.revision.category?.trim())/);
   assert.match(blockSvc,/return withCategoryWriteLock\(organizationId,async\(\)=>/);
   assert.match(ui,/option\.isActive\|\|option\.label===selected/);
   assert.match(options,/AND child\.kind='subcategory'/);
   assert.match(options,/public\.appbasis_training_block_revision/);
   assert.match(options,/public\.appbasis_training_block_revision_item_parameter/);
   assert.match(optionUi,/Einheit speichern/);
   assert.match(sheet,/const stored=catalog\.items\.find\(item=>NORMALIZE\(item\.name\)/);
   assert.match(sheet,/o\.isActive\|\|\(stored&&predicate\(o\)\)/);
   assert.match(plan,/T52_INDIVIDUAL_TRAINING_SETS_V1/);

   // The T54 operator-approved Stage option DELETE permission must be
   // accepted by all three runtime-start guards. Production remains pinned
   // to the old non-DELETE contract until a separate production approval.
   for(const name of [
    "exercise-catalog-protected-runtime-readiness.ts",
    "training-block-verified-runtime-readiness.ts",
    "training-documentation-production-readiness.ts",
   ]){
    const guard=await readFile(join(root,"apps/ulc-linz/worker/"+name),"utf8");
    const legacy="AND NOT has_table_privilege(current_user,'public.ulc_linz_exercise_option','DELETE,TRUNCATE')";
    if(root===proof.stageRoot){
     assert.doesNotMatch(guard,/has_table_privilege\(current_user,'public\.ulc_linz_exercise_option','DELETE,TRUNCATE'\)/);
     assert.match(guard,/AND has_table_privilege\(current_user,'public\.ulc_linz_exercise_option','DELETE'\)/);
     assert.match(guard,/AND NOT has_table_privilege\(current_user,'public\.ulc_linz_exercise_option','TRUNCATE'\)/);
     assert.match(guard,/t29_option_schema_ready/);
    }else{
     assert.ok(guard.includes(legacy),"Production guard must retain no-DELETE policy: "+name);
     assert.doesNotMatch(guard,/AND has_table_privilege\(current_user,'public\.ulc_linz_exercise_option','DELETE'\)/);
    }
   }
  }
 }finally{if(proof)await cleanupT52IndividualSets(proof);}
});
