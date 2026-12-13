import assert from "node:assert/strict";
import {existsSync, readFileSync} from "node:fs";
import test from "node:test";

const ROOT = new URL("../", import.meta.url);
const source = path => readFileSync(new URL(path, ROOT), "utf8");

const retired = [
  ".github/workflows/m3-preview-execution-readiness.yml",
  "tooling/m3-preview-execution-readiness.mjs",
  "tooling/m3-preview-execution-readiness.test.mjs",
  "tooling/m3-preview-execution-readiness-workflow.test.mjs"
];
const preserved = [
  ".github/workflows/m3-preview-deploy.yml",
  ".github/workflows/m3-preview-migrate.yml",
  ".github/workflows/m3-preview-worker-bootstrap.yml",
  ".github/workflows/m3-preview-initial-version.yml",
  ".github/workflows/m3-preview-hyperdrive-bootstrap.yml",
  ".github/workflows/m3-preview-root-admin-bootstrap.yml",
  ".github/workflows/m3-preview-smoke-principals-bootstrap.yml",
  ".github/workflows/m3-preview-post-deploy-acceptance.yml",
  "apps/m3-preview/tooling/verify-preview-schema.mjs",
  "apps/m3-preview/tooling/bootstrap-root-admin.mjs",
  "apps/m3-preview/tooling/bootstrap-smoke-principals.test.mjs",
  "tooling/m3-preview-hyperdrive.test.mjs",
  "tooling/m3-preview-acceptance-smoke.test.mjs",
  "tooling/m3-preview-deployment-contract.test.mjs",
  "tooling/m3-preview-operational-workflow.test.mjs"
];
const mandatoryContracts = [
  "tooling/m3-preview-hyperdrive-bootstrap.test.mjs",
  "tooling/m3-preview-worker-bootstrap-workflow.test.mjs",
  "tooling/m3-preview-initial-version-workflow.test.mjs",
  "tooling/m3-preview-deployment-contract.test.mjs",
  "apps/m3-preview/tooling/bootstrap-root-admin.test.mjs",
  "apps/m3-preview/tooling/bootstrap-smoke-principals.test.mjs",
  "tooling/m3-preview-acceptance-smoke.test.mjs",
  "tooling/m3-preview-operational-workflow.test.mjs"
];

test("B32.5C: historical manual M3 readiness wrapper and exclusive code stay retired", () => {
  for(const path of retired) assert.equal(existsSync(new URL(path, ROOT)), false, "retired preflight was reintroduced: " + path);
  const ci=source(".github/workflows/ci.yml");
  assert.ok(ci.includes("./tooling/m3-preview-readiness-retirement.test.mjs"));
  assert.ok(!ci.includes("./tooling/m3-preview-execution-readiness.test.mjs"));
  assert.ok(!ci.includes("./tooling/m3-preview-execution-readiness-workflow.test.mjs"));
});

test("B32.5C: independent M3 preview provisioning, deployment and recovery entrypoints survive", () => {
  for(const path of preserved) assert.equal(existsSync(new URL(path, ROOT)), true, "protected M3 path missing: " + path);
  for(const path of preserved.filter(p=>p.startsWith(".github/workflows/"))){
    const yml=source(path);
    assert.match(yml, /workflow_dispatch:/, "M3 operator lost manual dispatch: " + path);
    assert.match(yml, /environment: m3-preview/, "M3 operator lost protected environment: " + path);
  }
  const deploy=source(".github/workflows/m3-preview-deploy.yml");
  assert.match(deploy, /Verify m3-preview database schema before provider changes/);
  assert.match(deploy, /Resolve and verify dedicated m3-preview Hyperdrive/);
  assert.match(deploy, /Verify m3-preview authenticated permission and tasks acceptance/);
  const pkg=JSON.parse(source("package.json"));
  const verify=pkg.scripts["verify:generated-preview-deploy"];
  assert.equal(typeof verify, "string");
  for(const contract of mandatoryContracts) assert.ok(verify.includes("./"+contract), "M3 security/acceptance suite missing: "+contract);
  assert.ok(pkg.scripts["verify:repo"].includes("verify:generated-preview-deploy"));
});
