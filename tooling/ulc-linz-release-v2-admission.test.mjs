import test from "node:test";
import "./ulc-linz-v2-source-chain.test.mjs";
// B25 P2 recovery: the surviving T10 negative lifecycle suite must execute
// in the existing protected release policy test command, not remain orphaned.
import "./ulc-linz-scoped-production-lifecycle.test.mjs";
import * as chainFixture from "./ulc-linz-v2-source-chain.mjs";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {admitV2Release,verifyV2PRGates,V2_BOOTSTRAP_BASE,V2_BOOTSTRAP_FILES,
  V2_BOOTSTRAP_MERGE_SHA,V2_BOOTSTRAP_RECOVERY_FILES,
  B142_SIGNED_BASE,B142_SOURCE_MERGE,B142_REVIEW_HEAD,
  B142_RECOVERY_PR,B142_FAILED_RUN_ID,B142_ORIGINAL_FILES,
  B142_RECOVERY_FILES,B16_SIGNED_BASE,B16_RETIRED_SOURCE_FILES,
  verifyV2MaintenancePrefix,V2_MAINTENANCE_SEED_BASE,
  V2_MAINTENANCE_B26_SHA,V2_MAINTENANCE_B26_HEAD,
  V2_MAINTENANCE_B27_SHA,V2_MAINTENANCE_B27_HEAD,
  V2_ANW05A_SIGNED_BASE,V2_ANW05A_B28_SHA,V2_ANW05A_B28_HEAD,
  V2_ANW05A_APP_SHA,V2_ANW05A_APP_HEAD,
  V2_ANW05A_B29_SHA,V2_ANW05A_B29_HEAD,V2_ANW05A_POLICY_PR,
  V2_TB01_POLICY_PR,V2_TB01_ANW_POLICY_SHA,V2_TB01_ANW_POLICY_HEAD,
  V2_TB01_B30_SHA,V2_TB01_B30_HEAD,V2_TB01_APP_SHA,V2_TB01_APP_HEAD,
  V2_TB01_B30_PATHS,V2_TB01_APP_PATHS,V2_TB01_POLICY_PATHS,
  V2_TB01_RECOVERY_PR,V2_TB01_POLICY_SHA,V2_TB01_POLICY_HEAD,
  V2_TB01_RECOVERY_PATHS,
  V2_TB01C_SIGNED_BASE,V2_TB01C_B31_SHA,V2_TB01C_B31_HEAD,
  V2_TB01C_B311_SHA,V2_TB01C_B311_HEAD,
  V2_TB01C_APP_SHA,V2_TB01C_APP_HEAD,
  V2_TB01C_B31_PATHS,V2_TB01C_B311_PATHS,
  V2_TB01C_APP_PATHS,V2_TB01C_POLICY_PATHS,V2_TB01C_NET_PATHS} from
  "./ulc-linz-release-v2-admission.mjs";

const SHA="b".repeat(40),HEAD="d".repeat(40),PREVIOUS="a".repeat(40);
const VERSION="11111111-2222-4333-8444-555555555555";
const baseline={sourceSha:V2_BOOTSTRAP_BASE,
  productionVersion:VERSION,deploymentReceiptId:8500628294,
  runId:49014600557,environment:"ulc-linz-production-only-evidence"};
const pr={number:912,merged:true,merged_at:"2026-12-12T20:00:00Z",
  merge_commit_sha:SHA,base:{ref:"main"},head:{sha:HEAD},
  user:{login:"martinirrgeher-cloud"}};
const compare={status:"ahead",total_commits:1,commits:[{sha:SHA}]};
const reviews=[];
const summary=commit=>({
  user:{login:"chatgpt-codex-connector[bot]"},
  body:"<!-- codex-review-state:v1 "+
    JSON.stringify({code_review:{commit_sha:commit,status:"completed",
      has_any_findings:false,has_unresolved_findings:false}})+" -->",
});
const issueComments=[summary(HEAD)];
const bootstrapChanges=V2_BOOTSTRAP_FILES.map(path=>({
  path,status:path.includes("release-v2-admission")||
    path.includes("B15-")?"A":"M",
}));
const good={baseline,mainSha:SHA,pr,compare,changes:bootstrapChanges,
  reviews,comments:[],issueComments,mainCiPassed:true};
const fail=x=>assert.throws(()=>admitV2Release(x),/ULC RELEASE V2 STOP/);

// Maintenance-prefix contracts are evidence-only. The runner must obtain
// these booleans from actual GitHub PR/CI/main logs and strict git parentage.
const B26_CHANGES=[
  {status:"M",path:".github/workflows/ci.yml"},
  {status:"D",path:".github/workflows/ulc-linz-t26-t23-baseline-readonly.yml"},
  {status:"M",path:"tooling/ulc-linz-retired-oneoff-production-releases.test.mjs"},
  {status:"D",path:"tooling/ulc-linz-t26-t23-baseline-workflow.test.mjs"},
];
const B27_CHANGES=[
  {status:"M",path:".github/workflows/ci.yml"},
  {status:"M",path:".github/workflows/ulc-linz-permanent-release-source-policy.yml"},
  {status:"D",path:".github/workflows/ulc-linz-t54-production-readiness.yml"},
  {status:"D",path:".github/workflows/ulc-linz-t54-stage-readiness.yml"},
  {status:"A",path:"docs/ulc-linz/B27-T54-READINESS-RETIREMENT.md"},
  {status:"M",path:"package.json"},
  {status:"M",path:"tooling/ulc-linz-retired-oneoff-production-releases.test.mjs"},
  {status:"M",path:"tooling/ulc-linz-t54-production-readiness.test.mjs"},
  {status:"D",path:"tooling/ulc-linz-t54-stage-readiness.mjs"},
  {status:"D",path:"tooling/ulc-linz-t54-stage-readiness.test.mjs"},
];
const ANW04_SEED_CHANGES=[
  {status:"M",path:"apps/ulc-linz/test/anw03-attendance-requests.test.ts"},
  {status:"M",path:"apps/ulc-linz/worker/u12-ui.ts"},
  {status:"M",path:"tooling/ulc-linz-production-only-release.mjs"},
  {status:"M",path:"tooling/ulc-linz-release-v2-admission.mjs"},
  {status:"M",path:"tooling/ulc-linz-release-v2-admission.test.mjs"},
];
const maintenancePr=(number,commit,head)=>({
  number,merged:true,merged_at:"2026-12-13T10:57:50Z",
  merge_commit_sha:commit,base:{ref:"main"},
  head:{sha:head,repo:{full_name:"martinirrgeher-cloud/appbasis",
    owner:{login:"martinirrgeher-cloud"}}},
  user:{login:"martinirrgeher-cloud"},
});
const b26Pr=maintenancePr(927,V2_MAINTENANCE_B26_SHA,V2_MAINTENANCE_B26_HEAD);
const b26Segment={
  pr:b26Pr,previousSha:V2_MAINTENANCE_SEED_BASE,
  changes:B26_CHANGES,
  verifiedPRGates:true,verifiedReview:true,verifiedMainCI:true,
};
const b27Pr=maintenancePr(930,V2_MAINTENANCE_B27_SHA,V2_MAINTENANCE_B27_HEAD);
const b27Segment={
  pr:b27Pr,previousSha:V2_MAINTENANCE_B26_SHA,
  changes:B27_CHANGES,
  verifiedPRGates:true,verifiedReview:true,verifiedMainCI:true,
  verifiedPermanentPolicy:true,
};
const seededPr={
  ...pr,number:929,merged_at:"2026-12-13T12:00:00Z",
};
const seededCompare={status:"ahead",total_commits:3,
  commits:[
    {sha:V2_MAINTENANCE_B26_SHA},
    {sha:V2_MAINTENANCE_B27_SHA},
    {sha:SHA},
  ]};
const seededGood={...good,
  baseline:{...baseline,sourceSha:V2_MAINTENANCE_SEED_BASE},
  pr:seededPr,compare:seededCompare,
  changes:[...B26_CHANGES,
    ...B27_CHANGES.filter(x=>!B26_CHANGES.some(y=>y.path===x.path)),
    ...ANW04_SEED_CHANGES],
  maintenanceEvidence:{
    segments:[b26Segment,b27Segment],finalChanges:ANW04_SEED_CHANGES,
  },
};
test("ANW-04 admits only exact B26+B27 + #929 policy seed, keeps cumulative risk CRITICAL",()=>{
  const plan=admitV2Release(seededGood);
  assert.equal(plan.sourceMode,"one-time-anw04-v2-maintenance-seed");
  assert.equal(plan.risk,"CRITICAL");
  assert.equal(plan.sourceDiffPaths.length,17);
  fail({...seededGood,maintenanceEvidence:undefined});
  fail({...seededGood,compare:{...seededCompare,total_commits:4}});
  fail({...seededGood,pr:{...seededPr,number:930}});
  fail({...seededGood,baseline:{...baseline,sourceSha:PREVIOUS}});
  fail({...seededGood,maintenanceEvidence:{...seededGood.maintenanceEvidence,
    finalChanges:ANW04_SEED_CHANGES.slice(1)}});
  fail({...seededGood,maintenanceEvidence:{...seededGood.maintenanceEvidence,
    finalChanges:[...ANW04_SEED_CHANGES,
      {status:"M",path:"apps/ulc-linz/worker/authorization.ts"}]}});
  fail({...seededGood,maintenanceEvidence:{segments:[{
    ...b26Segment,verifiedReview:false},b27Segment],finalChanges:ANW04_SEED_CHANGES}});
  fail({...seededGood,maintenanceEvidence:{segments:[{
    ...b26Segment,verifiedPRGates:false},b27Segment],finalChanges:ANW04_SEED_CHANGES}});
  fail({...seededGood,maintenanceEvidence:{segments:[{
    ...b26Segment,verifiedMainCI:false},b27Segment],finalChanges:ANW04_SEED_CHANGES}});
  fail({...seededGood,maintenanceEvidence:{segments:[{
    ...b26Segment,previousSha:PREVIOUS},b27Segment],finalChanges:ANW04_SEED_CHANGES}});
  fail({...seededGood,maintenanceEvidence:{segments:[{
    ...b26Segment,pr:{...b26Pr,head:{...b26Pr.head,sha:HEAD}}},b27Segment],
    finalChanges:ANW04_SEED_CHANGES}});
  fail({...seededGood,maintenanceEvidence:{segments:[{
    ...b26Segment,changes:B26_CHANGES.map((x,i)=>i===1?{
      ...x,path:".github/workflows/ulc-linz-production-only-release.yml"}:x)},b27Segment],
    finalChanges:ANW04_SEED_CHANGES}});
  for(const bad of [
    {...b27Segment,verifiedReview:false},
    {...b27Segment,verifiedPRGates:false},
    {...b27Segment,verifiedMainCI:false},
    {...b27Segment,verifiedPermanentPolicy:false},
    {...b27Segment,previousSha:PREVIOUS},
    {...b27Segment,pr:{...b27Pr,head:{...b27Pr.head,sha:PREVIOUS}}},
    {...b27Segment,changes:B27_CHANGES.filter(x=>x.path!=="package.json")},
    {...b27Segment,changes:B27_CHANGES.map((x,i)=>i===1?{
      ...x,path:".github/workflows/ulc-linz-production-only-release.yml"}:x)},
    {...b27Segment,changes:B27_CHANGES.map((x,i)=>i===0?{
      ...x,status:"D"}:x)},
  ]){
    fail({...seededGood,maintenanceEvidence:{
      segments:[b26Segment,bad],finalChanges:ANW04_SEED_CHANGES,
    }});
  }
  fail({...seededGood,maintenanceEvidence:{
    segments:[b27Segment,b26Segment],finalChanges:ANW04_SEED_CHANGES,
  }});
  fail({...seededGood,mainCiPassed:false});
  fail({...seededGood,issueComments:[summary(PREVIOUS)]});
});
// ANW-05A: each historical source-only/Stage retirement has a frozen,
 // independently verified PR final HEAD, one linear squash and exact paths.
const B28_CHANGES=[
  {status:"D",path:".github/workflows/ulc-linz-t54-stage-exact-rollback.yml"},
  {status:"D",path:".github/workflows/ulc-linz-t54-stage-guard-recovery-source-policy.yml"},
  {status:"D",path:".github/workflows/ulc-linz-t54-stage-guard-recovery.yml"},
  {status:"D",path:".github/workflows/ulc-linz-t54-stage-rollback-source-policy.yml"},
  {status:"A",path:"docs/ulc-linz/B28-T54-INCIDENT-RECOVERY-RETIREMENT.md"},
  {status:"M",path:"tooling/ulc-linz-retired-oneoff-production-releases.test.mjs"},
  {status:"D",path:"tooling/ulc-linz-t54-stage-exact-rollback.mjs"},
  {status:"D",path:"tooling/ulc-linz-t54-stage-exact-rollback.test.mjs"},
  {status:"D",path:"tooling/ulc-linz-t54-stage-guard-recovery.mjs"},
  {status:"D",path:"tooling/ulc-linz-t54-stage-guard-recovery.test.mjs"},
];
const ANW05A_APP_CHANGES=[
  {status:"A",path:"apps/ulc-linz/test/anw05a-kids-one-snapshot.test.ts"},
  {status:"M",path:"apps/ulc-linz/test/youth-attendance-parity.test.ts"},
  {status:"M",path:"apps/ulc-linz/worker/index.ts"},
  {status:"M",path:"apps/ulc-linz/worker/youth-area-service.ts"},
];
const B29_CHANGES=[
  {status:"M",path:".github/workflows/ulc-linz-k03c-canonical-build.yml"},
  {status:"D",path:".github/workflows/ulc-linz-k04-canonical-stage-recovery.yml"},
  {status:"D",path:".github/workflows/ulc-linz-k04-canonical-stage-release.yml"},
  {status:"D",path:".github/workflows/ulc-linz-k04-stage-fix-release.yml"},
  {status:"D",path:".github/workflows/ulc-linz-k04-stage-fix-source-policy.yml"},
  {status:"A",path:"docs/ulc-linz/B29-K04-STAGE-INCIDENT-RETIREMENT.md"},
  {status:"D",path:"tooling/ulc-linz-k04-canonical-stage-recovery.test.mjs"},
  {status:"D",path:"tooling/ulc-linz-k04-canonical-stage-release.test.mjs"},
  {status:"D",path:"tooling/ulc-linz-k04-stage-fix-contract.test.mjs"},
  {status:"D",path:"tooling/ulc-linz-k04-stage-fix-release.mjs"},
  {status:"D",path:"tooling/ulc-linz-k04-stage-fix-workflow.test.mjs"},
  {status:"M",path:"tooling/ulc-linz-retired-oneoff-production-releases.test.mjs"},
];
const ANW05A_POLICY_CHANGES=[
  {status:"A",path:"docs/ulc-linz/ANW-05A-PRODUCTION-ADMISSION.md"},
  {status:"M",path:"tooling/ulc-linz-production-only-release.mjs"},
  {status:"M",path:"tooling/ulc-linz-release-v2-admission.mjs"},
  {status:"M",path:"tooling/ulc-linz-release-v2-admission.test.mjs"},
];
const b28Pr=maintenancePr(931,V2_ANW05A_B28_SHA,V2_ANW05A_B28_HEAD);
const anw05aPr=maintenancePr(933,V2_ANW05A_APP_SHA,V2_ANW05A_APP_HEAD);
const b29Pr=maintenancePr(932,V2_ANW05A_B29_SHA,V2_ANW05A_B29_HEAD);
const b28Segment={
  pr:b28Pr,previousSha:V2_ANW05A_SIGNED_BASE,changes:B28_CHANGES,
  verifiedPRGates:true,verifiedReview:true,verifiedMainCI:true,
};
const anw05aSegment={
  pr:anw05aPr,previousSha:V2_ANW05A_B28_SHA,changes:ANW05A_APP_CHANGES,
  verifiedPRGates:true,verifiedReview:true,verifiedMainCI:true,
};
const b29Segment={
  pr:b29Pr,previousSha:V2_ANW05A_APP_SHA,changes:B29_CHANGES,
  verifiedPRGates:true,verifiedReview:true,verifiedMainCI:true,
  verifiedK03cBundle:true,
};
const anw05aFinalPr={
  ...pr,number:V2_ANW05A_POLICY_PR,
  merged_at:"2026-12-13T14:00:00Z",
};
const anw05aCompare={
  status:"ahead",total_commits:4,
  commits:[
    {sha:V2_ANW05A_B28_SHA},{sha:V2_ANW05A_APP_SHA},
    {sha:V2_ANW05A_B29_SHA},{sha:SHA},
  ],
};
const anw05aSeedGood={...good,
  baseline:{...baseline,sourceSha:V2_ANW05A_SIGNED_BASE},
  pr:anw05aFinalPr,compare:anw05aCompare,
  changes:[
    ...B28_CHANGES,...ANW05A_APP_CHANGES,
    ...B29_CHANGES.filter(x=>!B28_CHANGES.some(y=>y.path===x.path)),
    ...ANW05A_POLICY_CHANGES,
  ],
  maintenanceEvidence:{
    segments:[b28Segment,anw05aSegment,b29Segment],
    finalChanges:ANW05A_POLICY_CHANGES,
  },
};
test("ANW-05A: exactly B28 → app #933 → B29 → policy #935 is one-time CRITICAL",()=>{
  const plan=admitV2Release(anw05aSeedGood);
  assert.equal(plan.sourceMode,"one-time-anw05a-post-cleanup-policy-seed");
  assert.equal(plan.risk,"CRITICAL");
  assert.equal(plan.sourceDiffPaths.length,29);
  fail({...anw05aSeedGood,maintenanceEvidence:undefined});
  fail({...anw05aSeedGood,baseline:{...baseline,sourceSha:V2_MAINTENANCE_SEED_BASE}});
  fail({...anw05aSeedGood,mainCiPassed:false});
  fail({...anw05aSeedGood,issueComments:[summary(PREVIOUS)]});
  fail({...anw05aSeedGood,compare:{...anw05aCompare,total_commits:5}});
  fail({...anw05aSeedGood,compare:{...anw05aCompare,commits:[
    {sha:V2_ANW05A_APP_SHA},{sha:V2_ANW05A_B28_SHA},
    {sha:V2_ANW05A_B29_SHA},{sha:SHA},
  ]}});
  fail({...anw05aSeedGood,compare:{...anw05aCompare,commits:[
    {sha:V2_ANW05A_B28_SHA},{sha:V2_ANW05A_APP_SHA},
    {sha:PREVIOUS},{sha:SHA},
  ]}});
  fail({...anw05aSeedGood,pr:{...anw05aFinalPr,number:V2_ANW05A_POLICY_PR+1}});
  for(const mutated of [
    ANW05A_POLICY_CHANGES.slice(1),
    [...ANW05A_POLICY_CHANGES,{status:"M",path:".github/workflows/ci.yml"}],
    ANW05A_POLICY_CHANGES.map((x,i)=>i===0?{...x,status:"D"}:x),
    ANW05A_POLICY_CHANGES.map((x,i)=>i===1?{...x,path:"apps/ulc-linz/worker/authorization.ts"}:x),
  ])fail({...anw05aSeedGood,maintenanceEvidence:{
    segments:[b28Segment,anw05aSegment,b29Segment],finalChanges:mutated,
  }});
  for(const [index,alter] of [
    [0,{...b28Segment,verifiedReview:false}],
    [0,{...b28Segment,verifiedPRGates:false}],
    [0,{...b28Segment,verifiedMainCI:false}],
    [0,{...b28Segment,previousSha:PREVIOUS}],
    [0,{...b28Segment,pr:{...b28Pr,head:{...b28Pr.head,sha:HEAD}}}],
    [0,{...b28Segment,changes:B28_CHANGES.slice(1)}],
    [0,{...b28Segment,changes:B28_CHANGES.map((x,i)=>
      i===0?{...x,path:".github/workflows/ulc-linz-production-only-release.yml"}:x)}],
    [1,{...anw05aSegment,verifiedReview:false}],
    [1,{...anw05aSegment,verifiedPRGates:false}],
    [1,{...anw05aSegment,verifiedMainCI:false}],
    [1,{...anw05aSegment,previousSha:PREVIOUS}],
    [1,{...anw05aSegment,pr:{...anw05aPr,head:{...anw05aPr.head,sha:HEAD}}}],
    [1,{...anw05aSegment,changes:ANW05A_APP_CHANGES.slice(1)}],
    [1,{...anw05aSegment,changes:[...ANW05A_APP_CHANGES,
      {status:"M",path:"apps/ulc-linz/worker/authorization.ts"}]}],
    [2,{...b29Segment,verifiedReview:false}],
    [2,{...b29Segment,verifiedPRGates:false}],
    [2,{...b29Segment,verifiedMainCI:false}],
    [2,{...b29Segment,verifiedK03cBundle:false}],
    [2,{...b29Segment,previousSha:PREVIOUS}],
    [2,{...b29Segment,pr:{...b29Pr,head:{...b29Pr.head,sha:HEAD}}}],
    [2,{...b29Segment,changes:B29_CHANGES.slice(1)}],
    [2,{...b29Segment,changes:B29_CHANGES.map((x,i)=>
      i===0?{...x,status:"D"}:x)}],
  ]){
    const changed=[b28Segment,anw05aSegment,b29Segment];
    changed[index]=alter;
    fail({...anw05aSeedGood,maintenanceEvidence:{
      segments:changed,finalChanges:ANW05A_POLICY_CHANGES,
    }});
  }
  fail({...anw05aSeedGood,maintenanceEvidence:{
    segments:[anw05aSegment,b28Segment,b29Segment],
    finalChanges:ANW05A_POLICY_CHANGES,
  }});
});

test("TB-01 Production-only: six exact reviewed source squashes plus separate policy, with fail-closed negatives",()=>{
  const paths=pairs=>pairs.map(([status,path])=>({status,path}));
  const policy935=maintenancePr(935,V2_TB01_ANW_POLICY_SHA,V2_TB01_ANW_POLICY_HEAD);
  const b30=maintenancePr(936,V2_TB01_B30_SHA,V2_TB01_B30_HEAD);
  const tb01=maintenancePr(934,V2_TB01_APP_SHA,V2_TB01_APP_HEAD);
  const policy935Segment={
    pr:policy935,previousSha:V2_ANW05A_B29_SHA,
    changes:ANW05A_POLICY_CHANGES,
    verifiedPRGates:true,verifiedReview:true,verifiedMainCI:true,
  };
  const b30Segment={
    pr:b30,previousSha:V2_TB01_ANW_POLICY_SHA,
    changes:paths(V2_TB01_B30_PATHS),
    verifiedPRGates:true,verifiedReview:true,verifiedMainCI:true,
    verifiedPermanentPolicy:true,
  };
  const tb01Segment={
    pr:tb01,previousSha:V2_TB01_B30_SHA,
    changes:paths(V2_TB01_APP_PATHS),
    verifiedPRGates:true,verifiedReview:true,verifiedMainCI:true,
    verifiedK03cBundle:true,
  };
  const segments=[b28Segment,anw05aSegment,b29Segment,
    policy935Segment,b30Segment,tb01Segment];
  const finalChanges=paths(V2_TB01_POLICY_PATHS);
  const allChanges=[...B28_CHANGES,...ANW05A_APP_CHANGES,
    ...B29_CHANGES,...ANW05A_POLICY_CHANGES,...paths(V2_TB01_B30_PATHS),
    ...paths(V2_TB01_APP_PATHS),...finalChanges];
  const uniqueChanges=[...new Map(allChanges.map(x=>[x.path,x])).values()];
  const expectedCommits=[V2_ANW05A_B28_SHA,V2_ANW05A_APP_SHA,
    V2_ANW05A_B29_SHA,V2_TB01_ANW_POLICY_SHA,V2_TB01_B30_SHA,
    V2_TB01_APP_SHA,SHA];
  const source={...anw05aSeedGood,
    pr:{...anw05aFinalPr,number:V2_TB01_POLICY_PR},
    compare:{status:"ahead",total_commits:7,
      commits:expectedCommits.map(sha=>({sha}))},
    changes:uniqueChanges,
    maintenanceEvidence:{segments,finalChanges},
  };
  const result=admitV2Release(source);
  assert.equal(result.sourceMode,"one-time-tb01-post-b30-production-admission");
  assert.equal(result.risk,"CRITICAL");
  assert.equal(result.sourceDiffPaths.length,uniqueChanges.length);
  fail({...source,mainCiPassed:false});
  fail({...source,issueComments:[summary(PREVIOUS)]});
  fail({...source,pr:{...source.pr,number:V2_TB01_POLICY_PR+1}});
  fail({...source,compare:{...source.compare,total_commits:6}});
  fail({...source,compare:{...source.compare,
    commits:expectedCommits.map((sha,i)=>({sha:i===4?PREVIOUS:sha}))}});
  fail({...source,maintenanceEvidence:undefined});
  fail({...source,maintenanceEvidence:{segments:segments.slice(1),finalChanges}});
  for(const [index,alter] of [
    [3,{...policy935Segment,verifiedReview:false}],
    [3,{...policy935Segment,pr:{...policy935,head:{...policy935.head,sha:HEAD}}}],
    [3,{...policy935Segment,changes:ANW05A_POLICY_CHANGES.slice(1)}],
    [4,{...b30Segment,verifiedPermanentPolicy:false}],
    [4,{...b30Segment,changes:paths(V2_TB01_B30_PATHS).slice(1)}],
    [4,{...b30Segment,changes:paths(V2_TB01_B30_PATHS).map((x,i)=>
      i===0?{...x,path:".github/workflows/ulc-linz-production-only-release.yml"}:x)}],
    [5,{...tb01Segment,verifiedK03cBundle:false}],
    [5,{...tb01Segment,changes:paths(V2_TB01_APP_PATHS).slice(1)}],
    [5,{...tb01Segment,verifiedMainCI:false}],
    [5,{...tb01Segment,pr:{...tb01,head:{...tb01.head,sha:HEAD}}}],
  ]){
    const changed=[...segments];
    changed[index]=alter;
    fail({...source,maintenanceEvidence:{segments:changed,finalChanges}});
  }
  for(const mutated of [
    finalChanges.slice(1),
    [...finalChanges,{status:"M",path:".github/workflows/ci.yml"}],
    finalChanges.map((x,i)=>i===0?{...x,status:"D"}:x),
  ])fail({...source,maintenanceEvidence:{segments,finalChanges:mutated}});
});


test("TB-01 pre-provider STOP: admit only B30/TB-01/#938 plus exact #939 from ACTUAL signed #935",()=>{
  const paths=pairs=>pairs.map(([status,path])=>({status,path}));
  const b30=maintenancePr(936,V2_TB01_B30_SHA,V2_TB01_B30_HEAD);
  const tb01=maintenancePr(934,V2_TB01_APP_SHA,V2_TB01_APP_HEAD);
  const policy938=maintenancePr(938,V2_TB01_POLICY_SHA,V2_TB01_POLICY_HEAD);
  const b30Segment={
    pr:b30,previousSha:V2_TB01_ANW_POLICY_SHA,
    changes:paths(V2_TB01_B30_PATHS),
    verifiedPRGates:true,verifiedReview:true,verifiedMainCI:true,
    verifiedPermanentPolicy:true,
  };
  const tb01Segment={
    pr:tb01,previousSha:V2_TB01_B30_SHA,
    changes:paths(V2_TB01_APP_PATHS),
    verifiedPRGates:true,verifiedReview:true,verifiedMainCI:true,
    verifiedK03cBundle:true,
  };
  const policySegment={
    pr:policy938,previousSha:V2_TB01_APP_SHA,
    changes:paths(V2_TB01_POLICY_PATHS),
    verifiedPRGates:true,verifiedReview:true,verifiedMainCI:true,
  };
  const segments=[b30Segment,tb01Segment,policySegment];
  const finalChanges=paths(V2_TB01_RECOVERY_PATHS);
  const allChanges=[...paths(V2_TB01_B30_PATHS),
    ...paths(V2_TB01_APP_PATHS),...paths(V2_TB01_POLICY_PATHS),...finalChanges];
  const changes=[...new Map(allChanges.map(x=>[x.path,x])).values()];
  const expectedCommits=[V2_TB01_B30_SHA,V2_TB01_APP_SHA,V2_TB01_POLICY_SHA,SHA];
  const input={...good,
    baseline:{...baseline,sourceSha:V2_TB01_ANW_POLICY_SHA},
    pr:{...pr,number:V2_TB01_RECOVERY_PR},
    compare:{status:"ahead",total_commits:4,commits:expectedCommits.map(sha=>({sha}))},
    changes,maintenanceEvidence:{segments,finalChanges},
  };
  const plan=admitV2Release(input);
  assert.equal(plan.sourceMode,"one-time-tb01-actual-signed-baseline-recovery");
  assert.equal(plan.risk,"CRITICAL");
  assert.equal(plan.sourceDiffPaths.length,changes.length);
  fail({...input,baseline:{...input.baseline,sourceSha:V2_ANW05A_SIGNED_BASE}});
  fail({...input,baseline:{...input.baseline,sourceSha:PREVIOUS}});
  fail({...input,mainCiPassed:false});
  fail({...input,issueComments:[summary(PREVIOUS)]});
  fail({...input,pr:{...input.pr,number:V2_TB01_RECOVERY_PR+1}});
  fail({...input,compare:{...input.compare,total_commits:5}});
  fail({...input,compare:{...input.compare,commits:[
    {sha:V2_TB01_APP_SHA},{sha:V2_TB01_B30_SHA},
    {sha:V2_TB01_POLICY_SHA},{sha:SHA},
  ]}});
  fail({...input,compare:{...input.compare,commits:[
    {sha:V2_TB01_B30_SHA},{sha:V2_TB01_APP_SHA},{sha:PREVIOUS},{sha:SHA},
  ]}});
  fail({...input,maintenanceEvidence:undefined});
  fail({...input,maintenanceEvidence:{segments:segments.slice(1),finalChanges}});
  for(const [index,alter] of [
    [0,{...b30Segment,verifiedPRGates:false}],
    [0,{...b30Segment,verifiedPermanentPolicy:false}],
    [0,{...b30Segment,changes:paths(V2_TB01_B30_PATHS).slice(1)}],
    [0,{...b30Segment,pr:{...b30,head:{...b30.head,sha:HEAD}}}],
    [1,{...tb01Segment,verifiedReview:false}],
    [1,{...tb01Segment,verifiedK03cBundle:false}],
    [1,{...tb01Segment,changes:paths(V2_TB01_APP_PATHS).slice(1)}],
    [1,{...tb01Segment,verifiedMainCI:false}],
    [2,{...policySegment,verifiedPRGates:false}],
    [2,{...policySegment,pr:{...policy938,head:{...policy938.head,sha:HEAD}}}],
    [2,{...policySegment,changes:paths(V2_TB01_POLICY_PATHS).slice(1)}],
    [2,{...policySegment,previousSha:PREVIOUS}],
  ]){
    const altered=[...segments];
    altered[index]=alter;
    fail({...input,maintenanceEvidence:{segments:altered,finalChanges}});
  }
  for(const change of [
    finalChanges.slice(1),
    [...finalChanges,{status:"M",path:".github/workflows/ci.yml"}],
    finalChanges.map((x,i)=>i===0?{...x,status:"D"}:x),
  ])fail({...input,maintenanceEvidence:{segments,finalChanges:change}});
});


test("TB-01C Production: admit ONLY exact signed B31/B31.1/TB-01C + reviewed policy bridge",()=>{
  const entryPaths=entries=>entries.map(([status,path])=>({status,path}));
  const b31=maintenancePr(937,V2_TB01C_B31_SHA,V2_TB01C_B31_HEAD);
  const b311=maintenancePr(941,V2_TB01C_B311_SHA,V2_TB01C_B311_HEAD);
  const tb01c=maintenancePr(940,V2_TB01C_APP_SHA,V2_TB01C_APP_HEAD);
  const seg=[
    {pr:b31,previousSha:V2_TB01C_SIGNED_BASE,
      changes:entryPaths(V2_TB01C_B31_PATHS),
      verifiedPRGates:true,verifiedReview:true,verifiedMainCI:true},
    {pr:b311,previousSha:V2_TB01C_B31_SHA,
      changes:entryPaths(V2_TB01C_B311_PATHS),
      verifiedPRGates:true,verifiedReview:true,verifiedMainCI:true},
    {pr:tb01c,previousSha:V2_TB01C_B311_SHA,
      changes:entryPaths(V2_TB01C_APP_PATHS),
      verifiedPRGates:true,verifiedReview:true,verifiedMainCI:true,
      verifiedPermanentPolicy:true,verifiedK03cBundle:true},
  ];
  const finalChanges=entryPaths(V2_TB01C_POLICY_PATHS);
  const allChanges=[
    ...entryPaths(V2_TB01C_B31_PATHS),
    ...entryPaths(V2_TB01C_B311_PATHS),
    ...entryPaths(V2_TB01C_APP_PATHS),...finalChanges,
  ];
  const net=new Map();
  for(const entry of allChanges){
    const previous=net.get(entry.path);
    net.set(entry.path,{
      ...entry,status:previous?.status==="A"?"A":entry.status,
    });
  }
  const changes=[...net.values()];
  // Match exactly the production guard's normalized JSON comparison,
  // including canonical path/status property ordering.
  assert.equal(JSON.stringify(changes.map(({path,status})=>({path,status}))
    .sort((a,b)=>a.path.localeCompare(b.path))),
    JSON.stringify(V2_TB01C_NET_PATHS));
  const input={...good,
    baseline:{...baseline,sourceSha:V2_TB01C_SIGNED_BASE},
    pr:{...maintenancePr(942,SHA,HEAD),
      base:{ref:"main",sha:V2_TB01C_APP_SHA}},
    compare:{status:"ahead",total_commits:4,commits:[
      {sha:V2_TB01C_B31_SHA},
      {sha:V2_TB01C_B311_SHA},
      {sha:V2_TB01C_APP_SHA},{sha:SHA},
    ]},
    changes,maintenanceEvidence:{segments:seg,finalChanges},
  };
  const pass=admitV2Release(input);
  assert.equal(pass.sourceMode,"one-time-tb01c-pinned-stage-chain-policy-recovery");
  assert.equal(pass.risk,"CRITICAL");
  assert.equal(pass.sourceDiffPaths.length,changes.length);
  const reject=delta=>fail({...input,...delta});
  reject({baseline:{...baseline,sourceSha:PREVIOUS}});
  reject({mainCiPassed:false});
  reject({issueComments:[summary(PREVIOUS)]});
  reject({pr:{...input.pr,number:940}});
  reject({pr:{...input.pr,base:{ref:"main",sha:PREVIOUS}}});
  reject({maintenanceEvidence:undefined});
  reject({compare:{...input.compare,total_commits:5}});
  reject({compare:{...input.compare,commits:[
    {sha:V2_TB01C_B311_SHA},{sha:V2_TB01C_B31_SHA},
    {sha:V2_TB01C_APP_SHA},{sha:SHA}]}});
  reject({compare:{...input.compare,commits:[
    {sha:V2_TB01C_B31_SHA},{sha:V2_TB01C_B311_SHA},
    {sha:PREVIOUS},{sha:SHA}]}});
  const altered=(index,replacement)=>({maintenanceEvidence:{
    segments:seg.map((s,i)=>i===index?replacement:s),finalChanges}});
  for(let i=0;i<seg.length;i++){
    reject(altered(i,{...seg[i],verifiedReview:false}));
    reject(altered(i,{...seg[i],verifiedMainCI:false}));
    reject(altered(i,{...seg[i],verifiedPRGates:false}));
    reject(altered(i,{...seg[i],previousSha:PREVIOUS}));
    reject(altered(i,{...seg[i],changes:seg[i].changes.slice(1)}));
    reject(altered(i,{...seg[i],pr:{
      ...seg[i].pr,head:{...seg[i].pr.head,sha:PREVIOUS}}}));
  }
  reject(altered(2,{...seg[2],verifiedPermanentPolicy:false}));
  reject(altered(2,{...seg[2],verifiedK03cBundle:false}));
  reject({maintenanceEvidence:{segments:seg.slice(1),finalChanges}});
  for(const changed of [
    finalChanges.slice(1),
    [...finalChanges,{status:"M",path:".github/workflows/ci.yml"}],
    finalChanges.map((x,i)=>i===0?{...x,status:"D"}:x),
    finalChanges.map((x,i)=>i===0?{
      ...x,path:"tooling/ulc-linz-authorization.mjs"}:x),
  ])reject({maintenanceEvidence:{segments:seg,finalChanges:changed}});
  reject({changes:[...changes,{path:"apps/ulc-linz/worker/authorization.ts",status:"M"}]});
});

test("TB-01C Production runner requires first-attempt historical T50 and dual-bundle proofs",async()=>{
  const runner=await readFile(new URL("./ulc-linz-production-only-release.mjs",import.meta.url),"utf8");
  assert.match(runner,/prior\.number===940&&segmentSha===V2_TB01C_APP_SHA/g);
  assert.match(runner,/verifiedPermanentPolicy/);
  assert.match(runner,/verifiedK03cBundle/);
  assert.match(runner,/run\.run_attempt===1/);
  assert.match(runner,/run\.status==="completed"&&run\.conclusion==="success"/);
});

const genericPr=maintenancePr(1100,PREVIOUS,HEAD);
const genericSegment={pr:genericPr,previousSha:V2_MAINTENANCE_SEED_BASE,
  changes:[{status:"M",path:"apps/ulc-linz/test/kids-calendar.test.ts"}],
  verifiedPRGates:true,verifiedReview:true,verifiedMainCI:true};
const genericMain="c".repeat(40);
const genericCompare={status:"ahead",total_commits:2,
  commits:[{sha:PREVIOUS},{sha:genericMain}]};
const genericApp=[{status:"M",path:"apps/ulc-linz/worker/u12-ui.ts"}];
const genericGood={baseline:{...baseline,sourceSha:V2_MAINTENANCE_SEED_BASE},
  mainSha:genericMain,compare:genericCompare,segments:[genericSegment],
  finalChanges:genericApp,finalPr:maintenancePr(1101,genericMain,HEAD),
  reviewedAppSafePath:path=>path.startsWith("apps/ulc-linz/")&&
    !path.includes("authorization")};
const genericFail=change=>assert.throws(
  ()=>verifyV2MaintenancePrefix({...genericGood,...change}),/ULC RELEASE V2 STOP/);
test("future test-only maintenance then safe app release is reusable and bounded",()=>{
  const result=verifyV2MaintenancePrefix(genericGood);
  assert.equal(result.sourceMode,"reviewed-source-only-maintenance-then-app");
  assert.equal(result.seed,false);
  genericFail({segments:[{...genericSegment,changes:[{status:"M",path:".github/workflows/ci.yml"}]}]});
  genericFail({segments:[{...genericSegment,changes:[{status:"D",path:"apps/ulc-linz/test/kids-calendar.test.ts"}]}]});
  genericFail({segments:[{...genericSegment,changes:[{status:"M",path:"apps/ulc-linz/worker/u12-ui.ts"}]}]});
  genericFail({segments:[{...genericSegment,changes:[{status:"M",path:"apps/ulc-linz/test/authorization.test.ts"}]}],
    reviewedAppSafePath:p=>p!=="apps/ulc-linz/test/authorization.test.ts"});
  genericFail({finalChanges:[{status:"M",path:"apps/ulc-linz/worker/authorization.ts"}],
    reviewedAppSafePath:p=>p!=="apps/ulc-linz/worker/authorization.ts"});
  genericFail({finalChanges:[{status:"M",path:"docs/ulc-linz/overview.md"}]});
  genericFail({segments:[{...genericSegment,verifiedReview:false}]});
  genericFail({segments:[{...genericSegment,verifiedMainCI:false}]});
  genericFail({segments:[{...genericSegment,verifiedPRGates:false}]});
  genericFail({compare:{...genericCompare,total_commits:6}});
  genericFail({finalPr:{...genericGood.finalPr,merged:false}});
});
test("maintenance cannot be fabricated from a single app commit or unknown squashes",()=>{
  genericFail({compare:{...genericCompare,total_commits:1}});
  genericFail({compare:{...genericCompare,commits:[{sha:"d".repeat(40)},{sha:genericMain}]}});
  genericFail({segments:[]});
  genericFail({segments:[{...genericSegment,pr:{...genericPr,user:{login:"untrusted"}}}]});
  genericFail({segments:[{...genericSegment,pr:{...genericPr,merged_at:null}}]});
  genericFail({segments:[{...genericSegment,pr:{...genericPr,base:{ref:"stage"}}}]});
});

test("one-time V2 bootstrap requires EXACT reviewed infrastructure diff",()=>{
  const result=admitV2Release(good);
  assert.equal(result.version,2);
  assert.equal(result.risk,"BOOTSTRAP");
  assert.equal(result.sourceMode,"one-time-reviewed-v2-bootstrap");
  assert.deepEqual(result.sourceDiffPaths,V2_BOOTSTRAP_FILES);
  fail({...good,baseline:{...baseline,sourceSha:PREVIOUS}});
  fail({...good,changes:bootstrapChanges.slice(1)});
  fail({...good,changes:[...bootstrapChanges,{
    path:"tooling/rogue.mjs",status:"A"}]});
  fail({...good,changes:bootstrapChanges.map((x,i)=>
    i===0?{...x,status:"D"}:x)});
});
test("one-time B15 pre-provider recovery requires PINNED first commit and five exact files",()=>{
  const recoveryChanges=V2_BOOTSTRAP_RECOVERY_FILES.map(path=>({path,status:"M"}));
  const compareTwo={status:"ahead",total_commits:2,
    commits:[{sha:V2_BOOTSTRAP_MERGE_SHA},{sha:SHA}]};
  const recovery={...good,compare:compareTwo,recoveryChanges};
  const result=admitV2Release(recovery);
  assert.equal(result.risk,"BOOTSTRAP");
  assert.equal(result.sourceMode,"one-time-reviewed-v2-preprovider-recovery");
  fail({...recovery,recoveryChanges:undefined});
  fail({...recovery,recoveryChanges:recoveryChanges.slice(1)});
  fail({...recovery,recoveryChanges:[...recoveryChanges,
    {path:"apps/ulc-linz/worker/index.ts",status:"M"}]});
  fail({...recovery,recoveryChanges:recoveryChanges.map((x,i)=>
    i===0?{...x,status:"D"}:x)});
  fail({...recovery,compare:{...compareTwo,
    commits:[{sha:PREVIOUS},{sha:SHA}]}});
  fail({...recovery,compare:{...compareTwo,total_commits:3,
    commits:[{sha:V2_BOOTSTRAP_MERGE_SHA},{sha:PREVIOUS},{sha:SHA}]}});
  fail({...recovery,baseline:{...baseline,sourceSha:PREVIOUS}});
  fail({...recovery,changes:bootstrapChanges.slice(0,-1)});
  fail({...recovery,pr:{...pr,merged:false}});
});
test("no direct pushes, extra commits, wrong source PR or stale main CI",()=>{
  fail({...good,compare:{...compare,total_commits:2}});
  fail({...good,compare:{...compare,commits:[{sha:PREVIOUS}]}});
  fail({...good,compare:{...compare,status:"diverged"}});
  fail({...good,pr:{...pr,merged:false}});
  fail({...good,pr:{...pr,merge_commit_sha:PREVIOUS}});
  fail({...good,pr:{...pr,base:{ref:"staging"}}});
  fail({...good,pr:{...pr,user:{login:"untrusted"}}});
  fail({...good,mainCiPassed:false});
  fail({...good,baseline:{...baseline,productionVersion:"invalid"}});
  fail({...good,baseline:{...baseline,environment:"stage"}});
  fail({...good,baseline:{...baseline,sourceSha:SHA}});
});
test("exact-head bot state or independent approval required, no inline findings",()=>{
  fail({...good,issueComments:[]});
  fail({...good,issueComments:[summary(PREVIOUS)]});
  fail({...good,issueComments:[{...summary(HEAD),
    user:{login:"martinirrgeher-cloud"}}]});
  fail({...good,issueComments:[{...summary(HEAD),
    body:"unverified bot text"}]});
  fail({...good,issueComments:[{...summary(HEAD),
    body:summary(HEAD).body.replace('"has_any_findings":false',
      '"has_any_findings":true')}]});
  fail({...good,issueComments:[{...summary(HEAD),
    body:summary(HEAD).body.replace('"has_unresolved_findings":false',
      '"has_unresolved_findings":true')}]});
  fail({...good,reviews:[{state:"CHANGES_REQUESTED",commit_id:HEAD,
    user:{login:"reviewer"}}]});
  fail({...good,comments:[{id:1,original_commit_id:HEAD,commit_id:HEAD,
    body:"security problem"}]});
  // GitHub updates commit_id to the current PR head when an old comment
  // is remapped. Its immutable original_commit_id must determine whether
  // a finding is on the reviewed HEAD.
  assert.equal(admitV2Release({...good,comments:[{
    id:1,original_commit_id:PREVIOUS,commit_id:HEAD,
    body:"corrected historical P1 finding on old commit",
  }]}).version,2);
  fail({...good,comments:[{id:1,commit_id:PREVIOUS,
    body:"missing original SHA must fail closed"}]});
  fail({...good,issueComments:Array(100).fill(summary(HEAD))});
  const untrustedApproval=[{state:"APPROVED",commit_id:HEAD,
    user:{login:"random-public-reviewer"}}];
  fail({...good,issueComments:[],reviews:untrustedApproval});
});
test("ordinary single-source-PR UI and tested module changes are supported",()=>{
  const input={...good,baseline:{...baseline,sourceSha:PREVIOUS},
    changes:[
      {path:"apps/ulc-linz/worker/exercise-catalog-ui.ts",status:"M"},
      {path:"apps/ulc-linz/test/exercise-catalog.test.ts",status:"M"},
      {path:"modules/exercise-catalog/src/postgres-repository.ts",status:"M"},
    ]};
  const result=admitV2Release(input);
  assert.equal(result.risk,"STANDARD");
  assert.equal(result.sourceMode,"reviewed-app-only");
  for(const path of ["apps/ulc-linz/worker/exercise-catalog-private-media.ts",
    "apps/ulc-linz/worker/pilot-training-write-guard.ts",
    "apps/ulc-linz/worker/data-export-postgres.ts",
    "apps/ulc-linz/worker/athlete-user-provisioning.ts",
    "apps/ulc-linz/worker/training-session-write-scope.ts",
    "apps/ulc-linz/worker/registration-schedule-policy.ts",
    "apps/ulc-linz/worker/training-session-write-actor.ts",
    "apps/ulc-linz/worker/app.ts",
    "apps/ulc-linz/worker/preview.ts",
    "apps/ulc-linz/worker/lifecycle.ts",
    "apps/ulc-linz/worker/retention.ts",
    "apps/ulc-linz/worker/canonical-protected.ts",
    "apps/ulc-linz/worker/production-protected.ts",
    "apps/ulc-linz/worker/index.ts",
    "apps/ulc-linz/worker/postgres.ts",
    "apps/ulc-linz/worker/ui.ts",
    "apps/ulc-linz/worker/authorization.ts",
    "apps/ulc-linz/migrations/next.sql","modules/athletes/appbasis.production.json",
    "tooling/ulc-linz-production-only-release.mjs",
    ".github/workflows/ci.yml","apps/ulc-linz/worker/secret-key.ts",
    "apps/ulc-linz/worker/wrangler.config.ts"]){
    fail({...input,changes:[{path,status:"M"}]});
  }
  fail({...input,changes:[{path:"apps/ulc-linz/worker/removed.ts",status:"D"}]});
  fail({...input,changes:[{path:"apps/ulc-linz/worker/exercise-catalog-ui.ts",status:"M"},
    {path:"apps/ulc-linz/worker/exercise-catalog-ui.ts",status:"M"}]});
});

test("B14.2 pre-provider recovery: exact 11 source files and four policy files",()=>{
  // The actual runner creates {status,path}; compare path/status values, not
  // JS object key insertion order.
  const entries=[...B142_ORIGINAL_FILES,...B142_RECOVERY_FILES]
    .map(x=>({status:x.status,path:x.path}));
  const recoveryChanges=B142_RECOVERY_FILES
    .map(x=>({status:x.status,path:x.path}));
  const prior={number:914,merged:true,
    merged_at:"2026-12-12T21:40:00Z",
    merge_commit_sha:B142_SOURCE_MERGE,
    base:{ref:"main"},head:{sha:B142_REVIEW_HEAD},
    user:{login:"martinirrgeher-cloud"}};
  const failedSteps=[
    ["Offline Admission, source pins, exact permanent tests and Wrangler CLI syntax","success"],
    ["READ-ONLY live Production latest signed Production baseline, source+main-CI, auth, Hyperdrives, G04-v17 Neon70 and existing K2 backup","failure"],
    ["OFFLINE build reviewed permanent canonical JS for both Stage and Production","skipped"],
    ["Upload single NEW Production Worker version WITHOUT changing traffic","skipped"],
    ["Immutable pre-deploy source/live fence; deploy ONLY checked Production version","skipped"],
    ["Sign independent Permanent Production-only LIVE receipt","skipped"],
  ].map(([name,conclusion])=>({name,conclusion}));
  const evidence={originalPr:prior,reviews:[],comments:[],
    issueComments:[summary(B142_REVIEW_HEAD)],originalCiVerified:true,
    failedRun:{id:B142_FAILED_RUN_ID,
      head_sha:B142_SOURCE_MERGE,head_branch:"main",
      event:"workflow_dispatch",run_attempt:1,
      status:"completed",conclusion:"failure"},
    failedJobs:{jobs:[{run_id:B142_FAILED_RUN_ID,
      conclusion:"failure",steps:failedSteps}]}};
  const exact={...good,
    baseline:{...baseline,sourceSha:B142_SIGNED_BASE},
    pr:{...pr,number:B142_RECOVERY_PR},
    compare:{status:"ahead",total_commits:2,
      commits:[{sha:B142_SOURCE_MERGE},{sha:SHA}]},
    changes:entries,recoveryChanges,b142Evidence:evidence};
  const accepted=admitV2Release(exact);
  assert.equal(accepted.sourceMode,
    "one-time-reviewed-b14-2-preprovider-recovery");
  assert.equal(accepted.risk,"CRITICAL");
  assert.deepEqual(accepted.sourceDiffPaths,
    entries.map(x=>x.path).sort());
  // Negative controls include exact origin SHA, corrective PR, all file
  // statuses, no new protected path and proven absence of provider writes.
  fail({...exact,baseline:{...baseline,sourceSha:PREVIOUS}});
  fail({...exact,pr:{...exact.pr,number:915}});
  fail({...exact,compare:{...exact.compare,
    commits:[{sha:PREVIOUS},{sha:SHA}]}});
  fail({...exact,compare:{...exact.compare,total_commits:3}});
  fail({...exact,changes:entries.slice(1)});
  fail({...exact,changes:[...entries,
    {status:"M",path:"apps/ulc-linz/worker/index.ts"}]});
  fail({...exact,changes:entries.map(x=>
    x.path==="docs/ulc-linz/B14.2-CALLGRAPH-AUDIT.md"
      ?{...x,status:"M"}:x)});
  fail({...exact,recoveryChanges:recoveryChanges.slice(1)});
  fail({...exact,recoveryChanges:recoveryChanges.map(x=>
    x.path.includes("admission.mjs")?{...x,status:"D"}:x)});
  fail({...exact,b142Evidence:undefined});
  fail({...exact,b142Evidence:{...evidence,originalCiVerified:false}});
  fail({...exact,b142Evidence:{...evidence,
    originalPr:{...prior,merge_commit_sha:PREVIOUS}}});
  fail({...exact,b142Evidence:{...evidence,
    originalPr:{...prior,head:{sha:PREVIOUS}}}});
  fail({...exact,b142Evidence:{...evidence,issueComments:[]}});
  fail({...exact,b142Evidence:{...evidence,failedRun:{
    ...evidence.failedRun,run_attempt:2}}});
  fail({...exact,b142Evidence:{...evidence,failedRun:{
    ...evidence.failedRun,head_sha:PREVIOUS}}});
  fail({...exact,b142Evidence:{...evidence,failedJobs:{jobs:[{
    ...evidence.failedJobs.jobs[0],
    steps:failedSteps.map(s=>s.name.startsWith("Upload single NEW")
      ?{...s,conclusion:"success"}:s),
  }]}}});
  fail({...exact,b142Evidence:{...evidence,failedJobs:{jobs:[{
    ...evidence.failedJobs.jobs[0],
    steps:failedSteps.map(s=>s.name.startsWith("READ-ONLY")
      ?{...s,conclusion:"success"}:s),
  }]}}});
  fail({...exact,mainCiPassed:false});
  fail({...exact,issueComments:[]});
});
test("B16 retired K04 workflow exception is one-time, exact, critical and reviewed",()=>{
  // Match the actual Production runner's {status,path} construction order.
  const changes=B16_RETIRED_SOURCE_FILES.map(x=>({status:x.status,path:x.path}));
  const exact={...good,baseline:{...baseline,sourceSha:B16_SIGNED_BASE},
    pr:{...pr,number:915},changes};
  const admitted=admitV2Release(exact);
  assert.equal(admitted.sourceMode,"one-time-reviewed-b16-retirement");
  assert.equal(admitted.risk,"CRITICAL");
  assert.deepEqual(admitted.sourceDiffPaths,
    B16_RETIRED_SOURCE_FILES.map(x=>x.path).sort());
  // Prior V2 bootstrap, wrong PR, extra/missing files or changed delete
  // semantics must all fail before a provider token is consumed.
  fail({...exact,pr:{...exact.pr,number:916}});
  fail({...exact,baseline});
  fail({...exact,changes:changes.slice(0,-1)});
  fail({...exact,changes:[...changes,{path:"apps/ulc-linz/worker/ui.ts",status:"M"}]});
  fail({...exact,changes:changes.map(x=>x.status==="D"
    ?{...x,status:"M"}:x)});
  fail({...exact,changes:changes.map(x=>x.path.includes("source-policy")
    ?{...x,path:"tooling/ulc-linz-k2-encrypted-backup.mjs"}:x)});
  fail({...exact,changes:changes.map(x=>x.path.endsWith("admission.mjs")
    ?{...x,status:"D"}:x)});
  fail({...exact,compare:{status:"ahead",total_commits:2,
    commits:[{sha:PREVIOUS},{sha:SHA}]}});
  fail({...exact,pr:{...exact.pr,merge_commit_sha:PREVIOUS}});
  fail({...exact,mainCiPassed:false});
  fail({...exact,issueComments:[]});
  fail({...exact,comments:[{original_commit_id:HEAD,body:"unresolved P1"}]});
});

test("read-only docs/tests never authorize needless Worker deployment",()=>{
  fail({...good,baseline:{...baseline,sourceSha:PREVIOUS},
    changes:[{path:"docs/ulc-linz/notes.md",status:"M"}]});
});

const prForChecks={...pr,created_at:"2026-12-12T19:31:52Z",
  head:{...pr.head,ref:"test-b15-v2"}};
const checkedBranchPr={
  number:912,created_at:prForChecks.created_at,
  closed_at:prForChecks.merged_at,merged_at:prForChecks.merged_at,
  head:{ref:"test-b15-v2",sha:HEAD,repo:{
    full_name:"martinirrgeher-cloud/appbasis",
    owner:{login:"martinirrgeher-cloud"}}},
  base:{ref:"main"},
};
const checkedRun=(kind,id,prNumber=912)=>({
  id,event:"pull_request",status:"completed",conclusion:"success",
  run_attempt:1,head_sha:HEAD,head_branch:"test-b15-v2",
  created_at:"2026-12-12T19:49:08Z",
  path:{
    ci:".github/workflows/ci.yml",
    risk:".github/workflows/appbasis-release-v2-policy.yml",
    policy:".github/workflows/ulc-linz-production-only-source-policy.yml",
  }[kind],
  pull_requests:[{number:prNumber,head:{sha:HEAD}}],
});
const checkedJobs=(kind,id)=>{
  const names={
    ci:["PR scope","Quality gate","Identity PostgreSQL E2E"],
    risk:["Classify actual Git diff, verify tests (NO PROVIDER WRITE)"],
    policy:["source-policy-no-provider"],
  }[kind];
  return {total_count:names.length,jobs:names.map((name,index)=>({
    id:id*100+index,name,run_id:id,status:"completed",conclusion:"success",
    run_attempt:1,
  }))};
};
const checkFixture=(prNumber=912)=>Object.fromEntries(
  ["ci","risk","policy"].map((kind,i)=>{
    const id=400+i,run=checkedRun(kind,id,prNumber);
    return [kind,{inventory:{total_count:1,workflow_runs:[run]},
      jobs:checkedJobs(kind,id)}];
  }));
test("B16 PR number 915 must have an exact completed source-policy run",()=>{
  const required={...prForChecks,number:915};
  const complete=checkFixture(915);
  assert.equal(verifyV2PRGates({pr:required,checks:complete,
    requirePolicy:false}),true);
  const missing=checkFixture(915);
  missing.policy={inventory:{total_count:0,workflow_runs:[]},
    jobs:{total_count:0,jobs:[]}};
  assert.throws(()=>verifyV2PRGates({
    pr:required,checks:missing,requirePolicy:false,
  }),/ULC RELEASE V2 STOP/);
});

test("every exact final-HEAD PR CI, PostgreSQL, risk and policy gate is mandatory",()=>{
  const checks=checkFixture();
  assert.equal(verifyV2PRGates({pr:prForChecks,checks,requirePolicy:true}),true);
  assert.throws(()=>verifyV2PRGates({pr:prForChecks,
    checks:{...checks,ci:{...checks.ci,inventory:{
      total_count:0,workflow_runs:[]}}},requirePolicy:true}),/STOP/);
  assert.throws(()=>verifyV2PRGates({pr:prForChecks,
    checks:{...checks,risk:{...checks.risk,inventory:{
      total_count:0,workflow_runs:[]}}},requirePolicy:true}),/STOP/);
  assert.throws(()=>verifyV2PRGates({pr:prForChecks,
    checks:{...checks,policy:{...checks.policy,inventory:{
      total_count:0,workflow_runs:[]}}},requirePolicy:true}),/STOP/);
  assert.equal(verifyV2PRGates({pr:prForChecks,
    checks:{...checks,policy:{inventory:{total_count:0,workflow_runs:[]},
      jobs:{total_count:0,jobs:[]}}},requirePolicy:false}),true);
});
test("empty post-merge PR association requires UNIQUE historical PR evidence",()=>{
  const checks=checkFixture();
  for(const entry of Object.values(checks))
    entry.inventory.workflow_runs[0].pull_requests=[];
  const verified={pr:prForChecks,checks,requirePolicy:true,
    branchPrs:[checkedBranchPr]};
  assert.equal(verifyV2PRGates(verified),true);
  // A second PR with the same SHA/branch must not reuse PR #912's CI.
  assert.throws(()=>verifyV2PRGates({...verified,
    pr:{...prForChecks,number:913}}),/STOP/);
  assert.throws(()=>verifyV2PRGates({...verified,branchPrs:[
    {...checkedBranchPr,number:913}]}),/STOP/);
  assert.throws(()=>verifyV2PRGates({...verified,branchPrs:[
    checkedBranchPr,{...checkedBranchPr,number:913}]}),/STOP/);
  // Earlier PR #912 is valid at run time, but the purported PR #913 was
  // closed before the run. Only #912 is eligible, so #913 must not reuse it.
  assert.throws(()=>verifyV2PRGates({...verified,
    pr:{...prForChecks,number:913},
    branchPrs:[checkedBranchPr,{
      ...checkedBranchPr,number:913,
      created_at:"2026-12-12T19:31:53Z",
      closed_at:"2026-12-12T19:45:00Z",
    }]}),/STOP/);
  assert.throws(()=>verifyV2PRGates({...verified,branchPrs:[]}),/STOP/);
  assert.throws(()=>verifyV2PRGates({...verified,branchPrs:undefined}),/STOP/);
  assert.throws(()=>verifyV2PRGates({...verified,branchPrs:[
    {...checkedBranchPr,head:{...checkedBranchPr.head,sha:PREVIOUS}}]}),/STOP/);
  assert.throws(()=>verifyV2PRGates({...verified,
    pr:{...prForChecks,merged:false}}),/STOP/);
  assert.throws(()=>verifyV2PRGates({...verified,
    pr:{...prForChecks,created_at:"2026-12-12T19:55:00Z"}}),/STOP/);
  const postMerge=checkFixture();
  postMerge.ci.inventory.workflow_runs[0].pull_requests=[];
  postMerge.ci.inventory.workflow_runs[0].created_at=
    "2026-12-12T20:01:00Z";
  assert.throws(()=>verifyV2PRGates({...verified,
    checks:postMerge}),/STOP/);
  const malformed=checkFixture();
  malformed.ci.inventory.workflow_runs[0].pull_requests=null;
  assert.throws(()=>verifyV2PRGates({...verified,
    checks:malformed}),/STOP/);
});
test("wrong head/PR, failed/unfinished/rerun checks or missing jobs block release",()=>{
  const cases=[
    ["ci",x=>{x.inventory.workflow_runs[0].head_sha=PREVIOUS;}],
    ["ci",x=>{x.inventory.workflow_runs[0].pull_requests[0].number=913;}],
    ["ci",x=>{x.inventory.workflow_runs[0].pull_requests[0].head.sha=PREVIOUS;}],
    ["ci",x=>{x.inventory.workflow_runs[0].event="push";}],
    ["ci",x=>{x.inventory.workflow_runs[0].conclusion="failure";}],
    ["ci",x=>{x.inventory.workflow_runs[0].status="in_progress";}],
    ["ci",x=>{x.inventory.workflow_runs[0].run_attempt=2;}],
    ["ci",x=>{x.jobs.jobs[1].conclusion="skipped";}],
    ["ci",x=>{x.jobs.jobs.pop();x.jobs.total_count--;}],
    ["ci",x=>{x.jobs.jobs[0].run_attempt=2;}],
    ["risk",x=>{x.inventory.workflow_runs[0].conclusion="cancelled";}],
    ["policy",x=>{x.inventory.workflow_runs[0].conclusion="failure";}],
    ["ci",x=>{x.inventory.total_count=101;}],
    ["ci",x=>{x.inventory.workflow_runs.push({...x.inventory.workflow_runs[0]});
      x.inventory.total_count=2;}],
  ];
  for(const [kind,mutate] of cases){
    const checks=checkFixture();
    mutate(checks[kind]);
    assert.throws(()=>verifyV2PRGates({pr:prForChecks,checks,
      requirePolicy:true}),/ULC RELEASE V2 STOP/,"case "+kind);
  }
});

test("reviewed B18 bridge admits only the pinned B16/B17/bridge chain then one safe app PR",()=>{
  const {B18_CHAIN,B18_LAST_SIGNED_SOURCE,B18_B16_MERGE,
    B18_B17_MERGE}=chainFixture;
  const third="c".repeat(40);
  const sequence=[B18_B16_MERGE,B18_B17_MERGE,third,SHA];
  const snapshots=B18_CHAIN.map((entry,i)=>({
    pr:{number:entry.number,merged:true,merged_at:"2026-12-13T06:00:00Z",
      merge_commit_sha:sequence[i],base:{ref:"main",
        sha:i===0?B18_LAST_SIGNED_SOURCE:sequence[i-1]},
      head:{sha:entry.head||"e".repeat(40),
        repo:{full_name:"martinirrgeher-cloud/appbasis",
          owner:{login:"martinirrgeher-cloud"}}},
      user:{login:"martinirrgeher-cloud"}},
    changes:entry.changed.map(x=>({...x})),
    verifiedPRGates:true,verifiedReview:true,verifiedMainCI:true,
  }));
  const finalChanges=[{status:"M",path:"apps/ulc-linz/worker/exercise-catalog-ui.ts"}];
  const combined=new Map(snapshots.flatMap(s=>s.changes).map(x=>[x.path,x]));
  for(const x of finalChanges)combined.set(x.path,x);
  const bridge={...good,
    baseline:{...baseline,sourceSha:B18_LAST_SIGNED_SOURCE},
    pr:{...pr,number:920},
    compare:{status:"ahead",total_commits:4,commits:sequence.map(sha=>({sha}))},
    changes:[...combined.values()],
    sourceChainEvidence:{segments:snapshots,finalChanges},
  };
  const admitted=admitV2Release(bridge);
  assert.equal(admitted.sourceMode,"one-time-reviewed-b18-source-chain");
  assert.equal(admitted.risk,"CRITICAL");
  fail({...bridge,sourceChainEvidence:undefined});
  fail({...bridge,sourceChainEvidence:{segments:snapshots.slice(1),finalChanges}});
  fail({...bridge,sourceChainEvidence:{segments:snapshots.map((s,i)=>
    i===1?{...s,verifiedMainCI:false}:s),finalChanges}});
  fail({...bridge,sourceChainEvidence:{segments:snapshots,
    finalChanges:[{status:"M",path:"apps/ulc-linz/worker/auth.ts"}]}});
  fail({...bridge,compare:{status:"ahead",total_commits:5,commits:[
    ...sequence.slice(0,3).map(sha=>({sha})),{sha:PREVIOUS},{sha:SHA}]}});
});

test("post-B19 reviewed maintenance checkpoint cannot authorize empty or protected Worker changes",()=>{
  const historic=chainFixture.B20_SOURCE_CHAIN.map((s,i)=>{
    const commits=[
      chainFixture.B18_B16_MERGE,chainFixture.B18_B17_MERGE,
      chainFixture.B20_B18_MERGE,chainFixture.B20_B19_MERGE,
      "c".repeat(40),"d".repeat(40)];
    return {pr:{
      number:s.number??921,merged:true,merged_at:"2026-12-13T09:00:00Z",
      merge_commit_sha:commits[i],
      base:{ref:"main",sha:i===0?chainFixture.B18_LAST_SIGNED_SOURCE:commits[i-1]},
      head:{sha:s.head??"e".repeat(40),repo:{
        full_name:"martinirrgeher-cloud/appbasis",
        owner:{login:"martinirrgeher-cloud"}}},
      user:{login:"martinirrgeher-cloud"}},
      changes:s.changed===null?[{status:"D",path:".github/workflows/ulc-linz-t11-live-documentation-release.yml"}]
        :s.changed.map(x=>({...x})),
      verifiedPRGates:true,verifiedReview:true,verifiedMainCI:true};
  });
  const futureSha="f".repeat(40),reviewHead="e".repeat(40);
  const future={...good,mainSha:futureSha,
    baseline:{...baseline,sourceSha:chainFixture.B18_LAST_SIGNED_SOURCE},
    pr:{...pr,number:922,merge_commit_sha:futureSha,
      head:{sha:reviewHead},base:{ref:"main"}},
    issueComments:[summary(reviewHead)],
    compare:{status:"ahead",total_commits:6,commits:[
      {sha:chainFixture.B18_B16_MERGE},{sha:chainFixture.B18_B17_MERGE},
      {sha:chainFixture.B20_B18_MERGE},{sha:chainFixture.B20_B19_MERGE},
      {sha:"c".repeat(40)},{sha:futureSha},
    ]},
    changes:[
      {status:"D",path:".github/workflows/ulc-linz-t11-live-documentation-release.yml"},
      {status:"M",path:"tooling/ulc-linz-release-v2-admission.mjs"},
      {status:"M",path:"apps/ulc-linz/worker/exercise-catalog-ui.ts"},
    ],
    sourceChainEvidence:{mode:"post-b19-checkpoint",segments:historic,
      finalChanges:[{status:"M",path:"apps/ulc-linz/worker/exercise-catalog-ui.ts"}]},
  };
  const accepted=admitV2Release(future);
  assert.equal(accepted.risk,"CRITICAL");
  assert.equal(accepted.sourceMode,"one-time-reviewed-b20-post-b19-checkpoint");
  fail({...future,sourceChainEvidence:{...future.sourceChainEvidence,
    finalChanges:[{status:"M",path:"apps/ulc-linz/worker/auth.ts"}]}});
  fail({...future,sourceChainEvidence:{...future.sourceChainEvidence,
    finalChanges:[]}});
  fail({...future,mainCiPassed:false});
  fail({...future,issueComments:[]});
});


test("B21 admission accepts only exact reviewed ANW first-attempt policy recovery",()=>{
  const {B18_LAST_SIGNED_SOURCE,B20_SOURCE_CHAIN,B21_ANW_SOURCE_CHAIN,
    B21_ANW_MERGE,B21_ANW_REVIEW_HEAD,B21_ANW_FAILED_RUN_ID,
    B21_ANW_ORIGINAL_FILES,B21_ANW_RECOVERY_FILES}=chainFixture;
  const recoverySha="9".repeat(40);
  const six=[B16_SIGNED_BASE,
    ...B21_ANW_SOURCE_CHAIN.slice(0,4).map(x=>x.sha||"c".repeat(40)),
    "d".repeat(40),B21_ANW_MERGE];
  const seven=Object.freeze(six.slice(1).concat(recoverySha));
  const recoveredCompare={status:"ahead",total_commits:7,
    commits:seven.map(sha=>({sha}))};
  const sourceSegments=B21_ANW_SOURCE_CHAIN.map((entry,i)=>({
    pr:{
      number:entry.number,merged:true,merged_at:"2026-12-13T09:30:00Z",
      merge_commit_sha:seven[i],
      base:{ref:"main",sha:i===0?B18_LAST_SIGNED_SOURCE:seven[i-1]},
      head:{sha:entry.head||"a".repeat(40),
        repo:{full_name:"martinirrgeher-cloud/appbasis",
          owner:{login:"martinirrgeher-cloud"}}},
      user:{login:"martinirrgeher-cloud"},
    },
    changes:entry.changed||[{status:"D",path:"obsolete-test.yml"}],
    verifiedPRGates:true,verifiedReview:true,verifiedMainCI:true,
  }));
  const failedRun={id:B21_ANW_FAILED_RUN_ID,workflow_id:451191301,
    event:"workflow_dispatch",path:".github/workflows/ulc-linz-production-only-release.yml",
    actor:{login:"martinirrgeher-cloud"},head_branch:"main",
    head_sha:B21_ANW_MERGE,run_attempt:1,
    status:"completed",conclusion:"failure"};
  const failedJobs={total_count:1,jobs:[{
    name:"production-only-worker",run_id:B21_ANW_FAILED_RUN_ID,
    conclusion:"failure",steps:[
      ["Require independent Production GO","success"],
      ["Offline Admission, source pins","success"],
      ["READ-ONLY live Production latest signed","failure"],
      ["OFFLINE build reviewed permanent","skipped"],
      ["Upload single NEW Production Worker","skipped"],
      ["Immutable pre-deploy source/live fence","skipped"],
      ["Sign independent Permanent Production-only LIVE receipt","skipped"],
    ].map(([name,conclusion])=>({name,conclusion})),
  }]};
  const evidence={
    mode:"anw-preprovider-recovery",segments:sourceSegments,
    originalChanges:B21_ANW_ORIGINAL_FILES.map(x=>({...x})),
    finalChanges:B21_ANW_RECOVERY_FILES.map(x=>({...x})),
    failedRun,failedJobs,
  };
  const entry={
    ...good,
    baseline:{...baseline,sourceSha:B18_LAST_SIGNED_SOURCE},
    pr:{...pr,number:925,merge_commit_sha:recoverySha},
    mainSha:recoverySha,
    compare:recoveredCompare,
    changes:[...B21_ANW_ORIGINAL_FILES,...B21_ANW_RECOVERY_FILES],
    sourceChainEvidence:evidence,
  };
  assert.equal(admitV2Release(entry).sourceMode,
    "one-time-reviewed-b21-anw-preprovider-recovery");
  fail({...entry,mainCiPassed:false});
  fail({...entry,sourceChainEvidence:undefined});
  fail({...entry,sourceChainEvidence:{...evidence,
    mode:"post-b19-checkpoint"}});
  fail({...entry,sourceChainEvidence:{...evidence,
    finalChanges:[{path:"apps/ulc-linz/worker/index.ts",status:"M"}]}});
  fail({...entry,sourceChainEvidence:{...evidence,
    segments:sourceSegments.map((x,i)=>i===5
      ?{...x,pr:{...x.pr,head:{...x.pr.head,sha:HEAD}}}:x)}});
  fail({...entry,compare:{...recoveredCompare,total_commits:8}});
});


test("ANW-03 one-time policy-only V2 bridge keeps cumulative risk CRITICAL and requires actual main CI",()=>{
  const {ANW03_SIGNED_PRODUCTION_SOURCE,ANW03_SOURCE_CHAIN,
    ANW03_POLICY_FILES,ANW03_CLEANUP_MERGE,ANW03_APP_MERGE}=chainFixture;
  const policySha="f".repeat(40);
  const old=[ANW03_CLEANUP_MERGE,ANW03_APP_MERGE];
  const historical=ANW03_SOURCE_CHAIN.map((entry,i)=>({
    pr:{
      number:entry.number,merged:true,merged_at:"2026-12-13T10:20:00Z",
      merge_commit_sha:entry.sha,
      base:{ref:"main",sha:i===0?ANW03_SIGNED_PRODUCTION_SOURCE:old[i-1]},
      head:{sha:entry.head,repo:{full_name:"martinirrgeher-cloud/appbasis",
        owner:{login:"martinirrgeher-cloud"}}},
      user:{login:"martinirrgeher-cloud"},
    },
    changes:entry.changed.map(x=>({...x})),
    verifiedPRGates:true,verifiedReview:true,verifiedMainCI:true,
    ...(i===0?{reviewRecovery:"exact-b25-orphaned-t11-test-p2"}:{}),
  }));
  const allChanges=[
    ...historical.flatMap(s=>s.changes),
    ...ANW03_POLICY_FILES,
  ];
  const current={
    ...good,
    baseline:{...baseline,sourceSha:ANW03_SIGNED_PRODUCTION_SOURCE},
    mainSha:policySha,
    pr:{...pr,number:928,merge_commit_sha:policySha,
      base:{ref:"main",sha:ANW03_APP_MERGE}},
    compare:{status:"ahead",total_commits:3,commits:[
      {sha:ANW03_CLEANUP_MERGE},{sha:ANW03_APP_MERGE},{sha:policySha},
    ]},
    changes:allChanges,
    sourceChainEvidence:{
      mode:"anw03-post-cleanup-policy-bridge",
      segments:historical,finalChanges:ANW03_POLICY_FILES,
    },
  };
  const accepted=admitV2Release(current);
  assert.equal(accepted.risk,"CRITICAL");
  assert.equal(accepted.sourceMode,
    "one-time-reviewed-anw03-post-cleanup-policy-bridge");
  assert.equal(accepted.reviewed.sourceSha,policySha);
  fail({...current,mainCiPassed:false});
  fail({...current,sourceChainEvidence:undefined});
  fail({...current,sourceChainEvidence:{...current.sourceChainEvidence,
    mode:"post-b19-checkpoint"}});
  fail({...current,sourceChainEvidence:{...current.sourceChainEvidence,
    segments:historical.map((s,i)=>i===1?{...s,verifiedReview:false}:s)}});
  fail({...current,sourceChainEvidence:{...current.sourceChainEvidence,
    finalChanges:[...ANW03_POLICY_FILES,
      {status:"M",path:"apps/ulc-linz/worker/ui.ts"}]}});
  fail({...current,compare:{status:"ahead",total_commits:4,commits:[
    ...current.compare.commits,{sha:"c".repeat(40)},
  ]}});
});
