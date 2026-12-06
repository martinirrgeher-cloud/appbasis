import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

const yaml=await readFile(new URL(
  "../.github/workflows/ulc-linz-t34-stage-bridge-release-dryrun.yml",
  import.meta.url),"utf8");

test("T34 runs offline on PR/main only: no dispatch or provider credentials",()=>{
  assert.match(yaml,/^name: ULC Linz T34 - signed Stage bridge release dry-run \(OFFLINE\)/m);
  assert.match(yaml,/^  pull_request:/m);
  assert.match(yaml,/^  push:/m);
  assert.doesNotMatch(yaml,/^  workflow_dispatch:/m);
  assert.match(yaml,/^permissions:\n  contents: read\s*$/m);
  assert.match(yaml,/persist-credentials: false/);
  assert.match(yaml,/fetch-depth: 0/);
  assert.doesNotMatch(yaml,/\$\{\{\s*secrets\./);
  assert.doesNotMatch(yaml,/^\s*environment:/m);
  assert.doesNotMatch(yaml,/^.*\bCLOUDFLARE_API_TOKEN\b.*$/m);
  assert.doesNotMatch(yaml,/^.*\bDATABASE_URL\b.*$/m);
  assert.doesNotMatch(yaml,/^\s*(?:aws|psql|curl|gh)\s/m);
  assert.doesNotMatch(yaml,/actions:\s*write|contents:\s*write|deployments:\s*write/);
  assert.doesNotMatch(yaml,/--name\s+appbasis-ulc-linz-production/);
  assert.doesNotMatch(yaml,/^\s+(?:ALTER|CREATE|INSERT|DELETE|UPDATE|DROP|TRUNCATE|GRANT|REVOKE)\s+(?:TABLE|FROM|INTO|public\.)/mi);
});

test("T34 only uses exact Wrangler dry-run with synthetic bindings and no provision",()=>{
  const calls=yaml.split("\n").filter(x=>x.includes("pnpm exec wrangler deploy"));
  assert.equal(calls.length,1,"exactly one Wrangler invocation");
  assert.match(calls[0],/pnpm exec wrangler deploy --cwd \.\.\/ulc-linz/);
  assert.match(yaml,/--config wrangler\.t34-stage-offline\.generated\.json/);
  assert.match(yaml,/--dry-run --experimental-provision=false --experimental-auto-create=false/);
  assert.match(yaml,/t34-offline-not-real-app-hyperdrive/);
  assert.match(yaml,/t34-offline-not-real-security-log-hyperdrive/);
  assert.match(yaml,/\.vars\.APPBASIS_BUILD_SHA == \$sha/);
  assert.match(yaml,/\.name == "appbasis-ulc-linz"/);
  assert.match(yaml,/\.vars\.APPBASIS_RUNTIME_ENVIRONMENT == "generated-preview-ulc-linz"/);
  assert.match(yaml,/\.r2_buckets == null/);
  assert.doesNotMatch(yaml,/^\s+(?:pnpm|npx|npm)\s+(?:exec\s+)?wrangler\s+(?:secret|publish|versions|rollback|upload)/m);
});

test("T34 proves exact bridge, runtime compilation and cleanup at every exit",()=>{
  assert.match(yaml,/assembleT31StageBridge\(\{keepBuild:true\}\)/);
  assert.match(yaml,/assertT34StageBridgeProof\(p\)/);
  assert.match(yaml,/assertT34OfflineOnlyConfig\(config,process\.env\.GITHUB_SHA\)/);
  assert.match(yaml,/node --test tooling\/ulc-linz-t34-stage-release-prep\.test\.mjs/);
  assert.match(yaml,/tooling\/ulc-linz-t31-stage-bridge\.test\.mjs/);
  assert.match(yaml,/test\/t31-bridge-maintenance\.test\.ts/);
  assert.match(yaml,/403ef174a05e523e2bca98af52756150eec6ccb2/);
  assert.match(yaml,/pnpm --filter @appbasis\/training-documentation typecheck/);
  assert.match(yaml,/pnpm --filter @appbasis\/app-ulc-linz typecheck/);
  assert.match(yaml,/test\/production-protected\.test\.ts/);
  assert.match(yaml,/test\/permission-independent-signout-ui\.test\.ts/);
  assert.match(yaml,/if: always\(\)/);
  assert.match(yaml,/await cleanupT31StageBridge\(/);
  assert.match(yaml,/await rm\(f\)/);
  assert.match(yaml,/NO Cloudflare upload, Worker version change, Neon SQL, migration, or traffic/);
  assert.match(yaml,/separate operator GOs/);
});

test("T34 cleanup shell heredocs close at the exact YAML block indent",()=>{
  // YAML strips the block's 10-space baseline. Closing NODE one/two columns
  // deeper leaves literal leading whitespace and causes shell exit 2.
  // This guards the failure seen AFTER the Wrangler dry-run had passed.
  const lines=yaml.split("\n");
  const opens=lines.filter(x=>x.includes("<<'NODE'"));
  const closes=lines.filter(x=>x.trim()==="NODE");
  assert.equal(opens.length,2);
  assert.equal(closes.length,opens.length);
  for(const line of closes)assert.equal(line,"          NODE");
  const cleanup=yaml.slice(yaml.indexOf("name: Clean up only the owned bridge tree"));
  assert.match(cleanup,/^ {10}NODE\n {10}fi$/m);
});
