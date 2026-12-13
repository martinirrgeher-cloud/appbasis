import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  UlcLinzM6CloudflareCreateCapabilityError,
  verifyUlcLinzM6CloudflareWorkerCreateCapability,
} from "./ulc-linz-m6-cloudflare-worker-create-capability.mjs";

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const workflowPath = resolve(
  repositoryRoot,
  ".github/workflows/m6-ulc-provider-state-preflight.yml",
);
const requiredProtectedInputs = [
  "NEON_API_KEY",
  "NEON_ORG_ID",
  "CLOUDFLARE_API_TOKEN",
  "CLOUDFLARE_ACCOUNT_ID",
];

const forbiddenMutationPatterns = [
  /\bwrangler\s+deploy\b/i,
  /\bwrangler\s+secret\s+put\b/i,
  /\bneonctl\b/i,
  /\bcurl\b[^\n]*(?:-X|--request)\s*(?:POST|PUT|PATCH|DELETE)\b/i,
  /\bmethod\s*:\s*["'](?:POST|PUT|PATCH|DELETE)["']/i,
  /\b(?:create|delete|update)\s+(?:project|worker|hyperdrive|domain)\b/i,
];

const exactClosedBody = {
  name: "appbasis-ulc-linz-production",
  tags: [],
  subdomain: { enabled: false, previews_enabled: false },
  observability: { enabled: false },
  logpush: false,
  tail_consumers: [],
};

function createCapabilitySpec(subdomainSchema, { requestBodyRef = false } = {}) {
  const requestBody = {
    content: {
      "application/json": {
        schema: {
          type: "object",
          additionalProperties: false,
          required: ["name", "tags", "subdomain", "observability", "logpush", "tail_consumers"],
          properties: {
            name: { type: "string", enum: ["appbasis-ulc-linz-production"] },
            tags: { type: "array", items: { type: "string" }, maxItems: 8, default: [] },
            subdomain: subdomainSchema,
            observability: {
              type: "object",
              additionalProperties: false,
              properties: { enabled: { type: "boolean", enum: [false] } },
            },
            logpush: { type: "boolean", enum: [false] },
            tail_consumers: { type: "array", items: { type: "object" }, default: [] },
          },
        },
      },
    },
  };
  return {
    paths: {
      "/accounts/{account_id}/workers/workers": {
        post: {
          requestBody: requestBodyRef
            ? { $ref: "#/components/requestBodies/WorkerCreate" }
            : requestBody,
        },
      },
    },
    components: requestBodyRef
      ? { requestBodies: { WorkerCreate: requestBody } }
      : {},
  };
}

function exactSubdomainSchema(overrides = {}) {
  return {
    type: "object",
    additionalProperties: false,
    required: ["enabled", "previews_enabled"],
    properties: {
      enabled: { type: "boolean" },
      previews_enabled: { type: "boolean" },
    },
    ...overrides,
  };
}

test("M6 provider preflight workflow is manual, main-only and read-only", async () => {
  const workflow = await readFile(workflowPath, "utf8");

  assert.match(workflow, /^name: M6 ULC Provider State Preflight$/m);
  assert.match(workflow, /^\s{2}workflow_dispatch:\s*$/m);
  assert.doesNotMatch(workflow, /^\s{2}(?:push|pull_request|schedule):/m);
  assert.match(workflow, /^permissions:\n\s{2}contents: read$/m);
  assert.match(workflow, /test "\$GITHUB_REF" = "refs\/heads\/main"/);
  assert.match(
    workflow,
    /ULC_LINZ_M6_NEON_CREATE_METHOD: neon-api-v2-project-create-region-id/,
  );
  assert.match(
    workflow,
    /node \.\/tooling\/ulc-linz-m6-provider-state-preflight\.mjs > "\$RESULT_PATH"/,
  );

  for (const input of requiredProtectedInputs) {
    assert.match(workflow, new RegExp(`secrets\\.${input}`));
    assert.match(workflow, new RegExp(`::add-mask::\\$${input}`));
  }

  assert.match(workflow, /providerWriteAllowed !== false/);
  assert.match(workflow, /executionAuthorized !== false/);
  assert.match(workflow, /publicExposureAllowed !== false/);
  assert.match(workflow, /productionReady !== false/);
  assert.match(workflow, /if: always\(\)/);
  assert.match(workflow, /rm -f "\$RUNNER_TEMP\/m6-provider-state-preflight\.json"/);
  assert.doesNotMatch(workflow, /upload-artifact/);

  for (const pattern of forbiddenMutationPatterns) {
    assert.doesNotMatch(workflow, pattern);
  }
});

test("worker prewrite runs only after exact Neon production resource verification", async () => {
  const workflow = await readFile(workflowPath, "utf8");

  assert.match(
    workflow,
    /if \(providerState\?\.existingExactProductionResourceVerified !== true\) \{/,
  );
  assert.match(workflow, /providerState\?\.firstProviderWriteRequired !== true/);
  assert.match(
    workflow,
    /providerState\?\.firstProviderWriteAlreadySatisfied !== false/,
  );
  assert.match(
    workflow,
    /throw new Error\("M6 provider preflight returned an inconsistent Neon readiness state\."\)/,
  );
  assert.match(
    workflow,
    /const prewrite = evaluateUlcLinzM6ProductionWorkerPrewrite\(providerState\);/,
  );
});

test("worker prewrite summary distinguishes Neon-create skip from evaluated target", async () => {
  const workflow = await readFile(workflowPath, "utf8");

  assert.match(
    workflow,
    /M6 production worker prewrite skipped: exact Neon production resource is not yet verified and Neon creation remains pending; no Cloudflare write is authorized\./,
  );
  assert.match(
    workflow,
    /M6 production worker prewrite evaluated safely; no Cloudflare write is authorized\./,
  );
  assert.doesNotMatch(
    workflow,
    /echo 'M6 production worker prewrite evaluated safely; no Cloudflare write is authorized\.' >> "\$GITHUB_STEP_SUMMARY"/,
  );
});

test("workflow never prints the raw provider evidence snapshot", async () => {
  const workflow = await readFile(workflowPath, "utf8");

  assert.doesNotMatch(workflow, /cat\s+[^\n]*m6-provider-state-preflight\.json/);
  assert.doesNotMatch(workflow, /GITHUB_STEP_SUMMARY[^\n]*RESULT_PATH/);
  assert.match(
    workflow,
    /M6 read-only provider inventory verified; no provider write is authorized\./,
  );
});

test("Cloudflare capability accepts one writable branch containing both false fields", () => {
  const result = verifyUlcLinzM6CloudflareWorkerCreateCapability(
    createCapabilitySpec(exactSubdomainSchema()),
    exactClosedBody,
  );
  assert.equal(result.exactClosedBodyAccepted, true);
  assert.equal(result.atomicSubdomainDisableVerified, true);
  assert.equal(result.writableFalseValuesVerified, true);
});

test("Cloudflare capability follows an internal requestBody ref", () => {
  const result = verifyUlcLinzM6CloudflareWorkerCreateCapability(
    createCapabilitySpec(exactSubdomainSchema(), { requestBodyRef: true }),
    exactClosedBody,
  );
  assert.equal(result.exactClosedBodyAccepted, true);
});

test("Cloudflare capability allows allOf fragments to jointly prove the atomic pair", () => {
  const schema = {
    type: "object",
    allOf: [
      {
        properties: { enabled: { type: "boolean", enum: [false] } },
        required: ["enabled"],
      },
      {
        properties: { previews_enabled: { type: "boolean", enum: [false] } },
        required: ["previews_enabled"],
      },
    ],
  };
  const result = verifyUlcLinzM6CloudflareWorkerCreateCapability(
    createCapabilitySpec(schema),
    exactClosedBody,
  );
  assert.equal(result.exactClosedBodyAccepted, true);
});

test("Cloudflare capability rejects readOnly or true-only closed flags", () => {
  for (const properties of [
    {
      enabled: { type: "boolean", readOnly: true },
      previews_enabled: { type: "boolean" },
    },
    {
      enabled: { type: "boolean", enum: [true] },
      previews_enabled: { type: "boolean" },
    },
    {
      enabled: { type: "boolean" },
      previews_enabled: { type: "boolean", enum: [true] },
    },
  ]) {
    assert.throws(
      () =>
        verifyUlcLinzM6CloudflareWorkerCreateCapability(
          createCapabilitySpec({
            type: "object",
            additionalProperties: false,
            required: ["enabled", "previews_enabled"],
            properties,
          }),
          exactClosedBody,
        ),
      (error) =>
        error instanceof UlcLinzM6CloudflareCreateCapabilityError &&
        error.code === "EXACT_CLOSED_BODY_NOT_ACCEPTED",
    );
  }
});

test("Cloudflare capability rejects mutually exclusive oneOf branches for the two closed flags", () => {
  const schema = {
    type: "object",
    oneOf: [
      {
        additionalProperties: false,
        properties: { enabled: { type: "boolean", enum: [false] } },
        required: ["enabled"],
      },
      {
        additionalProperties: false,
        properties: { previews_enabled: { type: "boolean", enum: [false] } },
        required: ["previews_enabled"],
      },
    ],
  };
  assert.throws(
    () =>
      verifyUlcLinzM6CloudflareWorkerCreateCapability(
        createCapabilitySpec(schema),
        exactClosedBody,
      ),
    (error) =>
      error instanceof UlcLinzM6CloudflareCreateCapabilityError &&
      error.code === "EXACT_CLOSED_BODY_NOT_ACCEPTED",
  );
});

