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
  "tooling/ulc-linz-t11-live-release.test.mjs",
  "tooling/ulc-linz-t13-ui-release.test.mjs",
  "tooling/ulc-linz-t14-calendar-release.test.mjs",
  "tooling/ulc-linz-t15-calendar-release.test.mjs",
  "tooling/ulc-linz-t16-mobile-ux-release.test.mjs",
  "tooling/ulc-linz-t17-privacy-release.test.mjs",
  "tooling/ulc-linz-t18-user-admin-release.test.mjs",
  "tooling/ulc-linz-t19-canonical-banner-release.test.mjs"
];
const removedWorkflowOnlyContracts=[
  "ulc-linz-t11-live-release-workflow.test.mjs",
  "ulc-linz-t13-ui-release-workflow.test.mjs",
  "ulc-linz-t14-calendar-release-workflow.test.mjs",
  "ulc-linz-t15-calendar-release-workflow.test.mjs",
  "ulc-linz-t16-mobile-ux-workflow.test.mjs",
  "ulc-linz-t17-privacy-workflow.test.mjs",
  "ulc-linz-t18-user-admin-workflow.test.mjs",
];

test("B19: all historical provider/security source contracts remain present and are executed by CI",()=>{
  const ci=readFileSync(at(".github/workflows/ci.yml"),"utf8");
  for(const path of providerContracts){
    assert.equal(existsSync(at(path)),true,"still-consumed source/provider negative test must remain: "+path);
    assert.ok(ci.includes("./"+path),"central CI must still execute the source/provider contract: "+path);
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
  ".github/workflows/ulc-linz-t54-stage-only-source-policy.yml"
]);
const protectedEntryPoints=Object.freeze([
  ".github/workflows/ulc-linz-production-only-release.yml",
  ".github/workflows/ulc-linz-production-only-source-policy.yml",
  ".github/workflows/ulc-linz-k2-encrypted-backup.yml",
  ".github/workflows/ulc-linz-k2-isolated-restore.yml",
  ".github/workflows/ulc-linz-k2-offline-restore.yml",
  ".github/workflows/ulc-linz-t23-production-rollback.yml",
  ".github/workflows/ulc-linz-t54-stage-exact-rollback.yml",
  ".github/workflows/ulc-linz-t54-stage-guard-recovery.yml",
  ".github/workflows/ulc-linz-canonical-origin-audit.yml"
]);

test("B19 bulk retirement: 20 legacy one-time entrypoints are absent, nine recovery/release guards retained",()=>{
  for(const path of additionalOneOffEntrypoints){
    assert.equal(existsSync(at(path)),false,"obsolete one-off workflow still present: "+path);
  }
  for(const path of protectedEntryPoints){
    assert.equal(existsSync(at(path)),true,"essential current/recovery workflow missing: "+path);
  }
});
test("B19 bulk retirement: no surviving workflow invokes a retired YAML entrypoint",()=>{
  const workflowDir=at(".github/workflows");
  for(const file of readdirSync(workflowDir).filter(x=>/\.ya?ml$/.test(x))){
    const body=readFileSync(at(".github/workflows/"+file),"utf8");
    for(const obsolete of additionalOneOffEntrypoints){
      const name=basename(obsolete);
      assert.ok(!body.includes(name),"remaining workflow "+file+" still references retired "+name);
    }
  }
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
  "tooling/ulc-linz-t54-option-overlay.test.mjs",
  "tooling/ulc-linz-t54-stage-readiness.test.mjs"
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
