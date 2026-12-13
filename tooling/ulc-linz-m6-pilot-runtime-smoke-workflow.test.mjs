import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { fileURLToPath } from "node:url";

const SECURITY_SMOKE = new URL("../.github/workflows/m5-ulc-private-security-smoke.yml", import.meta.url);
const LIFECYCLE_PREFLIGHT = new URL("../.github/workflows/m5-ulc-protected-lifecycle-operations.yml", import.meta.url);
const COMPOSITION_GATE = new URL("../.github/workflows/m6-ulc-production-composition-gate.yml", import.meta.url);
const PILOT_INGRESS = new URL("../.github/workflows/m6-ulc-production-pilot-ingress.yml", import.meta.url);
const SMOKE = new URL("../.github/workflows/m6-ulc-production-post-deploy-smoke.yml", import.meta.url);
const SMOKE_RUNNER = new URL("../apps/ulc-linz/tooling/run-production-post-deploy-smoke.mjs", import.meta.url);
const SMOKE_PRINCIPAL_BOOTSTRAP = new URL("../.github/workflows/m6-ulc-production-smoke-principal-bootstrap.yml", import.meta.url);
const ULC_LINZ_APP = new URL("../apps/ulc-linz/", import.meta.url);
const EXACT_HEAD_CHILD_WORKFLOWS = [
  SECURITY_SMOKE,
  LIFECYCLE_PREFLIGHT,
  COMPOSITION_GATE,
  PILOT_INGRESS,
  SMOKE_PRINCIPAL_BOOTSTRAP,
  SMOKE,
];

function workflowStep(workflow, name) {
  const marker = `      - name: ${name}\n`;
  const start = workflow.indexOf(marker);
  assert.notEqual(start, -1, `Missing workflow step: ${name}`);
  const next = workflow.indexOf("\n      - name: ", start + marker.length);
  return workflow.slice(start, next === -1 ? workflow.length : next);
}


test("M5 remote security smoke uses the dedicated write token only for the remote preview session", async () => {
  const workflow = await readFile(SECURITY_SMOKE, "utf8");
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


test("retained M6 pilot operators fail on different head or retry attempt", async () => {
  for (const workflow of EXACT_HEAD_CHILD_WORKFLOWS) {
    const source = await readFile(workflow, "utf8");
    for (const marker of [
      "expected_head_sha:",
      "Require exact chain head when supplied",
      "EXPECTED_HEAD_SHA: ${{ inputs.expected_head_sha }}",
      'test "$GITHUB_RUN_ATTEMPT" = 1',
      "Chain-dispatched child reruns cannot reuse an earlier M6 production approval.",
      '[[ "$EXPECTED_HEAD_SHA" =~ ^[0-9a-f]{40}$ ]]',
      'test "$GITHUB_SHA" = "$EXPECTED_HEAD_SHA"',
    ]) {
      assert.equal(source.includes(marker), true, `missing exact-head/first-attempt child guard ${marker} in ${workflow.pathname}`);
    }

    const stepsIndex = source.indexOf("\n    steps:\n");
    const firstStepIndex = source.indexOf("\n      - name:", stepsIndex);
    assert.ok(stepsIndex >= 0 && firstStepIndex >= 0, `workflow steps are missing in ${workflow.pathname}`);
    assert.equal(
      source.startsWith("\n      - name: Require exact chain head when supplied", firstStepIndex),
      true,
      `exact-head/first-attempt guard must be the first executable child step in ${workflow.pathname}`,
    );
  }
});

test("M6 post-deploy smoke requires exact-head pilot activation and never depends on the organizational domain", async () => {
  const source = await readFile(SMOKE, "utf8");
  for (const marker of [
    "pilot_ingress_run_id",
    ".github/workflows/m6-ulc-production-pilot-ingress.yml",
    ".head_sha == $sha",
    "/workers/scripts/$TARGET_WORKER/subdomain",
    ".result.enabled == true and .result.previews_enabled == false",
    "/workers/subdomain",
    "TARGET_BASE_URL=https://%s.%s.workers.dev",
    "ULC_LINZ_PRODUCTION_BASE_URL=https://%s.%s.workers.dev",
    "custom organizational domain: not activated",
    "final organizational go-live: not authorized",
  ]) {
    assert.equal(source.includes(marker), true, `missing pilot smoke guard: ${marker}`);
  }
  assert.equal(source.includes("M6 ULC Production Domain Activation"), false);
  assert.equal(source.includes("app.ulc-linz.at"), false);
  assert.equal(source.includes("/workers/domains"), false);
});

test("production protected smoke rejects an implicit or malformed auth origin", async () => {
  const source = await readFile(SMOKE_RUNNER, "utf8");
  assert.equal(source.includes("ULC_LINZ_PRODUCTION_BASE_URL"), true);
  assert.equal(source.includes("requiredHttpsOrigin"), true);
  assert.equal(source.includes('const baseURL = "https://app.ulc-linz.at"'), false);
  for (const marker of [
    'url.protocol !== "https:"',
    "url.username.length > 0",
    "url.password.length > 0",
    "url.search.length > 0",
    "url.hash.length > 0",
    "url.origin !== normalized",
  ]) {
    assert.equal(source.includes(marker), true, `missing smoke origin validation: ${marker}`);
  }
});

test("M6 smoke principal bootstrap uses the bounded native TypeScript resolver", async () => {
  const source = await readFile(SMOKE_PRINCIPAL_BOOTSTRAP, "utf8");
  assert.equal(
    source.includes("node --experimental-transform-types --import ./tooling/register-native-typescript-resolution.mjs ./tooling/bootstrap-production-smoke-principal.mjs"),
    true,
  );

  const result = spawnSync(
    process.execPath,
    [
      "--experimental-transform-types",
      "--import",
      "./tooling/register-native-typescript-resolution.mjs",
      "--input-type=module",
      "--eval",
      'await import("@appbasis/identity"); await import("@appbasis/permissions");',
    ],
    {
      cwd: fileURLToPath(ULC_LINZ_APP),
      encoding: "utf8",
    },
  );
  assert.equal(result.status, 0, result.stderr || result.stdout);
});
