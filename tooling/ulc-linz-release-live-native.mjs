/** Native N4 regression, only a new disposable Docker database with synthetic
 * roles/data. No provider, existing database, protected input or migration.
 * Runs on the existing CI PostgreSQL job, with the exact production client
 * wrapper and digest. No external ports or user-supplied connection values.
 */
import assert from "node:assert/strict";
import {createHash,randomBytes} from "node:crypto";
import {execFileSync} from "node:child_process";
import {mkdtempSync,writeFileSync,mkdirSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {setTimeout as delay} from "node:timers/promises";
import {clientWrapper,N4_CLIENT_IMAGE,safeFailure} from "./ulc-linz-release-live-runner.mjs";
import {observeReleaseBootstrapDatabase,observeReleaseLiveDatabase,inspectReleaseEffectiveAclFingerprint,RELEASE_LIVE_DATABASE_CATALOG_SQL as catalogQuery} from "./ulc-linz-release-live-database.mjs";
import {cliFailure} from "./ulc-linz-release-live-diagnostics.mjs";
import {observeReleaseBootstrap} from "./ulc-linz-release-live-target.mjs";
import {runIsolatedCatalogRegression} from "./ulc-linz-release-live-database.isolated.mjs";

const hash=x=>createHash("sha256").update(JSON.stringify(x)).digest("hex");
const dir=mkdtempSync(join(tmpdir(),"n4-native-ci-")),name="n4-native-ci-"+randomBytes(8).toString("hex"),runId=String(process.pid);
const dockerEnv={PATH:"/usr/bin:/bin",HOME:dir,LC_ALL:"C"};
const docker=(args,{input,timeout=120000,maxBuffer=4*1024*1024}={})=>execFileSync("/usr/bin/docker",args,{env:dockerEnv,input,timeout,maxBuffer,stdio:[input===undefined?"ignore":"pipe","pipe","pipe"]}).toString().trim();
const openssl=args=>execFileSync("/usr/bin/openssl",args,{env:dockerEnv,stdio:"ignore",timeout:30000});
const password="fixture-only-native-N4";
const ca=join(dir,"ca.pem"),key=join(dir,"ca.key"),server=join(dir,"server.pem"),serverKey=join(dir,"server.key"),csr=join(dir,"server.csr"),ext=join(dir,"server.ext"),wrongCa=join(dir,"wrong.pem"),bin=join(dir,"bin");
let stage="START",started=false,detail="";
const prevPath=process.env.PATH;
const checkSql=(sql,maxBuffer)=>docker(["exec","-i",name,"psql","-X","-U","postgres","-d","neondb","-v","ON_ERROR_STOP=1","-qAt"],{input:sql,timeout:30000,maxBuffer});
// Independent M5 fixture grants reused for a correctly granted partition
// parent in the negative structural test; no policy-derived expected data.
const m5TableGrants=`GRANT INSERT(schema_version,app_id,category,event_type,occurred_at,actor_principal_id,organization_id,action,target_type,target_id,operation,http_status,error_code,reason_code,retained_until) ON public.ulc_linz_security_event_log TO ulc_linz_security_event_ingest;
GRANT SELECT(retained_until) ON public.ulc_linz_security_event_log TO ulc_linz_security_event_cleanup;
GRANT SELECT ON public.ulc_linz_security_event_log TO ulc_linz_security_event_read,ulc_linz_backup;`;
try{
  assert.deepEqual(process.argv.slice(2),["--isolated-ci"]);
  assert.equal(process.env.GITHUB_ACTIONS,"true","existing GitHub CI only");
  assert.ok(process.getuid()>0,"non-root hosted runner required");
  stage="IMAGE";
  docker(["pull",N4_CLIENT_IMAGE]);
  stage="SERVER";started=true;
  docker(["run","--rm","-d","--name",name,"--network","bridge","-e","POSTGRES_DB=neondb","-e","POSTGRES_PASSWORD=fixture-only-server","-e","POSTGRES_INITDB_ARGS=--auth-host=scram-sha-256",N4_CLIENT_IMAGE]);
  let ready=false;
  for(let i=0;i<60;i++){
    try{if(docker(["exec",name,"pg_isready","-h","127.0.0.1","-U","postgres","-d","neondb"],{timeout:5000}).includes("accepting connections")){ready=true;break;}}catch{}
    await delay(1000);
  }
  assert.ok(ready,"native isolated server not ready");
  const host=docker(["inspect","--format","{{(index .NetworkSettings.Networks \"bridge\").IPAddress}}",name]);
  assert.match(host,/^(?:172\.(?:1[6-9]|2[0-9]|3[01])|10\.[0-9]+|192\.168)\.[0-9]+\.[0-9]+$/,"fixture must be a private Docker IPv4 address");
  stage="TLS_SETUP";
  openssl(["req","-x509","-newkey","rsa:2048","-nodes","-keyout",key,"-out",ca,"-days","1","-subj","/CN=N4 test CA","-addext","basicConstraints=critical,CA:TRUE","-addext","keyUsage=critical,keyCertSign,cRLSign"]);
  openssl(["req","-new","-newkey","rsa:2048","-nodes","-keyout",serverKey,"-out",csr,"-subj","/CN=N4 test server"]);
  writeFileSync(ext,"basicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature,keyEncipherment\nextendedKeyUsage=serverAuth\nsubjectAltName=IP:"+host+"\n");
  openssl(["x509","-req","-in",csr,"-CA",ca,"-CAkey",key,"-CAcreateserial","-out",server,"-days","1","-extfile",ext]);
  docker(["cp",server,name+":/tmp/n4-server.pem"]);docker(["cp",serverKey,name+":/tmp/n4-server.key"]);
  docker(["exec","--user","0",name,"chown","postgres:postgres","/tmp/n4-server.pem","/tmp/n4-server.key"]);
  docker(["exec","--user","0",name,"chmod","0600","/tmp/n4-server.key"]);
  checkSql("ALTER SYSTEM SET ssl_cert_file = '/tmp/n4-server.pem';\nALTER SYSTEM SET ssl_key_file = '/tmp/n4-server.key';\nALTER SYSTEM SET ssl = on;\nSELECT pg_reload_conf();\n");
  let ssl=false;for(let i=0;i<20;i++){if(checkSql("SHOW ssl;")==="on"){ssl=true;break;}await delay(500);}
  assert.ok(ssl,"fixture TLS not enabled");
  stage="FIXTURE";
  checkSql(`CREATE ROLE neondb_owner LOGIN PASSWORD '${password}';
ALTER DATABASE neondb OWNER TO neondb_owner;
CREATE ROLE ulc_linz_application LOGIN;
CREATE ROLE ulc_linz_backup LOGIN;
CREATE ROLE ulc_linz_protected_retention LOGIN;
CREATE ROLE ulc_linz_security_event_ingest NOLOGIN;
CREATE ROLE ulc_linz_security_event_cleanup NOLOGIN;
CREATE ROLE ulc_linz_security_event_read NOLOGIN;
CREATE ROLE fixture_native_ingest LOGIN;
CREATE ROLE fixture_native_cleanup LOGIN;
CREATE ROLE fixture_native_read LOGIN;
GRANT ulc_linz_security_event_ingest TO fixture_native_ingest WITH INHERIT TRUE, SET TRUE;
GRANT ulc_linz_security_event_cleanup TO fixture_native_cleanup WITH INHERIT TRUE, SET TRUE;
GRANT ulc_linz_security_event_read TO fixture_native_read WITH INHERIT TRUE, SET TRUE;
GRANT ulc_linz_security_event_ingest TO neondb_owner WITH ADMIN TRUE, INHERIT FALSE, SET FALSE;
SET ROLE neondb_owner;
CREATE TABLE public.n4_fixture(id integer PRIMARY KEY, label text);
GRANT SELECT ON public.n4_fixture TO ulc_linz_backup;
GRANT SELECT, INSERT ON public.n4_fixture TO ulc_linz_application;
CREATE TABLE public.ulc_linz_security_event_log (
 id bigserial PRIMARY KEY, schema_version text, app_id text, category text, event_type text, occurred_at timestamptz,
 actor_principal_id text, organization_id text, action text, target_type text, target_id text,
 operation text, http_status integer, error_code text, reason_code text, retained_until timestamptz, recorded_at timestamptz DEFAULT statement_timestamp());
CREATE FUNCTION public.appbasis_ulc_linz_purge_expired_security_events() RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$ DECLARE deleted_rows bigint; BEGIN DELETE FROM public.ulc_linz_security_event_log WHERE retained_until < statement_timestamp(); GET DIAGNOSTICS deleted_rows = ROW_COUNT; RETURN deleted_rows; END $fn$;
REVOKE ALL ON FUNCTION public.appbasis_ulc_linz_purge_expired_security_events() FROM PUBLIC;
${m5TableGrants}
GRANT USAGE ON SEQUENCE public.ulc_linz_security_event_log_id_seq TO ulc_linz_security_event_ingest;
GRANT EXECUTE ON FUNCTION public.appbasis_ulc_linz_purge_expired_security_events() TO ulc_linz_security_event_cleanup;
GRANT SELECT ON SEQUENCE public.ulc_linz_security_event_log_id_seq TO ulc_linz_backup;
CREATE SCHEMA pgx;
CREATE TABLE pgx.fixture(id integer);
CREATE TABLE pgx.long_fixture_relation_name_for_composite_identity_regression_ab(id integer);
RESET ROLE;
`);
  stage="CLIENT_WRAPPERS";
  mkdirSync(bin,{mode:0o700});
  for(const cmd of ["pg_dump","psql"])writeFileSync(join(bin,cmd),clientWrapper(cmd,runId,process.getuid(),process.getgid()),{mode:0o700,flag:"wx"});
  process.env.PATH=bin+":/usr/bin:/bin";
  const connection={host,port:5432,database:"neondb",user:"neondb_owner",password,caFile:ca};
  const securityRoleTrust={cleanupRoleSha256:hash({format:"ulc-release-db-role-v1",name:"fixture_native_cleanup"}),readRoleSha256:hash({format:"ulc-release-db-role-v1",name:"fixture_native_read"})};
  const anchor={securityRoleTrust,sourceSha:"a".repeat(40),activeWorkerVersion:"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",databaseTargetSha256:hash({format:"ulc-release-database-target-v1",host,port:5432,database:"neondb"})};
  const provider={providerReadPerformed:true,productionDatabaseSha256:anchor.databaseTargetSha256,productionVersion:anchor.activeWorkerVersion,productionBuildSha:anchor.sourceSha,productionApplicationRoleSha256:hash({format:"ulc-release-db-role-v1",name:"ulc_linz_application"}),productionSecurityRoleSha256:hash({format:"ulc-release-db-role-v1",name:"fixture_native_ingest"})};
  stage="NATIVE_CATALOG_READ";
  let rawCatalog;try{rawCatalog=checkSql("SET ROLE neondb_owner; "+catalogQuery,32*1024*1024);}catch(error){detail=safeFailure("LIVE",cliFailure(error));throw error;}
  stage="NATIVE_CATALOG_JSON";
  const catalog=JSON.parse(rawCatalog);
  stage="NATIVE_CATALOG_FINGERPRINT";
  let baselinePin;try{baselinePin=inspectReleaseEffectiveAclFingerprint({connection,catalog,securityRoleTrust});}catch(error){detail=safeFailure("LIVE",error);throw error;}
  stage="NATIVE_IMPLICIT_OWNER_PATHS";
  assert.ok(catalog.memberships.some(([member,target,memberPath,usage])=>member==="neondb_owner"&&target==="pg_database_owner"&&memberPath&&usage));
  assert.ok(catalog.memberships.some(([member,target,memberPath,usage,set,admin])=>member==="postgres"&&target==="neondb_owner"&&memberPath&&usage&&set&&admin));
  assert.ok(!catalog.membershipEdges.some(([,target])=>target==="neondb_owner"));
  stage="NATIVE_CATALOG_FORMAT";
  assert.equal(baselinePin.effectiveAclFormat,"ulc-release-effective-acl-v4");
  const find=(user,kind,name)=>catalog.rights.find(r=>r[0]===user&&r[1]===kind&&JSON.stringify(JSON.parse(r[2]))===JSON.stringify(name))?.[3];
  stage="NATIVE_CATALOG_SCHEMA_PREFIX";
  assert.ok(catalog.objectInventory.some(([kind,name])=>kind==="relation"&&JSON.stringify(JSON.parse(name))===JSON.stringify(["pgx","fixture"])));
  stage="NATIVE_CATALOG_LONG_IDENTITY";
  const longName=["pgx","long_fixture_relation_name_for_composite_identity_regression_ab"];
  assert.ok(catalog.objectInventory.some(([kind,name])=>kind==="relation"&&JSON.stringify(JSON.parse(name))===JSON.stringify(longName)));
  assert.equal(find("neondb_owner","relation",longName).SELECT,true);
  const cleanup="fixture_native_cleanup",ingest="fixture_native_ingest",read="fixture_native_read";
  stage="NATIVE_CATALOG_CLEANUP_TABLE";
  assert.equal(find(cleanup,"relation",["public","ulc_linz_security_event_log"]).SELECT,false);
  assert.equal(find(cleanup,"relation",["public","ulc_linz_security_event_log"]).DELETE,false);
  stage="NATIVE_CATALOG_CLEANUP_COLUMN";
  assert.equal(find(cleanup,"column",["public","ulc_linz_security_event_log","retained_until"]).SELECT,true);
  stage="NATIVE_CATALOG_CLEANUP_ROUTINE";
  assert.equal(find(cleanup,"routine",["public","appbasis_ulc_linz_purge_expired_security_events",""]).EXECUTE,true);
  stage="NATIVE_CATALOG_INGEST_SEQUENCE";
  assert.equal(find(ingest,"sequence",["public","ulc_linz_security_event_log_id_seq"]).USAGE,true);
  assert.equal(find(ingest,"column",["public","ulc_linz_security_event_log","recorded_at"]).INSERT,false);
  stage="NATIVE_CATALOG_READ_TABLE";
  assert.equal(find(read,"relation",["public","ulc_linz_security_event_log"]).SELECT,true);
  stage="NATIVE_CAPTURE";
  // Synthetic provider transport drives the real bootstrap orchestration,
  // while all six PostgreSQL commands use the actual pinned native clients.
  const realFetch=globalThis.fetch,accountId="a".repeat(32),apiToken="fixture-only-provider-token",requests=new Map();
  const response=result=>({success:true,result});
  function worker(production){
    const name="appbasis-ulc-linz"+(production?"-production":""),version=production?anchor.activeWorkerVersion:"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
    const app=(production?"3":"1").repeat(32),audit=(production?"4":"2").repeat(32);
    const origin=(id,user)=>response({id,name:"fixture-origin",origin:{scheme:"postgres",host:production?host:"stage.fixture.invalid",port:5432,database:production?"neondb":"preview",user},caching:{disabled:true}});
    return {name,version,app,audit,worker:response({name,subdomain:{enabled:true,previews_enabled:false},references:{domains:[]}}),
      deployment:response({deployments:[{id:production?"dddddddd-dddd-dddd-dddd-dddddddddddd":"cccccccc-cccc-cccc-cccc-cccccccccccc",versions:[{version_id:version,percentage:100}]}]}),
      config:response({id:version,resources:{bindings:[{name:"HYPERDRIVE",type:"hyperdrive",id:app},{name:"SECURITY_LOG_HYPERDRIVE",type:"hyperdrive",id:audit},{name:"APPBASIS_BUILD_SHA",type:"plain_text",text:production?anchor.sourceSha:"c".repeat(40)},{name:"APPBASIS_BASE_URL",type:"plain_text",text:"https://"+name+".martin-irrgeher.workers.dev"}]}}),
      origins:[origin(app,"ulc_linz_application"),origin(audit,"fixture_native_ingest")]};
  }
  const workers=[worker(false),worker(true)];
  globalThis.fetch=async (url,options)=>{
    assert.equal(options.method,"GET");assert.equal(options.redirect,"error");
    requests.set(url,(requests.get(url)??0)+1);
    const u=new URL(url);
    if(u.hostname==="appbasis-ulc-linz-production.martin-irrgeher.workers.dev"){
      assert.equal(options.headers.Authorization,undefined);assert.equal(u.pathname,"/api/health/canonical-build");
      return Response.json({kind:"ulc-linz-k04-canonical",gitSha:anchor.sourceSha});
    }
    assert.equal(u.hostname,"api.cloudflare.com");assert.equal(options.headers.Authorization,"Bearer "+apiToken);
    const base="/client/v4/accounts/"+accountId;
    for(const w of workers){
      if(u.pathname===base+"/workers/workers/"+w.name)return Response.json(w.worker);
      if(u.pathname===base+"/workers/scripts/"+w.name+"/deployments")return Response.json(w.deployment);
      if(u.pathname===base+"/workers/scripts/"+w.name+"/versions/"+w.version)return Response.json(w.config);
      for(const row of w.origins)if(u.pathname===base+"/hyperdrive/configs/"+row.result.id)return Response.json(row);
    }
    throw Error("unexpected synthetic provider endpoint");
  };
  let composed;try{composed=await observeReleaseBootstrap({accountId,apiToken,connection,anchor});}catch(error){detail=safeFailure("LIVE",error);throw error;}finally{globalThis.fetch=realFetch;}
  assert.equal(requests.size,11);assert.ok([...requests.values()].every(n=>n===2));
  assert.equal(composed.provider.providerReadPerformed,true);assert.equal(composed.baselineAuthenticated,false);assert.equal(composed.allowsRelease,false);
  const result=composed.database;
  assert.equal(result.databaseReadPerformed,true);assert.equal(result.allowsRelease,false);assert.equal(result.referenceValuesApproved,false);assert.equal(result.deploymentAuthorized,false);
  assert.match(result.schema.shapeSha256,/^[a-f0-9]{64}$/);assert.match(result.effectiveAclSha256,/^[a-f0-9]{64}$/);
  stage="NATIVE_AUTHENTICATED_COMPARISON";
  const receiptSha256="e".repeat(64),targetSha256=composed.provider.targetSha256;
  const baseline={...anchor,receiptSha256,targetSha256,schema:{contract:result.schema}},trustedProvider={...provider,targetSha256},aclTrust={securityRoleTrust,receiptSha256,databaseTargetSha256:anchor.databaseTargetSha256,effectiveAclFormat:result.effectiveAclFormat,effectiveAclSha256:result.effectiveAclSha256};
  let compared;try{compared=observeReleaseLiveDatabase({connection,baseline,provider:trustedProvider,aclTrust});}catch(error){detail=safeFailure("LIVE",error);throw error;}
  assert.equal(compared.databaseReadPerformed,true);assert.equal(compared.allowsRelease,false);assert.equal(compared.baselineAuthenticated,false);
  assert.equal(compared.effectiveAclSha256,result.effectiveAclSha256);
  stage="NATIVE_SECURITY_ROLE_NEGATIVE";
  checkSql("GRANT ulc_linz_security_event_read TO fixture_native_ingest WITH INHERIT TRUE, SET TRUE;");
  assert.throws(()=>observeReleaseBootstrapDatabase({connection,provider,anchor}),error=>{
    detail=safeFailure("LIVE",error);return detail==="ULC_N4_LIVE_PREFLIGHT_STOP:LIVE:MEASUREMENT_1:ACL:INVALID_SECURITY_LOGIN_MEMBERSHIP"||detail==="ULC_N4_LIVE_PREFLIGHT_STOP:LIVE:MEASUREMENT_1:ACL:INVALID_SECURITY_GROUP_MEMBERSHIP";
  });
  checkSql("REVOKE ulc_linz_security_event_read FROM fixture_native_ingest;");
  detail="";
  // Each negative is stable and checks the specific bootstrap ACL failure,
  // not a stale pin or unequal measurement. All SQL is on disposable Docker.
  const denyBootstrap=code=>assert.throws(()=>observeReleaseBootstrapDatabase({connection,provider,anchor}),error=>{
    detail=safeFailure("LIVE",error);
    return detail==="ULC_N4_LIVE_PREFLIGHT_STOP:LIVE:MEASUREMENT_1:ACL:"+code;
  });
  stage="NATIVE_OWNER_NEGATIVE";
  checkSql("GRANT ulc_linz_security_event_ingest TO neondb_owner WITH ADMIN TRUE, INHERIT FALSE, SET TRUE;");
  denyBootstrap("INVALID_PROTECTED_OWNER_MEMBERSHIP");
  checkSql("GRANT ulc_linz_security_event_ingest TO neondb_owner WITH ADMIN TRUE, INHERIT FALSE, SET FALSE;");
  checkSql("CREATE ROLE fixture_native_grantor NOLOGIN; GRANT ulc_linz_security_event_ingest TO fixture_native_grantor WITH ADMIN TRUE, INHERIT FALSE, SET FALSE; SET ROLE fixture_native_grantor; GRANT ulc_linz_security_event_ingest TO neondb_owner WITH ADMIN TRUE, INHERIT FALSE, SET FALSE; RESET ROLE;");
  denyBootstrap("INVALID_PROTECTED_OWNER_MEMBERSHIP");
  checkSql("SET ROLE fixture_native_grantor; REVOKE ulc_linz_security_event_ingest FROM neondb_owner; RESET ROLE; REVOKE ulc_linz_security_event_ingest FROM fixture_native_grantor; DROP ROLE fixture_native_grantor;");
  stage="NATIVE_OWNER_INBOUND_NEGATIVE";
  checkSql("CREATE ROLE fixture_native_owner_intruder LOGIN; CREATE ROLE fixture_native_owner_bridge NOLOGIN; GRANT neondb_owner TO fixture_native_owner_intruder WITH ADMIN FALSE, INHERIT TRUE, SET TRUE;");
  denyBootstrap("UNSAFE_OWNER_MEMBERSHIP");
  checkSql("REVOKE neondb_owner FROM fixture_native_owner_intruder; GRANT neondb_owner TO fixture_native_owner_bridge WITH ADMIN FALSE, INHERIT FALSE, SET TRUE; GRANT fixture_native_owner_bridge TO fixture_native_owner_intruder WITH ADMIN FALSE, INHERIT FALSE, SET TRUE;");
  denyBootstrap("UNSAFE_OWNER_MEMBERSHIP");
  checkSql("REVOKE fixture_native_owner_bridge FROM fixture_native_owner_intruder; REVOKE neondb_owner FROM fixture_native_owner_bridge; DROP ROLE fixture_native_owner_intruder, fixture_native_owner_bridge;");
  stage="NATIVE_BOUNDARY_NEGATIVE";
  checkSql("CREATE ROLE fixture_native_outside NOLOGIN; GRANT fixture_native_outside TO ulc_linz_backup;");
  denyBootstrap("UNSAFE_CROSS_ROLE_MEMBERSHIP");
  checkSql("REVOKE fixture_native_outside FROM ulc_linz_backup; GRANT fixture_native_read TO fixture_native_outside;");
  denyBootstrap("UNSAFE_CROSS_ROLE_MEMBERSHIP");
  checkSql("REVOKE fixture_native_read FROM fixture_native_outside; DROP ROLE fixture_native_outside;");
  stage="NATIVE_IDENTITY_SWAP";
  checkSql("REVOKE ulc_linz_security_event_cleanup FROM fixture_native_cleanup; REVOKE ulc_linz_security_event_read FROM fixture_native_read; GRANT ulc_linz_security_event_cleanup TO fixture_native_read; GRANT ulc_linz_security_event_read TO fixture_native_cleanup;");
  denyBootstrap("SECURITY_LOGIN_DIFFERS_FROM_INDEPENDENT_IDENTITY_PIN");
  checkSql("REVOKE ulc_linz_security_event_cleanup FROM fixture_native_read; REVOKE ulc_linz_security_event_read FROM fixture_native_cleanup; GRANT ulc_linz_security_event_cleanup TO fixture_native_cleanup; GRANT ulc_linz_security_event_read TO fixture_native_read;");
  detail="";
  stage="NATIVE_M5_BOOTSTRAP_NEGATIVE";
  // Stable forbidden/missing grants, not merely drift from an approved pin.
  for(const [change,restore] of [
    ["GRANT SELECT ON public.ulc_linz_security_event_log TO ulc_linz_application","REVOKE SELECT ON public.ulc_linz_security_event_log FROM ulc_linz_application"],
    ["REVOKE USAGE ON SEQUENCE public.ulc_linz_security_event_log_id_seq FROM ulc_linz_security_event_ingest","GRANT USAGE ON SEQUENCE public.ulc_linz_security_event_log_id_seq TO ulc_linz_security_event_ingest"],
    ["GRANT INSERT(recorded_at) ON public.ulc_linz_security_event_log TO ulc_linz_security_event_ingest","REVOKE INSERT(recorded_at) ON public.ulc_linz_security_event_log FROM ulc_linz_security_event_ingest"],
    ["GRANT EXECUTE ON FUNCTION public.appbasis_ulc_linz_purge_expired_security_events() TO PUBLIC","REVOKE EXECUTE ON FUNCTION public.appbasis_ulc_linz_purge_expired_security_events() FROM PUBLIC"],
    ["GRANT SELECT ON public.ulc_linz_security_event_log TO ulc_linz_security_event_read WITH GRANT OPTION","REVOKE GRANT OPTION FOR SELECT ON public.ulc_linz_security_event_log FROM ulc_linz_security_event_read"]
  ]){
    checkSql("SET ROLE neondb_owner; "+change+"; RESET ROLE;");
    denyBootstrap("M5_DIRECT_PROTECTED_GRANT_BOUNDARY");
    checkSql("SET ROLE neondb_owner; "+restore+"; RESET ROLE;");
  }
  stage="NATIVE_M5_STRUCTURE_NEGATIVE";
  // A correct parent ACL does not constrain direct access to an inheritance
  // child. All mutations are on this disposable Docker fixture.
  checkSql("SET ROLE neondb_owner; CREATE TABLE public.n4_log_child () INHERITS (public.ulc_linz_security_event_log); GRANT SELECT ON public.n4_log_child TO ulc_linz_application; RESET ROLE;");
  assert.equal(checkSql("SELECT NOT has_table_privilege('ulc_linz_application','public.ulc_linz_security_event_log','SELECT'),has_table_privilege('ulc_linz_application','public.n4_log_child','SELECT');"),"t|t");
  denyBootstrap("M5_PROTECTED_LOG_STRUCTURE");
  checkSql("SET ROLE neondb_owner; DROP TABLE public.n4_log_child; CREATE TABLE public.n4_log_parent(id bigint); ALTER TABLE public.ulc_linz_security_event_log INHERIT public.n4_log_parent; RESET ROLE;");
  denyBootstrap("M5_PROTECTED_LOG_STRUCTURE");
  checkSql("SET ROLE neondb_owner; ALTER TABLE public.ulc_linz_security_event_log NO INHERIT public.n4_log_parent; DROP TABLE public.n4_log_parent; RESET ROLE;");
  // Correctly granted partitioned parent with a separately granted child.
  checkSql(`SET ROLE neondb_owner;
    ALTER TABLE public.ulc_linz_security_event_log RENAME TO n4_original_security_log;
    CREATE TABLE public.ulc_linz_security_event_log (LIKE public.n4_original_security_log INCLUDING DEFAULTS) PARTITION BY RANGE(id);
    CREATE TABLE public.n4_log_partition PARTITION OF public.ulc_linz_security_event_log FOR VALUES FROM (0) TO (100);
    ${m5TableGrants}
    GRANT SELECT ON public.n4_log_partition TO ulc_linz_application;
    RESET ROLE;`);
  assert.equal(checkSql("SELECT NOT has_table_privilege('ulc_linz_application','public.ulc_linz_security_event_log','SELECT'),has_table_privilege('ulc_linz_application','public.n4_log_partition','SELECT'),has_column_privilege('fixture_native_ingest','public.ulc_linz_security_event_log','schema_version','INSERT');"),"t|t|t");
  denyBootstrap("M5_PROTECTED_LOG_STRUCTURE");
  checkSql("SET ROLE neondb_owner; DROP TABLE public.ulc_linz_security_event_log; ALTER TABLE public.n4_original_security_log RENAME TO ulc_linz_security_event_log; RESET ROLE;");
  // The same separately addressable-object boundary also covers direct
  // rewrite dependencies such as an owner-defined view over the log.
  checkSql("SET ROLE neondb_owner; CREATE VIEW public.n4_log_view AS SELECT id FROM public.ulc_linz_security_event_log; GRANT SELECT ON public.n4_log_view TO ulc_linz_application; RESET ROLE;");
  assert.equal(checkSql("SELECT NOT has_table_privilege('ulc_linz_application','public.ulc_linz_security_event_log','SELECT'),has_table_privilege('ulc_linz_application','public.n4_log_view','SELECT');"),"t|t");
  denyBootstrap("M5_PROTECTED_LOG_STRUCTURE");
  checkSql("SET ROLE neondb_owner; DROP VIEW public.n4_log_view; RESET ROLE;");
  stage="NATIVE_M5_OPERATIONAL_ACCESS_NEGATIVE";
  // Test a missing prerequisite on exactly one login while keeping its
  // object grants and the other operational logins' access intact.
  const otherConnect="ulc_linz_application,ulc_linz_backup,ulc_linz_protected_retention,fixture_native_cleanup,fixture_native_read";
  checkSql("SET ROLE neondb_owner; REVOKE CONNECT ON DATABASE neondb FROM PUBLIC; GRANT CONNECT ON DATABASE neondb TO "+otherConnect+"; RESET ROLE;");
  assert.equal(checkSql("SELECT NOT has_database_privilege('fixture_native_ingest','neondb','CONNECT'),has_sequence_privilege('fixture_native_ingest','public.ulc_linz_security_event_log_id_seq','USAGE');"),"t|t");
  denyBootstrap("M5_OPERATIONAL_DATABASE_CONNECT_REQUIRED");
  checkSql("SET ROLE neondb_owner; GRANT CONNECT ON DATABASE neondb TO PUBLIC; REVOKE CONNECT ON DATABASE neondb FROM "+otherConnect+"; RESET ROLE;");
  const otherUsage="ulc_linz_application,ulc_linz_backup,ulc_linz_protected_retention,fixture_native_ingest,fixture_native_read";
  checkSql("SET ROLE neondb_owner; REVOKE USAGE ON SCHEMA public FROM PUBLIC; GRANT USAGE ON SCHEMA public TO "+otherUsage+"; RESET ROLE;");
  assert.equal(checkSql("SELECT NOT has_schema_privilege('fixture_native_cleanup','public','USAGE'),has_function_privilege('fixture_native_cleanup','public.appbasis_ulc_linz_purge_expired_security_events()','EXECUTE');"),"t|t");
  denyBootstrap("M5_OPERATIONAL_SCHEMA_USAGE_REQUIRED");
  checkSql("SET ROLE neondb_owner; GRANT USAGE ON SCHEMA public TO PUBLIC; REVOKE USAGE ON SCHEMA public FROM "+otherUsage+"; RESET ROLE;");
  assert.equal(observeReleaseBootstrapDatabase({connection,provider,anchor}).effectiveAclSha256,result.effectiveAclSha256);
  detail="";
  stage="NATIVE_NEGATIVE_TLS";
  openssl(["req","-x509","-newkey","rsa:2048","-nodes","-keyout",join(dir,"wrong.key"),"-out",wrongCa,"-days","1","-subj","/CN=Untrusted fixture CA","-addext","basicConstraints=critical,CA:TRUE"]);
  assert.throws(()=>observeReleaseBootstrapDatabase({connection:{...connection,caFile:wrongCa},provider,anchor}),error=>{detail=safeFailure("LIVE",error);return detail==="ULC_N4_LIVE_PREFLIGHT_STOP:LIVE:MEASUREMENT_1:SHAPE_DUMP:CLI_TLS";});
  detail="";
  stage="NATIVE_NEGATIVE_AUTH";
  assert.throws(()=>observeReleaseBootstrapDatabase({connection:{...connection,password:"incorrect-fixture-only"},provider,anchor}),error=>{detail=safeFailure("LIVE",error);return detail==="ULC_N4_LIVE_PREFLIGHT_STOP:LIVE:MEASUREMENT_1:SHAPE_DUMP:CLI_AUTH";});
  detail="";
  // Reuse the same disposable CI container, with a fresh DB and fixed fixture
  // roles only. No additional job, dependency, server or production connection.
  stage="NATIVE_ISOLATED_CATALOG_RESET";
  docker(["exec","-i",name,"psql","-X","-U","postgres","-d","postgres","-v","ON_ERROR_STOP=1","-qAt"],{input:`DROP DATABASE neondb;
DROP ROLE fixture_native_ingest, fixture_native_cleanup, fixture_native_read, ulc_linz_application, ulc_linz_backup, ulc_linz_protected_retention, ulc_linz_security_event_ingest, ulc_linz_security_event_cleanup, ulc_linz_security_event_read, neondb_owner;
CREATE ROLE neondb_owner LOGIN CREATEROLE;
CREATE DATABASE neondb OWNER neondb_owner;`,timeout:30000});
  stage="NATIVE_ISOLATED_CATALOG_REGRESSION";
  const isolated=await runIsolatedCatalogRegression({engine:"native-postgres",admin:sql=>checkSql(sql),owner:sql=>checkSql("SET ROLE neondb_owner; "+sql),
    capture:()=>JSON.parse(checkSql("SET ROLE neondb_owner; "+catalogQuery,32*1024*1024)),
    assertReadOnlyWriteRejected:()=>assert.throws(()=>checkSql("SET ROLE neondb_owner; BEGIN READ ONLY; INSERT INTO isolated.goal(id,label) VALUES (9,'blocked'); ROLLBACK;"),e=>/cannot execute INSERT in a read-only transaction/i.test(String(e.stderr)))
  });
  assert.deepEqual(isolated,{checks:23,status:"PASS",engine:"native-postgres",productionAccess:false,nativePgDumpTested:false,tlsTested:false});
  console.log("N4_NATIVE_POSTGRES_PASS: composed bootstrap and authenticated comparison, verify-full, channel binding, TLS/auth negative cases; release blocked");
}catch{
  // Never print native stderr, stdout, arguments, or raw exception.
  console.error("N4_NATIVE_POSTGRES_STOP:"+stage+(detail?":"+detail:""));
  process.exitCode=1;
}finally{
  process.env.PATH=prevPath;
  if(started)try{const ids=docker(["ps","-aq","--filter","label=ulc-n4-run="+runId]).split(/\s+/).filter(x=>/^[a-f0-9]{12,64}$/.test(x));if(ids.length)docker(["rm","-f",...ids]);}catch{process.exitCode=1;}
  if(started)try{docker(["rm","-f",name]);}catch{/* container may already be gone or never started */}
  rmSync(dir,{recursive:true,force:true});
}
