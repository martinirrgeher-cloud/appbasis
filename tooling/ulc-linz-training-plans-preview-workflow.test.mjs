import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");

test("AP8 E7B9 only accepts an explicitly authorized first-attempt canonical Stage", async () => {
  const workflow = await read(".github/workflows/ulc-linz-e7b9-preview.yml");
  assert.match(workflow, /^on:\n  workflow_dispatch:/m);
  assert.match(workflow, /options: \[accept\]/);
  assert.match(workflow, /default: false/);
  assert.match(workflow, /inputs\.operation == 'accept' && inputs\.apply == true/);
  assert.match(workflow, /test "\$GITHUB_RUN_ATTEMPT" = "1"/);
  assert.match(workflow, /test "\$GITHUB_REF" = "refs\/heads\/main"/);
  assert.match(workflow, /environment: generated-preview-ulc-linz/);
  assert.match(workflow, /group: m6-ulc-production-runtime-config/);
  assert.match(workflow, /cancel-in-progress: false/);
  assert.match(workflow, /deployments: read/);
  assert.doesNotMatch(workflow, /deployments: write|contents: write|actions: write|APPBASIS_APPLY_MIGRATIONS|wrangler|CLOUDFLARE_API_WRITE_TOKEN|APPBASIS_MIGRATION_DATABASE_URL|APPBASIS_BETTER_AUTH_SECRET|ULC_LINZ_PRODUCTION_/);
});

test("AP8 acceptance reuses the canonical Stage proof before credentials reach the fixture tests", async () => {
  const workflow = await read(".github/workflows/ulc-linz-e7b9-preview.yml");
  const runner = await read("tooling/ulc-linz-stage-worker-update.mjs");
  const fn = runner.slice(runner.indexOf("export async function verifyCanonicalStageAcceptance"), runner.indexOf("async function readState"));
  for (const marker of [
    "await mainFence()", "await snapshot()", "await latestStageEvidence()",
    "actual.stageBuildSha===sha()", "previous.toBuildSha===sha()",
    "previous.toStageVersion===actual.stageVersion", 'previous.mode!=="legacy-p05"',
    "previous.stageBindingsDigest===bindingFingerprint(actual.stageBindings)",
    "again.stageVersion===actual.stageVersion", "again.productionVersion===actual.productionVersion",
    "await previewDatabase()", "await attestOrigins(", "await stageSmoke(sha())", "return B31_STAGE_URL",
  ]) assert.ok(fn.includes(marker), "missing canonical proof: " + marker);
  assert.doesNotMatch(fn, /trafficSwitch|upload\(|release\(|rollback\(|save\(|journal\(/);
  const ordered = [
    "Require explicit first-attempt Stage acceptance",
    "Verify signed current canonical Stage, CI, database and isolated live bindings",
    "Verify anonymous self-registration and calendar API boundary",
    "Preflight no existing E7B9 preview fixtures",
    "Run authenticated attendance dual-mode acceptance",
    "Run authenticated E7B9 training-planning acceptance",
    "Verify no regenerated E7B9 preview fixtures",
  ];
  let last = -1;
  for (const marker of ordered) {
    const index = workflow.indexOf(marker);
    assert.ok(index > last, marker + " is missing or out of order");
    last = index;
  }
  assert.match(workflow, /await verifyCanonicalStageAcceptance\(\)/);
  assert.match(workflow, /registration-calendar\?groupId=anonymous/);
  assert.match(workflow, /401\|403/);
  assert.match(workflow, /ulc-linz-attendance-preview-acceptance\.mjs/);
  assert.match(workflow, /ulc-linz-training-plans-preview-readonly-acceptance\.mjs/);
  assert.equal((workflow.match(/ulc-linz-preview-fixture-audit\.mjs verify-clean/g) || []).length, 2);
  assert.match(workflow, /if: always\(\) && steps\.fixtures\.outcome == 'success'/);
  assert.equal((workflow.match(/APPBASIS_PREVIEW_USER_PASSWORD: /g) || []).length, 2);
  assert.doesNotMatch(workflow, /ulc-linz-preview-group-cleanup\.mjs|ULC_LINZ_PREVIEW_GROUP_CLEANUP_APPLY/);
});
