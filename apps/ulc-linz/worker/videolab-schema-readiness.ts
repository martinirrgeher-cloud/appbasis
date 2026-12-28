import registry from "../schema-compatibility.json" with { type: "json" };
import { ulcSchemaInventoryProfiles, matchUlcRuntimeInventoryProfile, isUlcV28LegacyInventoryAccepted } from "./schema-inventory-contract.ts";
const runtimeInventoryProfiles=ulcSchemaInventoryProfiles(registry);
/**
 * VL-DB-01: shared fail-closed read-only schema/ACL probe.
 *
 * The existing ULC readiness checks keep their exact historical 69/70-table
 * contracts. The additive v20 schema is accepted only with all THREE VideoLab
 * relations, required indexes, THREE active deletion/write fences and the
 * non-owning application's exact minimal DML grants. No broadening of marker
 * or administration privileges is implied.
 */
export const ULC_VIDEOLAB_SCHEMA_PROBE_SQL = String.raw`
CASE WHEN
     to_regclass('public.ulc_linz_video_catalog') IS NULL
  OR to_regclass('public.ulc_linz_video_measurement') IS NULL
  OR to_regclass('public.ulc_linz_video_sync_grant') IS NULL
  OR to_regclass('public.ulc_video_measurement_org_date_idx') IS NULL
  OR to_regclass('public.ulc_video_measurement_org_athlete_idx') IS NULL
  OR to_regclass('public.ulc_video_sync_grant_expiry_idx') IS NULL
  OR to_regprocedure('public.ulc_linz_video_measurement_write_fence()') IS NULL
  OR to_regprocedure('public.ulc_linz_video_erase_marked_athlete()') IS NULL
THEN false ELSE
     has_table_privilege(current_user,'public.ulc_linz_video_catalog','SELECT')
 AND has_table_privilege(current_user,'public.ulc_linz_video_catalog','INSERT')
 AND NOT has_table_privilege(current_user,'public.ulc_linz_video_catalog','UPDATE,DELETE,TRUNCATE,TRIGGER')
 AND EXISTS (SELECT 1 FROM pg_catalog.pg_constraint c
      WHERE c.conrelid=to_regclass('public.ulc_linz_video_measurement')
        AND c.confrelid=to_regclass('public.ulc_linz_video_catalog')
        AND c.conname='ulc_video_measurement_catalog_fk' AND c.contype='f' AND c.convalidated)
 AND has_table_privilege(current_user,'public.ulc_linz_video_measurement','SELECT')
 AND has_table_privilege(current_user,'public.ulc_linz_video_measurement','INSERT')
 AND has_table_privilege(current_user,'public.ulc_linz_video_measurement','UPDATE')
 AND has_table_privilege(current_user,'public.ulc_linz_video_measurement','DELETE')
 AND NOT has_table_privilege(current_user,'public.ulc_linz_video_measurement','TRUNCATE')
 AND NOT has_table_privilege(current_user,'public.ulc_linz_video_measurement','TRIGGER')
 AND has_table_privilege(current_user,'public.ulc_linz_video_sync_grant','SELECT')
 AND has_table_privilege(current_user,'public.ulc_linz_video_sync_grant','INSERT')
 AND has_table_privilege(current_user,'public.ulc_linz_video_sync_grant','DELETE')
 AND NOT has_table_privilege(current_user,'public.ulc_linz_video_sync_grant','UPDATE')
 AND NOT has_table_privilege(current_user,'public.ulc_linz_video_sync_grant','TRUNCATE')
 AND NOT has_table_privilege(current_user,'public.ulc_linz_video_sync_grant','TRIGGER')
 AND (SELECT count(*)::int FROM pg_catalog.pg_trigger AS t
      JOIN pg_catalog.pg_class AS c ON c.oid=t.tgrelid
      JOIN pg_catalog.pg_namespace AS n ON n.oid=c.relnamespace
      JOIN pg_catalog.pg_proc AS f ON f.oid=t.tgfoid
      WHERE n.nspname='public' AND NOT t.tgisinternal
        AND t.tgenabled IN ('O','A')
        AND (c.relname,t.tgname,f.proname) IN (
          ('ulc_linz_video_measurement','ulc_linz_video_measurement_subject_fence','ulc_linz_video_measurement_write_fence'),
          ('appbasis_athletes_deletion','ulc_linz_video_delete_on_athlete_marker','ulc_linz_video_erase_marked_athlete'),
          ('ulc_linz_training_subject_deletion','ulc_linz_video_delete_on_training_subject_marker','ulc_linz_video_erase_marked_athlete')
        )
     )=3
 AND NOT has_function_privilege('public',to_regprocedure('public.ulc_linz_video_measurement_write_fence()'),'EXECUTE')
 AND NOT has_function_privilege('public',to_regprocedure('public.ulc_linz_video_erase_marked_athlete()'),'EXECUTE')
END
`;

/** v21: separate exact preference shape and non-owning runtime ACL. */
export const ULC_VIDEOLAB_SELECTION_PROBE_SQL=String.raw`
CASE WHEN to_regclass('public.ulc_linz_video_athlete_selection') IS NULL
  OR to_regprocedure('public.ulc_linz_video_athlete_selection_fence()') IS NULL
THEN false ELSE
  has_table_privilege(current_user,'public.ulc_linz_video_athlete_selection','SELECT')
  AND has_table_privilege(current_user,'public.ulc_linz_video_athlete_selection','INSERT')
  AND has_table_privilege(current_user,'public.ulc_linz_video_athlete_selection','UPDATE')
  AND NOT has_table_privilege(current_user,'public.ulc_linz_video_athlete_selection','DELETE,TRUNCATE,TRIGGER')
  AND EXISTS (SELECT 1 FROM pg_catalog.pg_constraint c
    WHERE c.conrelid=to_regclass('public.ulc_linz_video_athlete_selection')
      AND c.confrelid=to_regclass('public.appbasis_athlete') AND c.contype='f'
      AND c.confdeltype='c' AND c.convalidated)
  AND EXISTS (SELECT 1 FROM pg_catalog.pg_constraint c
    WHERE c.conrelid=to_regclass('public.ulc_linz_video_athlete_selection')
      AND c.contype='p' AND pg_get_constraintdef(c.oid)='PRIMARY KEY (organization_id, athlete_id)')
  AND (SELECT jsonb_agg(jsonb_build_array(a.attname,pg_catalog.format_type(a.atttypid,a.atttypmod),a.attnotnull) ORDER BY a.attname)
    FROM pg_catalog.pg_attribute a WHERE a.attrelid=to_regclass('public.ulc_linz_video_athlete_selection')
      AND a.attnum>0 AND NOT a.attisdropped)='[["athlete_id","text",true],["enabled","boolean",true],["organization_id","text",true]]'::jsonb
  AND EXISTS (SELECT 1 FROM pg_catalog.pg_trigger t
    JOIN pg_catalog.pg_proc f ON f.oid=t.tgfoid
    WHERE t.tgrelid=to_regclass('public.ulc_linz_video_athlete_selection') AND NOT t.tgisinternal
      AND t.tgname='ulc_linz_video_selection_subject_fence' AND t.tgtype=23
      AND t.tgenabled IN ('O','A') AND f.oid=to_regprocedure('public.ulc_linz_video_athlete_selection_fence()')
      AND f.prosecdef AND NOT has_function_privilege('public',f.oid,'EXECUTE'))
  AND position('ulc_linz_video_athlete_selection' in pg_get_functiondef(to_regprocedure('public.ulc_linz_video_measurement_write_fence()')))>0
  AND position('ulc_linz_video_athlete_selection' in pg_get_functiondef(to_regprocedure('public.ulc_linz_video_erase_marked_athlete()')))>0
END
`;

/** v22: NULL means absent (historical), false means present but unsafe.
 * No table DML for the app. Only the scoped delete function may insert a marker.
 */
export const ULC_VIDEOLAB_STATISTICS_PROBE_SQL=String.raw`
CASE WHEN to_regclass('public.ulc_linz_video_statistic_deleted') IS NULL
  AND to_regprocedure('public.ulc_linz_video_statistic_delete(text,text)') IS NULL
  AND to_regprocedure('public.ulc_linz_video_statistic_write_fence()') IS NULL
THEN NULL
WHEN to_regclass('public.ulc_linz_video_statistic_deleted') IS NULL
  OR to_regprocedure('public.ulc_linz_video_statistic_delete(text,text)') IS NULL
  OR to_regprocedure('public.ulc_linz_video_statistic_write_fence()') IS NULL
THEN false ELSE
  NOT has_table_privilege(current_user,'public.ulc_linz_video_statistic_deleted','SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
  AND has_function_privilege(current_user,to_regprocedure('public.ulc_linz_video_statistic_delete(text,text)'),'EXECUTE')
  AND NOT has_function_privilege('public',to_regprocedure('public.ulc_linz_video_statistic_delete(text,text)'),'EXECUTE')
  AND NOT has_function_privilege('public',to_regprocedure('public.ulc_linz_video_statistic_write_fence()'),'EXECUTE')
  AND (SELECT count(*)::int FROM pg_catalog.pg_proc f WHERE
    f.oid IN (to_regprocedure('public.ulc_linz_video_statistic_delete(text,text)'),to_regprocedure('public.ulc_linz_video_statistic_write_fence()'))
    AND f.prosecdef AND f.proconfig @> ARRAY['search_path=pg_catalog, pg_temp'])=2
  AND (SELECT jsonb_agg(jsonb_build_array(a.attname,pg_catalog.format_type(a.atttypid,a.atttypmod),a.attnotnull) ORDER BY a.attname)
    FROM pg_catalog.pg_attribute a WHERE a.attrelid=to_regclass('public.ulc_linz_video_statistic_deleted')
      AND a.attnum>0 AND NOT a.attisdropped)='[["measurement_key","bytea",true]]'::jsonb
  AND EXISTS (SELECT 1 FROM pg_catalog.pg_constraint c
    WHERE c.conrelid=to_regclass('public.ulc_linz_video_statistic_deleted') AND c.contype='p'
      AND pg_get_constraintdef(c.oid)='PRIMARY KEY (measurement_key)')
  AND EXISTS (SELECT 1 FROM pg_catalog.pg_constraint c
    WHERE c.conrelid=to_regclass('public.ulc_linz_video_statistic_deleted') AND c.contype='c' AND c.convalidated
      AND position('octet_length(measurement_key)' in pg_get_constraintdef(c.oid))>0)
  AND EXISTS (SELECT 1 FROM pg_catalog.pg_trigger t
    WHERE t.tgrelid=to_regclass('public.ulc_linz_video_measurement') AND NOT t.tgisinternal
      AND t.tgname='ulc_linz_video_measurement_z_statistics_fence' AND t.tgtype=23 AND t.tgenabled IN ('O','A')
      AND t.tgfoid=to_regprocedure('public.ulc_linz_video_statistic_write_fence()'))
  AND position('ulc_linz_video_statistic_deleted' in pg_get_functiondef(to_regprocedure('public.ulc_linz_video_statistic_write_fence()')))>0
  AND position('pg_advisory_xact_lock' in pg_get_functiondef(to_regprocedure('public.ulc_linz_video_statistic_delete(text,text)')))>0
END
`;

// Both regular production and canonical T54 gates share the V26/V27
// decision; a table count can never stand in for the actual catalog/ACL proof.
function isCurrentAp15SchemaAccepted(publicTables:unknown, optionReady:unknown,
  videoLabReady:unknown, selectionReady:unknown,statisticsReady:unknown,
  roleProfilesReady:unknown,ap15Ready:unknown,v27Ready:unknown,inventoryFingerprint:unknown,v28CompatibilityReady:unknown):boolean {
  return ap15Ready===true && roleProfilesReady===true && statisticsReady===true &&
    videoLabReady===true && selectionReady===true && optionReady===true &&
    (v28CompatibilityReady===null
      ? matchUlcRuntimeInventoryProfile(runtimeInventoryProfiles,publicTables,inventoryFingerprint,v27Ready)!==null
      : isUlcV28LegacyInventoryAccepted(publicTables,inventoryFingerprint,v27Ready,v28CompatibilityReady));
}

export function isUlcCurrentSchemaAccepted(
  publicTables: unknown,
  optionReady: unknown,
  videoLabReady: unknown,
  selectionReady: unknown = false,
  statisticsReady: unknown = null,
  roleProfilesReady: unknown = null,
  ap15Ready: unknown = null,
  v27Ready: unknown = null,
  inventoryFingerprint: unknown = null,
  v28CompatibilityReady: unknown = null,
): boolean {
  if(ap15Ready===true||v27Ready!=null||v28CompatibilityReady!==null)return isCurrentAp15SchemaAccepted(publicTables,optionReady,videoLabReady,selectionReady,statisticsReady,roleProfilesReady,ap15Ready,v27Ready,inventoryFingerprint,v28CompatibilityReady);
  if(ap15Ready!=null)return false;
  if(roleProfilesReady===false||statisticsReady===false)return false;
  if(roleProfilesReady===true)return statisticsReady===true && videoLabReady===true && selectionReady===true &&
    ((publicTables===75 && optionReady!==true)||(publicTables===76 && optionReady===true));
  if(roleProfilesReady!=null)return false;
  if(statisticsReady===true)return videoLabReady===true && selectionReady===true &&
    ((publicTables===74 && optionReady!==true)||(publicTables===75 && optionReady===true));
  if(selectionReady===true)return videoLabReady===true &&
    ((publicTables===73 && optionReady!==true)||(publicTables===74 && optionReady===true));
  return publicTables === 69 ||
    (publicTables === 70 && optionReady === true) ||
    (publicTables === 72 && optionReady !== true && videoLabReady === true) ||
    (publicTables === 73 && optionReady === true && videoLabReady === true);
}

export function isUlcT54SchemaAccepted(
  target: "preview" | "production",
  publicTables: unknown,
  optionReady: unknown,
  videoLabReady: unknown,
  selectionReady: unknown = false,
  statisticsReady: unknown = null,
  roleProfilesReady: unknown = null,
  ap15Ready: unknown = null,
  v27Ready: unknown = null,
  inventoryFingerprint: unknown = null,
  v28CompatibilityReady: unknown = null,
): boolean {
  if(ap15Ready===true||v27Ready!=null||v28CompatibilityReady!==null)return target==="production" && isCurrentAp15SchemaAccepted(publicTables,optionReady,videoLabReady,selectionReady,statisticsReady,roleProfilesReady,ap15Ready,v27Ready,inventoryFingerprint,v28CompatibilityReady);
  if(ap15Ready!=null)return false;
  if(roleProfilesReady===false||statisticsReady===false)return false;
  if(roleProfilesReady===true)return target==="production" && publicTables===76 && optionReady===true && videoLabReady===true && selectionReady===true && statisticsReady===true;
  if(roleProfilesReady!=null)return false;
  if (target === "preview") return publicTables === 70 && selectionReady!==true && statisticsReady!==true;
  if(statisticsReady===true)return publicTables===75 && optionReady===true && videoLabReady===true && selectionReady===true;
  if(selectionReady===true)return publicTables===74 && optionReady===true && videoLabReady===true;
  return (publicTables === 70 && optionReady === true) ||
    (publicTables === 73 && optionReady === true && videoLabReady === true);
}
