/**
 * T27: fail-closed provider identity and traffic contract for the FIRST
 * subsequent ULC production release, with signed live T23 as predecessor.
 *
 * Pure offline verifier. NEVER calls the provider or mutates a worker/database.
 * Caller must separately check the new source candidate, stage acceptance,
 * actual Hyperdrive binding IDs, and operator-specific deployment approval.
 */
import {
  TARGET_WORKER,
  verifyUlcT23ProviderState,
} from "./ulc-linz-t23-production-release.mjs";
import { validateT11LivePlan } from "./ulc-linz-t11-live-release.mjs";
import { requireCurrentUlcLinzCloudflareDeployment } from "./ulc-linz-cloudflare-current-deployment.mjs";

export const T23_LIVE_RELEASE_SHA = "0c2325b534c5ebbd5e7581c6bb027baa1c73819d";
export const T27_RELEASE_TAG = "ulc-linz-production-runtime-v1";

const SHA40 = /^[a-f0-9]{40}$/;
const HEX64 = /^[a-f0-9]{64}$/;
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const PHASES = new Set(["preflight", "uploaded", "deployed", "rollback-ready", "rolled-back"]);

function requireState(ok, message) {
  if (!ok) throw new Error("ULC T27 next-production-release STOP: " + message);
}

function requireSignedVersion(versions, sha, authHmac, originHmac) {
  const message = "AppBasis ulc-linz production runtime " + sha +
    " auth-hmac:" + authHmac + " origin-hmac:" + originHmac;
  const tagged = versions.filter(x =>
    x?.annotations?.["workers/tag"] === T27_RELEASE_TAG &&
    typeof x.annotations["workers/message"] === "string" &&
    x.annotations["workers/message"].startsWith(
      "AppBasis ulc-linz production runtime " + sha + " ")
  );
  const matches = tagged.filter(x => x.annotations["workers/message"] === message);
  requireState(tagged.length === matches.length,
    "signed version with stale auth/origin HMAC or ambiguous release " + sha);
  requireState(matches.length <= 1, "duplicate signed version for release " + sha);
  if (matches.length === 1) {
    requireState(UUID.test(matches[0].id), "invalid provider version ID");
  }
  return matches[0] ?? null;
}

function verifyProductionIngress({ workerResponse, scriptsResponse }) {
  const w = workerResponse?.result;
  requireState(
    workerResponse?.success === true &&
    w?.name === TARGET_WORKER &&
    w.subdomain?.enabled === true &&
    w.subdomain?.previews_enabled === false &&
    Array.isArray(w.references?.domains) &&
    w.references.domains.length === 0,
    "production worker identity, subdomain or domains changed"
  );
  requireState(
    scriptsResponse?.success === true &&
    Array.isArray(scriptsResponse.result) &&
    scriptsResponse.result.filter(x => x?.id === TARGET_WORKER).length === 1,
    "production worker inventory invalid"
  );
  const script = scriptsResponse.result.find(x => x.id === TARGET_WORKER);
  requireState(script.routes == null ||
    (Array.isArray(script.routes) && script.routes.length === 0),
    "unexpected production routes");
}

/**
 * The provider's single active deployment version is checked for *every*
 * phase. A post-upload candidate never counts as live before deployment.
 *
 * No phase implies approval. A new T27 deploy workflow MUST prove separately:
 * exact signed source overlay, Stage PASS, unchanged two Hyperdrive bindings,
 * current SHA, upload/traffic gate and an explicit production operator GO.
 */
export function verifyUlcT27NextProductionState({
  workerResponse, scriptsResponse, versionsResponse, deploymentsResponse,
  authHmac, originHmac, nextReleaseSha, phase,
  expectedBaseVersion, expectedNewVersion = null, plan, live,
}) {
  requireState(PHASES.has(phase), "unapproved release phase");
  requireState(
    HEX64.test(authHmac ?? "") && HEX64.test(originHmac ?? ""),
    "auth/origin provenance fingerprints missing"
  );
  requireState(
    SHA40.test(nextReleaseSha ?? "") &&
    nextReleaseSha !== T23_LIVE_RELEASE_SHA &&
    nextReleaseSha !== "95c2d9bfdba0ef79683f084acd30498e62cf2211",
    "invalid next release SHA or stale T19/T23 source identity"
  );
  requireState(UUID.test(expectedBaseVersion ?? ""), "exact prior T23 version ID is mandatory");
  if (phase === "preflight") {
    requireState(expectedNewVersion === null, "preflight must not trust an uploaded next version");
  } else {
    requireState(UUID.test(expectedNewVersion ?? "") &&
      expectedNewVersion !== expectedBaseVersion,
      "exact reviewed uploaded candidate version is mandatory");
  }
  validateT11LivePlan(plan, live);
  verifyProductionIngress({workerResponse, scriptsResponse});
  requireState(
    versionsResponse?.success === true && Array.isArray(versionsResponse.result) &&
    deploymentsResponse?.success === true,
    "production versions/deployments inventory invalid"
  );
  const versions = versionsResponse.result;
  const prev = requireSignedVersion(versions, T23_LIVE_RELEASE_SHA, authHmac, originHmac);
  requireState(prev !== null && prev.id === expectedBaseVersion,
    "current signed T23 baseline version changed or unavailable");
  const next = requireSignedVersion(versions, nextReleaseSha, authHmac, originHmac);
  const deployed = requireCurrentUlcLinzCloudflareDeployment(
    deploymentsResponse.result?.deployments,
    { label: "ULC T27 next-production release baseline" }
  );
  const active = deployed.version.version_id;
  requireState(UUID.test(active), "active Cloudflare version ID malformed");

  if (phase === "preflight") {
    // Reuse the originally executed and reviewed protected T23 live contract;
    // it checks the T19/T18 ancestry as well as a single active signed T23.
    const baseline = verifyUlcT23ProviderState({
      workerResponse, scriptsResponse, versionsResponse, deploymentsResponse,
      authHmac, originHmac, releaseSha: T23_LIVE_RELEASE_SHA,
      phase: "deployed", expectedNewVersion: expectedBaseVersion,
      plan, live,
    });
    requireState(baseline.targetVersion === prev.id,
      "T23 live-provider provenance cannot be confirmed");
    requireState(next === null && active === prev.id,
      "preflight would overwrite an existing next version or non-T23 live worker");
  } else {
    requireState(next !== null && next.id === expectedNewVersion,
      "uploaded candidate absent, duplicated or different from approved ID");
    if (phase === "uploaded" || phase === "rolled-back") {
      requireState(active === prev.id,
        "upload/rollback must keep exact T23 version active at 100%");
    } else {
      requireState(active === next.id,
        "new release/rollback-ready must have exact candidate at 100%");
    }
  }

  return Object.freeze({
    phase, previousVersion: prev.id,
    targetVersion: next?.id ?? null,
    targetWorker: TARGET_WORKER,
    sourceBase: T23_LIVE_RELEASE_SHA,
    nextReleaseSha,
    providerTrafficVerified: true,
    bindingsRequireSeparateLiveReadback: true,
    databaseMigrationsAllowed: false,
    deploymentApproved: false,
  });
}
