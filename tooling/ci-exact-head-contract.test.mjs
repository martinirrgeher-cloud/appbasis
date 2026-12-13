import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const EXPECTED_EXACT_HEAD_REF =
  "ref: ${{ github.event_name == 'pull_request' && github.event.pull_request.head.sha || github.sha }}";

test("CI checks out the exact PR head in every active checkout step", async () => {
  const workflow = await readFile(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8");
  const checkoutCount = [...workflow.matchAll(/uses: actions\/checkout@/gu)].length;
  const exactHeadCount = workflow.split(EXPECTED_EXACT_HEAD_REF).length - 1;

  assert.equal(checkoutCount, 2); // Only Quality and PostgreSQL E2E perform checkouts.
  assert.equal(exactHeadCount, checkoutCount);
  assert.equal(workflow.includes("github.event.pull_request.head.sha"), true);
  // Eight old source-branch-specific build jobs + three T11 branch-only
  // steps were never part of main CI and are no longer legitimate release gates.
  assert.doesNotMatch(workflow,/^  t(?:11|13|14|15|16|17|18|19)-isolated-/m);
  assert.doesNotMatch(workflow,/github\.head_ref\s*==\s*'fix\/ulc-t11-documentation-manual-group-scope-20261203'/);
  for(const name of ["PR scope","Quality gate","Identity PostgreSQL E2E"]){
    assert.ok(workflow.includes("name: "+name));
  }
  for(const command of ["pnpm run verify:repo","pnpm run typecheck",
    "pnpm run test","pnpm run build",
    "pnpm --filter @appbasis/app-ulc-linz test:postgres"]){
    assert.ok(workflow.includes(command), "required CI command must remain: "+command);
  }
});

test("B43: deduplicated Preview tests remain mandatory in the full Quality Gate", async () => {
  const [workflow, root, m3, tasks] = await Promise.all([
    readFile(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8"),
    readFile(new URL("../package.json", import.meta.url), "utf8"),
    readFile(new URL("../apps/m3-preview/package.json", import.meta.url), "utf8"),
    readFile(new URL("../apps/tasks-minimal/package.json", import.meta.url), "utf8"),
  ]);
  const scripts = JSON.parse(root).scripts;
  assert.match(workflow, /run: pnpm run verify:repo/);
  assert.match(workflow, /run: pnpm run test/);
  assert.equal(scripts.test, "pnpm -r --if-present test");
  assert.match(JSON.parse(m3).scripts.test, /\.\/test\/preview-worker\.test\.ts/);
  assert.match(JSON.parse(tasks).scripts.test, /\.\/tooling\/apply-generated-preview-migrations\.test\.mjs/);
  assert.doesNotMatch(scripts["verify:generated-preview-smoke"], /@appbasis\/app-m3-preview exec vitest run \.\/test\/preview-worker\.test\.ts/);
  assert.doesNotMatch(scripts["verify:generated-preview-migrations"], /\.\/apps\/tasks-minimal\/tooling\/apply-generated-preview-migrations\.test\.mjs/);
});
