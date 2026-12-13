import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import "./ulc-linz-m6-private-runtime-refresh.test.mjs";

const refreshConfigWorkflowUrl = new URL(
  "../.github/workflows/m6-ulc-production-runtime-refresh-config.yml",
  import.meta.url,
);
const refreshDeployWorkflowUrl = new URL(
  "../.github/workflows/m6-ulc-private-production-refresh-deploy.yml",
  import.meta.url,
);
const securitySmokeWorkflowUrl = new URL(
  "../.github/workflows/m5-ulc-private-security-smoke.yml",
  import.meta.url,
);

function workflowStep(workflow, name) {
  const marker = `      - name: ${name}\n`;
  const start = workflow.indexOf(marker);
  assert.notEqual(start, -1, `Missing workflow step: ${name}`);
  const next = workflow.indexOf("\n      - name: ", start + marker.length);
  return workflow.slice(start, next === -1 ? workflow.length : next);
}

test("runtime refresh workflows remain bound to the protected environment", async () => {
  const [refreshConfigWorkflow, refreshDeployWorkflow] = await Promise.all([
    readFile(refreshConfigWorkflowUrl, "utf8"),
    readFile(refreshDeployWorkflowUrl, "utf8"),
  ]);
  assert.match(
    refreshConfigWorkflow,
    /refresh-runtime-config:[\s\S]*?environment: m4-dr[\s\S]*?steps:/,
  );
  assert.match(
    refreshDeployWorkflow,
    /refresh-private-deploy:[\s\S]*?environment: m4-dr[\s\S]*?steps:/,
  );
});

test("runtime refresh mutations use the dedicated Cloudflare write token while provider reads retain the read token", async () => {
  const [refreshConfigWorkflow, refreshDeployWorkflow] = await Promise.all([
    readFile(refreshConfigWorkflowUrl, "utf8"),
    readFile(refreshDeployWorkflowUrl, "utf8"),
  ]);
  assert.match(
    refreshConfigWorkflow,
    /Upload exact current runtime as an undeployed version[\s\S]*?CLOUDFLARE_API_TOKEN: \$\{\{ secrets\.CLOUDFLARE_API_WRITE_TOKEN \}\}/,
  );
  assert.match(
    refreshDeployWorkflow,
    /Deploy exact current version privately[\s\S]*?CLOUDFLARE_API_TOKEN: \$\{\{ secrets\.CLOUDFLARE_API_WRITE_TOKEN \}\}/,
  );
  assert.match(
    refreshConfigWorkflow,
    /Read and validate current closed private runtime state[\s\S]*?CLOUDFLARE_API_TOKEN: \$\{\{ secrets\.CLOUDFLARE_API_TOKEN \}\}/,
  );
  assert.match(
    refreshDeployWorkflow,
    /Require exact closed runtime and exact current configured version[\s\S]*?CLOUDFLARE_API_TOKEN: \$\{\{ secrets\.CLOUDFLARE_API_TOKEN \}\}/,
  );
});

test("M5 remote security smoke uses the dedicated write token only for the remote preview session", async () => {
  const workflow = await readFile(securitySmokeWorkflowUrl, "utf8");
  const exerciseStep = workflowStep(
    workflow,
    "Exercise application database and emit one denied security event",
  );
  const resolveStep = workflowStep(
    workflow,
    "Resolve exact active private production version",
  );
  const subdomainStep = workflowStep(
    workflow,
    "Verify workers.dev account subdomain remained unchanged",
  );

  assert.match(
    exerciseStep,
    /CLOUDFLARE_API_TOKEN: \$\{\{ secrets\.CLOUDFLARE_API_WRITE_TOKEN \}\}/,
  );
  assert.doesNotMatch(
    exerciseStep,
    /CLOUDFLARE_API_TOKEN: \$\{\{ secrets\.CLOUDFLARE_API_TOKEN \}\}/,
  );
  assert.match(exerciseStep, /wrangler dev --remote/);

  for (const readStep of [resolveStep, subdomainStep]) {
    assert.match(
      readStep,
      /CLOUDFLARE_API_TOKEN: \$\{\{ secrets\.CLOUDFLARE_API_TOKEN \}\}/,
    );
    assert.doesNotMatch(readStep, /CLOUDFLARE_API_WRITE_TOKEN/);
  }
});

test("runtime refresh configuration reuses the trusted deployed version bindings without Hyperdrive inventory permission", async () => {
  const workflow = await readFile(refreshConfigWorkflowUrl, "utf8");
  assert.match(workflow, /DEPLOYED_VERSION_ID: \$\{\{ steps\.state\.outputs\.deployed_id \}\}/);
  assert.match(workflow, /workers\/scripts\/\$TARGET_WORKER\/versions\/\$DEPLOYED_VERSION_ID/);
  assert.match(workflow, /ulc-linz-m6-private-runtime-refresh\.mjs binding-ids/);
  assert.match(workflow, /applicationHyperdriveId/);
  assert.match(workflow, /securityLogHyperdriveId/);
  assert.doesNotMatch(workflow, /ulc-linz-m6-production-hyperdrive\.mjs resolve(?:\s|$)/m);
  assert.doesNotMatch(workflow, /ulc-linz-m6-production-hyperdrive\.mjs resolve-security-log/);
  assert.doesNotMatch(workflow, /\/hyperdrive\/configs/);
});

test("runtime refresh deploy reuses the exact configured version bindings without Hyperdrive inventory permission", async () => {
  const workflow = await readFile(refreshDeployWorkflowUrl, "utf8");
  assert.match(workflow, /VERSION_ID: \$\{\{ steps\.state\.outputs\.current_id \}\}/);
  assert.match(workflow, /workers\/scripts\/\$TARGET_WORKER\/versions\/\$VERSION_ID/);
  assert.match(workflow, /ulc-linz-m6-private-runtime-refresh\.mjs binding-ids/);
  assert.match(workflow, /ulc-linz-m6-private-runtime-refresh\.mjs bindings/);
  assert.doesNotMatch(workflow, /ulc-linz-m6-production-hyperdrive\.mjs resolve(?:\s|$)/m);
  assert.doesNotMatch(workflow, /ulc-linz-m6-production-hyperdrive\.mjs resolve-security-log/);
  assert.doesNotMatch(workflow, /\/hyperdrive\/configs/);
});

