/** Test-only AP24 V28 rehearsal on the existing disposable localhost CI PG18 service.
 * No production bindings, secrets, provider calls, or release authority. */
import assert from 'node:assert/strict';
import {applyV28MigrationInTransaction,assertV28OwnerPost} from './ulc-linz-production-only-v28-migration.mjs';
import {createHash,randomBytes} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {createPostgresDatabase} from '../packages/database/src/node-runtime.mjs';
import {V28_TABLE,V28_SQL,V28_ROLES,verifyV28MigrationSource,planV28Acl,V28_ACL_SQL,V28_COLUMN_ACL_SQL,assertV28EffectiveAcl,V28_INTEGRITY_SQL,V28_EXPORT_SQL,V28_RETENTION_SQL,V28_GLOBAL_ACTOR_RECONCILIATION_SQL,inspectV28ErasureReconciliation,candidateV28Inventory,assertV28ExactTableInventory,buildV28TransitionPlan,buildV28RehearsalMarker,buildV28IsolatedRowParitySql} from './ulc-linz-v28-admission-candidate.mjs';
import {V28_CATALOG_SQL,V28_MEMBERSHIP_INDEX,V28_TENANT_FK,V28_TENANT_FENCE_SQL,V28_RUNTIME_ACL_SQL,V28_PROTECTED_ACL_SQL,V28_RELATION_PRESENT_SQL,V28_LEGACY_COMPATIBILITY_PROBE_SQL,ulcV28RuntimeReadinessSql} from '../apps/ulc-linz/worker/v28-schema-contract.ts';
import {ULC_V27_RESTORE_STRUCTURE_SQL,ULC_V27_RUNTIME_PROBE_SQL} from './ulc-linz-v27-restore-shape.mjs';
import {readUlcSchemaCatalog} from './ulc-linz-production-only-schema-catalog.mjs';
import {ULC_TRANSITION_INVENTORY_SQL,normalizeUlcTransitionInventory} from './ulc-linz-production-only-transition-evidence.mjs';
import {ulcOfflineRestoreFenceAclSql,ulcRestoreIntegritySql,ulcK2OwnerSchemaSql,ulcV28IsolatedK2EvidenceSql,ulcV28BackupOwnerSchemaSql,ulcV28RestoreIntegritySql} from './ulc-linz-k2-backup-plan.mjs';

// Fixed prior run evidence, never manufactured from the current database.
const reference=Object.freeze({
  sourceHead:'39b412083c052710ef5de357b2ca30c6b6bb249b',
  runId:52015913982,jobId:160828842975,
  migrationSha256:'2bf7137dfbbaaeb78128b241caf088a028bb1860c3c91942868d3067ab17a95a',
  catalogSha256:'f129e1a28345a202af177af2d11ab7d1428d256f03cd965793cb2c9a0c56acc9'
});
import {buildV28K2IsolatedContract,inspectV28K2IsolatedPhase,V28_K2_ISOLATED_CATALOG_SHA256} from './ulc-linz-v28-k2-contract.mjs';
const relation='public.'+V28_TABLE;
const digest=s=>createHash('sha256').update(s).digest('hex');
const plain=rows=>rows.map(r=>({...r}));
const now='2026-12-26T00:00:00.000Z', old='2025-01-01T00:00:00.000Z';
async function denied(tx,sql,params=[],code='42501',constraint){
  // postgres.js tracks unhandled query errors per transaction scope. A raw
  // SQL SAVEPOINT does not isolate its driver error state. Let the nested
  // driver scope reject and roll back first; assert the exact SQLSTATE outside.
  await assert.rejects(tx.savepoint(sp=>sp.unsafe(sql,params)),e=>{
    assert.equal(e?.code,code,'unexpected SQLSTATE in isolated denial test');
    if(constraint)assert.equal(e?.constraint_name,constraint,'unexpected constraint in isolated denial test');
    return true;
  });
  assert.equal((await tx.unsafe('SELECT 1::int AS ready'))[0]?.ready,1);
}
async function catalog(q){const rows=await q(V28_CATALOG_SQL);assert.equal(rows.length,1);assert.equal(typeof rows[0].catalog,'string');return digest(rows[0].catalog);}
async function tenantFence(q,expected=true){assert.deepEqual(plain(await q('SELECT ('+V28_TENANT_FENCE_SQL+') AS ready')),[{ready:expected}]);}
async function proveK2Reference(client,databaseName,phase){
  const input={databaseName,phase,referenceSha256:reference.catalogSha256};
  const query=ulcV28IsolatedK2EvidenceSql(input);
  const wrong=ulcV28IsolatedK2EvidenceSql({...input,referenceSha256:'0'.repeat(64)});
  const other=ulcV28IsolatedK2EvidenceSql({...input,databaseName:'ulc_k2_integrity_'+(databaseName.endsWith('000000000000')?'111111111111':'000000000000')});
  assert.deepEqual(plain(await client.unsafe(query)),[{isolated_integrity_ok:false}]);
  await client.begin(async tx=>{
    await tx.unsafe('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
    assert.deepEqual(plain(await tx.unsafe(query)),[{isolated_integrity_ok:true}]);
    assert.deepEqual(plain(await tx.unsafe(wrong)),[{isolated_integrity_ok:false}]);
    assert.deepEqual(plain(await tx.unsafe(other)),[{isolated_integrity_ok:false}]);
    const rows=await tx.unsafe("SELECT encode(sha256(convert_to(v.catalog,'UTF8')),'hex') AS sha256 FROM ("+V28_CATALOG_SQL+") v");
    assert.deepEqual(plain(rows),[{sha256:reference.catalogSha256}]);
  });
}
async function inventory(q){return normalizeUlcTransitionInventory(plain(await q(ULC_TRANSITION_INVENTORY_SQL)));}
async function integrity(q,tenant=true){assert.deepEqual(plain(await q(V28_INTEGRITY_SQL)),[{tenant_bound:tenant,revisions_valid:true}]);}
async function membershipIndices(q){return plain(await q("SELECT indexname,indexdef FROM pg_catalog.pg_indexes WHERE schemaname='public' AND tablename='ulc_linz_membership' ORDER BY indexname"));}
async function v27shape(q){const r=await q('SELECT ('+ULC_V27_RESTORE_STRUCTURE_SQL+') AS ready');assert.equal(r[0]?.ready,true);}

// Exercise the exact historical runtime catalog/ACL predicate, not a rewritten
// facsimile or a health endpoint. A synthetic non-owner gets only its expected
// V27 rights and (on 82) V28 SELECT/INSERT. No production role or seal.
async function proveRuntimeTransition(client,databaseName,phase,hasV28){
  const role='v28_transition_'+databaseName.slice(-12);
  const oldTables='public.ulc_linz_athlete_module_scope,public.ulc_linz_athlete_identity_reservation,public.ulc_linz_user_role_change';
  const legacyQuery='SELECT ('+ULC_V27_RUNTIME_PROBE_SQL+') AS ready';
  const compatibilityQuery='SELECT ('+V28_LEGACY_COMPATIBILITY_PROBE_SQL+') AS ready';
  assert.match(databaseName,/^ulc_k2_integrity_[a-f0-9]{12}$/);
  assert.deepEqual(plain(await client.unsafe('SELECT current_database() AS name')),[{name:databaseName}]);
  return client.begin(async tx=>{
    await tx.unsafe('CREATE ROLE '+role+' NOLOGIN NOINHERIT');
    await tx.unsafe('GRANT SELECT, INSERT ON '+oldTables+' TO '+role);
    if(hasV28)await tx.unsafe('GRANT SELECT, INSERT ON '+relation+' TO '+role);
    await tx.unsafe('SET LOCAL ROLE '+role);
    assert.deepEqual(plain(await tx.unsafe(V28_RELATION_PRESENT_SQL)),[{present:hasV28}]);
    const legacy=plain(await tx.unsafe(legacyQuery));
    const candidate=plain(await tx.unsafe(ulcV28RuntimeReadinessSql()));
    assert.deepEqual(legacy,[{ready:true}]);
    assert.deepEqual(candidate,[{ready:false}]);
    assert.deepEqual(plain(await tx.unsafe(compatibilityQuery)),[{ready:hasV28?true:null}]);
    if(hasV28)assert.deepEqual(plain(await tx.unsafe('SELECT ('+V28_RUNTIME_ACL_SQL+') AS ready')),[{ready:true}]);
    await tx.unsafe('RESET ROLE');
    // Prove the old probe isn't vacuously always true. Drift is rolled back
    // and no V27 contract, migration or release gate is modified.
    await tx.unsafe('SAVEPOINT ap24_v28_legacy_acl');
    await tx.unsafe('GRANT UPDATE ON public.ulc_linz_athlete_module_scope TO '+role);
    await tx.unsafe('SET LOCAL ROLE '+role);
    assert.deepEqual(plain(await tx.unsafe(legacyQuery)),[{ready:false}]);
    await tx.unsafe('RESET ROLE');
    await tx.unsafe('ROLLBACK TO SAVEPOINT ap24_v28_legacy_acl');
    await tx.unsafe('RELEASE SAVEPOINT ap24_v28_legacy_acl');
    await tx.unsafe('SET LOCAL ROLE '+role);
    assert.deepEqual(plain(await tx.unsafe(legacyQuery)),[{ready:true}]);
    await tx.unsafe('RESET ROLE');
    if(hasV28){
      await tx.unsafe('GRANT UPDATE ON '+relation+' TO '+role);
      await tx.unsafe('SET LOCAL ROLE '+role);
      assert.deepEqual(plain(await tx.unsafe(compatibilityQuery)),[{ready:false}]);
      await tx.unsafe('RESET ROLE');
      await tx.unsafe('REVOKE UPDATE ON '+relation+' FROM '+role);
      await tx.unsafe('SET LOCAL ROLE '+role);
      assert.deepEqual(plain(await tx.unsafe(compatibilityQuery)),[{ready:true}]);
      await tx.unsafe('RESET ROLE');
    }
    if(hasV28){
      // Positive exact production role/owner predicate, but only inside the
      // disposable PostgreSQL transaction; restore the original ACL/owners.
      await tx.unsafe('SAVEPOINT ap24_v28_exact_role');
      for(const name of ['neondb_owner','ulc_linz_application']){
        const existing=await tx.unsafe('SELECT 1 FROM pg_roles WHERE rolname=$1',[name]);
        if(!existing.length)await tx.unsafe('CREATE ROLE '+name+' NOLOGIN NOINHERIT');
      }
      await tx.unsafe('ALTER TABLE '+relation+' OWNER TO neondb_owner');
      await tx.unsafe('GRANT SELECT, INSERT ON '+relation+' TO ulc_linz_application');
      await tx.unsafe('SET LOCAL ROLE ulc_linz_application');
      assert.deepEqual(plain(await tx.unsafe(ulcV28RuntimeReadinessSql())),[{ready:true}]);
      await tx.unsafe('RESET ROLE');
      await tx.unsafe('GRANT UPDATE ON '+relation+' TO ulc_linz_application');
      await tx.unsafe('SET LOCAL ROLE ulc_linz_application');
      assert.deepEqual(plain(await tx.unsafe(ulcV28RuntimeReadinessSql())),[{ready:false}]);
      await tx.unsafe('RESET ROLE');
      await tx.unsafe('ROLLBACK TO SAVEPOINT ap24_v28_exact_role');
      await tx.unsafe('RELEASE SAVEPOINT ap24_v28_exact_role');
    }
    await tx.unsafe('DROP OWNED BY '+role);await tx.unsafe('DROP ROLE '+role);
    return {phase,tables:hasV28?82:81,legacyRuntimePredicate:true,candidateDelegationReady:false,legacyExcessAclDenied:true,delegationRelationPresent:hasV28,compatibilityOnlyProbe:hasV28?true:null,compatibilityExcessAclDenied:hasV28};
  });
}

export async function assertV28IsolatedRehearsal({db,admin,databaseUrl,dbName}){
  const local=new URL(databaseUrl);
  assert.ok(['postgres:','postgresql:'].includes(local.protocol));assert.ok(['localhost','127.0.0.1','::1'].includes(local.hostname));
  assert.equal(local.port,'5432');assert.equal(local.username,'postgres');assert.equal(local.pathname,'/appbasis_identity_e2e');
  assert.match(dbName,/^ulc_k2_integrity_[a-f0-9]{12}$/);
  const q=(s,p=[])=>db.client.unsafe(s,p);
  assert.equal((await q('SELECT current_database() AS name'))[0]?.name,dbName);
  assert.ok(Number((await q('SHOW server_version_num'))[0]?.server_version_num)>=180000);
  const sourceSha=execFileSync('git',['rev-parse','HEAD'],{cwd:new URL('../',import.meta.url),encoding:'utf8'}).trim();
  const plan=buildV28TransitionPlan(sourceSha);
  assert.equal(plan.migrationSha256,reference.migrationSha256);
  const predecessor=readUlcSchemaCatalog(27)[27];const preTables=await inventory(q);assert.deepEqual(preTables,predecessor.tables);
  assert.equal(digest(preTables.join('\n')),plan.preInventorySha256);
  assert.deepEqual(plain(await q(ulcV28RuntimeReadinessSql())),[{ready:false}]); // V27: absent table
  assert.equal((await q(ulcRestoreIntegritySql('neondb')))[0]?.restored_integrity_ok,true);
  const transition=[await proveRuntimeTransition(db.client,dbName,'v27-before',false)];
  const parentIndices=await membershipIndices(q);assert.ok(!parentIndices.some(r=>r.indexname===V28_MEMBERSHIP_INDEX));
  const migration=await readFile(new URL('../'+V28_SQL,import.meta.url));assert.equal(verifyV28MigrationSource(migration).sha256,reference.migrationSha256);
  // Run the exact new atomic SQL body under the canonical owner in this
  // disposable DB. Roll the entire successful DDL/ACL transaction back, then
  // the existing independent rehearsal proceeds unchanged.
  const rollback=new Error('isolated migration rollback after complete proof');
  await assert.rejects(db.client.begin(async tx=>{
    for(const role of Object.values(V28_ROLES)){
      if(!(await tx.unsafe('SELECT 1 FROM pg_roles WHERE rolname=$1',[role])).length)
        await tx.unsafe('CREATE ROLE '+role+' LOGIN NOINHERIT');
      if(role!==V28_ROLES.owner)await tx.unsafe('ALTER ROLE '+role+' LOGIN NOINHERIT NOSUPERUSER NOCREATEROLE NOCREATEDB NOREPLICATION NOBYPASSRLS');
    }
    await tx.unsafe('GRANT USAGE, CREATE ON SCHEMA public TO neondb_owner');
    await tx.unsafe('ALTER TABLE public.ulc_linz_membership OWNER TO neondb_owner');
    await tx.unsafe('ALTER TABLE public."user" OWNER TO neondb_owner');
    await tx.unsafe('SET LOCAL ROLE neondb_owner');
    const proof=await applyV28MigrationInTransaction(tx,{databaseName:dbName});
    assert.equal(proof.status,'validated-before-commit');
    assert.equal(proof.postTables,82);
    assert.equal(proof.catalogSha256,reference.catalogSha256);
    await tx.unsafe('RESET ROLE');
    await tx.unsafe('SET LOCAL ROLE ulc_linz_application');
    assert.deepEqual(plain(await tx.unsafe(ulcV28RuntimeReadinessSql())),[{ready:true}]);
    await tx.unsafe('RESET ROLE');
    await tx.unsafe('SET LOCAL ROLE neondb_owner');
    await tx.unsafe('GRANT UPDATE ON '+relation+' TO ulc_linz_application');
    await assert.rejects(assertV28OwnerPost(tx),/unexpected effective ACL|missing ready proof/);
    throw rollback;
  }),e=>e===rollback);
  assert.deepEqual(await inventory(q),preTables);
  assert.deepEqual(await membershipIndices(q),parentIndices);
  console.log('AP24 V28 EXACT MIGRATION TRANSACTION + ROLLBACK PASS');
  await db.client.begin(tx=>tx.unsafe(migration.toString('utf8')));
  const postParentIndices=await membershipIndices(q);assert.equal(postParentIndices.length,parentIndices.length+1);
  assert.deepEqual(postParentIndices.filter(r=>r.indexname!==V28_MEMBERSHIP_INDEX),parentIndices);
  const expected=candidateV28Inventory(predecessor);const postTables=await inventory(q);assertV28ExactTableInventory(expected,postTables);
  assert.equal(digest(postTables.join('\n')),plan.postInventorySha256);
  await v27shape(q);await integrity(q);await tenantFence(q);
  transition.push(await proveRuntimeTransition(db.client,dbName,'v28-empty',true));
  const fingerprint=await catalog(q);assert.equal(fingerprint,reference.catalogSha256,'independent prior PG18 reference mismatch');
  assert.deepEqual(plain(await q(ulcV28RuntimeReadinessSql())),[{ready:false}]); // V28: owner must still be denied
  // The pinned live predicates must use the same proven catalog; the
  // following isolated read-only check never authorizes a live operation.
  assert.ok(ulcV28BackupOwnerSchemaSql('neondb').includes(fingerprint));
  assert.ok(ulcV28RestoreIntegritySql('neondb').includes(fingerprint));
  await proveK2Reference(db.client,dbName,'backup');
  // Historical entrypoints must still reject 82, not silently allow it.
  assert.equal((await q(ulcRestoreIntegritySql('neondb')))[0]?.restored_integrity_ok,false);
  assert.equal(Object.values((await q(ulcK2OwnerSchemaSql('neondb')))[0])[0],false);
  // Fingerprint drift detection: change and roll back only this disposable table.
  await db.client.begin(async tx=>{
    await tx.unsafe('SAVEPOINT ap24_v28_shape');await tx.unsafe('ALTER TABLE '+relation+' ALTER COLUMN revision SET DEFAULT 1');
    assert.notEqual(await catalog((s,p)=>tx.unsafe(s,p)),fingerprint);
    await tx.unsafe('ROLLBACK TO SAVEPOINT ap24_v28_shape');await tx.unsafe('RELEASE SAVEPOINT ap24_v28_shape');
  });
  await db.client.begin(async tx=>{
    const tq=(s,p)=>tx.unsafe(s,p);
    await tx.unsafe('SAVEPOINT ap24_v28_index');
    await tx.unsafe('ALTER INDEX public.'+V28_MEMBERSHIP_INDEX+' RENAME TO v28_test_renamed_index');
    await tenantFence(tq,false);assert.notEqual(await catalog(tq),fingerprint);
    await tx.unsafe('ROLLBACK TO SAVEPOINT ap24_v28_index');await tx.unsafe('RELEASE SAVEPOINT ap24_v28_index');
    await tx.unsafe('SAVEPOINT ap24_v28_trigger');
    await tx.unsafe('ALTER TABLE '+relation+' DISABLE TRIGGER ALL');
    await tenantFence(tq,false);assert.notEqual(await catalog(tq),fingerprint);
    await tx.unsafe('ROLLBACK TO SAVEPOINT ap24_v28_trigger');await tx.unsafe('RELEASE SAVEPOINT ap24_v28_trigger');
  });
  assert.equal(await catalog(q),fingerprint);await tenantFence(q);
  console.log('AP24 V28 rehearsal: inventory and catalog drift checks complete');
  const functionalUrl=new URL(databaseUrl);functionalUrl.pathname='/'+dbName;
  const functionalOutput=execFileSync('pnpm',['--filter','@appbasis/app-ulc-linz','exec','vitest','run','--maxWorkers=1','./test/athlete-v28-functional.postgres.e2e.test.ts'],{
    cwd:new URL('../',import.meta.url),encoding:'utf8',timeout:45000,maxBuffer:2*1024*1024,
    env:{...process.env,ULC_V28_FUNCTIONAL_DATABASE_URL:functionalUrl.toString()}
  });
  const functionalMarkers=functionalOutput.split('\n').filter(l=>l.includes('AP24 V28 FUNCTIONAL ADAPTER EVIDENCE '));
  assert.equal(functionalMarkers.length,1,'functional adapter must run, not skip');
  const functional=JSON.parse(functionalMarkers[0].slice(functionalMarkers[0].indexOf('{'),functionalMarkers[0].lastIndexOf('}')+1));
  assert.deepEqual(functional,{realAdapter:true,realNonOwner:true,groupScope:true,personalCountdown:true,foreignDenied:true,unrelatedGrantPreserved:true,atomicAuditFailureRollback:true,revoke:true,staleRoleEpoch:true,canonicalAudit:true,fixtureRolledBack:true,historicalEightOwnerInspectorOnV28:true,protectedExportRealSql:true,exportAuditAtomic:true,protectedRetentionRealSql:true,retentionTenantIsolation:true,productionSessionVerified:false,fullErasureVerified:false,productionSeal:false,fullWorkerCompatibilityVerified:false});
  console.log('AP24 V28 FUNCTIONAL ADAPTER EVIDENCE '+JSON.stringify(functional));
  const unifiedMarkers=functionalOutput.split('\n').filter(l=>l.includes('AP24.1 UNIFIED RIGHTS REAL PG EVIDENCE '));
  assert.equal(unifiedMarkers.length,1,'unified rights fixture must run, not skip');
  const unified=JSON.parse(unifiedMarkers[0].slice(unifiedMarkers[0].indexOf('{'),unifiedMarkers[0].lastIndexOf('}')+1));
  assert.deepEqual(unified,{bothRoles:true,atomicRollback:true,scopedTarget:true,staleRejected:true,revocation:true,foreignDenied:true,masterdataReadScope:true,attendanceRoster:true,inactiveTrainerSharedAndDelegated:true});
  console.log('AP24.1 UNIFIED RIGHTS REAL PG EVIDENCE '+JSON.stringify(unified));

  const suffix=dbName.slice(-12),roles={runtime:'v28_r_'+suffix,backup:'v28_b_'+suffix,retention:'v28_t_'+suffix};
  const org='v28-synthetic-org',neighbor='v28-synthetic-neighbor',actor='v28-test-actor',a='v28-test-a',b='v28-test-b';
  for(const id of [actor,a,b])await q('INSERT INTO public."user"(id,name,email,username,banned) VALUES($1,$1,$2,$1,false)',[id,id+'@example.invalid']);
  for(const [id,tenant] of [[a,org],[b,neighbor]]){
    await q("INSERT INTO public.appbasis_athlete(id,organization_id,first_name,last_name) VALUES($1,$2,'Synthetic','Athlete')",[id,tenant]);
    await q("INSERT INTO public.ulc_linz_membership(identity_id,organization_id,subject_id,source_role) VALUES($1,$2,$1,'athlete')",[id,tenant]);
  }
  const translate=s=>Object.keys(roles).reduce((v,k)=>v.replaceAll(V28_ROLES[k],roles[k]),s);
  const canonicalize=rows=>rows.map(r=>({...r,role:Object.keys(roles).reduce((v,k)=>v===roles[k]?V28_ROLES[k]:v,r.role)}));
  const insert=`INSERT INTO ${relation}(identity_id,organization_id,module_key,revision,role_revision,state,level,scope,actor_principal_id,created_at) VALUES($1,$2,$3,$4,0,'active',$5,$6::jsonb,$7,$8::timestamptz)`;
  await db.client.begin(async tx=>{
    for(const role of Object.values(roles))await tx.unsafe('CREATE ROLE '+role+' NOLOGIN NOINHERIT');
    for(const statement of planV28Acl().statements)await tx.unsafe(translate(statement));
    assertV28EffectiveAcl(canonicalize(await tx.unsafe(translate(V28_ACL_SQL))),canonicalize(await tx.unsafe(translate(V28_COLUMN_ACL_SQL))));
    // Real Worker ACL predicate, without pretending that the synthetic role
    // or an unreviewed catalog can satisfy the full production readiness probe.
    const aclReady=async expected=>assert.deepEqual(plain(await tx.unsafe('SELECT ('+V28_RUNTIME_ACL_SQL+') AS ready')),[{ready:expected}]);
    await tx.unsafe('SET LOCAL ROLE '+roles.runtime);await aclReady(true);
    assert.deepEqual(plain(await tx.unsafe(ulcV28RuntimeReadinessSql())),[{ready:false}]);
    await tx.unsafe('RESET ROLE');
    // A table-level grant check alone would miss PUBLIC column SELECT/INSERT.
    for(const [privilege,column] of [['SELECT','identity_id'],['INSERT','module_key']]){
      await tx.unsafe('SAVEPOINT ap24_v28_public_column');
      await tx.unsafe('GRANT '+privilege+' ('+column+') ON TABLE '+relation+' TO PUBLIC');
      await tx.unsafe('SET LOCAL ROLE '+roles.runtime);await aclReady(false);
      await tx.unsafe('RESET ROLE');
      await tx.unsafe('ROLLBACK TO SAVEPOINT ap24_v28_public_column');
      await tx.unsafe('RELEASE SAVEPOINT ap24_v28_public_column');
      await tx.unsafe('SET LOCAL ROLE '+roles.runtime);await aclReady(true);
      await tx.unsafe('RESET ROLE');
    }
    const protectedReady=async expected=>assert.deepEqual(plain(await tx.unsafe('SELECT ('+V28_PROTECTED_ACL_SQL+') AS ready',[relation,roles.runtime,'postgres'])),[{ready:expected}]);
    await tx.unsafe('SET LOCAL ROLE '+roles.retention);await protectedReady(true);await tx.unsafe('RESET ROLE');
    for(const grant of [
      'GRANT UPDATE (scope) ON '+relation+' TO '+roles.retention,
      'GRANT SELECT ON '+relation+' TO '+roles.runtime+' WITH GRANT OPTION',
      'GRANT SELECT (scope) ON '+relation+' TO PUBLIC'
    ]){
      await tx.unsafe('SAVEPOINT ap24_v28_protected_acl');await tx.unsafe(grant);
      await tx.unsafe('SET LOCAL ROLE '+roles.retention);await protectedReady(false);await tx.unsafe('RESET ROLE');
      await tx.unsafe('ROLLBACK TO SAVEPOINT ap24_v28_protected_acl');await tx.unsafe('RELEASE SAVEPOINT ap24_v28_protected_acl');
      await tx.unsafe('SET LOCAL ROLE '+roles.retention);await protectedReady(true);await tx.unsafe('RESET ROLE');
    }
    await tx.unsafe('SET LOCAL ROLE '+roles.backup);await aclReady(false);await tx.unsafe('RESET ROLE');
    await tx.unsafe('SET LOCAL ROLE '+roles.retention);await aclReady(false);await tx.unsafe('RESET ROLE');
    await tx.unsafe('SET LOCAL ROLE '+roles.runtime);
    await tx.unsafe(insert,[a,org,'athletes',1,'edit','{"kind":"own"}',actor,old]);
    await tx.unsafe(insert,[a,org,'athletes',2,'none',null,actor,old]);
    await tx.unsafe(insert,[a,org,'countdown',1,'view','{"kind":"personal"}',actor,now]);
    await tx.unsafe(insert,[b,neighbor,'athletes',1,'view','{"kind":"own"}',actor,old]);
    await denied(tx,insert,[a,org,'athletes',2,'none',null,actor,now],'23505');
    await denied(tx,insert,[a,org,'countdown',2,'view','{"kind":"shared"}',actor,now],'23514');
    await denied(tx,'UPDATE '+relation+' SET scope=NULL WHERE false');await denied(tx,'DELETE FROM '+relation+' WHERE false');
    // The real non-owner runtime cannot insert across tenants in either direction.
    await denied(tx,insert,[a,neighbor,'training_planning',1,'view','{"kind":"own"}',actor,now],'23503',V28_TENANT_FK);
    await denied(tx,insert,[b,org,'training_planning',1,'view','{"kind":"own"}',actor,now],'23503',V28_TENANT_FK);
    await denied(tx,insert,['v28-missing-member',org,'athletes',1,'view','{"kind":"own"}',actor,now],'23503',V28_TENANT_FK);
    // Membership reads are not part of this narrow role's ACL.
    await denied(tx,V28_INTEGRITY_SQL);
    await tx.unsafe('RESET ROLE');
    await denied(tx,'UPDATE '+relation+' SET organization_id=$1 WHERE identity_id=$2',[neighbor,a],'23503',V28_TENANT_FK);
    await integrity((s,p)=>tx.unsafe(s,p));
    // Prove the independent data audit still detects drift if an owner
    // removes the FK and index, only inside an isolated rollback savepoint.
    await tx.unsafe('SAVEPOINT ap24_v28_tenant');
    await tx.unsafe('ALTER TABLE '+relation+' DROP CONSTRAINT '+V28_TENANT_FK);
    await tx.unsafe('DROP INDEX public.'+V28_MEMBERSHIP_INDEX);
    await tenantFence((s,p)=>tx.unsafe(s,p),false);
    assert.notEqual(await catalog((s,p)=>tx.unsafe(s,p)),fingerprint);
    await tx.unsafe(insert,[a,neighbor,'training_planning',1,'view','{"kind":"own"}',actor,now]);
    await integrity((s,p)=>tx.unsafe(s,p),false);
    await tx.unsafe('ROLLBACK TO SAVEPOINT ap24_v28_tenant');await tx.unsafe('RELEASE SAVEPOINT ap24_v28_tenant');
    await tenantFence((s,p)=>tx.unsafe(s,p));await integrity((s,p)=>tx.unsafe(s,p));
    await tx.unsafe('SET LOCAL ROLE '+roles.backup);
    assert.equal((await tx.unsafe('SELECT count(*)::int AS count FROM '+relation))[0]?.count,4);
    await denied(tx,insert,[a,org,'countdown',2,'none',null,actor,now]);
    await tx.unsafe('RESET ROLE');
    await tx.unsafe('SET LOCAL ROLE '+roles.retention);
    const exported=await tx.unsafe(V28_EXPORT_SQL,[org,a]);assert.equal(exported.length,3);assert.ok(exported.every(r=>!Object.hasOwn(r,'actor_principal_id')));
    assert.equal((await tx.unsafe(V28_EXPORT_SQL,[neighbor,a])).length,0);
    await denied(tx,'UPDATE '+relation+' SET scope=NULL WHERE false');
    await denied(tx,insert,[a,org,'countdown',2,'none',null,actor,now]);
    assert.equal(Number((await tx.unsafe(V28_RETENTION_SQL,[now,org]))[0]?.count),2);
    assert.equal(Number((await tx.unsafe(V28_RETENTION_SQL,[now,org]))[0]?.count),0);
    await tx.unsafe('RESET ROLE');
    const remaining=await tx.unsafe('SELECT identity_id,module_key,revision,level,actor_principal_id FROM '+relation+' ORDER BY identity_id,module_key');
    assert.deepEqual(plain(remaining),[{identity_id:a,module_key:'athletes',revision:2,level:'none',actor_principal_id:null},{identity_id:a,module_key:'countdown',revision:1,level:'view',actor_principal_id:actor},{identity_id:b,module_key:'athletes',revision:1,level:'view',actor_principal_id:actor}]);
    for(const role of Object.values(roles)){await tx.unsafe('DROP OWNED BY '+role);await tx.unsafe('DROP ROLE '+role);}
  });
  await integrity(q);
  assert.equal(await catalog(q),fingerprint);
  // A non-athlete synthetic membership isolates the FK itself from the existing
  // athlete-reservation trigger. No application role/permission is activated.
  const race='v28-test-race';
  await q('INSERT INTO public."user"(id,name,email,username,banned) VALUES($1,$1,$2,$1,false)',[race,race+'@example.invalid']);
  await q("INSERT INTO public.ulc_linz_membership(identity_id,organization_id,subject_id,source_role) VALUES($1,$2,$1,'trainer')",[race,org]);
  const raceUrl=new URL(databaseUrl);raceUrl.pathname='/'+dbName;
  const concurrent=createPostgresDatabase(raceUrl.toString());
  try {
    assert.equal((await concurrent.client.unsafe('SELECT current_database() AS name'))[0]?.name,dbName);
    // The actual FK insert holds a parent key-share lock. An organization
    // move on a separate connection must wait and hit the bounded lock timeout.
    await db.client.begin(async tx=>{
      await tx.unsafe(insert,[race,org,'athletes',1,'view','{"kind":"own"}',actor,now]);
      await concurrent.client.begin(async other=>{
        await other.unsafe("SET LOCAL lock_timeout='250ms'");
        await denied(other,'UPDATE public.ulc_linz_membership SET organization_id=$1 WHERE identity_id=$2',[neighbor,race],'55P03');
      });
    });
    // After commit the very same move is rejected by the named V28 FK.
    await concurrent.client.begin(async tx=>{
      // PG18 uses restrict_violation (23001) for the parent-side RESTRICT action.
      await denied(tx,'UPDATE public.ulc_linz_membership SET organization_id=$1 WHERE identity_id=$2',[neighbor,race],'23001',V28_TENANT_FK);
    });
    assert.equal((await q('SELECT organization_id FROM public.ulc_linz_membership WHERE identity_id=$1',[race]))[0]?.organization_id,org);
    await q('DELETE FROM public.ulc_linz_membership WHERE identity_id=$1',[race]);
    assert.equal((await q('SELECT count(*)::int AS count FROM '+relation+' WHERE identity_id=$1',[race]))[0]?.count,0);
    await q('DELETE FROM public."user" WHERE id=$1',[race]);
  } finally {await concurrent.client.end();}
  await integrity(q);await tenantFence(q);
  console.log('AP24 V28 rehearsal: ACL, tenant fence, concurrent parent move and privacy SQL checks complete');
  // Explicit synthetic historical markers, not inferred from subject IDs.
  const completed='2026-12-25T00:00:00.000Z', actorSubject='v28-historical-actor-subject', extra='v28-ambiguous-link';
  const markerSql="INSERT INTO public.ulc_linz_lifecycle_deletion(identity_id,organization_id,subject_id,source_role,completed_at,purge_after) VALUES($1,$2,$3,'athlete',$4::timestamptz,$4::timestamptz+interval '35 days')";
  const removeMarker=(query,id)=>query('DELETE FROM public.ulc_linz_lifecycle_deletion WHERE identity_id=$1',[id]);
  await q(markerSql,[a,org,a,completed]);await q(markerSql,[actor,org,actorSubject,completed]);
  const reconcile=(client,organizationId,subjectId,overrides={})=>client.begin(async tx=>{
    await tx.unsafe('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
    return inspectV28ErasureReconciliation(tx,{organizationId,subjectId,completedAt:completed,asOf:now,...overrides});
  });
  const expectedEvidence=(status,subjectRows,actorRows,asOf=now)=>({schemaVersion:28,scope:'delegation-table-single-organization',asOf,status,subjectRows,actorRows,crossOrganizationActorReviewRequired:true,fullErasureVerified:false,allowsRestorePromotion:false,allowsRelease:false});
  // Global actor-reference count is only collected inside the disposable
  // offline owner snapshot. The application and protected tenant API never call it.
  const globalActor=(client,databaseName,organizationId,subjectId)=>client.begin(async tx=>{
    await tx.unsafe('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
    assert.match(databaseName,/^ulc_k2_integrity_[a-f0-9]{12}$/);
    assert.deepEqual(plain(await tx.unsafe("SELECT current_database() AS name,current_user AS role,session_user AS login,current_setting('transaction_read_only') AS readonly")),[{name:databaseName,role:'postgres',login:'postgres',readonly:'on'}]);
    return plain(await tx.unsafe(V28_GLOBAL_ACTOR_RECONCILIATION_SQL,[organizationId,subjectId,completed,now]));
  });
  assert.deepEqual(await globalActor(db.client,dbName,org,actorSubject),[{linked_markers:1,exact_markers:1,global_actor_rows:2}]);
  assert.deepEqual(await globalActor(db.client,dbName,neighbor,actorSubject),[{linked_markers:0,exact_markers:0,global_actor_rows:null}]);
  const sourceProof=await reconcile(db.client,org,a);
  assert.deepEqual(sourceProof,expectedEvidence('residual-present',2,0));
  const actorProof=await reconcile(db.client,org,actorSubject);
  assert.deepEqual(actorProof,expectedEvidence('residual-present',0,1));
  assert.deepEqual(await reconcile(db.client,neighbor,actorSubject),expectedEvidence('unverified-marker',null,null));
  assert.deepEqual(await reconcile(db.client,org,actor),expectedEvidence('unverified-marker',null,null));
  assert.deepEqual(await reconcile(db.client,org,a,{completedAt:old}),expectedEvidence('unverified-marker',null,null));
  await q(markerSql,[extra,org,a,completed]);
  assert.deepEqual(await reconcile(db.client,org,a),expectedEvidence('unverified-marker',null,null));
  await removeMarker(q,extra);
  const postExpiry='2027-02-01T00:00:00.000Z';
  assert.deepEqual(await reconcile(db.client,org,a,{asOf:postExpiry}),expectedEvidence('unverified-marker',null,null,postExpiry));
  transition.push(await proveRuntimeTransition(db.client,dbName,'v28-with-synthetic-delegations',true));
  const container=process.env.ULC_V28_ISOLATED_PG_CONTAINER;
  if(!container||! /^[a-f0-9]{64}$/.test(container))throw Error('V28 rehearsal requires the existing isolated CI PostgreSQL container ID');
  const docker=(args,options={})=>execFileSync('docker',['exec',...args],{maxBuffer:32*1024*1024,timeout:60000,...options});
  const serviceDb=docker([container,'psql','-X','-U','postgres','-d',dbName,'-tA','-c','SELECT current_database()'],{encoding:'utf8'}).trim();assert.equal(serviceDb,dbName);
  // Use the existing K2 quarantine naming fence, not a new exception to it.
  const restoredName='ulc_k2_integrity_'+randomBytes(6).toString('hex');
  assert.notEqual(restoredName,dbName);
  const restoredUrl=new URL(databaseUrl);restoredUrl.pathname='/'+restoredName;
  let restored=null,created=false;
  try{
    await admin.client.unsafe('CREATE DATABASE '+restoredName);created=true;
    const k2=buildV28K2IsolatedContract(dbName,restoredName);
    assert.equal(k2.descriptor.catalogSha256,reference.catalogSha256);
    assert.equal(k2.descriptor.catalogSha256,V28_K2_ISOLATED_CATALOG_SHA256);
    const k2Backup=await inspectV28K2IsolatedPhase(db.client,dbName,restoredName,'backup');
    const archive=docker([container,'pg_dump','-U','postgres','--format=custom','--no-owner','--no-acl',dbName]);assert.ok(archive.length>100);
    docker(['-i',container,'pg_restore','-U','postgres','--exit-on-error','--no-owner','--no-acl','-d',restoredName],{input:archive});
    restored=createPostgresDatabase(restoredUrl.toString());const rq=(s,p=[])=>restored.client.unsafe(s,p);
    assert.equal((await rq('SELECT current_database() AS name'))[0]?.name,restoredName);
    await rq(k2.sql.offlineFenceAcl);await v27shape(rq);
    const restoreTables=await inventory(rq);assertV28ExactTableInventory(expected,restoreTables);assert.equal(digest(restoreTables.join('\n')),plan.postInventorySha256);assert.equal(await catalog(rq),fingerprint);await integrity(rq);await tenantFence(rq);
    // Compare every public table before testing any destructive recovery
    // scenario. No row contents or per-table digests leave this test.
    const paritySql=buildV28IsolatedRowParitySql(restoreTables);
    const parity=async client=>client.begin(async tx=>{
      await tx.unsafe("SET TRANSACTION READ ONLY");
      await tx.unsafe("SET LOCAL TIME ZONE 'UTC'");
      return plain(await tx.unsafe(paritySql));
    });
    const sourceParity=await parity(db.client),restoreParity=await parity(restored.client);
    assert.equal(sourceParity.length,82);
    assert.deepEqual(sourceParity.map(r=>r.name),[...restoreTables].sort());
    assert.equal(digest(JSON.stringify(sourceParity)),digest(JSON.stringify(restoreParity)),'isolated full row parity mismatch');
    await proveK2Reference(restored.client,restoredName,'restore');
    const k2Restore=await inspectV28K2IsolatedPhase(restored.client,dbName,restoredName,'restore');
    assert.equal(k2Backup.contractSha256,k2Restore.contractSha256);
    assert.equal(k2Restore.contractSha256,k2.contractSha256);
    await assert.rejects(inspectV28K2IsolatedPhase(db.client,dbName,restoredName,'restore'),/predicate denied/);
    transition.push(await proveRuntimeTransition(restored.client,restoredName,'v28-restored',true));
    const projection='SELECT identity_id,organization_id,module_key,revision,role_revision,state,level,scope,actor_principal_id,created_at FROM '+relation+' ORDER BY identity_id,module_key,revision';
    assert.deepEqual(plain(await rq(projection)),plain(await q(projection)));
    assert.deepEqual(await reconcile(restored.client,org,a),sourceProof);
    assert.deepEqual(await reconcile(restored.client,org,actorSubject),actorProof);
    assert.deepEqual(await globalActor(restored.client,restoredName,org,actorSubject),[{linked_markers:1,exact_markers:1,global_actor_rows:2}]);
    // Verify real FK behavior on the restored synthetic rows, not just metadata.
    console.log('AP24 V28 rehearsal: archive, exact restored inventory and row projection checks complete');
    await restored.client.begin(async tx=>{
      await denied(tx,insert,[a,neighbor,'training_planning',1,'view','{"kind":"own"}',actor,now],'23503',V28_TENANT_FK);
      await denied(tx,'UPDATE '+relation+' SET organization_id=$1 WHERE identity_id=$2',[neighbor,a],'23503',V28_TENANT_FK);
    });
    await rq('DELETE FROM public."user" WHERE id=$1',[actor]);
    assert.equal((await rq('SELECT count(*)::int AS count FROM '+relation+' WHERE actor_principal_id IS NOT NULL'))[0]?.count,0);
    await rq('DELETE FROM public.ulc_linz_membership WHERE identity_id=$1',[a]);
    assert.equal((await rq('SELECT count(*)::int AS count FROM '+relation+' WHERE identity_id=$1',[a]))[0]?.count,0);
    assert.equal((await rq('SELECT count(*)::int AS count FROM '+relation+' WHERE identity_id=$1',[b]))[0]?.count,1);
    assert.deepEqual(await reconcile(restored.client,org,a),expectedEvidence('no-local-residual',0,0));
    assert.deepEqual(await reconcile(restored.client,org,actorSubject),expectedEvidence('no-local-residual',0,0));
    assert.deepEqual(await globalActor(restored.client,restoredName,org,actorSubject),[{linked_markers:1,exact_markers:1,global_actor_rows:0}]);
    assert.deepEqual(await globalActor(db.client,dbName,org,actorSubject),[{linked_markers:1,exact_markers:1,global_actor_rows:2}]);
    assert.deepEqual(await reconcile(restored.client,neighbor,actorSubject),expectedEvidence('unverified-marker',null,null));
    assert.deepEqual(await reconcile(db.client,org,a),sourceProof); // archive cleanup never changes source
    await integrity(rq);
    // Negative proof: real deletions in the restore must change the parity
    // digest, while the untouched source still matches its original digest.
    assert.notEqual(digest(JSON.stringify(await parity(restored.client))),digest(JSON.stringify(sourceParity)));
    assert.equal(digest(JSON.stringify(await parity(db.client))),digest(JSON.stringify(sourceParity)));
    // A complete K2 result remains independently visible even if the later
    // HTTP rehearsal fails. This is diagnostic only, never production proof.
    console.log('AP24 V28 K2 OPERATIONAL EVIDENCE '+JSON.stringify({contractSha256:k2.contractSha256,archiveSha256:digest(archive),schemaVersion:28,tableCount:82,backup:k2Backup.phase,restore:k2Restore.phase,wrongDatabaseDenied:true,archiveProjectionMatched:true,restoreSourceUnchanged:true,allowsRelease:false}));
    // Actual public Worker source, real synthetic Better Auth session and
    // both schema versions, only on the already-disposable restored copy.
    const operationalOutput=execFileSync('pnpm',['--filter','@appbasis/app-ulc-linz','exec','vitest','run','--maxWorkers=1','./test/athlete-v28-operational.postgres.e2e.test.ts'],{
      encoding:'utf8',timeout:85000,maxBuffer:4*1024*1024,
      env:{...process.env,ULC_V28_OPERATION_DATABASE_URL:restoredUrl.toString(),ULC_V28_OPERATION_SOURCE_DATABASE_NAME:dbName}
    });
    const operationalMarkers=operationalOutput.split('\n').filter(l=>l.includes('AP24 V28 OPERATIONAL HTTP EVIDENCE '));
    assert.equal(operationalMarkers.length,1,'operational HTTP must run, not skip');
    const operational=JSON.parse(operationalMarkers[0].slice(operationalMarkers[0].indexOf('{'),operationalMarkers[0].lastIndexOf('}')+1));
    assert.deepEqual(operational,{candidateActualWorkerSource:true,syntheticSignedSession:true,predecessor81:true,restored82:true,unsealedReadsAndWritesDenied:true,foreignDenied:true,revocationDenied:true,signOutVerified:true,exactSignedOldBundle:false,exactSignedCandidateBundle:false,productionSessionVerified:false,allowsLegacyRollback:false,allowsRelease:false});
    console.log('AP24 V28 OPERATIONAL HTTP EVIDENCE '+JSON.stringify(operational));
    const evidence={migrationSha256:verifyV28MigrationSource(migration).sha256,catalogSha256:fingerprint,preTables:81,postTables:82,restoreTables:82,archiveRestore:true,isolatedRowParityTables:sourceParity.length,aclMatrix:true,runtimeAclFence:true,protectedAclFence:true,functionalAdapter: functional,operationalHttp:operational,runtimeReadinessBlockedOn81And82:true,retentionAndExportSql:true,cascadeAndActorRedaction:true,delegationErasureReconciliation:true,erasureMissingAmbiguousExpiredFailClosed:true,erasureRestoreSourceUnchanged:true,isolatedGlobalActorReconciliation:true,fullErasureVerified:false,tenantDriftDetected:true,tenantDbFence:true,tenantParentRace:true,tenantRestoreFence:true,tenantCatalogDrift:true,privacyRetentionOrgFence:true,referenceRunId:reference.runId,referenceMatched:true,serverHashMatched:true,isolatedK2VersionedContract:{contractSha256:k2.contractSha256,archiveSha256:digest(archive),schemaVersion:28,tableCount:82,backup:k2Backup.phase,restore:k2Restore.phase,allowsRelease:false},isolatedK2BackupPredicate:true,isolatedK2RestorePredicate:true,isolatedK2RejectsWrongReferenceAndBinding:true,oldGateRejectsV28:true,runtimeTransition:transition,fullWorkerCompatibilityVerified:false,allowsLegacyRollback:false,allowsRelease:false};
    console.log('AP24 V28 ISOLATED PG18 EVIDENCE '+JSON.stringify(evidence));
    // Bind the new report to the existing completed assertions and exact
    // isolated DB pair/archive/checkout. The numeric Actions job ID is bound
    // only by the post-run verifier, not guessed from the job key.
    if(process.env.GITHUB_ACTIONS==='true'){
      const marker=buildV28RehearsalMarker({sourceSha,runId:Number(process.env.GITHUB_RUN_ID),jobKey:process.env.GITHUB_JOB,
        environmentSha256:digest(JSON.stringify({sourceSha,dbName,restoredName,contractSha256:k2.contractSha256,archiveSha256:digest(archive)})),
        proofSha256:digest(JSON.stringify(evidence)),observedAt:new Date().toISOString(),preTables,postTables,restoreTables,isolatedRowParityTables:sourceParity.length});
      console.log('ULC_TRANSITION_OBSERVATIONS_V1 '+JSON.stringify(marker));
    }
  }finally{
    if(restored)await restored.client.end();if(created)await admin.client.unsafe('DROP DATABASE '+restoredName+' WITH (FORCE)');
  }
  // The enclosing historical K2 test continues unchanged on its original V27 schema.
  await removeMarker(q,a);await removeMarker(q,actor);
  await q('DROP TABLE '+relation);
  await q('DROP INDEX public.'+V28_MEMBERSHIP_INDEX);
  assert.equal((await q("SELECT to_regclass('public."+V28_MEMBERSHIP_INDEX+"') IS NULL AS absent"))[0]?.absent,true);
  await v27shape(q);assert.deepEqual(await membershipIndices(q),parentIndices);
  assert.deepEqual(await inventory(q),predecessor.tables);
}
