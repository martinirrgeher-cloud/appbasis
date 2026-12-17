/**
 * ULC Linz: public-entrypoint reconciliation. This file is strictly READ ONLY.
 * It never requests passwords, sessions, databases, secrets, or Worker writes.
 * A second, independently accessible Worker is NOT a second production URL.
 */
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

export const CANONICAL_WORKER = "appbasis-ulc-linz-production";
export const LEGACY_WORKER = "appbasis-ulc-linz";
export const EXPECTED_ACCOUNT_SUBDOMAIN = "martin-irrgeher";
export const CANONICAL_ORIGIN =
  "https://" + CANONICAL_WORKER + "." + EXPECTED_ACCOUNT_SUBDOMAIN + ".workers.dev";
export const LEGACY_ORIGIN =
  "https://" + LEGACY_WORKER + "." + EXPECTED_ACCOUNT_SUBDOMAIN + ".workers.dev";
const ID = /^[a-f0-9]{32}$/i;
const API_BASE = "https://api.cloudflare.com/client/v4";

function ensure(value, message) {
  if (!value) throw new Error("ULC canonical origin audit: " + message);
}

export function inspectCanonicalOrigin({ account, canonical, legacy, canonicalPage, canonicalHealth,
  legacyPage, legacyHealth }) {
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
  if (legacy === null) {
    // A verified 404 from Cloudflare only; other errors throw in fetch routine.
    legacyStatus = "ABSENT";
  } else {
    ensure(legacy.success === true && legacy.result?.name === LEGACY_WORKER,
      "legacy Worker inventory invalid");
    if (legacy.result.subdomain?.enabled !== true) {
      legacyStatus = "DISABLED";
    } else if ([301, 302, 307, 308].includes(legacyPage?.status) &&
      (legacyPage.location === CANONICAL_ORIGIN + "/" ||
       legacyPage.location === CANONICAL_ORIGIN)) {
      legacyStatus = "REDIRECT_TO_CANONICAL";
    } else if (legacyPage?.status === 200) {
      // A second public login page is an ambiguous entrypoint even if it
      // happens to display exactly the same HTML as production.
      legacyStatus = "SECOND_PUBLIC_ENTRY";
    } else {
      legacyStatus = "UNVERIFIED";
    }
  }
  return Object.freeze({
    canonicalWorker: CANONICAL_WORKER,
    canonicalOrigin: CANONICAL_ORIGIN,
    legacyWorker: LEGACY_WORKER,
    legacyOrigin: LEGACY_ORIGIN,
    canonicalHealthy: true,
    legacyStatus,
    needsLegacyRemediation: !["ABSENT","DISABLED","REDIRECT_TO_CANONICAL"].includes(legacyStatus),
    // Only statuses and fixed public origins may be emitted in public Actions logs.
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
  fetchImpl = fetch, accountId, apiToken, output = process.stdout, verifyStageIsolation,
}) {
  ensure(ID.test(accountId || ""), "Cloudflare account ID invalid");
  ensure(typeof apiToken === "string" && apiToken.length >= 16,
    "read credential missing");
  const headers = { Authorization: "Bearer " + apiToken };
  async function provider(path, allow404 = false) {
    const url = API_BASE + "/accounts/" + accountId + path;
    // Do not change method, pass arbitrary paths, log the provider payload,
    // or forward protected authentication headers to either public origin.
    const response = await fetchImpl(url, { method: "GET", headers, redirect: "manual", signal: AbortSignal.timeout(30000) });
    return requireResponse(response, path, allow404);
  }
  const [account,canonical,legacy] = await Promise.all([
    provider("/workers/subdomain"),
    provider("/workers/workers/" + CANONICAL_WORKER),
    provider("/workers/workers/" + LEGACY_WORKER, true),
  ]);
  async function publicRead(url, expectJson = false) {
    const response = await fetchImpl(url, {
      method: "GET", redirect: "manual", signal: AbortSignal.timeout(30000),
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
  let result = inspectCanonicalOrigin({
    account, canonical, legacy, canonicalPage, canonicalHealth,
    legacyPage, legacyHealth,
  });
  // A second public login is acceptable ONLY as the explicitly verified Stage.
  // Never infer isolation from HTML, a different Hyperdrive ID or a tag alone.
  if (verifyStageIsolation !== undefined) {
    ensure(typeof verifyStageIsolation === "function", "invalid Stage verifier");
    ensure(result.legacyStatus === "SECOND_PUBLIC_ENTRY" &&
      legacy?.result?.subdomain?.previews_enabled === false &&
      Array.isArray(legacy.result.references?.domains) &&
      legacy.result.references.domains.length === 0 &&
      typeof legacyPage.body === "string" && legacyPage.body.includes('id="login-form"') &&
      legacyHealth.status === 200 && legacyHealth.body?.status === "ok" &&
      legacyHealth.body?.appId === "ulc-linz", "expected Stage entry not healthy or routing drift");
    ensure(await verifyStageIsolation() === true, "Stage isolation not proven");
    result = Object.freeze({...result, legacyStatus:"VERIFIED_STAGE_ENTRY", needsLegacyRemediation:false});
  }
  const lines = [
    "### ULC Linz canonical-origin audit (read only)",
    "- Canonical production entry: " + result.canonicalOrigin,
    "- Canonical health/login: PASS",
    "- Historical entry: " + result.legacyOrigin,
    "- Historical origin status: **" + result.legacyStatus + "**",
    "- Historical HTTP status: " + (result.legacyHttpStatus ?? "unknown"),
    "- Historical health HTTP status: " + (result.legacyHealthHttpStatus ?? "unknown"),
    "- No sessions, passwords, secrets, database rows, or Worker settings changed.",
  ];
  output.write(lines.join("\n") + "\n");
  if (result.needsLegacyRemediation) {
    // Fail-closed: a CI warning is necessary until legacy public entry is
    // safely redirected or deactivated after independent provider review.
    throw new Error("ULC legacy public entrypoint remains active or unverified; remediation required");
  }
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  inspectCloudflareOrigins({
    accountId: process.env.CLOUDFLARE_ACCOUNT_ID,
    apiToken: process.env.CLOUDFLARE_API_TOKEN,
    verifyStageIsolation: async () => {
      const {inspectLegacyBindings} = await import("./ulc-linz-legacy-bindings-audit.mjs");
      const proof = await inspectLegacyBindings({
        accountId:process.env.CLOUDFLARE_ACCOUNT_ID,
        apiToken:process.env.CLOUDFLARE_API_TOKEN,
        requireStageIsolation:true,
      });
      return proof.stageIsolationVerified === true;
    },
  }).catch((error) => {
    // Do not log request errors or API responses which could contain tokens.
    console.error(error instanceof Error ? error.message : "ULC origin audit failed");
    process.exitCode = 1;
  });
}
