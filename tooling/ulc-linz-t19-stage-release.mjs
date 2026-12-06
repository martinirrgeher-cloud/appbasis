/**
 * Stage-only T19: recreate the exact LIVE T19 protected runtime; change ONLY
 * read-only database/role/origin admissions to the independently verified
 * Neon Preview resources. No production source, secret, DB or Worker writes.
 *
 * The four original runtime files remain untouched in main and in Production.
 * Every change is made to an isolated build with exact input Git blob checks.
 */
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { assembleUlcT19Source, verifyUlcT19SourceHead } from "./ulc-linz-t19-canonical-banner-release.mjs";

export const STAGING_WORKER = "appbasis-ulc-linz";
export const STAGING_URL = "https://appbasis-ulc-linz.martin-irrgeher.workers.dev";
export const STAGING_DB = "appbasis_ulc_linz_preview";
export const STAGING_ROLE = "appbasis_ulc_linz_preview_application";
export const STAGING_CALENDAR_MARKER = "t19-stage-protected";
export const STAGING_RELEASE = "t20-reviewed-documentation-handoff-20261206";

// The T19 source is an immutable historical release, not today's main.
// An ordinary edit to main would silently be absent from the Stage Worker.
// Only this reviewed, exact-blob T20 UI delta may replace a T19 source file.
export const T20_STAGE_UI_OVERLAY = Object.freeze({
  path: "apps/ulc-linz/worker/training-documentation-ui.ts",
  t19Blob: "154cdf739ba4077c6a3bccd88af988fea948902e",
  reviewedBlob: "d21ce04b835654343407696f2f5480a43ce3c499",
});

export const STAGE_ONLY_PATCHES = Object.freeze([
  Object.freeze({
    path: "apps/ulc-linz/worker/exercise-catalog-protected-runtime-readiness.ts",
    originalBlob: "f286a7c667558fbc0cbf18fa0b8ef8e6becee411",
    replacements: Object.freeze([
      Object.freeze([
        'return assertProtectedCatalogReadiness(applicationSql, "production");',
        'return assertProtectedCatalogReadiness(applicationSql, "preview");',
      ]),
    ]),
  }),
  Object.freeze({
    path: "apps/ulc-linz/worker/training-block-verified-runtime-readiness.ts",
    originalBlob: "f212d801eb0e8f2106537fd8a13ef6c243f3d48a",
    replacements: Object.freeze([
      Object.freeze([
        'return assertVerifiedBlockUsageReadiness(applicationSql, "production");',
        'return assertVerifiedBlockUsageReadiness(applicationSql, "preview");',
      ]),
    ]),
  }),
  Object.freeze({
    path: "apps/ulc-linz/worker/training-documentation-production-readiness.ts",
    originalBlob: "9002bfa03485014a548de3a76e3249f822a7d860",
    replacements: Object.freeze([
      Object.freeze(['row?.database_name !== "neondb"', 'row?.database_name !== "appbasis_ulc_linz_preview"']),
      Object.freeze(['row?.principal_name !== "ulc_linz_application"', 'row?.principal_name !== "appbasis_ulc_linz_preview_application"']),
    ]),
  }),
  Object.freeze({
    path: "apps/ulc-linz/worker/registration-calendar-activation.ts",
    originalBlob: "dee64ddf08e46530796c5196a7edbbc402d39555",
    replacements: Object.freeze([
      Object.freeze(['row.database_name !== "neondb"', 'row.database_name !== "appbasis_ulc_linz_preview"']),
      Object.freeze(['row.principal_name !== "ulc_linz_application"', 'row.principal_name !== "appbasis_ulc_linz_preview_application"']),
      Object.freeze([
        'baseURL === "https://appbasis-ulc-linz-production.martin-irrgeher.workers.dev"',
        'baseURL === "https://appbasis-ulc-linz.martin-irrgeher.workers.dev"',
      ]),
      Object.freeze([
        'vars.APPBASIS_RUNTIME_ENVIRONMENT === undefined &&',
        'vars.APPBASIS_RUNTIME_ENVIRONMENT === "generated-preview-ulc-linz" &&',
      ]),
      Object.freeze([
        'vars.APPBASIS_GENERATED_APP_ID === undefined &&',
        'vars.APPBASIS_GENERATED_APP_ID === "ulc-linz" &&',
      ]),
      Object.freeze([
        'vars.APPBASIS_REGISTRATION_CALENDAR_V17 === undefined;',
        'vars.APPBASIS_REGISTRATION_CALENDAR_V17 === "t19-stage-protected";',
      ]),
    ]),
  }),
]);

function assertAllowed(condition, detail) {
  if (!condition) throw new Error("ULC T19 Stage denied: " + detail);
}
function gitBlobHash(bytes) {
  return createHash("sha1").update("blob " + bytes.length + "\0").update(bytes).digest("hex");
}
export function replaceExactlyOnce(content, from, to) {
  assertAllowed(typeof content === "string" && typeof from === "string" &&
    typeof to === "string" && from.length > 0 && to.length > 0 &&
    from !== to && content.split(from).length === 2, "unexpected text replacement anchor");
  return content.replace(from, to);
}
export function stageOnlyManifest() {
  verifyUlcT19SourceHead();
  assertAllowed(STAGE_ONLY_PATCHES.length === 4, "unexpected staging file list");
  assertAllowed(new Set(STAGE_ONLY_PATCHES.map(p => p.path)).size === 4, "duplicate patch path");
  assertAllowed(STAGE_ONLY_PATCHES.reduce((sum,p) => sum + p.replacements.length, 0) === 10,
    "unexpected staging replacement count");
  assertAllowed(T20_STAGE_UI_OVERLAY.path === "apps/ulc-linz/worker/training-documentation-ui.ts" &&
    /^[a-f0-9]{40}$/.test(T20_STAGE_UI_OVERLAY.t19Blob) &&
    /^[a-f0-9]{40}$/.test(T20_STAGE_UI_OVERLAY.reviewedBlob) &&
    T20_STAGE_UI_OVERLAY.t19Blob !== T20_STAGE_UI_OVERLAY.reviewedBlob &&
    !STAGE_ONLY_PATCHES.some(p => p.path === T20_STAGE_UI_OVERLAY.path),
    "T20 overlay must be one isolated, byte-pinned UI file");
  return Object.freeze({
    releaseId: STAGING_RELEASE,
    targetWorker: STAGING_WORKER,
    stageDatabase: STAGING_DB,
    stageRole: STAGING_ROLE,
    overlayFiles: 5,
    exactReplacements: 10,
    reviewedUiOverlay: T20_STAGE_UI_OVERLAY.path,
    source: "T19 exact published protected Worker with one reviewed T20 UI file",
    sourceCodeChangedOutsideIsolatedBuild: false,
    productionSecretOrDbUsed: false,
  });
}
export async function assembleUlcT19StageSource(root) {
  assertAllowed(typeof root === "string" && root.startsWith("/") && resolve(root) !== "/",
    "isolated absolute build directory required");
  stageOnlyManifest();
  const base = resolve(root);
  const production = await assembleUlcT19Source(base);
  assertAllowed(production.filesCopied === 46 && production.t18LivePreserved === true &&
    production.databaseMigrations === 0 && production.unreviewedRuntimeFiles === 0,
    "published production source mismatch");

  for (const patch of STAGE_ONLY_PATCHES) {
    const path = resolve(base, patch.path);
    assertAllowed(path.startsWith(base + sep), "file escapes build root");
    const original = await readFile(path);
    assertAllowed(gitBlobHash(original) === patch.originalBlob,
      "unreviewed T19 file changed: " + patch.path);
    let content = original.toString("utf8");
    for (const [from,to] of patch.replacements) content = replaceExactlyOnce(content,from,to);
    assertAllowed(content.includes(STAGING_DB) || content.includes(STAGING_URL) ||
      patch.path.includes("catalog") || patch.path.includes("training-block"),
      "staging scope has disappeared");
    await writeFile(path,content,{mode:0o644});
    assertAllowed(gitBlobHash(await readFile(path)) !== patch.originalBlob,
      "staging patch did not modify original");
  }
  // Overlay after the four Stage-only attestation patches. Reject changed
  // historical T19 input AND any new unreviewed content in this checkout.
  const uiPath = resolve(base, T20_STAGE_UI_OVERLAY.path);
  assertAllowed(uiPath.startsWith(base + sep), "T20 overlay escapes build root");
  const originalUi = await readFile(uiPath);
  assertAllowed(gitBlobHash(originalUi) === T20_STAGE_UI_OVERLAY.t19Blob,
    "unexpected historical T19 documentation UI; refusing T20 overlay");
  const reviewedUi = await readFile(new URL("../" + T20_STAGE_UI_OVERLAY.path, import.meta.url));
  assertAllowed(gitBlobHash(reviewedUi) === T20_STAGE_UI_OVERLAY.reviewedBlob,
    "unreviewed or missing T20 documentation UI source");
  assertAllowed(reviewedUi.includes(Buffer.from("trainingDocumentationBusy")) &&
    reviewedUi.includes(Buffer.from("return loadTrainingDocumentationDay(true);")),
    "T20 documentation handoff guard absent");
  await writeFile(uiPath, reviewedUi, { mode: 0o644 });
  assertAllowed(gitBlobHash(await readFile(uiPath)) === T20_STAGE_UI_OVERLAY.reviewedBlob,
    "T20 UI overlay read-back mismatch");
  return Object.freeze({
    releaseId: STAGING_RELEASE,
    buildRoot: base,
    sourceBase: "T19+reviewed-T20-UI",
    patchedStageOnlyFiles: 4,
    reviewedUiOverlayFiles: 1,
    publishedWorkerFilesPreserved: 45,
    databaseMigrations: 0,
    targetWorker: STAGING_WORKER,
  });
}
async function cli() {
  const [mode, ...args] = process.argv.slice(2);
  if (mode === "manifest" && args.length === 0) {
    console.log(JSON.stringify(stageOnlyManifest())); return;
  }
  if (mode === "source" && args.length === 1) {
    console.log(JSON.stringify(await assembleUlcT19StageSource(args[0]))); return;
  }
  throw new Error("Usage: node tooling/ulc-linz-t19-stage-release.mjs manifest|source ABSOLUTE_ROOT");
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  cli().catch(e => {console.error(e instanceof Error ? e.message : "ULC staging invalid");process.exitCode=1;});
}
