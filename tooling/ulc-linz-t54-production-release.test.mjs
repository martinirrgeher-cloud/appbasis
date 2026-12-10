import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {
  assertT54CutoverSession,normalizeWorkerBindingProof,
  normalizeT54UploadedVersionReadback,readT54UploadedVersion,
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
test("Cloudflare legacy and modern GET receipts prove SAME uploaded UUID and bindings",()=>{
  const uuid="2e727c43-f73e-4cc8-962d-d5f8dab9200c";
  const bindings=[
    {name:"HYPERDRIVE",type:"hyperdrive",id:"prod-app"},
    {name:"SECURITY_LOG_HYPERDRIVE",type:"hyperdrive",id:"prod-audit"},
    {name:"BETTER_AUTH_SECRET",type:"secret_text"},
    {name:"APPBASIS_BASE_URL",type:"plain_text",text:"https://production.example"},
  ];
  const old=normalizeT54UploadedVersionReadback({
    success:true,result:{id:uuid,resources:{bindings}},
  },uuid);
  const modern=normalizeT54UploadedVersionReadback({
    success:true,result:{id:uuid,bindings},
  },uuid);
  assert.deepEqual(old,modern);
  for(const payload of [
    {success:false,result:{id:uuid,bindings}},
    {success:true,result:{id:"10000000-0000-4000-8000-000000000001",bindings}},
    {success:true,result:{id:uuid}},
    {success:true,result:{id:uuid,bindings:[bindings[0],bindings[0]]}},
  ])assert.throws(()=>normalizeT54UploadedVersionReadback(payload,uuid),
    /CUTOVER STOP/);
});
test("Uploaded Cloudflare version: legacy 404 then modern GET 200, no re-upload",async()=>{
  const uuid="2e727c43-f73e-4cc8-962d-d5f8dab9200c";
  const accountId="a".repeat(32);
  const seen=[];
  const bindings=[{name:"HYPERDRIVE",type:"hyperdrive",id:"prod-app"}];
  const proof=await readT54UploadedVersion({
    accountId,version:uuid,token:"test-read-only",
    request:async(url,init)=>{
      seen.push({url,init});
      if(url.includes("/workers/scripts/"))return new Response("",{status:404});
      return Response.json({success:true,result:{id:uuid,bindings}});
    },
    delay:async()=>assert.fail("no retry required if modern endpoint works"),
  });
  assert.equal(proof.length,1);
  assert.equal(proof[0].id,"prod-app");
  assert.equal(seen.length,2);
  assert.ok(seen[0].url.endsWith("/workers/scripts/appbasis-ulc-linz-production/versions/"+uuid));
  assert.ok(seen[1].url.endsWith("/workers/workers/appbasis-ulc-linz-production/versions/"+uuid));
  assert.ok(seen.every(x=>x.init.headers.Authorization==="Bearer test-read-only"));
  assert.ok(seen.every(x=>x.init.method===undefined));
});
test("Uploaded Worker: bounded 404 propagation delay eventually resolves without another upload",async()=>{
  const uuid="2e727c43-f73e-4cc8-962d-d5f8dab9200c";
  let calls=0;
  const delays=[];
  const bindings=[{name:"HYPERDRIVE",type:"hyperdrive",id:"prod-app"}];
  const found=await readT54UploadedVersion({
    accountId:"a".repeat(32),version:uuid,token:"read-only",
    request:async url=>{
      calls++;
      if(calls<=4)return new Response("",{status:404});
      assert.ok(url.includes("/workers/scripts/"));
      return Response.json({success:true,result:{id:uuid,resources:{bindings}}});
    },
    delay:async ms=>delays.push(ms),
  });
  assert.equal(found[0].id,"prod-app");
  assert.equal(calls,5);
  assert.deepEqual(delays,[1000,2000]);
});

test("Uploaded Cloudflare version: 404-only retries bounded; all other failures fail closed",async()=>{
  const uuid="2e727c43-f73e-4cc8-962d-d5f8dab9200c";
  const params={accountId:"a".repeat(32),version:uuid,token:"read-only"};
  const seen=[],delays=[];
  await assert.rejects(readT54UploadedVersion({
    ...params,
    request:async url=>{seen.push(url);return new Response("",{status:404});},
    delay:async ms=>delays.push(ms),
  }),/invisible on both GET endpoints/);
  assert.equal(seen.length,10);
  assert.deepEqual(delays,[1000,2000,4000,8000]);
  let called=0;
  await assert.rejects(readT54UploadedVersion({
    ...params,
    request:async()=>{called++;return new Response("",{status:403});},
    delay:async()=>assert.fail("403 must not be retried"),
  }),/unexpected HTTP 403/);
  assert.equal(called,1);
  await assert.rejects(readT54UploadedVersion({
    ...params,
    request:async()=>Response.json({success:true,result:{
      id:"10000000-0000-4000-8000-000000000001",bindings:[],
    }}),
    delay:async()=>assert.fail("unmatched id must not be retried"),
  }),/version UUID differs/);
});
test("Upload proof fences Production traffic before AND after readback and never retries upload",async()=>{
  const source=await readFile("tooling/ulc-linz-t54-production-release.mjs","utf8");
  const block=source.split("async function upload(){")[1].split("function ownerSql(")[0];
  assert.match(block,/const version=parseUpload\(await readFile\(output,"utf8"\)\)/);
  assert.match(block,/await fence\(s\.prodOriginal\);\s+const uploadedBindings=await readT54UploadedVersion/);
  assert.match(block,/uploaded Worker modified bindings/);
  assert.match(block,/await fence\(s\.prodOriginal\);\s+s\[kind\+"Version"\]=version/);
  assert.equal(block.match(/"versions","upload"/g)?.length,1);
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
