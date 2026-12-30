import { advancePermissionPrincipalVersion, can, capabilityId, PostgresPermissionStore, PostgresPrincipalPermissionAdministration, principalId, roleId, type PermissionPostgresClient } from "@appbasis/permissions";
import { AthleteVideoAccessError, lockVideoActor, readVideoLabScope, videoLabScopeReady, effectiveVideoAccess, parseVideoLabAccessConfig, type AthleteAccessSql } from "./athlete-videolab-access";
import { UlcLinzAuthorizationDeniedError, type UlcLinzCurrentIdentity } from "./authorization";
import { assertIdentityActionAllowed } from "@appbasis/identity/access";
import { ATHLETE_SCOPED_MODULES, assertAthleteTargetWithinAssignment, type AthleteDataTarget, type AthleteDataScopeDependencies, type AthleteScopeAssignment } from "./athlete-module-scope";
import { ULC_MODULE_ACCESS_POLICY, ulcModuleScopeOptions, planUlcModulePermissionOverrides, ulcModuleCapability } from "./module-access-policy";
import { athleteSubjectScopeSql } from "./athlete-subject-scope-sql";
import {
  ATHLETE_DELEGATION_MODULES, parseAthleteDelegationChange, parseAthleteDelegationRevision, resolveAthleteDelegatedScope,
  type AthleteDelegationModule, type AthleteDelegationRevision, type AthleteDelegationRead,
} from "./athlete-module-delegation";

import { exactInput, unifiedRevision, parseUnifiedModuleInputs, isUnifiedRole, isAttendanceModule, isTrainingModule,
  materializeUnifiedScope, validUnifiedStoredScope, unifiedScopeOptions, IRRGEHER_TRAINING_GROUP,
  type UnifiedRole } from "./unified-module-rights";
import { permissionPresetsForRole } from "./user-admin-permission-profiles";
import { V28_RELATION_PRESENT_SQL, ulcV28RuntimeReadinessSql } from "./v28-schema-contract";

const TABLE = "public.ulc_linz_athlete_module_delegation";
const idOk = (v: string) => typeof v === "string" && v.length > 0 && v.length <= 200 && v.trim() === v && !/[\x00-\x1f\x7f]/.test(v);
function fail(code: "INVALID" | "DENIED" | "STALE" | "UNAVAILABLE"): never { throw new AthleteVideoAccessError(code); }

/** Deliberately separate from V27 and its exact, immutable release probe.
 * This is a local service defense, NOT V28 release admission. Fail closed even
 * if someone creates a relation with the expected name but wrong shape/ACL. */
export async function athleteDelegationSchemaReady(tx: PermissionPostgresClient): Promise<boolean> {
  const rows = await tx.unsafe(ulcV28RuntimeReadinessSql());
  return rows.length === 1 && rows[0]?.ready === true;
}

async function currentRoleRevision(tx: PermissionPostgresClient, org: string, id: string): Promise<number> {
  const rows = await tx.unsafe("SELECT coalesce(max(revision),0)::integer AS revision FROM public.ulc_linz_user_role_change WHERE organization_id=$1 AND identity_id=$2", [org, id]);
  const v=rows[0]?.revision;
  if(rows.length!==1||typeof v!=="number"||!Number.isSafeInteger(v)||v<0||v>2147483647)return fail("UNAVAILABLE");
  return v;
}
type StoredRevision = AthleteDelegationRevision & Readonly<{state:"pending"|"active"}>;
function fromRow(row: Record<string, unknown>): StoredRevision {
  if(row.state!=="pending"&&row.state!=="active")return fail("UNAVAILABLE");
  return { ...parseAthleteDelegationRevision({ identityId:row.identity_id, organizationId:row.organization_id,
    moduleKey:row.module_key, revision:row.revision, roleRevision:row.role_revision, level:row.level, scope:row.scope }), state:row.state };
}
async function latestRows(tx: PermissionPostgresClient, org: string, id: string): Promise<readonly StoredRevision[]> {
  const rows=await tx.unsafe(`SELECT DISTINCT ON (module_key) identity_id,organization_id,module_key,revision,role_revision,level,scope,state
    FROM ${TABLE} WHERE identity_id=$1 ORDER BY module_key,revision DESC`,[id]);
  const parsed=rows.map(fromRow);
  if(parsed.some(row=>row.organizationId!==org||row.identityId!==id)||new Set(parsed.map(row=>row.moduleKey)).size!==parsed.length)return fail("DENIED");
  return parsed;
}

/** Transaction-bound reader for future actual module-specific data paths.
 * Caller MUST hold the same authoritative actor/role/principal/target locks
 * through the data operation. Never use a request-provided role revision. */
export function bindAthleteDelegationReader(tx: PermissionPostgresClient,sourceRole?:UnifiedRole,writeGroup=false): AthleteDelegationRead {
  return { async readCurrentDelegation({organizationId,identityId,moduleKey}) {
    if(!await athleteDelegationSchemaReady(tx)) return null;
    const rows=await latestRows(tx,organizationId,identityId);
    const row=rows.find(item=>item.moduleKey===moduleKey);
    // Pending proposals cannot become operational because of an old capability grant.
    let latest:AthleteDelegationRevision|null=null;
    if(row?.state==="active"&&(!sourceRole||row.level==="none"||validUnifiedStoredScope(sourceRole,moduleKey,row.scope,await fixedAttendanceGroup(tx,organizationId,moduleKey,writeGroup)))){
      const {state: _state,...revision}=row;
      latest=revision;
    }
    return { currentRoleRevision:await currentRoleRevision(tx,organizationId,identityId), latest };
  } };
}

/** Preserve the active trainer subject invariant on every unified V28
 * path. The historical actor lock stays byte-exact for protected lifecycle.
 * The membership is already locked; hold the trainer row through commit. */
export async function lockUnifiedModuleActor(tx:PermissionPostgresClient,id:string,role:UnifiedRole,org?:string,allowPasswordChange=false):Promise<string>{
  const found=allowPasswordChange?await lockVideoActor(tx,id,role,org,true):await lockVideoActor(tx,id,role,org);
  if(role==="trainer"){
    const trainers=await tx.unsafe(`SELECT t.id FROM public.ulc_linz_membership m
      JOIN public.appbasis_trainer t ON t.id=m.subject_id AND t.organization_id=m.organization_id
      WHERE m.identity_id=$1 AND m.organization_id=$2 AND m.source_role='trainer'
      AND m.active AND m.ended_at IS NULL AND t.is_active=true
      FOR SHARE OF t`,[id,found]);
    const subject= trainers[0]?.id;
    if(trainers.length!==1||typeof subject!=="string"||!idOk(subject))return fail("DENIED");
  }
  return found;
}

/** One transaction-bound actor context for every V28 data adapter. A locked
 * authoritative membership is never inferred from an HTTP role or group claim. */
async function bindLockedDelegationContext(tx:PermissionPostgresClient,current:UlcLinzCurrentIdentity,organizationId:string,moduleKey:AthleteDelegationModule,writeGroup=false){
  assertIdentityActionAllowed(current,"application");
  if(current.access!=="full"||current.identity.accountStatus!=="active"||
     current.identity.disabledAt!==null||current.identity.mustChangePassword!==false||
     !idOk(organizationId)||!idOk(current.identity.identityId)||!ATHLETE_DELEGATION_MODULES.includes(moduleKey))return fail("DENIED");
  const identityId=current.identity.identityId;
  const roles=await tx.unsafe("SELECT source_role,organization_id FROM ulc_linz_membership WHERE identity_id=$1 AND organization_id=$2",[identityId,organizationId]);
  const sourceRole=roles[0]?.source_role;
  if(roles.length!==1||roles[0]?.organization_id!==organizationId||!isUnifiedRole(sourceRole))return fail("DENIED");
  await lockUnifiedModuleActor(tx,identityId,sourceRole,organizationId);
  return {
    permissions:new PostgresPermissionStore(tx),
    memberships:{async resolveMembership(expected:{identityId:string;organizationId:string}){
      return expected.identityId===identityId&&expected.organizationId===organizationId
        ? {organizationId,sourceRole,active:true}:null;
    }},
    ...bindAthleteDelegationReader(tx,sourceRole,writeGroup),
  };
}

/** Secondary module checks, inside an already locked primary V28
 * operation. No nested transaction or independent pooled authorization. */
export async function resolveBoundUnifiedModuleAccess(tx:PermissionPostgresClient,current:UlcLinzCurrentIdentity,
    org:string,moduleKey:AthleteDelegationModule,action:"view"|"edit",writeGroup=false){
  const context=await bindLockedDelegationContext(tx,current,org,moduleKey,writeGroup);
  return resolveAthleteDelegatedScope(current,context,{organizationId:org,moduleKey,action});
}

/** Canonical live target relationships, locked until the operation completes.
 * Existing module-specific lifecycle/write guards remain additional checks. */
function lockedTargetRelations(tx:PermissionPostgresClient):Pick<AthleteDataScopeDependencies,"subjects"|"subjectScopes">{
  return {
    subjectScopes:{async hasRelation({identityId,organizationId,subjectId,relationType}){
      if(relationType!=="self")return false;
      const rows=await tx.unsafe(`SELECT r.subject_id FROM public.ulc_linz_subject_scope r
        JOIN public.ulc_linz_membership m ON m.identity_id=r.identity_id AND m.organization_id=r.organization_id AND m.subject_id=r.subject_id
        WHERE r.identity_id=$1 AND r.organization_id=$2 AND r.subject_id=$3 AND r.relation_type='self'
        AND m.active AND m.ended_at IS NULL AND m.source_role='athlete' FOR SHARE OF r`,[identityId,organizationId,subjectId]);
      return rows.length===1&&rows[0]?.subject_id===subjectId;
    }},
    subjects:{
      async isActiveSubject({organizationId,subjectId}){
        const rows=await tx.unsafe("SELECT id FROM public.appbasis_athlete WHERE organization_id=$1 AND id=$2 AND is_active FOR SHARE",[organizationId,subjectId]);
        return rows.length===1&&rows[0]?.id===subjectId;
      },
      async isActiveGroup({organizationId,groupId}){
        const rows=await tx.unsafe("SELECT id FROM public.appbasis_training_group WHERE organization_id=$1 AND id=$2 AND is_active FOR SHARE",[organizationId,groupId]);
        return rows.length===1&&rows[0]?.id===groupId;
      },
      async isCurrentGroupMember({organizationId,groupId,subjectId}){
        const rows=await tx.unsafe(`SELECT ag.athlete_id FROM public.appbasis_athlete_group_membership ag
          JOIN public.appbasis_training_group g ON g.id=ag.group_id AND g.organization_id=ag.organization_id
          WHERE ag.organization_id=$1 AND ag.group_id=$2 AND ag.athlete_id=$3 AND g.is_active
          AND ag.started_on<=(now() AT TIME ZONE 'Europe/Vienna')::date
          AND (ag.ended_on IS NULL OR ag.ended_on>=(now() AT TIME ZONE 'Europe/Vienna')::date)
          FOR SHARE OF ag,g`,[organizationId,groupId,subjectId]);
        return rows.length>0&&rows.every(row=>row.athlete_id===subjectId);
      },
    },
  };
}

export async function assertBoundUnifiedTarget(tx:PermissionPostgresClient,assignment:AthleteScopeAssignment,target:AthleteDataTarget){
  return assertAthleteTargetWithinAssignment(assignment,lockedTargetRelations(tx),target);
}

/** Serialization conflicts must roll back authorization and data together.
 * Do not retry an already-started operation on a stale permission snapshot. */
async function delegatedTransaction<T>(sql:AthleteAccessSql,operation:(tx:PermissionPostgresClient)=>Promise<T>):Promise<T>{
  try{return await sql.begin(operation);}
  catch(error){
    if(error&&typeof error==="object"&&"code" in error&&error.code==="40001")return fail("STALE");
    throw error;
  }
}

/** One central target authorization + transaction for reads and mutations.
 * resolveTarget must derive the target from the stored resource (or checked new
 * resource subject/group), including any needed resource write lock. The
 * operation must be restricted to that exact target and use only tx, never a
 * pooled service that could perform the mutation after the locks are released.
 * Collection/aggregate operations instead use the central scoped SQL predicate.
 * No pending or missing assignment can reach the callbacks.
 */
export async function withDelegatedAthleteTarget<T>(
  sql:AthleteAccessSql,
  current:UlcLinzCurrentIdentity,
  input:Readonly<{organizationId:string;moduleKey:AthleteDelegationModule;action:"view"|"edit"}>,
  resolveTarget:(tx:PermissionPostgresClient)=>Promise<AthleteDataTarget>,
  operation:(tx:PermissionPostgresClient,target:AthleteDataTarget)=>Promise<T>,
):Promise<T>{
  return delegatedTransaction(sql,async tx=>{
    const context=await bindLockedDelegationContext(tx,current,input.organizationId,input.moduleKey);
    try{
      const assignment=await resolveAthleteDelegatedScope(current,context,input);
      const target=Object.freeze({...await resolveTarget(tx)});
      // A club-wide scope is not a blanket authorization for a whole-table operation.
      if(target.kind==="organization")return fail("DENIED");
      await assertAthleteTargetWithinAssignment(assignment,lockedTargetRelations(tx),target);
      return await operation(tx,target);
    }catch(error){if(error instanceof UlcLinzAuthorizationDeniedError)return fail("DENIED");throw error;}
  });
}

/** One transaction for a module collection and its concrete targets. The
 * callback must use this transaction only. Every target is checked against the
 * same locked persisted assignment (not a client-selected scope).
 */
export async function withDelegatedAthleteScope<T>(
  sql:AthleteAccessSql,current:UlcLinzCurrentIdentity,
  input:Readonly<{organizationId:string;moduleKey:AthleteDelegationModule;action:"view"|"edit"}>,
  operation:(tx:PermissionPostgresClient,assignment:AthleteScopeAssignment,assertTarget:(target:AthleteDataTarget)=>Promise<void>,canEdit:boolean)=>Promise<T>,
):Promise<T>{
  return delegatedTransaction(sql,async tx=>{
    await tx.unsafe("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ");
    const context=await bindLockedDelegationContext(tx,current,input.organizationId,input.moduleKey);
    try{
      const assignment=await resolveAthleteDelegatedScope(current,context,input);
      let canEdit=input.action==="edit";
      if(!canEdit){
        try{await resolveAthleteDelegatedScope(current,context,{...input,action:"edit"});canEdit=true;}
        catch(error){if(!(error instanceof UlcLinzAuthorizationDeniedError))throw error;}
      }
      return await operation(tx,assignment,async target=>{
        if(target.kind==="organization")return fail("DENIED");
        await assertAthleteTargetWithinAssignment(assignment,lockedTargetRelations(tx),target);
      },canEdit);
    }catch(error){if(error instanceof UlcLinzAuthorizationDeniedError)return fail("DENIED");throw error;}
  });
}

/** Transaction-bound collection scope for subject modules. Locks the same
 * actor/role/principal as administration; the SQL predicate revalidates the
 * current subject and group relationships before returning IDs. This is not
 * permission to access unrelated fields, group aggregate data or a write.
 * Module-specific queries must apply the predicate directly to every data
 * query in this transaction (not use a previously returned ID list as authority);
 * keep their original field minimization and write-side locks.
 */
export async function prepareDelegatedAthleteSubjectFilter(
  tx: PermissionPostgresClient,
  current: UlcLinzCurrentIdentity,
  organizationId: string,
  moduleKey: AthleteDelegationModule,
  firstParameter: number,
): Promise<Readonly<{predicate:string;parameters:string[]}>> {
  if(!ATHLETE_DELEGATION_MODULES.includes(moduleKey)||ATHLETE_SCOPED_MODULES[moduleKey]!=="subject")return fail("DENIED");
  const context=await bindLockedDelegationContext(tx,current,organizationId,moduleKey);
  let assignment;
  try{
    assignment=await resolveAthleteDelegatedScope(current,context,{organizationId,moduleKey,action:"view"});
  }catch(error){if(error instanceof UlcLinzAuthorizationDeniedError)return fail("DENIED");throw error;}
  return athleteSubjectScopeSql(assignment,moduleKey,organizationId,firstParameter);
}

/** A minimal actual scoped read. The result is not authority for any later
 * request or data query: group and subject relations can change concurrently. */
export async function readDelegatedAthleteSubjectIds(
  tx: PermissionPostgresClient,
  current: UlcLinzCurrentIdentity,
  organizationId: string,
  moduleKey: AthleteDelegationModule,
): Promise<readonly string[]> {
  const filter=await prepareDelegatedAthleteSubjectFilter(tx,current,organizationId,moduleKey,2);
  // No group or subject IDs from HTTP are interpolated into the SQL.
  const rows=await tx.unsafe(`SELECT a.id FROM public.appbasis_athlete a
    WHERE a.organization_id=$1 AND ${filter.predicate} ORDER BY a.id`,
    [organizationId,...filter.parameters]);
  const ids:string[]=[];
  for(const item of rows){if(typeof item.id!=="string"||!idOk(item.id))return fail("UNAVAILABLE");ids.push(item.id);}
  if(new Set(ids).size!==ids.length)return fail("UNAVAILABLE");
  return Object.freeze(ids);
}

async function fixedAttendanceGroup(tx:PermissionPostgresClient,org:string,key:AthleteDelegationModule,writeGroup=false):Promise<string|undefined>{
  if(!isAttendanceModule(key))return undefined;
  const rows=key==="irrgeher"
    ? await tx.unsafe(`SELECT id AS group_id FROM public.appbasis_training_group WHERE organization_id=$1 AND id=$2 AND is_active FOR ${writeGroup?"UPDATE":"SHARE"}`,[org,IRRGEHER_TRAINING_GROUP])
    : await tx.unsafe(`SELECT m.group_id FROM public.ulc_linz_training_module_group m JOIN public.appbasis_training_group g
        ON g.organization_id=m.organization_id AND g.id=m.group_id WHERE m.organization_id=$1 AND m.module_id=$2 AND g.is_active ${writeGroup?"FOR UPDATE OF g FOR SHARE OF m":"FOR SHARE OF m,g"}`,[org,key]);
  const id=rows[0]?.group_id;
  if(rows.length!==1||typeof id!=="string"||!idOk(id)||(key!=="irrgeher"&&id===IRRGEHER_TRAINING_GROUP))return undefined;
  return id;
}
async function assertActiveGroups(tx:PermissionPostgresClient,org:string,scope:import("./athlete-module-scope").AthleteDataScope|null){
  if(scope?.kind!=="groups")return;
  for(const group of scope.groupIds){
    const rows=await tx.unsafe("SELECT id FROM public.appbasis_training_group WHERE organization_id=$1 AND id=$2 AND is_active FOR SHARE",[org,group]);
    if(rows.length!==1||rows[0]?.id!==group)return fail("INVALID");
  }
}

/** Source-only candidate for the explicit administrator configuration store.
 * Admitted modules persist the canonical grant/revoke and the scope in one
 * transaction. Non-admitted modules remain pending; no implied activation. */
export class PostgresAthleteModuleDelegation {
  constructor(private readonly sql: AthleteAccessSql,private readonly admitted:readonly AthleteDelegationModule[]=[]) {}
  async unifiedSchemaPresent():Promise<boolean>{
    const rows=await this.sql.unsafe(V28_RELATION_PRESENT_SQL);
    if(rows.length!==1||typeof rows[0]?.present!=="boolean")return fail("UNAVAILABLE");
    return rows[0].present;
  }
  /** All twelve rights share the same membership/principal locks, revision
   * comparison, capability plan and commit. No nested independent writes. */
  async unifiedAdminConfiguration(org:string,actor:string,target:string,input?:unknown){
    if(![org,actor,target].every(idOk))return fail("DENIED");
    try{return await this.sql.begin(async tx=>{
      const schema=await tx.unsafe(V28_RELATION_PRESENT_SQL);
      if(schema.length!==1||typeof schema[0]?.present!=="boolean")return fail("UNAVAILABLE");
      if(!schema[0].present)return null; // Historical V27 route only.
      await lockVideoActor(tx,actor,"admin",org);
      const permissions=new PostgresPermissionStore(tx);
      if(!await can(permissions,{principalId:principalId(actor),capability:capabilityId("ulc-linz:module:athletes:edit")}))return fail("DENIED");
      const targets=await tx.unsafe(`SELECT m.source_role,u.username,u.role FROM public.ulc_linz_membership m
        JOIN public."user" u ON u.id=m.identity_id WHERE m.organization_id=$1 AND m.identity_id=$2 FOR UPDATE OF m,u`,[org,target]);
      const row=targets[0];
      if(targets.length!==1||!row)return fail("DENIED");
      if(!isUnifiedRole(row.source_role))return null; // other roles keep their protected editor
      if(actor===target)return fail("DENIED");
      const sourceRole:UnifiedRole=row.source_role;
      if(typeof row.username!=="string"||String(row.role||"").split(",").some(r=>["admin","superadmin"].includes(r.trim())))return fail("DENIED");
      await lockUnifiedModuleActor(tx,target,sourceRole,org,true);
      if(!await athleteDelegationSchemaReady(tx)||!await videoLabScopeReady(tx)||
        ATHLETE_DELEGATION_MODULES.some(key=>!this.admitted.includes(key)))return fail("UNAVAILABLE");
      const roleRevision=await currentRoleRevision(tx,org,target);
      let existing=await latestRows(tx,org,target);
      let video=await readVideoLabScope(tx,org,target);
      const role=await permissions.findRole(roleId("ulc-linz:"+sourceRole));
      let principal=await permissions.findPrincipal(principalId(target));
      if(!role||!principal||principal.roleIds.length!==1||principal.roleIds[0]!==role.roleId)return fail("DENIED");
      const fixedGroups=new Map<AthleteDelegationModule,string|undefined>();
      for(const key of ATHLETE_DELEGATION_MODULES)if(isAttendanceModule(key))fixedGroups.set(key,await fixedAttendanceGroup(tx,org,key));
      const groups=await tx.unsafe("SELECT id,name FROM public.appbasis_training_group WHERE organization_id=$1 AND is_active ORDER BY name,id",[org]);
      if(groups.some(g=>typeof g.id!=="string"||typeof g.name!=="string"))return fail("UNAVAILABLE");
      if(input!==undefined){
        const body=exactInput(input,["roleRevision","modules","videoLab"]);
        if(unifiedRevision(body.roleRevision)!==roleRevision)return fail("STALE");
        const entries=parseUnifiedModuleInputs(sourceRole,body.modules);
        const nextVideo=parseVideoLabAccessConfig(body.videoLab);
        if(nextVideo.revision!==video.revision||video.revision>=2147483647)return fail("STALE");
        for(const scope of [nextVideo.connection,nextVideo.statistics.scope]){
          if(sourceRole==="trainer"&&scope?.kind==="own")return fail("INVALID");
          await assertActiveGroups(tx,org,scope);
        }
        const changes=[];
        for(const entry of entries){
          const revision=existing.find(r=>r.moduleKey===entry.moduleKey)?.revision??0;
          if(entry.revision!==revision||revision>=2147483647)return fail("STALE");
          const scope=materializeUnifiedScope(entry,fixedGroups.get(entry.moduleKey));
          await assertActiveGroups(tx,org,scope);
          changes.push({...entry,scope});
        }
        const overrides=planUlcModulePermissionOverrides({grants:principal.grants,revokes:principal.revokes,defaults:role.capabilities},
          [...changes.map(x=>({key:x.moduleKey,level:x.level})),{key:"videolab_statistics",level:nextVideo.statistics.level}]);
        const connectionCapability=ulcModuleCapability("videolab","view");
        const grants=new Set(overrides.grants),revokes=new Set(overrides.revokes);
        grants.delete(connectionCapability);revokes.delete(connectionCapability);
        if(nextVideo.connection&&!role.capabilities.includes(connectionCapability))grants.add(connectionCapability);
        if(!nextVideo.connection&&role.capabilities.includes(connectionCapability))revokes.add(connectionCapability);
        const admin=new PostgresPrincipalPermissionAdministration({unsafe:(query,parameters)=>tx.unsafe(query,parameters),begin:run=>run(tx)});
        await admin.replacePrincipalPermissions(principalId(target),{grants:[...grants].map(capabilityId),revokes:[...revokes].map(capabilityId)},
          {actorPrincipalId:principalId(actor),reason:"ULC unified module rights and scopes"},
          {expectedGrants:principal.grants,expectedRevokes:principal.revokes});
        for(const next of changes){
          const rows=await tx.unsafe(`INSERT INTO ${TABLE}(identity_id,organization_id,module_key,revision,role_revision,level,scope,actor_principal_id,state)
            VALUES($1,$2,$3,$4,$5,$6,$7::jsonb,$8,'active') RETURNING revision`,
            [target,org,next.moduleKey,next.revision+1,roleRevision,next.level,next.scope===null?null:JSON.stringify(next.scope),actor]);
          if(rows.length!==1||rows[0]?.revision!==next.revision+1)return fail("UNAVAILABLE");
        }
        await tx.unsafe("INSERT INTO public.ulc_linz_athlete_module_scope(identity_id,organization_id,revision,connection_scope,statistics_scope,statistics_level,actor_principal_id) VALUES($1,$2,$3,$4::jsonb,$5::jsonb,$6,$7)",
          [target,org,video.revision+1,nextVideo.connection?JSON.stringify(nextVideo.connection):null,nextVideo.statistics.scope?JSON.stringify(nextVideo.statistics.scope):null,nextVideo.statistics.level,actor]);
        await tx.unsafe("DELETE FROM ulc_linz_video_sync_grant WHERE organization_id=$1 AND identity_id=$2",[org,target]);
        // Revocation also reaches accounts with an already active browser session.
        await tx.unsafe('DELETE FROM "session" WHERE user_id=$1',[target]);
        existing=await latestRows(tx,org,target);video=await readVideoLabScope(tx,org,target);
        principal=await permissions.findPrincipal(principalId(target));if(!principal)return fail("UNAVAILABLE");
      }
      const modules=await Promise.all(ATHLETE_DELEGATION_MODULES.map(async key=>{
        const row=existing.find(r=>r.moduleKey===key);
        let level:"none"|"view"|"edit"="none";
        const fixedTrainer=sourceRole==="trainer"&&(key==="exercise_catalog"||key==="training_blocks"||key==="countdown");
        if(fixedTrainer||(row?.state==="active"&&row.roleRevision===roleRevision&&row.level!=="none"&&
          validUnifiedStoredScope(sourceRole,key,row.scope,fixedGroups.get(key)))){
          if(await can(permissions,{principalId:principalId(target),capability:ulcModuleCapability(key,"view")}))
            level=(fixedTrainer||row?.level==="edit")&&await can(permissions,{principalId:principalId(target),capability:ulcModuleCapability(key,"edit")})?"edit":"view";
        }
        const scopeOptions=unifiedScopeOptions(sourceRole,key);
        return {key,label:ULC_MODULE_ACCESS_POLICY[key].label,level,scope:level!=="none"&&scopeOptions.length?row?.scope??null:null,
          revision:row?.revision??0,scopeOptions,editable:true};
      }));
      const effective=await effectiveVideoAccess(tx,target,video);
      const connection=sourceRole==="trainer"&&effective.connection?.kind==="own"?null:effective.connection;
      const statistics=sourceRole==="trainer"&&effective.statistics.scope?.kind==="own"?{level:"none" as const,scope:null}:effective.statistics;
      return {unified:true as const,userId:target,username:row.username,sourceRole,roleRevision,editable:true,
        profiles:permissionPresetsForRole(sourceRole),groups,modules,
        videoLab:{revision:video.revision,connection,statistics}};
    });}catch(error){
      if(error instanceof UlcLinzAuthorizationDeniedError)return fail("INVALID");
      if(error&&typeof error==="object"&&"code" in error&&["23505","40001","STALE_PRINCIPAL_PERMISSIONS"].includes(String(error.code)))return fail("STALE");
      throw error;
    }
  }

  /** V28 athlete countdown requires an explicit active revision; trainer
   * countdown remains personal and uses its canonical capability. */
  async authorizePersonalCountdown(current:UlcLinzCurrentIdentity):Promise<boolean|null>{
    try{return await this.sql.begin(async tx=>{
      const identityId=current.identity.identityId;
      const rows=await tx.unsafe("SELECT source_role,organization_id FROM ulc_linz_membership WHERE identity_id=$1",[identityId]);
      if(rows.length!==1||rows[0]?.source_role!=="athlete")return null;
      const org=rows[0]?.organization_id;if(typeof org!=="string")return false;
      const schema=await tx.unsafe(V28_RELATION_PRESENT_SQL);
      if(schema.length!==1||typeof schema[0]?.present!=="boolean")return false;
      if(schema[0].present===false)return null; // actual V27 predecessor
      const context=await bindLockedDelegationContext(tx,current,org,"countdown");
      if(!await athleteDelegationSchemaReady(tx))return false;
      const row=(await latestRows(tx,org,identityId)).find(item=>item.moduleKey==="countdown");
      const input={organizationId:org,moduleKey:"countdown" as const,action:"view" as const};
      if(!row)return false;
      if(row.state!=="active")return false;
      const assignment=await resolveAthleteDelegatedScope(current,context,input);
      await assertAthleteTargetWithinAssignment(assignment,lockedTargetRelations(tx),{kind:"personal",identityId});
      return true;
    });}catch(error){
      if(error instanceof AthleteVideoAccessError||error instanceof UlcLinzAuthorizationDeniedError)return false;
      throw error;
    }
  }
  async adminConfiguration(org: string, actor: string, target: string, input?: unknown) {
    if (![org,actor,target].every(idOk)||actor===target)return fail("DENIED");
    let next: ReturnType<typeof parseAthleteDelegationChange>|undefined;
    if(input!==undefined){
      try{next=parseAthleteDelegationChange(input);}catch(e){if(e instanceof UlcLinzAuthorizationDeniedError)return fail("INVALID");throw e;}
    }
    try{return await this.sql.begin(async tx=>{
      await lockVideoActor(tx,actor,"admin",org);
      if(!await can(new PostgresPermissionStore(tx),{principalId:principalId(actor),capability:capabilityId("ulc-linz:module:athletes:edit")}))return fail("DENIED");
      await lockVideoActor(tx,target,"athlete",org,true);
      if(!await athleteDelegationSchemaReady(tx))return fail("UNAVAILABLE");
      const roleRevision=await currentRoleRevision(tx,org,target);
      const existing=await latestRows(tx,org,target);
      if(next){
        const rev=existing.find(row=>row.moduleKey===next!.moduleKey)?.revision??0;
        if(next.revision!==rev||next.roleRevision!==roleRevision||rev>=2147483647)return fail("STALE");
        if(next.scope?.kind==="groups")for(const group of next.scope.groupIds){
          const rows=await tx.unsafe("SELECT id FROM public.appbasis_training_group WHERE organization_id=$1 AND id=$2 AND is_active FOR SHARE",[org,group]);
          if(rows.length!==1||rows[0]?.id!==group)return fail("INVALID");
        }
        const admitted=this.admitted.includes(next.moduleKey);
        // Individual attendance edit is not equivalent to replacing a group roster.
        if(admitted&&next.level==="edit"&&next.scope?.kind==="own"&&["u12","u14","kindertraining","irrgeher"].includes(next.moduleKey))return fail("INVALID");
        if(admitted){
          const permissions=new PostgresPermissionStore(tx);
          const principal=await permissions.findPrincipal(principalId(target));
          const role=await permissions.findRole(roleId("ulc-linz:athlete"));
          if(!principal||!role||principal.roleIds.length!==1||principal.roleIds[0]!==role.roleId)return fail("DENIED");
          const overrides=planUlcModulePermissionOverrides({grants:principal.grants,revokes:principal.revokes,defaults:role.capabilities},[{key:next.moduleKey,level:next.level}]);
          const admin=new PostgresPrincipalPermissionAdministration({unsafe:(query,parameters)=>tx.unsafe(query,parameters),begin:callback=>callback(tx)});
          await admin.replacePrincipalPermissions(principalId(target),
            {grants:overrides.grants.map(capabilityId),revokes:overrides.revokes.map(capabilityId)},
            {actorPrincipalId:principalId(actor),reason:"ULC athlete module permission and scope changed"},
            {expectedGrants:principal.grants,expectedRevokes:principal.revokes});
        }else if(!await advancePermissionPrincipalVersion(tx,principalId(target))){
          // Even a pending scope revision can supersede an earlier active
          // assignment. Invalidate pre-existing snapshots, without granting
          // or revoking any capability.
          return fail("DENIED");
        }
        const state=admitted?"active":"pending";
        const rows=await tx.unsafe(`INSERT INTO ${TABLE}(identity_id,organization_id,module_key,revision,role_revision,level,scope,actor_principal_id,state)
          VALUES($1,$2,$3,$4,$5,$6,$7::jsonb,$8,'${state}') RETURNING revision`,
          [target,org,next.moduleKey,rev+1,roleRevision,next.level,next.scope===null?null:JSON.stringify(next.scope),actor]);
        if(rows.length!==1||rows[0]?.revision!==rev+1)return fail("UNAVAILABLE");
      }
      const latest=next?await latestRows(tx,org,target):existing;
      const groups=await tx.unsafe("SELECT id,name FROM public.appbasis_training_group WHERE organization_id=$1 AND is_active ORDER BY name,id",[org]);
      if(groups.some(g=>typeof g.id!=="string"||typeof g.name!=="string"))return fail("UNAVAILABLE");
      const permissions=new PostgresPermissionStore(tx);
      const modules=await Promise.all(ATHLETE_DELEGATION_MODULES.map(async(moduleKey:AthleteDelegationModule)=>{
        const row=latest.find(item=>item.moduleKey===moduleKey);
        const current=row?.roleRevision===roleRevision?row:null;
        const activationAvailable=this.admitted.includes(moduleKey);
        const active=activationAvailable&&current?.state==="active";
        let effectiveLevel:"none"|"view"|"edit"="none";
        if(active&&current&&current.level!=="none"&&await can(permissions,{principalId:principalId(target),capability:ulcModuleCapability(moduleKey,"view")})){
          effectiveLevel=current.level==="edit"&&await can(permissions,{principalId:principalId(target),capability:ulcModuleCapability(moduleKey,"edit")})?"edit":"view";
        }
        return {moduleKey,label:ULC_MODULE_ACCESS_POLICY[moduleKey].label,scopeOptions:ulcModuleScopeOptions(moduleKey),revision:row?.revision??0,roleRevision,level:current?.level??"none",scope:current?.scope??null,active,
          ...(this.admitted.length?{activationAvailable,effectiveLevel}:{}),
        };
      }));
      return {status:this.admitted.length?"module-configuration" as const:"configuration-only" as const,roleRevision,groups,modules};
    });}catch(e){if(e&&typeof e==="object"&&"code" in e&&e.code==="23505")return fail("STALE");throw e;}
  }
}
