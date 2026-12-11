import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {
  P01_BASE_MAIN,P01_REVIEWED_SHA,P01_REVISION,P01_STAGE_MARKER,
  readP01UiPatch,replayExactUiHunks,graftP01Ui,
  assembleP01StageCandidate,cleanupP01StageCandidate,
} from "./ulc-linz-p01-stage-candidate.mjs";
import {spawnSync} from "node:child_process";

const UI="apps/ulc-linz/worker/ui.ts";
const METRICS="apps/ulc-linz/worker/performance-metrics.ts";
const REVIEWED_TEST="apps/ulc-linz/test/p01-performance-measurement.test.ts";

test("P01 patch exactly reproduces reviewed UI, not an approximate merge",async()=>{
  const base=spawnSync("git",["show",P01_BASE_MAIN+":"+UI],
    {encoding:"utf8",maxBuffer:2_000_000});
  assert.equal(base.status,0);
  const patch=readP01UiPatch();
  const reviewed=spawnSync("git",["show",P01_REVIEWED_SHA+":"+UI],
    {encoding:"utf8",maxBuffer:2_000_000});
  assert.equal(reviewed.status,0);
  assert.ok(reviewed.stdout.length>0);
  assert.equal(replayExactUiHunks(base.stdout,patch),reviewed.stdout);
  assert.throws(()=>replayExactUiHunks("unrelated",patch),/source drift/);
  assert.throws(()=>graftP01Ui("unrelated",patch),/T52\/T46/);
});

test("P01 candidate is an additive T52/T54 Stage build, no SQL or provider writes",async()=>{
  let proof;
  try{
    proof=await assembleP01StageCandidate({keepBuild:true});
    assert.equal(proof.featureId,"ulc-p01-local-performance-metrics");
    assert.equal(proof.candidateRevision,P01_REVISION);
    assert.match(proof.candidateDigest,/^[a-f0-9]{64}$/);
    assert.equal(proof.databaseMigrations,0);
    assert.equal(proof.providerWrites,0);
    assert.equal(proof.deployApproved,false);
    assert.equal(proof.requiresTrainingPlanSchemaVersion,3);
    assert.equal(proof.requiresSeparateStageWorkerGo,true);
    // The historical build must use original reviewed P01 source, regardless
    // of later changes in the normal canonical checkout.
    const committedUi=spawnSync("git",["show",P01_REVIEWED_SHA+":"+UI],
      {encoding:"utf8",maxBuffer:2_000_000});
    assert.equal(committedUi.status,0);
    const committedMetrics=spawnSync("git",["show",P01_REVIEWED_SHA+":"+METRICS],
      {encoding:"utf8",maxBuffer:2_000_000});
    const committedTest=spawnSync("git",["show",P01_REVIEWED_SHA+":"+REVIEWED_TEST],
      {encoding:"utf8",maxBuffer:2_000_000});
    assert.equal(committedMetrics.status,0);
    assert.equal(committedTest.status,0);
    for(const root of [proof.stageRoot,proof.productionRoot]){
      const ui=await readFile(join(root,UI),"utf8");
      const metrics=await readFile(join(root,METRICS),"utf8");
      const plan=await readFile(join(root,"apps/ulc-linz/worker/training-plans-ui.ts"),"utf8");
      const optionUi=await readFile(join(root,"apps/ulc-linz/worker/exercise-catalog-options-ui.ts"),"utf8");
      const catalog=await readFile(join(root,"apps/ulc-linz/worker/exercise-catalog-ui.ts"),"utf8");
      const blocks=await readFile(join(root,"apps/ulc-linz/worker/training-blocks-service.ts"),"utf8");
      // The Stage UI must remain composed from the pinned reviewed P01
      // feature and prior signed overlays, never mutable canonical ui.ts.
      assert.ok(committedUi.stdout.includes("ULC_PERFORMANCE_SCRIPT"));
      assert.ok(ui.includes(P01_STAGE_MARKER));
      assert.match(ui,/T46_ALPHABETISCHE_DROPDOWNS_V1/);
      assert.match(ui,/ULC_LINZ_CANDIDATE_REVISION:ulc-t52-individual-sets-stage-20261208/);
      assert.match(ui,/Ladezeiten anzeigen/);
      assert.match(ui,/startup.modules/);
      assert.match(ui,/ulcPerf.reset/);
      assert.match(ui,/metricGeneration/);
      assert.match(ui,/ULC_PERFORMANCE_SCRIPT/);
      assert.equal(metrics,committedMetrics.stdout);
      assert.equal(await readFile(join(root,REVIEWED_TEST),"utf8"),committedTest.stdout);
      assert.match(metrics,/SAMPLE_LIMIT = 96/);
      assert.match(metrics,/ulcPerformanceReport/);
      assert.match(plan,/T52_INDIVIDUAL_TRAINING_SETS_V1/);
      assert.match(optionUi,/data-exercise-options-edit-unit-submit/);
      assert.match(optionUi,/data-exercise-options-delete/);
      assert.match(catalog,/T47_CATALOG_DEPENDENT_FILTERS_V1/);
      assert.match(blocks,/withCategoryWriteLock/);
      const readiness=await readFile(join(root,
        "apps/ulc-linz/worker/exercise-catalog-protected-runtime-readiness.ts"),"utf8");
      if(root===proof.stageRoot){
        assert.match(readiness,/AND has_table_privilege\(current_user,'public.ulc_linz_exercise_option','DELETE'\)/);
        assert.match(readiness,/AND NOT has_table_privilege\(current_user,'public.ulc_linz_exercise_option','TRUNCATE'\)/);
      }else{
        assert.match(readiness,/AND NOT has_table_privilege\(current_user,'public.ulc_linz_exercise_option','DELETE,TRUNCATE'\)/);
      }
    }
    // Compile and run the actual reconstructed T54+P01 Worker source,
    // not merely the canonical main branch's P01 module.
    for(const args of [
      ["install","--frozen-lockfile"],
      ["--filter","@appbasis/app-ulc-linz","typecheck"],
      ["--filter","@appbasis/app-ulc-linz","exec","vitest","run",
        "test/p01-performance-measurement.test.ts"],
    ]){
      const run=spawnSync("pnpm",args,{
        cwd:proof.stageRoot,stdio:"inherit",timeout:900_000,
        env:{...process.env,CLOUDFLARE_API_TOKEN:"",
          APPBASIS_DATABASE_URL:"",APPBASIS_SECURITY_LOG_DATABASE_URL:""},
      });
      assert.equal(run.status,0,"Stage candidate pnpm "+args.join(" ")+" failed");
    }
  }finally{if(proof)await cleanupP01StageCandidate(proof);}
});
