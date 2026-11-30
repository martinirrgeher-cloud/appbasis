import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { requireCurrentUlcLinzCloudflareDeployment } from "./ulc-linz-cloudflare-current-deployment.mjs";

const WORKER = "appbasis-ulc-linz-production";
const TAG = "ulc-linz-production-runtime-v1";
const UI_PATH = "apps/ulc-linz/worker/ui.ts";
const LIVE_PATH = "releases/ulc-linz/current-live.json";
const PLAN_DIR = "releases/ulc-linz/plans/";
const SHA = /^[a-f0-9]{40}$/;
const VERSION = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const HMAC = /^[a-f0-9]{64}$/;
const PLAN_ID = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;
const TEST_FILE = /^apps\/ulc-linz\/test\/[a-z0-9][a-z0-9.-]*\.test\.ts$/;
const MESSAGE = /^AppBasis ulc-linz production runtime ([a-f0-9]{40}) auth-hmac:([a-f0-9]{64}) origin-hmac:([a-f0-9]{64})$/;

function requireValue(ok, message) {
  if (!ok) throw new Error(message);
}

function exactKeys(value, keys, label) {
  requireValue(value !== null && typeof value === "object" && !Array.isArray(value), label + " must be an object.");
  const found = Object.keys(value).sort().join(",");
  requireValue(found === [...keys].sort().join(","), label + " contains missing or unexpected fields.");
}

export function validateLiveRecord(value) {
  exactKeys(value, ["schemaVersion", "worker", "versionId", "annotationSha", "sourceBaseSha", "uiCommitSha", "proof"], "Live record");
  requireValue(value.schemaVersion === 1 && value.worker === WORKER, "Unexpected live schema or Worker.");
  requireValue(VERSION.test(value.versionId), "Invalid live Worker version ID.");
  requireValue([value.annotationSha, value.sourceBaseSha, value.uiCommitSha].every(v => SHA.test(v)), "Invalid live source lineage.");
  requireValue(value.sourceBaseSha === "763f1f8e96a78e48f9d4e5a82280587e6f722d7a", "Class-A live source base is not the verified production ancestor.");
  if (value.versionId === "61d53066-3e94-476c-82c5-486165e8a4b8") {
    requireValue(value.annotationSha === "0b6178ab093a749de863e874d01745656fec7bc5" &&
      value.uiCommitSha === "5d219117dc20b8f2f3f90e771db4fdf41ba58ec1",
      "Initial live UI provenance does not match the approved November release.");
  }
  requireValue(typeof value.proof === "string" && /^https:\/\/github\.com\/martinirrgeher-cloud\/appbasis\/actions\/runs\/[0-9]+$/.test(value.proof), "Live proof must link to the verified GitHub deployment.");
  return Object.freeze({ ...value });
}

export function validateReleasePlan(value, live, { requireLiveMatch = true } = {}) {
  const trusted = validateLiveRecord(live);
  exactKeys(value, ["schemaVersion", "id", "category", "expectedLiveVersionId", "targetUiBlobSha", "testPath", "testBlobSha", "purpose"], "Release plan");
  requireValue(value.schemaVersion === 1 && value.category === "A", "Only class-A UI updates are supported; API, auth and database releases require separate approval.");
  requireValue(typeof value.id === "string" && PLAN_ID.test(value.id) && value.id.length <= 64, "Invalid release plan ID.");
  requireValue(VERSION.test(value.expectedLiveVersionId), "Invalid expected live Worker version in release plan.");
  if (requireLiveMatch) {
    requireValue(value.expectedLiveVersionId === trusted.versionId, "Release plan does not match the recorded live Worker version.");
  }
  requireValue(SHA.test(value.targetUiBlobSha) && SHA.test(value.testBlobSha), "Target UI or test Git blob hash is invalid.");
  requireValue(typeof value.testPath === "string" && TEST_FILE.test(value.testPath), "A class-A release must have a scoped ULC UI regression test.");
  requireValue(typeof value.purpose === "string" && value.purpose.length >= 8 && value.purpose.length <= 160 && value.purpose.trim() === value.purpose && !/[\r\n]/.test(value.purpose), "Release purpose is invalid.");
  return Object.freeze({ ...value });
}

export function planPathForId(id) {
  requireValue(typeof id === "string" && PLAN_ID.test(id) && id.length <= 64, "Invalid release ID.");
  return PLAN_DIR + id + ".json";
}

function runGit(args, { cwd } = {}) {
  const p = spawnSync("git", args, { cwd, encoding: "utf8", maxBuffer: 8 * 1024 * 1024 });
  requireValue(p.status === 0, "Git source verification failed: " + args[0] + " (no deployment).");
  return p.stdout.trimEnd();
}

function readGitBlob(sha, path) {
  const result = spawnSync("git", ["show", sha + ":" + path], { maxBuffer: 8 * 1024 * 1024 });
  requireValue(result.status === 0, "Pinned source blob is absent: " + path + ".");
  return result.stdout;
}

export function verifyReleaseSourceRefs(plan, live, commitSha) {
  validateReleasePlan(plan, live);
  requireValue(SHA.test(commitSha), "Invalid runner Git SHA.");
  for (const sha of [live.sourceBaseSha, live.uiCommitSha]) {
    runGit(["cat-file", "-e", sha + "^{commit}"]);
    runGit(["merge-base", "--is-ancestor", sha, commitSha]);
  }
  const oldBlob = runGit(["rev-parse", live.uiCommitSha + ":" + UI_PATH]);
  const newBlob = runGit(["rev-parse", commitSha + ":" + UI_PATH]);
  requireValue(newBlob === plan.targetUiBlobSha, "UI blob differs from reviewed release plan.");
  requireValue(oldBlob !== newBlob, "Target UI content is identical to currently deployed UI.");
  const testBlob = runGit(["rev-parse", commitSha + ":" + plan.testPath]);
  requireValue(testBlob === plan.testBlobSha, "Regression-test blob differs from reviewed release plan.");
  return Object.freeze({ oldBlob, newBlob, testBlob });
}

export async function assembleReleaseSource(plan, live, root, commitSha) {
  const blobs = verifyReleaseSourceRefs(plan, live, commitSha);
  requireValue(typeof root === "string" && root.startsWith("/") && root.length >= 20, "Build root must be a dedicated absolute path.");
  runGit(["worktree", "add", "--detach", root, live.sourceBaseSha]);
  const copies = [UI_PATH, plan.testPath];
  for (const path of copies) {
    const source = readGitBlob(commitSha, path);
    const destination = resolve(root, path);
    requireValue(destination.startsWith(resolve(root) + "/"), "Unsafe release path.");
    await mkdir(dirname(destination), { recursive: true });
    await writeFile(destination, source, { mode: 0o644 });
    requireValue(runGit(["-C", root, "hash-object", path]) === runGit(["rev-parse", commitSha + ":" + path]), "Copied source does not match immutable Git blob.");
  }
  const changed = runGit(["-C", root, "diff", "--name-only"]).split("\n").filter(Boolean);
  const added = runGit(["-C", root, "ls-files", "--others", "--exclude-standard"]).split("\n").filter(Boolean);
  const allow = new Set(copies);
  requireValue(changed.includes(UI_PATH) && changed.every(x => allow.has(x)) && added.every(x => allow.has(x)), "Unapproved or missing changes in isolated production source.");
  return Object.freeze({ buildRoot: root, testPath: plan.testPath, oldUiBlob: blobs.oldBlob, newUiBlob: blobs.newBlob });
}

export function verifyUlcStandardReleaseState({
  live, plan, workerResponse, scriptsResponse, versionsResponse, deploymentsResponse,
  authHmac, originHmac, releaseSha, phase,
}) {
  validateReleasePlan(plan, live);
  requireValue(HMAC.test(authHmac) && HMAC.test(originHmac) && SHA.test(releaseSha), "Invalid release fingerprints or SHA.");
  requireValue(["preflight", "uploaded", "deployed"].includes(phase), "Unknown release phase.");
  const worker = workerResponse?.result;
  requireValue(
    workerResponse?.success === true && worker?.name === WORKER &&
    worker?.subdomain?.enabled === true && worker?.subdomain?.previews_enabled === false &&
    Array.isArray(worker?.references?.domains) && worker.references.domains.length === 0,
    "Live Worker ingress is changed: worker URL, preview, or domains.",
  );
  requireValue(scriptsResponse?.success === true && Array.isArray(scriptsResponse.result), "Invalid scripts inventory.");
  const workers = scriptsResponse.result.filter(v => v?.id === WORKER);
  requireValue(workers.length === 1, "Target Worker is not unique.");
  requireValue(workers[0].routes == null || (Array.isArray(workers[0].routes) && workers[0].routes.length === 0), "Live Worker routes changed.");
  requireValue(versionsResponse?.success === true && Array.isArray(versionsResponse.result), "Invalid Worker versions inventory.");
  requireValue(deploymentsResponse?.success === true, "Invalid Worker deployment response.");
  const current = requireCurrentUlcLinzCloudflareDeployment(deploymentsResponse.result?.deployments, { label: "ULC standard release" });
  const activeVersion = current.version.version_id;
  const oldVersions = versionsResponse.result.filter(v => v?.id === live.versionId);
  requireValue(oldVersions.length === 1, "Exact previously deployed Worker version not found in inventory.");
  const old = oldVersions[0];
  const oldMessage = MESSAGE.exec(old.annotations?.["workers/message"] ?? "");
  requireValue(
    old.annotations?.["workers/tag"] === TAG &&
    oldMessage?.[1] === live.annotationSha &&
    oldMessage?.[2] === authHmac && oldMessage?.[3] === originHmac,
    "Previous live version annotation or security fingerprints changed.",
  );
  const targetVersions = versionsResponse.result.filter(v => v?.annotations?.["workers/message"]?.startsWith("AppBasis ulc-linz production runtime " + releaseSha + " "));
  requireValue(targetVersions.length <= 1, "Duplicate target Worker versions. Stop without uploading.");
  const targetVersion = targetVersions[0] ?? null;
  if (phase === "preflight") requireValue(targetVersion === null, "Target Worker version already uploaded; investigate before retrying.");
  else {
    requireValue(targetVersion !== null, "Uploaded Worker version missing.");
    const expectedMessage = "AppBasis ulc-linz production runtime " + releaseSha + " auth-hmac:" + authHmac + " origin-hmac:" + originHmac;
    requireValue(targetVersion.annotations?.["workers/tag"] === TAG && targetVersion.annotations?.["workers/message"] === expectedMessage && VERSION.test(targetVersion.id), "Uploaded version provenance or fingerprint drift.");
  }
  const requiredVersion = phase === "deployed" ? targetVersion.id : live.versionId;
  requireValue(activeVersion === requiredVersion, "Live Worker version or traffic changed.");
  return Object.freeze({ previousVersion: live.versionId, targetVersion: targetVersion?.id ?? null, activeVersion, phase });
}

export async function loadReleasePlan(id, { allowHistorical = false } = {}) {
  const [live, plan] = await Promise.all([
    readFile(resolve(LIVE_PATH), "utf8").then(JSON.parse),
    readFile(resolve(planPathForId(id)), "utf8").then(JSON.parse),
  ]);
  validateReleasePlan(plan, live, { requireLiveMatch: !allowHistorical });
  requireValue(plan.id === id, "Release ID does not match manifest filename.");
  return { live, plan };
}

async function cli() {
  const [command, releaseId, ...args] = process.argv.slice(2);
  const { live, plan } = await loadReleasePlan(releaseId, { allowHistorical: command === "lint" });
  if (command === "lint") {
    const pending = plan.expectedLiveVersionId === live.versionId;
    if (pending) verifyReleaseSourceRefs(plan, live, runGit(["rev-parse", "HEAD"]));
    process.stdout.write(JSON.stringify({ planId: plan.id, pending, state: pending ? "current-reviewed" : "historical-ineligible" }) + "\n");
    return;
  }
  if (command === "plan") {
    process.stdout.write(JSON.stringify({ live, plan }) + "\n");
    return;
  }
  if (command === "check-source") {
    const value = verifyReleaseSourceRefs(plan, live, runGit(["rev-parse", "HEAD"]));
    process.stdout.write(JSON.stringify(value) + "\n");
    return;
  }
  if (command === "source") {
    requireValue(args.length === 1, "Expected isolated build directory.");
    const value = await assembleReleaseSource(plan, live, args[0], process.env.GITHUB_SHA);
    process.stdout.write(JSON.stringify(value) + "\n");
    return;
  }
  if (command === "state") {
    requireValue(args.length === 5, "Expected phase and Worker/scripts/versions/deployments JSON paths.");
    const [phase, ...paths] = args;
    const [workerResponse, scriptsResponse, versionsResponse, deploymentsResponse] = await Promise.all(
      paths.map(x => readFile(resolve(x), "utf8").then(JSON.parse)),
    );
    const value = verifyUlcStandardReleaseState({
      live, plan, workerResponse, scriptsResponse, versionsResponse, deploymentsResponse,
      authHmac: process.env.AUTH_SECRET_FINGERPRINT,
      originHmac: process.env.PILOT_ORIGIN_FINGERPRINT,
      releaseSha: process.env.GITHUB_SHA,
      phase,
    });
    process.stdout.write(JSON.stringify(value) + "\n");
    return;
  }
  throw new Error("Usage: node standard-release.mjs <lint|plan|check-source|source|state> <release-id> [arguments]");
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  cli().catch(e => {
    console.error(e instanceof Error ? e.message : "ULC release check failed.");
    process.exitCode = 1;
  });
}
