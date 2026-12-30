/** AP24 one-shot V28 migration: exact reviewed Worker, exact SQL + ACL.
 * The protected release runner authenticates the source, live version, origin,
 * checkpoint and operator. This module owns only the atomic SQL contract. */
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {V28_SQL,V28_ROLES,verifyV28MigrationSource,planV28Acl,V28_ACL_SQL,V28_COLUMN_ACL_SQL,
  V28_DIRECT_ACL_SQL,V28_INTEGRITY_SQL,assertV28EffectiveAcl,candidateV28Inventory,inspectV28ReadOnly,
  assertV28ExactTableInventory} from "./ulc-linz-v28-admission-candidate.mjs";
import {V28_TABLE,V28_MEMBERSHIP_INDEX,ULC_V28_EXPECTED_FINGERPRINT,ulcV28CatalogShapeSql,ulcV28RuntimeReadinessSql}
  from "../apps/ulc-linz/worker/v28-schema-contract.ts";
import {readUlcSchemaCatalog} from "./ulc-linz-production-only-schema-catalog.mjs";
const must=(v,why)=>{if(!v)throw Error("V28 MIGRATION STOP: "+why);};
const SHA=/^[a-f0-9]{40}$/;
const hash=v=>createHash("sha256").update(v).digest("hex");
export const V28_MIGRATION_GO="ULC-V28-MIGRATION-APPROVED:";
export const V28_MIGRATION_ENV="ulc-linz-v28-migration-evidence";
export const V28_MIGRATION_BASE=Object.freeze({
  sourceSha:"e403e5352fb7ab70b34062951ec50ee724271d4e",reviewHead:"66c5e46068e1f90377d662c1ed4417c556726dcf",
  productionVersion:"199e680e-77af-413f-b969-c9f9a50a2150",stageVersion:"b091944a-501b-4518-9ed4-2af0fc432e77",
  receiptId:8953015900,runId:52704783537,checkpointBackup:52704165989,checkpointRestore:52704543829,
  fileSha256:"a47562f485908f772a49b098795fc02ac425d0746b3b3cba5e54d990cabd94e9",
  bundleSha256:"cba623c37b8b5191069f9e7d4073cbcac4c3eeeabb10a1c397e77b2afca238e0",
  scopeSha256:"bec4389fbfacac4de88aa2290684990fddd012314a53a09a0f8de49cbe6e3e26"
});
export const V28_MIGRATION_PATHS=Object.freeze([
  ["M",".github/workflows/ulc-linz-production-only-release.yml"],
  ["M","tooling/ULC-LINZ-RELEASE.md"],
  ["M","tooling/ulc-linz-production-only-provider-admission.test.mjs"],
  ["M","tooling/ulc-linz-production-only-release.mjs"],
  ["M","tooling/ulc-linz-production-only-v28-controller.test.mjs"],
  ["A","tooling/ulc-linz-production-only-v28-migration.mjs"],
  ["M","tooling/ulc-linz-production-only-workflow.test.mjs"],
  ["M","tooling/ulc-linz-v28-isolated-rehearsal.mjs"]
].map(([status,path])=>Object.freeze({status,path})));
export function assertV28MigrationOperator(e){
  must(e?.GITHUB_REPOSITORY==="martinirrgeher-cloud/appbasis"&&e.GITHUB_EVENT_NAME==="workflow_dispatch"&&
    e.GITHUB_REF==="refs/heads/main"&&e.GITHUB_ACTOR==="martinirrgeher-cloud"&&e.GITHUB_TRIGGERING_ACTOR==="martinirrgeher-cloud"&&
    e.GITHUB_RUN_ATTEMPT==="1"&&/^[1-9][0-9]*$/.test(e.GITHUB_RUN_ID||"")&&SHA.test(e.GITHUB_SHA||"")&&
    e.GITHUB_SHA!==V28_MIGRATION_BASE.sourceSha&&e.EXPECTED_MAIN_SHA===e.GITHUB_SHA&&
    e.GITHUB_WORKFLOW_REF==="martinirrgeher-cloud/appbasis/.github/workflows/ulc-linz-production-only-release.yml@refs/heads/main"&&
    e.PRODUCTION_OPERATOR_GO===V28_MIGRATION_GO+e.GITHUB_SHA,"exact first-attempt owner migration GO on reviewed new Main required");
}
export function assertV28MigrationPaths(changes){
  const canonical=x=>JSON.stringify(x.map(({status,path})=>({status,path})).sort((a,b)=>a.path.localeCompare(b.path)));
  must(Array.isArray(changes)&&canonical(changes)===canonical(V28_MIGRATION_PATHS),"migration controller scope drift");
}
export function assertV28MigrationReceipt({receipt,payload}={}){
  const b=V28_MIGRATION_BASE;
  must(receipt?.id===b.receiptId&&receipt.sha===b.sourceSha&&receipt.creator?.login==="github-actions[bot]"&&
    payload?.kind==="ulc-permanent-production-worker-live"&&payload.mainSha===b.sourceSha&&payload.runId===b.runId&&
    payload.productionVersion===b.productionVersion&&payload.stageVersion===b.stageVersion&&payload.stageUnchanged===true&&
    payload.v28WorkerFirstSourceSha===b.sourceSha&&payload.v28SchemaAtRelease==="V27"&&payload.v27SchemaAtRelease==="V27"&&
    payload.v28CompiledReviewHead===b.reviewHead&&payload.v28CompiledJsFileSha256===b.fileSha256&&
    payload.v28RecoveryScopeSha256===b.scopeSha256&&payload.bundleDigest===b.bundleSha256&&
    payload.v28CheckpointBackupRunId===b.checkpointBackup&&payload.v28CheckpointRestoreRunId===b.checkpointRestore&&
    payload.databaseWrites===0&&payload.roleChanges===0&&payload.secretChanges===0&&payload.allowsMigration===false&&
    payload.allowsLegacyRollback===false,"exact signed Worker-first V27 receipt required");
  return Object.freeze({status:"verified-isolated",reviewHead:b.reviewHead,candidateJsFileSha256:b.fileSha256});
}
const one=(rows,key)=>must(Array.isArray(rows)&&rows.length===1&&rows[0]?.[key]===true,"missing "+key+" proof");
const inventory=async tx=>(await tx.unsafe("SELECT tablename FROM pg_catalog.pg_tables WHERE schemaname='public' ORDER BY tablename COLLATE \"C\"")).map(r=>r.tablename);
const priorAclSql=`SELECT c.relname,c.relkind,pg_get_userbyid(c.relowner) AS owner,c.relacl::text AS acl,
 (SELECT jsonb_agg(jsonb_build_array(a.attname,a.attacl::text) ORDER BY a.attnum) FROM pg_attribute a
  WHERE a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped)::text AS columns
 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public'
 AND c.relkind IN ('r','p','v','m','f','S') AND c.relname<>'${V28_TABLE}' ORDER BY c.relname COLLATE "C"`;
const ownerSql=`SELECT current_database()=$1 AND current_user='${V28_ROLES.owner}' AND
 (SELECT count(*)=4 FROM pg_roles WHERE rolname IN ('${V28_ROLES.owner}','${V28_ROLES.runtime}','${V28_ROLES.backup}','${V28_ROLES.retention}'))
 AND NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname IN ('${V28_ROLES.runtime}','${V28_ROLES.backup}','${V28_ROLES.retention}')
 AND (rolsuper OR rolcreaterole OR rolcreatedb OR rolbypassrls OR rolreplication OR NOT rolcanlogin))
 AND NOT EXISTS(SELECT 1 FROM unnest(ARRAY['${V28_ROLES.runtime}','${V28_ROLES.backup}','${V28_ROLES.retention}']) a(role)
 CROSS JOIN unnest(ARRAY['${V28_ROLES.owner}','${V28_ROLES.runtime}','${V28_ROLES.backup}','${V28_ROLES.retention}']) b(role)
 WHERE a.role<>b.role AND pg_has_role(a.role,b.role,'MEMBER')) AS ready`;
const absentSql=`SELECT to_regclass('public.${V28_TABLE}') IS NULL AND to_regclass('public.${V28_MEMBERSHIP_INDEX}') IS NULL AS ready`;
export async function assertV28OwnerPost(tx){
  assertV28ExactTableInventory(candidateV28Inventory(readUlcSchemaCatalog(27)[27]),await inventory(tx));
  one(await tx.unsafe("SELECT ("+ulcV28CatalogShapeSql()+") AS ready"),"ready");
  one(await tx.unsafe(V28_DIRECT_ACL_SQL),"ready");
  assertV28EffectiveAcl(await tx.unsafe(V28_ACL_SQL),await tx.unsafe(V28_COLUMN_ACL_SQL));
  const integrity=await tx.unsafe(V28_INTEGRITY_SQL);
  one(integrity,"tenant_bound");one(integrity,"revisions_valid");
  return true;
}
/** Call within ONE transaction (driver owns rollback/commit). The production
 * wrapper additionally requires session_user=current_user=neondb_owner on
 * neondb with the pinned URL. Test-only caller uses disposable database. */
export async function applyV28MigrationInTransaction(tx,{databaseName}={}){
  must(databaseName==="neondb"||/^ulc_k2_integrity_[a-f0-9]{12}$/.test(databaseName||""),"explicit database required");
  const bytes=readFileSync(new URL("../"+V28_SQL,import.meta.url));
  const migration=verifyV28MigrationSource(bytes),acl=planV28Acl().statements;
  const aclSha256=hash(JSON.stringify(acl));
  must(aclSha256==="772a443f521190eedf66bc502303c10826b5cc820a7aea7f40e7fec4a64a8199","reviewed V28 ACL plan drift");
  await tx.unsafe("SET LOCAL lock_timeout='3s'");
  await tx.unsafe("SET LOCAL statement_timeout='60s'");
  one(await tx.unsafe(ownerSql,[databaseName]),"ready");
  // Acquire the exact DDL's parent lock before checking its absence. The
  // reviewed SQL takes it again in the same transaction, without waiting.
  await tx.unsafe("LOCK TABLE public.ulc_linz_membership IN SHARE ROW EXCLUSIVE MODE NOWAIT");
  one(await tx.unsafe(absentSql),"ready");
  const prior=readUlcSchemaCatalog(27)[27];
  must(JSON.stringify(await inventory(tx))===JSON.stringify(prior.tables),"exact V27 inventory required");
  const before=JSON.stringify(await tx.unsafe(priorAclSql));
  await tx.unsafe(bytes.toString("utf8"));
  for(const sql of acl)await tx.unsafe(sql);
  await assertV28OwnerPost(tx);
  must(JSON.stringify(await tx.unsafe(priorAclSql))===before,"existing object ownership or ACL changed");
  one(await tx.unsafe("SELECT NOT EXISTS(SELECT 1 FROM public."+V28_TABLE+") AS ready"),"ready");
  return Object.freeze({status:"validated-before-commit",migrationSha256:migration.sha256,
    aclSha256,catalogSha256:ULC_V28_EXPECTED_FINGERPRINT,preTables:81,postTables:82});
}

export async function assertV28RuntimePost(tx){
  const proof=await inspectV28ReadOnly(tx,{phase:"post"});
  must(proof.tables===82&&proof.observedCatalogSha256===ULC_V28_EXPECTED_FINGERPRINT,"runtime catalog fingerprint drift");
  await assertV28OwnerPost(tx);
  one(await tx.unsafe(ulcV28RuntimeReadinessSql()),"ready");
  return true;
}
