import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {
  inspectAdditiveSql,classifyChange,classifyReleaseChanges
} from "./appbasis-release-v2-risk.mjs";

const added=(path,content)=>({path,status:"A",content});
const mod=(path)=>({path,status:"M"});
const risk=c=>classifyChange(c).risk;

test("Release V2: FAST only explicit UI/asset paths, never backend/security infrastructure",()=>{
  for(const path of [
    "apps/ulc-linz/worker/exercise-catalog-ui.ts",
    "apps/ulc-linz/worker/youth-attendance-ui.ts",
    "apps/ulc-linz/src/pages/home.tsx",
    "apps/ulc-linz/src/styles/layout.css",
    "apps/ulc-linz/public/logo.svg"
  ])assert.equal(risk(mod(path)),"FAST",path);
  for(const path of [
    "apps/ulc-linz/worker/postgres.ts",
    "modules/training-blocks/src/index.ts",
    "apps/ulc-linz/worker/exercise-catalog-import.ts"
  ])assert.equal(risk(mod(path)),"STANDARD",path);
  for(const path of [
    "apps/ulc-linz/worker/better-auth-ui.ts",
    "apps/ulc-linz/src/pages/admin.tsx",
    "apps/ulc-linz/src/api/widget.tsx",
    "apps/ulc-linz/worker/session.ts",
    "modules/training-documentation/src/permissions.ts",
    ".github/workflows/ulc-linz-k2-encrypted-backup.yml",
    "tooling/appbasis-release-v2-risk.mjs",
    "apps/ulc-linz/wrangler.jsonc",
    "package.json",
    "pnpm-lock.yaml"
  ])assert.equal(risk(mod(path)),"CRITICAL",path);
  assert.equal(risk(mod("docs/ULC-LINZ-T41-CATALOG-COMPLETION-AND-PROD-GATE.md")),"NONE");
  assert.equal(risk(mod("apps/ulc-linz/test/exercise-catalog-ui.test.ts")),"NONE");
});
test("Release V2: safe additive PostgreSQL table/nullable column/index must pass",()=>{
  const sql=[
    "-- additive, scoped to app",
    "BEGIN;",
    "CREATE TABLE IF NOT EXISTS public.training_catalog_option (",
    "  organization_id text NOT NULL,",
    "  id uuid NOT NULL DEFAULT gen_random_uuid(),",
    "  label text,",
    "  created_at timestamptz NOT NULL DEFAULT now(),",
    "  PRIMARY KEY (organization_id, id)",
    ");",
    "ALTER TABLE public.training_catalog ADD COLUMN IF NOT EXISTS label text NULL;",
    "COMMIT;"
  ].join("\n");
  assert.equal(inspectAdditiveSql(sql).safe,true);
  assert.equal(risk(added("modules/exercise-catalog/migrations/0003_add_options.sql",sql)),"STANDARD");
  const index="CREATE INDEX CONCURRENTLY IF NOT EXISTS catalog_org_idx ON public.training_catalog_option (organization_id, id);";
  assert.equal(inspectAdditiveSql(index).safe,true);
  assert.equal(risk(added("modules/exercise-catalog/migrations/0004_index.sql",index)),"STANDARD");
  assert.equal(inspectAdditiveSql("BEGIN;"+index+"COMMIT;").safe,false);
});
test("Release V2: auth and permission SQL stays CRITICAL even when DDL is additive",()=>{
  const additive="ALTER TABLE public.workout ADD COLUMN IF NOT EXISTS notes text;";
  const authSql="ALTER TABLE public.session ADD COLUMN IF NOT EXISTS revoked_at timestamptz;";
  for(const path of [
    "packages/identity/drizzle/0001_session_metadata.sql",
    "modules/training/migrations/0005_permissions.sql",
    "apps/ulc-linz/auth/schema/0002.sql",
    "modules/training/migrations/0004_session.sql",
  ])assert.equal(risk(added(path,additive)),"CRITICAL",path);
  for(const sql of [
    authSql,
    "CREATE TABLE IF NOT EXISTS public.users (id uuid NOT NULL);",
    "ALTER TABLE public.appbasis_user_sessions ADD COLUMN IF NOT EXISTS login_at timestamptz;",
    "ALTER TABLE public.verification ADD COLUMN IF NOT EXISTS expires_reason text;",
    "CREATE INDEX CONCURRENTLY IF NOT EXISTS sessions_id_idx ON public.sessions (id);",
  ])assert.equal(risk(added("modules/training/migrations/0008.sql",sql)),"CRITICAL",sql);
  // Contract test against the actual Better Auth-generated schema. When a
  // new Better Auth pgTable is introduced, the risk policy must catch it too.
  const authSchema=readFileSync(new URL("../packages/identity/src/schema/auth.ts",import.meta.url),"utf8");
  const authTables=[...authSchema.matchAll(/pgTable\(\s*"([a-z][a-z0-9_]*)"/g)].map(x=>x[1]);
  assert.deepEqual(authTables.sort(),["account","session","user","verification"]);
  for(const name of authTables){
    const sql="ALTER TABLE public."+name+" ADD COLUMN IF NOT EXISTS metadata text;";
    assert.equal(risk(added("modules/training/migrations/0010_metadata.sql",sql)),"CRITICAL",
      "Better Auth "+name+" cannot bypass recovery/permission policy");
  }
  assert.equal(risk(added("modules/training/migrations/0009.sql",additive)),"STANDARD",
    "ordinary narrowly additive domain migration still qualifies");
});

test("Release V2: SQL data writes, ACL, destructive ops, executable bodies and unknown statements are CRITICAL",()=>{
  const forbidden=[
    "DROP TABLE public.user;",
    "ALTER TABLE public.foo DROP CONSTRAINT bar;",
    "ALTER TABLE public.foo ALTER COLUMN x TYPE bigint;",
    "ALTER TABLE public.foo ADD COLUMN IF NOT EXISTS x bigint NOT NULL;",
    "ALTER TABLE public.foo ENABLE ROW LEVEL SECURITY;",
    "GRANT SELECT ON public.foo TO public;",
    "CREATE POLICY all ON public.foo USING (true);",
    "UPDATE public.users SET role='admin';",
    "DELETE FROM public.foo;",
    "TRUNCATE TABLE public.foo;",
    "INSERT INTO public.foo VALUES (1);",
    "DO $$ BEGIN UPDATE public.user SET role = 'admin'; END $$;",
    "CREATE TABLE IF NOT EXISTS public.a (id uuid REFERENCES public.user(id));",
    "CREATE TABLE IF NOT EXISTS public.a (id uuid); DROP TABLE public.user;",
    "CREATE TABLE IF NOT EXISTS public.a (id text DEFAULT 'bad'); /* dangling",
    "BEGIN; CREATE TABLE IF NOT EXISTS public.a (id integer);",
    "CREATE UNIQUE INDEX IF NOT EXISTS a_uq ON public.existing (id);",
    "CREATE INDEX IF NOT EXISTS a_idx ON public.existing (id);",
  ];
  for(const sql of forbidden){
    assert.equal(inspectAdditiveSql(sql).safe,false,sql);
    assert.equal(risk(added("modules/exercise-catalog/migrations/new.sql",sql)),"CRITICAL",sql);
  }
  assert.equal(risk(mod("modules/exercise-catalog/migrations/existing.sql")),"CRITICAL");
});
test("Release V2: real T29 catalog SQL requires CRITICAL, not naive new-table downgrade",()=>{
  const sql=readFileSync(new URL("./ulc-linz-t29-exercise-options-migration.sql",import.meta.url),"utf8");
  assert.equal(inspectAdditiveSql(sql).safe,false);
  assert.match(sql,/DROP CONSTRAINT IF EXISTS/);
  assert.match(sql,/UPDATE public/);
  assert.match(sql,/GRANT SELECT, INSERT, UPDATE/);
});
test("Release V2: most restrictive file wins, declarations cannot lower risk",()=>{
  const fast=[mod("apps/ulc-linz/worker/exercise-catalog-ui.ts")];
  const standard=[...fast,added("modules/exercise-catalog/migrations/003.sql",
    "ALTER TABLE public.exercise ADD COLUMN IF NOT EXISTS notes text;")];
  const critical=[...standard,mod(".github/workflows/production.yml")];
  let f=classifyReleaseChanges(fast);
  assert.equal(f.risk,"FAST");assert.equal(f.backupRequired,false);assert.equal(f.isolatedRestoreRequired,false);
  let s=classifyReleaseChanges(standard);
  assert.equal(s.risk,"STANDARD");assert.equal(s.backupRequired,true);assert.equal(s.isolatedRestoreRequired,false);
  let c=classifyReleaseChanges(critical,{baseSha:"a".repeat(40),headSha:"b".repeat(40)});
  assert.equal(c.risk,"CRITICAL");assert.equal(c.backupRequired,true);assert.equal(c.isolatedRestoreRequired,true);
  assert.equal(c.deploymentAuthorized,false);
  assert.equal(c.manifestSha256.length,64);
  assert.equal(classifyReleaseChanges(critical.slice().reverse(),{baseSha:"a".repeat(40),headSha:"b".repeat(40)}).manifestSha256,c.manifestSha256);
});
test("Release V2: missing/renamed/deleted/unsafe paths fail closed",()=>{
  assert.equal(risk({path:"apps/ulc-linz/src/style.css",status:"D"}),"CRITICAL");
  assert.equal(risk({path:"apps/ulc-linz/src/style.css",status:"T"}),"CRITICAL");
  assert.throws(()=>classifyReleaseChanges([]),/no changed files/);
  assert.throws(()=>classifyReleaseChanges([mod("../oops.css")]),/invalid changed path/);
  assert.throws(()=>classifyReleaseChanges([mod(".github//workflows/deploy.yml")]),/invalid changed path/);
  assert.throws(()=>classifyReleaseChanges([mod("src/no file.ts")]),/invalid changed path/);
  assert.throws(()=>classifyReleaseChanges([mod("src/a.css"),mod("src/a.css")]),/duplicate/);
  assert.throws(()=>classifyReleaseChanges([mod("src/a.css")],{headSha:"garbage"}),/invalid head SHA/);
  assert.equal(risk(mod("unknown/src/widget.ts")),"CRITICAL");
});
test("Release V2: policy CI remains source-only and has no deployment/credentials",()=>{
  const workflow=readFileSync(new URL("../.github/workflows/appbasis-release-v2-policy.yml",import.meta.url),"utf8");
  assert.match(workflow,/pull_request:/);
  assert.match(workflow,/workflow_dispatch:/);
  assert.match(workflow,/permissions:\n  contents: read/);
  assert.match(workflow,/tooling\/appbasis-release-v2-risk\.mjs/);
  assert.match(workflow,/tooling\/appbasis-release-v2-risk\.test\.mjs/);
  assert.match(workflow,/tooling\/ulc-linz-k2-backup-plan\.test\.mjs/);
  assert.match(workflow,/tooling\/ulc-linz-k2-offline-restore-workflow\.test\.mjs/);
  assert.match(workflow,/--base "\$BASE_SHA" --head "\$HEAD_SHA"/);
  assert.doesNotMatch(workflow,/wrangler versions deploy|wrangler publish|psql |pg_restore|neonctl |aws s3api put-object/);
  assert.doesNotMatch(workflow,/\$\{\{\s*secrets\./);
});
