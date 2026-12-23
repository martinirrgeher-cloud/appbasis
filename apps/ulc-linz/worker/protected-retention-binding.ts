import type { UlcLinzSqlClient } from "./scope-persistence";
import { v27PrivacyPresent } from "./athlete-v27-privacy";

export const PROTECTED_RETENTION_ROLE="ulc_linz_protected_retention";
const roleId=(v:string)=>typeof v==="string"&&/^[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,62}$/.test(v);

export async function assertProtectedRetentionBinding(sql:UlcLinzSqlClient, runtimeRole:string):Promise<void>{
  if(!roleId(runtimeRole)||runtimeRole===PROTECTED_RETENTION_ROLE)throw new Error("ULC_RETENTION_ROLE_COLLISION");
  const rows=await sql.unsafe(`SELECT current_database() AS database_name,current_user AS effective_role,session_user AS login_role,
    NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname=current_user AND (rolsuper OR rolcreaterole OR rolcreatedb OR rolbypassrls OR rolreplication)) AS restricted,
    NOT EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind IN ('r','p','S') AND pg_has_role(current_user,c.relowner,'MEMBER')) AS non_owner,
    NOT pg_has_role(current_user,$1,'MEMBER') AND NOT pg_has_role($1,current_user,'MEMBER') AS separate`,[runtimeRole]);
  const r=rows[0];
  if(rows.length!==1||r?.database_name!=="neondb"||r.effective_role!==PROTECTED_RETENTION_ROLE||r.login_role!==PROTECTED_RETENTION_ROLE||r.restricted!==true||r.non_owner!==true||r.separate!==true)throw new Error("ULC_RETENTION_BINDING_DENIED");
  if(await v27PrivacyPresent(sql)){
    for(const table of ["ulc_linz_athlete_module_scope","ulc_linz_user_role_change","ulc_linz_athlete_identity_reservation"]){
      const acl=await sql.unsafe(`SELECT NOT has_table_privilege($1,to_regclass($2),'UPDATE')
         AND NOT has_table_privilege($1,to_regclass($2),'DELETE')
         AND NOT has_table_privilege($1,to_regclass($2),'TRUNCATE')
         AND NOT has_table_privilege(current_user,to_regclass($2),'INSERT')
         AND NOT has_table_privilege(current_user,to_regclass($2),'TRUNCATE') AS safe`,[runtimeRole,"public."+table]);
      if(acl.length!==1||acl[0]?.safe!==true)throw new Error("ULC_RETENTION_ACL_SEPARATION_DENIED");
    }
  }
}

export async function assertProtectedLoginBinding(sql:UlcLinzSqlClient,runtimeRole:string):Promise<void>{
  if(!roleId(runtimeRole)||runtimeRole===PROTECTED_RETENTION_ROLE)throw new Error("ULC_RETENTION_ROLE_COLLISION");
  const rows=await sql.unsafe("SELECT current_database() AS database_name,current_user AS effective_role,session_user AS login_role");
  if(rows.length!==1||rows[0]?.database_name!=="neondb"||rows[0]?.effective_role!==runtimeRole||rows[0]?.login_role!==runtimeRole)throw new Error("ULC_RETENTION_LOGIN_BINDING_DENIED");
}
