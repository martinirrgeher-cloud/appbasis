/** One-time AP5.1 receipt-only recovery. Pure evidence validators.
 * Never constructs a provider mutation or authorizes another deployment.
 */
export const RECONCILE_WORKFLOW="ulc-linz-production-only-reconcile.yml";
export const RECONCILE_GO="ULC-AP51-RECEIPT-ONLY-APPROVED";
export const RECONCILE_KIND="ulc-permanent-production-worker-live-reconciled-ap51";
export const RECONCILE_BRANCH="security/ulc-ap51-receipt-only-reconcile-20261217";
export const AP51_LIVE=Object.freeze({
  "sourceSha": "686cde6fc670fd22f627dbdb11dd51bccfbff2e7",
  "reviewedHead": "fd14ba2d35ff8a1cd84957656f5ada1199b89685",
  "originalRunId": 50142685368,
  "originalJobId": 154618955772,
  "artifactId": 17158322717,
  "artifactDigest": "sha256:195f598ea81055d3177e0eff6b39a480b2188ff4d286ad5f8aa5ae73e1bd0658",
  "priorReceiptId": 8614605535,
  "priorSourceSha": "ce5643856b343c4e8a3bfda44c8ccfbf9087507a",
  "priorProductionVersion": "ef8a6821-8f67-4ad8-a814-2638f49de605",
  "productionVersion": "ae5dbeac-c586-45fa-be6e-2222f77125f0",
  "stageVersion": "b091944a-501b-4518-9ed4-2af0fc432e77",
  "deploymentId": "83306289-f539-4b36-89f3-bdef08985d54",
  "bundleDigest": "5b3f054751c88eef1b7a834efc411022d5b005533e3f4741d6d0fca13e1a0784",
  "backupRunId": 50025831249,
  "observedAt": "2026-12-17T19:53:10.311Z"
});
export const RECONCILE_PATHS=Object.freeze([
  {
    "path": "tooling/ulc-linz-production-only-release.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-production-only-contract.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-production-only-contract.test.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-production-only-workflow.test.mjs",
    "status": "M"
  },
  {
    "path": "tooling/ULC-LINZ-RELEASE.md",
    "status": "M"
  },
  {
    "path": ".github/workflows/ulc-linz-production-only-source-policy.yml",
    "status": "M"
  },
  {
    "path": "tooling/ulc-linz-production-only-reconcile.mjs",
    "status": "A"
  },
  {
    "path": ".github/workflows/ulc-linz-production-only-reconcile.yml",
    "status": "A"
  }
].map(Object.freeze));
const repo="martinirrgeher-cloud/appbasis",actor="martinirrgeher-cloud";
const SHA=/^[a-f0-9]{40}$/;
const must=(v,s)=>{if(!v)throw Error("ULC AP51 RECEIPT ONLY STOP: "+s);};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function assertReconcileOperator(env){
  must(env?.GITHUB_REPOSITORY===repo&&env?.GITHUB_ACTOR===actor&&
    env?.GITHUB_EVENT_NAME==="workflow_dispatch"&&env?.GITHUB_REF==="refs/heads/main"&&
    env?.GITHUB_RUN_ATTEMPT==="1"&&SHA.test(env?.GITHUB_SHA||"")&&
    env.GITHUB_SHA!==AP51_LIVE.sourceSha&&env.EXPECTED_MAIN_SHA===env.GITHUB_SHA&&
    /^[1-9]\d*$/.test(env.GITHUB_RUN_ID||"")&&
    env.GITHUB_WORKFLOW_REF===repo+"/.github/workflows/"+RECONCILE_WORKFLOW+"@refs/heads/main"&&
    env.RECONCILE_OPERATOR_GO===RECONCILE_GO,"independent receipt-only operator GO on reviewed main required");
  return true;
}
export function assertReconcileOriginalRun({run,jobs,artifact}={}){
  const p=AP51_LIVE,j=jobs?.jobs?.[0];
  const required=[
    [2,"Require independent Production GO and exact new-main-only main runner BEFORE provider access","success"],
    [6,"Offline Admission, source pins, exact permanent tests and Wrangler CLI syntax","success"],
    [7,"READ-ONLY live Production latest signed Production baseline, source+main-CI, auth, Hyperdrives, G04-v17 Neon70 and existing K2 backup","success"],
    [8,"OFFLINE build reviewed permanent canonical JS for both Stage and Production; byte-identical with route ON (NO PROVIDER WRITE)","success"],
    [9,"Upload single NEW Production Worker version WITHOUT changing traffic; recheck every binding (NO STAGE)","success"],
    [10,"Immutable pre-deploy source/live fence; deploy ONLY checked Production version to 100%; smoke and URL ON","failure"],
    [11,"Sign independent Permanent Production-only LIVE receipt; user Fachabnahme and Stage mirroring still separate","skipped"],
    [12,"Preserve scrubbed permanent recovery journal in signed Actions artifact even on upload/traffic FAIL","success"],
  ];
  must(run?.id===p.originalRunId&&run.head_sha===p.sourceSha&&run.head_branch==="main"&&
    run.repository?.full_name===repo&&run.actor?.login===actor&&run.path===".github/workflows/ulc-linz-production-only-release.yml"&&
    run.event==="workflow_dispatch"&&run.run_attempt===1&&run.status==="completed"&&run.conclusion==="failure"&&
    jobs?.total_count===1&&jobs.jobs?.length===1&&j?.id===p.originalJobId&&j.run_id===run.id&&
    j.head_sha===p.sourceSha&&j.name==="production-only-worker"&&j.run_attempt===1&&j.status==="completed"&&j.conclusion==="failure"&&
    Array.isArray(j.steps)&&required.every(([n,name,c])=>j.steps.filter(s=>s.number===n&&s.name===name&&s.status==="completed"&&s.conclusion===c).length===1),
    "original protected run did not prove upload and fail only after traffic boundary");
  must(artifact?.id===p.artifactId&&artifact.name==="ulc-permanent-production-recovery-"+p.originalRunId&&
    artifact.digest===p.artifactDigest&&artifact.expired===false&&artifact.size_in_bytes===526&&
    artifact.workflow_run?.id===run.id&&artifact.workflow_run.head_sha===p.sourceSha&&artifact.workflow_run.head_branch==="main",
    "immutable original Actions artifact missing or changed");
  return true;
}
export function assertReconcileJournal(j){
  const p=AP51_LIVE,expected={schema:1,kind:"ulc-permanent-production-recovery",worker:"appbasis-ulc-linz-production",phase:"traffic-command-returned",
    runId:p.originalRunId,sourceSha:p.sourceSha,previousProductionVersion:p.priorProductionVersion,stageVersion:p.stageVersion,
    newProductionVersion:p.productionVersion,bundleDigest:p.bundleDigest,backupRunId:p.backupRunId,receiptId:null,observedAt:p.observedAt};
  must(j&&Object.keys(j).length===Object.keys(expected).length&&Object.entries(expected).every(([k,v])=>j[k]===v),"original immutable traffic journal differs");
  return true;
}
export function assertReconcilePolicy({sha,parents,pr,changes,treeVerified,prGates,review,mainCI}={}){
  const norm=x=>Array.isArray(x)?x.map(y=>({path:y.path,status:y.status})).sort((a,b)=>a.path.localeCompare(b.path)):null;
  must(SHA.test(sha||"")&&sha!==AP51_LIVE.sourceSha&&same(parents,[sha,AP51_LIVE.sourceSha])&&
    pr?.merged===true&&pr.merge_commit_sha===sha&&pr.base?.ref==="main"&&pr.head?.ref===RECONCILE_BRANCH&&
    pr.head?.repo?.full_name===repo&&pr.head.repo.owner?.login===actor&&pr.user?.login===actor&&SHA.test(pr.head.sha||"")&&
    same(norm(changes),norm(RECONCILE_PATHS))&&treeVerified===true&&prGates===true&&review===true&&mainCI===true,
    "only exact reviewed receipt-policy squash, no app/schema change, may reconcile");
  return true;
}
export function assertReconcileTraffic({production,stage}={}){
  const p=AP51_LIVE,a=production?.result?.deployments?.[0],b=stage?.result?.deployments?.[0];
  must(production?.success===true&&stage?.success===true&&a?.id===p.deploymentId&&
    same(a.versions,[{version_id:p.productionVersion,percentage:100}])&&Array.isArray(b?.versions)&&b.versions.length===1&&
    b.versions[0].version_id===p.stageVersion&&b.versions[0].percentage===100,"actual deployment or Stage traffic changed");
  return true;
}
export function assertReconciledReceipt({plan,receipt,statuses,run,jobs}={}){
  const b=plan?.baseline,p=AP51_LIVE,d=receipt?.payload,j=jobs?.jobs?.[0];
  const first=statuses?.[0];
  const required=["Verify exact original upload, reviewed source and twice strict LIVE (read only)","Recheck exact LIVE and sign receipt ONLY (no provider writes)"];
  const passed=required.map(name=>j?.steps?.findIndex(s=>s.name===name&&s.status==="completed"&&s.conclusion==="success")??-1);
  must(b?.sourceSha===p.sourceSha&&b.productionVersion===p.productionVersion&&b.environment==="ulc-linz-production-only-evidence"&&
    Number.isSafeInteger(b.deploymentReceiptId)&&b.deploymentReceiptId>0&&receipt?.id===b.deploymentReceiptId&&
    receipt.environment===b.environment&&receipt.sha===p.sourceSha&&receipt.creator?.login==="github-actions[bot]"&&
    d?.kind===RECONCILE_KIND&&d.mainSha===p.sourceSha&&d.productionVersion===p.productionVersion&&d.priorProductionVersion===p.priorProductionVersion&&
    d.stageVersion===p.stageVersion&&d.stageUnchanged===true&&d.sourceReviewedSha===p.reviewedHead&&d.bundleDigest===p.bundleDigest&&
    d.existingBackupRunId===p.backupRunId&&Number.isSafeInteger(d.reconciliationBackupRunId)&&d.reconciliationBackupRunId>0&&
    d.originalFailedRunId===p.originalRunId&&d.originalArtifactDigest===p.artifactDigest&&d.originalDeploymentId===p.deploymentId&&
    d.priorReceiptId===p.priorReceiptId&&d.databaseWrites===0&&d.roleChanges===0&&d.secretChanges===0&&d.stageTrafficChanges===0&&
    d.workerUploads===0&&d.productionTrafficChanges===0&&d.prodIngressWorkersDev===true&&
    SHA.test(d.reconciliationSourceSha||"")&&d.reconciliationSourceSha!==p.sourceSha&&d.runId===b.runId&&
    Array.isArray(statuses)&&first?.state==="success"&&first.creator?.login==="github-actions[bot]"&&
    run?.id===b.runId&&run.head_sha===d.reconciliationSourceSha&&run.head_branch==="main"&&run.path===".github/workflows/"+RECONCILE_WORKFLOW&&
    run.actor?.login===actor&&run.repository?.full_name===repo&&run.status==="completed"&&run.conclusion==="success"&&run.run_attempt===1&&run.event==="workflow_dispatch"&&
    jobs?.total_count===1&&jobs.jobs?.length===1&&j?.name==="receipt-only"&&j.conclusion==="success"&&j.run_attempt===1&&passed.every(i=>i>=0)&&passed[0]<passed[1],
    "missing successful independent receipt-only proof for actual deployed source");
  return true;
}
// Retry only a known generic fail-closed runtime response during rollout.
// This is NOT a successful smoke; all strict APIs must subsequently pass twice.
export function isRetryableRolloutRuntime({status,body,expectNew,retryTransientRuntime}={}){
  return expectNew===true&&retryTransientRuntime===true&&status===500&&
    body!==null&&typeof body==="object"&&!Array.isArray(body)&&Object.keys(body).length===1&&
    body.error!==null&&typeof body.error==="object"&&!Array.isArray(body.error)&&Object.keys(body.error).length===2&&
    body.error.code==="INTERNAL_ERROR"&&body.error.message==="The generated application request failed.";
}
// A table-adding migration must never rely on the candidate alone.
// This is an operator-admission proof, not a DDL executor.
export function assertMigrationFirstCompatibility({previousSource,candidateSource,oldTables,newTables,oldWorkerOnOldSchema,oldWorkerOnNewSchema,newWorkerOnNewSchema,exactDisposableSchema,unchangedPrivileges}={}){
  must(SHA.test(previousSource||"")&&SHA.test(candidateSource||"")&&previousSource!==candidateSource&&
    Number.isSafeInteger(oldTables)&&oldTables>0&&Number.isSafeInteger(newTables)&&newTables>=oldTables&&
    oldWorkerOnOldSchema===true&&oldWorkerOnNewSchema===true&&newWorkerOnNewSchema===true&&exactDisposableSchema===true&&unchangedPrivileges===true,
    "migration-first requires independently proven old AND new Worker compatibility; otherwise Worker-first bridge before DB GO");
  return true;
}
