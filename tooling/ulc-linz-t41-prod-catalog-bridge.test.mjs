import test from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {
  assembleT41ProductionBridge,cleanupT41ProductionBridge,
} from "./ulc-linz-t41-prod-catalog-bridge.mjs";

function registered(){
  const p=spawnSync("git",["worktree","list","--porcelain"],{
    cwd:process.cwd(),encoding:"utf8",
  });
  assert.ifError(p.error);
  assert.equal(p.status,0);
  return p.stdout.split("\n").filter(x=>x.startsWith("worktree ")).sort();
}
test("T41 production bridge retains existing T40 features but blocks ALL catalog writes at 69 AND 70 schema",async()=>{
  const existing=registered();
  let p;
  try {
    p=await assembleT41ProductionBridge({keepBuild:true});
    assert.equal(p.targetWorker,"appbasis-ulc-linz-production");
    assert.equal(p.maintenanceRouterBlob,"983f3b227dbefe044d5c8dd540a4d53f09c44458");
    assert.equal(p.changedSourceFiles,4);
    assert.equal(p.stageOnlyGuardsApplied,0);
    assert.equal(p.catalogWritesBlocked,true);
    assert.equal(p.optionsNotYetEnabled,true);
    assert.equal(p.beforeAndAfterSchemaGuardCandidate,true);
    assert.equal(p.providerWrites,0);
    assert.equal(p.databaseMigrations,0);
    assert.equal(p.deployApproved,false);
    const router=await readFile(join(p.root,"apps/ulc-linz/worker/index.ts"),"utf8");
    assert.match(router,/url\.pathname\.startsWith\("\/api\/modules\/exercise-catalog\/"\)/);
    assert.match(router,/request\.method !== "GET"/);
    assert.match(router,/request\.method !== "HEAD"/);
    assert.match(router,/request\.method !== "OPTIONS"/);
    assert.match(router,/ULC_T31_CATALOG_WRITE_MAINTENANCE/);
    assert.match(router,/status: 503/);
    assert.match(router,/"retry-after": "300"/);
    const indicator=await readFile(join(p.root,
      "apps/ulc-linz/worker/environment-indicator-ui.ts"),"utf8");
    assert.match(indicator,/banner\.hidden = true;/);
    assert.doesNotMatch(indicator,/label\.textContent = "PRODUKTIV"/);
  }finally{
    if(p)await cleanupT41ProductionBridge(p);
    assert.deepEqual(registered(),existing);
  }
});
test("T41 bridge cleanup is restricted to builder-owned temporary root",async()=>{
  const existing=registered();
  const proof=await assembleT41ProductionBridge();
  assert.equal(proof.providerWrites,0);
  assert.equal(proof.catalogWritesBlocked,true);
  assert.equal(proof.root,undefined);
  assert.deepEqual(registered(),existing);
  await assert.rejects(cleanupT41ProductionBridge({root:process.cwd()}),
    /cleanup target must be exactly owned T38 prod candidate/);
});
test("T41 production bridge never talks to Neon/Cloudflare",async()=>{
  const code=await readFile("tooling/ulc-linz-t41-prod-catalog-bridge.mjs","utf8");
  assert.doesNotMatch(code,/CLOUDFLARE_API_TOKEN|DATABASE_URL|psql|wrangler deploy|workflow_dispatch|secrets\./);
  assert.match(code,/assembleUlcT38ProdBannerOnly/);
  assert.match(code,/assembleT31StageBridge/);
  assert.match(code,/assembleUlcT29DualFeature/);
});
