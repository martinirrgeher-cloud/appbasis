/** AP15 first-party routes. Caller must resolve and check identity from the
 * authenticated application session before handing it to this module.
 */
import { Ap15MasterdataService } from "./ap15-masterdata-service";
import { ap15Actor, assertAp15Access, Ap15AccessDenied, type Ap15ProposalSurface } from "./ap15-access";
import { PostgresAp15Review, Ap15ReviewConflict, type Ap15Sql, type Ap15Transaction } from "./ap15-review-postgres";
import { PostgresUlcVideoLabRepository, VideoLabValidationError } from "./videolab-postgres";
import { PostgresUlcExerciseOptionRepository, UlcExerciseOptionConflictError, type UlcExerciseOptionKind } from "./exercise-catalog-options";
import { UlcExerciseCatalogValidationError } from "./exercise-catalog-domain";
import type { Ap15VideoKind } from "./ap15-videolab-catalog";

export const AP15_PATHS = new Set([
  "/api/modules/athletes/ap15/access",
  "/api/modules/athletes/ap15/options",
  "/api/modules/athletes/ap15/video",
  "/api/modules/exercise-catalog/ap15/access",
  "/api/modules/exercise-catalog/ap15/options",
  "/api/admin/ap15",
  "/api/admin/ap15/review",
]);
const optionKinds=new Set<string>(["category","subcategory","material","parameter"]);
const videoKinds=new Set<string>(["discipline","interval","distance"]);
const headers={"cache-control":"private, no-store","x-content-type-options":"nosniff"};
const response=(body:unknown,status=200)=>Response.json(body,{status,headers});
const error=(code:string,status:number)=>response({error:{code}},status);
function invalid():never{throw new Ap15ReviewConflict("AP15_INVALID_REQUEST");}
function record(raw:unknown):Record<string,unknown>{
  if(!raw||typeof raw!=="object"||Array.isArray(raw))return invalid();
  return raw as Record<string,unknown>;
}
function exact(x:Record<string,unknown>,required:string[],optional:string[]=[]){
  if(required.some(key=>!Object.hasOwn(x,key))||Object.keys(x).some(key=>!required.includes(key)&&!optional.includes(key)))invalid();
}
function text(x:unknown):string{
  if(typeof x!=="string"||x.length<1||x.length>200||x.trim()!==x||/[\u0000-\u001f\u007f]/.test(x))return invalid();
  return x;
}
function rev(x:unknown,zero=false):number{
  if(typeof x!=="number"||!Number.isSafeInteger(x)||x<(zero?0:1)||x>=2147483647)return invalid();
  return x;
}
async function body(request:Request):Promise<Record<string,unknown>>{
  if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")||
    Number(request.headers.get("content-length")||"0")>32768)return invalid();
  // Stream bound avoids allocating a caller-supplied arbitrarily large body.
  const reader=request.body?.getReader();
  if(!reader)return invalid();
  let length=0,raw="";
  const decoder=new TextDecoder("utf-8",{fatal:true});
  try {
    for(;;){
      const next=await reader.read();if(next.done)break;
      length+=next.value.byteLength;if(length>32768){await reader.cancel();return invalid();}
      raw+=decoder.decode(next.value,{stream:true});
    }
    raw+=decoder.decode();
    return record(JSON.parse(raw));
  }catch{return invalid();}finally{reader.releaseLock();}
}
export async function ap15Ready(sql:Ap15Sql):Promise<boolean>{
  const rows=await sql.unsafe("SELECT to_regclass('public.ulc_linz_masterdata_review') IS NOT NULL AS review,to_regclass('public.ulc_linz_person_created_event') IS NOT NULL AS person");
  if(rows.length!==1||typeof rows[0]?.review!=="boolean"||typeof rows[0]?.person!=="boolean"||rows[0]?.review!==rows[0]?.person)throw new Ap15ReviewConflict("AP15_SCHEMA_INCOMPLETE");
  return rows[0]?.review===true&&rows[0]?.person===true;
}
function scopedSql(tx:Ap15Transaction):Ap15Sql{return {unsafe:(q,p)=>tx.unsafe(q,p),begin:fn=>fn(tx)};}
async function adminOverview(sql:Ap15Sql,identityId:string,optionsEnabled:boolean){
  return sql.begin(async tx=>{
    const actor=await assertAp15Access(tx,identityId,"review","masterdata");
    const scoped=scopedSql(tx),org=actor.organizationId;
    // Keep the canonical option snapshot consistent with its normal writes.
    const optionsRepo=optionsEnabled?new PostgresUlcExerciseOptionRepository(scoped):undefined;
    const run=async()=>{
      const pending=await new PostgresAp15Review(scoped).listPending(org);
      const options=optionsRepo?await optionsRepo.list(org,tx):[];
      const videoCatalog=await new PostgresUlcVideoLabRepository(tx).listCatalog(org);
      const names=await tx.unsafe(
        `SELECT DISTINCT e.created_by,u.username FROM public.ulc_linz_masterdata_review e LEFT JOIN public."user" u ON u.id=e.created_by WHERE e.organization_id=$1 AND e.status='pending'`,[org]);
      const usernames=new Map(names.map(row=>[row.created_by,typeof row.username==="string"?row.username:null]));
      const recentPeople=await tx.unsafe(
        `SELECT e.person_kind AS kind,e.person_id AS id,p.first_name AS "firstName",p.last_name AS "lastName",e.created_at AS "createdAt",u.username AS "createdBy",p.groups
         FROM public.ulc_linz_person_created_event e
         JOIN LATERAL (
           SELECT a.first_name,a.last_name,ARRAY(SELECT g.name FROM public.appbasis_athlete_group_membership m JOIN public.appbasis_training_group g ON g.organization_id=m.organization_id AND g.id=m.group_id AND g.is_active=true WHERE m.organization_id=e.organization_id AND m.athlete_id=a.id AND m.started_on<=CURRENT_DATE AND (m.ended_on IS NULL OR m.ended_on>=CURRENT_DATE) ORDER BY g.name) AS groups
           FROM public.appbasis_athlete a WHERE e.person_kind='athlete' AND a.organization_id=e.organization_id AND a.id=e.person_id AND a.is_active=true
           UNION ALL
           SELECT t.first_name,t.last_name,ARRAY(SELECT g.name FROM public.appbasis_trainer_group_membership m JOIN public.appbasis_training_group g ON g.organization_id=m.organization_id AND g.id=m.group_id AND g.is_active=true WHERE m.organization_id=e.organization_id AND m.trainer_id=t.id ORDER BY g.name) AS groups
           FROM public.appbasis_trainer t WHERE e.person_kind='trainer' AND t.organization_id=e.organization_id AND t.id=e.person_id AND t.is_active=true
         ) p ON true LEFT JOIN public."user" u ON u.id=e.created_by WHERE e.organization_id=$1 ORDER BY e.created_at DESC,e.person_kind,e.person_id LIMIT 20`,[org]);
      return {pending:pending.map(p=>({kind:p.kind,id:p.id,createdRevision:p.createdRevision,createdAt:p.createdAt,createdBy:usernames.get(p.createdBy)??null})),options,videoCatalog,recentPeople};
    };
    return optionsRepo?optionsRepo.withReadLock(org,run):run();
  });
}

export async function ap15HttpResponse(request:Request,url:URL,sql:Ap15Sql,identityId:string,optionsEnabled:boolean):Promise<Response>{
  const path=url.pathname;
  if(!AP15_PATHS.has(path))return error("NOT_FOUND",404);
  const admin=path.startsWith("/api/admin/");
  const overview=path==="/api/admin/ap15";
  const access=path.endsWith("/access");
  const surface:Ap15ProposalSurface=path.startsWith("/api/modules/exercise-catalog/")?"exercise-catalog":"masterdata";
  if([...url.searchParams.keys()].length!==0)return error("AP15_INVALID_REQUEST",400);
  if(request.method!==(overview||access?"GET":"POST"))return error("METHOD_NOT_ALLOWED",405);
  const origin=request.headers.get("origin");
  if((origin!==null&&origin!==url.origin)||(request.method==="POST"&&origin!==url.origin)||request.headers.get("sec-fetch-site")==="cross-site")
    return error("AP15_ACCESS_DENIED",403);
  try{
    if(!(await ap15Ready(sql)))return error("AP15_NOT_AVAILABLE",503);
    if(overview)return response(await adminOverview(sql,identityId,optionsEnabled));
    const actor=await ap15Actor(sql,identityId,admin?"review":"propose",surface);
    if(access)return response({canPropose:true,optionsEnabled});
    const service=new Ap15MasterdataService(sql,{
      propose:async(tx,a)=>{await assertAp15Access(tx,a.identityId,"propose",surface,a.organizationId);},
      review:async(tx,a)=>{await assertAp15Access(tx,a.identityId,"review","masterdata",a.organizationId);},
    });
    const data=await body(request);
    if(path.endsWith("/options")){
      if(!optionsEnabled)return error("AP15_NOT_AVAILABLE",503);
      exact(data,["payload"]);
      return response({option:await service.proposeOption(actor,data.payload)},201);
    }
    if(path.endsWith("/video")){
      exact(data,["payload","expectedRevision"]);
      return response({catalog:await service.proposeVideo(actor,data.payload,rev(data.expectedRevision,true))},201);
    }
    exact(data,["kind","id","createdRevision","expectedRevision","action"],["name","target"]);
    const kind=text(data.kind),id=text(data.id),createdRevision=rev(data.createdRevision),expectedRevision=rev(data.expectedRevision);
    const action=data.action;
    if(action!=="confirm"&&action!=="rename"&&action!=="merge"&&action!=="reject")return invalid();
    const name=action==="rename"?text(data.name):undefined;
    if(action!=="rename"&&data.name!==undefined)return invalid();
    let target: {id:string;revision:number}|undefined;
    if(action==="merge"){const t=record(data.target);exact(t,["id","revision"]);target={id:text(t.id),revision:rev(t.revision)};}
    else if(data.target!==undefined)return invalid();
    if(optionKinds.has(kind)){
      if(!optionsEnabled)return error("AP15_NOT_AVAILABLE",503);
      return response({option:await service.decideOption(actor,{kind:kind as UlcExerciseOptionKind,id,createdRevision},action,expectedRevision,name,target)});
    }
    if(!videoKinds.has(kind)||(target&&target.revision!==expectedRevision))return invalid();
    return response({catalog:await service.decideVideo(actor,{kind:kind as Ap15VideoKind,id,createdRevision},
      {kind,id,action,...(name!==undefined?{name}:{}),...(target?{targetId:target.id}:{})},expectedRevision)});
  }catch(e){
    if(e instanceof Ap15AccessDenied)return error(e.code,403);
    if(e instanceof Ap15ReviewConflict)return error(e.code,e.code.startsWith("AP15_INVALID")?400:409);
    if(e instanceof UlcExerciseOptionConflictError)return error(e.code,409);
    if(e instanceof VideoLabValidationError||e instanceof UlcExerciseCatalogValidationError)return error("AP15_INVALID_VALUE",400);
    throw e;
  }
}
