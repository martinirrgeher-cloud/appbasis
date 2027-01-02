import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {RELEASE_WORKFLOW} from "./ulc-linz-t52-stage-only-release.mjs";

const source=path=>readFile(new URL("../"+path,import.meta.url),"utf8");
test("T52 historical runner retains fail-closed stage, production and evidence fences",async()=>{
  const release=await source("tooling/ulc-linz-t52-stage-only-release.mjs");
  const production=await source(".github/workflows/ulc-linz-production-only-release.yml");
  assert.equal(RELEASE_WORKFLOW,"ulc-linz-t52-stage-only-release.yml");
  assert.match(release,/recordT52StageOnlyEvidence/);
  // Protect both initial read-only preflight and the last fence immediately
  // before the single permitted Stage mutation. No second T52 publication.
  assert.match(release,/assertNoPriorT52StageOnlyEvidence/);
  assert.equal((release.match(/await requireNoPriorT52Publication\(\)/g)||[]).length,2);
  assert.match(release,/async function preflight\(\)\{[\s\S]*?await requireNoPriorT52Publication\(\);/);
  assert.match(release,/async function fence\(\)\{[\s\S]*?await requireNoPriorT52Publication\(\);/);
  assert.match(release,/assembleT52IndividualSets\(\{keepBuild:true\}\)/);
  assert.match(release,/set_details_column_count===1/);
  assert.match(release,/set_details_check_count===1/);
  assert.match(release,/row\?\.set_read===true/);
  assert.match(release,/previousRecord\(\)/);
  assert.match(release,/await deployment\(PROD\)===old\.prod/);
  assert.match(release,/T52_MARKER/);
  assert.match(release,/--experimental-provision=false/);
  assert.match(release,/--experimental-auto-create=false/);
  assert.doesNotMatch(release,/CLOUDFLARE_API_WRITE_TOKEN|sql_statements|UPDATE appbasis_training_plan|CREATE ROLE/);
  assert.match(production,/production-only-worker:/);
  assert.doesNotMatch(production,/ULC-PRODUCTION-ONLY-APPROVED/);
  // Historical Stage provenance must not reopen an unsigned normal Production dispatch.
  const legacy=production.split("  production-only-worker:\n")[1].split("  n4-pilot-preparation:\n")[0];
  assert.match(legacy,/^    if: .*ULC-AP18-RECOVERY-APPROVED.*ULC-V28-MIGRATION-APPROVED/m);
  assert.match(production,/^  n4-pilot-preparation:\n    if: .*ULC-N4-RELEASE-PREPARE/m);
  assert.match(production,/^  n4-release-signing:\n    if: .*ULC-N4-RELEASE-SIGN/m);
  assert.match(production,/^  n4-production-apply:\n    if: .*ULC-N4-RELEASE-APPLY/m);
  assert.match(production,/environment: m4-dr/);
});
