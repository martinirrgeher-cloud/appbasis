import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {
  BASE_VERSION,STAGE_BUILD,CONFIRMATION,RECOVERY_ATTESTATION,
  normalizedBindings,trafficVersion,providerOrigin,parseUpload,
} from "./ulc-linz-t45-worker-only-release.mjs";

test("T45 pins the already LIVE T41 FULL Worker and separate operator GO",()=>{
  assert.equal(BASE_VERSION,"aad1f8ae-25a1-4dd6-904f-099905d66af2");
  assert.equal(STAGE_BUILD,"866ec6d2e9a3505a1326dd28a7179edcdda69c8e");
  assert.equal(CONFIRMATION,"DEPLOY-ULC-T45-PRODUCTION-IMPORT-WORKER-ONLY");
  assert.equal(RECOVERY_ATTESTATION,"T41-ISOLATED-RECOVERY-REVIEWED");
});
test("Cloudflare readback must have exactly one 100-percent version",()=>{
  const ok={success:true,result:{deployments:[{versions:[
    {version_id:BASE_VERSION,percentage:100},
  ]}]}};
  assert.equal(trafficVersion(ok),BASE_VERSION);
  for(const bad of [
    {success:false,result:ok.result},
    {success:true,result:{deployments:[]}},
    {success:true,result:{deployments:[{versions:[]}]}},
    {success:true,result:{deployments:[{versions:[{version_id:"other",percentage:50}]}]}},
    {success:true,result:{deployments:[{versions:[
      {version_id:"a",percentage:50},{version_id:"b",percentage:50},
    ]}]}},
  ])assert.throws(()=>trafficVersion(bad),/T45 STOP/);
});
test("binding parity preserves all original secrets, Hyperdrives, and variables except build SHA",()=>{
  const base={success:true,result:{resources:{bindings:[
    {name:"HYPERDRIVE",type:"hyperdrive",id:"app"},
    {name:"SECURITY_LOG_HYPERDRIVE",type:"hyperdrive",id:"audit"},
    {name:"BETTER_AUTH_SECRET",type:"secret_text"},
    {name:"APPBASIS_BASE_URL",type:"plain_text",text:"https://production.example"},
    {name:"APPBASIS_BUILD_SHA",type:"plain_text",text:"old"},
  ]}}};
  const revised=structuredClone(base);
  revised.result.resources.bindings[4].text="new";
  assert.deepEqual(normalizedBindings(base),normalizedBindings(revised));
  revised.result.resources.bindings[3].text="https://attacker.example";
  assert.notDeepEqual(normalizedBindings(base),normalizedBindings(revised));
  const dupe=structuredClone(base);
  dupe.result.resources.bindings.push(dupe.result.resources.bindings[0]);
  assert.throws(()=>normalizedBindings(dupe),/duplicate/);
});
test("Wrangler upload metadata is accepted in JSON and NDJSON and must contain one version",()=>{
  const entry={type:"version-upload",version_id:"aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee"};
  assert.equal(parseUpload(JSON.stringify(entry)),entry.version_id);
  assert.equal(parseUpload(JSON.stringify(entry,null,2)),entry.version_id);
  assert.equal(parseUpload(JSON.stringify({type:"init"})+"\n"+JSON.stringify(entry)),
    entry.version_id);
  assert.throws(()=>parseUpload(JSON.stringify({type:"init"})),/T45 STOP/);
  assert.throws(()=>parseUpload(JSON.stringify([entry,entry])),/unique Wrangler/);
});

test("Hyperdrive origins retain immutable target details, without credentials",()=>{
  const r={success:true,result:{id:"h",name:"live",origin:{
    scheme:"postgres",host:"ep-production.example",port:5432,
    database:"neondb",user:"ulc_linz_application",password:"do-not-expose",
  },caching:{disabled:true}}};
  const x=providerOrigin(r);
  assert.equal(x.host,"ep-production.example");
  assert.equal(x.database,"neondb");
  assert.equal(JSON.stringify(x).includes("do-not-expose"),false);
  assert.throws(()=>providerOrigin({success:false,result:r.result}),/T45 STOP/);
});
test("T45 release makes NO SQL/backup writes, requires existing K2 and reviewed recovery proof",async()=>{
  const s=await readFile("tooling/ulc-linz-t45-worker-only-release.mjs","utf8");
  assert.match(s,/GITHUB_EVENT_NAME==="workflow_dispatch"/);
  assert.match(s,/GITHUB_RUN_ATTEMPT==="1"/);
  assert.match(s,/verifyFreshExistingBackup/);
  assert.match(s,/verifyT41EncryptedBackupJobs/);
  assert.match(s,/no existing fresh origin-pinned K2 encrypted EU-R2 backup/);
  assert.match(s,/process.env.RECOVERY_ATTESTATION===RECOVERY_ATTESTATION/);
  assert.match(s,/read-only production 70-table/);
  assert.match(s,/--dry-run/);
  assert.match(s,/versions","upload"/);
  assert.match(s,/versions","deploy"/);
  assert.match(s,/do NOT rerun release/);
  assert.match(s,/new Worker auth, Hyperdrive, routing or retained plain vars changed/);
  assert.doesNotMatch(s,/T29_SQL_BLOB|69-to-70|pg_dump|DROP TABLE|ALTER TABLE|COMMIT;/);
});
