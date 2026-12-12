import test from "node:test";
import assert from "node:assert/strict";
import {admitV2Release,V2_BOOTSTRAP_BASE,V2_BOOTSTRAP_FILES} from
  "./ulc-linz-release-v2-admission.mjs";

const SHA="b".repeat(40),HEAD="d".repeat(40),PREVIOUS="a".repeat(40);
const VERSION="11111111-2222-4333-8444-555555555555";
const baseline={sourceSha:V2_BOOTSTRAP_BASE,
  productionVersion:VERSION,deploymentReceiptId:8500628294,
  runId:49014600557,environment:"ulc-linz-production-only-evidence"};
const pr={number:912,merged:true,merged_at:"2026-12-12T20:00:00Z",
  merge_commit_sha:SHA,base:{ref:"main"},head:{sha:HEAD},
  user:{login:"martinirrgeher-cloud"}};
const compare={status:"ahead",total_commits:1,commits:[{sha:SHA}]};
const reviews=[];
const summary=commit=>({
  user:{login:"chatgpt-codex-connector[bot]"},
  body:"<!-- codex-review-state:v1 "+
    JSON.stringify({code_review:{commit_sha:commit,status:"completed",
      has_any_findings:false,has_unresolved_findings:false}})+" -->",
});
const issueComments=[summary(HEAD)];
const bootstrapChanges=V2_BOOTSTRAP_FILES.map(path=>({
  path,status:path.includes("release-v2-admission")||
    path.includes("B15-")?"A":"M",
}));
const good={baseline,mainSha:SHA,pr,compare,changes:bootstrapChanges,
  reviews,comments:[],issueComments,mainCiPassed:true};
const fail=x=>assert.throws(()=>admitV2Release(x),/ULC RELEASE V2 STOP/);

test("one-time V2 bootstrap requires EXACT reviewed infrastructure diff",()=>{
  const result=admitV2Release(good);
  assert.equal(result.version,2);
  assert.equal(result.risk,"BOOTSTRAP");
  assert.equal(result.sourceMode,"one-time-reviewed-v2-bootstrap");
  assert.deepEqual(result.sourceDiffPaths,V2_BOOTSTRAP_FILES);
  fail({...good,baseline:{...baseline,sourceSha:PREVIOUS}});
  fail({...good,changes:bootstrapChanges.slice(1)});
  fail({...good,changes:[...bootstrapChanges,{
    path:"tooling/rogue.mjs",status:"A"}]});
  fail({...good,changes:bootstrapChanges.map((x,i)=>
    i===0?{...x,status:"D"}:x)});
});
test("no direct pushes, extra commits, wrong source PR or stale main CI",()=>{
  fail({...good,compare:{...compare,total_commits:2}});
  fail({...good,compare:{...compare,commits:[{sha:PREVIOUS}]}});
  fail({...good,compare:{...compare,status:"diverged"}});
  fail({...good,pr:{...pr,merged:false}});
  fail({...good,pr:{...pr,merge_commit_sha:PREVIOUS}});
  fail({...good,pr:{...pr,base:{ref:"staging"}}});
  fail({...good,pr:{...pr,user:{login:"untrusted"}}});
  fail({...good,mainCiPassed:false});
  fail({...good,baseline:{...baseline,productionVersion:"invalid"}});
  fail({...good,baseline:{...baseline,environment:"stage"}});
  fail({...good,baseline:{...baseline,sourceSha:SHA}});
});
test("exact-head bot state or independent approval required, no inline findings",()=>{
  fail({...good,issueComments:[]});
  fail({...good,issueComments:[summary(PREVIOUS)]});
  fail({...good,issueComments:[{...summary(HEAD),
    user:{login:"martinirrgeher-cloud"}}]});
  fail({...good,issueComments:[{...summary(HEAD),
    body:"unverified bot text"}]});
  fail({...good,issueComments:[{...summary(HEAD),
    body:summary(HEAD).body.replace('"has_any_findings":false',
      '"has_any_findings":true')}]});
  fail({...good,issueComments:[{...summary(HEAD),
    body:summary(HEAD).body.replace('"has_unresolved_findings":false',
      '"has_unresolved_findings":true')}]});
  fail({...good,reviews:[{state:"CHANGES_REQUESTED",commit_id:HEAD,
    user:{login:"reviewer"}}]});
  fail({...good,comments:[{id:1,body:"security problem"}]});
  fail({...good,issueComments:Array(100).fill(summary(HEAD))});
  const approval=[{state:"APPROVED",commit_id:HEAD,
    user:{login:"independent-reviewer"}}];
  assert.equal(admitV2Release({...good,issueComments:[],reviews:approval}).risk,"BOOTSTRAP");
});
test("ordinary single-source-PR UI and tested module changes are supported",()=>{
  const input={...good,baseline:{...baseline,sourceSha:PREVIOUS},
    changes:[
      {path:"apps/ulc-linz/worker/exercise-catalog-ui.ts",status:"M"},
      {path:"apps/ulc-linz/test/exercise-catalog.test.ts",status:"M"},
      {path:"modules/exercise-catalog/src/postgres-repository.ts",status:"M"},
    ]};
  const result=admitV2Release(input);
  assert.equal(result.risk,"STANDARD");
  assert.equal(result.sourceMode,"reviewed-app-only");
  for(const path of ["apps/ulc-linz/worker/authorization.ts",
    "apps/ulc-linz/migrations/next.sql","modules/athletes/appbasis.production.json",
    "tooling/ulc-linz-production-only-release.mjs",
    ".github/workflows/ci.yml","apps/ulc-linz/worker/secret-key.ts",
    "apps/ulc-linz/worker/wrangler.config.ts"]){
    fail({...input,changes:[{path,status:"M"}]});
  }
  fail({...input,changes:[{path:"apps/ulc-linz/worker/removed.ts",status:"D"}]});
  fail({...input,changes:[{path:"apps/ulc-linz/worker/exercise-catalog-ui.ts",status:"M"},
    {path:"apps/ulc-linz/worker/exercise-catalog-ui.ts",status:"M"}]});
});
test("read-only docs/tests never authorize needless Worker deployment",()=>{
  fail({...good,baseline:{...baseline,sourceSha:PREVIOUS},
    changes:[{path:"docs/ulc-linz/notes.md",status:"M"}]});
});
