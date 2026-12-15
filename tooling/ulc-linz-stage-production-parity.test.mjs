/**
 * Offline T24 release gate: rebuild the two protected sources independently.
 * They MUST be byte-identical except for the four approved Stage-only
 * read-only database/role/origin admission patches.
 *
 * No Cloudflare/Neon requests, credentials, Worker upload or database writes.
 * Provider deployment parity is a separate live readback obligation.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import {
  assembleUlcT19StageSource, STAGE_ONLY_PATCHES,
  STAGING_DB, STAGING_ROLE, STAGING_WORKER,
  T20_STAGE_UI_OVERLAY,
} from "./ulc-linz-t19-stage-release.mjs";
import { T21_USER_ADMIN_OVERLAY } from "./ulc-linz-t21-user-admin-stage-overlay.mjs";
import { T22_TRAINING_BLOCKS_OVERLAY } from "./ulc-linz-t22-training-block-stage-overlay.mjs";
import { assembleUlcT23Source, TARGET_WORKER } from "./ulc-linz-t23-production-release.mjs";

function gitBlob(bytes) {
  return createHash("sha1")
    .update("blob " + bytes.length + "\0")
    .update(bytes).digest("hex");
}

async function sourcePaths(root) {
  const found = [];
  async function visit(dir) {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (dir === root && entry.name === ".git") {
        // Each isolated git worktree has a different absolute gitdir pointer.
        // This is runner metadata, not a versioned application/source file.
        assert.ok(entry.isFile(), "worktree gitdir must be a regular file");
        assert.match((await readFile(path, "utf8")), /^gitdir: /);
        continue;
      }
      if (entry.isDirectory()) await visit(path);
      else {
        assert.ok(entry.isFile(), "unexpected source link: " + path);
        found.push(relative(root, path).replaceAll("\\", "/"));
      }
    }
  }
  await visit(root);
  return found.sort();
}

test("T24 isolated Stage and Production use the same complete application source except four declared Stage guards", async () => {
  const root = await mkdtemp(join(tmpdir(), "ulc-t24-source-parity-"));
  const stageRoot = join(root, "stage");
  const prodRoot = join(root, "production");
  try {
    assert.equal(STAGING_WORKER, "appbasis-ulc-linz");
    assert.equal(TARGET_WORKER, "appbasis-ulc-linz-production");
    assert.equal(STAGING_DB, "appbasis_ulc_linz_preview");
    assert.equal(STAGING_ROLE, "appbasis_ulc_linz_preview_application");
    assert.equal(STAGE_ONLY_PATCHES.length, 4);
    assert.equal(new Set(STAGE_ONLY_PATCHES.map(x => x.path)).size, 4);

    // Verify the immutable pre-F3 compatibility baseline, not unrelated current main.
    const stage = await assembleUlcT19StageSource(stageRoot,"b37b30b509baf0b01a6df72d4aa4ea3986223de0");
    const production = await assembleUlcT23Source(prodRoot,"b37b30b509baf0b01a6df72d4aa4ea3986223de0");
    assert.equal(stage.patchedStageOnlyFiles, 4);
    assert.equal(stage.reviewedUiOverlayFiles, 3);
    assert.equal(stage.databaseMigrations, 0);
    assert.equal(production.databaseMigrations, 0);
    assert.equal(production.stageOnlySafetyPatchesApplied, 0);
    assert.equal(production.reviewedUiOverlays, 3);

    const stageFiles = await sourcePaths(stageRoot);
    const prodFiles = await sourcePaths(prodRoot);
    assert.deepEqual(stageFiles, prodFiles, "Staging and Production source file inventories differ");

    const permittedStageOnly = new Map(STAGE_ONLY_PATCHES.map(x => [x.path, x]));
    for (const [path] of permittedStageOnly) {
      assert.ok(stageFiles.includes(path), "approved Stage-only guard absent: " + path);
    }

    for (const path of stageFiles) {
      const stageBytes = await readFile(join(stageRoot, path));
      const prodBytes = await readFile(join(prodRoot, path));
      const patch = permittedStageOnly.get(path);
      if (!patch) {
        assert.deepEqual(stageBytes, prodBytes, "undeclared Stage/Production source drift: " + path);
        continue;
      }
      assert.equal(gitBlob(prodBytes), patch.originalBlob, "production guard source changed: " + path);
      let expected = prodBytes.toString("utf8");
      for (const [from, to] of patch.replacements) {
        assert.notEqual(from, to);
        assert.equal(expected.split(from).length, 2, "Stage guard patch anchor drift: " + path);
        expected = expected.replace(from, to);
      }
      assert.equal(stageBytes.toString("utf8"), expected, "Stage-only guard exceeded reviewed change: " + path);
      assert.notDeepEqual(stageBytes, prodBytes, "Stage guard unexpectedly absent: " + path);
    }

    const reviewedUi = [T20_STAGE_UI_OVERLAY, T21_USER_ADMIN_OVERLAY, T22_TRAINING_BLOCKS_OVERLAY];
    assert.equal(new Set(reviewedUi.map(x => x.path)).size, 3);
    for (const entry of reviewedUi) {
      assert.ok(!permittedStageOnly.has(entry.path), "UI file was modified by a Stage guard");
      const stageBytes = await readFile(join(stageRoot, entry.path));
      const prodBytes = await readFile(join(prodRoot, entry.path));
      assert.equal(gitBlob(stageBytes), entry.reviewedBlob, "Stage reviewed UI hash changed: " + entry.path);
      assert.equal(gitBlob(prodBytes), entry.reviewedBlob, "Production reviewed UI hash changed: " + entry.path);
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
