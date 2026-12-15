import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {join,resolve,relative} from "node:path";
import {fileURLToPath} from "node:url";
import {PERMANENT_GO,PERMANENT_WORKFLOW,PERMANENT_PLAN} from
  "./ulc-linz-production-only-contract.mjs";

const ROOT=resolve(fileURLToPath(new URL("../",import.meta.url)));
const text=path=>readFileSync(join(ROOT,path),"utf8");
const workflow=text(".github/workflows/"+PERMANENT_WORKFLOW);
const runner=text("tooling/ulc-linz-production-only-release.mjs");
const policy=text(".github/workflows/ulc-linz-production-only-source-policy.yml");
const plan=JSON.parse(text(PERMANENT_PLAN));
const initialFixture=JSON.parse(text("tooling/fixtures/ulc-linz-production-only-first-release.json"));

test("B12 permanent release is ONLY manual, on protected main, never PR/push",()=>{
  assert.match(workflow,/^on:\n  workflow_dispatch:/m);
  assert.doesNotMatch(workflow,/^\s{2}(push|pull_request|workflow_run|schedule):/m);
  assert.match(workflow,/environment: m4-dr/);
  assert.match(workflow,/cancel-in-progress: false/);
  assert.match(workflow,/GITHUB_RUN_ATTEMPT" = "1"/);
  assert.match(workflow,/GITHUB_REF" = "refs\/heads\/main"/);
  assert.match(workflow,/EXPECTED_MAIN_SHA/);
  assert.match(workflow,/PRODUCTION_OPERATOR_GO/);
  assert.ok(workflow.includes(PERMANENT_GO));
  const inputs=workflow.slice(workflow.indexOf("  workflow_dispatch:"),
    workflow.indexOf("\npermissions:"));
  assert.match(inputs,/confirmation:/);
  assert.equal((inputs.match(/^\s{6}[a-z_]+:/gm)||[]).length,1);
});

test("B12 has mandatory ordered go/preflight/build/upload/deploy/record",()=>{
  const steps=["preflight","build","upload","deploy","record"];
  const offsets=steps.map(x=>workflow.indexOf(
    "run: node tooling/ulc-linz-production-only-release.mjs "+x));
  assert.ok(offsets.every(x=>x>=0));
  assert.deepEqual(offsets,[...offsets].sort((a,b)=>a-b));
  assert.ok(workflow.includes("pnpm --filter @appbasis/app-ulc-linz typecheck"));
  assert.ok(workflow.includes("node --test tooling/ulc-linz-production-only-contract.test.mjs"));
  assert.ok(workflow.includes("tooling/ulc-linz-production-only-workflow.test.mjs"));
  assert.ok(workflow.includes("secrets.CLOUDFLARE_API_WRITE_TOKEN"));
  const writeAccess=workflow.indexOf("deployments: write");
  assert.ok(writeAccess>workflow.indexOf("environment: m4-dr"));
  assert.match(policy,/^on:\n  pull_request:/m);
  assert.match(policy,/NO PROVIDER access/);
});

test("B12 runner guards exact main, SHA-reviewed source and signed last release",()=>{
  for(const guard of [
    "assertPermanentOperator","automaticV2Plan",
    "verifyGreenMainCI","assertPreviousProductionReceipt",
    "assertPermanentLiveBaseline","assertPermanentStageOriginIsolation",
    "assertPermanentImmutableLive","assertPermanentNewBindings",
    "assertPermanentAfterDeploy","classifyPermanentCanary",
    "assertT54ProductionHyperdriveReadback",
    "verifyT41EncryptedBackupJobs","assertOriginsStillBound",
    "firstAttemptOnly()","GITHUB_RUN_ID","GITHUB_SHA","main drifted since",
  ]) assert.ok(runner.includes(guard),"missing "+guard);
  // Guard the real shared parser, not the old rename-aware --name-only bug.
  assert.ok(runner.includes('runGit("diff","--name-status","--no-renames",range)'));
  assert.ok(runner.includes('const changes=readChangedPaths(baseline.sourceSha+".."+sha)'));
  assert.ok(runner.includes('const actual=readChangedPaths(plan.baseline.sourceSha+".."+sha)'));
  assert.ok(!runner.includes('git("diff","--name-only"'));
  assert.ok(runner.includes('sourcePr')===false); // use named immutable PR readback variable
  assert.ok(runner.includes('github("/pulls/"+matches[0].number)'));
  assert.ok(runner.includes("verifyV2PRGates"));
  assert.ok(runner.includes('assertSignedPreviousProductionVersion'));
  assert.ok(runner.includes('await firstAttemptOnly()'));
  assert.ok(runner.includes('readPlan()'));
  assert.ok(runner.includes("releaseSha:env("));
  assert.match(plan.reviewed.sourceSha,/^[a-f0-9]{40}$/);
});

test("B33: V1 release fallback is fail-closed; automatic signed V2 is mandatory",()=>{
  assert.match(workflow,/ULC_RELEASE_V2_PLAN:\s*"1"/);
  assert.match(runner,/process\.env\.ULC_RELEASE_V2_PLAN==="1"/);
  assert.match(runner,/V1 manifest fallback retired/);
  assert.match(runner,/await automaticV2Plan\(\)/);
  assert.doesNotMatch(runner,/plan\.policyUpgrade!==undefined/);
  assert.doesNotMatch(runner,/assertPermanentPlan\(/);
  assert.doesNotMatch(runner,/B14_MASTERDATA_POLICY_FILES/);
  assert.doesNotMatch(runner,/await readFile\(join\(ROOT,PERMANENT_PLAN\)/);
  assert.match(runner,/assertPreviousProductionReceipt/);
  assert.match(runner,/verifyGreenMainCI/);
});

test("B12 Production-only upload and 100% switch never target Stage",()=>{
  assert.match(runner,/\"--name\",K04_PRODUCTION_WORKER/);
  assert.doesNotMatch(runner,/\"--name\",K04_STAGE_WORKER/);
  assert.match(runner,/\"versions\",\"upload\"/);
  assert.match(runner,/\"versions\",\"deploy\"/);
  assert.match(runner,/s\.newVersion\+\"@100%\"/);
  assert.match(runner,/\"--dry-run\"/);
  assert.match(runner,/\"stage\",stageFile/);
  assert.match(runner,/\"production\",prodFile/);
  assert.match(runner,/stablePasses>=2/);
  assert.match(runner,/assertOriginsStillBound\(s\)/);
  assert.match(runner,/js\.includes\(\"youthSharedStatisticsDefaultRange\"\)/);
  assert.match(runner,/!js\.includes\(\"function resetKindertrainingSelection\(\"/);
  assert.doesNotMatch(workflow,/\brun:.*(?:k04-canonical-production-recovery|k05-production-first-release)/);
});

test("B12 historical K05/B01–B11 fixture never pins subsequent manifests",()=>{
  assert.equal(initialFixture.version,1);
  assert.equal(initialFixture.sourceDiffPaths.length,47);
  assert.equal(initialFixture.reviewed.pullRequest,902);
  assert.equal(initialFixture.reviewed.sourceSha,
    "b64eff8ba4d9a92797e7862432b55397f47c68c1");
  assert.equal(initialFixture.baseline.sourceSha,
    "d2ed4e2a3210c2caeeb55e18f1c047c2c5ebcfb7");
  assert.equal(initialFixture.baseline.deploymentReceiptId,8493427173);
  assert.equal(initialFixture.baseline.runId,48960206345);
  assert.equal(initialFixture.baseline.environment,"ulc-linz-k05-production-first-evidence");
  // Only release-independent shape is asserted against the active plan.
  assert.equal(plan.version,1);
  assert.match(plan.releaseId,/^[a-z0-9][a-z0-9-]{4,80}$/);
  assert.match(plan.reviewed.sourceSha,/^[a-f0-9]{40}$/);
  assert.match(plan.baseline.sourceSha,/^[a-f0-9]{40}$/);
  assert.ok(Array.isArray(plan.sourceDiffPaths)&&plan.sourceDiffPaths.length>0);
  assert.deepEqual(plan.sourceDiffPaths,
    [...new Set(plan.sourceDiffPaths)].sort());
  assert.ok(workflow.includes("workflow_dispatch"));
  assert.ok(!workflow.includes("ULC-K05-PRODUCTION-FIRST-WORKER-ONLY"));
  assert.ok(policy.includes(PERMANENT_PLAN));
});

test("B12 recovery artifact is sanitized, always retained before cleanup",()=>{
  const i=workflow.indexOf("name: ulc-permanent-production-recovery-");
  const cleanup=workflow.indexOf("Cleanup ONLY");
  assert.ok(i>0&&cleanup>i);
  assert.match(workflow,/retention-days: 30/);
  assert.match(workflow,/if: always\(\)/);
  assert.match(runner,/createPermanentRecoveryJournal/);
  assert.ok(!runner.includes("K05_RECOVERY_JOURNAL "));
  assert.match(runner,/await rm\(secretFile,\{force:true\}\)/);
  assert.match(runner,/\"mode\".*cleanup|cleanup\(\)/s);
});


test("B42 every direct Production-only/V2 admission import triggers independent source policy",()=>{
  // The PR/push path filters are security-relevant: a changed verifier helper
  // must not silently skip the independent no-provider source-policy run.
  const filters=trigger=>{
    const start=policy.indexOf("  "+trigger+":");
    const end=trigger==="pull_request"
      ?policy.indexOf("\n  push:",start)
      :policy.indexOf("\npermissions:",start);
    assert.ok(start>=0&&end>start,"missing policy "+trigger);
    const block=policy.slice(start,end);
    return [...block.matchAll(/^      - "([^"]+)"$/gm)].map(m=>m[1]);
  };
  const pathMatches=(glob,path)=>{
    const re="^"+glob.split("*")
      .map(x=>x.replaceAll(".","\\.")).join(".*")+"$";
    return new RegExp(re).test(path);
  };
  const scriptFiles=[
    "tooling/ulc-linz-production-only-release.mjs",
    "tooling/ulc-linz-release-v2-admission.mjs",
  ];
  const deps=new Set();
  for(const name of scriptFiles){
    const src=text(name);
    for(const entry of src.matchAll(/from\s+["'](\.{1,2}\/[^"']+)["']/g)){
      deps.add(name+"::"+entry[1]);
    }
  }
  assert.ok(deps.size>=8,"direct release imports unexpectedly missing");
  const protectedPaths=[...deps].map(x=>{
    const [name,relativeImport]=x.split("::");
    return relative(ROOT,resolve(ROOT,name,"..",relativeImport))
      .replaceAll(String.fromCharCode(92),"/");
  });
  assert.ok(protectedPaths.includes("tooling/ulc-linz-v2-reviewed-retirement-bridge.mjs"));
  assert.ok(protectedPaths.includes("tooling/ulc-linz-release-provenance.mjs"));
  assert.ok(protectedPaths.includes("packages/database/src/node-runtime.mjs"));
  for(const trigger of ["pull_request","push"]){
    const paths=filters(trigger);
    assert.ok(paths.length>=10);
    for(const path of protectedPaths)
      assert.ok(paths.some(glob=>pathMatches(glob,path)),
        "missing B42 "+trigger+" source-policy coverage: "+path);
  }
  assert.doesNotMatch(policy,/workflow_dispatch:/);
});
