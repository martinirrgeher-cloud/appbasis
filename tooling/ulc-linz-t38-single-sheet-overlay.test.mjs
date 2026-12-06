import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {spawnSync} from "node:child_process";
import {join} from "node:path";
import {
  assembleUlcT38Source,cleanupUlcT38Source,
} from "./ulc-linz-t38-single-sheet-overlay.mjs";

function registered(){
  const p=spawnSync("git",["worktree","list","--porcelain"],{
    cwd:process.cwd(),encoding:"utf8",
  });
  assert.ifError(p.error);
  assert.equal(p.status,0);
  return new Set(p.stdout.split("\n").filter(x=>x.startsWith("worktree "))
    .map(x=>x.slice(9)));
}
test("T38 constructs one-sheet v4 Stage + Production after exact immutable T29 without provider writes",async()=>{
  const existing=registered();
  let p;
  try{
    p=await assembleUlcT38Source({keepBuild:true});
    assert.equal(p.featureId,"ulc-t38-single-sheet-xlsx-and-quiet-production");
    assert.equal(p.originalT29FeatureBlobs,16);
    assert.equal(p.stageOnlyGuardsVerified,4);
    assert.equal(p.changedSourceBlobs,4);
    assert.equal(p.newSourceBlobs,2);
    assert.equal(p.providerWrites,0);
    assert.equal(p.databaseMigrations,0);
    assert.equal(p.deployApproved,false);
    assert.equal(p.separateProductionGoRequired,true);
    assert.equal(p.separateStageGoRequired,true);
    const router=await readFile(join(p.stageRoot,"apps/ulc-linz/worker/index.ts"),"utf8");
    const importer=await readFile(join(p.stageRoot,"apps/ulc-linz/worker/exercise-catalog-import.ts"),"utf8");
    const indicator=await readFile(join(p.productionRoot,"apps/ulc-linz/worker/environment-indicator-ui.ts"),"utf8");
    const module=await readFile(join(p.stageRoot,"apps/ulc-linz/worker/exercise-catalog-single-sheet.ts"),"utf8");
    assert.match(router,/createUlcExerciseCatalogSingleSheetWorkbook\(catalog, mode\)/);
    assert.match(importer,/convertUlcSingleSheetWorkbookIfPresent\(incomingWorkbook, catalog\)/);
    assert.match(module,/createStoredXlsxZip/);
    assert.match(module,/type="list"/);
    assert.match(module,/convertRows/);
    assert.match(indicator,/banner\.hidden = true;\n    link\.hidden = true;\n    return;/);
    assert.match(indicator,/label\.textContent = "TESTVERSION"/);
    assert.match(indicator,/label\.textContent = "NICHT PRODUKTIV"/);
    assert.doesNotMatch(indicator,/label\.textContent = "PRODUKTIV"/);
    assert.ok(registered().has(p.stageRoot));
    assert.ok(registered().has(p.productionRoot));
  } finally{
    if(p)await cleanupUlcT38Source(p);
    assert.deepEqual(registered(),existing);
  }
});
test("T38 automatic worktree cleanup is correct and cannot remove arbitrary directories",async()=>{
  const before=registered();
  const proof=await assembleUlcT38Source();
  assert.equal(proof.providerWrites,0);
  assert.equal(proof.originalProtectedBaselineUntouched,true);
  assert.deepEqual(registered(),before);
  await assert.rejects(cleanupUlcT38Source({
    buildRoot:process.cwd(),stageRoot:join(process.cwd(),"preview"),
    productionRoot:join(process.cwd(),"production"),
  }),/cleanup target must be exactly owned T29 build/);
});
test("T38 source overlay does not include deploy, SQL or undocumented secrets",async()=>{
  const m=await readFile("tooling/ulc-linz-t38-single-sheet-overlay.mjs","utf8");
  assert.doesNotMatch(m,/secrets\.|CLOUDFLARE_API_TOKEN|DATABASE_URL|psql|wrangler deploy|workflow_dispatch/);
  assert.match(m,/assembleUlcT29DualFeature/);
  assert.match(m,/p\.stageOnlyGuardsVerified===4/);
  assert.match(m,/originalProtectedBaselineUntouched:true/);
  assert.match(m,/separateProductionGoRequired:true/);
  assert.match(m,/separateStageGoRequired:true/);
});
