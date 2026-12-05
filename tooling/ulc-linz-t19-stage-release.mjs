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
export const STAGING_RELEASE = "t19-exact-protected-preview-20261205";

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
  return Object.freeze({
    releaseId: STAGING_RELEASE,
    targetWorker: STAGING_WORKER,
    stageDatabase: STAGING_DB,
    stageRole: STAGING_ROLE,
    overlayFiles: 4,
    exactReplacements: 10,
    source: "T19 exact published protected Worker",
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
  return Object.freeze({
    releaseId: STAGING_RELEASE,
    buildRoot: base,
    sourceBase: "T19",
    patchedStageOnlyFiles: 4,
    publishedWorkerFilesPreserved: 46,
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
