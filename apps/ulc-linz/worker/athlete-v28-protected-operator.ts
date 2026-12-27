/** V28 control-plane composition: deliberately shares the existing protected
 * postgres typecheck boundary, never included in the public Worker entrypoint. */
import { createPostgresDatabase } from "@appbasis/database";
import { createBetterAuthRuntime } from "@appbasis/identity/better-auth";
import { createIdentityRuntime } from "@appbasis/identity/server";
import { createUlcLinzProtectedLifecycleOperations, type UlcLinzProtectedLifecycleOptions } from "./protected-lifecycle-operations";
import type { AthleteAccessSql } from "./athlete-videolab-access";
import { assertV28ProtectedPrivacyReady, exportV28DelegationAccount, purgeExpiredV28DelegationMetadata } from "./athlete-v28-protected-privacy";
import { ulcV28FingerprintPinned } from "./v28-schema-contract";

function stop(reason:string):never {throw new Error("ULC_V28_PROTECTED_"+reason);}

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
