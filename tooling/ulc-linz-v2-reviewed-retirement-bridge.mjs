/**
 * TP-01 recovery: strictly pinned 17 squashes, B36 P1 fixed by #960.
 * historical source chain. This is a PURE source-evidence validator.
 * It cannot deploy, create a receipt, access a provider or approve later chains.
 */
export const RETIREMENT_LIVE_BASE="8b93b54a28a746dec07ba7b408f9a4355da3d146";
export const RETIREMENT_APPROVED_COMMITS=Object.freeze([
  Object.freeze({pr:944,merge:"dc00b2ca3f6f625728e280bb00565a05d0d0c199",head:"c1364271ccea5fcc37cf6377fa4c1d49f76c0d65"}),
  Object.freeze({pr:943,merge:"18d389c0ca42c1968046c19cfc6ea0a591aa6e5e",head:"4ed202bccf3a85b548d0b5f096fc8f62d792a715"}),
  Object.freeze({pr:945,merge:"83cd959da4db70640630aabaae1b77b876b3f999",head:"158dfa0d30db7c8f498778b5d5472f7677e91453"}),
  Object.freeze({pr:946,merge:"7eee65bd7b120ddbf5c7ccd76d63a2e14acbba72",head:"cb587a62c84deffc0ab24056def82c8600f5ec50"}),
  Object.freeze({pr:947,merge:"e00a7ded9194a6d885cf3f9044c8fa8909db7a27",head:"4d523e04143162fa5cdfa007017eb01f5d8a9579"}),
  Object.freeze({pr:948,merge:"002674e5a7f6577ea03a69152e239b370f03a7dd",head:"17beb7dae7d49ecf635e4617f4ae7aa2191e46d5"}),
  Object.freeze({pr:949,merge:"c7101f6d9b6ed15332c70b93be5a1787c04fa62a",head:"f2f651b0fe93008d1b6ce11648a197b736bb5e23"}),
  Object.freeze({pr:950,merge:"25f5d5c33bf4602b6ea1835ddf076348491ae49b",head:"c1a14eabc9b1944e7aa0531cf3891ade64ed502d"}),
  Object.freeze({pr:952,merge:"79e9d3eb704ea9b4526d209fdeaf2236333517d6",head:"0f0ade6f485d2715f762c10209ba134db0703d31"}),
  Object.freeze({pr:951,merge:"58b50282331411cf51162b39d08889ee622efad3",head:"ff1d70a9559dddf3353de2e463a9c12cdd134ed2"}),
  Object.freeze({pr:954,merge:"1edb6641e7fae8dc9dfc8a7c4bd874a7146f43a9",head:"f5dd64e38d7540940742ae62958ad9f7e9d7c07c"}),
  Object.freeze({pr:953,merge:"cb373a786d58e20cdc9f69dfb3acfcb1c6e9b006",head:"8cef9038b4e3857af9e4ff95598487b1fa06cc0d"}),
  Object.freeze({pr:955,merge:"790af6753201e34d900b024f84379c63348b5557",head:"2899fac82771a527f2deae7524959d4df373f0d6"}),
  Object.freeze({pr:957,merge:"ad6f0224ace909f194418f2b610dc51b9d8c71e9",head:"b7ebf95ea7d10c96a6b7c58e5a090c07e637af87"}),
  Object.freeze({pr:958,merge:"05a53b4de50c25b9252b523f480ca33a9be198b0",head:"51dd0215122654f9efd550410b450816793a4448"}),
  Object.freeze({pr:960,merge:"c30499efa9883ff475dd22b3fac85b42553f9e96",head:"96302b7355d2784934f76c218326b3c070f0d0ac"}),
  Object.freeze({pr:959,merge:"0715c94be08f2fd29b2523667addf1ff6afd11ae",head:"82a43a0cc844b741a605027c9bedb0ffdc0c7385"}),
  Object.freeze({pr:963,merge:"fca15db29ade35f37fcc0786b58bc7f84365e6d5",head:"b95dfa597fe1e46dd16a7c728ead40f3754d199b"})
]);
export const RETIREMENT_FINAL_PATHS=Object.freeze([
  Object.freeze({path:"docs/ulc-linz/TP-01-PRODUCTION-RELEASE-ADMISSION.md",status:"M"}),
  Object.freeze({path:"tooling/ulc-linz-production-only-release.mjs",status:"M"}),
  Object.freeze({path:"tooling/ulc-linz-production-only-workflow.test.mjs",status:"M"}),
  Object.freeze({path:"tooling/ulc-linz-release-v2-admission.test.mjs",status:"M"}),
  Object.freeze({path:"tooling/ulc-linz-v2-reviewed-retirement-bridge.mjs",status:"M"})
]);
export const RETIREMENT_CANCELLED_CI=Object.freeze({
  955:Object.freeze({runId:49143080279,merge:"790af6753201e34d900b024f84379c63348b5557",jobs:3}),
  957:Object.freeze({runId:49143102966,merge:"ad6f0224ace909f194418f2b610dc51b9d8c71e9",jobs:0}),
  960:Object.freeze({runId:49144602734,merge:"c30499efa9883ff475dd22b3fac85b42553f9e96",jobs:3}),
});
export const RETIREMENT_P1_RECOVERY=Object.freeze({
  findingPr:955,findingHead:"2899fac82771a527f2deae7524959d4df373f0d6",
  recoveryPr:960,recoveryHead:"96302b7355d2784934f76c218326b3c070f0d0ac",
});
const SHA=/^[a-f0-9]{40}$/;
const stop=s=>{throw Error("ULC REVIEWED RETIREMENT STOP: "+s);};
const must=(v,s)=>{if(!v)stop(s);};

/**
 * Strictly identifies three cancelled historic CI runs; does NOT claim success.
 * All individual PR checks, independent reviews/recovery, and full final
 * Main-CI still must succeed. No cancellation on any other SHA qualifies.
 */
export function verifyPinnedCancelledCI({prNumber,mergeSha,run,jobs}={}){
  const pin=RETIREMENT_CANCELLED_CI[prNumber];
  must(pin&&mergeSha===pin.merge&&run?.id===pin.runId&&
    run.head_sha===mergeSha&&run.head_branch==="main"&&
    run.path===".github/workflows/ci.yml"&&run.event==="push"&&
    run.run_attempt===1&&run.status==="completed"&&
    run.conclusion==="cancelled",
    "cancelled historical main run does not match pinned immutable evidence");
  must(Array.isArray(jobs?.jobs)&&Number.isInteger(jobs.total_count)&&
    jobs.total_count===jobs.jobs.length&&jobs.jobs.length===pin.jobs,
    "historical cancelled job inventory mismatches exact audited run");
  if(pin.jobs===3){
    must(["PR scope","Identity PostgreSQL E2E","Quality gate"].every(name=>
      jobs.jobs.filter(j=>j.name===name&&j.run_id===pin.runId&&
        j.status==="completed"&&j.conclusion==="success").length===1),
      "cancelled run did not complete all three required CI jobs successfully");
  }
  return true;
}

export function isExactRetirementPrefix({baseline,compare}={}){
  return baseline?.sourceSha===RETIREMENT_LIVE_BASE&&
    compare?.status==="ahead"&&
    compare?.total_commits===RETIREMENT_APPROVED_COMMITS.length+1&&
    Array.isArray(compare.commits)&&
    compare.commits.length===compare.total_commits&&
    RETIREMENT_APPROVED_COMMITS.every((entry,i)=>
      compare.commits[i]?.sha===entry.merge);
}

/** Evidence booleans are produced by current V2 GitHub PR/CI readers, never
 * user inputs. The Runner also enforces exact linear Git parent SHA chain.
 * A new main release must additionally pass the usual final PR, main CI,
 * current signed LIVE receipt, origin, backup and post-upload fences.
 */
export function verifyReviewedRetirementBridge({
  baseline,mainSha,compare,segments,finalChanges,finalPr,
}={}){
  must(isExactRetirementPrefix({baseline,compare})&&
    SHA.test(mainSha||"")&&compare.commits.at(-1)?.sha===mainSha,
    "signed previous release or immutable 18-commit prefix mismatch");
  must(Array.isArray(segments)&&
    segments.length===RETIREMENT_APPROVED_COMMITS.length,
    "each pinned PR must have independently verified evidence");
  let previous=RETIREMENT_LIVE_BASE;
  for(let i=0;i<RETIREMENT_APPROVED_COMMITS.length;i++){
    const expected=RETIREMENT_APPROVED_COMMITS[i],s=segments[i],p=s?.pr;
    must(s?.previousSha===previous&&
      compare.commits[i]?.sha===expected.merge&&
      p?.number===expected.pr&&p.merged===true&&
      typeof p.merged_at==="string"&&
      p.merge_commit_sha===expected.merge&&p.base?.ref==="main"&&
      p.head?.sha===expected.head&&
      p.head?.repo?.full_name==="martinirrgeher-cloud/appbasis"&&
      p.head.repo.owner?.login==="martinirrgeher-cloud"&&
      p.user?.login==="martinirrgeher-cloud"&&
      s.verifiedPRGates===true&&
      (expected.pr===RETIREMENT_P1_RECOVERY.findingPr
        ?s.verifiedReview===false&&s.verifiedKnownP1===true
        :s.verifiedReview===true&&s.verifiedKnownP1!==true)&&
      (RETIREMENT_CANCELLED_CI[expected.pr]
        ?s.verifiedMainCI===false&&s.verifiedCancelledCI===true
        :s.verifiedMainCI===true&&s.verifiedCancelledCI!==true)&&
      Array.isArray(s.changes)&&s.changes.length>0&&s.changes.length<=60&&
      new Set(s.changes.map(x=>x.path)).size===s.changes.length&&
      s.changes.every(x=>typeof x.path==="string"&&
        /^[AMD]$/.test(x.status||"")&&!x.path.includes("..")&&
        !x.path.startsWith("/")),
      "pinned predecessor commit, code review, CI, or source status missing: "+i);
    previous=expected.merge;
  }
  // A prior P1 finding remains a finding, never rewritten as clean.
  // Its exact subsequent independent fix #960 must separately pass.
  const recovered=segments.find(x=>x.pr?.number===RETIREMENT_P1_RECOVERY.recoveryPr);
  must(recovered?.pr?.head?.sha===RETIREMENT_P1_RECOVERY.recoveryHead&&
    recovered.verifiedReview===true&&recovered.verifiedPRGates===true,
    "historic B36 P1 lacks independently reviewed PR #960 recovery");
  must(Array.isArray(finalChanges)&&
    finalChanges.length===RETIREMENT_FINAL_PATHS.length&&
    JSON.stringify(finalChanges.map(x=>({path:x.path,status:x.status}))
      .sort((a,b)=>a.path.localeCompare(b.path)))===
      JSON.stringify(RETIREMENT_FINAL_PATHS),
    "final bridge PR must modify only exact protected verifier paths");
  must(finalPr?.merged===true&&
    typeof finalPr.merged_at==="string"&&
    finalPr.merge_commit_sha===mainSha&&
    finalPr.base?.ref==="main"&&
    finalPr.base?.sha===RETIREMENT_APPROVED_COMMITS.at(-1).merge,
    "bridge must be the one reviewed successor of TP-04");
  return Object.freeze({
    version:1,sourceMode:"one-time-reviewed-18-squash-tp01-diff-recovery",
    lastLiveSource:RETIREMENT_LIVE_BASE,latestSource:mainSha,
    verifiedHistoricalPRs:RETIREMENT_APPROVED_COMMITS.length,
    noProviderMutation:true,seed:true
  });
}
