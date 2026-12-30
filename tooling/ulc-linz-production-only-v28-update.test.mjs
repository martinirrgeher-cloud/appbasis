import {test} from 'node:test';
import assert from 'node:assert/strict';
import {V28_ACTIVATION as a,verifyV28ActivationAnchor} from './ulc-linz-production-only-v28-update.mjs';
import {V28_MIGRATION_BASE as b,V28_MIGRATION_ENV} from './ulc-linz-production-only-v28-migration.mjs';
function fixture(){
  const bot={login:'github-actions[bot]'};
  const step=(name,conclusion)=>({name,status:'completed',conclusion});
  return {workerReceipt:{id:b.receiptId,sha:b.sourceSha,creator:bot},workerPayload:{kind:'ulc-permanent-production-worker-live',mainSha:b.sourceSha,runId:b.runId,productionVersion:b.productionVersion,stageVersion:b.stageVersion,stageUnchanged:true,v28WorkerFirstSourceSha:b.sourceSha,v28SchemaAtRelease:'V27',v27SchemaAtRelease:'V27',v28CompiledReviewHead:b.reviewHead,v28CompiledJsFileSha256:b.fileSha256,v28RecoveryScopeSha256:b.scopeSha256,bundleDigest:b.bundleSha256,v28CheckpointBackupRunId:b.checkpointBackup,v28CheckpointRestoreRunId:b.checkpointRestore,databaseWrites:0,roleChanges:0,secretChanges:0,allowsMigration:false,allowsLegacyRollback:false},
    receipt:{id:a.receiptId,sha:a.policySha,environment:V28_MIGRATION_ENV,creator:bot,payload:{kind:'ulc-v28-schema-migration',policySha:a.policySha,policyPr:a.policyPr,policyReviewedHead:'0'.repeat(40),runId:a.runId,workerReceiptId:b.receiptId,workerSourceSha:b.sourceSha,productionVersion:b.productionVersion,stageVersion:b.stageVersion,schema:'V28',status:'committed-runtime-verified',preTables:81,postTables:82,migrationSha256:a.migrationSha256,aclSha256:a.aclSha256,catalogSha256:a.catalogSha256,aclChanges:true,workerUploads:0,trafficChanges:0,roleChanges:0,secretChanges:0,allowsRelease:false,allowsLegacyRollback:false,allowsRestorePromotion:false,fullErasureVerified:false}},
    statuses:[{state:'success',creator:bot}],run:{id:a.runId,head_sha:a.policySha,head_branch:'main',run_attempt:1,event:'workflow_dispatch',status:'completed',conclusion:'success',actor:{login:'martinirrgeher-cloud'},path:'.github/workflows/ulc-linz-production-only-release.yml'},jobs:{jobs:[{id:a.jobId,name:'production-only-worker',run_attempt:1,conclusion:'success',steps:[step('AP24 atomic V28 database migration only and sign separate schema receipt','success'),step('Upload single NEW Production Worker version','skipped'),step('Immutable pre-deploy source/live fence; deploy ONLY checked Production version','skipped'),step('Sign independent Permanent Production-only LIVE receipt','skipped')]}]}};
}
test('schema and Worker proof preserve distinct source anchors and do not authorize a release',()=>{
  const anchor=verifyV28ActivationAnchor(fixture());
  assert.equal(anchor.schema,'V28');assert.equal(anchor.sourceAnchor,a.policySha);assert.equal(anchor.actualLiveSource,b.sourceSha);
  assert.equal(anchor.allowsRelease,false);assert.equal(anchor.allowsMigration,false);
});
test('reject missing or inconsistent schema and Worker evidence',()=>{
  for(const change of [f=>f.receipt.payload.postTables=81,f=>f.receipt.payload.workerReceiptId++,f=>f.receipt.payload.allowsRelease=true,f=>f.receipt.creator={login:'owner'},f=>f.statuses[0].state='failure',f=>f.jobs.jobs[0].steps[1].conclusion='success',f=>f.run.run_attempt=2,f=>f.receipt.payload.catalogSha256='0'.repeat(64),f=>f.workerPayload.v28SchemaAtRelease='V28']){
    const f=fixture();change(f);assert.throws(()=>verifyV28ActivationAnchor(f));
  }
});
import {regularV28SourceAnchor,verifyV28UpdateBuildEvidence,verifyV28UnifiedRightsEvidence,verifyV28FunctionalAcceptance,requiresV28FunctionalAcceptance,signedV28LiveCompiled} from './ulc-linz-production-only-v28-update.mjs';
test('regular V28 source anchor uses signed current Worker after first update',()=>{
  const anchor=verifyV28ActivationAnchor(fixture());
  assert.equal(regularV28SourceAnchor({activation:anchor,live:{sourceSha:b.sourceSha,deploymentReceiptId:b.receiptId},payload:fixture().workerPayload}),a.policySha);
  const next={sourceSha:'1'.repeat(40),deploymentReceiptId:777};
  const receipt={v28SchemaAtRelease:'V28',v28SchemaReceiptId:a.receiptId,v28WorkerFirstSourceSha:b.sourceSha,allowsMigration:false,allowsLegacyRollback:false};
  assert.equal(regularV28SourceAnchor({activation:anchor,live:next,payload:receipt}),next.sourceSha);
  assert.throws(()=>regularV28SourceAnchor({activation:anchor,live:next,payload:{...receipt,v28SchemaReceiptId:1}}));
  assert.throws(()=>regularV28SourceAnchor({activation:anchor,live:next,payload:{...receipt,allowsLegacyRollback:true}}));
  assert.equal(signedV28LiveCompiled(fixture().workerPayload).candidateJsFileSha256,b.fileSha256);
  assert.throws(()=>signedV28LiveCompiled({...fixture().workerPayload,v28CompiledJsFileSha256:''}));
});
test('exact canonical and isolated runtime evidence are independently required; skipped, stale, and incomplete proofs fail',()=>{
  const head='2'.repeat(40),run={id:123,head_sha:head,conclusion:'success'},job={id:456,run_id:123,run_attempt:1,conclusion:'success'};
  const log='ULC CANONICAL JS EVIDENCE '+JSON.stringify({head,files:[{path:'canonical-protected.js',hash:'a'.repeat(64)}]});
  assert.equal(verifyV28UpdateBuildEvidence({head,run,job,log}).candidateJsFileSha256,'a'.repeat(64));
  for(const wrong of [{log:''},{log:log+'\n'+log},{head:'3'.repeat(40)},{job:{...job,conclusion:'skipped'}}])
    assert.throws(()=>verifyV28UpdateBuildEvidence({head,run,job,log,...wrong}));
  const pgJob={...job,name:'Identity PostgreSQL E2E',steps:[{name:'Verify K2 quarantine restore structure and V28 on disposable PostgreSQL 18',conclusion:'success',status:'completed'}]};
  const pgLog='AP24.1 UNIFIED RIGHTS REAL PG EVIDENCE '+JSON.stringify({bothRoles:true,atomicRollback:true,scopedTarget:true,staleRejected:true,revocation:true,foreignDenied:true,masterdataReadScope:true,attendanceRoster:true,inactiveTrainerSharedAndDelegated:true});
  assert.deepEqual(verifyV28UnifiedRightsEvidence({head,run,job:pgJob,log:pgLog}),{runId:123,jobId:456,reviewHead:head});
  for(const wrong of [{log:pgLog.replace('true','false')},{log:pgLog.replace('"inactiveTrainerSharedAndDelegated":true','"inactiveTrainerSharedAndDelegated":false')},{log:pgLog.replace(',"inactiveTrainerSharedAndDelegated":true','')},{log:''},{log:pgLog+'\n'+pgLog},{job:{...pgJob,steps:[{...pgJob.steps[0],conclusion:'skipped'}]}}])
    assert.throws(()=>verifyV28UnifiedRightsEvidence({head,run,job:pgJob,log:pgLog,...wrong}));
});
test('functional acceptance exact HEAD from authenticated owner, single unedited pre-merge comment',()=>{
  const head='3'.repeat(40),pr={number:42,created_at:'2026-01-01T10:00:00Z',merged_at:'2026-01-01T12:00:00Z'};
  const c={user:{login:'martinirrgeher-cloud',type:'User'},author_association:'OWNER',issue_url:'https://api.github.com/repos/martinirrgeher-cloud/appbasis/issues/42',
    created_at:'2026-01-01T11:00:00Z',updated_at:'2026-01-01T11:00:00Z',body:'review report\nULC V28 FACHABNAHME PASS: '+head};
  assert.equal(verifyV28FunctionalAcceptance({comments:[c],head,pr}),true);
  for(const comments of [[],[c,c],[{...c,updated_at:'2026-01-01T11:01:00Z'}],[{...c,body:c.body.replace(head,'4'.repeat(40))}],[{...c,user:{login:'bot',type:'Bot'}}]])
    assert.throws(()=>verifyV28FunctionalAcceptance({comments,head,pr}));
});

test('isolated changes to any runtime authorization surface require exact functional acceptance',()=>{
  for(const path of [
    'apps/ulc-linz/worker/unified-masterdata-runtime.ts',
    'apps/ulc-linz/worker/group-masterdata-postgres.ts',
    'apps/ulc-linz/worker/scoped-registration-calendar.ts',
    'apps/ulc-linz/worker/athlete-youth-runtime.ts',
    'apps/ulc-linz/worker/athlete-module-scope.ts',
    'apps/ulc-linz/worker/active-trainer-module-access.ts',
    'apps/ulc-linz/worker/countdown-access.ts',
    'apps/ulc-linz/worker/new-unknown-runtime.ts',
    'packages/permissions/src/new-authorization.ts',
    'modules/exercise-catalog/src/new-data-scope.ts',
    'tooling/ulc-linz-production-only-v28-update.mjs',
  ])for(const status of ['A','M','D'])assert.equal(requiresV28FunctionalAcceptance([{path,status}]),true,path);
  for(const path of ['docs/ulc-linz/README.md','apps/ulc-linz/src/styles.css'])
    assert.equal(requiresV28FunctionalAcceptance([{path,status:'M'}]),false,path);
  assert.throws(()=>requiresV28FunctionalAcceptance([]));
});
