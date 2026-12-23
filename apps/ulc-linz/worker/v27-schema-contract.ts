/** V27 exact metadata fingerprint. No personal rows or provider actions.
 * Exclude PostgreSQL 18's separately represented NOT NULL constraints: the
 * attnotnull column is already fingerprinted, making PG17/18 compatible.
 * All other constraints, indexes, table options and trigger definition are
 * included. Compare ownership separately; restore deliberately strips ACLs.
 */
const tables="('ulc_linz_athlete_module_scope','ulc_linz_athlete_identity_reservation','ulc_linz_user_role_change')";
const rels="SELECT c.oid,c.relname FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname IN "+tables;
export const ULC_V27_CATALOG_FINGERPRINT_SQL=String.raw`
(SELECT encode(sha256(convert_to(jsonb_build_object(
 'tables',(SELECT jsonb_agg(jsonb_build_array(c.relname,c.relkind,c.relpersistence,c.relrowsecurity,c.relforcerowsecurity,c.reloptions) ORDER BY c.relname COLLATE "C")
    FROM pg_catalog.pg_class c WHERE c.oid IN (SELECT oid FROM (${rels}) r)),
 'columns',(SELECT jsonb_agg(jsonb_build_array(r.relname,a.attname,pg_catalog.format_type(a.atttypid,a.atttypmod),a.attnotnull,pg_catalog.pg_get_expr(d.adbin,d.adrelid),a.attidentity,a.attgenerated) ORDER BY r.relname COLLATE "C",a.attnum)
    FROM (${rels}) r JOIN pg_catalog.pg_attribute a ON a.attrelid=r.oid LEFT JOIN pg_catalog.pg_attrdef d ON d.adrelid=r.oid AND d.adnum=a.attnum
    WHERE a.attnum>0 AND NOT a.attisdropped),
 'constraints',(SELECT jsonb_agg(jsonb_build_array(r.relname,c.contype,pg_catalog.pg_get_constraintdef(c.oid,true),c.convalidated,c.condeferrable,c.condeferred) ORDER BY r.relname COLLATE "C",pg_catalog.pg_get_constraintdef(c.oid,true) COLLATE "C")
    FROM (${rels}) r JOIN pg_catalog.pg_constraint c ON c.conrelid=r.oid WHERE c.contype<>'n'),
 'indexes',(SELECT jsonb_agg(jsonb_build_array(r.relname,pg_catalog.pg_get_indexdef(i.indexrelid),i.indisvalid,i.indisready,i.indisunique,i.indisprimary) ORDER BY r.relname COLLATE "C",pg_catalog.pg_get_indexdef(i.indexrelid) COLLATE "C")
    FROM (${rels}) r JOIN pg_catalog.pg_index i ON i.indrelid=r.oid),
 'triggers',(SELECT jsonb_agg(jsonb_build_array(t.tgname,pg_catalog.pg_get_triggerdef(t.oid,true),t.tgenabled) ORDER BY t.tgname COLLATE "C")
    FROM pg_catalog.pg_trigger t WHERE NOT t.tgisinternal AND (t.tgrelid IN (SELECT oid FROM (${rels}) r) OR (t.tgrelid=to_regclass('public.ulc_linz_membership') AND t.tgname='ulc_linz_reserve_athlete_identity'))),
 'exportAuditConstraints',(SELECT jsonb_agg(jsonb_build_array(c.conname,pg_catalog.pg_get_constraintdef(c.oid,true),c.convalidated) ORDER BY c.conname COLLATE "C")
    FROM pg_catalog.pg_constraint c WHERE c.conrelid=to_regclass('public.ulc_linz_lifecycle_audit') AND c.conname IN ('ulc_linz_lifecycle_audit_event_type_check','ulc_linz_lifecycle_audit_shape_check')),
 'function',(SELECT jsonb_build_array(p.prosrc,p.prosecdef,p.proconfig,p.provolatile,p.prorettype::regtype::text,l.lanname)
    FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_language l ON l.oid=p.prolang WHERE p.oid=to_regprocedure('public.ulc_linz_reserve_athlete_identity()'))
 )::text,'UTF8')),'hex'))
`;
// Derived from the pinned V27 SQL in an isolated embedded PostgreSQL database;
// exact real PostgreSQL CI must independently confirm before admission.
export const ULC_V27_EXPECTED_FINGERPRINT="942caf95b301d7047baf34a016033b28d61e7487f304eb2dcfe58afc3a3e0bb5";
export const ULC_V27_RESTORE_STRUCTURE_SQL=String.raw`
CASE WHEN (SELECT count(*) FROM (${rels}) r)=0
  AND to_regprocedure('public.ulc_linz_reserve_athlete_identity()') IS NULL
  AND NOT EXISTS(SELECT 1 FROM pg_catalog.pg_trigger WHERE tgrelid=to_regclass('public.ulc_linz_membership') AND tgname='ulc_linz_reserve_athlete_identity')
  AND NOT EXISTS(SELECT 1 FROM pg_catalog.pg_constraint WHERE conrelid=to_regclass('public.ulc_linz_lifecycle_audit') AND pg_catalog.pg_get_constraintdef(oid,true) LIKE '%identity.export.completed%')
  THEN NULL
WHEN (SELECT count(*) FROM (${rels}) r)<>3 THEN false
ELSE COALESCE(
  ${ULC_V27_CATALOG_FINGERPRINT_SQL}='${ULC_V27_EXPECTED_FINGERPRINT}'
  AND (SELECT count(*) FROM pg_catalog.pg_class c WHERE c.oid IN (SELECT oid FROM (${rels}) r)
    AND c.relowner=(SELECT relowner FROM pg_catalog.pg_class WHERE oid=to_regclass('public.ulc_linz_permission_profile_catalog')))=3
  AND (SELECT p.proowner=(SELECT relowner FROM pg_catalog.pg_class WHERE oid=to_regclass('public.ulc_linz_permission_profile_catalog')) FROM pg_catalog.pg_proc p WHERE p.oid=to_regprocedure('public.ulc_linz_reserve_athlete_identity()'))
  AND NOT EXISTS(SELECT 1 FROM pg_catalog.pg_proc p CROSS JOIN LATERAL aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
    WHERE p.oid=to_regprocedure('public.ulc_linz_reserve_athlete_identity()') AND a.grantee=0 AND a.privilege_type='EXECUTE')
,false) END
`;

// The same immutable catalog proof gates restore, release and the HTTP runtime.
// V26 is explicitly absent (NULL); any partially installed V27 is unsafe.
export const V26_TABLE_COUNT=78;
export const V27_TABLE_COUNT=V26_TABLE_COUNT+3;
export const ULC_V27_RUNTIME_PROBE_SQL=String.raw`
CASE (${ULC_V27_RESTORE_STRUCTURE_SQL})
WHEN true THEN COALESCE(
  (SELECT count(*)::int=3 AND bool_and(
    NOT pg_has_role(current_user,c.relowner,'MEMBER')
    AND NOT EXISTS(SELECT 1 FROM pg_catalog.pg_attribute a
      WHERE a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped AND a.attacl IS NOT NULL)
    AND NOT EXISTS(SELECT 1 FROM unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN']) p
      WHERE has_table_privilege(current_user,c.oid,p) IS DISTINCT FROM (p IN ('SELECT','INSERT'))
        OR has_table_privilege(current_user,c.oid,'SELECT WITH GRANT OPTION,INSERT WITH GRANT OPTION,UPDATE WITH GRANT OPTION,DELETE WITH GRANT OPTION')
        OR has_table_privilege('public',c.oid,p))
  ) FROM pg_catalog.pg_class c WHERE c.oid IN (SELECT oid FROM (${rels}) r))
  AND NOT has_function_privilege(current_user,to_regprocedure('public.ulc_linz_reserve_athlete_identity()'),'EXECUTE')
,false)
WHEN false THEN false
ELSE NULL END
`;
