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
test("T41 code STOPs before writes for wrong Prod T40, Stage T39, wrong role, stale backup or auth secret",()=>{
 requireAll(bash,[
  "T40_LIVE_VERSION=924f4b14-8e79-4aaa-b180-1bdcfbd51c33",
  "T39_SOURCE_SHA=9183cfd1041b1b1b2e293ef4e532d1fc1dcc6c14",
  "T29_SQL_BLOB=0b0a26eeae159cc576af298ba04eefad01d6d9ce",
  "mig.username!==\"neondb_owner\"",
  "canon(prod.hostname)!==canon(mig.hostname)",
  "fp!==\"0fc9e37061dccdfd34333d0378bdb20e55084d4455fcbc89d09ebba3eb5bd100\"",
  "age>48*60*60*1000","x.conclusion!==\"success\"",
  "main_fence","check_backup","check_credential_contract",
  "read_prod_db","table_count==69 and .options_present==false",
  "data-exercise-options-source",
 ]);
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
