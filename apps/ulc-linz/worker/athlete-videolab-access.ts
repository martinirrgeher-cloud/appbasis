import { can, capabilityId, principalId, roleId, PostgresPermissionStore, PostgresPrincipalPermissionAdministration, type PermissionPostgresClient } from "@appbasis/permissions";
import { parseAthleteDataScope, type AthleteDataScope, type AthleteScopeAssignment } from "./athlete-module-scope";
import { UlcLinzAuthorizationDeniedError } from "./authorization";

export type AthleteAccessSql = PermissionPostgresClient & { begin<T>(run: (tx: PermissionPostgresClient) => Promise<T>): Promise<T> };
export type StatisticsLevel = "none" | "view" | "edit";
export type VideoScope = Extract<AthleteDataScope,{kind:"own"|"groups"|"organization"}>;
export interface VideoLabAccessConfig { revision:number; connection:VideoScope|null; statistics:{level:StatisticsLevel;scope:VideoScope|null} }
export class AthleteVideoAccessError extends Error { constructor(readonly code:"INVALID"|"DENIED"|"STALE"|"UNAVAILABLE") { super(code); } }
const caps = ["ulc-linz:module:videolab:view","ulc-linz:module:videolab_statistics:view","ulc-linz:module:videolab_statistics:edit"].map(capabilityId);
function deny():never {throw new AthleteVideoAccessError("DENIED");}
function invalid():never {throw new AthleteVideoAccessError("INVALID");}
function record(value:unknown,keys:string[]):Record<string,unknown> {
  if(!value||typeof value!=="object"||Array.isArray(value)||Object.keys(value).sort().join()!==keys.sort().join()) return invalid();
  return value as Record<string,unknown>;
}
function parseScope(value:unknown):VideoScope|null {
  if(value===null)return null;
  try {const scope=parseAthleteDataScope("videolab",value);if(scope.kind==="own"||scope.kind==="groups"||scope.kind==="organization")return scope;}catch(error){if(!(error instanceof UlcLinzAuthorizationDeniedError))throw error;}
  return invalid();
}
export function parseVideoLabAccessConfig(value:unknown):VideoLabAccessConfig {
  const r=record(value,["revision","connection","statistics"]);const s=record(r.statistics,["level","scope"]);
  if(typeof r.revision!=="number"||!Number.isSafeInteger(r.revision)||r.revision<0||r.revision>2147483647)return invalid();
  if(s.level!=="none"&&s.level!=="view"&&s.level!=="edit")return invalid();
  const scope=parseScope(s.scope);if((s.level==="none")!==(scope===null))return invalid();
  return {revision:r.revision,connection:parseScope(r.connection),statistics:{level:s.level,scope}};
}
export async function videoLabScopeReady(tx:PermissionPostgresClient):Promise<boolean>{
  const rows=await tx.unsafe("SELECT to_regclass('public.ulc_linz_athlete_module_scope') IS NOT NULL AND (has_table_privilege(to_regclass('public.ulc_linz_athlete_module_scope'),'SELECT') AND has_table_privilege(to_regclass('public.ulc_linz_athlete_module_scope'),'INSERT')) AND (SELECT count(*) FROM appbasis_permission_capability WHERE capability_id IN ($1,$2,$3))=3 AND EXISTS (SELECT 1 FROM pg_catalog.pg_constraint c WHERE c.conrelid=to_regclass('public.ulc_linz_athlete_module_scope') AND c.contype='p' AND pg_catalog.pg_get_constraintdef(c.oid)='PRIMARY KEY (identity_id, revision)') AS ready",caps);
  return rows[0]?.ready===true;
}
export async function readVideoLabScope(tx:PermissionPostgresClient,org:string,id:string):Promise<VideoLabAccessConfig>{
  const rows=await tx.unsafe("SELECT revision,connection_scope,statistics_scope,statistics_level FROM public.ulc_linz_athlete_module_scope WHERE identity_id=$1 AND organization_id=$2 ORDER BY revision DESC LIMIT 1",[id,org]);
  const r=rows[0];return r?parseVideoLabAccessConfig({revision:r.revision,connection:r.connection_scope,statistics:{level:r.statistics_level,scope:r.statistics_scope}}):{revision:0,connection:null,statistics:{level:"none",scope:null}};
}
/** Lock current membership, account, security state, principal & role before using grants.
 * All scoped reads/writes and configuration changes hold these locks through commit. */
export async function lockVideoActor(tx:PermissionPostgresClient,id:string,expectedRole:"admin"|"athlete"|"trainer",org?:string,allowPasswordChange=false):Promise<string>{
  const rows=await tx.unsafe(`SELECT m.organization_id FROM ulc_linz_membership m JOIN "user" u ON u.id=m.identity_id JOIN appbasis_identity_security_state s ON s.identity_id=m.identity_id WHERE m.identity_id=$1 AND m.source_role=$2 AND m.active AND m.ended_at IS NULL AND NOT coalesce(u.banned,false) AND s.disabled_at IS NULL AND ($3::boolean OR NOT s.must_change_password) FOR UPDATE OF m,u,s`,[id,expectedRole,allowPasswordChange]);
  const found=rows[0]?.organization_id;if(rows.length!==1||typeof found!=="string"||(org!==undefined&&found!==org))return deny();
  const locked=await tx.unsafe("SELECT principal_id FROM appbasis_permission_principal WHERE principal_id=$1 FOR UPDATE",[id]);if(locked.length!==1)return deny();
  const role=roleId("ulc-linz:"+expectedRole);const r=await tx.unsafe("SELECT role_id FROM appbasis_permission_role WHERE role_id=$1 AND state='active' FOR SHARE",[role]);
  const p=await new PostgresPermissionStore(tx).findPrincipal(principalId(id));if(r.length!==1||p?.roleIds.length!==1||p.roleIds[0]!==role)return deny();
  return found;
}
async function allowed(tx:PermissionPostgresClient,id:string,cap:string){return can(new PostgresPermissionStore(tx),{principalId:principalId(id),capability:capabilityId(cap)});}
export async function effectiveVideoAccess(tx:PermissionPostgresClient,id:string,config:VideoLabAccessConfig):Promise<VideoLabAccessConfig>{
  const connection=config.connection&&await allowed(tx,id,caps[0]!)?config.connection:null;
  const statsView=config.statistics.level!=="none"&&await allowed(tx,id,caps[1]!);
  const statistics:VideoLabAccessConfig["statistics"]=statsView?{level:config.statistics.level==="edit"&&await allowed(tx,id,caps[2]!)?"edit":"view",scope:config.statistics.scope}:{level:"none",scope:null};
  return {revision:config.revision,connection,statistics};
}
export function assignment(org:string,id:string,moduleKey:"videolab"|"videolab_statistics",scope:VideoScope|null):AthleteScopeAssignment {
  if(!scope)return deny();return {organizationId:org,identityId:id,moduleKey,scope};
}
export class PostgresAthleteVideoLabAccess {
  constructor(private readonly sql:AthleteAccessSql){}
  async admin(org:string,actor:string,target:string,input?:unknown){
    if(actor===target)return deny();
    return this.sql.begin(async tx=>{
      if(!await videoLabScopeReady(tx))throw new AthleteVideoAccessError("UNAVAILABLE");
      await lockVideoActor(tx,actor,"admin",org);if(!await allowed(tx,actor,"ulc-linz:module:athletes:edit"))return deny();
      await lockVideoActor(tx,target,"athlete",org,true);
      const current=await readVideoLabScope(tx,org,target);
      if(input!==undefined){
        const next=parseVideoLabAccessConfig(input);if(next.revision!==current.revision||current.revision===2147483647)throw new AthleteVideoAccessError("STALE");
        for(const scope of [next.connection,next.statistics.scope])if(scope?.kind==="groups")for(const group of scope.groupIds){
          if((await tx.unsafe("SELECT id FROM appbasis_training_group WHERE organization_id=$1 AND id=$2 AND is_active FOR SHARE",[org,group])).length!==1)return invalid();
        }
        const permissions=new PostgresPermissionStore(tx);const p=await permissions.findPrincipal(principalId(target));if(!p)return deny();
        const role=await permissions.findRole(roleId("ulc-linz:athlete"));if(!role)return deny();
        const grants=new Set(p.grants.filter(c=>!caps.includes(c)));const revokes=new Set(p.revokes.filter(c=>!caps.includes(c)));
        const wants=[next.connection!==null,next.statistics.level!=="none",next.statistics.level==="edit"];
        for(let i=0;i<caps.length;i++){const c=caps[i]!;if(wants[i]&&!role.capabilities.includes(c))grants.add(c);if(!wants[i]&&role.capabilities.includes(c))revokes.add(c);}
        const admin=new PostgresPrincipalPermissionAdministration({unsafe:(query,parameters)=>tx.unsafe(query,parameters),begin:callback=>callback(tx)});
        await admin.replacePrincipalPermissions(principalId(target),{grants:[...grants],revokes:[...revokes]},{actorPrincipalId:principalId(actor),reason:"ULC athlete VideoLab access and scope changed"},{expectedGrants:p.grants,expectedRevokes:p.revokes});
        await tx.unsafe("INSERT INTO public.ulc_linz_athlete_module_scope(identity_id,organization_id,revision,connection_scope,statistics_scope,statistics_level,actor_principal_id) VALUES($1,$2,$3,$4::jsonb,$5::jsonb,$6,$7)",[target,org,current.revision+1,next.connection?JSON.stringify(next.connection):null,next.statistics.scope?JSON.stringify(next.statistics.scope):null,next.statistics.level,actor]);
        // Existing connections are invalidated immediately, including re-grants.
        await tx.unsafe("DELETE FROM ulc_linz_video_sync_grant WHERE organization_id=$1 AND identity_id=$2",[org,target]);
      }
      const groups=await tx.unsafe("SELECT id,name FROM appbasis_training_group WHERE organization_id=$1 AND is_active ORDER BY name,id",[org]);
      return {config:await readVideoLabScope(tx,org,target),groups};
    });
  }
}
