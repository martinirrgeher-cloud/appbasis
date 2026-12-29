import type {PermissionPostgresClient} from "@appbasis/permissions";
import {AthleteVideoAccessError,type AthleteAccessSql} from "./athlete-videolab-access";
import type {UlcLinzCurrentIdentity} from "./authorization";
import {UlcLinzAuthorizationDeniedError} from "./authorization";
import type {AthleteScopeAssignment,AthleteDataTarget} from "./athlete-module-scope";
import {bindAthleteDelegationReader,withDelegatedAthleteScope} from "./athlete-module-delegation-postgres";
import type {AthleteDelegationModule} from "./athlete-module-delegation";

export type SubjectModule=Exclude<AthleteDelegationModule,"exercise_catalog"|"training_blocks"|"countdown">;
export function delegatedSubjectModule(path:string):SubjectModule|null{
  // Registration is an independently guarded existing self-service path.
  if(path==="/api/modules/kindertraining/registration"||path==="/api/modules/kindertraining/registration/proxy")return null;
  for(const [prefix,key] of [
    ["athletes","athletes"],["training-plans","training_planning"],["training-documentation","training_documentation"],
    ["u12","u12"],["u14","u14"],["kids","kindertraining"],["kindertraining","irrgeher"],
  ] as const){
    const base="/api/modules/"+prefix;
    if(path===base||path.startsWith(base+"/"))return key;
  }
  return null;
}
export function delegatedSubjectRoute(path:string,method:string):"view"|"edit"|null{
  const module=delegatedSubjectModule(path);if(!module)return null;
  const suffix=path.split("/").slice(4).join("/");
  if(module==="athletes"){
    if(method==="GET"&&["","masterdata"].includes(suffix))return "view";
    if(method==="POST"&&/^masterdata\/(?:athletes\/[^/]+\/update|athlete-contacts(?:\/[^/]+\/(?:update|delete))?)$/.test(suffix))return "edit";
    return null;
  }
  if(module==="training_planning"){
    if(method==="GET"&&(["","day","week","overview","transfer-options","exercise-options"].includes(suffix)||/^block-templates\/[^/]+(?:\/[^/]+)?$/.test(suffix)))return "view";
    if(method==="POST"&&(suffix===""||/^[^/]+\/(?:update|copy|finalize-usage)$/.test(suffix)))return "edit";
    return null; // cross-module template save-back is not an implicit right
  }
  if(module==="training_documentation"){
    if(method==="GET"&&["","day"].includes(suffix))return "view";
    if(method==="POST"&&(suffix==="start"||/^[^/]+\/(?:update|refresh-attendance|complete|reopen)$/.test(suffix)))return "edit";
    return null;
  }
  if(method==="GET"&&["","session","statistics",...(module==="irrgeher"?["calendar","sessions"]:[])].includes(suffix))return "view";
  if(method==="POST"&&suffix==="session")return "edit";
  return null;
}
class Rollback extends Error{constructor(readonly response:Response){super("Rejected scoped operation");}}
const reply=(status:number,code:string)=>Response.json({error:{code}},{status,headers:{"cache-control":"private, no-store"}});
export class PostgresAthleteSubjectModuleHttp{
  constructor(private readonly sql:AthleteAccessSql,private readonly admitted:readonly SubjectModule[]){}
  async handle(request:Request,url:URL,current:UlcLinzCurrentIdentity,
    dispatch:(tx:PermissionPostgresClient,assignment:AthleteScopeAssignment,assertTarget:(target:AthleteDataTarget)=>Promise<void>,canEdit:boolean)=>Promise<Response>
  ):Promise<Response|null>{
    const moduleKey=delegatedSubjectModule(url.pathname);if(!moduleKey)return null;
    const membership=await this.sql.unsafe("SELECT source_role,organization_id FROM ulc_linz_membership WHERE identity_id=$1",[current.identity.identityId]);
    if(membership.length!==1||membership[0]?.source_role!=="athlete")return null;
    const org=membership[0]?.organization_id;if(typeof org!=="string")return reply(403,"ULC_ACCESS_DENIED");
    // Legacy own documentation remains available until an explicit active
    // assignment exists. All newly scoped staff paths fail closed.
    if(moduleKey==="training_documentation"){
      const row=await bindAthleteDelegationReader(this.sql).readCurrentDelegation({organizationId:org,identityId:current.identity.identityId,moduleKey});
      if(!row?.latest)return null;
    }
    const action=delegatedSubjectRoute(url.pathname,request.method);
    if(!action||!this.admitted.includes(moduleKey))return reply(403,"ULC_ACCESS_DENIED");
    const origin=request.headers.get("Origin");if(origin!==null&&origin!==url.origin)return reply(403,"ULC_ACCESS_DENIED");
    try{return await withDelegatedAthleteScope(this.sql,current,{organizationId:org,moduleKey,action},async(tx,assignment,assertTarget,canEdit)=>{
      const response=await dispatch(tx,assignment,assertTarget,canEdit);
      if(!response.ok)throw new Rollback(response);
      return response;
    });}catch(error){
      if(error instanceof Rollback)return error.response;
      if(error instanceof AthleteVideoAccessError)return reply(error.code==="UNAVAILABLE"?503:error.code==="STALE"?409:403,error.code);
      if(error instanceof UlcLinzAuthorizationDeniedError)return reply(403,error.code);
      if(error instanceof Error&&error.name==="IdentityError"&&"code" in error&&error.code==="PASSWORD_CHANGE_REQUIRED")return reply(403,"PASSWORD_CHANGE_REQUIRED");
      throw error;
    }
  }
}
