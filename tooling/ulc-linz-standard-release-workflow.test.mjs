import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const workflow = readFileSync(
  new URL("../.github/workflows/ulc-linz-production-release.yml", import.meta.url), "utf8",
);
const ci = readFileSync(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8");

function step(name) {
  const match = workflow.split("      - name: " + name + "\n")[1]?.split("\n      - name: ")[0];
  assert.ok(match, "Missing release step: " + name);
  return match;
}

test("single reusable release workflow is manually approved and isolated from old one-shot flow", () => {
  assert.match(workflow, /^name: ULC Linz . Production release \(class A\)/m);
  assert.match(workflow, /workflow_dispatch:/);
  assert.match(workflow, /release_id:/);
  assert.match(workflow, /- preflight/);
  assert.match(workflow, /- deploy/);
  assert.match(workflow, /CHECK-ULC-RELEASE/);
  assert.match(workflow, /DEPLOY-ULC-RELEASE/);
  assert.match(workflow, /GITHUB_RUN_ATTEMPT/);
  assert.match(workflow, /github\.ref == 'refs\/heads\/main'/);
  assert.match(workflow, /environment: m4-dr/);
  assert.match(workflow, /group: m6-ulc-production-runtime-config/);
  assert.doesNotMatch(workflow, /HOTFIX_SHA|PREVIOUS_SHA|ulc-logout-verified-runtime/);
});

test("original deployed source is reconstructed using an immutable plan, not unreviewed full main", () => {
  const assemble = step("Verify manifest and assemble only explicitly approved UI source");
  assert.match(assemble, /ulc-linz-standard-release\.mjs plan/);
  assert.match(assemble, /ulc-linz-standard-release\.mjs source/);
  assert.match(assemble, /release-plan\.json/);
  assert.match(assemble, /test_local/);
  assert.match(assemble, /BUILD_ROOT/);
  const tests = step("Install dependencies, run approved UI regression and typecheck isolated source");
  assert.match(tests, /cd "\$BUILD_ROOT"/);
  assert.match(tests, /--filter @appbasis\/app-ulc-linz exec vitest run/);
  assert.match(tests, /--filter @appbasis\/app-ulc-linz typecheck/);
});

test("both upload and deploy require explicit deploy mode and the scoped write token", () => {
  for (const name of [
    "Upload only one new version without deploying it",
    "Confirm upload did not change live traffic or pilot access",
    "Require unchanged main immediately before exact version deploy",
    "Deploy ONLY the just-uploaded checked version to 100 percent",
    "Independently verify live Worker, no added domains, and 100 percent exact version",
  ]) {
    assert.match(step(name), /if: inputs\.mode == 'deploy'/, name);
  }
  const upload = step("Upload only one new version without deploying it");
  assert.match(upload, /CLOUDFLARE_API_TOKEN="\$CLOUDFLARE_API_WRITE_TOKEN" pnpm exec wrangler versions upload/);
  assert.match(upload, /WRANGLER_OUTPUT_FILE_PATH="\$output_file" CLOUDFLARE_API_TOKEN="\$CLOUDFLARE_API_WRITE_TOKEN"/);
  assert.match(upload, /versions upload/);
  assert.match(step("Deploy ONLY the just-uploaded checked version to 100 percent"), /CLOUDFLARE_API_TOKEN="\$CLOUDFLARE_API_WRITE_TOKEN" pnpm exec wrangler versions deploy "\$NEW_VERSION@100%"/);
});

test("live/read-only preflight and both upload/deployed phases use the same production-state checker", () => {
  assert.match(step("Require pinned live version and unchanged ingress at 100 percent"), /ulc-linz-standard-release\.mjs state "\$RELEASE_ID" preflight/);
  assert.match(step("Confirm upload did not change live traffic or pilot access"), /ulc-linz-standard-release\.mjs state "\$RELEASE_ID" uploaded/);
  assert.match(step("Independently verify live Worker, no added domains, and 100 percent exact version"), /ulc-linz-standard-release\.mjs state "\$RELEASE_ID" deployed/);
  assert.match(step("Record read-only preflight result"), /if: inputs\.mode == 'preflight'/);
  assert.match(step("Read existing live Cloudflare state only"), /Authorization: Bearer \$CLOUDFLARE_API_TOKEN/);
  assert.match(step("Independently verify live Worker, no added domains, and 100 percent exact version"), /datenschutz/);
});

test("historical plans are linted without pinning CI to obsolete UI blobs", () => {
  assert.match(ci, /ulc-linz-standard-release\.mjs lint "\$id"/);
  assert.doesNotMatch(ci, /ulc-linz-standard-release\.mjs check-source "\$id"/);
});

test("the PR quality gate executes the exact standard-release tests before any manual dispatch", () => {
  assert.match(ci, /node --test \.\/tooling\/ulc-linz-standard-release\.test\.mjs/);
  assert.match(ci, /node --test \.\/tooling\/ulc-linz-standard-release-workflow\.test\.mjs/);
});
