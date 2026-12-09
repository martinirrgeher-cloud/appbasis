import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {
  T54_PRODUCTION_NEXT,patchT54ProductionReadiness,
  patchT54ProductionClientV3Contract,
  classifyT54ProductionCutover,assembleT54ProductionCutoverSources,
  cleanupT54ProductionCutoverSources,assertT54RollbackTarget,
} from "./ulc-linz-t54-production-cutover.mjs";

const LEGACY="AND NOT has_table_privilege(current_user,'public.ulc_linz_exercise_option','DELETE,TRUNCATE')";
const DEL="AND has_table_privilege(current_user,'public.ulc_linz_exercise_option','DELETE')";
const NO_TRUNC="AND NOT has_table_privilege(current_user,'public.ulc_linz_exercise_option','TRUNCATE')";
const base={
  database_name:"neondb",role_name:"ulc_linz_application",table_count:70,
  options_count:14,plan_item_count:55,
  set_details_column_count:0,set_details_check_count:0,
  sel:true,ins:true,upd:true,del:false,trunc:false,
  set_read:false,set_insert:false,set_update:false,
};
const approved={stageEvidenceValid:true,backupValid:true};
const select=(row,phase)=>classifyT54ProductionCutover(row,{
  ...approved,workerPhase:phase,
});
function expectStop(fn,reason){
  assert.throws(fn,/ULC T54 PRODUCTION CUTOVER STOP:/,reason);
}

test("actual Production 70-table/v2, no DELETE -> expand schema first",()=>{
  const result=select(base,"legacy");
  assert.equal(result.schema,"v2");
  assert.equal(result.next,T54_PRODUCTION_NEXT.EXPAND_SCHEMA);
  assert.equal(result.writesApproved,false);
  assert.equal(result.providerMutations,0);
});
test("after the expand-only T52 migration, deploy a T51 compatibility Worker before DELETE",()=>{
  const expanded={...base,set_details_column_count:1,
    set_details_check_count:1,set_read:true,set_insert:true,set_update:true};
  assert.equal(select(expanded,"legacy").next,
    T54_PRODUCTION_NEXT.DEPLOY_BRIDGE);
  assert.equal(select(expanded,"bridge").next,
    T54_PRODUCTION_NEXT.GRANT_DELETE);
  const granted={...expanded,del:true};
  expectStop(()=>select(granted,"legacy"),"legacy must never be exposed to DELETE");
  assert.equal(select(granted,"bridge").next,
    T54_PRODUCTION_NEXT.DEPLOY_FINAL);
  assert.equal(select(granted,"final").next,
    T54_PRODUCTION_NEXT.DONE);
  expectStop(()=>select(expanded,"final"),"final refuses missing DELETE");
  expectStop(()=>select(base,"bridge"),"bridge refuses missing schema");
});
test("every Production inventory or evidence drift fails closed",()=>{
  for(const [field,value] of [
    ["database_name","appbasis_ulc_linz_preview"],
    ["role_name","appbasis_ulc_linz_preview_application"],
    ["table_count",69],["options_count",0],["plan_item_count",-1],
    ["sel",false],["ins",false],["upd",false],
    ["trunc",true],["del","false"],
    ["set_details_column_count",2],["set_details_check_count",1],
    ["set_details_column_count",1],["set_details_check_count",2],
  ]){
    expectStop(()=>select({...base,[field]:value},"legacy"),field);
  }
  expectStop(()=>classifyT54ProductionCutover(base,{
    ...approved,workerPhase:"legacy",stageEvidenceValid:false,
  }),"unsigned stage");
  expectStop(()=>classifyT54ProductionCutover(base,{
    ...approved,workerPhase:"legacy",backupValid:false,
  }),"no recent K2 backup");
  expectStop(()=>select(base,"unknown"),"unknown Worker version");
  const expanded={...base,set_details_column_count:1,set_details_check_count:1,
    set_read:true,set_insert:true,set_update:false};
  expectStop(()=>select(expanded,"legacy"),"incomplete v3 app-column grant");
});
test("the bridge accepts DELETE grant without dropping TRUNCATE restriction; final requires DELETE",()=>{
  const targets=[
    ["exercise-catalog-protected-runtime-readiness.ts",
      'return assertProtectedCatalogReadiness(applicationSql, "production");'],
    ["training-block-verified-runtime-readiness.ts",
      'return assertVerifiedBlockUsageReadiness(applicationSql, "production");'],
    ["training-documentation-production-readiness.ts",
      'row?.database_name !== "neondb"'],
  ];
  for(const [name,marker] of targets){
    const isDoc=name.startsWith("training-documentation-");
    const old=isDoc?'"  '+LEGACY+'",':LEGACY;
    const source=marker+"\n"+old+"\n"+
      "row?.public_tables === 70 && row?.t29_option_schema_ready === true";
    const bridge=patchT54ProductionReadiness(source,name,"bridge");
    const final=patchT54ProductionReadiness(source,name,"final");
    assert.ok(bridge.includes(NO_TRUNC),name);
    assert.ok(!bridge.includes(DEL),name);
    assert.ok(!bridge.includes(LEGACY),name);
    assert.ok(final.includes(NO_TRUNC)&&final.includes(DEL),name);
    assert.ok(!final.includes(LEGACY),name);
    assert.ok(bridge.includes(marker)&&final.includes(marker),name);
    for(const text of [bridge,final])
      expectStop(()=>patchT54ProductionReadiness(text,name,"final"),
        "cannot patch twice");
    expectStop(()=>patchT54ProductionReadiness(
      source.replace("production","preview").replace("neondb","appbasis_ulc_linz_preview"),
      name,"bridge"),"do not touch Stage guards");
  }
  expectStop(()=>patchT54ProductionReadiness(LEGACY,"unknown.ts","bridge"),
    "no arbitrary app files");
});
test("the only existing v3 proposal is expand-only and T54 grant is separate",async()=>{
  const schema=await readFile("apps/ulc-linz/proposals/t52-training-plan-individual-sets.sql","utf8");
  const option=await readFile("apps/ulc-linz/proposals/t54/migrations/option-delete-privilege.sql","utf8");
  assert.match(schema,/ADD COLUMN set_details jsonb/);
  assert.match(schema,/ADD CONSTRAINT appbasis_training_plan_set_details_valid/);
  assert.match(schema,/set_details IS NULL THEN true/);
  assert.match(schema,/not an active module migration or release instruction/i);
  assert.match(option,/GRANT DELETE ON TABLE public\.ulc_linz_exercise_option/);
  assert.match(option,/DELETE privilege already exists; investigate before rerun/);
  for(const sql of [schema,option]){
    assert.doesNotMatch(sql,/\bDROP\s+(?:TABLE|COLUMN|SCHEMA|CONSTRAINT)\b/i);
    assert.doesNotMatch(sql,/\bTRUNCATE\s+(?:TABLE\s+)?public\./i);
  }
  const doc=await readFile("docs/ULC-LINZ-T54-PRODUCTION-CUTOVER.md","utf8");
  for(const term of [
    "T51", "T52", "T54", "Schema-Expand", "Kompatibilitäts-Worker",
    "DELETE", "TRUNCATE", "Backup", "Rollback", "GO",
  ])assert.ok(doc.includes(term),"missing cutover rationale "+term);
});
test("full signed T51 bridge + T54 final sources build in independent disposable trees; Stage unchanged",async()=>{
  const result=await assembleT54ProductionCutoverSources({keepBuild:true});
  try {
    const rel="apps/ulc-linz/worker/";
    const read=async(root,name)=>readFile(join(root,rel+name),"utf8");
    const finalHttp=await read(result.final.productionRoot,"training-plans-http.ts");
    const finalUi=await read(result.final.productionRoot,"training-plans-ui.ts");
    const stageHttp=await read(result.final.stageRoot,"training-plans-http.ts");
    const bridgeHttp=await read(result.bridge.productionRoot,"training-plans-http.ts");
    const bridgeUi=await read(result.bridge.productionRoot,"training-plans-ui.ts");
    assert.match(finalHttp,/ULC_T54_V3_CLIENT_CONTRACT_GUARD_V1/);
    assert.match(finalHttp,/item\\.exercises\\.some/);
    assert.match(finalHttp,/ULC_TRAINING_PLAN_CLIENT_UPDATE_REQUIRED/);
    assert.match(finalHttp,/headers\\.get\\("X-ULC-Training-Plan-Contract"\\)/);
    assert.match(finalUi,/headers: \\{ "X-ULC-Training-Plan-Contract": "t52-v3" \\}/);
    for(const old of [stageHttp,bridgeHttp,bridgeUi]){
      assert.doesNotMatch(old,/ULC_T54_V3_CLIENT_CONTRACT_GUARD_V1|X-ULC-Training-Plan-Contract/,
        "never patch previously signed Stage or compatible T51 Bridge source");
    }
  }finally{await cleanupT54ProductionCutoverSources(result);}
  assert.equal(result.featureId,
    "ulc-t54-production-transition-from-signed-t51");
  assert.match(result.t54SignedStageCandidateDigest,/^[a-f0-9]{64}$/);
  assert.match(result.bridgeDigest,/^[a-f0-9]{64}$/);
  assert.match(result.finalDigest,/^[a-f0-9]{64}$/);
  assert.match(result.releaseDigest,/^[a-f0-9]{64}$/);
  assert.notEqual(result.bridgeDigest,result.finalDigest);
  assert.equal(result.databaseMigrations,0);
  assert.equal(result.providerWrites,0);
  assert.equal(result.deployApproved,false);
  assert.equal(result.requiresProductionSchemaGo,true);
  assert.equal(result.requiresProductionPermissionGo,true);
  assert.equal(result.requiresProductionWorkerGo,true);
});


test("stale T51 open-tab update is rejected before v3 details can be erased",()=>{
  const http=[
    "async function trainingPlanUpdateBody() {}",
    "    const plan = await runtime.trainingPlans.update(",
  ].join("\n");
  const ui=[
    "/* T52_INDIVIDUAL_TRAINING_SETS_V1 */",
    '              "/update",',
    "            {",
    '              method: "POST",',
    "              body: JSON.stringify({",
  ].join("\n");
  const proof=patchT54ProductionClientV3Contract(http,ui);
  assert.match(proof.httpSource,/current\.revision\.items\.some/);
  assert.match(proof.httpSource,/item\.kind === "exercise"/);
  assert.match(proof.httpSource,/Array\.isArray\(item\.setDetails\)/);
  assert.match(proof.httpSource,/item\.exercises\.some/);
  assert.match(proof.httpSource,/Array\.isArray\(exercise\.setDetails\)/);
  assert.match(proof.httpSource,/request\.headers\.get\("X-ULC-Training-Plan-Contract"\) !== "t52-v3"/);
  assert.match(proof.httpSource,/ULC_TRAINING_PLAN_CLIENT_UPDATE_REQUIRED/);
  assert.match(proof.httpSource,/\{ status: 409 \}/);
  assert.match(proof.uiSource,/headers: \{ "X-ULC-Training-Plan-Contract": "t52-v3" \}/);
  expectStop(()=>patchT54ProductionClientV3Contract(proof.httpSource,proof.uiSource),
    "do not double-patch");
  expectStop(()=>patchT54ProductionClientV3Contract(
    http.replace("trainingPlanUpdateBody","unknown"),ui),
    "refuse unrelated handler");
  expectStop(()=>patchT54ProductionClientV3Contract(
    http,ui.replace("T52_INDIVIDUAL_TRAINING_SETS_V1","T51")),
    "refuse legacy client without ordered sets");
  expectStop(()=>patchT54ProductionClientV3Contract(
    http,ui.replace('              "/update",','              "/copy",')),
    "must guard only the exact existing plan update");
});

test("never roll a v3 final Worker back to a T51-derived bridge; preserve set_details",()=>{
  for(const fromPhase of ["final","legacy"]){
    for(const targetPhase of ["legacy","bridge","final"]){
      expectStop(()=>assertT54RollbackTarget({fromPhase,targetPhase}),
        "bridge cannot interpret T52 individual sets");
    }
  }
  expectStop(()=>assertT54RollbackTarget({fromPhase:"final",targetPhase:"bridge",
    historicalIndividualSets:0}),"row count is not a write-fence");
  expectStop(()=>assertT54RollbackTarget({fromPhase:"bridge",targetPhase:"unknown"}),
    "unrecognized rollback target");
  for(const opt of [
    {optionDeleteAllowed:true,finalEverActivated:false},
    {optionDeleteAllowed:false,finalEverActivated:true},
    {optionDeleteAllowed:false,finalEverActivated:undefined},
    {optionDeleteAllowed:undefined,finalEverActivated:false},
  ])expectStop(()=>assertT54RollbackTarget({
    fromPhase:"bridge",targetPhase:"legacy",...opt,
  }),"do not return to legacy after grant or final activation");
  const limited=assertT54RollbackTarget({fromPhase:"bridge",targetPhase:"legacy",
    optionDeleteAllowed:false,finalEverActivated:false});
  assert.equal(limited.allowedOnlyAfterIndependentReadback,true);
  assert.equal(limited.writesApproved,false);
});
