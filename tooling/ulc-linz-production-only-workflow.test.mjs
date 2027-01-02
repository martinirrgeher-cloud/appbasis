import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {join,resolve,posix} from "node:path";
import {fileURLToPath} from "node:url";
import {PERMANENT_GO,PERMANENT_WORKFLOW,PERMANENT_PLAN} from
  "./ulc-linz-production-only-contract.mjs";

import {LEGACY_SOURCE_POLICY_PATHS,SOURCE_POLICY_PATHS,SOURCE_POLICY_LEGACY_MAIN,SOURCE_POLICY_N46_MAIN,
  requiresSourcePolicy,requiresLegacySourcePolicy,requiresSourcePolicyAt} from "./ulc-linz-production-only-ap12.mjs";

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
  assert.ok(!workflow.includes(PERMANENT_GO));
  const historical=workflow.split("  production-only-worker:\n")[1].split("  n4-pilot-preparation:\n")[0];
  const selector=historical.split("\n")[0];
  assert.match(selector,/ULC-AP18-RECOVERY-APPROVED/);
  assert.match(selector,/ULC-V28-MIGRATION-APPROVED/);
  assert.doesNotMatch(selector,/ULC-PRODUCTION-ONLY-APPROVED/);
  assert.match(historical,/else\s+exit 1 # normal Worker updates require N4/);
  assert.match(runner,/const mode=protectedN46ControllerMode\(process.env\)/);
  assert.ok(runner.includes("opsCandidate?OPS_MODE"));
  assert.ok(runner.includes('confirmation:env("PRODUCTION_OPERATOR_GO")'));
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
  assert.ok(runner.includes('const fullChanges=readChangedPaths(liveBaseline.sourceSha+".."+sha)'));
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
  assert.match(workflow,/if: "always\(\) && !startsWith\(inputs.confirmation, 'ULC-V28-MIGRATION-APPROVED:'\)"/);
  assert.match(runner,/createPermanentRecoveryJournal/);
  assert.ok(!runner.includes("K05_RECOVERY_JOURNAL "));
  assert.match(runner,/await rm\(secretFile,\{force:true\}\)/);
  assert.match(runner,/\"mode\".*cleanup|cleanup\(\)/s);
});

test("AP5.1 V24 recovery is read-only old-Worker preflight only, new LIVE checks stay strict",()=>{
  const preflight=runner.slice(runner.indexOf("async function preflight(){"),runner.indexOf("async function digest(dir)"));
  const deploy=runner.slice(runner.indexOf("async function deploy(){"),runner.indexOf("async function record(){"));
  assert.match(preflight,/plan\.sourceMode===V24_BOOTSTRAP_MODE&&git\("rev-parse","HEAD\^"\)\.trim\(\)===V24_PRIVACY_MAIN/);
  assert.ok(preflight.indexOf("dbEvidence=await dbReadOnly(dbOptions)")<preflight.indexOf("isV24OldWorkerRecovery({"));
  assert.ok(preflight.includes("must(v24OldWorkerRecovery,"));
  assert.ok(preflight.includes("await protectedHttp(K04_PRODUCTION_URL,{v24OldWorkerRecovery})"));
  assert.ok(preflight.includes("Promise.all([dbReadOnly(dbOptions),protectedHttp(K04_PRODUCTION_URL)])"));
  assert.ok(runner.includes("must(!expectNew||!v24OldWorkerRecovery"));
  assert.ok(deploy.includes("expectNew:true"));
  assert.ok(!deploy.includes("v24OldWorkerRecovery"));
  assert.ok(deploy.includes("stablePasses>=2"));
});

test("AP5.1 receipt-only workflow has no deploy, upload, DDL or provider write token",()=>{
  const w=text(".github/workflows/ulc-linz-production-only-reconcile.yml");
  assert.match(w,/^on:\n  workflow_dispatch:/m);
  assert.match(w,/environment: m4-dr/);
  assert.match(w,/group: m6-ulc-production-runtime-config/);
  assert.match(w,/ULC-AP51-RECEIPT-ONLY-APPROVED/);
  // Comments are not executable workflow configuration. Retain all checks
  // on every non-comment line, including env definitions and shell commands.
  const executable=w.split("\n").filter(line=>!/^\s*#/.test(line)).join("\n");
  assert.doesNotMatch(executable,/CLOUDFLARE_API_WRITE_TOKEN|wrangler|\.mjs (?:upload|deploy|preflight|build|record)\b/i);
  assert.match(w,/\.mjs reconcile-check/);
  assert.match(w,/\.mjs reconcile-record/);
  const proof=runner.slice(runner.indexOf("async function reconcileProof(){"),runner.indexOf("async function cleanup(){"));
  assert.equal((proof.match(/await protectedHttp\(K04_PRODUCTION_URL,\{expectNew:true,requireVideoLab:true,requireRoleProfiles:true\}\)/g)||[]).length,2);
  assert.ok(proof.includes("assertPermanentImmutableLive"));
  assert.ok(proof.includes("await readReconcileJournal()"));
  assert.ok(proof.includes("ref:p.sourceSha"));
  assert.ok(proof.includes("reconciliationSourceSha:env(\"GITHUB_SHA\")"));
  assert.doesNotMatch(proof,/wrangler|CLOUDFLARE_API_WRITE_TOKEN|retryTransientRuntime:true/);
  const smoke=runner.slice(runner.indexOf("async function protectedHttp("),runner.indexOf("async function dbReadOnly("));
  assert.match(smoke,/if\(isRetryableRolloutRuntime[\s\S]*?return false;/);
  const deploy=runner.slice(runner.indexOf("async function deploy(){"),runner.indexOf("async function record(){"));
  assert.match(deploy,/expectNew:true,retryTransientRuntime:true/);
  assert.match(deploy,/stablePasses=browserVisible\?stablePasses\+1:0/);
  assert.match(deploy,/must\(stablePasses===2/);
});

test("AP18 existing-upload recovery skips upload/build, preserves protected deploy and actual-source receipt",()=>{
  const build=workflow.slice(workflow.indexOf("      - name: OFFLINE build"),workflow.indexOf("      - name: Upload single NEW"));
  const upload=workflow.slice(workflow.indexOf("      - name: Upload single NEW"),workflow.indexOf("      - name: AP18 verify existing upload"));
  const prep=workflow.slice(workflow.indexOf("      - name: AP18 verify existing upload"),workflow.indexOf("      - name: Immutable pre-deploy"));
  for(const step of [build,upload])assert.match(step,/!startsWith\(inputs.confirmation, 'ULC-AP18-RECOVERY-APPROVED:'\)/);
  assert.match(prep,/if: startsWith\(inputs.confirmation, 'ULC-AP18-RECOVERY-APPROVED:'\)/);
  assert.doesNotMatch(prep,/CLOUDFLARE_API_WRITE_TOKEN/);
  assert.match(runner,/async function upload\(\)\{\s*guard\(\);requireMutationMode\(\);must\(!recoveryRequested\(\)/);
  assert.match(runner,/async function build\(\)\{\s*guard\(\);must\(!recoveryRequested\(\)/);
  assert.match(runner,/assertAp18UploadJournal\(JSON.parse\(runCommandZip/);
  assert.match(runner,/ref:targetSource\(s\),auto_merge:false/);
  assert.match(runner,/mainSha:targetSource\(s\),canary:prodCanary/);
  assert.match(runner,/assertAp18RecoveryState\(s,\{policySha:env\("GITHUB_SHA"\),phase:"uploaded"\}\)/);
});

test("AP18 V26 readiness is retained from the verified live baseline on every successor preflight",()=>{
  const preflight=runner.slice(runner.indexOf("async function preflight(){"),runner.indexOf("async function digest(dir)"));
  const db=runner.slice(runner.indexOf("async function dbReadOnly("),runner.indexOf("async function preflight(){"));
  assert.ok(preflight.indexOf("await sourceAndMainFence()")<preflight.indexOf("requiresAp18V26(plan"));
  assert.match(preflight,/requiresAp18V26\(plan,\(a,b\)=>git\("merge-base","--all",a,b\)\)/);
  assert.match(preflight,/const dbOptions=\{ap18V26,ap13:ap18V26\|\|/);
  assert.match(preflight,/dbReadOnly\(dbOptions\)/);
  assert.match(db,/if\(ap18V26\)\{[\s\S]*?x\?\.tables===ap18OwnerModel\.catalog\[schemaVersion\]\.tableCount[\s\S]*?additiveMigration===null/);
  assert.match(db,/verifyAp13Ready\(tx,ap18OwnerModel,\{ap18V26:true\}\)/);
  assert.match(db,/tableCount=ap18ProductionDbShape\(x,\{\.\.\.v26\[0\],exactAcl,calendar:true,ownerInventory:true\}\)/);
});

test("V27 release keeps source review, signed lineage and read-only separate retention credential",()=>{
  const policy=readFileSync(new URL("./ulc-linz-production-only-release.mjs",import.meta.url),"utf8");
  const workflow=readFileSync(new URL("../.github/workflows/ulc-linz-production-only-release.yml",import.meta.url),"utf8");
  assert.match(policy,/requireCanonical:ap18Candidate\|\|v27Candidate/);
  assert.match(policy,/V27_REVIEWED_HEAD\+"\^\{tree\}"/);
  assert.match(policy,/verifyV27ReleaseDatabase\(tx,v27Phase\)/);
  assert.match(policy,/v27Phase:"pre"/);
  assert.match(policy,/v27Phase:"post"/);
  assert.match(policy,/v27SchemaAtRelease:s.v27Phase==="pre"\?"V26":"V27"/);
  assert.match(policy,/retentionDb\.client\.begin[\s\S]*?SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY/);
  assert.equal((workflow.split(/^  n4-pilot-preparation:/m)[0].match(/ULC_LINZ_PROTECTED_RETENTION_DATABASE_URL: /g)||[]).length,2);
  assert.match(workflow,/ULC_LINZ_PROTECTED_RETENTION_DATABASE_URL: [^\n]+[\s\S]*?release\.mjs preflight/);
  assert.doesNotMatch(policy,/planV27Migration\(/);
});


// Preserve the protected-path contract while making the PR check always present.
test("B42-P1 source policy covers every direct local import and completes on unrelated PRs",async()=>{
  const entrypoints=[
    "tooling/ulc-linz-production-only-release.mjs",
    "tooling/ulc-linz-release-v2-admission.mjs",
  ];
  const deps=new Set(entrypoints);
  for(const entry of entrypoints){
    for(const match of text(entry).matchAll(/(?:\bfrom\s+|\bimport\s*(?:\(\s*)?)["'](\.{1,2}\/[^"']+)["']/g)){
      deps.add(posix.normalize(posix.join(posix.dirname(entry),match[1])));
    }
  }
  for(const sentinel of ["packages/database/src/node-runtime.mjs","tooling/ulc-linz-release-provenance.mjs","apps/ulc-linz/worker/role-profile-schema-readiness.ts"]){
    assert.ok(deps.has(sentinel),"Expected direct-import sentinel: "+sentinel);
  }
  const triggers=policy.slice(policy.indexOf("\non:\n"),policy.indexOf("\npermissions:"));
  assert.match(triggers,/^\non:\n  pull_request:\n    branches: \[main\]\n  push:/);
  const push=triggers.match(/^  push:\n    branches: \[main\]\n    paths:\n([\s\S]+)$/m);
  assert.ok(push,"Missing main-push path filter");
  const filterPaths=push[1].trimEnd().split("\n").map(line=>{
    const match=line.match(/^      - "([A-Za-z0-9._/*-]+)"$/);
    assert.ok(match&&!match[1].includes("**"),"Unsupported path filter: "+line);
    return match[1];
  });
  assert.deepEqual(filterPaths,SOURCE_POLICY_PATHS,"Release admission and push path filters differ");
  assert.deepEqual([...deps].filter(path=>!requiresSourcePolicy([{path}])).sort(),[],
    "Uncovered source-policy dependencies");
  assert.match(policy,/^  source-policy-no-provider:\n/m);
  const steps=policy.slice(policy.indexOf("\n    steps:\n")).split(/^      - /m).slice(1);
  assert.match(steps[0],/^uses: actions\/checkout@/);
  assert.match(steps[1],/^name: Determine source-policy applicability[\s\S]*?\n        id: scope\n/);
  assert.equal(steps.length,7);
  for(const step of steps.slice(2)){
    assert.match(step,/^        if: steps\.scope\.outputs\.required != 'false'$/m);
  }
  // Execute the actual dependency-free workflow classifier against real Git
  // history, not a second hand-written matcher. Failure must not mean skip.
  const source=steps[1].match(/node --input-type=module <<'JS'\n([\s\S]*?)\n          JS/);
  assert.ok(source,"Missing executable scope classifier");
  const {mkdtempSync,mkdirSync,writeFileSync,rmSync,renameSync}=await import("node:fs");
  const {tmpdir}=await import("node:os");
  const {dirname}=await import("node:path");
  const {execFileSync,spawnSync}=await import("node:child_process");
  const dir=mkdtempSync(join(tmpdir(),"b42-source-scope-"));
  const file=join(dir,".github/workflows/ulc-linz-production-only-source-policy.yml");
  const output=join(dir,".git","scope-output");
  const git=(...args)=>execFileSync("git",args,{cwd:dir,encoding:"utf8",stdio:["ignore","pipe","pipe"]}).trim();
  const write=(path,data)=>{const target=join(dir,path);mkdirSync(dirname(target),{recursive:true});writeFileSync(target,data);};
  const commit=message=>{git("add","-A");git("commit","-qm",message);return git("rev-parse","HEAD");};
  const scope=(base,head,event="pull_request")=>{
    rmSync(output,{force:true});
    const result=spawnSync(process.execPath,["--input-type=module"],{
      cwd:dir,input:source[1],encoding:"utf8",env:{...process.env,
        GITHUB_EVENT_NAME:event,PR_BASE_SHA:base,PR_HEAD_SHA:head,GITHUB_OUTPUT:output},
    });
    if(result.status!==0) return {status:result.status,stderr:result.stderr};
    return {status:result.status,output:readFileSync(output,"utf8").trim()};
  };
  try{
    git("init","-q");git("config","user.email","fixture@example.invalid");git("config","user.name","Fixture");
    git("config","commit.gpgsign","false");
    write(".github/workflows/ulc-linz-production-only-source-policy.yml",policy);
    write("tooling/ulc-linz-production-only-fixture.mjs","protected");
    const base=commit("base");
    write("docs/unrelated.md","unrelated");
    write("tooling/ulc-linz-production-only-sub/file.mjs","nested, not matched by single star");
    const ordinary=commit("ordinary");
    assert.deepEqual(scope(base,ordinary),{status:0,output:"required=false"});
    write("packages/database/src/node-runtime.mjs","exact protected path");
    const sensitive=commit("sensitive");
    assert.deepEqual(scope(ordinary,sensitive),{status:0,output:"required=true"});
    renameSync(join(dir,"tooling/ulc-linz-production-only-fixture.mjs"),join(dir,"tooling/unrelated.mjs"));
    const renamed=commit("rename out of protected scope");
    assert.deepEqual(scope(sensitive,renamed),{status:0,output:"required=true"});
    assert.deepEqual(scope("","", "push"),{status:0,output:"required=true"});
    assert.notEqual(scope("bad",renamed).status,0);
    assert.notEqual(scope("f".repeat(40),renamed).status,0);
    writeFileSync(file,policy.replace("    paths:\n","    paths-ignore:\n"));
    assert.notEqual(scope(base,ordinary).status,0);
  }finally{rmSync(dir,{recursive:true,force:true});}
});


test("B42-P1 admission requires new path gates without rewriting historic CI evidence",()=>{
  for(const pattern of SOURCE_POLICY_PATHS){
    const path=pattern.replace("*","b42");
    const files=[{path,status:"M"}];
    assert.equal(requiresSourcePolicy(files),true,path);
    assert.equal(requiresLegacySourcePolicy(files),LEGACY_SOURCE_POLICY_PATHS.includes(pattern),path);
    const commit="a".repeat(40);
    const classify=ancestor=>requiresSourcePolicyAt(files,commit,(a,b)=>{
      assert.equal(a,commit);
      assert.ok([SOURCE_POLICY_LEGACY_MAIN,SOURCE_POLICY_N46_MAIN].includes(b));
      return ancestor?commit:b;
    });
    assert.equal(classify(false),true,path);
    assert.equal(classify(true),requiresLegacySourcePolicy(files),path);
  }
  const n46Files=[{path:"tooling/ulc-linz-release-n46-protocol.mjs",status:"A"}],revision="a".repeat(40);
  assert.equal(requiresSourcePolicyAt(n46Files,revision,(a,b)=>b===SOURCE_POLICY_N46_MAIN?a:b),false);
  assert.equal(requiresSourcePolicyAt(n46Files,revision,(_a,b)=>b),true);
  for(const path of ["docs/unrelated.md","tooling/ulc-linz-production-only-sub/file.mjs","packages/database/src/node-runtimeXmjs"]){
    assert.equal(requiresSourcePolicy([{path}]),false,path);
  }
  assert.match(runner,/requiresSourcePolicyAt\(readChangedPaths\(sha\+"\^1\.\."\+sha\),sha,/);
  assert.match(runner,/requiresSourcePolicyAt\(priorChanges,segmentSha,/);
  assert.throws(()=>requiresSourcePolicyAt([{path:"packages/database/src/node-runtime.mjs"}],"invalid",()=>""),/STOP/);
  assert.throws(()=>requiresSourcePolicyAt([{path:"packages/database/src/node-runtime.mjs"}],"a".repeat(40),()=>{throw Error("missing history")}),/missing history/);
});

test("AP26 revalidates the same real backup during preflight and before every provider write",()=>{
 const pre=runner.slice(runner.indexOf("async function preflight(){"),runner.indexOf("async function digest(dir)"));
 assert.match(pre,/let backupRunId=plan\.v28WorkerFirst\|\|plan\.v28Update\?null:await recentBackup\(/);
 assert.match(pre,/v28Checkpoint=await requireV28CheckpointEvidence\(undefined,plan\.v28Update\?82:81\)/);
 assert.match(pre,/backupRunId=v28Checkpoint\.backupRunId/);
 const selection=runner.slice(runner.indexOf("async function recentBackup("),runner.indexOf("async function requirePinnedBackupEvidence("));
 assert.match(selection,/verifyT41PinnedBackupJobs\(\{expectedRunId:run\.id,run,jobs\}\)/);
 for(const [phase,next] of [["upload","deploy"],["deploy","record"]]){
  const body=runner.slice(runner.indexOf("async function "+phase+"(){"),runner.indexOf("async function "+next+"(){"));
  const at=body.indexOf("await requirePinnedBackupEvidence(s.backupRunId");
  assert.ok(at>body.indexOf("await liveFence(s)"));
  assert.ok(at<body.indexOf('requireCurrentProviderEvidence("'+phase+'")'));
  assert.ok(at<body.indexOf('"versions","'+phase+'"'));
 }
 const helper=runner.slice(runner.indexOf("async function requirePinnedBackupEvidence("),runner.indexOf("async function worker(name)"));
 assert.match(helper,/verifyT41PinnedBackupJobs\(\{expectedRunId:id,run,jobs\}\)/);
});

test("AP26 restore live-table recheck gets only the existing application-role DB secret in every required step",()=>{
  // Actions env is step-local; a global text match would miss the original P1.
  const steps=workflow.split(/^  n4-pilot-preparation:/m)[0].split(/^      - /m).slice(1);
  const variable="ULC_LINZ_PRODUCTION_DATABASE_URL";
  const expected="$"+"{{ secrets."+variable+" }}";
  const releaseSteps=new Map();
  for(const step of steps){
    const command=step.match(/^        run: node tooling\/ulc-linz-production-only-release\.mjs (\S+)$/m);
    if(!command)continue;
    const phase=command[1];
    assert.ok(!releaseSteps.has(phase),"duplicate release phase "+phase);
    const block=step.match(/^        env:\n((?: {10}[^\n]+\n)+)/m)?.[1]??"";
    const env=new Map();
    for(const line of block.trimEnd().split("\n").filter(Boolean)){
      const entry=line.match(/^ {10}([A-Z_0-9]+): (.+)$/);
      assert.ok(entry,"unexpected step env entry: "+phase);
      assert.ok(!env.has(entry[1]),"duplicate binding: "+phase+" "+entry[1]);
      env.set(entry[1],entry[2]);
    }
    releaseSteps.set(phase,env);
    if(phase==="upload"||phase==="deploy"||phase==="record"){
      assert.equal(env.get("ULC_LINZ_PRODUCTION_MIGRATION_DATABASE_URL"),undefined);
      assert.equal(env.get("ULC_LINZ_PROTECTED_RETENTION_DATABASE_URL"),undefined);
      assert.equal(env.get("ULC_LINZ_SECURITY_LOG_INGEST_DATABASE_URL"),undefined);
    }
  }
  assert.deepEqual([...releaseSteps].filter(([,env])=>env.has(variable)).map(([phase])=>phase),
    ["preflight","upload","deploy","record","migrate-v28"]);
  for(const phase of ["preflight","upload","deploy","record"]){
    assert.equal(releaseSteps.get(phase)?.get(variable),expected,"missing/wrong application DB secret in "+phase);
  }
  assert.equal(releaseSteps.get("build")?.get(variable),undefined);
  const record=runner.slice(runner.indexOf("async function record(){"),runner.indexOf("async function verifyAp18RecoveryPolicy("));
  assert.ok(record.indexOf("await requireV28WriteBoundary(s)")>=0&&record.indexOf("await requireV28WriteBoundary(s)")<record.indexOf('github("/deployments",{method:"POST"'));
  // The job-level environment must not expose the database credential to other steps.
  assert.doesNotMatch(workflow.split(/^    steps:/m)[0],/ULC_LINZ_PRODUCTION_DATABASE_URL/);
  const readCount=runner.slice(runner.indexOf("async function currentRestoreTableCount(){"),
    runner.indexOf("async function requireRestoreEvidence("));
  assert.match(readCount,/createPostgresDatabase\(env\("ULC_LINZ_PRODUCTION_DATABASE_URL"\)\)/);
  assert.match(readCount,/REPEATABLE READ, READ ONLY/);
  for(const [phase,next] of [["upload","deploy"],["deploy","record"]]){
    const body=runner.slice(runner.indexOf("async function "+phase+"(){"),runner.indexOf("async function "+next+"(){"));
    const recheck=body.indexOf("await requireRestoreEvidence(await currentRestoreTableCount(),s.restoreEvidence)");
    assert.ok(recheck>=0&&recheck<body.indexOf('"versions","'+phase+'"'),"missing restore recheck before "+phase);
  }
});

test("AP24 migration mode never reaches original Worker writes or build, and shares the same protected concurrency lane",()=>{
  const steps=workflow.split(/^      - /m).slice(1);
  const migration=steps.find(s=>s.includes("release.mjs migrate-v28"));
  assert.ok(migration);
  assert.match(migration,/if: startsWith\(inputs.confirmation, 'ULC-V28-MIGRATION-APPROVED:'\)/);
  assert.match(migration,/ULC_LINZ_PRODUCTION_MIGRATION_DATABASE_URL:/);
  assert.doesNotMatch(migration,/CLOUDFLARE_API_WRITE_TOKEN|wrangler|release\.mjs (?:build|upload|deploy|record)\b/);
  for(const phase of ["preflight","build","upload","deploy","record"]){
    const step=steps.find(s=>s.includes("release.mjs "+phase));
    assert.match(step,/!startsWith\(inputs.confirmation, 'ULC-V28-MIGRATION-APPROVED:'\)/,phase);
  }
  assert.equal((workflow.match(/^  production-only-worker:/gm)||[]).length,1);
  assert.match(workflow,/group: m6-ulc-production-runtime-config/);
});
