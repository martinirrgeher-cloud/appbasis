import test from "node:test";
import assert from "node:assert/strict";
import {
  F11_SIGNED_LIVE_BASE,F11_FLAWED_MAIN,F11_LAST_REVIEWED_MAIN,
  F11_SOURCE_PREDECESSORS,F11_REMEDIATION_979_CHANGES,
  F11_FINAL_POLICY_CHANGES,F11_CANCELLED_MAIN_CI,
  isExactF11MainPrefix,verifyF11CancelledMainCI,
  verifyF11KnownP1Finding,
  verifyReviewedF11CumulativeBridge,
} from "./ulc-linz-f11-reviewed-cumulative-bridge.mjs";
import {admitV2Release} from "./ulc-linz-release-v2-admission.mjs";

const SHA="f".repeat(40),HEAD="e".repeat(40);
const VERSION="11111111-2222-4333-8444-555555555555";
const baseline={
  sourceSha:F11_SIGNED_LIVE_BASE,productionVersion:VERSION,
  deploymentReceiptId:8500001111,runId:49149427283,
  environment:"ulc-linz-production-only-evidence",
};
const predecessors=F11_SOURCE_PREDECESSORS.map(x=>x.merge);
const firstParentShas=[...predecessors,SHA];
const predecessorChanges=[
  {path:"apps/ulc-linz/worker/ui.ts",status:"M"},
  {path:"apps/ulc-linz/worker/index.ts",status:"M"},
  ...Array.from({length:63},(_,i)=>({
    path:"apps/ulc-linz/test/audited-fixture-"+i+".test.ts",
    status:"A",
  })),
];
const segments=F11_SOURCE_PREDECESSORS.map((item,i)=>({
  previousSha:i===0?F11_SIGNED_LIVE_BASE:predecessors[i-1],
  pr:{
    number:item.pr,merged:true,merged_at:"2026-12-13T19:00:00Z",
    merge_commit_sha:item.merge,base:{ref:"main"},
    head:{sha:item.head,repo:{full_name:"martinirrgeher-cloud/appbasis",
      owner:{login:"martinirrgeher-cloud"}}},
    user:{login:"martinirrgeher-cloud"},
  },
  verifiedPRGates:true,
  verifiedReview:item.pr!==975,
  verifiedKnownF11Finding:item.pr===975,
  verifiedMainCI:item.pr!==971,
  verifiedCancelledCI:item.pr===971,
  changes:item.pr===979?F11_REMEDIATION_979_CHANGES.map(x=>({...x})):
    [{status:"M",path:"apps/ulc-linz/test/fixture.test.ts"}],
}));
const finalPr={
  number:1100,merged:true,merged_at:"2026-12-14T06:00:00Z",
  merge_commit_sha:SHA,base:{ref:"main",sha:F11_LAST_REVIEWED_MAIN},
  head:{sha:HEAD,repo:{full_name:"martinirrgeher-cloud/appbasis"}},
  user:{login:"martinirrgeher-cloud"},
};
const bridge=()=>({
  baseline,mainSha:SHA,firstParentShas,segments,finalPr,
  predecessorChanges,
  finalChanges:F11_FINAL_POLICY_CHANGES.map(x=>({...x})),
});
const reject=patch=>assert.throws(()=>
  verifyReviewedF11CumulativeBridge({...bridge(),...patch}),
  /F11 CUMULATIVE RELEASE STOP/);

test("F11 scope is ten immutable first-parent Main merges and one reviewed policy PR",()=>{
  assert.equal(F11_SOURCE_PREDECESSORS.length,10);
  assert.equal(F11_SOURCE_PREDECESSORS.at(-2).pr,975);
  assert.equal(F11_SOURCE_PREDECESSORS.at(-2).merge,F11_FLAWED_MAIN);
  assert.equal(F11_SOURCE_PREDECESSORS.at(-1).pr,979);
  assert.equal(F11_SOURCE_PREDECESSORS.at(-1).merge,F11_LAST_REVIEWED_MAIN);
  assert.equal(isExactF11MainPrefix(bridge()),true);
  assert.equal(
    verifyReviewedF11CumulativeBridge(bridge()).verifiedHistoricalPRs,10);
  assert.equal(verifyReviewedF11CumulativeBridge(bridge()).noProviderMutation,true);
});

test("wrong last live, amended Main ancestry, injected or missing source PR fail closed",()=>{
  reject({baseline:{...baseline,sourceSha:"a".repeat(40)}});
  reject({firstParentShas:[...firstParentShas,"b".repeat(40)]});
  reject({firstParentShas:[...firstParentShas.slice(1)]});
  reject({firstParentShas:[...firstParentShas.slice(0,2),"a".repeat(40),
    ...firstParentShas.slice(3)]});
  reject({mainSha:F11_LAST_REVIEWED_MAIN});
  reject({segments:segments.slice(1)});
  reject({segments:segments.map((x,i)=>i===8?{...x,
    pr:{...x.pr,merge_commit_sha:"b".repeat(40)}}:x)});
});

test("a real known #975 P1 requires the exactly reviewed #979 source remediation",()=>{
  reject({segments:segments.map((s,i)=>i===8
    ?{...s,verifiedKnownF11Finding:false}:s)});
  reject({segments:segments.map((s,i)=>i===8
    ?{...s,verifiedReview:true}:s)});
  reject({segments:segments.map((s,i)=>i===9
    ?{...s,verifiedReview:false}:s)});
  reject({segments:segments.map((s,i)=>i===9
    ?{...s,verifiedPRGates:false}:s)});
  reject({segments:segments.map((s,i)=>i===9
    ?{...s,verifiedMainCI:false}:s)});
  reject({segments:segments.map((s,i)=>i===9
    ?{...s,changes:[...s.changes,
      {path:"apps/ulc-linz/migrations/admin.sql",status:"A"}]}:s)});
});

test("source-only final PR rejects extra runtime, database, secret, CI or workflow edits",()=>{
  reject({finalChanges:[...F11_FINAL_POLICY_CHANGES,
    {path:"apps/ulc-linz/worker/index.ts",status:"M"}]});
  reject({finalChanges:F11_FINAL_POLICY_CHANGES.slice(1)});
  reject({finalChanges:F11_FINAL_POLICY_CHANGES.map(x=>({...x,
    status:x.status==="A"?"M":x.status}))});
  reject({finalPr:{...finalPr,merged:false}});
  reject({finalPr:{...finalPr,head:{sha:HEAD,
    repo:{full_name:"external/untrusted"}}}});
  reject({predecessorChanges:[...predecessorChanges,
    {path:"apps/ulc-linz/migrations/admin.sql",status:"A"}]});
  reject({predecessorChanges:[{path:"apps/ulc-linz/worker/ui.ts",status:"M"}]});
});

test("only known #971 cancelled Main run with three successful jobs is evidence",()=>{
  const pin=F11_CANCELLED_MAIN_CI[971];
  const run={id:pin.runId,head_sha:pin.merge,head_branch:"main",
    event:"push",path:".github/workflows/ci.yml",run_attempt:1,
    status:"completed",conclusion:"cancelled"};
  const jobs={total_count:3,jobs:pin.names.map(name=>({
    name,run_id:pin.runId,status:"completed",conclusion:"success",
  }))};
  assert.equal(verifyF11CancelledMainCI({
    prNumber:971,mergeSha:pin.merge,run,jobs,
  }),true);
  assert.throws(()=>verifyF11CancelledMainCI({
    prNumber:975,mergeSha:pin.merge,run,jobs,
  }),/F11 CUMULATIVE RELEASE STOP/);
  assert.throws(()=>verifyF11CancelledMainCI({
    prNumber:971,mergeSha:pin.merge,
    run:{...run,conclusion:"failure"},jobs,
  }),/F11 CUMULATIVE RELEASE STOP/);
  assert.throws(()=>verifyF11CancelledMainCI({
    prNumber:971,mergeSha:pin.merge,run,
    jobs:{...jobs,jobs:jobs.jobs.map((x,i)=>i===2?
      {...x,conclusion:"cancelled"}:x)},
  }),/F11 CUMULATIVE RELEASE STOP/);
});

test("V2 admission does not silently permit critical cumulative source without exact signed proof",()=>{
  const pr={...finalPr};
  const issueComments=[{user:{login:"chatgpt-codex-connector[bot]"},
    body:'<!-- codex-review-state:v1 '+
      JSON.stringify({code_review:{
        commit_sha:HEAD,status:"completed",
        has_any_findings:false,has_unresolved_findings:false,
      }})+' -->'}];
  const input={
    baseline,mainSha:SHA,pr,compare:{status:"ahead",total_commits:25,
      commits:Array.from({length:25},(_,i)=>({sha:i===24?SHA:
        String(i).padStart(40,"a")}))},
    changes:[
      {path:".github/workflows/ci.yml",status:"M"},
      {path:"apps/ulc-linz/worker/index.ts",status:"M"},
      {path:"apps/ulc-linz/worker/ui.ts",status:"M"},
    ],
    reviews:[],comments:[],issueComments,mainCiPassed:true,
    maintenanceEvidence:{mode:"f11-reviewed-cumulative",
      firstParentShas,segments,predecessorChanges,
      finalChanges:F11_FINAL_POLICY_CHANGES.map(x=>({...x})),
    },
  };
  const admitted=admitV2Release(input);
  assert.equal(admitted.sourceMode,"one-time-reviewed-F11-cumulative-source");
  assert.equal(admitted.risk,"CRITICAL");
  assert.throws(()=>admitV2Release({...input,
    maintenanceEvidence:{...input.maintenanceEvidence,
      segments:segments.map((x,i)=>i===9?
        {...x,verifiedReview:false}:x)},
  }),/F11 CUMULATIVE RELEASE STOP/);
  assert.throws(()=>admitV2Release({...input,issueComments:[]}),
    /missing independent review/);
});

test("F11 historic #975 review must retain the exact unresolved P1 finding",()=>{
  const entry=F11_SOURCE_PREDECESSORS.find(x=>x.pr===975);
  const pr={number:975,merged:true,merged_at:"2026-12-13T20:39:16Z",
    merge_commit_sha:F11_FLAWED_MAIN,head:{sha:entry.head}};
  const comment={id:4906205139,
    user:{login:"chatgpt-codex-connector[bot]"},
    original_commit_id:F11_FLAWED_MAIN,
    path:"apps/ulc-linz/worker/training-documentation-ui.ts",
    body:"P1 Badge: Serialisiere Strukturaktionen bereits vor dem Autosave-Warten "+
      "<!-- codex-code-review-finding:v1 -->"};
  const report=(commit,findings)=>({
    user:{login:"chatgpt-codex-connector[bot]"},
    updated_at:"2026-12-13T21:02:00Z",
    body:"<!-- codex-review-state:v1 "+
      JSON.stringify({code_review:{commit_sha:commit,status:"completed",
        has_any_findings:findings,has_unresolved_findings:findings}})+" -->",
  });
  const evidence={pr,reviews:[],comments:[comment],
    issueComments:[report(F11_FLAWED_MAIN,true)]};
  assert.equal(verifyF11KnownP1Finding(evidence),true);
  assert.throws(()=>verifyF11KnownP1Finding({...evidence,
    issueComments:[report(F11_FLAWED_MAIN,false)]}),
    /F11 CUMULATIVE RELEASE STOP/);
  assert.throws(()=>verifyF11KnownP1Finding({...evidence,
    issueComments:[report(entry.head,true)]}),
    /F11 CUMULATIVE RELEASE STOP/);
  assert.throws(()=>verifyF11KnownP1Finding({...evidence,
    comments:[{...comment,original_commit_id:entry.head}]}),
    /F11 CUMULATIVE RELEASE STOP/);
  assert.throws(()=>verifyF11KnownP1Finding({...evidence,
    comments:[{...comment,id:4906205140}]}),
    /F11 CUMULATIVE RELEASE STOP/);
  assert.throws(()=>verifyF11KnownP1Finding({...evidence,
    issueComments:[{...report(F11_FLAWED_MAIN,true),
      updated_at:"2026-12-13T20:35:00Z"}]}),
    /F11 CUMULATIVE RELEASE STOP/);
  reject({segments:segments.slice(0,-1)});
});
