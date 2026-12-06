import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const path = new URL("../.github/workflows/ulc-linz-t26-t23-baseline-readonly.yml", import.meta.url);
const workflow = readFileSync(path, "utf8");

test("T26 can only be manually invoked against exact current main, once, in protected production environment", () => {
  assert.match(workflow, /^on:\n  pull_request:\n/m);
  assert.match(workflow, /^  workflow_dispatch:\n/m);
  assert.doesNotMatch(workflow, /^\s{2}(push|schedule|workflow_run|repository_dispatch):/m);
  assert.match(workflow, /if: github.event_name == 'workflow_dispatch' && github.ref == 'refs\/heads\/main'/);
  assert.match(workflow, /test "\$GITHUB_REF" = 'refs\/heads\/main'/);
  assert.match(workflow, /test "\$GITHUB_RUN_ATTEMPT" = 1/);
  assert.match(workflow, /test "\$EXPECTED_HEAD_SHA" = "\$GITHUB_SHA"/);
  assert.match(workflow, /test "\$CONFIRMATION" = 'CHECK-ULC-T26-T23-BASELINE'/);
  assert.match(workflow, /\.commit\.sha == \$sha/);
  assert.match(workflow, /environment: m4-dr/);
  assert.match(workflow, /group: m6-ulc-production-runtime-config/);
  assert.match(workflow, /cancel-in-progress: false/);
  assert.match(workflow, /permissions:\n  contents: read/);
});

test("T26 reads exact T23 signed production release as the baseline, never T19 active", () => {
  assert.match(workflow, /TARGET_WORKER: appbasis-ulc-linz-production/);
  assert.match(workflow, /RELEASE_SHA: 0c2325b534c5ebbd5e7581c6bb027baa1c73819d/);
  assert.match(workflow, /node tooling\/ulc-linz-t23-production-release\.mjs manifest/);
  assert.match(workflow, /node tooling\/ulc-linz-t23-production-release\.mjs state deployed/);
  assert.doesNotMatch(workflow, /node tooling\/ulc-linz-t23-production-release\.mjs state preflight/);
  assert.match(workflow, /\.targetVersion != \.previousVersion/);
  assert.match(workflow, /CURRENT_T23_VERSION/);
  assert.match(workflow, /\.sourceBase == "95c2d9bfdba0ef79683f084acd30498e62cf2211"/);
  assert.match(workflow, /\.exactUiOverlays == 3/);
  assert.match(workflow, /\.stageOnlySafetyPatchesApplied == 0/);
  assert.match(workflow, /\.databaseMigrations == 0/);
  assert.match(workflow, /node tooling\/ulc-linz-m6-private-runtime-refresh\.mjs bindings/);
  assert.match(workflow, /node tooling\/ulc-linz-m6-private-runtime-refresh\.mjs binding-ids/);
  assert.match(workflow, /\.applicationHyperdriveId != \.securityLogHyperdriveId/);
});

test("T26 derives, validates and masks both immutable Hyperdrive IDs BEFORE running binding verifier", () => {
  const section = workflow.slice(workflow.indexOf("      - name: Verify existing T23 version Hyperdrive bindings, without modification"));
  const derive = section.indexOf("m6-private-runtime-refresh.mjs binding-ids");
  const readApp = section.indexOf("app_id=\"$(jq -er '.applicationHyperdriveId'");
  const readSecurity = section.indexOf("log_id=\"$(jq -er '.securityLogHyperdriveId'");
  const maskApp = section.indexOf('echo "::add-mask::$app_id"');
  const maskSecurity = section.indexOf('echo "::add-mask::$log_id"');
  const validate = section.indexOf("m6-private-runtime-refresh.mjs bindings");
  assert.ok(derive >= 0 && readApp > derive && readSecurity > readApp);
  assert.ok(maskApp > readSecurity && maskSecurity > maskApp && validate > maskSecurity);
  assert.ok(section.includes('HYPERDRIVE_ID="$app_id" SECURITY_LOG_HYPERDRIVE_ID="$log_id" VERSION_ID="$CURRENT_T23_VERSION"'));
  assert.ok(section.includes("grep -Fxq 'verified'"));
});

test("T26 provider inventory is GET only; no upload, wrangler write, mutable credentials or SQL", () => {
  assert.ok(!workflow.includes("CLOUDFLARE_API_WRITE_TOKEN"));
  assert.ok(!workflow.includes("ULC_LINZ_PRODUCTION_DATABASE_URL"));
  assert.ok(!workflow.includes("ULC_LINZ_SECURITY_LOG_INGEST_DATABASE_URL"));
  assert.doesNotMatch(workflow, /\b(?:wrangler|neonctl|psql)\b/i);
  assert.doesNotMatch(workflow, /curl[^\n]*--request\s+(?:POST|PATCH|PUT|DELETE)/i);
  assert.doesNotMatch(workflow, /curl[^\n]*(?:--data|--upload-file|--form)/i);
  const curls = [...workflow.matchAll(/^\s*curl\s+([^\n]*)/gm)].map(x => x[1]);
  assert.equal(curls.length, 8, "preflight must have exactly eight explicit GET commands");
  for (const call of curls) assert.match(call, /^--request GET /);
  assert.doesNotMatch(workflow, /\$\{\{ secrets\.CLOUDFLARE_API_WRITE_TOKEN \}\}/);
  assert.match(workflow, /curl --request GET --fail --silent --show-error/);
  assert.match(workflow, /grep -Fq 'Personen ohne eigenen App-Zugang'/);
});

test("T26 PR path has no provider-enabled execution", () => {
  assert.match(workflow, /t26-offline-contract:\n    if: github.event_name == 'pull_request'/);
  const offlineStart=workflow.indexOf("  t26-offline-contract:");
  const providerStart=workflow.indexOf("  t26-protected-readonly-baseline:");
  assert.ok(offlineStart>=0 && providerStart>offlineStart);
  const offline=workflow.slice(offlineStart,providerStart);
  assert.ok(offline.includes("node --test tooling/ulc-linz-t26-t23-baseline-workflow.test.mjs"));
  assert.doesNotMatch(offline, /CLOUDFLARE|ULC_LINZ_PRODUCTION_BETTER_AUTH_SECRET|curl|wrangler/);
});
