import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {spawnSync} from "node:child_process";

const yaml=await readFile(new URL("../.github/workflows/ulc-linz-t39-excel-stage-release.yml",import.meta.url),"utf8");
const step=name=>{
  const begin=yaml.indexOf("      - name: "+name);
  assert.notEqual(begin,-1,"missing release step "+name);
  const end=yaml.indexOf("\n      - name: ",begin+15);
  return yaml.slice(begin,end<0?undefined:end);
};
test("T39 Stage Excel release ONLY with independent explicit GO; no auto deploy",()=>{
  assert.match(yaml,/^name: ULC Linz T39 - protected Stage one-sheet Excel release \(OPERATOR GO\)/m);
  assert.match(yaml,/^  pull_request:/m);
  assert.match(yaml,/^  workflow_dispatch:/m);
  assert.doesNotMatch(yaml,/^  push:/m);
  assert.match(yaml,/^permissions:\n  contents: read/m);
  assert.match(yaml,/^concurrency:\n  group: generated-preview-ulc-linz/m);
  assert.match(yaml,/environment: generated-preview-ulc-linz/);
  assert.match(yaml,/if: github.event_name == 'workflow_dispatch' && github.ref == 'refs\/heads\/main'/);
  assert.match(yaml,/test "\$GITHUB_RUN_ATTEMPT" = 1/);
  assert.match(yaml,/test "\$CONFIRMATION" = DEPLOY-ULC-T39-EXCEL-STAGE/);
  assert.match(yaml,/test "\$EXPECTED_HEAD_SHA" = "\$GITHUB_SHA"/);
  assert.doesNotMatch(yaml,/secrets\.(?:ULC_LINZ_PRODUCTION_|NEON_API_KEY)/);
  assert.doesNotMatch(yaml,/APPBASIS_MIGRATION_DATABASE_URL|psql -|run_sql|ALTER TABLE|CREATE TABLE|DROP TABLE|neonctl/);
  assert.doesNotMatch(yaml,/actions:\s*write|contents:\s*write|deployments:\s*write/);
  assert.ok(!yaml.includes(String.fromCharCode(92)+String.fromCharCode(36)+"{{"),
    "escaped github actions context");
});
test("T39 checks exact existing full T37 Stage Worker, Preview 70-table ACL and immutable Prod",()=>{
  assert.match(yaml,/APPBASIS_BUILD_SHA","plain_text","918e8285caa36d957c6b3339b5269b0bf7f89690"/);
  assert.match(yaml,/validateUlcLinzD4PreviewDatabaseUrls/);
  assert.match(yaml,/p.application.user!=="appbasis_ulc_linz_preview_application"/);
  assert.match(yaml,/p.securityLog.user!=="appbasis_ulc_linz_preview_security_log"/);
  assert.match(yaml,/p.application.database!=="appbasis_ulc_linz_preview"/);
  assert.match(yaml,/ulc-linz-d4-preview-hyperdrive\.mjs resolve/);
  assert.match(yaml,/BETTER_AUTH_SECRET/);
  assert.match(yaml,/\.result\.deployments\[0\]\.versions\[0\]\.percentage==100/);
  assert.match(yaml,/row.table_count!==70\|\|row.options_present!==true/);
  assert.match(yaml,/row.foreign_options!==0/);
  assert.match(yaml,/row.may_delete!==false/);
  assert.match(yaml,/REPEATABLE READ, READ ONLY/);
  assert.match(yaml,/t39-main-last\.json/);
  assert.match(yaml,/t39-last-\$name\.json/);
  assert.match(yaml,/t39-before-\$name\.json/);
  assert.match(yaml,/cmp <\(jq -er/);
});
test("T39 reconstructs reviewed T29 full feature + only four T38 edits, no Prod changes",()=>{
  for(const marker of [
    "assembleUlcT38Source({keepBuild:true})",
    "p.changedSourceBlobs!==4",
    "p.newSourceBlobs!==2",
    "p.originalT29FeatureBlobs!==16",
    "p.stageOnlyGuardsVerified!==4",
    "p.originalProtectedBaselineUntouched!==true",
    "p.databaseMigrations!==0",
    "p.providerWrites!==0",
    "p.deployApproved!==false",
    "renderUlcT19StageConfig({",
    "tooling/ulc-linz-t30-test-fixture.mjs",
    "test/exercise-catalog-single-sheet.test.ts",
    "test/exercise-catalog-exchange.test.ts",
    "test/exercise-catalog-import.test.ts",
    "test/environment-indicator-ui.test.ts",
    "test/production-protected.test.ts",
    "pnpm --filter @appbasis/app-ulc-linz typecheck",
    "--dry-run --experimental-provision=false --experimental-auto-create=false",
    "cleanupUlcT38Source",
  ])assert.ok(yaml.includes(marker),"missing feature/guard "+marker);
  assert.match(yaml,/env -u CLOUDFLARE_API_TOKEN -u CLOUDFLARE_ACCOUNT_ID/);
  assert.ok(yaml.indexOf("Typecheck, XLSX roundtrip") <
    yaml.indexOf("Deploy reviewed one-sheet Excel Worker"),"tests must precede deployment");
  assert.ok(yaml.indexOf("Recheck exact main") <
    yaml.indexOf("Deploy reviewed one-sheet Excel Worker"),"version GET must precede deployment");
});
test("T39 exactly one real upload targets Stage only, then validates Prod unchanged and TESTVERSION",()=>{
  const statements=yaml.split("\n").filter(x=>x.includes("pnpm exec wrangler deploy"));
  assert.equal(statements.length,2,"one dry-run and one real deploy");
  const block=step("Deploy reviewed one-sheet Excel Worker to TESTVERSION ONLY (no SQL / NO PROD)");
  assert.match(block,/pnpm exec wrangler deploy --cwd \.\.\/ulc-linz/);
  assert.match(block,/--name appbasis-ulc-linz/);
  assert.match(block,/--config wrangler\.t39-stage\.generated\.json/);
  assert.doesNotMatch(block,/--dry-run|--name appbasis-ulc-linz-production/);
  assert.match(block,/\.main=="\.\/worker\/production-protected\.ts"/);
  assert.match(block,/\.r2_buckets==null/);
  const post=step("Verify NEW 100 percent TESTVERSION, old PROD unchanged and retained auth+bindings");
  assert.match(post,/test "\$new" != "\$old"/);
  assert.match(post,/t39-before-appbasis-ulc-linz-production\.json/);
  assert.match(post,/t39-after-appbasis-ulc-linz-production\.json/);
  assert.match(post,/APPBASIS_BUILD_SHA","plain_text",process\.env\.GITHUB_SHA/);
  assert.ok(post.includes('label.textContent = "TESTVERSION"'));
  assert.match(post,/\/api\/modules\/exercise-catalog\/options/);
  assert.match(post,/401\|403/);
});
test("T39 release YAML here-doc markers all have valid indentation",()=>{
  const open=yaml.split("\n").filter(x=>x.includes("<<'NODE'"));
  const close=yaml.split("\n").filter(x=>x.trim()==="NODE");
  assert.ok(open.length>=6);
  assert.equal(open.length,close.length);
  assert.ok(close.every(x=>x==="          NODE"));
});

test("T39 EVERY YAML literal Bash run block parses with bash -n without credentials",()=>{
  const lines=yaml.split("\n");
  let checked=0;
  for(let i=0;i<lines.length;i++){
    const m=/^(\s*)run:\s*\|\s*$/.exec(lines[i]);
    if(!m)continue;
    const indent=m[1].length;
    const code=[];
    for(let n=i+1;n<lines.length;n++){
      const line=lines[n];
      if(!line.trim()){code.push("");continue;}
      const leading=line.match(/^ */)[0].length;
      if(leading<=indent)break;
      assert.ok(leading>=indent+2,"malformed block indentation at YAML line "+(n+1));
      code.push(line.slice(indent+2));
    }
    const script=code.join("\n")+"\n";
    const parsed=spawnSync("bash",["-n"],{input:script,encoding:"utf8"});
    assert.equal(parsed.status,0,
      "T39 bash -n FAILED in YAML run block starting line "+(i+1)+
      ":\n"+(parsed.stderr||parsed.error?.message||"unknown syntax error"));
    if(parsed.status===0)checked++;
  }
  assert.ok(checked>=8,"all critical Stage release shell steps must be bash-checked");
});

test("T39 actual last-second jq traffic fence rejects 50/50 split and changed provider response",()=>{
  const preUpload=step("Recheck exact main and both preexisting Stage/Production Cloudflare versions before upload");
  assert.match(preUpload,/for name in appbasis-ulc-linz appbasis-ulc-linz-production; do/);
  const match=preUpload.match(/jq -e '(\.success==true[\s\S]*?)'/);
  assert.ok(match,"missing actual jq last-second exactly-one-100% assertion");
  const expr=match[1];
  assert.ok(expr.includes("(.result.deployments[0].versions | length)==1"));
  assert.ok(expr.includes(".result.deployments[0].versions[0].percentage==100"));
  const v=(percentage,id="original-version")=>({version_id:id,percentage});
  const fixtures=[
    {name:"one 100-percent version",result:{success:true,versions:[v(100)]},pass:true},
    {name:"50/50 split with old version still first",result:{success:true,versions:[v(50),v(50,"other")]},pass:false},
    {name:"100/0 split still two versions",result:{success:true,versions:[v(100),v(0,"other")]},pass:false},
    {name:"single partial version",result:{success:true,versions:[v(90)]},pass:false},
    {name:"empty deployment",result:{success:true,versions:[]},pass:false},
    {name:"provider success false",result:{success:false,versions:[v(100)]},pass:false},
  ];
  for(const item of fixtures){
    const payload={success:item.result.success,
      result:{deployments:[{versions:item.result.versions}]}};
    const proc=spawnSync("jq",["-e",expr],{
      input:JSON.stringify(payload),encoding:"utf8",
    });
    assert.equal(proc.status===0,item.pass,
      "last-second traffic fence failed for "+item.name+
      ", jq stderr="+(proc.stderr||""));
  }
  assert.match(preUpload,/cmp <\(jq -er/);
  assert.ok(preUpload.indexOf("jq -e '.success==true") <
    preUpload.indexOf("cmp <(jq -er"),"must check traffic before comparing SHA");
});
