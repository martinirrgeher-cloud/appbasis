import { assertIdentityActionAllowed } from "@appbasis/identity/access";
import { PostgresPermissionStore, principalId, roleId, type PermissionPostgresClient } from "@appbasis/permissions";
import {UlcLinzAuthorizationDeniedError,type UlcLinzCurrentIdentity} from "./authorization";
import type {AthleteScopeAssignment} from "./athlete-module-scope";
import {assertBoundUnifiedTarget,resolveBoundUnifiedModuleAccess,lockUnifiedModuleActor} from "./athlete-module-delegation-postgres";
import {ap15Ready} from "./ap15-http";
import {saveAp15GuardedExistingVideo} from "./ap15-legacy-guard";
import { assignment, AthleteVideoAccessError, effectiveVideoAccess, readVideoLabScope, videoLabScopeReady, type AthleteAccessSql, type VideoLabAccessConfig, type VideoScope } from "./athlete-videolab-access";
import { PostgresUlcVideoLabRepository, type VideoLabMeasurement } from "./videolab-postgres";
import { V28_RELATION_PRESENT_SQL } from "./v28-schema-contract";
import { videoLabHttpResponse, VIDEO_LAB_API_PREFIX, videoLabReply } from "./videolab-http";

/** Only canonical stored target data is accepted. Locks remain held until the
 * repository write completes. The VideoLab DB trigger independently rejects
 * subject reassignment and handles deletion/opt-in/catalog/revision fences. */
async function lockTarget(tx:PermissionPostgresClient,org:string,actor:string,id:string,scope:VideoScope|null):Promise<void>{
  if(!scope)throw new AthleteVideoAccessError("DENIED");
  const active=await tx.unsafe(`SELECT a.id FROM appbasis_athlete a JOIN ulc_linz_video_athlete_selection v ON v.organization_id=a.organization_id AND v.athlete_id=a.id AND v.enabled WHERE a.organization_id=$1 AND a.id=$2 AND a.is_active FOR SHARE OF a,v`,[org,id]);
  if(active.length!==1)throw new AthleteVideoAccessError("DENIED");
  if(scope.kind==="organization")return;
  if(scope.kind==="own"){
    const rows=await tx.unsafe(`SELECT r.subject_id FROM ulc_linz_subject_scope r JOIN ulc_linz_membership m ON m.identity_id=r.identity_id AND m.organization_id=r.organization_id AND m.subject_id=r.subject_id WHERE r.organization_id=$1 AND r.identity_id=$2 AND r.subject_id=$3 AND r.relation_type='self' FOR SHARE OF r`,[org,actor,id]);
    if(rows.length===1)return;
  }else{
    const rows=await tx.unsafe(`SELECT g.id FROM appbasis_athlete_group_membership ag JOIN appbasis_training_group g ON g.id=ag.group_id AND g.organization_id=ag.organization_id WHERE ag.organization_id=$1 AND ag.athlete_id=$2 AND g.is_active AND g.id IN (SELECT jsonb_array_elements_text($3::jsonb)) AND ag.started_on<=(now() AT TIME ZONE 'Europe/Vienna')::date AND (ag.ended_on IS NULL OR ag.ended_on>=(now() AT TIME ZONE 'Europe/Vienna')::date) FOR SHARE OF ag,g`,[org,id,JSON.stringify(scope.groupIds)]);
    if(rows.length>0)return;
  }
  throw new AthleteVideoAccessError("DENIED");
}
class ScopedRepository extends PostgresUlcVideoLabRepository {
  constructor(private readonly tx:PermissionPostgresClient,private readonly org:string,private readonly actor:string,private readonly config:VideoLabAccessConfig,
    private readonly masterdata?:AthleteScopeAssignment,private readonly masterdataEdit=false){super(tx);}
  private checkOrg(org:string){if(org!==this.org)throw new AthleteVideoAccessError("DENIED");}
  override async athleteSelection(org:string,id:string){
    this.checkOrg(org);if(!this.masterdata)throw new AthleteVideoAccessError("DENIED");
    await assertBoundUnifiedTarget(this.tx,this.masterdata,{kind:"subject",subjectId:id});
    return super.athleteSelection(org,id);
  }
  override async setAthleteSelection(org:string,id:string,enabled:boolean,expected:boolean){
    this.checkOrg(org);if(!this.masterdata||!this.masterdataEdit)throw new AthleteVideoAccessError("DENIED");
    await assertBoundUnifiedTarget(this.tx,this.masterdata,{kind:"subject",subjectId:id});
    return super.setAthleteSelection(org,id,enabled,expected);
  }
  override async listAthletes(org:string){this.checkOrg(org);return super.listAthletesScoped(org,assignment(org,this.actor,"videolab",this.config.connection));}
  override async list(org:string,from:string,to:string){this.checkOrg(org);return super.listStatisticsScoped(org,from,to,assignment(org,this.actor,"videolab_statistics",this.config.statistics.scope));}
  private async target(org:string,id:string,external:boolean){this.checkOrg(org);if(this.config.statistics.level!=="edit")throw new AthleteVideoAccessError("DENIED");await lockTarget(this.tx,org,this.actor,id,this.config.statistics.scope);if(external)await lockTarget(this.tx,org,this.actor,id,this.config.connection);}
  override async save(org:string,input:VideoLabMeasurement){
    await this.target(org,input.athleteId,true);
    const existing=await this.tx.unsafe("SELECT organization_id,athlete_id FROM ulc_linz_video_measurement WHERE id=$1 FOR UPDATE",[input.id]);
    if(existing.length>0&&(existing.length!==1||existing[0]?.organization_id!==org||existing[0]?.athlete_id!==input.athleteId))throw new AthleteVideoAccessError("DENIED");
    try{return await super.save(org,input);}catch(error){const e=error as {code?:string;message?:string};if(e.code==="23514"&&e.message==="VideoLab measurement subject ownership is immutable.")throw new AthleteVideoAccessError("DENIED");throw error;}
  }
  private async deleteTarget(org:string,id:string,external:boolean){this.checkOrg(org);const rows=await this.tx.unsafe("SELECT athlete_id FROM ulc_linz_video_measurement WHERE organization_id=$1 AND id=$2 FOR UPDATE",[org,id]);const subject=rows[0]?.athlete_id;if(rows.length!==1||typeof subject!=="string")throw new AthleteVideoAccessError("DENIED");await this.target(org,subject,external);}
  override async remove(org:string,id:string){await this.deleteTarget(org,id,true);return super.remove(org,id);}
  override async removePermanently(org:string,id:string){await this.deleteTarget(org,id,false);return super.removePermanently(org,id);}
}
class RejectedScopedVideoOperation extends Error{constructor(readonly response:Response){super("Rejected scoped VideoLab operation");}}
/** V28 trainers and athletes must never fall through to the legacy unscoped
 * repository. The V27 trainer path is only reached when V28 is absent. */
export class AthleteVideoLabHttp {
  constructor(private readonly sql:AthleteAccessSql){}
  async staffGrant(grant:{organizationId:string;identityId:string}):Promise<boolean>{
    const rows=await this.sql.unsafe("SELECT source_role FROM ulc_linz_membership WHERE organization_id=$1 AND identity_id=$2 AND active AND ended_at IS NULL",[grant.organizationId,grant.identityId]);
    const role=String(rows[0]?.source_role);if(rows.length!==1||!["trainer","admin","functionary"].includes(role))return false;
    if(role==="trainer"){
      const schema=await this.sql.unsafe(V28_RELATION_PRESENT_SQL);
      if(schema.length!==1||schema[0]?.present!==false)return false;
    }
    const permissions=new PostgresPermissionStore(this.sql),expected=roleId("ulc-linz:"+role);
    const principal=await permissions.findPrincipal(principalId(grant.identityId));
    return principal?.roleIds.length===1&&principal.roleIds[0]===expected&&await permissions.findRole(expected)!==null;
  }
  async handle(request:Request,url:URL,currentIdentity:()=>Promise<Response|UlcLinzCurrentIdentity>):Promise<Response|null>{
    const sub=url.pathname.slice(VIDEO_LAB_API_PREFIX.length);const origin=request.headers.get("Origin");
    const firstParty=sub==="/link"||sub==="/link/access"||sub==="/catalog"||sub==="/athlete-selection"||sub==="/statistics"||sub.startsWith("/statistics/");
    let current:UlcLinzCurrentIdentity|undefined;
    if(firstParty){const resolved=await currentIdentity();if(resolved instanceof Response)return null;current=resolved;}
    try{return await this.sql.begin(async tx=>{
      const repo=new PostgresUlcVideoLabRepository(tx);
      let id:string;let token:string|undefined;
      if(current){id=current.identity.identityId;}else{
        token=/^Bearer ([0-9a-f]{64})$/.exec(request.headers.get("Authorization")||"")?.[1];if(!token)return null;
        const grant=await repo.authorize(token);if(!grant)return null;id=grant.identityId;
      }
      const membership=await tx.unsafe("SELECT source_role FROM ulc_linz_membership WHERE identity_id=$1",[id]);
      const sourceRole=membership[0]?.source_role;
      if(membership.length!==1)throw new AthleteVideoAccessError("DENIED");
      if(sourceRole!=="athlete"&&sourceRole!=="trainer")return null;
      if(sourceRole==="trainer"){
        const schema=await tx.unsafe(V28_RELATION_PRESENT_SQL);
        if(schema.length!==1||typeof schema[0]?.present!=="boolean")throw new AthleteVideoAccessError("UNAVAILABLE");
        if(schema[0].present===false)return null;
      }
      if(current){if(current.access!=="full")throw new AthleteVideoAccessError("DENIED");assertIdentityActionAllowed(current,"application");}
      const org=await lockUnifiedModuleActor(tx,id,sourceRole);
      // A token or account may have changed while waiting for the lock.
      if(token){const grant=await repo.authorize(token);if(!grant||grant.organizationId!==org||grant.identityId!==id)throw new AthleteVideoAccessError("DENIED");}
      if(!await videoLabScopeReady(tx))throw new AthleteVideoAccessError("UNAVAILABLE");
      const stored=await effectiveVideoAccess(tx,id,await readVideoLabScope(tx,org,id));
      const config:VideoLabAccessConfig=sourceRole==="trainer"?{...stored,connection:stored.connection?.kind==="own"?null:stored.connection,
        statistics:stored.statistics.scope?.kind==="own"?{level:"none",scope:null}:stored.statistics}:stored;
      const denied=()=>videoLabReply({error:"ATHLETE_SCOPE_DENIED"},403,origin);
      let masterdata:AthleteScopeAssignment|undefined;
      let masterdataEdit=false;
      if(current&&(sub==="/catalog"||sub==="/athlete-selection")){
        masterdata=await resolveBoundUnifiedModuleAccess(tx,current,org,"athletes","view");
        if(sub==="/catalog"&&masterdata.scope.kind!=="organization")throw new AthleteVideoAccessError("DENIED");
        try{
          await resolveBoundUnifiedModuleAccess(tx,current,org,"athletes","edit");masterdataEdit=true;
        }catch(error){if(!(error instanceof UlcLinzAuthorizationDeniedError)&&!(error instanceof AthleteVideoAccessError&&error.code==="DENIED"))throw error;}
      }
      const scoped=new ScopedRepository(tx,org,id,config,masterdata,masterdataEdit);
      const bound={unsafe:tx.unsafe.bind(tx),begin:<T>(fn:(q:PermissionPostgresClient)=>Promise<T>)=>fn(tx)};
      const response=await videoLabHttpResponse(request,url,{
        repository:scoped,
        authorize:async mode=>{
          if((sub==="/link"||sub==="/link/access")&&mode==="view"&&config.connection)return {organizationId:org,canEdit:false};
          if(masterdata&&(mode==="view"||masterdataEdit))return {organizationId:org,canEdit:masterdataEdit};
          return denied();
        },
        saveCatalog:async(o,expected,draft)=>{
          if(o!==org||!masterdataEdit||masterdata?.scope.kind!=="organization")return denied();
          if(!await ap15Ready(bound))throw new AthleteVideoAccessError("UNAVAILABLE");
          return saveAp15GuardedExistingVideo(bound,id,org,expected,draft);
        },
        authorizeStatistics:async mode=>config.statistics.level!=="none"&&(mode==="view"||config.statistics.level==="edit")?{organizationId:org,canEdit:config.statistics.level==="edit"}:denied(),
        currentIdentity:async()=>current??denied(),
        grantCanReadMasterdata:async grant=>grant.organizationId===org&&grant.identityId===id&&config.connection!==null,
        grantCanEditStatistics:async grant=>grant.organizationId===org&&grant.identityId===id&&config.statistics.level==="edit",
      });
      if(!response.ok)throw new RejectedScopedVideoOperation(response);
      return response;
    });}catch(error){if(error instanceof RejectedScopedVideoOperation)return error.response;if(error instanceof UlcLinzAuthorizationDeniedError)return videoLabReply({error:error.code},403,origin);if(error instanceof AthleteVideoAccessError)return videoLabReply({error:error.code},error.code==="UNAVAILABLE"?503:error.code==="STALE"?409:403,origin);throw error;}
  }
}
