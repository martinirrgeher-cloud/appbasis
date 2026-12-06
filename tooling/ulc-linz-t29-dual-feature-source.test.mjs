import test from "node:test";
import assert from "node:assert/strict";
import { readFile, lstat } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import {
  assembleUlcT29DualFeature,
  cleanupUlcT29DualBuild,
} from "./ulc-linz-t29-dual-feature-source.mjs";


function fakeReadinessSql(row) {
  return {
    async begin(fn) {
      return fn({
        async unsafe(statement) {
          if (statement.startsWith("SET TRANSACTION")) return [];
          assert.match(statement, /READ ONLY|SELECT/i);
          assert.match(statement, /t29_option_schema_ready/);
          assert.match(statement, /ulc_linz_exercise_option_active_label_uq/);
          assert.match(statement, /appbasis_exercise_catalog_parameter/);
          return [row];
        },
      });
    },
  };
}

async function assertT29Readiness70(root) {
  const load=async file=>import(pathToFileURL(join(root,"apps/ulc-linz/worker",file)).href);
  const catalog=await load("exercise-catalog-protected-runtime-readiness.ts");
  const block=await load("training-block-verified-runtime-readiness.ts");
  const docs=await load("training-documentation-production-readiness.ts");
  const stage=root.endsWith("/preview");
  const prod={database_name:stage?"appbasis_ulc_linz_preview":"neondb",
    principal_name:stage?"appbasis_ulc_linz_preview_application":"ulc_linz_application",
    public_tables:70,t29_option_schema_ready:true};
  const catalogReady={...prod,item_exists:true,favorite_exists:true,marker_exists:true,
    usage_subject_exists:true,training_subject_marker_exists:true,
    training_subject_fence_triggers:3,may_access_training_subject_marker:false,
    may_write_item:true,may_write_favorite:true,may_write_children:true,
    may_read_marker:true,may_mutate_marker:false};
  const blockReady={...prod,catalog_favorite_guard_exists:true,
    catalog_subject_guard_exists:true,training_subject_marker_exists:true,
    training_subject_fence_triggers:3,may_access_training_subject_marker:false,
    plan_table_exists:true,plan_revision_exists:true,plan_item_exists:true,
    usage_table_exists:true,subject_table_exists:true,deletion_table_exists:true,
    may_insert_subject:true,may_read_subject:true,
    may_mutate_attributed_subject_usage:false,may_read_deletion:true,
    may_mutate_deletion_marker:false,may_insert_usage:true,may_read_plan:true,
    may_read_plan_revision:true,may_read_plan_item:true};
  const docsReady={...prod,documentation_exists:true,revision_exists:true,
    marker_exists:true,enabled_documentation_guards:2,
    documentation_guard_function_count:2,exposed_guard_functions:0,
    application_documentation_permissions:true,application_revision_permissions:true,
    deletion_marker_permissions:true,app_can_access_training_subject_deletion:false};
  const checks=[
    [catalog.assertUlcProtectedCatalogProductionReadiness,catalogReady,
      {training_subject_fence_triggers:0}],
    [block.assertUlcVerifiedBlockUsageProductionReadiness,blockReady,
      {training_subject_fence_triggers:0}],
    [docs.assertUlcTrainingDocumentationProductionReadiness,docsReady,
      {enabled_documentation_guards:1}],
  ];
  for(const [check,good,brokenFence] of checks) {
    await check(fakeReadinessSql(good));
    // Legacy T23 at 69 remains valid; unrelated 71 or insufficient T29 rights fail.
    await check(fakeReadinessSql({...good,public_tables:69}));
    for(const bad of [
      {...good,public_tables:70,t29_option_schema_ready:false},
      {...good,public_tables:70,t29_option_schema_ready:undefined},
      {...good,public_tables:71},
      {...good,public_tables:70,...brokenFence},
    ]) await assert.rejects(check(fakeReadinessSql(bad)));
  }
}

function registered(){
  const p=spawnSync("git",["worktree","list","--porcelain"],{
    encoding:"utf8",cwd:process.cwd(),
  });
  assert.ifError(p.error);
  assert.equal(p.status,0);
  return new Set(p.stdout.split("\n").filter(x=>x.startsWith("worktree "))
    .map(x=>x.slice(9)));
}

test("T29 preserves historical T23 without patch and constructs BOTH isolated workers with exact reviewed category/backend/XLSX changes",async()=>{
  const before=registered();
  let build;
  try {
    build=await assembleUlcT29DualFeature({keepBuild:true});
    assert.equal(build.sourceBaseReleaseSha,"0c2325b534c5ebbd5e7581c6bb027baa1c73819d");
    assert.equal(build.changedSourceBlobs,14);
    assert.equal(build.newSourceBlobs,2);
    assert.equal(build.stageOnlyGuardsVerified,4);
    assert.equal(build.wholeSourceParity,true);
    assert.equal(build.databaseMigrations,0);
    assert.equal(build.deployApproved,false);
    assert.equal(build.requiresSeparateStageDbGo,true);
    assert.equal(build.requiresSeparateProdDbGo,true);
    assert.equal(build.requiresNewBackendReleasePipeline,true);
    assert.ok(registered().has(build.stageRoot));
    assert.ok(registered().has(build.productionRoot));
    for(const root of [build.stageRoot,build.productionRoot]){
      const pg=await readFile(join(root,"apps/ulc-linz/worker/postgres.ts"),"utf8");
      const ui=await readFile(join(root,"apps/ulc-linz/worker/exercise-catalog-ui.ts"),"utf8");
      const router=await readFile(join(root,"apps/ulc-linz/worker/index.ts"),"utf8");
      const excel=await readFile(join(root,"apps/ulc-linz/worker/exercise-catalog-exchange.ts"),"utf8");
      const planner=await readFile(join(root,"apps/ulc-linz/worker/training-plans-ui.ts"),"utf8");
      const service=await readFile(join(root,
        "apps/ulc-linz/worker/exercise-catalog-service.ts"),"utf8");
      assert.match(pg,/exerciseCatalogOptions/);
      assert.match(router,/exerciseCatalogOptionsHttpResponse/);
      assert.match(router,/authorizeAthletesRequest/);
      assert.match(ui,/exerciseCatalogVocabulary/);
      assert.match(ui,/exercise-catalog-equipment-choices/);
      assert.match(excel,/exchange\/v3/);
      assert.match(planner,/vocabulary\.every\(isExerciseCatalogOption\)/);
      assert.match(planner,/applyExerciseCatalogVocabulary\(vocabulary\)/);
      assert.match(planner,/priorVocabulary/);
      if(root===build.stageRoot){
        // Preview already calls preview readiness once; the guarded
        // production entrypoint becomes a SECOND identical call. Never
        // reverse Stage changes by an ambiguous global text replacement.
        const catalogGuard=await readFile(join(root,
          "apps/ulc-linz/worker/exercise-catalog-protected-runtime-readiness.ts"),"utf8");
        assert.equal(catalogGuard.split(
          'return assertProtectedCatalogReadiness(applicationSql, "preview");'
        ).length,3);
      }
      await assertT29Readiness70(root);
      const opts=await readFile(join(root,"apps/ulc-linz/worker/exercise-catalog-options.ts"),"utf8");
      assert.match(opts,/FOR UPDATE/);
      // A catalog overview MUST keep a shared advisory transaction lock
      // until BOTH independently pooled reads (items and labels) finish.
      // Renames take the identical org hash under the exclusive lock.
      assert.match(opts,/pg_advisory_xact_lock_shared/);
      assert.match(opts,/pg_advisory_xact_lock\(/);
      assert.match(service,/options\.withReadLock\(organizationId,loadOverview\)/);
      assert.match(service,/repository\.list\(organizationId, identityId\)/);
      assert.match(service,/options\.list\(organizationId\)/);
      // Single-item GET must also return a self-consistent snapshot. A
      // second trainer may rename "Miniband" to "Loop" after initial load;
      // the detail editor must never combine fresh item rows with stale
      // browser checkbox labels, otherwise saving drops the material.
      assert.match(service,/async readWithVocabulary\(/);
      assert.match(service,/options\.withReadLock\(organizationId,load\)/);
      assert.match(service,/repository\.read\(organizationId,identityId,exerciseId\)/);
      assert.match(router,/const detailSnapshot = await runtime\.exerciseCatalog\.readWithVocabulary\(/);
      assert.match(router,/return Response\.json\(detailSnapshot/);
      const openEditor=ui.slice(ui.indexOf("async function openExerciseCatalogItem("),
        ui.indexOf("function newExerciseCatalogItem()",ui.indexOf("async function openExerciseCatalogItem(")));
      assert.ok(openEditor.includes('"/api/modules/exercise-catalog/" + encodeURIComponent(id)'));
      assert.ok(openEditor.includes("const vocabulary=payload?.vocabulary;"));
      assert.ok(openEditor.includes("vocabulary.every(isExerciseCatalogOption)"));
      assert.ok(openEditor.indexOf("applyExerciseCatalogVocabulary(vocabulary);")>
        openEditor.indexOf("const vocabulary=payload?.vocabulary;"));
      assert.ok(openEditor.indexOf("applyExerciseCatalogVocabulary(vocabulary);")<
        openEditor.indexOf("isExerciseCatalogItem(payload?.item)"));
      assert.ok(openEditor.indexOf("isExerciseCatalogItem(payload?.item)")<
        openEditor.indexOf("populateExerciseCatalogEditor(payload.item)"));
      assert.match(opts,/appbasis_exercise_catalog_item/);
      assert.match(opts,/ulc_linz_exercise_catalog_item/);
    }
    const original=await readFile("apps/ulc-linz/worker/postgres.ts","utf8");
    assert.ok(!original.includes("const exerciseCatalogOptions = new PostgresUlcExerciseOptionRepository"),
      "current checkout must retain original signed T23 source");
  }finally{
    if(build)await cleanupUlcT29DualBuild(build);
    assert.deepEqual(registered(),before,"never leak any registered stage/prod source tree");
  }
});

test("T29 auto cleanup and malicious arbitrary cleanup target are fail-closed",async()=>{
  const before=registered();
  const proof=await assembleUlcT29DualFeature();
  assert.equal(proof.wholeSourceParity,true);
  assert.ok(!("stageRoot" in proof));
  assert.deepEqual(registered(),before);
  await assert.rejects(cleanupUlcT29DualBuild({
    buildRoot:process.cwd(),stageRoot:join(process.cwd(),"preview"),
    productionRoot:join(process.cwd(),"production")
  }),/cleanup target must be exactly owned T29 build/);
});

test("T29 migration keeps all PostgreSQL DO block delimiters valid without executing DDL",async()=>{
  const sql=await readFile(new URL("./ulc-linz-t29-exercise-options-migration.sql",import.meta.url),"utf8");
  assert.equal((sql.match(/^DO \$\$$/gm)??[]).length,4);
  assert.equal((sql.match(/^END \$\$;$/gm)??[]).length,4);
  assert.doesNotMatch(sql,/^DO \$$/m);
  assert.doesNotMatch(sql,/^END \$;$/m);
  assert.match(sql,/DATABASE MUTATION \/ GRANT: separate Stage and Production operator GO required/);
  for(const name of ["ulc_linz_exercise_catalog_item",
    "appbasis_exercise_catalog_item","ulc_linz_exercise_parameter",
    "appbasis_exercise_catalog_parameter"])
    assert.match(sql,new RegExp("has_table_privilege\\(role_name,'public\\."+name+"','UPDATE'\\)"));
  assert.match(sql,/T29 STOP: application role lacks existing catalog\/parameter rename rights/);
  assert.doesNotMatch(sql,/GRANT\s+UPDATE\s+ON\s+public\.appbasis_exercise_catalog_parameter/i);
});

test("T29 audited builder has no provider/SQL/worker write paths",async()=>{
  const s=await readFile(new URL("./ulc-linz-t29-dual-feature-source.mjs",import.meta.url),"utf8");
  assert.doesNotMatch(s,/\b(?:wrangler|neonctl|psql)\b/);
  assert.doesNotMatch(s,/\b(?:INSERT INTO|DROP TABLE|GRANT |TRUNCATE|UPDATE public\.)\b/i);
  assert.match(s,/assembleUlcT23Source/);
  assert.match(s,/assembleUlcT19StageSource/);
  assert.match(s,/requiresSeparateProdDbGo:true/);
  assert.match(s,/deployApproved:false/);
});
