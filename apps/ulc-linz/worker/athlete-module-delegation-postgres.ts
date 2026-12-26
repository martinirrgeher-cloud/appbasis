import { can, capabilityId, PostgresPermissionStore, principalId, type PermissionPostgresClient } from "@appbasis/permissions";
import { AthleteVideoAccessError, lockVideoActor, type AthleteAccessSql } from "./athlete-videolab-access";
import { UlcLinzAuthorizationDeniedError } from "./authorization";
import {
  ATHLETE_DELEGATION_MODULES, parseAthleteDelegationChange, parseAthleteDelegationRevision,
  type AthleteDelegationModule, type AthleteDelegationRevision, type AthleteDelegationRead,
} from "./athlete-module-delegation";

const TABLE = "public.ulc_linz_athlete_module_delegation";
const idOk = (v: string) => typeof v === "string" && v.length > 0 && v.length <= 200 && v.trim() === v && !/[\x00-\x1f\x7f]/.test(v);
function fail(code: "INVALID" | "DENIED" | "STALE" | "UNAVAILABLE"): never { throw new AthleteVideoAccessError(code); }

/** Deliberately separate from V27 and its exact, immutable release probe.
 * This is a local service defense, NOT V28 release admission. Fail closed even
 * if someone creates a relation with the expected name but wrong shape/ACL. */
export async function athleteDelegationSchemaReady(tx: PermissionPostgresClient): Promise<boolean> {
  const rows = await tx.unsafe(`SELECT CASE WHEN to_regclass('${TABLE}') IS NULL THEN false ELSE
    has_table_privilege(current_user,to_regclass('${TABLE}'),'SELECT')
    AND has_table_privilege(current_user,to_regclass('${TABLE}'),'INSERT')
    AND NOT has_table_privilege(current_user,to_regclass('${TABLE}'),'UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
    AND NOT has_table_privilege('public',to_regclass('${TABLE}'),'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
    AND NOT pg_has_role(current_user,(SELECT relowner FROM pg_class WHERE oid=to_regclass('${TABLE}')),'MEMBER')
    AND EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid=to_regclass('${TABLE}') AND contype='p' AND convalidated
      AND pg_get_constraintdef(oid)='PRIMARY KEY (identity_id, module_key, revision)')
    AND EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid=to_regclass('${TABLE}') AND contype='f' AND convalidated
      AND confrelid=to_regclass('public.ulc_linz_membership') AND confdeltype='c')
    AND (SELECT jsonb_agg(jsonb_build_array(attname,format_type(atttypid,atttypmod),attnotnull) ORDER BY attname)
      FROM pg_attribute WHERE attrelid=to_regclass('${TABLE}') AND attnum>0 AND NOT attisdropped)
      = '[["actor_principal_id","text",false],["created_at","timestamp with time zone",true],["identity_id","text",true],["level","text",true],["module_key","text",true],["organization_id","text",true],["revision","integer",true],["role_revision","integer",true],["scope","jsonb",false],["state","text",true]]'::jsonb
    END AS ready`);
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
export function bindAthleteDelegationReader(tx: PermissionPostgresClient): AthleteDelegationRead {
  return { async readCurrentDelegation({organizationId,identityId,moduleKey}) {
    if(!await athleteDelegationSchemaReady(tx)) return null;
    const rows=await latestRows(tx,organizationId,identityId);
    const row=rows.find(item=>item.moduleKey===moduleKey);
    // Pending proposals cannot become operational because of an old capability grant.
    let latest:AthleteDelegationRevision|null=null;
    if(row?.state==="active"){
      const {state: _state,...revision}=row;
      latest=revision;
    }
    return { currentRoleRevision:await currentRoleRevision(tx,organizationId,identityId), latest };
  } };
}

/** Source-only candidate for the explicit administrator configuration store.
 * It stores intended scope and level, NOT effective module rights. The runtime
 * currently has no V28 activation or module-specific access wiring. The save
 * transaction must gain the canonical capability mutation when those paths are
 * ready; never make draft configuration appear to be a working grant. */
export class PostgresAthleteModuleDelegation {
  constructor(private readonly sql: AthleteAccessSql) {}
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
        const rows=await tx.unsafe(`INSERT INTO ${TABLE}(identity_id,organization_id,module_key,revision,role_revision,level,scope,actor_principal_id,state)
          VALUES($1,$2,$3,$4,$5,$6,$7::jsonb,$8,'pending') RETURNING revision`,
          [target,org,next.moduleKey,rev+1,roleRevision,next.level,next.scope===null?null:JSON.stringify(next.scope),actor]);
        if(rows.length!==1||rows[0]?.revision!==rev+1)return fail("UNAVAILABLE");
      }
      const latest=next?await latestRows(tx,org,target):existing;
      const groups=await tx.unsafe("SELECT id,name FROM public.appbasis_training_group WHERE organization_id=$1 AND is_active ORDER BY name,id",[org]);
      if(groups.some(g=>typeof g.id!=="string"||typeof g.name!=="string"))return fail("UNAVAILABLE");
      return { status:"configuration-only" as const, roleRevision, groups,
        modules:ATHLETE_DELEGATION_MODULES.map((moduleKey:AthleteDelegationModule)=>{
          const row=latest.find(item=>item.moduleKey===moduleKey);
          const current=row?.roleRevision===roleRevision?row:null;
          return {moduleKey,revision:row?.revision??0,roleRevision,level:current?.level??"none",scope:current?.scope??null,active:false as const};
        }) };
    });}catch(e){if(e&&typeof e==="object"&&"code" in e&&e.code==="23505")return fail("STALE");throw e;}
  }
}
