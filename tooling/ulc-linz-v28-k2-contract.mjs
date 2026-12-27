/** Version-separated K2 caller contract. No credential, provider, dump, restore
 * or release authority. Historical workflow CLI and restore proof stay intact. */
import {createHash} from 'node:crypto';
import {verifyV28MigrationSource,candidateV28Inventory} from './ulc-linz-v28-admission-candidate.mjs';
import {readUlcSchemaCatalog} from './ulc-linz-production-only-schema-catalog.mjs';
import {ulcV28BackupOwnerSchemaSql,ulcV28RestoreIntegritySql,ulcV28IsolatedK2EvidenceSql,ulcOfflineRestoreFenceAclSql} from './ulc-linz-k2-backup-plan.mjs';
import {ULC_V28_EXPECTED_FINGERPRINT,ulcV28FingerprintPinned} from '../apps/ulc-linz/worker/v28-schema-contract.ts';
const digest=value=>createHash('sha256').update(value).digest('hex');
const stop=reason=>{throw Error('K2 V28 CONTRACT STOP: '+reason);};
const isolatedName=s=>typeof s==='string'&&/^ulc_k2_integrity_[a-f0-9]{12}$/.test(s);
export const V28_K2_ISOLATED_CATALOG_SHA256='f129e1a28345a202af177af2d11ab7d1428d256f03cd965793cb2c9a0c56acc9';
function contract(mode,catalogSha256,sourceDatabase,restoreDatabase,sql){
  const migration=verifyV28MigrationSource();
  const inventory=candidateV28Inventory(readUlcSchemaCatalog(27)[27]);
  const descriptor=Object.freeze({version:28,mode,sourceDatabase,restoreDatabase,tableCount:inventory.tableCount,
    inventorySha256:digest(JSON.stringify(inventory.tables)),migrationSha256:migration.sha256,catalogSha256,
    sqlSha256:digest(JSON.stringify(sql))});
  return Object.freeze({descriptor,contractSha256:digest(JSON.stringify(descriptor)),sql:Object.freeze(sql),allowsRelease:false,allowsMigration:false,allowsRestorePromotion:false});
}
// Deliberately separate production source contract. A seal is necessary, not
// sufficient; no current caller can generate this tuple or dispatch a workflow.
export function buildV28K2ProductionContract(databaseName){
  if(databaseName!=='neondb')stop('production database binding');
  if(!ulcV28FingerprintPinned())stop('independent source seal missing');
  return contract('production-source-only',ULC_V28_EXPECTED_FINGERPRINT,'neondb','ulc_k2_recovered',{
    backup:`SELECT CASE WHEN current_database()='neondb' AND current_user='ulc_linz_backup' AND session_user='ulc_linz_backup' THEN COALESCE((SELECT ready FROM (${ulcV28BackupOwnerSchemaSql(databaseName)}) AS proof(ready)),FALSE) ELSE FALSE END`,
    restore:`SELECT CASE WHEN current_database()='ulc_k2_recovered' AND current_user='postgres' AND session_user='postgres' THEN COALESCE((SELECT restored_integrity_ok FROM (${ulcV28RestoreIntegritySql(databaseName)}) AS proof),FALSE) ELSE FALSE END AS restored_integrity_ok`,offlineFenceAcl:ulcOfflineRestoreFenceAclSql()});
}
// Fixed historical isolated reference; no external digest/label override.
export function buildV28K2IsolatedContract(sourceDatabase,restoreDatabase){
  if(!isolatedName(sourceDatabase)||!isolatedName(restoreDatabase)||sourceDatabase===restoreDatabase)stop('distinct disposable databases required');
  const referenceSha256=V28_K2_ISOLATED_CATALOG_SHA256;
  return contract('isolated-pg18',referenceSha256,sourceDatabase,restoreDatabase,{
    backup:ulcV28IsolatedK2EvidenceSql({databaseName:sourceDatabase,phase:'backup',referenceSha256}),
    restore:ulcV28IsolatedK2EvidenceSql({databaseName:restoreDatabase,phase:'restore',referenceSha256}),
    offlineFenceAcl:ulcOfflineRestoreFenceAclSql()});
}
// The runner reads the actual database binding and evaluates the query within
// a read-only transaction. A successful result is not a trusted attestation
// outside the exact protected CI job that executed it.
export async function inspectV28K2IsolatedPhase(client,sourceDatabase,restoreDatabase,phase){
  const c=buildV28K2IsolatedContract(sourceDatabase,restoreDatabase);
  if(phase!=='backup'&&phase!=='restore')stop('unknown phase');
  return client.begin(async tx=>{
    await tx.unsafe('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
    const result=await tx.unsafe(c.sql[phase]);
    if(result.length!==1||result[0]?.isolated_integrity_ok!==true)stop('isolated SQL predicate denied');
    return Object.freeze({phase,contractSha256:c.contractSha256,tableCount:c.descriptor.tableCount,isolation:'read-only-pg18',allowsRelease:false});
  });
}
