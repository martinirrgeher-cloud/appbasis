/**
 * F1.1 one-time cumulative Production admission evidence.
 *
 * Pure, immutable source/CI/review contract. This is NOT a generic widening
 * of the Production deploy policy, and cannot authorize provider writes.
 * A later, separate review-only source PR must be the sole next main change.
 */
export const F11_SIGNED_LIVE_BASE="75860f4fc623bbc3040fbe77913338acfa5aaac1";
export const F11_FLAWED_MAIN="daac1c8476eea14334e03d053736949c959211dc";
export const F11_LAST_REVIEWED_MAIN="dfd55eb1204790730d968e63ab5cee43f2197722";
export const F11_SOURCE_PREDECESSORS=Object.freeze([
  Object.freeze({pr:962,merge:"987e3fe046f0ca059ec8a79f73e6667673b3245b",head:"7ccb885338ca5a92ae6925e53fc1ee500fe5d0ce"}),
  Object.freeze({pr:965,merge:"61e1e7d354b38a4ec2d21bef476c7d65ed9a1fd7",head:"7b3ebc8967f2e77d583906d0c742fa46745ebf47"}),
  Object.freeze({pr:968,merge:"870872369653ffaa7aa61b39fe67c4959508c7ec",head:"c8352190fc5a112c61ccee091418d0a139c2af1a"}),
  Object.freeze({pr:970,merge:"8830125ba6a02aeebaa3cc9d0cd537bf523ce877",head:"c4852fac5960d4ef7c65698ed38a220c2b689cb6"}),
  Object.freeze({pr:966,merge:"e6cb513e84325c475387b8acd0b55b76ec0c2c1c",head:"7786f9756ebfd850e66e0161850196aac0d4f0e6"}),
  Object.freeze({pr:971,merge:"8d5b3803642827dfa6793b4ab2eebc345394abb6",head:"85126c32117e38bae1eff1ba4fd1e06525dec66e"}),
  Object.freeze({pr:972,merge:"372571857095c858b3f609872ecfc7f3f424c78e",head:"70f28b5d14a4942c31742c34ce166db5eededf08"}),
  Object.freeze({pr:973,merge:"dc1e970a08eb901709c48f92d4e088467692c321",head:"a026c3db617ee5e4494c6c4367bbc333c69fda81"}),
  Object.freeze({pr:975,merge:F11_FLAWED_MAIN,head:"8e6a923b5dd6d1c1c89f83ac783d87304fc2b276"}),
  Object.freeze({pr:979,merge:F11_LAST_REVIEWED_MAIN,head:"d12fa6eb64cfb7f02cc6111f4d7fe4e90509a757"}),
]);
export const F11_CANCELLED_MAIN_CI=Object.freeze({
  971:Object.freeze({runId:49156118342,
    merge:"8d5b3803642827dfa6793b4ab2eebc345394abb6",
    names:Object.freeze(["PR scope","Identity PostgreSQL E2E","Quality gate"])}),
});
export const F11_REMEDIATION_979_CHANGES=Object.freeze([
  Object.freeze({path:"apps/ulc-linz/test/f1-1-documentation-autosave.test.ts",status:"M"}),
  Object.freeze({path:"apps/ulc-linz/test/f1-1-documentation-structural-race.test.ts",status:"A"}),
  Object.freeze({path:"apps/ulc-linz/test/training-documentation-ui.test.ts",status:"M"}),
  Object.freeze({path:"apps/ulc-linz/worker/training-documentation-ui.ts",status:"M"}),
]);
export const F11_FINAL_POLICY_CHANGES=Object.freeze([
  Object.freeze({path:"docs/ulc-linz/F11-CUMULATIVE-RELEASE-RECOVERY.md",status:"A"}),
  Object.freeze({path:"tooling/ulc-linz-f11-reviewed-cumulative-bridge.mjs",status:"A"}),
  Object.freeze({path:"tooling/ulc-linz-f11-reviewed-cumulative-bridge.test.mjs",status:"A"}),
  Object.freeze({path:"tooling/ulc-linz-production-only-release.mjs",status:"M"}),
  Object.freeze({path:"tooling/ulc-linz-release-v2-admission.mjs",status:"M"}),
  Object.freeze({path:"tooling/ulc-linz-release-v2-admission.test.mjs",status:"M"}),
]);
const SHA=/^[0-9a-f]{40}$/;
const fail=s=>{throw Error("F11 CUMULATIVE RELEASE STOP: "+s);};
const must=(v,s)=>{if(!v)fail(s);};

/** GitHub compare includes unmerged side-branch commits from merge commits.
 * The trusted evidence is first-parent MAIN history, never total_commits. */
export function isExactF11MainPrefix({baseline,firstParentShas,mainSha}={}){
  return baseline?.sourceSha===F11_SIGNED_LIVE_BASE&&
    SHA.test(mainSha||"")&&mainSha!==F11_LAST_REVIEWED_MAIN&&
    Array.isArray(firstParentShas)&&
    firstParentShas.length===F11_SOURCE_PREDECESSORS.length+1&&
    F11_SOURCE_PREDECESSORS.every((x,i)=>firstParentShas[i]===x.merge)&&
    firstParentShas.at(-1)===mainSha;
}


/** The already-merged #975 was genuinely reviewed and failed with one P1.
 * It must NEVER be restated as a clean source. Its immutable failure evidence
 * is accepted only if the separately pinned, green and reviewed #979 repair
 * is also present in the exact first-parent release chain.
 */
export function verifyF11KnownP1Finding({
  pr,reviews,comments,issueComments,
}={}){
  must(pr?.number===975&&pr.merged===true&&
    pr.merge_commit_sha===F11_FLAWED_MAIN&&
    pr.head?.sha===F11_SOURCE_PREDECESSORS.find(x=>x.pr===975).head&&
    typeof pr.merged_at==="string",
    "historic #975 P1 finding must refer to the exact flawed Main");
  must(Array.isArray(reviews)&&reviews.length<100&&
    !reviews.some(x=>x.state==="CHANGES_REQUESTED")&&
    Array.isArray(comments)&&comments.length===1&&
    comments[0]?.id===4906205139&&
    comments[0]?.user?.login==="chatgpt-codex-connector[bot]"&&
    comments[0]?.original_commit_id===F11_FLAWED_MAIN&&
    comments[0]?.path==="apps/ulc-linz/worker/training-documentation-ui.ts"&&
    comments[0]?.body?.includes("P1 Badge")&&
    comments[0]?.body?.includes("Serialisiere Strukturaktionen bereits vor dem Autosave-Warten")&&
    comments[0]?.body?.includes("<!-- codex-code-review-finding:v1 -->")&&
    Array.isArray(issueComments)&&issueComments.length<100,
    "historic #975 independent P1 code finding not exactly attested");
  const latest=issueComments.filter(x=>
    x.user?.login==="chatgpt-codex-connector[bot]"&&
    typeof x.body==="string"&&x.body.includes("<!-- codex-review-state:v1 ")).at(-1);
  must(latest&&Number.isFinite(Date.parse(latest.updated_at||""))&&
    Date.parse(latest.updated_at)>Date.parse(pr.merged_at),
    "historic #975 P1 review must be newer than the flawed merge");
  const match=latest.body.match(/<!-- codex-review-state:v1 ([^\n]*?) -->/);
  let finding;
  try{finding=JSON.parse(match?.[1]||"").code_review;}catch{finding=null;}
  must(finding?.commit_sha===F11_FLAWED_MAIN&&
    finding.status==="completed"&&
    finding.has_any_findings===true&&
    finding.has_unresolved_findings===true,
    "historic #975 P1 must remain a genuine unresolved finding");
  return true;
}

/** One formerly cancelled Main run completed all three mandatory checks.
 * Its overall status stays CANCELLED, never rewritten into CI PASS. */
export function verifyF11CancelledMainCI({prNumber,mergeSha,run,jobs}={}){
  const pin=F11_CANCELLED_MAIN_CI[prNumber];
  must(pin&&mergeSha===pin.merge&&run?.id===pin.runId&&
    run.head_sha===pin.merge&&run.head_branch==="main"&&
    run.event==="push"&&run.path===".github/workflows/ci.yml"&&
    run.run_attempt===1&&run.status==="completed"&&
    run.conclusion==="cancelled",
    "historic cancelled Main-CI receipt is not the pinned run");
  must(jobs&&Array.isArray(jobs.jobs)&&
    jobs.total_count===jobs.jobs.length&&
    jobs.jobs.length===pin.names.length&&
    pin.names.every(name=>jobs.jobs.filter(x=>
      x.name===name&&x.run_id===pin.runId&&
      x.status==="completed"&&x.conclusion==="success").length===1),
    "historic cancelled run did not complete all required CI jobs");
  return true;
}

/**
 * The previous signed live Worker and exactly ten later main PRs are pinned.
 * PR #975's original P1 is preserved as an unresolved historical finding,
 * remediated only by independently reviewed #979 on the exact next Main merge.
 * All other predecessor PRs require clean exact-HEAD bot review and CI.
 * The only additional commit is a source-only independently reviewed policy PR.
 */
export function verifyReviewedF11CumulativeBridge({
  baseline,mainSha,firstParentShas,segments,finalChanges,finalPr,
  predecessorChanges,
}={}){
  must(isExactF11MainPrefix({baseline,firstParentShas,mainSha}),
    "signed live Production or pinned first-parent Main history changed");
  must(Array.isArray(segments)&&
    segments.length===F11_SOURCE_PREDECESSORS.length,
    "one independent PR/CI/review proof is required per predecessor");
  let previous=F11_SIGNED_LIVE_BASE;
  for(let i=0;i<F11_SOURCE_PREDECESSORS.length;i++){
    const expected=F11_SOURCE_PREDECESSORS[i],s=segments[i],p=s?.pr;
    must(s?.previousSha===previous&&
      p?.number===expected.pr&&p.merged===true&&
      typeof p.merged_at==="string"&&p.merge_commit_sha===expected.merge&&
      p.base?.ref==="main"&&p.head?.sha===expected.head&&
      p.head?.repo?.full_name==="martinirrgeher-cloud/appbasis"&&
      p.head?.repo?.owner?.login==="martinirrgeher-cloud"&&
      p.user?.login==="martinirrgeher-cloud"&&
      s.verifiedPRGates===true&&
      (expected.pr===975
        ?s.verifiedKnownF11Finding===true&&s.verifiedReview===false&&
          s.verifiedMergedReview!==true
        :s.verifiedReview===true&&s.verifiedKnownF11Finding!==true&&
          s.verifiedMergedReview!==true)&&
      (F11_CANCELLED_MAIN_CI[expected.pr]
        ?s.verifiedMainCI===false&&s.verifiedCancelledCI===true
        :s.verifiedMainCI===true&&s.verifiedCancelledCI!==true)&&
      Array.isArray(s.changes)&&s.changes.length>0&&
      s.changes.length<=90&&
      new Set(s.changes.map(x=>x.path)).size===s.changes.length&&
      s.changes.every(x=>
        typeof x.path==="string"&&x.path.length>0&&
        /^[AMD]$/.test(x.status||"")&&
        !x.path.startsWith("/")&&!x.path.includes("..")),
      "predecessor Main source, PR, exact-head review or CI invalid: #"+
        String(expected.pr));
    if(expected.pr===979){
      const fix=s.changes.map(x=>({path:x.path,status:x.status}))
        .sort((a,b)=>a.path.localeCompare(b.path));
      must(fix.length===F11_REMEDIATION_979_CHANGES.length&&
        JSON.stringify(fix)===JSON.stringify(F11_REMEDIATION_979_CHANGES),
        "reviewed #979 P1 remediation source inventory differs");
    }
    previous=expected.merge;
  }
  must(previous===F11_LAST_REVIEWED_MAIN,
    "last audited source does not match F1.1 Main");
  // Base...F1.1 is an immutable SHA range. A cumulative release must not
  // silently include a new schema, auth provider, secret, or other source.
  must(Array.isArray(predecessorChanges)&&predecessorChanges.length>=60&&
    predecessorChanges.length<=90&&
    new Set(predecessorChanges.map(x=>x.path)).size===predecessorChanges.length&&
    predecessorChanges.every(x=>typeof x.path==="string"&&
      /^[AMD]$/.test(x.status||"")&&!x.path.includes("..")&&
      !x.path.startsWith("/"))&&
    predecessorChanges.some(x=>x.path==="apps/ulc-linz/worker/ui.ts"&&x.status==="M")&&
    predecessorChanges.some(x=>x.path==="apps/ulc-linz/worker/index.ts"&&x.status==="M")&&
    !predecessorChanges.some(x=>
      x.path.endsWith(".sql")||
      /(^|\/)(?:migrations?|secrets?)(\/|$)/i.test(x.path)),
    "cumulative immutable source inventory unexpected or contains SQL/secrets");
  const actual=Array.isArray(finalChanges)
    ?finalChanges.map(x=>({path:x.path,status:x.status})).sort((a,b)=>
      a.path.localeCompare(b.path)):null;
  must(actual&&actual.length===F11_FINAL_POLICY_CHANGES.length&&
    JSON.stringify(actual)===JSON.stringify(F11_FINAL_POLICY_CHANGES),
    "final PR must change only the exact reviewed recovery policy and tests");
  must(finalPr?.merged===true&&typeof finalPr.merged_at==="string"&&
    finalPr.merge_commit_sha===mainSha&&finalPr.base?.ref==="main"&&
    // Also supports a normal GitHub merge commit (two parents), but only
    // with an exact first-parent match verified by the runner.
    SHA.test(finalPr.head?.sha||"")&&
    finalPr.head?.repo?.full_name==="martinirrgeher-cloud/appbasis",
    "final reviewed source-only PR identity invalid");
  return Object.freeze({
    version:1,sourceMode:"one-time-reviewed-F11-cumulative-source",
    lastLiveSource:F11_SIGNED_LIVE_BASE,latestSource:mainSha,
    verifiedHistoricalPRs:segments.length,reviewedP1RemediationPr:979,
    noProviderMutation:true,
    strictSourceReview:true,
  });
}
