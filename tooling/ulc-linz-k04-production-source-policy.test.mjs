import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {resolve} from "node:path";
import {K04_PROD_GO,K04_PROD_WORKFLOW,K04_ACCEPTED_STAGE_SHA} from
  "./ulc-linz-k04-production-contract.mjs";
const ROOT=resolve(fileURLToPath(new URL("../",import.meta.url)));
const read=path=>readFile(resolve(ROOT,path),"utf8");

test("K04 Production is separate manual first-attempt only with locked PROD environment",async()=>{
  const yaml=await read(".github/workflows/"+K04_PROD_WORKFLOW);
  assert.match(yaml,/^on:\n  workflow_dispatch:/m);
  assert.doesNotMatch(yaml,/^  (push|schedule|pull_request|workflow_run):/m);
  // This Recovery already uploaded a Worker before its smoke test failed.
  // Never run it a second time; future releases need a new reviewed path.
  assert.match(yaml,/ulc-k04-production-recovery-only:\n\s+# Recovery #48952200037/);
  assert.match(yaml,/if: \$\{\{ false \}\}/);
  assert.match(yaml,/GITHUB_RUN_ATTEMPT" = "1"/);
  assert.match(yaml,/environment: m4-dr/);
  assert.match(yaml,/group: m6-ulc-production-runtime-config/);
  assert.match(yaml,/cancel-in-progress: false/);
  assert.ok(yaml.includes(K04_PROD_GO));
  assert.doesNotMatch(yaml,/environment:\s*generated-preview-ulc-linz/);
});
test("K04 Production explicitly separates source preflight, OFFLINE build, one Prod upload, receipt",async()=>{
  const yaml=await read(".github/workflows/"+K04_PROD_WORKFLOW);
  const tool="node tooling/ulc-linz-k04-production-release.mjs ";
  const phases=["preflight","build","deploy","record","cleanup"];
  const offsets=phases.map(x=>yaml.indexOf(tool+x));
  assert.ok(offsets.every(x=>x>=0));
  assert.deepEqual(offsets,offsets.slice().sort((a,b)=>a-b));
  assert.match(yaml,/if: always\(\)/);
  assert.match(yaml,/--check tooling\/ulc-linz-k04-production-release\.mjs/);
  assert.match(yaml,/ulc-linz-k04-production-contract\.test\.mjs/);
  assert.match(yaml,/ulc-linz-k04-production-source-policy\.test\.mjs/);
  assert.doesNotMatch(yaml,/node tooling\/.*(?:migrate|grant|backup).*\.mjs/);
  assert.doesNotMatch(yaml,/ulc-linz-t(?:14|15|52|54)-production.*\.mjs (?:deploy|release|apply)/);
});
test("K04 Production runner uploads only named Production Worker exactly once",async()=>{
  const code=await read("tooling/ulc-linz-k04-production-release.mjs");
  const calls=code.match(/command\("pnpm",\["exec","wrangler","deploy"/g)||[];
  assert.equal(calls.length,1);
  assert.match(code,/--name",K04_PRODUCTION_WORKER/);
  assert.doesNotMatch(code,/--name",K04_STAGE_WORKER/);
  assert.match(code,/prodIds\.securityHyperdriveId/);
  assert.doesNotMatch(code,/prodIds\.securityLogHyperdriveId/);
  assert.match(code,/assertK04PriorProductionPreflightOnlyFailure/);
  assert.match(code,/K04_FAILED_PRODUCTION_RUN/);
  assert.match(code,/extras:\{CLOUDFLARE_API_TOKEN:env\("CLOUDFLARE_API_WRITE_TOKEN"\)\}/);
  const yaml=await read(".github/workflows/"+K04_PROD_WORKFLOW);
  const writeToken=(yaml.match(/secrets\.CLOUDFLARE_API_WRITE_TOKEN/g)||[]);
  assert.equal(writeToken.length,1,"Production write token must enter exactly one deploy step");
  assert.ok(yaml.indexOf("secrets.CLOUDFLARE_API_WRITE_TOKEN")>
    yaml.indexOf("name: Publish ONLY Production Worker"));
  assert.match(code,/SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY/);
  assert.match(code,/assertK04V3Database\("production"/);
  assert.match(code,/assertK04SignedStageFix\(/);
  assert.match(code,/readT54ProductionEvidence\(/);
  assert.match(code,/assertK04OnlyProductionReleaseFiles\(/);
  assert.match(code,/assertK04ProdRuntimeBindings\(/);
  assert.match(code,/assertK04ProdStageFrozen\(/);
  assert.match(code,/stableStageSmoke\(/);
  assert.match(code,/noPriorProductionRun\(\)/);
});
test("K04 Production bundle must be BYTE IDENTICAL to signed LIVE Stage, not PR current commit",async()=>{
  const code=await read("tooling/ulc-linz-k04-production-release.mjs");
  assert.ok(code.includes("buildSha:K04_ACCEPTED_STAGE_SHA"));
  assert.ok(code.includes("bundleDigest"));
  assert.ok(code.includes("hashes[0]===s.stageReceipt.bundleDigest"));
  assert.ok(code.includes("git(\"diff\",\"--name-only\""));
  assert.ok(code.includes("K04_ACCEPTED_STAGE_SHA"));
  assert.equal(K04_ACCEPTED_STAGE_SHA,"eb355c3cfabe5ae65920cd1d50abcd428817614f");
  assert.doesNotMatch(code,/buildSha:env\("GITHUB_SHA"\)/);
  assert.match(code,/stageVersion===s\.stageVersion/);
  assert.match(code,/productionVersion===s\.productionVersion/);
});
test("K04 Production must NOT accidentally mix Stage organization or copy Stage calendar rules",async()=>{
  const code=await read("tooling/ulc-linz-k04-production-release.mjs");
  assert.match(code,/database_name==="neondb"/);
  assert.match(code,/principal_name==="ulc_linz_application"/);
  assert.match(code,/cal\[0\]\.rules>=1/);
  assert.match(code,/cal\[0\]\.kidsTuesday===true/);
  assert.match(code,/AS \\"kidsTuesday\\"/);
  assert.ok(!code.includes("WHERE organization_id='ulc-linz-preview'"));
  assert.doesNotMatch(code,/INSERT INTO public\.ulc_linz_registration_calendar_rule/i);
  assert.doesNotMatch(code,/UPDATE public\.ulc_linz_registration_calendar_rule/i);
  assert.doesNotMatch(code,/DELETE FROM public\.ulc_linz_registration_calendar_rule/i);
});
test("K04 Production receipt is separately signed after protected Production and Stage LIVE fence",async()=>{
  const code=await read("tooling/ulc-linz-k04-production-release.mjs");
  assert.match(code,/environment:K04_PROD_EVIDENCE/);
  assert.match(code,/stageUnchanged:true/);
  assert.match(code,/productionDatabaseWrites:0/);
  assert.match(code,/roleChanges:0,secretChanges:0/);
  assert.match(code,/noPriorProductionRun\(\)/);
  assert.match(code,/assertOrigins\(/);
});

test("original failed Production workflow is permanently disabled, no rerun",async()=>{
  const yaml=await read(".github/workflows/ulc-linz-k04-canonical-production-release.yml");
  assert.match(yaml,/ulc-k04-production-only:\n\s+# Obsolete first attempt/);
  assert.match(yaml,/if: \$\{\{ false \}\}/);
  const rescue=await read(".github/workflows/"+K04_PROD_WORKFLOW);
  assert.equal(K04_PROD_WORKFLOW,
    "ulc-linz-k04-canonical-production-recovery.yml");
  assert.ok(K04_PROD_GO.includes("PRODUCTION-RECOVERY-ONLY"));
  assert.match(rescue,/GITHUB_RUN_ATTEMPT" = "1"/);
  assert.match(rescue,/m6-ulc-production-runtime-config/);
  assert.doesNotMatch(rescue,/environment:\s*generated-preview-ulc-linz/);
});
test("Recovery independently reads prior FAIL before any Provider upload",async()=>{
  const code=await read("tooling/ulc-linz-k04-production-release.mjs");
  const fail=code.indexOf("assertK04PriorProductionPreflightOnlyFailure({run:originalRun,jobs:originalJobs})");
  const prior=code.indexOf('const prior=await github("/actions/workflows/"+K04_PROD_WORKFLOW+');
  assert.ok(fail>=0&&prior>fail);
  assert.ok(code.includes('"/actions/runs/"+K04_FAILED_PRODUCTION_RUN'));
  const deploy=code.indexOf('command("pnpm",["exec","wrangler","deploy"');
  assert.ok(deploy>prior,"deploy is after original FAIL and new one-shot proofs");
});

test("K04 ULC Production keeps workers.dev URL routable without changing global production defaults",async()=>{
  const adapter=await read("tooling/ulc-linz-k04-canonical-release-adapter.mjs");
  const generic=await read("tooling/generated-production-deploy-config.mjs");
  const k04guard=await read("tooling/ulc-linz-k04-production-contract.mjs");
  const stageguard=await read("tooling/ulc-linz-k04-stage-fix-contract.mjs");
  const k03guard=await read("tooling/ulc-linz-k03c-canonical-offline-build.mjs");
  assert.match(generic,/workers_dev: false/,"generic Production renderer must remain untouched");
  assert.match(adapter,/productionBase\.workers_dev===false/);
  assert.match(adapter,/production=Object\.freeze\(\{\.\.\.productionBase,workers_dev:true\}\)/);
  assert.match(adapter,/cfg\.workers_dev===true/);
  assert.match(adapter,/stage\.workers_dev===true&&production\.workers_dev===true/);
  assert.match(k04guard,/stage\.workers_dev===true&&production\.workers_dev===true/);
  assert.match(stageguard,/stage\.workers_dev===true&&production\.workers_dev===true/);
  assert.match(k03guard,/config\.workers_dev===true/);
  assert.doesNotMatch(k03guard,/config\.workers_dev===\(stage\?true:false\)/);
  for(const path of ["tooling/ulc-linz-k04-production-release.mjs",
    "tooling/ulc-linz-k04-stage-fix-release.mjs"]){
    const runner=await read(path);
    assert.doesNotMatch(runner,/workers_dev:\s*false/);
  }
  const rescue=await read(".github/workflows/ulc-linz-k04-canonical-production-recovery.yml");
  assert.match(rescue,/if: \$\{\{ false \}\}/);
});
