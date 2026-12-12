import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {resolve} from "node:path";
import {K04_FIX_WORKFLOW,K04_FIX_GO} from "./ulc-linz-k04-stage-fix-contract.mjs";

const ROOT=resolve(fileURLToPath(new URL("../",import.meta.url)));
const read=path=>readFile(resolve(ROOT,path),"utf8");

test("K04 Stage FIX is a distinct, manual, first-attempt, Stage-only one-shot workflow",async()=>{
  const yaml=await read(".github/workflows/"+K04_FIX_WORKFLOW);
  assert.match(yaml,/^on:\n  workflow_dispatch:/m);
  assert.doesNotMatch(yaml,/^  (?:push|pull_request|schedule|workflow_run):/m);
  assert.match(yaml,/github\.event_name == 'workflow_dispatch'/);
  assert.match(yaml,/github\.ref == 'refs\/heads\/main'/);
  assert.match(yaml,/GITHUB_RUN_ATTEMPT" = "1"/);
  assert.match(yaml,/environment: generated-preview-ulc-linz/);
  assert.match(yaml,/group: m6-ulc-production-runtime-config/);
  assert.match(yaml,/cancel-in-progress: false/);
  assert.match(yaml,/inputs\.confirmation/);
  assert.ok(yaml.includes(K04_FIX_GO));
  assert.doesNotMatch(yaml,/environment:\s*(?:m4-dr|ulc-linz-production)/);
  assert.doesNotMatch(yaml,/ulc-linz-k04-canonical-stage-recovery\.mjs/);
  assert.doesNotMatch(yaml,/ulc-linz-t(?:14|15|52|54).*\.mjs (?:deploy|release|apply)/);
  assert.doesNotMatch(yaml,/node tooling\/.*(?:migrate|grant|backup).*\.mjs/);
});
test("K04 FIX workflow runs all fenced phases in-order, without automatic retries",async()=>{
  const yaml=await read(".github/workflows/"+K04_FIX_WORKFLOW);
  const script="node tooling/ulc-linz-k04-stage-fix-release.mjs ";
  const phases=["preflight","build","deploy","record","cleanup"];
  const offsets=phases.map(x=>yaml.indexOf(script+x));
  assert.ok(offsets.every(x=>x>=0));
  assert.deepEqual(offsets.slice().sort((a,b)=>a-b),offsets);
  assert.match(yaml,/if: always\(\)/);
  assert.match(yaml,/node --test tooling\/ulc-linz-k04-stage-fix-contract\.test\.mjs/);
  assert.match(yaml,/node --check tooling\/ulc-linz-k04-stage-fix-release\.mjs/);
  assert.equal((yaml.match(/\bworkflow_dispatch\b/g)||[]).length>=2,true);
});
test("K04 fix runner has READ ONLY database preflight, one Stage deploy and exact single target",async()=>{
  const code=await read("tooling/ulc-linz-k04-stage-fix-release.mjs");
  const runnerCalls=code.match(/command\("pnpm",\["exec","wrangler","deploy"/g)||[];
  assert.equal(runnerCalls.length,1);
  assert.match(code,/--name",K04_STAGE_WORKER/);
  assert.doesNotMatch(code,/--name",K04_PRODUCTION_WORKER/);
  assert.match(code,/SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY/);
  assert.match(code,/verifyRecovery\(/);
  assert.match(code,/renderK04StageCalendarRestoreConfig\(/);
  assert.match(code,/assertK04FixStageBindingDelta\(/);
  assert.match(code,/assertK04FixProductionUnchanged\(/);
  assert.match(code,/assertK04UnchangedHyperdriveOrigins\(/);
  assert.match(code,/stableStageSmoke\(/);
  assert.match(code,/assertK04FixWorkerIsolation\(/);
  assert.match(code,/noPriorFix\(\)/);
  assert.doesNotMatch(code,/github\("\/actions\/runs\/48876816148"[^)]*\{method:"POST"/);
});
