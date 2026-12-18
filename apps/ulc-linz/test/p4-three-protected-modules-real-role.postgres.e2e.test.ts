import { canonicalTestMigrations, canonicalTestTableCount } from "./canonical-test-schema";
import { randomBytes } from "node:crypto";
import { readFile, mkdtemp, writeFile, rm, symlink } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import * as ts from "typescript";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createPostgresDatabase } from "@appbasis/database/postgres-provisioning";
import { PostgresTrainingBlockRepository } from "@appbasis/training-blocks";
import {
  assertUlcDedicatedBlockErasureRoleReady,
  UlcBlockErasureRoleNotReadyError,
} from "../worker/training-block-erasure-role-readiness";
import {
  assertUlcProtectedCatalogProductionReadiness,
  assertUlcProtectedCatalogT54ProductionReadiness,
  UlcProtectedCatalogUnavailableError,
  type UlcProtectedCatalogPreviewReadinessClient,
} from "../worker/exercise-catalog-protected-runtime-readiness";
import {
  assertUlcVerifiedBlockUsageProductionReadiness,
  assertUlcVerifiedBlockUsageT54ProductionReadiness,
  UlcVerifiedBlockUsageUnavailableError,
} from "../worker/training-block-verified-runtime-readiness";
import {
  assertUlcLegacyBlockUsageRoleCutoverReady,
  UlcLegacyBlockUsageCutoverNotReadyError,
} from "../worker/training-block-legacy-rights-cutover";
import {
  assertUlcTrainingDocumentationProductionReadiness,
  assertUlcTrainingDocumentationT54ProductionReadiness,
  UlcTrainingDocumentationProductionUnavailableError,
} from "../worker/training-documentation-production-readiness";

/**
 * P4 private-pilot rehearsal: genuine PostgreSQL 18 SQL privileges and
 * canonical v18 schema against one ephemeral, local-only database.
 * The exact production-role and database-name guards cannot meaningfully
 * be tested against a randomly named DB, so we create 'neondb' only after
 * proving that the local CI database/role names do not already exist.
 *
 * Never connects to Neon, production or Preview. No live app writes.
 * Success is not a legal/lifecycle/production activation approval.
 */
const baseUrl = process.env.DATABASE_URL;
const databaseName = "neondb";
const applicationRole = "ulc_linz_application";
const describeLocal = baseUrl ? describe : describe.skip;
// Dedicated runs in the existing PG job, never in the normal P4 suite.
const historicalRehearsal=process.env.AP10_V24_READINESS_REHEARSAL==="1";
const candidateBase=process.env.AP10_MIGRATION_BASE_SHA;
const candidateMigration=process.env.AP10_MIGRATION_SQL_PATH;
const candidateRehearsal=!!candidateBase||!!candidateMigration;
const migrationRehearsal=historicalRehearsal||candidateRehearsal;
const SHA=/^[a-f0-9]{40}$/;
if(migrationRehearsal&&!baseUrl)throw new Error("AP10 rehearsal requires isolated CI PostgreSQL");
if(historicalRehearsal&&candidateRehearsal||candidateRehearsal&&
    (!SHA.test(candidateBase??"")||!/^apps\/ulc-linz\/migrations\/[0-9]{4}_[a-z0-9_]+\.sql$/.test(candidateMigration??"")))
  throw new Error("AP10 invalid rehearsal source or migration path");
// Actual signed V23 and V24 Worker sources, not reconstructed predicates.
const V23="ce5643856b343c4e8a3bfda44c8ccfbf9087507a";
const V24="686cde6fc670fd22f627dbdb11dd51bccfbff2e7";
const V24_SQL="apps/ulc-linz/migrations/0023_ulc_linz_permission_profile_catalog.sql";
const oldSource=historicalRehearsal?V23:candidateBase;
const migrationPath=historicalRehearsal?V24_SQL:candidateMigration;
const root=fileURLToPath(new URL("../../../",import.meta.url));
function gitText(sha:string,path:string):string {
  if(!SHA.test(sha)||!path||path.includes("..")||!/^[-a-zA-Z0-9_./]+$/.test(path))
    throw new Error("AP10 invalid immutable source locator");
  return execFileSync("git",["show",sha+":"+path],{cwd:root,encoding:"utf8",maxBuffer:2*1024*1024});
}
const oldText=(path:string)=>gitText(oldSource??"",path);
const targetText=async(path:string)=>historicalRehearsal?gitText(V24,path):
  readFile(new URL("../../../"+path,import.meta.url),"utf8");
type SchemaManifest={owners:{migrations:string[]}[]};
const manifestPath="apps/ulc-linz/appbasis.database.json";
const inventoryPath="apps/ulc-linz/privacy/m5-data-inventory.json";
const countFromInventory=(text:string):number=>{
  const n=JSON.parse(text).repositorySchemaReview.declaredTableCount;
  if(!Number.isSafeInteger(n)||n<1)throw new Error("AP10 invalid historical table inventory");
  return n;
};
// Execute retained TS readiness modules with original SQL and dependencies,
// never copied predicates. Unknown dependency structures fail closed.
async function sourceReadinessModules(sha:string) {
  const dir=await mkdtemp(join(tmpdir(),"ulc-ap10-readiness-"));
  const names=["videolab-schema-readiness","exercise-catalog-protected-runtime-readiness",
    "training-block-verified-runtime-readiness","training-documentation-production-readiness"];
  try {
    const sourceFiles=new Map(names.map(name=>[name,gitText(sha,"apps/ulc-linz/worker/"+name+".ts")]));
    if([...sourceFiles.values()].some(s=>s.includes('from "./role-profile-schema-readiness"')))
      sourceFiles.set("role-profile-schema-readiness",gitText(sha,"apps/ulc-linz/worker/role-profile-schema-readiness.ts"));
    for(const [name,source] of sourceFiles) {
      const compiled=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,
        module:ts.ModuleKind.CommonJS},reportDiagnostics:true});
      if(compiled.diagnostics?.some(x=>x.category===ts.DiagnosticCategory.Error))
        throw new Error("AP10 historical TS transpilation failed: "+name);
      let code=compiled.outputText;
      for(const dependency of sourceFiles.keys())code=code.replaceAll('"./'+dependency+'"','"./'+dependency+'.cjs"');
      await writeFile(join(dir,name+".cjs"),code);
    }
    const requireOld=createRequire(import.meta.url);
    const catalog=requireOld(join(dir,names[1]+".cjs")) as typeof import("../worker/exercise-catalog-protected-runtime-readiness");
    const blocks=requireOld(join(dir,names[2]+".cjs")) as typeof import("../worker/training-block-verified-runtime-readiness");
    const documentation=requireOld(join(dir,names[3]+".cjs")) as typeof import("../worker/training-documentation-production-readiness");
    return [
      catalog.assertUlcProtectedCatalogT54ProductionReadiness,
      blocks.assertUlcVerifiedBlockUsageT54ProductionReadiness,
      documentation.assertUlcTrainingDocumentationT54ProductionReadiness,
    ] as const;
  } finally { await rm(dir,{recursive:true,force:true}); }
}
// Archived T29/T54 files contain one explicit outer transaction. Preserve
// the SQL body, let postgres.js own BEGIN/COMMIT to avoid UNSAFE_TRANSACTION.
function outerTransactionBody(source:string):string {
  if((source.match(/^BEGIN;[ \t]*$/gm)??[]).length!==1||
    !/\nCOMMIT;[ \t\r\n]*$/.test(source))throw new Error("AP10 unknown overlay transaction shape");
  return source.replace(/^BEGIN;[ \t]*$/m,"").replace(/\nCOMMIT;[ \t\r\n]*$/,"");
}

// Run the actual historical canonical Worker in an isolated child Vitest
// process. No reconstructed HTTP handler, injected runtime or remote fetch.
// Current dependency links may be reused ONLY for identical tracked trees;
// otherwise the exact archived lockfile/workspace must install successfully.
const HTTP_TEST_TITLE="AP10 exact canonical Worker protected HTTP";
const HTTP_TEST_SOURCE=`
import { expect, it } from "vitest";
import { createCanonicalUlcWorker } from "../worker/canonical-protected";

const origin="https://appbasis-ulc-linz-production.martin-irrgeher.workers.dev";
function local(name:string,role:string) {
  const url=new URL(process.env[name]??"");
  if(!["postgres:","postgresql:"].includes(url.protocol)||
    !["localhost","127.0.0.1"].includes(url.hostname)||url.port!=="5432"||
    url.pathname!=="/neondb"||url.username!==role||!url.password||url.search||url.hash)
    throw Error("AP10 refuses a non-isolated Worker binding");
  return url.toString();
}
it("AP10 exact canonical Worker protected HTTP",async()=>{
  const sha=process.env.AP10_HTTP_SHA;
  const mode=process.env.AP10_HTTP_MODE;
  expect(sha).toMatch(/^[a-f0-9]{40}$/);
  expect(["compatible","incompatible"]).toContain(mode);
  const env={APPBASIS_BASE_URL:origin,APPBASIS_BUILD_SHA:sha,
    HYPERDRIVE:{connectionString:local("AP10_HTTP_APP","ulc_linz_application")},
    SECURITY_LOG_HYPERDRIVE:{connectionString:local("AP10_HTTP_AUDIT","ulc_ap10_fixture_audit")},
    BETTER_AUTH_SECRET:"ap10-local-only-synthetic-identity-secret-2026"};
  const worker=createCanonicalUlcWorker();
  const originalFetch=globalThis.fetch;
  globalThis.fetch=async()=>{throw Error("AP10 prohibits external HTTP");};
  try {
    const send=(path:string)=>worker.fetch(new Request(origin+path),env);
    const build=await send("/api/health/canonical-build");
    expect(build.status).toBe(200);
    expect(await build.json()).toMatchObject({kind:"ulc-linz-k04-canonical",gitSha:sha});
    expect((await send("/api/health")).status).toBe(200);
    for(const path of ["/api/auth/session","/api/modules/training-plans",
      "/api/modules/training-documentation","/api/modules/training-blocks",
      "/api/modules/exercise-catalog/options","/api/modules/kindertraining/calendar",
      "/api/modules/kindertraining/session"]) {
      const result=await send(path);
      if(mode==="incompatible"){
        expect(result.status,path).toBe(500);
        expect(await result.json(),path).toMatchObject({error:{code:"INTERNAL_ERROR"}});
      }else{
        expect([401,403],path).toContain(result.status);
      }
    }
  }finally{globalThis.fetch=originalFetch;}
},60_000);
`;
const archiveDirs=new Map<string,string>();
const gitRef=(ref:string)=>execFileSync("git",["rev-parse",ref],{cwd:root,encoding:"utf8"}).trim();
const childEnv=()=>({PATH:process.env.PATH,HOME:process.env.HOME,
  TMPDIR:process.env.TMPDIR,CI:"true"});
async function archivedWorker(sha:string):Promise<string>{
  if(!SHA.test(sha)||gitRef(sha)!==sha)throw Error("AP10 exact Worker SHA required");
  const cached=archiveDirs.get(sha);
  if(cached)return cached;
  const dir=await mkdtemp(join(tmpdir(),"ulc-ap10-worker-"));
  archiveDirs.set(sha,dir);
  const bytes=execFileSync("git",["archive","--format=tar",sha],
    {cwd:root,maxBuffer:64*1024*1024});
  execFileSync("tar",["-xf","-","-C",dir],{input:bytes});
  const shared=["packages","modules","package.json","pnpm-lock.yaml","pnpm-workspace.yaml",
    ".npmrc","tsconfig.base.json","apps/ulc-linz/package.json"];
  const identical=shared.every(path=>gitRef(sha+":"+path)===gitRef("HEAD:"+path));
  if(identical){
    execFileSync("git",["diff","--quiet","HEAD","--",...shared],{cwd:root});
    const untracked=execFileSync("git",["ls-files","--others","--exclude-standard","--","packages","modules"],{cwd:root,encoding:"utf8"});
    if(untracked.trim())throw Error("AP10 refuses untracked shared dependency sources");
    await symlink(join(root,"node_modules"),join(dir,"node_modules"),"dir");
    await symlink(join(root,"apps/ulc-linz/node_modules"),join(dir,"apps/ulc-linz/node_modules"),"dir");
  }else{
    execFileSync("pnpm",["install","--frozen-lockfile","--ignore-scripts","--prefer-offline"],
      {cwd:dir,env:childEnv(),stdio:"inherit",timeout:120_000});
  }
  await writeFile(join(dir,"apps/ulc-linz/test/ap10-generated-canonical-http.test.ts"),
    HTTP_TEST_SOURCE,{flag:"wx"});
  return dir;
}
async function canonicalHttp(sha:string,appUrl:URL,auditUrl:URL,compatible:boolean,phase:string){
  const dir=await archivedWorker(sha);
  const appDir=join(dir,"apps/ulc-linz");
  const report=join(dir,"ap10-http-report.json");
  await rm(report,{force:true});
  execFileSync(process.execPath,[join(appDir,"node_modules/vitest/vitest.mjs"),"run",
    "--maxWorkers=1","test/ap10-generated-canonical-http.test.ts",
    "--reporter=json","--outputFile="+report],{cwd:appDir,stdio:"inherit",timeout:75_000,
    env:{...childEnv(),AP10_HTTP_SHA:sha,AP10_HTTP_MODE:compatible?"compatible":"incompatible",
      AP10_HTTP_APP:appUrl.toString(),AP10_HTTP_AUDIT:auditUrl.toString()}});
  const result=JSON.parse(await readFile(report,"utf8"));
  const cases=result.testResults?.flatMap((x:{assertionResults:unknown[]})=>x.assertionResults);
  expect(result.success).toBe(true);
  expect(result.numPassedTests).toBe(1);
  expect(result.numFailedTests).toBe(0);
  expect(cases).toHaveLength(1);
  expect(cases[0]).toMatchObject({title:HTTP_TEST_TITLE,status:"passed"});
  console.log("AP10 canonical Worker HTTP "+phase+" "+sha+" "+(compatible?"protected DENIED as expected":"INCOMPATIBLE DENIED as expected"));
}

if (baseUrl) {
  const base = new URL(baseUrl);
  if (
    !["postgres:", "postgresql:"].includes(base.protocol) ||
    !["localhost", "127.0.0.1"].includes(base.hostname) ||
    base.search !== "" || base.hash !== "" ||
    base.port !== "5432" ||
    base.username !== "postgres" ||
    base.pathname !== "/appbasis_identity_e2e"
  ) {
    throw new Error("P4 role rehearsal requires the disposable localhost CI PostgreSQL service only.");
  }
}

describeLocal("P4 protected production role admission on real disposable canonical PostgreSQL", () => {
  const admin = baseUrl ? createPostgresDatabase(baseUrl) : null;
  const secret = randomBytes(18).toString("hex");
  const erasureSecret = randomBytes(18).toString("hex");
  const erasureRole = "ulc_linz_erasure";
  const auditRole = "ulc_ap10_fixture_audit";
  const auditSecret = randomBytes(18).toString("hex");
  const isolatedUrl = baseUrl ? new URL(baseUrl) : null;
  const appUrl = baseUrl ? new URL(baseUrl) : null;
  const erasureUrl = baseUrl ? new URL(baseUrl) : null;
  const auditUrl = baseUrl ? new URL(baseUrl) : null;
  if(auditUrl){auditUrl.pathname="/"+databaseName;auditUrl.username=auditRole;auditUrl.password=auditSecret;}
  if (isolatedUrl) isolatedUrl.pathname = "/" + databaseName;
  if (appUrl) {
    appUrl.pathname = "/" + databaseName;
    appUrl.username = applicationRole;
    appUrl.password = secret;
  }
  if (erasureUrl) {
    erasureUrl.pathname = "/" + databaseName;
    erasureUrl.username = erasureRole;
    erasureUrl.password = erasureSecret;
  }

  type Database = ReturnType<typeof createPostgresDatabase>;
  let owner: Database | null = null;
  let app: Database | null = null;
  let erasure: Database | null = null;
  let createdDatabase = false;
  let createdRole = false;
  let createdErasureRole = false;
  let createdAuditRole = false;
  function database(): Database {
    if (!owner) throw new Error("P4 disposable schema was not initialized.");
    return owner;
  }
  function ordinaryApp(): Database {
    if (!app) throw new Error("P4 disposable app principal was not initialized.");
    return app;
  }
  function erasureOwner(): Database {
    if (!erasure) throw new Error("P4 isolated erasure role was not initialized.");
    return erasure;
  }
  function adapter(connection: Database): UlcProtectedCatalogPreviewReadinessClient {
    return {
      begin<T>(callback: (transaction: {
        unsafe(query: string, parameters?: Array<string | number | boolean | null>):
          PromiseLike<readonly Record<string, unknown>[]>;
      }) => Promise<T>): Promise<T> {
        return connection.client.begin(async transaction => callback({
          unsafe(query, parameters) { return transaction.unsafe(query, parameters); },
        }));
      },
    };
  }

  beforeAll(async () => {
    if (!admin || !isolatedUrl || !appUrl || !erasureUrl) {
      throw new Error("Missing P4 localhost connection.");
    }
    const existing = await admin.client.unsafe(
      "SELECT EXISTS(SELECT 1 FROM pg_database WHERE datname = $1) AS db, " +
      "EXISTS(SELECT 1 FROM pg_roles WHERE rolname = $2) AS principal, " +
      "EXISTS(SELECT 1 FROM pg_roles WHERE rolname = $3) AS erasure, " +
      "EXISTS(SELECT 1 FROM pg_roles WHERE rolname = $4) AS audit",
      [databaseName, applicationRole, erasureRole, auditRole],
    );
    if (existing[0]?.db !== false || existing[0]?.principal !== false ||
        existing[0]?.erasure !== false || (migrationRehearsal && existing[0]?.audit !== false)) {
      throw new Error("P4 refuses an existing database or login role: no destructive reuse.");
    }
    await admin.client.unsafe(
      "CREATE ROLE " + applicationRole + " LOGIN PASSWORD '" + secret + "'",
    );
    createdRole = true;
    await admin.client.unsafe(
      "CREATE ROLE " + erasureRole +
      " LOGIN NOINHERIT PASSWORD '" + erasureSecret + "'",
    );
    createdErasureRole = true;
    if(migrationRehearsal){
      await admin.client.unsafe("CREATE ROLE "+auditRole+" LOGIN PASSWORD '"+auditSecret+"'");
      createdAuditRole=true;
    }
    await admin.client.unsafe("CREATE DATABASE " + databaseName);
    createdDatabase = true;
    owner = createPostgresDatabase(isolatedUrl.toString());

    const manifest = JSON.parse(await targetText(manifestPath)) as SchemaManifest;
    const migrations=historicalRehearsal?manifest.owners.flatMap(o=>o.migrations):
      await canonicalTestMigrations(manifest);
    if (!migrations.some(x => x.endsWith("0017_ulc_linz_training_subject_write_fence.sql"))) {
      throw new Error("P4 requires the published training subject write fence.");
    }
    if(migrationRehearsal) {
      const old=JSON.parse(oldText(manifestPath)) as SchemaManifest;
      expect(migrations.at(-1)).toBe(migrationPath);
      expect(migrations.slice(0,-1)).toEqual(old.owners.flatMap(o=>o.migrations));
    }
    for (const path of migrationRehearsal?migrations.slice(0,-1):migrations) {
      const sql=await targetText(path);
      if(migrationRehearsal)expect(sql).toBe(oldText(path));
      for (const statement of sql.split("--> statement-breakpoint")) {
        if (statement.trim()) await database().client.unsafe(statement);
      }
    }
    const tables = await database().client.unsafe(
      "SELECT count(*)::int AS count FROM pg_catalog.pg_tables WHERE schemaname='public'",
    );
    const expectedCount=migrationRehearsal?countFromInventory(oldText(inventoryPath)):
      await canonicalTestTableCount();
    if (tables[0]?.count !== expectedCount)
      throw new Error("PostgreSQL schema differs from reviewed table inventory.");

    // Grant only operations explicitly verified by the three production checks.
    // In particular NEVER GRANT any app access to the training-subject marker.
    const grants = [
      ["SELECT, INSERT, UPDATE", "appbasis_exercise_catalog_item"],
      ["SELECT, INSERT, DELETE", "appbasis_exercise_catalog_favorite"],
      ["SELECT, INSERT, DELETE", "appbasis_exercise_catalog_parameter"],
      ["SELECT, INSERT, DELETE", "appbasis_exercise_catalog_audience"],
      ["SELECT, INSERT, DELETE", "appbasis_exercise_catalog_video"],
      ["SELECT, INSERT, DELETE", "appbasis_exercise_catalog_similarity"],
      ["SELECT", "appbasis_exercise_catalog_favorite_deletion"],
      ["INSERT, SELECT", "appbasis_training_block_usage_subject"],
      ["SELECT", "appbasis_training_block_usage_subject_deletion"],
      ["SELECT, INSERT", "appbasis_training_block_usage"],
      // The verified writer resolves its block through INSERT ... SELECT;
      // real production grants this exact read privilege to the app role.
      ["SELECT", "appbasis_training_block"],
      ["SELECT", "appbasis_training_plan"],
      ["SELECT", "appbasis_training_plan_revision"],
      ["SELECT", "appbasis_training_plan_revision_item"],
      ["SELECT, INSERT, UPDATE", "appbasis_training_documentation"],
      ["SELECT, INSERT", "appbasis_training_documentation_revision"],
      ["SELECT", "appbasis_training_documentation_subject_deletion"],
      // v20: the new subsystem is isolated; exact DML, no TRUNCATE/TRIGGER.
      ["SELECT, INSERT", "ulc_linz_video_catalog"],
       ["SELECT, INSERT, UPDATE", "ulc_linz_video_athlete_selection"],
      ["SELECT, INSERT, UPDATE, DELETE", "ulc_linz_video_measurement"],
      ["SELECT, INSERT, DELETE", "ulc_linz_video_sync_grant"],
    ] as const;
    await database().client.unsafe("GRANT USAGE ON SCHEMA public TO " + applicationRole);
    for (const [operations, table] of grants) {
      await database().client.unsafe(
        "GRANT " + operations + " ON public." + table + " TO " + applicationRole,
      );
    }

    await database().client.unsafe("GRANT EXECUTE ON FUNCTION public.ulc_linz_video_statistic_delete(text,text) TO " + applicationRole);

    // Dedicated owner-specific privileges. Erasure never runs with the broad
    // migration database owner or the HTTP application's SQL identity.
    await database().client.unsafe(
      "GRANT USAGE ON SCHEMA public TO " + erasureRole,
    );
    for (const [operations, table] of [
      ["SELECT, DELETE", "appbasis_training_block_usage"],
      ["SELECT", "appbasis_training_block_usage_subject"],
      ["SELECT, INSERT, UPDATE", "appbasis_training_block_usage_subject_deletion"],
    ] as const) {
      await database().client.unsafe(
        "GRANT " + operations + " ON public." + table + " TO " + erasureRole,
      );
    }
    if(migrationRehearsal){
      // The exact canonical production origin also requires the calendar
      // fence and dedicated log-ingest binding, not an owner connection.
      await database().client.unsafe("GRANT SELECT, INSERT, UPDATE ON public.ulc_linz_registration_calendar_rule, public.ulc_linz_registration_calendar_exception TO "+applicationRole);
      await admin.client.unsafe("GRANT ulc_linz_security_event_ingest TO "+auditRole);
    }
    app = createPostgresDatabase(appUrl.toString());
    erasure = createPostgresDatabase(erasureUrl.toString());
    const current = await ordinaryApp().client.unsafe(
      "SELECT current_database() AS database_name, current_user AS principal_name",
    );
    expect(current[0]).toMatchObject({
      database_name: databaseName, principal_name: applicationRole,
    });
  }, 120_000);

  afterAll(async () => {
    // Remove only test-created archives, not installed shared dependencies.
    for(const dir of archiveDirs.values())await rm(dir,{recursive:true,force:true});
    archiveDirs.clear();
    // Disconnect before a database drop. Never drop a pre-existing database.
    if (app) { await app.client.end(); app = null; }
    if (erasure) { await erasure.client.end(); erasure = null; }
    if (owner) { await owner.client.end(); owner = null; }
    if (admin) {
      try {
        if (createdDatabase) {
          await admin.client.unsafe("DROP DATABASE " + databaseName + " WITH (FORCE)");
          createdDatabase = false;
        }
        if (createdRole) {
          await admin.client.unsafe("DROP ROLE " + applicationRole);
          createdRole = false;
        }
        if(createdAuditRole){
          await admin.client.unsafe("DROP ROLE "+auditRole);
          createdAuditRole=false;
        }
        if (createdErasureRole) {
          await admin.client.unsafe("DROP ROLE " + erasureRole);
          createdErasureRole = false;
        }
      } finally {
        await admin.client.end();
      }
    }
  }, 120_000);

  // This inventory is of the disposable fixture, not a readback of production.
  // OIDs are intentionally stable across the two reads of the SAME database.
  type SecurityRow={kind:string;object_id:string;relation_id:string;state:string};
  async function captureFixtureSecurity():Promise<SecurityRow[]> {
    const rows=await database().client.unsafe(`
      SELECT 'role' AS kind,r.oid::text AS object_id,'' AS relation_id,
        jsonb_build_array(r.rolname,r.rolsuper,r.rolinherit,r.rolcreaterole,r.rolcreatedb,
          r.rolcanlogin,r.rolreplication,r.rolbypassrls,r.rolconnlimit,r.rolvaliduntil,r.rolconfig)::text AS state
      FROM pg_catalog.pg_roles r
      UNION ALL
      SELECT 'membership',m.oid::text,'',
        jsonb_build_array(m.roleid,m.member,m.grantor,m.admin_option,m.inherit_option,m.set_option)::text
      FROM pg_catalog.pg_auth_members m
      UNION ALL
      SELECT 'role-setting',s.setdatabase::text||':'||s.setrole::text,'',s.setconfig::text
      FROM pg_catalog.pg_db_role_setting s WHERE s.setdatabase IN (0,
        (SELECT oid FROM pg_catalog.pg_database WHERE datname=current_database()))
      UNION ALL
      SELECT 'default-acl',d.oid::text,'',jsonb_build_array(d.defaclrole,d.defaclnamespace,d.defaclobjtype,d.defaclacl)::text
      FROM pg_catalog.pg_default_acl d
      UNION ALL
      SELECT 'schema',n.oid::text,'',jsonb_build_array(n.nspname,n.nspowner,n.nspacl)::text
      FROM pg_catalog.pg_namespace n WHERE n.nspname='public'
      UNION ALL
      SELECT 'relation',c.oid::text,c.oid::text,
        jsonb_build_array(c.relname,c.relkind,c.relowner,c.relacl,c.relrowsecurity,c.relforcerowsecurity)::text
      FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='public' AND c.relkind IN ('r','p','v','m','S','f')
      UNION ALL
      SELECT 'column',a.attrelid::text||':'||a.attnum::text,a.attrelid::text,COALESCE(a.attacl::text,'')
      FROM pg_catalog.pg_attribute a JOIN pg_catalog.pg_class c ON c.oid=a.attrelid
        JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='public' AND c.relkind IN ('r','p','v','m','f') AND a.attnum>0 AND NOT a.attisdropped
      UNION ALL
      SELECT 'routine',p.oid::text,'',jsonb_build_array(p.proname,p.proowner,p.proacl,p.prosecdef,p.proconfig,
        pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(CASE WHEN p.prokind IN ('f','p') THEN pg_catalog.pg_get_functiondef(p.oid) ELSE p.prosrc END,'UTF8')),'hex'))::text
      FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public'
      UNION ALL
      SELECT 'trigger',t.oid::text,t.tgrelid::text,
        jsonb_build_array(t.tgenabled,pg_catalog.pg_get_triggerdef(t.oid))::text
      FROM pg_catalog.pg_trigger t JOIN pg_catalog.pg_class c ON c.oid=t.tgrelid
        JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='public' AND NOT t.tgisinternal
      UNION ALL
      SELECT 'policy',p.oid::text,p.polrelid::text,
        jsonb_build_array(p.polname,p.polcmd,p.polpermissive,p.polroles,
          pg_catalog.pg_get_expr(p.polqual,p.polrelid),pg_catalog.pg_get_expr(p.polwithcheck,p.polrelid))::text
      FROM pg_catalog.pg_policy p JOIN pg_catalog.pg_class c ON c.oid=p.polrelid
        JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public'
      ORDER BY kind,object_id
    `);
    const captured=rows.map(row=>({kind:String(row.kind),object_id:String(row.object_id),
      relation_id:String(row.relation_id),state:String(row.state)}));
    if(captured.length===0||new Set(captured.map(row=>row.kind+":"+row.object_id)).size!==captured.length)
      throw new Error("AP10 fixture security inventory missing or ambiguous");
    return captured;
  }
  function assertExistingFixtureSecurityUnchanged(before:SecurityRow[],after:SecurityRow[]) {
    const key=(r:SecurityRow)=>r.kind+":"+r.object_id;
    const previous=new Map(before.map(r=>[key(r),rstate(r)]));
    const current=new Map(after.map(r=>[key(r),rstate(r)]));
    const oldRelations=new Set(before.filter(r=>r.kind==="relation").map(r=>r.object_id));
    function rstate(r:SecurityRow){return JSON.stringify([r.relation_id,r.state]);}
    for(const [id,value] of previous)
      if(current.get(id)!==value)throw new Error("AP10 fixture security metadata changed: "+id);
    for(const row of after) {
      if(previous.has(key(row)))continue;
      if(["role","membership","role-setting","default-acl","schema"].includes(row.kind)||
        (row.kind==="column"&&row.state!=="")||
        (["trigger","policy"].includes(row.kind)&&oldRelations.has(row.relation_id)))
        throw new Error("AP10 fixture security metadata changed: unexpected "+row.kind);
    }
    // New objects (including deliberate V24 catalog grants) need their
    // own reviewed ACL evidence; this check preserves existing security.
  }

  async function rehearseMigration(expectOldCompatible:boolean) {
    // Reproduce production-only T29/T54 overlay in disposable neondb with
    // non-owning app role. Only pre-existing privileges required by T29.
    await database().client.unsafe("GRANT UPDATE ON public.appbasis_exercise_catalog_parameter, "+
      "public.ulc_linz_exercise_parameter, public.ulc_linz_exercise_catalog_item TO "+applicationRole);
    for(const path of ["tooling/ulc-linz-t29-exercise-options-migration.sql",
      "apps/ulc-linz/proposals/t54/migrations/option-delete-privilege.sql"]) {
      const source=oldText(path);
      expect(await targetText(path)).toBe(source);
      await database().client.begin(async tx=>{await tx.unsafe(outerTransactionBody(source));});
    }
    const count=async()=>Number((await database().client.unsafe(
      "SELECT count(*)::int AS count FROM pg_catalog.pg_tables WHERE schemaname='public'"))[0]?.count);
    expect(await count()).toBe(countFromInventory(oldText(inventoryPath))+1);
    const oldChecks=await sourceReadinessModules(oldSource??"");
    const sql=adapter(ordinaryApp());
    for(const check of oldChecks)await expect(check(sql)).resolves.toBeUndefined();
    if(!appUrl||!auditUrl||!oldSource)throw Error("AP10 isolated HTTP bindings missing");
    await canonicalHttp(oldSource,appUrl,auditUrl,true,"old/old");
    const beforeSecurity=await captureFixtureSecurity();
    const migration=await targetText(migrationPath??"");
    await database().client.begin(async tx=>{
      for(const statement of migration.split("--> statement-breakpoint"))
        if(statement.trim())await tx.unsafe(statement);
    });
    assertExistingFixtureSecurityUnchanged(beforeSecurity,await captureFixtureSecurity());
    expect(await count()).toBe(countFromInventory(await targetText(inventoryPath))+1);
    // Historical negative outcome is NOT migration-first compatibility PASS.
    for(const check of oldChecks) {
      if(expectOldCompatible)await expect(check(sql)).resolves.toBeUndefined();
      else await expect(check(sql)).rejects.toThrow();
    }
    await canonicalHttp(oldSource,appUrl,auditUrl,expectOldCompatible,"old/target");
    const newChecks=historicalRehearsal?await sourceReadinessModules(V24):
      [assertUlcProtectedCatalogT54ProductionReadiness,assertUlcVerifiedBlockUsageT54ProductionReadiness,
        assertUlcTrainingDocumentationT54ProductionReadiness] as const;
    for(const check of newChecks)await expect(check(sql)).resolves.toBeUndefined();
    const candidate=historicalRehearsal?V24:gitRef("HEAD");
    await canonicalHttp(candidate,appUrl,auditUrl,true,"candidate/target");
    // Run the previous exact Worker again AFTER the candidate. A known
    // incompatible historical rollback must still fail closed.
    if(expectOldCompatible)
      for(const check of oldChecks)await expect(check(sql)).resolves.toBeUndefined();
    await canonicalHttp(oldSource,appUrl,auditUrl,expectOldCompatible,"rollback/target");
  }
  it.skipIf(!historicalRehearsal)("AP10 historical V24 readiness regression", async () => {
    await rehearseMigration(false);
    console.log("AP10 historical V23 on 75 PASS; V23 on 76 DENIED; signed V24 on 76 PASS (readiness and protected HTTP admission; migration-first STOP)");
    // Positive control: an ordinary nullable column on the same local V24
    // database must leave existing ACLs and signed V24 readiness unchanged.
    // No repository migration or production permission changes here.
    const before=await captureFixtureSecurity();
    await database().client.unsafe("ALTER TABLE public.ulc_linz_training_attendance ADD COLUMN ap10_fixture_nullable text");
    assertExistingFixtureSecurityUnchanged(before,await captureFixtureSecurity());
    const signedChecks=await sourceReadinessModules(V24);
    for(const check of signedChecks)await expect(check(adapter(ordinaryApp()))).resolves.toBeUndefined();
    if(!appUrl||!auditUrl)throw Error("AP10 isolated HTTP bindings missing");
    await canonicalHttp(V24,appUrl,auditUrl,true,"nullable-column");
    // Negative control: direct ACL drift on an existing relation must be
    // detected independently of readiness, and restored before cleanup.
    await database().client.unsafe("GRANT UPDATE ON public.ulc_linz_permission_profile_catalog TO "+applicationRole);
    try {
      const afterGrant=await captureFixtureSecurity();
      expect(()=>assertExistingFixtureSecurityUnchanged(before,afterGrant)).toThrow(/fixture security metadata changed/);
    } finally {
      await database().client.unsafe("REVOKE UPDATE ON public.ulc_linz_permission_profile_catalog FROM "+applicationRole);
    }
    assertExistingFixtureSecurityUnchanged(before,await captureFixtureSecurity());
    for(const check of signedChecks)await expect(check(adapter(ordinaryApp()))).resolves.toBeUndefined();
    console.log("AP10 signed V24 synthetic nullable-column readiness/HTTP admission PASS; existing fixture security unchanged; deliberate ACL drift DENIED");
  },360_000);
  it.skipIf(!candidateRehearsal)("AP10 candidate migration readiness gate", async()=>{
    await rehearseMigration(true);
    console.log("AP10 exact signed-source old/old, old/target and candidate/target plus old/target repeat readiness/anonymous HTTP admission PASS; existing fixture security unchanged; authenticated HTTP, complete production ACL and DB GO remain separate");
  },360_000);

  it("admits only the dedicated erasure SQL user; rejects app and generic owner", async () => {
    await expect(assertUlcDedicatedBlockErasureRoleReady(
      adapter(erasureOwner()), "production",
    )).resolves.toBeUndefined();
    await expect(assertUlcDedicatedBlockErasureRoleReady(
      adapter(ordinaryApp()), "production",
    )).rejects.toBeInstanceOf(UlcBlockErasureRoleNotReadyError);
    await expect(assertUlcDedicatedBlockErasureRoleReady(
      adapter(database()), "production",
    )).rejects.toBeInstanceOf(UlcBlockErasureRoleNotReadyError);
  });

  it("rejects partial INSERT grants on usage and attribution despite missing table grants", async () => {
    const roleSql = adapter(erasureOwner());
    const cases = [
      ["appbasis_training_block_usage", "note"],
      ["appbasis_training_block_usage_subject", "subject_id"],
    ] as const;
    for (const [table, column] of cases) {
      const target = "public." + table;
      await database().client.unsafe(
        "GRANT INSERT (" + column + ") ON " + target + " TO " + erasureRole,
      );
      try {
        const grants = await erasureOwner().client.unsafe(
          "SELECT has_table_privilege(current_user,$1,'INSERT') AS full_table, " +
          "has_any_column_privilege(current_user,$1,'INSERT') AS any_column",
          [target],
        );
        expect(grants).toEqual([{ full_table: false, any_column: true }]);
        await expect(assertUlcDedicatedBlockErasureRoleReady(
          roleSql, "production",
        )).rejects.toBeInstanceOf(UlcBlockErasureRoleNotReadyError);
      } finally {
        await database().client.unsafe(
          "REVOKE INSERT (" + column + ") ON " + target + " FROM " + erasureRole,
        );
      }
      await expect(assertUlcDedicatedBlockErasureRoleReady(
        roleSql, "production",
      )).resolves.toBeUndefined();
    }
  });

  it("denies excess column UPDATE and foreign-table writes for erasure user", async () => {
    const sql = adapter(erasureOwner());
    await database().client.unsafe(
      "GRANT UPDATE (note) ON public.appbasis_training_block_usage TO " + erasureRole,
    );
    try {
      await expect(assertUlcDedicatedBlockErasureRoleReady(sql, "production"))
        .rejects.toBeInstanceOf(UlcBlockErasureRoleNotReadyError);
    } finally {
      await database().client.unsafe(
        "REVOKE UPDATE (note) ON public.appbasis_training_block_usage FROM " + erasureRole,
      );
    }
    await expect(assertUlcDedicatedBlockErasureRoleReady(sql, "production"))
      .resolves.toBeUndefined();
    await database().client.unsafe(
      "GRANT INSERT ON public.ulc_linz_training_attendance TO " + erasureRole,
    );
    try {
      await expect(assertUlcDedicatedBlockErasureRoleReady(sql, "production"))
        .rejects.toBeInstanceOf(UlcBlockErasureRoleNotReadyError);
    } finally {
      await database().client.unsafe(
        "REVOKE INSERT ON public.ulc_linz_training_attendance FROM " + erasureRole,
      );
    }
    await expect(assertUlcDedicatedBlockErasureRoleReady(sql, "production"))
      .resolves.toBeUndefined();
  });

  it("allows all three production preflights together with real role, schema, ACLs and SQL triggers", async () => {
    const sql = adapter(ordinaryApp());
    await expect(assertUlcProtectedCatalogProductionReadiness(sql)).resolves.toBeUndefined();
    await expect(assertUlcVerifiedBlockUsageProductionReadiness(sql)).resolves.toBeUndefined();
    await expect(assertUlcTrainingDocumentationProductionReadiness(sql)).resolves.toBeUndefined();

    const guardFunctions = await database().client.unsafe(
      "SELECT proname, has_function_privilege($1, oid, 'EXECUTE') AS app_execute " +
      "FROM pg_proc WHERE proname IN " +
      "('appbasis_training_documentation_guard_root_insert'," +
      "'appbasis_training_documentation_guard_revision_write') ORDER BY proname",
      [applicationRole],
    );
    expect(guardFunctions).toHaveLength(2);
    expect(guardFunctions.every(x => x.app_execute === false)).toBe(true);
  });

  it("cannot access either private owner marker by direct SELECT or INSERT", async () => {
    await expect(ordinaryApp().client.unsafe(
      "SELECT count(*) FROM public.ulc_linz_training_subject_deletion",
    )).rejects.toThrow(/permission denied/i);
    await expect(ordinaryApp().client.unsafe(
      "INSERT INTO public.ulc_linz_training_subject_deletion " +
      "(organization_id, athlete_id, completed_at, purge_after) " +
      "VALUES ('synthetic-p4','subject-p4',now(),now()+interval '35 days')",
    )).rejects.toThrow(/permission denied/i);
  });

  it("fails closed if a required catalog write grant is revoked, then recovers after exact restoration", async () => {
    const sql = adapter(ordinaryApp());
    await database().client.unsafe(
      "REVOKE INSERT ON public.appbasis_exercise_catalog_favorite FROM " + applicationRole,
    );
    try {
      await expect(assertUlcProtectedCatalogProductionReadiness(sql))
        .rejects.toBeInstanceOf(UlcProtectedCatalogUnavailableError);
      await expect(assertUlcVerifiedBlockUsageProductionReadiness(sql)).resolves.toBeUndefined();
    } finally {
      await database().client.unsafe(
        "GRANT INSERT ON public.appbasis_exercise_catalog_favorite TO " + applicationRole,
      );
    }
    await expect(assertUlcProtectedCatalogProductionReadiness(sql)).resolves.toBeUndefined();
  });

  it("blocks unauthorized direct mutation grants on subject usage and its deletion marker", async () => {
    const sql = adapter(ordinaryApp());
    for (const [table, privilege] of [
      ["appbasis_training_block_usage_subject", "DELETE"],
      ["appbasis_training_block_usage_subject_deletion", "INSERT"],
    ] as const) {
      await database().client.unsafe(
        "GRANT " + privilege + " ON public." + table + " TO " + applicationRole,
      );
      try {
        await expect(assertUlcVerifiedBlockUsageProductionReadiness(sql))
          .rejects.toBeInstanceOf(UlcVerifiedBlockUsageUnavailableError);
      } finally {
        await database().client.unsafe(
          "REVOKE " + privilege + " ON public." + table + " FROM " + applicationRole,
        );
      }
      await expect(assertUlcVerifiedBlockUsageProductionReadiness(sql))
        .resolves.toBeUndefined();
    }
  });

  it("rejects column-scoped mutation grants in both ACTIVE preview and production admission paths", async () => {
    const sql = adapter(ordinaryApp());
    const variants = [
      ["appbasis_training_block_usage_subject", "UPDATE", "subject_id"],
      ["appbasis_training_block_usage_subject_deletion", "INSERT", "subject_id"],
      ["appbasis_training_block_usage_subject_deletion", "UPDATE", "purge_after"],
    ] as const;
    await expect(assertUlcVerifiedBlockUsageProductionReadiness(sql))
      .resolves.toBeUndefined();
    for (const [table, operation, column] of variants) {
      const target = "public." + table;
      await database().client.unsafe(
        "GRANT " + operation + " (" + column + ") ON " + target +
        " TO " + applicationRole,
      );
      try {
        const effective = await ordinaryApp().client.unsafe(
          "SELECT has_table_privilege(current_user,$1,$2) AS table_level, " +
          "has_any_column_privilege(current_user,$1,$2) AS column_effective",
          [target, operation],
        );
        expect(effective).toEqual([{table_level:false,column_effective:true}]);
        await expect(assertUlcVerifiedBlockUsageProductionReadiness(sql))
          .rejects.toBeInstanceOf(UlcVerifiedBlockUsageUnavailableError);
      } finally {
        await database().client.unsafe(
          "REVOKE " + operation + " (" + column + ") ON " + target +
          " FROM " + applicationRole,
        );
      }
      await expect(assertUlcVerifiedBlockUsageProductionReadiness(sql))
        .resolves.toBeUndefined();
    }
  });

  it("keeps protected verified-subject usage idempotent after real app ACL cutover", async () => {
    const applicationSql = ordinaryApp().client;
    // These are the actual production user/database names in an isolated
    // localhost-only PostgreSQL DB. No elevated migration-owner connection
    // is used by the writer, and UPDATE/DELETE are forbidden by real ACLs.
    await expect(assertUlcLegacyBlockUsageRoleCutoverReady(
      adapter(ordinaryApp()), "production",
    )).resolves.toBeUndefined();
    await expect(assertUlcVerifiedBlockUsageProductionReadiness(
      adapter(ordinaryApp()),
    )).resolves.toBeUndefined();

    const organizationId = "p4-verified-post-cutover";
    const blockId = "p4-post-cutover-block";
    const subjectId = "p4-post-cutover-subject";
    const usageId = "p4-post-cutover-usage";
    await database().client.begin(async transaction => {
      await transaction.unsafe(
        "INSERT INTO public.appbasis_training_block(id,organization_id) VALUES ($1,$2)",
        [blockId, organizationId],
      );
      await transaction.unsafe(
        `INSERT INTO public.appbasis_training_block_revision
          (organization_id,block_id,revision,name)
          VALUES ($1,$2,1,'P4 synthetic post-cutover block')`,
        [organizationId, blockId],
      );
    });

    const usageWriter = new PostgresTrainingBlockRepository(applicationSql);
    const event = {
      organizationId, id: usageId, blockId,
      occurredAt: "2026-11-22T12:00:00.000Z",
      sourceKind: "training_plan" as const,
      sourceRef: "p4-plan:p4-item", note: null,
    };
    const input = {
      event, subjectId, sourcePlanId: "p4-plan", sourceItemId: "p4-item",
    };
    // First insert AND replay use the ordinary application SQL login:
    // SELECT/INSERT allowed, UPDATE/DELETE (including SELECT FOR UPDATE) denied.
    await expect(usageWriter.recordVerifiedSubjectUsageOnce(input))
      .resolves.toEqual(event);
    await expect(usageWriter.recordVerifiedSubjectUsageOnce(input))
      .resolves.toEqual(event);
    const beforeDeletion = await applicationSql.unsafe(
      `SELECT count(*)::int AS count FROM public.appbasis_training_block_usage
         WHERE organization_id=$1 AND id=$2`, [organizationId, usageId],
    );
    expect(beforeDeletion).toEqual([{count: 1}]);
    const assigned = await applicationSql.unsafe(
      `SELECT count(*)::int AS count FROM public.appbasis_training_block_usage_subject
         WHERE organization_id=$1 AND usage_id=$2 AND subject_id=$3`,
      [organizationId, usageId, subjectId],
    );
    expect(assigned).toEqual([{count: 1}]);

    // The separate minimal erasure role (only a synthetic LOGIN in this
    // disposable test, NOLOGIN in real production) atomically creates the
    // tombstone and deletes attributed usage. The ordinary app cannot delete.
    await expect(new PostgresTrainingBlockRepository(
      erasureOwner().client,
    ).markSubjectDeletedAndRemoveAttributedUsage(
      organizationId, subjectId, new Date("2026-11-22T13:00:00.000Z"),
    )).resolves.toEqual({markerInserted:true,deletedUsageEvents:1});
    await expect(usageWriter.recordVerifiedSubjectUsageOnce(input))
      .rejects.toThrow(/deletion marker/);

    // A direct SQL replay by the otherwise INSERT-privileged app role must
    // fail in the DB trigger, rolling back the legacy usage INSERT as well.
    await expect(applicationSql.begin(async transaction => {
      await transaction.unsafe(
        `INSERT INTO public.appbasis_training_block_usage
          (organization_id,id,block_id,occurred_at,source_kind,source_ref,note)
          VALUES ($1,$2,$3,$4::timestamptz,'training_plan',$5,NULL)`,
        [organizationId, "p4-post-cutover-replay", blockId, event.occurredAt, event.sourceRef],
      );
      await transaction.unsafe(
        `INSERT INTO public.appbasis_training_block_usage_subject
          (organization_id,usage_id,subject_id,source_plan_id,source_item_id)
          VALUES ($1,$2,$3,'p4-plan','p4-item')`,
        [organizationId, "p4-post-cutover-replay", subjectId],
      );
    })).rejects.toThrow(/deletion marker/);

    const residue = await applicationSql.unsafe(
      `SELECT (SELECT count(*)::int FROM public.appbasis_training_block_usage
               WHERE organization_id=$1) AS usage_rows,
              (SELECT count(*)::int FROM public.appbasis_training_block_usage_subject
               WHERE organization_id=$1) AS attribution_rows,
              (SELECT count(*)::int FROM public.appbasis_training_block_usage_subject_deletion
               WHERE organization_id=$1 AND subject_id=$2) AS markers`,
      [organizationId, subjectId],
    );
    expect(residue).toEqual([{usage_rows:0,attribution_rows:0,markers:1}]);
    await expect(assertUlcLegacyBlockUsageRoleCutoverReady(
      adapter(ordinaryApp()), "production",
    )).resolves.toBeUndefined();
  });

  it("separates ordinary app INSERT from privileged legacy UPDATE and DELETE on real PostgreSQL", async () => {
    const roleSql = adapter(ordinaryApp());
    await expect(assertUlcLegacyBlockUsageRoleCutoverReady(
      roleSql, "production",
    )).resolves.toBeUndefined();

    for (const privilege of ["UPDATE", "DELETE"]) {
      // Deliberate privilege drift only in this disposable localhost database.
      await database().client.unsafe(
        "GRANT " + privilege + " ON public.appbasis_training_block_usage TO " +
        applicationRole,
      );
      try {
        await expect(assertUlcLegacyBlockUsageRoleCutoverReady(
          roleSql, "production",
        )).rejects.toBeInstanceOf(UlcLegacyBlockUsageCutoverNotReadyError);
      } finally {
        await database().client.unsafe(
          "REVOKE " + privilege + " ON public.appbasis_training_block_usage FROM " +
          applicationRole,
        );
      }
      await expect(assertUlcLegacyBlockUsageRoleCutoverReady(
        roleSql, "production",
      )).resolves.toBeUndefined();
    }

    const org = "p4-role-cutover-club";
    const block = "p4-role-cutover-block";
    const usage = "p4-role-cutover-usage";
    // Seed only a synthetic block in a disposable database, satisfying the
    // deferred current-revision FK in the same transaction.
    await database().client.begin(async tx => {
      await tx.unsafe(
        "INSERT INTO appbasis_training_block(id,organization_id) VALUES ($1,$2)",
        [block,org],
      );
      await tx.unsafe(
        `INSERT INTO appbasis_training_block_revision
          (organization_id,block_id,revision,name)
         VALUES ($1,$2,1,'Synthetic P4 block')`,
        [org,block],
      );
    });
    await ordinaryApp().client.unsafe(
      `INSERT INTO appbasis_training_block_usage
       (organization_id,id,block_id,occurred_at,source_kind,source_ref,note)
       VALUES ($1,$2,$3,now(),'training_plan','synthetic-plan:item-1',NULL)`,
      [org,usage,block],
    );
    await ordinaryApp().client.unsafe(
      `INSERT INTO appbasis_training_block_usage_subject
       (organization_id,usage_id,subject_id,source_plan_id,source_item_id)
       VALUES ($1,$2,'synthetic-athlete','synthetic-plan','item-1')`,
      [org,usage],
    );
    await expect(ordinaryApp().client.unsafe(
      "UPDATE appbasis_training_block_usage SET note='forbidden' " +
      "WHERE organization_id=$1 AND id=$2",
      [org,usage],
    )).rejects.toThrow(/permission denied/i);
    await expect(ordinaryApp().client.unsafe(
      "DELETE FROM appbasis_training_block_usage WHERE organization_id=$1 AND id=$2",
      [org,usage],
    )).rejects.toThrow(/permission denied/i);

    // Only the separately scoped erasure role can perform actual erasure.
    // This also creates the canonical 35-day marker in the SAME transaction.
    const erased = await new PostgresTrainingBlockRepository(
      erasureOwner().client,
    ).markSubjectDeletedAndRemoveAttributedUsage(
      org, "synthetic-athlete", new Date("2026-11-22T06:00:00.000Z"),
    );
    expect(erased).toEqual({
      markerInserted: true,
      deletedUsageEvents: 1,
    });
    await expect(ordinaryApp().client.unsafe(
      "DELETE FROM appbasis_training_block_usage_subject_deletion " +
      "WHERE organization_id=$1 AND subject_id='synthetic-athlete'",
      [org],
    )).rejects.toThrow(/permission denied/i);
    const markers = await database().client.unsafe(
      "SELECT COUNT(*)::int AS count FROM appbasis_training_block_usage_subject_deletion " +
      "WHERE organization_id=$1 AND subject_id='synthetic-athlete'",
      [org],
    );
    expect(markers).toEqual([{ count: 1 }]);
    const attributed = await database().client.unsafe(
      "SELECT COUNT(*)::int AS count FROM appbasis_training_block_usage_subject " +
      "WHERE organization_id=$1",
      [org],
    );
    expect(attributed).toEqual([{ count: 0 }]);
  });

  it("detects column-level grants which table-only UPDATE/INSERT checks would miss", async () => {
    const roleSql = adapter(ordinaryApp());
    const examples = [
      ["appbasis_training_block_usage", "UPDATE", "note"],
      ["appbasis_training_block_usage_subject", "UPDATE", "subject_id"],
      ["appbasis_training_block_usage_subject_deletion", "INSERT", "subject_id"],
      ["appbasis_training_block_usage_subject_deletion", "UPDATE", "purge_after"],
    ] as const;
    for (const [table, operation, column] of examples) {
      const target = "public." + table;
      // The ordinary application has no table-level grant on these
      // operations; the deliberately added single-column grant is sufficient
      // to make the data mutation possible and must be detected.
      await database().client.unsafe(
        "GRANT " + operation + " (" + column + ") ON " +
        target + " TO " + applicationRole,
      );
      try {
        const effective = await ordinaryApp().client.unsafe(
          "SELECT has_table_privilege(current_user,$1,$2) AS table_level, " +
          "has_any_column_privilege(current_user,$1,$2) AS column_effective",
          [target, operation],
        );
        expect(effective).toEqual([{
          table_level: false,
          column_effective: true,
        }]);
        await expect(assertUlcLegacyBlockUsageRoleCutoverReady(
          roleSql, "production",
        )).rejects.toBeInstanceOf(UlcLegacyBlockUsageCutoverNotReadyError);
      } finally {
        await database().client.unsafe(
          "REVOKE " + operation + " (" + column + ") ON " +
          target + " FROM " + applicationRole,
        );
      }
      await expect(assertUlcLegacyBlockUsageRoleCutoverReady(
        roleSql, "production",
      )).resolves.toBeUndefined();
    }
  });

  it("fails closed on training-block subject grant drift without disabling documentation", async () => {
    const sql = adapter(ordinaryApp());
    await database().client.unsafe(
      "REVOKE SELECT ON public.appbasis_training_plan_revision_item FROM " + applicationRole,
    );
    try {
      await expect(assertUlcVerifiedBlockUsageProductionReadiness(sql))
        .rejects.toBeInstanceOf(UlcVerifiedBlockUsageUnavailableError);
      await expect(assertUlcTrainingDocumentationProductionReadiness(sql)).resolves.toBeUndefined();
    } finally {
      await database().client.unsafe(
        "GRANT SELECT ON public.appbasis_training_plan_revision_item TO " + applicationRole,
      );
    }
    await expect(assertUlcVerifiedBlockUsageProductionReadiness(sql)).resolves.toBeUndefined();
  });

  it("fails closed if documentation guard trigger is disabled, then recovers when restored", async () => {
    const sql = adapter(ordinaryApp());
    await database().client.unsafe(
      "ALTER TABLE public.appbasis_training_documentation " +
      "DISABLE TRIGGER appbasis_training_documentation_guard_root",
    );
    try {
      await expect(assertUlcTrainingDocumentationProductionReadiness(sql))
        .rejects.toBeInstanceOf(UlcTrainingDocumentationProductionUnavailableError);
      await expect(assertUlcProtectedCatalogProductionReadiness(sql)).resolves.toBeUndefined();
    } finally {
      await database().client.unsafe(
        "ALTER TABLE public.appbasis_training_documentation " +
        "ENABLE TRIGGER appbasis_training_documentation_guard_root",
      );
    }
    await expect(assertUlcTrainingDocumentationProductionReadiness(sql)).resolves.toBeUndefined();
  });

  it("fails closed if app ever gains private training-subject marker privileges", async () => {
    const sql = adapter(ordinaryApp());
    await database().client.unsafe(
      "GRANT SELECT ON public.ulc_linz_training_subject_deletion TO " + applicationRole,
    );
    try {
      await expect(assertUlcProtectedCatalogProductionReadiness(sql))
        .rejects.toBeInstanceOf(UlcProtectedCatalogUnavailableError);
      await expect(assertUlcVerifiedBlockUsageProductionReadiness(sql))
        .rejects.toBeInstanceOf(UlcVerifiedBlockUsageUnavailableError);
      await expect(assertUlcTrainingDocumentationProductionReadiness(sql))
        .rejects.toBeInstanceOf(UlcTrainingDocumentationProductionUnavailableError);
    } finally {
      await database().client.unsafe(
        "REVOKE SELECT ON public.ulc_linz_training_subject_deletion FROM " + applicationRole,
      );
    }
    await expect(assertUlcProtectedCatalogProductionReadiness(sql)).resolves.toBeUndefined();
    await expect(assertUlcVerifiedBlockUsageProductionReadiness(sql)).resolves.toBeUndefined();
    await expect(assertUlcTrainingDocumentationProductionReadiness(sql)).resolves.toBeUndefined();
  });

  it("does not insert persistent real-looking training or personal records", async () => {
    const tables = [
      "appbasis_exercise_catalog_favorite",
      "appbasis_training_block_usage",
      "appbasis_training_documentation",
      "appbasis_training_documentation_revision",
      "ulc_linz_training_attendance",
    ];
    for (const name of tables) {
      const rows = await database().client.unsafe(
        "SELECT count(*)::int AS count FROM public." + name,
      );
      expect(rows[0]?.count).toBe(0);
    }
  });
});
