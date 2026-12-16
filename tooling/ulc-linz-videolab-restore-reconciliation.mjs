import { createHash } from "node:crypto";
import { ulcRestoreIntegritySql } from "./ulc-linz-k2-backup-plan.mjs";

// Offline operator utility, not called from any Worker, live request or workflow.
// It does not open a database connection, authorize a restore, or promote one.
// The operator must independently verify a newer authoritative source, separate
// endpoints, and keep both source and quarantined target frozen until review.
const HEX=/^[a-f0-9]{64}$/;
const MAX_KEYS=100000;
const BLOCK="VideoLab restore reconciliation blocked";

export async function reconcileVideoLabStatisticsRestore(source,target,controls) {
  if (!controls || controls.authoritativeNewerSourceVerified!==true ||
      controls.sourceEndpointDistinct!==true || controls.sourceWritesFrozen!==true ||
      controls.targetWritesFrozen!==true || controls.quarantineUnrouted!==true ||
      source===target) throw new Error(BLOCK+": isolation or authority unproven");
  const test=controls.kind==="disposable-postgres-test";
  if (!test && controls.kind!=="isolated-restore-review") throw new Error(BLOCK+": invalid mode");
  const sourceName=test ? /^ulc_k2_integrity_source_[a-f0-9]{12}$/ : /^neondb$/;
  const targetName=test ? /^ulc_k2_integrity_[a-f0-9]{12}$/ : /^ulc_linz_k2_restore_quarantine$/;

  // Read only; the transaction snapshot stays consistent. No raw deletion keys
  // are written to logs or returned to the calling operator.
  const snapshot=await source.begin(async tx=>{
    await tx.unsafe("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY");
    const identity=await tx.unsafe("SELECT current_database() AS database_name, current_setting('transaction_read_only') AS read_only");
    if (identity.length!==1 || !sourceName.test(identity[0]?.database_name||"") || identity[0]?.read_only!=="on")
      throw new Error(BLOCK+": unexpected authoritative database");
    await assertSchema(tx);
    const rows=await tx.unsafe("SELECT encode(measurement_key,'hex') AS key FROM public.ulc_linz_video_statistic_deleted ORDER BY measurement_key LIMIT 100001");
    const keys=rows.map(row=>row.key);
    if(keys.length>MAX_KEYS || keys.some(k=>typeof k!=="string"||!HEX.test(k)) || new Set(keys).size!==keys.length)
      throw new Error(BLOCK+": invalid or oversized authoritative inventory");
    return {databaseName:identity[0].database_name,keys};
  });

  // One transaction: lock against any target writers, retain any existing
  // markers, insert all missing newer markers, physically erase matching
  // restored measurements, and check the entire result before commit.
  const result=await target.begin(async tx=>{
    const identity=await tx.unsafe("SELECT current_database() AS database_name");
    const name=identity[0]?.database_name;
    if(identity.length!==1 || typeof name!=="string" || !targetName.test(name) || name===snapshot.databaseName)
      throw new Error(BLOCK+": target is not a dedicated quarantine");
    await tx.unsafe("LOCK TABLE public.ulc_linz_video_measurement, public.ulc_linz_video_statistic_deleted IN SHARE ROW EXCLUSIVE MODE");
    await assertSchema(tx);
    for(let i=0;i<snapshot.keys.length;i+=500){
      const keys=JSON.stringify(snapshot.keys.slice(i,i+500));
      await tx.unsafe("INSERT INTO public.ulc_linz_video_statistic_deleted(measurement_key) SELECT decode(k,'hex') FROM jsonb_array_elements_text($1::jsonb) AS a(k) ON CONFLICT DO NOTHING",[keys]);
      const rows=await tx.unsafe("SELECT count(*)::int AS missing FROM jsonb_array_elements_text($1::jsonb) AS a(k) WHERE NOT EXISTS (SELECT 1 FROM public.ulc_linz_video_statistic_deleted d WHERE d.measurement_key=decode(a.k,'hex'))",[keys]);
      if(rows[0]?.missing!==0)throw new Error(BLOCK+": incomplete replay");
    }
    const erased=await tx.unsafe("WITH removed AS (DELETE FROM public.ulc_linz_video_measurement m USING public.ulc_linz_video_statistic_deleted d WHERE d.measurement_key=pg_catalog.sha256(pg_catalog.convert_to(m.organization_id || pg_catalog.chr(31) || m.id,'UTF8')) RETURNING 1) SELECT count(*)::int AS erased FROM removed");
    const residual=await tx.unsafe("SELECT count(*)::int AS residual FROM public.ulc_linz_video_measurement m JOIN public.ulc_linz_video_statistic_deleted d ON d.measurement_key=pg_catalog.sha256(pg_catalog.convert_to(m.organization_id || pg_catalog.chr(31) || m.id,'UTF8'))");
    if(residual[0]?.residual!==0 || !Number.isSafeInteger(erased[0]?.erased))throw new Error(BLOCK+": residual measurements");
    return {erasedMeasurements:erased[0].erased};
  });
  return Object.freeze({
    authoritativeNewerSourceVerified:true,sourceWritesFrozen:true,
    allDeletionKeysReplayed:true,writeFenceVerified:true,residualMeasurements:0,
    authoritativeKeySetDigest:createHash("sha256").update(snapshot.keys.join("\n"),"utf8").digest("hex"),
    authoritativeKeyCount:snapshot.keys.length,erasedMeasurements:result.erasedMeasurements,
    permitsPromotion:false,
  });
}
async function assertSchema(tx){
  const shape=await tx.unsafe(ulcRestoreIntegritySql("neondb"));
  const v22=await tx.unsafe("SELECT to_regclass('public.ulc_linz_video_statistic_deleted') IS NOT NULL AS present");
  if(shape.length!==1||shape[0]?.restored_integrity_ok!==true||v22[0]?.present!==true)
    throw new Error(BLOCK+": v22/v23 schema not verified");
}
