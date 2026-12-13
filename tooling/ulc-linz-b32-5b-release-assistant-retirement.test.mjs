import test from "node:test";
import assert from "node:assert/strict";
import {existsSync, readFileSync} from "node:fs";

const ROOT = new URL("../", import.meta.url);
const source = path => readFileSync(new URL(path, ROOT), "utf8");

test("B32.5B: the obsolete eight-step M6 release assistant stays retired", () => {
  for(const path of [".github/workflows/ulc-linz-release-assistant.yml","tooling/ulc-linz-release-assistant.mjs","tooling/ulc-linz-release-assistant.test.mjs"]){
    assert.equal(existsSync(new URL(path, ROOT)), false, "retired approval entrypoint or its historical helper returned: " + path);
  }
  const ci = source(".github/workflows/ci.yml");
  assert.ok(ci.includes("./tooling/ulc-linz-b32-5b-release-assistant-retirement.test.mjs"));
  assert.ok(!ci.includes("./tooling/ulc-linz-release-assistant.test.mjs"));
});

test("B32.5B: protected release, source, Stage, rollback, M6 and K2 recovery operators survive", () => {
  for(const path of [".github/workflows/ulc-linz-production-only-release.yml",".github/workflows/ulc-linz-production-only-source-policy.yml",".github/workflows/ulc-linz-stage-worker-update.yml",".github/workflows/ulc-linz-t23-production-rollback.yml",".github/workflows/m6-ulc-production-pilot-ingress-deactivation.yml",".github/workflows/ulc-linz-k2-encrypted-backup.yml",".github/workflows/ulc-linz-k2-isolated-restore.yml",".github/workflows/ulc-linz-k2-offline-restore.yml"]){
    assert.equal(existsSync(new URL(path, ROOT)), true, "retained protected workflow absent: " + path);
  }
  const release = source(".github/workflows/ulc-linz-production-only-release.yml");
  assert.match(release, /workflow_dispatch:/);
  assert.match(release, /ULC-PRODUCTION-ONLY-APPROVED/);
  assert.match(release, /refs\/heads\/main/);
  assert.match(release, /GITHUB_RUN_ATTEMPT/);
  assert.match(release, /environment: m4-dr/);
  const stage = source(".github/workflows/ulc-linz-stage-worker-update.yml");
  assert.match(stage, /workflow_dispatch:/);
  const rollback = source(".github/workflows/ulc-linz-t23-production-rollback.yml");
  assert.match(rollback, /workflow_dispatch:/);
});
