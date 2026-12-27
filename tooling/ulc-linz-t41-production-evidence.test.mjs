import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {
  verifyT41ExactProductionUrls,verifyT41BoundProductionHyperdrives,
  verifyT41EncryptedBackupJobs,verifyT41PinnedBackupJobs,verifyT41ProductionBackupSourceUrl,
} from "./ulc-linz-t41-production-evidence.mjs";

const HOST="ep-crimson-boat-b1aqfjwf.c-5.eu-central-1.aws.neon.tech";
const WRONG_HOST="ep-synthetic-clone.c-5.eu-central-1.aws.neon.tech";
const url=(role,host=HOST)=>"postgresql://"+role+":test-credential@"+host+"/neondb?sslmode=require";
const appUrl=(host=HOST)=>url("ulc_linz_application",host);
const ownerUrl=(host=HOST)=>url("neondb_owner",host);
const auditUrl=(host=HOST)=>url("ulc_linz_security_log_ingest",host);
const ids=Object.freeze({applicationHyperdriveId:"test-app-hyperdrive-id",
 securityLogHyperdriveId:"test-security-hyperdrive-id"});
const cfg=(name,id,user,host=HOST)=>({
 id,name,origin:{scheme:"postgresql",host,port:5432,database:"neondb",user},
 caching:{disabled:true},
});
const appCfg=(host=HOST)=>cfg("appbasis-ulc-linz-production-db",
  ids.applicationHyperdriveId,"ulc_linz_application",host);
const auditCfg=(host=HOST)=>cfg("appbasis-ulc-linz-production-security-log",
  ids.securityLogHyperdriveId,"ulc_linz_security_log_ingest",host);

test("T41 P1: Prod, audit and owner SQL must independently match exact pinned M6 Neon Production origin",()=>{
 assert.equal(verifyT41ExactProductionUrls({
  applicationUrl:appUrl(),migrationUrl:ownerUrl(),securityLogUrl:auditUrl(),
 }).exactProductionOriginVerified,true);
 for(const wrong of [
  {applicationUrl:appUrl(WRONG_HOST),migrationUrl:ownerUrl(WRONG_HOST),securityLogUrl:auditUrl(WRONG_HOST)},
  {applicationUrl:appUrl(),migrationUrl:ownerUrl(WRONG_HOST),securityLogUrl:auditUrl()},
  {applicationUrl:appUrl(),migrationUrl:ownerUrl(),securityLogUrl:auditUrl(WRONG_HOST)},
  {applicationUrl:appUrl().replace("ulc_linz_application","neondb_owner"),migrationUrl:ownerUrl(),securityLogUrl:auditUrl()},
  {applicationUrl:appUrl(),migrationUrl:ownerUrl().replace("neondb_owner","ulc_linz_application"),securityLogUrl:auditUrl()},
  {applicationUrl:appUrl(),migrationUrl:ownerUrl().replace(HOST,HOST.replace(".c-5.", "-pooler.c-5.")),securityLogUrl:auditUrl()},
  {applicationUrl:appUrl(),migrationUrl:ownerUrl().replace("/neondb","/otherdb"),securityLogUrl:auditUrl()},
 ]){
  assert.throws(()=>verifyT41ExactProductionUrls({
   applicationUrl:appUrl(),migrationUrl:ownerUrl(),securityLogUrl:auditUrl(),...wrong,
  }),/T41 production evidence STOP|exact ULC production Neon origin|direct Neon origin|dedicated generated preview database/);
 }
});

test("T41 P1: libpq URI parameters cannot redirect a signed Production owner SQL URL",()=>{
 const approved=ownerUrl()+"&channel_binding=require";
 assert.equal(verifyT41ExactProductionUrls({
  applicationUrl:appUrl(),migrationUrl:approved,securityLogUrl:auditUrl(),
 }).migrationRole,"neondb_owner");
 const bad=[
  "host=ep-synthetic-clone.c-5.eu-central-1.aws.neon.tech",
  "hostaddr=198.51.100.55",
  "port=5433","user=unexpected_role","password=unexpected",
  "dbname=otherdb","service=unexpected","servicefile=%2Ftmp%2Fother",
  "options=-c%20search_path%3Dother","target_session_attrs=any",
  "sslmode=disable","sslmode=require&sslmode=require",
  "channel_binding=disable","channel_binding=require&channel_binding=require",
  "%68ost=ep-synthetic-clone.c-5.eu-central-1.aws.neon.tech",
 ];
 for(const item of bad){
  const modified=ownerUrl()+"&"+item;
  assert.throws(()=>verifyT41ExactProductionUrls({
   applicationUrl:appUrl(),migrationUrl:modified,securityLogUrl:auditUrl(),
  }),/T41 production evidence STOP/,item);
 }
 for(const field of ["applicationUrl","securityLogUrl"]){
  const defaults={applicationUrl:appUrl(),migrationUrl:ownerUrl(),securityLogUrl:auditUrl()};
  defaults[field]+="&host=ep-synthetic-clone.c-5.eu-central-1.aws.neon.tech";
  assert.throws(()=>verifyT41ExactProductionUrls(defaults),
   /T41 production evidence STOP/);
 }
});

test("T41 P1: actual K2 backup source must be exactly the Production Neon endpoint",()=>{
 assert.equal(verifyT41ProductionBackupSourceUrl(url("ulc_linz_backup"))
  .actualProductionBackupSourceVerified,true);
 for(const uri of [
  url("ulc_linz_backup",WRONG_HOST),
  url("ulc_linz_backup")+"&host="+WRONG_HOST,
  url("ulc_linz_backup")+"&hostaddr=198.51.100.55",
  url("ulc_linz_backup")+"&dbname=other",
  url("ulc_linz_backup").replace("/neondb","/preview"),
  url("intruder"),
 ]){
  assert.throws(()=>verifyT41ProductionBackupSourceUrl(uri),
    /T41 production evidence STOP|exact ULC production Neon origin|dedicated generated preview database/);
 }
});

test("T41 P1: original live T40 Hyperdrive IDs must be the ones routing to the exact Production endpoint",()=>{
 assert.equal(verifyT41BoundProductionHyperdrives({
  applicationUrl:appUrl(),securityLogUrl:auditUrl(),...ids,
  applicationConfig:appCfg(),securityLogConfig:auditCfg(),
 }).liveT40BindingsMatchExactProductionOrigin,true);
 for(const changes of [
  {applicationHyperdriveId:"test-unbound-hyperdrive"},
  {securityLogHyperdriveId:"test-unbound-audit"},
  {applicationConfig:appCfg(WRONG_HOST)},
  {securityLogConfig:auditCfg(WRONG_HOST)},
  {applicationConfig:{...appCfg(),caching:{disabled:false}}},
  {applicationConfig:{...appCfg(),origin:{...appCfg().origin,user:"neondb_owner"}}},
  {securityLogConfig:{...auditCfg(),name:"unrelated"}}
 ]){
  assert.throws(()=>verifyT41BoundProductionHyperdrives({
   applicationUrl:appUrl(),securityLogUrl:auditUrl(),...ids,
   applicationConfig:appCfg(),securityLogConfig:auditCfg(),...changes,
  }),/T41 production evidence STOP|does not match the database binding contract/);
 }
});

function jobs({preflight="skipped",upload="success",existing="success",lifecycle="success",origin="success"}={}){
 return {total_count:1,jobs:[{name:"ULC-Datenbank separat und verschlüsselt sichern",
  status:"completed",conclusion:"success",
  steps:[
   {name:"Confirm local preflight passed without uploading",conclusion:preflight},
   {name:"Verify exact ULC Production Neon source origin before backup dump",conclusion:origin},
   {name:"Verify target is ULC and capture consistent PostgreSQL custom dump",conclusion:"success"},
   {name:"Create bounded manifest, encrypt archive, remove plaintext",conclusion:"success"},
   {name:"Require exact ULC R2 30-day backup lifecycle",conclusion:lifecycle},
   {name:"Store immutable ciphertext and verify provider metadata",conclusion:upload},
   {name:"Verify pre-existing immutable daily backup before new dump",conclusion:existing},
  ]}]};
}
const run=Object.freeze({id:47832220945,
 path:".github/workflows/ulc-linz-k2-encrypted-backup.yml",status:"completed",
 conclusion:"success",created_at:"2026-12-07T13:35:26.000Z",
 head_branch:"main",event:"schedule"});
const when=Date.parse("2026-12-07T17:10:00.000Z");

test("T41 P1: only a NEW encrypted R2 upload with successful Production-origin step qualifies",()=>{
 assert.equal(verifyT41EncryptedBackupJobs({run,jobs:jobs(),now:when}).evidence,
  "new-production-origin-pinned-upload");
 for(const unverified of [
  jobs({upload:"skipped",existing:"success"}),
  jobs({origin:"skipped"}),
  jobs({origin:"failure"}),
  jobs({origin:"success",upload:"skipped"}),
 ]){
  assert.throws(()=>verifyT41EncryptedBackupJobs({run,jobs:unverified,now:when}),
   /T41 production evidence STOP/);
 }
});

test("T41 P1: successful apply=false preflight never qualifies as R2 backup",()=>{
 for(const evidence of [
  jobs({preflight:"success",upload:"skipped",existing:"skipped",lifecycle:"skipped"}),
  jobs({preflight:"success",upload:"skipped",existing:"success"}),
  jobs({preflight:"skipped",upload:"skipped",existing:"skipped"}),
  jobs({preflight:"skipped",upload:"skipped",existing:"success",lifecycle:"skipped"}),
  jobs({preflight:"skipped",upload:"success",existing:"success",origin:"skipped"}),
  {...jobs(),jobs:[{...jobs().jobs[0],steps:jobs().jobs[0].steps.map(s=>s.name==="Verify target is ULC and capture consistent PostgreSQL custom dump"?{...s,conclusion:"skipped"}:s)}]},
  jobs({preflight:"skipped",upload:"failure",existing:"success"}),
  {...jobs(),total_count:2},
  {...jobs(),jobs:[]},
 ]){
  assert.throws(()=>verifyT41EncryptedBackupJobs({run,jobs:evidence,now:when}),
   /T41 production evidence STOP/);
 }
});
test("T41 P1: stale, failed, wrong branch and wrong workflow backup runs are rejected",()=>{
 for(const change of [
  {event:"push"},{head_branch:"preview"},{conclusion:"failure"},
  {status:"in_progress"},{created_at:"2026-11-30T08:00:00Z"},
  {path:".github/workflows/other-backup.yml"},
 ]){
  assert.throws(()=>verifyT41EncryptedBackupJobs({
   run:{...run,...change},jobs:jobs(),now:when}),/T41 production evidence STOP/);
 }
});

test("T41 P1: scheduled K2 workflow verifies exact source before the actual pg_dump and R2 upload",async()=>{
 const yaml=await readFile(new URL("../.github/workflows/ulc-linz-k2-encrypted-backup.yml",import.meta.url),"utf8");
 const origin=yaml.indexOf("      - name: Verify exact ULC Production Neon source origin before backup dump");
 const dump=yaml.indexOf("      - name: Verify target is ULC and capture consistent PostgreSQL custom dump");
 const upload=yaml.indexOf("      - name: Store immutable ciphertext and verify provider metadata");
 assert.ok(origin>0&&dump>origin&&upload>dump,
  "the strict Production source check must precede dump and encrypted R2 upload");
 const proof=yaml.slice(origin,yaml.indexOf("\n      - name: ",origin+1));
 assert.match(proof,/if: steps\.gate\.outputs\.run == 'upload'/);
 assert.match(proof,/verifyT41ProductionBackupSourceUrl/);
 assert.match(proof,/^          APPBASIS_ULC_SOURCE_DATABASE_URL: \$\{\{ secrets\.APPBASIS_ULC_SOURCE_DATABASE_URL \}\}$/m,
  "origin validation must receive step-scoped backup secret under exact fixed env key");
 assert.doesNotMatch(proof,/APPBASIS_ULC\$\{\{|DATABASE_URL: _SOURCE_/,
  "wrong variable-key interpolation must fail offline before scheduled backup");
 assert.doesNotMatch(proof,/echo "\$APPBASIS_ULC_SOURCE_DATABASE_URL"|cat \$APPBASIS_ULC_SOURCE_DATABASE_URL/);
 const dumpStep=yaml.slice(dump,yaml.indexOf("\n      - name: ",dump+1));
 assert.match(dumpStep,/verifyT41ProductionBackupSourceUrl/);
 assert.match(dumpStep,/pg_dump --dbname="\$APPBASIS_ULC_SOURCE_DATABASE_URL"/);
});

test("AP26 selected backup identity, job and actual freshness must survive every phase",()=>{
 const id=123456,sha="a".repeat(40);
 const selected={...run,id,head_sha:sha};
 const j=jobs();j.jobs[0]={...j.jobs[0],id:99,run_id:id,head_sha:sha};
 const boundary=Date.parse(selected.created_at)+48*60*60*1000;
 const proof=verifyT41PinnedBackupJobs({expectedRunId:id,run:selected,jobs:j,now:boundary});
 assert.equal(proof.checkId,"backup:production-origin-new-upload");
 assert.equal(proof.restored,false);
 assert.equal(proof.objectReadbackCurrent,false);
 assert.throws(()=>verifyT41PinnedBackupJobs({expectedRunId:id,run:selected,jobs:j,now:boundary+1}),/K2 run is not fresh/);
 assert.throws(()=>verifyT41PinnedBackupJobs({expectedRunId:id+1,run:selected,jobs:j,now:when}),/identity changed/);
 assert.throws(()=>verifyT41PinnedBackupJobs({expectedRunId:id,run:selected,jobs:{...j,jobs:[{...j.jobs[0],run_id:id+1}]},now:when}),/identity mismatch/);
 assert.throws(()=>verifyT41PinnedBackupJobs({expectedRunId:id,run:selected,jobs:{...j,jobs:[{...j.jobs[0],head_sha:"b".repeat(40)}]},now:when}),/identity mismatch/);
});
