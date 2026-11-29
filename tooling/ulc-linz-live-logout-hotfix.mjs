import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { requireCurrentUlcLinzCloudflareDeployment } from "./ulc-linz-cloudflare-current-deployment.mjs";

export const EXPECTED_PREVIOUS_SHA = "763f1f8e96a78e48f9d4e5a82280587e6f722d7a";
const WORKER_NAME = "appbasis-ulc-linz-production";
const WORKER_TAG = "ulc-linz-production-runtime-v1";
const VERSION_RE = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const SHA_RE = /^[a-f0-9]{40}$/;
const HMAC_RE = /^[a-f0-9]{64}$/;
const SUBDOMAIN_RE = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;
const MESSAGE_RE = /^AppBasis ulc-linz production runtime ([a-f0-9]{40}) auth-hmac:([a-f0-9]{64})(?: origin-hmac:([a-f0-9]{64}))?$/;

function requireCondition(condition, message) {
  if (!condition) throw new Error(message);
}

function versionsBySha(response, authHmac, originHmac, targetSha) {
  requireCondition(response?.success === true && Array.isArray(response.result), "Invalid Cloudflare version history.");
  const result = new Map();
  for (const version of response.result) {
    requireCondition(VERSION_RE.test(version?.id), "Invalid version ID.");
    const message = version?.annotations?.["workers/message"];
    const tag = version?.annotations?.["workers/tag"];
    const match = typeof message === "string" ? MESSAGE_RE.exec(message) : null;
    requireCondition(tag === WORKER_TAG && match !== null, "Unrecognized deployed Worker version.");
    if (match[1] !== EXPECTED_PREVIOUS_SHA && match[1] !== targetSha) continue;
    requireCondition(match[2] === authHmac && match[3] === originHmac, "Current Worker auth or origin fingerprint drift.");
    const current = result.get(match[1]) || [];
    current.push(version.id);
    result.set(match[1], current);
  }
  return result;
}

function singleVersion(versions, sha, required) {
  const matches = versions.get(sha) || [];
  // Distinguish duplicate versions from an absent required version. This
  // makes the live safety regression itself deterministic and auditable.
  requireCondition(matches.length <= 1, "Duplicate target Worker versions.");
  requireCondition(!required || matches.length === 1, "Exact target Worker version is not uniquely present.");
  return matches[0] || null;
}

export function verifyUlcLinzLiveHotfixState({
  workerResponse, scriptsResponse, versionsResponse, deploymentsResponse,
  authHmac, originHmac, targetSha, phase,
}) {
  requireCondition(SHA_RE.test(targetSha) && targetSha !== EXPECTED_PREVIOUS_SHA, "Unexpected hotfix SHA.");
  requireCondition(HMAC_RE.test(authHmac) && HMAC_RE.test(originHmac), "Invalid HMAC fingerprints.");
  requireCondition(["preflight", "uploaded", "deployed"].includes(phase), "Unknown hotfix phase.");

  const worker = workerResponse?.result;
  requireCondition(
    workerResponse?.success === true &&
    worker?.name === WORKER_NAME &&
    worker?.subdomain?.enabled === true &&
    worker?.subdomain?.previews_enabled === false &&
    Array.isArray(worker?.references?.domains) &&
    worker.references.domains.length === 0,
    "Production pilot ingress must be enabled, previews disabled, and custom domains absent.",
  );

  requireCondition(scriptsResponse?.success === true && Array.isArray(scriptsResponse.result),
    "Invalid Cloudflare route inventory.");
  const matches = scriptsResponse.result.filter((item) => item?.id === WORKER_NAME);
  requireCondition(matches.length === 1, "Production Worker is not unique in scripts.");
  const routes = matches[0].routes;
  requireCondition(routes === undefined || routes === null || (Array.isArray(routes) && routes.length === 0),
    "Public routes changed; refusing hotfix.");

  const deployment = requireCurrentUlcLinzCloudflareDeployment(
    deploymentsResponse?.result?.deployments, { label: "ULC live logout hotfix" },
  );
  requireCondition(deploymentsResponse?.success === true && VERSION_RE.test(deployment.version?.version_id),
    "Invalid 100-percent production deployment.");

  const bySha = versionsBySha(versionsResponse, authHmac, originHmac, targetSha);
  const previousVersion = singleVersion(bySha, EXPECTED_PREVIOUS_SHA, true);
  const targetVersion = singleVersion(bySha, targetSha, phase !== "preflight");

  if (phase === "preflight") {
    requireCondition(targetVersion === null, "Target Worker already uploaded; do not retry without inspecting state.");
  }

  const expectedActiveVersion = phase === "deployed" ? targetVersion : previousVersion;
  requireCondition(
    deployment.version.version_id === expectedActiveVersion,
    "Active Worker version changed or unexpected traffic split.",
  );
  return Object.freeze({previousVersion, targetVersion, phase});
}

export function derivePilotOrigin(subdomainResponse) {
  const subdomain = subdomainResponse?.result?.subdomain;
  requireCondition(subdomainResponse?.success === true && typeof subdomain === "string" &&
    SUBDOMAIN_RE.test(subdomain), "Invalid workers.dev account subdomain.");
  const baseURL = "https://" + WORKER_NAME + "." + subdomain + ".workers.dev";
  return Object.freeze({baseURL, originHmac: createHash("sha256").update(baseURL).digest("hex")});
}

async function runCli() {
  const [phase, workerPath, scriptsPath, versionsPath, deploymentsPath] = process.argv.slice(2);
  requireCondition([workerPath, scriptsPath, versionsPath, deploymentsPath].every((x) => typeof x === "string"),
    "Usage: hotfix <preflight|uploaded|deployed> worker.json scripts.json versions.json deployments.json");
  const data = await Promise.all([workerPath, scriptsPath, versionsPath, deploymentsPath].map(async (path) =>
    JSON.parse(await readFile(resolve(path), "utf8"))));
  const result = verifyUlcLinzLiveHotfixState({
    workerResponse: data[0], scriptsResponse: data[1],
    versionsResponse: data[2], deploymentsResponse: data[3],
    authHmac: process.env.AUTH_SECRET_FINGERPRINT,
    originHmac: process.env.PILOT_ORIGIN_FINGERPRINT,
    targetSha: process.env.GITHUB_SHA,
    phase,
  });
  process.stdout.write(JSON.stringify(result) + "\n");
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  runCli().catch((error) => {
    console.error(error instanceof Error ? error.message : "Invalid live logout hotfix state.");
    process.exitCode = 1;
  });
}
