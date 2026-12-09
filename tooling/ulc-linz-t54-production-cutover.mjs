/**
 * Source-only T54 Production cutover safety contract.
 *
 * Prod is live on the signed T51 Worker, 70 tables, schema-v2
 * (no set_details) and no option DELETE. Stage already runs signed T54/v3.
 *
 * NEVER apply the DELETE grant while a no-DELETE startup guard is live:
 * that would make every protected Production API return HTTP 500, exactly
 * as observed in the T54 Stage incident. A T51-compatible bridge Worker
 * accepts either DELETE state (but NEVER TRUNCATE), before the GRANT.
 *
 * This module performs ZERO provider requests, SQL or deployment writes.
 * Neither build outputs nor its decision object authorize publishing.
 */
import {createHash} from "node:crypto";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {
  assembleT51CompactExercises,cleanupT51CompactExercises,
} from "./ulc-linz-t51-compact-exercises.mjs";
import {assembleT54VocabularyCandidate}
  from "./ulc-linz-t54-option-overlay.mjs";
import {cleanupT52IndividualSets}
  from "./ulc-linz-t52-individual-sets.mjs";
import {canonicalUlcSourceDigest}
  from "./ulc-linz-release-candidate.mjs";

const PATH="apps/ulc-linz/worker/";
const NAMES=Object.freeze([
  "exercise-catalog-protected-runtime-readiness.ts",
  "training-block-verified-runtime-readiness.ts",
  "training-documentation-production-readiness.ts",
]);
const LEGACY="AND NOT has_table_privilege(current_user,'public.ulc_linz_exercise_option','DELETE,TRUNCATE')";
const DEL="AND has_table_privilege(current_user,'public.ulc_linz_exercise_option','DELETE')";
const NO_TRUNC="AND NOT has_table_privilege(current_user,'public.ulc_linz_exercise_option','TRUNCATE')";
const fail=reason=>{throw Error("ULC T54 PRODUCTION CUTOVER STOP: "+reason);};
const must=(ok,why)=>{if(!ok)fail(why);};
export const T54_PRODUCTION_GUARD_FILES=NAMES;

/**
 * Existing open T51 browser tabs do not retain the new setDetails property.
 * On a post-cutover update they could replace a v3 plan with a legacy payload
 * and silently erase ordered sets even when expectedRevision is current.
 *
 * Patch ONLY the final Production full Worker. The already signed T54 Stage
 * version and the compatible T51 Bridge must retain their exact prior bytes.
 * An old browser may still edit an all-legacy plan; it MUST be rejected if
 * the current plan has ANY ordered sets, including nested block exercises.
 * New Production UI supplies the explicit v3 client contract header.
 */
export function patchT54ProductionClientV3Contract(httpSource,uiSource){
  must(typeof httpSource==="string"&&typeof uiSource==="string",
    "full Production plan client/HTTP sources absent");
  must(httpSource.includes("async function trainingPlanUpdateBody(")&&
    uiSource.includes("T52_INDIVIDUAL_TRAINING_SETS_V1"),
    "not the reviewed T52/v3 backend and UI");
  const oldServer="    const plan = await runtime.trainingPlans.update(";
  const oldUi=[
    '              "/update",',
    "            {",
    '              method: "POST",',
    "              body: JSON.stringify({",
  ].join("\n");
  must(httpSource.split(oldServer).length===2&&
    uiSource.split(oldUi).length===2&&
    !httpSource.includes("ULC_T54_V3_CLIENT_CONTRACT_GUARD_V1")&&
    !uiSource.includes("X-ULC-Training-Plan-Contract"),
    "v3 client guard anchor missing, duplicate or previously patched");
  const guardedServer=[
    "    /* ULC_T54_V3_CLIENT_CONTRACT_GUARD_V1 */",
    "    const hasDetailedSets = current.revision.items.some((item) =>",
    '      item.kind === "exercise"',
    "        ? Array.isArray(item.setDetails) && item.setDetails.length > 0",
    "        : item.exercises.some((exercise) =>",
    "            Array.isArray(exercise.setDetails) && exercise.setDetails.length > 0,",
    "          ),",
    "    );",
    '    if (hasDetailedSets && request.headers.get("X-ULC-Training-Plan-Contract") !== "t52-v3") {',
    "      return privateJson({",
    "        error: {",
    '          code: "ULC_TRAINING_PLAN_CLIENT_UPDATE_REQUIRED",',
    '          message: "Diese App-Version ist veraltet. Bitte die Seite neu laden, bevor du den Plan speicherst.",',
    "        },",
    "      }, { status: 409 });",
    "    }",
    oldServer,
  ].join("\n");
  const guardedUi=[
    '              "/update",',
    "            {",
    '              method: "POST",',
    '              headers: { "X-ULC-Training-Plan-Contract": "t52-v3" },',
    "              body: JSON.stringify({",
  ].join("\n");
  return Object.freeze({
    httpSource:httpSource.replace(oldServer,guardedServer),
    uiSource:uiSource.replace(oldUi,guardedUi),
  });
}

/**
 * For the pre-grant bridge, retain the exact T51 (current production)
 * feature surface and remove ONLY the historical no-DELETE admission.
 * Keep TRUNCATE denied both before and after the GRANT.
 *
 * Final T54 Production must require DELETE AND deny TRUNCATE.
 * Isolated Stage guards remain byte-for-byte unchanged.
 */
export function patchT54ProductionReadiness(source,name,phase){
  must(typeof source==="string"&&NAMES.includes(name)&&
    ["bridge","final"].includes(phase),"invalid target/phase");
  const marker=name==="exercise-catalog-protected-runtime-readiness.ts"
    ? 'return assertProtectedCatalogReadiness(applicationSql, "production");'
    :name==="training-block-verified-runtime-readiness.ts"
      ? 'return assertVerifiedBlockUsageReadiness(applicationSql, "production");'
      : 'row?.database_name !== "neondb"';
  // Worker modules legitimately export both Preview and Production checks.
  // Their Preview functions must remain intact; require only the Production
  // function to exist, then replace exactly ONE signed shared SQL predicate.
  must(source.includes(marker),
    "the source lacks the independently reconstructed Production guard: "+name);
  const old=name==="training-documentation-production-readiness.ts"
    ? '"  '+LEGACY+'",'
    : LEGACY;
  const replacement=name==="training-documentation-production-readiness.ts"
    ? (phase==="bridge"
      ? '"  '+NO_TRUNC+'",'
      : '"  '+DEL+'",\n        "  '+NO_TRUNC+'",')
    : (phase==="bridge" ? NO_TRUNC : DEL+"\n            "+NO_TRUNC);
  must(source.split(old).length===2,
    "signed previous no-DELETE gate changed or duplicated: "+name);
  const updated=source.replace(old,replacement);
  must(!updated.includes(LEGACY)&&updated.includes(NO_TRUNC),
    "compatibility/final guard patch failed");
  if(phase==="bridge")must(!updated.includes(DEL),
    "bridge must not require DELETE before Production grant");
  else must(updated.includes(DEL),
    "final Production Worker must require DELETE after grant");
  return updated;
}


/**
 * The compatibility bridge deliberately preserves current T51 features.
 * It cannot read/write T52 set_details; therefore it is eligible only
 * BEFORE the final T54 Production version has been live. A rollback from
 * a T54/v3 writer to any T51-derived bridge risks silent loss of individual
 * sets on subsequent edit/duplicate, even though old rows remain.
 *
 * This gate is deliberately stricter than a row count: a read-only count
 * cannot reliably prove no in-flight writer exists. Use a forward-fix that
 * remains v3-aware after any final T54 activation.
 */
export function assertT54RollbackTarget({
  fromPhase,targetPhase,optionDeleteAllowed,finalEverActivated,
}={}){
  must(["legacy","bridge","final"].includes(fromPhase)&&
    ["legacy","bridge","final"].includes(targetPhase),
    "rollback identity/phase must be explicit");
  must(fromPhase==="bridge"&&targetPhase==="legacy"&&
    optionDeleteAllowed===false&&finalEverActivated===false,
    "T54 final-v3 or DELETE grant cannot roll back to T51 legacy; preserve individual sets");
  // This is only a source-contract admission, not permission to move
  // Production traffic. A signed manual operator GO remains mandatory.
  return Object.freeze({allowedOnlyAfterIndependentReadback:true,writesApproved:false});
}

export const T54_PRODUCTION_NEXT=Object.freeze({
  EXPAND_SCHEMA:"APPROVE_PRODUCTION_SCHEMA_EXPAND",
  DEPLOY_BRIDGE:"APPROVE_PRODUCTION_BRIDGE_WORKER",
  GRANT_DELETE:"APPROVE_PRODUCTION_OPTION_DELETE",
  DEPLOY_FINAL:"APPROVE_FINAL_T54_PRODUCTION_WORKER",
  DONE:"PRODUCTION_T54_COMPLETE",
});

/**
 * Read-only inventory from the actual Production application role.
 * Strict ordering makes it impossible to authorize a DELETE grant on the
 * historical no-DELETE T51 Production Worker.
 *
 * stageEvidenceValid / backupValid MUST come from independently verified
 * signed GitHub/Cloudflare/K2 evidence. Caller must not fabricate them.
 */
export function classifyT54ProductionCutover(row,{
  workerPhase,stageEvidenceValid,backupValid,
}={}){
  must(stageEvidenceValid===true,"signed live T54 Stage evidence missing");
  must(backupValid===true,"fresh origin-pinned encrypted Production backup missing");
  must(row&&typeof row==="object"&&!Array.isArray(row),"Production SQL inventory missing");
  must(row.database_name==="neondb"&&row.role_name==="ulc_linz_application"&&
    row.table_count===70&&
    Number.isInteger(row.options_count)&&row.options_count>=1&&
    Number.isInteger(row.plan_item_count)&&row.plan_item_count>=0,
    "unexpected Production DB, app role, schema or row totals");
  must(row.sel===true&&row.ins===true&&row.upd===true&&
    row.trunc===false&&typeof row.del==="boolean",
    "option privileges invalid or TRUNCATE unexpectedly allowed");
  must(["legacy","bridge","final"].includes(workerPhase),
    "current Worker phase must be independently attested");
  const version2=row.set_details_column_count===0&&row.set_details_check_count===0;
  const version3=row.set_details_column_count===1&&row.set_details_check_count===1&&
    row.set_read===true&&row.set_insert===true&&row.set_update===true;
  must(version2||version3,
    "partial/unverified training-plans schema-v3: STOP before any mutation");
  const schema=version3?"v3":"v2";
  let next;
  if(workerPhase==="legacy"&&row.del===false){
    next=version2?T54_PRODUCTION_NEXT.EXPAND_SCHEMA
      :T54_PRODUCTION_NEXT.DEPLOY_BRIDGE;
  }else if(workerPhase==="bridge"&&version3){
    next=row.del?T54_PRODUCTION_NEXT.DEPLOY_FINAL
      :T54_PRODUCTION_NEXT.GRANT_DELETE;
  }else if(workerPhase==="final"&&version3&&row.del===true){
    next=T54_PRODUCTION_NEXT.DONE;
  }else{
    fail("unsafe phase/grant/schema combination: NEVER grant DELETE to the legacy Worker");
  }
  return Object.freeze({
    schema,workerPhase,optionDeleteAllowed:row.del,
    optionTruncateDenied:true,next,
    writesApproved:false,providerMutations:0,
  });
}

/**
 * Builds two independent, disposable production candidates. The bridge
 * is the T51 live feature set with a tolerant no-TRUNCATE-only startup gate;
 * the final source is the exact reviewed T54 stage feature set plus a
 * Production-specific strict DELETE/no-TRUNCATE readiness guard.
 *
 * The *original* T54 stage signed digest is returned for matching the
 * Stage-only successful Recovery receipt. Stage bytes are NOT patched.
 */
export async function assembleT54ProductionCutoverSources({keepBuild=false}={}){
  must(typeof keepBuild==="boolean","invalid build mode");
  let bridge=null,final=null,retained=false;
  try{
    bridge=await assembleT51CompactExercises({keepBuild:true});
    must(bridge.featureId==="ulc-t51-compact-plan-block-parameters"&&
      bridge.databaseMigrations===0&&bridge.providerWrites===0&&
      bridge.requires70TableSchema===true&&bridge.deployApproved===false,
      "bridge must start from signed T51 Production source");
    final=await assembleT54VocabularyCandidate({keepBuild:true});
    must(final.featureId==="ulc-t54-option-lifecycle-and-units"&&
      final.requiresTrainingPlanSchemaVersion===3&&
      final.databaseMigrations===0&&final.providerWrites===0&&
      final.deployApproved===false,
      "final candidate must start from signed T54/v3 source");
    const stageOriginalSourceDigest=await canonicalUlcSourceDigest(
      final.stageRoot,"");
    const t54SignedStageCandidateDigest=final.candidateDigest;
    for(const [item,phase] of [[bridge,"bridge"],[final,"final"]]){
      for(const name of NAMES){
        const target=join(item.productionRoot,PATH+name);
        await writeFile(target,patchT54ProductionReadiness(
          await readFile(target,"utf8"),name,phase),{mode:0o644});
      }
    }
    // Production-only stale-browser protection, never touch signed Stage.
    const finalHttp=join(final.productionRoot,PATH+"training-plans-http.ts");
    const finalUi=join(final.productionRoot,PATH+"training-plans-ui.ts");
    const v3=patchT54ProductionClientV3Contract(
      await readFile(finalHttp,"utf8"),await readFile(finalUi,"utf8"));
    await writeFile(finalHttp,v3.httpSource,{mode:0o644});
    await writeFile(finalUi,v3.uiSource,{mode:0o644});
    const bridgeDigest=await canonicalUlcSourceDigest(
      bridge.productionRoot,"");
    const finalDigest=await canonicalUlcSourceDigest(
      final.productionRoot,"");
    const releaseDigest=createHash("sha256")
      .update("ulc-t54-production-two-worker-no-outage-cutover-v1\0")
      .update(t54SignedStageCandidateDigest).update("\0")
      .update(stageOriginalSourceDigest).update("\0")
      .update(bridgeDigest).update("\0")
      .update(finalDigest).digest("hex");
    must(bridgeDigest!==finalDigest&&/^[a-f0-9]{64}$/.test(releaseDigest),
      "bridge and final source must differ, or unsigned");
    const proof=Object.freeze({
      featureId:"ulc-t54-production-transition-from-signed-t51",
      candidateRevision:"ulc-t54-prod-two-phase-bridge-final-v1",
      t54SignedStageCandidateDigest,
      stageOriginalSourceDigest,bridgeDigest,finalDigest,releaseDigest,
      requires70TableSchema:true,requiresTrainingPlanSchemaVersion:3,
      proposedDatabaseMigrations:1,
      requiresProductionSchemaGo:true,requiresProductionPermissionGo:true,
      requiresProductionWorkerGo:true,
      databaseMigrations:0,providerWrites:0,deployApproved:false,
    });
    retained=keepBuild;
    return keepBuild?{bridge,final,...proof}:proof;
  }finally{
    if(!retained){
      if(final)await cleanupT52IndividualSets(final);
      if(bridge)await cleanupT51CompactExercises(bridge);
    }
  }
}

export async function cleanupT54ProductionCutoverSources(result){
  must(result&&result.bridge&&result.final&&
    result.bridge.buildRoot!==result.final.buildRoot,
    "only independently owned T54 cutover worktrees may be cleaned");
  await cleanupT52IndividualSets(result.final);
  await cleanupT51CompactExercises(result.bridge);
}
