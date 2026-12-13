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
  "ulc-linz-t19-canonical-banner-workflow.test.mjs"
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
