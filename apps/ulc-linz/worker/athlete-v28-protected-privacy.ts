/** Versioned protected V28 operator library; never import into public index.
 * Existing V27 protected credential/session binding remains authoritative.
 * No public route, new Worker, workflow or schema activation is created by this module. */
import { createPostgresDatabase } from "@appbasis/database";
import { createBetterAuthRuntime } from "@appbasis/identity/better-auth";
import { createIdentityRuntime } from "@appbasis/identity/server";
import { createUlcLinzProtectedLifecycleOperations, type UlcLinzProtectedLifecycleOptions } from "./protected-lifecycle-operations";
import { assertIdentityActionAllowed } from "@appbasis/identity/access";
import { can, capabilityId, principalId, PostgresPermissionStore, type PermissionPostgresClient } from "@appbasis/permissions";
import { lockVideoActor, type AthleteAccessSql } from "./athlete-videolab-access";
import type { UlcLinzCurrentIdentity } from "./authorization";
import { assertProtectedRetentionBinding } from "./protected-retention-binding";
import { parseAthleteDelegationRevision } from "./athlete-module-delegation";
import { V28_TABLE, ulcV28CatalogShapeSql, ulcV28FingerprintPinned } from "./v28-schema-contract";
import { V28_EXPORT_SQL, V28_RETENTION_SQL } from "./v28-privacy-sql";

const relation="public."+V28_TABLE;
const idOk=(v:string)=>typeof v==="string"&&v.length>0&&v.length<=200&&v.trim()===v&&!/[\x00-\x1f\x7f]/.test(v);
function stop(reason:string):never {throw new Error("ULC_V28_PROTECTED_"+reason);}

/** A verified, separate retention login and independently pinned schema must
 * both be present. Require least-privilege effective rights before any write. */
export async function assertV28ProtectedPrivacyReady(tx:PermissionPostgresClient,runtimeRole:string):Promise<void>{
  if(!ulcV28FingerprintPinned())stop("SCHEMA_UNREVIEWED");
  if(runtimeRole!=="ulc_linz_application")stop("RUNTIME_ROLE_DENIED");
  await assertProtectedRetentionBinding(tx,runtimeRole);
  const rows=await tx.unsafe(`SELECT (${ulcV28CatalogShapeSql()})
    AND has_table_privilege(current_user,to_regclass($1),'SELECT')
    AND has_table_privilege(current_user,to_regclass($1),'DELETE')
    AND has_column_privilege(current_user,to_regclass($1),'actor_principal_id','UPDATE')
    AND NOT has_table_privilege(current_user,to_regclass($1),'INSERT,UPDATE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN')
    AND NOT EXISTS(SELECT 1 FROM pg_attribute a WHERE a.attrelid=to_regclass($1) AND a.attnum>0 AND NOT a.attisdropped
      AND (has_column_privilege(current_user,a.attrelid,a.attnum,'UPDATE') IS DISTINCT FROM (a.attname='actor_principal_id')
        OR has_column_privilege(current_user,a.attrelid,a.attnum,'INSERT,REFERENCES,SELECT WITH GRANT OPTION,UPDATE WITH GRANT OPTION')
        OR has_column_privilege($2,a.attrelid,a.attnum,'UPDATE,REFERENCES')
        OR has_column_privilege('public',a.attrelid,a.attnum,'SELECT,INSERT,UPDATE,REFERENCES')))
    AND NOT EXISTS(SELECT 1 FROM unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN']) p
      WHERE has_table_privilege(current_user,to_regclass($1),p||' WITH GRANT OPTION') OR has_table_privilege('public',to_regclass($1),p))
    AND has_table_privilege($2,to_regclass($1),'SELECT') AND has_table_privilege($2,to_regclass($1),'INSERT')
    AND NOT has_table_privilege($2,to_regclass($1),'UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN')
    AND EXISTS(SELECT 1 FROM pg_class c WHERE c.oid=to_regclass($1) AND pg_get_userbyid(c.relowner)='neondb_owner'
      AND NOT pg_has_role(current_user,c.relowner,'MEMBER') AND NOT pg_has_role($2,c.relowner,'MEMBER')) AS ready`,[relation,runtimeRole]);
  if(rows.length!==1||rows[0]?.ready!==true)stop("ACL_OR_SCHEMA_DENIED");
}

/** Additional one-account V28 data export. The verified administrative
 * session is supplied by the existing protected operator, not by HTTP JSON.
 * Same-organization membership, canonical capability and audit hold through
 * the transaction. No personal data is logged by this helper. */
export async function exportV28DelegationAccount(sql:AthleteAccessSql,runtimeRole:string,current:UlcLinzCurrentIdentity,
  request:Readonly<{confirmation:string;organizationId:string;identityId:string}>,now=()=>new Date()){
  if(request.confirmation!=="EXPORT-ULC-V28-ONE-ACCOUNT")stop("CONFIRMATION_REQUIRED");
  assertIdentityActionAllowed(current,"application");
  const actor=current.identity.identityId,org=request.organizationId,target=request.identityId;
  if(![actor,org,target].every(idOk))stop("EXPORT_DENIED");
  return sql.begin(async tx=>{
    await assertV28ProtectedPrivacyReady(tx,runtimeRole);
    await lockVideoActor(tx,actor,"admin",org);
    if(!await can(new PostgresPermissionStore(tx),{principalId:principalId(actor),capability:capabilityId("ulc-linz:module:athletes:edit")}))stop("EXPORT_DENIED");
    const member=await tx.unsafe("SELECT identity_id FROM public.ulc_linz_membership WHERE organization_id=$1 AND identity_id=$2 FOR SHARE",[org,target]);
    if(member.length!==1||member[0]?.identity_id!==target)stop("EXPORT_DENIED");
    const rows=await tx.unsafe(V28_EXPORT_SQL,[org,target]);
    const history=rows.map(row=>{
      if(row.state!=="active"&&row.state!=="pending")stop("EXPORT_INVALID_ROW");
      const createdAt=row.created_at instanceof Date?row.created_at:typeof row.created_at==="string"?new Date(row.created_at):stop("EXPORT_INVALID_ROW");
      if(!Number.isFinite(createdAt.getTime()))stop("EXPORT_INVALID_ROW");
      const {identityId:_identityId,organizationId:_organizationId,...revision}=parseAthleteDelegationRevision({identityId:target,organizationId:org,moduleKey:row.module_key,revision:row.revision,roleRevision:row.role_revision,level:row.level,scope:row.scope});
      return {...revision,state:row.state,createdAt:createdAt.toISOString()};
    });
    const generatedAt=now().toISOString();
    await tx.unsafe(`INSERT INTO public.ulc_linz_lifecycle_audit
      (event_type,actor_principal_id,target_identity_id,organization_id,reason,review_at,created_at)
      VALUES('identity.export.completed',$1,$2,$3,'v28-delegation-account',NULL,$4::timestamptz)`,[actor,target,org,generatedAt]);
    return {schemaVersion:28,organizationId:org,identityId:target,generatedAt,delegationHistory:history};
  });
}

/** Additional V28 metadata retention: one organization, explicit operation,
 * canonical administrator authorization locked in the same transaction. Never
 * deletes the latest revision or changes grant/scope/role data. Count only. */
export async function purgeExpiredV28DelegationMetadata(sql:AthleteAccessSql,runtimeRole:string,current:UlcLinzCurrentIdentity,
  request:Readonly<{confirmation:string;organizationId:string}>,now=new Date()):Promise<number>{
  if(!ulcV28FingerprintPinned())stop("SCHEMA_UNREVIEWED");
  if(request.confirmation!=="PURGE-ULC-V28-ORG-METADATA")stop("CONFIRMATION_REQUIRED");
  assertIdentityActionAllowed(current,"application");
  const actor=current.identity.identityId,org=request.organizationId;
  if(![actor,org].every(idOk))stop("RETENTION_DENIED");
  if(!Number.isFinite(now.getTime()))stop("INVALID_RETENTION_CLOCK");
  return sql.begin(async tx=>{
    await assertV28ProtectedPrivacyReady(tx,runtimeRole);
    await lockVideoActor(tx,actor,"admin",org);
    if(!await can(new PostgresPermissionStore(tx),{principalId:principalId(actor),capability:capabilityId("ulc-linz:module:athletes:edit")}))stop("RETENTION_DENIED");
    const rows=await tx.unsafe(V28_RETENTION_SQL,[now.toISOString(),org]);
    const count=Number(rows[0]?.count);
    if(rows.length!==1||!Number.isSafeInteger(count)||count<0)stop("INVALID_RETENTION_RESULT");
    return count;
  });
}

/** Versioned protected composition. Reuse the unchanged V27 control-plane
 * verifier, including the signed administrator cookie, exact login binding
 * and historical lifecycle capabilities. V28 methods are deliberately
 * supplementary, not a replacement for the existing M5/V27 full export or
 * eight-owner erasure. No existing workflow invokes them.
 */
export async function createV28ProtectedPrivacyOperations(options:UlcLinzProtectedLifecycleOptions){
  // Never connect, authenticate or mutate before the independently reviewed
  // source seal exists. No caller-supplied digest/flag is accepted.
  if(!ulcV28FingerprintPinned())stop("SCHEMA_UNREVIEWED");
  if(options.runtimeRole!=="ulc_linz_application")stop("RUNTIME_ROLE_DENIED");
  const legacy=await createUlcLinzProtectedLifecycleOperations(options);
  let connection:ReturnType<typeof createPostgresDatabase>|undefined;
  try {
    await legacy.verifyBinding();
    const bound=createPostgresDatabase(options.connectionString);
    connection=bound;
    const sql=bound.client as unknown as AthleteAccessSql;
    await assertV28ProtectedPrivacyReady(sql,options.runtimeRole);
    const auth=createBetterAuthRuntime({database:bound.database,baseURL:options.baseURL,secret:options.secret});
    const runtime=createIdentityRuntime({auth,sql:bound.client,baseURL:options.baseURL,administrativeSessionToken:options.administrativeSessionToken});
    let closed=false;
    const current=async()=>{
      if(closed)stop("OPERATOR_CLOSED");
      await legacy.verifyBinding();
      const resolved=await runtime.service.getCurrentIdentity(options.administrativeSessionToken);
      if(!resolved)stop("ADMIN_SESSION_DENIED");
      return resolved;
    };
    return Object.freeze({
      async exportAdditionalAccount(request:Readonly<{confirmation:string;organizationId:string;identityId:string}>){
        if(request.confirmation!=="EXPORT-ULC-V28-ONE-ACCOUNT")stop("CONFIRMATION_REQUIRED");
        return exportV28DelegationAccount(sql,options.runtimeRole,await current(),request);
      },
      async purgeOrganizationMetadata(request:Readonly<{confirmation:string;organizationId:string}>){
        if(request.confirmation!=="PURGE-ULC-V28-ORG-METADATA")stop("CONFIRMATION_REQUIRED");
        return purgeExpiredV28DelegationMetadata(sql,options.runtimeRole,await current(),request);
      },
      async close(){
        if(closed)return;
        closed=true;
        try{await bound.client.end();}finally{await legacy.close();}
      },
    });
  }catch(error){
    try{if(connection)await connection.client.end();}catch{/* preserve primary failure */}
    try{await legacy.close();}catch{/* preserve primary failure */}
    throw error;
  }
}
