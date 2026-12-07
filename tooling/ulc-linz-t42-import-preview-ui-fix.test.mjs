import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {assembleUlcT38Source,cleanupUlcT38Source} from "./ulc-linz-t38-single-sheet-overlay.mjs";
import {patchT42ImportPreviewUi,applyT42StageImportUi} from "./ulc-linz-t42-import-preview-ui-fix.mjs";

test("T42 Stage-only diagnostics on exact signed T29+T38 worker, no validation bypass",async()=>{
  let p;
  try {
    p=await assembleUlcT38Source({keepBuild:true});
    const file="apps/ulc-linz/worker/exercise-catalog-ui.ts";
    const source=await readFile(join(p.stageRoot,file),"utf8");
    const production=await readFile(join(p.productionRoot,file),"utf8");
    assert.equal(source,production);
    const changed=patchT42ImportPreviewUi(source);
    assert.ok(changed.includes("T42_STAGE_IMPORT_PREVIEW_DIAGNOSTICS_V1"));
    assert.ok(changed.includes("isExerciseCatalogImportPreview(payload?.preview)"));
    assert.ok(changed.includes("isExerciseCatalogImportApplyEnvelope(payload?.apply)"));
    assert.ok(changed.includes("CLIENT_CONTRACT"));
    assert.ok(changed.includes("CLIENT_JSON"));
    assert.ok(changed.includes("INVALID_XLSX"));
    assert.ok(changed.includes("INVALID_EXCHANGE_CONTRACT"));
    assert.ok(changed.includes("response.status"));
    assert.ok(changed.includes("problem.status = response.status;"));
    // P2 regression: preserve failed HTTP status and prioritize before JSON error.
    const status403=changed.indexOf('error?.status === 403 ?');
    const status413=changed.indexOf('error?.status === 413 ||');
    const status5xx=changed.indexOf('error?.status >= 500 ?');
    const invalidJson=changed.indexOf('error?.code === "IMPORT_RESPONSE_NOT_JSON" ?');
    assert.ok(status403 > 0 && status403 < invalidJson);
    assert.ok(status413 > 0 && status413 < invalidJson);
    assert.ok(status5xx > 0 && status5xx < invalidJson);
    assert.ok(!changed.includes("String(error.code ||"));
    assert.ok(!changed.includes("console.log(payload)"));
    assert.throws(()=>patchT42ImportPreviewUi(changed),/signed T29.*drift/);
    const proof=await applyT42StageImportUi(p);
    assert.deepEqual(proof,{stageOnly:true,changedUiFiles:1,providerWrites:0,databaseWrites:0,productionUntouched:true});
    assert.equal(await readFile(join(p.stageRoot,file),"utf8"),changed);
    assert.equal(await readFile(join(p.productionRoot,file),"utf8"),production);
  } finally {if(p)await cleanupUlcT38Source(p);}
});
test("T42 workflow remains separate operator-only Stage deployment with no SQL/Prod mutation",async()=>{
  const yaml=await readFile(".github/workflows/ulc-linz-t42-stage-import-diagnostics.yml","utf8");
  assert.match(yaml,/workflow_dispatch:/);
  assert.match(yaml,/DEPLOY-ULC-T42-STAGE-IMPORT-DIAGNOSTICS/);
  assert.match(yaml,/generated-preview-ulc-linz/);
  assert.match(yaml,/applyT42StageImportUi\(p\)/);
  assert.match(yaml,/node --test --test-concurrency=1/);
  assert.match(yaml,/--name appbasis-ulc-linz\s/);
  assert.match(yaml,/--dry-run --experimental-provision=false/);
  assert.doesNotMatch(yaml,/--name appbasis-ulc-linz-production/);
  assert.doesNotMatch(yaml,/\b(?:psql|DELETE FROM|DROP TABLE|neonctl)\b/i);
  assert.doesNotMatch(yaml,/^  push:/m);
});
