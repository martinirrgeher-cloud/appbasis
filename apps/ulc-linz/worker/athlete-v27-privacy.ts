import type { UlcLinzSqlClient } from "./scope-persistence";

export async function v27PrivacyPresent(sql:UlcLinzSqlClient):Promise<boolean>{
  const rows=await sql.unsafe(`SELECT to_regclass('public.ulc_linz_athlete_module_scope') IS NOT NULL AS scope,
    to_regclass('public.ulc_linz_athlete_identity_reservation') IS NOT NULL AS reservation,
    to_regclass('public.ulc_linz_user_role_change') IS NOT NULL AS history`);
  if(rows.length!==1)throw new Error("V27_PRIVACY_SCHEMA_UNKNOWN");
  const flags=rows[0]!;
  if(flags.scope===false&&flags.reservation===false&&flags.history===false)return false;
  if(flags.scope!==true||flags.reservation!==true||flags.history!==true)throw new Error("V27_PRIVACY_SCHEMA_INCOMPLETE");
  return true;
}

/** Protected retention only. Never remove the latest revision (CAS must never
 * rewind); live scope configuration remains, while expired actor links and
 * historical subjects are erased. FKs handle immediate owner erasure. */
export async function purgeExpiredV27Metadata(sql:UlcLinzSqlClient,now:Date):Promise<number>{
  if(!Number.isFinite(now.getTime()))throw new Error("V27_INVALID_RETENTION_CLOCK");
  if(!await v27PrivacyPresent(sql))return 0;
  const rows=await sql.unsafe(`WITH scope_removed AS (
    DELETE FROM public.ulc_linz_athlete_module_scope s
    WHERE s.created_at<$1::timestamptz-interval '12 months'
      AND EXISTS(SELECT 1 FROM public.ulc_linz_athlete_module_scope n WHERE n.identity_id=s.identity_id AND n.revision>s.revision)
    RETURNING 1
  ), scope_redacted AS (
    UPDATE public.ulc_linz_athlete_module_scope s SET actor_principal_id=NULL
    WHERE s.created_at<$1::timestamptz-interval '12 months' AND s.actor_principal_id IS NOT NULL
      AND NOT EXISTS(SELECT 1 FROM public.ulc_linz_athlete_module_scope n WHERE n.identity_id=s.identity_id AND n.revision>s.revision)
    RETURNING 1
  ), history_removed AS (
    DELETE FROM public.ulc_linz_user_role_change h
    WHERE h.created_at<$1::timestamptz-interval '12 months'
      AND EXISTS(SELECT 1 FROM public.ulc_linz_user_role_change n WHERE n.identity_id=h.identity_id AND n.revision>h.revision)
    RETURNING 1
  ), history_redacted AS (
    UPDATE public.ulc_linz_user_role_change h SET actor_principal_id=NULL,
      previous_athlete_id=NULL,previous_trainer_id=NULL,next_athlete_id=NULL,next_trainer_id=NULL
    WHERE h.created_at<$1::timestamptz-interval '12 months'
      AND (h.actor_principal_id IS NOT NULL OR h.previous_athlete_id IS NOT NULL OR h.previous_trainer_id IS NOT NULL OR h.next_athlete_id IS NOT NULL OR h.next_trainer_id IS NOT NULL)
      AND NOT EXISTS(SELECT 1 FROM public.ulc_linz_user_role_change n WHERE n.identity_id=h.identity_id AND n.revision>h.revision)
    RETURNING 1
  ) SELECT (SELECT count(*) FROM scope_removed)+(SELECT count(*) FROM scope_redacted)+
     (SELECT count(*) FROM history_removed)+(SELECT count(*) FROM history_redacted) AS count`,[now.toISOString()]);
  const count=Number(rows[0]?.count);
  if(rows.length!==1||!Number.isSafeInteger(count)||count<0)throw new Error("V27_RETENTION_RESULT_INVALID");
  return count;
}

export async function assertV27RetentionReady(sql:UlcLinzSqlClient):Promise<void>{
  if(!await v27PrivacyPresent(sql))return;
  for(const table of ["ulc_linz_athlete_module_scope","ulc_linz_user_role_change"]){
    const rows=await sql.unsafe(`SELECT has_table_privilege(to_regclass($1),'SELECT')
      AND has_table_privilege(to_regclass($1),'UPDATE')
      AND has_table_privilege(to_regclass($1),'DELETE') AS allowed`,["public."+table]);
    if(rows.length!==1||rows[0]?.allowed!==true)throw new Error("V27_RETENTION_ACL_UNAVAILABLE");
  }
}
