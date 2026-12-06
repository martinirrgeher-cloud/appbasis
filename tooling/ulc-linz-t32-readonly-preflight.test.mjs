import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

const yaml=await readFile(new URL(
  "../.github/workflows/ulc-linz-t32-stage-readonly-preflight.yml",
  import.meta.url),"utf8");

test("T32 is PRECHECK-ONLY, no upload, schema write or provider modification",()=>{
  assert.match(yaml,/^permissions:\n  contents: read\s*$/m);
  assert.match(yaml,/^  pull_request:\s*$/m);
  assert.match(yaml,/^  workflow_dispatch:\s*$/m);
  assert.doesNotMatch(yaml,/^  push:\s*$/m);
  assert.match(yaml,/if: github.event_name == 'pull_request'/);
  assert.match(yaml,/if: github.event_name == 'workflow_dispatch' && github.ref == 'refs\/heads\/main'/);
  assert.match(yaml,/environment: generated-preview-ulc-linz/);
  assert.match(yaml,/CHECK-ULC-T32-STAGE-READONLY/);
  assert.match(yaml,/test "\$GITHUB_RUN_ATTEMPT" = 1/);
  assert.match(yaml,/test "\$EXPECTED_HEAD_SHA" = "\$GITHUB_SHA"/);
  assert.match(yaml,/\.commit\.sha == \$sha/);
  assert.doesNotMatch(yaml,/^\s+(?:pnpm|npx|npm)\s+(?:exec\s+)?wrangler\s+(?:deploy|publish)/m);
  assert.doesNotMatch(yaml,/^\s+(?:gh\s+(?:workflow|release|api)|psql|wrangler)\s/m);
  assert.doesNotMatch(yaml,/\bAPPBASIS_MIGRATION_DATABASE_URL\b/);
  assert.doesNotMatch(yaml,/\bCLOUDFLARE_API_WRITE_TOKEN\b/);
  assert.doesNotMatch(yaml,/\bULC_LINZ_PRODUCTION_DATABASE_URL\b/);
  assert.doesNotMatch(yaml,/\bNEON_API_KEY\b/);
  assert.doesNotMatch(yaml,/--request\s+(?:POST|PUT|PATCH|DELETE)/i);
  assert.doesNotMatch(yaml,/--data(?:-raw|-binary)?\b/);
  assert.doesNotMatch(yaml,/\bcurl\s+(?:--request|-X)\s+(?:POST|PUT|PATCH|DELETE)/i);
  assert.doesNotMatch(yaml,/^\s+(?:ALTER|CREATE|INSERT|DELETE|UPDATE|DROP|TRUNCATE|GRANT|REVOKE)\s+(?:TABLE|FROM|INTO|public\.)/mi);
  assert.doesNotMatch(yaml,/actions:\s*write|contents:\s*write|deployments:\s*write/);
});

test("T32 binds exact Stage role, database, worker, immutable main and GET metadata",()=>{
  assert.match(yaml,/STAGE_WORKER: appbasis-ulc-linz/);
  assert.match(yaml,/STAGE_URL: https:\/\/appbasis-ulc-linz\.martin-irrgeher\.workers\.dev/);
  assert.match(yaml,/secrets\.CLOUDFLARE_ACCOUNT_ID/);
  assert.match(yaml,/secrets\.CLOUDFLARE_API_TOKEN/);
  assert.match(yaml,/secrets\.APPBASIS_DATABASE_URL/);
  assert.match(yaml,/secrets\.APPBASIS_SECURITY_LOG_DATABASE_URL/);
  assert.match(yaml,/validateUlcLinzD4PreviewDatabaseUrls/);
  assert.match(yaml,/appbasis_ulc_linz_preview_application/);
  assert.match(yaml,/appbasis_ulc_linz_preview_security_log/);
  assert.match(yaml,/appbasis_ulc_linz_preview/);
  assert.match(yaml,/for name in appbasis-ulc-linz appbasis-ulc-linz-production; do/);
  assert.match(yaml,/\/workers\/workers\/\$name/);
  assert.match(yaml,/\/workers\/scripts\/\$name\/deployments/);
  assert.match(yaml,/\.result\.deployments\[0\]\.versions\[0\]\.percentage == 100/);
  assert.match(yaml,/ulc-linz-d4-preview-hyperdrive\.mjs resolve/);
  assert.match(yaml,/SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY/);
  assert.match(yaml,/r\.table_count!==69\|\|r\.options_present!==false/);
  assert.match(yaml,/r\.training_fences!==3/);
  for(const key of [
    "legacy_catalog_update","standard_catalog_update",
    "legacy_parameter_update","standard_parameter_update",
  ])assert.match(yaml,new RegExp("r\\."+key+"!==true"));
  assert.match(yaml,/label\.textContent = "TESTVERSION"/);
});

test("T32 cannot certify rollback or DB Go and never calls provider during PR",()=>{
  assert.match(yaml,/RELEASE BLOCKED: Stage backup and isolated restore are NOT attested/);
  assert.match(yaml,/Separate Stage bridge, schema and T29 Worker operator GOs/);
  assert.match(yaml,/t32-no-provider-policy:/);
  assert.match(yaml,/run: node --test tooling\/ulc-linz-t32-readonly-preflight\.test\.mjs/);
  assert.match(yaml,/Reprove T31 bridge source and T32 read-only boundaries/);
  assert.match(yaml,/node --test tooling\/ulc-linz-t32-readonly-preflight\.test\.mjs/);
  assert.doesNotMatch(yaml,/environment:\s+m4-dr/);
  assert.doesNotMatch(yaml,/mode:\s*deploy|mode:\s*migrate|mode:\s*rollback/);
});
