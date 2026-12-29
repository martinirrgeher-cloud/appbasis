import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";

const WORKFLOW_PATH = ".github/workflows/m5-ulc-protected-lifecycle-operations.yml";
const WORKFLOW_FILE_NAME = "m5-ulc-protected-lifecycle-operations.yml";
const WORKFLOW_NAME = "M5 ULC Protected Lifecycle Operations";
const MANUAL_PREFLIGHT_RUN_TITLE = "preflight";
const CHAIN_RUN_NAME_PATTERN = /^m6-chain-[1-9][0-9]*-1-lifecycle_preflight$/;
const EXECUTOR_PATH = "apps/ulc-linz/worker/protected-lifecycle-operations.ts";
const CREDENTIAL_ADAPTER_PATH =
  "apps/ulc-linz/worker/protected-lifecycle-credential-operation.ts";
const PUBLIC_ENTRYPOINT_PATH = "apps/ulc-linz/worker/index.ts";
const WORKFLOW_GIT_BLOB_SHA = "7bc9893b4326cb6a2bd66128a531efb70e3c1ba8";
const EXECUTOR_GIT_BLOB_SHA = "0c3e2e00b4170abb4c31313a29895ed6d3023662";
// V27 candidate: pin the exact protected implementation and new transitive lifecycle dependencies.
const V27_EXECUTOR_DEPENDENCIES = Object.freeze([
  ["tooling/ulc-linz-v27-protected-acl.mjs","c6ae42422e92268ce6d0a69e4affd46773ab466a"],
  ["tooling/ulc-linz-v27-retention-hyperdrive.mjs","e913a3484da5c2a211bfdf4f0902fafef8a128aa"],
  ["apps/ulc-linz/worker/protected-retention-binding.ts","4dc15899a2cc0f16a568ae355ea15e132249f682"],
  ["apps/ulc-linz/worker/athlete-v27-export.ts","040458fcaf55621e1eca7424b5f82a4bed88f3c4"],
  ["apps/ulc-linz/worker/athlete-v27-privacy.ts","7ad3e198d7d9ff5992aa2853a2b81bc15c0e28e8"],
  ["apps/ulc-linz/worker/scope-persistence.ts","a66f31a586d9e9cfffe0d18adc0e8818c663a8b7"],
  ["apps/ulc-linz/worker/retention.ts","bd9f3ec760fd4d2b143371a6ef2e113cd3103241"],
]);
// Protected lifecycle versions are explicit source contracts, not feature-wide
// snapshots. V27 remains byte-exact. V28 binds only the executor and the new
// protected composition dependencies as one ordered version digest.
const V28_EXECUTOR_SOURCE_PATHS = Object.freeze([
  "apps/ulc-linz/worker/protected-lifecycle-operations.ts",
  "apps/ulc-linz/worker/athlete-v28-protected-privacy.ts",
  "apps/ulc-linz/worker/athlete-v28-protected-operator.ts",
  "apps/ulc-linz/worker/v28-schema-contract.ts",
  "apps/ulc-linz/worker/v28-privacy-sql.ts",
  "apps/ulc-linz/worker/athlete-videolab-access.ts",
  "apps/ulc-linz/worker/athlete-module-delegation.ts",
  "apps/ulc-linz/worker/trainer-identity-admin-access.ts",
  "apps/ulc-linz/worker/authorization.ts",
]);
const V28_EXECUTOR_SOURCE_SHA256 = "34a0c7ff62166f0bb64348a9a0b86d434b7ad6e90012386ac47688cc71cdc523";
const V28_WORKFLOW_GIT_BLOB_SHA = "9d0425cc388a8fa2edf94b0ec2bedcdc1a747f66";
const V28_CREDENTIAL_ADAPTER_GIT_BLOB_SHA = "35089fd1eb73aa00c212ba9c37386509b31a6391";
const CREDENTIAL_ADAPTER_GIT_BLOB_SHA =
  "ce2d1e47cd400f269daf8f36fb8a2c98923c1ad1";
const GITHUB_API_BASE_URL = "https://api.github.com";
const GITHUB_REPOSITORY = "martinirrgeher-cloud/appbasis";
const GITHUB_EVIDENCE_TIMEOUT_MS = 10000;
const GITHUB_EVIDENCE_ATTEMPTS = 3;
const GITHUB_EVIDENCE_RETRY_DELAY_MS = 250;
const MAX_PREFLIGHT_AGE_MS = 24 * 60 * 60 * 1000;
const MAX_SAFE_RESUME_DEPTH = 20;
const SHA_PATTERN = /^[0-9a-f]{40}$/;
const SAFE_RESUME_FILES = Object.freeze([
  "tooling/ulc-linz-m5-lifecycle-executor-binding.mjs",
  "tooling/ulc-linz-m5-lifecycle-executor-binding-retry.test.mjs",
  "tooling/ulc-linz-m5-production-evidence-observer.mjs",
  "tooling/ulc-linz-m5-production-evidence-observer.test.mjs",
  "tooling/ulc-linz-m5-production-g-evidence.mjs",
  "tooling/ulc-linz-m5-production-g-evidence.test.mjs",
  "tooling/ulc-linz-m5-production-f-evidence.mjs",
  "tooling/ulc-linz-m5-production-f-evidence.test.mjs",
  "tooling/ulc-linz-m6-production-resource-binding.test.mjs",
  "tooling/ulc-linz-m6-runtime-contract-equivalence.mjs",
  "tooling/ulc-linz-m6-runtime-contract-equivalence.test.mjs",
  ".github/workflows/m5-ulc-production-evidence.yml",
  "tooling/ulc-linz-m5-production-evidence-workflow.test.mjs",
  ".github/workflows/m6-ulc-production-refresh-chain.yml",
  "tooling/ulc-linz-m6-refresh-chain-safe-resume.test.mjs",
]);

const REQUIRED_WORKFLOW_ANCHORS = Object.freeze([
  "name: M5 ULC Protected Lifecycle Operations",
  "run-name: ${{ inputs.chain_attempt_id || inputs.operation }}",
  "Chain-correlated lifecycle runs are restricted to the non-destructive preflight operation.",
  "environment: m4-dr",
  "expected_head_sha:",
  "Require exact chain head when supplied",
  'test "$GITHUB_SHA" = "$EXPECTED_HEAD_SHA"',
  "VERIFY-ULC-M5-LIFECYCLE-BINDING",
  "RUN-ULC-M5-PRODUCTION-RETENTION",
  "administrator_username:",
  "CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_WRITE_TOKEN }}",
  "ULC_LINZ_PRODUCTION_ADMIN_PASSWORD: ${{ secrets.ULC_LINZ_PRODUCTION_ADMIN_PASSWORD }}",
  "--var \"ADMINISTRATOR_USERNAME:$ULC_LINZ_PRODUCTION_ADMIN_USERNAME\"",
  "--var \"ADMINISTRATOR_PASSWORD:$ULC_LINZ_PRODUCTION_ADMIN_PASSWORD\"",
  "runUlcLinzProtectedLifecycleWithAdministratorCredentials",
  "pnpm --dir apps/reference exec wrangler dev --remote",
  "x-appbasis-lifecycle-token",
  "x-appbasis-lifecycle-operation",
  "dev: { ip: '127.0.0.1', port: 8787 }",
  "partial-needs-review",
  "deferredAthleteCount",
  "manual review required",
  "transient technical administrator session that was removed before completion",
]);

const REQUIRED_EXECUTOR_ANCHORS = Object.freeze([
  'import { createBetterAuthRuntime } from "@appbasis/identity/better-auth";',
  'import { createIdentityRuntime } from "@appbasis/identity/server";',
  'import { runUlcLinzRetention, type UlcLinzRetentionRunResult } from "./retention";',
  "administrativeSessionToken",
  "verifyAdministrativeSessionReadOnly(",
  'FROM "session" s',
  "WHERE s.token = $1",
  "expiresAt <= Date.now()",
  "decodeBase64Signature(cookie.signature)",
  "const standardBase64 = /^[A-Za-z0-9+/]+={0,2}$/.test(value);",
  "const base64Url = /^[A-Za-z0-9_-]+$/.test(value);",
  "globalThis.crypto.subtle.verify(",
  '["public.verification", ["SELECT", "UPDATE"]]',
  '["public.appbasis_permission_principal", ["SELECT", "UPDATE", "DELETE"]]',
  "identity: identityRuntime.service",
  "new PostgresIdentityDeletion(lifecycleClient)",
  "new PostgresIdentityDeletionRetention(",
  "new PostgresPermissionStore(lifecycleClient)",
  "new PostgresPrincipalAccessAdministration(",
  "new PostgresPrincipalLifecycleAdministration(",
  "new PostgresUlcLinzScopePersistence(lifecycleClient)",
  "verifyLifecycleDatabaseCapabilities(connection.client)",
  "pg_catalog.has_table_privilege",
  "pg_catalog.has_sequence_privilege",
  "return runUlcLinzRetention(dependencies);",
]);

const REQUIRED_CREDENTIAL_ADAPTER_ANCHORS = Object.freeze([
  'import { BetterAuthIdentityBackend } from "@appbasis/identity/server";',
  "runUlcLinzProtectedLifecycleWithAdministratorCredentials(",
  "backend.signInWithUsername({",
  "createUlcLinzProtectedLifecycleOperations({",
  "await lifecycle.verifyBinding();",
  "await lifecycle.runRetention();",
  "result.deferredAthleteIdentityIds.length > 0",
  '"partial-needs-review" as const',
  "await backend.endSession(sessionToken);",
  "await backend.getSession(sessionToken)",
  "transient administrator session cleanup failed",
  "primaryError === null && cleanupError !== null",
]);

const FORBIDDEN_WORKFLOW_ANCHORS = Object.freeze([
  "ULC_LINZ_PRODUCTION_ADMIN_SESSION",
  "wrangler deploy",
  "workers_dev: true",
  "preview_urls: true",
  "routes:",
  "route:",
  "custom_domains:",
]);

// Only fixed, repository-owned versions are accepted. Unknown bytes fail
// before any live evidence request; no flag, caller digest or anchor-only
// fallback can turn an unreviewed executor into an accepted version.
async function verifyProtectedLifecycleExecutorVersion(root, executor) {
  if (gitBlobSha(executor) === EXECUTOR_GIT_BLOB_SHA) return 27;
  const entries = await Promise.all(V28_EXECUTOR_SOURCE_PATHS.map(async path => [
    path, gitBlobSha(path === EXECUTOR_PATH ? executor : await readFile(join(root,path),"utf8")),
  ]));
  const digest = createHash("sha256").update(JSON.stringify(entries)).digest("hex");
  if (digest !== V28_EXECUTOR_SOURCE_SHA256) {
    throw new Error("ULC protected lifecycle executor baseline drifted.");
  }
  return 28;
}

export async function verifyUlcLinzM5LifecycleExecutorBinding(
  repositoryRoot,
  { fetchImpl = fetch, now = Date.now, sleep = defaultSleep } = {},
) {
  const root = resolve(repositoryRoot);
  const [workflow, executor, credentialAdapter, publicEntrypoint] = await Promise.all([
    readFile(join(root, WORKFLOW_PATH), "utf8"),
    readFile(join(root, EXECUTOR_PATH), "utf8"),
    readFile(join(root, CREDENTIAL_ADAPTER_PATH), "utf8"),
    readFile(join(root, PUBLIC_ENTRYPOINT_PATH), "utf8"),
  ]);

  const version=await verifyProtectedLifecycleExecutorVersion(root, executor);
  if (gitBlobSha(workflow) !== (version===28 ? V28_WORKFLOW_GIT_BLOB_SHA : WORKFLOW_GIT_BLOB_SHA)) {
    throw new Error("ULC protected lifecycle workflow baseline drifted.");
  }
  for (const [path, expected] of V27_EXECUTOR_DEPENDENCIES) {
    if (gitBlobSha(await readFile(join(root,path),"utf8")) !== expected) {
      throw new Error("ULC V27 protected lifecycle dependency baseline drifted.");
    }
  }
  if (gitBlobSha(credentialAdapter) !== (version===28 ? V28_CREDENTIAL_ADAPTER_GIT_BLOB_SHA : CREDENTIAL_ADAPTER_GIT_BLOB_SHA)) {
    throw new Error("ULC protected lifecycle credential adapter baseline drifted.");
  }
  if (!REQUIRED_WORKFLOW_ANCHORS.every((anchor) => workflow.includes(anchor))) {
    throw new Error("ULC protected lifecycle workflow contract is incomplete.");
  }
  if (!REQUIRED_EXECUTOR_ANCHORS.every((anchor) => executor.includes(anchor))) {
    throw new Error("ULC protected lifecycle executor composition is incomplete.");
  }
  if (
    !REQUIRED_CREDENTIAL_ADAPTER_ANCHORS.every((anchor) =>
      credentialAdapter.includes(anchor),
    )
  ) {
    throw new Error(
      "ULC protected lifecycle credential adapter composition is incomplete.",
    );
  }
  if (FORBIDDEN_WORKFLOW_ANCHORS.some((anchor) => workflow.includes(anchor))) {
    throw new Error(
      "ULC protected lifecycle workflow exposes a forbidden deployment or credential surface.",
    );
  }
  if (
    publicEntrypoint.includes("protected-lifecycle-operations") ||
    publicEntrypoint.includes("protected-lifecycle-credential-operation") ||
    publicEntrypoint.includes("createUlcLinzProtectedLifecycleOperations") ||
    publicEntrypoint.includes(
      "runUlcLinzProtectedLifecycleWithAdministratorCredentials",
    )
  ) {
    throw new Error("ULC protected lifecycle executor leaked into the public app runtime.");
  }
  if (
    typeof fetchImpl !== "function" ||
    typeof now !== "function" ||
    typeof sleep !== "function"
  ) {
    throw new Error("ULC protected lifecycle live binding verifier is invalid.");
  }

  const currentTime = readCurrentTime(now);
  if (currentTime === null) {
    throw new Error("ULC protected lifecycle live binding clock is invalid.");
  }
  const currentMainHead = await fetchCurrentMainHeadSha(fetchImpl, sleep);
  if (currentMainHead === null) {
    throw new Error("ULC protected lifecycle current main head is unavailable.");
  }
  const trustedHeads = await trustedLifecycleHeadsForCurrentMain(
    currentMainHead,
    fetchImpl,
    sleep,
  );
  const payload = await fetchJsonWithRetry(
    fetchImpl,
    latestProtectedLifecycleRunsUrl(),
    sleep,
  );
  const run = latestRunFromPayload(payload, trustedHeads);
  const observedAt = verifiedRunObservedAt(run, currentTime, trustedHeads);
  if (observedAt === null) {
    throw new Error("ULC protected lifecycle live binding preflight is not verified.");
  }

  return Object.freeze({
    executionBoundary: "protected-operations",
    deletionExecutorBound: true,
    retentionExecutorBound: true,
    verifiedHeadSha: currentMainHead,
    verifiedAt: observedAt,
  });
}

async function fetchCurrentMainHeadSha(fetchImpl, sleep) {
  const payload = await fetchJsonWithRetry(
    fetchImpl,
    new URL(`${GITHUB_API_BASE_URL}/repos/${GITHUB_REPOSITORY}/commits/main`),
    sleep,
  );
  if (
    !isPlainObject(payload) ||
    typeof payload.sha !== "string" ||
    !SHA_PATTERN.test(payload.sha)
  ) {
    return null;
  }
  return payload.sha;
}

async function trustedLifecycleHeadsForCurrentMain(currentMainHead, fetchImpl, sleep) {
  const trustedHeads = [currentMainHead];
  let cursor = currentMainHead;

  for (let depth = 0; depth < MAX_SAFE_RESUME_DEPTH; depth += 1) {
    const payload = await fetchJsonWithRetry(
      fetchImpl,
      new URL(`${GITHUB_API_BASE_URL}/repos/${GITHUB_REPOSITORY}/commits/${cursor}`),
      sleep,
    );
    if (!isPlainObject(payload) || payload.sha !== cursor) break;
    if (!Array.isArray(payload.parents) || payload.parents.length !== 1) break;
    const parent = payload.parents[0];
    if (!isPlainObject(parent) || typeof parent.sha !== "string" || !SHA_PATTERN.test(parent.sha)) {
      break;
    }
    if (!Array.isArray(payload.files) || payload.files.length < 1) break;
    if (
      payload.files.length > SAFE_RESUME_FILES.length ||
      payload.files.some(
        (file) =>
          !isPlainObject(file) ||
          typeof file.filename !== "string" ||
          !SAFE_RESUME_FILES.includes(file.filename),
      )
    ) {
      break;
    }
    trustedHeads.push(parent.sha);
    cursor = parent.sha;
  }

  return Object.freeze(trustedHeads);
}

function latestProtectedLifecycleRunsUrl() {
  const url = new URL(
    `${GITHUB_API_BASE_URL}/repos/${GITHUB_REPOSITORY}/actions/workflows/${WORKFLOW_FILE_NAME}/runs`,
  );
  url.searchParams.set("branch", "main");
  url.searchParams.set("event", "workflow_dispatch");
  url.searchParams.set("per_page", "10");
  return url;
}

async function fetchJsonWithRetry(fetchImpl, url, sleep) {
  for (let attempt = 1; attempt <= GITHUB_EVIDENCE_ATTEMPTS; attempt += 1) {
    const payload = await fetchJson(fetchImpl, url);
    if (payload !== null) return payload;
    if (attempt < GITHUB_EVIDENCE_ATTEMPTS) {
      await sleep(GITHUB_EVIDENCE_RETRY_DELAY_MS * attempt);
    }
  }
  return null;
}

async function fetchJson(fetchImpl, url) {
  let response;
  const token =
    typeof process.env.GITHUB_TOKEN === "string"
      ? process.env.GITHUB_TOKEN.trim()
      : "";
  const headers = {
    accept: "application/vnd.github+json",
    "x-github-api-version": "2022-11-28",
    ...(token.length > 0 ? { authorization: `Bearer ${token}` } : {}),
  };
  try {
    response = await fetchImpl(url, {
      method: "GET",
      headers,
      redirect: "error",
      signal: AbortSignal.timeout(GITHUB_EVIDENCE_TIMEOUT_MS),
    });
  } catch {
    return null;
  }
  if (!response?.ok) return null;
  const contentType = response.headers?.get?.("content-type") ?? "";
  if (!contentType.toLowerCase().startsWith("application/json")) return null;
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function latestRunFromPayload(payload, trustedHeads) {
  if (!isPlainObject(payload)) return null;
  if (!Number.isSafeInteger(payload.total_count) || payload.total_count < 1) return null;
  if (!Array.isArray(payload.workflow_runs) || payload.workflow_runs.length < 1) return null;
  const trusted = new Set(trustedHeads);
  return (
    payload.workflow_runs.find(
      (run) =>
        isPlainObject(run) &&
        trusted.has(run.head_sha) &&
        run.name === WORKFLOW_NAME &&
        isAcceptedLifecycleRunTitle(run.display_title),
    ) ?? null
  );
}

function verifiedRunObservedAt(run, currentTime, trustedHeads) {
  const trusted = new Set(trustedHeads);
  if (
    !isPlainObject(run) ||
    !Number.isSafeInteger(run.id) ||
    run.id < 1 ||
    run.run_attempt !== 1 ||
    run.name !== WORKFLOW_NAME ||
    !isAcceptedLifecycleRunTitle(run.display_title) ||
    run.path !== WORKFLOW_PATH ||
    run.event !== "workflow_dispatch" ||
    run.head_branch !== "main" ||
    typeof run.head_sha !== "string" ||
    !trusted.has(run.head_sha) ||
    run.status !== "completed" ||
    run.conclusion !== "success" ||
    !isPlainObject(run.repository) ||
    run.repository.full_name !== GITHUB_REPOSITORY
  ) {
    return null;
  }
  const createdAt = parseTimestamp(run.created_at);
  const updatedAt = parseTimestamp(run.updated_at);
  if (createdAt === null || updatedAt === null || createdAt > updatedAt) return null;
  if (currentTime < updatedAt || currentTime - updatedAt >= MAX_PREFLIGHT_AGE_MS) return null;
  return new Date(updatedAt).toISOString();
}

function isAcceptedLifecycleRunTitle(value) {
  return value === MANUAL_PREFLIGHT_RUN_TITLE ||
    (typeof value === "string" && CHAIN_RUN_NAME_PATTERN.test(value));
}

function readCurrentTime(now) {
  try {
    const value = now();
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}

function parseTimestamp(value) {
  if (typeof value !== "string") return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function isPlainObject(value) {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Object.getPrototypeOf(value) === Object.prototype
  );
}

function gitBlobSha(content) {
  const bytes = Buffer.from(content, "utf8");
  return createHash("sha1")
    .update(`blob ${bytes.length}\0`, "utf8")
    .update(bytes)
    .digest("hex");
}

function defaultSleep(milliseconds) {
  return new Promise((resolvePromise) => setTimeout(resolvePromise, milliseconds));
}