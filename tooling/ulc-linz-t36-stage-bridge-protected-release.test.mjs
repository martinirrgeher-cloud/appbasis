import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

const yaml=await readFile(new URL(
  "../.github/workflows/ulc-linz-t36-stage-bridge-protected-release.yml",
  import.meta.url),"utf8");
const stepBlocks=yaml.split(/\n(?=      - name: )/);

test("T36 is isolated Stage and requires exact explicit operator GO before ANY provider write",()=>{
  assert.match(yaml,/^name: ULC Linz T36 - protected Stage bridge release \(operator GO\)$/m);
  assert.match(yaml,/^  pull_request:/m);
  assert.match(yaml,/^  workflow_dispatch:/m);
  assert.doesNotMatch(yaml,/^  push:/m);
  assert.match(yaml,/^permissions:\n  contents: read\s*$/m);
  assert.match(yaml,/environment: generated-preview-ulc-linz/);
  assert.match(yaml,/concurrency:\n  group: generated-preview-ulc-linz/);
  assert.match(yaml,/if: github.event_name == 'workflow_dispatch' && github.ref == 'refs\/heads\/main'/);
  assert.match(yaml,/test "\$GITHUB_RUN_ATTEMPT" = 1/);
  assert.match(yaml,/test "\$EXPECTED_HEAD_SHA" = "\$GITHUB_SHA"/);
  assert.match(yaml,/\.commit\.sha == \$sha/);
  assert.match(yaml,/preflight\) test "\$CONFIRMATION" = CHECK-ULC-T36-BRIDGE/);
  assert.match(yaml,/deploy\) test "\$CONFIRMATION" = DEPLOY-ULC-T36-BRIDGE-503/);
  assert.match(yaml,/if: inputs.mode == 'preflight'/);
  assert.ok(!yaml.includes(String.fromCharCode(92)+"${{"),"escaped GitHub expressions must never appear");
  assert.ok(yaml.includes("BACKUP_ATTESTATION: ${{ inputs.backup_attestation }}"));
  assert.ok(yaml.includes("GH_TOKEN: ${{ github.token }}"));
  assert.match(yaml,/STAGE_WORKER: appbasis-ulc-linz/);
  assert.match(yaml,/STAGE_URL: https:\/\/appbasis-ulc-linz\.martin-irrgeher\.workers\.dev/);
  assert.doesNotMatch(yaml,/secrets\.APPBASIS_MIGRATION_DATABASE_URL|secrets\.NEON_API_KEY/);
  assert.doesNotMatch(yaml,/secrets\.CLOUDFLARE_API_WRITE_TOKEN/);
  assert.doesNotMatch(yaml,/secrets\.ULC_LINZ_PRODUCTION_/);
  assert.doesNotMatch(yaml,/--name appbasis-ulc-linz-production/);
  assert.doesNotMatch(yaml,/\bwrangler\s+(?:secret|rollback|versions upload|versions deploy)/);
  assert.doesNotMatch(yaml,/\b(?:ALTER|DROP|TRUNCATE|INSERT INTO|UPDATE public\.|DELETE FROM)\b/i);
  assert.doesNotMatch(yaml,/--request (?:POST|PATCH|PUT|DELETE)/i);
  assert.doesNotMatch(yaml,/actions:\s*write|contents:\s*write|deployments:\s*write/);
});

test("T36 combines exact T31 signed source and real Stage binding/DB preflight",()=>{
  for(const marker of [
    "assembleT31StageBridge({keepBuild:true})",
    "assertT34StageBridgeProof(p)",
    "renderUlcT19StageConfig({",
    "T34_SYNTHETIC_APP_ID,T34_SYNTHETIC_LOG_ID",
    "Pin exact deployed Stage version Hyperdrive bindings against resolver (GET only)",
    "/workers/scripts/appbasis-ulc-linz/versions/$version",
    'auth.length!==1||origin.length!==1',
    'origin[0].text!=="https://appbasis-ulc-linz.martin-irrgeher.workers.dev"',
    "validateUlcLinzD4PreviewDatabaseUrls",
    "SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY",
    "r.table_count!==69||r.options_present!==false",
    "r.stage_groups<1||r.foreign_groups!==0",
    "r.training_fences!==3",
    "r.legacy_catalog_update!==true",
    "r.standard_catalog_update!==true",
    "r.legacy_parameter_update!==true",
    "r.standard_parameter_update!==true",
    "label.textContent = \"TESTVERSION\"",
  ])assert.ok(yaml.includes(marker),"required boundary missing: "+marker);
  assert.match(yaml,/--dry-run --experimental-provision=false --experimental-auto-create=false/);
  assert.match(yaml,/env -u CLOUDFLARE_API_TOKEN -u CLOUDFLARE_ACCOUNT_ID/);
  assert.match(yaml,/wrangler\.t36-stage-checked\.generated\.json/);
  assert.match(yaml,/if: always\(\)/);
  assert.match(yaml,/await cleanupT31StageBridge\(/);
});

test("T36 deployment is one Stage-only step behind explicit GO, expiry and immutable last-second rechecks",()=>{
  const deployed=stepBlocks.filter(s=>s.includes("pnpm exec wrangler deploy")&&!s.includes("--dry-run"));
  assert.equal(deployed.length,1,"exactly one real Stage worker deployment");
  const actual=deployed[0];
  assert.match(actual,/name: DEPLOY only the signed T31 Stage bridge to existing Stage Worker/);
  assert.match(actual,/if: inputs.mode == 'deploy'/);
  assert.match(actual,/test "\$STAGE_MODE" = deploy/);
  assert.match(actual,/--name appbasis-ulc-linz\s/);
  assert.match(actual,/--experimental-provision=false --experimental-auto-create=false/);
  assert.doesNotMatch(actual,/appbasis-ulc-linz-production|migrate|sql/i);

  for(const blockName of [
    "Require independent T33 recovery operator attestation before Stage upload",
    "Reconfirm immutable main and unchanged Stage PLUS Production deployment before upload",
    "Verify Stage 100 percent, retained bindings, protected HTTP and UNCHANGED Production",
  ]){
    const block=stepBlocks.find(s=>s.includes("name: "+blockName));
    assert.ok(block,"missing gate "+blockName);
    assert.match(block,/if: inputs.mode == 'deploy'/);
  }
  assert.match(yaml,/T33-snap-holy-dawn-b1qg1v5e-br-orange-darkness-b15232kp-checked/);
  assert.match(yaml,/Date\.parse\("2026-12-20T23:59:00Z"\)/);
  assert.match(yaml,/T36 STOP: reviewed T33 Stage backup attestation expired/);
  assert.match(yaml,/t36-main-pre-upload\.json/);
  assert.match(yaml,/t36-before-upload-\$name\.json/);
  assert.match(yaml,/cmp <\(jq -r '.result.deployments/);
});

test("T36 requires 100% postrelease and unchanged Production including Stage auth",()=>{
  const post=stepBlocks.find(s=>s.includes("name: Verify Stage 100 percent, retained bindings"));
  assert.ok(post);
  assert.match(post,/test "\$after_stage" != "\$before_stage"/);
  assert.match(post,/BETTER_AUTH_SECRET/);
  assert.match(post,/APPBASIS_BUILD_SHA/);
  assert.match(post,/b.text===process.env.GITHUB_SHA/);
  assert.match(post,/APPBASIS_RUNTIME_ENVIRONMENT/);
  assert.match(post,/b.text==="generated-preview-ulc-linz"/);
  assert.match(post,/SECURITY_LOG_HYPERDRIVE/);
  assert.match(post,/\.result\.deployments\[0\]\.versions\[0\]\.percentage==100/);
  assert.match(post,/t36-deploy-appbasis-ulc-linz-production\.json/);
  assert.match(post,/t36-after-appbasis-ulc-linz-production\.json/);
  assert.match(post,/for n in \$\(seq 1 12\)/);
  assert.match(post,/test "\$ready" = 1/);
  assert.match(post,/for n in \$\(seq 1 16\)/);
  assert.match(post,/test "\$stage_ui_ready" = 1/);
  assert.match(post,/TESTVERSION/);
  assert.match(post,/401\|403/);
  assert.match(post,/HTTP 503/);
});

test("T36 every heredoc closes at exactly valid YAML script indentation",()=>{
  const opens=yaml.split("\n").filter(x=>x.includes("<<'NODE'"));
  const closes=yaml.split("\n").filter(x=>x.trim()==="NODE");
  assert.ok(opens.length>=6);
  assert.equal(opens.length,closes.length);
  for(const x of closes)assert.equal(x,"          NODE");
});
