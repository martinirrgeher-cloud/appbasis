import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

const file=new URL("../.github/workflows/ulc-linz-t31-stage-bridge-offline.yml",import.meta.url);
const workflow=await readFile(file,"utf8");
const source=await readFile(new URL("./ulc-linz-t31-stage-bridge.mjs",import.meta.url),"utf8");

test("T31 bridge workflow has NO deploy or provider permission on ANY trigger",()=>{
  assert.match(workflow,/^on:\s*$/m);
  assert.match(workflow,/^  pull_request:\s*$/m);
  assert.match(workflow,/^  push:\s*$/m);
  assert.match(workflow,/^  workflow_dispatch:\s*$/m);
  assert.match(workflow,/^permissions:\n  contents: read\s*$/m);
  assert.match(workflow,/test "\$CONFIRMATION" = CHECK-ULC-T31-BRIDGE-OFFLINE/);
  assert.match(workflow,/test "\$GITHUB_REF" = refs\/heads\/main/);
  assert.match(workflow,/test "\$GITHUB_RUN_ATTEMPT" = 1/);
  assert.match(workflow,/test "\$EXPECTED_HEAD_SHA" = "\$GITHUB_SHA"/);
  assert.doesNotMatch(workflow,/\$\{\{\s*secrets\./);
  assert.doesNotMatch(workflow,/\bCLOUDFLARE_API_TOKEN\b|\bDATABASE_URL\b|\bGH_TOKEN\b/);
  assert.doesNotMatch(workflow,/^\s+(?:curl|psql|wrangler|npx wrangler|pnpm exec wrangler|gh workflow run)\b/m);
  assert.doesNotMatch(workflow,/actions:\s*write|contents:\s*write|deployments:\s*write/);
  assert.doesNotMatch(workflow,/^\s+(?:ALTER|CREATE|INSERT|DELETE|UPDATE|DROP|TRUNCATE)\s+(?:TABLE|FROM|INTO|public\.)/mi);
});

test("T31 bridge retains signed historical T22, three guards and four Stage protections",()=>{
  assert.match(source,/assembleUlcT19StageSource\(bridgeRoot\)/);
  assert.match(source,/assembleUlcT29DualFeature\(\{keepBuild:true\}\)/);
  assert.match(source,/manifest\.changedFiles\?\.length===14/);
  assert.match(source,/manifest\.newFiles\?\.length===2/);
  assert.match(source,/STAGE_ONLY_PATCHES\.length===4/);
  assert.match(source,/assert\.deepEqual\(difference,\[\.\.\.ALLOWED,CATALOG_MAINTENANCE\.path\]\.sort\(\)/);
  assert.match(source,/T29 Stage-after blob differs from manifest/);
  assert.match(source,/T31 changed source outside three signed Stage guards and maintenance gate/);
  assert.match(source,/CATALOG_MAINTENANCE\.beforeBlob/);
  assert.match(source,/CATALOG_MAINTENANCE\.afterBlob/);
  assert.match(source,/catalogWritesBlockedDuringBridge:true/);
  assert.match(source,/bridge may not activate options before migration/);
  assert.match(source,/await cleanupUlcT29DualBuild\(t29\)/);
  assert.match(source,/cleanupT31StageBridge\(\{buildRoot,bridgeRoot\}\)/);
  assert.match(workflow,/assembleT31StageBridge\(\{keepBuild:true\}\)/);
  assert.match(workflow,/p\.catalogWritesBlockedDuringBridge!==true/);
  assert.match(workflow,/p\.sourceFilesChanged!==4/);
  assert.ok(workflow.includes("--testNamePattern='^(?!.*(E6F[123]|[cC]atalog|[mM]edia)).*$'"),
    "T31 must run historical noncatalog Worker regressions while catalog writes are intentionally denied");
  assert.match(workflow,/test\/t31-bridge-maintenance\.test\.ts/);
  assert.match(workflow,/403ef174a05e523e2bca98af52756150eec6ccb2/);
  assert.match(workflow,/test ! -f "\$root\/apps\/ulc-linz\/worker\/exercise-catalog-options\.ts"/);
  assert.match(workflow,/pnpm --filter @appbasis\/app-ulc-linz typecheck/);
  assert.match(workflow,/pnpm --filter @appbasis\/training-documentation typecheck/);
  for(const name of ["worker","exercise-catalog-service",
    "exercise-catalog-ui","production-protected","permission-independent-signout-ui"])
    assert.match(workflow,new RegExp("test/"+name+"\\.test\\.ts"));
});

test("T31 always cleans exact owned worktree even after failure",()=>{
  assert.match(workflow,/name: Remove only owned bridge worktree on success or failure\n        if: always\(\)/);
  assert.match(workflow,/if\(!stored\)await cleanupT31StageBridge\(p\)/);
  assert.match(workflow,/await cleanupT31StageBridge\(JSON\.parse\(await readFile\(f,"utf8"\)\)\)/);
  assert.match(workflow,/\n          NODE\n          fi\n/);
  assert.match(workflow,/No Cloudflare, Neon, DB mutation, Worker upload or traffic write/);
  assert.match(workflow,/Bridge, Stage DB and Stage T29 worker each require later operator GO/);
});
