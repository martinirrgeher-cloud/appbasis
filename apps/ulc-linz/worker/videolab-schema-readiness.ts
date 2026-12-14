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

export function isUlcCurrentSchemaAccepted(
  publicTables: unknown,
  optionReady: unknown,
  videoLabReady: unknown,
): boolean {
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
): boolean {
  if (target === "preview") return publicTables === 70;
  return (publicTables === 70 && optionReady === true) ||
    (publicTables === 73 && optionReady === true && videoLabReady === true);
}
