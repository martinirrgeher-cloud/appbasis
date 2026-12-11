import test from "node:test";
import assert from "node:assert/strict";
import {readFile,mkdtemp,mkdir,writeFile,rm,symlink} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {resolve,join} from "node:path";
import {tmpdir} from "node:os";
import {K04_STAGE_EVIDENCE,K04_STAGE_SUCCESS,
  assertK04UnchangedHyperdriveOrigins,inspectK04WorkerBundles}
  from "./ulc-linz-k04-canonical-stage-release.mjs";

const ROOT=resolve(fileURLToPath(new URL("../",import.meta.url)));
const read=path=>readFile(resolve(ROOT,path),"utf8");
const SCRIPT="tooling/ulc-linz-k04-canonical-stage-release.mjs";
const WORKFLOW=".github/workflows/ulc-linz-k04-canonical-stage-release.yml";

test("K04 Stage is isolated from Production, cannot be called on PR/push, and requires operator confirmation",async()=>{
  const workflow=await read(WORKFLOW);
  assert.match(workflow,/^on:\n  workflow_dispatch:\n    inputs:\n      confirmation:/m);
  assert.doesNotMatch(workflow,/^  push:|^  pull_request:|^  schedule:/m);
  assert.match(workflow,/inputs\.confirmation == 'ULC-K04-CANONICAL-STAGE-ONLY'/);
  assert.match(workflow,/CANONICAL_RELEASE_GO: \$\{\{ inputs\.confirmation \}\}/);
  assert.match(workflow,/GITHUB_RUN_ATTEMPT" = "1"/);
  assert.match(workflow,/environment: generated-preview-ulc-linz/);
  assert.match(workflow,/group: m6-ulc-production-runtime-config/);
  assert.match(workflow,/cancel-in-progress: false/);
  assert.doesNotMatch(workflow,/environment: m4-dr/);
  assert.doesNotMatch(workflow,/secrets\.ULC_LINZ_PRODUCTION_DATABASE_URL/);
  assert.doesNotMatch(workflow,/secrets\.ULC_LINZ_PRODUCTION_MIGRATION_DATABASE_URL/);
  assert.doesNotMatch(workflow,/CLOUDFLARE_API_WRITE_TOKEN/);
  assert.doesNotMatch(workflow,/wrangler .*deploy|psql |GRANT DELETE|TRUNCATE|ALTER TABLE/i);
});

test("K04 Stage keeps critical first-attempt, offline-build, read-only and postflight ordering",async()=>{
  const workflow=await read(WORKFLOW);
  const steps=[
    "Require independent, exact first-attempt approved STAGE-only dispatch",
    "Verify K04 contracts and canonical source without Provider mutation",
    "READ-ONLY exact main CI, signed P05/T54, Cloudflare, Neon70-v3, Hyperdrive and 401/403 preflight",
    "Build SAME canonical JS for Stage and Production with approved live bindings (DRY RUN ONLY)",
    "Deploy exact canonical Stage Worker ONLY; verify unchanged Production and protected API",
    "Record verified STAGE-only K04 canonical success; no Production ledger update",
    "Cleanup only K04-owned generated config files",
  ];
  let index=-1;
  for(const name of steps){
    const at=workflow.indexOf(name);
    assert.ok(at>index&&at>=0,"wrong or missing Stage release step: "+name);
    index=at;
  }
  assert.match(workflow,/if: always\(\)/);
  assert.match(workflow,/permissions:\n      contents: read\n      actions: read\n      deployments: write/);
});

test("K04 Stage runner compiles from ONE existing canonical source; old executable overlays never run",async()=>{
  const source=await read(SCRIPT);
  assert.match(source,/const ROOT=resolve/);
  assert.match(source,/const APP=join\(ROOT,"apps\/ulc-linz"\)/);
  assert.match(source,/function sourceDigest\(\)/);
  assert.match(source,/modules\/training-plans/);
  assert.match(source,/renderK04CanonicalWorkerConfigs\(/);
  assert.match(source,/--dry-run/);
  assert.match(source,/same JS bundle|bundles differ|canonical Worker JavaScript bundles differ/);
  assert.match(source,/buildK04SignedLiveSnapshot\(\{/);
  assert.match(source,/productionEvidence:prodEvidence/);
  assert.match(source,/normalizeK04LiveWorkerBindings\(/);
  assert.doesNotMatch(source,/\bnormalizedBindings\(/);
  assert.match(source,/assertK04V3SetDetailsConstraint\(\{/);
  assert.match(source,/setDetailsConstraintValidated/);
  assert.match(source,/pg_get_constraintdef\(oid\)/);
  assert.match(source,/assertK04V3Database\("stage",checked\)/);
  assert.match(source,/readT54ProductionEvidence/);
  assert.match(source,/readLatestStageUpdateEvidence/);
  assert.match(source,/SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY/);
  assert.match(source,/await mainFence\(\)/);
  assert.doesNotMatch(source,/assembleP05StageCandidate\(|assembleT54ProductionCutoverSources\(/);
  assert.doesNotMatch(source,/assembleUlcReleaseCandidate\(/);
  assert.doesNotMatch(source,/ownerSql\(|run_sql_transaction|psql |GRANT DELETE ON|REVOKE DELETE ON/);
  assert.doesNotMatch(source,/ULC_LINZ_PRODUCTION_MIGRATION_DATABASE_URL/);
});

test("K04 Stage only writes one Stage Worker after read-only gates; receipt is separate",async()=>{
  const source=await read(SCRIPT);
  const preflight=source.indexOf("async function preflight(){");
  const build=source.indexOf("async function build(){");
  const deploy=source.indexOf("async function deploy(){");
  const record=source.indexOf("async function record(){");
  assert.ok(preflight>0&&build>preflight&&deploy>build&&record>deploy);
  const deploySource=source.slice(deploy,record);
  assert.match(deploySource,/--name",K04_STAGE_WORKER/);
  assert.match(deploySource,/await latestStageEvidenceCount\(\)/);
  assert.match(deploySource,/await deployed\(K04_PRODUCTION_WORKER\)===s.productionVersion/);
  assert.match(deploySource,/stableStageSmoke\(env\("GITHUB_SHA"\)\)/);
  assert.doesNotMatch(deploySource,/--name",K04_PRODUCTION_WORKER/);
  const recordSource=source.slice(record);
  assert.match(recordSource,/K04_STAGE_EVIDENCE/);
  assert.match(recordSource,/productionUnchanged:true/);
  assert.equal(K04_STAGE_EVIDENCE,"ulc-linz-k04-canonical-stage-evidence");
  assert.equal(K04_STAGE_SUCCESS,
    "ULC K04 canonical Stage worker-only LIVE PASS; Production unchanged");
});

test("K04 Stage cannot run provider phases from import, tests or a wrong CLI mode",async()=>{
  const script=await read(SCRIPT);
  assert.match(script,/if\(process\.argv\[1\]&&resolve\(process\.argv\[1\]\)===fileURLToPath\(import\.meta\.url\)\)/);
  assert.match(script,/if\(name!=="cleanup"\)guard\(\)/);
  assert.match(script,/must\(Object\.hasOwn\(modes,name\),"unknown Stage release command"\)/);
  assert.match(script,/const modes=Object\.freeze\(\{preflight,build,deploy,record,cleanup\}\)/);
});

test("K04 preflight pins real secret-free Hyperdrive origins; final deployment fence compares IDs AND targets",async()=>{
  const base={
    stageApplication:{
      id:"00000000-0000-4000-8000-000000000001",
      name:"appbasis-ulc-linz-preview",scheme:"postgresql",
      host:"ep-stage.abc.eu-central-1.aws.neon.tech",port:5432,
      database:"appbasis_ulc_linz_preview",
      user:"appbasis_ulc_linz_preview_application",cachingDisabled:true,
    },
    stageSecurityLog:{
      id:"00000000-0000-4000-8000-000000000002",
      name:"appbasis-ulc-linz-preview-security-log",scheme:"postgresql",
      host:"ep-stage.abc.eu-central-1.aws.neon.tech",port:5432,
      database:"appbasis_ulc_linz_preview",
      user:"appbasis_ulc_linz_preview_security_log",cachingDisabled:true,
    },
    productionApplication:{
      id:"00000000-0000-4000-8000-000000000003",
      name:"appbasis-ulc-linz-production",scheme:"postgresql",
      host:"ep-prod.def.eu-central-1.aws.neon.tech",port:5432,
      database:"neondb",user:"ulc_linz_application",cachingDisabled:false,
    },
  };
  const cloned=()=>structuredClone(base);
  assert.equal(assertK04UnchangedHyperdriveOrigins(base,cloned()),true);
  for(const name of Object.keys(base)){
    for(const [field,value] of [
      ["id","00000000-0000-4000-8000-000000000099"],
      ["host","retargeted-neon.example"],
      ["database","neondb-clone"],["user","wrong_user"],
      ["port",5433],["scheme","invalid"],["cachingDisabled",!base[name].cachingDisabled],
    ]){
      const changed=cloned();changed[name][field]=value;
      assert.throws(()=>assertK04UnchangedHyperdriveOrigins(base,changed),
        /STOP/,"same-ID origin drift must be rejected: "+name+" "+field);
    }
  }
  assert.throws(()=>assertK04UnchangedHyperdriveOrigins(null,base),/STOP/);
  const missing=cloned();delete missing.stageSecurityLog;
  assert.throws(()=>assertK04UnchangedHyperdriveOrigins(base,missing),/STOP/);
  const unexpected=cloned();unexpected.stageApplication.password="SECRET";
  assert.throws(()=>assertK04UnchangedHyperdriveOrigins(base,unexpected),/STOP/);
  const alteredBase=cloned();alteredBase.stageApplication.host="other.example";
  assert.throws(()=>assertK04UnchangedHyperdriveOrigins(alteredBase,cloned()),/STOP/);

  const source=await read(SCRIPT);
  assert.match(source,/const originSnapshot=await liveHyperdriveOrigins\(baseline\)/);
  assert.match(source,/JSON.stringify\(\{\.\.\.baseline,originSnapshot/);
  assert.match(source,/async function originFence\(s\)\{/);
  assert.match(source,/assertK04UnchangedHyperdriveOrigins\(s.originSnapshot,current\)/);
  const fence=source.slice(source.indexOf("async function fence(){"),source.indexOf("function sourceDigest(){"));
  assert.match(fence,/await originFence\(s\)/);
  const deploy=source.slice(source.indexOf("async function deploy(){"),source.indexOf("async function record(){"));
  const lastFence=deploy.lastIndexOf("s=await fence()");
  const wrangler=deploy.indexOf('command("pnpm",["exec","wrangler","deploy"');
  assert.ok(lastFence>0&&wrangler>lastFence,
    "fresh origin fence must immediately precede only Stage Worker write");
  assert.match(deploy,/await originFence\(s\)/);
  const record=source.slice(source.indexOf("async function record(){"));
  assert.match(record,/await originFence\(s\)/);
});

test("K04 signs exact Worker JS paths, lengths and hashes, rejecting rename/swap and symlinks",async()=>{
  const root=await mkdtemp(join(tmpdir(),"ulc-k04-bundle-test-"));
  const left=join(root,"stage"),right=join(root,"production");
  const fileA="a".repeat(1500),fileB="b".repeat(1800);
  try{
    await mkdir(left,{recursive:true});
    await mkdir(right,{recursive:true});
    await writeFile(join(left,"index.js"),fileA);
    await writeFile(join(left,"chunk.js"),fileB);
    await writeFile(join(right,"index.js"),fileA);
    await writeFile(join(right,"chunk.js"),fileB);
    const first=await inspectK04WorkerBundles(left);
    assert.deepEqual(first,await inspectK04WorkerBundles(right));
    assert.deepEqual(first.map(x=>x.path),["chunk.js","index.js"]);
    assert.equal(first.find(x=>x.path==="index.js").bytes,1500);
    assert.equal(first.find(x=>x.path==="chunk.js").bytes,1800);
    // A sorted array of raw hashes would be identical after this swap.
    await writeFile(join(right,"index.js"),fileB);
    await writeFile(join(right,"chunk.js"),fileA);
    assert.notDeepEqual(first,await inspectK04WorkerBundles(right));
    await symlink(join(left,"index.js"),join(right,"linked.js"));
    await assert.rejects(inspectK04WorkerBundles(right),/STOP/);
  }finally{await rm(root,{recursive:true,force:true});}
});
