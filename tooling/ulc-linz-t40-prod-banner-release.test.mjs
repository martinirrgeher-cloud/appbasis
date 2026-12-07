import test from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {readFile} from "node:fs/promises";
const yaml=await readFile(new URL("../.github/workflows/ulc-linz-t40-prod-banner-only-release.yml",import.meta.url),"utf8");
const step=name=>{
  const begin=yaml.indexOf("      - name: "+name);
  assert.notEqual(begin,-1,"missing reviewed step: "+name);
  const end=yaml.indexOf("\n      - name: ",begin+17);
  return yaml.slice(begin,end<0?undefined:end);
};
test("T40 entirely opt-in cosmetic production-only and ZERO SQL/Neon/schema mutation",()=>{
  assert.match(yaml,/^name: ULC Linz T40 - protected cosmetic Production banner-only release \(OPERATOR GO\)$/m);
  assert.match(yaml,/^  workflow_dispatch:$/m);
  assert.match(yaml,/^  pull_request:$/m);
  assert.doesNotMatch(yaml,/^  push:|^  schedule:/m);
  assert.match(yaml,/^permissions:\n  contents: read/m);
  assert.match(yaml,/^concurrency:\n  group: m6-ulc-production-runtime-config/m);
  assert.match(yaml,/^    environment: m4-dr/m);
  assert.match(yaml,/if: github.event_name == 'workflow_dispatch' && github.ref == 'refs\/heads\/main'/);
  assert.match(yaml,/test "\$GITHUB_RUN_ATTEMPT" = 1/);
  assert.match(yaml,/test "\$CONFIRMATION" = DEPLOY-ULC-T40-PROD-BANNER-ONLY/);
  assert.match(yaml,/test "\$EXPECTED_HEAD_SHA" = "\$GITHUB_SHA"/);
  assert.ok(!yaml.includes(String.fromCharCode(92)+String.fromCharCode(36)+"{{"),"escaped GitHub contexts");
  assert.doesNotMatch(yaml,/\bpsql\b|neonctl|run_sql|ALTER TABLE|CREATE TABLE|DROP TABLE/);
  assert.doesNotMatch(yaml,/contents:\s*write|actions:\s*write/);
  assert.match(yaml,/TARGET_WORKER: appbasis-ulc-linz-production/);
  assert.match(yaml,/RELEASE_SHA: 0c2325b534c5ebbd5e7581c6bb027baa1c73819d/);
});
test("T40 proves existing signed T23 69-table Production version at 100%, plus Stage and auth",()=>{
  const read=step("GET original signed T23 Production and T39 Stage versions and exact bindings READ ONLY");
  assert.match(read,/ulc-linz-t23-production-release\.mjs state deployed/);
  assert.match(read,/\.result\.deployments\[0\]\.versions\[0\]\.percentage==100/);
  assert.match(read,/m6-private-runtime-refresh\.mjs bindings/);
  assert.match(read,/m6-private-runtime-refresh\.mjs binding-ids/);
  assert.ok(read.indexOf("m6-private-runtime-refresh.mjs binding-ids") <
    read.indexOf("m6-private-runtime-refresh.mjs bindings"),
    "existing Hyperdrive IDs MUST be derived before bindings validation");
  assert.match(read,/HYPERDRIVE_ID="\$app_id" SECURITY_LOG_HYPERDRIVE_ID="\$log_id" VERSION_ID="\$prod_version"/);
  assert.match(read,/printf 'HYPERDRIVE_ID=%s\\nSECURITY_LOG_HYPERDRIVE_ID=%s\\n'/);
  assert.match(read,/test "\$prod_version" =/);
  assert.match(read,/for name in appbasis-ulc-linz-production appbasis-ulc-linz; do/);
  const secret=step("Validate existing production secret contracts and derive NON-SECRET fingerprints");
  assert.match(secret,/auth\.length<32/);
  assert.match(secret,/createHmac\("sha256",auth\)/);
  assert.match(secret,/PILOT_ORIGIN_FINGERPRINT/);
  assert.match(secret,/ULC_LINZ_PRODUCTION_DATABASE_URL/);
  assert.match(secret,/ULC_LINZ_SECURITY_LOG_INGEST_DATABASE_URL/);
});
test("T40 reconstructs exclusively T23 live Prod source plus one small banner patch",()=>{
  const build=step("Build ONLY the signed T23 69-table Worker plus cosmetic production-banner patch");
  for(const s of [
    "assembleUlcT38ProdBannerOnly({keepBuild:true})",
    'p.sourceBase!=="T23 live signed 69-table Worker"',
    'p.targetWorker!=="appbasis-ulc-linz-production"',
    "p.t29T38FullFeatureAdded!==false","p.requires70TableSchema!==false",
    "p.approvedSourceChanges!==1","p.stageOnlyPatchesApplied!==0",
    "p.databaseMigrations!==0","p.providerWrites!==0",
    "p.deploymentApproved!==false",
    "ulc-linz-t23-user-admin-invitations-ui.test.ts",
    "writeGeneratedProductionWranglerConfig","config.workers_dev=true",
    "config.keep_vars!==true",
    'entrypoint:"./worker/production-protected.ts"',
  ])assert.ok(build.includes(s),"unapproved source: "+s);
  const compile=step("Typecheck all historical production features and cosmetic banner test before upload");
  for(const s of [
    "pnpm --filter @appbasis/training-documentation typecheck",
    "pnpm --filter @appbasis/app-ulc-linz typecheck",
    "test/environment-indicator-ui.test.ts",
    "test/production-protected.test.ts",
    "test/permission-independent-signout-ui.test.ts",
    "test/worker.test.ts","--dry-run",
    "env -u CLOUDFLARE_API_TOKEN -u CLOUDFLARE_ACCOUNT_ID",
  ])assert.ok(compile.includes(s),"missing regression "+s);
});
test("T40 uploads once with no traffic then switches only exact validated Prod version to 100%",()=>{
  const upload=step("Upload EXACTLY one cosmetic-only production version WITHOUT traffic change");
  assert.match(upload,/pnpm exec wrangler versions upload --cwd \.\.\/ulc-linz/);
  assert.match(upload,/--name "\$TARGET_WORKER"/);
  assert.match(upload,/--secrets-file "\$secret_file" --strict/);
  assert.match(upload,/WRANGLER_OUTPUT_FILE_PATH="\$output_file"/);
  assert.doesNotMatch(upload,/versions deploy/);
  const after=step("Verify uploaded version preserves T23 live traffic and original binding contract");
  assert.match(after,/test "\$NEW_PROD_VERSION" != "\$OLD_PROD_VERSION"/);
  assert.match(after,/t40-old-binding-ids\.json/);
  assert.match(after,/t40-new-binding-ids\.json/);
  assert.match(after,/JSON\.stringify\(before\)!==JSON\.stringify\(after\)/);
  const deploy=step("Deploy ONLY exact verified cosmetic version at 100 percent to existing PRODUCTION Worker");
  assert.match(deploy,/pnpm exec wrangler versions deploy "\$NEW_PROD_VERSION@100%"/);
  assert.match(deploy,/--name appbasis-ulc-linz-production/);
  assert.doesNotMatch(deploy,/--name appbasis-ulc-linz\s/);
  const writes=yaml.split("\n").filter(x=>
    x.includes("pnpm exec wrangler versions upload")||x.includes("pnpm exec wrangler versions deploy"));
  assert.equal(writes.length,3,"one dry-run, one actual upload, one exact traffic switch");
});
test("T40 real last-second jq 100-percent fence rejects 50/50 and any rollout drift",()=>{
  const block=step("Last instant main and both-version concurrency fence before PRODUCTION traffic switch");
  assert.match(block,/for name in appbasis-ulc-linz-production appbasis-ulc-linz; do/);
  assert.match(block,/main-at-switch/);
  assert.match(block,/cmp <\(jq -er/);
  const m=block.match(/jq -e '(\.success==true[\s\S]*?)'/);
  assert.ok(m,"last-second exact 100% provider check missing");
  const expr=m[1],v=(percentage,id="original-version")=>({version_id:id,percentage});
  const fixtures=[
    {label:"100%",pass:true,versions:[v(100)]},
    {label:"50/50",pass:false,versions:[v(50),v(50,"new")]},
    {label:"100/0",pass:false,versions:[v(100),v(0,"new")]},
    {label:"90%",pass:false,versions:[v(90)]},
    {label:"empty",pass:false,versions:[]},
  ];
  for(const f of fixtures){
    const p=spawnSync("jq",["-e",expr],{
      input:JSON.stringify({success:true,result:{deployments:[{versions:f.versions}]}}),encoding:"utf8",
    });
    assert.equal(p.status===0,f.pass,"unsafe traffic check for "+f.label+": "+p.stderr);
  }
});
test("T40 independently verifies Prod 100%, Stage unchanged, cosmetic JS, privacy and anonymous auth",()=>{
  const p=step("Independently verify PROD 100 percent, TESTVERSION unchanged, banner absent, auth and privacy");
  assert.match(p,/\$NEW_PROD_VERSION/);
  assert.match(p,/t40-before-appbasis-ulc-linz\.json/);
  assert.match(p,/t40-after-deploy-appbasis-ulc-linz\.json/);
  assert.match(p,/label\.textContent = "TESTVERSION"/);
  assert.match(p,/label\.textContent = "PRODUKTIV"/);
  assert.match(p,/! grep -F/);
  assert.match(p,/\/datenschutz/);
  assert.match(p,/401\|403/);
  const cleanup=step("Clean up ONLY owned T38 production-only source candidate");
  assert.match(cleanup,/cleanupUlcT38ProdBannerOnly/);
  assert.match(cleanup,/^          fi$/m);
});
test("T40 every YAML Bash run block parses including safety fence and always-cleanup",()=>{
  const lines=yaml.split("\n");let count=0;
  for(let i=0;i<lines.length;i++){
    const m=/^(\s*)run:\s*\|\s*$/.exec(lines[i]);
    if(!m)continue;
    const indent=m[1].length,script=[];
    for(let n=i+1;n<lines.length;n++){
      const l=lines[n];if(!l.trim()){script.push("");continue;}
      const lead=l.match(/^ */)[0].length;
      if(lead<=indent)break;
      assert.ok(lead>=indent+2,"bad run block indent at line "+(n+1));
      script.push(l.slice(indent+2));
    }
    const p=spawnSync("bash",["-n"],{input:script.join("\n")+"\n",encoding:"utf8"});
    assert.equal(p.status,0,"Bash syntax failure at YAML line "+(i+1)+":\n"+p.stderr);
    count++;
  }
  assert.ok(count>=12,"not all T40 release shell steps covered");
});
