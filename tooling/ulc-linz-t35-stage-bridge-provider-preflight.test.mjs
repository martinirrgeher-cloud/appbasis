import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

const yaml=await readFile(new URL(
  "../.github/workflows/ulc-linz-t35-stage-bridge-provider-preflight.yml",
  import.meta.url),"utf8");

test("T35 cannot deploy, migrate, or change any Provider via PR or operator dispatch",()=>{
  assert.match(yaml,/^name: ULC Linz T35 - signed Stage bridge provider-bound preflight \(READ ONLY\)/m);
  assert.match(yaml,/^  pull_request:/m);
  assert.match(yaml,/^  workflow_dispatch:/m);
  assert.doesNotMatch(yaml,/^  push:/m);
  assert.match(yaml,/^permissions:\n  contents: read\s*$/m);
  assert.match(yaml,/environment: generated-preview-ulc-linz/);
  assert.match(yaml,/if: github.event_name == 'workflow_dispatch' && github.ref == 'refs\/heads\/main'/);
  assert.match(yaml,/test "\$GITHUB_RUN_ATTEMPT" = 1/);
  assert.match(yaml,/test "\$EXPECTED_HEAD_SHA" = "\$GITHUB_SHA"/);
  assert.match(yaml,/CHECK-ULC-T35-BRIDGE-READONLY/);
  assert.doesNotMatch(yaml,/secrets\.CLOUDFLARE_API_WRITE_TOKEN/);
  assert.doesNotMatch(yaml,/APPBASIS_MIGRATION_DATABASE_URL/);
  assert.doesNotMatch(yaml,/NEON_API_KEY/);
  assert.doesNotMatch(yaml,/ULC_LINZ_PRODUCTION_DATABASE_URL/);
  assert.doesNotMatch(yaml,/--request\s+(?:POST|PATCH|PUT|DELETE)/i);
  assert.doesNotMatch(yaml,/\bcurl\s+(?:-X|--request)\s+(?:POST|PATCH|PUT|DELETE)/i);
  assert.doesNotMatch(yaml,/^ *- name: Deploy /m);
  assert.doesNotMatch(yaml,/--secrets-file|wrangler versions upload|wrangler versions deploy/);
  assert.doesNotMatch(yaml,/actions:\s*write|contents:\s*write|deployments:\s*write/);
});

test("T35 rebuilds the exact signed T31 bridge from T34 without runtime drift",()=>{
  assert.match(yaml,/assembleT31StageBridge\(\{keepBuild:true\}\)/);
  assert.match(yaml,/assertT34StageBridgeProof\(p\)/);
  assert.match(yaml,/renderUlcT19StageConfig\(/);
  assert.match(yaml,/T34_SYNTHETIC_APP_ID,T34_SYNTHETIC_LOG_ID/);
  assert.match(yaml,/config\.vars\.APPBASIS_RUNTIME_ENVIRONMENT!=="generated-preview-ulc-linz"/);
  assert.match(yaml,/config\.keep_vars!==true\|\|config\.preview_urls!==false/);
  assert.match(yaml,/wrangler\.t35-stage-checked\.generated\.json/);
  assert.match(yaml,/env -u CLOUDFLARE_API_TOKEN -u CLOUDFLARE_ACCOUNT_ID/);
  const calls=yaml.split("\n").filter(x=>x.includes("pnpm exec wrangler deploy"));
  assert.equal(calls.length,1,"exactly one Wrangler invocation, compilation only");
  assert.match(yaml,/--dry-run --experimental-provision=false --experimental-auto-create=false/);
  assert.match(yaml,/if: always\(\)/);
  assert.match(yaml,/await cleanupT31StageBridge\(/);
});

test("T35 requires fresh real isolated Stage identity, bindings and 69-table app-role READ ONLY check",()=>{
  for(const marker of [
    "STAGE_WORKER: appbasis-ulc-linz",
    "STAGE_URL: https://appbasis-ulc-linz.martin-irrgeher.workers.dev",
    "validateUlcLinzD4PreviewDatabaseUrls",
    "appbasis_ulc_linz_preview_application",
    "appbasis_ulc_linz_preview_security_log",
    "appbasis_ulc_linz_preview",
    "for name in appbasis-ulc-linz appbasis-ulc-linz-production; do",
    "/workers/scripts/$name/deployments",
    "/workers/scripts/appbasis-ulc-linz/versions/$version",
    "ulc-linz-d4-preview-hyperdrive.mjs resolve",
    "SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY",
    "r.table_count!==69||r.options_present!==false",
    "organization_id='ulc-linz-preview'",
    "organization_id<>'ulc-linz-preview'",
    "r.stage_groups<1||r.foreign_groups!==0",
    "r.training_fences!==3",
    "r.legacy_catalog_update!==true",
    "r.standard_catalog_update!==true",
    "r.legacy_parameter_update!==true",
    "r.standard_parameter_update!==true",
    "label.textContent = \"TESTVERSION\"",
  ])assert.ok(yaml.includes(marker),"required guard absent: "+marker);
  assert.match(yaml,/b\.type==="hyperdrive"/);
  assert.match(yaml,/matches\[0\]\.id!==id/);
  assert.match(yaml,/NO PROVIDER WRITE/);
  assert.match(yaml,/T33 snapshot and isolated restore must be revalidated independently/);
  assert.match(yaml,/NOT RELEASE GO/);
});

test("T35 embedded shell scripts have aligned closing heredocs and no unsafe runtime flag",()=>{
  const opens=yaml.split("\n").filter(x=>x.includes("<<'NODE'"));
  const closes=yaml.split("\n").filter(x=>x.trim()==="NODE");
  assert.ok(opens.length>=4);
  assert.equal(opens.length,closes.length);
  for(const line of closes)assert.equal(line,"          NODE");
  assert.doesNotMatch(yaml,/^ {10}(?:DROP|DELETE FROM|TRUNCATE|ALTER TABLE|UPDATE public\.)/m);
});
