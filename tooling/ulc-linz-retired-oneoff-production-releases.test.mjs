import assert from "node:assert/strict";
import {existsSync, readFileSync, readdirSync} from "node:fs";
import {basename} from "node:path";
import test from "node:test";
import {fileURLToPath} from "node:url";
import {resolve} from "node:path";

const root=resolve(fileURLToPath(new URL("../",import.meta.url)));
const at=relative=>resolve(root,relative);
const retired=Object.freeze([
  ".github/workflows/ulc-linz-t11-live-documentation-release.yml",
  ".github/workflows/ulc-linz-t13-ui-corrections-release.yml",
  ".github/workflows/ulc-linz-t14-calendar-production-release.yml",
  ".github/workflows/ulc-linz-t15-calendar-entrypoint-release.yml",
  ".github/workflows/ulc-linz-t16-mobile-attendance-release.yml",
  ".github/workflows/ulc-linz-t17-public-privacy-release.yml",
  ".github/workflows/ulc-linz-t18-technical-admin-hidden-release.yml",
  ".github/workflows/ulc-linz-t19-canonical-production-banner-release.yml"
]);

test("B19: retired T11–T19 one-off Production workflows cannot be manually dispatched",()=>{
  for(const path of retired){
    assert.equal(existsSync(at(path)),false,"retired one-off deployment entrypoint must be absent: "+path);
  }
});
test("B19: current V2 production-only release and daily encrypted backup remain guarded",()=>{
  const workflow=readFileSync(at(".github/workflows/ulc-linz-production-only-release.yml"),"utf8");
  const sourcePolicy=readFileSync(at(".github/workflows/ulc-linz-production-only-source-policy.yml"),"utf8");
  const risk=readFileSync(at(".github/workflows/appbasis-release-v2-policy.yml"),"utf8");
  const backup=readFileSync(at(".github/workflows/ulc-linz-k2-encrypted-backup.yml"),"utf8");
  assert.match(workflow,/workflow_dispatch:/);
  assert.match(workflow,/environment: m4-dr/);
  assert.match(workflow,/ULC_RELEASE_V2_PLAN:/);
  assert.match(sourcePolicy,/pull_request:/);
  assert.match(risk,/deploymentAuthorized==false/);
  assert.match(backup,/schedule:/);
});

const providerContracts=[
  "tooling/ulc-linz-t19-canonical-banner-release.test.mjs"
];
const retiredProviderTests=[
  "tooling/ulc-linz-t11-live-release.test.mjs",
  "tooling/ulc-linz-t13-ui-release.test.mjs",
  "tooling/ulc-linz-t14-calendar-release.test.mjs",
  "tooling/ulc-linz-t15-calendar-release.test.mjs",
  "tooling/ulc-linz-t16-mobile-ux-release.test.mjs",
  "tooling/ulc-linz-t17-privacy-release.test.mjs",
  "tooling/ulc-linz-t18-user-admin-release.test.mjs"
];
const retiredStandaloneReleaseSources=Object.freeze([
  "tooling/ulc-linz-t11-candidate-attestation.mjs",
  "tooling/ulc-linz-t11-candidate-attestation.test.mjs",
  "tooling/ulc-linz-t11-protected-production-attestation.mjs",
  "tooling/ulc-linz-t11-protected-production-attestation.test.mjs",
  "tooling/ulc-linz-t28-dual-source-candidate.mjs",
  "tooling/ulc-linz-t28-dual-source-candidate.test.mjs"
]);

test("B25: T11 attestation and T28 source builder stay retired; current protected ULC scope and V2 gates remain",()=>{
  const ci=readFileSync(at(".github/workflows/ci.yml"),"utf8");
  for(const path of retiredStandaloneReleaseSources){
    assert.equal(existsSync(at(path)),false,"retired one-off source or test must stay absent: "+path);
    assert.ok(!ci.includes("./"+path),"obsolete release source or test cannot be run by central CI: "+path);
  }
  for(const current of [
    "tooling/ulc-linz-t11-live-release.mjs",
    "tooling/production-contract.mjs",
    "tooling/production-contract.test.mjs",
    "tooling/ulc-linz-t27-next-production-state.mjs",
    "tooling/ulc-linz-t29-dual-feature-source.mjs",
    "tooling/ulc-linz-t29-dual-feature-source.test.mjs",
    ".github/workflows/ulc-linz-t23-production-rollback.yml",
    ".github/workflows/ulc-linz-production-only-release.yml",
    ".github/workflows/ulc-linz-k2-encrypted-backup.yml"
  ])assert.equal(existsSync(at(current)),true,"preserved recovery/source or safety verifier missing: "+current);
  assert.ok(ci.includes("./tooling/ulc-linz-t29-dual-feature-source.test.mjs"),"T29 source-build and cleanup regression remains required in CI");
  for(const file of readdirSync(at(".github/workflows")).filter(x=>/\.ya?ml$/.test(x))){
    const source=readFileSync(at(".github/workflows/"+file),"utf8");
    for(const path of retiredStandaloneReleaseSources){
      assert.ok(!source.includes(path),"live workflow still references retired B24 source/test: "+file+" -> "+path);
    }
  }
});

const removedWorkflowOnlyContracts=[
  "ulc-linz-t11-live-release-workflow.test.mjs",
  "ulc-linz-t13-ui-release-workflow.test.mjs",
  "ulc-linz-t14-calendar-release-workflow.test.mjs",
  "ulc-linz-t15-calendar-release-workflow.test.mjs",
  "ulc-linz-t16-mobile-ux-workflow.test.mjs",
  "ulc-linz-t17-privacy-workflow.test.mjs",
  "ulc-linz-t18-user-admin-workflow.test.mjs",
  "ulc-linz-t30-backend-candidate-workflow.test.mjs",
  "ulc-linz-t31-stage-bridge-workflow.test.mjs",
  "ulc-linz-t34-stage-release-workflow.test.mjs",
  "ulc-linz-t35-stage-bridge-provider-preflight.test.mjs",
  "ulc-linz-t36-stage-bridge-protected-release.test.mjs",
  "ulc-linz-t37-stage-cutover-workflow.test.mjs",
  "ulc-linz-t39-stage-excel-release.test.mjs",
  "ulc-linz-t40-prod-banner-release.test.mjs",
  "ulc-linz-t41-prod-release.test.mjs",
  "ulc-linz-t41-source-preflight-workflow.test.mjs",
  "ulc-linz-t26-t23-baseline-workflow.test.mjs",
  "ulc-linz-t54-stage-readiness.test.mjs",
];

test("B21: retired T11–T18 tests absent; T19 and canonical V2 release security tests run in CI",()=>{
  const ci=readFileSync(at(".github/workflows/ci.yml"),"utf8");
  for(const path of retiredProviderTests){
    assert.equal(existsSync(at(path)),false,"retired one-off test must remain absent: "+path);
    assert.ok(!ci.includes("./"+path),"obsolete test cannot return to canonical CI: "+path);
  }
  for(const path of [...providerContracts,
    "tooling/ulc-linz-production-only-contract.test.mjs",
    "tooling/ulc-linz-production-only-workflow.test.mjs",
    "tooling/ulc-linz-release-v2-admission.test.mjs"]){
    assert.equal(existsSync(at(path)),true,"current source/provider guard missing: "+path);
    assert.ok(ci.includes("./"+path),"CI must execute retained release safety guard: "+path);
  }
});
test("B19: no surviving workflow silently skips a removed YAML-only contract test",()=>{
  const dir=at(".github/workflows");
  for(const file of readdirSync(dir).filter(x=>/\.ya?ml$/.test(x))){
    const body=readFileSync(at(".github/workflows/"+file),"utf8");
    for(const obsolete of removedWorkflowOnlyContracts){
      assert.ok(!body.includes(obsolete),
        "surviving workflow still invokes deleted YAML-only contract test: "+file+" -> "+obsolete);
    }
  }
});

const additionalOneOffEntrypoints=Object.freeze([
  // B22: superseded T29/T31/T34 offline reconstruction and Stage bridge checks.
  ".github/workflows/ulc-linz-t30-backend-candidate-offline.yml",
  ".github/workflows/ulc-linz-t31-stage-bridge-offline.yml",
  ".github/workflows/ulc-linz-t34-stage-bridge-release-dryrun.yml",
  // B23: superseded Stage 69/70 cutovers, Excel and one-shot Production release entrypoints.
  ".github/workflows/ulc-linz-t35-stage-bridge-provider-preflight.yml",
  ".github/workflows/ulc-linz-t36-stage-bridge-protected-release.yml",
  ".github/workflows/ulc-linz-t37-exercise-catalog-stage-cutover.yml",
  ".github/workflows/ulc-linz-t39-excel-stage-release.yml",
  ".github/workflows/ulc-linz-t40-prod-banner-only-release.yml",
  ".github/workflows/ulc-linz-t41-catalog-production-release.yml",
  ".github/workflows/ulc-linz-t41-catalog-source-preflight.yml",
  // B27: historical T54 one-shot readiness checks are obsolete after signed V2 Production.
  ".github/workflows/ulc-linz-t54-production-readiness.yml",
  ".github/workflows/ulc-linz-t54-stage-readiness.yml",
  // B28: incident-specific T54 T52-only Stage rollback/recovery and their one-shot checks.
  ".github/workflows/ulc-linz-t54-stage-exact-rollback.yml",
  ".github/workflows/ulc-linz-t54-stage-guard-recovery.yml",
  ".github/workflows/ulc-linz-t54-stage-rollback-source-policy.yml",
  ".github/workflows/ulc-linz-t54-stage-guard-recovery-source-policy.yml",
  // B30: obsolete T22 Stage reconstruction, 69-table T32 read-only preflight and T48 combined Stage→Production dispatch.
  ".github/workflows/ulc-linz-t19-protected-stage-release.yml",
  ".github/workflows/ulc-linz-t32-stage-readonly-preflight.yml",
  ".github/workflows/ulc-linz-worker-release.yml",
  // B29: signed K04 canonical Stage repair completed 11–12 Dec; operator-only entrypoints retired.
  ".github/workflows/ulc-linz-k04-canonical-stage-release.yml",
  ".github/workflows/ulc-linz-k04-canonical-stage-recovery.yml",
  ".github/workflows/ulc-linz-k04-stage-fix-release.yml",
  ".github/workflows/ulc-linz-k04-stage-fix-source-policy.yml",
  // B26: historic T23-version-only manual readiness expired after current V2/K04.
  ".github/workflows/ulc-linz-t26-t23-baseline-readonly.yml",
  ".github/workflows/ulc-linz-t38-one-sheet-offline.yml",
  ".github/workflows/ulc-linz-t38-prod-banner-only-offline.yml",
  ".github/workflows/ulc-linz-t45-import-repair-source.yml",
  ".github/workflows/ulc-linz-t46-alphabetic-dropdowns-source.yml",
  ".github/workflows/ulc-linz-t49-release-source-policy.yml",
  ".github/workflows/ulc-linz-t54-option-source-policy.yml",
  ".github/workflows/ulc-linz-t54-stage-readiness-source-policy.yml",
  ".github/workflows/ulc-linz-p01-stage-source.yml",
  ".github/workflows/ulc-linz-p02-stage-source.yml",
  ".github/workflows/ulc-linz-p03-stage-source.yml",
  ".github/workflows/ulc-linz-p04-stage-source.yml",
  ".github/workflows/ulc-linz-t42-stage-import-diagnostics.yml",
  ".github/workflows/ulc-linz-t43-stage-exercise-import-v3.yml",
  ".github/workflows/ulc-linz-t45-worker-only-release.yml",
  ".github/workflows/ulc-linz-t49-stage-prod-worker-only-release.yml",
  ".github/workflows/ulc-linz-t52-stage-only-release.yml",
  ".github/workflows/ulc-linz-t54-stage-only-release.yml",
  ".github/workflows/ulc-linz-t54-production-cutover.yml",
  ".github/workflows/ulc-linz-t52-stage-source-policy.yml",
  ".github/workflows/ulc-linz-t54-stage-only-source-policy.yml",
  // B32.2: older Production/Hotfix, offline candidate and source-policy entrypoints, superseded by V2.
  ".github/workflows/ulc-linz-t23-production-candidate-offline.yml",
  ".github/workflows/ulc-linz-live-logout-hotfix.yml",
  ".github/workflows/ulc-linz-production-release.yml",
  ".github/workflows/ulc-linz-t23-bundled-production-release.yml",
  ".github/workflows/ulc-linz-k05-production-first-release.yml",
  ".github/workflows/ulc-linz-k04-production-source-policy.yml",
  ".github/workflows/ulc-linz-k05-production-first-source-policy.yml",
  // B32.4A: first-time closed-Worker creation is no longer an operational release.
  ".github/workflows/m6-ulc-production-worker-create.yml",
  // B32.4B and B42-P3: initial private setup and obsolete refresh operators are retired;
// current protected release, security smoke, recovery and backups stay mandatory.
test("B32.4B/B42-P3: private setup and refresh operators retired without losing recovery",()=>{
  const scripts=Object.values(JSON.parse(readFileSync(at("package.json"),"utf8")).scripts||{}).join("\n");
  const ci=readFileSync(at(".github/workflows/ci.yml"),"utf8");
  for(const path of [
    ".github/workflows/m6-ulc-production-runtime-config.yml",
    ".github/workflows/m6-ulc-private-production-deploy.yml",
    "tooling/ulc-linz-m6-production-runtime-config-workflow.test.mjs",
    "tooling/ulc-linz-m6-private-production-deploy-workflow.test.mjs",
    ".github/workflows/m6-ulc-production-runtime-refresh-config.yml",
    ".github/workflows/m6-ulc-private-production-refresh-deploy.yml",
    "tooling/ulc-linz-m6-runtime-refresh-workflows.test.mjs",
  ]){
    assert.equal(existsSync(at(path)),false,"obsolete private refresh or one-off test restored: "+path);
    assert.ok(!scripts.includes("./"+path),"obsolete refresh test still in package scripts: "+path);
  }
  for(const path of [
    ".github/workflows/ulc-linz-production-only-release.yml",
    ".github/workflows/ulc-linz-stage-worker-update.yml",
    ".github/workflows/ulc-linz-t23-production-rollback.yml",
    ".github/workflows/ulc-linz-k2-encrypted-backup.yml",
    ".github/workflows/ulc-linz-k2-isolated-restore.yml",
    ".github/workflows/ulc-linz-canonical-origin-audit.yml",
    ".github/workflows/m6-ulc-production-db-binding.yml",
    ".github/workflows/m6-ulc-provider-state-preflight.yml",
    ".github/workflows/m6-ulc-production-pilot-ingress.yml",
    ".github/workflows/m6-ulc-production-pilot-ingress-deactivation.yml",
    ".github/workflows/m5-ulc-private-security-smoke.yml",
    "tooling/ulc-linz-m6-private-runtime-refresh.mjs",
    "tooling/ulc-linz-m6-private-runtime-refresh.test.mjs",
    "tooling/ulc-linz-m6-pilot-runtime-smoke-workflow.test.mjs",
  ])assert.ok(existsSync(at(path)),"current release/repair/recovery/security check missing: "+path);
  assert.ok(scripts.includes("./tooling/ulc-linz-m6-private-runtime-refresh.test.mjs"),
    "retained private runtime helper suite must stay in verify:apps");
  assert.ok(ci.includes("./tooling/ulc-linz-m6-pilot-runtime-smoke-workflow.test.mjs"),
    "retained pilot and M5 security smoke checks must stay in CI");
  const smokeTest=readFileSync(at("tooling/ulc-linz-m6-pilot-runtime-smoke-workflow.test.mjs"),"utf8");
  assert.ok(smokeTest.includes("M5 remote security smoke uses the dedicated write token"),
    "M5 smoke remote write-token separation lost");
});
test("B42-P2 retired M6 refresh chain and dedicated replay tests stay absent",()=>{
  const retiredChain=[
    ".github/workflows/m6-ulc-production-refresh-chain.yml",
    "tooling/ulc-linz-m6-refresh-chain-cancellation.test.mjs",
    "tooling/ulc-linz-m6-refresh-chain-dispatch-correlation.test.mjs",
    "tooling/ulc-linz-m6-refresh-chain-safe-resume.test.mjs",
    "tooling/ulc-linz-m6-refresh-chain-wall-clock.test.mjs",
  ];
  const ci=readFileSync(at(".github/workflows/ci.yml"),"utf8");
  for(const path of retiredChain){
    assert.equal(existsSync(at(path)),false,"retired M6 artifact still exists: "+path);
    assert.ok(!ci.includes("./"+path),"retired chain invoked from CI: "+path);
  }
  for(const file of readdirSync(at(".github/workflows")).filter(x=>/\.ya?ml$/.test(x))){
    const source=readFileSync(at(".github/workflows/"+file),"utf8");
    assert.ok(!source.includes("m6-ulc-production-refresh-chain.yml"),
      "retired chain has another workflow caller: "+file);
  }
  for(const keep of [
    ".github/workflows/ulc-linz-production-only-release.yml",
    ".github/workflows/ulc-linz-stage-worker-update.yml",
    ".github/workflows/m6-ulc-production-pilot-ingress.yml",
    ".github/workflows/m6-ulc-production-pilot-ingress-deactivation.yml",
    ".github/workflows/m5-ulc-protected-lifecycle-operations.yml",
    ".github/workflows/ulc-linz-k2-encrypted-backup.yml",
    ".github/workflows/ulc-linz-t23-production-rollback.yml",
  ]){
    assert.equal(existsSync(at(keep)),true,"protected operator missing: "+keep);
  }
});

test("B42-P3 retired private M6 refresh operators have no remaining workflow callers",()=>{
  const retired=[
    "m6-ulc-production-runtime-refresh-config.yml",
    "m6-ulc-private-production-refresh-deploy.yml",
  ];
  for(const name of retired)
    assert.equal(existsSync(at(".github/workflows/"+name)),false,"retired write entrypoint restored: "+name);
  for(const file of readdirSync(at(".github/workflows")).filter(x=>/\.ya?ml$/.test(x))){
    const body=readFileSync(at(".github/workflows/"+file),"utf8");
    for(const name of retired)
      assert.ok(!body.includes(name),"current workflow references retired write operator: "+file+" -> "+name);
  }
  const prod=readFileSync(at(".github/workflows/ulc-linz-production-only-release.yml"),"utf8");
  assert.ok(prod.includes("environment: m4-dr"));
  assert.ok(prod.includes("ULC-PRODUCTION-ONLY-APPROVED"));
  for(const phase of ["preflight","build","upload","deploy","record"])
    assert.ok(prod.includes("node tooling/ulc-linz-production-only-release.mjs "+phase),"canonical release phase missing: "+phase);
  const closed=readFileSync(at(".github/workflows/m6-ulc-production-pilot-ingress-deactivation.yml"),"utf8");
  assert.ok(closed.includes("DEACTIVATE-ULC-M6-PILOT-INGRESS"));
});
