import type {PermissionPostgresClient} from "@appbasis/permissions";
import {AthleteVideoAccessError,type AthleteAccessSql} from "./athlete-videolab-access";
import type {UlcLinzCurrentIdentity} from "./authorization";
import {UlcLinzAuthorizationDeniedError} from "./authorization";
import type {AthleteScopeAssignment,AthleteDataTarget} from "./athlete-module-scope";
import {withDelegatedAthleteScope} from "./athlete-module-delegation-postgres";
import {V28_RELATION_PRESENT_SQL} from "./v28-schema-contract";
import type {AthleteDelegationModule} from "./athlete-module-delegation";

export type SubjectModule=Exclude<AthleteDelegationModule,"exercise_catalog"|"training_blocks"|"countdown">;
export function delegatedSubjectModule(path:string,area?:string|null):SubjectModule|null{
  // Registration itself remains an independently guarded self-service path.
  if(path==="/api/modules/youth-categories")return area==="kindertraining"||area==="u12"||area==="u14"?area:null;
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
export function delegatedSubjectRoute(path:string,method:string,area?:string|null):"view"|"edit"|null{
  const module=delegatedSubjectModule(path,area);if(!module)return null;
  if(path==="/api/modules/youth-categories")return method==="GET"?"view":null; // protected global catalog changes remain administrative
  const suffix=path.split("/").slice(4).join("/");
  if(module==="athletes"){
    if(method==="GET"&&["","masterdata","export.xlsx","template.xlsx","masterdata/exercise-options","registration-calendar","registration-calendar/exception","ap15/access"].includes(suffix))return "view";
    if(method==="POST"&&["ap15/options","ap15/video"].includes(suffix))return "view"; // existing independently reviewed proposal workflow
    if(method==="POST"&&(["import-preview","import-apply","registration-calendar","registration-calendar/exception"].includes(suffix)||
      /^masterdata\/(?:athletes(?:\/create-complete|\/[^/]+\/(?:update|deactivate|reactivate))?|trainers(?:\/[^/]+\/(?:update|deactivate|reactivate))?|training-groups(?:\/[^/]+\/update)?|athlete-contacts(?:\/[^/]+\/(?:update|delete))?|athlete-group-memberships(?:\/end)?|trainer-group-memberships|exercise-options)$/.test(suffix)))return "edit";
    return null;
  }
  if(module==="training_planning"){
    if(method==="GET"&&(["","day","week","overview","transfer-options","exercise-options"].includes(suffix)||/^block-templates\/[^/]+(?:\/[^/]+)?$/.test(suffix)))return "view";
    if((method==="GET"&&suffix==="block-template-save-options")||(method==="POST"&&(suffix===""||suffix==="block-templates"||/^[^/]+\/(?:update|copy|finalize-usage)$/.test(suffix))))return "edit";
    return null; // save-back is also checked against training_blocks in the same transaction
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
    const moduleKey=delegatedSubjectModule(url.pathname,url.searchParams.get("area"));if(!moduleKey)return null;
    const membership=await this.sql.unsafe("SELECT source_role,organization_id FROM ulc_linz_membership WHERE identity_id=$1",[current.identity.identityId]);
    if(membership.length!==1)return reply(403,"ULC_ACCESS_DENIED");
    const role=membership[0]?.source_role;
    if(role!=="athlete"&&role!=="trainer")return null;
    const org=membership[0]?.organization_id;if(typeof org!=="string")return reply(403,"ULC_ACCESS_DENIED");
    const schema=await this.sql.unsafe(V28_RELATION_PRESENT_SQL);
    if(schema.length!==1||typeof schema[0]?.present!=="boolean")return reply(503,"UNAVAILABLE");
    if(schema[0].present===false&&(role==="trainer"||moduleKey==="training_documentation"))return null; // V27 predecessor only
    const action=delegatedSubjectRoute(url.pathname,request.method,url.searchParams.get("area"));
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
