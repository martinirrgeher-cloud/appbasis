import test from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {readFile} from "node:fs/promises";

const bash=await readFile(new URL("./ulc-linz-t41-prod-release.sh",import.meta.url),"utf8");
const yaml=await readFile(new URL("../.github/workflows/ulc-linz-t41-catalog-production-release.yml",import.meta.url),"utf8");

const requireAll=(source,items)=>{
 for(const item of items)assert.ok(source.includes(item),"T41 required gate missing: "+item);
};
test("T41 production release is opt-in ONLY: operator GO, exact main, environment and no CI Provider mutations",()=>{
 requireAll(yaml,[
  "workflow_dispatch:","pull_request:","environment: m4-dr",
  "group: m6-ulc-production-runtime-config","cancel-in-progress: false",
  "if: github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main'",
  "RELEASE-ULC-T41-PROD-CATALOG-SCHEMA-AND-WORKER",
  "test \"$GITHUB_RUN_ATTEMPT\" = 1",
  "test \"$EXPECTED_HEAD_SHA\" = \"$GITHUB_SHA\"",
  "contents: read","actions: read","ULC_LINZ_PRODUCTION_MIGRATION_DATABASE_URL",
  "ULC_LINZ_PRODUCTION_BETTER_AUTH_SECRET",
  "T41-ISOLATED-RECOVERY-REVIEWED",
 ]);
 assert.doesNotMatch(yaml,/^  push:|^  schedule:/m);
 const pr=yaml.slice(yaml.indexOf("  t41-prod-source-only-policy:"),yaml.indexOf("  t41-prod-full-release:"));
 assert.doesNotMatch(pr,/secrets\.|CLOUDFLARE_API_TOKEN|DATABASE_URL|psql |wrangler versions deploy|wrangler versions upload/);
 assert.match(pr,/bash -n tooling\/ulc-linz-t41-prod-release\.sh/);
});
test("T41 secrets are never job-scoped or available during install, tests or build",()=>{
 const job=yaml.slice(yaml.indexOf("  t41-prod-full-release:"));
 const start=job.indexOf("\n    env:\n");
 const end=job.indexOf("\n    steps:",start);
 assert.ok(start>=0&&end>start,"protected operator env must exist");
 const shared=job.slice(start,end);
 assert.doesNotMatch(shared,
  /GH_TOKEN:|CLOUDFLARE_API_TOKEN:|CLOUDFLARE_API_WRITE_TOKEN:|ULC_LINZ_PRODUCTION_BETTER_AUTH_SECRET:|ULC_LINZ_PRODUCTION_DATABASE_URL:|ULC_LINZ_SECURITY_LOG_INGEST_DATABASE_URL:|ULC_LINZ_PRODUCTION_MIGRATION_DATABASE_URL:/);
 const steps=job.slice(end);
 const part=(name,next)=>{
  const a=steps.indexOf("      - name: "+name);
  assert.ok(a>=0,"operator phase not found: "+name);
  const b=next?steps.indexOf("      - name: "+next,a+1):-1;
  return steps.slice(a,b<0?undefined:b);
 };
 const prepare=part("Install dependencies and validate T41 policy WITHOUT Provider credentials",
  "Read-only exact T40/T39, Production 69-table, owner URL and fresh encrypted-backup preflight");
 assert.match(prepare,/pnpm install --frozen-lockfile/);
 assert.doesNotMatch(prepare,/env:\n|secrets\.|GH_TOKEN:|DATABASE_URL:|CLOUDFLARE_API_TOKEN:/);
 const before=part("Read-only exact T40/T39, Production 69-table, owner URL and fresh encrypted-backup preflight",
  "Build, typecheck, regress and tokenless-dry-run BOTH signed 69\/70 Bridge and FULL catalog");
 assert.doesNotMatch(before,/pnpm install|node --test/);
 const build=part("Build, typecheck, regress and tokenless-dry-run BOTH signed 69/70 Bridge and FULL catalog",
  "Publish ONLY reviewed Production catalog-write-maintenance Bridge at 100 percent");
 assert.doesNotMatch(build,/env:\n|secrets\.|DATABASE_URL:|CLOUDFLARE_API_TOKEN:|GH_TOKEN:|ULC_LINZ_PRODUCTION_BETTER_AUTH_SECRET:/);
 const bridge=part("Publish ONLY reviewed Production catalog-write-maintenance Bridge at 100 percent",
  "Commit ONLY pinned 69-to-70 Production SQL transaction after LIVE Bridge and backup fences");
 assert.doesNotMatch(bridge,/ULC_LINZ_PRODUCTION_MIGRATION_DATABASE_URL:|ULC_LINZ_PRODUCTION_DATABASE_URL:/);
 const schema=part("Commit ONLY pinned 69-to-70 Production SQL transaction after LIVE Bridge and backup fences",
  "Publish ONLY reviewed FULL catalog Worker at 100 percent; verify Stage, auth, XLSX and privacy");
 assert.match(schema,/ULC_LINZ_PRODUCTION_MIGRATION_DATABASE_URL: \$\{\{ secrets\.ULC_LINZ_PRODUCTION_MIGRATION_DATABASE_URL \}\}/);
 assert.doesNotMatch(schema,/CLOUDFLARE_API_WRITE_TOKEN:|ULC_LINZ_PRODUCTION_BETTER_AUTH_SECRET:/);
 const full=part("Publish ONLY reviewed FULL catalog Worker at 100 percent; verify Stage, auth, XLSX and privacy",
  "Clean up only owned temporary T41 Git worktrees on success or failure");
 assert.doesNotMatch(full,/ULC_LINZ_PRODUCTION_MIGRATION_DATABASE_URL:/);
 const cleanup=part("Clean up only owned temporary T41 Git worktrees on success or failure");
 assert.doesNotMatch(cleanup,/env:\n|secrets\.|DATABASE_URL:|CLOUDFLARE_API_TOKEN:/);
 const expected="ULC_LINZ_PRODUCTION_BETTER_AUTH_SECRET: "+ "$"+"{{ secrets.ULC_LINZ_PRODUCTION_BETTER_AUTH_SECRET }}";
 assert.ok(yaml.includes(expected),"auth secret binding key is malformed or missing");
 assert.doesNotMatch(yaml,/ULC_LINZ_PRODUCTION_BETTER\$\{\{/);
});

test("T41 code STOPs before writes for wrong Prod T40, Stage T39, wrong role, stale backup or auth secret",()=>{
 requireAll(bash,[
  "T40_LIVE_VERSION=924f4b14-8e79-4aaa-b180-1bdcfbd51c33",
  "T43_SOURCE_SHA=866ec6d2e9a3505a1326dd28a7179edcdda69c8e",
  "test \"$GITHUB_RUN_ATTEMPT\" = 1",
  "T29_SQL_BLOB=0b0a26eeae159cc576af298ba04eefad01d6d9ce",
  // SQL owner role and precise origin are now verified in the separately tested M6 parser.
  "verifyT41ExactProductionUrls", "verifyT41BoundProductionHyperdrives",
  "verifyT41EncryptedBackupJobs", "backup-jobs.json",
  "cf_get \"$CF_API/hyperdrive/configs/$app_id\"",
  "cf_get \"$CF_API/hyperdrive/configs/$log_id\"",
  "jobs?per_page=100&page=1",
  "hyperdrive_fence", "current-app-hyperdrive.json",
  "current-security-log-hyperdrive.json",
  "Live Production Hyperdrive binding origin/config drifted after preflight",
  "fp!==\"0fc9e37061dccdfd34333d0378bdb20e55084d4455fcbc89d09ebba3eb5bd100\"",
  "T41 encrypted K2 backup actual EU-R2 evidence PASS",
  "main_fence","check_backup","check_credential_contract",
  "read_prod_db","table_count==69 and .options_present==false",
  "data-exercise-options-source",
 ]);
});
test("T41 missing protected credential fails with named STOP, not silent set -e exit",()=>{
  // Exercise the real credential-loop shell lines, without sourcing provider functions.
  const part=bash.match(/check_credential_contract\\(\\)\\{\\n([\\s\\S]*?)\\n  node --input-type=module <<'NODE'/);
  assert.ok(part,"credential shell loop missing");
  const names=[
   "CLOUDFLARE_ACCOUNT_ID","CLOUDFLARE_API_TOKEN","CLOUDFLARE_API_WRITE_TOKEN",
   "ULC_LINZ_PRODUCTION_BETTER_AUTH_SECRET","ULC_LINZ_PRODUCTION_DATABASE_URL",
   "ULC_LINZ_SECURITY_LOG_INGEST_DATABASE_URL","ULC_LINZ_PRODUCTION_MIGRATION_DATABASE_URL",
  ];
  const probeScript='set -euo pipefail\\nstop(){ echo "T41 STOP: $*" >&2; exit 1; }\\ncheck_credential_contract(){\\n'+part[1]+'\\n}\\ncheck_credential_contract\\n';
  for(const missing of [names[0],names[names.length-1]]){
    const env={PATH:process.env.PATH,...Object.fromEntries(names.filter(n=>n!==missing).map(n=>[n,"synthetic-not-a-secret"]))};
    const probe=spawnSync("bash",["-c",probeScript],{encoding:"utf8",env});
    assert.equal(probe.status,1,"missing "+missing+" must fail closed");
    assert.match(probe.stderr,new RegExp("T41 STOP: missing protected environment credential "+missing));
  }
});

test("T41 actual DML order is build -> bridge upload -> 100% bridge -> pinned SQL -> FULL Worker upload -> 100% full",()=>{
 const begin=bash.indexOf('case "$1" in');
 assert.ok(begin>0);
 const phases=["  preflight)","  build)","  bridge)","  schema)","  final)","  cleanup)"];
 let prev=begin;
 for(const p of phases){
  const at=bash.indexOf(p,prev);
  assert.ok(at>prev,"missing or out-of-order step "+p);
  prev=at;
 }
 const source=bash.slice(bash.indexOf("  build)"),bash.indexOf("  bridge)"));
 requireAll(source,[
  "assembleT41ProductionBridge","assembleT41CatalogCandidate",
  "pnpm --filter @appbasis/app-ulc-linz typecheck","--dry-run",
  "test/t31-bridge-maintenance.test.ts","test/exercise-catalog-single-sheet.test.ts",
 ]);
 const bridge=bash.slice(bash.indexOf("  bridge)"),bash.indexOf("  schema)"));
 requireAll(bridge,["fence \"$T40_LIVE_VERSION\"","upload_candidate bridge",
  "deploy_checked bridge","test \"$status\" = 503","catalog-write maintenance"]);
 const schema=bash.slice(bash.indexOf("  schema)"),bash.indexOf("  final)"));
 assert.equal((schema.match(/env -u PGHOST -u PGHOSTADDR -u PGPORT -u PGUSER -u PGDATABASE -u PGSERVICE -u PGSERVICEFILE -u PGPASSWORD -u PGPASSFILE/g)||[]).length,2,"both psql invocations must scrub libpq endpoint/service overrides");
 requireAll(schema,[
  "fence \"$(cat \"$DATA/bridge-version-id\")\"",
  "check_backup","role","neondb:neondb_owner",
  "psql -X -v ON_ERROR_STOP=1",
  "--file=tooling/ulc-linz-t29-exercise-options-migration.sql",
  ".table_count==70 and .options_present==true",
  "r.options<1","r.del",
 ]);
 const end=bash.slice(bash.indexOf("  final)"),bash.indexOf("  cleanup)"));
 requireAll(end,["fence \"$(cat \"$DATA/bridge-version-id\")\"","upload_candidate full",
  "deploy_checked full","check_immutable_bindings",
  "401|403","PRODUKTIV","TESTVERSION",
  "fence \"$(cat \"$DATA/full-version-id\")\"",
 ]);
 assert.doesNotMatch(bash,/\bDROP TABLE\b|\bTRUNCATE TABLE\b|\bDELETE FROM\b|psql.*ROLLBACK/);
});
test("T41 Cloudflare uploads exactly one version per phase and uses no Stage write target",()=>{
 const matches=[...bash.matchAll(/pnpm exec wrangler versions (upload|deploy)/g)].map(x=>x[1]);
 assert.deepEqual(matches,["upload","deploy","upload"]); // one real upload, one exact deploy, one dry-run
 requireAll(bash,["--name appbasis-ulc-linz-production","--secrets-file",
  "--experimental-provision=false","--experimental-auto-create=false",
  "WRANGLER_OUTPUT_FILE_PATH","$vid@100%",
  "check_immutable_bindings","(.result.deployments[0].versions | length)==1",
  ".result.deployments[0].versions[0].percentage==100",
 ]);
 assert.doesNotMatch(bash,/--name appbasis-ulc-linz(\s|\\\n)/);
});
test("T41 always cleanup ONLY its owned Git roots after success or failure",()=>{
 requireAll(yaml,[
  "if: always()",
  "bash tooling/ulc-linz-t41-prod-release.sh cleanup",
 ]);
 requireAll(bash,[
  "cleanupT41ProductionBridge","cleanupT41CatalogCandidate",
  "bridge-owned.json","full-owned.json",
  "No automatic down-migration","Never attempt migration before the exact bridge",
 ]);
});
test("T41 real Bash script AND every embedded GitHub workflow Bash run block parse",()=>{
 const check=spawnSync("bash",["-n"],{input:bash,encoding:"utf8"});
 assert.equal(check.status,0,"production bash syntax: "+check.stderr);
 const lines=yaml.split("\n");
 let count=0;
 for(let i=0;i<lines.length;i++){
  const m=/^(\s*)run:\s*\|\s*$/.exec(lines[i]);
  if(!m)continue;
  const indent=m[1].length,script=[];
  for(let n=i+1;n<lines.length;n++){
   const line=lines[n];if(!line.trim()){script.push("");continue;}
   const lead=line.match(/^ */)[0].length;
   if(lead<=indent)break;
   assert.ok(lead>=indent+2,"invalid YAML run indentation at "+(n+1));
   script.push(line.slice(indent+2));
  }
  const p=spawnSync("bash",["-n"],{input:script.join("\n")+"\n",encoding:"utf8"});
  assert.equal(p.status,0,"bad workflow bash run at line "+(i+1)+": "+p.stderr);
  count++;
 }
 assert.ok(count>=7,"not all T41 release phases have been syntax checked");
});
