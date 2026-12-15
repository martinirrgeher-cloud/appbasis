/** F3 only: signed v21 baseline, exact already-merged F3 and exact reviewed
 * corrective source+release policy. Never treats the predecessor P1 as PASS.
 * Does not execute DDL, change traffic, or waive independent final review. */
export const F3_BASE="b37b30b509baf0b01a6df72d4aa4ea3986223de0";
export const F3_MAIN="87a68ccc8902e542c34d025daf1a28b1e92070fd";
export const F3_HEAD="fc7aa2608ba6fd6966525c4186db9a9db5b09552";
export const F3_MODE="reviewed-f3-v22-worker-first";
const SHA=/^[a-f0-9]{40}$/;
const must=(v,s)=>{if(!v)throw Error("F3 RELEASE STOP: "+s);};
const ordered=xs=>Array.isArray(xs)?xs.map(x=>({path:x.path,status:x.status})).sort((a,b)=>a.path.localeCompare(b.path)):null;
const eq=(a,b)=>JSON.stringify(ordered(a))===JSON.stringify(ordered(b));
const trusted=p=>p?.merged===true&&typeof p.merged_at==="string"&&p.base?.ref==="main"&&
  p.head?.repo?.full_name==="martinirrgeher-cloud/appbasis"&&
  p.head.repo.owner?.login==="martinirrgeher-cloud"&&p.user?.login==="martinirrgeher-cloud";
const exact=p=>trusted(p)&&p.number===986&&p.merge_commit_sha===F3_MAIN&&p.head.sha===F3_HEAD;
export const F3_PREDECESSOR_PATHS=Object.freeze([{"path":"apps/ulc-linz/appbasis.database.json","status":"M"},{"path":"apps/ulc-linz/appbasis.production.json","status":"M"},{"path":"apps/ulc-linz/migrations/0021_ulc_linz_videolab_statistics_permission.sql","status":"A"},{"path":"apps/ulc-linz/privacy/m5-data-inventory.json","status":"M"},{"path":"apps/ulc-linz/privacy/m5-export-contract.json","status":"M"},{"path":"apps/ulc-linz/test/athletes-masterdata.postgres.e2e.test.ts","status":"M"},{"path":"apps/ulc-linz/test/athletes-restore-reconciliation.postgres.e2e.test.ts","status":"M"},{"path":"apps/ulc-linz/test/b08-masterdata-controller-parity.test.ts","status":"M"},{"path":"apps/ulc-linz/test/data-export.postgres.e2e.test.ts","status":"M"},{"path":"apps/ulc-linz/test/exercise-catalog-schema.test.ts","status":"M"},{"path":"apps/ulc-linz/test/kindertraining.postgres.e2e.test.ts","status":"M"},{"path":"apps/ulc-linz/test/lifecycle-persistence.postgres.e2e.test.ts","status":"M"},{"path":"apps/ulc-linz/test/lifecycle.postgres.e2e.test.ts","status":"M"},{"path":"apps/ulc-linz/test/m5-data-inventory.test.ts","status":"M"},{"path":"apps/ulc-linz/test/m5-export-contract.test.ts","status":"M"},{"path":"apps/ulc-linz/test/p03-draft-subject-write-fence.postgres.e2e.test.ts","status":"M"},{"path":"apps/ulc-linz/test/p03-live-training-session-actor-permission.postgres.e2e.test.ts","status":"M"},{"path":"apps/ulc-linz/test/p03-live-training-session-writer-guard.postgres.e2e.test.ts","status":"M"},{"path":"apps/ulc-linz/test/p03-live-training-session-writer-scope.postgres.e2e.test.ts","status":"M"},{"path":"apps/ulc-linz/test/p06-fresh-restore-fence-v19.postgres.e2e.test.ts","status":"M"},{"path":"apps/ulc-linz/test/p07-catalog-erasure-fence.postgres.e2e.test.ts","status":"M"},{"path":"apps/ulc-linz/test/p3-cross-owner-current69.postgres.e2e.test.ts","status":"M"},{"path":"apps/ulc-linz/test/p4-documentation-real-membership.postgres.e2e.test.ts","status":"M"},{"path":"apps/ulc-linz/test/p4-three-protected-modules-real-role.postgres.e2e.test.ts","status":"M"},{"path":"apps/ulc-linz/test/p5-one-pass-http-functional.postgres.e2e.test.ts","status":"M"},{"path":"apps/ulc-linz/test/permission-independent-signout-ui.test.ts","status":"M"},{"path":"apps/ulc-linz/test/privacy-schema-manifest-coverage.test.ts","status":"M"},{"path":"apps/ulc-linz/test/registration-calendar.postgres.e2e.test.ts","status":"M"},{"path":"apps/ulc-linz/test/retention-claim.postgres.e2e.test.ts","status":"M"},{"path":"apps/ulc-linz/test/trainer-identity.postgres.e2e.test.ts","status":"M"},{"path":"apps/ulc-linz/test/user-admin-access-roles.test.ts","status":"M"},{"path":"apps/ulc-linz/test/user-admin-invitations-ui.test.ts","status":"M"},{"path":"apps/ulc-linz/test/videolab-postgres.postgres.e2e.test.ts","status":"M"},{"path":"apps/ulc-linz/test/videolab-schema-readiness.test.ts","status":"M"},{"path":"apps/ulc-linz/test/videolab-session-isolation.test.ts","status":"M"},{"path":"apps/ulc-linz/test/videolab-sync.test.ts","status":"M"},{"path":"apps/ulc-linz/worker/athlete-group-assignment-postgres.ts","status":"A"},{"path":"apps/ulc-linz/worker/athletes-access.ts","status":"M"},{"path":"apps/ulc-linz/worker/exercise-catalog-protected-runtime-readiness.ts","status":"M"},{"path":"apps/ulc-linz/worker/index.ts","status":"M"},{"path":"apps/ulc-linz/worker/masterdata-editor-controller-script.ts","status":"M"},{"path":"apps/ulc-linz/worker/postgres.ts","status":"M"},{"path":"apps/ulc-linz/worker/training-block-verified-runtime-readiness.ts","status":"M"},{"path":"apps/ulc-linz/worker/training-documentation-production-readiness.ts","status":"M"},{"path":"apps/ulc-linz/worker/ui.ts","status":"M"},{"path":"apps/ulc-linz/worker/user-admin-permission-profiles.ts","status":"M"},{"path":"apps/ulc-linz/worker/videolab-catalog-ui.ts","status":"M"},{"path":"apps/ulc-linz/worker/videolab-http.ts","status":"M"},{"path":"apps/ulc-linz/worker/videolab-postgres.ts","status":"M"},{"path":"apps/ulc-linz/worker/videolab-schema-readiness.ts","status":"M"},{"path":"apps/ulc-linz/worker/videolab-ui.ts","status":"M"},{"path":"tooling/generated-database-manifest.mjs","status":"M"},{"path":"tooling/module-update-plan.test.mjs","status":"M"},{"path":"tooling/ulc-linz-app-generation.test.mjs","status":"M"},{"path":"tooling/ulc-linz-d4-preview-contract.test.mjs","status":"M"},{"path":"tooling/ulc-linz-database-contract.mjs","status":"M"},{"path":"tooling/ulc-linz-e2b-masterdata.postgres.test.mjs","status":"M"},{"path":"tooling/ulc-linz-g04-calendar-v17-preview.mjs","status":"M"},{"path":"tooling/ulc-linz-g04-calendar-v17-preview.test.mjs","status":"M"},{"path":"tooling/ulc-linz-g04-v17-activation-readiness.test.mjs","status":"M"},{"path":"tooling/ulc-linz-k03c-canonical-parity.test.mjs","status":"M"},{"path":"tooling/ulc-linz-k2-backup-plan.mjs","status":"M"},{"path":"tooling/ulc-linz-k2-combined-regression.test.mjs","status":"M"},{"path":"tooling/ulc-linz-k2-restore-evidence.mjs","status":"M"},{"path":"tooling/ulc-linz-k2-restore-evidence.test.mjs","status":"M"},{"path":"tooling/ulc-linz-k2-restore-integrity.postgres.test.mjs","status":"M"},{"path":"tooling/ulc-linz-lifecycle-schema-reconcile.mjs","status":"M"},{"path":"tooling/ulc-linz-lifecycle-schema-reconcile.postgres.test.mjs","status":"M"},{"path":"tooling/ulc-linz-m5-permission-provisioning.test.mjs","status":"M"},{"path":"tooling/ulc-linz-m5-principal-access-orchestration.test.mjs","status":"M"},{"path":"tooling/ulc-linz-m5-principal-permission-mapping.mjs","status":"M"},{"path":"tooling/ulc-linz-m5-principal-permission-mapping.test.mjs","status":"M"},{"path":"tooling/ulc-linz-p02-h-application-acl.test.mjs","status":"M"},{"path":"tooling/ulc-linz-p02-j-manifest-reconciliation.mjs","status":"M"},{"path":"tooling/ulc-linz-p02-j-manifest-reconciliation.test.mjs","status":"M"},{"path":"tooling/ulc-linz-p02-parity-rehearsal.mjs","status":"M"},{"path":"tooling/ulc-linz-p03-d-subject-fence.test.mjs","status":"M"},{"path":"tooling/ulc-linz-p03-e-marked-erasure.test.mjs","status":"M"},{"path":"tooling/ulc-linz-p24-favorites-deadlock-safe.postgres.test.mjs","status":"M"},{"path":"tooling/ulc-linz-p24-lock-order-concurrency.postgres.test.mjs","status":"M"},{"path":"tooling/ulc-linz-p3-release-inventory.mjs","status":"M"},{"path":"tooling/ulc-linz-p3-release-inventory.test.mjs","status":"M"},{"path":"tooling/ulc-linz-stage-production-parity.test.mjs","status":"M"},{"path":"tooling/ulc-linz-t19-canonical-banner-release.test.mjs","status":"M"},{"path":"tooling/ulc-linz-t19-stage-release.mjs","status":"M"},{"path":"tooling/ulc-linz-t23-production-release.mjs","status":"M"},{"path":"tooling/ulc-linz-t23-production-release.test.mjs","status":"M"},{"path":"tooling/ulc-linz-t29-dual-feature-source.mjs","status":"M"},{"path":"tooling/ulc-linz-t31-stage-bridge.mjs","status":"M"},{"path":"tooling/ulc-linz-t52-individual-sets.test.mjs","status":"M"},{"path":"tooling/ulc-linz-videolab-restore-reconciliation.mjs","status":"A"}].map(Object.freeze));
export const F3_RECOVERY_PATHS=Object.freeze([{"path":"apps/ulc-linz/test/athletes-masterdata.postgres.e2e.test.ts","status":"M"},{"path":"apps/ulc-linz/worker/athlete-group-assignment-postgres.ts","status":"M"},{"path":"docs/ulc-linz/F3-PRODUCTION-ACTIVATION.md","status":"A"},{"path":"tooling/ulc-linz-production-only-f3.mjs","status":"A"},{"path":"tooling/ulc-linz-production-only-f3.test.mjs","status":"A"},{"path":"tooling/ulc-linz-production-only-release.mjs","status":"M"},{"path":"tooling/ulc-linz-production-only-vl05.mjs","status":"M"},{"path":"tooling/ulc-linz-production-only-vl05.test.mjs","status":"M"},{"path":"tooling/ulc-linz-release-v2-admission.mjs","status":"M"},{"path":"tooling/ulc-linz-release-v2-admission.test.mjs","status":"M"}].map(Object.freeze));
const cumulative=new Map(F3_PREDECESSOR_PATHS.map(x=>[x.path,x.status]));
for(const x of F3_RECOVERY_PATHS)if(!cumulative.has(x.path))cumulative.set(x.path,x.status);
export const F3_CUMULATIVE_PATHS=Object.freeze([...cumulative].map(([path,status])=>Object.freeze({path,status})));
export function isExactF3Chain({baseline,compare,mainSha}={}){
  return baseline?.sourceSha===F3_BASE&&SHA.test(mainSha||"")&&mainSha!==F3_MAIN&&
    compare?.status==="ahead"&&compare.total_commits===2&&
    Array.isArray(compare.commits)&&compare.commits.length===2&&
    compare.commits[0]?.sha===F3_MAIN&&compare.commits[1]?.sha===mainSha;
}
export function verifyF3KnownFinding({pr,reviews,comments,issueComments}={}){
  must(exact(pr)&&[reviews,comments,issueComments].every(x=>Array.isArray(x)&&x.length<100)&&
    !reviews.some(x=>x.state==="CHANGES_REQUESTED"),"predecessor review inventory differs");
  const findings=comments.filter(x=>x.original_commit_id===F3_HEAD);
  must(findings.length===1&&findings[0].id===4928456486&&
    findings[0].path==="apps/ulc-linz/worker/athlete-group-assignment-postgres.ts"&&
    findings[0].user?.login==="chatgpt-codex-connector[bot]"&&
    findings[0].body?.includes("Prevent overlapping memberships when reassigning an ended group"),
    "exact historical P1 not proved");
  const latest=issueComments.filter(x=>x.user?.login==="chatgpt-codex-connector[bot]"&&
    typeof x.body==="string"&&x.body.includes("<!-- codex-review-state:v1 ")).at(-1);
  let state;
  try{state=JSON.parse(latest?.body.match(/<!-- codex-review-state:v1 ([^\n]*?) -->/)?.[1]||"").code_review;}catch{}
  must(state?.commit_sha===F3_HEAD&&state.status==="completed"&&
    state.has_any_findings===true&&state.has_unresolved_findings===true,"historical P1 summary differs");
  return true;
}
export function verifyF3ReviewedChain({baseline,compare,mainSha,segments,finalChanges,finalPr,changes}={}){
  must(isExactF3Chain({baseline,compare,mainSha})&&Array.isArray(segments)&&segments.length===1,
    "signed base or exact predecessor history differs");
  const s=segments[0];
  must(exact(s.pr)&&s.previousSha===F3_BASE&&s.verifiedPRGates===true&&
    s.verifiedMainCI===true&&s.verifiedF3Finding===true&&s.verifiedReview===false&&
    eq(s.changes,F3_PREDECESSOR_PATHS),"F3 predecessor proof differs");
  must(trusted(finalPr)&&finalPr.number===987&&finalPr.merge_commit_sha===mainSha&&
    SHA.test(finalPr.head?.sha||"")&&eq(finalChanges,F3_RECOVERY_PATHS),
    "exact recovery and release policy PR required");
  must(eq(changes,F3_CUMULATIVE_PATHS),"unexpected cumulative change, migration or workflow");
  return Object.freeze({sourceMode:F3_MODE,noProviderMutation:true,strictSourceReview:true});
}

/** F3.1: one new reviewed source-only recovery after the exact failed
 * Cloudflare deployment. Keep firstAttemptOnly and signed live baseline.
 * Never activate an unsigned old upload or allow a retry on the same SHA. */
export const F31_LIVE_BASE="95b5d32088c0015de94a759e74bb40b96daf4129";
export const F31_LIVE_VERSION="74937a15-91a1-4652-93cd-832ab15abae5";
export const F31_FAILED_MAIN="b4f136a1032ee770e0a204ad7dd44fe008c216cf";
export const F31_REVIEWED_HEAD="a9271c723c93468e9580401d2b3e814d29c6aeac";
export const F31_FAILED_RUN=49614927770;
export const F31_RETRY_MODE="reviewed-f31-provider-recovery";
export const F31_APP_PATHS=Object.freeze([{"path":"apps/ulc-linz/test/athletes-masterdata.postgres.e2e.test.ts","status":"M"},{"path":"apps/ulc-linz/test/b08-masterdata-controller-parity.test.ts","status":"M"},{"path":"apps/ulc-linz/worker/masterdata-editor-controller-script.ts","status":"M"}].map(Object.freeze));
export const F31_RETRY_PATHS=Object.freeze([{"path":"tooling/ulc-linz-production-only-f3.mjs","status":"M"},{"path":"tooling/ulc-linz-production-only-f3.test.mjs","status":"M"},{"path":"tooling/ulc-linz-production-only-release.mjs","status":"M"},{"path":"tooling/ulc-linz-release-v2-admission.mjs","status":"M"},{"path":"tooling/ulc-linz-release-v2-admission.test.mjs","status":"M"}].map(Object.freeze));
export const F31_CUMULATIVE_PATHS=Object.freeze([...F31_APP_PATHS,...F31_RETRY_PATHS]);
export function isExactF31RetryChain({baseline,compare,mainSha}={}){
  return baseline?.sourceSha===F31_LIVE_BASE&&
    baseline.productionVersion===F31_LIVE_VERSION&&baseline.deploymentReceiptId===8575924190&&
    baseline.runId===49606038217&&SHA.test(mainSha||"")&&mainSha!==F31_FAILED_MAIN&&
    compare?.status==="ahead"&&compare.total_commits===2&&
    Array.isArray(compare.commits)&&compare.commits.length===2&&
    compare.commits[0]?.sha===F31_FAILED_MAIN&&compare.commits[1]?.sha===mainSha;
}
export function verifyF31FailedAttempt({run,jobs}={}){
  must(run?.id===F31_FAILED_RUN&&run.head_sha===F31_FAILED_MAIN&&
    run.head_branch==="main"&&run.event==="workflow_dispatch"&&run.run_attempt===1&&
    run.workflow_id===451191301&&run.status==="completed"&&run.conclusion==="failure",
    "F3.1 historical failed deployment identity differs");
  must(jobs?.total_count===1&&Array.isArray(jobs.jobs)&&jobs.jobs.length===1,
    "F3.1 failed job inventory differs");
  const j=jobs.jobs[0];
  must(j.id===152794116468&&j.run_id===F31_FAILED_RUN&&j.name==="production-only-worker"&&
    j.status==="completed"&&j.conclusion==="failure"&&Array.isArray(j.steps),
    "F3.1 failed production job differs");
  const check=(name,result)=>j.steps.filter(x=>x.name===name&&x.status==="completed"&&x.conclusion===result).length===1;
  must(check("Offline Admission, source pins, exact permanent tests and Wrangler CLI syntax","success")&&
    check("READ-ONLY live Production latest signed Production baseline, source+main-CI, auth, Hyperdrives, G04-v17 Neon70 and existing K2 backup","success")&&
    check("OFFLINE build reviewed permanent canonical JS for both Stage and Production; byte-identical with route ON (NO PROVIDER WRITE)","success")&&
    check("Upload single NEW Production Worker version WITHOUT changing traffic; recheck every binding (NO STAGE)","success")&&
    check("Immutable pre-deploy source/live fence; deploy ONLY checked Production version to 100%; smoke and URL ON","failure")&&
    check("Sign independent Permanent Production-only LIVE receipt; user Fachabnahme and Stage mirroring still separate","skipped")&&
    check("Preserve scrubbed permanent recovery journal in signed Actions artifact even on upload/traffic FAIL","success")&&
    j.steps.filter(x=>x.conclusion==="failure").length===1,"F3.1 failed phase differs");
  return true;
}
export function verifyF31RetryChain({baseline,compare,mainSha,segments,finalChanges,finalPr,changes,failedAttemptVerified}={}){
  must(isExactF31RetryChain({baseline,compare,mainSha})&&failedAttemptVerified===true&&
    Array.isArray(segments)&&segments.length===1,"F3.1 signed baseline or failed attempt differs");
  const s=segments[0];
  must(trusted(s.pr)&&s.pr.number===988&&s.pr.merge_commit_sha===F31_FAILED_MAIN&&
    s.pr.head.sha===F31_REVIEWED_HEAD&&s.previousSha===F31_LIVE_BASE&&
    s.verifiedPRGates===true&&s.verifiedMainCI===true&&s.verifiedReview===true&&
    eq(s.changes,F31_APP_PATHS),"F3.1 independently reviewed app source differs");
  must(trusted(finalPr)&&finalPr.number>988&&finalPr.merge_commit_sha===mainSha&&
    SHA.test(finalPr.head?.sha||"")&&eq(finalChanges,F31_RETRY_PATHS)&&
    eq(changes,F31_CUMULATIVE_PATHS),"F3.1 policy-only recovery diff differs");
  return Object.freeze({sourceMode:F31_RETRY_MODE,noProviderMutation:true,strictSourceReview:true});
}
