/**
 * T41 source-only candidate for the *future* guarded catalog production release.
 * Deliberately has NO Provider credentials, SQL connection or deployment side effects.
 * Constructs the signed T23 production baseline + T29 options + T38 single-sheet,
 * preserves the already deployed quiet PROD indicator and all historical features.
 */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {patchT44ProductionImportPreviewV3} from "./ulc-linz-t44-production-import-v3-compat.mjs";
import {
  assembleUlcT38Source,cleanupUlcT38Source,
} from "./ulc-linz-t38-single-sheet-overlay.mjs";

export const T41_SQL_PATH="tooling/ulc-linz-t29-exercise-options-migration.sql";
export const T41_SQL_BLOB="0b0a26eeae159cc576af298ba04eefad01d6d9ce";
const PREFIX="apps/ulc-linz/worker/";
const gitBlob=bytes=>createHash("sha1").update("blob "+bytes.length+"\0")
  .update(bytes).digest("hex");
function must(ok,message){if(!ok)throw Error("T41 source-only STOP: "+message);}

/** Pure check: never executes the migration and fails closed on source drift. */
export function verifyT41PinnedMigration(sql){
  must(typeof sql==="string"&&gitBlob(Buffer.from(sql,"utf8"))===T41_SQL_BLOB,
    "signed T29 schema migration changed");
  must((sql.match(/^BEGIN;$/gm)||[]).length===1 &&
    (sql.match(/^COMMIT;$/gm)||[]).length===1,
    "migration must be one transaction");
  must(sql.includes("CREATE TABLE IF NOT EXISTS public.ulc_linz_exercise_option") &&
    sql.includes("CREATE UNIQUE INDEX IF NOT EXISTS ulc_linz_exercise_option_active_label_uq") &&
    sql.includes("CHECK (kind IN ('category','subcategory','material','parameter'))") &&
    sql.includes("DROP CONSTRAINT IF EXISTS ulc_linz_exercise_catalog_item_category_check") &&
    sql.includes("DROP CONSTRAINT IF EXISTS ulc_linz_exercise_parameter_key_check"),
    "unrecognized migration contracts");
  must(!/\bDROP TABLE\b|\bTRUNCATE\b|\bDELETE FROM\b/i.test(sql),
    "destructive SQL not permitted in production catalog candidate");
  return {migrationBlob:T41_SQL_BLOB,transactional:true,providerWrites:0};
}

const read=(root,name)=>readFile(join(root,PREFIX+name),"utf8");
/**
 * Builds a temporary candidate; caller owns its cleanup only when keepBuild=true.
 * This is a build proof, NOT a production deployment or schema approval.
 */
export async function assembleT41CatalogCandidate({keepBuild=false}={}){
  must(typeof keepBuild==="boolean","invalid keepBuild argument");
  const sql=await readFile(T41_SQL_PATH,"utf8");
  const migration=verifyT41PinnedMigration(sql);
  let p,retained=false;
  try{
    p=await assembleUlcT38Source({keepBuild:true});
    must(p.featureId==="ulc-t38-single-sheet-xlsx-and-quiet-production" &&
      p.originalT29FeatureBlobs===16 && p.stageOnlyGuardsVerified===4 &&
      p.changedSourceBlobs===4 && p.newSourceBlobs===2 &&
      p.originalProtectedBaselineUntouched===true &&
      p.providerWrites===0 && p.databaseMigrations===0 &&
      p.deployApproved===false && p.separateProductionGoRequired===true,
      "candidate is not the signed protected T29/T38 dual-source Worker");
    // T44: reproduce the exact Stage-proven T43 v3 preview contract in the
    // isolated future FULL Production worker, never in the current live worker.
    // The source is signed and the entire apply/token/backend logic is unchanged.
    const uiFile="exercise-catalog-ui.ts";
    const baselineUi=await read(p.productionRoot,uiFile);
    const stageBaselineUi=await read(p.stageRoot,uiFile);
    must(baselineUi===stageBaselineUi,"T44 signed Stage/Production UI baseline differs");
    const backendSource=await read(p.productionRoot,"exercise-catalog-exchange.ts");
    const fullUi=patchT44ProductionImportPreviewV3(baselineUi,backendSource);
    await writeFile(join(p.productionRoot,PREFIX+uiFile),fullUi,{mode:0o644});
    must(await read(p.productionRoot,uiFile)===fullUi &&
      await read(p.stageRoot,uiFile)===stageBaselineUi,
      "T44 Production-only v3 compatibility readback or Stage isolation failed");
    const [indicator,router,importer,options,optionUi,xlsx,prodReadiness,stageReadiness]=
      await Promise.all([
        read(p.productionRoot,"environment-indicator-ui.ts"),
        read(p.productionRoot,"index.ts"),
        read(p.productionRoot,"exercise-catalog-import.ts"),
        read(p.productionRoot,"exercise-catalog-options.ts"),
        read(p.productionRoot,"exercise-catalog-options-ui.ts"),
        read(p.productionRoot,"exercise-catalog-single-sheet.ts"),
        read(p.productionRoot,"exercise-catalog-protected-runtime-readiness.ts"),
        read(p.stageRoot,"exercise-catalog-protected-runtime-readiness.ts"),
      ]);
    must(indicator.includes('banner.hidden = true;') &&
      indicator.includes('label.textContent = "TESTVERSION"') &&
      !indicator.includes('label.textContent = "PRODUKTIV"'),
      "quiet live PROD banner or Stage badge regressed");
    must(router.includes("createUlcExerciseCatalogSingleSheetWorkbook(catalog, mode)") &&
      importer.includes("convertUlcSingleSheetWorkbookIfPresent(incomingWorkbook, catalog)") &&
      xlsx.includes("createStoredXlsxZip") && xlsx.includes("convertRows"),
      "v4 one-sheet preview/import/export integration missing");
    must(options.includes('"category" | "subcategory" | "material" | "parameter"') &&
      options.includes("expectedRevision") &&
      options.includes("EXERCISE_OPTION_CONFLICT") &&
      optionUi.includes('data-exercise-options-source='),
      "organization-scoped dynamically editable vocabulary not present");
    must(prodReadiness!==stageReadiness,
      "Stage-only protected runtime guard accidentally leaked into production");
    assert.notEqual(p.productionRoot,p.stageRoot);
    const proof=Object.freeze({
      featureId:"ulc-t41-catalog-prod-candidate",
      baseline:"signed T23 + T29 options + T38 single-sheet + Stage-proven T43 v3 preview contract",
      productionIndicator:"hidden",
      stageIndicator:"TESTVERSION",
      sourceGuards:4,sourceOverlays:21,
      productionImportPreviewContract:"v3",
      requires70TableSchema:true,
      migrationBlob:migration.migrationBlob,
      migrationExecuted:false,providerWrites:0,
      deployApproved:false,
      requiresSeparateProductionDbGo:true,
      requiresSeparateProductionWorkerGo:true,
    });
    retained=keepBuild;
    return keepBuild?{...proof,buildRoot:p.buildRoot,stageRoot:p.stageRoot,
      productionRoot:p.productionRoot}:proof;
  }finally{
    if(p&&!retained)await cleanupUlcT38Source(p);
  }
}
export async function cleanupT41CatalogCandidate(p){
  must(p&&typeof p.buildRoot==="string"&&typeof p.stageRoot==="string"&&
    typeof p.productionRoot==="string","missing proof-owned source paths");
  await cleanupUlcT38Source(p);
}
if(process.argv[1]&&import.meta.url===new URL("file://"+process.argv[1]).href){
  const proof=await assembleT41CatalogCandidate();
  process.stdout.write(JSON.stringify(proof)+"\n");
}
