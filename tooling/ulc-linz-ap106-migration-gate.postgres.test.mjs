/** Real PostgreSQL18 disposable rehearsal; never connects to a provider. */
import {test} from "node:test";
import assert from "node:assert/strict";
import {randomUUID,randomBytes} from "node:crypto";
import {readFile} from "node:fs/promises";
import {createPostgresDatabase} from "../packages/database/src/node-runtime.mjs";
import {buildApprovalEnvelope} from "./ulc-linz-ap106-migration-envelope.mjs";
import {syntheticEvidence} from "./test-fixtures/ulc-linz-ap106-evidence.mjs";

const fixture=await readFile(new URL("./test-fixtures/ulc-linz-ap106-migration-gate.sql",import.meta.url),"utf8");
const rolePrefix="ap106_fixture_";
const roles=["owner","approver","executor","app","backup","log"];
const base=process.env.DATABASE_URL;
test("AP106 isolated PostgreSQL gates operator and executor with atomic single-use approval", {timeout:60000},async()=>{
  // Fail closed rather than report a green skipped test. Exact CI loopback service only.
  const allowed=new URL(base||"");
  assert.ok(["postgres:","postgresql:"].includes(allowed.protocol)&&
    ["127.0.0.1","localhost"].includes(allowed.hostname)&&allowed.port==="5432"&&
    allowed.username==="postgres"&&allowed.password==="postgres"&&allowed.pathname==="/appbasis_identity_e2e"&&
    !allowed.search&&!allowed.hash,"isolated CI PostgreSQL only");
  const admin=createPostgresDatabase(allowed.href).client;
  const name="ulc_ap106_"+randomUUID().replaceAll("-","").slice(0,12);
  const createdRoles=[],clients=[];
  let created=false,db;
  const endpoints={};
  try {
    assert.equal((await admin.unsafe("SELECT current_setting('server_version_num')::integer / 10000 AS major"))[0].major,18);
    for(const role of roles){
      const full=rolePrefix+role;
      const password=randomBytes(24).toString("hex");
      await admin.unsafe("CREATE ROLE "+full+" "+(role==="owner"?"NOLOGIN":"LOGIN PASSWORD '"+password+"'")+
        " NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS");
      createdRoles.push(full);
      if(role==="owner")continue;
      await admin.unsafe("ALTER ROLE "+full+" SET statement_timeout='5s'");
      const endpoint=new URL(allowed.href);
      endpoint.username=full;endpoint.password=password;endpoint.pathname="/"+name;
      endpoints[role]=endpoint.href;
    }
    await admin.unsafe("CREATE DATABASE "+name+" OWNER "+rolePrefix+"owner");
    created=true;
    const url=new URL(allowed.href);url.pathname="/"+name;
    db=createPostgresDatabase(url.href).client;
    await db.begin(async tx=>{
      await tx.unsafe("SET LOCAL ROLE "+rolePrefix+"owner");
      await tx.unsafe(fixture);
      await tx.unsafe("GRANT SELECT,INSERT,UPDATE,DELETE ON public.ulc_linz_ap106_sample TO ap106_fixture_app; GRANT SELECT ON public.ulc_linz_ap106_sample TO ap106_fixture_backup");
    });
    const connection=role=>{const c=createPostgresDatabase(endpoints[role]).client;clients.push(c);return c;};
    const approver=connection("approver"),executor=connection("executor"),otherExecutor=connection("executor");
    const app=connection("app"),backup=connection("backup"),log=connection("log");
    const call=(c,verb,e)=>c.unsafe("SELECT ap106_fixture."+verb+"($1::jsonb) AS result",[JSON.stringify(e)]);
    const make=async sql=>{
      const [s]=await db.unsafe("SELECT generation::text AS generation,target_tag AS \"targetTag\",ap106_fixture.inventory() AS \"inventorySha256\" FROM ap106_fixture.state");
      return buildApprovalEnvelope(syntheticEvidence({...s,sql}));
    };
    const envelope=await make("ALTER TABLE public.ulc_linz_ap106_sample ADD COLUMN distance integer; ALTER TABLE public.ulc_linz_ap106_sample ADD COLUMN note text;");
    const noColumns=async()=>assert.equal((await db.unsafe("SELECT count(*)::int AS n FROM pg_attribute WHERE attrelid='public.ulc_linz_ap106_sample'::regclass AND attname IN ('distance','note') AND NOT attisdropped"))[0].n,0);
    for(const c of [approver,executor,app,backup,log]){
      await assert.rejects(c.unsafe("ALTER TABLE public.ulc_linz_ap106_sample ADD COLUMN forbidden text"),/permission|owner/);
      await assert.rejects(c.unsafe("SELECT * FROM ap106_fixture.approval"),/permission/);
      await assert.rejects(c.unsafe("SET ROLE ap106_fixture_owner"),/permission/);
    }
    for(const c of [app,backup,log]){
      await assert.rejects(call(c,"approve",envelope),/permission/);
      await assert.rejects(call(c,"apply",envelope),/permission/);
    }
    await assert.rejects(call(executor,"approve",envelope),/permission/);
    await assert.rejects(call(approver,"apply",envelope),/permission/);
    await assert.rejects(call(executor,"apply",envelope),/no matching fresh approval/);
    for(const change of [
      {targetTag:"0".repeat(64)},{generation:randomUUID()},{inventorySha256:"0".repeat(64)},
      {previousSource:"0".repeat(40)},{oldSchemaSourceSha256:"0".repeat(64)},{toVersion:26},
      {canonicalSha256:"0".repeat(64)}, {columns:[{table:"ulc_linz_ap106_audit",column:"x",type:"text"}]},
      {columns:[{table:"ulc_linz_ap106_sample",column:'x"; DROP TABLE public.ulc_linz_ap106_sample;--',type:"text"}]},
      {columns:[{table:"ulc_linz_ap106_sample",column:"x",type:"text DEFAULT 'bad'"}]},
      {columns:[{table:"ulc_linz_ap106_sample",column:"label",type:"text"}]},
      {columns:[{table:"ulc_linz_ap106_sample",column:"secret",type:"text"}]},
      {readinessEvidenceSha256:null},
    ]) await assert.rejects(call(approver,"approve",{...envelope,...change}),/AP106/);
    await call(approver,"approve",envelope);
    for(const key of ["candidateSource","migrationSha256","targetSchemaSourceSha256","backupEvidenceSha256","bindingEvidenceSha256","readinessEvidenceSha256"]){
      await assert.rejects(call(executor,"apply",{...envelope,[key]:"f".repeat(64)}),/no matching fresh approval/);
    }
    await assert.rejects(call(approver,"approve",envelope),/duplicate key/);
    await db.unsafe("UPDATE ap106_fixture.approval SET expires_at=clock_timestamp()-interval '1 second' WHERE nonce=$1",[envelope.nonce]);
    await assert.rejects(call(executor,"apply",envelope),/no matching fresh approval/);
    const stale=await make(), old=stale.generation;
    await call(approver,"approve",stale);
    await db.unsafe("UPDATE ap106_fixture.state SET generation=gen_random_uuid()");
    assert.notEqual((await db.unsafe("SELECT generation::text FROM ap106_fixture.state"))[0].generation,old);
    await assert.rejects(call(executor,"apply",stale),/drift/);
    const drifting=await make();
    await call(approver,"approve",drifting);
    await db.unsafe("ALTER TABLE public.ulc_linz_ap106_sample ADD COLUMN externally_changed text");
    await assert.rejects(call(executor,"apply",drifting),/drift/);
    const good=await make("ALTER TABLE public.ulc_linz_ap106_sample ADD COLUMN distance integer; ALTER TABLE public.ulc_linz_ap106_sample ADD COLUMN note text;");
    await call(approver,"approve",good);
    // A real held target lock must fail closed rather than block indefinitely.
    await db.begin(async tx=>{
      await tx.unsafe("LOCK TABLE public.ulc_linz_ap106_sample IN ACCESS EXCLUSIVE MODE");
      await assert.rejects(call(executor,"apply",good),/lock timeout/);
    });
    await noColumns();
    // Test-admin-only injected fault after the second genuine DDL statement.
    await db.unsafe(`CREATE FUNCTION ap106_fixture.fail_on_note() RETURNS event_trigger LANGUAGE plpgsql
      SET search_path=pg_catalog,pg_temp AS $$ BEGIN
      IF EXISTS(SELECT 1 FROM pg_attribute WHERE attrelid='public.ulc_linz_ap106_sample'::regclass
        AND attname='note' AND NOT attisdropped) THEN RAISE EXCEPTION 'synthetic second DDL error'; END IF;
      END $$;
      REVOKE ALL ON FUNCTION ap106_fixture.fail_on_note() FROM PUBLIC;
      CREATE EVENT TRIGGER ap106_second_ddl_error ON ddl_command_end EXECUTE FUNCTION ap106_fixture.fail_on_note();`);
    await assert.rejects(call(executor,"apply",good),/synthetic second DDL error/);
    await db.unsafe("DROP EVENT TRIGGER ap106_second_ddl_error; DROP FUNCTION ap106_fixture.fail_on_note()");
    await noColumns();
    // Actual DDL and ledger writes inside an aborted outer transaction.
    await assert.rejects(executor.begin(async tx=>{
      await call(tx,"apply",good);
      throw new Error("synthetic rollback after both DDL statements");
    }),/synthetic rollback/);
    await noColumns();
    assert.equal((await db.unsafe("SELECT consumed_at FROM ap106_fixture.approval WHERE nonce=$1",[good.nonce]))[0].consumed_at,null);
    assert.equal((await db.unsafe("SELECT schema_version FROM ap106_fixture.state"))[0].schema_version,24);
    // Parallel independent connections: exactly one transaction may consume.
    const outcome=await Promise.allSettled([call(executor,"apply",good),call(otherExecutor,"apply",good)]);
    assert.equal(outcome.filter(x=>x.status==="fulfilled").length,1);
    assert.equal(outcome.filter(x=>x.status==="rejected").length,1);
    await assert.rejects(call(executor,"apply",good),/no matching fresh approval/);
    const [row]=await db.unsafe("SELECT id,label,distance,note FROM public.ulc_linz_ap106_sample");
    assert.deepEqual({...row},{id:1,label:"synthetic",distance:null,note:null});
    const attrs=await db.unsafe("SELECT attname,attnotnull,atthasdef FROM pg_attribute WHERE attrelid='public.ulc_linz_ap106_sample'::regclass AND attname IN ('distance','note') ORDER BY attname");
    assert.deepEqual(attrs.map(x=>({...x})),[{attname:"distance",attnotnull:false,atthasdef:false},{attname:"note",attnotnull:false,atthasdef:false}]);
    const [receipt]=await db.unsafe("SELECT receipt,consumed_at FROM ap106_fixture.approval WHERE nonce=$1",[good.nonce]);
    assert.ok(receipt.consumed_at);
    assert.equal(receipt.receipt.afterInventorySha256,(await db.unsafe("SELECT ap106_fixture.inventory() AS digest"))[0].digest);
    assert.equal((await db.unsafe("SELECT schema_version FROM ap106_fixture.state"))[0].schema_version,25);
    for(const c of [approver,executor,app,backup,log])
      await assert.rejects(c.unsafe("ALTER TABLE public.ulc_linz_ap106_sample ADD COLUMN forbidden text"),/permission|owner/);
  } finally {
    await Promise.allSettled([...clients,...(db?[db]:[])].map(c=>c.end({timeout:2})));
    try {
      if(created) await admin.unsafe("DROP DATABASE "+name+" WITH (FORCE)");
      for(const role of createdRoles.reverse())await admin.unsafe("DROP ROLE "+role);
    } finally {await admin.end({timeout:2});}
  }
});
