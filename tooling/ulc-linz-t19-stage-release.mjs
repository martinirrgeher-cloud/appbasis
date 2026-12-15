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
import { T21_USER_ADMIN_OVERLAY } from "./ulc-linz-t21-user-admin-stage-overlay.mjs";
import { T22_TRAINING_BLOCKS_OVERLAY } from "./ulc-linz-t22-training-block-stage-overlay.mjs";

export const STAGING_WORKER = "appbasis-ulc-linz";
export const STAGING_URL = "https://appbasis-ulc-linz.martin-irrgeher.workers.dev";
export const STAGING_DB = "appbasis_ulc_linz_preview";
export const STAGING_ROLE = "appbasis_ulc_linz_preview_application";
export const STAGING_CALENDAR_MARKER = "t19-stage-protected";
export const STAGING_RELEASE = "t22-reviewed-mobile-training-block-filters-20261206";

// The T19 source is an immutable historical release, not today's main.
// An ordinary edit to main would silently be absent from the Stage Worker.
// Only this reviewed, exact-blob T20 UI delta may be applied IN THE BUILD.
// Production's T11-pinned source file in main remains byte-for-byte unchanged.
export const T20_STAGE_UI_OVERLAY = Object.freeze({
  path: "apps/ulc-linz/worker/training-documentation-ui.ts",
  t19Blob: "154cdf739ba4077c6a3bccd88af988fea948902e",
  reviewedBlob: "d21ce04b835654343407696f2f5480a43ce3c499",
});

// Inline reviewed, deterministic UI delta: never mutate the T11-pinned
// source file in main, which is enforced by production-contract tests.
export const T20_HANDOFF_FROM = "async function openTrainingDocumentationForDay(subjectId, sessionDate) {\n  if (!trainingDocumentationReady) return false;\n  if (\n    trainingDocumentationDirty &&\n    !(await prepareTrainingDocumentationForLeave())\n  ) {\n    return false;\n  }\n  const member = trainingDocumentationMemberships.find((entry) => entry.subjectId === subjectId);\n  if (member && trainingDocumentationGroups.some((entry) => entry.id === member.groupId)) {\n    trainingDocumentationSelectedGroupId = member.groupId;\n  } else if (!trainingDocumentationGroupRequired) {\n    trainingDocumentationSelectedGroupId = \"\";\n  }\n  renderTrainingDocumentationGroups();\n  renderTrainingDocumentationSubjects();\n  if (trainingDocumentationElements.subject) {\n    trainingDocumentationElements.subject.value = subjectId;\n  }\n  if (trainingDocumentationElements.date) {\n    trainingDocumentationElements.date.value = sessionDate;\n  }\n  showAppSection(\"training-documentation\");\n  await loadTrainingDocumentationDay(true);\n  return true;\n}\n";
export const T20_HANDOFF_TO = "async function openTrainingDocumentationForDay(subjectId, sessionDate) {\n  // A prior day fetch/save can still be active while another view requests a\n  // handoff. Do not change the selector underneath that in-flight operation.\n  if (!trainingDocumentationReady || trainingDocumentationBusy) return false;\n  if (\n    trainingDocumentationDirty &&\n    !(await prepareTrainingDocumentationForLeave())\n  ) {\n    return false;\n  }\n  // The confirmation may itself have initiated a write. Recheck after await.\n  if (trainingDocumentationBusy || !trainingDocumentationReady) return false;\n  // Never hand off to a subject outside the already-authorized module list.\n  if (!trainingDocumentationSubjects.some((entry) => entry.id === subjectId)) {\n    return false;\n  }\n  const member = trainingDocumentationMemberships.find(\n    (entry) => entry.subjectId === subjectId &&\n      trainingDocumentationGroups.some((group) => group.id === entry.groupId),\n  );\n  if (trainingDocumentationGroupRequired && !member) return false;\n  if (member) {\n    trainingDocumentationSelectedGroupId = member.groupId;\n  } else {\n    trainingDocumentationSelectedGroupId = \"\";\n  }\n  renderTrainingDocumentationGroups();\n  renderTrainingDocumentationSubjects();\n  if (trainingDocumentationElements.subject) {\n    trainingDocumentationElements.subject.value = subjectId;\n  }\n  if (trainingDocumentationElements.date) {\n    trainingDocumentationElements.date.value = sessionDate;\n  }\n  showAppSection(\"training-documentation\");\n  // The caller must not report a successful handoff when the actual day GET\n  // failed (or was blocked). The service still applies its own auth checks.\n  return loadTrainingDocumentationDay(true);\n}\n";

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
export function stageOnlyManifest(historicalHead) {
  verifyUlcT19SourceHead(historicalHead);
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
  assertAllowed(T21_USER_ADMIN_OVERLAY.path === "apps/ulc-linz/worker/user-admin-ui.ts" &&
    T21_USER_ADMIN_OVERLAY.t19Blob === "61155b7021b1da87cb918a100d3587b4ccb17485" &&
    T21_USER_ADMIN_OVERLAY.reviewedBlob === "a292d29a69a6d0d2bb5f5b639dda12ab1538739a" &&
    T21_USER_ADMIN_OVERLAY.patches.length === 8 &&
    T21_USER_ADMIN_OVERLAY.t19Blob !== T21_USER_ADMIN_OVERLAY.reviewedBlob &&
    T21_USER_ADMIN_OVERLAY.path !== T20_STAGE_UI_OVERLAY.path &&
    !STAGE_ONLY_PATCHES.some(p => p.path === T21_USER_ADMIN_OVERLAY.path),
    "T21 overlay must be exactly one independent, byte-pinned UI file");
  assertAllowed(T22_TRAINING_BLOCKS_OVERLAY.path === "apps/ulc-linz/worker/training-blocks-ui.ts" &&
    T22_TRAINING_BLOCKS_OVERLAY.t19Blob === "b34e21553ed032bf1acb896829d64bd77bbf0f14" &&
    T22_TRAINING_BLOCKS_OVERLAY.reviewedBlob === "627b9676e7728005b00dd86b20ba6a0cbcbc813a" &&
    T22_TRAINING_BLOCKS_OVERLAY.patches.length === 5 &&
    T22_TRAINING_BLOCKS_OVERLAY.t19Blob !== T22_TRAINING_BLOCKS_OVERLAY.reviewedBlob &&
    ![T20_STAGE_UI_OVERLAY.path,T21_USER_ADMIN_OVERLAY.path,
      ...STAGE_ONLY_PATCHES.map(p => p.path)].includes(T22_TRAINING_BLOCKS_OVERLAY.path),
    "T22 overlay must be exactly one independent, byte-pinned UI file");
  return Object.freeze({
    releaseId: STAGING_RELEASE,
    targetWorker: STAGING_WORKER,
    stageDatabase: STAGING_DB,
    stageRole: STAGING_ROLE,
    overlayFiles: 7,
    exactReplacements: 10,
    reviewedUiOverlay: T20_STAGE_UI_OVERLAY.path,
    reviewedUserAdminOverlay: T21_USER_ADMIN_OVERLAY.path,
    reviewedUserAdminPatches: 8,
    reviewedTrainingBlocksOverlay: T22_TRAINING_BLOCKS_OVERLAY.path,
    reviewedTrainingBlocksPatches: 5,
    source: "T19 protected Worker, plus reviewed isolated T20/T21/T22 UI files",
    sourceCodeChangedOutsideIsolatedBuild: false,
    productionSecretOrDbUsed: false,
  });
}
export async function assembleUlcT19StageSource(root,historicalHead) {
  assertAllowed(typeof root === "string" && root.startsWith("/") && resolve(root) !== "/",
    "isolated absolute build directory required");
  stageOnlyManifest(historicalHead);
  const base = resolve(root);
  const production = await assembleUlcT19Source(base,historicalHead);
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
  // historical T19 input AND any unknown UI patch content.
  const uiPath = resolve(base, T20_STAGE_UI_OVERLAY.path);
  assertAllowed(uiPath.startsWith(base + sep), "T20 overlay escapes build root");
  const originalUi = await readFile(uiPath);
  assertAllowed(gitBlobHash(originalUi) === T20_STAGE_UI_OVERLAY.t19Blob,
    "unexpected historical T19 documentation UI; refusing T20 overlay");
  const reviewedUi = replaceExactlyOnce(
    originalUi.toString("utf8"), T20_HANDOFF_FROM, T20_HANDOFF_TO,
  );
  assertAllowed(gitBlobHash(Buffer.from(reviewedUi, "utf8")) === T20_STAGE_UI_OVERLAY.reviewedBlob,
    "unexpected reviewed T20 documentation UI fingerprint; refusing build");
  assertAllowed(reviewedUi.includes("trainingDocumentationBusy") &&
    reviewedUi.includes("return loadTrainingDocumentationDay(true);"),
    "T20 documentation handoff guard absent");
  await writeFile(uiPath, reviewedUi, { mode: 0o644 });
  assertAllowed(gitBlobHash(await readFile(uiPath)) === T20_STAGE_UI_OVERLAY.reviewedBlob,
    "T20 UI overlay read-back mismatch");

  // T18 already hides the exact ulc.production.admin technical bootstrap user.
  // T21 only highlights yet-unsaved module rights within the Stage dialog.
  // Never alter login, session, role, account status, or pinned production UI.
  const userUiPath = resolve(base, T21_USER_ADMIN_OVERLAY.path);
  assertAllowed(userUiPath.startsWith(base + sep), "T21 UI escapes Stage build");
  const originalUserUi = await readFile(userUiPath);
  assertAllowed(gitBlobHash(originalUserUi) === T21_USER_ADMIN_OVERLAY.t19Blob,
    "T21 source fingerprint changed; refusing Stage build");
  let reviewedUserUi = originalUserUi.toString("utf8");
  for (const [from,to] of T21_USER_ADMIN_OVERLAY.patches) {
    reviewedUserUi = replaceExactlyOnce(reviewedUserUi,from,to);
  }
  assertAllowed(gitBlobHash(Buffer.from(reviewedUserUi,"utf8")) === T21_USER_ADMIN_OVERLAY.reviewedBlob,
    "T21 result fingerprint mismatch; refusing Stage build");
  assertAllowed(reviewedUserUi.includes('user.username === "ulc.production.admin"') &&
    reviewedUserUi.includes('id="user-admin-access-pending"') &&
    reviewedUserUi.includes("function refreshUserAdminAccessPending()") &&
    !reviewedUserUi.includes('id="user-admin-show-technical"'),
    "T21 existing technical hide or pending-rights UI missing");
  await writeFile(userUiPath, reviewedUserUi, { mode: 0o644 });
  assertAllowed(gitBlobHash(await readFile(userUiPath)) === T21_USER_ADMIN_OVERLAY.reviewedBlob,
    "T21 Stage UI read-back mismatch");

  // T22 changes only the presentation of existing group, clubwide, category,
  // and status filters. Their query/storage semantics remain unchanged.
  const blocksUiPath = resolve(base, T22_TRAINING_BLOCKS_OVERLAY.path);
  assertAllowed(blocksUiPath.startsWith(base + sep), "T22 UI escapes Stage build");
  const originalBlocksUi = await readFile(blocksUiPath);
  assertAllowed(gitBlobHash(originalBlocksUi) === T22_TRAINING_BLOCKS_OVERLAY.t19Blob,
    "T22 source fingerprint changed; refusing Stage build");
  let reviewedBlocksUi = originalBlocksUi.toString("utf8");
  for (const [from,to] of T22_TRAINING_BLOCKS_OVERLAY.patches) {
    reviewedBlocksUi = replaceExactlyOnce(reviewedBlocksUi,from,to);
  }
  assertAllowed(gitBlobHash(Buffer.from(reviewedBlocksUi,"utf8")) === T22_TRAINING_BLOCKS_OVERLAY.reviewedBlob,
    "T22 result fingerprint mismatch; refusing Stage build");
  assertAllowed(reviewedBlocksUi.includes('class="training-block-filter-search"') &&
    reviewedBlocksUi.includes('<option value="clubwide">Generell gültig</option>') &&
    reviewedBlocksUi.includes('<summary class="ab-disclosure">Statusfilter') &&
    reviewedBlocksUi.includes('const advancedCount = Number(status !== "active");'),
    "T22 mobile/clubwide UI guard absent");
  await writeFile(blocksUiPath, reviewedBlocksUi, { mode: 0o644 });
  assertAllowed(gitBlobHash(await readFile(blocksUiPath)) === T22_TRAINING_BLOCKS_OVERLAY.reviewedBlob,
    "T22 Stage UI read-back mismatch");
  return Object.freeze({
    releaseId: STAGING_RELEASE,
    buildRoot: base,
    sourceBase: "T19+reviewed-T20/T21/T22-UI",
    patchedStageOnlyFiles: 4,
    reviewedUiOverlayFiles: 3,
    publishedWorkerFilesPreserved: 43,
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
