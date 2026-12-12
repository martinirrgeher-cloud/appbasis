import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

const read=path=>readFile(new URL("../"+path,import.meta.url),"utf8");
const workflow=".github/workflows/ulc-linz-k05-production-first-release.yml";
const source="tooling/ulc-linz-k05-production-first-release.mjs";
const contract="tooling/ulc-linz-k05-production-first-contract.mjs";

test("K05 Production is a distinct manually approved ONE-SHOT m4-dr job",async()=>{
  const yaml=await read(workflow);
  assert.match(yaml,/^on:\n  workflow_dispatch:/m);
  assert.doesNotMatch(yaml,/^  (push|schedule|pull_request|workflow_run):/m);
  assert.match(yaml,/inputs:\n      confirmation:/);
  assert.match(yaml,/environment: m4-dr/);
  assert.match(yaml,/group: m6-ulc-production-runtime-config/);
  assert.match(yaml,/cancel-in-progress: false/);
  assert.match(yaml,/GITHUB_RUN_ATTEMPT" = "1"/);
  assert.match(yaml,/GITHUB_REF" = "refs\/heads\/main"/);
  assert.match(yaml,/ULC-K05-PRODUCTION-FIRST-WORKER-ONLY/);
  assert.match(yaml,/actions: read/);
  assert.match(yaml,/deployments: write/);
  assert.doesNotMatch(yaml,/K04-CANONICAL-PRODUCTION-RECOVERY-ONLY/);
  assert.doesNotMatch(yaml,/ulc-linz-k04-production-release\.mjs/);
  assert.doesNotMatch(yaml,/ulc-linz-k04-canonical-production-recovery\.yml/);
});

test("K05 has no provider write until independent read-only admission and offline build",async()=>{
  const yaml=await read(workflow);
  const admit=yaml.indexOf("source pins, exact K05 tests");
  const pre=yaml.indexOf("READ-ONLY live Production K04 baseline");
  const offline=yaml.indexOf("OFFLINE build reviewed K05");
  const upload=yaml.indexOf("Upload single NEW Production Worker version");
  const deploy=yaml.indexOf("deploy ONLY checked Production version");
  const receipt=yaml.indexOf("Sign independent K05 Production LIVE receipt");
  assert.ok([admit,pre,offline,upload,deploy,receipt].every(x=>x>0));
  assert.ok(admit<pre&&pre<offline&&offline<upload&&upload<deploy&&deploy<receipt);
  assert.match(yaml,/run: node tooling\/ulc-linz-k05-production-first-release\.mjs preflight/);
  assert.match(yaml,/run: node tooling\/ulc-linz-k05-production-first-release\.mjs build/);
  assert.match(yaml,/run: node tooling\/ulc-linz-k05-production-first-release\.mjs upload/);
  assert.match(yaml,/run: node tooling\/ulc-linz-k05-production-first-release\.mjs deploy/);
  assert.match(yaml,/run: node tooling\/ulc-linz-k05-production-first-release\.mjs record/);
  assert.match(yaml,/if: always\(\)/);
  const proof=yaml.indexOf("Preserve scrubbed K05 recovery journal");
  const cleanup=yaml.indexOf("Cleanup ONLY K05 generated");
  assert.ok(proof>receipt&&cleanup>proof,
    "signed sanitized recovery artifact MUST survive upload/traffic failure");
  assert.match(yaml,/actions\/upload-artifact@[a-f0-9]{40}/);
  assert.match(yaml,/recovery-journal\.json/);
  assert.match(yaml,/retention-days: 30/);
});

test("K05 validates both target configs but can mutate Production Worker ONLY",async()=>{
  const code=await read(source);
  const gate=await read(contract);
  assert.match(code,/renderK04CanonicalWorkerConfigs/);
  assert.match(code,/renderK04StageCalendarRestoreConfig/);
  assert.match(code,/assertK05Candidate/);
  assert.match(code,/assertK05ImmutableLive/);
  assert.match(code,/assertK05AfterDeploy/);
  assert.match(code,/classifyK05PostDeployCanary/);
  assert.match(code,/assertK05K04RecoveryVersionAttestation/);
  assert.match(code,/createK05RecoveryJournal/);
  assert.match(code,/K05_RECOVERY_JOURNAL/);
  assert.match(code,/stablePasses===2/);
  assert.match(code,/assertK05NewBindings/);
  assert.match(code,/verifyGreenMainCI/);
  assert.match(code,/verifyT41EncryptedBackupJobs/);
  assert.match(code,/SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY/);
  assert.match(code,/assertT54ProductionHyperdriveReadback/);
  assert.match(code,/assertK05StageOriginIsolation/);
  // P1: exact T54 origin check is required *before* the first snapshot,
  // not merely after keeping a potentially contaminated baseline.
  const beforeFirstSnapshot=code.slice(
    code.indexOf("async function liveSnapshot()"),
    code.indexOf("async function readState()"),
  );
  assert.match(beforeFirstSnapshot,/assertK05StageOriginIsolation/);
  assert.ok(beforeFirstSnapshot.indexOf("assertK05StageOriginIsolation") <
    beforeFirstSnapshot.indexOf("return {stageVersion"));
  const recheckOrigins=code.slice(
    code.indexOf("async function assertOriginsStillBound("),
    code.indexOf("async function liveFence("),
  );
  assert.match(recheckOrigins,/assertK05StageOriginIsolation/);
  const contractBody=await read("tooling/ulc-linz-k05-production-first-contract.mjs");
  assert.match(contractBody,/assertT54StageHyperdriveOrigins/);
  assert.match(contractBody,/stageOrigins\.every/);
  assert.match(code,/SOURCE_PATHS|K05_SOURCE_PATHS/);
  assert.match(code,/K05_APPROVED_SOURCE_BLOBS/);
  assert.match(code,/--dry-run/);
  assert.match(code,/versions","upload"/);
  assert.match(code,/versions","deploy"/);
  assert.match(code,/--strict/);
  assert.match(code,/--secrets-file/);
  assert.match(code,/K04_PRODUCTION_WORKER/);
  assert.match(code,/wrangler.k05-prod-first-production.generated.json/);
  assert.match(gate,/APPBASIS_BUILD_SHA/);
  assert.match(code,/s\.newVersion\+"@100%"/);
  assert.match(gate,/GITHUB_RUN_ATTEMPT/);
  assert.match(gate,/production\.workers_dev===true/);
  assert.match(gate,/production\.preview_urls===false/);
  assert.match(gate,/K05_K04_SOURCE_BASE/);
  assert.match(gate,/K05_REVIEWED_SOURCE_SHA/);
  assert.doesNotMatch(code,/wrangler","deploy"(?:(?!--dry-run).){0,80}"--name",K04_PRODUCTION_WORKER/s);
  assert.doesNotMatch(code,/K04_STAGE_WORKER,"--secrets-file"/);
  assert.doesNotMatch(code,/migrate|migration\.sql|TRUNCATE TABLE|DROP TABLE/i);
});

test("K05 route, auth and reviewer/CI/DB fences MUST precede deploy",async()=>{
  const code=await read(source);
  const fence=code.indexOf("async function liveFence(");
  const upload=code.indexOf("async function upload(");
  const deploy=code.indexOf("async function deploy(");
  const record=code.indexOf("async function record(");
  assert.ok(fence>0&&upload>fence&&deploy>upload&&record>deploy);
  assert.match(code.slice(upload,deploy),/await liveFence\(s\)/);
  assert.match(code.slice(deploy,record),/await liveFence\(s\)/);
  assert.match(code.slice(deploy,record),/assertK05AfterDeploy/);
  assert.match(code.slice(record),/assertK05AfterDeploy/);
  assert.match(code,/prodWorker\.result\.subdomain\.previews_enabled===false/);
  assert.match(code,/stageWorker\.result\.subdomain\.previews_enabled===false/);
  assert.match(code,/\/api\/modules\/kids\/session/);
  assert.match(code,/prodWorker\.result\.references\.domains\.length===0/);
  assert.match(code,/0 writes/);
  assert.match(code,/K05_RELEASE_EVIDENCE/);
  assert.match(code,/Stage unchanged/);
});
