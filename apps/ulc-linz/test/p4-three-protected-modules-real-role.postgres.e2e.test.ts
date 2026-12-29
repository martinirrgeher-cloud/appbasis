import { createGeneratedPostgresApplicationRuntime } from "../worker/postgres";
import { protectedUlcCanonicalRuntimeOptions } from "../worker/canonical-protected";
import v27Contract from "../proposals/athlete-module-access/compatibility.json";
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
import { createPostgresIdentityApplicationRuntime } from "@appbasis/identity/postgres-runtime";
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
// Fixed public-table effective ACL inventory from the read-only V24 production
// metadata audit on 2026-12-18. Test-only SQL, never a production grant plan.
// No owner privileges or wildcard grants. Historical overlay/catalog are
// installed by their own exact SQL; a new baseline needs reviewed ACL evidence.
const AP10_TABLE_ACL = [
  ["SELECT, INSERT, UPDATE, DELETE", [
    "account",
    "appbasis_athlete",
    "appbasis_athlete_contact",
    "appbasis_athlete_group_membership",
    "appbasis_athletes_deletion",
    "appbasis_exercise_catalog_audience",
    "appbasis_exercise_catalog_favorite",
    "appbasis_exercise_catalog_item",
    "appbasis_exercise_catalog_parameter",
    "appbasis_exercise_catalog_private_media",
    "appbasis_exercise_catalog_similarity",
    "appbasis_exercise_catalog_usage",
    "appbasis_exercise_catalog_video",
    "appbasis_identity_operation",
    "appbasis_identity_security_state",
    "appbasis_permission_administration_audit",
    "appbasis_permission_capability",
    "appbasis_permission_principal",
    "appbasis_permission_principal_grant",
    "appbasis_permission_principal_revoke",
    "appbasis_permission_principal_role",
    "appbasis_permission_role",
    "appbasis_permission_role_capability",
    "appbasis_person",
    "appbasis_trainer",
    "appbasis_trainer_group_membership",
    "appbasis_training_block",
    "appbasis_training_block_favorite",
    "appbasis_training_block_revision",
    "appbasis_training_block_revision_item",
    "appbasis_training_block_revision_item_parameter",
    "appbasis_training_group",
    "appbasis_training_plan",
    "appbasis_training_plan_revision",
    "appbasis_training_plan_revision_item",
    "session",
    "ulc_linz_exercise_catalog_item",
    "ulc_linz_exercise_favorite",
    "ulc_linz_exercise_group",
    "ulc_linz_exercise_option",
    "ulc_linz_exercise_parameter",
    "ulc_linz_lifecycle_audit",
    "ulc_linz_lifecycle_deletion",
    "ulc_linz_membership",
    "ulc_linz_subject_scope",
    "ulc_linz_training_attendance",
    "ulc_linz_training_module_group",
    "ulc_linz_training_session",
    "ulc_linz_training_trainer_attendance",
    "ulc_linz_video_measurement",
    "user",
    "verification",
  ]],
  ["SELECT", [
    "appbasis_exercise_catalog_favorite_deletion",
    "appbasis_training_block_favorite_deletion",
    "appbasis_training_block_usage_subject_deletion",
    "appbasis_training_documentation_subject_deletion",
    "appbasis_training_plan_subject_deletion",
  ]],
  ["SELECT, INSERT", [
    "appbasis_exercise_catalog_usage_subject",
    "appbasis_training_block_usage",
    "appbasis_training_block_usage_subject",
    "appbasis_training_documentation_revision",
    "ulc_linz_permission_profile_catalog",
    "ulc_linz_trainer_identity_audit",
    "ulc_linz_training_registration_change",
    "ulc_linz_video_catalog",
  ]],
  ["SELECT, INSERT, UPDATE", [
    "appbasis_training_documentation",
    "ulc_linz_registration_calendar_exception",
    "ulc_linz_registration_calendar_rule",
    "ulc_linz_training_registration",
    "ulc_linz_video_athlete_selection",
    "ulc_linz_youth_content_category",
    "ulc_linz_youth_group_category",
  ]],
  ["", [
    "ulc_linz_security_event_log",
    "ulc_linz_training_subject_deletion",
    "ulc_linz_video_statistic_deleted",
  ]],
  ["SELECT, INSERT, DELETE", [
    "ulc_linz_video_sync_grant",
  ]],
] as const;
const AP10_PRIVILEGES=["SELECT","INSERT","UPDATE","DELETE","TRUNCATE","REFERENCES","TRIGGER","MAINTAIN"] as const;
const AP10_FIXTURE={
  origin:"https://appbasis-ulc-linz-production.martin-irrgeher.workers.dev",
  secret:"ap10-local-only-synthetic-identity-secret-2026",
  temporaryPassword:"AP10-Synthetic-Temporary-Pass-2026!",
  newPassword:"AP10-Synthetic-Final-Pass-2026!",
  org:"ap10-synthetic-verein",athlete:"ap10-fixture-athlete",
  group:"ap10-fixture-group",unassignedGroup:"ap10-unassigned-group",date:"2026-11-23",nextDate:"2026-11-24",
} as const;
const HTTP_TEST_TITLE="AP10 exact canonical Worker protected HTTP";
const HTTP_TEST_SOURCE=`
import { expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { createCanonicalUlcWorker } from "../worker/canonical-protected";

const fixture=${JSON.stringify(AP10_FIXTURE)};
const origin=fixture.origin;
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
  const phase=process.env.AP10_HTTP_PHASE;
  expect(["old/old","old/target","candidate/target","rollback/target","nullable-column"]).toContain(phase);
  expect(sha).toMatch(/^[a-f0-9]{40}$/);
  expect(["compatible","incompatible"]).toContain(mode);
  const env={APPBASIS_BASE_URL:origin,APPBASIS_BUILD_SHA:sha,
    HYPERDRIVE:{connectionString:local("AP10_HTTP_APP","ulc_linz_application")},
    SECURITY_LOG_HYPERDRIVE:{connectionString:local("AP10_HTTP_AUDIT","ulc_ap10_fixture_audit")},
    BETTER_AUTH_SECRET:fixture.secret};
  const worker=createCanonicalUlcWorker();
  const originalFetch=globalThis.fetch;
  globalThis.fetch=async()=>{throw Error("AP10 prohibits external HTTP");};
  try {
    const send=(path:string,{method="GET",cookie,data}:{
      method?:string;cookie?:string;data?:unknown
    }={})=>{
      const headers:Record<string,string>={};
      if(cookie)headers.cookie=cookie;
      if(data!==undefined)headers["content-type"]="application/json";
      return worker.fetch(new Request(origin+path,{method,headers,
        ...(data===undefined?{}:{body:JSON.stringify(data)})}),env).then(response=>{
        // Diagnostics contain only fixed synthetic paths and status, no auth body/cookie.
        console.log("AP10 fixture "+phase+" "+method+" "+path+" "+response.status);
        return response;
      });
    };
    const sessionCookie=(response:Response)=>{
      const value=response.headers.get("set-cookie")?.split(";")[0];
      if(!value||!/^(?:__Secure-|__Host-)?better-auth\\.session_token=.+$/.test(value))
        throw Error("AP10 expected genuine session cookie");
      return value;
    };
    const login=async(role:string)=>{
      const first=phase==="old/old";
      const r=await send("/api/auth/sign-in",{method:"POST",
        data:{username:"ap10."+role,password:first?fixture.temporaryPassword:fixture.newPassword}});
      expect(r.status,role+" sign-in").toBe(200);
      expect(await r.json()).toMatchObject({access:first?"password-change-required":"full"});
      let cookie=sessionCookie(r);
      if(first){
        const previous=cookie;
        const changed=await send("/api/auth/change-required-password",{method:"POST",cookie,
          data:{currentPassword:fixture.temporaryPassword,newPassword:fixture.newPassword,idempotencyKey:randomUUID()}});
        expect(changed.status,role+" password change").toBe(200);
        expect(await changed.json()).toMatchObject({access:"full"});
        cookie=sessionCookie(changed);
        expect((await send("/api/auth/session",{cookie:previous})).status).toBe(401);
      }
      expect((await send("/api/auth/session",{cookie})).status,role+" session").toBe(200);
      return cookie;
    };
    const read=async(path:string,cookie:string)=>{
      const r=await send(path,{cookie});
      expect(r.status,path).toBe(200);
      return r.json();
    };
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
    // A real sign-in must also fail before any protected route is reached
    // with an incompatible schema. This is not a successful authentication.
    if(mode==="incompatible"){
      const rejected=await send("/api/auth/sign-in",{method:"POST",
        data:{username:"ap10.trainer",password:fixture.newPassword}});
      expect(rejected.status).toBe(500);
      expect(await rejected.json()).toMatchObject({error:{code:"INTERNAL_ERROR"}});
      return;
    }
    const trainer=await login("trainer");
    const functionary=await login("functionary");
    const planPath="/api/modules/training-plans";
    const docsPath="/api/modules/training-documentation";
    const blocksPath="/api/modules/training-blocks";
    const optionsPath="/api/modules/exercise-catalog/options";
    const calendar="/api/modules/kindertraining/calendar?groupId="+fixture.group+"&weekStart="+fixture.date;
    const session="/api/modules/kindertraining/session?groupId="+fixture.group+"&sessionDate="+fixture.date;
    for(const [path,moduleId] of [[planPath,"training_planning"],[docsPath,"training_documentation"],[blocksPath,"training_blocks"]]){
      const payload=await read(path,trainer);
      expect(payload,path).toMatchObject({module:{moduleId},access:{view:true,edit:true}});
      if(path===planPath||path===docsPath)
        expect(payload.subjects,path).toEqual(expect.arrayContaining([expect.objectContaining({id:fixture.athlete})]));
    }
    expect(await read(optionsPath,trainer)).toMatchObject({access:{view:true,edit:true},options:expect.anything()});
    expect(await read(calendar,trainer)).toMatchObject({groupId:fixture.group,weekStart:fixture.date,dates:expect.any(Array)});
    expect(await read(session,trainer)).toMatchObject({snapshot:{group:{id:fixture.group},
      sessionDate:fixture.date,participants:expect.arrayContaining([expect.objectContaining({athleteId:fixture.athlete})])}});
    expect(await read(planPath,functionary)).toMatchObject({access:{view:true,edit:false}});
    expect((await send(session,{cookie:functionary})).status).toBe(403);
    // The existing group-scope contract intentionally conceals whether a
    // forbidden group exists. Test an actual unassigned group and one absent
    // group, with identical not-found responses (no roster/calendar payload).
    for(const route of [calendar,session]){
      for(const group of [fixture.unassignedGroup,"ap10-absent-group"]){
        const hidden=await send(route.replace(fixture.group,group),{cookie:trainer});
        expect(hidden.status,"group scope concealment").toBe(404);
        expect(await hidden.json()).toEqual({error:{code:"TRAINING_GROUP_NOT_FOUND",
          message:"The training group was not found."}});
      }
    }
    const planInput=(date:string)=>({subjectId:fixture.athlete,planDate:date,note:"AP10 synthetic plan "+date,items:[]});
    const denied=await send(planPath,{method:"POST",cookie:functionary,data:planInput(fixture.date)});
    expect(denied.status).toBe(403);
    const loadPlan=async(date:string)=>{
      const data=await read(planPath+"/day?subjectId="+fixture.athlete+"&planDate="+date,trainer);
      expect(data.plan).toMatchObject({subjectId:fixture.athlete,revision:{note:planInput(date).note}});
      return data.plan.id;
    };
    // Persist a record before migration and another afterwards. Repeated
    // old Worker and nullable-column checks read the same persisted rows.
    if(phase==="old/old"||phase==="candidate/target"){
      const date=phase==="old/old"?fixture.date:fixture.nextDate;
      const r=await send(planPath,{method:"POST",cookie:trainer,data:planInput(date)});
      expect(r.status,"persist "+date).toBe(201);
      const data=await r.json();
      expect(data.plan.id).toBe(await loadPlan(date));
    }
    await loadPlan(fixture.date);
    if(["candidate/target","rollback/target","nullable-column"].includes(phase))await loadPlan(fixture.nextDate);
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
    "--reporter=default","--reporter=json","--outputFile="+report],{cwd:appDir,stdio:"inherit",timeout:75_000,
    env:{...childEnv(),AP10_HTTP_SHA:sha,AP10_HTTP_MODE:compatible?"compatible":"incompatible",AP10_HTTP_PHASE:phase,
      AP10_HTTP_APP:appUrl.toString(),AP10_HTTP_AUDIT:auditUrl.toString()}});
  const result=JSON.parse(await readFile(report,"utf8"));
  const cases=result.testResults?.flatMap((x:{assertionResults:unknown[]})=>x.assertionResults);
  expect(result.success).toBe(true);
  expect(result.numPassedTests).toBe(1);
  expect(result.numFailedTests).toBe(0);
  expect(cases).toHaveLength(1);
  expect(cases[0]).toMatchObject({title:HTTP_TEST_TITLE,status:"passed"});
  console.log("AP10 canonical Worker HTTP "+phase+" "+sha+" "+(compatible?"authenticated protected read/write and role-denial PASS":"INCOMPATIBLE anonymous and sign-in DENIED as expected"));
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
  let createdV28Owner = false;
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
      "CREATE ROLE " + applicationRole + (migrationRehearsal?" LOGIN NOINHERIT":" LOGIN") + " PASSWORD '" + secret + "'",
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
      // Only for the migration rehearsal: supply the actual V24 public-table
      // rights on existing base objects, not a superuser or all-table grant.
      await grantFixtureApplicationAcl();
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
        if (createdV28Owner) {
          await admin.client.unsafe("DROP ROLE neondb_owner");
          createdV28Owner = false;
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

  function expectedFixtureAcl(){
    const expected=new Map<string,string>();
    for(const [rights,tables] of AP10_TABLE_ACL)for(const table of tables)expected.set(table,rights);
    return expected;
  }
  async function fixtureTables(){
    const rows=await database().client.unsafe("SELECT tablename FROM pg_catalog.pg_tables WHERE schemaname='public' ORDER BY tablename");
    return rows.map(row=>String(row.tablename));
  }
  async function grantFixtureApplicationAcl(){
    const expected=expectedFixtureAcl();
    for(const table of await fixtureTables()){
      const rights=expected.get(table);
      if(rights===undefined)throw Error("AP10 missing reviewed table ACL: "+table);
      // The exact migration/overlay owns its own grants; do not mask drift.
      if(rights&&table!=="ulc_linz_permission_profile_catalog"&&table!=="ulc_linz_exercise_option")
        await database().client.unsafe('GRANT '+rights+' ON public."'+table+'" TO '+applicationRole);
    }
    await database().client.unsafe("GRANT USAGE, SELECT ON SEQUENCE public.appbasis_permission_administration_audit_event_id_seq, public.ulc_linz_lifecycle_audit_event_id_seq TO "+applicationRole);
    await database().client.unsafe("GRANT USAGE ON SEQUENCE public.ulc_linz_trainer_identity_audit_event_id_seq TO "+applicationRole);
  }
  async function assertFixtureApplicationAcl(){
    const expected=expectedFixtureAcl();
    for(const table of await fixtureTables()){
      const rights=expected.get(table);
      if(rights===undefined)throw Error("AP10 missing reviewed baseline table ACL: "+table);
      const rows=await ordinaryApp().client.unsafe(
        "SELECT privilege,has_table_privilege(current_user,$1,privilege) AS allowed FROM unnest(ARRAY["+AP10_PRIVILEGES.map(p=>"'"+p+"'").join(",")+"]::text[]) WITH ORDINALITY AS p(privilege,ord) ORDER BY ord",
        ['public."'+table+'"'],
      );
      expect(rows.filter(r=>r.allowed===true).map(r=>String(r.privilege)),table).toEqual(rights?rights.split(", "):[]);
    }
  }
  async function seedAuthenticatedFixture(){
    if(!isolatedUrl)throw Error("AP10 isolated provisioning connection missing");
    const f=AP10_FIXTURE;
    const sql=database().client;
    const identity=await createPostgresIdentityApplicationRuntime({
      connectionString:isolatedUrl.toString(),baseURL:f.origin,secret:f.secret,
    });
    try {
      for(const module of ["training_planning","exercise_catalog","training_blocks","training_documentation","kindertraining"])
        for(const action of ["view","edit"])
          await sql.unsafe("INSERT INTO appbasis_permission_capability(capability_id) VALUES ($1)",
            ["ulc-linz:module:"+module+":"+action]);
      for(const role of ["trainer","functionary"]){
        const user=await identity.provisioningIdentity.createInitialUser({
          username:"ap10."+role,temporaryPassword:f.temporaryPassword,displayName:"Synthetic AP10 "+role,
        },{provisioningOwner:"ulc-linz:"+role+"-user",actorPrincipalId:"ap10-fixture-provisioner",
          reason:"AP10 isolated canonical HTTP rehearsal"});
        const id=user.identityId,roleId="ulc-linz:"+role;
        await sql.unsafe("INSERT INTO appbasis_permission_role(role_id) VALUES ($1)",[roleId]);
        for(const module of ["training_planning","exercise_catalog","training_blocks","training_documentation","kindertraining"])
          for(const action of ["view","edit"])
            if(role==="trainer"||action==="view"&&module!=="kindertraining")
              await sql.unsafe("INSERT INTO appbasis_permission_role_capability(role_id,capability_id) VALUES ($1,$2)",
                [roleId,"ulc-linz:module:"+module+":"+action]);
        await sql.unsafe("INSERT INTO ulc_linz_membership(identity_id,organization_id,subject_id,source_role) VALUES ($1,$2,$3,$4)",
          [id,f.org,id+"-subject",role]);
        await sql.unsafe("INSERT INTO appbasis_permission_principal(principal_id) VALUES ($1)",[id]);
        await sql.unsafe("INSERT INTO appbasis_permission_principal_role(principal_id,role_id) VALUES ($1,$2)",[id,roleId]);
        if(role==="trainer"){
          await sql.unsafe("INSERT INTO appbasis_trainer(id,organization_id,first_name,last_name) VALUES ($1,$2,$3,$4)",
            [id+"-subject",f.org,"Synthetic","AP10 Trainer"]);
          await sql.unsafe("INSERT INTO appbasis_training_group(id,organization_id,name) VALUES ($1,$2,$3)",
            [f.group,f.org,"AP10 Synthetic Group"]);
          await sql.unsafe("INSERT INTO appbasis_training_group(id,organization_id,name) VALUES ($1,$2,$3)",
            [f.unassignedGroup,f.org,"AP10 Unassigned Group"]);
          await sql.unsafe("INSERT INTO appbasis_trainer_group_membership(organization_id,trainer_id,group_id) VALUES ($1,$2,$3)",
            [f.org,id+"-subject",f.group]);
        }
      }
      await sql.unsafe("INSERT INTO appbasis_athlete(id,organization_id,first_name,last_name) VALUES ($1,$2,$3,$4)",
        [f.athlete,f.org,"Synthetic","AP10 Athlete"]);
      await sql.unsafe("INSERT INTO appbasis_athlete_group_membership(organization_id,athlete_id,group_id,started_on) VALUES ($1,$2,$3,$4::date)",
        [f.org,f.athlete,f.group,"2026-01-01"]);
      await sql.unsafe("INSERT INTO ulc_linz_training_module_group(organization_id,module_id,group_id) VALUES ($1,'kindertraining',$2)",
        [f.org,f.group]);
    }finally{await identity.close();}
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
    await assertFixtureApplicationAcl();
    await seedAuthenticatedFixture();
    await canonicalHttp(oldSource,appUrl,auditUrl,true,"old/old");
    const beforeSecurity=await captureFixtureSecurity();
    const migration=await targetText(migrationPath??"");
    await database().client.begin(async tx=>{
      for(const statement of migration.split("--> statement-breakpoint"))
        if(statement.trim())await tx.unsafe(statement);
    });
    assertExistingFixtureSecurityUnchanged(beforeSecurity,await captureFixtureSecurity());
    expect(await count()).toBe(countFromInventory(await targetText(inventoryPath))+1);
    if(historicalRehearsal)await assertFixtureApplicationAcl();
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
    console.log("AP10 historical V23 on 75 PASS; V23 on 76 DENIED; signed V24 on 76 PASS (readiness and authenticated protected HTTP; migration-first STOP)");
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
    console.log("AP10 signed V24 synthetic nullable-column readiness/authenticated HTTP PASS; existing fixture security unchanged; deliberate ACL drift DENIED");
  },360_000);
  it.skipIf(!candidateRehearsal)("AP10 candidate migration readiness gate", async()=>{
    await rehearseMigration(true);
    console.log("AP10 exact signed-source old/old, old/target and candidate/target plus old/target repeat readiness/authenticated HTTP PASS; existing fixture security unchanged; production binding, new object ACL and DB GO remain separate");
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

  // Keep the existing real-role fixture; prove the complete, actual canonical
  // production runtime across the overlay, not just stand-alone predicates.
  // This executes in the existing isolated PG18 CI job, no new workflow.
  it.skipIf(migrationRehearsal)("V27 Worker-first: full canonical runtime starts on exact V26 and V27, rejects partial/count/ACL/fence drift",async()=>{
    if(!admin||!appUrl||!auditUrl)throw Error("missing isolated fixture bindings");
    const sql=database().client;
    const runOverlay=async(path:string)=>{
      const source=await readFile(new URL("../../../"+path,import.meta.url),"utf8");
      await sql.begin(async tx=>{
        for(const statement of source.split("--> statement-breakpoint"))
          if(statement.trim())await tx.unsafe(statement);
      });
    };
    const compiledDir=process.env.AP24_COMPILED_BUNDLE_DIR;
    // The full HTTP rehearsal needs the existing reviewed table ACL, not
    // broader owner privileges. Apply only to this opt-in disposable fixture.
    if(compiledDir)await grantFixtureApplicationAcl();
    // Same exact T29/T54 and AP15 source used by Production. Only the
    // necessary scoped grants are added to this disposable role.
    await sql.unsafe("GRANT UPDATE ON public.appbasis_exercise_catalog_parameter, public.ulc_linz_exercise_parameter, public.ulc_linz_exercise_catalog_item TO "+applicationRole);
    for(const path of ["tooling/ulc-linz-t29-exercise-options-migration.sql",
      "apps/ulc-linz/proposals/t54/migrations/option-delete-privilege.sql"]){
      const source=await readFile(new URL("../../../"+path,import.meta.url),"utf8");
      await sql.begin(async tx=>{await tx.unsafe(outerTransactionBody(source));});
    }
    await sql.unsafe("GRANT SELECT, INSERT, UPDATE ON public.ulc_linz_registration_calendar_rule, public.ulc_linz_registration_calendar_exception TO "+applicationRole);
    // AP14 requires the existing two staff roles and Kindertraining rights.
    await sql.unsafe("INSERT INTO public.appbasis_permission_role(role_id) VALUES ('ulc-linz:admin'),('ulc-linz:trainer') ON CONFLICT DO NOTHING");
    await sql.unsafe("INSERT INTO public.appbasis_permission_capability(capability_id) VALUES ('ulc-linz:module:kindertraining:view'),('ulc-linz:module:kindertraining:edit') ON CONFLICT DO NOTHING");
    await sql.unsafe("INSERT INTO public.appbasis_permission_role_capability(role_id,capability_id) SELECT r.role_id,c.capability_id FROM public.appbasis_permission_role r CROSS JOIN public.appbasis_permission_capability c WHERE r.role_id IN ('ulc-linz:admin','ulc-linz:trainer') AND c.capability_id IN ('ulc-linz:module:kindertraining:view','ulc-linz:module:kindertraining:edit') ON CONFLICT DO NOTHING");
    // Reconstruct ALL V26 predecessor overlays, not a count impostor.
    for(const path of v27Contract.predecessorOverlays.map(x=>x.path).filter(x=>!x.includes("t29-exercise-options")))
      await runOverlay(path);
    await sql.unsafe("GRANT SELECT, INSERT, UPDATE ON public.ulc_linz_masterdata_review TO "+applicationRole);
    await sql.unsafe("GRANT SELECT, INSERT, DELETE ON public.ulc_linz_person_created_event TO "+applicationRole);
    // The audit connection uses a different, non-owning test login.
    await admin.client.unsafe("CREATE ROLE "+auditRole+" LOGIN PASSWORD '"+auditSecret+"'");
    createdAuditRole=true;
    await admin.client.unsafe("GRANT ulc_linz_security_event_ingest TO "+auditRole);
    const options=protectedUlcCanonicalRuntimeOptions({
      connectionString:appUrl.toString(),securityLogConnectionString:auditUrl.toString(),
      baseURL:"https://appbasis-ulc-linz-production.martin-irrgeher.workers.dev",
      secret:randomBytes(32).toString("hex"),registrationCalendarActivation:"protected-production-v17",
    });
    let sqlAdapter=adapter(ordinaryApp());
    const allChecks=[assertUlcProtectedCatalogT54ProductionReadiness,
      assertUlcVerifiedBlockUsageT54ProductionReadiness,assertUlcTrainingDocumentationT54ProductionReadiness];
    const start=async()=>{
      const runtime=await createGeneratedPostgresApplicationRuntime(options);
      try{
        expect(runtime.exerciseCatalogOptions).toBeDefined();
        expect(runtime.trainingBlocks).toBeDefined();
        expect(runtime.trainingDocumentation).toBeDefined();
        expect(runtime.exerciseCatalogRuntimeMode).toBe("standard-module-protected-production");
      }finally{await runtime.close();}
    };
    const accepted=async()=>{
      for(const check of allChecks)await expect(check(sqlAdapter)).resolves.toBeUndefined();
      await start();
    };
    const rejected=async()=>{
      for(const check of allChecks)await expect(check(sqlAdapter)).rejects.toThrow();
      await expect(start()).rejects.toThrow();
    };
    const count=async()=>Number((await sql.unsafe("SELECT count(*)::int AS n FROM pg_tables WHERE schemaname='public'"))[0]?.n);
    expect(await count()).toBe(v27Contract.predecessorTableCount);
    await accepted();
    // Execute a real prefix of the overlay: partial V27 must fail closed.
    const migration=await readFile(new URL("../../../"+v27Contract.migration.path,import.meta.url),"utf8");
    await sql.begin(async tx=>{
      for(const statement of migration.split("--> statement-breakpoint").slice(0,2))await tx.unsafe(statement);
    });
    expect(await count()).toBe(v27Contract.predecessorTableCount+1);
    await rejected();
    await sql.unsafe("DROP TABLE public.ulc_linz_athlete_module_scope");
    // Complete table count without the actual overlay must never pass.
    await sql.unsafe("CREATE TABLE public.v27_decoy_a(id text); CREATE TABLE public.v27_decoy_b(id text); CREATE TABLE public.v27_decoy_c(id text)");
    expect(await count()).toBe(v27Contract.targetTableCount);
    await rejected();
    await sql.unsafe("DROP TABLE public.v27_decoy_a, public.v27_decoy_b, public.v27_decoy_c");
    await runOverlay(v27Contract.migration.path);
    expect(await count()).toBe(v27Contract.targetTableCount);
    // Exact schema without grants is still unavailable.
    await rejected();
    for(const table of v27Contract.addedTables)
      await sql.unsafe("GRANT SELECT, INSERT ON public."+table+" TO "+applicationRole);
    await accepted();
    await sql.unsafe("GRANT UPDATE (revision) ON public.ulc_linz_user_role_change TO "+applicationRole);
    await rejected();
    await sql.unsafe("REVOKE UPDATE (revision) ON public.ulc_linz_user_role_change FROM "+applicationRole);
    await sql.unsafe("ALTER TABLE public.ulc_linz_membership DISABLE TRIGGER ulc_linz_reserve_athlete_identity");
    await rejected();
    await sql.unsafe("ALTER TABLE public.ulc_linz_membership ENABLE TRIGGER ulc_linz_reserve_athlete_identity");
    await accepted();
    if(compiledDir){
      if(!isolatedUrl)throw Error("missing isolated owner fixture binding");
      const {verifyAp24CompiledCompatibility}=await import("./ap24-v28-compiled-compatibility");
      const canonicalOwner=await admin.client.unsafe("SELECT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='neondb_owner') AS present");
      if(canonicalOwner[0]?.present!==false)throw Error("AP24 refuses pre-existing canonical owner");
      await admin.client.unsafe("CREATE ROLE neondb_owner NOLOGIN NOINHERIT");
      createdV28Owner=true;
      await verifyAp24CompiledCompatibility({dir:compiledDir,owner:database(),ownerUrl:isolatedUrl,appUrl,auditUrl,assertAccepted:accepted,assertRejected:rejected,
        recreateDatabase:async()=>{
          if(!createdDatabase||databaseName!=="neondb"||!isolatedUrl||!erasureUrl||!owner||!app||!erasure)throw Error("AP24 refuses non-fixture restore");
          await app.client.end(); app=null;
          await erasure.client.end(); erasure=null;
          await owner.client.end(); owner=null;
          await admin.client.unsafe("DROP DATABASE "+databaseName+" WITH (FORCE)");
          createdDatabase=false;
          await admin.client.unsafe("CREATE DATABASE "+databaseName);
          createdDatabase=true;
          owner=createPostgresDatabase(isolatedUrl.toString());
          app=createPostgresDatabase(appUrl.toString());
          erasure=createPostgresDatabase(erasureUrl.toString());
          sqlAdapter=adapter(app);
          return owner;
        },
        applyV28:()=>runOverlay("apps/ulc-linz/proposals/athlete-module-access-v28/migrations/0027_ulc_linz_athlete_module_delegation.sql")});
    }
  },180_000);

});
