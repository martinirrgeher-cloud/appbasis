import {V28_EXPORT_SQL,V28_RETENTION_SQL,V28_ERASURE_RECONCILIATION_SQL} from "../apps/ulc-linz/worker/v28-privacy-sql.ts";
export {V28_EXPORT_SQL,V28_RETENTION_SQL,V28_ERASURE_RECONCILIATION_SQL};
/** AP24 V28 candidate only: no provider access, credentials, migration or release.
 * Do not import into the live V27 lane until exact PostgreSQL proofs and review.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import {V28_TABLE,V28_CATALOG_SQL,V28_TENANT_FENCE_SQL} from '../apps/ulc-linz/worker/v28-schema-contract.ts';
export {V28_TABLE,V28_CATALOG_SQL,V28_TENANT_FENCE_SQL};
export const V28_SQL = 'apps/ulc-linz/proposals/athlete-module-access-v28/migrations/0027_ulc_linz_athlete_module_delegation.sql';
export const V28_SQL_SHA256 = '2bf7137dfbbaaeb78128b241caf088a028bb1860c3c91942868d3067ab17a95a';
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
  oneTrue(await tx.unsafe(`SELECT (${V28_TENANT_FENCE_SQL}) AS ready`),'ready');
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

// Read-only, supplemental point-in-time diagnostic. No production caller.
// Counts are not an erasure certificate, eight-owner report or restore gate.
export async function inspectV28ErasureReconciliation(tx,{organizationId,subjectId,completedAt,asOf}={}){
 const validId=v=>typeof v==='string'&&v.length>0&&v.length<=200&&v.trim()===v&&!/[\x00-\x1f\x7f]/.test(v);
 const validTime=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
 if(!validId(organizationId)||!validId(subjectId)||!validTime(completedAt)||!validTime(asOf)||completedAt>asOf)stop('invalid erasure reconciliation request');
 const modes=await tx.unsafe('SHOW transaction_read_only');
 if(modes.length!==1||modes[0]?.transaction_read_only!=='on')stop('erasure requires read-only transaction');
 const rows=await tx.unsafe(V28_ERASURE_RECONCILIATION_SQL,[organizationId,subjectId,completedAt,asOf]);
 const r=rows[0];const count=v=>Number.isSafeInteger(v)&&v>=0;
 if(rows.length!==1||!count(r?.linked_markers)||!count(r?.exact_markers)||r.exact_markers>r.linked_markers)stop('invalid erasure marker evidence');
 const linked=r.linked_markers===1&&r.exact_markers===1;
 if(linked?(!count(r.subject_rows)||!count(r.actor_rows)):(r.subject_rows!==null||r.actor_rows!==null))stop('invalid erasure residual evidence');
 return Object.freeze({schemaVersion:28,scope:'delegation-table-single-organization',asOf,
  status:!linked?'unverified-marker':r.subject_rows||r.actor_rows?'residual-present':'no-local-residual',
  subjectRows:r.subject_rows,actorRows:r.actor_rows,crossOrganizationActorReviewRequired:true,
  fullErasureVerified:false,allowsRestorePromotion:false,allowsRelease:false});
}

// Offline owner diagnostic only. Never return this cross-tenant count to a
// tenant administrator or include it in the account export. Exact historical
// link is mandatory; the local reconciliation stays organization-only.
export const V28_GLOBAL_ACTOR_RECONCILIATION_SQL = `WITH markers AS (
 SELECT identity_id,completed_at FROM public.ulc_linz_lifecycle_deletion
 WHERE organization_id=$1 AND subject_id=$2 AND source_role='athlete'
 AND completed_at<=$4::timestamptz AND purge_after>$4::timestamptz
), proof AS (
 SELECT count(*)::int AS linked_markers,
 count(*) FILTER (WHERE completed_at=$3::timestamptz)::int AS exact_markers FROM markers
)
SELECT linked_markers,exact_markers,
 CASE WHEN linked_markers=1 AND exact_markers=1 THEN (
 SELECT count(*)::int FROM public.${V28_TABLE} d
 WHERE d.actor_principal_id IN (SELECT identity_id FROM markers)
 ) END AS global_actor_rows
FROM proof`;
