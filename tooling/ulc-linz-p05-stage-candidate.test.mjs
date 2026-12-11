import test from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {P05_REVISION,P05_STAGE_MARKER,graftP05YouthUi,
  graftP05StageMetrics,graftP05UiMarker,
  assembleP05StageCandidate,cleanupP05StageCandidate}
  from "./ulc-linz-p05-stage-candidate.mjs";

test("P05 rejects untrusted or already modified Stage source",()=>{
  assert.throws(()=>graftP05YouthUi("untrusted youth controller"),
    /untrusted T54 signed youth controller/);
  assert.throws(()=>graftP05StageMetrics("untrusted metrics"),
    /P03 Stage-only diagnostic source missing/);
  assert.throws(()=>graftP05UiMarker("no signed P04 marker"),
    /signed Stage P04 browser marker missing/);
});

test("P05 entire signed Stage Worker: lazy Kids/U12/U14 without touching Production",async()=>{
  let source;
  try {
    source=await assembleP05StageCandidate({keepBuild:true});
    assert.equal(source.featureId,"ulc-p05-stage-youth-lazy-endpoint-timing");
    assert.equal(source.candidateRevision,P05_REVISION);
    assert.match(source.candidateDigest,/^[a-f0-9]{64}$/);
    assert.equal(source.databaseMigrations,0);
    assert.equal(source.providerWrites,0);
    assert.equal(source.deployApproved,false);
    assert.equal(source.requiresSeparateStageWorkerGo,true);
    assert.equal(source.requiresSeparateProductionPermissionGo,true);
    for(const root of [source.stageRoot,source.productionRoot]){
      const index=await readFile(join(root,"apps/ulc-linz/worker/index.ts"),"utf8");
      const ui=await readFile(join(root,"apps/ulc-linz/worker/ui.ts"),"utf8");
      const youth=await readFile(join(root,"apps/ulc-linz/worker/u12-ui.ts"),"utf8");
      const metrics=await readFile(join(root,
        "apps/ulc-linz/worker/performance-metrics.ts"),"utf8");
      const plan=await readFile(join(root,
        "apps/ulc-linz/worker/training-plans-ui.ts"),"utf8");
      const options=await readFile(join(root,
        "apps/ulc-linz/worker/exercise-catalog-options-ui.ts"),"utf8");
      assert.ok(ui.includes("ULC_LINZ_P02_STAGE_CANDIDATE"));
      assert.ok(ui.includes("ULC_LINZ_P01_STAGE_CANDIDATE"));
      assert.ok(plan.includes("T52_INDIVIDUAL_TRAINING_SETS_V1"));
      assert.ok(plan.includes("cancelTrainingPlanAutoSave"));
      assert.ok(options.includes("data-exercise-options-edit-unit-submit"));
      assert.ok(index.includes("await flushSecurityEventsSafely(runtime)"));
      assert.ok(index.includes("await closeRuntimeSafely(runtime)"));
      if(root===source.stageRoot){
        assert.ok(ui.includes("ULC_LINZ_P03_STAGE_CANDIDATE"));
        assert.ok(ui.includes("ULC_LINZ_P04_STAGE_CANDIDATE"));
        assert.ok(ui.includes(P05_STAGE_MARKER));
        assert.ok(youth.includes("P05_SESSION_LAZY_BOOT"));
        assert.ok(youth.includes("function prepareU12View()"));
        assert.ok(youth.includes("async function saveU12Attendance()"));
        assert.ok(youth.includes("scheduleU12AutoSave()"));
        assert.ok(youth.includes("expectedRevision"));
        assert.ok(metrics.includes('"kindertraining-week"'));
        assert.ok(metrics.includes('"kindertraining-registration"'));
        assert.ok(metrics.includes('return "kids-session"'));
        assert.ok(metrics.includes("function recordStageTiming("));
        assert.ok(metrics.includes("function recordStageStatus("));
        assert.ok(index.includes("parseP04WeekSessionsQuery"));
        assert.ok(index.includes("ulcP03ServerTimingResponse"));
        assert.ok(index.includes("kindertrainingGroupAllowed(access,query.groupId)"));
      }else{
        assert.ok(!ui.includes(P05_STAGE_MARKER));
        assert.ok(!ui.includes("ULC_LINZ_P04_STAGE_CANDIDATE"));
        assert.ok(!ui.includes("ULC_LINZ_P03_STAGE_CANDIDATE"));
        assert.ok(!youth.includes("P05_SESSION_LAZY_BOOT"));
        assert.ok(!metrics.includes("kindertraining-week"));
        assert.ok(!index.includes("ulcP03ServerTimingResponse"));
        assert.ok(!index.includes("parseP04WeekSessionsQuery"));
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
        "test/p04-stage-week-batch.test.ts",
        "test/p05-lazy-youth.test.ts",
        "test/training-documentation-service.test.ts"],
    ]){
      const run=spawnSync("pnpm",args,{
        cwd:source.stageRoot,env:environment,stdio:"inherit",timeout:900_000,
      });
      assert.equal(run.status,0,"P05 Stage full Worker test failed: pnpm "+args.join(" "));
    }
  }finally{if(source)await cleanupP05StageCandidate(source);}
});
