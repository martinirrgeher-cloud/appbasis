import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {buildSchemaDumpContract} from "./ulc-linz-schema-dump-contract.mjs";
import {inspectReleaseLiveDatabase,inspectReleaseBootstrapDatabase,observeReleaseBootstrapDatabase,inspectReleaseEffectiveAclFingerprint,observeReleaseLiveDatabase} from "./ulc-linz-release-live-database.mjs";
const dg=x=>x.repeat(64);
const roles=["neondb_owner","ulc_linz_application","ulc_linz_backup","ulc_linz_protected_retention","ulc_linz_security_log"];
const dump=(key,ddl)=>["--","-- PostgreSQL database dump","--","","\\restrict "+key,"",ddl,"","--","-- PostgreSQL database dump complete","--","","\\unrestrict "+key,"",""].join("\n");
function fixture(){
  const connection={host:"prod.example.invalid",database:"neondb",port:5432,user:roles[0],password:"fixture-secret",caFile:"/protected/ca.pem"};
  const catalog={database:"neondb",user:roles[0],readOnly:true,version:"170005",roles:roles.map(rolname=>({rolname,rolsuper:false,rolinherit:true,rolcreaterole:false,rolcreatedb:false,rolcanlogin:true,rolreplication:false,rolbypassrls:false,rolconnlimit:-1,rolvaliduntil:null})),memberships:[],roleSettings:[],rights:roles.flatMap(r=>[[r,"database","neondb",{CONNECT:true}],[r,"relation","[public, goal]",{SELECT:true,INSERT:r===roles[1]}]])};
  catalog.roleInventory=[...structuredClone(catalog.roles),{...catalog.roles[1],rolname:"fixture_outsider"},{...catalog.roles[1],rolname:"fixture_group",rolcanlogin:false}];
  const all=catalog.roleInventory.map(r=>r.rolname);catalog.membershipEdges=[];catalog.memberships=all.flatMap(a=>all.filter(b=>a!==b).map(b=>[a,b,false,false,false,false]));
  catalog.parameters=["session_replication_role"];catalog.parameterAcls=[];catalog.parameterRights=all.map(r=>[r,"session_replication_role",{"SET":false,"ALTER SYSTEM":false,"SET WITH GRANT OPTION":false,"ALTER SYSTEM WITH GRANT OPTION":false}]);
  const first={shapeDump:dump("A","CREATE TABLE public.goal (id integer);"),ownerAclDump:dump("B","ALTER TABLE public.goal OWNER TO neondb_owner;"),catalog};
  const second=structuredClone(first);second.shapeDump=second.shapeDump.replaceAll("restrict A","restrict C");
  const fp=inspectReleaseEffectiveAclFingerprint({connection,catalog});
  const baseline={receiptSha256:dg("a"),targetSha256:dg("b"),activeWorkerVersion:"fixture-version",sourceSha:"fixture-source",schema:{contract:buildSchemaDumpContract(first)}};
  const provider={targetSha256:baseline.targetSha256,productionDatabaseSha256:fp.databaseTargetSha256,productionVersion:baseline.activeWorkerVersion,productionBuildSha:baseline.sourceSha};
  return {connection,baseline,provider,aclTrust:{receiptSha256:baseline.receiptSha256,databaseTargetSha256:fp.databaseTargetSha256,effectiveAclSha256:fp.effectiveAclSha256,effectiveAclFormat:fp.effectiveAclFormat},first,second};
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
test("role membership into owner",()=>reject(f=>f.first.catalog.memberships.find(r=>r[0]===roles[1]&&r[1]===roles[0])[2]=true));
test("missing role",()=>reject(f=>f.first.catalog.roles.pop()));
test("missing effective matrix",()=>reject(f=>f.first.catalog.rights=[]));
test("non-read-only catalog",()=>reject(f=>f.first.catalog.readOnly=false));
test("wrong session user",()=>reject(f=>f.first.catalog.user=roles[1]));
test("real CLI refuses unbound production request before launching process",()=>{const f=fixture();assert.throws(()=>observeReleaseLiveDatabase(f),/unbound database read request/);});

const path=(c,a,b)=>c.memberships.find(r=>r[0]===a&&r[1]===b);
const parameter=(c,name)=>c.parameterRights.find(r=>r[0]===name&&r[1]==="session_replication_role")[2];
const both=(f,edit)=>{edit(f.first.catalog);edit(f.second.catalog);};
const repin=f=>{const pin=inspectReleaseEffectiveAclFingerprint({connection:f.connection,catalog:f.first.catalog});f.aclTrust={...f.aclTrust,...pin};};
test("legacy ACL v1 pin cannot authorize v2 catalog",()=>reject(f=>f.aclTrust.effectiveAclFormat="ulc-release-effective-acl-v1"));
test("inbound membership in existing outsider changes pin even with equal observations",()=>reject(f=>both(f,c=>{c.membershipEdges.push(["fixture_outsider",roles[2],roles[0],false,true,true]);path(c,"fixture_outsider",roles[2]).splice(2,4,true,true,true,false);} )));
test("option-only edge drift is detected against a nonempty protected pin",()=>{const f=fixture();both(f,c=>{c.membershipEdges.push([roles[1],"fixture_group",roles[0],false,false,false]);path(c,roles[1],"fixture_group")[2]=true;});repin(f);both(f,c=>{c.membershipEdges[0][5]=true;path(c,roles[1],"fixture_group")[4]=true;});assert.throws(()=>inspectReleaseLiveDatabase(f),/effective ACL differs from protected pin/);});
test("changed grantor is pinned even when effective paths are unchanged",()=>{const f=fixture();both(f,c=>{c.membershipEdges.push([roles[1],"fixture_group",roles[0],false,false,false]);path(c,roles[1],"fixture_group")[2]=true;});repin(f);both(f,c=>c.membershipEdges[0][2]="fixture_outsider");assert.throws(()=>inspectReleaseLiveDatabase(f),/effective ACL differs from protected pin/);});
test("effective SET parameter ACL drift detected even in two equal observations",()=>reject(f=>both(f,c=>{c.parameterAcls.push(["session_replication_role",[[roles[0],roles[1],"SET",false]]]);parameter(c,roles[1]).SET=true;})));
test("PUBLIC grant and ALTER SYSTEM grant-option drift detected",()=>reject(f=>both(f,c=>{c.parameterAcls.push(["session_replication_role",[[roles[0],null,"SET",false],[roles[0],roles[1],"ALTER SYSTEM",true]]]);for(const r of c.parameterRights)r[2].SET=true;parameter(c,roles[1])["ALTER SYSTEM"]=parameter(c,roles[1])["ALTER SYSTEM WITH GRANT OPTION"]=true;})));
test("incomplete reverse/effective role path matrix fails closed",()=>reject(f=>f.first.catalog.memberships.pop()));
test("duplicate role path fails closed",()=>reject(f=>f.first.catalog.memberships.push(f.first.catalog.memberships[0])));
test("missing parameter coverage for one existing role fails closed",()=>reject(f=>f.first.catalog.parameterRights.pop()));
test("missing single grant option field fails closed",()=>reject(f=>delete f.first.catalog.parameterRights[0][2]["SET WITH GRANT OPTION"]));
test("legacy catalog without new global fields fails closed",()=>reject(f=>delete f.first.catalog.roleInventory));

function bootstrapFixture(){const f=fixture();return {...f,anchor:{sourceSha:f.provider.productionBuildSha,activeWorkerVersion:f.provider.productionVersion,databaseTargetSha256:f.aclTrust.databaseTargetSha256}};}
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
