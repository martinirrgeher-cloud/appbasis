import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import vm from "node:vm";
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

/**
 * Test the actual patched on-page JavaScript, not just its strings.
 * File bytes/cookies/tokens are intentionally never logged to the test output.
 */
test("Stage UI HTTP 200 response contract and non-JSON HTTP error handling",async()=>{
  let p;
  try {
    p=await assembleUlcT38Source({keepBuild:true});
    const uiSource=await readFile(join(p.stageRoot,"apps/ulc-linz/worker/exercise-catalog-ui.ts"),"utf8");
    const patched=patchT42ImportPreviewUi(uiSource);
    const begin=patched.indexOf("async function previewExerciseCatalogImportFile(file) {");
    const end=patched.indexOf("\n}\n\nfunction renderExerciseCatalogImportResult",begin);
    assert.ok(begin>=0&&end>begin,"exact UI import function exists once");
    const fnSource=patched.slice(begin,end+2);
    for(const trial of [
      {status:200,json:{preview:{summary:{rows:1}},apply:{available:true,previewToken:"e6f3-v1."+"a".repeat(64)}},expect:"success"},
      {status:200,json:{preview:undefined,apply:{}},expect:"CLIENT_CONTRACT"},
      {status:200,invalidJson:true,expect:"CLIENT_JSON"},
      {status:401,invalidJson:true,expect:"Anmeldung"},
      {status:403,invalidJson:true,expect:"Bearbeitungsberechtigung"},
      {status:413,invalidJson:true,expect:"5 MB"},
      {status:415,invalidJson:true,expect:"Dateiformat"},
      {status:500,invalidJson:true,expect:"SERVER_5XX"},
      {status:400,json:{error:{code:"INVALID_XLSX",message:"XLSX-Struktur ungültig."}},expect:"XLSX-Struktur ungültig."},
      {status:400,json:{error:{code:"INVALID_XLSX",message:"\u0000sensible Daten"}},expect:"Übungskatalog-Vertrag"}
    ]){
      const seen={messages:[],fetches:[],open:false,rendered:false};
      const sandbox={
        exerciseCatalogReady:true,exerciseCatalogCanEdit:true,exerciseCatalogBusy:false,
        exerciseCatalogImportPreviewData:null,exerciseCatalogImportPreviewToken:null,
        exerciseCatalogImportFileDraft:null,exerciseCatalogImportResultData:null,
        elements:{exerciseCatalogMessage:{},exerciseCatalogSuccess:{},exerciseCatalogImportApply:{disabled:true}},
        EXERCISE_CATALOG_IMPORT_MAX_FILE_BYTES:5242880,
        exerciseCatalogImportContentType:()=>"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        showMessage:(element,message)=>{if(element===sandbox.elements.exerciseCatalogMessage&&message)seen.messages.push(message);},
        setExerciseCatalogBusy:(busy)=>{sandbox.exerciseCatalogBusy=busy;},
        fetch:async (url,options)=>{
          seen.fetches.push({url,method:options.method});
          return {
            status:trial.status,ok:trial.status>=200&&trial.status<300,
            json:trial.invalidJson?async()=>{throw new SyntaxError("invalid JSON");}:async()=>trial.json,
          };
        },
        isExerciseCatalogImportPreview:(x)=>Boolean(x?.summary?.rows===1),
        isExerciseCatalogImportApplyEnvelope:(x)=>Boolean(x?.previewToken?.startsWith("e6f3-v1.")),
        renderExerciseCatalogImportPreview:()=>{seen.rendered=true;},
        setExerciseCatalogImportPreviewOpen:(b)=>{seen.open=b;},
      };
      vm.runInNewContext(fnSource+"\nthis.previewExerciseCatalogImportFile=previewExerciseCatalogImportFile;",sandbox);
      await sandbox.previewExerciseCatalogImportFile({name:"user-exercises.xlsx",size:1400});
      assert.equal(seen.fetches.length,1,"only one PREVIEW request");
      assert.equal(seen.fetches[0].method,"POST");
      assert.equal(seen.fetches[0].url,"/api/modules/exercise-catalog/import-preview");
      assert.equal(sandbox.exerciseCatalogBusy,false,"busy always cleared");
      if(trial.expect==="success"){
        assert.equal(seen.open,true);assert.equal(seen.rendered,true);
        assert.equal(seen.messages.length,0);
      }else{
        assert.equal(seen.open,false);assert.equal(seen.rendered,false);
        assert.equal(seen.messages.length,1);
        assert.ok(seen.messages[0].includes(trial.expect),trial.expect);
      }
    }
  }finally{if(p)await cleanupUlcT38Source(p);}
});
