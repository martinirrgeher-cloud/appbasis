import test from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {
  P02_REVISION,P02_STAGE_MARKER,
  graftP02Ui,graftP02Plan,
  assembleP02StageCandidate,cleanupP02StageCandidate,
} from "./ulc-linz-p02-stage-candidate.mjs";
const UI="apps/ulc-linz/worker/ui.ts";
const PLAN="apps/ulc-linz/worker/training-plans-ui.ts";

test("P02 exact overlays refuse a changed or untrusted baseline",()=>{
  assert.throws(()=>graftP02Ui("untrusted UI"),/signed T54\+P01/);
  assert.throws(()=>graftP02Plan("untrusted plan"),/unexpected source version/);
});

test("P02 T54/P01 candidate preserves DB/auth/write safety and compiles full STAGE Worker",async()=>{
  let proof;
  try{
    proof=await assembleP02StageCandidate({keepBuild:true});
    assert.equal(proof.featureId,"ulc-p02-fast-start-static-assets");
    assert.equal(proof.candidateRevision,P02_REVISION);
    assert.match(proof.candidateDigest,/^[0-9a-f]{64}$/);
    assert.equal(proof.databaseMigrations,0);
    assert.equal(proof.providerWrites,0);
    assert.equal(proof.deployApproved,false);
    assert.equal(proof.requiresTrainingPlanSchemaVersion,3);
    assert.equal(proof.requiresSeparateStageWorkerGo,true);
    for(const root of [proof.stageRoot,proof.productionRoot]){
      const ui=await readFile(join(root,UI),"utf8");
      const plan=await readFile(join(root,PLAN),"utf8");
      const options=await readFile(join(root,
        "apps/ulc-linz/worker/exercise-catalog-options-ui.ts"),"utf8");
      const blocks=await readFile(join(root,
        "apps/ulc-linz/worker/training-blocks-service.ts"),"utf8");
      const metrics=await readFile(join(root,
        "apps/ulc-linz/worker/performance-metrics.ts"),"utf8");
      assert.ok(ui.includes(P02_STAGE_MARKER));
      assert.ok(ui.includes("ULC_LINZ_P01_STAGE_CANDIDATE"));
      assert.ok(ui.includes("T46_ALPHABETISCHE_DROPDOWNS_V1"));
      assert.ok(ui.includes("ULC_LINZ_CANDIDATE_REVISION:ulc-t52-individual-sets-stage-20261208"));
      assert.ok(ui.includes('selfRegistrationWeekLoaded = true;'));
      assert.ok(ui.includes('!selfRegistrationWeekLoaded) void loadSelfRegistration()'));
      assert.ok(ui.includes('public, max-age=31536000, immutable'));
      assert.ok(ui.includes('ULC_LINZ_STATIC_ASSETS'));
      assert.ok(ui.includes("ulcPerf.reset();"));
      assert.ok(plan.includes("renderTrainingPlanOverview();"));
      assert.ok(plan.includes("T52_INDIVIDUAL_TRAINING_SETS_V1"));
      assert.ok(plan.includes("cancelTrainingPlanAutoSave"));
      assert.ok(options.includes("data-exercise-options-edit-unit-submit"));
      assert.ok(options.includes("data-exercise-options-delete"));
      assert.ok(blocks.includes("withCategoryWriteLock"));
      assert.ok(metrics.includes("SAMPLE_LIMIT = 96"));
      const readiness=await readFile(join(root,
        "apps/ulc-linz/worker/exercise-catalog-protected-runtime-readiness.ts"),"utf8");
      if(root===proof.stageRoot){
        assert.match(readiness,/AND has_table_privilege\(current_user,'public.ulc_linz_exercise_option','DELETE'\)/);
        assert.match(readiness,/AND NOT has_table_privilege\(current_user,'public.ulc_linz_exercise_option','TRUNCATE'\)/);
      }else{
        assert.match(readiness,/AND NOT has_table_privilege\(current_user,'public.ulc_linz_exercise_option','DELETE,TRUNCATE'\)/);
      }
    }
    const environment={...process.env,CLOUDFLARE_API_TOKEN:"",
      APPBASIS_DATABASE_URL:"",APPBASIS_SECURITY_LOG_DATABASE_URL:""};
    for(const args of [
      ["install","--frozen-lockfile"],
      ["--filter","@appbasis/app-ulc-linz","typecheck"],
      ["--filter","@appbasis/app-ulc-linz","exec","vitest","run",
        "test/p01-performance-measurement.test.ts",
        "test/p02-deferred-bootstraps.test.ts",
        "test/p02-versioned-assets.test.ts"],
    ]){
      const run=spawnSync("pnpm",args,{
        cwd:proof.stageRoot,env:environment,stdio:"inherit",timeout:900_000,
      });
      assert.equal(run.status,0,"P02 Stage worker test failed: pnpm "+args.join(" "));
    }
  }finally{if(proof)await cleanupP02StageCandidate(proof);}
});
