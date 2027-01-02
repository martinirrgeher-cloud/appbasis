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
    ".github/workflows/ulc-linz-t23-production-rollback.yml",
    ".github/workflows/ulc-linz-production-only-release.yml",
    ".github/workflows/ulc-linz-k2-encrypted-backup.yml"
  ])assert.equal(existsSync(at(current)),true,"preserved recovery/source or safety verifier missing: "+current);
  // Historical T24/T29 source rebuilds are superseded by canonical release guards.
  for (const path of ["tooling/ulc-linz-t29-dual-feature-source.test.mjs",
    "tooling/ulc-linz-stage-production-parity.test.mjs"]) {
    assert.equal(existsSync(at(path)),false,"historical reconstruction must stay retired: "+path);
    assert.ok(!ci.includes("./"+path),"historic reconstruction cannot return to canonical CI: "+path);
  }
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
  // B32.4B: first private version/deploy require zero previously deployed versions.
  ".github/workflows/m6-ulc-production-runtime-config.yml",
  ".github/workflows/m6-ulc-private-production-deploy.yml",
]);
const protectedEntryPoints=Object.freeze([
  ".github/workflows/ulc-linz-production-only-release.yml",
  ".github/workflows/ulc-linz-production-only-source-policy.yml",
  ".github/workflows/ulc-linz-k2-encrypted-backup.yml",
  ".github/workflows/ulc-linz-k2-isolated-restore.yml",
  ".github/workflows/ulc-linz-k2-offline-restore.yml",
  ".github/workflows/ulc-linz-t23-production-rollback.yml",
  ".github/workflows/ulc-linz-canonical-origin-audit.yml"
]);

test("B19/B22/B23/B28 retirement: obsolete one-time entrypoints absent, seven live release/recovery guards retained",()=>{
  for(const path of additionalOneOffEntrypoints){
    assert.equal(existsSync(at(path)),false,"obsolete one-off workflow still present: "+path);
  }
  for(const path of protectedEntryPoints){
    assert.equal(existsSync(at(path)),true,"essential current/recovery workflow missing: "+path);
  }
});
test("B19/B32.2: surviving workflows cannot execute retired YAML entrypoints",()=>{
  const workflowDir=at(".github/workflows");
  for(const file of readdirSync(workflowDir).filter(x=>/\.ya?ml$/.test(x))){
    const body=readFileSync(at(".github/workflows/"+file),"utf8");
    for(const obsolete of additionalOneOffEntrypoints){
      const name=basename(obsolete);
      for(const line of body.split("\n").filter(x=>x.includes(name))){
        // T23 rollback verifies a historical immutable git object. This does not
        // execute or dispatch the removed one-shot workflow from current main.
        const historicalT23Provenance=
          file==="ulc-linz-t23-production-rollback.yml"&&
          name==="ulc-linz-t23-bundled-production-release.yml"&&
          line.trim()==="git cat-file -e \"$RELEASE_SHA:.github/workflows/ulc-linz-t23-bundled-production-release.yml\"";
        assert.ok(historicalT23Provenance,
          "current workflow still invokes or references retired operator: "+file+" -> "+name);
      }
    }
  }
  const rollback=readFileSync(at(".github/workflows/ulc-linz-t23-production-rollback.yml"),"utf8");
  assert.equal(rollback.split("\n").filter(line=>line.trim()==="git cat-file -e \"$RELEASE_SHA:.github/workflows/ulc-linz-t23-bundled-production-release.yml\"").length,1,
    "T23 exact immutable release-source check must survive B32.2");
});

test("B19: no test source tries to read a deleted workflow YAML file",()=>{
  const retiredNames=additionalOneOffEntrypoints.map(path=>basename(path));
  for(const name of readdirSync(at("tooling")).filter(x=>x.endsWith(".test.mjs"))){
    const body=readFileSync(at("tooling/"+name),"utf8");
    for(const removed of retiredNames){
      for(const line of body.split("\n")){
        if(line.includes(removed) && /\b(?:readFile|readFileSync|new URL|openSync|statSync)\b/.test(line)){
          assert.fail("test "+name+" attempts to read deleted workflow "+removed);
        }
      }
    }
  }
});

const stillConsumedReleaseTests=Object.freeze([
  "tooling/ulc-linz-t54-production-provenance.test.mjs",
  "tooling/ulc-linz-t54-production-cutover.test.mjs",
  "tooling/ulc-linz-t54-production-readiness.test.mjs",
  "tooling/ulc-linz-t54-stage-provenance.test.mjs",
  "tooling/ulc-linz-t52-stage-provenance.test.mjs",
  "tooling/ulc-linz-t52-individual-sets.test.mjs",
  "tooling/ulc-linz-t54-option-overlay.test.mjs"
]);
test("B19: migrated orphaned release provenance, readiness, SQL and source security suites are executed by CI",()=>{
 const ci=readFileSync(at(".github/workflows/ci.yml"),"utf8");
 const activeRunner=readFileSync(at("tooling/ulc-linz-k04-production-release.mjs"),"utf8");
 assert.ok(activeRunner.includes("readT54ProductionEvidence"),
   "current production preflight still depends on signed T54 provenance");
 for(const path of stillConsumedReleaseTests){
   assert.equal(existsSync(at(path)),true,"essential historical verifier test missing: "+path);
   assert.ok(ci.includes("./"+path),"essential historical verifier test no longer executed by CI: "+path);
 }
});

test("B27/B28/B29: retired T54 readiness absent; current release and provenance safeguards survive",()=>{
  const ci=readFileSync(at(".github/workflows/ci.yml"),"utf8");
  for(const path of [
    "tooling/ulc-linz-t54-stage-readiness.mjs",
    "tooling/ulc-linz-t54-stage-readiness.test.mjs",
  ]){
    assert.equal(existsSync(at(path)),false,"retired T54 readiness-only source must stay absent: "+path);
    assert.ok(!ci.includes("./"+path),"obsolete T54 readiness source must not run in CI: "+path);
  }
  for(const path of [
    "tooling/ulc-linz-t54-production-readiness.mjs",
    "tooling/ulc-linz-t54-production-readiness.test.mjs",
    "tooling/ulc-linz-t54-stage-guard-recovery-provenance.mjs",
    "tooling/ulc-linz-t54-stage-guard-recovery-provenance.test.mjs",
    ".github/workflows/ulc-linz-production-only-release.yml",
    ".github/workflows/ulc-linz-k2-encrypted-backup.yml",
  ])assert.equal(existsSync(at(path)),true,"preserved provenance/current release/backup path missing: "+path);
  assert.ok(ci.includes("./tooling/ulc-linz-t54-production-readiness.test.mjs"),
    "K04 still consumes historical production Hyperdrive readback safety test");
});

test("B28: retired T54 incident-only operators have no executable entrypoint or import",()=>{
  const retiredSources=[
    "tooling/ulc-linz-t54-stage-exact-rollback.mjs",
    "tooling/ulc-linz-t54-stage-exact-rollback.test.mjs",
    "tooling/ulc-linz-t54-stage-guard-recovery.mjs",
    "tooling/ulc-linz-t54-stage-guard-recovery.test.mjs",
  ];
  const ci=readFileSync(at(".github/workflows/ci.yml"),"utf8");
  const scripts=Object.values(JSON.parse(readFileSync(at("package.json"),"utf8")).scripts||{}).join("\n");
  for(const path of retiredSources){
    assert.equal(existsSync(at(path)),false,"retired T54 incident code must remain absent: "+path);
    assert.ok(!ci.includes(path),"CI still calls retired T54 incident source: "+path);
    assert.ok(!scripts.includes(path),"package script still calls retired T54 incident code: "+path);
  }
  const oldNames=retiredSources.filter(x=>!x.endsWith(".test.mjs")).map(path=>basename(path));
  for(const file of readdirSync(at("tooling")).filter(x=>x.endsWith(".mjs"))){
    const body=readFileSync(at("tooling/"+file),"utf8");
    for(const name of oldNames){
      for(const line of body.split("\n")){
        if(line.includes(name)&&(line.includes(" from ")||line.trimStart().startsWith("import ")||line.includes("require("))){
          assert.fail("live tooling import still references retired incident module: "+file+" -> "+name);
        }
      }
    }
  }
  for(const file of readdirSync(at(".github/workflows")).filter(x=>x.endsWith(".yml")||x.endsWith(".yaml"))){
    const body=readFileSync(at(".github/workflows/"+file),"utf8");
    for(const path of [...retiredSources,...additionalOneOffEntrypoints.filter(x=>
      x.includes("t54-stage-exact-rollback")||x.includes("t54-stage-guard-recovery"))]){
      assert.ok(!body.includes(basename(path)),"surviving workflow still invokes retired T54 path: "+file+" -> "+path);
    }
  }
  for(const path of [
    "tooling/ulc-linz-t54-stage-guard-recovery-provenance.mjs",
    "tooling/ulc-linz-t54-stage-guard-recovery-provenance.test.mjs",
    "tooling/ulc-linz-t54-production-readiness.mjs",
    "tooling/ulc-linz-t54-production-readiness.test.mjs",
    "tooling/ulc-linz-t54-production-provenance.mjs",
    ".github/workflows/ulc-linz-production-only-release.yml",
    ".github/workflows/ulc-linz-k2-encrypted-backup.yml",
  ])assert.equal(existsSync(at(path)),true,"preserved historical verifier/current recovery path missing: "+path);
});

test("B29: signed K04 Stage incident operators are removed without deleting provenance guards",()=>{
  const retired=[
    "tooling/ulc-linz-k04-stage-fix-release.mjs",
    "tooling/ulc-linz-k04-stage-fix-workflow.test.mjs",
    "tooling/ulc-linz-k04-stage-fix-contract.test.mjs",
    "tooling/ulc-linz-k04-canonical-stage-recovery.test.mjs",
    "tooling/ulc-linz-k04-canonical-stage-release.test.mjs",
  ];
  const ci=readFileSync(at(".github/workflows/ci.yml"),"utf8");
  const scripts=Object.values(JSON.parse(readFileSync(at("package.json"),"utf8")).scripts||{}).join("\n");
  for(const path of retired){
    assert.equal(existsSync(at(path)),false,"retired K04 source/test must stay absent: "+path);
    assert.ok(!ci.includes(path),"CI still runs retired K04 source/test: "+path);
    assert.ok(!scripts.includes(path),"package script still runs retired K04 source/test: "+path);
  }
  for(const path of [
    "tooling/ulc-linz-k04-canonical-release-adapter.mjs",
    "tooling/ulc-linz-k04-canonical-release-adapter.test.mjs",
    "tooling/ulc-linz-k04-canonical-stage-release.mjs",
    "tooling/ulc-linz-k04-production-contract.mjs",
    "tooling/ulc-linz-k04-production-contract.test.mjs",
    "tooling/ulc-linz-k04-stage-fix-contract.mjs",
    "tooling/ulc-linz-k04-production-release.mjs",
    ".github/workflows/ulc-linz-stage-worker-update.yml",
    ".github/workflows/ulc-linz-production-only-release.yml",
    ".github/workflows/ulc-linz-k2-encrypted-backup.yml",
    ".github/workflows/ulc-linz-k2-isolated-restore.yml",
    ".github/workflows/ulc-linz-t23-production-rollback.yml",
  ])assert.equal(existsSync(at(path)),true,"still consumed evidence/current safeguard missing: "+path);
  const production=readFileSync(at("tooling/ulc-linz-k04-production-contract.mjs"),"utf8");
  assert.ok(production.includes("assertK04SignedStageFix"),
    "historic signed K04 Stage acceptance validator must survive retirement");
  assert.ok(production.includes("K04_ACCEPTED_STAGE_DEPLOYMENT"),
    "historic signed Stage deployment identity must remain pinned");
  const official=readFileSync(at("tooling/ulc-linz-k04-production-contract.test.mjs"),"utf8");
  assert.ok(official.includes("assertK04SignedStageFix"),
    "historic signed Stage acceptance regression must survive");
  for(const file of readdirSync(at(".github/workflows")).filter(x=>x.endsWith(".yml")||x.endsWith(".yaml"))){
    const text=readFileSync(at(".github/workflows/"+file),"utf8");
    for(const path of [...retired,...additionalOneOffEntrypoints.filter(x=>
      x.includes("ulc-linz-k04-canonical-stage")||x.includes("ulc-linz-k04-stage-fix"))]){
      assert.ok(!text.includes(basename(path)),
        "live workflow still references retired K04 source or entrypoint: "+file+" -> "+path);
    }
  }
  const deadModules=retired.filter(x=>x.endsWith(".mjs")&&!x.endsWith(".test.mjs")).map(x=>basename(x));
  for(const file of readdirSync(at("tooling")).filter(x=>x.endsWith(".mjs"))){
    const text=readFileSync(at("tooling/"+file),"utf8");
    for(const name of deadModules){
      const imported=text.split("\n").some(line=>line.includes(name)&&
        (line.includes(" from ")||line.trimStart().startsWith("import ")||line.includes("require(")));
      assert.ok(!imported,"surviving K04 tooling imports retired executable: "+file+" -> "+name);
    }
  }
});

function assertCurrentProtectedProductionWorkflow(workflow){
  assert.doesNotMatch(workflow,/ULC-PRODUCTION-ONLY-APPROVED/,"retired unsigned normal Production GO must stay absent");
  const selectors=Object.fromEntries([...workflow.matchAll(/^  ([a-z0-9-]+):\n    if: (.+)$/gm)].map(([,name,condition])=>[name,condition]));
  assert.equal(selectors["production-only-worker"],
    "github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main' && (inputs.confirmation == format('ULC-AP18-RECOVERY-APPROVED:{0}', github.sha) || inputs.confirmation == format('ULC-V28-MIGRATION-APPROVED:{0}', github.sha))");
  for(const [job,selector] of [
    ["n4-pilot-preparation","ULC-N4-RELEASE-PREPARE:{0}"],
    ["n4-release-signing","ULC-N4-RELEASE-SIGN:{0}:"],
    ["n4-production-apply","ULC-N4-RELEASE-APPLY:{0}:"],
  ]){
    const condition=selectors[job];
    assert.ok(condition?.includes(selector),"protected N4 mode missing: "+job);
    assert.ok(condition.includes("github.event_name == 'workflow_dispatch'")&&condition.includes("github.ref == 'refs/heads/main'"),"N4 mode not restricted to manual protected main: "+job);
    const section=workflow.split("  "+job+":\n")[1].split(/^  [a-z0-9-]+:\n/m)[0];
    assert.match(section,/environment: m4-dr/);
  }
  const apply=workflow.split("  n4-production-apply:\n")[1];
  assert.match(apply,/n46-apply-inputs[\s\S]*release\.mjs upload[\s\S]*release\.mjs deploy[\s\S]*release\.mjs record[\s\S]*n46-seal-receipt[\s\S]*n46-publish-receipt/);
}
test("AP26.N4.6 protected normal release replaces retired unsigned Production GO",()=>{
  assertCurrentProtectedProductionWorkflow(readFileSync(at(".github/workflows/ulc-linz-production-only-release.yml"),"utf8"));
});

test("B30: superseded Stage operators stay retired; current Production and provenance remain guarded",()=>{
  const retired=[
    ".github/workflows/ulc-linz-t19-protected-stage-release.yml",
    ".github/workflows/ulc-linz-t32-stage-readonly-preflight.yml",
    ".github/workflows/ulc-linz-worker-release.yml",
    "tooling/ulc-linz-t32-readonly-preflight.test.mjs",
  ];
  const ci=readFileSync(at(".github/workflows/ci.yml"),"utf8");
  const scripts=Object.values(JSON.parse(readFileSync(at("package.json"),"utf8")).scripts||{}).join("\n");
  for(const path of retired){
    assert.equal(existsSync(at(path)),false,"retired one-off Stage/combined release operator must stay absent: "+path);
    assert.ok(!ci.includes(path),"CI still references retired Stage operator/test: "+path);
    assert.ok(!scripts.includes(path),"package script still invokes retired Stage operator/test: "+path);
  }
  for(const file of readdirSync(at(".github/workflows")).filter(x=>x.endsWith(".yml")||x.endsWith(".yaml"))){
    const body=readFileSync(at(".github/workflows/"+file),"utf8");
    for(const obsolete of retired){
      assert.ok(!body.includes(basename(obsolete)),
        "remaining workflow still invokes retired Stage operator/test: "+file+" -> "+obsolete);
    }
  }
  const t19=readFileSync(at("tooling/ulc-linz-t19-stage-release.test.mjs"),"utf8");
  assert.ok(!t19.includes("ulc-linz-t19-protected-stage-release.yml"),
    "retained historical Stage source test must not read retired workflow");
  for(const path of [
    "tooling/ulc-linz-t19-stage-release.mjs",
    "tooling/ulc-linz-t19-stage-release.test.mjs",
    "tooling/ulc-linz-t19-stage-config.mjs",
    "tooling/ulc-linz-stage-worker-update.mjs",
    "tooling/ulc-linz-stage-worker-update.test.mjs",
    ".github/workflows/ulc-linz-stage-worker-update.yml",
    ".github/workflows/ulc-linz-production-only-release.yml",
    ".github/workflows/ulc-linz-production-only-source-policy.yml",
    ".github/workflows/ulc-linz-k2-encrypted-backup.yml",
    ".github/workflows/ulc-linz-k2-isolated-restore.yml",
    ".github/workflows/ulc-linz-t23-production-rollback.yml",
  ])assert.equal(existsSync(at(path)),true,"essential provenance/active safeguard unexpectedly removed: "+path);
  const production=readFileSync(at(".github/workflows/ulc-linz-production-only-release.yml"),"utf8");
  assertCurrentProtectedProductionWorkflow(production);
  assert.match(production,/environment: m4-dr/);
  const stage=readFileSync(at(".github/workflows/ulc-linz-stage-worker-update.yml"),"utf8");
  assert.match(stage,/B31_ACTION: \${{ inputs.action }}/);
  assert.match(stage,/B31_GO: \${{ inputs.approval }}/);
  assert.match(stage,/environment: generated-preview-ulc-linz/);
  assert.match(stage,/ulc-linz-stage-worker-update.mjs preflight/);
  assert.doesNotMatch(stage,/production-worker-only|CLOUDFLARE_API_WRITE_TOKEN/);
  const stageSource=readFileSync(at("tooling/ulc-linz-stage-worker-update.mjs"),"utf8");
  assert.ok(stageSource.includes("assertB31Session(process.env)")&&
    stageSource.includes("assertB31RollbackTarget")&&
    stageSource.includes("renderB31CanonicalConfigs")&&
    !stageSource.includes("assembleP05StageCandidate("),
    "B31 must strictly replace historical P05 release with current canonical Stage and signed rollback");
});

// B32: historical preview migration/cutover operators must not regain a dispatch surface.
const retiredB32PreviewOperators = Object.freeze([
  ".github/workflows/ulc-linz-e6g-c3b-preview-adoption.yml",
  ".github/workflows/ulc-linz-e6g-c3c-preview-cutover.yml",
  ".github/workflows/ulc-linz-e6h-preview-parity.yml",
  ".github/workflows/ulc-linz-e6h-preview-runtime-refresh.yml",
  ".github/workflows/ulc-linz-e7a5-preview.yml",
  ".github/workflows/ulc-linz-e7a6-preview.yml",
  ".github/workflows/ulc-linz-youth-v14-preview.yml",
  ".github/workflows/ulc-linz-youth-v15-preview.yml",
  ".github/workflows/ulc-linz-youth-v16-preview.yml",
]);
test("B32: retired one-off preview migration and cutover dispatches stay absent", () => {
  for (const path of retiredB32PreviewOperators) {
    assert.equal(existsSync(at(path)), false, "retired preview operator is not dispatchable: " + path);
  }
  for (const protectedPath of [
    ".github/workflows/ulc-linz-stage-worker-update.yml",
    ".github/workflows/ulc-linz-e7b9-preview.yml",
    ".github/workflows/ulc-linz-k2-encrypted-backup.yml",
    ".github/workflows/ulc-linz-production-only-release.yml",
  ]) {
    assert.equal(existsSync(at(protectedPath)), true, "protected current operator must remain: " + protectedPath);
  }
});

// B32.2: YAML-only tests from superseded Production/Hotfix workflows are retired,
// while real state, provenance and current Production-only/rollback safety are retained.
test("B32.2: obsolete Production YAML-only contracts remain retired",()=>{
  const ci=readFileSync(at(".github/workflows/ci.yml"),"utf8");
  for(const name of [
    "tooling/ulc-linz-live-logout-source-contract.test.mjs",
    "tooling/ulc-linz-standard-release-workflow.test.mjs",
  ]){
    assert.equal(existsSync(at(name)),false,"retired YAML contract must stay absent: "+name);
    assert.ok(!ci.includes("./"+name),"canonical CI must not invoke a retired YAML test: "+name);
  }
  for(const path of [
    ".github/workflows/ulc-linz-production-only-release.yml",
    ".github/workflows/ulc-linz-production-only-source-policy.yml",
    ".github/workflows/ulc-linz-t23-production-rollback.yml",
    ".github/workflows/ulc-linz-stage-worker-update.yml",
    ".github/workflows/ulc-linz-k2-encrypted-backup.yml",
  ])assert.ok(existsSync(at(path)),"current protected operation must remain: "+path);
  for(const path of [
    "./tooling/ulc-linz-live-logout-hotfix.test.mjs",
    "./tooling/ulc-linz-standard-release.test.mjs",
  ])assert.ok(ci.includes(path),"retain actual source/state regression: "+path);
});

// B32.3: four old pull-request-only source checks are consolidated in existing CI.
const retiredB323SourcePolicies=Object.freeze([
  ".github/workflows/ulc-linz-p05-stage-source.yml",
  ".github/workflows/ulc-linz-t45-worker-only-source-policy.yml",
  ".github/workflows/ulc-linz-permanent-release-source-policy.yml",
  ".github/workflows/ulc-linz-k03c-parity-source.yml",
]);
test("B32.3: retired source-policy workflows remain absent, source regressions run centrally",()=>{
  const ci=readFileSync(at(".github/workflows/ci.yml"),"utf8");
  for(const path of retiredB323SourcePolicies){
    assert.equal(existsSync(at(path)),false,"retired historical source policy: "+path);
    assert.ok(!ci.includes(basename(path)),"no CI invocation of retired YAML: "+path);
  }
  for(const path of [
    "tooling/ulc-linz-k03-route-contract.test.mjs",
    "tooling/ulc-linz-k03b-parity.test.mjs",
    "tooling/ulc-linz-k03c-canonical-parity.test.mjs",
    "tooling/ulc-linz-t45-worker-only-release.test.mjs",
    "tooling/ulc-linz-t45-catalog-import-repair.test.mjs",
    "tooling/ulc-linz-permanent-release.test.mjs",
    "tooling/ulc-linz-t46-alphabetic-dropdowns.test.mjs",
    "tooling/ulc-linz-t47-catalog-filters.test.mjs",
    "tooling/ulc-linz-t48-filtered-export.test.mjs",
    "tooling/ulc-linz-t50-shared-block-categories.test.mjs",
    "tooling/ulc-linz-t51-compact-exercises.test.mjs",
  ]){
    assert.ok(existsSync(at(path)),"source regression removed: "+path);
    assert.ok(ci.includes("./"+path),"source regression not in central CI: "+path);
  }
  // B36: obsolete P05 full historic Worker replay is retired, not merely skipped.
  const retiredB36P05="tooling/ulc-linz-p05-stage-candidate.test.mjs";
  assert.equal(existsSync(at(retiredB36P05)),false,"B36 old P05 replay must stay deleted");
  assert.ok(!ci.includes("./"+retiredB36P05),"B36 old P05 replay cannot return to CI");
  for(const path of [
    ".github/workflows/ulc-linz-k03c-canonical-build.yml",
    ".github/workflows/ulc-linz-production-only-source-policy.yml",
    ".github/workflows/ulc-linz-production-only-release.yml",
    ".github/workflows/ulc-linz-stage-worker-update.yml",
    ".github/workflows/ulc-linz-t23-production-rollback.yml",
    ".github/workflows/ulc-linz-k2-encrypted-backup.yml",
    ".github/workflows/ulc-linz-k2-isolated-restore.yml",
    ".github/workflows/ulc-linz-t07-protected-athlete-erasure.yml",
    ".github/workflows/ulc-linz-canonical-origin-audit.yml",
  ])assert.ok(existsSync(at(path)),"protected operational workflow removed: "+path);
});

// B32.4A: only obsolete initial Worker-creation entrypoint/inline-YAML tests
// have retired; the provider capability, resource and current recovery contracts stay live.
test("B32.4A: initial provisioning operators absent and actual security contracts retained",()=>{
  const scripts=Object.values(JSON.parse(readFileSync(at("package.json"),"utf8")).scripts||{}).join("\n");
  for(const path of [
    ".github/workflows/m6-ulc-production-worker-create.yml",
    "tooling/ulc-linz-m6-worker-create-pagination-regression.test.mjs",
  ]){
    assert.equal(existsSync(at(path)),false,"retired one-time installation entrypoint or YAML-only test: "+path);
    assert.ok(!scripts.includes(path),"obsolete installation test still in package scripts: "+path);
  }
  for(const path of [
    ".github/workflows/m6-ulc-provider-state-preflight.yml",
    ".github/workflows/m6-ulc-production-db-binding.yml",
    ".github/workflows/m6-ulc-production-pilot-ingress-deactivation.yml",
    ".github/workflows/ulc-linz-production-only-release.yml",
    ".github/workflows/ulc-linz-stage-worker-update.yml",
    ".github/workflows/ulc-linz-k2-encrypted-backup.yml",
    ".github/workflows/ulc-linz-k2-isolated-restore.yml",
    ".github/workflows/ulc-linz-t23-production-rollback.yml",
    ".github/workflows/ulc-linz-canonical-origin-audit.yml",
  ])assert.ok(existsSync(at(path)),"current provider read, emergency or deployment guard must survive: "+path);
  for(const path of [
    "tooling/ulc-linz-m6-provider-state-preflight-workflow.test.mjs",
    "tooling/ulc-linz-m6-production-db-binding-workflow.test.mjs",
    "tooling/ulc-linz-m6-production-hyperdrive.test.mjs",
    "tooling/ulc-linz-m6-production-resource-binding.test.mjs",
    "tooling/ulc-linz-m6-production-application-db-access.test.mjs",
    "tooling/ulc-linz-m6-production-worker-create-plan.test.mjs",
    "tooling/ulc-linz-m6-production-worker-prewrite.test.mjs",
    "tooling/ulc-linz-m6-codex-regressions.test.mjs",
  ]){
    assert.ok(existsSync(at(path)),"real Cloudflare or Hyperdrive security verifier removed: "+path);
    assert.ok(scripts.includes("./"+path),"real Cloudflare or Hyperdrive security verifier not run in CI: "+path);
  }
  const providerTest=readFileSync(at("tooling/ulc-linz-m6-provider-state-preflight-workflow.test.mjs"),"utf8");
  assert.ok(providerTest.includes("Cloudflare capability rejects readOnly or true-only closed flags"),
    "provider schema negative tests must stay after removing the historical YAML");
  assert.ok(!providerTest.includes("m6-ulc-production-worker-create.yml"),
    "retained provider tests must not read the deleted create workflow");
});

const tp04RetiredOneShotSources=Object.freeze([
  "tooling/ulc-linz-t54-stage-only-release.mjs",
  "tooling/ulc-linz-t54-stage-only-release.test.mjs",
  "tooling/ulc-linz-t54-production-release.mjs",
  "tooling/ulc-linz-t54-production-release.test.mjs",
  "tooling/ulc-linz-t54-option-offline-check.mjs",
  "tooling/ulc-linz-t54-production-offline-check.mjs",
  "tooling/ulc-linz-t54-signed-test-fixtures.mjs"
]);
test("TP-04: retired T54 one-shot release programs cannot be imported, run or reintroduced",()=>{
  const ci=readFileSync(at(".github/workflows/ci.yml"),"utf8");
  for(const path of tp04RetiredOneShotSources){
    assert.equal(existsSync(at(path)),false,"retired T54 executable or fixture survives: "+path);
    assert.ok(!ci.includes("./"+path),"obsolete test still runs in CI: "+path);
  }
  for(const required of [
    "tooling/ulc-linz-t52-stage-only-release.mjs",
    "tooling/ulc-linz-t52-stage-provenance.mjs",
    "tooling/ulc-linz-t54-stage-provenance.mjs",
    "tooling/ulc-linz-t54-stage-guard-recovery-provenance.mjs",
    "tooling/ulc-linz-t54-production-provenance.mjs",
    "tooling/ulc-linz-t54-production-readiness.mjs",
    "tooling/ulc-linz-t54-production-cutover.mjs",
    "tooling/ulc-linz-t54-option-overlay.mjs",
    ".github/workflows/ulc-linz-production-only-release.yml",
    ".github/workflows/ulc-linz-stage-worker-update.yml",
    ".github/workflows/ulc-linz-k2-encrypted-backup.yml",
    "apps/ulc-linz/test/k03b-t54-exercise-options-lifecycle.test.ts",
    "apps/ulc-linz/test/k03b-t54-training-block-category-gate.test.ts",
    "apps/ulc-linz/test/k03b-t54-standard-module-inactive-duplicates.test.ts",
  ])assert.ok(existsSync(at(required)),"active T54 safety/source must stay: "+required);
  for(const suite of [
    "tooling/ulc-linz-t52-stage-only-release.test.mjs",
    "tooling/ulc-linz-t52-individual-sets.test.mjs",
    "tooling/ulc-linz-t52-stage-provenance.test.mjs",
    "tooling/ulc-linz-t54-option-overlay.test.mjs",
    "tooling/ulc-linz-t54-production-cutover.test.mjs",
    "tooling/ulc-linz-t54-production-provenance.test.mjs",
    "tooling/ulc-linz-t54-production-readiness.test.mjs",
    "tooling/ulc-linz-t54-stage-provenance.test.mjs",
  ])assert.ok(ci.includes("./"+suite),"retained live safety proof not in CI: "+suite);

  // Strictly reject all executable/script references to the retired source
  // paths, including dormant workflows or unexecuted module imports.
  // Immutable Git objects remain available through signed git SHA history.
  const directories=["tooling","apps","modules","packages",".github/workflows"];
  const stack=directories.map(at);
  while(stack.length){
    const dir=stack.pop();
    for(const entry of readdirSync(dir,{withFileTypes:true})){
      if(entry.isDirectory()){
        if(!["node_modules","dist",".git","build",".cache"].includes(entry.name))
          stack.push(resolve(dir,entry.name));
        continue;
      }
      if(!entry.isFile()||!/\.(?:mjs|cjs|js|ts|tsx|json|yaml|yml)$/.test(entry.name))
        continue;
      const file=resolve(dir,entry.name);
      if(file===at("tooling/ulc-linz-retired-oneoff-production-releases.test.mjs"))continue;
      const source=readFileSync(file,"utf8");
      for(const path of tp04RetiredOneShotSources){
        const name=basename(path);
        assert.ok(!source.includes(name),
          "retired one-shot script/test still referenced: "+file+" -> "+name);
      }
    }
  }
  const mainPkg=readFileSync(at("package.json"),"utf8");
  for(const path of tp04RetiredOneShotSources)
    assert.ok(!mainPkg.includes(basename(path)),"retired script in package.json");
});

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
  const packageScripts=JSON.parse(readFileSync(at("package.json"),"utf8")).scripts;
  const aggregate="./tooling/ulc-linz-m6-codex-regressions.test.mjs";
  const aggregateSource=readFileSync(at(aggregate),"utf8");
  assert.ok(ci.includes("- name: Verify repository and toolchain\n        run: pnpm run verify:repo"),
    "unconditional repository verification must stay in CI");
  assert.ok(packageScripts["verify:repo"].split(" && ").includes("pnpm run verify:apps"),
    "CI repository verification must execute verify:apps");
  assert.equal(packageScripts["verify:apps"].split(/\s+/).filter(token=>token===aggregate).length,1,
    "M6 aggregate must run exactly once in verify:apps");
  for(const name of ["ulc-linz-m6-production-pilot-ingress-workflow.test.mjs","ulc-linz-m6-pilot-runtime-smoke-workflow.test.mjs"]){
    assert.equal(aggregateSource.split("\n").filter(line=>line===`import "./${name}";`).length,1,
      "retained M6 suite must run once via aggregate: "+name);
    assert.ok(!ci.includes("./tooling/"+name),"duplicate direct CI invocation: "+name);
    assert.ok(!packageScripts["verify:apps"].includes("./tooling/"+name),"duplicate verify:apps invocation: "+name);
  }
  assert.ok(ci.includes("run: node --test ./tooling/ulc-linz-m6-pilot-lifecycle-contract.test.mjs"),
    "standalone M6 lifecycle check must stay in CI");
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
  assertCurrentProtectedProductionWorkflow(prod);
  assert.match(prod,/workflow_dispatch:/);
  assert.match(prod,/refs\/heads\/main/);
  assert.match(prod,/GITHUB_RUN_ATTEMPT/);
  for(const path of [".github/workflows/ulc-linz-stage-worker-update.yml",".github/workflows/ulc-linz-t23-production-rollback.yml"])
    assert.match(readFileSync(at(path),"utf8"),/workflow_dispatch:/);
  for(const path of [".github/workflows/ulc-linz-production-only-source-policy.yml",".github/workflows/ulc-linz-k2-offline-restore.yml"])
    assert.ok(existsSync(at(path)),"protected source or recovery operator missing: "+path);
  const prepare=prod.split("  n4-pilot-preparation:\n")[1].split("  n4-signing-pilot:\n")[0];
  const apply=prod.split("  n4-production-apply:\n")[1];
  for(const phase of ["preflight","build"])
    assert.ok(prepare.includes("node tooling/ulc-linz-production-only-release.mjs "+phase),"protected preparation phase missing: "+phase);
  for(const phase of ["upload","deploy","record"])
    assert.ok(apply.includes("node tooling/ulc-linz-production-only-release.mjs "+phase),"protected apply phase missing: "+phase);
  const closed=readFileSync(at(".github/workflows/m6-ulc-production-pilot-ingress-deactivation.yml"),"utf8");
  assert.ok(closed.includes("DEACTIVATE-ULC-M6-PILOT-INGRESS"));
});


test("B42-P3/AP8: no live code/test may load retired operator or standalone guard",()=>{
  const retiredNames=[
    "m6-ulc-production-runtime-refresh-config.yml",
    "m6-ulc-private-production-refresh-deploy.yml",
    "ulc-linz-d4-post-migration-reconcile.yml",
    "ulc-linz-d4-migration-apply.yml",
    "ulc-linz-e4e-d-preview-schema-inspect.yml",
    "ulc-linz-e6h-preview-runtime-refresh.yml",
    "ulc-linz-g04-e6h-preview-release.test.mjs",
    "current-preview-refresh-workflow.test.ts",
    "m6-ulc-private-preingress-documentation-auth-smoke.yml",
    "m6-ulc-application-hyperdrive-role-reconcile.yml",
    "ulc-linz-m6-application-hyperdrive-role-reconcile.mjs",
    "ulc-linz-m6-application-hyperdrive-role-reconcile.test.mjs",
    "t08-private-preingress-auth-smoke.mjs",
    "ulc-linz-m6-t08-private-preingress.test.mjs",
    "ulc-linz-p1-preview-69-reconcile.mjs",
    "ulc-linz-p1-preview-69-reconcile.test.mjs",
    "ulc-linz-b32-5b-release-assistant-retirement.test.mjs",
  ];
  for(const path of [
    ".github/workflows/ulc-linz-d4-post-migration-reconcile.yml",
    ".github/workflows/ulc-linz-d4-migration-apply.yml",
    ".github/workflows/ulc-linz-e4e-d-preview-schema-inspect.yml",
    ".github/workflows/ulc-linz-e6h-preview-runtime-refresh.yml",
    "tooling/ulc-linz-g04-e6h-preview-release.test.mjs",
    "apps/ulc-linz/test/current-preview-refresh-workflow.test.ts",
    ".github/workflows/m6-ulc-private-preingress-documentation-auth-smoke.yml",
    ".github/workflows/m6-ulc-application-hyperdrive-role-reconcile.yml",
    "tooling/ulc-linz-m6-application-hyperdrive-role-reconcile.mjs",
    "tooling/ulc-linz-m6-application-hyperdrive-role-reconcile.test.mjs",
    "apps/ulc-linz/tooling/t08-private-preingress-auth-smoke.mjs",
    "tooling/ulc-linz-m6-t08-private-preingress.test.mjs",
    "tooling/ulc-linz-p1-preview-69-reconcile.mjs",
    "tooling/ulc-linz-p1-preview-69-reconcile.test.mjs",
    "tooling/ulc-linz-b32-5b-release-assistant-retirement.test.mjs",
    ".github/workflows/ulc-linz-release-assistant.yml",
    "tooling/ulc-linz-release-assistant.mjs",
    "tooling/ulc-linz-release-assistant.test.mjs",
  ])assert.ok(!existsSync(at(path)),"retired operator or standalone guard restored: "+path);
  const scripts=readFileSync(at("package.json"),"utf8");
  const ci=readFileSync(at(".github/workflows/ci.yml"),"utf8");
  assert.ok(ci.includes("./tooling/ulc-linz-retired-oneoff-production-releases.test.mjs"));
  for(const name of [...retiredNames,"ulc-linz-release-assistant.test.mjs"])
    assert.ok(!scripts.includes(name)&&!ci.includes(name),"retired guard still invoked: "+name);
  // Retain the explicitly authorized D4 Preview lifecycle; never restore the
  // historical push-triggered initial migration or its standalone ACL writer.
  const d4=readFileSync(at(".github/workflows/ulc-linz-d4-preview.yml"),"utf8");
  assert.match(d4,/workflow_dispatch:/);
  assert.match(d4,/run: node \.\/tooling\/ulc-linz-d4-preview-database-access\.mjs >\/dev\/null/);
  assert.match(d4,/run: node \.\/tooling\/ulc-linz-d4-preview-migrate\.mjs/);
  assert.match(d4,/APPBASIS_APPLY_MIGRATIONS: \$\{\{ inputs\.apply/);
  // E6H demanded the exact retired 69-table release state. Keep canonical
  // Stage release/rollback and real calendar, ACL and historical classifier tests.
  for(const path of [
    "tooling/ulc-linz-b31-stage-contract.test.mjs",
    "tooling/ulc-linz-stage-worker-update.test.mjs",
    "tooling/ulc-linz-g04-calendar-v17-preview.test.mjs",
    "tooling/ulc-linz-g04-direct-preview-preflight.test.mjs",
    "apps/ulc-linz/test/registration-calendar-http.test.ts",
    "apps/ulc-linz/test/registration-calendar-editor.test.ts",
    "apps/ulc-linz/test/registration-calendar.postgres.e2e.test.ts",
    "apps/ulc-linz/test/k04-canonical-stage-runtime-readiness.test.ts",
  ])assert.ok(existsSync(at(path)),"current calendar/Stage or historical schema protection missing: "+path);
  for(const path of [
    "tooling/ulc-linz-b31-stage-contract.test.mjs",
    "tooling/ulc-linz-stage-worker-update.test.mjs",
    "tooling/ulc-linz-g04-calendar-v17-preview.test.mjs",
    "tooling/ulc-linz-g04-direct-preview-preflight.test.mjs",
  ])assert.ok(ci.includes("./"+path),"retained Stage or calendar guard must run in CI: "+path);
  // T08 was a one-time pre-ingress synthetic permission grant/revoke test.
  // Keep the actual documentation authorization and real PostgreSQL regression tests.
  for(const path of [
    "apps/ulc-linz/test/training-documentation-access.test.ts",
    "apps/ulc-linz/test/training-documentation-group-scope.test.ts",
    "apps/ulc-linz/test/p4-documentation-real-membership.postgres.e2e.test.ts",
    "apps/ulc-linz/test/training-documentation-write-actor.test.ts",
    "apps/ulc-linz/test/training-documentation-postgres-write-guard.test.ts",
    "tooling/ulc-linz-m6-production-composition-gate-workflow.test.mjs",
  ])assert.ok(existsSync(at(path)),"current documentation permission or composition guard missing: "+path);
  assert.ok(scripts.includes("./tooling/ulc-linz-m6-production-composition-gate-workflow.test.mjs"));
  // The private one-purpose role repair is retired; retain explicit protected
  // general binding recovery and canonical provider origin validation.
  for(const path of [
    ".github/workflows/m6-ulc-production-db-binding.yml",
    "tooling/ulc-linz-m6-production-hyperdrive.mjs",
    "tooling/ulc-linz-m6-production-hyperdrive.test.mjs",
    "tooling/ulc-linz-m6-production-db-binding-workflow.test.mjs",
  ])assert.ok(existsSync(at(path)),"current binding recovery guard missing: "+path);
  const violations=[];
  const pending=["tooling","apps","modules","packages",".github/workflows"].map(at);
  while(pending.length){
    const dir=pending.pop();
    for(const entry of readdirSync(dir,{withFileTypes:true})){
      if(entry.isDirectory()){
        if(!["node_modules","dist",".git","build",".cache","coverage"].includes(entry.name))
          pending.push(resolve(dir,entry.name));
        continue;
      }
      if(!entry.isFile()||!/\.(?:mjs|cjs|js|ts|tsx|json|ya?ml)$/.test(entry.name))
        continue;
      const full=resolve(dir,entry.name);
      if(full===at("tooling/ulc-linz-retired-oneoff-production-releases.test.mjs"))
        continue; // This very test records the retired names in its negative guards.
      const source=readFileSync(full,"utf8");
      for(const retiredName of retiredNames)
        if(source.includes(retiredName))violations.push(full+" -> "+retiredName);
    }
  }
  assert.deepEqual(violations,[],"retired operators still referenced by live source/test (complete inventory)");
});
