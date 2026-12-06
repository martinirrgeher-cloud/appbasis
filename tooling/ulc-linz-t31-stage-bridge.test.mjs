import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {spawnSync} from "node:child_process";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {assembleT31StageBridge,cleanupT31StageBridge}
  from "./ulc-linz-t31-stage-bridge.mjs";

function registered(){
  const p=spawnSync("git",["worktree","list","--porcelain"],{
    cwd:process.cwd(),encoding:"utf8",
  });
  assert.ifError(p.error);
  assert.equal(p.status,0);
  return new Set(p.stdout.split("\n").filter(x=>x.startsWith("worktree "))
    .map(x=>x.slice(9)));
}
function fakeStageSql(row){
  return {
    async begin(fn){
      return fn({
        async unsafe(statement){
          if(statement.startsWith("SET TRANSACTION")){
            assert.match(statement,/REPEATABLE READ, READ ONLY/);
            return [];
          }
          assert.match(statement,/SELECT/i);
          assert.match(statement,/t29_option_schema_ready/);
          assert.match(statement,/ulc_linz_exercise_option_active_label_uq/);
          assert.match(statement,/appbasis_exercise_catalog_parameter/);
          return [row];
        },
      });
    },
  };
}
async function checkStageReadiness(root){
  const load=async file=>import(pathToFileURL(join(root,
    "apps/ulc-linz/worker",file)).href);
  const catalog=await load("exercise-catalog-protected-runtime-readiness.ts");
  const block=await load("training-block-verified-runtime-readiness.ts");
  const docs=await load("training-documentation-production-readiness.ts");
  const core={
    database_name:"appbasis_ulc_linz_preview",
    principal_name:"appbasis_ulc_linz_preview_application",
    public_tables:70,
    t29_option_schema_ready:true,
  };
  const catalogRow={...core,item_exists:true,favorite_exists:true,marker_exists:true,
    usage_subject_exists:true,training_subject_marker_exists:true,
    training_subject_fence_triggers:3,may_access_training_subject_marker:false,
    may_write_item:true,may_write_favorite:true,may_write_children:true,
    may_read_marker:true,may_mutate_marker:false};
  const blockRow={...core,catalog_favorite_guard_exists:true,
    catalog_subject_guard_exists:true,training_subject_marker_exists:true,
    training_subject_fence_triggers:3,may_access_training_subject_marker:false,
    plan_table_exists:true,plan_revision_exists:true,plan_item_exists:true,
    usage_table_exists:true,subject_table_exists:true,deletion_table_exists:true,
    may_insert_subject:true,may_read_subject:true,
    may_mutate_attributed_subject_usage:false,may_read_deletion:true,
    may_mutate_deletion_marker:false,may_insert_usage:true,may_read_plan:true,
    may_read_plan_revision:true,may_read_plan_item:true};
  const docsRow={...core,documentation_exists:true,revision_exists:true,
    marker_exists:true,enabled_documentation_guards:2,
    documentation_guard_function_count:2,exposed_guard_functions:0,
    application_documentation_permissions:true,application_revision_permissions:true,
    deletion_marker_permissions:true,app_can_access_training_subject_deletion:false};
  const checks=[
    [catalog.assertUlcProtectedCatalogPreviewReadiness,catalogRow,
      {training_subject_fence_triggers:0}],
    [block.assertUlcVerifiedBlockUsagePreviewReadiness,blockRow,
      {training_subject_fence_triggers:0}],
    [docs.assertUlcTrainingDocumentationProductionReadiness,docsRow,
      {enabled_documentation_guards:1}],
  ];
  for(const [check,good,brokenGuard] of checks){
    // 69 is the deployed, signed T22 schema; 70 is the T29 expand-only table.
    await check(fakeStageSql({...good,public_tables:69,
      t29_option_schema_ready:false}));
    await check(fakeStageSql(good));
    // 70 is NOT permitted without the exact new table/index/ACL admission.
    for(const bad of [
      {...good,public_tables:70,t29_option_schema_ready:false},
      {...good,public_tables:70,t29_option_schema_ready:null},
      {...good,public_tables:71,t29_option_schema_ready:true},
      {...good,public_tables:70,...brokenGuard},
      {...good,public_tables:70,database_name:"neondb"},
      {...good,public_tables:70,principal_name:"ulc_linz_application"},
    ]) await assert.rejects(check(fakeStageSql(bad)));
  }
}

test("T31 Stage bridge preserves noncatalog APIs, blocks catalog writes, and accepts 69/70",async()=>{
  const existing=registered();
  let candidate;
  try{
    candidate=await assembleT31StageBridge({keepBuild:true});
    assert.equal(candidate.sourceBaselineMergeSha,
      "3de4e2ac2edfe3a68c320e06499b59ac9b724b6f");
    assert.equal(candidate.readinessFilesChanged,3);
    assert.equal(candidate.maintenanceRoutesChanged,1);
    assert.equal(candidate.sourceFilesChanged,4);
    assert.equal(candidate.catalogWritesBlockedDuringBridge,true);
    assert.equal(candidate.stageOnlyGuardsVerified,4);
    assert.equal(candidate.otherFilesUnchanged,true);
    assert.equal(candidate.hasT29OptionsRuntime,false);
    assert.equal(candidate.databaseMigrations,0);
    assert.equal(candidate.hasProviderWrites,false);
    assert.equal(candidate.deployApproved,false);
    assert.equal(candidate.requiresSeparateStageBridgeDeployGo,true);
    assert.equal(candidate.requiresSeparateStageDbGo,true);
    assert.equal(candidate.requiresSeparateT29StageWorkerGo,true);
    assert.ok(registered().has(candidate.bridgeRoot));

    const path=join(candidate.bridgeRoot,"apps/ulc-linz/worker");
    const api=await readFile(join(path,"index.ts"),"utf8");
    const pg=await readFile(join(path,"postgres.ts"),"utf8");
    // T31 MUST block legacy free-text writes from the first deployment on
    // 69 tables, not merely after the 70th table appears.
    assert.match(api,/ULC_T31_CATALOG_WRITE_MAINTENANCE/);
    assert.match(api,/url\.pathname\.startsWith\("\/api\/modules\/exercise-catalog\/"\)/);
    assert.match(api,/request\.method !== "GET"/);
    assert.match(api,/request\.method !== "HEAD"/);
    // T31 bridge must NOT activate new options before the 70th table.
    assert.doesNotMatch(api,/function exerciseCatalogOptionsHttpResponse\(/);
    assert.doesNotMatch(pg,/new PostgresUlcExerciseOptionRepository\(/);
    await checkStageReadiness(candidate.bridgeRoot);
  }finally{
    if(candidate)await cleanupT31StageBridge(candidate);
    assert.deepEqual(registered(),existing,
      "T31 must leave no registered Stage or T29 worktrees");
  }
});

test("T31 cleanup refuses a non-owned or arbitrary directory",async()=>{
  await assert.rejects(cleanupT31StageBridge({
    buildRoot:process.cwd(),bridgeRoot:join(process.cwd(),"bridge"),
  }),/T31 bridge STOP/);
});
