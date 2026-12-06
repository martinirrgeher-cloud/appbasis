import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const workflow = readFileSync(
  new URL("../.github/workflows/ulc-linz-t23-ci-gate-notify.yml", import.meta.url),
  "utf8",
);
const ci = readFileSync(
  new URL("../.github/workflows/ci.yml", import.meta.url),
  "utf8",
);

test("T23 notification runs on CI completion without scheduled polling or deployments", () => {
  assert.match(workflow, /^on:\n  workflow_run:\n    workflows:\n      - CI\n    types:\n      - completed/m);
  assert.doesNotMatch(workflow, /^  (schedule|push|workflow_dispatch):/m);
  assert.match(workflow, /github\.event\.workflow_run\.event == 'push'/);
  assert.match(workflow, /github\.event\.workflow_run\.head_branch == 'main'/);
  assert.match(workflow, /github\.event\.workflow_run\.conclusion == 'success'/);
  assert.match(workflow, /github\.event\.workflow_run\.conclusion == 'failure'/);
  assert.match(workflow, /contents: read/);
  assert.match(workflow, /issues: write/);
  assert.doesNotMatch(workflow, /pull-requests: write|contents: write|actions: write/);
  assert.doesNotMatch(workflow, /wrangler|neonctl|workflow_dispatch|versions deploy|versions upload/);
});

test("T23 CI completion is not treated as a production deploy authorization", () => {
  assert.match(workflow, /if test "\$main_sha" != "\$EVENT_SHA"/);
  assert.match(workflow, /actions\/runs\/47634622156/);
  assert.match(workflow, /66a5742958a61d6292bcbae0c950a291ba121b64/);
  assert.match(workflow, /\.conclusion == "success"/);
  assert.match(workflow, /\.status == "ahead"/);
  assert.match(workflow, /\.truncated != true/);
  assert.match(workflow, /"AGENTS.md"/);
  assert.match(workflow, /"\\.github\\/workflows\\/ci.yml"/);
  assert.match(ci, /node --test tooling\\/ulc-linz-t23-ci-gate-notify\\.test\\.mjs/);
  assert.match(workflow, /"\.github\/workflows\/ulc-linz-t23-ci-gate-notify.yml"/);
  assert.match(workflow, /"tooling\/ulc-linz-t23-ci-gate-notify.test.mjs"/);
  assert.match(workflow, /ulc-linz-t23-ci-gate-ready-v1/);
  assert.match(workflow, /check.*[Ii]dempotent|Already notified; idempotent/);
  assert.match(workflow, /mode: preflight/);
  assert.match(workflow, /confirmation: CHECK-ULC-T23-BUNDLE/);
  assert.match(workflow, /expected_head_sha: \$EVENT_SHA/);
  assert.match(workflow, /kein Produktiv-GO/);
  assert.match(workflow, /CI FAIL\. Kein Preflight\/Deploy/);
});
