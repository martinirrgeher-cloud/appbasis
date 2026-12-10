import test from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {
  P03_STAGE_MARKER,P03_REVISION,
  graftP03StageIndex,graftP03StageMetrics,graftP03StageUi,
  assembleP03StageCandidate,cleanupP03StageCandidate,
} from "./ulc-linz-p03-stage-candidate.mjs";

test("P03 source overlays fail closed on missing signed P02 Worker",()=>{
  assert.throws(()=>graftP03StageIndex("untrusted worker"),
    /untrusted Worker lifecycle/);
  assert.throws(()=>graftP03StageMetrics("untrusted perf"),
    /untrusted P01 performance source/);
  assert.throws(()=>graftP03StageUi("untrusted UI"),
    /expected fingerprinted P02 browser bundle missing/);
});

test("P03 is Stage-only: full signed T54/P01/P02 Worker builds, Prod unaffected",async()=>{
  let proof;
  try {
    proof=await assembleP03StageCandidate({keepBuild:true});
    assert.equal(proof.featureId,"ulc-p03-stage-api-lifecycle-breakdown");
    assert.equal(proof.candidateRevision,P03_REVISION);
    assert.match(proof.candidateDigest,/^[a-f0-9]{64}$/);
    assert.equal(proof.databaseMigrations,0);
    assert.equal(proof.providerWrites,0);
    assert.equal(proof.deployApproved,false);
    assert.equal(proof.requiresSeparateStageWorkerGo,true);
    const stage=proof.stageRoot,production=proof.productionRoot;
    for(const root of [stage,production]){
      const index=await readFile(join(root,"apps/ulc-linz/worker/index.ts"),"utf8");
      const ui=await readFile(join(root,"apps/ulc-linz/worker/ui.ts"),"utf8");
      const perf=await readFile(join(root,"apps/ulc-linz/worker/performance-metrics.ts"),"utf8");
      const plan=await readFile(join(root,
        "apps/ulc-linz/worker/training-plans-ui.ts"),"utf8");
      const options=await readFile(join(root,
        "apps/ulc-linz/worker/exercise-catalog-options-ui.ts"),"utf8");
      assert.ok(ui.includes("ULC_LINZ_P02_STAGE_CANDIDATE"));
      assert.ok(ui.includes("ULC_LINZ_P01_STAGE_CANDIDATE"));
      assert.ok(ui.includes("ULC_LINZ_CANDIDATE_REVISION:ulc-t52-individual-sets-stage-20261208"));
      assert.ok(options.includes("data-exercise-options-edit-unit-submit"));
      assert.ok(plan.includes("cancelTrainingPlanAutoSave"));
      assert.ok(plan.includes("T52_INDIVIDUAL_TRAINING_SETS_V1"));
      assert.ok(index.includes("await flushSecurityEventsSafely(runtime);"));
      assert.ok(index.includes("await closeRuntimeSafely(runtime);"));
      if(root===stage){
        assert.ok(ui.includes(P03_STAGE_MARKER));
        assert.ok(index.includes("ulcP03ServerTimingResponse"));
        assert.ok(index.includes('env.APPBASIS_RUNTIME_ENVIRONMENT === "generated-preview-ulc-linz"'));
        assert.ok(index.includes('env.APPBASIS_GENERATED_APP_ID === "ulc-linz"'));
        assert.ok(index.includes('url.pathname.startsWith("/api/")'));
        assert.ok(index.includes("await runtimeFactory(runtimeOptions)"));
        assert.ok(perf.includes("recordStageTiming"));
        assert.ok(perf.includes("no SQL or database attribution"));
        assert.ok(ui.includes('ulcPerf.recordStageStatus(path, "network", metricGeneration)'));
      }else{
        assert.ok(!ui.includes(P03_STAGE_MARKER));
        assert.ok(!index.includes("ulcP03ServerTimingResponse"));
        assert.ok(!perf.includes("recordStageTiming"));
      }
    }
    const environment={...process.env,CLOUDFLARE_API_TOKEN:"",
      CLOUDFLARE_ACCOUNT_ID:"",APPBASIS_DATABASE_URL:"",
      APPBASIS_SECURITY_LOG_DATABASE_URL:""};
    for(const args of [
      ["install","--frozen-lockfile"],
      ["--filter","@appbasis/app-ulc-linz","typecheck"],
      ["--filter","@appbasis/app-ulc-linz","exec","vitest","run",
        "test/p01-performance-measurement.test.ts",
        "test/p02-deferred-bootstraps.test.ts",
        "test/p02-versioned-assets.test.ts",
        "test/p03-stage-timing.test.ts",
        "test/training-documentation-service.test.ts"],
    ]){
      const run=spawnSync("pnpm",args,{
        cwd:stage,env:environment,stdio:"inherit",timeout:900_000,
      });
      assert.equal(run.status,0,"P03 Stage full Worker test failed: pnpm "+args.join(" "));
    }
  }finally{if(proof)await cleanupP03StageCandidate(proof);}
});
