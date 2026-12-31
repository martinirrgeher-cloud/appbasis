import {test} from "node:test";
import assert from "node:assert/strict";
import {populateN4FixtureCatalog} from "./ulc-linz-release-live-catalog.fixture.mjs";
import {liveFailureDetail} from "./ulc-linz-release-live-diagnostics.mjs";
import {createHash} from "node:crypto";
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {buildSchemaDumpContract} from "./ulc-linz-schema-dump-contract.mjs";
import {RELEASE_LIVE_DATABASE_CATALOG_SQL,inspectReleaseLiveDatabase,inspectReleaseBootstrapDatabase,observeReleaseBootstrapDatabase,inspectReleaseEffectiveAclFingerprint,observeReleaseLiveDatabase} from "./ulc-linz-release-live-database.mjs";
const dg=x=>x.repeat(64);
const groups=["ulc_linz_security_event_ingest","ulc_linz_security_event_cleanup","ulc_linz_security_event_read"];
const logins=["fixture_security_writer","fixture_security_cleaner","fixture_security_reader"];
const roles=["neondb_owner","ulc_linz_application","ulc_linz_backup","ulc_linz_protected_retention",...groups,...logins];
const roleIdentity=name=>createHash("sha256").update(JSON.stringify({format:"ulc-release-db-role-v1",name})).digest("hex");
const securityRoleTrust={cleanupRoleSha256:roleIdentity(logins[1]),readRoleSha256:roleIdentity(logins[2])};
const dump=(key,ddl)=>["--","-- PostgreSQL database dump","--","","\\restrict "+key,"",ddl,"","--","-- PostgreSQL database dump complete","--","","\\unrestrict "+key,"",""].join("\n");
function fixture(){
  const connection={host:"prod.example.invalid",database:"neondb",port:5432,user:roles[0],password:"fixture-secret",caFile:"/protected/ca.pem"};
  const catalog={database:"neondb",user:roles[0],readOnly:true,version:"170005",roles:roles.map(rolname=>({rolname,rolsuper:false,rolinherit:true,rolcreaterole:false,rolcreatedb:false,rolcanlogin:!groups.includes(rolname),rolreplication:false,rolbypassrls:false,rolconnlimit:-1,rolvaliduntil:null})),memberships:[],roleSettings:[],rights:[]};
  populateN4FixtureCatalog(catalog,logins);
  catalog.roleInventory=[...structuredClone(catalog.roles),{...catalog.roles[1],rolname:"fixture_outsider"},{...catalog.roles[1],rolname:"fixture_group",rolcanlogin:false},{...catalog.roles[1],rolname:"fixture_superuser",rolsuper:true}];
  const all=catalog.roleInventory.map(r=>r.rolname);catalog.membershipEdges=logins.map((login,i)=>[login,groups[i],roles[0],false,true,true]);catalog.memberships=all.flatMap(a=>all.filter(b=>a!==b).map(b=>[a,b,...(logins.includes(a)&&groups[logins.indexOf(a)]===b?[true,true,true,false]:[false,false,false,false])]));
  catalog.parameters=["session_replication_role"];catalog.parameterAcls=[];catalog.parameterRights=all.map(r=>[r,"session_replication_role",{"SET":false,"ALTER SYSTEM":false,"SET WITH GRANT OPTION":false,"ALTER SYSTEM WITH GRANT OPTION":false}]);
  const first={shapeDump:dump("A","CREATE TABLE public.goal (id integer);"),ownerAclDump:dump("B","ALTER TABLE public.goal OWNER TO neondb_owner;"),catalog};
  const second=structuredClone(first);second.shapeDump=second.shapeDump.replaceAll("restrict A","restrict C");
  const fp=inspectReleaseEffectiveAclFingerprint({connection,catalog,securityRoleTrust});
  const baseline={receiptSha256:dg("a"),targetSha256:dg("b"),activeWorkerVersion:"fixture-version",sourceSha:"fixture-source",schema:{contract:buildSchemaDumpContract(first)}};
  const provider={targetSha256:baseline.targetSha256,productionDatabaseSha256:fp.databaseTargetSha256,productionVersion:baseline.activeWorkerVersion,productionBuildSha:baseline.sourceSha,productionApplicationRoleSha256:roleIdentity(roles[1]),productionSecurityRoleSha256:roleIdentity(logins[0])};
  return {connection,baseline,provider,aclTrust:{securityRoleTrust,receiptSha256:baseline.receiptSha256,databaseTargetSha256:fp.databaseTargetSha256,effectiveAclSha256:fp.effectiveAclSha256,effectiveAclFormat:fp.effectiveAclFormat},first,second};
}
const reject=edit=>{const f=fixture();edit(f);assert.throws(()=>inspectReleaseLiveDatabase(f));};
test("same catalog and DDL ignoring only restriction key; fixture never authenticates",()=>{const r=inspectReleaseLiveDatabase(fixture());assert.equal(r.databaseReadPerformed,false);assert.equal(r.baselineAuthenticated,false);assert.equal(r.allowsRelease,false);assert.equal(r.deploymentAuthorized,false);assert.ok(Object.isFrozen(r));assert.doesNotMatch(JSON.stringify(r),/fixture-secret|prod.example|goal/);});
test("foreign database host",()=>reject(f=>f.connection.host="other.example.invalid"));
test("foreign receipt ACL pin",()=>reject(f=>f.aclTrust.receiptSha256=dg("c")));
test("pooled origin refused",()=>reject(f=>f.connection.host="prod-pooler.example.invalid"));
test("foreign Worker version",()=>reject(f=>f.provider.productionVersion="foreign"));
test("schema change",()=>reject(f=>f.second.shapeDump=f.second.shapeDump.replace("integer","text")));
test("owner ACL DDL change",()=>reject(f=>f.second.ownerAclDump=f.second.ownerAclDump.replace("neondb_owner","other_role")));
test("matching observations cannot override signed DDL",()=>reject(f=>{f.first.shapeDump=f.first.shapeDump.replace("integer","text");f.second.shapeDump=f.second.shapeDump.replace("integer","text");}));
test("effective ACL drift",()=>reject(f=>f.second.catalog.rights[1][3].INSERT=true));
test("consistent but unapproved effective ACL",()=>reject(f=>{f.first.catalog.rights[1][3].INSERT=true;f.second.catalog.rights[1][3].INSERT=true;}));
test("role bypass RLS",()=>reject(f=>f.first.catalog.roles[1].rolbypassrls=f.first.catalog.roleInventory[1].rolbypassrls=true));
test("role membership into owner",()=>bootstrapReject(f=>both(f,c=>path(c,roles[1],roles[0])[2]=true),"UNSAFE_OWNER_MEMBERSHIP"));
test("missing role",()=>reject(f=>f.first.catalog.roles.pop()));
test("missing effective matrix",()=>reject(f=>f.first.catalog.rights=[]));
test("missing/duplicate security role privilege records or missing field fail closed",()=>{
 for(const [edit,code] of [
  [c=>c.rights.splice(c.rights.findIndex(r=>r[0]===logins[0]&&r[1]==="relation"),1),"MISSING_ROLE_PRIVILEGE_COVERAGE"],
  [c=>c.rights.push(c.rights.find(r=>r[0]===groups[0]&&r[1]==="relation")),"MALFORMED_EFFECTIVE_PRIVILEGE_MATRIX"],
  [c=>delete c.rights.find(r=>r[0]===logins[0]&&r[1]==="relation")[3].INSERT,"MALFORMED_EFFECTIVE_PRIVILEGE_MATRIX"]
 ])bootstrapReject(f=>both(f,edit),code);
});
test("non-read-only catalog",()=>reject(f=>f.first.catalog.readOnly=false));
test("wrong session user",()=>reject(f=>f.first.catalog.user=roles[1]));
test("real CLI refuses unbound production request before launching process",()=>{const f=fixture();assert.throws(()=>observeReleaseLiveDatabase(f),/unbound database read request/);});

const path=(c,a,b)=>c.memberships.find(r=>r[0]===a&&r[1]===b);
const parameter=(c,name)=>c.parameterRights.find(r=>r[0]===name&&r[1]==="session_replication_role")[2];
const both=(f,edit)=>{edit(f.first.catalog);edit(f.second.catalog);};
const repin=f=>{const pin=inspectReleaseEffectiveAclFingerprint({connection:f.connection,catalog:f.first.catalog,securityRoleTrust});f.aclTrust={...f.aclTrust,...pin};};
test("legacy ACL v1/v2/v3 pins cannot authorize v4 catalog",()=>{for(const v of [1,2,3])reject(f=>f.aclTrust.effectiveAclFormat="ulc-release-effective-acl-v"+v);});
test("actual security groups and distinct credential-specific logins are covered",()=>{
 const f=fixture(),r=inspectReleaseLiveDatabase(f);
 assert.equal(r.effectiveAclFormat,"ulc-release-effective-acl-v4");
 assert.doesNotMatch(JSON.stringify(r),/fixture_security|security_event_ingest/);
});
test("security group LOGIN and privileged security login fail closed during stable bootstrap",()=>{
 for(const [name,flag] of [[groups[0],"rolcanlogin"],[logins[1],"rolbypassrls"]])bootstrapReject(f=>both(f,c=>{
  for(const rows of [c.roles,c.roleInventory])rows.find(r=>r.rolname===name)[flag]=true;
 }),"PRIVILEGED_APPLICATION_ROLE");
});
test("missing, duplicate, wrong option or cross-group login bindings rejected in stable bootstrap",()=>{
 for(const [edit,code] of [
  [c=>c.membershipEdges.shift(),"INVALID_SECURITY_GROUP_MEMBERSHIP"],
  [c=>c.membershipEdges.push([...c.membershipEdges[0].slice(0,2),"fixture_outsider",false,true,true]),"INVALID_SECURITY_GROUP_MEMBERSHIP"],
  [c=>c.membershipEdges[0][3]=true,"INVALID_SECURITY_LOGIN_MEMBERSHIP"],
  [c=>c.membershipEdges[0][4]=false,"INVALID_SECURITY_LOGIN_MEMBERSHIP"],
  [c=>c.membershipEdges[0][5]=false,"INVALID_SECURITY_LOGIN_MEMBERSHIP"],
  [c=>edge(c,logins[0],groups[1]),"INVALID_SECURITY_GROUP_MEMBERSHIP"],
  [c=>path(c,logins[0],groups[1])[2]=true,"UNSAFE_CROSS_ROLE_MEMBERSHIP"],
  [c=>path(c,logins[0],groups[0])[3]=false,"INVALID_SECURITY_LOGIN_MEMBERSHIP"]
 ])bootstrapReject(f=>both(f,edit),code);
});
test("actual provider application and ingest identities cannot be substituted",()=>{
 bootstrapReject(f=>f.provider.productionApplicationRoleSha256=roleIdentity(roles[2]),"SECURITY_LOGIN_DIFFERS_FROM_PROVIDER_ORIGIN");
 bootstrapReject(f=>f.provider.productionSecurityRoleSha256=roleIdentity(logins[2]),"SECURITY_LOGIN_DIFFERS_FROM_PROVIDER_ORIGIN");
 bootstrapReject(f=>delete f.provider.productionSecurityRoleSha256,"SECURITY_LOGIN_DIFFERS_FROM_PROVIDER_ORIGIN");
});
test("security login and group object grants are independently fingerprinted",()=>{
 for(const name of [logins[0],groups[0]])reject(f=>both(f,c=>c.rights.find(r=>r[0]===name&&r[1]==="relation")[3].INSERT=true));
});
test("inbound membership in existing outsider changes pin even with equal observations",()=>reject(f=>both(f,c=>{c.membershipEdges.push(["fixture_outsider",roles[2],roles[0],false,true,true]);path(c,"fixture_outsider",roles[2]).splice(2,4,true,true,true,false);} )));
test("option-only edge drift is detected against a nonempty protected pin",()=>{const f=fixture();both(f,c=>{c.membershipEdges.push(["fixture_outsider","fixture_group",roles[0],false,false,false]);path(c,"fixture_outsider","fixture_group")[2]=true;});repin(f);both(f,c=>{c.membershipEdges.at(-1)[5]=true;path(c,"fixture_outsider","fixture_group")[4]=true;});assert.throws(()=>inspectReleaseLiveDatabase(f),/effective ACL differs from protected pin/);});
test("changed grantor is pinned even when effective paths are unchanged",()=>{const f=fixture();both(f,c=>{c.membershipEdges.push(["fixture_outsider","fixture_group",roles[0],false,false,false]);path(c,"fixture_outsider","fixture_group")[2]=true;});repin(f);both(f,c=>c.membershipEdges.at(-1)[2]="fixture_outsider");assert.throws(()=>inspectReleaseLiveDatabase(f),/effective ACL differs from protected pin/);});
test("effective SET parameter ACL drift detected even in two equal observations",()=>reject(f=>both(f,c=>{c.parameterAcls.push(["session_replication_role",[[roles[0],roles[1],"SET",false]]]);parameter(c,roles[1]).SET=true;})));
test("PUBLIC grant and ALTER SYSTEM grant-option drift detected",()=>reject(f=>both(f,c=>{c.parameterAcls.push(["session_replication_role",[[roles[0],null,"SET",false],[roles[0],roles[1],"ALTER SYSTEM",true]]]);for(const r of c.parameterRights)r[2].SET=true;parameter(c,roles[1])["ALTER SYSTEM"]=parameter(c,roles[1])["ALTER SYSTEM WITH GRANT OPTION"]=true;})));
test("incomplete reverse/effective role path matrix fails closed",()=>reject(f=>f.first.catalog.memberships.pop()));
test("duplicate role path fails closed",()=>reject(f=>f.first.catalog.memberships.push(f.first.catalog.memberships[0])));
test("missing parameter coverage for one existing role fails closed",()=>reject(f=>f.first.catalog.parameterRights.pop()));
test("missing single grant option field fails closed",()=>reject(f=>delete f.first.catalog.parameterRights[0][2]["SET WITH GRANT OPTION"]));
test("legacy catalog without new global fields fails closed",()=>reject(f=>delete f.first.catalog.roleInventory));

function bootstrapFixture(){const f=fixture();return {...f,anchor:{sourceSha:f.provider.productionBuildSha,activeWorkerVersion:f.provider.productionVersion,databaseTargetSha256:f.aclTrust.databaseTargetSha256,securityRoleTrust:structuredClone(securityRoleTrust)}};}

const bootstrapReject=(edit,code)=>{
  const f=bootstrapFixture();edit(f);
  assert.throws(()=>inspectReleaseBootstrapDatabase(f),e=>liveFailureDetail(e)==="MEASUREMENT_1:ACL:"+code);
};
const edge=(c,member,target,grantor=roles[0],options=[false,true,true],flags=[true,true,true,false])=>{
  c.membershipEdges.push([member,target,grantor,...options]);path(c,member,target).splice(2,4,...flags);
};
const m5Table="ulc_linz_security_event_log",m5Seq=m5Table+"_id_seq",m5Routine="appbasis_ulc_linz_purge_expired_security_events";
const m5Rights=(c,role,kind,parts)=>c.rights.find(r=>r[0]===role&&r[1]===kind&&r[2]===JSON.stringify(parts))[3];
test("M5 rejects non-standalone or nonpersistent log structure before any reference is emitted",()=>{
 for(const structure of [
  undefined,[],[["r","p",false,false,false,false],["r","p",false,false,false,false]],
  [["p","p",false,false,true,false]], // partitioned parent
  [["r","p",true,true,false,false]], // partition of another relation
  [["r","p",false,false,true,false]], // ordinary inheritance parent
  [["r","p",false,true,false,false]], // ordinary inheritance child
  [["r","p",false,false,false,true]], // external rewrite/view depends on log
  [["r","u",false,false,false,false]], // unlogged is not durable M5 storage
  [["v","p",false,false,false,false]], // same-name replacement
  [["r","p",false,false,"false",false]], // malformed catalog
 ])bootstrapReject(f=>both(f,c=>c.protectedLogStructure=structure),"M5_PROTECTED_LOG_STRUCTURE");
});
test("M5 operational login cannot seed a reference without effective CONNECT and public USAGE",()=>{
 for(const role of [...roles.slice(1,4),...logins]){
  bootstrapReject(f=>both(f,c=>c.rights.find(r=>r[0]===role&&r[1]==="database"&&r[2]==="neondb")[3].CONNECT=false),"M5_OPERATIONAL_DATABASE_CONNECT_REQUIRED");
  bootstrapReject(f=>both(f,c=>c.rights.find(r=>r[0]===role&&r[1]==="schema"&&r[2]==="public")[3].USAGE=false),"M5_OPERATIONAL_SCHEMA_USAGE_REQUIRED");
 }
 // Neither an omitted public schema nor equal incomplete measurements can pass.
 bootstrapReject(f=>both(f,c=>{
   c.objectInventory=c.objectInventory.filter(r=>!(r[0]==="schema"&&r[1]==="public"));
   c.rights=c.rights.filter(r=>!(r[1]==="schema"&&r[2]==="public"));
 }),"M5_OPERATIONAL_SCHEMA_USAGE_REQUIRED");
});
test("ordinary expansion outside the protected log remains generic",()=>{
 const f=bootstrapFixture();both(f,c=>{
  const name=JSON.stringify(["public","future_partition"]),source=JSON.stringify(["public","goal"]);
  c.objectInventory.push(["relation",name]);
  c.rights.push(...c.rights.filter(r=>r[1]==="relation"&&r[2]===source).map(r=>[r[0],r[1],name,{...r[3]}]));
 });
 const r=inspectReleaseBootstrapDatabase(f);
 assert.notEqual(r.effectiveAclSha256,f.aclTrust.effectiveAclSha256);
 assert.equal(r.referenceValuesApproved,false);
});
test("M5 first reference rejects stable unauthorized, missing, delegated or duplicate direct grants including outsider and PUBLIC",()=>{
 for(const edit of [
  c=>c.protectedGrants.push(["table",m5Table,null,roles[1],"SELECT",false,roles[0]]),
  c=>c.protectedGrants.push(["table",m5Table,null,"fixture_outsider","SELECT",false,roles[0]]),
  c=>c.protectedGrants.push(["function",m5Routine,null,null,"EXECUTE",false,roles[0]]),
  c=>c.protectedGrants.push(["column",m5Table,"recorded_at",groups[0],"INSERT",false,roles[0]]),
  c=>c.protectedGrants.splice(c.protectedGrants.findIndex(r=>r[0]==="sequence"&&r[3]===groups[0]),1),
  c=>c.protectedGrants.find(r=>r[0]==="function")[5]=true,
  c=>c.protectedGrants[0][6]="fixture_superuser",
  c=>c.protectedGrants.push([...c.protectedGrants[0]]),
 ])bootstrapReject(f=>both(f,edit),"M5_DIRECT_PROTECTED_GRANT_BOUNDARY");
});
test("M5 first reference checks exact effective rights independently of direct-grant list",()=>{
 for(const [role,kind,parts,priv,allowed] of [
  [roles[1],"relation",["public",m5Table],"SELECT",true],
  [roles[3],"column",["public",m5Table,"target_id"],"SELECT",true],
  [groups[0],"column",["public",m5Table,"recorded_at"],"INSERT",true],
  [logins[0],"column",["public",m5Table,"id"],"INSERT",true],
  [logins[0],"column",["public",m5Table,"schema_version"],"INSERT",false],
  [groups[0],"sequence",["public",m5Seq],"USAGE",false],
  [logins[0],"sequence",["public",m5Seq],"USAGE WITH GRANT OPTION",true],
  [groups[1],"routine",["public",m5Routine,""],"EXECUTE",false],
  [logins[1],"column",["public",m5Table,"target_id"],"SELECT",true],
  [logins[2],"relation",["public",m5Table],"SELECT",false],
  [roles[2],"sequence",["public",m5Seq],"SELECT",false],
 ])bootstrapReject(f=>both(f,c=>m5Rights(c,role,kind,parts)[priv]=allowed),"M5_EFFECTIVE_PROTECTED_PRIVILEGE_BOUNDARY");
});
test("M5 required recorded_at inventory cannot disappear consistently",()=>{
 bootstrapReject(f=>both(f,c=>{
  const key=JSON.stringify(["public",m5Table,"recorded_at"]);
  c.objectInventory=c.objectInventory.filter(r=>r[1]!==key);
  c.rights=c.rights.filter(r=>r[2]!==key);
 }),"M5_REQUIRED_PROTECTED_COLUMN_INVENTORY");
});
test("new security-log columns generically inherit only whole-table read privileges",()=>{
 const f=bootstrapFixture();both(f,c=>{
  const previous=JSON.stringify(["public",m5Table,"recorded_at"]),next=JSON.stringify(["public",m5Table,"future_field"]);
  c.objectInventory.push(["column",next]);
  c.rights.push(...c.rights.filter(r=>r[2]===previous).map(r=>[r[0],r[1],next,{...r[3]}]));
 });
 const r=inspectReleaseBootstrapDatabase(f);assert.equal(r.referenceValuesApproved,false);
 assert.notEqual(r.effectiveAclSha256,f.aclTrust.effectiveAclSha256);
 both(f,c=>m5Rights(c,logins[0],"column",["public",m5Table,"future_field"]).INSERT=true);
 assert.throws(()=>inspectReleaseBootstrapDatabase(f),e=>liveFailureDetail(e)==="MEASUREMENT_1:ACL:M5_EFFECTIVE_PROTECTED_PRIVILEGE_BOUNDARY");
});
test("M5 owner must own exactly the protected table, sequence and purge function",()=>{
  bootstrapReject(f=>both(f,c=>c.protectedObjectOwners[0][2]="fixture_outsider"),"INVALID_PROTECTED_OBJECT_OWNERSHIP");
  bootstrapReject(f=>both(f,c=>c.protectedObjectOwners.pop()),"INVALID_PROTECTED_OBJECT_OWNERSHIP");
});
test("M5 creator back-reference is accepted only with one superuser grant, ADMIN only",()=>{
  const f=bootstrapFixture();both(f,c=>edge(c,roles[0],groups[0],"fixture_superuser",[true,false,false],[true,false,false,true]));
  assert.equal(inspectReleaseBootstrapDatabase(f).referenceValuesApproved,false);
  for(const [grantor,options] of [[roles[0],[true,false,false]],["fixture_superuser",[false,false,false]],["fixture_superuser",[true,true,false]],["fixture_superuser",[true,false,true]]])
   bootstrapReject(f=>both(f,c=>edge(c,roles[0],groups[0],grantor,options,[true,options[1],options[2],options[0]])),"INVALID_PROTECTED_OWNER_MEMBERSHIP");
  bootstrapReject(f=>both(f,c=>{edge(c,roles[0],groups[0],"fixture_superuser",[true,false,false],[true,false,false,true]);c.roleInventory.push({...c.roleInventory.at(-1),rolname:"fixture_second_super"});const all=c.roleInventory.map(r=>r.rolname);for(const n of all.filter(n=>n!=="fixture_second_super")){c.memberships.push(["fixture_second_super",n,true,true,true,true],[n,"fixture_second_super",false,false,false,false]);}c.membershipEdges.push([roles[0],groups[0],"fixture_second_super",true,false,false]);}),"INVALID_PROTECTED_OWNER_MEMBERSHIP");
});
test("protected boundary rejects both incoming and outgoing edges and effective paths with no valid direct edge",()=>{
 for(const [a,b] of [[groups[0],"fixture_group"],["fixture_outsider",logins[0]],[roles[2],"fixture_group"],["fixture_outsider",roles[2]]])
  bootstrapReject(f=>both(f,c=>edge(c,a,b)),"UNSAFE_CROSS_ROLE_MEMBERSHIP");
 bootstrapReject(f=>both(f,c=>path(c,"fixture_outsider",logins[0]).splice(2,4,true,true,true,false)),"UNSAFE_CROSS_ROLE_MEMBERSHIP");
});
test("verified owner rejects explicit incoming grants and all non-superuser effective paths at bootstrap",()=>{
 for(const member of ["fixture_outsider","fixture_group","fixture_superuser",roles[1]])
  bootstrapReject(f=>both(f,c=>edge(c,member,roles[0],"fixture_superuser")),"UNSAFE_OWNER_MEMBERSHIP");
 for(const flags of [[true,false,false,false],[true,true,false,false],[true,false,true,false],[true,false,false,true]])
  bootstrapReject(f=>both(f,c=>path(c,"fixture_outsider",roles[0]).splice(2,4,...flags)),"UNSAFE_OWNER_MEMBERSHIP");
 bootstrapReject(f=>both(f,c=>{edge(c,"fixture_outsider","fixture_group");edge(c,"fixture_group",roles[0],"fixture_superuser");path(c,"fixture_outsider",roles[0]).splice(2,4,true,true,true,false);}),"UNSAFE_OWNER_MEMBERSHIP");
});
test("implicit superuser access and outbound owner provider edges are not inbound grants",()=>{
 const f=bootstrapFixture();both(f,c=>{
  path(c,"fixture_superuser",roles[0]).splice(2,4,true,true,true,true);
  edge(c,roles[0],"fixture_group","fixture_superuser");
 });
 assert.equal(inspectReleaseBootstrapDatabase(f).referenceValuesApproved,false);
});
test("cleanup/read swap with identical observations fails independent identity pin",()=>{
 bootstrapReject(f=>{[f.anchor.securityRoleTrust.cleanupRoleSha256,f.anchor.securityRoleTrust.readRoleSha256]=[f.anchor.securityRoleTrust.readRoleSha256,f.anchor.securityRoleTrust.cleanupRoleSha256];},"SECURITY_LOGIN_DIFFERS_FROM_INDEPENDENT_IDENTITY_PIN");
 // Swap the actual two login-to-group edges, including effective paths.
 bootstrapReject(f=>both(f,c=>{for(const r of c.membershipEdges){if(r[0]===logins[1])r[1]=groups[2];else if(r[0]===logins[2])r[1]=groups[1];}
  for(const i of [1,2]){path(c,logins[i],groups[i]).splice(2,4,false,false,false,false);path(c,logins[i],groups[i===1?2:1]).splice(2,4,true,true,true,false);}
 }),"SECURITY_LOGIN_DIFFERS_FROM_INDEPENDENT_IDENTITY_PIN");
 bootstrapReject(f=>delete f.anchor.securityRoleTrust,"MISSING_INDEPENDENT_SECURITY_LOGIN_IDENTITY_PINS");
});
test("role trust JSON key order does not change the ACL pin",()=>{
 const f=bootstrapFixture(),a=inspectReleaseBootstrapDatabase(f);
 f.anchor.securityRoleTrust={readRoleSha256:securityRoleTrust.readRoleSha256,cleanupRoleSha256:securityRoleTrust.cleanupRoleSha256};
 assert.equal(inspectReleaseBootstrapDatabase(f).effectiveAclSha256,a.effectiveAclSha256);
});
test("common privilege field or common object omission cannot seed an ACL reference",()=>{
 bootstrapReject(f=>both(f,c=>{for(const r of c.rights.filter(r=>r[1]==="relation"))delete r[3]["SELECT WITH GRANT OPTION"];}),"MALFORMED_EFFECTIVE_PRIVILEGE_MATRIX");
 bootstrapReject(f=>both(f,c=>{c.rights=c.rights.filter(r=>r[1]!=="sequence");}),"MISSING_ROLE_PRIVILEGE_COVERAGE");
 bootstrapReject(f=>both(f,c=>{c.objectInventory=c.objectInventory.filter(r=>r[0]!=="routine");c.rights=c.rights.filter(r=>r[1]!=="routine");}),"INVALID_CATALOG_OBJECT_INVENTORY");
});

test("bootstrap stable schema/ACL candidates do not approve arbitrary observed grants",()=>{const f=bootstrapFixture(),r=inspectReleaseBootstrapDatabase(f);assert.equal(r.effectiveAclSha256,f.aclTrust.effectiveAclSha256);assert.equal(r.referenceValuesApproved,false);assert.equal(r.databaseReadPerformed,false);assert.equal(r.allowsRelease,false);f.first.catalog.rights[1][3].INSERT=true;f.second.catalog.rights[1][3].INSERT=true;const changed=inspectReleaseBootstrapDatabase(f);assert.notEqual(changed.effectiveAclSha256,r.effectiveAclSha256);assert.equal(changed.referenceValuesApproved,false);});
test("bootstrap refuses target mismatch, schema/ACL drift and unsafe role",()=>{for(const edit of [f=>f.anchor.databaseTargetSha256=dg("f"),f=>f.second.shapeDump=f.second.shapeDump.replace("integer","text"),f=>f.second.catalog.rights[1][3].INSERT=true,f=>f.first.catalog.roles[1].rolbypassrls=f.first.catalog.roleInventory[1].rolbypassrls=true]){const f=bootstrapFixture();edit(f);assert.throws(()=>inspectReleaseBootstrapDatabase(f),/STOP/);}});
test("bootstrap real CLI refuses fabricated provider flag before launching commands",()=>{const f=bootstrapFixture();assert.throws(()=>observeReleaseBootstrapDatabase(f),/unbound bootstrap database read request/);});

test("bootstrap fixed native CLI boundary with synthetic executables: two measurements, restricted arguments, no secret output",t=>{
 const f=bootstrapFixture(),dir=mkdtempSync(join(tmpdir(),"ulc-n4-bootstrap-cli-")),old=process.env.PATH;
 t.after(()=>{process.env.PATH=old;rmSync(dir,{recursive:true,force:true});});
 const calls=join(dir,"calls"),catalog=join(dir,"catalog"),shape=join(dir,"shape"),acl=join(dir,"acl");
 writeFileSync(catalog,JSON.stringify(f.first.catalog));writeFileSync(shape,f.first.shapeDump);writeFileSync(acl,f.first.ownerAclDump);
 const entry=`#!${process.execPath}
const fs=require("node:fs"),args=process.argv.slice(2),cmd=require("node:path").basename(process.argv[1]);
if(process.env.PGSSLMODE!=="verify-full"||!process.env.PGOPTIONS.includes("default_transaction_read_only=on")||process.env.GH_TOKEN||process.env.CLOUDFLARE_API_TOKEN)process.exit(3);
fs.appendFileSync(${JSON.stringify(calls)},JSON.stringify({cmd,args})+"\\n");
if(cmd==="psql"){if(!args.includes("--set=ON_ERROR_STOP=1")||!args.at(-1).includes("REPEATABLE READ READ ONLY"))process.exit(4);process.stdout.write(fs.readFileSync(${JSON.stringify(catalog)}));}
else{if(!args.includes("--schema-only")||!args.includes("--no-password"))process.exit(5);process.stdout.write(fs.readFileSync(args.includes("--no-acl")?${JSON.stringify(shape)}:${JSON.stringify(acl)}));}
`;
 for(const cmd of ["pg_dump","psql"])writeFileSync(join(dir,cmd),entry,{mode:0o700});
 process.env.PATH=dir+":"+old;
 f.provider.providerReadPerformed=true;
 const r=observeReleaseBootstrapDatabase(f),rows=readFileSync(calls,"utf8").trim().split("\n").map(JSON.parse);
 assert.deepEqual(rows.map(x=>x.cmd),["pg_dump","pg_dump","psql","pg_dump","pg_dump","psql"]);
 assert.equal(r.databaseReadPerformed,true);assert.equal(r.referenceValuesApproved,false);assert.equal(r.effectiveAclSha256,f.aclTrust.effectiveAclSha256);
 assert.doesNotMatch(JSON.stringify(r),/fixture-secret|prod.example|goal/);
 assert.doesNotMatch(JSON.stringify(rows),/fixture-secret/);
});

test("native command error classification is fixed and discards all raw output",async()=>{
 const {cliFailure,liveFailureDetail,inLiveScope}=await import("./ulc-linz-release-live-diagnostics.mjs");
 const {safeFailure}=await import("./ulc-linz-release-live-runner.mjs");
 const cases=[
  [{code:"ETIMEDOUT"},"CLI_TIMEOUT"],
  [{code:"ENOBUFS"},"CLI_OUTPUT_LIMIT"],
  [{code:"ENOENT"},"CLI_START"],
  [{stderr:Buffer.from("pg_dump: error: connection to server at fixture-secret failed: SSL error: certificate verify failed")},"CLI_TLS"],
  [{stderr:"channel binding required but not supported by server fixture-secret"},"CLI_CHANNEL_BINDING"],
  [{stderr:"FATAL: password authentication failed for fixture-secret"},"CLI_AUTH"],
  [{stderr:"ERROR:  42501: permission denied for fixture-private"},"CLI_PERMISSION"],
  [{stderr:"ERROR:  57014: canceling statement due to statement timeout"},"CLI_TIMEOUT"],
  [{stderr:"connection refused fixture-private"},"CLI_CONNECTION"],
  [{stderr:"ERROR:  42703: fixture-private"},"CLI_SQL"],
  [{stderr:"fixture-private unknown native error",stdout:"fixture-secret"},"CLI_EXIT"]
 ];
 for(const [raw,code] of cases){
  const e=cliFailure(raw);assert.equal(liveFailureDetail(e),code);
  assert.throws(()=>inLiveScope("CATALOG",()=>{throw e;}),err=>safeFailure("LIVE",err)==="ULC_N4_LIVE_PREFLIGHT_STOP:LIVE:CATALOG:"+code);
 }
 assert.equal(safeFailure("LIVE",new Error("CLI_AUTH fixture-secret")),"ULC_N4_LIVE_PREFLIGHT_STOP:LIVE:UNCLASSIFIED");
 assert.equal(safeFailure("fixture-private",new Error("fixture-secret")),"ULC_N4_LIVE_PREFLIGHT_STOP:UNCLASSIFIED");
});

test("database failure is attributed to exact measurement, operation, schema or ACL",async t=>{
 const {liveFailureDetail}=await import("./ulc-linz-release-live-diagnostics.mjs");
 const f=bootstrapFixture(),dir=mkdtempSync(join(tmpdir(),"n4-native-diagnostics-")),old=process.env.PATH;
 t.after(()=>{process.env.PATH=old;rmSync(dir,{recursive:true,force:true});});
 const count=join(dir,"count"),catalog=join(dir,"catalog"),shape=join(dir,"shape"),acl=join(dir,"acl"),mode=join(dir,"mode");
 writeFileSync(catalog,JSON.stringify(f.first.catalog));writeFileSync(shape,f.first.shapeDump);writeFileSync(acl,f.first.ownerAclDump);
 const entry=`#!${process.execPath}
const fs=require("node:fs"),args=process.argv.slice(2),cmd=require("node:path").basename(process.argv[1]);
if(process.env.PGCHANNELBINDING!=="require"||process.env.PGSSLMODE!=="verify-full")process.exit(8);
const file=${JSON.stringify(count)},n=Number(fs.readFileSync(file,"utf8"))+1;fs.writeFileSync(file,String(n));
const [fail,type]=fs.readFileSync(${JSON.stringify(mode)},"utf8").split(":");
if(n===Number(fail)&&type==="permission"){process.stderr.write("ERROR: 42501: permission denied for fixture-private");process.exit(1);}
if(n===Number(fail)&&type==="json"){process.stdout.write("fixture-private");process.exit(0);}
process.stdout.write(fs.readFileSync(cmd==="psql"?${JSON.stringify(catalog)}:args.includes("--no-acl")?${JSON.stringify(shape)}:${JSON.stringify(acl)}));
`;
 for(const cmd of ["pg_dump","psql"])writeFileSync(join(dir,cmd),entry,{mode:0o700});
 process.env.PATH=dir+":"+old;f.provider.providerReadPerformed=true;
 for(let n=1;n<=6;n++){
  writeFileSync(count,"0");writeFileSync(mode,n+":permission");
  const expected="MEASUREMENT_"+(n<=3?1:2)+":"+["SHAPE_DUMP","OWNER_ACL_DUMP","CATALOG"][(n-1)%3]+":CLI_PERMISSION";
  assert.throws(()=>observeReleaseBootstrapDatabase(f),e=>liveFailureDetail(e)===expected);
 }
 writeFileSync(count,"0");writeFileSync(mode,"3:json");
 assert.throws(()=>observeReleaseBootstrapDatabase(f),e=>liveFailureDetail(e)==="MEASUREMENT_1:CATALOG:CATALOG_JSON");
 const badSchema=bootstrapFixture();badSchema.first.shapeDump="fixture-private";
 assert.throws(()=>inspectReleaseBootstrapDatabase(badSchema),e=>liveFailureDetail(e)==="MEASUREMENT_1:SCHEMA:SCHEMA_DUMP_INVALID");
 const badAcl=bootstrapFixture();badAcl.second.catalog.roles.pop();
 assert.throws(()=>inspectReleaseBootstrapDatabase(badAcl),e=>liveFailureDetail(e)==="MEASUREMENT_2:ACL:INCOMPLETE_READ_ONLY_CATALOG_EVIDENCE");
});

test("both SQL inventories keep composite object identities as unbounded text",()=>{
  const sql=RELEASE_LIVE_DATABASE_CATALOG_SQL;
  assert.equal((sql.match(/current_database\(\)::text AS name/g)||[]).length,2);
  assert.match(sql,/SELECT 'schema',n\.nspname::text FROM pg_catalog\.pg_namespace/);
  assert.match(sql,/SELECT s\.rolname,'schema',n\.nspname::text,p\.priv/);
});
