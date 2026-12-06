import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

const yaml=await readFile(new URL("../.github/workflows/ulc-linz-t37-exercise-catalog-stage-cutover.yml",import.meta.url),"utf8");
const stepFor=name=>{
  const begin=yaml.indexOf("      - name: "+name);
  assert.ok(begin>=0,"missing step "+name);
  const end=yaml.indexOf("\n      - name: ",begin+15);
  return yaml.slice(begin,end<0?undefined:end);
};

test("T37 requires one explicit Stage operator GO: never auto-deploy on PR or push",()=>{
  assert.match(yaml,/^name: ULC Linz T37 - one-step Stage exercise vocabulary test release \(OPERATOR GO\)/m);
  assert.match(yaml,/^  pull_request:/m);
  assert.match(yaml,/^  workflow_dispatch:/m);
  assert.doesNotMatch(yaml,/^  push:/m);
  assert.match(yaml,/^permissions:\n  contents: read\s*$/m);
  assert.match(yaml,/^concurrency:\n  group: generated-preview-ulc-linz/m);
  assert.match(yaml,/environment: generated-preview-ulc-linz/);
  assert.match(yaml,/if: github.event_name == 'workflow_dispatch' && github.ref == 'refs\/heads\/main'/);
  assert.match(yaml,/if: github.event_name == 'pull_request'/);
  assert.match(yaml,/test "\$GITHUB_RUN_ATTEMPT" = 1/);
  assert.match(yaml,/test "\$CONFIRMATION" = RELEASE-ULC-T37-EXERCISE-STAGE/);
  assert.match(yaml,/test "\$EXPECTED_HEAD_SHA" = "\$GITHUB_SHA"/);
  assert.match(yaml,/T33-snap-holy-dawn-b1qg1v5e-br-orange-darkness-b15232kp-checked/);
  assert.match(yaml,/2026-12-20T23:59:00Z/);
  assert.ok(!yaml.includes(String.fromCharCode(92)+String.fromCharCode(36)+"{{"),
    "escaped GitHub expressions not allowed");
  assert.doesNotMatch(yaml,/--name appbasis-ulc-linz-production/);
  assert.doesNotMatch(yaml,/secrets\.ULC_LINZ_PRODUCTION_|secrets\.NEON_API_KEY/);
  assert.doesNotMatch(yaml,/actions:\s*write|contents:\s*write|deployments:\s*write/);
  assert.doesNotMatch(yaml,/--request (?:POST|PATCH|DELETE|PUT)/i);
});

test("T37 reconstructs exact signed 14+2 T29 feature and retains four Stage guards",()=>{
  for(const marker of [
    "assembleUlcT29DualFeature({keepBuild:true})",
    "p.changedSourceBlobs!==14",
    "p.newSourceBlobs!==2",
    "p.stageOnlyGuardsVerified!==4",
    "p.wholeSourceParity!==true",
    "p.deployApproved!==false",
    "renderUlcT19StageConfig({",
    "ulc-linz-t30-test-fixture.mjs",
    "test/exercise-catalog-options.test.ts",
    "test/exercise-catalog-service.test.ts",
    "test/exercise-catalog-ui.test.ts",
    "test/exercise-catalog-runtime.test.ts",
    "test/training-plans-ui.test.ts",
    "test/permission-independent-signout-ui.test.ts",
    "test/production-protected.test.ts",
    "test/worker.test.ts",
  ])assert.ok(yaml.includes(marker),"missing source safeguard "+marker);
  assert.match(yaml,/pnpm --filter @appbasis\/training-documentation typecheck/);
  assert.match(yaml,/pnpm --filter @appbasis\/app-ulc-linz typecheck/);
  assert.match(yaml,/--dry-run --experimental-provision=false --experimental-auto-create=false/);
  assert.match(yaml,/env -u CLOUDFLARE_API_TOKEN -u CLOUDFLARE_ACCOUNT_ID/);
  assert.match(yaml,/node --test --test-concurrency=1 tooling\/ulc-linz-t37-stage-cutover-workflow\.test\.mjs/);
  assert.match(yaml,/tooling\/ulc-linz-t29-dual-feature-source\.test\.mjs/);
  assert.match(yaml,/tooling\/ulc-linz-t31-stage-bridge\.test\.mjs/);
  assert.doesNotMatch(yaml,/^\s*node --test tooling\/ulc-linz-t37-stage-cutover-workflow\.test\.mjs/m);
    assert.match(yaml,/cleanupUlcT29DualBuild/);
});

test("T37 pins one SQL transaction with exact Stage migration role, 69->70 checks and restricted rights",()=>{
  assert.match(yaml,/0b0a26eeae159cc576af298ba04eefad01d6d9ce/);
  assert.match(yaml,/APPBASIS_MIGRATION_DATABASE_URL: \$\{\{ secrets\.APPBASIS_MIGRATION_DATABASE_URL \}\}/);
  assert.match(yaml,/p.migration.user!=="appbasis_ulc_linz_preview_migration"/);
  assert.match(yaml,/p.migration.database!=="appbasis_ulc_linz_preview"/);
  assert.match(yaml,/p.application.user!=="appbasis_ulc_linz_preview_application"/);
  assert.match(yaml,/p.securityLog.user!=="appbasis_ulc_linz_preview_security_log"/);
  assert.equal(yaml.split("\n").filter(x=>x.includes("psql -X -v ON_ERROR_STOP=1")).length,1);
  assert.match(yaml,/tooling\/ulc-linz-t29-exercise-options-migration\.sql/);
  assert.match(yaml,/git hash-object tooling\/ulc-linz-t29-exercise-options-migration\.sql/);
  assert.match(yaml,/r.table_count!==69\|\|r.options_present!==false/);
  assert.match(yaml,/r.tables!==70\|\|r.options!==true/);
  assert.match(yaml,/r.may_delete!==false/);
  assert.match(yaml,/r.stage_groups<1\|\|r.foreign_groups!==0/);
  const required=[
    "Require CURRENT signed T36 Bridge at 100 percent, unchanged Prod and exact Stage Hyperdrives (GET only)",
    "Confirm Stage 69-table database baseline READ ONLY before mutation",
    "Test full T29 Stage UI, backend, options and Excel before touching the database",
    "Last-second immutable main, unchanged Stage Bridge and Production versions (GET only)",
    "Expand ONLY isolated Stage database from 69 to 70 tables, exactly one pinned SQL transaction",
    "Verify 70-table Stage schema and exact app-role GRANTs immediately",
    "Deploy reviewed FULL T29 vocabulary Worker ONLY to isolated Stage, never Production",
  ];
  for(let i=1;i<required.length;i++)
    assert.ok(yaml.indexOf(required[i])>yaml.indexOf(required[i-1]),
      "release order drift at "+required[i]);
});

test("T37 locks onto current exact T36 Bridge, real Preview Hyperdrives and unchanged Prod",()=>{
  assert.match(yaml,/APPBASIS_BUILD_SHA","plain_text","a2c8a0ab2ff97790a7f4578ecfbb4653b8cc4848"/);
  assert.match(yaml,/APPBASIS_RUNTIME_ENVIRONMENT","plain_text","generated-preview-ulc-linz"/);
  assert.match(yaml,/APPBASIS_BASE_URL","plain_text","https:\/\/appbasis-ulc-linz\.martin-irrgeher\.workers\.dev"/);
  assert.match(yaml,/b\.filter\(x=>x\.name==="BETTER_AUTH_SECRET"/);
  assert.match(yaml,/ulc-linz-d4-preview-hyperdrive\.mjs resolve/);
  assert.match(yaml,/t37-bridge-live\.json/);
  assert.match(yaml,/t37-main-last\.json/);
  assert.match(yaml,/t37-last-\$name\.json/);
  assert.match(yaml,/cmp <\(jq -er/);
  assert.match(yaml,/\.result\.deployments\[0\]\.versions\[0\]\.percentage==100/);
  assert.match(yaml,/subdomain\.previews_enabled==false/);
});

test("T37 has one non-dry-run Stage deploy, post-release new 100% Stage and unchanged Prod",()=>{
  assert.equal(yaml.split("\n").filter(x=>x.includes("pnpm exec wrangler deploy")).length,2);
  const block=stepFor("Deploy reviewed FULL T29 vocabulary Worker ONLY to isolated Stage, never Production");
  assert.match(block,/pnpm exec wrangler deploy --cwd \.\.\/ulc-linz/);
  assert.match(block,/--name appbasis-ulc-linz/);
  assert.match(block,/--experimental-provision=false --experimental-auto-create=false/);
  assert.doesNotMatch(block,/--dry-run/);
  assert.match(block,/wrangler\.t37-stage\.generated\.json/);
  assert.match(block,/\.vars\.APPBASIS_RUNTIME_ENVIRONMENT=="generated-preview-ulc-linz"/);
  const post=stepFor("Verify new full 100 percent Stage version, TESTVERSION and unchanged Production");
  assert.match(post,/test "\$new" != "\$old"/);
  assert.match(post,/t37-before-appbasis-ulc-linz-production\.json/);
  assert.match(post,/t37-after-appbasis-ulc-linz-production\.json/);
  assert.match(post,/APPBASIS_BUILD_SHA","plain_text",process\.env\.GITHUB_SHA/);
  assert.match(post,/BETTER_AUTH_SECRET/);
  assert.match(post,/TESTVERSION/);
  assert.match(post,/\/api\/modules\/exercise-catalog\/options/);
  assert.match(post,/401\|403/);
});

test("T37 all shell here-doc markers close with valid workflow indentation",()=>{
  const opens=yaml.split("\n").filter(x=>x.includes("<<'NODE'"));
  const closes=yaml.split("\n").filter(x=>x.trim()==="NODE");
  assert.ok(opens.length>=6);
  assert.equal(opens.length,closes.length);
  for(const close of closes)assert.equal(close,"          NODE");
});
