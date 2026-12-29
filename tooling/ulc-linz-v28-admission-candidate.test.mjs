import {test} from 'node:test';
import assert from 'node:assert/strict';
import {verifyV28MigrationSource,planV28Acl,V28_ROLES,assertV28EffectiveAcl,V28_EXPORT_SQL,V28_RETENTION_SQL,V28_CATALOG_SQL,V28_INTEGRITY_SQL,v28AdmissionStatus} from './ulc-linz-v28-admission-candidate.mjs';
test('pins SQL and remains blocked even when given invented evidence',()=>{
 assert.equal(verifyV28MigrationSource().postTables,82);
 assert.throws(()=>verifyV28MigrationSource(Buffer.from('SELECT 1')),/drift/);
 assert.deepEqual(v28AdmissionStatus({review:true,ci:true,acl:true}),v28AdmissionStatus());
 assert.equal(v28AdmissionStatus().allowsRelease,false);assert.equal(v28AdmissionStatus().allowsMigration,false);assert.equal(v28AdmissionStatus().allowsRestorePromotion,false);
});
test('ACL plan only targets the V28 table and restricts redaction to actor column',()=>{
 const p=planV28Acl();assert.equal(p.automaticApply,false);assert.equal(p.statements.length,5);
 assert.ok(p.statements.every(s=>s.includes('public.ulc_linz_athlete_module_delegation')));
 assert.match(p.statements[4],/GRANT UPDATE \(actor_principal_id\)/);assert.ok(!p.statements.join(' ').includes('WITH GRANT OPTION'));
});
const rights={[V28_ROLES.runtime]:['SELECT','INSERT'],[V28_ROLES.backup]:['SELECT'],[V28_ROLES.retention]:['SELECT','DELETE'],public:[]};
function matrix(){const t=[],c=[];for(const [role,allowed] of Object.entries(rights)){
 for(const privilege of ['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN'])t.push({role,privilege,allowed:allowed.includes(privilege),grantable:false});
 for(const attname of ['identity_id','organization_id','module_key','revision','role_revision','state','level','scope','actor_principal_id','created_at'])for(const privilege of ['SELECT','INSERT','UPDATE','REFERENCES'])c.push({role,attname,privilege,allowed:allowed.includes(privilege)||(role===V28_ROLES.retention&&attname==='actor_principal_id'&&privilege==='UPDATE'),grantable:false});
 }return [t,c];}
test('ACL matrix rejects missing, duplicate, public, column update and grant-option drift',()=>{
 assert.equal(assertV28EffectiveAcl(...matrix()),true);
 for(const change of [([t])=>t.pop(),([t])=>t[1]=t[0],([t])=>t.find(r=>r.role==='public'&&r.privilege==='SELECT').allowed=true,([t])=>t[0].grantable=true,([,c])=>c.find(r=>r.role===V28_ROLES.retention&&r.attname==='scope'&&r.privilege==='UPDATE').allowed=true,([,c])=>c.find(r=>r.role===V28_ROLES.runtime&&r.attname==='actor_principal_id'&&r.privilege==='UPDATE').allowed=true]){
  const m=matrix();change(m);assert.throws(()=>assertV28EffectiveAcl(...m),/ACL/);
 }
});
test('privacy SQL requires tenant and account, retains newest revision and excludes actor from export',()=>{
 assert.match(V28_EXPORT_SQL,/organization_id=\$1 AND identity_id=\$2/);assert.doesNotMatch(V28_EXPORT_SQL,/actor_principal_id/);
 assert.match(V28_RETENTION_SQL,/interval '12 months'/);assert.equal((V28_RETENTION_SQL.match(/d\.organization_id=\$2 AND d\.created_at/g)||[]).length,2);assert.match(V28_RETENTION_SQL,/n.module_key=d.module_key AND n.revision>d.revision/);assert.match(V28_RETENTION_SQL,/NOT EXISTS/);assert.match(V28_RETENTION_SQL,/SET actor_principal_id=NULL/);
 assert.match(V28_INTEGRITY_SQL,/m.organization_id=d.organization_id/);assert.match(V28_CATALOG_SQL,/pg_get_constraintdef/);assert.match(V28_CATALOG_SQL,/pg_get_indexdef/);
});
import {inspectV28ReadOnly,V28_ROLE_FENCE_SQL,V28_DIRECT_ACL_SQL,V28_ACL_SQL,V28_COLUMN_ACL_SQL,V28_TENANT_FENCE_SQL} from './ulc-linz-v28-admission-candidate.mjs';
function probe(phase,overrides={}){
 const calls=[];const [t,c]=matrix();return {calls,tx:{async unsafe(sql){calls.push(sql);if(sql==='SHOW transaction_read_only')return [{transaction_read_only:overrides.mode??'on'}];if(sql===V28_ROLE_FENCE_SQL)return [{ready:overrides.roles??true}];if(sql.includes('FROM pg_tables'))return [{tables:overrides.tables??(phase==='pre'?81:82),present:phase==='post'}];if(sql===V28_DIRECT_ACL_SQL)return [{ready:overrides.direct??true}];if(sql===`SELECT (${V28_TENANT_FENCE_SQL}) AS ready`)return [{ready:overrides.tenantFence??true}];if(sql===V28_ACL_SQL)return t;if(sql===V28_COLUMN_ACL_SQL)return c;if(sql===V28_INTEGRITY_SQL)return [{tenant_bound:overrides.tenant??true,revisions_valid:true}];if(sql===V28_CATALOG_SQL)return [{catalog:'synthetic catalog only'}];throw Error('unexpected query');}}};
}
test('read-only diagnostic fails closed; no migration or release authorization from observed metadata',async()=>{
 for(const phase of ['pre','post']){const f=probe(phase);const result=await inspectV28ReadOnly(f.tx,{phase});assert.equal(result.allowsRelease,false);assert.equal(result.allowsMigration,false);assert.equal(result.tables,phase==='pre'?81:82);assert.ok(f.calls.every(s=>/^(SHOW|SELECT)/.test(s)));}
 for(const options of [{mode:'off'},{roles:false},{tables:83},{direct:false},{tenantFence:false},{tenant:false}])await assert.rejects(inspectV28ReadOnly(probe('post',options).tx,{phase:'post'}),/STOP/);
});
import {candidateV28Inventory,assertV28ExactTableInventory,V28_TABLE} from './ulc-linz-v28-admission-candidate.mjs';
test('backup/restore candidate requires exact names, not simply 82 relations',()=>{
 const v27={version:27,tableCount:81,tables:Array.from({length:81},(_,i)=>'synthetic_'+i)};
 const c=candidateV28Inventory(v27);assert.equal(c.tableCount,82);assert.ok(c.tables.includes(V28_TABLE));assert.equal(assertV28ExactTableInventory(c,[...c.tables].reverse()),true);
 assert.throws(()=>assertV28ExactTableInventory(c,[...c.tables.slice(1),'foreign_table']),/drift/);
 assert.throws(()=>candidateV28Inventory({...v27,tables:[...v27.tables.slice(1),V28_TABLE]}),/invalid/);
});
import {createHash} from 'node:crypto';
import {ulcV28CatalogShapeSql,ulcV28FingerprintPinned} from '../apps/ulc-linz/worker/v28-schema-contract.ts';
import {readUlcSchemaCatalog} from './ulc-linz-production-only-schema-catalog.mjs';
import {ulcK2OwnerSchemaSql,ulcRestoreIntegritySql,ulcV28BackupOwnerSchemaSql,ulcV28RestoreIntegritySql,ulcV28IsolatedK2EvidenceSql} from './ulc-linz-k2-backup-plan.mjs';
import {assertV28NotGenericallyAdmitted} from './ulc-linz-v28-source-fence.mjs';
test('one shared reproduced fingerprint is required by runtime, backup and restore',()=>{
 assert.equal(ulcV28FingerprintPinned(),true);assert.match(ulcV28CatalogShapeSql(),/f129e1a28345a202af177af2d11ab7d1428d256f03cd965793cb2c9a0c56acc9/);
 for(const f of [ulcV28BackupOwnerSchemaSql,ulcV28RestoreIntegritySql]){
  assert.ok(f('neondb').includes(ulcV28CatalogShapeSql()));
  assert.throws(()=>f('preview'),/production database binding/);
 }
 const inventory=candidateV28Inventory(readUlcSchemaCatalog(27)[27]);
 assert.equal(inventory.tableCount,82);assert.equal(inventory.tables.filter(x=>x===V28_TABLE).length,1);
});
test('K2 SQL output remains byte-for-byte equal to reviewed AP26.4a/b baseline',()=>{
 const hash=s=>createHash('sha256').update(s).digest('hex');
 assert.equal(hash(ulcK2OwnerSchemaSql('neondb')),'8093afd22cff2dc2a4a4ff2a7bd2cb19dc2eb0ea2df7c5156cf099e92ba3e8e0');
 assert.equal(hash(ulcRestoreIntegritySql('neondb')),'3d3405fcc6c4c1faa6a7c075eb8855a61cbb285c68bea21cea0381b4b9c4e84a');
});
test('canonical source fence rejects V28 branch, PR and cumulative changed paths even with invented review evidence',()=>{
 for(const input of [{pr:{number:1063}},{pr:{head:{ref:'ap24-v28-athlete-delegation'}}},{changes:[{path:'apps/ulc-linz/proposals/athlete-module-access-v28/migrations/x.sql'}]},{changes:[{path:'apps/ulc-linz/worker/athlete-v28-protected-privacy.ts'}]},{changes:[{path:'renamed.ts',previousPath:'tooling/ulc-linz-v28-source-fence.mjs'}]}])assert.throws(()=>assertV28NotGenericallyAdmitted({...input,review:true,ci:true}),/V28 ADMISSION STOP/);
 assert.doesNotThrow(()=>assertV28NotGenericallyAdmitted({pr:{number:1062,head:{ref:'normal'}},changes:[{path:'apps/ulc-linz/worker/ui.ts'}]}));
});

import {readFileSync} from 'node:fs';
test('canonical source guard is placed before all alternative admission branches',()=>{
 const src=readFileSync(new URL('./ulc-linz-release-v2-admission.mjs',import.meta.url),'utf8');
 const routine=src.slice(src.indexOf('export function admitV2Release('));
 assert.ok(routine.indexOf('assertV28NotGenericallyAdmitted({pr,changes});')>=0);
 assert.ok(routine.indexOf('assertV28NotGenericallyAdmitted({pr,changes});')<routine.indexOf('const v27=v27Evidence!==undefined;'));
});

test('tenant fence includes the ordered composite FK and its referenced unique index in the shared catalog',()=>{
 const ddl=readFileSync(new URL('../apps/ulc-linz/proposals/athlete-module-access-v28/migrations/0027_ulc_linz_athlete_module_delegation.sql',import.meta.url),'utf8');
 assert.match(ddl,/CREATE UNIQUE INDEX ulc_linz_membership_identity_org_v28_uidx ON public\.ulc_linz_membership \(identity_id, organization_id\)/);
 assert.match(ddl,/FOREIGN KEY \(identity_id, organization_id\) REFERENCES public\.ulc_linz_membership\(identity_id, organization_id\)\s+ON UPDATE RESTRICT ON DELETE CASCADE NOT DEFERRABLE/);
 assert.match(V28_TENANT_FENCE_SQL,/k\.conkey=ARRAY/);assert.match(V28_TENANT_FENCE_SQL,/k\.confkey=ARRAY/);assert.match(V28_TENANT_FENCE_SQL,/i\.indexrelid=k\.conindid/);assert.match(V28_TENANT_FENCE_SQL,/k\.confupdtype='r'/);assert.match(V28_CATALOG_SQL,/'membershipIndex'/);assert.ok(V28_CATALOG_SQL.includes(V28_TENANT_FENCE_SQL));
});

test('isolated K2 proof does not open live or unbound V28 paths',()=>{
 const input={databaseName:'ulc_k2_integrity_123456abcdef',phase:'backup',referenceSha256:'a'.repeat(64)};
 for(const invalid of [{databaseName:'neondb'},{databaseName:'ulc_k2_recovered'},{databaseName:"ulc_k2_integrity_123456abcdef' OR true"},{phase:'deploy'},{referenceSha256:'invalid'}])assert.throws(()=>ulcV28IsolatedK2EvidenceSql({...input,...invalid}),/denied/);
 for(const phase of ['backup','restore']){const sql=ulcV28IsolatedK2EvidenceSql({...input,phase});assert.match(sql,/current_database\(\)='ulc_k2_integrity_123456abcdef'/);assert.match(sql,/current_setting\('transaction_read_only'\)='on'/);assert.match(sql,/session_user='postgres'/);assert.match(sql,/isolated_integrity_ok/);assert.match(sql,/membershipIndex/);}
 assert.throws(()=>ulcV28BackupOwnerSchemaSql('preview'),/production database binding/);assert.throws(()=>ulcV28RestoreIntegritySql('preview'),/production database binding/);
});

test('V28 operator remains in the existing protected typecheck lane and outside public privacy imports',()=>{
 const loadFile=p=>readFileSync(new URL('../apps/ulc-linz/'+p,import.meta.url),'utf8');
 const ordinary=JSON.parse(loadFile('tsconfig.json')),protectedLane=JSON.parse(loadFile('tsconfig.postgres-test.json'));
 assert.ok(ordinary.exclude.includes('worker/athlete-v28-protected-operator.ts'));
 assert.ok(ordinary.exclude.includes('test/athlete-v28-protected-operator.test.ts'));
 assert.ok(protectedLane.include.includes('worker/**/*.ts'));
 assert.ok(protectedLane.include.includes('test/athlete-v28-protected-operator.test.ts'));
 assert.doesNotMatch(loadFile('worker/athlete-v28-protected-privacy.ts'),/@appbasis\/database|@appbasis\/identity\/better-auth|protected-lifecycle-operations|athlete-v28-protected-operator/);
 assert.match(loadFile('worker/athlete-v28-protected-operator.ts'),/createUlcLinzProtectedLifecycleOperations\(options\)/);
});

import {V28_RUNTIME_ACL_SQL,ulcV28RuntimeReadinessSql} from '../apps/ulc-linz/worker/v28-schema-contract.ts';
test('Worker and isolated PG use one runtime ACL predicate; public column grants and missing seal block',()=>{
 const probe=ulcV28RuntimeReadinessSql();
 assert.ok(probe.includes(V28_RUNTIME_ACL_SQL));
 assert.ok(probe.includes(ulcV28CatalogShapeSql()));
 assert.match(probe,/current_user='ulc_linz_application'/);
 assert.match(probe,/='neondb_owner'/);
 assert.ok(V28_RUNTIME_ACL_SQL.includes("has_column_privilege('public',a.attrelid,a.attnum,'SELECT,INSERT,UPDATE,REFERENCES')"));
 const worker=readFileSync(new URL('../apps/ulc-linz/worker/athlete-module-delegation-postgres.ts',import.meta.url),'utf8');
 const isolated=readFileSync(new URL('./ulc-linz-v28-isolated-rehearsal.mjs',import.meta.url),'utf8');
 assert.ok(worker.includes('tx.unsafe(ulcV28RuntimeReadinessSql())'));
 assert.ok(isolated.includes("'SELECT ('+V28_RUNTIME_ACL_SQL+') AS ready'"));
 assert.ok(isolated.includes('q(ulcV28RuntimeReadinessSql())'));
});

import {inspectV28ErasureReconciliation,V28_ERASURE_RECONCILIATION_SQL} from './ulc-linz-v28-admission-candidate.mjs';
test('V28 erasure diagnostic returns local counts only with exactly one matching historical link',async()=>{
 const input={organizationId:'synthetic-org',subjectId:'synthetic-subject',completedAt:'2026-12-25T00:00:00.000Z',asOf:'2026-12-26T00:00:00.000Z'};
 const run=(r,mode='on',overrides={})=>inspectV28ErasureReconciliation({async unsafe(sql,params){
  if(sql==='SHOW transaction_read_only')return [{transaction_read_only:mode}];
  assert.equal(sql,V28_ERASURE_RECONCILIATION_SQL);assert.deepEqual(params,[input.organizationId,input.subjectId,input.completedAt,input.asOf]);return [r];
 }},{...input,...overrides});
 for(const [r,status] of [
  [{linked_markers:1,exact_markers:1,subject_rows:0,actor_rows:0},'no-local-residual'],
  [{linked_markers:1,exact_markers:1,subject_rows:0,actor_rows:2},'residual-present'],
  [{linked_markers:0,exact_markers:0,subject_rows:null,actor_rows:null},'unverified-marker'],
  [{linked_markers:2,exact_markers:1,subject_rows:null,actor_rows:null},'unverified-marker'],
  [{linked_markers:1,exact_markers:0,subject_rows:null,actor_rows:null},'unverified-marker']
 ]){
  const res=await run(r);assert.equal(res.status,status);assert.equal(res.subjectRows,r.subject_rows);assert.equal(res.actorRows,r.actor_rows);
  assert.equal(res.fullErasureVerified,false);assert.equal(res.allowsRelease,false);assert.equal(res.allowsRestorePromotion,false);assert.equal(res.crossOrganizationActorReviewRequired,true);
  assert.equal(Object.hasOwn(res,'identityId'),false);
 }
 for(const r of [{linked_markers:0,exact_markers:0,subject_rows:0,actor_rows:0},{linked_markers:1,exact_markers:1,subject_rows:null,actor_rows:0},{linked_markers:1,exact_markers:2,subject_rows:0,actor_rows:0}])await assert.rejects(run(r),/STOP/);
 await assert.rejects(run({},'off'),/read-only/);
 await assert.rejects(run({},'on',{asOf:'invalid'}),/invalid/);
});

import {V28_PROTECTED_ACL_SQL} from '../apps/ulc-linz/worker/v28-schema-contract.ts';
import {V28_GLOBAL_ACTOR_RECONCILIATION_SQL} from './ulc-linz-v28-admission-candidate.mjs';
test('protected ACL shares real predicate; global actor reconciliation remains offline-only',()=>{
 const source=readFileSync(new URL('../apps/ulc-linz/worker/athlete-v28-protected-privacy.ts',import.meta.url),'utf8');
 const rehearsal=readFileSync(new URL('./ulc-linz-v28-isolated-rehearsal.mjs',import.meta.url),'utf8');
 assert.ok(source.includes('AND (${V28_PROTECTED_ACL_SQL}) AS ready'));
 assert.ok(source.includes('[relation,runtimeRole,"neondb_owner"]'));
 assert.ok(V28_PROTECTED_ACL_SQL.includes("has_table_privilege($2,to_regclass($1),p||' WITH GRANT OPTION')"));
 assert.ok(V28_PROTECTED_ACL_SQL.includes("has_column_privilege($2,a.attrelid,a.attnum,'UPDATE,REFERENCES,SELECT WITH GRANT OPTION,INSERT WITH GRANT OPTION')"));
 assert.ok(rehearsal.includes("SELECT ('+V28_PROTECTED_ACL_SQL+') AS ready"));
 assert.ok(rehearsal.includes("session_user AS login,current_setting('transaction_read_only')"));
 assert.match(V28_GLOBAL_ACTOR_RECONCILIATION_SQL,/global_actor_rows/);
 assert.doesNotMatch(source,/V28_GLOBAL_ACTOR_RECONCILIATION_SQL/);
});

import {buildV28K2ProductionContract,buildV28K2IsolatedContract,inspectV28K2IsolatedPhase} from './ulc-linz-v28-k2-contract.mjs';
test('V28 K2 versioned paired caller is sealed for production, isolated only and binds both database names',async()=>{
 const a='ulc_k2_integrity_123456abcdef',b='ulc_k2_integrity_abcdef123456';
 assert.equal(buildV28K2ProductionContract('neondb').descriptor.tableCount,82);assert.equal(buildV28K2ProductionContract('neondb').allowsRelease,false);
 assert.throws(()=>buildV28K2ProductionContract(a),/binding/);
 for(const pair of [[a,a],[a,'neondb'],['ulc_k2_recovered',b],[a,b+"' OR true"]])assert.throws(()=>buildV28K2IsolatedContract(...pair),/disposable databases/);
 const c=buildV28K2IsolatedContract(a,b);assert.equal(c.descriptor.tableCount,82);assert.equal(c.descriptor.mode,'isolated-pg18');
 assert.notEqual(c.contractSha256,buildV28K2IsolatedContract(b,a).contractSha256);
 assert.equal(c.contractSha256,buildV28K2IsolatedContract(a,b).contractSha256);
 assert.equal(c.allowsRestorePromotion,false);assert.equal(c.allowsRelease,false);
 assert.match(c.sql.backup,new RegExp(a));assert.match(c.sql.restore,new RegExp(b));
 const queries=[];const client={begin:run=>run({unsafe:async query=>{queries.push(query);return [{isolated_integrity_ok:false}];}})};
 await assert.rejects(inspectV28K2IsolatedPhase(client,a,b,'restore'),/predicate denied/);
 assert.deepEqual(queries,['SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY',c.sql.restore]);
});


import {inspectV28BundleDirectory,describeV28BundleEvidence,V28_HISTORICAL_BUNDLE} from './ulc-linz-v28-offline-bundle-evidence.mjs';
import {mkdtemp,mkdir,writeFile,symlink,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
test('offline bundle hash exactly matches historical JS algorithm; mismatch and untested runtime remain blocked',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'v28-bundle-test-'));
 try{
  await mkdir(join(dir,'chunks'));await writeFile(join(dir,'z.js'),'original');await writeFile(join(dir,'chunks','a.mjs'),'chunk');await writeFile(join(dir,'extra.txt'),'metadata');
  const h=s=>createHash('sha256').update(s).digest('hex');
  const expected=h(JSON.stringify([{path:'chunks/a.mjs',hash:h('chunk')},{path:'z.js',hash:h('original')} ]));
  const a=await inspectV28BundleDirectory(dir);assert.equal(a.jsSha256,expected);assert.equal(a.files.length,3);
  await writeFile(join(dir,'extra.txt'),'other metadata');const b=await inspectV28BundleDirectory(dir);assert.equal(b.jsSha256,a.jsSha256);assert.notEqual(b.allFilesSha256,a.allFilesSha256);
  const candidateSha='1'.repeat(40),mismatch=describeV28BundleEvidence({old:a,candidate:b,candidateSha});
  assert.equal(mismatch.historicalReceiptJsDigestMatched,false);assert.equal(mismatch.outcome,'blocked-historical-js-digest-mismatch');
  const positive=describeV28BundleEvidence({old:{...a,jsSha256:V28_HISTORICAL_BUNDLE.bundleSha256},candidate:b,candidateSha});
  assert.equal(positive.historicalReceiptJsDigestMatched,true);assert.equal(positive.historicalNonJsParityVerified,false);assert.equal(positive.currentProviderReceiptVerified,false);assert.equal(positive.candidateSigned,false);assert.equal(positive.compiledHttpCompatibilityVerified,false);assert.equal(positive.allowsLegacyRollback,false);assert.equal(positive.allowsRelease,false);
  assert.throws(()=>describeV28BundleEvidence({old:a,candidate:b,candidateSha:'invalid'}),/invalid compiled bundle evidence/);
  await symlink(join(dir,'z.js'),join(dir,'link.js'));await assert.rejects(inspectV28BundleDirectory(dir),/symbolic link/);
 }finally{await rm(dir,{recursive:true,force:true});}
});

import {buildV28TransitionPlan,buildV28RehearsalMarker,assessV28RehearsalMarker} from './ulc-linz-v28-admission-candidate.mjs';
test('AP26.4c V28 candidate uses reviewed generic transition without registering a runtime profile',()=>{
 const sourceSha='a'.repeat(40),p=buildV28TransitionPlan(sourceSha);
 const catalog=readUlcSchemaCatalog(),old=catalog[27],candidate=candidateV28Inventory(old);
 assert.deepEqual(Object.keys(catalog),['24','25','26','27']);
 assert.equal(p.preTables,81);assert.equal(p.postTables,82);
 assert.equal(p.migrationSha256,verifyV28MigrationSource().sha256);
 assert.equal(p.preInventorySha256,createHash('sha256').update(old.tables.join('\n')).digest('hex'));
 assert.equal(p.postInventorySha256,createHash('sha256').update(candidate.tables.join('\n')).digest('hex'));
 assert.equal(ulcV28FingerprintPinned(),true);
});
test('AP26.4c partial rehearsal observations cannot replace compiled or operational proofs',()=>{
 const sourceSha='a'.repeat(40),runId=123,jobId=456,observedAt='2026-12-27T12:00:00.000Z';
 const preTables=readUlcSchemaCatalog(27)[27].tables,postTables=candidateV28Inventory(readUlcSchemaCatalog(27)[27]).tables;
 const input={sourceSha,runId,jobKey:'identity-postgres-e2e',environmentSha256:'b'.repeat(64),proofSha256:'c'.repeat(64),
  observedAt,preTables,postTables,restoreTables:postTables};
 const marker=buildV28RehearsalMarker(input);
 const options={sourceSha,runId,jobId,now:Date.parse(observedAt)};
 const result=assessV28RehearsalMarker(marker,options);
 assert.equal(result.status,'blocked');assert.equal(result.allowsRelease,false);assert.equal(result.evidenceAuthenticated,false);
 for(const id of ['pre:inventory','post:inventory','restore:inventory','post:tenant-fence','post:privacy-export'])
   assert.equal(result.checks.find(c=>c.id===id).status,'reported-pass');
 for(const id of ['pre:legacy-runtime','post:compatible-runtime','backup:authenticated-archive','post:privacy-erasure-all-owners',
   'restore:row-parity','restore:acl-and-tenant-fence','restore:erasure-reconciliation','restore:compatible-runtime','recovery:verified-compatible-build'])
   assert.equal(result.checks.find(c=>c.id===id).status,'blocked');
 const wrong=buildV28RehearsalMarker({...input,restoreTables:[...postTables.slice(1),'same_count_decoy']});
 assert.equal(assessV28RehearsalMarker(wrong,options).checks.find(c=>c.id==='restore:inventory').reason,'INVENTORY_MISMATCH');
 assert.throws(()=>assessV28RehearsalMarker(marker,{...options,runId:124}),/foreign/);
 assert.throws(()=>assessV28RehearsalMarker({...marker,observations:[...marker.observations,{...marker.observations[0],checkId:'recovery:verified-compatible-build'}]},options),/expanded/);
 assert.throws(()=>buildV28RehearsalMarker({...input,jobKey:'other'}),/invalid isolated/);
});

import {generateKeyPairSync,sign} from 'node:crypto';
import {assessV28OperationalAdmission,assessV28RunEvidence} from './ulc-linz-v28-admission-candidate.mjs';
test('AP26.4c binds both diagnostic markers to actual run/job metadata and successful isolated step',async()=>{
 const sourceSha='a'.repeat(40),runId=123,jobId=456,observedAt='2026-12-27T12:00:00.000Z';
 const preTables=readUlcSchemaCatalog(27)[27].tables,postTables=candidateV28Inventory(readUlcSchemaCatalog(27)[27]).tables;
 const proof={allowsRelease:false,fullErasureVerified:false,fullWorkerCompatibilityVerified:false};
 const marker=buildV28RehearsalMarker({sourceSha,runId,jobKey:'identity-postgres-e2e',environmentSha256:'b'.repeat(64),
  proofSha256:createHash('sha256').update(JSON.stringify(proof)).digest('hex'),observedAt,preTables,postTables,restoreTables:postTables});
 const run={id:runId,head_sha:sourceSha,event:'pull_request',path:'.github/workflows/ci.yml',run_attempt:1,status:'completed',conclusion:'failure'};
 const job={id:jobId,run_id:runId,head_sha:sourceSha,name:'Identity PostgreSQL E2E',status:'completed',conclusion:'failure',steps:[
  {name:'Verify K2 quarantine restore structure and V28 on disposable PostgreSQL 18',status:'completed',conclusion:'success',started_at:'2026-12-27T11:59:00Z',completed_at:'2026-12-27T12:01:00Z'}]};
 const log='2026-12-27T12:00:00Z # AP24 V28 ISOLATED PG18 EVIDENCE '+JSON.stringify(proof)+'\n2026-12-27T12:00:00Z # ULC_TRANSITION_OBSERVATIONS_V1 '+JSON.stringify(marker);
 const f={sourceSha,run,job,log,now:Date.parse(observedAt)+120000};
 assert.equal(assessV28RunEvidence(f).status,'blocked');
 const plan=buildV28TransitionPlan(sourceSha);
 const row=(bundle,schema,n)=>({bundle,schema,session:n,protectedRead:n});
 const matrix={candidateSourceSha:sourceSha,candidateJsSha256:'d'.repeat(64),exactHistoricJs:true,exactCandidateJs:true,
   isolatedPostgres:true,syntheticSignedSession:true,outboundRequests:0,allowsRelease:false,allowsMigration:false,allowsLegacyRollback:false,
   candidateSigned:false,currentProviderReceiptVerified:false,old82Compatible:false,candidate82Compatible:true,
   matrix:[row('historical',81,200),row('candidate',81,200),row('historical',82,500),row('candidate',82,200),row('candidate',81,200),{...row('candidate',82,200),restored:true,validSignIn:200}],
   isolatedRestore:{archiveSha256:'e'.repeat(64),sourceDatabaseOid:'10',restoredDatabaseOid:'11',rowParityTables:82}};
 const report={formatVersion:1,sourceSha,software:'PASS',infrastructure:'PASS',compiled:'PASS',releaseAdmission:'BLOCKED',
   allowsRelease:false,allowsMigration:false,allowsRestorePromotion:false,compatibility:{scope:'isolated-compiled-http',sourceSha,planSha256:plan.planSha256,
   historicalPreCompatible:true,candidatePreCompatible:true,historicalPostCompatible:false,candidatePostCompatible:true,candidatePreAfterReversal:true,
   candidateRestoredPostCompatible:true,verifiedRecoveryBuild:false,evidenceAuthenticated:false,allowsRelease:false}};
 const steps=[...job.steps,{name:'Verify exact AP24 compiled canonical HTTP matrix on disposable PostgreSQL',status:'completed',conclusion:'success',started_at:'2026-12-27T12:01:00Z',completed_at:'2026-12-27T12:01:30Z'},
 {name:'Report software verification and enforce separate transition admission',status:'completed',conclusion:'failure',started_at:'2026-12-27T12:01:30Z',completed_at:'2026-12-27T12:02:00Z'}];
 const withCompiled=(m=matrix,r=report)=>({...f,job:{...job,steps},log:log+'\n2026-12-27T12:01:20Z AP24 COMPILED HTTP MATRIX '+JSON.stringify(m)+'\n2026-12-27T12:01:45Z ULC_TRANSITION_CI_REPORT_V1 '+JSON.stringify(r)});
 const combined=assessV28RunEvidence(withCompiled());
 assert.equal(combined.scope,'isolated-transition');
 const operational=await assessV28OperationalAdmission({runEvidence:withCompiled(),now:f.now});
 assert.equal(operational.sourceVerification,'blocked'); // fixture lacks row/ACL parity
 assert.equal(operational.stages.beforeMigration,'blocked');
 assert.equal(operational.checks.length,4);
 assert.equal(operational.checks.every(c=>c.status==='blocked'),true);
 assert.equal(operational.allowsMigration,false);
 await assert.rejects(assessV28OperationalAdmission({runEvidence:withCompiled(),now:f.now,recovery:{}}),/manifest not bound/);
 await assert.rejects(assessV28OperationalAdmission({runEvidence:withCompiled(),now:f.now,githubRecovery:{zip:'x',bundle:'y'}}),/another or incomplete/);
 await assert.rejects(assessV28OperationalAdmission({runEvidence:withCompiled(),now:f.now,recovery:{},githubRecovery:{}}),/ambiguous recovery/);
 const dir=await mkdtemp(join(tmpdir(),'ap24-operational-test-'));
 try{
   const bytes='export default {};';
   await writeFile(join(dir,'canonical-protected.js'),bytes);
   await writeFile(join(dir,'README.md'),'synthetic offline test');
   const actual=await inspectV28BundleDirectory(dir);
   const candidateJsSha256=createHash('sha256').update(bytes).digest('hex');
   const manifest={result:{candidateSourceSha:sourceSha,candidateSigned:false,candidateJsSha256:actual.jsSha256,candidateAllFilesSha256:actual.allFilesSha256},candidateFiles:actual.files};
   const m={...matrix,candidateJsSha256};
   const r={...report,compatibility:{...report.compatibility,matrixSha256:createHash('sha256').update(JSON.stringify(m)).digest('hex'),manifestSha256:createHash('sha256').update(JSON.stringify(manifest)).digest('hex')}};
   const runEvidence=withCompiled(m,r),binding=assessV28RunEvidence(runEvidence).offlineRecoveryBinding;
   const {publicKey,privateKey}=generateKeyPairSync('ed25519');
   const trustedKeySha256=createHash('sha256').update(publicKey.export({type:'spki',format:'der'})).digest('hex');
   const receipt={formatVersion:1,kind:'ulc-offline-recovery-build-v1',sourceSha,planSha256:plan.planSha256,runId,jobId,
     proofSha256:binding.proofSha256,candidateJsSha256,manifestSha256:binding.manifestSha256,allFilesSha256:actual.allFilesSha256,
     signedAt:'2026-12-27T12:02:00.000Z',expiresAt:'2026-12-28T12:02:00.000Z'};
   const signature=sign(null,Buffer.from(JSON.stringify(receipt)),privateKey).toString('base64');
   const recovery={directory:dir,manifest,receipt,signature,publicKey:publicKey.export({type:'spki',format:'pem'}),trustedKeySha256};
   const op=await assessV28OperationalAdmission({runEvidence,recovery,now:f.now});
   assert.equal(op.checks[0].status,'verified-offline-build');
   assert.equal(op.checks[0].evidence.providerReceiptVerified,false);
   assert.equal(op.allowsRelease,false);assert.equal(op.allowsMigration,false);assert.equal(op.allowsLegacyRollback,false);
   assert.equal(op.checks.slice(1).every(c=>c.status==='blocked'),true);
   for(const [patch,pattern] of [[{trustedKeySha256:'0'.repeat(64)},/untrusted/],[{receipt:{...receipt,expiresAt:'2026-12-29T12:02:00.000Z'}},/signature/],[{receipt:{...receipt,jobId:999}},/bound/],[{signature:'x'},/signature/]]){
     await assert.rejects(assessV28OperationalAdmission({runEvidence,recovery:{...recovery,...patch},now:f.now}),pattern);
   }
   await assert.rejects(assessV28OperationalAdmission({runEvidence,recovery,now:Date.parse(receipt.expiresAt)}),/expired/);
   await writeFile(join(dir,'README.md'),'tampered');
   await assert.rejects(assessV28OperationalAdmission({runEvidence,recovery,now:f.now}),/byte mismatch/);
 }finally{await rm(dir,{recursive:true,force:true});}

 assert.equal(combined.checks.filter(c=>c.status==='reported-pass').length,18); // fixture has no row parity
 for(const id of ['pre:legacy-runtime','post:compatible-runtime','restore:compatible-runtime'])
   assert.equal(combined.checks.find(c=>c.id===id).evidenceScope,'isolated-compiled-http');
 for(const id of ['backup:authenticated-archive','post:privacy-erasure-all-owners','restore:erasure-reconciliation','recovery:verified-compatible-build'])
   assert.equal(combined.checks.find(c=>c.id===id).status,'blocked');
 const withAcl={...matrix,isolatedRestore:{...matrix.isolatedRestore,aclParity:{sha256:'f'.repeat(64),tableCount:82,tenantFenceVerified:true,driftDenied:true}}};
 const aclReport={...report,compatibility:{...report.compatibility,restoredAclAndTenantFence:true}};
 assert.equal(assessV28RunEvidence(withCompiled(withAcl,aclReport)).checks.find(c=>c.id==='restore:acl-and-tenant-fence').status,'reported-pass');
 const successfulFinal=f=>({...f,job:{...f.job,conclusion:'success',steps:f.job.steps.map(s=>s.name==='Report software verification and enforce separate transition admission'?{...s,conclusion:'success'}:s)}});
 assert.equal(assessV28RunEvidence(successfulFinal(withCompiled(withAcl,aclReport))).checks.find(c=>c.id==='restore:acl-and-tenant-fence').status,'reported-pass');
 assert.throws(()=>assessV28RunEvidence(successfulFinal(withCompiled())),/false successful software gate/);
 assert.throws(()=>assessV28RunEvidence(withCompiled(matrix,aclReport)),/contradictory/);
 const digestReport={...report,compatibility:{...report.compatibility,matrixSha256:createHash('sha256').update(JSON.stringify(matrix)).digest('hex'),manifestSha256:'a'.repeat(64)}};
 assert.equal(assessV28RunEvidence(withCompiled(matrix,digestReport)).scope,'isolated-transition');
 assert.throws(()=>assessV28RunEvidence(withCompiled({...matrix,candidateJsSha256:'b'.repeat(64)},digestReport)),/digest mismatch/);
 assert.throws(()=>assessV28RunEvidence(withCompiled({...matrix,candidateSourceSha:'c'.repeat(40)})),/binding/);
 assert.throws(()=>assessV28RunEvidence(withCompiled(matrix,{...report,allowsRelease:true})),/binding/);
 assert.throws(()=>assessV28RunEvidence({...withCompiled(),log:withCompiled().log+'\n2026-12-27T12:01:20Z AP24 COMPILED HTTP MATRIX '+JSON.stringify(matrix)}),/ambiguous/);

 assert.throws(()=>assessV28RunEvidence({...f,run:{...run,run_attempt:2}}),/provenance/);
 assert.throws(()=>assessV28RunEvidence({...f,log:log+'\n'+log}),/ambiguous/);
 assert.throws(()=>assessV28RunEvidence({...f,log:log.replace('"fullWorkerCompatibilityVerified":false','"fullWorkerCompatibilityVerified":true')}),/digest or timing/);
 assert.throws(()=>assessV28RunEvidence({...f,job:{...job,steps:[{...job.steps[0],conclusion:'failure'}]}}),/not successful/);
});

import {buildV28IsolatedRowParitySql} from './ulc-linz-v28-admission-candidate.mjs';
test('AP26.4c isolated row parity covers all exact names, preserves duplicate rows and refuses unsafe names',()=>{
 const names=candidateV28Inventory(readUlcSchemaCatalog(27)[27]).tables;
 const query=buildV28IsolatedRowParitySql(names);
 assert.equal(query,buildV28IsolatedRowParitySql([...names].reverse()));
 assert.equal((query.match(/FROM public\."/g)||[]).length,82);
 assert.match(query,/string_agg\(to_jsonb\(r\)::text/);
 assert.throws(()=>buildV28IsolatedRowParitySql([...names.slice(1),names[1]]),/invalid isolated/);
 assert.throws(()=>buildV28IsolatedRowParitySql([...names.slice(1),'bad"; DROP TABLE x']),/invalid isolated/);
 const sourceSha='a'.repeat(40),runId=123,jobId=456,observedAt='2026-12-27T12:00:00.000Z';
 const input={sourceSha,runId,jobKey:'identity-postgres-e2e',environmentSha256:'b'.repeat(64),proofSha256:'c'.repeat(64),observedAt,preTables:readUlcSchemaCatalog(27)[27].tables,postTables:names,restoreTables:names,isolatedRowParityTables:82};
 const report=assessV28RehearsalMarker(buildV28RehearsalMarker(input),{sourceSha,runId,jobId,now:Date.parse(observedAt)});
 assert.equal(report.checks.find(c=>c.id==='restore:row-parity').status,'reported-pass');
 assert.equal(report.allowsRestorePromotion,false);assert.equal(report.allowsRelease,false);
 assert.throws(()=>buildV28RehearsalMarker({...input,isolatedRowParityTables:81}),/invalid isolated row parity count/);
});

import childProcess from 'node:child_process';
import {verifyV28GithubRecoveryEvidence} from './ulc-linz-v28-admission-candidate.mjs';
test('GitHub recovery uses only the pinned historic proof and actual verifier, not pasted claims',t=>{
 const binding={sourceSha:'97548a85a6825aced09be853b6829bd0d7f888e1',
  planSha256:'82f18dedb934b3c375c80eb2ee9fac68977e43b9d87d614d6350b4339fbe4a06',
  runId:52276665901,jobId:161666574001,proofSha256:'9338decee841f9e58db21859379e9c93ed57f426b999cb887b86cb47acf50c6f',
  candidateJsSha256:'5d44e58ffa8780ddecdde54a2b0b9adce9bdb5f41b0e55cd1a1e986184516cc5',
  manifestSha256:'5f74f0d02d61d555d2c49e775febbdfadb40a8065bcae3f706c814c6dedebc97',
  observedAt:'2026-12-28T10:37:19.556Z',candidatePreCompatible:true,candidatePostCompatible:true,candidateRestoredPostCompatible:true};
 const claim={status:'verified-offline-build',sourceSha:binding.sourceSha,artifactId:18042462766,expiresAt:'2027-01-27T20:38:50.862Z',
  providerReceiptVerified:false,allowsRelease:false,allowsMigration:false,allowsRestorePromotion:false,allowsLegacyRollback:false};
 const input={binding,githubRecovery:{zip:'/protected/original.zip',bundle:'/protected/attestation.jsonl'},now:Date.parse('2026-12-28T21:00:00Z')};
 let calls=0,result=claim,failed=false;
 t.mock.method(childProcess,'execFileSync',(exe,args,opts)=>{
  calls++;assert.equal(exe,'python3');assert.match(args[0],/ulc-linz-production-only-recovery-attestation\.py$/);
  assert.deepEqual(args.slice(1),['verify','--zip',input.githubRecovery.zip,'--bundle',input.githubRecovery.bundle,'--trusted-main-sha','595bce0eaa81d8945f6841d11807c005b4c2f23a']);
  assert.equal(opts.timeout,120000);assert.equal(opts.shell,undefined);
  if(failed)throw Error('signature rejected');return JSON.stringify(result);
 });
 for(const changed of [{sourceSha:'a'.repeat(40)},{proofSha256:'0'.repeat(64)},{candidateRestoredPostCompatible:false},{jobId:1},{planSha256:'f'.repeat(64)}])
  assert.throws(()=>verifyV28GithubRecoveryEvidence({...input,binding:{...binding,...changed}}),/another or incomplete/);
 assert.throws(()=>verifyV28GithubRecoveryEvidence({...input,githubRecovery:claim}),/ZIP and signed bundle/);
 assert.throws(()=>verifyV28GithubRecoveryEvidence({...input,githubRecovery:{...input.githubRecovery,signerSourceSha:'a'.repeat(40)}}),/ZIP and signed bundle/);
 assert.equal(calls,0);
 const verified=verifyV28GithubRecoveryEvidence(input);
 assert.equal(verified.status,'verified-offline-build');assert.equal(verified.allowsRelease,false);
 assert.equal(verified.allowsRestorePromotion,false);assert.equal(verified.providerReceiptVerified,false);
 for(const patch of [{sourceSha:'a'.repeat(40)},{artifactId:1},{allowsMigration:true},{extra:true},{expiresAt:'2026-12-28T20:00:00.000Z'}]){
  result={...claim,...patch};assert.throws(()=>verifyV28GithubRecoveryEvidence(input),/foreign, expired or overclaimed/);
 }
 failed=true;assert.throws(()=>verifyV28GithubRecoveryEvidence(input),/cryptographic verification failed/);
});

import {assertV28RecoveryBuildEquivalence} from './ulc-linz-v28-admission-candidate.mjs';
test('successor recovery reuses only identical JS and source-map and timestamp-only metadata',()=>{
 const sourceSha='b'.repeat(40),plan=buildV28TransitionPlan(sourceSha);
 const hash=x=>createHash('sha256').update(x).digest('hex');
 const js={path:'canonical-protected.js',hash:'5d44e58ffa8780ddecdde54a2b0b9adce9bdb5f41b0e55cd1a1e986184516cc5',bytes:5601537};
 const map={path:'canonical-protected.js.map',hash:'71327f3456feef44a7389f166d38b17481a62562ab7684d68cd859eb8a26014a',bytes:9539986};
 const readme='This folder contains the built output assets for the worker "appbasis-ulc-linz-production" generated at 2026-12-28T20:53:44.042Z.';
 const evidence=(files=[js,map,{path:'README.md',hash:hash(readme),bytes:Buffer.byteLength(readme)}],text=readme)=>{
  const actual={files,jsSha256:hash(JSON.stringify([{path:js.path,hash:js.hash}])),allFilesSha256:hash(JSON.stringify(files))};
  const manifest={candidateFiles:files,result:{candidateSourceSha:sourceSha,candidateSigned:false,allowsRelease:false,allowsMigration:false,
    candidateJsSha256:actual.jsSha256,candidateAllFilesSha256:actual.allFilesSha256}};
  const binding={sourceSha,planSha256:plan.planSha256,manifestSha256:hash(JSON.stringify(manifest)),candidateJsSha256:js.hash,
    candidatePreCompatible:true,candidatePostCompatible:true,candidateRestoredPostCompatible:true,proofSha256:'c'.repeat(64),runId:123,jobId:456};
  return {binding,manifest,actual,readme:text};
 };
 const baseline=evidence(),result=assertV28RecoveryBuildEquivalence(baseline);
 assert.equal(result.executableAndSourceMapByteIdentical,true);
 assert.equal(result.currentSourceSha,sourceSha);
 const files=baseline.actual.files;
 for(const altered of [[{...js,hash:'a'.repeat(64)},map,files[2]],[js,{...map,hash:'a'.repeat(64)},files[2]],[js,map,files[2],{path:'extra',hash:'e'.repeat(64),bytes:1}],[js,map,{...files[2],path:'bad.md'}]])
  assert.throws(()=>assertV28RecoveryBuildEquivalence(evidence(altered)),/not equivalent|README/);
 const bad=readme.replace('appbasis-ulc-linz-production','appbasis-ulc-linz-evilxxxxxx');
 assert.throws(()=>assertV28RecoveryBuildEquivalence(evidence([js,map,{path:'README.md',hash:hash(bad),bytes:Buffer.byteLength(bad)}],bad)),/README/);
 for(const patch of [{planSha256:'a'.repeat(64)},{manifestSha256:'b'.repeat(64)},{candidatePostCompatible:false}])
  assert.throws(()=>assertV28RecoveryBuildEquivalence({...baseline,binding:{...baseline.binding,...patch}}),/not equivalent/);
});

test('current AP24 attested proof uses the existing reusable verifier and binds exact original',t=>{
 const binding={sourceSha:'354bd8e91a9fb874911541de086a3051af0f9048',
  planSha256:'ffc562a8a122e1ccfe55c190a0f3840525252432248224353e78b86e1a15534b',
  runId:52388821587,jobId:162047931536,proofSha256:'0318c8efc00ae6b5522f173d65aa8990076c78164dfd66222a9ce79ec7cb88cd',
  candidateJsSha256:'785fa17f2f2edde9874bab225b34388be6da14bc3187076caee6300faaeb942a',
  manifestSha256:'3040525fa027e6721deac7a39ef04518b38b5e3f63c9b3b6ac07c97748ea99ad',
  observedAt:'2026-12-28T21:29:42.275Z',candidatePreCompatible:true,candidatePostCompatible:true,candidateRestoredPostCompatible:true};
 const claim={status:'verified-offline-build',sourceSha:binding.sourceSha,artifactId:18088847735,expiresAt:'2027-01-28T07:10:28.047Z',
  providerReceiptVerified:false,allowsRelease:false,allowsMigration:false,allowsRestorePromotion:false,allowsLegacyRollback:false};
 const input={binding,githubRecovery:{zip:'/protected/current.zip',bundle:'/protected/current.jsonl'},now:Date.parse('2026-12-29T08:00:00Z')};
 let calls=0,result=claim,failed=false;
 t.mock.method(childProcess,'execFileSync',(exe,args,opts)=>{
  calls++;assert.equal(exe,'python3');assert.equal(args[0],'-c');
  assert.match(args[2],/ulc-linz-production-only-recovery-attestation-reusable\.py$/);
  assert.deepEqual(args.slice(3,6),[input.githubRecovery.zip,input.githubRecovery.bundle,'e0685b0dfcddc564650427c4dd0f63ee57b9ad84']);
  const expected=JSON.parse(args[6]);
  for(const [k,v] of Object.entries(binding))assert.equal(expected[k],v);
  assert.equal(expected.artifactId,18088847735);
  assert.equal(expected.zipSha256,'53f81fbe211705b74531e50d0315c3804c2e0d078a75d433f29b6c7f08e0487c');
  assert.equal(expected.matrixSha256,'152da17ae3838efe319d3af3bea6033e0ea3dce59b7d5d49c07c73d5131a9d57');
  assert.equal(expected.allFilesSha256,'6b029aa52eaa7b1ae6af2a3f38e46f5e5673ad99399559d5a26675fc2ba13dab');
  assert.equal(expected.originalBuildProvenance,false);assert.equal(expected.allowsRelease,false);
  assert.equal(opts.shell,undefined);
  if(failed)throw Error('signature rejected');return JSON.stringify(result);
 });
 for(const changed of [{sourceSha:'b'.repeat(40)},{proofSha256:'0'.repeat(64)},{jobId:1},{candidateJsSha256:'0'.repeat(64)}])
  assert.throws(()=>verifyV28GithubRecoveryEvidence({...input,binding:{...binding,...changed}}),/another or incomplete/);
 assert.equal(calls,0);
 const proof=verifyV28GithubRecoveryEvidence(input);
 assert.equal(proof.artifactId,18088847735);assert.equal(proof.allowsRelease,false);
 assert.equal(proof.signerSourceSha,'e0685b0dfcddc564650427c4dd0f63ee57b9ad84');
 for(const patch of [{artifactId:18042462766},{allowsRelease:true},{expiresAt:'2026-12-29T07:00:00.000Z'}]){
  result={...claim,...patch};assert.throws(()=>verifyV28GithubRecoveryEvidence(input),/foreign, expired or overclaimed/);
 }
 failed=true;assert.throws(()=>verifyV28GithubRecoveryEvidence(input),/cryptographic verification failed/);
});

test('current attestation reused only for successor with identical JS and source-map',()=>{
 const sourceSha='b'.repeat(40),plan=buildV28TransitionPlan(sourceSha);
 const hash=x=>createHash('sha256').update(x).digest('hex');
 const js={path:'canonical-protected.js',hash:'785fa17f2f2edde9874bab225b34388be6da14bc3187076caee6300faaeb942a',bytes:5601773};
 const map={path:'canonical-protected.js.map',hash:'cc7b29379ddf8959d08bc603d8a4f0812612d15aa80f19ac793e04dc785d351f',bytes:9541191};
 const readme='This folder contains the built output assets for the worker "appbasis-ulc-linz-production" generated at 2026-12-29T08:00:00.000Z.';
 const evidence=(files=[js,map,{path:'README.md',hash:hash(readme),bytes:Buffer.byteLength(readme)}])=>{
  const actual={files,jsSha256:hash(JSON.stringify([{path:js.path,hash:js.hash}])),allFilesSha256:hash(JSON.stringify(files))};
  const manifest={candidateFiles:files,result:{candidateSourceSha:sourceSha,candidateSigned:false,allowsRelease:false,allowsMigration:false,
    candidateJsSha256:actual.jsSha256,candidateAllFilesSha256:actual.allFilesSha256}};
  const binding={sourceSha,planSha256:plan.planSha256,manifestSha256:hash(JSON.stringify(manifest)),candidateJsSha256:js.hash,
    candidatePreCompatible:true,candidatePostCompatible:true,candidateRestoredPostCompatible:true,proofSha256:'c'.repeat(64),runId:123,jobId:456};
  return {binding,manifest,actual,readme};
 };
 const baseline=evidence(),result=assertV28RecoveryBuildEquivalence(baseline);
 assert.equal(result.executableAndSourceMapByteIdentical,true);
 assert.equal(result.currentSourceSha,sourceSha);
 const files=baseline.actual.files;
 assert.throws(()=>assertV28RecoveryBuildEquivalence(evidence([js,{...map,hash:'0'.repeat(64)},files[2]])),/not equivalent/);
 assert.throws(()=>assertV28RecoveryBuildEquivalence(evidence([{...js,hash:'0'.repeat(64)},map,files[2]])),/not equivalent/);
 assert.throws(()=>assertV28RecoveryBuildEquivalence({...baseline,binding:{...baseline.binding,sourceSha:'354bd8e91a9fb874911541de086a3051af0f9048'}}),/not equivalent/);
});
