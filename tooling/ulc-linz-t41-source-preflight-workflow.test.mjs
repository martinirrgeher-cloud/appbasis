import test from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {readFile} from "node:fs/promises";

const yaml=await readFile(new URL("../.github/workflows/ulc-linz-t41-catalog-source-preflight.yml",import.meta.url),"utf8");

test("T41 source preflight is strictly offline and least privilege",()=>{
  assert.match(yaml,/^name: ULC Linz T41 - production catalog source and schema preflight \(NO PROVIDER WRITE\)$/m);
  assert.match(yaml,/^  pull_request:$/m);
  assert.match(yaml,/^  workflow_dispatch:$/m);
  assert.doesNotMatch(yaml,/^  push:|^  schedule:/m);
  assert.match(yaml,/^permissions:\n  contents: read/m);
  assert.doesNotMatch(yaml,/CLOUDFLARE_API_TOKEN|DATABASE_URL|secrets\.|psql |wrangler versions deploy|wrangler versions upload/);
  assert.doesNotMatch(yaml,/contents:\s*write|actions:\s*write|environment:\s*m4-dr/);
});
test("T41 bridge tests use pinned 503 fixture without weakening normal Worker tests",()=>{
  assert.match(yaml,/ulc-linz-t41-prod-catalog-candidate\.test\.mjs/);
  assert.match(yaml,/ulc-linz-t41-prod-catalog-bridge\.test\.mjs/);
  assert.match(yaml,/403ef174a05e523e2bca98af52756150eec6ccb2/);
  assert.match(yaml,/test\/t31-bridge-maintenance\.test\.ts/);
  assert.match(yaml,/test\/worker\.test\.ts/);
  assert.match(yaml,/--testNamePattern=/);
  assert.match(yaml,/test\/exercise-catalog-single-sheet\.test\.ts/);
  assert.match(yaml,/trap cleanup EXIT/);
});
test("T41 every embedded Bash script parses including bridge and cleanup",()=>{
  const ls=yaml.split("\n");
  let count=0;
  for(let i=0;i<ls.length;i++){
    const m=/^(\s*)run:\s*\|\s*$/.exec(ls[i]);
    if(!m)continue;
    const indent=m[1].length,script=[];
    for(let j=i+1;j<ls.length;j++){
      const s=ls[j];if(!s.trim()){script.push("");continue;}
      const lead=s.match(/^ */)[0].length;
      if(lead<=indent)break;
      assert.ok(lead>=indent+2,"invalid YAML run indentation at "+(j+1));
      script.push(s.slice(indent+2));
    }
    const p=spawnSync("bash",["-n"],{input:script.join("\n")+"\n",encoding:"utf8"});
    assert.equal(p.status,0,"invalid Bash in YAML line "+(i+1)+": "+p.stderr);
    count++;
  }
  assert.ok(count>=3,"expected source integrity, full-code and bridge steps");
});
