/** Versioned protected V28 operator library; never import into public index.
 * Existing V27 protected credential/session binding remains authoritative.
 * No public route, new Worker, workflow or schema activation is created by this module. */
import { assertIdentityActionAllowed } from "@appbasis/identity/access";
import { can, capabilityId, principalId, PostgresPermissionStore, type PermissionPostgresClient } from "@appbasis/permissions";
import { lockVideoActor, type AthleteAccessSql } from "./athlete-videolab-access";
import type { UlcLinzCurrentIdentity } from "./authorization";
import { assertProtectedRetentionBinding } from "./protected-retention-binding";
import { parseAthleteDelegationRevision } from "./athlete-module-delegation";
import { V28_TABLE, V28_PROTECTED_ACL_SQL, ulcV28CatalogShapeSql, ulcV28FingerprintPinned } from "./v28-schema-contract";
import { V28_EXPORT_SQL, V28_RETENTION_SQL, V28_ERASURE_RECONCILIATION_SQL } from "./v28-privacy-sql";

import {createUlcLinzTrainerIdentityAdminAccessService} from "./trainer-identity-admin-access";
import {PostgresUlcLinzScopePersistence} from "./scope-persistence";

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
    AND (${V28_PROTECTED_ACL_SQL}) AS ready`,[relation,runtimeRole,"neondb_owner"]);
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

/** Count-only progress from the independently committed V28 transaction.
 * Unknown is intentional when a transaction/connection fails before its
 * successful commit is acknowledged; never claim an unconfirmed rollback. */
export type V28MetadataRetentionOutcome = Readonly<
  {status:"not-started"|"not-applicable"|"unknown"} |
  {status:"committed";count:number}
>;

export async function runV28RetentionWithOutcome<T extends object>(
  purge:()=>Promise<number>, general:()=>Promise<T>,
  observe:(outcome:V28MetadataRetentionOutcome)=>void,
):Promise<T & {readonly v28MetadataRetention:V28MetadataRetentionOutcome}>{
  observe(Object.freeze({status:"unknown"}));
  const count=await purge();
  if(!Number.isSafeInteger(count)||count<0)stop("INVALID_RETENTION_RESULT");
  const outcome=Object.freeze({status:"committed" as const,count});
  // Record before any independent general retention or cleanup can fail.
  observe(outcome);
  return Object.freeze({...await general(),v28MetadataRetention:outcome});
}

/** Protected, organization-only residual review against an exact unexpired
 * athlete-deletion marker. This does not perform erasure, expose global actor
 * counts, authorize restore promotion, or claim eight-owner completeness. */
export async function inspectV28ProtectedErasure(sql:AthleteAccessSql,runtimeRole:string,current:UlcLinzCurrentIdentity,
  request:Readonly<{confirmation:string;organizationId:string;subjectId:string;completedAt:string}>){
  if(!ulcV28FingerprintPinned())stop("SCHEMA_UNREVIEWED");
  if(request.confirmation!=="INSPECT-ULC-V28-ERASURE-RESIDUAL")stop("CONFIRMATION_REQUIRED");
  const {organizationId:org,subjectId,completedAt}=request;
  if(!idOk(org)||!idOk(subjectId)||typeof completedAt!=="string"||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(completedAt)||
    !Number.isFinite(Date.parse(completedAt))||new Date(completedAt).toISOString()!==completedAt)stop("ERASURE_MARKER_INVALID");
  assertIdentityActionAllowed(current,"application");
  return sql.begin(async tx=>{
    await tx.unsafe("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY");
    await assertV28ProtectedPrivacyReady(tx,runtimeRole);
    // Same actual authorization service as the public Worker; verified admin
    // session comes from the protected operator, not from caller JSON.
    const scopes=new PostgresUlcLinzScopePersistence(tx);
    const admin=await createUlcLinzTrainerIdentityAdminAccessService({sql:tx,permissions:new PostgresPermissionStore(tx),memberships:scopes,subjectScopes:scopes}).assertAdminAccess(current);
    if(admin.organizationId!==org)stop("ERASURE_DENIED");
    const asOf=new Date().toISOString();
    const rows=await tx.unsafe(V28_ERASURE_RECONCILIATION_SQL,[org,subjectId,completedAt,asOf]);
    const row=rows[0];
    const count=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0;
    if(rows.length!==1||!row||!count(row.linked_markers)||!count(row.exact_markers)||row.exact_markers>row.linked_markers)stop("ERASURE_EVIDENCE_INVALID");
    const matched=row.linked_markers===1&&row.exact_markers===1;
    if(matched?(!count(row.subject_rows)||!count(row.actor_rows)):(row.subject_rows!==null||row.actor_rows!==null))stop("ERASURE_EVIDENCE_INVALID");
    return Object.freeze({schemaVersion:28,asOf,status:!matched?"unverified-marker":row.subject_rows||row.actor_rows?"residual-present":"no-local-residual",
      subjectRows:row.subject_rows,actorRows:row.actor_rows,crossOrganizationActorReviewRequired:true as const,
      fullErasureVerified:false as const,allowsRestorePromotion:false as const,allowsRelease:false as const});
  });
}
