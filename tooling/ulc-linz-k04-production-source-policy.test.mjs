import test from "node:test";
import assert from "node:assert/strict";
import {existsSync, readFileSync} from "node:fs";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";

const ROOT = resolve(fileURLToPath(new URL("../", import.meta.url)));
const path = relative => resolve(ROOT, relative);
const read = relative => readFileSync(path(relative), "utf8");

// The historical K04 releases were already permanently disabled by
// their own job-level false guards. Absence from current main is
// stronger than keeping dangerous manual-dispatch menu entries.
const RETIRED = Object.freeze([
  ".github/workflows/ulc-linz-k04-canonical-production-release.yml",
  ".github/workflows/ulc-linz-k04-canonical-production-recovery.yml",
]);

test("B16: retired K04 Production and Recovery workflows cannot be dispatched on main", () => {
  for (const obsolete of RETIRED) {
    assert.equal(existsSync(path(obsolete)), false,
      "obsolete manual Production/Recovery workflow must remain absent: " + obsolete);
  }
});

test("B16: the current V2 Production-only workflow is still protected and independent", () => {
  const source = read(".github/workflows/ulc-linz-production-only-release.yml");
  assert.match(source, /^on:\n  workflow_dispatch:/m);
  assert.doesNotMatch(source, /^  (?:push|schedule|pull_request|workflow_run):/m);
  assert.match(source, /github\.ref == 'refs\/heads\/main'/);
  assert.match(source, /GITHUB_RUN_ATTEMPT" = "1"/);
  assert.match(source, /environment: m4-dr/);
  assert.doesNotMatch(source, /ULC-PRODUCTION-ONLY-APPROVED/);
  assert.match(source, /^  production-only-worker:\n    if: .*ULC-AP18-RECOVERY-APPROVED.*ULC-V28-MIGRATION-APPROVED/m);
  assert.match(source, /^  n4-pilot-preparation:\n    if: .*ULC-N4-RELEASE-PREPARE/m);
  assert.match(source, /^  n4-release-signing:\n    if: .*ULC-N4-RELEASE-SIGN/m);
  assert.match(source, /^  n4-production-apply:\n    if: .*ULC-N4-RELEASE-APPLY/m);
  const prepare=source.split("  n4-pilot-preparation:\n")[1].split("  n4-signing-pilot:\n")[0];
  const apply=source.split("  n4-production-apply:\n")[1];
  assert.match(apply, /n46-apply-inputs[\s\S]*release\.mjs upload[\s\S]*release\.mjs deploy[\s\S]*release\.mjs record[\s\S]*n46-publish-receipt/);
  assert.match(source, /ULC_RELEASE_V2_PLAN: "1"/);
  assert.match(prepare, /^\s+node tooling\/ulc-linz-production-only-release\.mjs preflight$/m);
  assert.match(apply, /run: node tooling\/ulc-linz-production-only-release\.mjs upload/);
  assert.match(apply, /run: node tooling\/ulc-linz-production-only-release\.mjs deploy/);
  assert.doesNotMatch(source, /ulc-linz-k04-production-release\.mjs/);
});

test("B16: mandatory encrypted EU-R2 backup and source gates remain available", () => {
  const backup = read(".github/workflows/ulc-linz-k2-encrypted-backup.yml");
  assert.match(backup, /^  schedule:\n    - cron:/m);
  assert.match(backup, /workflow_dispatch:/);
  const policy = read(".github/workflows/ulc-linz-production-only-source-policy.yml");
  assert.match(policy, /^  pull_request:/m);
  assert.match(policy, /^  push:/m);
  const risk = read(".github/workflows/appbasis-release-v2-policy.yml");
  assert.match(risk, /risk classification \(READ ONLY\)/);
  assert.match(risk, /deploymentAuthorized==false/);
});
