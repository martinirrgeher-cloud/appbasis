import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {
  assertT54CutoverSession,normalizeWorkerBindingProof,
  T54_RELEASE_WORKFLOW,T54_RELEASE_APPROVAL,
  T54_PRODUCTION_EVIDENCE,T54_PRODUCTION_STATUS,
} from "./ulc-linz-t54-production-release.mjs";
import {assertT54ReadinessSession}
  from "./ulc-linz-t54-production-readiness.mjs";

const good={
  GITHUB_EVENT_NAME:"workflow_dispatch",GITHUB_REPOSITORY:"martinirrgeher-cloud/appbasis",
  GITHUB_REF:"refs/heads/main",GITHUB_RUN_ATTEMPT:"1",
  GITHUB_SHA:"a".repeat(40),GITHUB_RUN_ID:"48416012566",
  GITHUB_WORKFLOW_REF:"martinirrgeher-cloud/appbasis/.github/workflows/"+
    T54_RELEASE_WORKFLOW+"@refs/heads/main",
  CONFIRMATION:T54_RELEASE_APPROVAL,
};
test("T54 Production one-shot GO permits ONLY exact protected first main dispatch",()=>{
  assert.equal(assertT54CutoverSession(good),true);
  for(const [field,value] of [
    ["GITHUB_EVENT_NAME","push"],["GITHUB_EVENT_NAME","pull_request"],
    ["GITHUB_REPOSITORY","other/repo"],["GITHUB_REF","refs/heads/preview"],
    ["GITHUB_RUN_ATTEMPT","2"],["GITHUB_SHA","not-a-sha"],
    ["GITHUB_RUN_ID","0"],["GITHUB_WORKFLOW_REF",
      "martinirrgeher-cloud/appbasis/.github/workflows/ulc-linz-t54-production-readiness.yml@refs/heads/main"],
    ["CONFIRMATION","RELEASE-ULC-T41-PROD-CATALOG-SCHEMA-AND-WORKER"],
    ["CONFIRMATION",""],
  ])assert.throws(()=>assertT54CutoverSession({...good,[field]:value}),
    /CUTOVER STOP/,"must refuse "+field+"="+value);
  assert.throws(()=>assertT54CutoverSession({}),/CUTOVER STOP/);
});
test("Original source-only read-only session still refuses Production cutover workflow",()=>{
  assert.throws(()=>assertT54ReadinessSession(good),/PROD READ-ONLY STOP/);
  const x={...good,GITHUB_WORKFLOW_REF:good.GITHUB_WORKFLOW_REF.replace(
    T54_RELEASE_WORKFLOW,"ulc-linz-t54-production-readiness.yml")};
  assert.equal(assertT54ReadinessSession(x),"a".repeat(40));
  assert.equal(assertT54ReadinessSession(good,T54_RELEASE_WORKFLOW),"a".repeat(40));
});
test("Worker version proof never considers a different Hyperdrive or unexpected binding equivalent",()=>{
  const mock=bindings=>({success:true,result:{resources:{bindings}}});
  const baseline=[
    {name:"HYPERDRIVE",type:"hyperdrive",id:"prod-app"},
    {name:"SECURITY_LOG_HYPERDRIVE",type:"hyperdrive",id:"prod-log"},
    {name:"BETTER_AUTH_SECRET",type:"secret_text"},
    {name:"APPBASIS_BASE_URL",type:"plain_text",text:"https://production.example"},
  ];
  const expected=normalizeWorkerBindingProof(mock(baseline));
  assert.equal(expected.length,4);
  for(const variant of [
    baseline.map(x=>x.name==="HYPERDRIVE"?{...x,id:"preview-app"}:x),
    baseline.map(x=>x.name==="APPBASIS_BASE_URL"?{...x,text:"https://preview.example"}:x),
    baseline.filter(x=>x.name!=="BETTER_AUTH_SECRET"),
  ])assert.notDeepEqual(normalizeWorkerBindingProof(mock(variant)),expected);
  assert.throws(()=>normalizeWorkerBindingProof(mock([
    ...baseline,baseline[0],
  ])));
});
test("Reviewed candidate SQL is the only pinned v3 expansion and keeps existing rows",async()=>{
  const path="apps/ulc-linz/proposals/t52/migrations/training-plans-v3/0002_appbasis_training_plan_individual_sets.sql";
  const sql=await readFile(path,"utf8");
  const blob=createHash("sha1").update("blob "+Buffer.byteLength(sql)+"\0"+sql).digest("hex");
  assert.equal(blob,"97ce7a43b3bfce84a4a4c2f238a6ca80020a3afb");
  assert.match(sql,/ADD COLUMN set_details jsonb;/);
  assert.match(sql,/ADD CONSTRAINT appbasis_training_plan_set_details_valid/);
  assert.match(sql,/WHEN set_details IS NULL THEN true/);
  assert.doesNotMatch(sql,/\b(DROP|DELETE FROM|TRUNCATE|UPDATE |INSERT INTO)\b/i);
});
test("Operator workflow has one protected manual gate; source branch can never deploy",async()=>{
  const y=await readFile(".github/workflows/"+T54_RELEASE_WORKFLOW,"utf8");
  const sourceOnly=y.slice(y.indexOf("  t54-cutover-source-only:"),
    y.indexOf("  t54-production-cutover:"));
  assert.match(sourceOnly,/github\.event_name == 'pull_request'/);
  assert.doesNotMatch(sourceOnly,/secrets\.|CLOUDFLARE_API_WRITE_TOKEN|m4-dr/);
  assert.match(y,/github\.event_name == 'workflow_dispatch'/);
  assert.match(y,/environment: m4-dr/);
  assert.match(y,/deployments: write/);
  assert.match(y,/CONFIRMATION: \$\{\{ inputs.confirmation \}\}/);
  const order=[".mjs preflight",".mjs build",".mjs upload",
    ".mjs schema",".mjs bridge",".mjs grant",".mjs final",".mjs record"];
  const positions=order.map(x=>y.indexOf(x));
  assert.ok(positions.every(x=>x>=0));
  assert.deepEqual([...positions].sort((a,b)=>a-b),positions);
  assert.match(y,/if: always\(\)/);
  assert.doesNotMatch(y,/rerun|rollback\.yml|revert-prod/);
});
test("Production owner SQL uses pinned public schema and bounded database locks",async()=>{
  const x=await readFile("tooling/ulc-linz-t54-production-release.mjs","utf8");
  assert.match(x,/PGOPTIONS:"-c statement_timeout=60000 -c lock_timeout=5000 -c search_path=public,pg_catalog"/);
  assert.match(x,/check\.stdout\.trim\(\)==="neondb:neondb_owner"/);
  assert.match(x,/command\("git",\["hash-object",SQL\]\)/);
  assert.match(x,/ownerSql\(\["-1","--file",SQL\]\)/);
  assert.match(x,/GRANT DELETE ON TABLE public\.ulc_linz_exercise_option TO ulc_linz_application/);
});
test("No legacy rollback is authorized once individual sets may be written",async()=>{
  const x=await readFile("tooling/ulc-linz-t54-production-cutover.mjs","utf8");
  assert.match(x,/finalEverActivated===false/);
  assert.match(x,/NEVER grant DELETE to the legacy Worker/);
  assert.match(x,/requiresProductionSchemaGo:true/);
  assert.match(x,/requiresProductionPermissionGo:true/);
  assert.match(x,/requiresProductionWorkerGo:true/);
  assert.match(T54_PRODUCTION_EVIDENCE,/^ulc-linz-t54-production/);
  assert.match(T54_PRODUCTION_STATUS,/LIVE PASS$/);
});
