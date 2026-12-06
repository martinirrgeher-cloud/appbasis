import test from "node:test";
import assert from "node:assert/strict";
import { readFile, lstat } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import {
  assembleUlcT29DualFeature,
  cleanupUlcT29DualBuild,
} from "./ulc-linz-t29-dual-feature-source.mjs";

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
    assert.equal(build.changedSourceBlobs,11);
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
      assert.match(pg,/exerciseCatalogOptions/);
      assert.match(router,/exerciseCatalogOptionsHttpResponse/);
      assert.match(router,/authorizeAthletesRequest/);
      assert.match(ui,/exerciseCatalogVocabulary/);
      assert.match(ui,/exercise-catalog-equipment-choices/);
      assert.match(excel,/exchange\/v3/);
      assert.match(planner,/vocabulary\.every\(isExerciseCatalogOption\)/);
      assert.match(planner,/applyExerciseCatalogVocabulary\(vocabulary\)/);
      assert.match(planner,/priorVocabulary/);
      const opts=await readFile(join(root,"apps/ulc-linz/worker/exercise-catalog-options.ts"),"utf8");
      assert.match(opts,/FOR UPDATE/);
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
