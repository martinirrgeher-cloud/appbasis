import assert from "node:assert/strict";
import test from "node:test";
import {existsSync,readFileSync} from "node:fs";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";

const ROOT=resolve(fileURLToPath(new URL("../",import.meta.url)));
const at=relative=>resolve(ROOT,relative);
const read=relative=>readFileSync(at(relative),"utf8");

test("retired T19 one-off Production deployment entrypoint cannot return",()=>{
 assert.equal(existsSync(at(".github/workflows/ulc-linz-t19-canonical-production-banner-release.yml")),false);
});
test("T23 and protected Stage callers still test current guarded V2 Production, not old T19 YAML",()=>{
 const yaml=read(".github/workflows/ulc-linz-production-only-release.yml");
 assert.match(yaml,/^on:\n  workflow_dispatch:/m);
 assert.doesNotMatch(yaml,/^  (?:push|schedule|pull_request|workflow_run):/m);
 assert.match(yaml,/github\.ref == 'refs\/heads\/main'/);
 assert.match(yaml,/environment: m4-dr/);
 assert.match(yaml,/ULC-PRODUCTION-ONLY-APPROVED/);
 assert.match(yaml,/ULC_RELEASE_V2_PLAN:/);
 for(const command of ["preflight","build","upload","deploy","record"]){
   assert.ok(yaml.includes("ulc-linz-production-only-release.mjs "+command),
     "current production-only phase missing: "+command);
 }
 const runner=read("tooling/ulc-linz-production-only-release.mjs");
 assert.ok(runner.includes("K04_PRODUCTION_WORKER"));
 assert.ok(runner.includes("K04_PRODUCTION_URL"));
 assert.ok(!yaml.includes("ulc-linz-t19-canonical-banner-release.mjs"));
});
