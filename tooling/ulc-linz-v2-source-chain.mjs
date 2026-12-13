/**
 * B18 narrow, proof-carrying V2 source-chain bridge.
 *
 * No provider mutations, no fabricated deployment receipt, and no generic
 * protected-code or SQL exception. Every intermediate squash must have its
 * own independently reverified PR HEAD + successful main CI.
 */
import {classifyReleaseChanges} from "./appbasis-release-v2-risk.mjs";

const SHA=/^[a-f0-9]{40}$/;
const fail=reason=>{throw Error("ULC RELEASE V2 SOURCE CHAIN STOP: "+reason);};
const must=(condition,reason)=>{if(!condition)fail(reason);};

export const B18_LAST_SIGNED_SOURCE="e323f86a276e83315c9121f21a00b2e4b5635b47";
export const B18_B16_MERGE="127498afa07ae2a8e71f84a005fd126affaa8303";
export const B18_B17_MERGE="62b832767a785e2cab76d054456c1affc8c34e0f";
export const B18_BRIDGE_PR=0; // replaced with exact created PR number before final security review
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
