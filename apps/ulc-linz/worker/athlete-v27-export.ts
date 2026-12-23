import { assertIdentityActionAllowed } from "@appbasis/identity/access";
import { can, capabilityId, principalId, PostgresPermissionStore } from "@appbasis/permissions";
import { lockVideoActor, parseVideoLabAccessConfig, type AthleteAccessSql } from "./athlete-videolab-access";
import type { UlcLinzCurrentIdentity } from "./authorization";
import type { UlcLinzExportIdentityReader } from "./data-export-postgres";
import { v27PrivacyPresent } from "./athlete-v27-privacy";

const idOk=(v:string)=>typeof v==="string"&&v.length>0&&v.length<=200&&v.trim()===v&&!/[\x00-\x1f\x7f]/.test(v);

/** Additional V27 account-specific privacy export, not an ordinary trainer
 * roster export, never a parent/managed data expansion. The caller must be a
 * verified same-organization administrator in the protected export path.
 * Audit sink is mandatory; failures abort before any payload is returned. */
export async function exportV27Account(
  sql:AthleteAccessSql,
  identities:UlcLinzExportIdentityReader,
  current:UlcLinzCurrentIdentity,
  request:Readonly<{organizationId:string;identityId:string}>,
  now=()=>new Date(),
){
  assertIdentityActionAllowed(current,"application");
  const actor=current.identity.identityId,org=request.organizationId,target=request.identityId;
  if(![actor,org,target].every(idOk))throw new Error("V27_EXPORT_DENIED");
  return sql.begin(async tx=>{
    await lockVideoActor(tx,actor,"admin",org);
    if(!await can(new PostgresPermissionStore(tx),{principalId:principalId(actor),capability:capabilityId("ulc-linz:module:athletes:edit")}))throw new Error("V27_EXPORT_DENIED");
    if(!await v27PrivacyPresent(tx))throw new Error("V27_EXPORT_UNAVAILABLE");
    const rows=await tx.unsafe("SELECT identity_id,source_role,subject_id,active FROM ulc_linz_membership WHERE organization_id=$1 AND identity_id=$2 FOR SHARE",[org,target]);
    if(rows.length!==1)throw new Error("V27_EXPORT_DENIED");
    const m=rows[0]!;
    const identity=await identities.find(target);
    if(!identity||identity.identityId!==target)throw new Error("V27_EXPORT_INCOMPLETE");
    // Identity's stable person ID is not a role-specific athlete/trainer ID.
    // Read via identity owner, not a subject-ID substitution.
    const reservations=await tx.unsafe("SELECT subject_id FROM ulc_linz_athlete_identity_reservation WHERE organization_id=$1 AND identity_id=$2",[org,target]);
    const changes=await tx.unsafe(`SELECT revision,previous_role,next_role,
        coalesce(previous_athlete_id,previous_trainer_id) AS previous_subject_id,
        coalesce(next_athlete_id,next_trainer_id) AS next_subject_id,created_at
      FROM ulc_linz_user_role_change WHERE organization_id=$1 AND identity_id=$2 ORDER BY revision`,[org,target]);
    const scopes=await tx.unsafe(`SELECT revision,connection_scope,statistics_scope,statistics_level,created_at
      FROM ulc_linz_athlete_module_scope WHERE organization_id=$1 AND identity_id=$2 ORDER BY revision`,[org,target]);
    const generatedAt=now().toISOString();
    const result={schemaVersion:27,organizationId:org,identityId:target,generatedAt,
      memberContact:{username:identity.username,displayName:identity.displayName,contactEmail:identity.contactEmail,createdAt:identity.createdAt.toISOString(),updatedAt:identity.updatedAt.toISOString()},
      membership:{role:m.source_role,subjectId:m.subject_id,active:m.active},reservations,
      roleChanges:changes,moduleScopeHistory:scopes.map(s=>({
        ...parseVideoLabAccessConfig({revision:s.revision,connection:s.connection_scope,statistics:{level:s.statistics_level,scope:s.statistics_scope}}),
        createdAt:s.created_at
      }))};
    await tx.unsafe(`INSERT INTO public.ulc_linz_lifecycle_audit
      (event_type,actor_principal_id,target_identity_id,organization_id,reason,review_at,created_at)
      VALUES('identity.export.completed',$1,$2,$3,'v27-account',NULL,$4::timestamptz)`,[actor,target,org,generatedAt]);
    return result;
  });
}
