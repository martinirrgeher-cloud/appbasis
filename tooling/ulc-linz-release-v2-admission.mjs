/**
 * V2 admission: one independently reviewed squash PR since the last signed
 * Production release. This is pure; GitHub/Cloudflare calls are in the runner.
 * No new release manifest, no database or provider write.
 */
import {classifyReleaseChanges} from "./appbasis-release-v2-risk.mjs";

export const V2_BOOTSTRAP_BASE =
  "c30ffade8835b1406abddc499a5c17aa908b9cc2";
export const V2_BOOTSTRAP_FILES=Object.freeze([
  ".github/workflows/ulc-linz-production-only-release.yml",
  ".github/workflows/ulc-linz-production-only-source-policy.yml",
  "docs/ulc-linz/B15-RELEASE-V2.md",
  "tooling/ulc-linz-production-only-release.mjs",
  "tooling/ulc-linz-release-v2-admission.mjs",
  "tooling/ulc-linz-release-v2-admission.test.mjs",
].sort());
export const V2_BOOTSTRAP_MERGE_SHA =
  "070f051eff3787e3bea1a2bf8170b18e015cc637";
// Exactly one source-only corrective PR after the reviewed B15 bootstrap;
// no new runtime, SQL, secrets, or release workflow changes are admissible.
export const V2_BOOTSTRAP_RECOVERY_FILES=Object.freeze([
  ".github/workflows/ulc-linz-production-only-source-policy.yml",
  "docs/ulc-linz/B15-RELEASE-V2.md",
  "tooling/ulc-linz-production-only-release.mjs",
  "tooling/ulc-linz-release-v2-admission.mjs",
  "tooling/ulc-linz-release-v2-admission.test.mjs",
].sort());
const SHA=/^[a-f0-9]{40}$/;
const VERSION=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const fail=reason=>{throw Error("ULC RELEASE V2 STOP: "+reason);};
const must=(condition,reason)=>{if(!condition)fail(reason);};
const uniqueSorted=values=>Array.isArray(values)&&values.length>0&&
  JSON.stringify(values)===JSON.stringify([...new Set(values)].sort());
// Central request routing, SQL connection and bootstrap are authorization-
// sensitive even when their filenames contain no auth/security keyword.
const PROTECTED_RUNTIME=Object.freeze(new Set([
  "apps/ulc-linz/worker/app.ts",
  "apps/ulc-linz/worker/index.ts",
  "apps/ulc-linz/worker/postgres.ts",
  "apps/ulc-linz/worker/ui.ts",
  "apps/ulc-linz/worker/preview.ts",
  "apps/ulc-linz/worker/lifecycle.ts",
  "apps/ulc-linz/worker/retention.ts",
  "apps/ulc-linz/worker/canonical-protected.ts",
  "apps/ulc-linz/worker/production-protected.ts",
]));
// A component filename can hide identity/ACL or high-privacy logic even
// when it lives under /worker or a functional module source directory.
// Keep these security boundaries on the separately reviewed critical path.
const SENSITIVE_COMPONENT=/(^|[\\/._-])(?:admin|provisioning|provision|protected|private|privacy|erasure|delete|deletion|recovery|restore|retention|policy|scope|security|session|auth|access|login|credentials?|identity|rls|acl|roles?|permissions?|backup|guard|owner|operator|actor|preview|production|release|deploy|audit)([\\/._-]|$)/i;
const safePath=path=>typeof path==="string"&&
  !SENSITIVE_COMPONENT.test(path)&&
  !path.includes("data-export")&&
  !PROTECTED_RUNTIME.has(path)&&
  !/(^|\/)(?:migrations?|secrets?|proposals?|private)(\/|$)/i.test(path)&&
  !/(^|\/)\.env(?:\.|$)/i.test(path)&&
  !/\.(?:sql|key|pem|p12|toml|jsonc?)$/i.test(path)&&
  !/(^|\/)(?:auth(?:entication|orization|orize)?|login|sessions?|identity|permissions?|roles?|acl|rls|secrets?|security|access|credentials?)(?:[./_-]|$)/i.test(path)&&
  !/wrangler/i.test(path)&&
  (/^apps\/ulc-linz\/(?:worker|test)\/[a-zA-Z0-9_./-]+\.(?:ts|tsx|js|mjs)$/.test(path)||
   /^modules\/(?:exercise-catalog|athletes|training-blocks|training-plans)\/(?:src|test)\/[a-zA-Z0-9_./-]+\.(?:ts|tsx|js|mjs)$/.test(path)||
   /^docs\/ulc-linz\/[a-zA-Z0-9_.-]+\.md$/.test(path))&&
  !path.includes("//")&&!path.split("/").includes("..");
const reviewOk=({pr,reviews,comments,issueComments})=>{
  must(Array.isArray(reviews)&&reviews.length<100&&
    Array.isArray(comments)&&comments.length<100&&
    Array.isArray(issueComments)&&issueComments.length<100,
    "independent PR review/comment inventory unavailable or truncated");
  must(!reviews.some(r=>r.state==="CHANGES_REQUESTED"),
    "unresolved review changes requested");
  // Findings on a superseded PR commit stay in GitHub history. Only active
  // HEAD findings block here; the current bot state must separately attest
  // that NO unresolved findings remain on the exact final commit.
  const head=pr.head.sha;
  // GitHub may update "commit_id" when an old comment's diff is remapped
  // onto a newer PR commit. "original_commit_id" identifies the immutable
  // source HEAD on which the finding was actually submitted.
  must(comments.every(x=>SHA.test(x.original_commit_id||""))&&
    !comments.some(x=>x.original_commit_id===head),
    "inline review findings on final HEAD require correction");
  // Codex can report NO findings via a bot-authored issue-comment summary
  // without posting a GitHub PullRequestReview object (as in B14.1 PR #908).
  const botReports=issueComments.filter(x=>
    x.user?.login==="chatgpt-codex-connector[bot]"&&
    typeof x.body==="string"&&x.body.includes("<!-- codex-review-state:v1 "));
  const latest=botReports.at(-1);
  const reviewed=latest!==undefined&&[latest].some(x=>{
    const token=x.body.match(/<!-- codex-review-state:v1 ([^\n]*?) -->/);
    if(!token)return false;
    try{
      const data=JSON.parse(token[1]),s=data?.code_review;
      return s?.commit_sha===head&&s.status==="completed"&&
        s.has_any_findings===false&&s.has_unresolved_findings===false;
    }catch{return false;}
  });
  return reviewed;
};
export function admitV2Release({baseline,mainSha,pr,compare,changes,
  reviews,comments,issueComments,mainCiPassed,recoveryChanges}={}){
  must(SHA.test(mainSha||"")&&baseline&&SHA.test(baseline.sourceSha||"")&&
    VERSION.test(baseline.productionVersion||"")&&
    Number.isSafeInteger(baseline.deploymentReceiptId)&&
    baseline.deploymentReceiptId>0&&
    Number.isSafeInteger(baseline.runId)&&baseline.runId>0&&
    baseline.environment==="ulc-linz-production-only-evidence"&&
    baseline.sourceSha!==mainSha,
    "signed previous release and new main must be distinct");
  const oneSquash=compare?.status==="ahead"&&compare.total_commits===1&&
    Array.isArray(compare.commits)&&compare.commits.length===1&&
    compare.commits[0]?.sha===mainSha;
  // B15's first Production dispatch failed BEFORE provider access because
  // GitHub removes run.pull_requests after a squash merge. The only possible
  // correction is one additional independently reviewed source PR, restricted
  // to these five policy/runner/test/documentation paths. No generic two-PR
  // release exception exists; the first merge SHA is immutable and pinned.
  const recoveryPaths=Array.isArray(recoveryChanges)
    ?recoveryChanges.map(x=>x.path).sort():[];
  const b15Recovery=baseline.sourceSha===V2_BOOTSTRAP_BASE&&
    compare?.status==="ahead"&&compare.total_commits===2&&
    Array.isArray(compare.commits)&&compare.commits.length===2&&
    compare.commits[0]?.sha===V2_BOOTSTRAP_MERGE_SHA&&
    compare.commits[1]?.sha===mainSha&&
    JSON.stringify(recoveryPaths)===
      JSON.stringify(V2_BOOTSTRAP_RECOVERY_FILES)&&
    recoveryChanges.length===V2_BOOTSTRAP_RECOVERY_FILES.length&&
    recoveryChanges.every(x=>x.status==="M");
  must(oneSquash||b15Recovery,
    "exact one squash commit since signed Production; only pinned B15 pre-provider recovery may have a second reviewed squash");
  must(pr&&Number.isSafeInteger(pr.number)&&pr.number>0&&
    pr.merged===true&&typeof pr.merged_at==="string"&&
    pr.merge_commit_sha===mainSha&&pr.base?.ref==="main"&&
    SHA.test(pr.head?.sha||"")&&
    pr.user?.login==="martinirrgeher-cloud"&&mainCiPassed===true,
    "merged single-source PR and complete main CI required");
  must(reviewOk({pr,reviews,comments,issueComments}),
    "missing independent review of exact merged PR head");
  must(Array.isArray(changes)&&changes.length>0&&changes.length<=150,
    "missing or excessive release diff");
  const paths=changes.map(x=>x.path).sort();
  must(uniqueSorted(paths)&&changes.every(x=>
    /^[AMD]$/.test(x.status||"")&&typeof x.path==="string"&&
    !x.path.startsWith("/")&&!x.path.includes("..")),
    "unexpected changed source path/status");
  const bootstrap=baseline.sourceSha===V2_BOOTSTRAP_BASE&&
    JSON.stringify(paths)===JSON.stringify(V2_BOOTSTRAP_FILES)&&
    changes.every(x=>x.status==="A"||x.status==="M");
  must(!b15Recovery||bootstrap,
    "B15 recovery changed the exact original six-file bootstrap diff");
  if(!bootstrap){
    must(changes.every(x=>safePath(x.path)),
      "ordinary app update modifies protected source, schema, auth, secrets or workflow");
    const classification=classifyReleaseChanges(changes,{
      baseSha:baseline.sourceSha,headSha:mainSha,
    });
    must(classification.risk!=="CRITICAL",
      "critical update requires separately reviewed security/migration release");
  }
  const risk=bootstrap?"BOOTSTRAP":classifyReleaseChanges(changes,{
    baseSha:baseline.sourceSha,headSha:mainSha,
  }).risk;
  must(risk!=="NONE"||changes.some(x=>
    /^apps\/ulc-linz\/worker\//.test(x.path)),
    "no deployable application changes");
  return Object.freeze({
    version:2,releaseId:"ulc-v2-"+mainSha.slice(0,16),
    baseline:Object.freeze({...baseline}),
    reviewed:Object.freeze({sourceSha:mainSha,pullRequest:pr.number,
      reviewHeadSha:pr.head.sha}),
    sourceDiffPaths:Object.freeze(paths),risk,
    sourceMode:b15Recovery?"one-time-reviewed-v2-preprovider-recovery":
      bootstrap?"one-time-reviewed-v2-bootstrap":"reviewed-app-only",
  });
}

/** Verify exact PR-head GitHub Actions; successful MAIN CI is not a
 * substitute for failed, skipped or incomplete pull_request checks. */
const WORKFLOW_RUNS=Object.freeze({
  ci:{path:".github/workflows/ci.yml",
    names:["PR scope","Quality gate","Identity PostgreSQL E2E"]},
  risk:{path:".github/workflows/appbasis-release-v2-policy.yml",
    names:["Classify actual Git diff, verify tests (NO PROVIDER WRITE)"]},
  policy:{path:".github/workflows/ulc-linz-production-only-source-policy.yml",
    names:["source-policy-no-provider"]},
});
function verifyV2Run({pr,inventory,jobs,kind,required,branchPrs}){
  const cfg=WORKFLOW_RUNS[kind];
  must(cfg&&inventory&&Number.isSafeInteger(inventory.total_count)&&
    Array.isArray(inventory.workflow_runs)&&
    inventory.total_count===inventory.workflow_runs.length&&
    inventory.total_count<100,
    "PR workflow history not exact or truncated: "+kind);
  if(!required&&inventory.total_count===0)return true;
  must(inventory.total_count===1,"PR workflow missing or repeated: "+kind);
  const run=inventory.workflow_runs[0];
  must(run?.event==="pull_request"&&
    run.path===cfg.path&&run.head_sha===pr.head.sha&&
    run.head_branch===pr.head.ref&&
    run.status==="completed"&&run.conclusion==="success"&&
    run.run_attempt===1&&Number.isSafeInteger(run.id)&&run.id>0&&
    // After a squash merge GitHub's GET /actions/runs/:id can return
    // pull_requests: [] even though the same successful run previously had
    // the exact PR association. Do not equate this mutable field with the
    // immutable reviewed head SHA, source branch, workflow and completion.
    Array.isArray(run.pull_requests)&&
    (run.pull_requests.length===1
      ? run.pull_requests[0]?.number===pr.number&&
        run.pull_requests[0]?.head?.sha===pr.head.sha
      : run.pull_requests.length===0&&
        pr.merged===true&&
        Number.isFinite(Date.parse(run.created_at||""))&&
        Number.isFinite(Date.parse(pr.created_at||""))&&
        Number.isFinite(Date.parse(pr.merged_at||""))&&
        Date.parse(pr.created_at)<=Date.parse(run.created_at)&&
        Date.parse(run.created_at)<Date.parse(pr.merged_at)&&
        // The Actions association becomes [] after a squash merge. Bind
        // the run to its exact historical PR through a second independent
        // GitHub GET /pulls?state=all&head=OWNER:BRANCH inventory.
        // Another PR from the same head, branch or source bytes is NOT enough.
        Array.isArray(branchPrs)&&branchPrs.length>0&&
        branchPrs.length<100&&
        branchPrs.filter(candidate=>
          candidate.head?.ref===pr.head.ref&&
          candidate.head?.sha===pr.head.sha&&
          candidate.head?.repo?.full_name===
            "martinirrgeher-cloud/appbasis"&&
          candidate.head?.repo?.owner?.login==="martinirrgeher-cloud"&&
          candidate.base?.ref==="main"&&
          Number.isFinite(Date.parse(candidate.created_at||""))&&
          Date.parse(candidate.created_at)<=Date.parse(run.created_at)&&
          (candidate.closed_at===null||
            (Number.isFinite(Date.parse(candidate.closed_at||""))&&
              Date.parse(candidate.closed_at)>=Date.parse(run.created_at))))
          .length===1&&
        branchPrs.some(candidate=>
          candidate.number===pr.number&&
          candidate.head?.sha===pr.head.sha&&
          candidate.head?.ref===pr.head.ref&&
          candidate.head?.repo?.full_name===
            "martinirrgeher-cloud/appbasis"&&
          candidate.base?.ref==="main"&&
          Number.isFinite(Date.parse(candidate.created_at||""))&&
          Date.parse(candidate.created_at)<=Date.parse(run.created_at)&&
          (candidate.closed_at===null||
            Date.parse(candidate.closed_at)>=Date.parse(run.created_at)))),
    "required PR workflow not completed/success on reviewed HEAD: "+kind);
  must(jobs&&Array.isArray(jobs.jobs)&&
    jobs.total_count===jobs.jobs.length&&jobs.total_count<100,
    "PR workflow jobs not complete: "+kind);
  for(const name of cfg.names){
    const hits=jobs.jobs.filter(x=>x.name===name);
    must(hits.length===1&&hits[0].run_id===run.id&&
      hits[0].status==="completed"&&hits[0].conclusion==="success"&&
      hits[0].run_attempt===1,
      "mandatory PR test failed/skipped/incomplete: "+name);
  }
  must(jobs.jobs.every(x=>x.conclusion==="success"||
    x.conclusion==="skipped"),
    "PR workflow contains failed or pending jobs: "+kind);
  return true;
}
export function verifyV2PRGates({pr,checks,requirePolicy,branchPrs}={}){
  must(pr&&SHA.test(pr.head?.sha||"")&&
    typeof pr.head.ref==="string"&&pr.head.ref.length>0&&
    checks&&typeof checks==="object"&&
    typeof requirePolicy==="boolean",
    "PR evidence or policy applicability missing");
  verifyV2Run({pr,kind:"ci",required:true,branchPrs,...checks.ci});
  verifyV2Run({pr,kind:"risk",required:true,branchPrs,...checks.risk});
  verifyV2Run({pr,kind:"policy",required:requirePolicy,branchPrs,...checks.policy});
  return true;
}
