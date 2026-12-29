/** AP24: pin the independently reproduced PostgreSQL 18 catalog. The
 * Worker remains compatible with V27 and enables delegation only on the exact
 * V28 schema with the canonical owner and least-privilege application role.
 * No observed digest or environment/HTTP setting can change the reference. */
export const ULC_V28_EXPECTED_FINGERPRINT: string | null = "f129e1a28345a202af177af2d11ab7d1428d256f03cd965793cb2c9a0c56acc9";
export const V28_TABLE = 'ulc_linz_athlete_module_delegation';
// Separate absence from failed readiness; a present-but-untrusted relation must not enable legacy fallback.
export const V28_RELATION_PRESENT_SQL = `SELECT to_regclass('public.${V28_TABLE}') IS NOT NULL AS present`;
export const V28_MEMBERSHIP_INDEX = 'ulc_linz_membership_identity_org_v28_uidx';
export const V28_TENANT_FK = 'ulc_linz_delegation_identity_org_fk';
// Exact ordered child/parent keys, immediate enforcement and the named
// parent unique index. Missing or substituted objects must fail closed.
export const V28_TENANT_FENCE_SQL = `EXISTS (
 SELECT 1 FROM pg_catalog.pg_constraint k
 JOIN pg_catalog.pg_index i ON i.indexrelid=k.conindid
 WHERE k.conrelid=to_regclass('public.${V28_TABLE}')
 AND k.conname='${V28_TENANT_FK}' AND k.contype='f'
 AND k.confrelid=to_regclass('public.ulc_linz_membership')
 AND k.convalidated AND NOT k.condeferrable AND NOT k.condeferred
 AND (to_jsonb(k)->>'conenforced') IS DISTINCT FROM 'false'
 AND (SELECT count(*)=4 AND bool_and(t.tgisinternal AND t.tgenabled IN ('O','A')) FROM pg_catalog.pg_trigger t WHERE t.tgconstraint=k.oid)
 AND k.confupdtype='r' AND k.confdeltype='c' AND k.confmatchtype='s'
 AND k.conkey=ARRAY[(SELECT attnum FROM pg_catalog.pg_attribute WHERE attrelid=k.conrelid AND attname='identity_id' AND NOT attisdropped),(SELECT attnum FROM pg_catalog.pg_attribute WHERE attrelid=k.conrelid AND attname='organization_id' AND NOT attisdropped)]
 AND k.confkey=ARRAY[(SELECT attnum FROM pg_catalog.pg_attribute WHERE attrelid=k.confrelid AND attname='identity_id' AND NOT attisdropped),(SELECT attnum FROM pg_catalog.pg_attribute WHERE attrelid=k.confrelid AND attname='organization_id' AND NOT attisdropped)]
 AND i.indexrelid=to_regclass('public.${V28_MEMBERSHIP_INDEX}') AND i.indrelid=k.confrelid
 AND i.indisunique AND i.indisvalid AND i.indisready AND i.indislive AND i.indimmediate
 AND i.indnkeyatts=2 AND i.indnatts=2 AND i.indpred IS NULL AND i.indexprs IS NULL
 )`;
export const V28_CATALOG_SQL = `SELECT jsonb_build_object(
 'table',jsonb_build_array(c.relkind,c.relpersistence,c.relrowsecurity,c.relforcerowsecurity,c.reloptions),
 'columns',(SELECT jsonb_agg(jsonb_build_array(a.attname,format_type(a.atttypid,a.atttypmod),a.attnotnull,pg_get_expr(d.adbin,d.adrelid),a.attidentity,a.attgenerated) ORDER BY a.attnum) FROM pg_attribute a LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum WHERE a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped),
 'constraints',(SELECT jsonb_agg(jsonb_build_array(k.contype,pg_get_constraintdef(k.oid,true),k.convalidated,k.condeferrable,k.condeferred) ORDER BY pg_get_constraintdef(k.oid,true) COLLATE "C") FROM pg_constraint k WHERE k.conrelid=c.oid AND k.contype<>'n'),
 'indexes',(SELECT jsonb_agg(jsonb_build_array(pg_get_indexdef(i.indexrelid),i.indisvalid,i.indisready,i.indisunique,i.indisprimary) ORDER BY pg_get_indexdef(i.indexrelid) COLLATE "C") FROM pg_index i WHERE i.indrelid=c.oid),
 'triggers',(SELECT jsonb_agg(jsonb_build_array(t.tgname,pg_get_triggerdef(t.oid,true),t.tgenabled) ORDER BY t.tgname COLLATE "C") FROM pg_trigger t WHERE t.tgrelid=c.oid AND NOT t.tgisinternal),
 'tenantFence',(${V28_TENANT_FENCE_SQL}),
 'membershipIndex',(SELECT jsonb_build_array(pg_get_indexdef(i.indexrelid),i.indisvalid,i.indisready,i.indisunique,i.indimmediate,i.indislive) FROM pg_index i WHERE i.indexrelid=to_regclass('public.${V28_MEMBERSHIP_INDEX}') AND i.indrelid=to_regclass('public.ulc_linz_membership')),
 'policies',(SELECT jsonb_agg(p.polname ORDER BY p.polname COLLATE "C") FROM pg_policy p WHERE p.polrelid=c.oid)
 )::text AS catalog FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname='${V28_TABLE}'`;

/** Compatibility-only metadata identity, independently reproduced on PG18
 * in runs 52015913982, 52181084959, 52182388232, 52240101702.
 * This is NOT the V28 feature seal or protected privacy admission. */
export const V28_LEGACY_COMPATIBILITY_CATALOG_SHA256 = "f129e1a28345a202af177af2d11ab7d1428d256f03cd965793cb2c9a0c56acc9";

/** pg_catalog only; the NULL seal emits literal FALSE, not an optional check. */
export function ulcV28CatalogShapeSql(): string {
  const fingerprint: string | null = ULC_V28_EXPECTED_FINGERPRINT;
  if(typeof fingerprint!=='string'||! /^[a-f0-9]{64}$/.test(fingerprint))return 'FALSE';
  return `(${V28_TENANT_FENCE_SQL}) AND COALESCE((SELECT encode(sha256(convert_to(v.catalog,'UTF8')),'hex')='${fingerprint}' FROM (${V28_CATALOG_SQL}) v),FALSE)`;
}
export function ulcV28FingerprintPinned(): boolean {
  return typeof ULC_V28_EXPECTED_FINGERPRINT==='string' && /^[a-f0-9]{64}$/.test(ULC_V28_EXPECTED_FINGERPRINT);
}

/** Shared effective runtime ACL predicate. Used unchanged by the real Worker
 * and the isolated PG18 test under a synthetic non-owner role. Public column
 * grants are checked separately: table-level ACLs alone miss such grants. */
export const V28_RUNTIME_ACL_SQL = `has_table_privilege(current_user,to_regclass('public.${V28_TABLE}'),'SELECT')
    AND has_table_privilege(current_user,to_regclass('public.${V28_TABLE}'),'INSERT')
    AND NOT has_table_privilege(current_user,to_regclass('public.${V28_TABLE}'),'UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN')
    AND NOT EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid=to_regclass('public.${V28_TABLE}') AND a.attnum>0 AND NOT a.attisdropped
      AND (has_column_privilege(current_user,a.attrelid,a.attnum,'UPDATE,REFERENCES')
        OR has_column_privilege(current_user,a.attrelid,a.attnum,'SELECT WITH GRANT OPTION,INSERT WITH GRANT OPTION')
        OR has_column_privilege('public',a.attrelid,a.attnum,'SELECT,INSERT,UPDATE,REFERENCES')))
    AND NOT EXISTS (SELECT 1 FROM unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN']) p
      WHERE has_table_privilege(current_user,to_regclass('public.${V28_TABLE}'),p||' WITH GRANT OPTION'))
    AND NOT EXISTS (SELECT 1 FROM pg_class c
      CROSS JOIN LATERAL aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) acl
      WHERE c.oid=to_regclass('public.${V28_TABLE}') AND acl.grantee=0)
    AND NOT pg_has_role(current_user,(SELECT relowner FROM pg_class WHERE oid=to_regclass('public.${V28_TABLE}')),'MEMBER')`;

/** Compatibility-only probe for pre-existing protected routes. NULL is an
 * intact predecessor; a partial overlay or ACL drift is never accepted.
 * Its callers already enforce the exact database and application principal;
 * using current_user here also lets the existing isolated non-owner restore
 * rehearsal exercise precisely this ACL predicate. The feature seal remains separate. */
export const V28_LEGACY_COMPATIBILITY_PROBE_SQL = `CASE
 WHEN to_regclass('public.${V28_TABLE}') IS NULL
  AND to_regclass('public.${V28_MEMBERSHIP_INDEX}') IS NULL THEN NULL
 WHEN to_regclass('public.${V28_TABLE}') IS NULL
  OR to_regclass('public.${V28_MEMBERSHIP_INDEX}') IS NULL THEN false
 ELSE COALESCE(
   (SELECT relowner FROM pg_class WHERE oid=to_regclass('public.${V28_TABLE}'))=
       (SELECT relowner FROM pg_class WHERE oid=to_regclass('public.ulc_linz_permission_profile_catalog'))
   AND (${V28_TENANT_FENCE_SQL})
   AND (SELECT encode(sha256(convert_to(v.catalog,'UTF8')),'hex')='${V28_LEGACY_COMPATIBILITY_CATALOG_SHA256}' FROM (${V28_CATALOG_SQL}) v)
   AND (${V28_RUNTIME_ACL_SQL})
   AND NOT EXISTS(SELECT 1 FROM pg_class c CROSS JOIN LATERAL aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a
     WHERE c.oid=to_regclass('public.${V28_TABLE}') AND a.grantee<>c.relowner
     AND (a.is_grantable OR a.grantee=0 OR NOT (
       (pg_get_userbyid(a.grantee)=current_user AND a.privilege_type IN ('SELECT','INSERT'))
       OR (pg_get_userbyid(a.grantee)='ulc_linz_backup' AND a.privilege_type='SELECT')
       OR (pg_get_userbyid(a.grantee)='ulc_linz_protected_retention' AND a.privilege_type IN ('SELECT','DELETE')))))
   AND NOT EXISTS(SELECT 1 FROM pg_attribute c CROSS JOIN LATERAL aclexplode(c.attacl) a
     WHERE c.attrelid=to_regclass('public.${V28_TABLE}') AND c.attnum>0 AND NOT c.attisdropped
     AND (a.is_grantable OR a.grantee=0 OR pg_get_userbyid(a.grantee)<>'ulc_linz_protected_retention'
       OR c.attname<>'actor_principal_id' OR a.privilege_type<>'UPDATE')),
   false)
 END`;

/** Production role/owner and reviewed catalog seal remain mandatory. No
 * caller-supplied role, owner or fingerprint can enable the Worker. */
export function ulcV28RuntimeReadinessSql(): string {
  return `SELECT CASE WHEN to_regclass('public.${V28_TABLE}') IS NULL THEN false ELSE
    (${ulcV28CatalogShapeSql()})
    AND current_user='ulc_linz_application'
    AND (SELECT pg_get_userbyid(relowner) FROM pg_class WHERE oid=to_regclass('public.${V28_TABLE}'))='neondb_owner'
    AND (${V28_RUNTIME_ACL_SQL})
    AND EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid=to_regclass('public.${V28_TABLE}') AND contype='p' AND convalidated
      AND pg_get_constraintdef(oid)='PRIMARY KEY (identity_id, module_key, revision)')
    AND (${V28_TENANT_FENCE_SQL})
    AND (SELECT jsonb_agg(jsonb_build_array(attname,format_type(atttypid,atttypmod),attnotnull) ORDER BY attname)
      FROM pg_attribute WHERE attrelid=to_regclass('public.${V28_TABLE}') AND attnum>0 AND NOT attisdropped)
      = '[["actor_principal_id","text",false],["created_at","timestamp with time zone",true],["identity_id","text",true],["level","text",true],["module_key","text",true],["organization_id","text",true],["revision","integer",true],["role_revision","integer",true],["scope","jsonb",false],["state","text",true]]'::jsonb
    END AS ready`;
}

// Exact protected ACL component, shared with the isolated non-owner rehearsal.
// Parameters: qualified relation, runtime role, expected owner. Production
// caller supplies only the canonical fixed values and separately checks binding/seal.
export const V28_PROTECTED_ACL_SQL = `has_table_privilege(current_user,to_regclass($1),'SELECT')
    AND has_table_privilege(current_user,to_regclass($1),'DELETE')
    AND has_column_privilege(current_user,to_regclass($1),'actor_principal_id','UPDATE')
    AND NOT has_table_privilege(current_user,to_regclass($1),'INSERT,UPDATE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN')
    AND NOT EXISTS(SELECT 1 FROM pg_attribute a WHERE a.attrelid=to_regclass($1) AND a.attnum>0 AND NOT a.attisdropped
      AND (has_column_privilege(current_user,a.attrelid,a.attnum,'UPDATE') IS DISTINCT FROM (a.attname='actor_principal_id')
        OR has_column_privilege(current_user,a.attrelid,a.attnum,'INSERT,REFERENCES,SELECT WITH GRANT OPTION,UPDATE WITH GRANT OPTION')
        OR has_column_privilege($2,a.attrelid,a.attnum,'UPDATE,REFERENCES,SELECT WITH GRANT OPTION,INSERT WITH GRANT OPTION')
        OR has_column_privilege('public',a.attrelid,a.attnum,'SELECT,INSERT,UPDATE,REFERENCES')))
    AND NOT EXISTS(SELECT 1 FROM unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN']) p
      WHERE has_table_privilege(current_user,to_regclass($1),p||' WITH GRANT OPTION') OR has_table_privilege($2,to_regclass($1),p||' WITH GRANT OPTION') OR has_table_privilege('public',to_regclass($1),p))
    AND has_table_privilege($2,to_regclass($1),'SELECT') AND has_table_privilege($2,to_regclass($1),'INSERT')
    AND NOT has_table_privilege($2,to_regclass($1),'UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN')
    AND EXISTS(SELECT 1 FROM pg_class c WHERE c.oid=to_regclass($1) AND pg_get_userbyid(c.relowner)=$3
      AND NOT pg_has_role(current_user,c.relowner,'MEMBER') AND NOT pg_has_role($2,c.relowner,'MEMBER'))`;
