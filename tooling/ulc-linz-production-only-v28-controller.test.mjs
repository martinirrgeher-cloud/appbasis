import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {verifyV28WorkerFirstCheckpoint as checkpoint,assertV28WorkerFirstMatrix as matrixCheck,assertV28WorkerFirstBuild as buildCheck} from "./ulc-linz-production-only-v28-controller.mjs";
import {ulcReleaseBackupPlan} from "./ulc-linz-k2-backup-plan.mjs";
const sha="a".repeat(40),owner={login:"martinirrgeher-cloud"},backupId=12345678,restoreId=12345679,
 born="2026-12-29T10:01:00Z",ended="2026-12-29T10:03:00Z",restored="2026-12-29T10:06:00Z",
 now=Date.parse(restored)+1000;
const hash=x=>createHash("sha256").update(x).digest("hex");
const step=(name,i,start,end,conclusion="success")=>({name,number:i+1,status:"completed",conclusion,started_at:start,completed_at:end});
function fixture(){
 const common={head_branch:"main",event:"workflow_dispatch",run_attempt:1,head_sha:sha,status:"completed",conclusion:"success",actor:owner};
 const backupRun={...common,id:backupId,path:".github/workflows/ulc-linz-k2-encrypted-backup.yml",created_at:"2026-12-29T10:00:00Z"};
 const backupJob={...common,id:999,run_id:backupId,name:"ULC-Datenbank separat und verschlüsselt sichern",started_at:backupRun.created_at,completed_at:ended,steps:[
 "Confirm local preflight passed without uploading","Verify exact ULC Production Neon source origin before backup dump","Verify target is ULC and capture consistent PostgreSQL custom dump","Create bounded manifest, encrypt archive, remove plaintext","Require exact ULC R2 30-day backup lifecycle","Store immutable ciphertext and verify provider metadata","Verify pre-existing immutable daily backup before new dump"
 ].map((name,i)=>step(name,i,born,ended,i===0?"skipped":"success"))};
 const restoreRun={...common,id:restoreId,path:".github/workflows/ulc-linz-k2-offline-restore.yml"};
 const restoreJob={...common,id:1000,run_id:restoreId,name:"Echten EU-R2-Ciphertext nur in kurzlebiges, netzloses PostgreSQL 18 einspielen",started_at:"2026-12-29T10:04:00Z",completed_at:restored,steps:[
 "Require exact explicit operator confirmation and immutable main","Check out pinned repository","Set up Node",
 "Verify source key, encryption tools and recovery safety contract","Validate EU bucket and authenticated encryption key (read-only)",
 "Read exact immutable backup and verify provider checksum","Authenticate encrypted archive and check exact ULC backup manifest",
 "Restore actual ULC dump in network-disabled disposable PostgreSQL 18","Destroy transient confidential backup files"
 ].map((name,i)=>step(name,i,"2026-12-29T10:04:00Z",restored))};
 const proof={version:1,checkId:"restore:k2-authenticated-isolated-pg18",status:"PASS",runnerSha:sha,runId:restoreId,runAttempt:1,backupSourceSha:sha,
 ciphertextSha256:"b".repeat(64),backupKeySha256:hash(ulcReleaseBackupPlan(new Date(born),"neondb",sha,String(backupId)).key),
 backupCreatedAt:born,completedAt:restored,elapsedSeconds:120,restoredPublicTableCount:81,restoreContractSha256:"c".repeat(64),
 scope:"supported-owner-schema-and-write-fence-integrity-isolated-pg18",networkIsolated:true,productionWrites:0,restorePromotionAuthorized:false,
 exactCurrentSchemaParityProven:false,sourceRowParityProven:false,originalAclParityProven:false,mediaRecoveryProven:false,legalDeletionReconciliationProven:false};
 const log=p=>restored+" ULC_K2_RESTORE_PROOF_V1 "+JSON.stringify(p);
 return {args:{sourceSha:sha,backup:{run:backupRun,jobs:{total_count:1,jobs:[backupJob]}},restore:{run:restoreRun,jobs:{total_count:1,jobs:[restoreJob]},log:log(proof)},sourceVerified:true,now},proof,log};
}
test("fresh exact run-scoped V27 release checkpoint and restore, never release or migration authority",()=>{
 const {args}=fixture(),v=checkpoint(args);
 assert.equal(v.status,"verified-limited");assert.equal(v.restoredTables,81);
 assert.equal(v.backupRunId,backupId);assert.equal(v.restoreRunId,restoreId);
 assert.equal(v.allowsRelease,false);assert.equal(v.allowsMigration,false);assert.equal(v.originalAclParityProven,false);
});
test("daily, other run, wrong schema/source, stale, scheduled, or foreign operator checkpoint STOP",()=>{
 for(const patch of [
  p=>p.proof.backupKeySha256=hash("appbasis/ulc-linz/pilot/db/neondb/daily/2026-12-29.tar.aesgcm"),
  p=>p.proof.backupKeySha256=hash(ulcReleaseBackupPlan(new Date(born),"neondb",sha,"12345677").key),
  p=>p.proof.restoredPublicTableCount=82,
  p=>p.proof.backupSourceSha="d".repeat(40),
  p=>p.args.now+=49*3600000,
  p=>p.args.backup.run.event="schedule",
  p=>p.args.restore.run.actor={login:"unknown"},
  p=>p.args.sourceVerified=false,
  p=>p.proof.backupCreatedAt="2026-12-29T09:00:00Z",
 ]){
  const f=fixture();patch(f);f.args.restore.log=f.log(f.proof);assert.throws(()=>checkpoint(f.args));
 }
});
function matrix(){
 const r=(schema,delegation,extra={})=>({bundle:"candidate",schema,session:200,protectedRead:200,delegation,...extra});
 const d=initialRevision=>({initialRevision,revokedRevision:initialRevision+2,foreignDenied:true});
 return {matrix:[{bundle:"historical",schema:81,session:200,protectedRead:200},
  r(81,503),{bundle:"historical",schema:82,session:500,protectedRead:500,validSignIn:500},
  r(82,200,{noncanonicalDelegation:503,canonicalDelegation:d(0),validSignIn:200}),r(81,503),
  r(82,200,{restored:true,validSignIn:200,canonicalDelegation:d(2)})],candidateSourceSha:sha,candidateJsSha256:"d".repeat(64),
  exactHistoricJs:true,exactCandidateJs:true,isolatedPostgres:true,syntheticSignedSession:true,
  old82Compatible:false,candidate82Compatible:true,canonicalBuildCanaryOnlyOn82:false,
  isolatedRestore:{archiveSha256:"e".repeat(64),sourceDatabaseOid:"10",restoredDatabaseOid:"11",rowParityTables:82,
   aclParity:{sha256:"f".repeat(64),tableCount:82,tenantFenceVerified:true,driftDenied:true},
   ownerReview:{owners:8,sourceAndRestoredDiagnosticMatch:true,fullErasureVerified:false,humanReviewRequired:true}},
  candidateSigned:false,currentProviderReceiptVerified:false,allowsLegacyRollback:false,allowsRelease:false,allowsMigration:false,outboundRequests:0};
}
test("all emitted current V28 matrix fields must be present and semantically consistent",()=>{
 const plan={preTables:81,postTables:82};assert.equal(matrixCheck(matrix(),plan),true);
 // Mutate every leaf and remove every member (including nested objects).
 // No copy of validator rules: the producer-shaped fixture supplies targets.
 const paths=[];
 const visit=(v,path=[])=>{if(v&&typeof v==="object")for(const [k,value] of Object.entries(v)){
  const next=[...path,k];paths.push(next);visit(value,next);
 }};
 visit(matrix());
 for(const path of paths){
  const name=path.join(".");
  for(const kind of ["remove","wrong type or value"]){
   const f=matrix();const parent=path.slice(0,-1).reduce((v,k)=>v[k],f);const key=path.at(-1);
   if(kind==="remove")delete parent[key];
   else {const v=parent[key];parent[key]=typeof v==="boolean"?!v:typeof v==="number"?v+1:null;}
   assert.throws(()=>matrixCheck(f,plan),undefined,name+" "+kind);
  }
 }
 for(const change of [
  f=>f.matrix[2].validSignIn=200,
  f=>f.matrix[3].validSignIn=500,
  f=>{f.matrix[2].validSignIn=200;f.matrix[3].validSignIn=500;},
  f=>{delete f.matrix[2].validSignIn;delete f.matrix[3].validSignIn;},
  f=>f.matrix[1].validSignIn=200,
  f=>f.matrix[0].delegation=503,
  f=>f.matrix[3].canonicalDelegation.extra=true,
  f=>f.matrix[5].noncanonicalDelegation=503,
  f=>f.matrix.reverse(),
  f=>f.matrix.push(f.matrix[5]),
  f=>f.isolatedRestore.restoredDatabaseOid=f.isolatedRestore.sourceDatabaseOid,
  f=>f.isolatedRestore.restoredDatabaseOid="010",
  f=>f.allowsRestorePromotion=true,
 ]){const f=matrix();change(f);assert.throws(()=>matrixCheck(f,plan));}
 // Field order is not a semantic part of JSON evidence.
 const reorder=v=>Array.isArray(v)?v.map(reorder):v&&typeof v==="object"?Object.fromEntries(Object.entries(v).reverse().map(([k,x])=>[k,reorder(x)])):v;
 assert.equal(matrixCheck(reorder(matrix()),plan),true);
});
test("exact actual JS digest required, historical or different source bytes rejected",()=>{
 const candidateJsFileSha256="b".repeat(64);
 const compiled={status:"verified-isolated",reviewHead:sha,candidateJsFileSha256,candidateJsManifestSha256:hash(JSON.stringify([{path:"canonical-protected.js",hash:candidateJsFileSha256}]))};
 assert.equal(buildCheck({compiled,reviewHead:sha,bundleSha256:compiled.candidateJsManifestSha256}),true);
 assert.throws(()=>buildCheck({compiled,reviewHead:sha,bundleSha256:"c".repeat(64)}));
 assert.throws(()=>buildCheck({compiled,reviewHead:sha,bundleSha256:candidateJsFileSha256}));
 assert.throws(()=>buildCheck({compiled,reviewHead:"d".repeat(40),bundleSha256:compiled.candidateJsManifestSha256}));
});

import {verifyV28WorkerFirstCompiled} from "./ulc-linz-production-only-v28-controller.mjs";
import {buildV28TransitionPlan,buildV28RehearsalMarker,candidateV28Inventory} from "./ulc-linz-v28-admission-candidate.mjs";
import {readUlcSchemaCatalog} from "./ulc-linz-production-only-schema-catalog.mjs";
test("whole exact CI marker parser binds the final positive matrix to the tested JS manifest",()=>{
 const sourceSha=sha,runId=123,jobId=456,observedAt="2026-12-27T12:00:00.000Z";
 const pre=readUlcSchemaCatalog(27)[27],post=candidateV28Inventory(pre);
 const proof={allowsRelease:false,fullErasureVerified:false,fullWorkerCompatibilityVerified:false};
 const marker=buildV28RehearsalMarker({sourceSha,runId,jobKey:"identity-postgres-e2e",environmentSha256:"b".repeat(64),
   proofSha256:hash(JSON.stringify(proof)),observedAt,preTables:pre.tables,postTables:post.tables,restoreTables:post.tables});
 const run={id:runId,head_sha:sourceSha,event:"pull_request",path:".github/workflows/ci.yml",run_attempt:1,status:"completed",conclusion:"success"};
 const job={id:jobId,run_id:runId,head_sha:sourceSha,name:"Identity PostgreSQL E2E",status:"completed",conclusion:"success",run_attempt:1,steps:[
 {name:"Verify K2 quarantine restore structure and V28 on disposable PostgreSQL 18",status:"completed",conclusion:"success",started_at:"2026-12-27T11:59:00Z",completed_at:"2026-12-27T12:01:00Z"},
 {name:"Verify exact AP24 compiled canonical HTTP matrix on disposable PostgreSQL",status:"completed",conclusion:"success",started_at:"2026-12-27T12:01:00Z",completed_at:"2026-12-27T12:01:30Z"},
 {name:"Report software verification and enforce separate transition admission",status:"completed",conclusion:"success",started_at:"2026-12-27T12:01:30Z",completed_at:"2026-12-27T12:02:00Z"}]};
 const initialLog="2026-12-27T12:00:00Z # AP24 V28 ISOLATED PG18 EVIDENCE "+JSON.stringify(proof)+"\n2026-12-27T12:00:00Z # ULC_TRANSITION_OBSERVATIONS_V1 "+JSON.stringify(marker);
 const plan=buildV28TransitionPlan(sourceSha);
 const m=matrix();
 const report={formatVersion:1,sourceSha,software:"PASS",infrastructure:"PASS",compiled:"PASS",releaseAdmission:"BLOCKED",allowsRelease:false,allowsMigration:false,allowsRestorePromotion:false,
 compatibility:{scope:"isolated-compiled-http",sourceSha,planSha256:plan.planSha256,historicalPreCompatible:true,candidatePreCompatible:true,historicalPostCompatible:false,candidatePostCompatible:true,candidatePreAfterReversal:true,candidateRestoredPostCompatible:true,
 restoredAclAndTenantFence:true,restoredOwnerDiagnosticParity:true,fullErasureVerified:false,verifiedRecoveryBuild:false,evidenceAuthenticated:false,allowsRelease:false,matrixSha256:hash(JSON.stringify(m)),manifestSha256:"a".repeat(64)}};
 const log=(data,r)=>initialLog+"\n2026-12-27T12:01:20Z AP24 COMPILED HTTP MATRIX "+JSON.stringify(data)+"\n2026-12-27T12:01:45Z ULC_TRANSITION_CI_REPORT_V1 "+JSON.stringify(r);
 const args={reviewHead:sourceSha,run,job,log:log(m,report),now:Date.parse(observedAt)+120000};
 const verified=verifyV28WorkerFirstCompiled(args);assert.equal(verified.candidateJsFileSha256,m.candidateJsSha256);assert.equal(verified.allowsRelease,false);
 for(const mutate of [f=>f.matrix[3].delegation=503,f=>f.matrix[2].validSignIn=200,f=>f.matrix[3].validSignIn=500,
  f=>delete f.matrix[2].validSignIn,f=>delete f.matrix[3].validSignIn]){
  const broken=structuredClone(m);mutate(broken);
  const edited=structuredClone(report);edited.compatibility.matrixSha256=hash(JSON.stringify(broken));
  assert.throws(()=>verifyV28WorkerFirstCompiled({...args,log:log(broken,edited)}),/sign-in or positive grant/);
 }
 assert.throws(()=>verifyV28WorkerFirstCompiled({...args,run:{...run,conclusion:"failure"}}),/did not pass/);
});

import {assertV28UploadedVersion} from "./ulc-linz-production-only-v28-controller.mjs";
import {readFileSync} from "node:fs";
test("provider must return exactly the tested executable module; extras, missing or different bytes STOP",()=>{
 const versionId="deadbeef-1234-5678-9876-123456789abc",bytes=Buffer.from("export default {fetch(){return new Response('ok')}};");
 const compiled={status:"verified-isolated",reviewHead:sha,candidateJsFileSha256:hash(bytes)};
 const fixture=()=>({response:{success:true,result:{id:versionId,main_module:"canonical-protected.js",modules:[
  {name:"canonical-protected.js",content_type:"application/javascript+module",content_base64:bytes.toString("base64")}
 ]}},versionId,compiled:{...compiled}});
 assert.equal(assertV28UploadedVersion(fixture()),true);
 const map=fixture();map.response.result.modules.push({name:"canonical-protected.js.map",content_type:"application/source-map"});assert.equal(assertV28UploadedVersion(map),true);
 for(const patch of [
  f=>f.response.success=false,
  f=>f.response.result.id="00000000-0000-0000-0000-000000000000",
  f=>f.response.result.main_module="other.js",
  f=>f.response.result.modules[0].content_base64=Buffer.from("other").toString("base64"),
  f=>f.response.result.modules[0].content_base64+="!",
  f=>delete f.response.result.modules[0].content_base64,
  f=>f.response.result.modules.push({name:"other.js",content_type:"application/javascript+module"}),
  f=>f.response.result.modules.push({name:"canonical-protected.js.map",content_type:"application/javascript+module"}),
  f=>f.response.result.modules.push({...f.response.result.modules[0]}),
  f=>f.compiled.status="unknown",
 ]){const f=fixture();patch(f);assert.throws(()=>assertV28UploadedVersion(f));}
});
test("protected runner places V28 gates before irreversible operations and preserves generic STOP",()=>{
 const runner=readFileSync(new URL("./ulc-linz-production-only-release.mjs",import.meta.url),"utf8");
 const fn=(name,next)=>runner.slice(runner.indexOf("async function "+name+"("),runner.indexOf("async function "+next+"("));
 const before=(body,a,b)=>assert.ok(body.indexOf(a)>=0&&body.indexOf(b)>body.indexOf(a),a+" must precede "+b);
 const plan=fn("automaticV2Plan","readPlan");
 before(plan,"verifyOwnerConfirmedReview({pr,previousSha,mergedSha:sha","assertCumulativeReviewReport({scope");
 before(plan,"assertCumulativeReviewReport({scope","verifyV28WorkerFirstCompiled({reviewHead:pr.head.sha");
 before(plan,"verifyV28WorkerFirstCompiled({reviewHead:pr.head.sha",'sourceMode:"reviewed-v28-worker-first"');
 assert.match(plan,/missing signed V28 lineage after schema activation/);
 before(plan,"verifyV28ActivationAnchor","regularV28SourceAnchor");
 before(plan,"verifyV28FunctionalAcceptance",'sourceMode:"reviewed-v28-update"');
 assert.match(plan,/sourceOperatorGo\(\)==="ULC-PRODUCTION-ONLY-APPROVED:"\+sha/);
 assert.match(runner,/const sourceOperatorGo=\(\)=>n46\(\)\?"ULC-PRODUCTION-ONLY-APPROVED:"\+env\("GITHUB_SHA"\):env\("PRODUCTION_OPERATOR_GO"\)/);
 const preflight=fn("preflight","digest");
 before(preflight,"if(n46())await firstAttemptOnly()","sourceAndMainFence()");
 const n46Upload=fn("n46Upload","upload");
 before(n46Upload,"await requireV28WriteBoundary(s)","await uploadN46ExactMultipart(request)");
 before(n46Upload,"await uploadN46ExactMultipart(request)","inspectN46ProviderModules(");
 before(n46Upload,"inspectN46ProviderModules(","await save(next)");
 before(fn("build","upload"),"assertV28WorkerFirstBuild","await save(");
 const upload=fn("upload","deploy");
 before(upload,"await requireV28WriteBoundary(s)",'"versions","upload"');
 before(upload,"await requireV28UploadedBytes(s,newVersion)",'phase:"uploaded"');
 const deploy=fn("deploy","record");
 before(deploy,"await requireV28UploadedBytes(s,s.newVersion)",'"versions","deploy"');
 before(deploy,"await requireV28WriteBoundary(s)",'"versions","deploy"');
 const record=fn("record","verifyAp18RecoveryPolicy");
 before(record,"await requireV28UploadedBytes(s,s.newVersion)",'github("/deployments",{method:"POST"');
 assert.match(record,/allowsMigration:false,allowsLegacyRollback:false/);
 const generic=readFileSync(new URL("./ulc-linz-v28-source-fence.mjs",import.meta.url),"utf8");
 assert.match(generic,/V28 ADMISSION STOP/);
});

// Both consumers execute the same checked-in contract in regular CI. No
// independent test invocation or operational attestation is necessary.
import {execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";
test("Python reusable attestation contract regressions run in the current CI",()=>{
 execFileSync("python3",["-B",fileURLToPath(new URL("./ulc-linz-production-only-recovery-attestation-reusable.test.py",import.meta.url))],
  {timeout:30000,stdio:"pipe"});
});

import {spawnSync} from "node:child_process";
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {V28_HISTORICAL_BUNDLE} from "./ulc-linz-v28-offline-bundle-evidence.mjs";
test("the real CI report entrypoint rejects contradictory or incomplete current matrix evidence",()=>{
 const dir=mkdtempSync(join(tmpdir(),"ap24-matrix-ci-"));
 try{
  const manifest={result:{historicalExpectedJsSha256:V28_HISTORICAL_BUNDLE.bundleSha256,
   historicalRebuiltJsSha256:V28_HISTORICAL_BUNDLE.bundleSha256,historicalReceiptJsDigestMatched:true,
   candidateSourceSha:sha,allowsRelease:false,candidateSigned:false,
   candidateJsSha256:hash(JSON.stringify([{path:"canonical-protected.js",hash:matrix().candidateJsSha256}]))}};
  mkdirSync(join(dir,"ap24-verified-compiled"));
  writeFileSync(join(dir,"ap24-verified-compiled/current-evidence.json"),JSON.stringify(manifest));
  const reportPath=fileURLToPath(new URL("./ulc-linz-transition-ci-report.mjs",import.meta.url));
  const env={...process.env,AP24_EXPECTED_HEAD:sha,RUNNER_TEMP:dir,GITHUB_STEP_SUMMARY:"",SOFTWARE_OUTCOME:"success",RUNTIME_OUTCOME:"success",BUNDLE_OUTCOME:"success",HTTP_OUTCOME:"success"};
  const run=m=>{
   writeFileSync(join(dir,"ap24-compiled-matrix.log"),"AP24 COMPILED HTTP MATRIX "+JSON.stringify(m));
   const result=spawnSync(process.execPath,[reportPath],{env,encoding:"utf8",timeout:15000});
   assert.ifError(result.error);
   const report=JSON.parse(result.stdout.split("ULC_TRANSITION_CI_REPORT_V1 ")[1]);
   assert.equal(report.releaseAdmission,"BLOCKED");assert.equal(report.allowsRelease,false);
   return [result.status,report.compiled];
  };
  assert.deepEqual(run(matrix()),[0,"PASS"]);
  for(const mutate of [m=>m.matrix[2].validSignIn=200,m=>m.matrix[3].validSignIn=500,
    m=>delete m.matrix[2].validSignIn,m=>delete m.matrix[3].validSignIn,
    m=>m.canonicalBuildCanaryOnlyOn82=true,m=>m.isolatedRestore.ownerReview.owners=7]){
   const f=matrix();mutate(f);assert.deepEqual(run(f),[1,"FAIL"]);
  }
 }finally{rmSync(dir,{recursive:true,force:true});}
});

import {verifyV28WorkerFirstV27SourceContract} from "./ulc-linz-production-only-v28-predecessor-source.mjs";
import {verifyV27SourceContract} from "./ulc-linz-v27-release-readiness.mjs";
test("actual checked-out V28 tree satisfies all V27 predecessor pins, without relaxing generic V27",()=>{
 const c=verifyV28WorkerFirstV27SourceContract();
 const read=path=>readFileSync(new URL("../"+path,import.meta.url));
 const entries=[c.canonicalManifest,c.independentInventory,...c.predecessorContracts,...c.predecessorOverlays,
  c.migration,c.aclContract,c.privacyOverlay,c.restoreStructure,c.runtimeSchemaContract,c.releaseReadiness,
  c.protectedAclPlan,c.retentionBinding,c.retentionHyperdrive,c.retentionWorkflow];
 const workflow=c.retentionWorkflow.path;
 const archive="tooling/test-fixtures/ulc-linz-v27-lifecycle-workflow.yml.txt";
 assert.equal(entries.length,21);
 assert.equal(hash(read(archive)),c.retentionWorkflow.sha256);
 assert.notEqual(hash(read(workflow)),c.retentionWorkflow.sha256);
 assert.throws(()=>verifyV27SourceContract(),/pinned source drift/);
 for(const changed of ["apps/ulc-linz/proposals/athlete-module-access/compatibility.json",archive,...entries.map(e=>e.path)]){
  assert.throws(()=>verifyV28WorkerFirstV27SourceContract(path=>path===changed?Buffer.concat([read(path),Buffer.from("\n")]):read(path)),/V28 V27-PREDECESSOR SOURCE STOP/,changed);
 }
});
test("actual Worker-first preflight and all three later boundaries share the same strict V27 predecessor DB path",()=>{
 const runner=readFileSync(new URL("./ulc-linz-production-only-release.mjs",import.meta.url),"utf8");
 const v27=readFileSync(new URL("./ulc-linz-production-only-v27.mjs",import.meta.url),"utf8");
 assert.match(runner,/v28WorkerFirst:Boolean\(plan\.v28WorkerFirst\)/);
 assert.match(runner,/if\(v28WorkerFirst\)await verifyV27ReleaseDatabaseForV28WorkerFirst\(tx\);\s*else if\(v27Phase\)await verifyV27ReleaseDatabase\(tx,v27Phase\)/);
 const predecessor=runner.slice(runner.indexOf("async function requireV28PredecessorSchema("),runner.indexOf("async function requireV28CheckpointEvidence("));
 assert.match(predecessor,/READ ONLY/);
 assert.match(predecessor,/verifyV27ReleaseDatabaseForV28WorkerFirst\(tx\)/);
 assert.match(v27,/verifyV27SourceContract\(\);\s*return await verifyV27DatabaseAndAcl\(tx,phase\)/);
 assert.match(v27,/verifyV28WorkerFirstV27SourceContract\(\);\s*return await verifyV27DatabaseAndAcl\(tx,"post"\)/);
 assert.match(v27,/async function verifyV27DatabaseAndAcl[\s\S]*?assertV27DatabaseReadOnly[\s\S]*?assertV27RetentionAcl/);
});

import {verifyV27ReleaseDatabaseForV28WorkerFirst,V27_ROLES} from "./ulc-linz-production-only-v27.mjs";
import {V27_RETENTION_BASE_ACL,V27_TABLES} from "./ulc-linz-v27-protected-acl.mjs";
import {V27_DATABASE_SHAPE_SQL} from "./ulc-linz-v27-release-readiness.mjs";
import {recoveryCanonicalRequired} from "./ulc-linz-production-only-review-recovery.mjs";
test("execute the real production V28 predecessor entry: source, shape, integrity, exact grants, retention and final column fence",async()=>{
 const roles=V27_ROLES, all=[roles.ownerRole,roles.runtimeRole,roles.backupRole,roles.retentionRole];
 const privileges=["SELECT","INSERT","UPDATE","DELETE","TRUNCATE","REFERENCES","TRIGGER","MAINTAIN"];
 const expected={...V27_RETENTION_BASE_ACL,extra:[]};
 for(const t of V27_TABLES)expected[t]=t.endsWith("_reservation")?["SELECT"]:["SELECT","UPDATE","DELETE"];
 const tx=drift=>({unsafe:async(q,p)=>{
   if(q==="SHOW transaction_read_only")return [{transaction_read_only:drift==="write"?"off":"on"}];
   if(q===V27_DATABASE_SHAPE_SQL)return [{database_name:roles.databaseName,runtime_role:roles.runtimeRole,
      tables:drift==="schema"?82:81,v26:true,v27:true,v27_runtime:true}];
   if(q.includes("AS restored_integrity_ok"))return [{restored_integrity_ok:drift!=="integrity"}];
   if(q.includes("SELECT rolname,rolsuper"))return all.map(rolname=>({rolname,rolsuper:false,rolcreaterole:drift==="role"&&rolname===roles.runtimeRole,rolbypassrls:false}));
   if(q.includes("AS owner"))return [{owner:roles.ownerRole}];
   if(q.includes("AS separate"))return [{separate:true}];
   if(q.includes("AS clean"))return [{clean:drift!=="public"}];
   if(q.includes("unnest(string_to_array($3")){const [role,table,privs]=p;
     const allowed=role===roles.runtimeRole?["SELECT","INSERT"]:role===roles.backupRole||table.endsWith("_reservation")?["SELECT"]:["SELECT","UPDATE","DELETE"];
     return privs.split(",").map(p=>({p,allowed:allowed.includes(p)||(drift==="grant"&&p==="TRUNCATE")}));
   }
   if(q.includes("rolcanlogin AND NOT rolinherit"))return [{ready:drift!=="retention-role"}];
   if(q.includes("c.relkind IN ('r','p','v','m','f')"))return Object.entries(expected).flatMap(([relname,rights])=>
     privileges.map(p=>({relname,p,allowed:rights.includes(p)||(drift==="retention"&&relname==="extra"&&p==="INSERT"),grantable:false})));
   if(q.includes("aclexplode(a.attacl)"))return [{relname:"appbasis_permission_role",attname:"description",privilege_type:"UPDATE",is_grantable:drift==="column"}];
   if(q.includes("c.relkind='S'"))return ["ulc_linz_lifecycle_audit_event_id_seq","appbasis_permission_administration_audit_event_id_seq"].flatMap(relname=>
     ["USAGE","SELECT","UPDATE"].map(p=>({relname,p,allowed:p==="USAGE",grantable:drift==="sequence"})));
   if(q.includes("SELECT count(*)::int=3"))return [{ready:drift!=="final"}];
   throw Error("unexpected predecessor query");
 }});
 assert.deepEqual(await verifyV27ReleaseDatabaseForV28WorkerFirst(tx()),{status:"post-migration-read-only-pass",tables:81,allowsRelease:false});
 for(const drift of ["write","schema","integrity","role","public","grant","retention-role","retention","column","sequence","final"]){
   await assert.rejects(verifyV27ReleaseDatabaseForV28WorkerFirst(tx(drift)),/V27 .*STOP:/,drift);
 }
});
test("canonical CI remains required for Worker-first controller-only corrections",()=>{
 const workflowText=readFileSync(new URL("../.github/workflows/ulc-linz-k03c-canonical-build.yml",import.meta.url),"utf8");
 for(const path of ["tooling/ulc-linz-production-only-release.mjs","tooling/ulc-linz-production-only-v28-predecessor-source.mjs","tooling/ulc-linz-production-only-v28-api-budget.mjs"]){
  assert.equal(recoveryCanonicalRequired({workflowText,changes:[{status:"M",path}]}),true);
 }
});

import {v28RemainingRestBudget,assertV28RestBudget,readV28RestBudget} from "./ulc-linz-production-only-v28-api-budget.mjs";
test("V28 reserves conservative API budget across four full plans through signed receipt",async()=>{
 const rate=remaining=>({resources:{core:{limit:1000,remaining,reset:1798675200}}});
 assert.equal(v28RemainingRestBudget({historicalSegments:9,phase:"preflight"}),677);
 assert.equal(v28RemainingRestBudget({historicalSegments:9,phase:"upload"}),448);
 assert.equal(v28RemainingRestBudget({historicalSegments:9,phase:"deploy"}),231);
 for(const phase of ["preflight","upload","deploy"]){
  const required=v28RemainingRestBudget({historicalSegments:9,phase});
  assert.equal(assertV28RestBudget({rate:rate(required),historicalSegments:9,phase}).required,required);
  assert.throws(()=>assertV28RestBudget({rate:rate(required-1),historicalSegments:9,phase}),/insufficient/);
  assert.throws(()=>assertV28RestBudget({rate:{},historicalSegments:9,phase}),/unavailable/);
 }
 assert.throws(()=>v28RemainingRestBudget({historicalSegments:32,phase:"deploy"}),/history/);
 const request=async(url,options)=>{
  assert.equal(url,"https://api.github.com/rate_limit");
  assert.equal(options.headers.Authorization,"Bearer test-only");
  assert.equal(options.redirect,"error");
  return {ok:true,json:async()=>rate(450)};
 };
 assert.equal((await readV28RestBudget({token:"test-only",historicalSegments:9,phase:"upload",request})).required,448);
 await assert.rejects(readV28RestBudget({token:"test-only",historicalSegments:9,phase:"deploy",request:async()=>({ok:false})}),/read failed/);
});
test("only non-mutating build and immediate upload readback reuse a plan; every write and receipt is freshly fenced",()=>{
 const runner=readFileSync(new URL("./ulc-linz-production-only-release.mjs",import.meta.url),"utf8");
 const fn=(name,next)=>runner.slice(runner.indexOf("async function "+name+"("),runner.indexOf("async function "+next+"("));
 const pre=fn("preflight","digest"),build=fn("build","upload"),upload=fn("upload","deploy"),deploy=fn("deploy","record"),record=fn("record","verifyAp18RecoveryPolicy");
 const before=(body,a,b)=>assert.ok(body.indexOf(a)>=0&&body.indexOf(b)>body.indexOf(a),a+" must precede "+b);
 assert.match(pre,/await sourceAndMainFence\(\)/);
 assert.match(pre,/v28SourcePlan:plan,v28SourcePlanRunId:env\("GITHUB_RUN_ID"\)/);
 before(pre,'requireV28ApiBudget(plan.v28WorkerFirst,"preflight",plan.v28Update)','await writeFile(STATE');
 assert.match(build,/liveFence\(s,\{useV28PreflightPlan:Boolean\(s.v28WorkerFirst\|\|s.v28Update\)\}\)/);
 assert.match(upload,/const plan=await liveFence\(s\)/);
 before(upload,'await requireV28ApiBudget(s.v28WorkerFirst,"upload",s.v28Update)','"versions","upload"');
 assert.match(upload,/liveSnapshot\(s.v28WorkerFirst\|\|s.v28Update\?plan:await readPlan\(\)\)/);
 assert.match(deploy,/await liveFence\(s\)/);
 before(deploy,'await requireV28ApiBudget(s.v28WorkerFirst,"deploy",s.v28Update)','"versions","deploy"');
 before(record,'await sourceAndMainFence(true)','github("/deployments",{method:"POST"');
 assert.match(record,/V28 receipt complete source plan drift/);
 const fence=fn("liveFence","requireV28ApiBudget");
 assert.match(fence,/s.phase==="preflight"/);
 assert.match(fence,/s.v28SourcePlanRunId===env\("GITHUB_RUN_ID"\)/);
 assert.match(fence,/JSON.stringify\(plan\)===JSON.stringify\(s.v28SourcePlan\)/);
 assert.match(fence,/await firstAttemptOnly\(\)/);
 assert.match(fence,/await liveSnapshot\(plan\)/);
});

import {V28_MIGRATION_BASE as migrationBase,V28_MIGRATION_PATHS,
  assertV28MigrationOperator,assertV28MigrationPaths,assertV28MigrationReceipt,
  applyV28MigrationInTransaction} from "./ulc-linz-production-only-v28-migration.mjs";
test("separate exact migration GO, one-shot reviewed policy scope and exact live Worker receipt",()=>{
  const e={GITHUB_REPOSITORY:"martinirrgeher-cloud/appbasis",GITHUB_EVENT_NAME:"workflow_dispatch",GITHUB_REF:"refs/heads/main",
    GITHUB_ACTOR:"martinirrgeher-cloud",GITHUB_TRIGGERING_ACTOR:"martinirrgeher-cloud",GITHUB_RUN_ATTEMPT:"1",
    GITHUB_RUN_ID:"1234567",GITHUB_SHA:sha,EXPECTED_MAIN_SHA:sha,
    GITHUB_WORKFLOW_REF:"martinirrgeher-cloud/appbasis/.github/workflows/ulc-linz-production-only-release.yml@refs/heads/main",
    PRODUCTION_OPERATOR_GO:"ULC-V28-MIGRATION-APPROVED:"+sha};
  assert.doesNotThrow(()=>assertV28MigrationOperator(e));
  for(const variant of [{GITHUB_ACTOR:"other"},{GITHUB_TRIGGERING_ACTOR:"other"},{GITHUB_RUN_ATTEMPT:"2"},
    {GITHUB_REF:"refs/heads/other"},{PRODUCTION_OPERATOR_GO:"ULC-PRODUCTION-ONLY-APPROVED:"+sha},{EXPECTED_MAIN_SHA:migrationBase.sourceSha}])
    assert.throws(()=>assertV28MigrationOperator({...e,...variant}),/MIGRATION STOP/);
  assert.doesNotThrow(()=>assertV28MigrationPaths(V28_MIGRATION_PATHS));
  assert.throws(()=>assertV28MigrationPaths([...V28_MIGRATION_PATHS,{status:"M",path:"apps/ulc-linz/worker/index.ts"}]),/scope drift/);
  const b=migrationBase,receipt={id:b.receiptId,sha:b.sourceSha,creator:{login:"github-actions[bot]"}};
  const payload={kind:"ulc-permanent-production-worker-live",mainSha:b.sourceSha,runId:b.runId,productionVersion:b.productionVersion,
    stageVersion:b.stageVersion,stageUnchanged:true,v28WorkerFirstSourceSha:b.sourceSha,v28SchemaAtRelease:"V27",v27SchemaAtRelease:"V27",
    v28CompiledReviewHead:b.reviewHead,v28CompiledJsFileSha256:b.fileSha256,v28RecoveryScopeSha256:b.scopeSha256,bundleDigest:b.bundleSha256,
    v28CheckpointBackupRunId:b.checkpointBackup,v28CheckpointRestoreRunId:b.checkpointRestore,databaseWrites:0,roleChanges:0,secretChanges:0,
    allowsMigration:false,allowsLegacyRollback:false};
  assert.equal(assertV28MigrationReceipt({receipt,payload}).candidateJsFileSha256,b.fileSha256);
  for(const change of [{v28SchemaAtRelease:"V28"},{allowsMigration:true},{v28CompiledJsFileSha256:"0".repeat(64)},{databaseWrites:1},{productionVersion:"foreign"}])
    assert.throws(()=>assertV28MigrationReceipt({receipt,payload:{...payload,...change}}),/receipt required/);
  assert.throws(()=>assertV28MigrationReceipt({receipt:{...receipt,id:1},payload}),/receipt required/);
});
test("atomic migration rejects wrong database, owner or partial schema before DDL and ACL",async()=>{
  for(const [databaseName,responses] of [["foreign",[]],["neondb",[{ready:false}]],["neondb",[{ready:true},{ready:false}]]]){
    let checks=0;const calls=[];
    const tx={unsafe:async query=>{calls.push(query);return query.startsWith("SELECT")?[responses[checks++]]:[];}};
    await assert.rejects(applyV28MigrationInTransaction(tx,{databaseName}),/MIGRATION STOP/);
    assert.ok(!calls.some(sql=>sql.includes("CREATE TABLE")||sql.includes("GRANT SELECT")));
  }
});
test("protected migration authenticates exact one-squash source, checks checkpoint/origin before atomic SQL and signs separate receipt after post-verification",()=>{
  const source=readFileSync(new URL("./ulc-linz-production-only-release.mjs",import.meta.url),"utf8");
  const body=source.slice(source.indexOf("async function migrateV28(){"),source.indexOf("async function cleanup(){"));
  const at=x=>{const i=body.indexOf(x);assert.ok(i>=0,x);return i;};
  for(const x of ["readV28MigrationPolicy()","firstAttemptOnly()","migrationLiveProof()","requireV28CheckpointEvidence(checkpoint)","verifyT41ExactProductionUrls","remaining>=64","main drift after committed migration"]){
    if(x!=="main drift after committed migration")assert.ok(at(x)<at("owner.client.begin"));
  }
  assert.ok(at("owner.client.begin")<at("applyV28MigrationInTransaction(tx"));
  assert.ok(at("applyV28MigrationInTransaction(tx")<at("V28 MIGRATION COMMITTED"));
  assert.ok(at("assertV28RuntimePost(tx)")<at('github("/deployments",{method:"POST"'));
  assert.match(body,/environment:V28_MIGRATION_ENV/);
  assert.doesNotMatch(body,/wrangler|"versions","upload"|"versions","deploy"|CLOUDFLARE_API_WRITE_TOKEN/);
  assert.match(body,/OUTCOME NOT CONFIRMED; DO NOT RETRY/);
});

test("regular V28 reserves a full bounded recorder/CI proof for each pending squash within 1000 core calls",()=>{
 const mode="regular-update",limit=1000;
 const rate=remaining=>({resources:{core:{limit,remaining,reset:123}}});
 for(const [historicalSegments,plan,budgets] of [[1,113,[419,276,145]],[2,150,[530,350,182]],[3,187,[641,424,219]],[4,224,[752,498,256]]]){
  assert.ok(plan+budgets[0]<=limit,"first full plan plus all remaining reserves must fit normal quota");
  for(const [i,phase] of ["preflight","upload","deploy"].entries()){
   const required=budgets[i];
   assert.equal(v28RemainingRestBudget({historicalSegments,mode,phase}),required);
   assert.equal(assertV28RestBudget({rate:rate(required),historicalSegments,mode,phase}).required,required);
   assert.throws(()=>assertV28RestBudget({rate:rate(required-1),historicalSegments,mode,phase}),/insufficient/);
  }
  assert.equal(assertV28RestBudget({rate:rate(limit-plan),historicalSegments,mode,phase:"preflight"}).required,budgets[0]);
 }
 for(const historicalSegments of [5,6])for(const phase of ["preflight","upload","deploy"])
  assert.throws(()=>v28RemainingRestBudget({historicalSegments,mode,phase}),/regular-update history size/);
});

test("regular V28 selects at most one bounded review lane and source replay grants no release authority",()=>{
 const runner=readFileSync(new URL("./ulc-linz-production-only-release.mjs",import.meta.url),"utf8");
 assert.match(runner,/const ap20Review=!hasExternalReviewIntent\(issueComments\)&&!unifiedRightsUpdate/);
 const source=runner.slice(runner.indexOf("export async function replayPendingV28SourceEvidence"),runner.indexOf("async function readPlan"));
 assert.match(source,/automaticV2Plan\(baseSha,false,\{sourceReplay:true\}\)/);
 assert.match(source,/allowsRelease:false/);
 assert.doesNotMatch(source,/provider|deploy\(|upload\(|record\(|PRODUCTION_OPERATOR_GO|writeFile/);
});

// Separate source-only checkpoint does not silently increase the normal write corridor.
test("AP26 source checkpoint and one active app update fit explicit independent API budgets",()=>{
 const rate=remaining=>({resources:{core:{limit:1000,remaining,reset:123}}});
 assert.equal(v28RemainingRestBudget({historicalSegments:27,phase:"checkpoint",mode:"ap26-maintenance-checkpoint"}),580);
 for(const [phase,required] of [["admission",928],["preflight",716],["upload",474],["deploy",244]]){
  const request={historicalSegments:2,phase,mode:"regular-update-ap26-checkpoint"};
  assert.equal(v28RemainingRestBudget(request),required);
  assert.equal(assertV28RestBudget({rate:rate(required),...request}).required,required);
  assert.throws(()=>assertV28RestBudget({rate:rate(required-1),...request}),/insufficient/);
 }
 assert.throws(()=>assertV28RestBudget({rate:rate(1000),historicalSegments:3,phase:"admission",mode:"regular-update-ap26-checkpoint"}),/insufficient/);
 assert.throws(()=>v28RemainingRestBudget({historicalSegments:33,phase:"checkpoint",mode:"ap26-maintenance-checkpoint"}));
});
