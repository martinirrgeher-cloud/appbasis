/** N4.3b read-only schema/role evidence; not release admission.
 * Requires a protected pg_dump/psql runner and independently reviewed ACL pin.
 * Never run a production query from fixture/CI or accept a caller PASS flag.
 */
import { createHash } from "node:crypto";
import { liveFailure, fixedLiveFailure, inLiveScope, cliFailure } from "./ulc-linz-release-live-diagnostics.mjs";
import { M5_SECURITY_GROUPS, M5_INGEST_COLUMNS, M5_LOG_TABLE, M5_LOG_SEQUENCE, M5_PURGE_ROUTINE, expectedM5ProtectedGrants } from "./ulc-linz-m5-protected-object-contract.mjs";
import { execFileSync } from "node:child_process";
import { buildSchemaDumpContract, compareSchemaDumpContracts } from "./ulc-linz-schema-dump-contract.mjs";
const hash=x=>createHash("sha256").update(JSON.stringify(x)).digest("hex");
const stop=(ok,why)=>{if(!ok)throw liveFailure("database",why);};
const hex=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const match=(re,v)=>typeof v==="string"&&re.test(v);
const object=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const freeze=x=>{if(x&&typeof x==="object"){Object.values(x).forEach(freeze);Object.freeze(x);}return x;};
// Fixed database roles come from the existing AP13/V27 and M5 security
// role-binding contracts. Security login names are credential-specific, not
// hard-coded: the catalog must prove their exact distinct group memberships.
const roles=["neondb_owner","ulc_linz_application","ulc_linz_backup","ulc_linz_protected_retention"];
const securityGroups=Object.values(M5_SECURITY_GROUPS);
const requiredRoles=[...roles,...securityGroups];
const ACL_FORMAT="ulc-release-effective-acl-v4";
const roleIdentity=name=>hash({format:"ulc-release-db-role-v1",name});
// The two non-Hyperdrive credentials are independently pinned in the protected
// operator policy, not inferred from the observed membership graph.
export function validN4SecurityRoleTrust(value){
  return object(value)&&Object.keys(value).sort().join(",")==="cleanupRoleSha256,readRoleSha256"&&
    hex(value.cleanupRoleSha256)&&hex(value.readRoleSha256)&&value.cleanupRoleSha256!==value.readRoleSha256;
}
const privilegeFields=(kind,version)=>{
  const byKind={database:["CONNECT","CREATE","TEMPORARY"],schema:["USAGE","CREATE"],relation:["SELECT","INSERT","UPDATE","DELETE","TRUNCATE","REFERENCES","TRIGGER",...(version>=170000?["MAINTAIN"]:[])],sequence:["USAGE","SELECT","UPDATE"],column:["SELECT","INSERT","UPDATE","REFERENCES"],routine:["EXECUTE"],type:["USAGE"]};
  const base=Object.hasOwn(byKind,kind)?byKind[kind]:null;
  return base?[...base,...base.map(v=>v+" WITH GRANT OPTION")].sort():null;
};
const roleFlags=["rolsuper","rolinherit","rolcreaterole","rolcreatedb","rolcanlogin","rolreplication","rolbypassrls"];
const parameterPrivileges=["SET","ALTER SYSTEM","SET WITH GRANT OPTION","ALTER SYSTEM WITH GRANT OPTION"];
const roleSql=requiredRoles.map(n=>"'"+n+"'").join(",");
// Metadata only, never application rows or password hashes. Includes effective
// privileges, grant options, global role graph and effective parameter ACLs. DDL
// (including policies, ownership and direct ACL) is separately dump-bound.
// This is an ACL fingerprint, not a proof of row-level authorization behavior.
const QUERY=`BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
WITH all_roles AS (SELECT oid,rolname,rolsuper,rolinherit,rolcreaterole,rolcreatedb,rolcanlogin,rolreplication,rolbypassrls,rolconnlimit,rolvaliduntil FROM pg_catalog.pg_roles),
selected AS (SELECT r.* FROM all_roles r WHERE r.rolname IN (${roleSql})
 OR (r.rolcanlogin AND r.oid IN (SELECT e.member FROM pg_catalog.pg_auth_members e JOIN all_roles g ON g.oid=e.roleid
 WHERE g.rolname IN (${securityGroups.map(n=>"'"+n+"'").join(",")})))),
parameters AS (SELECT name FROM pg_catalog.pg_settings UNION SELECT parname FROM pg_catalog.pg_parameter_acl),
parameter_rights AS (SELECT r.rolname,p.name,jsonb_object_agg(priv,pg_catalog.has_parameter_privilege(r.oid,p.name,priv) ORDER BY priv) AS privileges FROM all_roles r CROSS JOIN parameters p CROSS JOIN unnest(ARRAY['SET','ALTER SYSTEM','SET WITH GRANT OPTION','ALTER SYSTEM WITH GRANT OPTION']) priv GROUP BY r.rolname,p.name),
role_paths AS (SELECT a.rolname AS member,b.rolname AS target,pg_catalog.pg_has_role(a.oid,b.oid,'MEMBER') AS member_path,pg_catalog.pg_has_role(a.oid,b.oid,'USAGE') AS usage_path,pg_catalog.pg_has_role(a.oid,b.oid,'SET') AS set_path,pg_catalog.pg_has_role(a.oid,b.oid,'MEMBER WITH ADMIN OPTION') AS admin_path FROM all_roles a CROSS JOIN all_roles b WHERE a.oid<>b.oid),
ns AS (SELECT oid,nspname FROM pg_catalog.pg_namespace WHERE nspname NOT IN ('pg_catalog','information_schema') AND left(nspname,3)<>'pg_'),
rels AS (SELECT c.oid,n.nspname,c.relname,c.relkind FROM pg_catalog.pg_class c JOIN ns n ON n.oid=c.relnamespace WHERE c.relkind IN ('r','p','v','m','f','S')),
cols AS (SELECT r.oid,r.nspname,r.relname,a.attnum,a.attname FROM rels r JOIN pg_catalog.pg_attribute a ON a.attrelid=r.oid WHERE r.relkind<>'S' AND a.attnum>0 AND NOT a.attisdropped),
procs AS (SELECT p.oid,n.nspname,p.proname,pg_catalog.pg_get_function_identity_arguments(p.oid) AS args FROM pg_catalog.pg_proc p JOIN ns n ON n.oid=p.pronamespace),
types AS (SELECT t.oid,n.nspname,t.typname FROM pg_catalog.pg_type t JOIN ns n ON n.oid=t.typnamespace),
object_inventory AS (
 -- Force text in UNION columns: PostgreSQL name is bounded, but composite
 -- JSON object identities (schema, name, arguments) can exceed 63 bytes.
 -- Independent raw catalog inventory, not projected from grouped rights or
 -- the rights-side rels/cols/procs/types CTEs.
 SELECT 'database' AS kind,current_database()::text AS name
 UNION ALL SELECT 'schema',n.nspname::text FROM pg_catalog.pg_namespace n WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND left(n.nspname,3)<>'pg_'
 UNION ALL SELECT CASE WHEN c.relkind='S' THEN 'sequence' ELSE 'relation' END,jsonb_build_array(n.nspname,c.relname)::text
 FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
 WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND left(n.nspname,3)<>'pg_' AND c.relkind IN ('r','p','v','m','f','S')
 UNION ALL SELECT 'column',jsonb_build_array(n.nspname,c.relname,a.attname)::text
 FROM pg_catalog.pg_attribute a JOIN pg_catalog.pg_class c ON c.oid=a.attrelid JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
 WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND left(n.nspname,3)<>'pg_' AND c.relkind IN ('r','p','v','m','f') AND a.attnum>0 AND NOT a.attisdropped
 UNION ALL SELECT 'routine',jsonb_build_array(n.nspname,p.proname,pg_catalog.pg_get_function_identity_arguments(p.oid))::text
 FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND left(n.nspname,3)<>'pg_'
 UNION ALL SELECT 'type',jsonb_build_array(n.nspname,t.typname)::text FROM pg_catalog.pg_type t JOIN pg_catalog.pg_namespace n ON n.oid=t.typnamespace
 WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND left(n.nspname,3)<>'pg_'
), protected_log_structure AS (
 -- M5 only defines ACLs for one ordinary persistent log table.
 -- Independently detect every direct inheritance edge in both directions
 -- (including partition detach-pending edges); any descendant implies a
 -- direct child, so no recursive traversal or name-based child filter needed.
 SELECT c.relkind::text AS kind,c.relpersistence::text AS persistence,c.relispartition AS is_partition,
   EXISTS(SELECT 1 FROM pg_catalog.pg_inherits i WHERE i.inhrelid=c.oid) AS has_parent,
   EXISTS(SELECT 1 FROM pg_catalog.pg_inherits i WHERE i.inhparent=c.oid) AS has_child,
   EXISTS(SELECT 1 FROM pg_catalog.pg_depend d JOIN pg_catalog.pg_rewrite w ON w.oid=d.objid
     WHERE d.classid='pg_catalog.pg_rewrite'::regclass AND d.refclassid='pg_catalog.pg_class'::regclass
       AND d.refobjid=c.oid AND w.ev_class<>c.oid) AS has_external_rewrite
 FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
 WHERE n.nspname='public' AND c.relname='ulc_linz_security_event_log'
), protected_owners AS (
 SELECT CASE WHEN c.relkind='S' THEN 'sequence' ELSE 'table' END AS kind,c.relname AS name,r.rolname AS owner
 FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace JOIN all_roles r ON r.oid=c.relowner
 WHERE n.nspname='public' AND ((c.relname='ulc_linz_security_event_log' AND c.relkind='r') OR (c.relname='ulc_linz_security_event_log_id_seq' AND c.relkind='S'))
 UNION ALL SELECT 'function',p.proname,r.rolname FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace JOIN all_roles r ON r.oid=p.proowner
 WHERE n.nspname='public' AND p.proname='appbasis_ulc_linz_purge_expired_security_events' AND p.pronargs=0 AND p.prokind='f'
), protected_grants AS (
 -- Same direct-grant scope as M5, including default PUBLIC function
 -- EXECUTE and per-column ACLs. Owner grants are implicit/owner-controlled.
 SELECT CASE WHEN c.relkind='S' THEN 'sequence' ELSE 'table' END AS kind,c.relname::text AS name,NULL::text AS col,c.relowner AS owner_oid,a.grantee,a.grantor,a.privilege_type,a.is_grantable
 FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
 CROSS JOIN LATERAL pg_catalog.aclexplode(COALESCE(c.relacl,pg_catalog.acldefault(CASE WHEN c.relkind='S' THEN 'S'::"char" ELSE 'r'::"char" END,c.relowner))) a
 WHERE n.nspname='public' AND ((c.relname='ulc_linz_security_event_log' AND c.relkind='r') OR (c.relname='ulc_linz_security_event_log_id_seq' AND c.relkind='S'))
 UNION ALL SELECT 'column',c.relname::text,t.attname::text,c.relowner,a.grantee,a.grantor,a.privilege_type,a.is_grantable
 FROM pg_catalog.pg_attribute t JOIN pg_catalog.pg_class c ON c.oid=t.attrelid JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
 CROSS JOIN LATERAL pg_catalog.aclexplode(t.attacl) a
 WHERE n.nspname='public' AND c.relname='ulc_linz_security_event_log' AND c.relkind='r' AND t.attnum>0 AND NOT t.attisdropped
 UNION ALL SELECT 'function',p.proname::text,NULL::text,p.proowner,a.grantee,a.grantor,a.privilege_type,a.is_grantable
 FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
 CROSS JOIN LATERAL pg_catalog.aclexplode(COALESCE(p.proacl,pg_catalog.acldefault('f',p.proowner))) a
 WHERE n.nspname='public' AND p.proname='appbasis_ulc_linz_purge_expired_security_events' AND p.pronargs=0 AND p.prokind='f'
), rights AS (
 SELECT s.rolname,'database' AS kind,current_database()::text AS name,p.priv,pg_catalog.has_database_privilege(s.oid,current_database(),p.priv) AS granted FROM selected s CROSS JOIN unnest(ARRAY['CONNECT','CREATE','TEMPORARY','CONNECT WITH GRANT OPTION','CREATE WITH GRANT OPTION','TEMPORARY WITH GRANT OPTION']) p(priv)
 UNION ALL SELECT s.rolname,'schema',n.nspname::text,p.priv,pg_catalog.has_schema_privilege(s.oid,n.oid,p.priv) FROM selected s CROSS JOIN ns n CROSS JOIN unnest(ARRAY['USAGE','CREATE','USAGE WITH GRANT OPTION','CREATE WITH GRANT OPTION']) p(priv)
 UNION ALL SELECT s.rolname,'relation',jsonb_build_array(r.nspname,r.relname)::text,p.priv,pg_catalog.has_table_privilege(s.oid,r.oid,p.priv) FROM selected s CROSS JOIN rels r CROSS JOIN unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','SELECT WITH GRANT OPTION','INSERT WITH GRANT OPTION','UPDATE WITH GRANT OPTION','DELETE WITH GRANT OPTION','TRUNCATE WITH GRANT OPTION','REFERENCES WITH GRANT OPTION','TRIGGER WITH GRANT OPTION'] || CASE WHEN current_setting('server_version_num')::integer>=170000 THEN ARRAY['MAINTAIN','MAINTAIN WITH GRANT OPTION'] ELSE ARRAY[]::text[] END) p(priv) WHERE r.relkind<>'S'
 UNION ALL SELECT s.rolname,'sequence',jsonb_build_array(r.nspname,r.relname)::text,p.priv,pg_catalog.has_sequence_privilege(s.oid,r.oid,p.priv) FROM selected s CROSS JOIN rels r CROSS JOIN unnest(ARRAY['USAGE','SELECT','UPDATE','USAGE WITH GRANT OPTION','SELECT WITH GRANT OPTION','UPDATE WITH GRANT OPTION']) p(priv) WHERE r.relkind='S'
 UNION ALL SELECT s.rolname,'column',jsonb_build_array(c.nspname,c.relname,c.attname)::text,p.priv,pg_catalog.has_column_privilege(s.oid,c.oid,c.attnum,p.priv) FROM selected s CROSS JOIN cols c CROSS JOIN unnest(ARRAY['SELECT','INSERT','UPDATE','REFERENCES','SELECT WITH GRANT OPTION','INSERT WITH GRANT OPTION','UPDATE WITH GRANT OPTION','REFERENCES WITH GRANT OPTION']) p(priv)
 UNION ALL SELECT s.rolname,'routine',jsonb_build_array(f.nspname,f.proname,f.args)::text,p.priv,pg_catalog.has_function_privilege(s.oid,f.oid,p.priv) FROM selected s CROSS JOIN procs f CROSS JOIN unnest(ARRAY['EXECUTE','EXECUTE WITH GRANT OPTION']) p(priv)
 UNION ALL SELECT s.rolname,'type',jsonb_build_array(t.nspname,t.typname)::text,p.priv,pg_catalog.has_type_privilege(s.oid,t.oid,p.priv) FROM selected s CROSS JOIN types t CROSS JOIN unnest(ARRAY['USAGE','USAGE WITH GRANT OPTION']) p(priv)
), grouped AS (SELECT rolname,kind,name,jsonb_object_agg(priv,granted ORDER BY priv) AS privileges FROM rights GROUP BY rolname,kind,name)
SELECT jsonb_build_object('database',current_database(),'user',current_user,'readOnly',current_setting('transaction_read_only')='on','version',current_setting('server_version_num'),
 'roles',(SELECT jsonb_agg(to_jsonb(s)-'oid' ORDER BY rolname) FROM selected s),
 'roleInventory',(SELECT jsonb_agg(to_jsonb(r)-'oid' ORDER BY rolname) FROM all_roles r),
 'membershipEdges',(SELECT coalesce(jsonb_agg(jsonb_build_array(m.rolname,r.rolname,g.rolname,e.admin_option,e.inherit_option,e.set_option) ORDER BY m.rolname,r.rolname,g.rolname),'[]'::jsonb) FROM pg_catalog.pg_auth_members e JOIN all_roles m ON m.oid=e.member JOIN all_roles r ON r.oid=e.roleid JOIN all_roles g ON g.oid=e.grantor),
 'memberships',(SELECT coalesce(jsonb_agg(jsonb_build_array(member,target,member_path,usage_path,set_path,admin_path) ORDER BY member,target),'[]'::jsonb) FROM role_paths),
 'roleSettings',(SELECT coalesce(jsonb_agg(jsonb_build_array(coalesce(r.rolname,''),coalesce(d.datname,''),x.setconfig) ORDER BY coalesce(r.rolname,''),coalesce(d.datname,'')),'[]'::jsonb) FROM pg_catalog.pg_db_role_setting x LEFT JOIN all_roles r ON r.oid=x.setrole LEFT JOIN pg_catalog.pg_database d ON d.oid=x.setdatabase WHERE (x.setdatabase=0 OR d.datname=current_database())),
 'parameters',(SELECT jsonb_agg(name ORDER BY name) FROM parameters),
 'parameterAcls',(SELECT coalesce(jsonb_agg(jsonb_build_array(p.parname,(SELECT coalesce(jsonb_agg(jsonb_build_array(pg_catalog.pg_get_userbyid(a.grantor),CASE WHEN a.grantee=0 THEN NULL ELSE pg_catalog.pg_get_userbyid(a.grantee) END,a.privilege_type,a.is_grantable) ORDER BY pg_catalog.pg_get_userbyid(a.grantor),CASE WHEN a.grantee=0 THEN '' ELSE pg_catalog.pg_get_userbyid(a.grantee) END,a.privilege_type),'[]'::jsonb) FROM pg_catalog.aclexplode(p.paracl) a)) ORDER BY p.parname),'[]'::jsonb) FROM pg_catalog.pg_parameter_acl p),
 'parameterRights',(SELECT jsonb_agg(jsonb_build_array(rolname,name,privileges) ORDER BY rolname,name) FROM parameter_rights),
 'objectInventory',(SELECT jsonb_agg(jsonb_build_array(kind,name) ORDER BY kind,name) FROM object_inventory),
 'protectedLogStructure',(SELECT coalesce(jsonb_agg(jsonb_build_array(kind,persistence,is_partition,has_parent,has_child,has_external_rewrite) ORDER BY kind),'[]'::jsonb) FROM protected_log_structure),
 'protectedObjectOwners',(SELECT coalesce(jsonb_agg(jsonb_build_array(kind,name,owner) ORDER BY kind,name),'[]'::jsonb) FROM protected_owners),
 'protectedGrants',(SELECT coalesce(jsonb_agg(jsonb_build_array(kind,name,col,CASE WHEN grantee=0 THEN NULL ELSE pg_catalog.pg_get_userbyid(grantee) END,privilege_type,is_grantable,pg_catalog.pg_get_userbyid(grantor)) ORDER BY kind,name,col,CASE WHEN grantee=0 THEN '' ELSE pg_catalog.pg_get_userbyid(grantee)::text END,privilege_type,pg_catalog.pg_get_userbyid(grantor)),'[]'::jsonb) FROM protected_grants WHERE grantee<>owner_oid),
 'rights',(SELECT jsonb_agg(jsonb_build_array(rolname,kind,name,privileges) ORDER BY rolname,kind,name) FROM grouped));
ROLLBACK;`;
// Tests execute these exact bytes against a disposable PostgreSQL engine.
export {QUERY as RELEASE_LIVE_DATABASE_CATALOG_SQL};
function connectionIdentity(connection){
  const {host,port,database,user}=connection??{};
  stop(match(/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/,host)&&!host.includes("-pooler.")&&port===5432&&database==="neondb"&&user===roles[0],"invalid direct production inspection target");
  return {host,port,database,user};
}
function proofIdentity(connection){const {host,port,database}=connectionIdentity(connection);return hash({format:"ulc-release-database-target-v1",host,port,database});}
function roleDigest(report,identity,provider,securityRoleTrust){
  stop(validN4SecurityRoleTrust(securityRoleTrust),"missing independent security login identity pins");
  stop(object(report)&&report.database===identity.database&&report.user===identity.user&&report.readOnly===true&&
    match(/^[0-9]{6}$/,report.version)&&Number(report.version)>=160000&&Array.isArray(report.roles)&&report.roles.length===requiredRoles.length+securityGroups.length&&
    Array.isArray(report.roleInventory)&&report.roleInventory.length>=requiredRoles.length+securityGroups.length&&report.roleInventory.length<=256&&
    Array.isArray(report.membershipEdges)&&Array.isArray(report.memberships)&&Array.isArray(report.roleSettings)&&Array.isArray(report.rights)&&report.rights.length>0&&
    Array.isArray(report.objectInventory)&&Array.isArray(report.protectedObjectOwners)&&Array.isArray(report.protectedGrants)&&Array.isArray(report.parameters)&&Array.isArray(report.parameterAcls)&&Array.isArray(report.parameterRights),"incomplete read-only catalog evidence");
  const inventory=new Map();
  for(const row of report.roleInventory){
    stop(typeof row?.rolname==="string"&&row.rolname.length>0&&!inventory.has(row.rolname)&&roleFlags.every(k=>typeof row[k]==="boolean")&&Number.isInteger(row.rolconnlimit)&&(row.rolvaliduntil===null||typeof row.rolvaliduntil==="string"),"invalid global role inventory");
    inventory.set(row.rolname,row);
  }
  const seen=new Set();
  for(const row of report.roles){
    stop(!seen.has(row?.rolname)&&inventory.has(row.rolname)&&hash(row)===hash(inventory.get(row.rolname)),"invalid protected role inventory");seen.add(row.rolname);
    if(row.rolname!==roles[0])stop(row.rolcanlogin===!securityGroups.includes(row.rolname)&&!row.rolsuper&&!row.rolcreaterole&&!row.rolcreatedb&&!row.rolreplication&&!row.rolbypassrls,"privileged application role");
  }
  stop(requiredRoles.every(name=>seen.has(name)),"invalid protected role inventory");
  const edges=new Set(),paths=new Map();
  for(const row of report.membershipEdges){
    stop(Array.isArray(row)&&row.length===6,"malformed role membership edge");
    const key=JSON.stringify(row.slice(0,3));
    stop(row.length===6&&row.slice(0,3).every(n=>inventory.has(n))&&row[0]!==row[1]&&row.slice(3).every(v=>typeof v==="boolean")&&!edges.has(key),"malformed role membership edge");edges.add(key);
  }
  for(const row of report.memberships){
    stop(Array.isArray(row)&&row.length===6,"malformed effective membership path");
    const key=JSON.stringify(row.slice(0,2));
    stop(row.length===6&&inventory.has(row[0])&&inventory.has(row[1])&&row[0]!==row[1]&&row.slice(2).every(v=>typeof v==="boolean")&&!paths.has(key),"malformed effective membership path");
    paths.set(key,row);
  }
  stop(paths.size===inventory.size*(inventory.size-1)&&report.membershipEdges.every(row=>paths.get(JSON.stringify(row.slice(0,2)))?.[2]===true),"incomplete direct or transitive role membership coverage");
  // The M5 ACL list is exhaustive only for a standalone permanent ordinary
  // relation, not for separately addressable partition/inheritance children
  // or external rewrite rules/views depending directly on the protected log.
  stop(Array.isArray(report.protectedLogStructure)&&report.protectedLogStructure.length===1&&
    JSON.stringify(report.protectedLogStructure[0])===JSON.stringify(["r","p",false,false,false,false]),"M5 protected log structure");
  // M5 protected table, sequence and zero-argument purge routine must all
  // have the actual inspection owner. Do not exempt a role just by its name.
  const ownerKeys=new Set(["table:ulc_linz_security_event_log","sequence:ulc_linz_security_event_log_id_seq","function:appbasis_ulc_linz_purge_expired_security_events"]);
  stop(report.protectedObjectOwners.length===3&&report.protectedObjectOwners.every(row=>
    Array.isArray(row)&&row.length===3&&row[2]===identity.user&&inventory.has(row[2])&&
    ownerKeys.delete(row[0]+":"+row[1]))&&ownerKeys.size===0,"invalid protected object ownership");
  const owner=identity.user, protectedRoles=new Set([...seen].filter(n=>n!==owner)),creatorRefs=new Set(),loginGroups=new Map();
  // M5 permits only one superuser-granted creator back-reference per target.
  for(const [member,target,grantor,admin,inherit,set] of report.membershipEdges){
    if(member!==owner||!protectedRoles.has(target))continue;
    stop(inventory.get(grantor)?.rolsuper===true&&admin===true&&inherit===false&&set===false&&!creatorRefs.has(target),"invalid protected owner membership");
    creatorRefs.add(target);
  }
  for(const group of securityGroups){
    const members=report.membershipEdges.filter(e=>e[1]===group&&!(e[0]===owner&&creatorRefs.has(group)));
    stop(members.length===1,"invalid security group membership");
    const [login,,,_admin,inherit,set]=members[0],flags=paths.get(JSON.stringify([login,group]));
    stop(seen.has(login)&&!requiredRoles.includes(login)&&!loginGroups.has(login)&&
      inventory.get(login)?.rolcanlogin===true&&_admin===false&&inherit===true&&set===true&&
      flags?.slice(2).every((v,i)=>v===[true,true,true,false][i]),"invalid security login membership");
    loginGroups.set(login,group);
  }
  stop(seen.size===requiredRoles.length+loginGroups.size&&[...seen].every(name=>requiredRoles.includes(name)||loginGroups.has(name)),"invalid protected role inventory");
  // No explicit inbound grant of the verified object owner is authorized.
  // This includes grants to superusers, NOLOGIN roles and unrelated logins.
  // Provider-owned superusers already have implicit PostgreSQL access; their
  // implicit paths are not grants. The owner's outbound provider memberships
  // remain fully pinned, and M5 creator edges remain subject to the gate above.
  for(const [,target] of report.membershipEdges)stop(target!==owner,"unsafe owner membership");
  for(const [member,target,memberPath,usage,set,admin] of report.memberships){
    if(target===owner&&inventory.get(member)?.rolsuper!==true)
      stop(![memberPath,usage,set,admin].some(Boolean),"unsafe owner membership");
  }
  // Check BOTH directions for every protected boundary, not just paths
  // between the selected roles. Global superusers have implicit effective
  // rights in PostgreSQL; their explicit edges are still checked here.
  for(const [member,target] of report.membershipEdges){
    if(!protectedRoles.has(member)&&!protectedRoles.has(target))continue;
    stop((member===owner&&creatorRefs.has(target))||loginGroups.get(member)===target,"unsafe cross-role membership");
  }
  for(const [member,target,memberPath,usage,set,admin] of report.memberships){
    if(!protectedRoles.has(member)&&!protectedRoles.has(target))continue;
    if(inventory.get(member)?.rolsuper===true)continue; // inherent PG superuser semantics, not an edge exception
    if(loginGroups.get(member)===target)continue;
    if(member===owner){
      const direct=creatorRefs.has(target),indirect=[...creatorRefs].some(login=>loginGroups.get(login)===target);
      if(direct||indirect){
        stop(memberPath&&!usage&&!set&&admin===direct,"invalid protected owner membership");
        continue;
      }
    }
    stop(![memberPath,usage,set,admin].some(Boolean),"unsafe cross-role membership");
  }
  const loginFor=group=>[...loginGroups].find(([,g])=>g===group)?.[0];
  stop(securityRoleTrust.cleanupRoleSha256===roleIdentity(loginFor(securityGroups[1]))&&securityRoleTrust.readRoleSha256===roleIdentity(loginFor(securityGroups[2])),"security login differs from independent identity pin");
  if(provider!==undefined){
    stop(provider?.productionApplicationRoleSha256===roleIdentity(roles[1])&&provider?.productionSecurityRoleSha256===roleIdentity(loginFor(securityGroups[0])),"security login differs from provider origin");
  }
  stop(report.roleSettings.every(row=>Array.isArray(row)&&row.length===3&&(row[0]===""||inventory.has(row[0]))&&(row[1]===""||row[1]===identity.database)&&Array.isArray(row[2])&&row[2].every(v=>typeof v==="string")),"malformed role settings");
  stop(report.rights.every(row=>Array.isArray(row)&&row.length===4&&seen.has(row[0])&&typeof row[1]==="string"&&typeof row[2]==="string"&&object(row[3])&&Object.values(row[3]).every(v=>typeof v==="boolean")),"malformed effective privilege matrix");
  // Independent catalog inventory defines required objects. Exact privilege
  // sets are derived from object kind and server version, never from another
  // observed role matrix (which could contain the same missing fields).
  const objects=new Map();
  for(const row of report.objectInventory){
    stop(Array.isArray(row)&&row.length===2&&typeof row[1]==="string"&&row[1].length>0,"invalid catalog object inventory");
    const fields=privilegeFields(row[0],Number(report.version)),key=JSON.stringify(row);
    stop(fields&&!objects.has(key),"invalid catalog object inventory");
    objects.set(key,JSON.stringify(fields));
  }
  stop(objects.has(JSON.stringify(["database",identity.database]))&&report.objectInventory.some(r=>r[0]==="relation")&&
    report.objectInventory.filter(r=>r[0]==="database").length===1,"invalid catalog object inventory");
  // Cross-check independently read protected objects with inventory identities.
  for(const [kind,name] of report.protectedObjectOwners){
    const mapped=kind==="table"?"relation":kind==="function"?"routine":"sequence";
    stop(report.objectInventory.some(([k,v])=>{if(k!==mapped)return false;try{return JSON.stringify(JSON.parse(v))===JSON.stringify(kind==="function"?["public",name,""]:["public",name]);}catch{return false;}}),"invalid catalog object inventory");
  }
  const matrices=new Map([...seen].map(role=>[role,new Map()]));
  for(const [role,kind,name,privileges] of report.rights){
    const records=matrices.get(role),key=JSON.stringify([kind,name]),fields=Object.keys(privileges).sort();
    stop(!records.has(key)&&objects.has(key)&&objects.get(key)===JSON.stringify(fields),"malformed effective privilege matrix");
    records.set(key,privileges);
  }
  for(const matrix of matrices.values())stop(matrix.size===objects.size,"missing role privilege coverage");
  // An object grant has no operational meaning without the effective DB
  // CONNECT and schema USAGE of the actual login (not just its NOLOGIN group).
  // Application, backup, maintenance and all three bound security logins
  // use the production database/public schema; owner is the inspection user.
  const operationalLogins=[...roles.slice(1),...loginGroups.keys()];
  for(const login of operationalLogins){
    const effective=matrices.get(login);
    stop(effective?.get(JSON.stringify(["database",identity.database]))?.CONNECT===true,"M5 operational database CONNECT required");
    stop(effective?.get(JSON.stringify(["schema","public"]))?.USAGE===true,"M5 operational schema USAGE required");
  }
  // The fingerprint must never bootstrap a stable but forbidden M5 state.
  // Validate direct grants for ALL grantees, including PUBLIC and outsiders.
  const expectedGrants=new Set(expectedM5ProtectedGrants(roles[2]).map(row=>JSON.stringify(row)));
  const seenGrants=new Set();
  for(const row of report.protectedGrants){
    stop(Array.isArray(row)&&row.length===7&&row[5]===false&&row[6]===owner&&
      expectedGrants.has(JSON.stringify(row.slice(0,5)))&&!seenGrants.has(JSON.stringify(row.slice(0,5))),"M5 direct protected grant boundary");
    seenGrants.add(JSON.stringify(row.slice(0,5)));
  }
  stop(seenGrants.size===expectedGrants.size,"M5 direct protected grant boundary");
  // Check every column, including new ones. Required M5 columns must exist;
  // no new ingest/cleanup grants become legitimate just because they are stable.
  const protectedObject=(kind,name)=>{
    if(!["relation","sequence","column","routine"].includes(kind))return null;
    let parts;try{parts=JSON.parse(name);}catch{return null;}
    if(!Array.isArray(parts)||parts[0]!=="public")return null;
    if(kind==="relation"&&parts.length===2&&parts[1]===M5_LOG_TABLE)return ["table",null];
    if(kind==="column"&&parts.length===3&&parts[1]===M5_LOG_TABLE)return ["column",parts[2]];
    if(kind==="sequence"&&parts.length===2&&parts[1]===M5_LOG_SEQUENCE)return ["sequence",null];
    if(kind==="routine"&&parts.length===3&&parts[1]===M5_PURGE_ROUTINE&&parts[2]==="")return ["function",null];
    return null;
  };
  const columns=new Set(report.objectInventory.map(([k,n])=>protectedObject(k,n)).filter(o=>o?.[0]==="column").map(o=>o[1]));
  stop(["id","recorded_at",...M5_INGEST_COLUMNS].every(c=>columns.has(c)),"M5 required protected column inventory");
  for(const [role,kind,name,privileges] of report.rights){
    const protectedIdentity=protectedObject(kind,name);
    if(!protectedIdentity||role===owner)continue; // actual object owner verified above
    const [objectKind,column]=protectedIdentity,principal=loginGroups.get(role)??role;
    const grantName=objectKind==="sequence"?M5_LOG_SEQUENCE:objectKind==="function"?M5_PURGE_ROUTINE:M5_LOG_TABLE;
    for(const [priv,actual] of Object.entries(privileges)){
      const permitted=expectedGrants.has(JSON.stringify([objectKind,grantName,column,principal,priv]))||
        (objectKind==="column"&&expectedGrants.has(JSON.stringify(["table",M5_LOG_TABLE,null,principal,priv])));
      stop(actual===permitted,"M5 effective protected privilege boundary");
    }
  }
  const params=new Set(report.parameters),aclNames=new Set(),paramRights=new Set();
  stop(params.size===report.parameters.length&&params.has("session_replication_role")&&report.parameters.every(n=>typeof n==="string"&&n.length>0),"missing or duplicate parameter inventory");
  for(const row of report.parameterAcls){
    stop(Array.isArray(row)&&row.length===2&&params.has(row[0])&&!aclNames.has(row[0])&&Array.isArray(row[1]),"malformed parameter ACL record");aclNames.add(row[0]);
    const grants=new Set();
    for(const grant of row[1]){
      stop(Array.isArray(grant)&&grant.length===4&&inventory.has(grant[0])&&(grant[1]===null||inventory.has(grant[1]))&&["SET","ALTER SYSTEM"].includes(grant[2])&&typeof grant[3]==="boolean"&&!grants.has(JSON.stringify(grant.slice(0,3))),"malformed parameter ACL grant");grants.add(JSON.stringify(grant.slice(0,3)));
    }
  }
  for(const row of report.parameterRights){
    stop(Array.isArray(row)&&row.length===3&&inventory.has(row[0])&&params.has(row[1])&&object(row[2])&&Object.keys(row[2]).length===parameterPrivileges.length&&parameterPrivileges.every(k=>typeof row[2][k]==="boolean"),"malformed effective parameter privilege matrix");
    const key=JSON.stringify(row.slice(0,2));stop(!paramRights.has(key),"duplicate effective parameter privilege record");paramRights.add(key);
  }
  stop(paramRights.size===inventory.size*params.size,"incomplete effective parameter privilege coverage");
  return hash({format:ACL_FORMAT,version:report.version,roles:report.roles,roleInventory:report.roleInventory,membershipEdges:report.membershipEdges,memberships:report.memberships,roleSettings:report.roleSettings,objectInventory:report.objectInventory,protectedLogStructure:report.protectedLogStructure,protectedObjectOwners:report.protectedObjectOwners,protectedGrants:report.protectedGrants,securityRoleTrust:{cleanupRoleSha256:securityRoleTrust.cleanupRoleSha256,readRoleSha256:securityRoleTrust.readRoleSha256},rights:report.rights,parameters:report.parameters,parameterAcls:report.parameterAcls,parameterRights:report.parameterRights});
}
function captureProof(x,identity,provider,securityRoleTrust){
  const schema=inLiveScope("SCHEMA",()=>{try{return buildSchemaDumpContract(x);}catch{throw fixedLiveFailure("SCHEMA_DUMP_INVALID");}});
  const effectiveAclSha256=inLiveScope("ACL",()=>roleDigest(x.catalog,identity,provider,securityRoleTrust));
  return {schema,effectiveAclSha256};
}
function check({connection,baseline,provider,aclTrust,first,second}){
  const identity=connectionIdentity(connection),databaseTargetSha256=proofIdentity(connection);
  stop(hex(baseline?.receiptSha256)&&hex(baseline.targetSha256)&&provider?.targetSha256===baseline.targetSha256&&provider.productionDatabaseSha256===databaseTargetSha256&&provider.productionVersion===baseline.activeWorkerVersion&&provider.productionBuildSha===baseline.sourceSha,"database target does not match observed Worker baseline");
  stop(aclTrust?.receiptSha256===baseline.receiptSha256&&aclTrust.databaseTargetSha256===databaseTargetSha256&&aclTrust.effectiveAclFormat===ACL_FORMAT&&hex(aclTrust.effectiveAclSha256),"missing independently approved ACL pin for receipt and database");
  const a=inLiveScope("MEASUREMENT_1",()=>captureProof(first,identity,provider,aclTrust.securityRoleTrust)),b=inLiveScope("MEASUREMENT_2",()=>captureProof(second,identity,provider,aclTrust.securityRoleTrust)),comparison=inLiveScope("SCHEMA",()=>compareSchemaDumpContracts(baseline.schema?.contract,a.schema));
  stop(hash(a)===hash(b),"schema or effective ACL changed between reads");
  stop(comparison.shapeMatched&&comparison.ownerAclDdlMatched,"schema or direct owner/ACL DDL differs from receipt");
  stop(a.effectiveAclSha256===aclTrust.effectiveAclSha256,"effective ACL differs from protected pin");
  return {databaseTargetSha256,receiptSha256:baseline.receiptSha256,schema:a.schema,effectiveAclFormat:ACL_FORMAT,effectiveAclSha256:a.effectiveAclSha256};
}
/** Test fixture diagnostics never prove live or authenticated evidence. */
export function inspectReleaseLiveDatabase(input){return freeze({...check(input),databaseReadPerformed:false,baselineAuthenticated:false,allowsRelease:false,deploymentAuthorized:false});}
export function inspectReleaseEffectiveAclFingerprint({connection,catalog,securityRoleTrust}){return freeze({databaseTargetSha256:proofIdentity(connection),effectiveAclFormat:ACL_FORMAT,effectiveAclSha256:roleDigest(catalog,connectionIdentity(connection),undefined,securityRoleTrust),allowsRelease:false});}
function cliEnv(connection){
  const id=connectionIdentity(connection);
  stop(typeof connection.password==="string"&&connection.password.length>0&&connection.password.length<=1024&&typeof connection.caFile==="string"&&connection.caFile.startsWith("/")&&!connection.caFile.includes("\0"),"missing protected TLS credentials");
  return {PATH:process.env.PATH,HOME:"/",LC_ALL:"C",PGHOST:id.host,PGPORT:String(id.port),PGDATABASE:id.database,PGUSER:id.user,PGPASSWORD:connection.password,PGSSLMODE:"verify-full",PGCHANNELBINDING:"require",PGSSLROOTCERT:connection.caFile,PGPASSFILE:"/dev/null",PGSERVICEFILE:"/dev/null",PGCONNECT_TIMEOUT:"10",PGCLIENTENCODING:"UTF8",PGOPTIONS:"-c default_transaction_read_only=on -c statement_timeout=30000 -c lock_timeout=10000 -c search_path=pg_catalog"};
}
/** Actual fixed CLI read-only metadata operations, no shell, arbitrary SQL,
 * caller callback or database writes. Credentials never enter argv or output.
 * Protected runner pins executable versions, provider proof and ACL trust.
 */
export function observeReleaseLiveDatabase({connection,baseline,provider,aclTrust}){
  const c=structuredClone(connection),b=structuredClone(baseline),p=structuredClone(provider),trust=structuredClone(aclTrust),started=Date.now();
  const env=cliEnv(c),targetSha=proofIdentity(c);
  // Refuse to connect before binding to the provider observation and receipt.
  stop(p?.providerReadPerformed===true&&p.productionDatabaseSha256===targetSha&&p.targetSha256===b?.targetSha256&&p.productionVersion===b.activeWorkerVersion&&p.productionBuildSha===b.sourceSha&&trust?.receiptSha256===b.receiptSha256&&trust.databaseTargetSha256===targetSha&&trust.effectiveAclFormat===ACL_FORMAT&&hex(trust.effectiveAclSha256)&&validN4SecurityRoleTrust(trust.securityRoleTrust),"unbound database read request");
  const {first,second,now}=captureDatabase(env,started);
  const proof=check({connection:c,baseline:b,provider:p,aclTrust:trust,first,second});
  const report={format:"ulc-release-live-database-v1",...proof,observedAt:new Date(now).toISOString(),databaseReadPerformed:true,baselineAuthenticated:false,allowsRelease:false,deploymentAuthorized:false};
  return freeze({...report,evidenceSha256:hash(report)});
}

function captureDatabase(env,started){
  const call=(cmd,args)=>{try{return execFileSync(cmd,args,{env,timeout:45000,maxBuffer:32*1024*1024,stdio:["ignore","pipe","pipe"]});}catch(error){throw cliFailure(error);}};
  const capture=()=>{
    const args=["--schema-only","--no-password","--lock-wait-timeout=10000","--format=plain"];
    const shapeDump=inLiveScope("SHAPE_DUMP",()=>call("pg_dump",[...args,"--no-owner","--no-acl"])),ownerAclDump=inLiveScope("OWNER_ACL_DUMP",()=>call("pg_dump",args));
    const catalog=inLiveScope("CATALOG",()=>{
      const bytes=call("psql",["-X","--no-password","--quiet","--tuples-only","--no-align","--set=ON_ERROR_STOP=1","--set=VERBOSITY=verbose","--command",QUERY]);
      try{return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));}catch{throw fixedLiveFailure("CATALOG_JSON");}
    });
    return {shapeDump,ownerAclDump,catalog};
  };
  const first=inLiveScope("MEASUREMENT_1",capture),second=inLiveScope("MEASUREMENT_2",capture),now=Date.now();
  stop(now>=started&&now-started<=180000,"database observation window exceeded");
  return {first,second,now};
}

// Bootstrap only measures stable candidates; there is deliberately no receipt
// or independently approved ACL comparison and no authenticated status.
function bootstrapCheck({connection,provider,anchor,first,second}){
  const databaseTargetSha256=proofIdentity(connection);
  stop(hex(anchor?.databaseTargetSha256)&&anchor.databaseTargetSha256===databaseTargetSha256&&provider?.productionDatabaseSha256===databaseTargetSha256&&provider.productionVersion===anchor.activeWorkerVersion&&provider.productionBuildSha===anchor.sourceSha,"unbound bootstrap database target");
  const identity=connectionIdentity(connection);
  const a=inLiveScope("MEASUREMENT_1",()=>captureProof(first,identity,provider,anchor.securityRoleTrust)),b=inLiveScope("MEASUREMENT_2",()=>captureProof(second,identity,provider,anchor.securityRoleTrust));
  stop(hash(a)===hash(b),"schema or effective ACL changed between bootstrap reads");
  return {databaseTargetSha256,...a,effectiveAclFormat:ACL_FORMAT};
}
export function inspectReleaseBootstrapDatabase(input){
  return freeze({...bootstrapCheck(input),databaseReadPerformed:false,referenceValuesApproved:false,baselineAuthenticated:false,allowsRelease:false,deploymentAuthorized:false});
}
export function observeReleaseBootstrapDatabase({connection,provider,anchor}){
  const c=structuredClone(connection),p=structuredClone(provider),a=structuredClone(anchor),started=Date.now();
  const env=cliEnv(c),targetSha=proofIdentity(c);
  stop(p?.providerReadPerformed===true&&hex(a?.databaseTargetSha256)&&a.databaseTargetSha256===targetSha&&p.productionDatabaseSha256===targetSha&&p.productionVersion===a.activeWorkerVersion&&p.productionBuildSha===a.sourceSha&&validN4SecurityRoleTrust(a.securityRoleTrust),"unbound bootstrap database read request");
  const {first,second,now}=captureDatabase(env,started);
  return freeze({...bootstrapCheck({connection:c,provider:p,anchor:a,first,second}),observedAt:new Date(now).toISOString(),databaseReadPerformed:true,referenceValuesApproved:false,baselineAuthenticated:false,allowsRelease:false,deploymentAuthorized:false});
}
