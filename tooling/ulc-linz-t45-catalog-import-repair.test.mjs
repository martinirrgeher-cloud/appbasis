import test from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {
  T45_XLSX_BASE_BLOB,T45_XLSX_REVIEWED_BLOB,
  assembleT45CatalogImportRepair,cleanupT45CatalogImportRepair,
} from "./ulc-linz-t45-catalog-import-repair.mjs";

function worktrees(){
  const p=spawnSync("git",["worktree","list","--porcelain"],{encoding:"utf8"});
  assert.ifError(p.error);
  assert.equal(p.status,0);
  return p.stdout.split("\n").filter(x=>x.startsWith("worktree ")).sort();
}
test("T45 shared import parser and EXACT same Stage-proven v3 diagnostics, without DB/Provider effects",async()=>{
  const existing=worktrees();
  let owned;
  try{
    owned=await assembleT45CatalogImportRepair({keepBuild:true});
    assert.equal(owned.featureId,"ulc-t45-catalog-import-repair");
    assert.equal(owned.base,"signed T41 FULL production 70-table candidate");
    assert.equal(owned.stageAndProductionImportPreviewContract,"v3");
    assert.equal(owned.safeErrorDiagnostics,"T42 Stage-proven");
    assert.equal(owned.xlsxReaderBeforeBlob,T45_XLSX_BASE_BLOB);
    assert.equal(owned.xlsxReaderAfterBlob,T45_XLSX_REVIEWED_BLOB);
    assert.equal(owned.providerWrites,0);
    assert.equal(owned.databaseMigrations,0);
    assert.equal(owned.deployApproved,false);
    assert.equal(owned.requires70TableSchema,true);
    assert.equal(owned.requiresSeparateProductionWorkerGo,true);
    const uiPath="apps/ulc-linz/worker/exercise-catalog-ui.ts";
    const xlsxPath="packages/xlsx/src/index.ts";
    const prod=await readFile(join(owned.productionRoot,uiPath),"utf8");
    const stage=await readFile(join(owned.stageRoot,uiPath),"utf8");
    assert.equal(stage,prod);
    assert.match(prod,/T42_STAGE_IMPORT_PREVIEW_DIAGNOSTICS_V1/);
    assert.match(prod,/value\.contractVersion !== "appbasis\.exercise-catalog\.exchange\/v3"/);
    assert.match(prod,/CLIENT_CONTRACT/);
    assert.match(prod,/isExerciseCatalogImportApplyEnvelope\(payload\?\.apply\)/);
    assert.match(prod,/safeMessage/);
    const prodReader=await readFile(join(owned.productionRoot,xlsxPath),"utf8");
    const stageReader=await readFile(join(owned.stageRoot,xlsxPath),"utf8");
    assert.equal(stageReader,prodReader);
    assert.match(prodReader,/normalizeSpreadsheetMlElementPrefixes/);
    assert.match(prodReader,/Widersprüchliche XML-Namensräume/);
    assert.doesNotMatch(prod,/label\.textContent = "PRODUKTIV"/);
  }finally{
    if(owned)await cleanupT45CatalogImportRepair(owned);
    assert.deepEqual(worktrees(),existing,"isolated historical worktrees leaked");
  }
});
test("T45 default is pure and closed on source drift",async()=>{
  const existing=worktrees();
  const proof=await assembleT45CatalogImportRepair();
  assert.equal(proof.featureId,"ulc-t45-catalog-import-repair");
  assert.equal(proof.providerWrites,0);
  assert.equal(proof.databaseMigrations,0);
  assert.equal(proof.buildRoot,undefined);
  assert.deepEqual(worktrees(),existing);
  const source=await readFile("tooling/ulc-linz-t45-catalog-import-repair.mjs","utf8");
  assert.doesNotMatch(source,/\bfetch\s*\(|\bpsql\b|neonctl|wrangler versions deploy|wrangler versions upload|CLOUDFLARE_API_TOKEN|DATABASE_URL|secrets\./);
});
