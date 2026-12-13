/**
 * V2 admission: one independently reviewed squash PR since the last signed
 * Production release. This is pure; GitHub/Cloudflare calls are in the runner.
 * No new release manifest, no database or provider write.
 */
import {classifyReleaseChanges} from "./appbasis-release-v2-risk.mjs";
import {verifyB18ReviewedSourceChain,verifyB20PostCleanupSourceChain,
  verifyB21AnwPreproviderRecovery,verifyAnw03ReviewedProductionBridge,
  B18_LAST_SIGNED_SOURCE,B18_B16_MERGE,B18_B17_MERGE} from "./ulc-linz-v2-source-chain.mjs";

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
// One reviewed security-critical B16 source-retirement PR may remove exactly
// these two permanently disabled K04 workflows and replace their stale tests.
// This is NOT a generic protected-path bypass or permission to delete backups,
// recovery code, any other workflow, or executable application code.
export const B16_SIGNED_BASE="e323f86a276e83315c9121f21a00b2e4b5635b47";
export const B16_RETIRED_SOURCE_FILES=Object.freeze([
  {path:".github/workflows/ci.yml",status:"M"},
  {path:"docs/ulc-linz/B16-CI-HISTORICAL-BRANCH-JOBS.md",status:"A"},
  {path:"tooling/ci-exact-head-contract.test.mjs",status:"M"},
  {path:".github/workflows/ulc-linz-k04-canonical-production-recovery.yml",status:"D"},
  {path:".github/workflows/ulc-linz-k04-canonical-production-release.yml",status:"D"},
  {path:"docs/ulc-linz/B16-LEGACY-WORKFLOW-RETIREMENT.md",status:"A"},
  {path:"tooling/ulc-linz-k04-production-source-policy.test.mjs",status:"M"},
  {path:"tooling/ulc-linz-release-v2-admission.mjs",status:"M"},
  {path:"tooling/ulc-linz-release-v2-admission.test.mjs",status:"M"},
].sort((a,b)=>a.path.localeCompare(b.path)));
const exactB16Retirement=(pr,changes)=>pr?.number===915&&
  Array.isArray(changes)&&changes.length===B16_RETIRED_SOURCE_FILES.length&&
  changes.every(x=>typeof x?.path==="string"&&typeof x?.status==="string")&&
  // The actual runner creates {status,path}; object key order is not a
  // security property. Normalize to the exact permitted path/status shape.
  JSON.stringify(changes.map(({path,status})=>({path,status}))
    .sort((a,b)=>a.path.localeCompare(b.path)))===
    JSON.stringify(B16_RETIRED_SOURCE_FILES);

// Pinned B14.2 source PR #914 and the first, strictly pre-provider failed
// Production run. A single reviewed corrective PR #916 may recover ONLY
// these exact app/test/docs files plus the exact four source-policy files.
export const B142_SIGNED_BASE="80b26750d4aaf0eba0eeb6f9edff28f4129b8a37";
export const B142_SOURCE_MERGE="29e42cca154d4ebf15be72258e46d67ed8cd9947";
export const B142_REVIEW_HEAD="2e34debe06e8b3fd8c66ee830e68b0e9c47d2c2b";
export const B142_FAILED_RUN_ID=49031743533;
export const B142_RECOVERY_PR=916;
export const B142_ORIGINAL_FILES=Object.freeze([
  {path:"apps/ulc-linz/test/exercise-catalog-callgraph-audit.test.ts",status:"A"},
  {path:"apps/ulc-linz/test/exercise-catalog-narrow-detail-read.test.ts",status:"A"},
  {path:"apps/ulc-linz/test/exercise-catalog-runtime.test.ts",status:"M"},
  {path:"apps/ulc-linz/test/exercise-catalog-ui.test.ts",status:"M"},
  {path:"apps/ulc-linz/test/k03b-t54-legacy-catalog-compat.test.ts",status:"M"},
  {path:"apps/ulc-linz/worker/exercise-catalog-runtime.ts",status:"M"},
  {path:"apps/ulc-linz/worker/exercise-catalog-ui.ts",status:"M"},
  {path:"docs/ulc-linz/B14.2-CALLGRAPH-AUDIT.md",status:"A"},
  {path:"modules/exercise-catalog/src/in-memory-repository.ts",status:"M"},
  {path:"modules/exercise-catalog/src/postgres-repository.ts",status:"M"},
  {path:"modules/exercise-catalog/src/repository.ts",status:"M"},
].sort((a,b)=>a.path.localeCompare(b.path)));
export const B142_RECOVERY_FILES=Object.freeze([
  {path:"docs/ulc-linz/B14.2-PRODUCTION-RECOVERY.md",status:"A"},
  {path:"tooling/ulc-linz-production-only-release.mjs",status:"M"},
  {path:"tooling/ulc-linz-release-v2-admission.mjs",status:"M"},
  {path:"tooling/ulc-linz-release-v2-admission.test.mjs",status:"M"},
].sort((a,b)=>a.path.localeCompare(b.path)));
const exactPathStatuses=(actual,expected)=>Array.isArray(actual)&&
  actual.length===expected.length&&
  actual.every(x=>typeof x?.path==="string"&&typeof x?.status==="string")&&
  JSON.stringify(actual.map(({path,status})=>({path,status}))
    .sort((a,b)=>a.path.localeCompare(b.path)))===JSON.stringify(expected);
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
// Maintenance cannot replace a signed Production receipt. Every intermediate
// squash must have its own trusted PR, final-head review, PR gates and main CI.
// Generic prefixes are NONEXECUTABLE ULC docs/tests only (add/modify, no deletes).
// Already merged B26/B27 retirement is admitted just once by exact SHA/PR/diff.
export const V2_MAINTENANCE_SEED_BASE="9bdd13f6e86465c8226f1377086c3edd3ecaa137";
export const V2_MAINTENANCE_B26_SHA="dbadd71fc0626e50fa556992da1c98945f20ab97";
export const V2_MAINTENANCE_B26_PR=927;
export const V2_MAINTENANCE_B26_HEAD="040e09183ce4b6bfe2df72ee30ffd1831a2c0295";
export const V2_MAINTENANCE_B27_SHA="5e9dd55a291c9296e5520588fc596dbcb635580a";
export const V2_MAINTENANCE_B27_PR=930;
export const V2_MAINTENANCE_B27_HEAD="b541fe7d5a5df38e262f6e53f218444751b57ee4";
const B27_RETIRED_PATHS=[
  ["M",".github/workflows/ci.yml"],
  ["M",".github/workflows/ulc-linz-permanent-release-source-policy.yml"],
  ["D",".github/workflows/ulc-linz-t54-production-readiness.yml"],
  ["D",".github/workflows/ulc-linz-t54-stage-readiness.yml"],
  ["A","docs/ulc-linz/B27-T54-READINESS-RETIREMENT.md"],
  ["M","package.json"],
  ["M","tooling/ulc-linz-retired-oneoff-production-releases.test.mjs"],
  ["M","tooling/ulc-linz-t54-production-readiness.test.mjs"],
  ["D","tooling/ulc-linz-t54-stage-readiness.mjs"],
  ["D","tooling/ulc-linz-t54-stage-readiness.test.mjs"],
];
const B26_RETIRED_PATHS=[
  ["M",".github/workflows/ci.yml"],
  ["D",".github/workflows/ulc-linz-t26-t23-baseline-readonly.yml"],
  ["M","tooling/ulc-linz-retired-oneoff-production-releases.test.mjs"],
  ["D","tooling/ulc-linz-t26-t23-baseline-workflow.test.mjs"],
];
const ANW04_SEED_PATHS=[
  ["M","apps/ulc-linz/test/anw03-attendance-requests.test.ts"],
  ["M","apps/ulc-linz/worker/u12-ui.ts"],
  ["M","tooling/ulc-linz-production-only-release.mjs"],
  ["M","tooling/ulc-linz-release-v2-admission.mjs"],
  ["M","tooling/ulc-linz-release-v2-admission.test.mjs"],
];
// Exact, one-time source admission after the signed ANW-04 Production release.
export const V2_ANW05A_SIGNED_BASE="0576c410dacbbbe73c37178f07c9fc39ac8e245b";
export const V2_ANW05A_B28_SHA="cadafa0e775a61b0d5af829dac96f075e452fe09";
export const V2_ANW05A_B28_HEAD="c571d4f0f078c560393f5fc431754ca8b1cd25a3";
export const V2_ANW05A_APP_SHA="7670200757aea7c4f13c52b4d54df215f82e5283";
export const V2_ANW05A_APP_HEAD="fb6e5d3ac15f0a64cf88ccce81cb4e0dadf75a86";
export const V2_ANW05A_B29_SHA="3ce052c782c868e53b8aa445dbd71dbd2e06b3b4";
export const V2_ANW05A_B29_HEAD="c1058712a6cafb647f7261ab0dbc824feb5b5b98";
export const V2_ANW05A_POLICY_PR=935;
const B28_RETIRED_PATHS=[
  [
    "D",
    ".github/workflows/ulc-linz-t54-stage-exact-rollback.yml"
  ],
  [
    "D",
    ".github/workflows/ulc-linz-t54-stage-guard-recovery-source-policy.yml"
  ],
  [
    "D",
    ".github/workflows/ulc-linz-t54-stage-guard-recovery.yml"
  ],
  [
    "D",
    ".github/workflows/ulc-linz-t54-stage-rollback-source-policy.yml"
  ],
  [
    "A",
    "docs/ulc-linz/B28-T54-INCIDENT-RECOVERY-RETIREMENT.md"
  ],
  [
    "M",
    "tooling/ulc-linz-retired-oneoff-production-releases.test.mjs"
  ],
  [
    "D",
    "tooling/ulc-linz-t54-stage-exact-rollback.mjs"
  ],
  [
    "D",
    "tooling/ulc-linz-t54-stage-exact-rollback.test.mjs"
  ],
  [
    "D",
    "tooling/ulc-linz-t54-stage-guard-recovery.mjs"
  ],
  [
    "D",
    "tooling/ulc-linz-t54-stage-guard-recovery.test.mjs"
  ]
];
const ANW05A_APP_PATHS=[
  [
    "A",
    "apps/ulc-linz/test/anw05a-kids-one-snapshot.test.ts"
  ],
  [
    "M",
    "apps/ulc-linz/test/youth-attendance-parity.test.ts"
  ],
  [
    "M",
    "apps/ulc-linz/worker/index.ts"
  ],
  [
    "M",
    "apps/ulc-linz/worker/youth-area-service.ts"
  ]
];
const B29_RETIRED_PATHS=[
  [
    "M",
    ".github/workflows/ulc-linz-k03c-canonical-build.yml"
  ],
  [
    "D",
    ".github/workflows/ulc-linz-k04-canonical-stage-recovery.yml"
  ],
  [
    "D",
    ".github/workflows/ulc-linz-k04-canonical-stage-release.yml"
  ],
  [
    "D",
    ".github/workflows/ulc-linz-k04-stage-fix-release.yml"
  ],
  [
    "D",
    ".github/workflows/ulc-linz-k04-stage-fix-source-policy.yml"
  ],
  [
    "A",
    "docs/ulc-linz/B29-K04-STAGE-INCIDENT-RETIREMENT.md"
  ],
  [
    "D",
    "tooling/ulc-linz-k04-canonical-stage-recovery.test.mjs"
  ],
  [
    "D",
    "tooling/ulc-linz-k04-canonical-stage-release.test.mjs"
  ],
  [
    "D",
    "tooling/ulc-linz-k04-stage-fix-contract.test.mjs"
  ],
  [
    "D",
    "tooling/ulc-linz-k04-stage-fix-release.mjs"
  ],
  [
    "D",
    "tooling/ulc-linz-k04-stage-fix-workflow.test.mjs"
  ],
  [
    "M",
    "tooling/ulc-linz-retired-oneoff-production-releases.test.mjs"
  ]
];
const ANW05A_POLICY_PATHS=[
  [
    "A",
    "docs/ulc-linz/ANW-05A-PRODUCTION-ADMISSION.md"
  ],
  [
    "M",
    "tooling/ulc-linz-production-only-release.mjs"
  ],
  [
    "M",
    "tooling/ulc-linz-release-v2-admission.mjs"
  ],
  [
    "M",
    "tooling/ulc-linz-release-v2-admission.test.mjs"
  ]
];
// TB-01A/B: one final reviewable policy bridge after already merged B30
// and app #934. No generic workflow/SQL/security path exception is granted.
export const V2_TB01_POLICY_PR=938;
export const V2_TB01_ANW_POLICY_SHA="117c12bf6016ee0fa68e8ef24031de9b0c245ed6";
export const V2_TB01_ANW_POLICY_HEAD="0c51950395e3c6dedf1302bf75798ddfcbf15fd9";
export const V2_TB01_B30_SHA="2973eea8b43107b4b6dbbc0cc442aaac9068b740";
export const V2_TB01_B30_HEAD="ff03a7de317acacf3d7a1ab4651311d825fa663a";
export const V2_TB01_APP_SHA="477f298f672a1533987a56cfda16979ffa2b7213";
export const V2_TB01_APP_HEAD="bd8ba0f725734f729c694338e612ac503f04a17f";
export const V2_TB01_B30_PATHS=Object.freeze([
  ["M",".github/workflows/ulc-linz-permanent-release-source-policy.yml"],
  ["D",".github/workflows/ulc-linz-t19-protected-stage-release.yml"],
  ["D",".github/workflows/ulc-linz-t32-stage-readonly-preflight.yml"],
  ["D",".github/workflows/ulc-linz-worker-release.yml"],
  ["A","docs/ulc-linz/B30-STAGE-ENTRYPOINT-CONSOLIDATION.md"],
  ["M","tooling/ulc-linz-permanent-release.test.mjs"],
  ["M","tooling/ulc-linz-retired-oneoff-production-releases.test.mjs"],
  ["M","tooling/ulc-linz-t19-stage-release.test.mjs"],
  ["M","tooling/ulc-linz-t23-production-release.test.mjs"],
  ["M","tooling/ulc-linz-t23-production-workflow.test.mjs"],
  ["D","tooling/ulc-linz-t32-readonly-preflight.test.mjs"],
  ["M","tooling/ulc-linz-t52-stage-only-release.test.mjs"],
]);
export const V2_TB01_APP_PATHS=Object.freeze([
  ["M","apps/ulc-linz/test/training-blocks-service.test.ts"],
  ["M","apps/ulc-linz/test/training-blocks-ui.test.ts"],
  ["M","apps/ulc-linz/worker/training-blocks-service.ts"],
  ["M","apps/ulc-linz/worker/training-blocks-ui.ts"],
  ["M","tooling/ulc-linz-k03c-canonical-parity.test.mjs"],
]);
export const V2_TB01_POLICY_PATHS=Object.freeze([
  ["A","docs/ulc-linz/TB-01-PRODUCTION-ADMISSION.md"],
  ["M","tooling/ulc-linz-production-only-release.mjs"],
  ["M","tooling/ulc-linz-release-v2-admission.mjs"],
  ["M","tooling/ulc-linz-release-v2-admission.test.mjs"],
]);
// Only the signed ANW-05A live origin is valid for this exact
// pre-provider STOP recovery; the older ANW-04 baseline must be rejected.
export const V2_TB01_RECOVERY_PR=939;
export const V2_TB01_POLICY_SHA="2df40100f026838df44b9fd4b371778102f21d3d";
export const V2_TB01_POLICY_HEAD="c58ca8ab6090c65258bdf2db3965cb99a1f283da";
export const V2_TB01_RECOVERY_PATHS=Object.freeze([
  ["A","docs/ulc-linz/TB-01-PRODUCTION-RECOVERY.md"],
  ["M","tooling/ulc-linz-release-v2-admission.mjs"],
  ["M","tooling/ulc-linz-release-v2-admission.test.mjs"],
]);
// TB-01C: the latest signed Production receipt precedes two independently
// reviewed Stage-only B31 squashes and the reviewed block-category UI fix.
// The additional final PR may amend ONLY this narrow admission contract.
// No generic Stage workflow / protected tooling bypass is authorized.
export const V2_TB01C_SIGNED_BASE="7023f2f2a95b00fdb9b4ad757e2282f0df049f3f";
export const V2_TB01C_B31_SHA="56d534ef5d4d060bfdca6bdf7a35c098355a21b1";
export const V2_TB01C_B31_HEAD="a6b8740791d9092fe102fad1f26901316be05062";
export const V2_TB01C_B311_SHA="d62cfe4f665cf5134a8f7c8eaa0c6d6bb5e11585";
export const V2_TB01C_B311_HEAD="ed1520a24babff57a526edaa1426178aade5bf0c";
export const V2_TB01C_APP_SHA="935c4a15cabe7c6d7ea88ee52ed292805a04e23f";
export const V2_TB01C_APP_HEAD="f1ce950d4fbcab04912db50676481639f4af781e";
export const V2_TB01C_B31_PATHS=Object.freeze([
  ["M",".github/workflows/ci.yml"],
  ["M",".github/workflows/ulc-linz-stage-worker-update.yml"],
  ["A","docs/ulc-linz/B31-CANONICAL-STAGE-RELEASE-ROLLBACK.md"],
  ["A","tooling/ulc-linz-b31-stage-contract.mjs"],
  ["A","tooling/ulc-linz-b31-stage-contract.test.mjs"],
  ["M","tooling/ulc-linz-k03-route-contract.test.mjs"],
  ["M","tooling/ulc-linz-retired-oneoff-production-releases.test.mjs"],
  ["M","tooling/ulc-linz-stage-worker-update.mjs"],
  ["M","tooling/ulc-linz-stage-worker-update.test.mjs"],
  ["M","tooling/ulc-linz-t23-production-workflow.test.mjs"],
]);
export const V2_TB01C_B311_PATHS=Object.freeze([
  ["M","docs/ulc-linz/B31-CANONICAL-STAGE-RELEASE-ROLLBACK.md"],
  ["M","tooling/ulc-linz-b31-stage-contract.mjs"],
  ["M","tooling/ulc-linz-b31-stage-contract.test.mjs"],
  ["M","tooling/ulc-linz-k03-route-contract.test.mjs"],
  ["M","tooling/ulc-linz-retired-oneoff-production-releases.test.mjs"],
  ["M","tooling/ulc-linz-stage-worker-update.mjs"],
  ["M","tooling/ulc-linz-stage-worker-update.test.mjs"],
]);
export const V2_TB01C_APP_PATHS=Object.freeze([
  ["M","apps/ulc-linz/test/training-blocks-ui.test.ts"],
  ["M","apps/ulc-linz/worker/exercise-catalog-ui.ts"],
  ["M","apps/ulc-linz/worker/training-blocks-ui.ts"],
  ["M","tooling/ulc-linz-t50-shared-block-categories.test.mjs"],
]);
export const V2_TB01C_POLICY_PATHS=Object.freeze([
  ["A","docs/ulc-linz/TB-01C-PRODUCTION-ADMISSION.md"],
  ["M","tooling/ulc-linz-production-only-release.mjs"],
  ["M","tooling/ulc-linz-release-v2-admission.mjs"],
  ["M","tooling/ulc-linz-release-v2-admission.test.mjs"],
]);
// Final signed-baseline-to-current source diff, not merely a union of
// individually reviewed PRs. Any extra/missing path (including protected
// workflow, SQL, auth or test changes) is rejected before provider access.
export const V2_TB01C_NET_PATHS=Object.freeze([
  ["M",".github/workflows/ci.yml"],
  ["M",".github/workflows/ulc-linz-stage-worker-update.yml"],
  ["M","apps/ulc-linz/test/training-blocks-ui.test.ts"],
  ["M","apps/ulc-linz/worker/exercise-catalog-ui.ts"],
  ["M","apps/ulc-linz/worker/training-blocks-ui.ts"],
  ["A","docs/ulc-linz/B31-CANONICAL-STAGE-RELEASE-ROLLBACK.md"],
  ["A","docs/ulc-linz/TB-01C-PRODUCTION-ADMISSION.md"],
  ["A","tooling/ulc-linz-b31-stage-contract.mjs"],
  ["A","tooling/ulc-linz-b31-stage-contract.test.mjs"],
  ["M","tooling/ulc-linz-k03-route-contract.test.mjs"],
  ["M","tooling/ulc-linz-production-only-release.mjs"],
  ["M","tooling/ulc-linz-release-v2-admission.mjs"],
  ["M","tooling/ulc-linz-release-v2-admission.test.mjs"],
  ["M","tooling/ulc-linz-retired-oneoff-production-releases.test.mjs"],
  ["M","tooling/ulc-linz-stage-worker-update.mjs"],
  ["M","tooling/ulc-linz-stage-worker-update.test.mjs"],
  ["M","tooling/ulc-linz-t23-production-workflow.test.mjs"],
  ["M","tooling/ulc-linz-t50-shared-block-categories.test.mjs"],
].map(([status,path])=>({status,path})).sort((a,b)=>a.path.localeCompare(b.path)));
const sameMaintenancePaths=(changes,expected)=>
  Array.isArray(changes)&&changes.length===expected.length&&
  JSON.stringify(changes.map(x=>[x.status,x.path])
    .sort((a,b)=>a[1].localeCompare(b[1])))===
  JSON.stringify([...expected].sort((a,b)=>a[1].localeCompare(b[1])));
export function verifyV2MaintenancePrefix({
  baseline,mainSha,compare,segments,finalChanges,finalPr,reviewedAppSafePath,
}={}){
  must(typeof reviewedAppSafePath==="function"&&
    baseline&&SHA.test(baseline.sourceSha||"")&&SHA.test(mainSha||"")&&
    compare?.status==="ahead"&&Number.isInteger(compare.total_commits)&&
    compare.total_commits>=2&&compare.total_commits<=7&&
    Array.isArray(compare.commits)&&compare.commits.length===compare.total_commits&&
    compare.commits.at(-1)?.sha===mainSha&&
    Array.isArray(segments)&&segments.length===compare.total_commits-1&&
    Array.isArray(finalChanges)&&finalChanges.length>0&&
    finalPr?.merged===true&&typeof finalPr.merged_at==="string"&&
    finalPr.merge_commit_sha===mainSha&&finalPr.base?.ref==="main",
    "maintenance needs 1-4 independently reviewed squashes and final app");
  let previous=baseline.sourceSha;
  const seed=baseline.sourceSha===V2_MAINTENANCE_SEED_BASE&&
    compare.total_commits===3&&
    compare.commits[0]?.sha===V2_MAINTENANCE_B26_SHA&&
    compare.commits[1]?.sha===V2_MAINTENANCE_B27_SHA&&
    finalPr.number===929&&sameMaintenancePaths(finalChanges,ANW04_SEED_PATHS);
  // ANW-05A's deployable app commit lies BETWEEN two independently reviewed,
  // historical Stage-only retirements. No generic protected-path exemption.
  const anw05aSeed=baseline.sourceSha===V2_ANW05A_SIGNED_BASE&&
    compare.total_commits===4&&
    compare.commits[0]?.sha===V2_ANW05A_B28_SHA&&
    compare.commits[1]?.sha===V2_ANW05A_APP_SHA&&
    compare.commits[2]?.sha===V2_ANW05A_B29_SHA&&
    finalPr.number===V2_ANW05A_POLICY_PR&&
    sameMaintenancePaths(finalChanges,ANW05A_POLICY_PATHS);
  // Exact seven-squash trail: B28 / ANW-05A / B29 / #935 policy / B30 / TB-01 / #938 policy.
  // All six historic squashes need their own independent GitHub review and CI.
  const tb01Seed=baseline.sourceSha===V2_ANW05A_SIGNED_BASE&&
    compare.total_commits===7&&
    compare.commits[0]?.sha===V2_ANW05A_B28_SHA&&
    compare.commits[1]?.sha===V2_ANW05A_APP_SHA&&
    compare.commits[2]?.sha===V2_ANW05A_B29_SHA&&
    compare.commits[3]?.sha===V2_TB01_ANW_POLICY_SHA&&
    compare.commits[4]?.sha===V2_TB01_B30_SHA&&
    compare.commits[5]?.sha===V2_TB01_APP_SHA&&
    finalPr.number===V2_TB01_POLICY_PR&&
    sameMaintenancePaths(finalChanges,V2_TB01_POLICY_PATHS);
  // After #935 was actually signed LIVE, only B30 -> TB-01 -> #938
  // remain between the latest real Production receipt and this corrective PR.
  // Never synthesize an older live baseline or permit an arbitrary policy tail.
  const tb01Recovery=baseline.sourceSha===V2_TB01_ANW_POLICY_SHA&&
    compare.total_commits===4&&
    compare.commits[0]?.sha===V2_TB01_B30_SHA&&
    compare.commits[1]?.sha===V2_TB01_APP_SHA&&
    compare.commits[2]?.sha===V2_TB01_POLICY_SHA&&
    finalPr.number===V2_TB01_RECOVERY_PR&&
    sameMaintenancePaths(finalChanges,V2_TB01_RECOVERY_PATHS);
  // Exact post-TB-01 signed source through B31/B31.1/TB-01C, followed
  // by a single independently reviewed policy-only correction.
  const tb01cRecovery=baseline.sourceSha===V2_TB01C_SIGNED_BASE&&
    compare.total_commits===4&&
    compare.commits[0]?.sha===V2_TB01C_B31_SHA&&
    compare.commits[1]?.sha===V2_TB01C_B311_SHA&&
    compare.commits[2]?.sha===V2_TB01C_APP_SHA&&
    Number.isSafeInteger(finalPr.number)&&finalPr.number>940&&
    finalPr.base?.sha===V2_TB01C_APP_SHA&&
    sameMaintenancePaths(finalChanges,V2_TB01C_POLICY_PATHS);
  const anw05aPrefix=anw05aSeed||tb01Seed;
  const exactSeed=seed||anw05aSeed||tb01Seed||tb01Recovery||tb01cRecovery;
  for(let i=0;i<segments.length;i++){
    const s=segments[i],commit=compare.commits[i]?.sha,pr=s?.pr;
    must(SHA.test(commit||"")&&commit!==previous&&s?.previousSha===previous&&
      pr?.merged===true&&typeof pr.merged_at==="string"&&
      pr.merge_commit_sha===commit&&pr.base?.ref==="main"&&
      pr.head?.repo?.full_name==="martinirrgeher-cloud/appbasis"&&
      pr.head?.repo?.owner?.login==="martinirrgeher-cloud"&&
      pr.user?.login==="martinirrgeher-cloud"&&SHA.test(pr.head?.sha||"")&&
      s.verifiedPRGates===true&&s.verifiedReview===true&&
      s.verifiedMainCI===true,
      "maintenance PR identity, ancestry, review or CI invalid");
    const b26=seed&&i===0&&pr.number===V2_MAINTENANCE_B26_PR&&
      pr.head.sha===V2_MAINTENANCE_B26_HEAD&&
      sameMaintenancePaths(s.changes,B26_RETIRED_PATHS);
    // B27 modified the permanent signed-release source policy itself.
    // The exact pre-existing permanent offline source/security workflow
    // must independently have passed on B27's final reviewed PR HEAD.
    const b27=seed&&i===1&&pr.number===V2_MAINTENANCE_B27_PR&&
      pr.head.sha===V2_MAINTENANCE_B27_HEAD&&
      s.verifiedPermanentPolicy===true&&
      sameMaintenancePaths(s.changes,B27_RETIRED_PATHS);
    const b28=anw05aPrefix&&i===0&&pr.number===931&&
      pr.head.sha===V2_ANW05A_B28_HEAD&&
      sameMaintenancePaths(s.changes,B28_RETIRED_PATHS);
    const anw05aApp=anw05aPrefix&&i===1&&pr.number===933&&
      pr.head.sha===V2_ANW05A_APP_HEAD&&
      sameMaintenancePaths(s.changes,ANW05A_APP_PATHS);
    // B29 changed the canonical build workflow, so require K03c's own
    // independent exact-final-HEAD first-attempt dual-target bundle PASS.
    const b29=anw05aPrefix&&i===2&&pr.number===932&&
      pr.head.sha===V2_ANW05A_B29_HEAD&&
      s.verifiedK03cBundle===true&&
      sameMaintenancePaths(s.changes,B29_RETIRED_PATHS);
    // A verified, previously merged protected-policy PR must not be
    // silently replaced by an arbitrary source commit.
    const oldPolicy=tb01Seed&&i===3&&
      pr.number===935&&pr.head.sha===V2_TB01_ANW_POLICY_HEAD&&
      sameMaintenancePaths(s.changes,ANW05A_POLICY_PATHS);
    // B30 removed only twelve pinned obsolete operators/contracts, not a
    // runtime permission or a current Production-only release workflow.
    const b30=(tb01Seed&&i===4||tb01Recovery&&i===0)&&
      pr.number===936&&pr.head.sha===V2_TB01_B30_HEAD&&
      s.verifiedPermanentPolicy===true&&
      sameMaintenancePaths(s.changes,V2_TB01_B30_PATHS);
    // Latest deployable runtime is the independently reviewed TB-01 change.
    const tb01=(tb01Seed&&i===5||tb01Recovery&&i===1)&&
      pr.number===934&&pr.head.sha===V2_TB01_APP_HEAD&&
      s.verifiedK03cBundle===true&&
      sameMaintenancePaths(s.changes,V2_TB01_APP_PATHS);
    // Prior #938 remains an immutable source-policy squash with its own
    // exact PR-HEAD security check, review and successful main CI.
    const tb01Policy=tb01Recovery&&i===2&&
      pr.number===V2_TB01_POLICY_PR&&
      pr.head.sha===V2_TB01_POLICY_HEAD&&
      sameMaintenancePaths(s.changes,V2_TB01_POLICY_PATHS);
    const b31=tb01cRecovery&&i===0&&
      pr.number===937&&pr.head.sha===V2_TB01C_B31_HEAD&&
      sameMaintenancePaths(s.changes,V2_TB01C_B31_PATHS);
    const b311=tb01cRecovery&&i===1&&
      pr.number===941&&pr.head.sha===V2_TB01C_B311_HEAD&&
      sameMaintenancePaths(s.changes,V2_TB01C_B311_PATHS);
    // Historical T50 source policy and canonical dual-bundle are additional
    // immutable prerequisites because #940 changed a retained release test.
    const tb01c=tb01cRecovery&&i===2&&
      pr.number===940&&pr.head.sha===V2_TB01C_APP_HEAD&&
      s.verifiedPermanentPolicy===true&&
      s.verifiedK03cBundle===true&&
      sameMaintenancePaths(s.changes,V2_TB01C_APP_PATHS);
    const ordinary=Array.isArray(s.changes)&&s.changes.length>0&&
      s.changes.length<=25&&s.changes.every(x=>
        ["A","M"].includes(x.status)&&reviewedAppSafePath(x.path)&&
        (/^apps\/ulc-linz\/test\/[a-zA-Z0-9_./-]+\.test\.(?:ts|tsx)$/.test(x.path)||
         /^docs\/ulc-linz\/[a-zA-Z0-9_.-]+\.md$/.test(x.path)))&&
      s.changes.some(x=>x.path.startsWith("apps/ulc-linz/test/"));
    must(b26||b27||b28||anw05aApp||b29||oldPolicy||b30||tb01||tb01Policy||
        b31||b311||tb01c||(!exactSeed&&ordinary),
      "maintenance cannot change workflows, protected tests, policy or runtime");
    previous=commit;
  }
  must(finalChanges.length<=60&&(exactSeed||finalChanges.every(x=>
    ["A","M"].includes(x.status)&&reviewedAppSafePath(x.path))),
    "last PR is not a reviewed safe app update or exact ANW-04 seed");
  if(!exactSeed){
    const risk=classifyReleaseChanges(finalChanges,{
      baseSha:previous,headSha:mainSha,
    }).risk;
    must((risk==="FAST"||risk==="STANDARD")&&
      finalChanges.some(x=>x.status==="M"&&
        /^apps\/ulc-linz\/worker\//.test(x.path)),
      "maintenance must terminate in noncritical deployable app source");
  }
  return Object.freeze({
    version:1,lastLiveSource:baseline.sourceSha,
    sourceCommits:Object.freeze(segments.map(s=>s.pr.merge_commit_sha)),
    latestSource:mainSha,
    sourceMode:seed?"one-time-anw04-v2-maintenance-seed":
      anw05aSeed?"one-time-anw05a-post-cleanup-policy-seed":
      tb01Seed?"one-time-tb01-post-b30-production-admission":
      tb01Recovery?"one-time-tb01-actual-signed-baseline-recovery":
      tb01cRecovery?"one-time-tb01c-pinned-stage-chain-policy-recovery":
      "reviewed-source-only-maintenance-then-app",
    seed:exactSeed,noProviderMutation:true,
  });
}

export function admitV2Release({baseline,mainSha,pr,compare,changes,
  reviews,comments,issueComments,mainCiPassed,recoveryChanges,
  b142Evidence,sourceChainEvidence,maintenanceEvidence}={}){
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
  const b142Recovery=baseline.sourceSha===B142_SIGNED_BASE&&
    compare?.status==="ahead"&&compare.total_commits===2&&
    Array.isArray(compare.commits)&&compare.commits.length===2&&
    compare.commits[0]?.sha===B142_SOURCE_MERGE&&
    compare.commits[1]?.sha===mainSha&&
    pr?.number===B142_RECOVERY_PR&&
    exactPathStatuses(recoveryChanges,B142_RECOVERY_FILES);
  // Three independently reviewed, PINNED source-only squashes may precede
  // one ordinary reviewed next-app PR; all earlier checks and diffs are
  // required, so a failed/skipped or extra commit cannot cross the bridge.
  // B21 is deliberately a separate, one-time pre-provider recovery.
  // Never add protected Worker paths to the general safePath predicate.
  const sourceChain=sourceChainEvidence===undefined?null:
    (sourceChainEvidence.mode==="anw03-post-cleanup-policy-bridge"
      ?verifyAnw03ReviewedProductionBridge
      :sourceChainEvidence.mode==="anw-preprovider-recovery"
        ?verifyB21AnwPreproviderRecovery
        :sourceChainEvidence.mode==="post-b19-checkpoint"
          ?verifyB20PostCleanupSourceChain
          :verifyB18ReviewedSourceChain)({
      baseline,mainSha,compare,
      segments:sourceChainEvidence.segments,
      finalChanges:sourceChainEvidence.finalChanges,
      originalChanges:sourceChainEvidence.originalChanges,
      failedRun:sourceChainEvidence.failedRun,
      failedJobs:sourceChainEvidence.failedJobs,
      reviewedAppSafePath:safePath,
    });
  const maintenance=maintenanceEvidence===undefined?null:
    verifyV2MaintenancePrefix({
      baseline,mainSha,compare,finalPr:pr,
      segments:maintenanceEvidence.segments,
      finalChanges:maintenanceEvidence.finalChanges,
      reviewedAppSafePath:safePath,
    });
  if(maintenance?.sourceMode==="one-time-tb01c-pinned-stage-chain-policy-recovery")
    must(exactPathStatuses(changes,V2_TB01C_NET_PATHS),
      "TB-01C signed baseline-to-main changed paths/statuses do not match exact reviewed history");
  must(oneSquash||b15Recovery||b142Recovery||sourceChain!==null||maintenance!==null,
    "exact one squash since signed Production or reviewed source-only maintenance prefix required");
  must(pr&&Number.isSafeInteger(pr.number)&&pr.number>0&&
    pr.merged===true&&typeof pr.merged_at==="string"&&
    pr.merge_commit_sha===mainSha&&pr.base?.ref==="main"&&
    SHA.test(pr.head?.sha||"")&&
    pr.user?.login==="martinirrgeher-cloud"&&mainCiPassed===true,
    "merged single-source PR and complete main CI required");
  if(sourceChainEvidence?.mode==="anw03-post-cleanup-policy-bridge"){
    must(pr.number>926&&pr.base?.sha===
      "d5a460cfea56c89808c8b619255b33f3f1553a3e",
      "ANW-03 policy PR must be the one reviewed successor of #926");
  }
  must(reviewOk({pr,reviews,comments,issueComments}),
    "missing independent review of exact merged PR head");
  if(b142Recovery){
    const evidence=b142Evidence;
    const original=evidence?.originalPr;
    must(original?.number===914&&original.merged===true&&
      original.merge_commit_sha===B142_SOURCE_MERGE&&
      original.head?.sha===B142_REVIEW_HEAD&&
      original.base?.ref==="main"&&
      original.user?.login==="martinirrgeher-cloud"&&
      evidence.originalCiVerified===true,
      "B14.2 original PR #914 and full reviewed CI evidence required");
    must(reviewOk({pr:original,reviews:evidence.reviews,
      comments:evidence.comments,issueComments:evidence.issueComments}),
      "B14.2 original final-head independent review missing");
    const run=evidence.failedRun;
    const jobs=evidence.failedJobs?.jobs;
    must(run?.id===B142_FAILED_RUN_ID&&
      run.head_sha===B142_SOURCE_MERGE&&run.head_branch==="main"&&
      run.event==="workflow_dispatch"&&run.run_attempt===1&&
      run.status==="completed"&&run.conclusion==="failure"&&
      Array.isArray(jobs)&&jobs.length===1&&
      jobs[0]?.run_id===B142_FAILED_RUN_ID&&
      jobs[0]?.conclusion==="failure"&&
      Array.isArray(jobs[0]?.steps),
      "B14.2 signed first-attempt failed run evidence unavailable");
    const steps=jobs[0].steps;
    const resultFor=fragment=>{
      const hits=steps.filter(s=>typeof s.name==="string"&&
        s.name.includes(fragment));
      return hits.length===1?hits[0].conclusion:null;
    };
    must(resultFor("Offline Admission, source pins")==="success"&&
      resultFor("READ-ONLY live Production latest signed")==="failure"&&
      resultFor("OFFLINE build reviewed permanent")==="skipped"&&
      resultFor("Upload single NEW Production Worker")==="skipped"&&
      resultFor("Immutable pre-deploy source/live fence")==="skipped"&&
      resultFor("Sign independent Permanent Production-only LIVE receipt")==="skipped",
      "B14.2 failed run did not stop strictly before all provider writes");
  }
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
  must(!b142Recovery||
    exactPathStatuses(changes,[...B142_ORIGINAL_FILES,...B142_RECOVERY_FILES]
      .sort((a,b)=>a.path.localeCompare(b.path))),
    "B14.2 recovery changes must match exactly 11 reviewed files and four corrective files");
  // B16 Welle 1: the already signed B14.2 source, exactly PR #915 and
  // exactly two disabled K04 workflows + four reviewed proof files.
  // Never authorize a generic workflow or security code deletion.
  const b16Retirement=!bootstrap&&!b142Recovery&&
    baseline.sourceSha===B16_SIGNED_BASE&&
    exactB16Retirement(pr,changes);
  if(!bootstrap&&!b142Recovery&&!b16Retirement&&!sourceChain&&!maintenance){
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
  must(!b142Recovery||risk==="CRITICAL",
    "B14.2 recovery remains CRITICAL and never downgrades protected paths");
  must(!b16Retirement||risk==="CRITICAL",
    "B16 workflow retirement must remain security-critical");
  must(!sourceChain||risk==="CRITICAL",
    "reviewed source chain cannot downclassify protected historical changes");
  must(!maintenance||(!maintenance.seed||risk==="CRITICAL"),
    "one-time protected policy seed remains security-critical");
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
      b142Recovery?"one-time-reviewed-b14-2-preprovider-recovery":
      bootstrap?"one-time-reviewed-v2-bootstrap":
      b16Retirement?"one-time-reviewed-b16-retirement":
      sourceChain?sourceChain.sourceMode:
      maintenance?maintenance.sourceMode:"reviewed-app-only",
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
  // Run.pull_requests is mutable and can become [] AFTER squash merge.
  // Independently identify exactly ONE historical PR that owned this
  // repository/branch/SHA at the moment this particular run was created.
  // Do not separately search for the number in the full inventory: the
  // numbered PR must itself be the unique eligible historical candidate.
  const atRun=Date.parse(run?.created_at||"");
  const historic=Array.isArray(branchPrs)&&branchPrs.length>0&&
    branchPrs.length<100
    ?branchPrs.filter(candidate=>
      candidate.head?.ref===pr.head.ref&&
      candidate.head?.sha===pr.head.sha&&
      candidate.head?.repo?.full_name==="martinirrgeher-cloud/appbasis"&&
      candidate.head?.repo?.owner?.login==="martinirrgeher-cloud"&&
      candidate.base?.ref==="main"&&
      Number.isFinite(Date.parse(candidate.created_at||""))&&
      Date.parse(candidate.created_at)<=atRun&&
      (candidate.closed_at===null||
        (Number.isFinite(Date.parse(candidate.closed_at||""))&&
          Date.parse(candidate.closed_at)>=atRun)))
    :[];
  const linkedToExactPr=historic.length===1&&
    historic[0]?.number===pr.number&&
    historic[0]?.created_at===pr.created_at;
  must(run?.event==="pull_request"&&
    run.path===cfg.path&&run.head_sha===pr.head.sha&&
    run.head_branch===pr.head.ref&&
    run.status==="completed"&&run.conclusion==="success"&&
    run.run_attempt===1&&Number.isSafeInteger(run.id)&&run.id>0&&
    Array.isArray(run.pull_requests)&&
    (run.pull_requests.length===1
      ? run.pull_requests[0]?.number===pr.number&&
        run.pull_requests[0]?.head?.sha===pr.head.sha
      : run.pull_requests.length===0&&
        pr.merged===true&&
        Number.isFinite(atRun)&&
        Number.isFinite(Date.parse(pr.created_at||""))&&
        Number.isFinite(Date.parse(pr.merged_at||""))&&
        Date.parse(pr.created_at)<=atRun&&
        atRun<Date.parse(pr.merged_at)&&
        linkedToExactPr),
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
// Export the same independent review contract for each historical source-only
// PR; the protected release runner always reads the actual GitHub evidence.
export const verifyV2SourceChainReview=evidence=>reviewOk(evidence);
export function verifyV2PRGates({pr,checks,requirePolicy,branchPrs}={}){
  must(pr&&SHA.test(pr.head?.sha||"")&&
    typeof pr.head.ref==="string"&&pr.head.ref.length>0&&
    checks&&typeof checks==="object"&&
    typeof requirePolicy==="boolean",
    "PR evidence or policy applicability missing");
  verifyV2Run({pr,kind:"ci",required:true,branchPrs,...checks.ci});
  verifyV2Run({pr,kind:"risk",required:true,branchPrs,...checks.risk});
  verifyV2Run({pr,kind:"policy",required:requirePolicy||pr.number===915,
    branchPrs,...checks.policy});
  return true;
}
