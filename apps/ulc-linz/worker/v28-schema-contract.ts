/** AP24 V28 shared catalog contract. The expected fingerprint is deliberately
 * absent until an independently reproduced isolated PostgreSQL rehearsal has
 * been authorized and reviewed. Never infer the expected hash from live state.
 * No environment/HTTP setting or observed digest can enable this seal. */
export const ULC_V28_EXPECTED_FINGERPRINT: string | null = null;
export const V28_TABLE = 'ulc_linz_athlete_module_delegation';
export const V28_CATALOG_SQL = `SELECT jsonb_build_object(
 'table',jsonb_build_array(c.relkind,c.relpersistence,c.relrowsecurity,c.relforcerowsecurity,c.reloptions),
 'columns',(SELECT jsonb_agg(jsonb_build_array(a.attname,format_type(a.atttypid,a.atttypmod),a.attnotnull,pg_get_expr(d.adbin,d.adrelid),a.attidentity,a.attgenerated) ORDER BY a.attnum) FROM pg_attribute a LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum WHERE a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped),
 'constraints',(SELECT jsonb_agg(jsonb_build_array(k.contype,pg_get_constraintdef(k.oid,true),k.convalidated,k.condeferrable,k.condeferred) ORDER BY pg_get_constraintdef(k.oid,true) COLLATE "C") FROM pg_constraint k WHERE k.conrelid=c.oid AND k.contype<>'n'),
 'indexes',(SELECT jsonb_agg(jsonb_build_array(pg_get_indexdef(i.indexrelid),i.indisvalid,i.indisready,i.indisunique,i.indisprimary) ORDER BY pg_get_indexdef(i.indexrelid) COLLATE "C") FROM pg_index i WHERE i.indrelid=c.oid),
 'triggers',(SELECT jsonb_agg(jsonb_build_array(t.tgname,pg_get_triggerdef(t.oid,true),t.tgenabled) ORDER BY t.tgname COLLATE "C") FROM pg_trigger t WHERE t.tgrelid=c.oid AND NOT t.tgisinternal),
 'policies',(SELECT jsonb_agg(p.polname ORDER BY p.polname COLLATE "C") FROM pg_policy p WHERE p.polrelid=c.oid)
 )::text AS catalog FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname='${V28_TABLE}'`;

/** pg_catalog only; the NULL seal emits literal FALSE, not an optional check. */
export function ulcV28CatalogShapeSql(): string {
  const fingerprint: string | null = ULC_V28_EXPECTED_FINGERPRINT;
  if(typeof fingerprint!=='string'||! /^[a-f0-9]{64}$/.test(fingerprint))return 'FALSE';
  return `COALESCE((SELECT encode(sha256(convert_to(v.catalog,'UTF8')),'hex')='${fingerprint}' FROM (${V28_CATALOG_SQL}) v),FALSE)`;
}
export function ulcV28FingerprintPinned(): boolean {
  return typeof ULC_V28_EXPECTED_FINGERPRINT==='string' && /^[a-f0-9]{64}$/.test(ULC_V28_EXPECTED_FINGERPRINT);
}
