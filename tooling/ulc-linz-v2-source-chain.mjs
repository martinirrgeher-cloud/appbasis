/**
 * B18 narrow, proof-carrying V2 source-chain bridge.
 *
 * No provider mutations, no fabricated deployment receipt, and no generic
 * protected-code or SQL exception. Every intermediate squash must have its
 * own independently reverified PR HEAD + successful main CI.
 */
import {classifyReleaseChanges} from "./appbasis-release-v2-risk.mjs";

const SHA=/^[a-f0-9]{40}$/;
const fail=reason=>{throw Error("ULC RELEASE V2 STOP: source chain: "+reason);};
const must=(condition,reason)=>{if(!condition)fail(reason);};

export const B18_LAST_SIGNED_SOURCE="e323f86a276e83315c9121f21a00b2e4b5635b47";
export const B18_B16_MERGE="127498afa07ae2a8e71f84a005fd126affaa8303";
export const B18_B17_MERGE="62b832767a785e2cab76d054456c1affc8c34e0f";
export const B18_BRIDGE_PR=919; // exact security-PR identity; never a generic exception
export const B18_CHAIN=Object.freeze([
  Object.freeze({number:915,sha:B18_B16_MERGE,
    head:"0acc3b8b3d971e185947ca8fc8ce5e69fe4847db",
    changed:Object.freeze([
      ["D",".github/workflows/ulc-linz-k04-canonical-production-recovery.yml"],
      ["D",".github/workflows/ulc-linz-k04-canonical-production-release.yml"],
      ["M",".github/workflows/ci.yml"],
      ["A","docs/ulc-linz/B16-CI-HISTORICAL-BRANCH-JOBS.md"],
      ["A","docs/ulc-linz/B16-LEGACY-WORKFLOW-RETIREMENT.md"],
      ["M","tooling/ci-exact-head-contract.test.mjs"],
      ["M","tooling/ulc-linz-k04-production-source-policy.test.mjs"],
      ["M","tooling/ulc-linz-release-v2-admission.mjs"],
      ["M","tooling/ulc-linz-release-v2-admission.test.mjs"],
    ].map(([status,path])=>Object.freeze({status,path}))),
    requiresPolicy:true}),
  Object.freeze({number:918,sha:B18_B17_MERGE,
    head:"3cfd00f28f6a7604ad3382399d8a1dfaedc3c1c3",
    changed:Object.freeze([
      ["A","docs/ulc-linz/B17-LEGACY-CALLGRAPH-SOURCE-ONLY.md"],
      ["M","package.json"],
      ["A","tooling/ulc-linz-callgraph-audit.mjs"],
      ["A","tooling/ulc-linz-callgraph-audit.test.mjs"],
      ["A","tooling/ulc-linz-source-only-maintenance.mjs"],
      ["A","tooling/ulc-linz-source-only-maintenance.test.mjs"],
    ].map(([status,path])=>Object.freeze({status,path}))),
    requiresPolicy:false}),
  Object.freeze({number:B18_BRIDGE_PR,sha:null,head:null,
    changed:Object.freeze([
      ["A","docs/ulc-linz/B18-REVIEWED-SOURCE-CHAIN-BRIDGE.md"],
      ["M","tooling/ulc-linz-production-only-release.mjs"],
      ["M","tooling/ulc-linz-release-v2-admission.mjs"],
      ["M","tooling/ulc-linz-release-v2-admission.test.mjs"],
      ["A","tooling/ulc-linz-v2-source-chain.mjs"],
      ["A","tooling/ulc-linz-v2-source-chain.test.mjs"],
    ].map(([status,path])=>Object.freeze({status,path}))),
    requiresPolicy:true}),
]);
const normalized=items=>Array.isArray(items)&&items.every(x=>
  typeof x?.path==="string"&&typeof x.status==="string")
  ?JSON.stringify(items.map(({status,path})=>({status,path}))
    .sort((a,b)=>a.path.localeCompare(b.path))):"INVALID";

export function verifyB18ReviewedSourceChain({
  baseline,mainSha,compare,segments,finalChanges,reviewedAppSafePath,
}={}){
  must(baseline?.sourceSha===B18_LAST_SIGNED_SOURCE&&SHA.test(mainSha||"")&&
    compare?.status==="ahead"&&compare.total_commits===4&&
    Array.isArray(compare.commits)&&compare.commits.length===4&&
    compare.commits[3]?.sha===mainSha,
    "only the exact signed B14.2 origin followed by B16/B17/B18 and one app PR");
  must(Array.isArray(segments)&&segments.length===B18_CHAIN.length&&
    Number.isSafeInteger(B18_BRIDGE_PR)&&B18_BRIDGE_PR>918,
    "three exact individually reviewed source-only merges required");
  let previous=B18_LAST_SIGNED_SOURCE;
  for(let i=0;i<segments.length;i++){
    const expected=B18_CHAIN[i],segment=segments[i],commit=compare.commits[i]?.sha;
    const pr=segment?.pr;
    must(SHA.test(commit||"")&&commit!==previous&&
      (expected.sha===null||commit===expected.sha)&&
      pr?.number===expected.number&&pr.merged===true&&
      pr.merge_commit_sha===commit&&pr.base?.ref==="main"&&
      pr.base?.sha===previous&&
      pr.head?.repo?.full_name==="martinirrgeher-cloud/appbasis"&&
      pr.head?.repo?.owner?.login==="martinirrgeher-cloud"&&
      (expected.head===null||pr.head.sha===expected.head)&&
      pr.user?.login==="martinirrgeher-cloud"&&
      segment.verifiedPRGates===true&&
      segment.verifiedReview===true&&
      segment.verifiedMainCI===true&&
      normalized(segment.changes)===normalized(expected.changed),
      "missing exact B16/B17/B18 segment provenance/diff at index "+i);
    // Previous B16/B17 and reviewed B18 carry CRITICAL source changes.
    // They never authorize a security exception for the final app PR.
    previous=commit;
  }
  must(Array.isArray(finalChanges)&&finalChanges.length>0&&
    finalChanges.length<=150&&
    typeof reviewedAppSafePath==="function"&&
    finalChanges.every(x=>/^[AM]$/.test(x.status||"")&&
      typeof x.path==="string"&&reviewedAppSafePath(x.path)),
    "latest source PR must contain only independently reviewed safe application changes");
  must(finalChanges.some(x=>/^apps\/ulc-linz\/worker\//.test(x.path)),
    "no new deployable ULC Worker source after maintenance chain");
  const finalRisk=classifyReleaseChanges(finalChanges,{
    baseSha:previous,headSha:mainSha,
  }).risk;
  must(finalRisk!=="CRITICAL"&&finalRisk!=="NONE",
    "latest app PR cannot change protected runtime/security/schema or be empty");
  return Object.freeze({
    version:1,
    lastLiveSource:B18_LAST_SIGNED_SOURCE,
    sourceCommits:Object.freeze(compare.commits.slice(0,3).map(x=>x.sha)),
    latestSource:mainSha,
    finalAppRisk:finalRisk,
    risk:"CRITICAL",
    sourceMode:"one-time-reviewed-b18-source-chain",
    // The full aggregate diff must still be independently compared by
    // sourceAndMainFence, and live Cloudflare baseline must match the receipt.
    noProviderMutation:true,
  });
}

/**
 * B20 post-B19 bridge: the last SIGNED live source remains B14.2.
 * B19 was independently reviewed SOURCE cleanup, never a deployment.
 * Require exact prior ancestry + one reviewed policy-only transition +
 * one genuinely deployable safe app PR. No new Cloudflare receipt.
 */
export const B20_B18_MERGE="fa2c33676a973a787408617fb3415be5060415bf";
export const B20_B19_MERGE="a06382b4652123adfd276ce9b081cbcc342231b2";
export const B20_B19_PR=920;
export const B20_B19_HEAD="664b560f3e33f15dbd44bf9812246e9ba41a6499";
export const B20_TRANSITION_SOURCE_FILES=Object.freeze([
  {
    "status": "A",
    "path": "docs/ulc-linz/B20-POST-B19-RELEASE-BASELINE.md"
  },
  {
    "status": "M",
    "path": "tooling/ulc-linz-production-only-release.mjs"
  },
  {
    "status": "M",
    "path": "tooling/ulc-linz-release-v2-admission.mjs"
  },
  {
    "status": "M",
    "path": "tooling/ulc-linz-release-v2-admission.test.mjs"
  },
  {
    "status": "M",
    "path": "tooling/ulc-linz-v2-source-chain.mjs"
  },
  {
    "status": "M",
    "path": "tooling/ulc-linz-v2-source-chain.test.mjs"
  }
].map(x=>Object.freeze(x)));
export const B20_SOURCE_CHAIN=Object.freeze([
  ...B18_CHAIN.map((entry,i)=>i===2?Object.freeze({...entry,sha:B20_B18_MERGE}):entry),
  Object.freeze({number:B20_B19_PR,sha:B20_B19_MERGE,head:B20_B19_HEAD,
    changed:null,requiresPolicy:false}),
  Object.freeze({number:921,sha:null,head:null,
    changed:B20_TRANSITION_SOURCE_FILES,requiresPolicy:true}),
]);

function verifyB20FiveReviewedSources(compare,segments){
  must(Array.isArray(segments)&&segments.length===B20_SOURCE_CHAIN.length,
    "five distinct prior main source PRs required");
  let previous=B18_LAST_SIGNED_SOURCE;
  for(let i=0;i<segments.length;i++){
    const expected=B20_SOURCE_CHAIN[i],segment=segments[i];
    const commit=compare.commits[i]?.sha,pr=segment?.pr;
    must(SHA.test(commit||"")&&commit!==previous&&
      (expected.sha===null||commit===expected.sha)&&
      pr?.merged===true&&typeof pr.merged_at==="string"&&
      pr.merge_commit_sha===commit&&pr.base?.ref==="main"&&
      pr.base?.sha===previous&&
      pr.head?.repo?.full_name==="martinirrgeher-cloud/appbasis"&&
      pr.head.repo.owner?.login==="martinirrgeher-cloud"&&
      pr.user?.login==="martinirrgeher-cloud"&&
      SHA.test(pr.head?.sha||"")&&
      Number.isSafeInteger(expected.number)&&
      pr.number===expected.number&&
      (expected.head===null||pr.head.sha===expected.head)&&
      segment.verifiedPRGates===true&&
      segment.verifiedReview===true&&
      segment.verifiedMainCI===true&&
      (expected.changed===null||normalized(segment.changes)===normalized(expected.changed)),
      "unreviewed or modified B16/B17/B18/B19/B20 source segment: "+i);
    // B19's pinned SHA commits to its entire 47-file deletion diff.
    // Review and main CI are independently reverified on that exact PR head.
    previous=commit;
  }
  return previous;
}

export function verifyB20PostCleanupSourceChain({
  baseline,mainSha,compare,segments,finalChanges,reviewedAppSafePath,
}={}){
  must(baseline?.sourceSha===B18_LAST_SIGNED_SOURCE&&SHA.test(mainSha||"")&&
    compare?.status==="ahead"&&compare.total_commits===6&&
    Array.isArray(compare.commits)&&compare.commits.length===6&&
    compare.commits[5]?.sha===mainSha,
    "signed B14.2 origin followed by B16/B17/B18/B19/B20 and one real app PR required");
  const previous=verifyB20FiveReviewedSources(compare,segments);
  must(Array.isArray(finalChanges)&&finalChanges.length>0&&
    finalChanges.length<=150&&typeof reviewedAppSafePath==="function"&&
    finalChanges.every(x=>/^[AM]$/.test(x.status||"")&&
      typeof x.path==="string"&&reviewedAppSafePath(x.path))&&
    finalChanges.some(x=>/^apps\/ulc-linz\/worker\//.test(x.path)),
    "latest PR must be genuine, reviewed, non-deletion app Worker source");
  const finalRisk=classifyReleaseChanges(finalChanges,{
    baseSha:previous,headSha:mainSha,
  }).risk;
  must(finalRisk!=="CRITICAL"&&finalRisk!=="NONE",
    "latest app PR cannot be protected, empty or a no-op");
  return Object.freeze({
    version:1,lastLiveSource:B18_LAST_SIGNED_SOURCE,
    sourceCommits:Object.freeze(compare.commits.slice(0,5).map(x=>x.sha)),
    latestSource:mainSha,finalAppRisk:finalRisk,
    risk:"CRITICAL",sourceMode:"one-time-reviewed-b20-post-b19-checkpoint",
    noProviderMutation:true,
  });
}


/**
 * B21 is not a new general critical-release path. It admits exactly the
 * already reviewed ANW PR #923 after its first protected-file rejection:
 * B16/B17/B18/B19/B20 -> ANW #923 -> one reviewed policy correction.
 * The two existing central Worker files remain protected for every other PR.
 */
export const B21_ANW_MERGE="f96bbefd4e6f8b346d5a52b8e1e9c7c787c616cd";
export const B21_ANW_REVIEW_HEAD="2148b700e9d6fddb144c3428c5ea67c50f441462";
export const B21_ANW_PR=923;
export const B21_ANW_FAILED_RUN_ID=49092510561;
export const B21_ANW_ORIGINAL_FILES=Object.freeze([
  "apps/ulc-linz/test/attendance-overlay-navigation.test.ts",
  "apps/ulc-linz/test/b07-controller-source-parity.test.ts",
  "apps/ulc-linz/test/irrgeher-attendance-self-registration-nav.test.ts",
  "apps/ulc-linz/test/k03b-canonical-kindertraining-week.test.ts",
  "apps/ulc-linz/test/kindertraining-service.test.ts",
  "apps/ulc-linz/test/worker.test.ts",
  "apps/ulc-linz/test/youth-category-management.test.ts",
  "apps/ulc-linz/test/youth-lifecycle-guards.test.ts",
  "apps/ulc-linz/worker/index.ts",
  "apps/ulc-linz/worker/irrgeher-weekly-controller-script.ts",
  "apps/ulc-linz/worker/kindertraining-service.ts",
  "apps/ulc-linz/worker/u12-ui.ts",
  "apps/ulc-linz/worker/ui.ts",
  "tooling/ulc-linz-k03-route-contract.test.mjs",
].map(path=>Object.freeze({status:"M",path})));
export const B21_ANW_RECOVERY_FILES=Object.freeze([
  {status:"A",path:"docs/ulc-linz/B21-ANW-PREFLIGHT-POLICY-RECOVERY.md"},
  {status:"M",path:"tooling/ulc-linz-production-only-release.mjs"},
  {status:"M",path:"tooling/ulc-linz-release-v2-admission.mjs"},
  {status:"M",path:"tooling/ulc-linz-release-v2-admission.test.mjs"},
  {status:"M",path:"tooling/ulc-linz-v2-source-chain.mjs"},
  {status:"M",path:"tooling/ulc-linz-v2-source-chain.test.mjs"},
]);
export const B21_ANW_SOURCE_CHAIN=Object.freeze([
  ...B20_SOURCE_CHAIN,
  Object.freeze({number:B21_ANW_PR,sha:B21_ANW_MERGE,
    head:B21_ANW_REVIEW_HEAD,changed:B21_ANW_ORIGINAL_FILES,
    requiresPolicy:false}),
]);

const b21SameDiff=(actual,expected)=>Array.isArray(actual)&&
  actual.length===expected.length&&
  normalized(actual)===normalized(expected);

export function verifyB21AnwPreproviderRecovery({
  baseline,mainSha,compare,segments,originalChanges,finalChanges,
  failedRun,failedJobs,
}={}){
  must(baseline?.sourceSha===B18_LAST_SIGNED_SOURCE&&SHA.test(mainSha||"")&&
    compare?.status==="ahead"&&compare.total_commits===7&&
    Array.isArray(compare.commits)&&compare.commits.length===7&&
    compare.commits[5]?.sha===B21_ANW_MERGE&&
    compare.commits[6]?.sha===mainSha&&mainSha!==B21_ANW_MERGE,
    "only the six exact reviewed B16-B20/ANW squashes plus one policy correction");
  must(Array.isArray(segments)&&segments.length===B21_ANW_SOURCE_CHAIN.length,
    "all six independently reviewed historical source PRs required");
  const previous=verifyB20FiveReviewedSources(compare,segments.slice(0,5));
  const anw=segments[5],pr=anw?.pr;
  must(previous===compare.commits[4]?.sha&&
    pr?.number===B21_ANW_PR&&pr?.merged===true&&
    typeof pr.merged_at==="string"&&
    pr.merge_commit_sha===B21_ANW_MERGE&&
    pr.base?.ref==="main"&&pr.base?.sha===previous&&
    pr.head?.sha===B21_ANW_REVIEW_HEAD&&
    pr.head?.repo?.full_name==="martinirrgeher-cloud/appbasis"&&
    pr.head.repo.owner?.login==="martinirrgeher-cloud"&&
    pr.user?.login==="martinirrgeher-cloud"&&
    anw.verifiedPRGates===true&&anw.verifiedReview===true&&
    anw.verifiedMainCI===true&&
    b21SameDiff(anw.changes,B21_ANW_ORIGINAL_FILES)&&
    b21SameDiff(originalChanges,B21_ANW_ORIGINAL_FILES),
    "ANW #923 original identity, 14-file source, reviews or complete CI drifted");
  // The only two protected Worker files are pinned by the exact original
  // merge SHA and complete original file inventory, NOT made generally safe.
  must(B21_ANW_ORIGINAL_FILES.filter(x=>
    x.path==="apps/ulc-linz/worker/index.ts"||
    x.path==="apps/ulc-linz/worker/ui.ts").length===2,
    "ANW protected Worker exception must remain exactly two pinned paths");
  must(b21SameDiff(finalChanges,B21_ANW_RECOVERY_FILES),
    "only six exact reviewed policy, tests and documentation files allowed");

  must(failedRun?.id===B21_ANW_FAILED_RUN_ID&&
    failedRun.workflow_id===451191301&&
    failedRun.event==="workflow_dispatch"&&
    failedRun.path===".github/workflows/ulc-linz-production-only-release.yml"&&
    failedRun.actor?.login==="martinirrgeher-cloud"&&
    failedRun.head_branch==="main"&&
    failedRun.head_sha===B21_ANW_MERGE&&
    failedRun.run_attempt===1&&failedRun.status==="completed"&&
    failedRun.conclusion==="failure"&&
    failedJobs?.total_count===1&&Array.isArray(failedJobs.jobs)&&
    failedJobs.jobs.length===1&&
    failedJobs.jobs[0]?.run_id===B21_ANW_FAILED_RUN_ID&&
    failedJobs.jobs[0]?.name==="production-only-worker"&&
    failedJobs.jobs[0]?.conclusion==="failure"&&
    Array.isArray(failedJobs.jobs[0].steps),
    "exact first-attempt ANW Production pre-provider failure evidence required");
  const steps=failedJobs.jobs[0].steps;
  const resultFor=fragment=>{
    const found=steps.filter(s=>typeof s.name==="string"&&
      s.name.includes(fragment));
    return found.length===1?found[0].conclusion:null;
  };
  must(resultFor("Require independent Production GO")==="success"&&
    resultFor("Offline Admission, source pins")==="success"&&
    resultFor("READ-ONLY live Production latest signed")==="failure"&&
    resultFor("OFFLINE build reviewed permanent")==="skipped"&&
    resultFor("Upload single NEW Production Worker")==="skipped"&&
    resultFor("Immutable pre-deploy source/live fence")==="skipped"&&
    resultFor("Sign independent Permanent Production-only LIVE receipt")==="skipped",
    "failed ANW run must stop before build/upload/traffic and receipt");
  return Object.freeze({
    version:1,lastLiveSource:B18_LAST_SIGNED_SOURCE,
    sourceCommits:Object.freeze(compare.commits.slice(0,6).map(x=>x.sha)),
    latestSource:mainSha,
    finalAppRisk:"CRITICAL",risk:"CRITICAL",
    sourceMode:"one-time-reviewed-b21-anw-preprovider-recovery",
    noProviderMutation:true,
  });
}


/**
 * ANW-03 Production bridge (one time, NO DEPLOY): B21-B25 cleanup #924,
 * ANW-03 #926, and precisely one reviewed V2 admission-only correction.
 * NOT a generic protected workflow or source-chain exception.
 * Every PR and exact prior main push CI is reverified independently.
 */
export const ANW03_SIGNED_PRODUCTION_SOURCE="d4fd6e478e92878cd8133148a112390249373c68";
export const ANW03_CLEANUP_MERGE="869cc3e59e5912d70b1ed28e8427d752024479cd";
export const ANW03_APP_MERGE="d5a460cfea56c89808c8b619255b33f3f1553a3e";
export const ANW03_POLICY_FILES=Object.freeze([
  ["A","docs/ulc-linz/ANW03-PRODUCTION-RELEASE-ADMISSION.md"],
  ["M","tooling/ulc-linz-production-only-release.mjs"],
  ["M","tooling/ulc-linz-release-v2-admission.mjs"],
  ["M","tooling/ulc-linz-release-v2-admission.test.mjs"],
  ["M","tooling/ulc-linz-v2-source-chain.mjs"],
  ["M","tooling/ulc-linz-v2-source-chain.test.mjs"],
  ["M","tooling/ulc-linz-scoped-production-lifecycle.test.mjs"],
].map(([status,path])=>Object.freeze({status,path})));
export const ANW03_SOURCE_CHAIN=Object.freeze([
  Object.freeze({
    number:924,sha:ANW03_CLEANUP_MERGE,
    head:"04fb90dc90578cd7e0bd31f91ac176256e644482",
    changed:Object.freeze([
      ["M",".github/workflows/ci.yml"],
      ["D",".github/workflows/ulc-linz-t30-backend-candidate-offline.yml"],
      ["D",".github/workflows/ulc-linz-t31-stage-bridge-offline.yml"],
      ["D",".github/workflows/ulc-linz-t34-stage-bridge-release-dryrun.yml"],
      ["D",".github/workflows/ulc-linz-t35-stage-bridge-provider-preflight.yml"],
      ["D",".github/workflows/ulc-linz-t36-stage-bridge-protected-release.yml"],
      ["D",".github/workflows/ulc-linz-t37-exercise-catalog-stage-cutover.yml"],
      ["D",".github/workflows/ulc-linz-t39-excel-stage-release.yml"],
      ["D",".github/workflows/ulc-linz-t40-prod-banner-only-release.yml"],
      ["D",".github/workflows/ulc-linz-t41-catalog-production-release.yml"],
      ["D",".github/workflows/ulc-linz-t41-catalog-source-preflight.yml"],
      ["M","apps/ulc-linz/test/exercise-catalog-callgraph-audit.test.ts"],
      ["M","tooling/production-contract.mjs"],
      ["M","tooling/production-contract.test.mjs"],
      ["M","tooling/ulc-linz-retired-oneoff-production-releases.test.mjs"],
      ["M","tooling/ulc-linz-t10-pilot-decision.mjs"],
      ["M","tooling/ulc-linz-t10-pilot-decision.test.mjs"],
      ["D","tooling/ulc-linz-t11-candidate-attestation.mjs"],
      ["D","tooling/ulc-linz-t11-candidate-attestation.test.mjs"],
      ["D","tooling/ulc-linz-t11-live-release.test.mjs"],
      ["D","tooling/ulc-linz-t11-protected-production-attestation.mjs"],
      ["D","tooling/ulc-linz-t11-protected-production-attestation.test.mjs"],
      ["D","tooling/ulc-linz-t13-ui-release.test.mjs"],
      ["D","tooling/ulc-linz-t14-calendar-release.test.mjs"],
      ["D","tooling/ulc-linz-t15-calendar-release.test.mjs"],
      ["D","tooling/ulc-linz-t16-mobile-ux-release.test.mjs"],
      ["D","tooling/ulc-linz-t17-privacy-release.test.mjs"],
      ["D","tooling/ulc-linz-t18-user-admin-release.test.mjs"],
      ["D","tooling/ulc-linz-t28-dual-source-candidate.mjs"],
      ["D","tooling/ulc-linz-t28-dual-source-candidate.test.mjs"],
      ["D","tooling/ulc-linz-t30-backend-candidate-workflow.test.mjs"],
      ["D","tooling/ulc-linz-t31-stage-bridge-workflow.test.mjs"],
      ["D","tooling/ulc-linz-t34-stage-release-workflow.test.mjs"],
      ["D","tooling/ulc-linz-t35-stage-bridge-provider-preflight.test.mjs"],
      ["D","tooling/ulc-linz-t36-stage-bridge-protected-release.test.mjs"],
      ["D","tooling/ulc-linz-t37-stage-cutover-workflow.test.mjs"],
      ["D","tooling/ulc-linz-t39-stage-excel-release.test.mjs"],
      ["D","tooling/ulc-linz-t40-prod-banner-release.test.mjs"],
      ["D","tooling/ulc-linz-t41-prod-release.test.mjs"],
      ["D","tooling/ulc-linz-t41-source-preflight-workflow.test.mjs"],
    ].map(([status,path])=>Object.freeze({status,path}))),
    requiresPolicy:false,
  }),
  Object.freeze({
    number:926,sha:ANW03_APP_MERGE,
    head:"df33909840985bed8ecba062f2511b5ac268ee6b",
    changed:Object.freeze([
      ["A","apps/ulc-linz/test/anw03-attendance-requests.test.ts"],
      ["M","apps/ulc-linz/test/b07-controller-source-parity.test.ts"],
      ["M","apps/ulc-linz/test/kids-training-calendar-navigation.test.ts"],
      ["M","apps/ulc-linz/worker/irrgeher-weekly-controller-script.ts"],
      ["M","apps/ulc-linz/worker/u12-ui.ts"],
    ].map(([status,path])=>Object.freeze({status,path}))),
    requiresPolicy:false,
  }),
]);

export function verifyAnw03ReviewedProductionBridge({
  baseline,mainSha,compare,segments,finalChanges,reviewedAppSafePath,
}={}){
  must(baseline?.sourceSha===ANW03_SIGNED_PRODUCTION_SOURCE&&
    SHA.test(mainSha||"")&&mainSha!==ANW03_APP_MERGE&&
    compare?.status==="ahead"&&compare.total_commits===3&&
    Array.isArray(compare.commits)&&compare.commits.length===3&&
    compare.commits[0]?.sha===ANW03_CLEANUP_MERGE&&
    compare.commits[1]?.sha===ANW03_APP_MERGE&&
    compare.commits[2]?.sha===mainSha,
    "ANW-03 needs exactly signed Production -> #924 -> #926 -> one policy-only PR");
  must(Array.isArray(segments)&&segments.length===2,
    "ANW-03 two prior independently reviewed commits required");
  let previous=ANW03_SIGNED_PRODUCTION_SOURCE;
  for(let i=0;i<ANW03_SOURCE_CHAIN.length;i++){
    const expected=ANW03_SOURCE_CHAIN[i],segment=segments[i],
      pr=segment?.pr,commit=compare.commits[i]?.sha;
    must((i===0
        ?segment.reviewRecovery==="exact-b25-orphaned-t11-test-p2"
        :segment.reviewRecovery===undefined)&&
      pr?.number===expected.number&&pr.merged===true&&
      typeof pr.merged_at==="string"&&pr.merge_commit_sha===commit&&
      pr.base?.ref==="main"&&pr.base?.sha===previous&&
      pr.head?.sha===expected.head&&
      pr.head?.repo?.full_name==="martinirrgeher-cloud/appbasis"&&
      pr.head?.repo?.owner?.login==="martinirrgeher-cloud"&&
      pr.user?.login==="martinirrgeher-cloud"&&
      segment.verifiedPRGates===true&&segment.verifiedReview===true&&
      segment.verifiedMainCI===true&&
      normalized(segment.changes)===normalized(expected.changed),
      "ANW-03 unauthorized previous PR, exact diff, bot review or main CI: "+i);
    previous=commit;
  }
  must(typeof reviewedAppSafePath==="function"&&
    ANW03_SOURCE_CHAIN[1].changed.every(x=>
      /^[AM]$/.test(x.status)&&reviewedAppSafePath(x.path))&&
    ANW03_SOURCE_CHAIN[1].changed.some(x=>
      x.status==="M"&&x.path.startsWith("apps/ulc-linz/worker/")),
    "ANW-03 previous app must remain non-protected and actually deployable");
  const appRisk=classifyReleaseChanges(ANW03_SOURCE_CHAIN[1].changed,{
    baseSha:ANW03_CLEANUP_MERGE,headSha:ANW03_APP_MERGE,
  }).risk;
  must(appRisk==="STANDARD"||appRisk==="FAST",
    "ANW-03 previous application release must be deployable and non-critical");
  must(normalized(finalChanges)===normalized(ANW03_POLICY_FILES),
    "ANW-03 release bridge may ONLY amend seven exact source policy/test/doc files");
  return Object.freeze({
    version:1,lastLiveSource:ANW03_SIGNED_PRODUCTION_SOURCE,
    sourceCommits:Object.freeze([ANW03_CLEANUP_MERGE,ANW03_APP_MERGE]),
    latestSource:mainSha,finalAppRisk:appRisk,risk:"CRITICAL",
    sourceMode:"one-time-reviewed-anw03-post-cleanup-policy-bridge",
    noProviderMutation:true,
  });
}


/**
 * PR #924 was merged with exactly one subsequently reported Codex P2: an
 * orphaned historical T10 test imported a retired T11 verifier. Do NOT mark
 * its review clean or silently skip it. The exact seven-file recovery PR
 * fixes and runs the historical T10 test via existing V2 CI.
 * Any additional/other finding remains a hard STOP.
 */
export function verifyAnw03CleanupHistoricalP2({pr,reviews,comments,issueComments}={}){
  const head="04fb90dc90578cd7e0bd31f91ac176256e644482";
  must(pr?.number===924&&pr.head?.sha===head&&
    Array.isArray(reviews)&&reviews.length===1&&
    reviews[0]?.user?.login==="chatgpt-codex-connector[bot]"&&
    reviews[0]?.commit_id===head&&reviews[0]?.state==="COMMENTED"&&
    Array.isArray(comments)&&comments.length===1&&
    comments[0]?.id===4903494990&&
    comments[0]?.user?.login==="chatgpt-codex-connector[bot]"&&
    comments[0]?.original_commit_id===head&&
    comments[0]?.path==="tooling/ulc-linz-t11-protected-production-attestation.mjs"&&
    typeof comments[0]?.body==="string"&&
    comments[0].body.includes("P2 Badge")&&
    comments[0].body.includes("ulc-linz-scoped-production-lifecycle.test.mjs")&&
    comments[0].body.includes("ERR_MODULE_NOT_FOUND")&&
    comments[0].body.includes("codex-code-review-finding:v1")&&
    Array.isArray(issueComments)&&issueComments.length<100,
    "historical #924 P2 evidence differs from exact reviewed orphaned T11 test");
  const reports=issueComments.filter(x=>
    x?.user?.login==="chatgpt-codex-connector[bot]"&&
    typeof x.body==="string"&&x.body.includes("codex-review-state:v1"));
  must(reports.length===1&&reports[0].id===7670328471,
    "historical #924 review report count/id drift");
  const token=reports[0].body.split("<!-- codex-review-state:v1 ")[1]?.split(" -->")[0];
  let outcome;
  try{outcome=JSON.parse(token||"").code_review;}catch{outcome=null;}
  must(outcome?.commit_sha===head&&outcome.status==="completed"&&
    outcome.has_any_findings===true&&outcome.has_unresolved_findings===true,
    "historical #924 P2 must be preserved as an unresolved past finding");
  return true; // Known P2 admitted ONLY with the exact current recovery diff.
}
