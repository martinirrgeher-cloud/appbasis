/** AP24 V28 candidate only: no provider access, credentials, migration or release.
 * Do not import into the live V27 lane until exact PostgreSQL proofs and review.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
export const V28_TABLE = 'ulc_linz_athlete_module_delegation';
export const V28_SQL = 'apps/ulc-linz/proposals/athlete-module-access-v28/migrations/0027_ulc_linz_athlete_module_delegation.sql';
export const V28_SQL_SHA256 = '76ab696708ce02186f5d2a4138c8bf9c919226e78797f8628300a3c5d97add32';
export const V28_ROLES = Object.freeze({owner:'neondb_owner',runtime:'ulc_linz_application',backup:'ulc_linz_backup',retention:'ulc_linz_protected_retention'});
export const V28_REQUIRED_EVIDENCE = Object.freeze([
  'exact-reviewed-source-and-main-ci', 'signed-v27-live-receipt-and-provider-binding',
  'old-worker-81-and-82-compatibility', 'candidate-worker-81-and-82-compatibility',
  'exact-postgres-catalog-fingerprint', 'real-postgres-scope-and-race-tests',
  'protected-export-and-retention-integration', 'erasure-and-restore-reconciliation',
  'k2-82-table-backup-and-offline-restore-integration', 'fresh-encrypted-pre-migration-backup-and-restore',
  'separate-database-and-release-approval'
]);
const stop = reason => { throw new Error('V28 ADMISSION STOP: '+reason); };
const root = new URL('../',import.meta.url);
export function verifyV28MigrationSource(bytes = readFileSync(new URL(V28_SQL,root))) {
  if (createHash('sha256').update(bytes).digest('hex') !== V28_SQL_SHA256) stop('migration source drift');
  return Object.freeze({path:V28_SQL,sha256:V28_SQL_SHA256,from:27,to:28,preTables:81,postTables:82,executed:false});
}
// Generated text only. Owner, role separation/default ACLs and existing grants must be read back separately.
// Column-only UPDATE limits the protected retention principal to actor redaction.
export function planV28Acl() {
  const t='public.'+V28_TABLE, r=V28_ROLES;
  return Object.freeze({automaticApply:false,statements:Object.freeze([
    `REVOKE ALL ON TABLE ${t} FROM PUBLIC, ${r.runtime}, ${r.backup}, ${r.retention};`,
    `GRANT SELECT, INSERT ON TABLE ${t} TO ${r.runtime};`,
    `GRANT SELECT ON TABLE ${t} TO ${r.backup};`,
    `GRANT SELECT, DELETE ON TABLE ${t} TO ${r.retention};`,
    `GRANT UPDATE (actor_principal_id) ON TABLE ${t} TO ${r.retention};`
  ])});
}
// Actual catalog metadata, not a row count substitute. No data rows/PII in this projection.
// An independently reproduced fingerprint from the exact DDL is REQUIRED before use.
export const V28_CATALOG_SQL = `SELECT jsonb_build_object(
 'table',jsonb_build_array(c.relkind,c.relpersistence,c.relrowsecurity,c.relforcerowsecurity,c.reloptions),
 'columns',(SELECT jsonb_agg(jsonb_build_array(a.attname,format_type(a.atttypid,a.atttypmod),a.attnotnull,pg_get_expr(d.adbin,d.adrelid),a.attidentity,a.attgenerated) ORDER BY a.attnum) FROM pg_attribute a LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum WHERE a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped),
 'constraints',(SELECT jsonb_agg(jsonb_build_array(k.contype,pg_get_constraintdef(k.oid,true),k.convalidated,k.condeferrable,k.condeferred) ORDER BY pg_get_constraintdef(k.oid,true) COLLATE "C") FROM pg_constraint k WHERE k.conrelid=c.oid AND k.contype<>'n'),
 'indexes',(SELECT jsonb_agg(jsonb_build_array(pg_get_indexdef(i.indexrelid),i.indisvalid,i.indisready,i.indisunique,i.indisprimary) ORDER BY pg_get_indexdef(i.indexrelid) COLLATE "C") FROM pg_index i WHERE i.indrelid=c.oid),
 'triggers',(SELECT jsonb_agg(jsonb_build_array(t.tgname,pg_get_triggerdef(t.oid,true),t.tgenabled) ORDER BY t.tgname COLLATE "C") FROM pg_trigger t WHERE t.tgrelid=c.oid AND NOT t.tgisinternal),
 'policies',(SELECT jsonb_agg(p.polname ORDER BY p.polname COLLATE "C") FROM pg_policy p WHERE p.polrelid=c.oid)
 )::text AS catalog FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname='${V28_TABLE}'`;
// Exact, effective role permissions, including grant options and inherited column privileges.
export const V28_ACL_SQL = `SELECT r.role,p.privilege,has_table_privilege(r.role,c.oid,p.privilege) AS allowed,
 has_table_privilege(r.role,c.oid,p.privilege||' WITH GRANT OPTION') AS grantable
 FROM pg_class c CROSS JOIN unnest(ARRAY['${V28_ROLES.runtime}','${V28_ROLES.backup}','${V28_ROLES.retention}','public']) r(role)
 CROSS JOIN unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN']) p(privilege)
 WHERE c.oid=to_regclass('public.${V28_TABLE}')`;
export const V28_COLUMN_ACL_SQL = `SELECT r.role,a.attname,p.privilege,has_column_privilege(r.role,a.attrelid,a.attnum,p.privilege) AS allowed,
 has_column_privilege(r.role,a.attrelid,a.attnum,p.privilege||' WITH GRANT OPTION') AS grantable
 FROM pg_attribute a CROSS JOIN unnest(ARRAY['${V28_ROLES.runtime}','${V28_ROLES.backup}','${V28_ROLES.retention}','public']) r(role)
 CROSS JOIN unnest(ARRAY['SELECT','INSERT','UPDATE','REFERENCES']) p(privilege)
 WHERE a.attrelid=to_regclass('public.${V28_TABLE}') AND a.attnum>0 AND NOT a.attisdropped`;
const tableRights = Object.freeze({[V28_ROLES.runtime]:['SELECT','INSERT'],[V28_ROLES.backup]:['SELECT'],[V28_ROLES.retention]:['SELECT','DELETE'],public:[]});
const columns = ['identity_id','organization_id','module_key','revision','role_revision','state','level','scope','actor_principal_id','created_at'];
function exactFlags(rows, expected) {
  if (!Array.isArray(rows)||rows.length!==expected.size) stop('incomplete ACL matrix');
  const seen=new Set();
  for(const row of rows){
    const key=[row.role,row.attname,row.privilege].filter(x=>x!==undefined).join(':');
    if(seen.has(key)||!expected.has(key)||row.grantable!==false||row.allowed!==expected.get(key)) stop('unexpected effective ACL: '+key);
    seen.add(key);
  }
}
export function assertV28EffectiveAcl(tableRows,columnRows) {
  const table=new Map(),column=new Map();
  for(const [role,rights] of Object.entries(tableRights)) {
    for(const priv of ['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN']) table.set(role+':'+priv,rights.includes(priv));
    for(const col of columns) for(const priv of ['SELECT','INSERT','UPDATE','REFERENCES']) column.set(role+':'+col+':'+priv,rights.includes(priv)||(role===V28_ROLES.retention&&col==='actor_principal_id'&&priv==='UPDATE'));
  }
  exactFlags(tableRows,table);exactFlags(columnRows,column);return true;
}
// No raw rows in backup evidence. This query checks tenant binding and revision bounds,
// not complete erasure or group-relationship validity. Use additionally to catalog checks.
export const V28_INTEGRITY_SQL = `SELECT NOT EXISTS(SELECT 1 FROM public.${V28_TABLE} d LEFT JOIN public.ulc_linz_membership m ON m.identity_id=d.identity_id AND m.organization_id=d.organization_id WHERE m.identity_id IS NULL) AS tenant_bound,
 NOT EXISTS(SELECT 1 FROM public.${V28_TABLE} WHERE revision<1 OR role_revision<0) AS revisions_valid`;
// Same-account projection for a future protected export. Never pass arbitrary actor
// or group IDs into logs. Must run behind existing authenticated operator+audit transaction.
export const V28_EXPORT_SQL = `SELECT module_key,revision,role_revision,state,level,scope,created_at FROM public.${V28_TABLE} WHERE organization_id=$1 AND identity_id=$2 ORDER BY module_key,revision`;
// Retention candidate: only superseded revisions removed; latest (including none/pending)
// preserved so a stale active grant cannot reappear. The cutoff is the existing 12-month policy.
// Must be invoked only by the protected retention service, not the application role.
export const V28_RETENTION_SQL = `WITH old_rows AS (
 DELETE FROM public.${V28_TABLE} d WHERE d.created_at<$1::timestamptz-interval '12 months'
 AND EXISTS(SELECT 1 FROM public.${V28_TABLE} n WHERE n.identity_id=d.identity_id AND n.organization_id=d.organization_id AND n.module_key=d.module_key AND n.revision>d.revision) RETURNING 1
), redact AS (
 UPDATE public.${V28_TABLE} d SET actor_principal_id=NULL WHERE d.created_at<$1::timestamptz-interval '12 months' AND d.actor_principal_id IS NOT NULL
 AND NOT EXISTS(SELECT 1 FROM public.${V28_TABLE} n WHERE n.identity_id=d.identity_id AND n.organization_id=d.organization_id AND n.module_key=d.module_key AND n.revision>d.revision) RETURNING 1
) SELECT (SELECT count(*) FROM old_rows)+(SELECT count(*) FROM redact) AS count`;
// Deliberate hard stop: neither a caller-supplied boolean nor a digest of a self-written
// manifest is independently verified release evidence. No live admission until the canonical
// runner verifies actual CI, review, receipt, ACL and compatibility, and exact integration.
export function v28AdmissionStatus() {
  return Object.freeze({status:'blocked-source-candidate',allowsRelease:false,allowsMigration:false,allowsRestorePromotion:false,requiredEvidence:V28_REQUIRED_EVIDENCE});
}

// No grants to arbitrary third-party roles, even when effective privileges of the
// three known logins happen to match. The table owner and column redaction grant
// are separately checked. No superuser/owner login is accepted for runtime evidence.
export const V28_ROLE_FENCE_SQL = `SELECT current_database()='neondb' AND current_user='${V28_ROLES.runtime}'
 AND (SELECT count(*)=4 FROM pg_roles WHERE rolname IN ('${V28_ROLES.owner}','${V28_ROLES.runtime}','${V28_ROLES.backup}','${V28_ROLES.retention}'))
 AND NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname IN ('${V28_ROLES.runtime}','${V28_ROLES.backup}','${V28_ROLES.retention}') AND (rolsuper OR rolcreaterole OR rolcreatedb OR rolbypassrls OR rolreplication OR NOT rolcanlogin))
 AND NOT EXISTS(SELECT 1 FROM unnest(ARRAY['${V28_ROLES.runtime}','${V28_ROLES.backup}','${V28_ROLES.retention}']) a(role) CROSS JOIN unnest(ARRAY['${V28_ROLES.owner}','${V28_ROLES.runtime}','${V28_ROLES.backup}','${V28_ROLES.retention}']) b(role) WHERE a.role<>b.role AND pg_has_role(a.role,b.role,'MEMBER')) AS ready`;
export const V28_DIRECT_ACL_SQL = `SELECT pg_get_userbyid(c.relowner)='${V28_ROLES.owner}' AND NOT c.relrowsecurity AND NOT c.relforcerowsecurity
 AND NOT EXISTS(SELECT 1 FROM aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a WHERE a.grantee<>c.relowner AND (a.grantee=0 OR a.is_grantable OR pg_get_userbyid(a.grantee) NOT IN ('${V28_ROLES.runtime}','${V28_ROLES.backup}','${V28_ROLES.retention}')))
 AND (SELECT count(*)=1 AND bool_and(a.attname='actor_principal_id' AND pg_get_userbyid(x.grantee)='${V28_ROLES.retention}' AND x.privilege_type='UPDATE' AND NOT x.is_grantable) FROM pg_attribute a CROSS JOIN LATERAL aclexplode(a.attacl) x WHERE a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped) AS ready
 FROM pg_class c WHERE c.oid=to_regclass('public.${V28_TABLE}')`;
function oneTrue(rows,key) {if(!Array.isArray(rows)||rows.length!==1||rows[0]?.[key]!==true)stop('missing '+key+' proof');}
/** Diagnostic evidence only. No expected fingerprint is manufactured from the
 * observed database. A future review must first pin an independently reproduced
 * reference fingerprint before this can contribute to canonical admission. */
export async function inspectV28ReadOnly(tx,{phase}={}) {
  if(!['pre','post'].includes(phase)||typeof tx?.unsafe!=='function')stop('explicit read-only transaction and phase required');
  const mode=await tx.unsafe('SHOW transaction_read_only');
  if(mode.length!==1||mode[0]?.transaction_read_only!=='on')stop('read-only transaction required');
  oneTrue(await tx.unsafe(V28_ROLE_FENCE_SQL),'ready');
  const tables=await tx.unsafe(`SELECT count(*)::int AS tables,to_regclass('public.${V28_TABLE}') IS NOT NULL AS present FROM pg_tables WHERE schemaname='public'`);
  if(tables.length!==1||tables[0].tables!==(phase==='pre'?81:82)||tables[0].present!==(phase==='post'))stop('table count or phase drift');
  const result={phase,tables:tables[0].tables,allowsRelease:false,allowsMigration:false};
  if(phase==='pre')return Object.freeze(result);
  oneTrue(await tx.unsafe(V28_DIRECT_ACL_SQL),'ready');
  assertV28EffectiveAcl(await tx.unsafe(V28_ACL_SQL),await tx.unsafe(V28_COLUMN_ACL_SQL));
  const integrity=await tx.unsafe(V28_INTEGRITY_SQL);oneTrue(integrity,'tenant_bound');oneTrue(integrity,'revisions_valid');
  const catalog=await tx.unsafe(V28_CATALOG_SQL);
  if(catalog.length!==1||typeof catalog[0]?.catalog!=='string'||!catalog[0].catalog)stop('catalog unavailable');
  return Object.freeze({...result,observedCatalogSha256:createHash('sha256').update(catalog[0].catalog).digest('hex')});
}

/** Candidate append to the existing independently pinned V27 table inventory.
 * K2 must use an identical complete inventory on dump and restore, not 82 alone.
 * The caller must obtain v27 from readUlcSchemaCatalog(27)[27]. */
export function candidateV28Inventory(v27) {
  verifyV28MigrationSource();
  if(v27?.version!==27||v27.tableCount!==81||!Array.isArray(v27.tables)||v27.tables.length!==81||new Set(v27.tables).size!==81||v27.tables.includes(V28_TABLE)||v27.tables.some(t=>typeof t!=='string'||! /^[A-Za-z_][A-Za-z0-9_]*$/.test(t)))stop('invalid V27 inventory');
  return Object.freeze({version:28,tableCount:82,tables:Object.freeze([...v27.tables,V28_TABLE].sort())});
}
export function assertV28ExactTableInventory(candidate,actualNames) {
  if(candidate?.version!==28||candidate.tableCount!==82||!Array.isArray(candidate.tables)||candidate.tables.length!==82||new Set(candidate.tables).size!==82||!candidate.tables.includes(V28_TABLE)||!Array.isArray(actualNames)||actualNames.length!==82||new Set(actualNames).size!==82||JSON.stringify([...actualNames].sort())!==JSON.stringify([...candidate.tables].sort()))stop('backup/restore exact inventory drift');
  return true;
}
