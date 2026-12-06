import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, realpath, rm, symlink } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { assembleUlcT23Source } from "./ulc-linz-t23-production-release.mjs";
import { STAGE_ONLY_PATCHES } from "./ulc-linz-t19-stage-release.mjs";
import { T23_LIVE_RELEASE_SHA } from "./ulc-linz-t27-next-production-state.mjs";
import {
  t28GitBlob,
  validateUlcT28Recipe,
  assembleUlcT28DualCandidate,
  cleanupUlcT28DualBuild,
} from "./ulc-linz-t28-dual-source-candidate.mjs";

const UI = "apps/ulc-linz/worker/training-blocks-ui.ts";
const FROM = 'class="training-block-filter-search"';
const TO = 'class="training-block-filter-search t28-offline-fixture" data-t28="$$ $&"';
const RELEASE_SHA = "f".repeat(40);

function worktreeRegistrations() {
  const cmd=spawnSync("git",["worktree","list","--porcelain"],{
    cwd:process.cwd(),encoding:"utf8",
  });
  assert.equal(cmd.status,0,"Git worktree inventory must be available");
  assert.ifError(cmd.error);
  return new Set(cmd.stdout.split("\n")
    .filter(x=>x.startsWith("worktree ")).map(x=>x.slice(9)));
}

let futureRecipe;
async function reviewedFixture() {
  if (futureRecipe) return futureRecipe;
  const root=await realpath(await mkdtemp(join(tmpdir(),"ulc-t28-synthetic-review-")));
  try {
    await assembleUlcT23Source(join(root, "production"));
    const bytes=await readFile(join(root,"production",UI));
    const input=bytes.toString("utf8");
    assert.equal(input.split(FROM).length,2,"test anchor exists exactly once in T23");
    futureRecipe={
      featureId:"ulc-t28-synthetic-ui-fixture",
      baseReleaseSha:T23_LIVE_RELEASE_SHA,
      releaseSha:RELEASE_SHA,
      uiPatches:[{
        path:UI,
        beforeBlob:t28GitBlob(bytes),
        afterBlob:t28GitBlob(input.replace(FROM,()=>TO)),
        replacements:[[FROM,TO]],
      }],
    };
    return futureRecipe;
  } finally {
    const path=join(root,"production");
    if (worktreeRegistrations().has(path)) {
      const result=spawnSync("git",["worktree","remove","--force",path],{
        cwd:process.cwd(),encoding:"utf8",
      });
      assert.equal(result.status,0,"synthetic T23 fixture must unregister its worktree");
    }
    await rm(root,{recursive:true,force:true});
    assert.ok(!worktreeRegistrations().has(path),"synthetic T23 fixture Git registration leaked");
  }
}

test("T28 invalid recipes fail closed before any source checkout", async () => {
  const valid=await reviewedFixture();
  const invalid=[
    x=>x.featureId="../system",
    x=>x.featureId="",
    x=>x.baseReleaseSha="95c2d9bfdba0ef79683f084acd30498e62cf2211",
    x=>x.baseReleaseSha="0".repeat(40),
    x=>x.releaseSha=T23_LIVE_RELEASE_SHA,
    x=>x.releaseSha="bad",
    x=>x.uiPatches=[],
    x=>x.uiPatches=[...x.uiPatches,...x.uiPatches],
    x=>x.uiPatches[0].path="../worker/production-protected.ts",
    x=>x.uiPatches[0].path="apps/ulc-linz/worker/registration-calendar-activation.ts",
    x=>x.uiPatches[0].path="apps/ulc-linz/worker/user-admin-ui.ts/../../production-protected.ts",
    x=>x.uiPatches[0].beforeBlob=x.uiPatches[0].afterBlob,
    x=>x.uiPatches[0].beforeBlob="bad",
    x=>x.uiPatches[0].replacements=[],
    x=>x.uiPatches[0].replacements=[[FROM,FROM]],
    x=>x.uiPatches[0].replacements=[[FROM,TO],[FROM,TO]],
    x=>x.uiPatches[0].replacements=[["",TO]],
    x=>x.uiPatches[0].replacements=[[FROM,""]],
    x=>x.uiPatches[0].replacements=[[FROM,"x\0bad"]],
  ];
  for (const mutate of invalid) {
    const bad=structuredClone(valid);
    mutate(bad);
    assert.throws(()=>validateUlcT28Recipe(bad));
  }
  assert.throws(()=>validateUlcT28Recipe(null));
  assert.deepEqual(
    [validateUlcT28Recipe(valid).files,validateUlcT28Recipe(valid).replacements],
    [1,1]
  );
});

test("T28 builds both full protected workers from immutable T23, changes ONLY reviewed candidate UI and four Stage-only guards", async () => {
  const recipe=await reviewedFixture();
  const before=worktreeRegistrations();
  const build=await assembleUlcT28DualCandidate(recipe,{keepBuild:true});
  assert.ok(worktreeRegistrations().has(build.stageRoot));
  assert.ok(worktreeRegistrations().has(build.productionRoot));
  try {
    assert.equal(build.baseReleaseSha,T23_LIVE_RELEASE_SHA);
    assert.equal(build.featureId,recipe.featureId);
    assert.equal(build.files,1);
    assert.equal(build.replacements,1);
    assert.equal(build.reviewedStageOnlyGuards,4);
    assert.equal(build.reviewedT20T21T22UiOverlays,3);
    assert.equal(build.productionStageOnlyGuards,0);
    assert.equal(build.databaseMigrations,0);
    assert.equal(build.sourceInventoriesIdentical,true);
    assert.equal(build.deployApproved,false);
    assert.equal(build.requiresSeparateProductionGo,true);
    assert.equal(build.requiresStageProviderPreflight,true);
    assert.equal(build.targetStageWorker,"appbasis-ulc-linz");
    assert.equal(build.targetProductionWorker,"appbasis-ulc-linz-production");
    assert.deepEqual(build.actualUiPatches.map(p=>p.path),[UI]);

    const stage=await readFile(join(build.stageRoot,UI));
    const prod=await readFile(join(build.productionRoot,UI));
    assert.deepEqual(stage,prod);
    assert.equal(t28GitBlob(stage),recipe.uiPatches[0].afterBlob);
    assert.ok(stage.toString("utf8").includes(TO));
    assert.ok(stage.toString("utf8").includes('data-t28="$$ $&"'));
    assert.ok(TO.includes("$$") && TO.includes("$&"),"test must catch String.replace template expansion");
    assert.ok(!stage.toString("utf8").includes(FROM));

    for(const guard of STAGE_ONLY_PATCHES){
      const ps=await readFile(join(build.stageRoot,guard.path));
      const pp=await readFile(join(build.productionRoot,guard.path));
      assert.equal(t28GitBlob(pp),guard.originalBlob);
      let expected=pp.toString("utf8");
      for(const [from,to] of guard.replacements){
        assert.equal(expected.split(from).length,2);
        expected=expected.replace(from,to);
      }
      assert.equal(ps.toString("utf8"),expected);
      assert.notDeepEqual(ps,pp);
    }
  } finally {
    await cleanupUlcT28DualBuild(build);
    assert.deepEqual(worktreeRegistrations(),before,
      "test build must delete BOTH Git registrations as well as temp directories");
  }
});

test("T28 denies unreviewed output hash / duplicated replacement anchor and removes failed isolated builds", async () => {
  const before=worktreeRegistrations();
  const wrongHash=structuredClone(await reviewedFixture());
  wrongHash.uiPatches[0].afterBlob="0".repeat(40);
  await assert.rejects(assembleUlcT28DualCandidate(wrongHash),
    /candidate reviewed result hash mismatch/);
  const wrongBefore=structuredClone(await reviewedFixture());
  wrongBefore.uiPatches[0].beforeBlob="1".repeat(40);
  await assert.rejects(assembleUlcT28DualCandidate(wrongBefore),
    /candidate patch baseline hash mismatch/);
  const absentAnchor=structuredClone(await reviewedFixture());
  absentAnchor.uiPatches[0].replacements=[["not found in production source",TO]];
  await assert.rejects(assembleUlcT28DualCandidate(absentAnchor),
    /patch input anchor missing or repeated/);
  assert.deepEqual(worktreeRegistrations(),before,
    "error/rollback must unregister both temporary Git worktrees");
});

test("T28 normal auto-cleanup unregisters both Git worktrees; arbitrary cleanup paths are refused", async () => {
  const before=worktreeRegistrations();
  const result=await assembleUlcT28DualCandidate(await reviewedFixture());
  assert.equal(result.sourceInventoriesIdentical,true);
  assert.ok(!("buildRoot" in result));
  assert.deepEqual(worktreeRegistrations(),before);
  await assert.rejects(cleanupUlcT28DualBuild({
    buildRoot:process.cwd(),
    stageRoot:join(process.cwd(),"preview"),
    productionRoot:join(process.cwd(),"production")
  }),/cleanup target is not an owned isolated T28 build/);
});

test("T28 Git worktree cleanup resolves symlinked TMPDIR aliases without leaking registrations", async () => {
  const recipe=await reviewedFixture(); // Cache original reviewed source before changing TMPDIR.
  const baseline=worktreeRegistrations();
  const outer=await realpath(await mkdtemp(join(tmpdir(),"ulc-t28-symlink-root-")));
  const physical=join(outer,"physical");
  const alias=join(outer,"temp-alias");
  await mkdir(physical);
  await symlink(physical,alias,"dir");
  const previous=process.env.TMPDIR;
  process.env.TMPDIR=alias;
  let kept;
  try {
    assert.equal(await realpath(tmpdir()),physical);
    kept=await assembleUlcT28DualCandidate(recipe,{keepBuild:true});
    assert.ok(kept.buildRoot.startsWith(physical+"/"),
      "build paths must use canonical physical temp directory");
    const names=worktreeRegistrations();
    assert.ok(names.has(kept.stageRoot));
    assert.ok(names.has(kept.productionRoot));
    await cleanupUlcT28DualBuild(kept);
    kept=null;
    assert.deepEqual(worktreeRegistrations(),baseline,
      "symlink TMPDIR worktree registrations must be fully removed");

    // Also cover default success cleanup under the same symlink alias.
    const auto=await assembleUlcT28DualCandidate(recipe);
    assert.equal(auto.sourceInventoriesIdentical,true);
    assert.deepEqual(worktreeRegistrations(),baseline,
      "automatic symlink TMPDIR cleanup must leave Git metadata unchanged");
  } finally {
    if (kept) await cleanupUlcT28DualBuild(kept);
    if (previous===undefined) delete process.env.TMPDIR;
    else process.env.TMPDIR=previous;
    await rm(outer,{recursive:true,force:true});
  }
});

test("T28 itself has no network/provider/SQL/permission mutations",()=>{
  const text=readFileSync(new URL("./ulc-linz-t28-dual-source-candidate.mjs", import.meta.url),"utf8");
  assert.doesNotMatch(text, /\b(?:fetch|curl|wrangler|neonctl|psql)\s*\(/i);
  assert.doesNotMatch(text, /\b(?:INSERT INTO|UPDATE public\.|DELETE FROM|TRUNCATE|ALTER TABLE|GRANT|REVOKE)\b/i);
  assert.match(text, /assembleUlcT19StageSource\(/);
  assert.match(text, /assembleUlcT23Source\(/);
  assert.match(text, /sourceInventoriesIdentical:true/);
  assert.match(text, /deployApproved:false/);
});

