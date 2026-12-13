import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const currentProduction=readFileSync(new URL("../.github/workflows/ulc-linz-production-only-release.yml",import.meta.url),"utf8");
const rollback=readFileSync(new URL("../.github/workflows/ulc-linz-t23-production-rollback.yml",import.meta.url),"utf8");
const stageOnly=readFileSync(new URL("../.github/workflows/ulc-linz-stage-worker-update.yml",import.meta.url),"utf8");

test("T23 rollback targets prior verified version only, not generic deployment",()=>{
 assert.match(rollback,/^on:\n  workflow_dispatch:/m);
 assert.doesNotMatch(rollback,/^\s{2}(push|schedule|pull_request):/m);
 assert.match(rollback,/group: m6-ulc-production-runtime-config/);
 assert.match(rollback,/environment: m4-dr/);
 assert.ok(rollback.includes("ROLLBACK-ULC-T23-BUNDLE"));
 assert.ok(rollback.includes("rollback-ready"));
 assert.ok(rollback.includes("rolled-back"));
 assert.ok(rollback.includes('EXPECTED_NEW_VERSION'));
 assert.ok(rollback.includes('EXPECTED_BASE_VERSION'));
 assert.ok(rollback.includes('RELEASE_SHA'));
 assert.ok(rollback.includes('pnpm exec wrangler versions deploy "$PREVIOUS_VERSION@100%"'));
 const bindingsStep=rollback.slice(
   rollback.indexOf("      - name: Derive original protected Hyperdrives"),
   rollback.indexOf("      - name: Recheck main and live version immediately before rolling back")
 );
 assert.ok(bindingsStep.includes('export HYPERDRIVE_ID="$app_id"'));
 assert.ok(bindingsStep.includes('export SECURITY_LOG_HYPERDRIVE_ID="$log_id"'));
 assert.ok(bindingsStep.indexOf('binding-ids \\') < bindingsStep.indexOf('m6-private-runtime-refresh.mjs bindings \\'));
 assert.ok(rollback.includes('main-immediately-before-rollback.json'));
 assert.doesNotMatch(rollback,/wrangler versions upload|wrangler deploy --cwd|neonctl/);
 assert.ok(rollback.includes('test "$GITHUB_RUN_ATTEMPT" = 1'));
 assert.ok(rollback.includes('test "$EXPECTED_HEAD_SHA" = "$GITHUB_SHA"'));
});
test("B31 Stage-only and current Production-only remain separate from historical T23 rollback",()=>{
 assert.match(stageOnly,/^  stage-only:/m);
 assert.match(stageOnly,/environment: generated-preview-ulc-linz/);
 assert.match(stageOnly,/B31_GO: \${{ inputs.approval }}/);
 assert.match(stageOnly,/B31_EXPECTED_MAIN_SHA: \${{ github.sha }}/);
 assert.doesNotMatch(stageOnly,/^  production-worker-only:/m);
 assert.doesNotMatch(stageOnly,/CLOUDFLARE_API_WRITE_TOKEN/);
 assert.match(currentProduction,/^  production-only-worker:/m);
 assert.match(currentProduction,/environment: m4-dr/);
 assert.match(currentProduction,/ULC_RELEASE_V2_PLAN: "1"/);
});
