/** V28 control-plane composition: deliberately shares the existing protected
 * postgres typecheck boundary, never included in the public Worker entrypoint. */
import { createPostgresDatabase } from "@appbasis/database";
import { createBetterAuthRuntime } from "@appbasis/identity/better-auth";
import { createIdentityRuntime, PostgresIdentityStateStore } from "@appbasis/identity/server";
import { createUlcLinzProtectedLifecycleOperations, type UlcLinzProtectedLifecycleOptions } from "./protected-lifecycle-operations";
import type { AthleteAccessSql } from "./athlete-videolab-access";
import { assertV28ProtectedPrivacyReady, exportV28DelegationAccount, purgeExpiredV28DelegationMetadata, inspectV28ProtectedErasure } from "./athlete-v28-protected-privacy";
import { exportV27Account } from "./athlete-v27-export";
import { ulcV28FingerprintPinned } from "./v28-schema-contract";

function stop(reason:string):never {throw new Error("ULC_V28_PROTECTED_"+reason);}

/** One atomic account-specific V27+V28 export, not a full eight-owner
 * export. Both historical projections and both mandatory audit writes share
 * one repeatable-read transaction; no partial response if either fails. */
export async function exportV28CombinedAccount(
  sql:AthleteAccessSql,runtimeRole:string,current:Parameters<typeof exportV27Account>[2],
  request:Readonly<{confirmation:string;organizationId:string;identityId:string}>,
){
  if(!ulcV28FingerprintPinned())stop("SCHEMA_UNREVIEWED");
  if(runtimeRole!=="ulc_linz_application")stop("RUNTIME_ROLE_DENIED");
  if(request.confirmation!=="EXPORT-ULC-V28-COMBINED-ACCOUNT")stop("CONFIRMATION_REQUIRED");
  const target=Object.freeze({organizationId:request.organizationId,identityId:request.identityId});
  return sql.begin(async tx=>{
    await tx.unsafe("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ");
    await assertV28ProtectedPrivacyReady(tx,runtimeRole);
    const identities=new PostgresIdentityStateStore(tx as unknown as ConstructorParameters<typeof PostgresIdentityStateStore>[0]);
    // These functions own their transactions in the standalone paths. In this
    // composition the facade joins the one already-open transaction instead.
    const joined:AthleteAccessSql={unsafe:(query,parameters)=>tx.unsafe(query,parameters),begin:run=>run(tx)};
    const generatedAt=new Date();
    const v27=await exportV27Account(joined,identities,current,target,()=>generatedAt);
    const v28=await exportV28DelegationAccount(joined,runtimeRole,current,{...target,confirmation:"EXPORT-ULC-V28-ONE-ACCOUNT"},()=>generatedAt);
    if(v27.organizationId!==target.organizationId||v28.organizationId!==target.organizationId||
      v27.identityId!==target.identityId||v28.identityId!==target.identityId||
      v27.generatedAt!==v28.generatedAt)stop("EXPORT_INCOMPLETE");
    return Object.freeze({schemaVersion:28,scope:"account-v27-and-v28-only" as const,
      organizationId:target.organizationId,identityId:target.identityId,generatedAt:v28.generatedAt,
      v27,v28,fullPrivacyExportVerified:false as const});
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
  options=Object.freeze({...options});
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
      async exportCombinedAccount(request:Readonly<{confirmation:string;organizationId:string;identityId:string}>){
        if(request.confirmation!=="EXPORT-ULC-V28-COMBINED-ACCOUNT")stop("CONFIRMATION_REQUIRED");
        return exportV28CombinedAccount(sql,options.runtimeRole,await current(),request);
      },
      async exportAdditionalAccount(request:Readonly<{confirmation:string;organizationId:string;identityId:string}>){
        if(request.confirmation!=="EXPORT-ULC-V28-ONE-ACCOUNT")stop("CONFIRMATION_REQUIRED");
        return exportV28DelegationAccount(sql,options.runtimeRole,await current(),request);
      },
      async inspectErasureResidual(request:Readonly<{confirmation:string;organizationId:string;subjectId:string;completedAt:string}>){
        if(request.confirmation!=="INSPECT-ULC-V28-ERASURE-RESIDUAL")stop("CONFIRMATION_REQUIRED");
        return inspectV28ProtectedErasure(sql,options.runtimeRole,await current(),request);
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
