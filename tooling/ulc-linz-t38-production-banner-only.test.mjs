import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {
  assembleUlcT38ProdBannerOnly,cleanupUlcT38ProdBannerOnly,
} from "./ulc-linz-t38-production-banner-only.mjs";

test("T38 Prod ONLY hides exact production banner without bringing T29 70-table code",async()=>{
  let p;
  try{
    p=await assembleUlcT38ProdBannerOnly({keepBuild:true});
    assert.equal(p.targetWorker,"appbasis-ulc-linz-production");
    assert.equal(p.sourceBase,"T23 live signed 69-table Worker");
    assert.equal(p.approvedSourceChanges,1);
    assert.equal(p.testsPatchedOnlyInsideTempRoot,1);
    assert.equal(p.appSourceUntouched,true);
    assert.equal(p.t29T38FullFeatureAdded,false);
    assert.equal(p.requires70TableSchema,false);
    assert.equal(p.stageOnlyPatchesApplied,0);
    assert.equal(p.databaseMigrations,0);
    assert.equal(p.providerWrites,0);
    assert.equal(p.deploymentApproved,false);
    assert.equal(p.requiresSeparateProductionGo,true);
    const indicator=await readFile(join(p.root,
      "apps/ulc-linz/worker/environment-indicator-ui.ts"),"utf8");
    const router=await readFile(join(p.root,
      "apps/ulc-linz/worker/index.ts"),"utf8");
    assert.match(indicator,/banner\.hidden = true;\n    link\.hidden = true;\n    return;/);
    assert.match(indicator,/label\.textContent = "TESTVERSION"/);
    assert.match(indicator,/label\.textContent = "NICHT PRODUKTIV"/);
    assert.doesNotMatch(indicator,/label\.textContent = "PRODUKTIV"/);
    assert.doesNotMatch(router,/exerciseCatalogOptionsHttpResponse/);
    await assert.rejects(readFile(join(p.root,
      "apps/ulc-linz/worker/exercise-catalog-single-sheet.ts")),
      /ENOENT/);
  }finally{if(p)await cleanupUlcT38ProdBannerOnly(p);}
});
test("T38 prod candidate does not grant arbitrary deletion and has no provider",async()=>{
  const proof=await assembleUlcT38ProdBannerOnly();
  assert.equal(proof.providerWrites,0);
  assert.equal(proof.requiresSeparateProductionGo,true);
  await assert.rejects(
    cleanupUlcT38ProdBannerOnly({root:process.cwd()}),
    /cleanup target must be exactly owned T38 prod candidate/);
  const s=await readFile("tooling/ulc-linz-t38-production-banner-only.mjs","utf8");
  assert.doesNotMatch(s,/wrangler deploy|psql|CLOUDFLARE_API_TOKEN|DATABASE_URL|secrets\./);
});
