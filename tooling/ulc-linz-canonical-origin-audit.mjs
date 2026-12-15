/**
 * ULC Linz: public-entrypoint reconciliation. This file is strictly READ ONLY.
 * It never requests passwords, sessions, databases, secrets, or Worker writes.
 * The K04 Stage Worker is intentionally public on a DISTINCT hostname.
 * Public Stage is safe for the origin audit only with independent read-only
 * provider evidence of separated application DB, Stage guards and log binding.
 */
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

export const CANONICAL_WORKER = "appbasis-ulc-linz-production";
export const LEGACY_WORKER = "appbasis-ulc-linz";
export const STAGE_WORKER = LEGACY_WORKER; // K04 Stage, historical alias retained
export const EXPECTED_ACCOUNT_SUBDOMAIN = "martin-irrgeher";
export const CANONICAL_ORIGIN =
  "https://" + CANONICAL_WORKER + "." + EXPECTED_ACCOUNT_SUBDOMAIN + ".workers.dev";
export const LEGACY_ORIGIN =
  "https://" + LEGACY_WORKER + "." + EXPECTED_ACCOUNT_SUBDOMAIN + ".workers.dev";
export const STAGE_ORIGIN = LEGACY_ORIGIN;
const ID = /^[a-f0-9]{32}$/i;
const API_BASE = "https://api.cloudflare.com/client/v4";

function ensure(value, message) {
  if (!value) throw new Error("ULC canonical origin audit: " + message);
}

export function inspectCanonicalOrigin({ account, canonical, legacy, canonicalPage, canonicalHealth,
  legacyPage, legacyHealth, bindingEvidence = null }) {
  ensure(account?.success === true &&
    account.result?.subdomain === EXPECTED_ACCOUNT_SUBDOMAIN,
    "Cloudflare account subdomain mismatch");
  ensure(canonical?.success === true &&
    canonical.result?.name === CANONICAL_WORKER &&
    canonical.result?.subdomain?.enabled === true &&
    canonical.result.subdomain.previews_enabled === false &&
    Array.isArray(canonical.result.references?.domains) &&
    canonical.result.references.domains.length === 0,
    "canonical production Worker must be enabled without previews or alternate domains");
  ensure(canonicalPage?.status === 200 &&
    typeof canonicalPage?.body === "string" &&
    canonicalPage.body.includes('id="login-form"') &&
    canonicalPage.body.includes('href="/datenschutz"'),
    "canonical login page not available");
  ensure(canonicalHealth?.status === 200 &&
    canonicalHealth?.body?.status === "ok" &&
    canonicalHealth.body?.appId === "ulc-linz",
    "canonical health response failed");

  let legacyStatus;
  let stageIsolationVerified = false;
  if (legacy === null) {
    // Verified Cloudflare 404 only: an absent Stage cannot be a second
    // production origin. This says nothing about Stage availability.
    legacyStatus = "ABSENT";
  } else {
    ensure(legacy.success === true && legacy.result?.name === STAGE_WORKER,
      "K04 Stage Worker identity invalid");
    if (legacy.result.subdomain?.enabled !== true) {
      legacyStatus = "DISABLED";
    } else if ([301, 302, 307, 308].includes(legacyPage?.status) &&
      (legacyPage.location === CANONICAL_ORIGIN + "/" ||
       legacyPage.location === CANONICAL_ORIGIN)) {
      legacyStatus = "REDIRECT_TO_CANONICAL";
    } else if (legacyPage?.status === 200) {
      // The Stage URL is expected to serve a login page. Its public reachability
      // is NOT sufficient to label it a second production deployment. Require
      // independently read-back current version + physical Neon origin proof.
      const stageHttpHealthy =
        typeof legacyPage.body === "string" &&
        legacyPage.body.includes('id="login-form"') &&
        legacyHealth?.status === 200 &&
        legacyHealth?.body?.status === "ok" &&
        legacyHealth.body.appId === "ulc-linz";
      const metadataIsolated =
        legacy.result.subdomain?.previews_enabled === false &&
        Array.isArray(legacy.result.references?.domains) &&
        legacy.result.references.domains.length === 0;
      const stageBindingsIsolated =
        bindingEvidence?.applicationDatabaseBinding === "DIFFERENT" &&
        bindingEvidence.physicalApplicationOrigin === "DIFFERENT_ENDPOINT_OR_DATABASE" &&
        bindingEvidence.securityLogDatabaseBinding === "DIFFERENT" &&
        bindingEvidence.legacyConfiguredBaseUrl === "LEGACY" &&
        bindingEvidence.stageRuntimeContract === true &&
        bindingEvidence.authenticationSecretBinding === "PRESENT_VALUE_NOT_READABLE" &&
        bindingEvidence.authenticationSecretsEqual === "UNVERIFIABLE" &&
        bindingEvidence.legacyProductionTagged === false &&
        ["MATCHES_PREVIEW_MAIN", "HOST_MATCH_DATABASE_DIFFERENT"].includes(
          bindingEvidence.knownPreviewTarget);
      stageIsolationVerified = stageHttpHealthy && metadataIsolated && stageBindingsIsolated;
      legacyStatus = stageIsolationVerified ? "ISOLATED_STAGE" :
        "STAGE_ISOLATION_UNVERIFIED";
    } else {
      legacyStatus = "UNVERIFIED";
    }
  }
  return Object.freeze({
    canonicalWorker: CANONICAL_WORKER,
    canonicalOrigin: CANONICAL_ORIGIN,
    stageWorker: STAGE_WORKER,
    stageOrigin: STAGE_ORIGIN,
    legacyWorker: LEGACY_WORKER,  // backward-compatible report field
    legacyOrigin: LEGACY_ORIGIN,
    canonicalHealthy: true,
    legacyStatus,
    stageIsolationVerified,
    // Stage auth-secret equality cannot be read from Cloudflare metadata.
    stageAuthSecretEquality: "UNVERIFIABLE",
    stageSchemaReadiness: "NOT_PROVEN_BY_ORIGIN_AUDIT",
    knownStagePreviewTarget: bindingEvidence?.knownPreviewTarget ?? "UNKNOWN",
    needsLegacyRemediation: ![
      "ABSENT","DISABLED","REDIRECT_TO_CANONICAL","ISOLATED_STAGE"
    ].includes(legacyStatus),
    // Only statuses and fixed public origins may be emitted in Actions logs.
    legacyHttpStatus: legacyPage?.status ?? null,
    legacyHealthHttpStatus: legacyHealth?.status ?? null,
  });
}

async function requireResponse(response, label, allow404 = false) {
  ensure(response && (response.status === 200 || (allow404 && response.status === 404)),
    label + " provider HTTP read failed");
  if (response.status === 404) return null;
  let json;
  try { json = await response.json(); } catch { throw new Error("Invalid " + label + " JSON"); }
  ensure(json?.success === true, label + " provider response invalid");
  return json;
}

export async function inspectCloudflareOrigins({
  fetchImpl = fetch, accountId, apiToken, output = process.stdout,
}) {
  ensure(ID.test(accountId || ""), "Cloudflare account ID invalid");
  ensure(typeof apiToken === "string" && apiToken.length >= 16,
    "read credential missing");
  const headers = { Authorization: "Bearer " + apiToken };
  async function provider(path, allow404 = false) {
    const url = API_BASE + "/accounts/" + accountId + path;
    // Do not change method, pass arbitrary paths, log the provider payload,
    // or forward protected authentication headers to either public origin.
    const response = await fetchImpl(url, { method: "GET", headers, redirect: "manual" });
    return requireResponse(response, path, allow404);
  }
  const [account,canonical,legacy] = await Promise.all([
    provider("/workers/subdomain"),
    provider("/workers/workers/" + CANONICAL_WORKER),
    provider("/workers/workers/" + LEGACY_WORKER, true),
  ]);
  async function publicRead(url, expectJson = false) {
    const response = await fetchImpl(url, {
      method: "GET", redirect: "manual",
      headers: { Accept: expectJson ? "application/json" : "text/html" },
    });
    let body;
    try {
      body = expectJson ? await response.json() : await response.text();
    } catch { body = expectJson ? null : ""; }
    return {
      status: response.status,
      location: response.headers?.get?.("location") ?? null,
      body,
    };
  }
  const [canonicalPage, canonicalHealth, legacyPage, legacyHealth] = await Promise.all([
    publicRead(CANONICAL_ORIGIN + "/"),
    publicRead(CANONICAL_ORIGIN + "/api/health", true),
    publicRead(LEGACY_ORIGIN + "/"),
    publicRead(LEGACY_ORIGIN + "/api/health", true),
  ]);
  // Do not classify a live public Stage on source naming or HTTP 200 alone.
  // Import lazily to retain provider-free pure tests and avoid circular
  // initialization (binding inspector imports the canonical constants).
  const bindingEvidence = legacy !== null &&
    legacy?.result?.subdomain?.enabled === true &&
    legacyPage.status === 200
      ? await (await import("./ulc-linz-legacy-bindings-audit.mjs"))
        .inspectLegacyBindings({fetchImpl, accountId, apiToken, output})
      : null;
  const result = inspectCanonicalOrigin({
    account, canonical, legacy, canonicalPage, canonicalHealth,
    legacyPage, legacyHealth, bindingEvidence,
  });
  const lines = [
    "### ULC Linz canonical-origin audit (read only)",
    "- Canonical production entry: " + result.canonicalOrigin,
    "- Canonical health/login: PASS",
    "- K04 Stage/Test entry (not an alternate Production URL): " + result.stageOrigin,
    "- Stage identity/isolation result: **" + result.legacyStatus + "**",
    "- Stage application database separated: " + (result.stageIsolationVerified ? "YES (metadata/Neon origin)" : "NOT VERIFIED"),
    "- Stage preview target fingerprint: " + result.knownStagePreviewTarget,
    "- Stage schema readiness: " + result.stageSchemaReadiness,
    "- Auth secret equality across hosts: " + result.stageAuthSecretEquality,
    "- Stage HTTP status: " + (result.legacyHttpStatus ?? "unknown"),
    "- Stage health HTTP status: " + (result.legacyHealthHttpStatus ?? "unknown"),
    "- No sessions, passwords, secrets, database rows, or Worker settings changed.",
  ];
  output.write(lines.join("\n") + "\n");
  if (result.needsLegacyRemediation) {
    // Fail closed only on unverified Stage isolation or unexpected ingress.
    // Never demand blind shutdown of the deliberately available K04 Stage.
    throw new Error("ULC Stage/Production origin separation unverified; provider inspection required");
  }
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  inspectCloudflareOrigins({
    accountId: process.env.CLOUDFLARE_ACCOUNT_ID,
    apiToken: process.env.CLOUDFLARE_API_TOKEN,
  }).catch((error) => {
    // Do not log request errors or API responses which could contain tokens.
    console.error(error instanceof Error ? error.message : "ULC origin audit failed");
    process.exitCode = 1;
  });
}
