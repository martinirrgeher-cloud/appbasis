// Isolated PostgreSQL WASM engine. No network, external database or native dump.
import { pathToFileURL } from 'node:url';
import { isAbsolute } from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const roleIdentity=name=>createHash('sha256').update(JSON.stringify({format:'ulc-release-db-role-v1',name})).digest('hex');
import { inspectReleaseEffectiveAclFingerprint,inspectReleaseLiveDatabase,RELEASE_LIVE_DATABASE_CATALOG_SQL as query } from './ulc-linz-release-live-database.mjs';
import {buildSchemaDumpContract} from './ulc-linz-schema-dump-contract.mjs';
// The exact same scenarios run on PGlite and on the existing disposable native CI database.
// Adapters must provide a fresh synthetic database with only neondb_owner created.
export async function runIsolatedCatalogRegression({admin,owner,capture,assertReadOnlyWriteRejected,engine}){
const securityRoleTrust={cleanupRoleSha256:roleIdentity("isolated_cleanup"),readRoleSha256:roleIdentity("isolated_read")};
const connection={host:'isolated.example.invalid',port:5432,database:'neondb',user:'neondb_owner'};
const check=(name,fn)=>{fn();console.log('PASS '+name);};
let count=0;
 console.log('ENGINE',engine);
 await admin(`CREATE ROLE ulc_linz_application LOGIN NOINHERIT; CREATE ROLE ulc_linz_backup LOGIN NOINHERIT; CREATE ROLE ulc_linz_protected_retention LOGIN NOINHERIT; CREATE ROLE ulc_linz_security_event_ingest NOLOGIN; CREATE ROLE ulc_linz_security_event_cleanup NOLOGIN; CREATE ROLE ulc_linz_security_event_read NOLOGIN; CREATE ROLE isolated_ingest LOGIN; CREATE ROLE isolated_cleanup LOGIN; CREATE ROLE isolated_read LOGIN; GRANT ulc_linz_security_event_ingest TO isolated_ingest WITH INHERIT TRUE, SET TRUE; GRANT ulc_linz_security_event_cleanup TO isolated_cleanup WITH INHERIT TRUE, SET TRUE; GRANT ulc_linz_security_event_read TO isolated_read WITH INHERIT TRUE, SET TRUE; CREATE ROLE isolated_group NOLOGIN; CREATE ROLE isolated_outsider LOGIN; CREATE ROLE isolated_middle NOLOGIN; CREATE ROLE isolated_admin_target NOLOGIN; GRANT isolated_middle TO isolated_outsider; CREATE SCHEMA isolated; CREATE TYPE isolated.status AS ENUM ('ready','done'); CREATE TABLE isolated.goal (id integer PRIMARY KEY, label text, state isolated.status); CREATE SEQUENCE isolated.test_seq; CREATE FUNCTION isolated.test_routine() RETURNS integer LANGUAGE sql AS 'SELECT 1'; GRANT USAGE ON SCHEMA isolated TO ulc_linz_application; GRANT SELECT ON isolated.goal TO ulc_linz_application; GRANT SELECT ON isolated.goal TO ulc_linz_backup; GRANT UPDATE(label) ON isolated.goal TO ulc_linz_protected_retention; GRANT USAGE ON SEQUENCE isolated.test_seq TO ulc_linz_application; GRANT INSERT ON isolated.goal TO ulc_linz_security_event_ingest; ALTER SCHEMA isolated OWNER TO neondb_owner; ALTER TABLE isolated.goal OWNER TO neondb_owner; ALTER SEQUENCE isolated.test_seq OWNER TO neondb_owner; ALTER FUNCTION isolated.test_routine() OWNER TO neondb_owner; ALTER TYPE isolated.status OWNER TO neondb_owner;`);
 await owner(`CREATE TABLE public.ulc_linz_security_event_log (
 id bigserial PRIMARY KEY, schema_version text, app_id text, category text, event_type text, occurred_at timestamptz,
 actor_principal_id text, organization_id text, action text, target_type text, target_id text,
 operation text, http_status integer, error_code text, reason_code text, retained_until timestamptz, recorded_at timestamptz DEFAULT statement_timestamp());
CREATE FUNCTION public.appbasis_ulc_linz_purge_expired_security_events() RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$ DECLARE deleted_rows bigint; BEGIN DELETE FROM public.ulc_linz_security_event_log WHERE retained_until < statement_timestamp(); GET DIAGNOSTICS deleted_rows = ROW_COUNT; RETURN deleted_rows; END $fn$;
REVOKE ALL ON FUNCTION public.appbasis_ulc_linz_purge_expired_security_events() FROM PUBLIC;
GRANT INSERT(schema_version,app_id,category,event_type,occurred_at,actor_principal_id,organization_id,action,target_type,target_id,operation,http_status,error_code,reason_code,retained_until) ON public.ulc_linz_security_event_log TO ulc_linz_security_event_ingest;
GRANT USAGE ON SEQUENCE public.ulc_linz_security_event_log_id_seq TO ulc_linz_security_event_ingest;
GRANT SELECT(retained_until) ON public.ulc_linz_security_event_log TO ulc_linz_security_event_cleanup;
GRANT EXECUTE ON FUNCTION public.appbasis_ulc_linz_purge_expired_security_events() TO ulc_linz_security_event_cleanup;
GRANT SELECT ON public.ulc_linz_security_event_log TO ulc_linz_security_event_read,ulc_linz_backup;
GRANT SELECT ON SEQUENCE public.ulc_linz_security_event_log_id_seq TO ulc_linz_backup;`);
 const r=await capture();
 const fp=inspectReleaseEffectiveAclFingerprint({connection,securityRoleTrust,catalog:r});
 const role='ulc_linz_application';
 const pin=catalog=>inspectReleaseEffectiveAclFingerprint({connection,catalog,securityRoleTrust});
 const path=(catalog,member,target)=>catalog.memberships.find(m=>m[0]===member&&m[1]===target);
 const edge=(catalog,member,target)=>catalog.membershipEdges.find(m=>m[0]===member&&m[1]===target);
 const par=(catalog,who,parameter='session_replication_role')=>catalog.parameterRights.find(p=>p[0]===who&&p[1]===parameter)?.[2];
 const mutate=async sql=>admin(sql+';');
 const rejectPinned=(baseline,changed)=>{
   const dump=(key,ddl)=>['--','-- PostgreSQL database dump','--','','\\restrict '+key,'',ddl,'','--','-- PostgreSQL database dump complete','--','','\\unrestrict '+key,'',''].join('\n');
   const shapeDump=dump('A','CREATE TABLE public.goal (id integer);'),ownerAclDump=dump('B','ALTER TABLE public.goal OWNER TO neondb_owner;');
   const p=pin(baseline),receiptSha256='a'.repeat(64),targetSha256='b'.repeat(64),activeWorkerVersion='fixture-version',sourceSha='fixture-source';
   const input={connection,baseline:{receiptSha256,targetSha256,activeWorkerVersion,sourceSha,schema:{contract:buildSchemaDumpContract({shapeDump,ownerAclDump})}},provider:{targetSha256,productionDatabaseSha256:p.databaseTargetSha256,productionVersion:activeWorkerVersion,productionBuildSha:sourceSha,productionApplicationRoleSha256:roleIdentity("ulc_linz_application"),productionSecurityRoleSha256:roleIdentity("isolated_ingest")},aclTrust:{...p,securityRoleTrust,receiptSha256},first:{shapeDump,ownerAclDump,catalog:changed},second:{shapeDump,ownerAclDump,catalog:changed}};
   assert.throws(()=>inspectReleaseLiveDatabase(input),/effective ACL differs from protected pin/);
 };
 const grant=(catalog,kind,name,priv,who=role)=>catalog.rights.find(row=>row[0]===who&&row[1]===kind&&JSON.stringify(JSON.parse(row[2]))===JSON.stringify(name))?.[3][priv];
 check('actual unchanged source catalog query and fingerprint',()=>{assert.equal(r.readOnly,true);assert.equal(r.user,'neondb_owner');assert.equal(r.database,'neondb');assert.equal(r.roles.length,10);assert.match(fp.effectiveAclSha256,/^[a-f0-9]{64}$/);}); count++;
 check('effective table SELECT and INSERT separation',()=>{assert.equal(grant(r,'relation',['isolated','goal'],'SELECT'),true);assert.equal(grant(r,'relation',['isolated','goal'],'INSERT'),false);assert.equal(grant(r,'relation',['isolated','goal'],'INSERT','isolated_ingest'),true);}); count++;
 check('column-limited update and independent sequence USAGE',()=>{assert.equal(grant(r,'column',['isolated','goal','label'],'UPDATE','ulc_linz_protected_retention'),true);assert.equal(grant(r,'column',['isolated','goal','id'],'UPDATE','ulc_linz_protected_retention'),false);assert.equal(grant(r,'sequence',['isolated','test_seq'],'USAGE'),true);}); count++;
 check('routine, type, schema and database privilege coverage',()=>{assert.equal(grant(r,'routine',['isolated','test_routine',''],'EXECUTE'),true);assert.equal(grant(r,'type',['isolated','status'],'USAGE'),true);assert.equal(r.rights.find(row=>row[0]===role&&row[1]==='schema'&&row[2]==='isolated')[3].USAGE,true);assert.equal(r.rights.find(row=>row[0]===role&&row[1]==='database'&&row[2]==='neondb')[3].CONNECT,true);});count++;
 const again=await capture();check('same effective privilege digest on second catalog read',()=>assert.deepEqual(inspectReleaseEffectiveAclFingerprint({connection,securityRoleTrust,catalog:again}),fp));count++;
 await owner('GRANT SELECT ON isolated.goal TO ulc_linz_application WITH GRANT OPTION; GRANT MAINTAIN ON isolated.goal TO ulc_linz_application;');const options=await capture();
 check('grant options and PostgreSQL 18 MAINTAIN privilege change the fingerprint',()=>{assert.equal(grant(options,'relation',['isolated','goal'],'SELECT WITH GRANT OPTION'),true);assert.equal(grant(options,'relation',['isolated','goal'],'MAINTAIN'),true);assert.notEqual(inspectReleaseEffectiveAclFingerprint({connection,securityRoleTrust,catalog:options}).effectiveAclSha256,fp.effectiveAclSha256);});count++;
 await owner('REVOKE GRANT OPTION FOR SELECT ON isolated.goal FROM ulc_linz_application; REVOKE MAINTAIN ON isolated.goal FROM ulc_linz_application;');
 await admin('ALTER ROLE ulc_linz_application SET statement_timeout = 5000;');const settings=await capture();
 check('role-setting drift changes effective ACL fingerprint',()=>{assert.ok(settings.roleSettings.some(row=>row[0]===role&&row[2].some(v=>v.includes('statement_timeout'))));assert.notEqual(inspectReleaseEffectiveAclFingerprint({connection,securityRoleTrust,catalog:settings}).effectiveAclSha256,fp.effectiveAclSha256);});count++;
 await admin('ALTER ROLE ulc_linz_application RESET statement_timeout;');
 await owner('GRANT INSERT ON isolated.goal TO ulc_linz_application;'); const after=await capture();
 check('real grant drift changes effective ACL fingerprint',()=>{assert.equal(grant(after,'relation',['isolated','goal'],'INSERT'),true);assert.notEqual(inspectReleaseEffectiveAclFingerprint({connection,securityRoleTrust,catalog:after}).effectiveAclSha256,fp.effectiveAclSha256);});count++;
 await admin('REVOKE INSERT ON isolated.goal FROM ulc_linz_application; GRANT ulc_linz_backup TO ulc_linz_application;'); const member=await capture();
 check('cross-role membership detected and rejected',()=>{assert.ok(member.memberships.some(m=>m[0]===role&&m[1]==='ulc_linz_backup'&&m[2]===true));assert.throws(()=>inspectReleaseEffectiveAclFingerprint({connection,securityRoleTrust,catalog:member}),/membership/);});count++;
 await admin('REVOKE ulc_linz_backup FROM ulc_linz_application; ALTER ROLE ulc_linz_application BYPASSRLS;'); const elevated=await capture();
 check('BYPASSRLS escalation rejected',()=>assert.throws(()=>inspectReleaseEffectiveAclFingerprint({connection,securityRoleTrust,catalog:elevated}),/privileged application role/));count++;
 await admin('ALTER ROLE ulc_linz_application NOBYPASSRLS;');
 // P1 1: inbound direct and indirect memberships; outsider and middle existed before the baseline.
 const baseGraph=await capture();
 await mutate('GRANT ulc_linz_backup TO isolated_outsider');const incoming=await capture();
 check('P1 incoming direct membership and grantor change the pin',()=>{assert.equal(path(incoming,'isolated_outsider','ulc_linz_backup')[2],true);assert.equal(edge(incoming,'isolated_outsider','ulc_linz_backup')[2],'postgres');assert.throws(()=>pin(incoming),/unsafe cross-role membership/);});count++;
 await mutate('REVOKE ulc_linz_backup FROM isolated_outsider; GRANT ulc_linz_protected_retention TO isolated_middle');const reverse=await capture();
 check('P1 transitive incoming membership changes the pin',()=>{assert.equal(path(reverse,'isolated_outsider','ulc_linz_protected_retention')[2],true);assert.equal(edge(reverse,'isolated_middle','ulc_linz_protected_retention')[2],'postgres');assert.throws(()=>pin(reverse),/unsafe cross-role membership/);});count++;
 await mutate('REVOKE ulc_linz_protected_retention FROM isolated_middle');
 await mutate('CREATE ROLE isolated_graph_login LOGIN');
 // P1 2: already pinned membership, only options change.
 await mutate('GRANT isolated_group TO isolated_graph_login WITH INHERIT FALSE, SET FALSE, ADMIN FALSE');const noOptions=await capture();
 await mutate('GRANT isolated_group TO isolated_graph_login WITH SET TRUE');const setOnly=await capture();
 check('P1 SET-only edge change and effective SET path',()=>{assert.equal(path(noOptions,'isolated_graph_login','isolated_group')[2],true);assert.equal(path(noOptions,'isolated_graph_login','isolated_group')[3],false);assert.equal(path(noOptions,'isolated_graph_login','isolated_group')[4],false);assert.equal(path(setOnly,'isolated_graph_login','isolated_group')[4],true);assert.equal(edge(setOnly,'isolated_graph_login','isolated_group')[5],true);rejectPinned(noOptions,setOnly);});count++;
 await mutate('GRANT isolated_group TO isolated_graph_login WITH ADMIN TRUE');const adminOnly=await capture();
 check('P1 ADMIN-only edge and effective ADMIN path',()=>{assert.equal(path(setOnly,'isolated_graph_login','isolated_group')[5],false);assert.equal(path(adminOnly,'isolated_graph_login','isolated_group')[5],true);assert.equal(edge(adminOnly,'isolated_graph_login','isolated_group')[3],true);rejectPinned(setOnly,adminOnly);});count++;
 await mutate('GRANT isolated_group TO isolated_graph_login WITH INHERIT TRUE');const inheritOnly=await capture();
 check('P1 INHERIT-only edge and effective usage change',()=>{assert.equal(path(adminOnly,'isolated_graph_login','isolated_group')[3],false);assert.equal(path(inheritOnly,'isolated_graph_login','isolated_group')[3],true);assert.equal(edge(inheritOnly,'isolated_graph_login','isolated_group')[4],true);rejectPinned(adminOnly,inheritOnly);});count++;
 await mutate('REVOKE isolated_group FROM isolated_graph_login; GRANT isolated_group TO isolated_middle WITH SET TRUE, INHERIT FALSE; GRANT isolated_middle TO isolated_graph_login WITH SET FALSE, INHERIT FALSE');const noTransitiveSet=await capture();
 await mutate('GRANT isolated_middle TO isolated_graph_login WITH SET TRUE');const transitiveSet=await capture();
 check('P1 transitive SET through two memberships',()=>{assert.equal(path(noTransitiveSet,'isolated_graph_login','isolated_group')[4],false);assert.equal(path(transitiveSet,'isolated_graph_login','isolated_group')[4],true);rejectPinned(noTransitiveSet,transitiveSet);});count++;
 await mutate('GRANT isolated_admin_target TO isolated_group WITH SET TRUE, INHERIT FALSE, ADMIN TRUE');const transitiveAdmin=await capture();
 check('P1 transitive ADMIN authority through a SET-reachable group',()=>{assert.equal(path(transitiveAdmin,'isolated_graph_login','isolated_group')[4],true);assert.equal(path(transitiveAdmin,'isolated_group','isolated_admin_target')[5],true);assert.equal(path(transitiveAdmin,'isolated_graph_login','isolated_admin_target')[5],true);rejectPinned(transitiveSet,transitiveAdmin);});count++;
 // P1 3: global parameter ACLs and effective grant options, PUBLIC and indirect access.
 const beforeParameter=await capture();
 await mutate('GRANT SET ON PARAMETER session_replication_role TO ulc_linz_application');const directParam=await capture();
 check('P1 direct SET parameter grant changes the pin',()=>{assert.equal(par(beforeParameter,role).SET,false);assert.equal(par(directParam,role).SET,true);assert.ok(directParam.parameterAcls.some(p=>p[0]==='session_replication_role'&&p[1].some(g=>g[1]===role&&g[2]==='SET')));rejectPinned(beforeParameter,directParam);});count++;
 await mutate('REVOKE SET ON PARAMETER session_replication_role FROM ulc_linz_application; GRANT ALTER SYSTEM ON PARAMETER session_replication_role TO ulc_linz_application WITH GRANT OPTION');const alterParam=await capture();
 check('P1 ALTER SYSTEM and grant option captured',()=>{assert.equal(par(alterParam,role)['ALTER SYSTEM'],true);assert.equal(par(alterParam,role)['ALTER SYSTEM WITH GRANT OPTION'],true);rejectPinned(beforeParameter,alterParam);});count++;
 await mutate('REVOKE ALTER SYSTEM ON PARAMETER session_replication_role FROM ulc_linz_application; GRANT SET ON PARAMETER session_replication_role TO PUBLIC');const publicParam=await capture();
 check('P1 PUBLIC parameter grant captured for all roles',()=>{assert.ok(publicParam.parameterAcls.some(p=>p[0]==='session_replication_role'&&p[1].some(g=>g[1]===null)));assert.equal(par(publicParam,role).SET,true);assert.equal(par(publicParam,'isolated_outsider').SET,true);rejectPinned(beforeParameter,publicParam);});count++;
 await mutate('REVOKE SET ON PARAMETER session_replication_role FROM PUBLIC; GRANT SET ON PARAMETER session_replication_role TO isolated_group WITH GRANT OPTION');const indirectParam=await capture();
 check('P1 parameter privilege of SET-reachable group is pinned',()=>{assert.equal(par(indirectParam,'isolated_group').SET,true);assert.equal(par(indirectParam,'isolated_group')['SET WITH GRANT OPTION'],true);assert.equal(path(indirectParam,'isolated_graph_login','isolated_group')[4],true);rejectPinned(beforeParameter,indirectParam);});count++;
 await mutate('GRANT SET ON PARAMETER "ulc.test_parameter" TO isolated_group');const customParam=await capture();
 check('P1 custom parameter ACL included even outside pg_settings',()=>{assert.ok(customParam.parameters.includes('ulc.test_parameter'));assert.equal(par(customParam,'isolated_group','ulc.test_parameter').SET,true);rejectPinned(indirectParam,customParam);});count++;
 await assertReadOnlyWriteRejected();count++;console.log('PASS actual write rejected in READ ONLY transaction');
 const result={checks:count,status:'PASS',engine,productionAccess:false,nativePgDumpTested:false,tlsTested:false};
 console.log('RESULT',JSON.stringify(result));return result;
}

// Standalone opt-in WASM run; importing the scenario into CI loads no PGlite.
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const moduleFile=process.env.ULC_ISOLATED_PGLITE_MODULE;
 if(!moduleFile||!isAbsolute(moduleFile))throw Error('Provide absolute ULC_ISOLATED_PGLITE_MODULE path to existing PGlite package entry');
 const {PGlite}=await import(pathToFileURL(moduleFile).href);
 const initializer=new PGlite();let snapshot;
 try {
  await initializer.waitReady;
  await initializer.exec('CREATE ROLE neondb_owner LOGIN CREATEROLE;');
  await initializer.exec('CREATE DATABASE neondb OWNER neondb_owner;');
  snapshot=await initializer.dumpDataDir();
 } finally {await initializer.close();}
 const db=new PGlite({loadDataDir:snapshot,database:'neondb'});
 try {
  await db.waitReady;
  await runIsolatedCatalogRegression({engine:'pglite',admin:sql=>db.exec('RESET ROLE; '+sql),owner:sql=>db.exec('SET ROLE neondb_owner; '+sql),
   capture:async()=>{const results=await db.exec('SET ROLE neondb_owner; '+query);const matching=results.flatMap(r=>r.rows||[]).filter(r=>r.jsonb_build_object);assert.equal(matching.length,1);return matching[0].jsonb_build_object;},
   assertReadOnlyWriteRejected:async()=>{await db.exec('SET ROLE neondb_owner; BEGIN READ ONLY;');try{await assert.rejects(db.exec("INSERT INTO isolated.goal(id,label) VALUES (9,'blocked')"),/read-only/i);}finally{await db.exec('ROLLBACK;');}}
  });
 } finally {await db.close();}
}
