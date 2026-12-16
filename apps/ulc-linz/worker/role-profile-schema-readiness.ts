/** AP5.1: exact v23 metadata and minimal runtime/backup ACL.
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
  AND (SELECT count(*) FROM pg_catalog.pg_constraint WHERE conrelid=to_regclass('public.ulc_linz_permission_profile_catalog'))=5
  AND (SELECT count(*) FROM pg_catalog.pg_constraint WHERE conrelid=to_regclass('public.ulc_linz_permission_profile_catalog') AND contype='c' AND convalidated
    AND ((conname='ulc_role_profile_org_check' AND pg_get_constraintdef(oid,true)='CHECK (length(organization_id) >= 1 AND length(organization_id) <= 200 AND organization_id = btrim(organization_id))')
      OR (conname='ulc_role_profile_actor_check' AND pg_get_constraintdef(oid,true)='CHECK (length(actor_principal_id) >= 1 AND length(actor_principal_id) <= 200 AND actor_principal_id = btrim(actor_principal_id))')
      OR (conname='ulc_role_profile_revision_check' AND pg_get_constraintdef(oid,true)='CHECK (revision > 0)')
      OR (conname='ulc_role_profile_array_check' AND position('CASE' in pg_get_constraintdef(oid,true))>0
        AND position('jsonb_typeof(profiles)' in pg_get_constraintdef(oid,true))>0
        AND position('jsonb_array_length(profiles) >= 6' in pg_get_constraintdef(oid,true))>0
        AND position('jsonb_array_length(profiles) <= 500' in pg_get_constraintdef(oid,true))>0
        AND position('ELSE false' in pg_get_constraintdef(oid,true))>0)))=4
  AND EXISTS (SELECT 1 FROM pg_catalog.pg_constraint WHERE conrelid=to_regclass('public.ulc_linz_permission_profile_catalog') AND contype='p' AND convalidated AND pg_get_constraintdef(oid)='PRIMARY KEY (organization_id, revision)')
  AND (SELECT count(*) FROM pg_catalog.pg_index WHERE indrelid=to_regclass('public.ulc_linz_permission_profile_catalog'))=1
  AND EXISTS (SELECT 1 FROM pg_catalog.pg_index WHERE indrelid=to_regclass('public.ulc_linz_permission_profile_catalog') AND indisprimary AND indisunique AND indisready AND indisvalid)
  AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_trigger WHERE tgrelid=to_regclass('public.ulc_linz_permission_profile_catalog') AND NOT tgisinternal)
END
`;
export const ULC_ROLE_PROFILE_SCHEMA_PROBE_SQL=String.raw`
CASE WHEN to_regclass('public.ulc_linz_permission_profile_catalog') IS NULL THEN NULL ELSE
  (CASE WHEN to_regclass('public.ulc_linz_permission_profile_catalog') IS NULL THEN NULL ELSE
  (SELECT count(*) FROM pg_catalog.pg_class WHERE oid=to_regclass('public.ulc_linz_permission_profile_catalog') AND relkind='r' AND relpersistence='p')=1
  AND (SELECT jsonb_agg(jsonb_build_array(a.attname,pg_catalog.format_type(a.atttypid,a.atttypmod),a.attnotnull,pg_catalog.pg_get_expr(d.adbin,d.adrelid)) ORDER BY a.attname)
    FROM pg_catalog.pg_attribute a LEFT JOIN pg_catalog.pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum
    WHERE a.attrelid=to_regclass('public.ulc_linz_permission_profile_catalog') AND a.attnum>0 AND NOT a.attisdropped)
    ='[["actor_principal_id","text",true,null],["created_at","timestamp with time zone",true,"now()"],["organization_id","text",true,null],["profiles","jsonb",true,null],["revision","integer",true,null]]'::jsonb
  AND (SELECT count(*) FROM pg_catalog.pg_constraint WHERE conrelid=to_regclass('public.ulc_linz_permission_profile_catalog'))=5
  AND (SELECT count(*) FROM pg_catalog.pg_constraint WHERE conrelid=to_regclass('public.ulc_linz_permission_profile_catalog') AND contype='c' AND convalidated
    AND ((conname='ulc_role_profile_org_check' AND pg_get_constraintdef(oid,true)='CHECK (length(organization_id) >= 1 AND length(organization_id) <= 200 AND organization_id = btrim(organization_id))')
      OR (conname='ulc_role_profile_actor_check' AND pg_get_constraintdef(oid,true)='CHECK (length(actor_principal_id) >= 1 AND length(actor_principal_id) <= 200 AND actor_principal_id = btrim(actor_principal_id))')
      OR (conname='ulc_role_profile_revision_check' AND pg_get_constraintdef(oid,true)='CHECK (revision > 0)')
      OR (conname='ulc_role_profile_array_check' AND position('CASE' in pg_get_constraintdef(oid,true))>0
        AND position('jsonb_typeof(profiles)' in pg_get_constraintdef(oid,true))>0
        AND position('jsonb_array_length(profiles) >= 6' in pg_get_constraintdef(oid,true))>0
        AND position('jsonb_array_length(profiles) <= 500' in pg_get_constraintdef(oid,true))>0
        AND position('ELSE false' in pg_get_constraintdef(oid,true))>0)))=4
  AND EXISTS (SELECT 1 FROM pg_catalog.pg_constraint WHERE conrelid=to_regclass('public.ulc_linz_permission_profile_catalog') AND contype='p' AND convalidated AND pg_get_constraintdef(oid)='PRIMARY KEY (organization_id, revision)')
  AND (SELECT count(*) FROM pg_catalog.pg_index WHERE indrelid=to_regclass('public.ulc_linz_permission_profile_catalog'))=1
  AND EXISTS (SELECT 1 FROM pg_catalog.pg_index WHERE indrelid=to_regclass('public.ulc_linz_permission_profile_catalog') AND indisprimary AND indisunique AND indisready AND indisvalid)
  AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_trigger WHERE tgrelid=to_regclass('public.ulc_linz_permission_profile_catalog') AND NOT tgisinternal)
END) IS TRUE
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
