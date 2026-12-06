/**
 * T28: reproducible Stage + Production candidate source from reviewed T23.
 *
 * Pure file-system build, no network/Cloudflare/Neon/wrangler operations.
 * A candidate MUST contain a reviewed, exact-blob, nonempty UI delta.
 * Stage retains only the four T24-verified Stage-only admission changes.
 * This intentionally does NOT select a feature, authorize a deployment,
 * alter any live Worker or assert current provider bindings.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdtemp, readdir, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";
import { assembleUlcT23Source } from "./ulc-linz-t23-production-release.mjs";
import {
  assembleUlcT19StageSource, STAGE_ONLY_PATCHES,
  STAGING_DB, STAGING_ROLE, STAGING_WORKER,
} from "./ulc-linz-t19-stage-release.mjs";
import { T23_LIVE_RELEASE_SHA } from "./ulc-linz-t27-next-production-state.mjs";

const SHA40 = /^[a-f0-9]{40}$/;
const ID = /^ulc-[a-z0-9]+(?:-[a-z0-9]+)*$/;
const UI_PATH = /^apps\/ulc-linz\/worker\/[a-z0-9-]+-ui\.ts$/;
const MAX_UI_FILES = 4;
const MAX_REPLACEMENTS = 24;
const approvedStagePaths = new Set(STAGE_ONLY_PATCHES.map(x => x.path));

export function t28GitBlob(value) {
  const b = Buffer.isBuffer(value) ? value : Buffer.from(value, "utf8");
  return createHash("sha1").update("blob " + b.length + "\0").update(b).digest("hex");
}

function requireValid(value, message) {
  if (!value) throw new Error("ULC T28 source candidate STOP: " + message);
}

function safePath(root, path) {
  requireValid(UI_PATH.test(path) && !approvedStagePaths.has(path),
    "forbidden candidate patch path");
  const abs = resolve(root, path);
  requireValid(abs.startsWith(resolve(root) + "/"),
    "candidate path escapes isolated source tree");
  return abs;
}

/** Validate all untrusted candidate recipe fields BEFORE any build. */
export function validateUlcT28Recipe(recipe) {
  requireValid(recipe && typeof recipe === "object" &&
    !Array.isArray(recipe), "release recipe missing");
  requireValid(recipe.baseReleaseSha === T23_LIVE_RELEASE_SHA,
    "only signed T23 can be the source baseline");
  requireValid(typeof recipe.featureId === "string" && ID.test(recipe.featureId) &&
    recipe.featureId.length <= 70, "noncanonical feature identifier");
  requireValid(SHA40.test(recipe.releaseSha ?? "") &&
    recipe.releaseSha !== T23_LIVE_RELEASE_SHA &&
    recipe.releaseSha !== "95c2d9bfdba0ef79683f084acd30498e62cf2211",
    "invalid next release SHA");
  requireValid(Array.isArray(recipe.uiPatches) &&
    recipe.uiPatches.length >= 1 && recipe.uiPatches.length <= MAX_UI_FILES,
    "require one to four explicit reviewed UI files");
  requireValid(STAGE_ONLY_PATCHES.length === 4 &&
    approvedStagePaths.size === 4 &&
    STAGING_WORKER === "appbasis-ulc-linz" &&
    STAGING_DB === "appbasis_ulc_linz_preview" &&
    STAGING_ROLE === "appbasis_ulc_linz_preview_application",
    "historic Stage-only protections unexpectedly changed");

  const paths = new Set();
  let totalReplacements = 0;
  for (const patch of recipe.uiPatches) {
    requireValid(patch && typeof patch === "object" &&
      typeof patch.path === "string" &&
      UI_PATH.test(patch.path) && !approvedStagePaths.has(patch.path),
      "candidate may only patch scoped ULC worker UI");
    requireValid(!paths.has(patch.path), "duplicate candidate UI file");
    paths.add(patch.path);
    requireValid(SHA40.test(patch.beforeBlob ?? "") &&
      SHA40.test(patch.afterBlob ?? "") &&
      patch.beforeBlob !== patch.afterBlob,
      "before/after exact git blobs must be different and valid");
    requireValid(Array.isArray(patch.replacements) &&
      patch.replacements.length >= 1 &&
      patch.replacements.length <= MAX_REPLACEMENTS,
      "invalid exact replacement count");
    const used = new Set();
    for (const replacement of patch.replacements) {
      requireValid(Array.isArray(replacement) && replacement.length === 2,
        "replacement must be a precise [before, after] pair");
      const [from, to] = replacement;
      requireValid(typeof from === "string" && typeof to === "string" &&
        from.length >= 1 && to.length >= 1 && from !== to &&
        from.length <= 20000 && to.length <= 20000 &&
        !from.includes("\0") && !to.includes("\0"),
        "empty, duplicate, NUL or oversize patch anchors denied");
      requireValid(!used.has(from), "duplicate replacement anchor");
      used.add(from);
      totalReplacements += 1;
    }
  }
  requireValid(totalReplacements <= MAX_REPLACEMENTS, "too many candidate patch changes");
  return Object.freeze({
    featureId: recipe.featureId,
    releaseSha: recipe.releaseSha,
    baseReleaseSha: recipe.baseReleaseSha,
    files: paths.size,
    replacements: totalReplacements,
  });
}

async function sourcePaths(root) {
  const paths = [];
  async function visit(dir) {
    for (const entry of await readdir(dir, {withFileTypes: true})) {
      if (dir === root && entry.name === ".git") {
        assert.ok(entry.isFile(), "worktree gitdir must be a file");
        assert.match((await readFile(join(dir, entry.name), "utf8")), /^gitdir: /);
        continue;
      }
      const path = join(dir, entry.name);
      if (entry.isDirectory()) await visit(path);
      else {
        requireValid(entry.isFile(), "unexpected source link in isolated build");
        paths.push(relative(root, path).replaceAll("\\", "/"));
      }
    }
  }
  await visit(root);
  return paths.sort();
}

function replaceExactlyOnce(value, from, to) {
  requireValid(value.split(from).length === 2, "patch input anchor missing or repeated");
  // Replacement strings are source BYTES, never JavaScript replacement templates.
  // Callback preserves legitimate $,   return value.replace(from, to);, /**
 * T28: reproducible Stage + Production candidate source from reviewed T23.
 *
 * Pure file-system build, no network/Cloudflare/Neon/wrangler operations.
 * A candidate MUST contain a reviewed, exact-blob, nonempty UI delta.
 * Stage retains only the four T24-verified Stage-only admission changes.
 * This intentionally does NOT select a feature, authorize a deployment,
 * alter any live Worker or assert current provider bindings.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdtemp, readdir, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";
import { assembleUlcT23Source } from "./ulc-linz-t23-production-release.mjs";
import {
  assembleUlcT19StageSource, STAGE_ONLY_PATCHES,
  STAGING_DB, STAGING_ROLE, STAGING_WORKER,
} from "./ulc-linz-t19-stage-release.mjs";
import { T23_LIVE_RELEASE_SHA } from "./ulc-linz-t27-next-production-state.mjs";

const SHA40 = /^[a-f0-9]{40}$/;
const ID = /^ulc-[a-z0-9]+(?:-[a-z0-9]+)*$/;
const UI_PATH = /^apps\/ulc-linz\/worker\/[a-z0-9-]+-ui\.ts$/;
const MAX_UI_FILES = 4;
const MAX_REPLACEMENTS = 24;
const approvedStagePaths = new Set(STAGE_ONLY_PATCHES.map(x => x.path));

export function t28GitBlob(value) {
  const b = Buffer.isBuffer(value) ? value : Buffer.from(value, "utf8");
  return createHash("sha1").update("blob " + b.length + "\0").update(b).digest("hex");
}

function requireValid(value, message) {
  if (!value) throw new Error("ULC T28 source candidate STOP: " + message);
}

function safePath(root, path) {
  requireValid(UI_PATH.test(path) && !approvedStagePaths.has(path),
    "forbidden candidate patch path");
  const abs = resolve(root, path);
  requireValid(abs.startsWith(resolve(root) + "/"),
    "candidate path escapes isolated source tree");
  return abs;
}

/** Validate all untrusted candidate recipe fields BEFORE any build. */
export function validateUlcT28Recipe(recipe) {
  requireValid(recipe && typeof recipe === "object" &&
    !Array.isArray(recipe), "release recipe missing");
  requireValid(recipe.baseReleaseSha === T23_LIVE_RELEASE_SHA,
    "only signed T23 can be the source baseline");
  requireValid(typeof recipe.featureId === "string" && ID.test(recipe.featureId) &&
    recipe.featureId.length <= 70, "noncanonical feature identifier");
  requireValid(SHA40.test(recipe.releaseSha ?? "") &&
    recipe.releaseSha !== T23_LIVE_RELEASE_SHA &&
    recipe.releaseSha !== "95c2d9bfdba0ef79683f084acd30498e62cf2211",
    "invalid next release SHA");
  requireValid(Array.isArray(recipe.uiPatches) &&
    recipe.uiPatches.length >= 1 && recipe.uiPatches.length <= MAX_UI_FILES,
    "require one to four explicit reviewed UI files");
  requireValid(STAGE_ONLY_PATCHES.length === 4 &&
    approvedStagePaths.size === 4 &&
    STAGING_WORKER === "appbasis-ulc-linz" &&
    STAGING_DB === "appbasis_ulc_linz_preview" &&
    STAGING_ROLE === "appbasis_ulc_linz_preview_application",
    "historic Stage-only protections unexpectedly changed");

  const paths = new Set();
  let totalReplacements = 0;
  for (const patch of recipe.uiPatches) {
    requireValid(patch && typeof patch === "object" &&
      typeof patch.path === "string" &&
      UI_PATH.test(patch.path) && !approvedStagePaths.has(patch.path),
      "candidate may only patch scoped ULC worker UI");
    requireValid(!paths.has(patch.path), "duplicate candidate UI file");
    paths.add(patch.path);
    requireValid(SHA40.test(patch.beforeBlob ?? "") &&
      SHA40.test(patch.afterBlob ?? "") &&
      patch.beforeBlob !== patch.afterBlob,
      "before/after exact git blobs must be different and valid");
    requireValid(Array.isArray(patch.replacements) &&
      patch.replacements.length >= 1 &&
      patch.replacements.length <= MAX_REPLACEMENTS,
      "invalid exact replacement count");
    const used = new Set();
    for (const replacement of patch.replacements) {
      requireValid(Array.isArray(replacement) && replacement.length === 2,
        "replacement must be a precise [before, after] pair");
      const [from, to] = replacement;
      requireValid(typeof from === "string" && typeof to === "string" &&
        from.length >= 1 && to.length >= 1 && from !== to &&
        from.length <= 20000 && to.length <= 20000 &&
        !from.includes("\0") && !to.includes("\0"),
        "empty, duplicate, NUL or oversize patch anchors denied");
      requireValid(!used.has(from), "duplicate replacement anchor");
      used.add(from);
      totalReplacements += 1;
    }
  }
  requireValid(totalReplacements <= MAX_REPLACEMENTS, "too many candidate patch changes");
  return Object.freeze({
    featureId: recipe.featureId,
    releaseSha: recipe.releaseSha,
    baseReleaseSha: recipe.baseReleaseSha,
    files: paths.size,
    replacements: totalReplacements,
  });
}

async function sourcePaths(root) {
  const paths = [];
  async function visit(dir) {
    for (const entry of await readdir(dir, {withFileTypes: true})) {
      if (dir === root && entry.name === ".git") {
        assert.ok(entry.isFile(), "worktree gitdir must be a file");
        assert.match((await readFile(join(dir, entry.name), "utf8")), /^gitdir: /);
        continue;
      }
      const path = join(dir, entry.name);
      if (entry.isDirectory()) await visit(path);
      else {
        requireValid(entry.isFile(), "unexpected source link in isolated build");
        paths.push(relative(root, path).replaceAll("\\", "/"));
      }
    }
  }
  await visit(root);
  return paths.sort();
}

function replaceExactlyOnce(value, from, to) {
  requireValid(value.split(from).length === 2, "patch input anchor missing or repeated");
 and $\' sequences verbatim.
  return value.replace(from, () => to);
}

function registeredWorktrees() {
  const cmd = spawnSync("git", ["worktree", "list", "--porcelain"], {
    cwd:process.cwd(), encoding:"utf8", maxBuffer:4 * 1024 * 1024,
  });
  requireValid(!cmd.error && cmd.status === 0,
    "cannot verify temporary Git worktree registrations");
  return new Set(String(cmd.stdout).split("\n")
    .filter(x => x.startsWith("worktree ")).map(x => x.slice(9)));
}

/**
 * Remove ONLY the two exact temporary worktrees created by this builder.
 * Deleting their directories via fs.rm() alone leaves git worktree
 * registrations and indexes in the caller's repository (resource leak).
 * Export this for a future approved caller using keepBuild=true.
 */
export async function cleanupUlcT28DualBuild({buildRoot, stageRoot, productionRoot}) {
  const prefix=join(tmpdir(), "ulc-t28-isolated-source-");
  requireValid(typeof buildRoot === "string" &&
    buildRoot.startsWith(prefix) && buildRoot.length > prefix.length &&
    resolve(buildRoot) === buildRoot &&
    stageRoot === join(buildRoot,"preview") &&
    productionRoot === join(buildRoot,"production"),
    "cleanup target is not an owned isolated T28 build");
  try {
    let present=registeredWorktrees();
    for (const root of [stageRoot, productionRoot]) {
      if (!present.has(root)) continue;
      const remove=spawnSync("git", ["worktree","remove","--force",root], {
        cwd:process.cwd(), encoding:"utf8", maxBuffer:4 * 1024 * 1024,
      });
      requireValid(!remove.error && remove.status === 0,
        "cannot unregister isolated Git worktree: "+root);
      present=registeredWorktrees();
      requireValid(!present.has(root),
        "Git still registers removed isolated worktree: "+root);
    }
  } finally {
    await rm(buildRoot, {recursive:true, force:true});
  }
}

/**
 * Run the FULL historical Stage and Prod assemblers in independently
 * isolated temporary git-worktree roots. All candidate patches are
 * simultaneously validated and applied to both builds.
 *
 * By default this function removes the build directories; keepBuild=true
 * returns temporary paths for a future, independently protected workflow.
 * A stored manifest alone is NOT permission to deploy.
 */
export async function assembleUlcT28DualCandidate(recipe, {keepBuild = false} = {}) {
  const checked = validateUlcT28Recipe(recipe);
  requireValid(typeof keepBuild === "boolean", "invalid keepBuild flag");
  const root = await mkdtemp(join(tmpdir(), "ulc-t28-isolated-source-"));
  const stageRoot = join(root, "preview");
  const productionRoot = join(root, "production");
  let keep = false;
  try {
    const stage = await assembleUlcT19StageSource(stageRoot);
    const production = await assembleUlcT23Source(productionRoot);
    requireValid(stage.patchedStageOnlyFiles === 4 &&
      stage.reviewedUiOverlayFiles === 3 &&
      stage.databaseMigrations === 0 &&
      production.reviewedUiOverlays === 3 &&
      production.stageOnlySafetyPatchesApplied === 0 &&
      production.databaseMigrations === 0,
      "historical Stage/T23 source assemblers drifted");

    const originalStagePaths = await sourcePaths(stageRoot);
    const originalProdPaths = await sourcePaths(productionRoot);
    assert.deepEqual(originalStagePaths, originalProdPaths,
      "source inventory differs between Preview and signed T23");
    const fileSet = new Set(originalProdPaths);
    const patchesByPath = new Map(recipe.uiPatches.map(p => [p.path, p]));
    for (const path of patchesByPath.keys()) {
      requireValid(fileSet.has(path), "candidate UI file missing from signed T23 base: " + path);
    }

    // Before changing any UI bytes, check that the only already-present
    // Stage/Production drift is the EXACT four historically reviewed guards.
    for (const path of originalProdPaths) {
      const prod = await readFile(join(productionRoot, path));
      const preview = await readFile(join(stageRoot, path));
      const guard = STAGE_ONLY_PATCHES.find(x => x.path === path);
      if (!guard) {
        assert.deepEqual(preview, prod, "unreviewed Stage/Production drift: " + path);
      } else {
        requireValid(t28GitBlob(prod) === guard.originalBlob,
          "historical Production readiness file changed: " + path);
        let expected = prod.toString("utf8");
        for (const [from, to] of guard.replacements) expected = replaceExactlyOnce(expected, from, to);
        assert.equal(preview.toString("utf8"), expected,
          "Stage admission patch exceeds reviewed T24 scope: " + path);
      }
    }

    const applied = [];
    for (const patch of recipe.uiPatches) {
      const prodPath = safePath(productionRoot, patch.path);
      const stagePath = safePath(stageRoot, patch.path);
      const input = await readFile(prodPath);
      requireValid(t28GitBlob(input) === patch.beforeBlob,
        "candidate patch baseline hash mismatch: " + patch.path);
      requireValid(t28GitBlob(await readFile(stagePath)) === patch.beforeBlob,
        "candidate Preview UI not identical before patch: " + patch.path);
      let next = input.toString("utf8");
      for (const [from, to] of patch.replacements) next = replaceExactlyOnce(next, from, to);
      const output = Buffer.from(next, "utf8");
      requireValid(t28GitBlob(output) === patch.afterBlob,
        "candidate reviewed result hash mismatch: " + patch.path);
      await writeFile(prodPath, output, {mode:0o644});
      await writeFile(stagePath, output, {mode:0o644});
      requireValid(t28GitBlob(await readFile(prodPath)) === patch.afterBlob &&
        t28GitBlob(await readFile(stagePath)) === patch.afterBlob,
        "candidate file hash readback failed: " + patch.path);
      applied.push(Object.freeze({
        path:patch.path, beforeBlob:patch.beforeBlob,
        afterBlob:patch.afterBlob, replacements:patch.replacements.length,
      }));
    }

    // Strict *entire* source parity after patch (no unseen runtime files).
    assert.deepEqual(await sourcePaths(stageRoot), originalStagePaths);
    assert.deepEqual(await sourcePaths(productionRoot), originalProdPaths);
    for (const path of originalProdPaths) {
      if (approvedStagePaths.has(path)) continue;
      assert.deepEqual(
        await readFile(join(stageRoot, path)),
        await readFile(join(productionRoot, path)),
        "new ULC release has undeclared Stage/Production source drift: " + path
      );
    }
    const manifest = Object.freeze({
      ...checked,
      targetStageWorker:STAGING_WORKER,
      targetProductionWorker:"appbasis-ulc-linz-production",
      reviewedStageOnlyGuards:4,
      reviewedT20T21T22UiOverlays:3,
      productionStageOnlyGuards:0,
      databaseMigrations:0,
      actualUiPatches:applied,
      sourceInventoriesIdentical:true,
      deployApproved:false,
      requiresStageProviderPreflight:true,
      requiresSeparateProductionGo:true,
    });
    keep = keepBuild;
    return keep ? { ...manifest, buildRoot:root, stageRoot, productionRoot } : manifest;
  } finally {
    if (!keep) await cleanupUlcT28DualBuild({buildRoot:root,stageRoot,productionRoot});
  }
}
