import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const production=readFileSync(new URL("../.github/workflows/ulc-linz-t23-bundled-production-release.yml",import.meta.url),"utf8");
const rollback=readFileSync(new URL("../.github/workflows/ulc-linz-t23-production-rollback.yml",import.meta.url),"utf8");
const stageOnly=readFileSync(new URL("../.github/workflows/ulc-linz-stage-worker-update.yml",import.meta.url),"utf8");

test("T23 release never automatically touches production and requires independent exact approval",()=>{
 assert.match(production,/^on:\n  workflow_dispatch:/m);
 assert.doesNotMatch(production,/^\s{2}(push|schedule|pull_request):/m);
 assert.match(production,/group: m6-ulc-production-runtime-config/);
 assert.match(production,/environment: m4-dr/);
 assert.match(production,/test "\$GITHUB_RUN_ATTEMPT" = 1/);
 assert.match(production,/test "\$EXPECTED_HEAD_SHA" = "\$GITHUB_SHA"/);
 for(const confirmation of ["CHECK-ULC-T23-BUNDLE","DEPLOY-ULC-T23-BUNDLE","RESUME-ULC-T23-BUNDLE"])
  assert.ok(production.includes(confirmation));
 assert.match(production,/if: inputs.mode == 'deploy'/);
 assert.match(production,/if: inputs.mode == 'preflight'/);
 assert.ok(production.includes('T19 live Worker at 100%'));
});
test("T23 production uses production source and never Stage-only guard bypass",()=>{
 assert.ok(production.includes("node tooling/ulc-linz-t23-production-release.mjs source"));
 assert.ok(production.includes("node tooling/ulc-linz-t23-production-release.mjs state"));
 assert.doesNotMatch(production,/node tooling\/ulc-linz-t19-stage-release\.mjs source/);
 assert.ok(production.includes('"appbasis-ulc-linz-production"'));
 assert.ok(production.includes('filesCopied == 46'));
 assert.ok(production.includes('exactUiOverlays == 3'));
 assert.ok(production.includes('stageOnlySafetyPatchesApplied == 0'));
 assert.ok(production.includes("test/training-blocks-ui.test.ts"));
 assert.ok(production.includes("test/training-documentation-ui.test.ts"));
 assert.ok(production.includes("test/user-admin-ui.test.ts"));
 assert.ok(production.includes('pnpm exec wrangler versions upload'));
 assert.ok(production.includes('pnpm exec wrangler versions deploy'));
 assert.ok(production.includes('--experimental-provision=false --experimental-auto-create=false'));
 assert.ok(production.includes('$PILOT_BASE_URL/app.js'));
 assert.ok(production.includes('id="user-admin-access-pending"'));
 assert.ok(production.includes('class="training-block-filter-search"'));
 assert.ok(production.includes('return loadTrainingDocumentationDay(true);'));
 const preflight=production.indexOf('      - name: Record read-only preflight result');
 const upload=production.indexOf('      - name: Upload only one new version without deploying it');
 assert.ok(preflight>=0&&upload>preflight);
 assert.ok(production.includes("if: inputs.mode == 'deploy'"));
});
test("T23 preflight refreshes only the byte-verified DOM fixture, never worker code",()=>{
 const build=production.indexOf("      - name: Rebuild immutable live T19 plus only three SHA-pinned T20-T22 accepted UI files");
 const fixture=production.indexOf("      - name: Pin T21-compatible user-rights DOM test fixture (test source only)");
 const regression=production.indexOf("      - name: Typecheck and regress T20/T21/T22");
 assert.ok(build>=0 && fixture>build && regression>fixture);
 const fixtureStep=production.slice(fixture,regression);
 const target="apps/ulc-linz/test/user-admin-invitations-ui.test.ts";
 const source="tooling/fixtures/ulc-linz-t23-user-admin-invitations-ui.test.ts";
 assert.ok(fixtureStep.includes("target='"+target+"'"));
 assert.ok(fixtureStep.includes("fixture='"+source+"'"));
 assert.ok(fixtureStep.includes("c186c8c319bfdff38f52b06062168bf3b6314d57"));
 assert.equal(fixtureStep.split("70faf5cb65e3f3a74a24e681ccf06d9e4a3bef98").length,3);
 assert.ok(fixtureStep.includes('cp -- "$fixture" "$BUILD_ROOT/$target"'));
 assert.doesNotMatch(fixtureStep,/wrangler|\.\/worker\/|deploy|migrate/);
});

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
test("B31 canonical Stage-only release and rollback remain isolated from historical T23 Production",()=>{
 assert.match(stageOnly,/^  stage-only:/m);
 assert.match(stageOnly,/environment: generated-preview-ulc-linz/);
 assert.match(stageOnly,/B31_GO: \${{ inputs.approval }}/);
 assert.match(stageOnly,/B31_EXPECTED_MAIN_SHA: \${{ inputs.expected_main_sha }}/);
 assert.doesNotMatch(stageOnly,/^  production-worker-only:/m);
 assert.doesNotMatch(stageOnly,/CLOUDFLARE_API_WRITE_TOKEN/);
 assert.ok(production.includes('TARGET_WORKER: appbasis-ulc-linz-production'));
 assert.ok(production.includes('workers_dev=true; // Keep the already-enabled production pilot URL'));
});
