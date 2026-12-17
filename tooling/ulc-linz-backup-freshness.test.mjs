import test from "node:test";
import assert from "node:assert/strict";
import {inspectBackupFreshness} from "./ulc-linz-backup-freshness.mjs";
const now=Date.parse("2026-12-16T20:00:00Z");
const run=(id,age)=>({id,created_at:new Date(now-age*3600000).toISOString(),
 status:"completed",conclusion:"success",run_attempt:1,head_branch:"main",
 event:"schedule",path:".github/workflows/ulc-linz-k2-encrypted-backup.yml"});
const jobs=(upload=true)=>({total_count:1,jobs:[{name:"ULC-Datenbank separat und verschlüsselt sichern",
 status:"completed",conclusion:"success",steps:[
 "Verify exact ULC Production Neon source origin before backup dump",
 "Verify target is ULC and capture consistent PostgreSQL custom dump",
 "Create bounded manifest, encrypt archive, remove plaintext",
 "Require exact ULC R2 30-day backup lifecycle",
 "Verify pre-existing immutable daily backup before new dump",
 "Store immutable ciphertext and verify provider metadata",
 "Confirm local preflight passed without uploading"
 ].map((name,i)=>({name,conclusion:i===6?(upload?"skipped":"success"):i===5&&!upload?"skipped":"success"}))}]});
const read=(runs,proofs)=>async path=>path.includes("/workflows/")?
 {workflow_runs:runs}:proofs[Number(path.match(/runs\/(\d+)/)[1])];
test("AP9 upload freshness ignores successful preflight and counts actual prior upload",async()=>{
 const result=await inspectBackupFreshness({now,read:read([run(1,1),run(2,27)],{1:jobs(false),2:jobs()})});
 assert.deepEqual(result,{status:"WARNING",ageHours:27,runId:2});
});
test("AP9 fresh upload PASS; stale/absent/future or rerun proof never PASS",async()=>{
 assert.equal((await inspectBackupFreshness({now,read:read([run(1,25)],{1:jobs()})})).status,"PASS");
 for(const runs of [[run(1,49)],[run(1,-1)],[{...run(1,1),run_attempt:2}],[]])
  assert.equal((await inspectBackupFreshness({now,read:read(runs,{1:jobs()})})).status,"CRITICAL");
});
test("AP9 unknown GitHub API evidence fails closed",async()=>{
 await assert.rejects(inspectBackupFreshness({now,read:async()=>({})}),/unavailable/);
});
