import test from "node:test";
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {readFileSync} from "node:fs";
import {AP51_LIVE} from "./ulc-linz-production-only-reconcile.mjs";
import {AP12_HISTORY,AP12_MODE,ap12Docs,isAp12QuotaOnly,isAp12Recovery,
  requiresSourcePolicy,verifyAp12Segment} from "./ulc-linz-production-only-ap12.mjs";
import {admitV2Release,verifyV2PRGates,isInertDocumentationChanges} from "./ulc-linz-release-v2-admission.mjs";
import {readChangedPaths} from "./ulc-linz-production-only-release.mjs";

const root=fileURLToPath(new URL("../",import.meta.url));
const git=(...args)=>execFileSync("git",args,{cwd:root,encoding:"utf8"}).trim();
const repo={full_name:"martinirrgeher-cloud/appbasis",owner:{login:"martinirrgeher-cloud"}};
const bot="chatgpt-codex-connector[bot]";
const anchor=AP12_HISTORY[0],app=AP12_HISTORY.at(-1);
const baseline={sourceSha:anchor.merge,productionVersion:AP51_LIVE.productionVersion,
  deploymentReceiptId:8644775682,runId:50150942525,environment:"ulc-linz-production-only-evidence"};
const pull=({number,head,merge},previousSha)=>({number,merge_commit_sha:merge,merged:true,
  merged_at:"2026-12-19T13:22:20Z",user:repo.owner,base:{ref:"main",sha:previousSha,repo},
  head:{sha:head,ref:"codex/ap12-release-recovery",repo}});

// Git history and net diffs are real. Remote decisions and the future PR
// are unit-test inputs only. No GitHub, provider or dispatch access here.
const history=AP12_HISTORY.map((pin,i)=>{
  const previousSha=i?AP12_HISTORY[i-1].merge:AP51_LIVE.sourceSha;
  const [parent,tree]=git("show","-s","--format=%P %T",pin.merge).split(" ");
  assert.equal(parent,previousSha);
  const changes=readChangedPaths(previousSha+".."+pin.merge);
  return {pr:pull(pin,previousSha),previousSha,tree,changes,policyRequired:requiresSourcePolicy(changes),
    verifiedSourceTree:true,verifiedMainCI:true,verifiedPRGates:true,
    verifiedReview:pin.number!==1017,quotaOnly:pin.number===1017};
});
const finalChanges=[
  "M ULC-LINZ-RELEASE.md","A ulc-linz-production-only-ap12.mjs",
  "A ulc-linz-production-only-ap12.test.mjs","M ulc-linz-production-only-release.mjs",
  "M ulc-linz-release-v2-admission.mjs","M ulc-linz-release-v2-admission.test.mjs",
].map(line=>({path:"tooling/"+line.slice(2),status:line[0]}));
const head="a".repeat(40),mainSha="b".repeat(40);
const finalTree="c".repeat(40);
const commits=AP12_HISTORY.map(({merge},i)=>({
  parents:[{sha:merge}],sha:AP12_HISTORY[i+1]?.merge??mainSha,
  commit:{tree:{sha:AP12_HISTORY[i+1]?.tree??finalTree}},
}));
const net=readChangedPaths(anchor.merge+".."+app.merge);
const changes=[...net,...finalChanges.filter(x=>!net.some(y=>y.path===x.path))];
const liveNet=readChangedPaths(AP51_LIVE.sourceSha+".."+app.merge);
const liveChanges=[...liveNet,...finalChanges.filter(x=>!liveNet.some(y=>y.path===x.path))];
const candidate={baseline,mainSha,changes,compare:{status:"ahead",total_commits:commits.length,commits,
    base_commit:{sha:anchor.merge},merge_base_commit:{sha:anchor.merge},ahead_by:commits.length,behind_by:0},
  pr:pull({number:2000,head,merge:mainSha},app.merge),mainCiPassed:true,
  confirmation:"ULC-PRODUCTION-ONLY-APPROVED:"+mainSha,reviews:[],comments:[],
  issueComments:[{user:{login:bot},body:'<!-- codex-review-state:v1 '+JSON.stringify({
    code_review:{commit_sha:head,status:"completed",has_any_findings:false,has_unresolved_findings:false},
  })+' -->'}],
  maintenanceEvidence:{mode:AP12_MODE,liveSourceSha:AP51_LIVE.sourceSha,segments:history.slice(1),
    finalChanges,liveChanges,finalTree,verifiedFinalPRGates:true,verifiedFinalSourceTree:true,finalPolicyRequired:true}};

test("AP12 verifies the actual reconciled history, policy per segment and cumulative critical risk",()=>{
  assert.equal(history.length,9);
  history.forEach((s,i)=>verifyAp12Segment(AP12_HISTORY[i],s));
  assert.deepEqual(history.filter(x=>x.policyRequired).map(x=>x.pr.number),[1011,1013,1014,1015,1016]);
  assert.equal(requiresSourcePolicy(net),true);
  assert.equal(requiresSourcePolicy(history.at(-1).changes),false);
  assert.equal(isAp12Recovery({...candidate,mainSha:app.merge,compare:{
    status:"ahead",total_commits:8,commits:commits.slice(0,-1)}}),false);
  const plan=admitV2Release(candidate);
  assert.equal(plan.sourceMode,AP12_MODE);
  assert.equal(plan.risk,"CRITICAL");
  assert.equal(plan.additiveMigration,undefined);
  assert.ok(plan.sourceDiffPaths.includes("apps/ulc-linz/worker/ui.ts"));
  assert.ok(plan.sourceDiffPaths.includes("tooling/test-fixtures/ulc-linz-ap106-migration-gate.sql"));
});

test("AP12 rejects drift at every historical segment, including overwritten tooling",()=>{
  for(const [i,s] of history.entries()){
    const check=patch=>assert.throws(()=>verifyAp12Segment(AP12_HISTORY[i],{...s,...patch}),/STOP/);
    check({tree:head});check({previousSha:head});check({policyRequired:!s.policyRequired});
    check({pr:{...s.pr,head:{...s.pr.head,sha:head}}});
    check({pr:{...s.pr,number:9000}});
    check({changes:[...s.changes,{status:"M",path:"tooling/unlisted.mjs"}]});
    check({changes:s.changes.map((x,j)=>j?x:{...x,status:"D"})});
    for(const key of ["verifiedPRGates","verifiedMainCI","verifiedSourceTree",s.quotaOnly?"quotaOnly":"verifiedReview"])
      check({[key]:false});
  }
});

test("AP12 permits no generic policy tail, extra segment, unbound GO or missing final gates",()=>{
  const reject=patch=>assert.throws(()=>admitV2Release({...candidate,...patch}),/STOP/);
  const badEvidence=patch=>reject({maintenanceEvidence:{...candidate.maintenanceEvidence,...patch}});
  reject({confirmation:"ULC-PRODUCTION-ONLY-APPROVED"});
  reject({confirmation:"ULC-PRODUCTION-ONLY-APPROVED:"+app.merge});
  reject({baseline:{...baseline,deploymentReceiptId:1}});
  reject({baseline:{...baseline,runId:1}});
  reject({baseline:{...baseline,sourceSha:AP51_LIVE.sourceSha}});
  reject({compare:{...candidate.compare,commits:[...commits].reverse()}});
  reject({compare:{status:"ahead",commits:[{sha:head},...commits],total_commits:10}});
  reject({pr:{...candidate.pr,head:{...candidate.pr.head,ref:"other"}}});
  reject({mainCiPassed:false});reject({issueComments:[]});reject({changes:changes.slice(1)});
  badEvidence({finalTree:head});
  badEvidence({liveChanges:changes});
  badEvidence({liveChanges:liveChanges.map(x=>x.path.endsWith("reconcile.yml")?{...x,status:"M"}:x)});
  badEvidence({liveSourceSha:anchor.merge});badEvidence({segments:history.slice(2)});
  for(const k of ["verifiedFinalSourceTree","verifiedFinalPRGates","finalPolicyRequired"])badEvidence({[k]:false});
  for(const path of ["apps/ulc-linz/worker/ui.ts",".github/workflows/ci.yml","tooling/new.sql"])
    badEvidence({finalChanges:[...finalChanges.slice(1),{path,status:"M"}]});
});

test("AP12 skipped jobs and quota evidence are confined to the pinned documentation",()=>{
  const docs=history.find(x=>x.pr.number===1017);
  assert.ok(ap12Docs(docs.pr,docs.changes));
  assert.equal(isInertDocumentationChanges(docs.changes),false);
  assert.equal(ap12Docs(docs.pr,docs.changes.slice(1)),false);
  assert.equal(ap12Docs({...docs.pr,number:1018},docs.changes),false);
  for(const patch of [{},{comments:[{}]},{reviews:[{state:"CHANGES_REQUESTED"}]},
    {issueComments:[{user:{login:bot},id:7849961060,body:"failed"}]}])
    assert.equal(isAp12QuotaOnly({...docs,reviews:[],comments:[],issueComments:[],...patch}),false);
});

test("AP12 protected policy workflow remains mandatory, with exact path filter parity",()=>{
  const source=readFileSync(root+".github/workflows/ulc-linz-production-only-source-policy.yml","utf8");
  const patterns=[...source.split("\n  push:")[0].matchAll(/- "([^"]+)"/g)].map(x=>x[1]);
  assert.equal(patterns.length,6);
  for(const path of patterns)assert.equal(requiresSourcePolicy([{path:path.replace("*","ap12")}]),true);
  const pr=candidate.pr;
  function check(file,names,id){
    const run={id,event:"pull_request",path:".github/workflows/"+file+".yml",head_sha:head,
      head_branch:pr.head.ref,status:"completed",conclusion:"success",run_attempt:1,
      pull_requests:[{number:pr.number,head:{sha:head}}]};
    return {inventory:{total_count:1,workflow_runs:[run]},jobs:{total_count:names.length,
      jobs:names.map(name=>({name,run_id:id,status:"completed",conclusion:"success",run_attempt:1}))}};
  }
  const checks={ci:check("ci",["PR scope","Quality gate","Identity PostgreSQL E2E"],1),
    risk:check("appbasis-release-v2-policy",["Classify actual Git diff, verify tests (NO PROVIDER WRITE)"],2),
    policy:{inventory:{total_count:0,workflow_runs:[]}}};
  assert.ok(verifyV2PRGates({pr,checks,requirePolicy:requiresSourcePolicy(history.at(-1).changes)}));
  assert.throws(()=>verifyV2PRGates({pr,checks,requirePolicy:requiresSourcePolicy(finalChanges)}),/missing or repeated: policy/);
  checks.policy=check("ulc-linz-production-only-source-policy",["source-policy-no-provider"],3);
  assert.ok(verifyV2PRGates({pr,checks,requirePolicy:true}));
  for(const k of ["risk","policy","ci"]){
    const bad=structuredClone(checks);
    bad[k].jobs.jobs[0].conclusion="skipped";
    assert.throws(()=>verifyV2PRGates({pr,checks:bad,requirePolicy:true}),/STOP/);
  }
});
