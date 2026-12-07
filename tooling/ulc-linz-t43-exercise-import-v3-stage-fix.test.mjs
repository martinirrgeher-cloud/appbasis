import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import vm from "node:vm";
import {assembleUlcT38Source,cleanupUlcT38Source} from "./ulc-linz-t38-single-sheet-overlay.mjs";
import {patchT42ImportPreviewUi} from "./ulc-linz-t42-import-preview-ui-fix.mjs";
import {patchT43StageImportContractUi,applyT43StageImportContractUi} from "./ulc-linz-t43-exercise-import-v3-stage-fix.mjs";

const PATH="apps/ulc-linz/worker/exercise-catalog-ui.ts";
const V2='value.contractVersion !== "appbasis.exercise-catalog.exchange/v2"';
const V3='value.contractVersion !== "appbasis.exercise-catalog.exchange/v3"';

function validatorsFromUi(src){
  const first=src.indexOf("function isExerciseCatalogImportIssue(");
  const last=src.indexOf("function isExerciseCatalogImportResult(",first);
  assert.ok(first>0&&last>first);
  const sandbox={};
  vm.runInNewContext(src.slice(first,last)+"\nthis.validators={preview:isExerciseCatalogImportPreview,apply:isExerciseCatalogImportApplyEnvelope};",sandbox);
  return sandbox.validators;
}

test("T43: exact signed backend v3 contract, fixed Stage client, reject v2/invalid data",async()=>{
  let p;
  try {
    p=await assembleUlcT38Source({keepBuild:true});
    const original=await readFile(join(p.stageRoot,PATH),"utf8");
    const backend=await readFile(join(p.stageRoot,"apps/ulc-linz/worker/exercise-catalog-exchange.ts"),"utf8");
    assert.match(backend,/ULC_EXERCISE_CATALOG_EXCHANGE_VERSION =\s*"appbasis\.exercise-catalog\.exchange\/v3"/);
    assert.ok(original.includes(V2));
    const stageWithT42=patchT42ImportPreviewUi(original);
    const patched=patchT43StageImportContractUi(stageWithT42);
    assert.equal(patched.split(V2).length-1,0);
    assert.equal(patched.split(V3).length-1,1);
    assert.ok(patched.includes("T42_STAGE_IMPORT_PREVIEW_DIAGNOSTICS_V1"));
    assert.ok(patched.includes("CLIENT_CONTRACT"));
    assert.ok(patched.includes("isExerciseCatalogImportApplyEnvelope(payload?.apply)"));
    assert.equal(patched,stageWithT42.replace(V2,V3),
      "exactly one version literal changes; no validation bypass");
    assert.throws(()=>patchT43StageImportContractUi(stageWithT42.replace(V2,"")),
      /T43 STOP/);
    assert.throws(()=>patchT43StageImportContractUi(patched),/T43 STOP/);
    const oldValidator=validatorsFromUi(stageWithT42);
    const fixedValidator=validatorsFromUi(patched);
    const row={
      rowNumber:2,recordKey:"excel-zeile-2",sourceId:null,matchedExerciseId:null,
      action:"create",reason:"new",draft:{
        id:"",name:"TEST Übung",categoryKey:"test",equipment:[],videoUrls:[],
        groupIds:[],similarExerciseIds:[],parameters:[],isActive:true
      },issues:[]
    };
    const preview={contractVersion:"appbasis.exercise-catalog.exchange/v3",
      applyAvailable:false,summary:{rows:1,create:1,update:0,skip:0,errors:0,warnings:0},
      issues:[],rows:[row]};
    assert.equal(oldValidator.preview(preview),false,"reproduce actual HTTP-200 rejected v3");
    assert.equal(fixedValidator.preview(preview),true,"v3 accepted after exact patch");
    assert.equal(fixedValidator.preview({...preview,contractVersion:"appbasis.exercise-catalog.exchange/v2"}),false);
    assert.equal(fixedValidator.preview({...preview,rows:[{...row,draft:{...row.draft,equipment:"invalid"}}]}),false);
    const token="e6f3-v1."+"a".repeat(64);
    assert.equal(fixedValidator.apply({available:true,previewToken:token}),true);
    assert.equal(fixedValidator.apply({available:true,previewToken:"bad"}),false);
    const proof=await applyT43StageImportContractUi(p);
    assert.deepEqual(proof,{
      stageOnly:true,changedUiFiles:1,providerWrites:0,databaseWrites:0,
      productionUntouched:true,serverCodeUntouched:true,previewVersion:"v3",predecessor:"T42"
    });
    assert.equal(await readFile(join(p.stageRoot,PATH),"utf8"),patched);
    assert.equal(await readFile(join(p.productionRoot,PATH),"utf8"),original);
  }finally{if(p)await cleanupUlcT38Source(p);}
});

test("T43: separate operator-only isolated Stage deploy, no SQL/Prod mutation",async()=>{
  const workflow=await readFile(".github/workflows/ulc-linz-t43-stage-exercise-import-v3.yml","utf8");
  assert.match(workflow,/workflow_dispatch:/);
  assert.match(workflow,/DEPLOY-ULC-T43-STAGE-IMPORT-V3/);
  assert.ok(workflow.includes('test "$CONFIRMATION" = DEPLOY-ULC-T43-STAGE-IMPORT-V3'));
  assert.ok(!workflow.includes('test "$CONFIRMATION" = DEPLOY-ULC-T42-STAGE-IMPORT-DIAGNOSTICS'));
  assert.match(workflow,/expected_head_sha/);
  assert.match(workflow,/generated-preview-ulc-linz/);
  assert.match(workflow,/applyT43StageImportContractUi\(p\)/);
  assert.match(workflow,/--name appbasis-ulc-linz\s/);
  assert.match(workflow,/--dry-run --experimental-provision=false/);
  assert.match(workflow,/APPBASIS_BUILD_SHA","plain_text","0f4ba638301551f450c0d1d33480465e8b627034"/);
  assert.doesNotMatch(workflow,/--name appbasis-ulc-linz-production/);
  assert.doesNotMatch(workflow,/^  push:/m);
  assert.doesNotMatch(workflow,/\b(?:psql|DELETE FROM|DROP TABLE|neonctl)\b/i);
  assert.match(workflow,/test "\$GITHUB_RUN_ATTEMPT" = 1/);
  assert.match(workflow,/test "\$EXPECTED_HEAD_SHA" = "\$GITHUB_SHA"/);
});
