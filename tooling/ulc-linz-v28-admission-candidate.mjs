import {V28_EXPORT_SQL,V28_RETENTION_SQL,V28_ERASURE_RECONCILIATION_SQL} from "../apps/ulc-linz/worker/v28-privacy-sql.ts";
export {V28_EXPORT_SQL,V28_RETENTION_SQL,V28_ERASURE_RECONCILIATION_SQL};
/** AP24 V28 candidate only: no provider access, credentials, migration or release.
 * Do not import into the live V27 lane until exact PostgreSQL proofs and review.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import childProcess from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import {readUlcSchemaCatalog,ULC_SCHEMA_REGISTRY_PATH,reviewedUlcInventoryIdentity} from './ulc-linz-production-only-schema-catalog.mjs';
import {buildUlcTransitionPlan,assessUlcTransitionObservations,combineUlcIsolatedTransitionReports,assessUlcOperationalTransition,ULC_TRANSITION_CHECKS} from './ulc-linz-production-only-transition-evidence.mjs';
import {inspectV28BundleDirectory} from './ulc-linz-v28-offline-bundle-evidence.mjs';
import {compiledTransitionCheckIds,transitionSoftwareExitCode} from "./ulc-linz-transition-compiled-checks.mjs";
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

// V28 is projected ONLY into an isolated candidate registry. Never add it to
// the checked-in runtime/production registry or change the release version.
const candidatePath='apps/ulc-linz/proposals/athlete-module-access-v28/compatibility-candidate.json';
const sha256=s=>createHash('sha256').update(s).digest('hex');
export function buildV28TransitionPlan(sourceSha){
  const read=path=>readFileSync(new URL(path,root));
  const registry=JSON.parse(read(ULC_SCHEMA_REGISTRY_PATH).toString());
  if(registry.releaseInventoryVersion!==27||registry.profiles.some(p=>p.version===28))stop('V28 must be isolated from runtime registry');
  const bytes=read(candidatePath),c=JSON.parse(bytes.toString());
  const migration=verifyV28MigrationSource(read(V28_SQL));
  if(c.fromVersion!==27||c.proposedVersion!==28||c.predecessorTableCount!==81||c.proposedTableCount!==82||
     c.targetTableCount!==82||c.migration?.path!==V28_SQL||c.migration?.sha256!==migration.sha256||
     c.migration?.fromVersion!==27||c.migration?.version!==28||c.migrationSource?.path!==V28_SQL||
     c.migrationSource?.sha256!==migration.sha256||c.migrationSource?.executed!==false||
     c.catalogSeal?.expectedFingerprint!==null||c.activation?.status!=='blocked'||
     JSON.stringify(c.addedTables)!==JSON.stringify([V28_TABLE]))stop('candidate compatibility drift');
  const target=candidateV28Inventory(readUlcSchemaCatalog(27)[27]);
  const identity=reviewedUlcInventoryIdentity({28:target},28);
  const overlay=structuredClone(registry);
  overlay.profiles.push({version:28,contractPath:candidatePath,contractSha256:sha256(bytes),
    ...identity,baseContract:'v27'});
  return buildUlcTransitionPlan({read,registry:overlay,sourceSha,fromVersion:27,toVersion:28});
}

// Exact synthetic row multiset comparison for the isolated PG18 fixture.
// The SQL is intentionally not wired to the protected K2 runner. Its caller
// must first verify the isolated database names and exact table inventory.
export function buildV28IsolatedRowParitySql(tables){
  if(!Array.isArray(tables)||tables.length!==82||new Set(tables).size!==82||
     tables.some(t=>typeof t!=='string'||! /^[A-Za-z_][A-Za-z0-9_]*$/.test(t)))stop('invalid isolated row parity inventory');
  return 'SELECT * FROM ('+[...tables].sort().map(t=>`SELECT '${t}' AS name,count(*)::int AS rows,
    pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(COALESCE(
    pg_catalog.string_agg(to_jsonb(r)::text,pg_catalog.chr(10) ORDER BY to_jsonb(r)::text COLLATE "C"),''),'UTF8')),'hex') AS digest
    FROM public."${t}" r`).join(' UNION ALL ')+') parity ORDER BY name COLLATE "C"';
}

// Called only after the actual source/restore rehearsal has completed all of
// the existing assertions. The input is a diagnostic observation marker,
// not evidence authentication. The full operational/compiled/erasure gaps
// are intentionally never synthesized from a scoped SQL or source pass.
const scopedChecks=Object.freeze([
  'pre:inventory','pre:object-shape','post:inventory','post:object-shape',
  'post:structure-drift-denied','post:runtime-acl','post:unauthorized-acl-denied',
  'post:tenant-fence','post:tenant-race-denied','post:privacy-export',
  'post:privacy-retention','post:privacy-foreign-scope-denied',
  'post:unsealed-feature-denied','restore:inventory','restore:object-shape','restore:row-parity',
]);
export function buildV28RehearsalMarker({sourceSha,runId,jobKey,environmentSha256,proofSha256,observedAt,preTables,postTables,restoreTables,isolatedRowParityTables=0}={}){
  const plan=buildV28TransitionPlan(sourceSha);
  if(!Number.isSafeInteger(runId)||runId<=0||jobKey!=='identity-postgres-e2e'||
     !/^[a-f0-9]{64}$/.test(environmentSha256??'')||!/^[a-f0-9]{64}$/.test(proofSha256??'')||
     typeof observedAt!=='string'||!Number.isFinite(Date.parse(observedAt))||new Date(observedAt).toISOString()!==observedAt)
    stop('invalid isolated transition marker binding');
  const inventories={'pre:inventory':preTables,'post:inventory':postTables,'restore:inventory':restoreTables};
  if(![0,plan.postTables].includes(isolatedRowParityTables))stop('invalid isolated row parity count');
  const observations=ULC_TRANSITION_CHECKS.filter(c=>scopedChecks.includes(c.id)&&(c.id!=='restore:row-parity'||isolatedRowParityTables===plan.postTables)).map(({id,phase})=>({
    checkId:id,phase,scope:'isolated-postgres',sourceSha,planSha256:plan.planSha256,environmentSha256,runId,proofSha256,
    observedAt,status:'PASS',...(Object.hasOwn(inventories,id)?{tables:inventories[id]}:{})
  }));
  return {formatVersion:1,sourceSha,runId,jobKey,environmentSha256,planSha256:plan.planSha256,observations,
    evidenceAuthenticated:false,allowsRelease:false};
}

// Real numeric job IDs are supplied by the existing GitHub run/job retrieval
// after the run. Do not invent a numeric ID from GITHUB_JOB. No live authority.
export function assessV28RehearsalMarker(marker,{sourceSha,runId,jobId,now}={}){
  const plan=buildV28TransitionPlan(sourceSha);
  if(marker?.formatVersion!==1||marker.sourceSha!==sourceSha||marker.runId!==runId||
     marker.jobKey!=='identity-postgres-e2e'||marker.planSha256!==plan.planSha256||
     marker.evidenceAuthenticated!==false||marker.allowsRelease!==false||!Array.isArray(marker.observations)||
     marker.observations.some(r=>!scopedChecks.includes(r?.checkId)||Object.hasOwn(r,'jobId')))
    stop('foreign or expanded transition marker');
  const report=assessUlcTransitionObservations({plan,observations:marker.observations.map(r=>({...r,jobId})),
    runId,jobId,now,environmentSha256:marker.environmentSha256});
  if(report.status!=='blocked'||report.allowsRelease!==false)stop('isolated scope must remain blocked');
  return report;
}

// Offline consumption of the existing authenticated Actions readback: bind
// both unique markers to the actual exact run/job/step, not a local fixture
// or a later retry. The caller still authenticates the GitHub API/log source.
export function assessV28RunEvidence({sourceSha,run,job,log,now}={}){
  if(run?.head_sha!==sourceSha||run.event!=='pull_request'||run.path!=='.github/workflows/ci.yml'||
     run.run_attempt!==1||run.status!=='completed'||!Number.isSafeInteger(run.id)||run.id<=0||
     job?.run_id!==run.id||job.head_sha!==sourceSha||job.name!=='Identity PostgreSQL E2E'||job.status!=='completed'||
     !Number.isSafeInteger(job.id)||job.id<=0||!Array.isArray(job.steps)||
     typeof log!=='string'||Buffer.byteLength(log)>32*1024*1024)stop('isolated run provenance mismatch');
  const steps=job.steps.filter(s=>s.name==='Verify K2 quarantine restore structure and V28 on disposable PostgreSQL 18');
  if(steps.length!==1||steps[0].status!=='completed'||steps[0].conclusion!=='success')stop('isolated K2 step not successful');
  function parse(prefix){
    const rows=log.split(/\r?\n/).filter(l=>l.includes(prefix));
    if(rows.length!==1)stop('missing or ambiguous isolated proof marker');
    try{return JSON.parse(rows[0].slice(rows[0].indexOf(prefix)+prefix.length).trim());}
    catch{stop('invalid isolated proof marker');}
  }
  const proof=parse('AP24 V28 ISOLATED PG18 EVIDENCE '),marker=parse('ULC_TRANSITION_OBSERVATIONS_V1 ');
  const completed=Date.parse(steps[0].completed_at),started=Date.parse(steps[0].started_at);
  if(!Number.isFinite(completed)||!Number.isFinite(started)||completed<started||
     proof?.allowsRelease!==false||proof?.fullErasureVerified!==false||proof?.fullWorkerCompatibilityVerified!==false||
     !Array.isArray(marker?.observations)||
     (marker.observations.some(r=>r?.checkId==='restore:row-parity')!==(proof?.isolatedRowParityTables===82))||marker.observations.some(r=>r?.proofSha256!==sha256(JSON.stringify(proof))||
       !Number.isFinite(Date.parse(r?.observedAt))||Date.parse(r.observedAt)<started||Date.parse(r.observedAt)>completed+1000))
    stop('isolated proof digest or timing mismatch');
  const postgres=assessV28RehearsalMarker(marker,{sourceSha,runId:run.id,jobId:job.id,now});
  // Old runs may contain only the original isolated PostgreSQL evidence.
  // Never infer a compiled result from successful SQL/source-only probes.
  const plan=buildV28TransitionPlan(sourceSha);
  const optionalMarker=prefix=>{
    // Ignore shell command echoes, never actual JSON marker duplicates.
    const rows=log.split(/\r?\n/).filter(line=>line.includes(prefix+"{"));
    if(rows.length===0)return null;
    if(rows.length!==1)stop('ambiguous compiled evidence marker');
    const line=rows[0],at=Date.parse(line.split(" ")[0]);
    try{return {data:JSON.parse(line.slice(line.indexOf(prefix)+prefix.length).trim()),at};}
    catch{stop('invalid compiled evidence marker');}
  };
  const matrix=optionalMarker('AP24 COMPILED HTTP MATRIX '),report=optionalMarker('ULC_TRANSITION_CI_REPORT_V1 ');
  if(!matrix&&!report)return postgres;
  const step=(name,expected)=>{
    const matches=job.steps.filter(s=>s.name===name);
    if(matches.length!==1||matches[0].status!=='completed'||![expected].flat().includes(matches[0].conclusion))stop('compiled step not verified');
    const start=Date.parse(matches[0].started_at),end=Date.parse(matches[0].completed_at);
    if(!Number.isFinite(start)||!Number.isFinite(end)||end<start)stop('invalid compiled step timing');
    return [start,end];
  };
  const http=step('Verify exact AP24 compiled canonical HTTP matrix on disposable PostgreSQL','success');
  const finalName='Report software verification and enforce separate transition admission';
  const final=step(finalName,['success','failure']);
  if(!matrix||!report||!Number.isFinite(matrix.at)||!Number.isFinite(report.at)||matrix.at<http[0]||matrix.at>http[1]+1000||
    report.at<final[0]||report.at>final[1]+1000||report.at<matrix.at||report.at>now)stop('compiled marker timing mismatch');
  const m=matrix.data,r=report.data,c=r?.compatibility;
  if(job.steps.find(x=>x.name===finalName).conclusion==='success'&&
    (job.conclusion!=='success'||transitionSoftwareExitCode(r)!==0))stop('false successful software gate');
  if(r?.formatVersion!==1||r.sourceSha!==sourceSha||r.software!=='PASS'||r.infrastructure!=='PASS'||r.compiled!=='PASS'||
    r.releaseAdmission!=='BLOCKED'||r.allowsRelease!==false||r.allowsMigration!==false||r.allowsRestorePromotion!==false||
    c?.scope!=='isolated-compiled-http'||c.sourceSha!==sourceSha||c.planSha256!==plan.planSha256||
    c.evidenceAuthenticated!==false||c.verifiedRecoveryBuild!==false||c.allowsRelease!==false||
    m?.candidateSourceSha!==sourceSha||!(/^[a-f0-9]{64}$/).test(m.candidateJsSha256??'')||
    m.exactHistoricJs!==true||m.exactCandidateJs!==true||m.isolatedPostgres!==true||m.syntheticSignedSession!==true||
    m.outboundRequests!==0||m.allowsRelease!==false||m.allowsMigration!==false||m.allowsLegacyRollback!==false||
    m.candidateSigned!==false||m.currentProviderReceiptVerified!==false||!Array.isArray(m.matrix)||![5,6].includes(m.matrix.length))
    stop('compiled evidence binding mismatch');
  const expected=[['historical',plan.preTables],['candidate',plan.preTables],['historical',plan.postTables],['candidate',plan.postTables],['candidate',plan.preTables]];
  if(m.matrix.length===6)expected.push(['candidate',plan.postTables]);
  if(expected.some(([bundle,schema],i)=>m.matrix[i]?.bundle!==bundle||m.matrix[i].schema!==schema||
    (i===5?m.matrix[i].restored!==true:m.matrix[i].restored!==undefined)))stop('compiled matrix phase mismatch');
  const pass=row=>row?.session===200&&row?.protectedRead===200;
  const [oldPre,newPre,oldPost,newPost,newBack,restored]=m.matrix;
  const restore=m.isolatedRestore,acl=restore?.aclParity,owners=restore?.ownerReview;
  if(c.matrixSha256!==undefined||c.manifestSha256!==undefined){
    if(c.matrixSha256!==sha256(JSON.stringify(m))||!/^[a-f0-9]{64}$/.test(c.manifestSha256??''))stop('compiled matrix digest mismatch');
  }
  if(owners!==undefined&&(!restored||owners.owners!==8||owners.sourceAndRestoredDiagnosticMatch!==true||owners.fullErasureVerified!==false||owners.humanReviewRequired!==true))stop('invalid owner diagnostic');
  if((c.restoredOwnerDiagnosticParity===true)!==(owners!==undefined)||c.fullErasureVerified===true)stop('contradictory owner diagnostic');
  if(restored&&(!/^[a-f0-9]{64}$/.test(restore?.archiveSha256??'')||!/^\d+$/.test(restore?.sourceDatabaseOid??'')||
    !/^\d+$/.test(restore?.restoredDatabaseOid??'')||restore.sourceDatabaseOid===restore.restoredDatabaseOid||
    restore.rowParityTables!==plan.postTables||restored.validSignIn!==200))stop('compiled archive binding mismatch');
  const aclPassed=!!restored&&!!acl&&/^[a-f0-9]{64}$/.test(acl.sha256??'')&&acl.tableCount===plan.postTables&&acl.tenantFenceVerified===true&&acl.driftDenied===true;
  if(c.historicalPreCompatible!==pass(oldPre)||c.candidatePreCompatible!==pass(newPre)||c.historicalPostCompatible!==pass(oldPost)||
    c.candidatePostCompatible!==pass(newPost)||c.candidatePreAfterReversal!==pass(newBack)||c.candidateRestoredPostCompatible!==pass(restored)||
    (c.restoredAclAndTenantFence===true)!==aclPassed||m.old82Compatible!==pass(oldPost)||m.candidate82Compatible!==pass(newPost))
    stop('contradictory compiled evidence');
  const ids=compiledTransitionCheckIds(c);
  if(r.workerChecks!==undefined&&JSON.stringify(r.workerChecks)!==JSON.stringify(ids))stop('compiled check mapping mismatch');
  const environmentSha256=sha256(JSON.stringify({sourceSha,runId:run.id,jobId:job.id,scope:c.scope,candidateJsSha256:m.candidateJsSha256,archiveSha256:restore?.archiveSha256??null}));
  const proofSha256=sha256(JSON.stringify({matrix:m,report:r}));
  const observations=ULC_TRANSITION_CHECKS.filter(x=>ids.includes(x.id)).map(({id,phase})=>({
    checkId:id,phase,scope:c.scope,sourceSha,planSha256:plan.planSha256,environmentSha256,runId:run.id,jobId:job.id,
    proofSha256,observedAt:new Date(report.at).toISOString(),status:'PASS'
  }));
  const compiled=assessUlcTransitionObservations({plan,observations,environmentSha256,runId:run.id,jobId:job.id,now,scope:c.scope});
  const combined=combineUlcIsolatedTransitionReports({plan,postgres,compiled,runId:run.id,jobId:job.id});
  // Only a new-format report with both digests can be bound to retained bytes.
  return Object.freeze({...combined,offlineRecoveryBinding:c.matrixSha256&&c.manifestSha256?Object.freeze({
    sourceSha,planSha256:plan.planSha256,runId:run.id,jobId:job.id,proofSha256,
    candidateJsSha256:m.candidateJsSha256,manifestSha256:c.manifestSha256,observedAt:new Date(report.at).toISOString(),
    candidatePreCompatible:c.candidatePreCompatible,candidatePostCompatible:c.candidatePostCompatible,
    candidateRestoredPostCompatible:c.candidateRestoredPostCompatible,
  }):null});
}

// Only the already tested AP24 build is covered by the independently reviewed
// GitHub signer on Main. Never promote this historical proof to another HEAD.
// The reviewed Python helper verifies ZIP bytes, every candidate file and the
// signed predicate via gh attestation verify; no caller-supplied result or key.
const githubRecoveryBinding=Object.freeze({
  sourceSha:'97548a85a6825aced09be853b6829bd0d7f888e1',
  planSha256:'82f18dedb934b3c375c80eb2ee9fac68977e43b9d87d614d6350b4339fbe4a06',
  runId:52276665901,jobId:161666574001,
  proofSha256:'9338decee841f9e58db21859379e9c93ed57f426b999cb887b86cb47acf50c6f',
  candidateJsSha256:'5d44e58ffa8780ddecdde54a2b0b9adce9bdb5f41b0e55cd1a1e986184516cc5',
  manifestSha256:'5f74f0d02d61d555d2c49e775febbdfadb40a8065bcae3f706c814c6dedebc97',
  observedAt:'2026-12-28T10:37:19.556Z',
  candidatePreCompatible:true,candidatePostCompatible:true,candidateRestoredPostCompatible:true
});
const githubRecoverySigner='595bce0eaa81d8945f6841d11807c005b4c2f23a';
// AP24 #1063, CI #7630, attestation #88241821. Expected binding was
// independently reconstructed from the authenticated GitHub run/logs and original ZIP.
// Reuse the reviewed Main verifier; the signed predicate is not a source of expected values.
const attestedRecoveryBinding=Object.freeze({
  "formatVersion": 1,
  "kind": "ulc-github-recovery-verification-v1",
  "repository": "martinirrgeher-cloud/appbasis",
  "sourceSha": "354bd8e91a9fb874911541de086a3051af0f9048",
  "planSha256": "ffc562a8a122e1ccfe55c190a0f3840525252432248224353e78b86e1a15534b",
  "runId": 52388821587,
  "jobId": 162047931536,
  "artifactId": 18088847735,
  "zipSha256": "53f81fbe211705b74531e50d0315c3804c2e0d078a75d433f29b6c7f08e0487c",
  "proofSha256": "0318c8efc00ae6b5522f173d65aa8990076c78164dfd66222a9ce79ec7cb88cd",
  "matrixSha256": "152da17ae3838efe319d3af3bea6033e0ea3dce59b7d5d49c07c73d5131a9d57",
  "candidateJsSha256": "785fa17f2f2edde9874bab225b34388be6da14bc3187076caee6300faaeb942a",
  "manifestSha256": "3040525fa027e6721deac7a39ef04518b38b5e3f63c9b3b6ac07c97748ea99ad",
  "allFilesSha256": "6b029aa52eaa7b1ae6af2a3f38e46f5e5673ad99399559d5a26675fc2ba13dab",
  "observedAt": "2026-12-28T21:29:42.275Z",
  "candidatePreCompatible": true,
  "candidatePostCompatible": true,
  "candidateRestoredPostCompatible": true,
  "originalBuildProvenance": false,
  "providerReceiptVerified": false,
  "allowsRelease": false,
  "allowsMigration": false,
  "allowsRestorePromotion": false,
  "allowsLegacyRollback": false
});
const attestedRecoverySigner='e0685b0dfcddc564650427c4dd0f63ee57b9ad84';
const attestedRecoveryFiles=Object.freeze([
  {
    "path": "canonical-protected.js",
    "hash": "785fa17f2f2edde9874bab225b34388be6da14bc3187076caee6300faaeb942a",
    "bytes": 5601773
  },
  {
    "path": "canonical-protected.js.map",
    "hash": "cc7b29379ddf8959d08bc603d8a4f0812612d15aa80f19ac793e04dc785d351f",
    "bytes": 9541191
  }
].map(Object.freeze));
const recoveryProofFor=b=>b?.candidateJsSha256===attestedRecoveryBinding.candidateJsSha256
  ? {binding:attestedRecoveryBinding,signer:attestedRecoverySigner,files:attestedRecoveryFiles,
     artifactId:attestedRecoveryBinding.artifactId,zipSha256:attestedRecoveryBinding.zipSha256,
     allFilesSha256:attestedRecoveryBinding.allFilesSha256,reusable:true}
  : {binding:githubRecoveryBinding,signer:githubRecoverySigner,files:originalRecoveryFiles,
     artifactId:18042462766,zipSha256:'313af29cea380533de2c7cf105e06990a86351e3c882d240d1687bb1c867b8cd',
     allFilesSha256:'b4e03c0deb0b8b2bccb1d15d37b6a9481303f7f7d39214fb5e43b9f0b93a9b6b',reusable:false};

// Protected offline consumer only; ZIP and bundle are data, never executed.
// Passing a JSON assertion instead of the original ZIP and signed bundle is
// impossible. The signer digest is pinned here, not taken from operator input.
export function verifyV28GithubRecoveryEvidence({binding,githubRecovery,now}={}){
  const proof=recoveryProofFor(binding);
  if(!Number.isFinite(now)||!binding||!Object.keys(githubRecoveryBinding).every(k=>binding[k]===proof.binding[k]))
    stop('GitHub recovery proof belongs to another or incomplete tested source');
  if(!githubRecovery||typeof githubRecovery!=='object'||Array.isArray(githubRecovery)||
    Object.keys(githubRecovery).length!==2||!['zip','bundle'].every(k=>Object.hasOwn(githubRecovery,k)&&typeof githubRecovery[k]==='string'&&githubRecovery[k].length>0))
    stop('GitHub recovery requires original ZIP and signed bundle only');
  let value;
  try{
    // Static adapter to the already reviewed reusable verify() API. Paths and
    // the independently pinned binding are argv data, never Python source.
    const args=proof.reusable?[
      '-c','import datetime,json,runpy,sys; from pathlib import Path; verify=runpy.run_path(sys.argv[1])["verify"]; print(json.dumps(verify(Path(sys.argv[2]),Path(sys.argv[3]),sys.argv[4],json.loads(sys.argv[5]),datetime.datetime.now(datetime.timezone.utc))))',
      fileURLToPath(new URL('./ulc-linz-production-only-recovery-attestation-reusable.py',import.meta.url)),
      githubRecovery.zip,githubRecovery.bundle,proof.signer,JSON.stringify(proof.binding)
    ]:[fileURLToPath(new URL('./ulc-linz-production-only-recovery-attestation.py',import.meta.url)),
      'verify','--zip',githubRecovery.zip,'--bundle',githubRecovery.bundle,'--trusted-main-sha',proof.signer];
    const out=childProcess.execFileSync('python3',args,
      {encoding:'utf8',timeout:120_000,maxBuffer:64*1024,stdio:['ignore','pipe','pipe']});
    value=JSON.parse(out);
  }catch{stop('GitHub recovery cryptographic verification failed');}
  const expected={status:'verified-offline-build',sourceSha:proof.binding.sourceSha,artifactId:proof.artifactId,
    providerReceiptVerified:false,allowsRelease:false,allowsMigration:false,allowsRestorePromotion:false,allowsLegacyRollback:false};
  const expiry=Date.parse(value?.expiresAt);
  if(!value||Object.keys(value).length!==Object.keys(expected).length+1||
    !Object.entries(expected).every(([k,v])=>value[k]===v)||!Number.isFinite(expiry)||
    new Date(expiry).toISOString()!==value.expiresAt||now>=expiry)
    stop('GitHub recovery verification returned foreign, expired or overclaimed evidence');
  return Object.freeze({...value,planSha256:binding.planSha256,candidateJsSha256:binding.candidateJsSha256,
    manifestSha256:binding.manifestSha256,allFilesSha256:proof.allFilesSha256,
    signerSourceSha:proof.signer,zipSha256:proof.zipSha256});
}

// Cross-build equivalence is narrower than source or ZIP identity. The
// original signed ZIP stays the recovery subject; the current tested build
// must match every executable/debug byte, the pinned schema contract and
// the exact generated README format. No new signature is claimed.
const originalRecoveryFiles=Object.freeze([
  Object.freeze({path:'canonical-protected.js',hash:githubRecoveryBinding.candidateJsSha256,bytes:5601537}),
  Object.freeze({path:'canonical-protected.js.map',hash:'71327f3456feef44a7389f166d38b17481a62562ab7684d68cd859eb8a26014a',bytes:9539986})
]);
export function assertV28RecoveryBuildEquivalence({binding,manifest,actual,readme}={}){
  const b=binding,r=manifest?.result,f=actual?.files;
  const proof=recoveryProofFor(b), original=proof.binding, originalFiles=proof.files;
  if(!b||b.sourceSha===original.sourceSha||
    b.planSha256!==buildV28TransitionPlan(b.sourceSha).planSha256||
    buildV28TransitionPlan(original.sourceSha).planSha256!==original.planSha256||
    b.candidatePreCompatible!==true||b.candidatePostCompatible!==true||b.candidateRestoredPostCompatible!==true||
    b.candidateJsSha256!==original.candidateJsSha256||
    !manifest||sha256(JSON.stringify(manifest))!==b.manifestSha256||
    r?.candidateSourceSha!==b.sourceSha||r?.candidateSigned!==false||
    r?.allowsRelease!==false||r?.allowsMigration!==false||
    !Array.isArray(f)||f.length!==3||!Array.isArray(manifest.candidateFiles)||
    JSON.stringify(f)!==JSON.stringify(manifest.candidateFiles)||
    actual.allFilesSha256!==sha256(JSON.stringify(f))||actual.allFilesSha256!==r.candidateAllFilesSha256||
    actual.jsSha256!==sha256(JSON.stringify([originalFiles[0]].map(({path,hash})=>({path,hash}))))||
    actual.jsSha256!==r.candidateJsSha256||
    !originalFiles.every(expected=>f.some(x=>x.path===expected.path&&x.hash===expected.hash&&x.bytes===expected.bytes)))
    stop('successor recovery artifact or transition contract not equivalent');
  const metadata=f.find(x=>x.path==='README.md');
  const match=typeof readme==='string'&&readme.match(/^This folder contains the built output assets for the worker "appbasis-ulc-linz-production" generated at (\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z)\.$/);
  if(!metadata||typeof readme!=='string'||metadata.bytes!==129||Buffer.byteLength(readme)!==metadata.bytes||sha256(readme)!==metadata.hash||
    !match||!Number.isFinite(Date.parse(match[1]))||new Date(match[1]).toISOString()!==match[1])
    stop('successor recovery README is not generated timestamp metadata');
  return Object.freeze({currentSourceSha:b.sourceSha,currentPlanSha256:b.planSha256,currentManifestSha256:b.manifestSha256,
    currentProofSha256:b.proofSha256,currentRunId:b.runId,currentJobId:b.jobId,
    executableAndSourceMapByteIdentical:true,onlyGeneratedTimestampMetadataDiffers:true});
}

// Protected caller must authenticate GitHub run/job/logs and retrieve the
// exact retained candidate. No credentials, upload, deployment or DB access
// here. An offline receipt is intentionally distinct from the LIVE receipt.
export async function assessV28OperationalAdmission({runEvidence,preRestore,postRestore,recovery,githubRecovery,now}={}){
  if(recovery!==undefined&&githubRecovery!==undefined)stop('ambiguous recovery proof mechanisms');
  const isolated=assessV28RunEvidence({...runEvidence,now});
  const plan=buildV28TransitionPlan(runEvidence.sourceSha);
  let input;
  if(recovery!==undefined){
    const binding=isolated.offlineRecoveryBinding;
    const manifest=recovery.manifest;
    if(!binding||!manifest||sha256(JSON.stringify(manifest))!==binding.manifestSha256||
      manifest.result?.candidateSourceSha!==plan.sourceSha||manifest.result?.candidateSigned!==false||
      !Array.isArray(manifest.candidateFiles))stop('recovery manifest not bound to exact compiled report');
    const actual=await inspectV28BundleDirectory(recovery.directory);
    const js=actual.files.filter(f=>/\.(?:m?js)$/.test(f.path));
    if(js.length!==1||js[0].path!=='canonical-protected.js'||js[0].hash!==binding.candidateJsSha256||
      actual.jsSha256!==manifest.result.candidateJsSha256||actual.allFilesSha256!==manifest.result.candidateAllFilesSha256||
      JSON.stringify(actual.files)!==JSON.stringify(manifest.candidateFiles))stop('recovery retained artifact byte mismatch');
    input={receipt:recovery.receipt,signature:recovery.signature,publicKey:recovery.publicKey,
      trustedKeySha256:recovery.trustedKeySha256,proof:{...binding,allFilesSha256:actual.allFilesSha256}};
  }
  const admission=assessUlcOperationalTransition({plan,isolated,preRestore,postRestore,recovery:input,now});
  if(githubRecovery===undefined)return admission;
  let evidence;
  const binding=isolated.offlineRecoveryBinding;
  const proof=recoveryProofFor(binding);
  if(binding?.sourceSha===proof.binding.sourceSha){
    evidence=verifyV28GithubRecoveryEvidence({binding,githubRecovery,now});
  }else{
    if(admission.sourceVerification!=='reported-complete'||!githubRecovery||
      Object.keys(githubRecovery).length!==3||!['zip','bundle','current'].every(k=>Object.hasOwn(githubRecovery,k))||
      !githubRecovery.current||Object.keys(githubRecovery.current).length!==2||
      typeof githubRecovery.current.directory!=='string'||!githubRecovery.current.manifest)
      stop('GitHub recovery proof belongs to another or incomplete tested source');
    const {zip,bundle,current}=githubRecovery;
    const actual=await inspectV28BundleDirectory(current.directory);
    const readme=readFileSync(join(current.directory,'README.md'),'utf8');
    const equivalence=assertV28RecoveryBuildEquivalence({binding,manifest:current.manifest,actual,readme});
    const original=verifyV28GithubRecoveryEvidence({binding:proof.binding,githubRecovery:{zip,bundle},now});
    evidence=Object.freeze({...original,...equivalence,attestedSourceSha:original.sourceSha,
      attestedPlanSha256:original.planSha256,attestsCurrentSource:false});
  }
  // The generic assessor remains fail-closed. Replace precisely its offline
  // recovery diagnostic after real signature verification, never any stage.
  const checks=Object.freeze(admission.checks.map(check=>check.id==='recovery:verified-compatible-build'?
    Object.freeze({...check,status:'verified-offline-build',reason:'LIVE_PROVIDER_BINDING_STILL_REQUIRED',evidence}):check));
  return Object.freeze({...admission,checks});
}
