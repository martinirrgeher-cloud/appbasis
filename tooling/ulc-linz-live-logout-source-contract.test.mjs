import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const workflow = readFileSync(
  new URL("../.github/workflows/ulc-linz-live-logout-hotfix.yml", import.meta.url),
  "utf8",
);
const ci = readFileSync(
  new URL("../.github/workflows/ci.yml", import.meta.url),
  "utf8",
);

test("the full PR quality gate executes the actual live deploy preflight tests", () => {
  assert.match(ci, /Verify ULC live logout hotfix preflight before any manual deploy/);
  assert.match(ci, /node --test \.\/tooling\/ulc-linz-live-logout-hotfix\.test\.mjs \.\/tooling\/ulc-linz-live-logout-source-contract\.test\.mjs/);
  assert.match(workflow, /\.github\/workflows\/ci\.yml\)/);
});

test("live hotfix builds from pinned current production baseline, not newer unreleased main runtime", () => {
  assert.match(workflow, /git worktree add --detach "\$build_root" "\$PREVIOUS_SHA"/);
  assert.match(workflow, /install -m 0644 apps\/ulc-linz\/worker\/ui\.ts "\$build_root\/apps\/ulc-linz\/worker\/ui\.ts"/);
  assert.match(workflow, /git -C "\$build_root" diff --name-only/);
  assert.match(workflow, /BUILD_ROOT=%s/);
  assert.match(workflow, /cd "\$BUILD_ROOT"/);
  assert.match(workflow, /cd "\$BUILD_ROOT\/apps\/reference"/);
  assert.ok(workflow.includes("pnpm --filter @appbasis/app-ulc-linz exec vitest run ./test/permission-independent-signout-ui.test.ts"));
  assert.doesNotMatch(workflow, /git diff --name-only "\$PREVIOUS_SHA" "\$GITHUB_SHA"/);
});

test("reviewed logout UI must remain byte-identical and unrelated changes cannot enter deployment branch", () => {
  assert.match(workflow, /git diff --exit-code "\$HOTFIX_SHA" "\$GITHUB_SHA" -- apps\/ulc-linz\/worker\/ui\.ts/);
  assert.match(workflow, /git diff --name-only "\$HOTFIX_SHA" "\$GITHUB_SHA"/);
  assert.match(workflow, /Unexpected source change after approved logout patch/);
  assert.match(workflow, /Unexpected tracked source change in isolated deployment tree/);
  assert.match(workflow, /Unexpected new source in isolated deployment tree/);
});

test("hotfix preserves existing live endpoint and checks target before and after deploying", () => {
  assert.match(workflow, /config\.workers_dev=true/);
  assert.match(workflow, /config\.preview_urls !== false/);
  assert.match(workflow, /config\.keep_vars !== true/);
  assert.match(workflow, /ulc-linz-live-logout-hotfix\.mjs preflight/);
  assert.match(workflow, /ulc-linz-live-logout-hotfix\.mjs uploaded/);
  assert.match(workflow, /ulc-linz-live-logout-hotfix\.mjs deployed/);
  assert.match(workflow, /wrangler versions deploy "\$NEW_VERSION@100%"/);
  assert.match(workflow, /test "\$GITHUB_RUN_ATTEMPT" = 1/);
});


test("Wrangler write calls use the protected scoped deploy token, not the read-only token", () => {
  const upload = workflow.split("      - name: Upload only one new version without deploying it")[1]
    ?.split("      - name: Confirm upload did not change live traffic or pilot access")[0];
  const deploy = workflow.split("      - name: Deploy ONLY the just-uploaded checked version to 100 percent")[1]
    ?.split("      - name: Independently verify live Worker")[0];
  assert.ok(upload, "upload step is present");
  assert.ok(deploy, "deploy step is present");
  assert.ok(upload.includes('CLOUDFLARE_API_TOKEN="$CLOUDFLARE_API_WRITE_TOKEN" pnpm exec wrangler versions upload'));
  assert.ok(upload.includes('WRANGLER_OUTPUT_FILE_PATH="$output_file" CLOUDFLARE_API_TOKEN="$CLOUDFLARE_API_WRITE_TOKEN"'));
  assert.ok(deploy.includes('CLOUDFLARE_API_TOKEN="$CLOUDFLARE_API_WRITE_TOKEN" pnpm exec wrangler versions deploy'));
  const preflight = workflow.split("      - name: Read existing live Cloudflare state only")[1]
    ?.split("      - name: Require exactly the approved live baseline")[0];
  assert.ok(preflight?.includes('Authorization: Bearer $CLOUDFLARE_API_TOKEN'), "read-only token remains separate");
});
