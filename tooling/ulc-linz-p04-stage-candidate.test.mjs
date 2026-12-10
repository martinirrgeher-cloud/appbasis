import test from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {P04_REVISION,P04_STAGE_MARKER,graftP04StageUi,graftP04StageIndex,
  assembleP04StageCandidate,cleanupP04StageCandidate}
  from "./ulc-linz-p04-stage-candidate.mjs";

test("P04 refuses non-P03 generated source or missing old guarded route",()=>{
  assert.throws(()=>graftP04StageIndex("unsafe standalone worker"),
    /unexpected P03\/T54 protected Stage baseline/);
  assert.throws(()=>graftP04StageUi("unsafe standalone UI"),
    /expected P03 live browser bundle missing/);
});

test("P04 source-only composition preserves P03/T54 production worker, CAS and stage guards",async()=>{
  let source;
  try {
    source=await assembleP04StageCandidate({keepBuild:true});
    assert.equal(source.featureId,"ulc-p04a-kindertraining-week-batch");
    assert.equal(source.candidateRevision,P04_REVISION);
    assert.match(source.candidateDigest,/^[a-f0-9]{64}$/);
    assert.equal(source.databaseMigrations,0);
    assert.equal(source.providerWrites,0);
    assert.equal(source.deployApproved,false);
    assert.equal(source.requiresSeparateStageWorkerGo,true);
    assert.equal(source.requiresSeparateProductionPermissionGo,true);
    for(const root of [source.stageRoot,source.productionRoot]){
      const index=await readFile(join(root,"apps/ulc-linz/worker/index.ts"),"utf8");
      const ui=await readFile(join(root,"apps/ulc-linz/worker/ui.ts"),"utf8");
      const options=await readFile(join(root,
        "apps/ulc-linz/worker/exercise-catalog-options-ui.ts"),"utf8");
      const plan=await readFile(join(root,
        "apps/ulc-linz/worker/training-plans-ui.ts"),"utf8");
      assert.ok(ui.includes("ULC_LINZ_P02_STAGE_CANDIDATE"));
      assert.ok(ui.includes("ULC_LINZ_P01_STAGE_CANDIDATE"));
      assert.ok(plan.includes("T52_INDIVIDUAL_TRAINING_SETS_V1"));
      assert.ok(plan.includes("cancelTrainingPlanAutoSave"));
      assert.ok(options.includes("data-exercise-options-edit-unit-submit"));
      assert.ok(ui.includes("async function loadKindertrainingWeek("));
      assert.ok(index.includes("await flushSecurityEventsSafely(runtime)"));
      assert.ok(index.includes("await closeRuntimeSafely(runtime)"));
      assert.ok(index.includes("ulcP03ServerTimingResponse") ===
        (root===source.stageRoot));
      if(root===source.stageRoot){
        assert.ok(ui.includes(P04_STAGE_MARKER));
        assert.ok(ui.includes("ULC_LINZ_P03_STAGE_CANDIDATE"));
        assert.ok(index.includes("parseP04WeekSessionsQuery"));
        assert.ok(index.includes("kindertrainingWeekSessionsResponse"));
        assert.ok(index.includes('await authorizeKindertrainingRequest(request,runtime,url,"view")'));
        assert.ok(index.includes('kindertrainingGroupAllowed(access,query.groupId)'));
        assert.ok(index.includes("await Promise.allSettled(query.dates.map("));
        assert.ok(ui.includes("const legacyDailyRead"));
        assert.ok(ui.includes('if (error?.status === 401 || error?.status === 403) throw error;'));
        assert.ok(ui.includes("clearKindertrainingWeekAutosave()"));
        assert.ok(ui.includes("async function saveKindertrainingWeek("));
      }else{
        assert.ok(!ui.includes(P04_STAGE_MARKER));
        assert.ok(!ui.includes("ULC_LINZ_P03_STAGE_CANDIDATE"));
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
        "test/training-documentation-service.test.ts"],
    ]){
      const run=spawnSync("pnpm",args,{
        cwd:source.stageRoot,env:environment,stdio:"inherit",timeout:900_000,
      });
      assert.equal(run.status,0,"P04 Stage full Worker test failed: pnpm "+args.join(" "));
    }
  }finally{if(source)await cleanupP04StageCandidate(source);}
});
