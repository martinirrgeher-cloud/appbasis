import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {
  PROD_BASE_VERSION,PREVIOUS_STAGE_BUILD,STAGE_CONFIRMATION,
  STAGE_RECOVERY,
} from "./ulc-linz-t49-stage-worker-release.mjs";
import {
  BASE_VERSION,STAGE_BUILD,CONFIRMATION,RECOVERY_ATTESTATION,
  normalizedBindings,trafficVersion,parseUpload,
} from "./ulc-linz-t49-production-worker-release.mjs";
import {assembleT48FilteredCatalogExport,cleanupT48FilteredCatalogExport}
  from "./ulc-linz-t48-filtered-export.mjs";
const stageUrl=new URL("./ulc-linz-t49-stage-worker-release.mjs",import.meta.url);
const prodUrl=new URL("./ulc-linz-t49-production-worker-release.mjs",import.meta.url);
const stage=await readFile(stageUrl,"utf8");
const prod=await readFile(prodUrl,"utf8");

test("T49 stages the same T48 signed Worker and pins the last known live versions",()=>{
  assert.equal(PROD_BASE_VERSION,"1abec3f1-5ca1-458c-b9d9-7940eae96aab");
  assert.equal(BASE_VERSION,PROD_BASE_VERSION);
  assert.equal(PREVIOUS_STAGE_BUILD,"866ec6d2e9a3505a1326dd28a7179edcdda69c8e");
  assert.equal(STAGE_BUILD,"SAME_MAIN_SHA_AFTER_T49_STAGE_DEPLOY");
  assert.equal(STAGE_CONFIRMATION,"DEPLOY-ULC-T49-STAGE-CATALOG-UI-WORKER-ONLY");
  assert.equal(CONFIRMATION,"DEPLOY-ULC-T49-PRODUCTION-CATALOG-UI-WORKER-ONLY");
  assert.equal(RECOVERY_ATTESTATION,"T41-ISOLATED-RECOVERY-REVIEWED");
  assert.match(STAGE_RECOVERY,/T33-snap-holy-dawn/);
  assert.match(stage,/assembleT48FilteredCatalogExport\(\{keepBuild:true\}\)/);
  assert.match(prod,/assembleT48FilteredCatalogExport\(\{keepBuild:true\}\)/);
  assert.doesNotMatch(prod,/assembleT45CatalogImportRepair/);
  assert.doesNotMatch(stage,/assembleT45CatalogImportRepair/);
});
test("Initial manual dispatch, exact main, no automatic retries and distinct environments",()=>{
  for(const s of [stage,prod]){
    assert.match(s,/GITHUB_EVENT_NAME==="workflow_dispatch"/);
    assert.match(s,/GITHUB_REF==="refs\/heads\/main"/);
    assert.match(s,/GITHUB_RUN_ATTEMPT==="1"/);
    assert.match(s,/GITHUB_SHA/);
    assert.match(s,/mainFence\(\)/);
    assert.match(s,/requires70TableSchema===true/);
    assert.match(s,/databaseMigrations===0/);
    assert.match(s,/providerWrites===0/);
    assert.match(s,/deployApproved===false/);
    assert.doesNotMatch(s,/\b(DROP TABLE|TRUNCATE|UPDATE public\.|DELETE FROM)\b/i);
  }
  assert.match(stage,/APPBASIS_DATABASE_URL/);
  assert.match(stage,/APPBASIS_SECURITY_LOG_DATABASE_URL/);
  assert.match(stage,/generated-preview-ulc-linz/);
  assert.match(stage,/appbasis_ulc_linz_preview/);
  assert.match(prod,/ULC_LINZ_PRODUCTION_DATABASE_URL/);
  assert.match(prod,/verifyT41EncryptedBackupJobs/);
  assert.match(prod,/originalAuth\(\)/);
  assert.match(prod,/appbasis-ulc-linz-production/);
});
test("Provider preflight checks versions, rights and bindings BEFORE uploads",()=>{
  assert.match(stage,/PROD_BASE_VERSION/);
  assert.match(stage,/PREVIOUS_STAGE_BUILD/);
  assert.match(stage,/original\?\.result\?\.resources\?\.bindings\?\.some/);
  assert.match(stage,/b\.text===PREVIOUS_STAGE_BUILD/);
  assert.doesNotMatch(stage,/hasBinding\(old,"APPBASIS_BUILD_SHA"/,
    "signed previous build must be checked on raw Cloudflare metadata");
  assert.match(stage,/hasBinding\(old,"BETTER_AUTH_SECRET","secret_text"\)/);
  assert.match(stage,/resolveUlcLinzD4PreviewHyperdrives/);
  assert.match(stage,/REPEATABLE READ, READ ONLY/);
  assert.match(stage,/table_count===70/);
  assert.match(stage,/has_table_privilege/);
  assert.match(stage,/await fence\(\)/);
  assert.match(stage,/cfg\.keep_vars===true/);
  assert.match(stage,/wrangler","deploy"/);
  assert.match(stage,/if\(name==="APPBASIS_BUILD_SHA"\)continue/);
  assert.match(prod,/await verifyFreshExistingBackup\(\)/);
  assert.match(prod,/live===BASE_VERSION/);
  assert.match(prod,/stageJs\.includes\("T48_FILTERED_XLSX_EXPORT_V1"\)/);
  assert.match(prod,/verifySameRunStageLivePass\(\)/);
  assert.match(prod,/GITHUB_RUN_ID/);
  assert.match(prod,/run\?\.head_sha===requireEnv\("GITHUB_SHA"\)/);
  assert.match(prod,/run\?\.run_attempt===1/);
  assert.match(prod,/stage\[0\]\.status==="completed"/);
  assert.match(prod,/stage\[0\]\.conclusion==="success"/);
  assert.match(prod,/stage\[0\]\.run_id===Number\(id\)/);
  assert.match(prod,/await mainFence\(\);await verifySameRunStageLivePass\(\)/);
  assert.match(prod,/await mainFence\(\);await verifySameRunStageLivePass\(\);\n  const old=await readState\(\)/);
  assert.match(prod,/actions\/runs\/.*jobs\?per_page=100&page=1/);
  assert.match(prod,/b\.text===requireEnv\("GITHUB_SHA"\)/);
  assert.match(prod,/const old=await fence\(\)/);
  assert.match(prod,/normalizedBindings\(await versionBindings\(PROD,version\)\)/);
  assert.match(prod,/wrangler","versions","upload"/);
  assert.match(prod,/wrangler","versions","deploy"/);
});
test("Only Stage worker gets Stage traffic; Production remains old until separate GO",()=>{
  assert.match(stage,/STAGE="appbasis-ulc-linz"/);
  assert.match(stage,/PROD="appbasis-ulc-linz-production"/);
  assert.match(stage,/const old=await fence\(\)/);
  assert.match(stage,/await deployment\(PROD\)===old\.prod/);
  assert.match(stage,/T46_ALPHABETISCHE_DROPDOWNS_V1/);
  assert.match(stage,/T47_CATALOG_DEPENDENT_FILTERS_V1/);
  assert.match(stage,/T48_FILTERED_XLSX_EXPORT_V1/);
  assert.match(prod,/T46_ALPHABETISCHE_DROPDOWNS_V1/);
  assert.match(prod,/T47_CATALOG_DEPENDENT_FILTERS_V1/);
  assert.match(prod,/T48_FILTERED_XLSX_EXPORT_V1/);
  assert.match(stage,/BETTER_AUTH_SECRET/);
  assert.match(prod,/BETTER_AUTH_SECRET/);
  assert.match(prod,/100%/);
});
test("Existing proven Wrangler parsers and binding checks still validate",()=>{
  assert.equal(parseUpload(JSON.stringify({
    type:"version-upload",version_id:"decd1245-24fb-454b-a91f-32c3f4fdc234",
  })),"decd1245-24fb-454b-a91f-32c3f4fdc234");
  assert.equal(trafficVersion({
    success:true,result:{deployments:[{versions:[
      {percentage:100,version_id:BASE_VERSION},
    ]}]},
  }),BASE_VERSION);
  assert.throws(()=>trafficVersion({success:true,
    result:{deployments:[{versions:[
      {percentage:50,version_id:"a"},{percentage:50,version_id:"b"},
    ]}]}}),/T49 STOP/);
  const old=normalizedBindings({success:true,result:{resources:{bindings:[
    {name:"HYPERDRIVE",type:"hyperdrive",id:"a"},
    {name:"BETTER_AUTH_SECRET",type:"secret_text"},
    {name:"APPBASIS_BASE_URL",type:"plain_text",text:"url"},
    {name:"APPBASIS_BUILD_SHA",type:"plain_text",text:"old"},
  ]}}});
  const newer=normalizedBindings({success:true,result:{resources:{bindings:[
    {name:"HYPERDRIVE",type:"hyperdrive",id:"a"},
    {name:"BETTER_AUTH_SECRET",type:"secret_text"},
    {name:"APPBASIS_BASE_URL",type:"plain_text",text:"url"},
    {name:"APPBASIS_BUILD_SHA",type:"plain_text",text:"new"},
  ]}}});
  assert.deepEqual(old,newer,"only build SHA is permitted to change");
});
test("Source-only signed T48 output preserves Stage/Production parity, rights and imports",async()=>{
  let source;
  try{
    source=await assembleT48FilteredCatalogExport({keepBuild:true});
    assert.equal(source.featureId,"ulc-t48-filtered-catalog-export");
    assert.equal(source.baseFeatureId,"ulc-t47-dependent-subcategory-and-material-filters");
    assert.equal(source.databaseMigrations,0);
    assert.equal(source.providerWrites,0);
    assert.equal(source.deployApproved,false);
    assert.equal(source.requires70TableSchema,true);
    const files=[
      "apps/ulc-linz/worker/ui.ts",
      "apps/ulc-linz/worker/exercise-catalog-ui.ts",
      "apps/ulc-linz/worker/exercise-catalog-single-sheet.ts",
      "apps/ulc-linz/worker/index.ts",
    ];
    for(const file of files){
      const a=await readFile(source.stageRoot+"/"+file,"utf8");
      const b=await readFile(source.productionRoot+"/"+file,"utf8");
      assert.equal(a,b,"Stage and Production must share same signed file "+file);
    }
    const ui=await readFile(source.productionRoot+"/apps/ulc-linz/worker/exercise-catalog-ui.ts","utf8");
    assert.match(ui,/T47_CATALOG_DEPENDENT_FILTERS_V1/);
    assert.match(ui,/T48_FILTERED_XLSX_EXPORT_V1/);
    assert.match(ui,/T42_STAGE_IMPORT_PREVIEW_DIAGNOSTICS_V1/);
    assert.match(ui,/appbasis\.exercise-catalog\.exchange\/v3/);
    assert.match(await readFile(source.productionRoot+"/apps/ulc-linz/worker/ui.ts","utf8"),
      /T46_ALPHABETISCHE_DROPDOWNS_V1/);
  }finally{if(source)await cleanupT48FilteredCatalogExport(source);}
});
