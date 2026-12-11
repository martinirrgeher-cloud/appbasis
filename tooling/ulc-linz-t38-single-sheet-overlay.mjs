/**
 * T38 separate post-T29 source-only overlay. Historical protected Worker
 * source files in GitHub remain immutable. No SQL, Cloudflare or deployments.
 */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile,writeFile} from "node:fs/promises";
import {spawnSync} from "node:child_process";
import {join,resolve,sep} from "node:path";
import {
  assembleUlcT29DualFeature,cleanupUlcT29DualBuild,
} from "./ulc-linz-t29-dual-feature-source.mjs";

const ROOT="apps/ulc-linz/worker/";
const NEW="exercise-catalog-single-sheet.ts";
const paths=Object.freeze({
  router:ROOT+"index.ts",
  importer:ROOT+"exercise-catalog-import.ts",
  indicator:ROOT+"environment-indicator-ui.ts",
  indicatorTest:"apps/ulc-linz/test/environment-indicator-ui.test.ts",
});
const pinned=Object.freeze({
  router:"1e19ec68e58787440982b3df016b0c908e95d7a7",
  importer:"381f013a1af18b204f7a7257fcc87e35019b9fe3",
  indicator:"e475a15c40b5072a1db7eda6667d28ac2818b144",
  module:"a9edb54f266846af25bdf61b977ebb1e58a9895c",
  indicatorTest:"f213fca639a277471d93752944e5e8ce329c949f",
  singleSheetTest:"de926787c6ee20f1d970427be49ab8e7ddeedcac",
});
const sha=(data)=>{
  const bytes=Buffer.isBuffer(data)?data:Buffer.from(data);
  return createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex");
};
const ensure=(test,message)=>{if(!test)throw Error("ULC T38 overlay STOP: "+message);};
const exactly=(source,from,to,path)=>{
  ensure(source.split(from).length===2,"reviewed replacement ambiguous in "+path);
  return source.replace(from,to);
};
function changeRouter(source){
  source=exactly(source,'  createUlcExerciseCatalogWorkbook,\n',"",
    "T29 Worker router import");
  source=exactly(source,'} from "./exercise-catalog-exchange";',
    '} from "./exercise-catalog-exchange";\nimport { createUlcExerciseCatalogSingleSheetWorkbook } from "./exercise-catalog-single-sheet";',
    "T29 Worker router add v4 import");
  source=exactly(source,
    "const workbook = createUlcExerciseCatalogWorkbook(catalog, mode);",
    "const workbook = createUlcExerciseCatalogSingleSheetWorkbook(catalog, mode);",
    "T29 Worker XLSX endpoint");
  return source;
}
function changeImporter(source){
  source=exactly(source,'} from "@appbasis/xlsx";',
    '} from "@appbasis/xlsx";\nimport { convertUlcSingleSheetWorkbookIfPresent } from "./exercise-catalog-single-sheet";',
    "T29 Worker import v4 adapter");
  const replacement=[
    '  const incomingWorkbook = await readWorkbook(bytes);',
    '  let workbook: ReadonlyMap<string, readonly XlsxSheetRow[]>;',
    '  try {',
    '    workbook = convertUlcSingleSheetWorkbookIfPresent(incomingWorkbook, catalog);',
    '  } catch (error) {',
    '    throw new UlcExerciseCatalogImportFileError(',
    '      "INVALID_EXCHANGE_CONTRACT",',
    '      error instanceof Error ? error.message : "Die einblättrige Datei ist ungültig.",',
    '    );',
    '  }',
  ].join("\n");
  source=exactly(source,
    "        decodeDates: false,",
    "        decodeDates: false,\n        // 9 basics + 4*100 choice slots + 10*100 parameter fields\n        // + 9 same-sheet hidden dropdown source columns: <= 1418.\n        // Keep this a bounded XLSX reader cap, never unbounded.\n        maxColumnIndex: 1420,",
    "safe v4 maximum column count and hidden dropdown sources");
  source=exactly(source,"  const workbook = await readWorkbook(bytes);",
    replacement,"T29 Worker import preview");
  return source;
}
function changeIndicator(source){
  const old=[
    '  if (host === "appbasis-ulc-linz-production.martin-irrgeher.workers.dev") {',
    '    banner.dataset.mode = "production";',
    '    label.textContent = "PRODUKTIV";',
    '    message.textContent = "ULC Linz Echtbetrieb";',
    '    link.hidden = true;',
    '  } else if (host === "appbasis-ulc-linz.martin-irrgeher.workers.dev") {',
  ].join("\n");
  const next=[
    '  if (host === "appbasis-ulc-linz-production.martin-irrgeher.workers.dev") {',
    '    // The true production host needs no badge. Keep TESTVERSION and',
    '    // unknown-origin warnings (and their links) completely unchanged.',
    '    banner.hidden = true;',
    '    link.hidden = true;',
    '    return;',
    '  } else if (host === "appbasis-ulc-linz.martin-irrgeher.workers.dev") {',
  ].join("\n");
  return exactly(source,old,next,"canonical production indicator");
}
function changeIndicatorTest(source){
  source=exactly(source,
    ' it("shows a clear production marker only for the exact canonical host",()=>{',
    ' it("shows NO banner on the exact production host",()=>{',
    "canonical production banner test name");
  source=exactly(source,
    '  expect(x.banner.hidden).toBe(false);\n  expect(x.banner.dataset.mode).toBe("production");\n  expect(x.label.textContent).toBe("PRODUKTIV");',
    '  expect(x.banner.hidden).toBe(true);\n  expect(x.banner.dataset.mode).toBeUndefined();\n  expect(x.label.textContent).toBe("");',
    "canonical production banner assertions");
  return source;
}
const entries=Object.freeze([
  {path:paths.router,before:pinned.router,transform:changeRouter},
  {path:paths.importer,before:pinned.importer,transform:changeImporter},
  {path:paths.indicator,before:pinned.indicator,transform:changeIndicator},
  {path:paths.indicatorTest,before:pinned.indicatorTest,transform:changeIndicatorTest},
]);
export async function assembleUlcT38Source({keepBuild=false}={}){
  ensure(typeof keepBuild==="boolean","keepBuild is not boolean");
  const newFiles=[
    {source:ROOT+NEW,target:ROOT+NEW,blob:pinned.module},
    {source:"tooling/ulc-linz-t38-fixtures/exercise-catalog-single-sheet.test.ts",target:"apps/ulc-linz/test/exercise-catalog-single-sheet.test.ts",blob:pinned.singleSheetTest},
  ];
  // K03b: the signed T38 source is reconstructed from immutable, already
  // reviewed blob IDs, not the evolving canonical file in this checkout.
  // Never weaken the reviewed SHA-1/manifest checks or broaden filenames.
  const reviewedNewFiles=new Map();
  for(const entry of newFiles){
    ensure(/^[a-f0-9]{40}$/.test(entry.blob),"invalid pinned T38 Git blob");
    const saved=spawnSync("git",["cat-file","blob",entry.blob],
      {encoding:null,maxBuffer:4*1024*1024});
    ensure(!saved.error&&saved.status===0&&Buffer.isBuffer(saved.stdout)&&
      sha(saved.stdout)===entry.blob,
      "reviewed T38 module/test Git blob unavailable: "+entry.source);
    reviewedNewFiles.set(entry.source,saved.stdout);
  }
  const p=await assembleUlcT29DualFeature({keepBuild:true});
  let keep=false;
  try{
    ensure(p.changedSourceBlobs===14&&p.newSourceBlobs===2&&
      p.stageOnlyGuardsVerified===4&&p.wholeSourceParity===true&&
      p.databaseMigrations===0&&p.deployApproved===false,
      "exact reviewed T29 Stage/Prod source not reconstructed");
    for(const root of [p.stageRoot,p.productionRoot]){
      for(const entry of entries){
        const path=join(root,entry.path);
        const before=await readFile(path);
        ensure(sha(before)===entry.before,
          "T29 signed before-blob mismatch for "+entry.path);
        const next=entry.transform(before.toString("utf8"));
        ensure(next!==before.toString("utf8"),"no reviewed change in "+entry.path);
        await writeFile(path,next,{mode:0o644});
        ensure((await readFile(path,"utf8"))===next,
          "T38 post-patch readback mismatch for "+entry.path);
      }
      for(const entry of newFiles){
        const copied=join(root,entry.target);
        ensure(resolve(copied).startsWith(resolve(root)+sep),"copy escape attempt");
        await writeFile(copied,reviewedNewFiles.get(entry.source),{flag:"wx",mode:0o644});
        ensure(sha(await readFile(copied))===entry.blob,
          "T38 copy drift for "+entry.target);
      }
    }
    for(const entry of entries){
      assert.deepEqual(
        await readFile(join(p.stageRoot,entry.path)),
        await readFile(join(p.productionRoot,entry.path)),
        "T38 changed Stage and Production behavior inconsistently: "+entry.path,
      );
    }
    const proof=Object.freeze({
      featureId:"ulc-t38-single-sheet-xlsx-and-quiet-production",
      sourceBaseline:"T29 signed post-feature + T19 Stage guards",
      sourceModuleBlob:pinned.module,
      changedSourceBlobs:4,newSourceBlobs:2,
      originalT29FeatureBlobs:16,stageOnlyGuardsVerified:4,
      originalProtectedBaselineUntouched:true,
      separateStageGoRequired:true,separateProductionGoRequired:true,
      providerWrites:0,databaseMigrations:0,deployApproved:false,
    });
    keep=keepBuild;
    return keep?{...proof,buildRoot:p.buildRoot,stageRoot:p.stageRoot,productionRoot:p.productionRoot}:proof;
  }finally{
    if(!keep)await cleanupUlcT29DualBuild(p);
  }
}
export async function cleanupUlcT38Source(p){
  await cleanupUlcT29DualBuild(p);
}
