import test from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import vm from "node:vm";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {
  T41_SQL_PATH,T41_SQL_BLOB,verifyT41PinnedMigration,
  assembleT41CatalogCandidate,cleanupT41CatalogCandidate,
} from "./ulc-linz-t41-prod-catalog-candidate.mjs";
import {patchT44ProductionImportPreviewV3} from "./ulc-linz-t44-production-import-v3-compat.mjs";

function worktrees(){
  const p=spawnSync("git",["worktree","list","--porcelain"],{
    encoding:"utf8",cwd:process.cwd(),
  });
  assert.ifError(p.error);
  assert.equal(p.status,0);
  return p.stdout.split("\n").filter(x=>x.startsWith("worktree ")).sort();
}
test("T41 uses unchanged signed single-transaction 69-to-70 migration and rejects drift",async()=>{
  const sql=await readFile(T41_SQL_PATH,"utf8");
  const proof=verifyT41PinnedMigration(sql);
  assert.equal(proof.migrationBlob,T41_SQL_BLOB);
  assert.equal(proof.transactional,true);
  assert.equal(proof.providerWrites,0);
  assert.throws(()=>verifyT41PinnedMigration(sql.replace("COMMIT;","ROLLBACK;")),
    /migration changed/);
  assert.throws(()=>verifyT41PinnedMigration(sql+"\nDELETE FROM public.foo;"),
    /migration changed/);
});
test("T41 constructs protected full Prod candidate, not Stage worker; always cleans worktrees",async()=>{
  const existing=worktrees();
  let p;
  try {
    p=await assembleT41CatalogCandidate({keepBuild:true});
    assert.equal(p.featureId,"ulc-t41-catalog-prod-candidate");
    assert.equal(p.sourceGuards,4);
    assert.equal(p.sourceOverlays,21);
    assert.equal(p.productionImportPreviewContract,"v3");
    assert.equal(p.requires70TableSchema,true);
    assert.equal(p.migrationExecuted,false);
    assert.equal(p.providerWrites,0);
    assert.equal(p.deployApproved,false);
    assert.equal(p.requiresSeparateProductionDbGo,true);
    assert.equal(p.requiresSeparateProductionWorkerGo,true);
    assert.notEqual(p.stageRoot,p.productionRoot);
    const indicator=await readFile(join(p.productionRoot,
      "apps/ulc-linz/worker/environment-indicator-ui.ts"),"utf8");
    const stageIndicator=await readFile(join(p.stageRoot,
      "apps/ulc-linz/worker/environment-indicator-ui.ts"),"utf8");
    assert.equal(indicator,stageIndicator,
      "Stage and Prod must only differ in exact 4 approved runtime guards");
    assert.match(indicator,/banner\.hidden = true;/);
    assert.doesNotMatch(indicator,/label\.textContent = "PRODUKTIV"/);
    const options=await readFile(join(p.productionRoot,
      "apps/ulc-linz/worker/exercise-catalog-options.ts"),"utf8");
    assert.match(options,/expectedRevision/);
    assert.match(options,/EXERCISE_OPTION_CONFLICT/);
    const uiPath="apps/ulc-linz/worker/exercise-catalog-ui.ts";
    const backendPath="apps/ulc-linz/worker/exercise-catalog-exchange.ts";
    const stageUi=await readFile(join(p.stageRoot,uiPath),"utf8");
    const prodUi=await readFile(join(p.productionRoot,uiPath),"utf8");
    const backend=await readFile(join(p.productionRoot,backendPath),"utf8");
    const before='value.contractVersion !== "appbasis.exercise-catalog.exchange/v2"';
    const after='value.contractVersion !== "appbasis.exercise-catalog.exchange/v3"';
    assert.equal(prodUi,stageUi.replace(before,after),
      "T41 FULL candidate must contain only the exact Stage-proven T43 version fix");
    assert.equal(stageUi.split(before).length-1,1);
    assert.equal(prodUi.split(after).length-1,1);
    assert.throws(()=>patchT44ProductionImportPreviewV3(prodUi,backend),
      /signed pre-T43/,"accidental double patch forbidden");
    assert.throws(()=>patchT44ProductionImportPreviewV3(stageUi,backend+"\\n"),
      /Backend contract is not the exact signed/);
    const validator=(src)=>{
      const first=src.indexOf("function isExerciseCatalogImportIssue(");
      const last=src.indexOf("function isExerciseCatalogImportResult(",first);
      assert.ok(first>0&&last>first);
      const sandbox={};
      vm.runInNewContext(src.slice(first,last)+
        "\\nthis.preview=isExerciseCatalogImportPreview;"+
        "this.apply=isExerciseCatalogImportApplyEnvelope;",sandbox);
      return sandbox;
    };
    const previous=validator(stageUi),production=validator(prodUi);
    const token="e6f3-v1."+"a".repeat(64);
    const exercise={
      rowNumber:2,recordKey:"test-t44",sourceId:null,matchedExerciseId:null,
      action:"create",reason:"new",issues:[],draft:{
        id:"",name:"TEST T44",categoryKey:"warmup",equipment:[],videoUrls:[],
        groupIds:[],similarExerciseIds:[],parameters:[],isActive:true
      }
    };
    const preview={contractVersion:"appbasis.exercise-catalog.exchange/v3",
      applyAvailable:false,summary:{rows:1,create:1,update:0,skip:0,errors:0,warnings:0},
      issues:[],rows:[exercise]};
    assert.equal(previous.preview(preview),false,"reproduce prior Production candidate bug");
    assert.equal(production.preview(preview),true,"v3 import preview accepted");
    assert.equal(production.preview({...preview,contractVersion:"appbasis.exercise-catalog.exchange/v2"}),false);
    assert.equal(production.preview({...preview,rows:[{...exercise,draft:{...exercise.draft,equipment:"bad"}}]}),false);
    assert.equal(production.apply({available:true,previewToken:token}),true);
    assert.equal(production.apply({available:true,previewToken:"bad"}),false);
    assert.equal(backend.includes('"appbasis.exercise-catalog.exchange/v3"'),true);
  }finally{
    if(p)await cleanupT41CatalogCandidate(p);
    assert.deepEqual(worktrees(),existing,"temporary source worktrees leaked");
  }
});
test("T41 default source proof is read-only and keeps entire production catalog candidate isolated",async()=>{
  const existing=worktrees();
  const proof=await assembleT41CatalogCandidate();
  assert.equal(proof.productionIndicator,"hidden");
  assert.equal(proof.stageIndicator,"TESTVERSION");
  assert.equal(proof.migrationExecuted,false);
  assert.equal(proof.providerWrites,0);
  assert.equal(proof.deployApproved,false);
  assert.equal(proof.buildRoot,undefined);
  assert.deepEqual(worktrees(),existing);
  await assert.rejects(cleanupT41CatalogCandidate({
    buildRoot:process.cwd(),stageRoot:join(process.cwd(),"preview"),
    productionRoot:join(process.cwd(),"production"),
  }),/cleanup target must be exactly owned T29 build/);
});
test("T41 source proof contains no remote writes or secret names",async()=>{
  const src=await readFile("tooling/ulc-linz-t41-prod-catalog-candidate.mjs","utf8");
  assert.doesNotMatch(src,/\bfetch\s*\(|\bpsql\b|neonctl|wrangler versions deploy|wrangler versions upload|CLOUDFLARE_API_TOKEN|DATABASE_URL|secrets\./);
  assert.match(src,/assembleUlcT38Source/);
  assert.match(src,/verifyT41PinnedMigration/);
  assert.match(src,/requiresSeparateProductionDbGo:true/);
});
