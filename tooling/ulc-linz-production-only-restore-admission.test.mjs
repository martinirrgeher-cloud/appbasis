import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createK2RestoreProof} from "./ulc-linz-k2-restore-proof.mjs";
import {verifyK2RestoreAdmission as verify,readK2RestoreJob,fetchK2RestoreJobLog,restoreSchemaChanges,RESTORE_MAX_AGE_MS,RESTORE_WORKFLOW,RESTORE_PROVENANCE_PATHS} from "./ulc-linz-production-only-restore-admission.mjs";
const SHA="a".repeat(40),BACKUP="b".repeat(40),RUN=1023,JOB=1045;
const completed="2026-09-10T12:00:00.500Z",NOW=Date.parse(completed)+60000;
function fixture(){
 const run={id:RUN,path:RESTORE_WORKFLOW,head_branch:"main",event:"workflow_dispatch",run_attempt:1,
  head_sha:SHA,status:"completed",conclusion:"success"};
 const names=["Require exact explicit operator confirmation and immutable main","Check out pinned repository","Set up Node",
 "Verify source key, encryption tools and recovery safety contract","Validate EU bucket and authenticated encryption key (read-only)",
 "Read exact immutable backup and verify provider checksum","Authenticate encrypted archive and check exact ULC backup manifest",
 "Restore actual ULC dump in network-disabled disposable PostgreSQL 18","Destroy transient confidential backup files"];
 const job={id:JOB,run_id:RUN,head_sha:SHA,name:"Echten EU-R2-Ciphertext nur in kurzlebiges, netzloses PostgreSQL 18 einspielen",
  status:"completed",conclusion:"success",steps:names.map((name,i)=>({name,number:i+1,status:"completed",conclusion:"success",
    started_at:"2026-09-10T11:58:00Z",completed_at:"2026-09-10T12:00:00Z"}))};
 const proof=createK2RestoreProof({manifest:{schemaVersion:1,appId:"ulc-linz",backupKind:"daily",dumpFile:"database.pgdump",
 sourceGitSha:BACKUP,objectKey:"appbasis/ulc-linz/pilot/db/neondb/daily/2026-09-10.tar.aesgcm",createdAt:"2026-09-10T10:00:00Z"},
 object:{Metadata:{appbasisapp:"ulc-linz",sourcecommit:BACKUP,sha256:"c".repeat(64)}},runnerSha:SHA,runId:RUN,runAttempt:1,
 restoreOutput:"ULC K2 restored public tables: 81",elapsedSeconds:60,completedAt:completed,contractSql:["owner","structure","fence"]});
 return {run,jobs:{total_count:1,jobs:[job]},proof,tableCount:81,sourceVerified:true,now:NOW};
}
const log=p=>completed+" ULC_K2_RESTORE_PROOF_V1 "+JSON.stringify(p)+"\n";
const evaluate=(f,other={})=>verify({...f,log:log(f.proof),...other});
test("protected real restore metadata and exact marker bind run, source and current table count",()=>{
 const f=fixture(),proof=evaluate(f);
 assert.equal(proof.status,"verified");
 assert.equal(proof.releaseAuthorized,false);
 assert.equal(proof.originalAclParityProven,false);
 assert.equal(proof.exactCurrentSchemaParityProven,false);
 assert.equal(proof.sourceRowParityProven,false);
 assert.equal(proof.runId,RUN);
 assert.deepEqual(evaluate(f,{expected:proof}),proof);
 assert.throws(()=>evaluate(f,{sourceVerified:false}),/source or backup schema inputs/);
 assert.throws(()=>evaluate(f,{tableCount:82}),/table counts differ/);
 assert.throws(()=>evaluate(f,{expected:{...proof,proofSha256:"d".repeat(64)}}),/drift/);
});
test("restore age boundary is deterministic and stale or future evidence fails closed",()=>{
 const f=fixture(),edge=Date.parse(completed)+RESTORE_MAX_AGE_MS;
 assert.equal(evaluate(f,{now:edge}).status,"verified");
 assert.throws(()=>evaluate(f,{now:edge+1}),/stale/);
 assert.throws(()=>evaluate(f,{now:Date.parse(completed)-1}),/invalid time/);
});
test("green job without exact successful protected steps and unique actual marker fails",()=>{
 for(const bad of [{conclusion:"failure"},{event:"push"},{head_branch:"preview"},{run_attempt:2}]){
  const f=fixture();Object.assign(f.run,bad);assert.throws(()=>evaluate(f),/protected main restore/);
 }
 const f=fixture();
 f.jobs.jobs[0].steps[7].conclusion="skipped";
 assert.throws(()=>evaluate(f),/required ordered/);
 const g=fixture();
 assert.throws(()=>evaluate(g,{log:"just green"}),/exactly one emitted/);
 assert.throws(()=>evaluate(g,{log:log(g.proof)+log(g.proof)}),/exactly one emitted/);
 assert.throws(()=>evaluate(g,{log:log({...g.proof,runnerSha:BACKUP})}),/identity/);
 assert.throws(()=>evaluate(g,{log:log({...g.proof,originalAclParityProven:true})}),/limitation/);
 assert.throws(()=>evaluate(g,{log:log({...g.proof,unexpected:"private"})}),/shape mismatch/);
});
test("download follows authenticated GitHub redirect without token forwarding or raw log disclosure",async()=>{
 const calls=[];const cfg={repo:"martinirrgeher-cloud/appbasis",jobId:JOB,token:"synthetic"};
 const fetchFn=async(url,options)=>{
  calls.push({url:String(url),options});
  return calls.length===1?new Response(null,{status:302,headers:{location:"https://example.blob.core.windows.net/test?sig=synthetic"}}):new Response("fixture");
 };
 assert.equal(await fetchK2RestoreJobLog({...cfg,fetchFn}),"fixture");
 assert.equal(calls[0].options.headers.Authorization,"Bearer synthetic");
 assert.equal(calls[0].options.redirect,"manual");
 assert.equal(calls[1].options.headers,undefined);
 assert.equal(calls[1].options.redirect,"error");
 await assert.rejects(fetchK2RestoreJobLog({...cfg,fetchFn:async()=>new Response(null,{status:302,headers:{location:"https://other.invalid/doc"}})}),/bounded job log unavailable/);
});
test("production runner uses immutable source equivalence and pins restore at all three boundaries",()=>{
 const runner=readFileSync(new URL("./ulc-linz-production-only-release.mjs",import.meta.url),"utf8");
 const slice=(a,b)=>runner.slice(runner.indexOf(a),runner.indexOf(b));
 const src=slice("function verifyRestoreSources(","async function currentRestoreTableCount(");
 assert.match(src,/git\("merge-base","--all",proof\.runnerSha,sha\)/);
 assert.match(src,/git\("--literal-pathspecs","ls-tree",proof\.runnerSha,"--",path\)/);
 assert.match(src,/git\("--literal-pathspecs","ls-tree",sha,"--",path\)/);
 assert.match(src,/from===to/);
 assert.match(src,/restoreSchemaChanges\(readChangedPaths\(proof\.backupSourceSha\+"\.\."\+sha\)\)/);
 assert.doesNotMatch(src,/git\("diff","--name-only"/);
 const db=slice("async function currentRestoreTableCount(","async function requireRestoreEvidence(");
 assert.match(db,/REPEATABLE READ, READ ONLY/);
 assert.match(db,/SELECT count\(\*\)::int AS count FROM pg_catalog\.pg_tables/);
 const pre=slice("async function preflight()","async function digest(dir)");
 assert.match(pre,/await requireRestoreEvidence\(dbEvidence\.tableCount\)/);
 assert.match(pre,/backupRunId,restoreEvidence,stageConfig/);
 for(const [phase,next] of [["upload","deploy"],["deploy","record"]]){
  const body=slice("async function "+phase+"()","async function "+next+"()");
  const at=body.indexOf("await requireRestoreEvidence(await currentRestoreTableCount(),s.restoreEvidence)");
  assert.ok(at>body.indexOf("await liveFence(s)")&&at<body.indexOf('"versions","'+phase+'"'));
 }
});

test("restore schema filtering uses canonical AMD inventory, retains rename-away and ignores unrelated source",()=>{
 const inventory=[
  {status:"A",path:"docs/new-readme.md"},
  {status:"D",path:"apps/ulc-linz/migrations/0023_old.sql"},
  {status:"A",path:"docs/moved.sql"},
  {status:"M",path:"modules/athletes/migrations/manifest.json"},
  {status:"M",path:"apps/ulc-linz/proposals/ap26/compatibility.json"},
  {status:"A",path:"apps/ulc-linz/proposals/ap26/README.md"},
  {status:"M",path:"apps/ulc-linz/appbasis.database.json"},
 ];
 assert.deepEqual(restoreSchemaChanges(inventory),[inventory[1],inventory[3],inventory[4],inventory[6]]);
 assert.deepEqual(restoreSchemaChanges([{status:"M",path:"apps/ulc-linz/worker/ui.ts"}]),[]);
 for(const changes of [[{status:"R100",path:"apps/ulc-linz/migrations/a.sql"}],
  [{status:"D",path:'"apps/ulc-linz/migrations/escaped\\t.sql"'}],
  [{status:"M",path:"../apps/ulc-linz/migrations/a.sql"}],
  [inventory[1],inventory[1]]]){
  assert.throws(()=>restoreSchemaChanges(changes),/ambiguous canonical schema diff path/);
 }
});

test("AP26 schema identity changes invalidate previous restore proof source binding",()=>{
 const paths=["apps/ulc-linz/schema-compatibility.json","apps/ulc-linz/worker/schema-inventory-contract.ts"];
 for(const path of paths){
  assert.ok(RESTORE_PROVENANCE_PATHS.includes(path));
  for(const status of ["A","M","D"])assert.deepEqual(restoreSchemaChanges([{status,path}]),[{status,path}]);
 }
 const candidate={status:"M",path:"apps/ulc-linz/proposals/synthetic-future/compatibility-candidate.json"};
 assert.deepEqual(restoreSchemaChanges([candidate]),[candidate]);
});

import {assessUlcOperationalRestore} from "./ulc-linz-production-only-transition-evidence.mjs";
test("AP26.4b existing K2 verifier is reused without claiming full operational parity",()=>{
 const f=fixture(),input={...f,log:log(f.proof)};
 const result=assessUlcOperationalRestore(input);
 assert.equal(result.status,"blocked");
 assert.equal(result.checks[0].status,"verified-limited");
 assert.equal(result.checks[0].evidenceRef.runId,RUN);
 assert.ok(result.checks.slice(1).every(c=>c.status==="blocked"));
 assert.equal(result.operationalAdmissionVerified,false);
 assert.equal(result.allowsRelease,false);
 assert.equal(result.allowsRestorePromotion,false);
 assert.throws(()=>assessUlcOperationalRestore({...input,sourceVerified:false}),/source or backup schema inputs/);
 assert.throws(()=>assessUlcOperationalRestore({...input,now:Date.parse(completed)+RESTORE_MAX_AGE_MS+1}),/stale/);
});
