/** Source/read-only preparation ONLY. No provider, deployment, SQL migration or
 * approval authority. Canonical production release admission remains closed
 * until its separately reviewed, exact-source V27 policy is admitted. */
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {ULC_V27_RESTORE_STRUCTURE_SQL,ULC_V27_RUNTIME_PROBE_SQL,V26_TABLE_COUNT,V27_TABLE_COUNT} from "./ulc-linz-v27-restore-shape.mjs";
import {ULC_AP15_RESTORE_STRUCTURE_SQL} from "./ulc-linz-ap15-restore-shape.mjs";
import {ulcRestoreIntegritySql} from "./ulc-linz-k2-backup-plan.mjs";

import {V27_PROTECTED_RETENTION_ROLE} from "./ulc-linz-v27-protected-acl.mjs";

const ROOT=new URL("../",import.meta.url);
const CONTRACT="apps/ulc-linz/proposals/athlete-module-access/compatibility.json";
const read=path=>readFileSync(new URL(path,ROOT));
const must=(condition,reason)=>{if(!condition)throw Error("V27 READINESS STOP: "+reason);};
const hash=b=>createHash("sha256").update(b).digest("hex");
export function verifyV27SourceContract(){
  const c=JSON.parse(read(CONTRACT));
  must(c.status==="source-only"&&!c.automaticApply&&c.requiresSeparateApproval&&
    c.predecessorTableCount===V26_TABLE_COUNT&&c.targetTableCount===V27_TABLE_COUNT&&c.migration.fromVersion===26&&c.migration.version===27&&c.migration.atomic===true,"migration contract");
  for(const entry of [c.canonicalManifest,c.independentInventory,...c.predecessorContracts,...c.predecessorOverlays,c.migration,c.aclContract,c.privacyOverlay,c.restoreStructure,c.runtimeSchemaContract,c.releaseReadiness,c.protectedAclPlan,c.retentionBinding,c.retentionHyperdrive,c.retentionWorkflow]){
    must(typeof entry.path==="string"&&/^[a-zA-Z0-9_./-]+$/.test(entry.path)&&!entry.path.includes("..")&&!entry.path.startsWith("/")&&hash(read(entry.path))===entry.sha256,"pinned source drift");
  }
  return c;
}
const tables=["ulc_linz_athlete_module_scope","ulc_linz_athlete_identity_reservation","ulc_linz_user_role_change"];
const privileges=["SELECT","INSERT","UPDATE","DELETE","TRUNCATE","REFERENCES","TRIGGER","MAINTAIN"];
export const V27_DATABASE_SHAPE_SQL=`SELECT current_database() AS database_name, current_user AS runtime_role,
  (SELECT count(*)::int FROM pg_tables WHERE schemaname='public') AS tables,
  (${ULC_AP15_RESTORE_STRUCTURE_SQL}) AS v26,
  (${ULC_V27_RESTORE_STRUCTURE_SQL}) AS v27,
  (${ULC_V27_RUNTIME_PROBE_SQL}) AS v27_runtime`;
/** Caller supplies an already bound read-only transaction and independently
 * approved role names. No DB credentials or provider operations here. */
export async function assertV27DatabaseReadOnly(tx,{phase,databaseName,ownerRole,runtimeRole,backupRole,retentionRole}){
  must(["pre","post"].includes(phase)&&databaseName==="neondb","explicit production binding");
  const roles=[ownerRole,runtimeRole,backupRole,retentionRole];
  must(roles.every(r=>typeof r==="string"&&/^[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,62}$/.test(r))&&new Set(roles).size===4&&retentionRole===V27_PROTECTED_RETENTION_ROLE,"distinct verified roles required");
  const mode=await tx.unsafe("SHOW transaction_read_only");
  must(mode.length===1&&mode[0]?.transaction_read_only==="on","read-only transaction required");
  const rows=await tx.unsafe(V27_DATABASE_SHAPE_SQL);
  const x=rows[0];
  must(rows.length===1&&x?.database_name===databaseName&&x.runtime_role===runtimeRole&&x.v26===true&&
    (phase==="pre"?Number(x.tables)===V26_TABLE_COUNT&&x.v27===null&&x.v27_runtime===null:Number(x.tables)===V27_TABLE_COUNT&&x.v27===true&&x.v27_runtime===true),"exact V26/V27 structure");
  const integrity=await tx.unsafe(ulcRestoreIntegritySql(databaseName));
  must(integrity.length===1&&integrity[0]?.restored_integrity_ok===true,"historical owner/fence integrity");
  const roleRows=await tx.unsafe(`SELECT rolname,rolsuper,rolcreaterole,rolbypassrls FROM pg_roles WHERE rolname IN ($1,$2,$3,$4)`,roles);
  must(roleRows.length===4&&roleRows.every(r=>r.rolname===ownerRole||(!r.rolsuper&&!r.rolcreaterole&&!r.rolbypassrls)),"non-owner role authority drift");
  const owner=await tx.unsafe("SELECT pg_get_userbyid(relowner) AS owner FROM pg_class WHERE oid=to_regclass('public.ulc_linz_permission_profile_catalog')");
  must(owner.length===1&&owner[0]?.owner===ownerRole,"schema owner mismatch");
  const roleLinks=await tx.unsafe(`SELECT NOT EXISTS(SELECT 1 FROM unnest(string_to_array($1,',')) a
      CROSS JOIN unnest(string_to_array($1,',')) b WHERE a<>b AND a<>$2 AND pg_has_role(a,b,'MEMBER')) AS separate`,[roles.join(","),ownerRole]);
  must(roleLinks.length===1&&roleLinks[0]?.separate===true,"privileged role inheritance");
  if(phase==="pre")return {status:"pre-migration-read-only-pass",tables:V26_TABLE_COUNT,allowsRelease:false};
  for(const table of tables){
    const rel="public."+table;
    const acl=await tx.unsafe(`SELECT NOT EXISTS(SELECT 1 FROM pg_class c CROSS JOIN LATERAL aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a
      WHERE c.oid=to_regclass($1) AND (a.grantee=0 OR (a.grantee<>c.relowner AND (a.is_grantable OR pg_get_userbyid(a.grantee) NOT IN ($2,$3,$4))))) AS clean`,[rel,runtimeRole,backupRole,retentionRole]);
    must(acl.length===1&&acl[0]?.clean===true,"PUBLIC or grant-option drift");
    for(const [role,allowed] of [[runtimeRole,["SELECT","INSERT"]],[backupRole,["SELECT"]],[retentionRole,table===tables[1]?["SELECT"]:["SELECT","UPDATE","DELETE"]]]){
      const flags=await tx.unsafe("SELECT p,has_table_privilege($1,to_regclass($2),p) AS allowed FROM unnest(string_to_array($3,',')) p",[role,rel,privileges.join(",")]);
      must(flags.length===privileges.length&&flags.every(f=>f.allowed===allowed.includes(f.p)),"effective table ACL drift");
    }
  }
  return {status:"post-migration-read-only-pass",tables:V27_TABLE_COUNT,allowsRelease:false};
}
