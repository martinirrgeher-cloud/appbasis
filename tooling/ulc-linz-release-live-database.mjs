/** N4.3b read-only schema/role evidence; not release admission.
 * Requires a protected pg_dump/psql runner and independently reviewed ACL pin.
 * Never run a production query from fixture/CI or accept a caller PASS flag.
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { buildSchemaDumpContract, compareSchemaDumpContracts } from "./ulc-linz-schema-dump-contract.mjs";
const hash=x=>createHash("sha256").update(JSON.stringify(x)).digest("hex");
const stop=(ok,why)=>{if(!ok)throw Error("ULC live database STOP: "+why);};
const hex=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const match=(re,v)=>typeof v==="string"&&re.test(v);
const object=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const freeze=x=>{if(x&&typeof x==="object"){Object.values(x).forEach(freeze);Object.freeze(x);}return x;};
const roles=["neondb_owner","ulc_linz_application","ulc_linz_backup","ulc_linz_protected_retention","ulc_linz_security_log"];
const scopedRoles=roles.slice(1);
const roleSql=roles.map(n=>"'"+n+"'").join(",");
// Metadata only, never application rows or password hashes. Includes effective
// privileges, grant options, transitive membership and all role settings. DDL
// (including policies, ownership and direct ACL) is separately dump-bound.
// This is an ACL fingerprint, not a proof of row-level authorization behavior.
const QUERY=`BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
WITH selected AS (SELECT oid,rolname,rolsuper,rolinherit,rolcreaterole,rolcreatedb,rolcanlogin,rolreplication,rolbypassrls FROM pg_catalog.pg_roles WHERE rolname IN (${roleSql})),
ns AS (SELECT oid,nspname FROM pg_catalog.pg_namespace WHERE nspname NOT IN ('pg_catalog','information_schema') AND nspname NOT LIKE 'pg_%'),
rels AS (SELECT c.oid,n.nspname,c.relname,c.relkind FROM pg_catalog.pg_class c JOIN ns n ON n.oid=c.relnamespace WHERE c.relkind IN ('r','p','v','m','f','S')),
cols AS (SELECT r.oid,r.nspname,r.relname,a.attnum,a.attname FROM rels r JOIN pg_catalog.pg_attribute a ON a.attrelid=r.oid WHERE r.relkind<>'S' AND a.attnum>0 AND NOT a.attisdropped),
procs AS (SELECT p.oid,n.nspname,p.proname,pg_catalog.pg_get_function_identity_arguments(p.oid) AS args FROM pg_catalog.pg_proc p JOIN ns n ON n.oid=p.pronamespace),
types AS (SELECT t.oid,n.nspname,t.typname FROM pg_catalog.pg_type t JOIN ns n ON n.oid=t.typnamespace),
rights AS (
 SELECT s.rolname,'database' AS kind,current_database() AS name,p.priv,pg_catalog.has_database_privilege(s.oid,current_database(),p.priv) AS granted FROM selected s CROSS JOIN unnest(ARRAY['CONNECT','CREATE','TEMPORARY','CONNECT WITH GRANT OPTION','CREATE WITH GRANT OPTION','TEMPORARY WITH GRANT OPTION']) p(priv)
 UNION ALL SELECT s.rolname,'schema',n.nspname,p.priv,pg_catalog.has_schema_privilege(s.oid,n.oid,p.priv) FROM selected s CROSS JOIN ns n CROSS JOIN unnest(ARRAY['USAGE','CREATE','USAGE WITH GRANT OPTION','CREATE WITH GRANT OPTION']) p(priv)
 UNION ALL SELECT s.rolname,'relation',jsonb_build_array(r.nspname,r.relname)::text,p.priv,pg_catalog.has_table_privilege(s.oid,r.oid,p.priv) FROM selected s CROSS JOIN rels r CROSS JOIN unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','SELECT WITH GRANT OPTION','INSERT WITH GRANT OPTION','UPDATE WITH GRANT OPTION','DELETE WITH GRANT OPTION','TRUNCATE WITH GRANT OPTION','REFERENCES WITH GRANT OPTION','TRIGGER WITH GRANT OPTION'] || CASE WHEN current_setting('server_version_num')::integer>=170000 THEN ARRAY['MAINTAIN','MAINTAIN WITH GRANT OPTION'] ELSE ARRAY[]::text[] END) p(priv) WHERE r.relkind<>'S'
 UNION ALL SELECT s.rolname,'sequence',jsonb_build_array(r.nspname,r.relname)::text,p.priv,pg_catalog.has_sequence_privilege(s.oid,r.oid,p.priv) FROM selected s CROSS JOIN rels r CROSS JOIN unnest(ARRAY['USAGE','SELECT','UPDATE','USAGE WITH GRANT OPTION','SELECT WITH GRANT OPTION','UPDATE WITH GRANT OPTION']) p(priv) WHERE r.relkind='S'
 UNION ALL SELECT s.rolname,'column',jsonb_build_array(c.nspname,c.relname,c.attname)::text,p.priv,pg_catalog.has_column_privilege(s.oid,c.oid,c.attnum,p.priv) FROM selected s CROSS JOIN cols c CROSS JOIN unnest(ARRAY['SELECT','INSERT','UPDATE','REFERENCES','SELECT WITH GRANT OPTION','INSERT WITH GRANT OPTION','UPDATE WITH GRANT OPTION','REFERENCES WITH GRANT OPTION']) p(priv)
 UNION ALL SELECT s.rolname,'routine',jsonb_build_array(f.nspname,f.proname,f.args)::text,p.priv,pg_catalog.has_function_privilege(s.oid,f.oid,p.priv) FROM selected s CROSS JOIN procs f CROSS JOIN unnest(ARRAY['EXECUTE','EXECUTE WITH GRANT OPTION']) p(priv)
 UNION ALL SELECT s.rolname,'type',jsonb_build_array(t.nspname,t.typname)::text,p.priv,pg_catalog.has_type_privilege(s.oid,t.oid,p.priv) FROM selected s CROSS JOIN types t CROSS JOIN unnest(ARRAY['USAGE','USAGE WITH GRANT OPTION']) p(priv)
), grouped AS (SELECT rolname,kind,name,jsonb_object_agg(priv,granted ORDER BY priv) AS privileges FROM rights GROUP BY rolname,kind,name)
SELECT jsonb_build_object('database',current_database(),'user',current_user,'readOnly',current_setting('transaction_read_only')='on','version',current_setting('server_version_num'),
 'roles',(SELECT jsonb_agg(to_jsonb(s)-'oid' ORDER BY rolname) FROM selected s),
 'memberships',(SELECT coalesce(jsonb_agg(jsonb_build_array(s.rolname,r.rolname,pg_catalog.pg_has_role(s.oid,r.oid,'USAGE')) ORDER BY s.rolname,r.rolname),'[]'::jsonb) FROM selected s CROSS JOIN pg_catalog.pg_roles r WHERE s.oid<>r.oid AND pg_catalog.pg_has_role(s.oid,r.oid,'MEMBER')),
 'roleSettings',(SELECT coalesce(jsonb_agg(jsonb_build_array(coalesce(r.rolname,''),coalesce(d.datname,''),x.setconfig) ORDER BY coalesce(r.rolname,''),coalesce(d.datname,'')),'[]'::jsonb) FROM pg_catalog.pg_db_role_setting x LEFT JOIN pg_catalog.pg_roles r ON r.oid=x.setrole LEFT JOIN pg_catalog.pg_database d ON d.oid=x.setdatabase WHERE (x.setdatabase=0 OR d.datname=current_database()) AND (x.setrole=0 OR r.rolname IN (${roleSql}))),
 'rights',(SELECT jsonb_agg(jsonb_build_array(rolname,kind,name,privileges) ORDER BY rolname,kind,name) FROM grouped));
ROLLBACK;`;
function connectionIdentity(connection){
  const {host,port,database,user}=connection??{};
  stop(match(/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/,host)&&!host.includes("-pooler.")&&port===5432&&database==="neondb"&&user===roles[0],"invalid direct production inspection target");
  return {host,port,database,user};
}
function proofIdentity(connection){const {host,port,database}=connectionIdentity(connection);return hash({format:"ulc-release-database-target-v1",host,port,database});}
function roleDigest(report,identity){
  stop(object(report)&&report.database===identity.database&&report.user===identity.user&&report.readOnly===true&&
    match(/^[0-9]{6}$/,report.version)&&Array.isArray(report.roles)&&report.roles.length===roles.length&&
    Array.isArray(report.memberships)&&Array.isArray(report.roleSettings)&&Array.isArray(report.rights)&&report.rights.length>0,"incomplete read-only catalog evidence");
  const seen=new Set();
  for(const row of report.roles){
    stop(roles.includes(row?.rolname)&&!seen.has(row.rolname)&&["rolsuper","rolinherit","rolcreaterole","rolcreatedb","rolcanlogin","rolreplication","rolbypassrls"].every(k=>typeof row[k]==="boolean"),"invalid role inventory");seen.add(row.rolname);
    if(scopedRoles.includes(row.rolname))stop(row.rolcanlogin&&!row.rolsuper&&!row.rolcreaterole&&!row.rolcreatedb&&!row.rolreplication&&!row.rolbypassrls,"privileged application role");
  }
  stop(report.memberships.every(row=>Array.isArray(row)&&row.length===3&&roles.includes(row[0])&&typeof row[1]==="string"&&typeof row[2]==="boolean"&&!(scopedRoles.includes(row[0])&&roles.includes(row[1]))),"unsafe or malformed role membership");
  stop(report.rights.every(row=>Array.isArray(row)&&row.length===4&&roles.includes(row[0])&&typeof row[1]==="string"&&typeof row[2]==="string"&&object(row[3])&&Object.values(row[3]).every(v=>typeof v==="boolean")),"malformed effective privilege matrix");
  for(const role of roles)stop(report.rights.some(row=>row[0]===role&&row[1]==="database")&&report.rights.some(row=>row[0]===role&&row[1]==="relation"),"missing role privilege coverage");
  return hash({format:"ulc-release-effective-acl-v1",version:report.version,roles:report.roles,memberships:report.memberships,roleSettings:report.roleSettings,rights:report.rights});
}
function check({connection,baseline,provider,aclTrust,first,second}){
  const identity=connectionIdentity(connection),databaseTargetSha256=proofIdentity(connection);
  stop(hex(baseline?.receiptSha256)&&hex(baseline.targetSha256)&&provider?.targetSha256===baseline.targetSha256&&provider.productionDatabaseSha256===databaseTargetSha256&&provider.productionVersion===baseline.activeWorkerVersion&&provider.productionBuildSha===baseline.sourceSha,"database target does not match observed Worker baseline");
  stop(aclTrust?.receiptSha256===baseline.receiptSha256&&aclTrust.databaseTargetSha256===databaseTargetSha256&&hex(aclTrust.effectiveAclSha256),"missing independently approved ACL pin for receipt and database");
  const capture=x=>({schema:buildSchemaDumpContract({shapeDump:x.shapeDump,ownerAclDump:x.ownerAclDump}),effectiveAclSha256:roleDigest(x.catalog,identity)});
  const a=capture(first),b=capture(second),comparison=compareSchemaDumpContracts(baseline.schema?.contract,a.schema);
  stop(hash(a)===hash(b),"schema or effective ACL changed between reads");
  stop(comparison.shapeMatched&&comparison.ownerAclDdlMatched,"schema or direct owner/ACL DDL differs from receipt");
  stop(a.effectiveAclSha256===aclTrust.effectiveAclSha256,"effective ACL differs from protected pin");
  return {databaseTargetSha256,receiptSha256:baseline.receiptSha256,schema:a.schema,effectiveAclSha256:a.effectiveAclSha256};
}
/** Test fixture diagnostics never prove live or authenticated evidence. */
export function inspectReleaseLiveDatabase(input){return freeze({...check(input),databaseReadPerformed:false,baselineAuthenticated:false,allowsRelease:false,deploymentAuthorized:false});}
export function inspectReleaseEffectiveAclFingerprint({connection,catalog}){return freeze({databaseTargetSha256:proofIdentity(connection),effectiveAclSha256:roleDigest(catalog,connectionIdentity(connection)),allowsRelease:false});}
function cliEnv(connection){
  const id=connectionIdentity(connection);
  stop(typeof connection.password==="string"&&connection.password.length>0&&connection.password.length<=1024&&typeof connection.caFile==="string"&&connection.caFile.startsWith("/")&&!connection.caFile.includes("\0"),"missing protected TLS credentials");
  return {PATH:process.env.PATH,HOME:"/",LC_ALL:"C",PGHOST:id.host,PGPORT:String(id.port),PGDATABASE:id.database,PGUSER:id.user,PGPASSWORD:connection.password,PGSSLMODE:"verify-full",PGSSLROOTCERT:connection.caFile,PGPASSFILE:"/dev/null",PGSERVICEFILE:"/dev/null",PGCONNECT_TIMEOUT:"10",PGCLIENTENCODING:"UTF8",PGOPTIONS:"-c default_transaction_read_only=on -c statement_timeout=30000 -c lock_timeout=10000 -c search_path=pg_catalog"};
}
/** Actual fixed CLI read-only metadata operations, no shell, arbitrary SQL,
 * caller callback or database writes. Credentials never enter argv or output.
 * Protected runner pins executable versions, provider proof and ACL trust.
 */
export function observeReleaseLiveDatabase({connection,baseline,provider,aclTrust}){
  const c=structuredClone(connection),b=structuredClone(baseline),p=structuredClone(provider),trust=structuredClone(aclTrust),started=Date.now();
  const env=cliEnv(c),targetSha=proofIdentity(c);
  // Refuse to connect before binding to the provider observation and receipt.
  stop(p?.providerReadPerformed===true&&p.productionDatabaseSha256===targetSha&&p.targetSha256===b?.targetSha256&&p.productionVersion===b.activeWorkerVersion&&p.productionBuildSha===b.sourceSha&&trust?.receiptSha256===b.receiptSha256&&trust.databaseTargetSha256===targetSha&&hex(trust.effectiveAclSha256),"unbound database read request");
  const call=(cmd,args)=>{try{return execFileSync(cmd,args,{env,timeout:45000,maxBuffer:32*1024*1024,stdio:["ignore","pipe","pipe"]});}catch{throw Error("ULC live database STOP: bounded read-only metadata command failed");}};
  const capture=()=>{
    const args=["--schema-only","--no-password","--lock-wait-timeout=10000","--format=plain"];
    const shapeDump=call("pg_dump",[...args,"--no-owner","--no-acl"]),ownerAclDump=call("pg_dump",args);
    let catalog;try{catalog=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(call("psql",["-X","--no-password","--quiet","--tuples-only","--no-align","--set=ON_ERROR_STOP=1","--command",QUERY])));}catch{throw Error("ULC live database STOP: catalog response invalid");}
    return {shapeDump,ownerAclDump,catalog};
  };
  const first=capture(),second=capture(),now=Date.now();
  stop(now>=started&&now-started<=180000,"database observation window exceeded");
  const proof=check({connection:c,baseline:b,provider:p,aclTrust:trust,first,second});
  const report={format:"ulc-release-live-database-v1",...proof,observedAt:new Date(now).toISOString(),databaseReadPerformed:true,baselineAuthenticated:false,allowsRelease:false,deploymentAuthorized:false};
  return freeze({...report,evidenceSha256:hash(report)});
}
