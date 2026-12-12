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
const SHA=/^[a-f0-9]{40}$/;
const VERSION=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const fail=reason=>{throw Error("ULC RELEASE V2 STOP: "+reason);};
const must=(condition,reason)=>{if(!condition)fail(reason);};
const uniqueSorted=values=>Array.isArray(values)&&values.length>0&&
  JSON.stringify(values)===JSON.stringify([...new Set(values)].sort());
const safePath=path=>typeof path==="string"&&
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
  must(comments.length===0,
    "inline review findings require separate resolution and fresh review");
  // An unrelated user COMMENTED review is not an approval.
  const head=pr.head.sha,author=pr.user?.login;
  const approved=reviews.some(r=>r.commit_id===head&&
    r.user?.login!==author&&r.state==="APPROVED");
  // Codex can report NO findings via a bot-authored issue-comment summary
  // without posting a GitHub PullRequestReview object (as in B14.1 PR #908).
  const botReports=issueComments.filter(x=>
    x.user?.login==="chatgpt-codex-connector[bot]"&&
    typeof x.body==="string"&&x.body.includes("<!-- codex-review-state:v1 "));
  const reviewed=botReports.some(x=>{
    const token=x.body.match(/<!-- codex-review-state:v1 ([^\n]*?) -->/);
    if(!token)return false;
    try{
      const data=JSON.parse(token[1]),s=data?.code_review;
      return s?.commit_sha===head&&s.status==="completed"&&
        s.has_any_findings===false&&s.has_unresolved_findings===false;
    }catch{return false;}
  });
  return approved||reviewed;
};
export function admitV2Release({baseline,mainSha,pr,compare,changes,
  reviews,comments,issueComments,mainCiPassed}={}){
  must(SHA.test(mainSha||"")&&baseline&&SHA.test(baseline.sourceSha||"")&&
    VERSION.test(baseline.productionVersion||"")&&
    Number.isSafeInteger(baseline.deploymentReceiptId)&&
    baseline.deploymentReceiptId>0&&
    Number.isSafeInteger(baseline.runId)&&baseline.runId>0&&
    baseline.environment==="ulc-linz-production-only-evidence"&&
    baseline.sourceSha!==mainSha,
    "signed previous release and new main must be distinct");
  must(compare?.status==="ahead"&&compare.total_commits===1&&
    Array.isArray(compare.commits)&&compare.commits.length===1&&
    compare.commits[0]?.sha===mainSha,
    "exactly one squash commit since signed Production; no direct pushes or hidden PRs");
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
    sourceMode:bootstrap?"one-time-reviewed-v2-bootstrap":"reviewed-app-only",
  });
}
