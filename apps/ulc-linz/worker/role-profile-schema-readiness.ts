/** AP5.1: exact v24 metadata and minimal runtime/backup ACL.
 * NULL = historical absence; FALSE = present but unsafe.
 * No table data is read, and restore structure is independent of owner ACL.
 */
export const ULC_ROLE_PROFILE_STRUCTURE_PROBE_SQL=String.raw`
CASE WHEN to_regclass('public.ulc_linz_permission_profile_catalog') IS NULL THEN NULL ELSE
  (SELECT count(*) FROM pg_catalog.pg_class WHERE oid=to_regclass('public.ulc_linz_permission_profile_catalog') AND relkind='r' AND relpersistence='p')=1
  AND (SELECT jsonb_agg(jsonb_build_array(a.attname,pg_catalog.format_type(a.atttypid,a.atttypmod),a.attnotnull,pg_catalog.pg_get_expr(d.adbin,d.adrelid)) ORDER BY a.attname)
    FROM pg_catalog.pg_attribute a LEFT JOIN pg_catalog.pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum
    WHERE a.attrelid=to_regclass('public.ulc_linz_permission_profile_catalog') AND a.attnum>0 AND NOT a.attisdropped)
    ='[["actor_principal_id","text",true,null],["created_at","timestamp with time zone",true,"now()"],["organization_id","text",true,null],["profiles","jsonb",true,null],["revision","integer",true,null]]'::jsonb
  -- PostgreSQL 18 also stores NOT NULL constraints as contype='n'.
  -- Exact NOT NULL coverage is independently attested by pg_attribute above.
  AND (SELECT count(*) FROM pg_catalog.pg_constraint WHERE conrelid=to_regclass('public.ulc_linz_permission_profile_catalog') AND contype<>'n')=6
  AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_constraint WHERE conrelid=to_regclass('public.ulc_linz_permission_profile_catalog') AND NOT convalidated)
  AND (SELECT count(*) FROM pg_catalog.pg_constraint WHERE conrelid=to_regclass('public.ulc_linz_permission_profile_catalog') AND contype='c' AND convalidated
    AND ((conname='ulc_role_profile_org_check' AND pg_get_constraintdef(oid,true)='CHECK (length(organization_id) >= 1 AND length(organization_id) <= 200 AND organization_id = btrim(organization_id))')
      OR (conname='ulc_role_profile_actor_check' AND pg_get_constraintdef(oid,true)='CHECK (length(actor_principal_id) >= 1 AND length(actor_principal_id) <= 200 AND actor_principal_id = btrim(actor_principal_id))')
      OR (conname='ulc_role_profile_revision_check' AND pg_get_constraintdef(oid,true)='CHECK (revision > 0)')
      OR (conname='ulc_role_profile_array_check' AND pg_get_constraintdef(oid,true)='CHECK (jsonb_typeof(profiles) = ''array''::text)')
      OR (conname='ulc_role_profile_array_size_check' AND pg_get_constraintdef(oid,true)='CHECK (jsonb_array_length(profiles) >= 6 AND jsonb_array_length(profiles) <= 500)')))=5
  AND EXISTS (SELECT 1 FROM pg_catalog.pg_constraint WHERE conrelid=to_regclass('public.ulc_linz_permission_profile_catalog') AND contype='p' AND convalidated AND pg_get_constraintdef(oid)='PRIMARY KEY (organization_id, revision)')
  AND (SELECT count(*) FROM pg_catalog.pg_index WHERE indrelid=to_regclass('public.ulc_linz_permission_profile_catalog'))=1
  AND EXISTS (SELECT 1 FROM pg_catalog.pg_index WHERE indrelid=to_regclass('public.ulc_linz_permission_profile_catalog') AND indisprimary AND indisunique AND indisready AND indisvalid)
  AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_trigger WHERE tgrelid=to_regclass('public.ulc_linz_permission_profile_catalog') AND NOT tgisinternal)
END
`;
// Pin the reviewed V23 distance predicate before admitting the added V24 relation.
const ULC_ROLE_PROFILE_V23_DISTANCE_PROBE_SQL=String.raw`
      EXISTS (SELECT 1 FROM pg_catalog.pg_attribute a WHERE a.attrelid=to_regclass('public.ulc_linz_video_measurement') AND a.attname='distance_result' AND a.atttypid='jsonb'::regtype AND a.attnum>0 AND NOT a.attisdropped AND NOT a.attnotnull)
      AND EXISTS (SELECT 1 FROM pg_catalog.pg_constraint c WHERE c.conrelid=to_regclass('public.ulc_linz_video_measurement') AND c.conname='ulc_video_distance_shape' AND c.contype='c' AND c.convalidated AND pg_catalog.regexp_replace(pg_catalog.pg_get_constraintdef(c.oid,true),'[[:space:]]+(?=(?:[^'']*''[^'']*'')*[^'']*$)','','g')='CHECK(distance_resultISNULLOR(jsonb_typeof(distance_result)=''object''::textANDdistance_result?&ARRAY[''schemaId''::text,''schemaName''::text,''meters''::text]AND(distance_result-ARRAY[''schemaId''::text,''schemaName''::text,''meters''::text])=''{}''::jsonbANDjsonb_typeof(distance_result->''schemaId''::text)=''string''::textAND(distance_result->>''schemaId''::text)~''^[a-zA-Z0-9_-]{1,120}$''::textANDjsonb_typeof(distance_result->''schemaName''::text)=''string''::textANDlength(btrim(distance_result->>''schemaName''::text))>=1ANDlength(btrim(distance_result->>''schemaName''::text))<=100ANDCASEWHENjsonb_typeof(distance_result->''meters''::text)=''number''::textTHEN((distance_result->>''meters''::text)::numeric)>0::numericAND((distance_result->>''meters''::text)::numeric)<=100000::numericELSEfalseEND)ISTRUE)')
      AND EXISTS (SELECT 1 FROM pg_catalog.pg_constraint c WHERE c.conrelid=to_regclass('public.ulc_linz_video_catalog') AND c.conname='ulc_video_distance_catalog_shape' AND c.contype='c' AND c.convalidated AND pg_catalog.regexp_replace(pg_catalog.pg_get_constraintdef(c.oid,true),'[[:space:]]+(?=(?:[^'']*''[^'']*'')*[^'']*$)','','g')='CHECK(NOTcatalog?''distanceSchemas''::textOR(jsonb_typeof(catalog->''distanceSchemas''::text)=''array''::textANDjsonb_array_length(catalog->''distanceSchemas''::text)<=250)ISTRUE)')
      AND (SELECT count(*) FROM pg_catalog.pg_trigger t JOIN pg_catalog.pg_proc f ON f.oid=t.tgfoid WHERE NOT t.tgisinternal AND t.tgenabled IN ('O','A') AND NOT f.prosecdef AND f.proconfig @> ARRAY['search_path=pg_catalog, pg_temp'] AND NOT has_function_privilege('public',f.oid,'EXECUTE') AND ((t.tgrelid=to_regclass('public.ulc_linz_video_measurement') AND t.tgname='ulc_video_distance_fence' AND t.tgtype=23 AND f.oid=to_regprocedure('public.ulc_video_distance_fence()') AND pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(f.prosrc,'UTF8')),'hex')='1c16cd1c8c354f75c0cdf12038b9f47e7e8f8bcf1e5f995ffe82cdb6393b26b7') OR (t.tgrelid=to_regclass('public.ulc_linz_video_catalog') AND t.tgname='ulc_video_distance_catalog_fence' AND t.tgtype=7 AND f.oid=to_regprocedure('public.ulc_video_distance_catalog_fence()') AND pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(f.prosrc,'UTF8')),'hex')='7e3b5913d0c4112b3761393b2018ddd789aa1b5a2474325d05d58a033fd62dd2')))=2`;
export const ULC_ROLE_PROFILE_SCHEMA_PROBE_SQL=String.raw`
CASE WHEN to_regclass('public.ulc_linz_permission_profile_catalog') IS NULL THEN NULL ELSE
  (${ULC_ROLE_PROFILE_STRUCTURE_PROBE_SQL}) IS TRUE
  AND (${ULC_ROLE_PROFILE_V23_DISTANCE_PROBE_SQL}) IS TRUE
  AND has_table_privilege(current_user,to_regclass('public.ulc_linz_permission_profile_catalog'),'SELECT')
  AND has_table_privilege(current_user,to_regclass('public.ulc_linz_permission_profile_catalog'),'INSERT')
  AND NOT has_table_privilege(current_user,to_regclass('public.ulc_linz_permission_profile_catalog'),'UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
  AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_class c CROSS JOIN LATERAL aclexplode(COALESCE(c.relacl,acldefault('r',c.relowner))) a WHERE c.oid=to_regclass('public.ulc_linz_permission_profile_catalog') AND a.grantee=0)
END
`;
export const ULC_ROLE_PROFILE_BACKUP_PROBE_SQL=String.raw`
CASE WHEN to_regclass('public.ulc_linz_permission_profile_catalog') IS NULL OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname='ulc_linz_backup') THEN false ELSE
  has_table_privilege('ulc_linz_backup',to_regclass('public.ulc_linz_permission_profile_catalog'),'SELECT')
  AND NOT has_table_privilege('ulc_linz_backup',to_regclass('public.ulc_linz_permission_profile_catalog'),'INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
END
`;
