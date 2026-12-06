import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

const filename=new URL("../.github/workflows/ulc-linz-t30-backend-candidate-offline.yml",import.meta.url);
const workflow=await readFile(filename,"utf8");

test("T30 is provider-free even in workflow_dispatch, pull_request and main push",()=>{
  assert.match(workflow,/name: ULC Linz T30 - T29 protected backend candidate \(OFFLINE\)/);
  assert.match(workflow,/^on:\s*$/m);
  assert.match(workflow,/^  pull_request:\s*$/m);
  assert.match(workflow,/^  push:\s*$/m);
  assert.match(workflow,/^  workflow_dispatch:\s*$/m);
  assert.match(workflow,/^permissions:\n  contents: read\s*$/m);
  assert.match(workflow,/test "\$CONFIRMATION" = CHECK-ULC-T30-OFFLINE/);
  assert.match(workflow,/test "\$GITHUB_REF" = refs\/heads\/main/);
  assert.match(workflow,/test "\$EXPECTED_HEAD_SHA" = "\$GITHUB_SHA"/);
  assert.match(workflow,/test "\$GITHUB_RUN_ATTEMPT" = 1/);
  assert.doesNotMatch(workflow,/\$\{\{\s*secrets\./);
  assert.doesNotMatch(workflow,/\bCLOUDFLARE_API_TOKEN\b|\bDATABASE_URL\b|\bGH_TOKEN\b/);
  assert.doesNotMatch(workflow,/^\s+(?:curl|psql|wrangler|npx wrangler|pnpm exec wrangler|gh workflow run)\b/m);
  assert.doesNotMatch(workflow,/^\s+(?:ALTER|CREATE|INSERT|DELETE|UPDATE|DROP|TRUNCATE)\s+(?:TABLE|FROM|INTO|public\.)/mi);
  assert.doesNotMatch(workflow,/actions:\s*write|contents:\s*write|deployments:\s*write/);
});

test("T30 uses exact protected T29 construction and tests BOTH reconstructed worktrees",()=>{
  assert.match(workflow,/assembleUlcT29DualFeature\(\{keepBuild:true\}\)/);
  assert.match(workflow,/p\.changedSourceBlobs!==14\|\|p\.newSourceBlobs!==2/);
  assert.match(workflow,/p\.stageOnlyGuardsVerified!==4/);
  assert.match(workflow,/p\.wholeSourceParity!==true/);
  assert.match(workflow,/p\.databaseMigrations!==0\|\|p\.deployApproved!==false/);
  assert.match(workflow,/p\.requiresSeparateStageDbGo!==true/);
  assert.match(workflow,/p\.requiresSeparateProdDbGo!==true/);
  assert.match(workflow,/p\.requiresNewBackendReleasePipeline!==true/);
  assert.match(workflow,/for kind in stageRoot productionRoot; do/);
  assert.match(workflow,/node "\$GITHUB_WORKSPACE\/tooling\/ulc-linz-t30-test-fixture\.mjs" "\$root"/);
  assert.match(workflow,/pnpm install --frozen-lockfile/);
  assert.match(workflow,/pnpm --filter @appbasis\/app-ulc-linz typecheck/);
  assert.match(workflow,/pnpm --filter @appbasis\/training-documentation typecheck/);
  for(const name of [
    "exercise-catalog-options",
    "exercise-catalog-service",
    "exercise-catalog-ui",
    "exercise-catalog-runtime",
    "training-plans-ui",
    "permission-independent-signout-ui",
    "production-protected",
    "worker",
  ]) assert.match(workflow,new RegExp("test/"+name+"\\.test\\.ts"));
});

test("T30 cleans only owned isolated worktrees on success and all failures",()=>{
  assert.match(workflow,/await writeFile\(join\(process\.env\.RUNNER_TEMP,"t30-owned\.json"\)/);
  assert.match(workflow,/\{flag:"wx",mode:0o600\}/);
  assert.match(workflow,/if\(!stored\)await cleanupUlcT29DualBuild\(p\)/);
  assert.match(workflow,/name: Remove both owned candidate worktrees also on failure\n        if: always\(\)/);
  assert.match(workflow,/await cleanupUlcT29DualBuild\(JSON\.parse\(await readFile\(f,"utf8"\)\)\)/);
  assert.match(workflow,/await rm\(f\)/);
  assert.match(workflow,/\n          NODE\n          fi\n/);
  assert.match(workflow,/No Cloudflare, Neon, DB mutation, Worker upload or traffic action/);
  assert.match(workflow,/Protected backend\+schema Stage release and operator GO remain separate/);
});
