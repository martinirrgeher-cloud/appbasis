import { AthleteVideoAccessError, type AthleteAccessSql } from "./athlete-videolab-access";
import type { UlcLinzCurrentIdentity } from "./authorization";
import { UlcLinzAuthorizationDeniedError } from "./authorization";
import { withDelegatedAthleteTarget, bindAthleteDelegationReader } from "./athlete-module-delegation-postgres";
import { resolveAthleteDelegatedScope } from "./athlete-module-delegation";
import { PostgresPermissionStore, type PermissionPostgresClient } from "@appbasis/permissions";


export type SharedDelegatedModule = "exercise_catalog"|"training_blocks";
export type SharedModuleRoute = Readonly<{moduleKey:SharedDelegatedModule;operation:"overview"|"item"|"duplicate-check"|"workbook";action:"view"|"edit"}>;
export type SharedModuleAccess = Readonly<{organizationId:string;actorPrincipalId:string;canEdit:boolean}>;

export function sharedModuleKey(path:string):SharedDelegatedModule|null {
  for(const [prefix,key] of [["/api/modules/exercise-catalog","exercise_catalog"],["/api/modules/training-blocks","training_blocks"]] as const){
    if(path===prefix||path.startsWith(prefix+"/"))return key;
  }
  return null;
}

/** Closed route admission. No athlete may fall through to an unscoped staff
 * path. Usage, private media, bulk import, option mutation and hard-delete
 * remain outside this shared-content scope. */
export function sharedModuleRoute(path:string,method:string):SharedModuleRoute|null {
  const moduleKey=sharedModuleKey(path);if(!moduleKey)return null;
  const prefix=moduleKey==="exercise_catalog"?"/api/modules/exercise-catalog":"/api/modules/training-blocks";
  const suffix=path.slice(prefix.length);
  if(suffix==="")return method==="GET"||method==="POST"?{moduleKey,operation:"overview",action:method==="GET"?"view":"edit"}:null;
  if(moduleKey==="exercise_catalog"){
    if(suffix==="/duplicates"&&method==="POST")return {moduleKey,operation:"duplicate-check",action:"view"};
    if(suffix==="/export.xlsx"||suffix==="/template.xlsx")return method==="GET"||(suffix==="/export.xlsx"&&method==="POST")?{moduleKey,operation:"workbook",action:"view"}:null;
    if(/^\/(?:options|import-preview|import-apply|duplicates)$/.test(suffix))return null;
  }
  if(/^\/[^/]+$/.test(suffix)&&method==="GET")return {moduleKey,operation:"item",action:"view"};
  if(/^\/[^/]+\/favorite$/.test(suffix)&&(method==="PUT"||method==="DELETE"))return {moduleKey,operation:"item",action:"view"};
  if(/^\/[^/]+\/(?:update|deactivate|reactivate)$/.test(suffix)&&method==="POST")return {moduleKey,operation:"item",action:"edit"};
  if(moduleKey==="training_blocks"){
    if(/^\/[^/]+\/duplicate$/.test(suffix)&&method==="POST")return {moduleKey,operation:"item",action:"edit"};
    if(/^\/[^/]+\/(?:revisions(?:\/[1-9][0-9]*)?|compare)$/.test(suffix)&&method==="GET")return {moduleKey,operation:"item",action:"view"};
  }
  return null;
}
class RollbackResponse extends Error{constructor(readonly response:Response){super("Delegated operation rejected");}}
const reply=(status:number,code:string)=>Response.json({error:{code}},{status,headers:{"cache-control":"private, no-store"}});

/** Source candidate: dispatch existing shared content handlers with the locked
 * central policy and transaction-bound services. Staff keep their old route.
 * Every rejected response exits the transaction by throwing, including
 * service-level failures after a partial mutation. */
export class PostgresAthleteSharedModuleHttp {
  constructor(private readonly sql:AthleteAccessSql,private readonly admitted:readonly SharedDelegatedModule[]){}
  async handle(request:Request,url:URL,current:UlcLinzCurrentIdentity,
    dispatch:(tx:PermissionPostgresClient,route:SharedModuleRoute,access:SharedModuleAccess)=>Promise<Response>,
  ):Promise<Response|null>{
    const moduleKey=sharedModuleKey(url.pathname);if(!moduleKey)return null;
    const membership=await this.sql.unsafe("SELECT source_role,organization_id FROM ulc_linz_membership WHERE identity_id=$1",[current.identity.identityId]);
    if(membership.length!==1||membership[0]?.source_role!=="athlete")return null;
    const organizationId=membership[0]?.organization_id;
    if(typeof organizationId!=="string")return reply(403,"ULC_LINZ_ACCESS_DENIED");
    const route=sharedModuleRoute(url.pathname,request.method);
    if(!route||!this.admitted.includes(moduleKey))return reply(403,"ULC_LINZ_ACCESS_DENIED");
    const origin=request.headers.get("Origin");
    if(origin!==null&&origin!==url.origin)return reply(403,"ULC_LINZ_ACCESS_DENIED");
    // All content snapshots and mutations share one transaction with the actor
    // and scope locks. Set isolation before the first query.
    const scopedSql:AthleteAccessSql={unsafe:(query,parameters)=>this.sql.unsafe(query,parameters),
      begin:callback=>this.sql.begin(async tx=>{
        await tx.unsafe("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ");
        return callback(tx);
      })};
    try{
      return await withDelegatedAthleteTarget(scopedSql,current,{organizationId,moduleKey,action:route.action},
        async()=>({kind:"shared"}),async tx=>{
          const actorPrincipalId=current.identity.identityId;
          let canEdit=route.action==="edit";
          if(!canEdit){
            try{
              await resolveAthleteDelegatedScope(current,{
                permissions:new PostgresPermissionStore(tx),
                memberships:{async resolveMembership(expected){
                  return expected.identityId===actorPrincipalId&&expected.organizationId===organizationId?{organizationId,sourceRole:"athlete",active:true}:null;
                }},
                ...bindAthleteDelegationReader(tx),
              },{organizationId,moduleKey,action:"edit"});
              canEdit=true;
            }catch(error){if(!(error instanceof UlcLinzAuthorizationDeniedError))throw error;}
          }
          const response=await dispatch(tx,route,{organizationId,actorPrincipalId,canEdit});
          if(!response.ok)throw new RollbackResponse(response);
          return response;
        });
    }catch(error){
      if(error instanceof RollbackResponse)return error.response;
      if(error instanceof AthleteVideoAccessError)return reply(error.code==="UNAVAILABLE"?503:error.code==="STALE"?409:403,error.code);
      if(error instanceof UlcLinzAuthorizationDeniedError)return reply(403,error.code);
      if(error instanceof Error && error.name==="IdentityError" && "code" in error && error.code==="PASSWORD_CHANGE_REQUIRED")return reply(403,"PASSWORD_CHANGE_REQUIRED");
      throw error;
    }
  }
}
