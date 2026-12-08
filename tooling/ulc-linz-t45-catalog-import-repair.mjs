/**
 * T45 – source-only 70-table import repair for ULC Linz.
 * Exactly the already-reviewed T41 FULL Worker, plus the same T43 Stage
 * preview diagnostics (T42 + v3) and the namespace-safe shared XLSX reader.
 * No Provider access, database changes or Worker upload.
 */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {
  assembleT41CatalogCandidate,cleanupT41CatalogCandidate,
} from "./ulc-linz-t41-prod-catalog-candidate.mjs";
import {patchT42ImportPreviewUi} from "./ulc-linz-t42-import-preview-ui-fix.mjs";
import {patchT43StageImportContractUi} from "./ulc-linz-t43-exercise-import-v3-stage-fix.mjs";

export const T45_XLSX_BASE_BLOB="b4ac67d9fde3c67acbbbbd1df24e3176851bdddc";
export const T45_XLSX_REVIEWED_BLOB="92b08cf1dad08f2ea95b2b5e5cca9f244ac7f8a6";
export const T45_SIGNED_T29_UI_BLOB="2674ef507fa13c5ab66dbedcf6a84e2ee5bfec60";
const XLSX="packages/xlsx/src/index.ts";
const UI="apps/ulc-linz/worker/exercise-catalog-ui.ts";
const V2='value.contractVersion !== "appbasis.exercise-catalog.exchange/v2"';
const V3='value.contractVersion !== "appbasis.exercise-catalog.exchange/v3"';
const blob=raw=>{
  const data=Buffer.isBuffer(raw)?raw:Buffer.from(raw,"utf8");
  return createHash("sha1").update("blob "+data.length+"\0").update(data).digest("hex");
};
const must=(condition,message)=>{
  if(!condition)throw Error("T45 source-only STOP: "+message);
};
export async function assembleT45CatalogImportRepair({keepBuild=false}={}){
  must(typeof keepBuild==="boolean","invalid keepBuild flag");
  let source,retained=false;
  try{
    source=await assembleT41CatalogCandidate({keepBuild:true});
    must(source.featureId==="ulc-t41-catalog-prod-candidate"&&
      source.productionImportPreviewContract==="v3"&&
      source.requires70TableSchema===true&&source.migrationExecuted===false&&
      source.providerWrites===0&&source.deployApproved===false,
      "unreviewed source candidate or original T41 cutover drift");

    const reviewed=await readFile(XLSX);
    must(blob(reviewed)===T45_XLSX_REVIEWED_BLOB,
      "new XLSX parser is not the reviewed source");
    const stageUi=await readFile(join(source.stageRoot,UI),"utf8");
    const prodUi=await readFile(join(source.productionRoot,UI),"utf8");
    must(blob(stageUi)===T45_SIGNED_T29_UI_BLOB &&
      stageUi.split(V2).length===2 &&
      prodUi.split(V3).length===2 &&
      stageUi===prodUi.replace(V3,V2),
      "stage/prod UI not exactly signed T29 plus T44 v3 contract");

    // Reuse verbatim the already live, Stage-proven T42 error diagnostics and
    // T43 v3 contract; never change auth, import apply token, XLSX data or API.
    const diagnosed=patchT43StageImportContractUi(
      patchT42ImportPreviewUi(stageUi));
    must(diagnosed.includes("T42_STAGE_IMPORT_PREVIEW_DIAGNOSTICS_V1")&&
      diagnosed.split(V3).length===2&&
      diagnosed.includes("error.safeMessage")&&
      diagnosed.includes("isExerciseCatalogImportApplyEnvelope(payload?.apply)"),
      "Stage-proven safe import diagnostics or token gate missing");
    for(const root of [source.stageRoot,source.productionRoot]){
      const packagePath=join(root,XLSX);
      const old=await readFile(packagePath);
      must(blob(old)===T45_XLSX_BASE_BLOB,
        "historical shared XLSX package is not the reviewed T41 live baseline");
      await writeFile(packagePath,reviewed,{mode:0o644});
      await writeFile(join(root,UI),diagnosed,{mode:0o644});
      must(blob(await readFile(packagePath))===T45_XLSX_REVIEWED_BLOB&&
        await readFile(join(root,UI),"utf8")===diagnosed,
        "isolated Stage/Production readback failed");
    }
    assert.equal(await readFile(join(source.stageRoot,UI),"utf8"),
      await readFile(join(source.productionRoot,UI),"utf8"));
    const proof=Object.freeze({
      featureId:"ulc-t45-catalog-import-repair",
      base:"signed T41 FULL production 70-table candidate",
      stageAndProductionImportPreviewContract:"v3",
      safeErrorDiagnostics:"T42 Stage-proven",
      xlsxReaderBeforeBlob:T45_XLSX_BASE_BLOB,
      xlsxReaderAfterBlob:T45_XLSX_REVIEWED_BLOB,
      changedApplicationUiFilesPerTarget:1,
      changedSharedXlsxFilesPerTarget:1,
      databaseMigrations:0,providerWrites:0,deployApproved:false,
      requires70TableSchema:true,
      requiresSeparateStageWorkerGo:true,
      requiresSeparateProductionWorkerGo:true,
    });
    retained=keepBuild;
    return keepBuild?{...source,...proof}:proof;
  }finally{
    if(source&&!retained)await cleanupT41CatalogCandidate(source);
  }
}
export async function cleanupT45CatalogImportRepair(source){
  await cleanupT41CatalogCandidate(source);
}
if(process.argv[1]&&import.meta.url===new URL("file://"+process.argv[1]).href){
  process.stdout.write(JSON.stringify(await assembleT45CatalogImportRepair())+"\n");
}
