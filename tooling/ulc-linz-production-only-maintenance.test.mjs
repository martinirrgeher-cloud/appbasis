import test from "node:test";
import assert from "node:assert/strict";
import {admitV2Release} from "./ulc-linz-release-v2-admission.mjs";
import {OPS_MODE,exactCriticalGo,isCiMaintenance,isReviewedSourceMaintenance,REVIEWED_CHAIN_LIMIT,verifyReviewedOpsChain,assertBoundMigrationEvidence} from "./ulc-linz-production-only-maintenance.mjs";
const a="a".repeat(40),b="b".repeat(40),c="c".repeat(40),d="d".repeat(40),h="e".repeat(64);
const pr=(sha,n)=>({number:n,merged:true,merged_at:"2026-12-17T20:00:00Z",merge_commit_sha:sha,
  base:{ref:"main"},head:{sha:d,repo:{full_name:"martinirrgeher-cloud/appbasis",owner:{login:"martinirrgeher-cloud"}}},
  user:{login:"martinirrgeher-cloud"}});
const ci=[{path:".github/workflows/ci.yml",status:"M"}],app=[{path:"apps/ulc-linz/worker/u12-ui.ts",status:"M"}];
const s={pr:pr(b,101),previousSha:a,changes:ci,verifiedPRGates:true,verifiedReview:true,verifiedMainCI:true,verifiedSourceTree:true};
const good={baseline:{sourceSha:a},mainSha:c,compare:{status:"ahead",total_commits:2,commits:[{sha:b},{sha:c}]},
  segments:[s],finalPr:pr(c,102),finalChanges:app,verifiedFinalSourceTree:true,changes:[...ci,...app],
  safePath:p=>p==="apps/ulc-linz/worker/u12-ui.ts",confirmation:"ULC-PRODUCTION-ONLY-APPROVED:"+c};
test("AP10-B bounded CI maintenance requires exact critical GO and verified tree, then real app",()=>{
  assert.equal(verifyReviewedOpsChain(good).sourceMode,OPS_MODE);
  assert.equal(exactCriticalGo(good.confirmation,c),true);
  assert.equal(exactCriticalGo(good.confirmation,b),false);
  const bad=x=>assert.throws(()=>verifyReviewedOpsChain({...good,...x}),/ULC RELEASE V2 STOP/);
  bad({confirmation:"ULC-PRODUCTION-ONLY-APPROVED"});bad({verifiedFinalSourceTree:false});
  bad({changes:app});bad({finalChanges:ci});bad({finalPr:{...good.finalPr,merged:false}});
  for(const field of ["verifiedPRGates","verifiedReview","verifiedMainCI","verifiedSourceTree"])
    bad({segments:[{...s,[field]:false}]});
  for(const changes of [[{path:"tooling/ulc-linz-release-v2-admission.mjs",status:"M"}],
    [{path:".github/workflows/ulc-linz-production-only-release.yml",status:"M"}],
    [{path:".github/workflows/ci.yml",status:"D"}],[{path:"tooling/ci-ulc-scope.mjs",status:"A"}],
    [...ci,{path:"apps/ulc-linz/worker/ui.ts",status:"M"}]]) {
    assert.equal(isCiMaintenance(changes),false);
    bad({segments:[{...s,changes}],changes:[...changes,...app]});
  }
  bad({segments:[{...s,previousSha:d}]});
  bad({segments:[{...s,pr:{...s.pr,head:{...s.pr.head,repo:{full_name:"other/repo"}}}}]});
});
test("AP10-B migration evidence binds both Worker sources, exact SQL/schema, run and rollback",()=>{
  const expected={previousSource:a,candidateSource:b,migrationSha256:h,oldSchemaSha256:"1".repeat(64),
    targetSchemaSha256:"2".repeat(64),fromVersion:24,toVersion:25};
  const verifiedRun={id:123,headSha:b,conclusion:"success",attempt:1,isolated:true,artifactVerified:true,artifactSha256:h};
  const proof={...expected,runId:123,oldTables:76,newTables:77,
    oldWorkerOnOldSchema:true,oldWorkerOnNewSchema:true,newWorkerOnNewSchema:true,
    exactDisposableSchema:true,unchangedPrivileges:true,oldWorkerProtectedRoutes:true,
    newWorkerProtectedRoutes:true,rollbackCompatible:true};
  const good={expected,proof,verifiedRun,artifactSha256:h};
  assert.equal(assertBoundMigrationEvidence(good),true);
  for(const [key,value] of Object.entries({candidateSource:c,migrationSha256:"3".repeat(64),
    targetSchemaSha256:"4".repeat(64),runId:124,oldWorkerOnNewSchema:false,rollbackCompatible:false,
    oldWorkerProtectedRoutes:false}))
    assert.throws(()=>assertBoundMigrationEvidence({...good,proof:{...proof,[key]:value}}),/STOP/);
  for(const delta of [{conclusion:"failure"},{headSha:c},{artifactVerified:false},{artifactSha256:"5".repeat(64)},{isolated:false},{attempt:2}])
    assert.throws(()=>assertBoundMigrationEvidence({...good,verifiedRun:{...verifiedRun,...delta}}),/STOP/);
});

test("AP10 initial policy transition admits only the exact independently proven AP9 predecessor and combined transition, then a real app",()=>{
  const base="6b778225fac98965d0186da29846462e1bf488b2", ap9="e3337f0d4f66d018f062224532d91df04d998934";
  const ap9Paths=[".github/workflows/ci.yml",".github/workflows/ulc-linz-canonical-origin-audit.yml",".github/workflows/ulc-linz-k2-offline-restore.yml","docs/ULC-LINZ-CANONICAL-URL.md","tooling/ULC-LINZ-RELEASE.md","tooling/ulc-linz-backup-freshness.mjs","tooling/ulc-linz-backup-freshness.test.mjs","tooling/ulc-linz-canonical-origin-audit.mjs","tooling/ulc-linz-canonical-origin-audit.test.mjs","tooling/ulc-linz-k2-offline-restore-workflow.test.mjs","tooling/ulc-linz-legacy-bindings-audit.mjs","tooling/ulc-linz-legacy-bindings-audit.test.mjs"].map(path=>({path,status:path.startsWith("tooling/ulc-linz-backup-freshness")?"A":"M"}));
  const transitionAdds=new Set(["tooling/ulc-linz-production-only-migration-gate.mjs","tooling/ci-ulc-scope.mjs","tooling/ulc-linz-production-only-maintenance.mjs","tooling/ulc-linz-production-only-maintenance.test.mjs"]);
  const transitionPaths=["tooling/ULC-LINZ-RELEASE.md","apps/ulc-linz/test/p4-three-protected-modules-real-role.postgres.e2e.test.ts",".github/workflows/ci.yml",".github/workflows/ulc-linz-production-only-release.yml","docs/ULC-LINZ-PLUS-DELIVERY.md","tooling/ci-exact-head-contract.test.mjs","tooling/ci-ulc-scope.mjs","tooling/ulc-linz-production-only-migration-gate.mjs","tooling/ulc-linz-production-only-contract.mjs","tooling/ulc-linz-production-only-contract.test.mjs","tooling/ulc-linz-production-only-maintenance.mjs","tooling/ulc-linz-production-only-maintenance.test.mjs","tooling/ulc-linz-production-only-release.mjs","tooling/ulc-linz-production-only-workflow.test.mjs","tooling/ulc-linz-release-v2-admission.mjs","tooling/ulc-linz-release-v2-admission.test.mjs"].map(path=>({path,status:transitionAdds.has(path)?"A":"M"}));
  const first={...s,previousSha:base,changes:ap9Paths,pr:{...pr(ap9,1005),head:{...pr(ap9,1005).head,sha:"26e5c61ecd435761bae3e8f123f1a77ae9202f1d"}}};
  const second={...s,previousSha:ap9,changes:transitionPaths,pr:{...pr(b,1013),head:{...pr(b,1013).head,ref:"audit/ulc-ap10-b-reviewed-release-20261217"}}};
  const changes=[...new Map([...ap9Paths,...transitionPaths,...app].map(x=>[x.path,x])).values()];
  const candidate={...good,baseline:{sourceSha:base},compare:{status:"ahead",total_commits:3,commits:[{sha:ap9},{sha:b},{sha:c}]},segments:[first,second],changes};
  assert.equal(verifyReviewedOpsChain(candidate).sourceMode,OPS_MODE);
  const bad=x=>assert.throws(()=>verifyReviewedOpsChain({...candidate,...x}),/ULC RELEASE V2 STOP/);
  bad({segments:[{...first,pr:{...first.pr,number:1006}},second]});
  bad({segments:[first,{...second,pr:{...second.pr,number:1014}}]});
  bad({segments:[first,{...second,pr:{...second.pr,head:{...second.pr.head,ref:"other"}}}]});
  bad({segments:[first,{...second,changes:transitionPaths.slice(1)}]});
  bad({segments:[first,{...second,verifiedSourceTree:false}]});
  bad({changes:changes.slice(1)});
  bad({baseline:{sourceSha:ap9},compare:{status:"ahead",total_commits:2,commits:[{sha:b},{sha:c}]},segments:[second]});
  const ap10="eace9b2ffdff474408278490a6cb7190643105e2";
  const followupPaths=["apps/ulc-linz/test/p4-three-protected-modules-real-role.postgres.e2e.test.ts","tooling/ulc-linz-production-only-maintenance.mjs","tooling/ulc-linz-production-only-maintenance.test.mjs","tooling/ulc-linz-production-only-migration-gate.mjs"].map(path=>({path,status:"M"}));
  const exactSecond={...second,pr:{...second.pr,merge_commit_sha:ap10}};
  const ap105="d74d88bc5e2ca49b585aa7390097969ec180d0ae";
  const third={...s,previousSha:ap10,changes:followupPaths,
    pr:{...pr(ap105,1014),head:{...pr(ap105,1014).head,sha:"252096882eef4eb63c090fe7f94a0294b1edc2f2",ref:"audit/ulc-ap10-5-canonical-http-20261218"}}};
  const cumulative=new Map();
  for(const entry of [...ap9Paths,...transitionPaths,...followupPaths,...app]){
    if(cumulative.get(entry.path)?.status!=="A")cumulative.set(entry.path,entry);
  }
  const extended={...candidate,compare:{status:"ahead",total_commits:4,commits:[{sha:ap9},{sha:ap10},{sha:ap105},{sha:c}]},
    segments:[first,exactSecond,third],changes:[...cumulative.values()]};
  assert.equal(verifyReviewedOpsChain(extended).sourceMode,OPS_MODE);
  const deny=x=>assert.throws(()=>verifyReviewedOpsChain({...extended,...x}),/ULC RELEASE V2 STOP/);
  deny({segments:[first,exactSecond,{...third,previousSha:d}]});
  deny({segments:[first,exactSecond,{...third,pr:{...third.pr,head:{...third.pr.head,ref:"other"}}}]});
  deny({segments:[first,exactSecond,{...third,changes:followupPaths.slice(1)}]});
  deny({segments:[first,exactSecond,{...third,verifiedReview:false}]});
  deny({segments:[first,exactSecond,{...third,verifiedMainCI:false}]});
  deny({baseline:{sourceSha:ap10},compare:{status:"ahead",total_commits:2,commits:[{sha:ap105},{sha:c}]},
    segments:[third],changes:[...followupPaths,...app]});
  deny({segments:[first,exactSecond,{...third,pr:{...third.pr,number:1015}}]});
  deny({segments:[first,exactSecond,{...third,pr:{...third.pr,head:{...third.pr.head,sha:d}}}]});
  const authChanges=[...followupPaths,{path:"tooling/ULC-LINZ-RELEASE.md",status:"M"}];
  const fourth={...s,previousSha:ap105,changes:authChanges,pr:{...pr(b,1015),head:{...pr(b,1015).head,ref:"audit/ulc-ap10-5-authenticated-http-20261218"}}};
  const last={...extended,compare:{status:"ahead",total_commits:5,commits:[{sha:ap9},{sha:ap10},{sha:ap105},{sha:b},{sha:c}]},segments:[first,exactSecond,third,fourth]};
  assert.equal(verifyReviewedOpsChain(last).sourceMode,OPS_MODE);
  for(const delta of [{previousSha:d},{verifiedReview:false},{verifiedMainCI:false},{changes:authChanges.slice(1)},
      {pr:{...fourth.pr,head:{...fourth.pr.head,ref:"other"}}}])
    assert.throws(()=>verifyReviewedOpsChain({...last,segments:[first,exactSecond,third,{...fourth,...delta}]}),/STOP/);
  assert.throws(()=>verifyReviewedOpsChain({...last,finalChanges:authChanges}),/STOP/);
});

test("AP10 migration readiness planner admits exactly one immutable ULC append, no historical/foreign SQL drift",async()=>{
  const {planMigrationReadiness,touchesMigration}=await import("./ulc-linz-production-only-migration-gate.mjs");
  const previous="a".repeat(40),candidate="b".repeat(40),first="apps/ulc-linz/migrations/0000_first.sql",
    next="apps/ulc-linz/migrations/0001_next.sql";
  const manifest={application:"ulc-linz",manifestVersion:1,dialect:"postgresql",
    owners:[{id:"ulc-linz-lifecycle",root:"apps/ulc-linz",schemaVersion:1,migrations:[first]}]};
  const target={...manifest,owners:[{...manifest.owners[0],schemaVersion:2,migrations:[first,next]}]};
  const good={previousSource:previous,candidateSource:candidate,oldManifest:manifest,targetManifest:target,
    readText:(_sha,path)=>path};
  const result=planMigrationReadiness(good);
  assert.equal(result.migrationPath,next);
  assert.equal(result.fromVersion,1);assert.equal(result.toVersion,2);
  assert.match(result.migrationSha256,/^[a-f0-9]{64}$/);
  assert.notEqual(result.oldSchemaSourceSha256,result.targetSchemaSourceSha256);
  const bad=x=>assert.throws(()=>planMigrationReadiness({...good,...x}),/AP10 MIGRATION READINESS STOP/);
  bad({targetManifest:manifest});bad({previousSource:candidate});
  bad({readText:(sha,path)=>path===first?sha:path});
  bad({targetManifest:{...target,owners:[{...target.owners[0],schemaVersion:3,migrations:[first,next,"other.sql"]}]}});
  bad({oldManifest:{...manifest,owners:[{...manifest.owners[0],id:"foreign"}]},
    targetManifest:{...target,owners:[{...target.owners[0],id:"foreign"}]}});
  bad({readText:(sha,path)=>path.includes("t29-exercise-options")?sha:path});
  assert.equal(touchesMigration([next]),true);assert.equal(touchesMigration(["packages/identity/drizzle/next.sql"]),true);
  assert.equal(touchesMigration(["apps/ulc-linz/worker/u12-ui.ts"]),false);
});

test("AP10 candidate migration requires one actual passing test, never a skipped test",async()=>{
  const {verifyReadinessReport}=await import("./ulc-linz-production-only-migration-gate.mjs");
  const proof={success:true,numPassedTests:1,numFailedTests:0,testResults:[{assertionResults:[
    {title:"AP10 historical V24 readiness regression",status:"skipped"},
    {title:"AP10 candidate migration readiness gate",status:"passed"}]}]};
  assert.equal(verifyReadinessReport(proof),true);
  for(const delta of [{success:false},{numPassedTests:0},{numFailedTests:1},
    {testResults:[]},{testResults:[{assertionResults:[{title:"unrelated",status:"passed"}]}]},
    {testResults:[{assertionResults:[{title:"AP10 candidate migration readiness gate",status:"skipped"}]}]}])
    assert.throws(()=>verifyReadinessReport({...proof,...delta}),/AP10 MIGRATION READINESS STOP/);
});

// Regression for the actual V27 → QA-05 path inventories (not PR/SHA allowlists).
test("QA-05 reviewed post-V27 maintenance chain admits seven maintenance packages and next real app",()=>{
  const inventories=[[{"path":".github/workflows/ulc-linz-k2-offline-restore.yml","status":"M"},{"path":"tooling/ulc-linz-k2-offline-restore-workflow.test.mjs","status":"M"},{"path":"tooling/ulc-linz-k2-restore-integrity.postgres.test.mjs","status":"M"}],[{"path":".github/workflows/ulc-linz-production-only-source-policy.yml","status":"M"},{"path":"tooling/ulc-linz-production-only-ap12.mjs","status":"M"},{"path":"tooling/ulc-linz-production-only-ap12.test.mjs","status":"M"},{"path":"tooling/ulc-linz-production-only-release.mjs","status":"M"},{"path":"tooling/ulc-linz-production-only-workflow.test.mjs","status":"M"}],[{"path":"tooling/ulc-linz-k2-backup-plan.mjs","status":"M"},{"path":"tooling/ulc-linz-production-only-ap13.mjs","status":"M"},{"path":"tooling/ulc-linz-production-only-contract.test.mjs","status":"M"},{"path":"tooling/ulc-linz-production-only-release.mjs","status":"M"},{"path":"tooling/ulc-linz-production-only-schema-catalog.mjs","status":"A"},{"path":"tooling/ulc-linz-production-only-workflow.test.mjs","status":"M"},{"path":"tooling/ulc-linz-v27-release-readiness.test.mjs","status":"M"}],[{"path":".github/workflows/ci.yml","status":"M"},{"path":"tooling/ulc-linz-retired-oneoff-production-releases.test.mjs","status":"M"}],[{"path":".github/workflows/ci.yml","status":"M"},{"path":"docs/ULC-LINZ-PLUS-DELIVERY.md","status":"M"},{"path":"tooling/ci-exact-head-contract.test.mjs","status":"M"},{"path":"tooling/ci-ulc-scope.mjs","status":"M"}],[{"path":".github/workflows/ci.yml","status":"M"},{"path":"docs/ULC-LINZ-PLUS-DELIVERY.md","status":"M"},{"path":"tooling/ci-exact-head-contract.test.mjs","status":"M"},{"path":"tooling/ci-ulc-scope.mjs","status":"M"}],[{"path":"AGENTS.md","status":"M"},{"path":"docs/ULC-LINZ-PLUS-DELIVERY.md","status":"M"},{"path":"tooling/ulc-linz-release-v2-admission.mjs","status":"M"},{"path":"tooling/ulc-linz-release-v2-admission.test.mjs","status":"M"},{"path":"tooling/ulc-linz-production-only-release.mjs","status":"M"},{"path":"tooling/ulc-linz-production-only-maintenance.mjs","status":"M"},{"path":"tooling/ulc-linz-production-only-maintenance.test.mjs","status":"M"}]];
  const shas=inventories.map((_,i)=>(i+1).toString(16).padStart(40,"0"));
  const segments=inventories.map((changes,i)=>({...s,changes,previousSha:i?shas[i-1]:a,pr:pr(shas[i],200+i)}));
  const cumulative=new Map();
  for(const entry of [...inventories.flat(),...app])if(cumulative.get(entry.path)?.status!=="A")cumulative.set(entry.path,entry);
  const candidate={...good,postV27:true,verifiedFinalPRGates:true,segments,changes:[...cumulative.values()],
    compare:{status:"ahead",total_commits:shas.length+1,commits:[...shas,c].map(sha=>({sha}))}};
  assert.ok(inventories.every(isReviewedSourceMaintenance));
  assert.equal(verifyReviewedOpsChain(candidate).sourceMode,OPS_MODE);
  const input={...candidate,baseline:{sourceSha:a,productionVersion:"11111111-2222-4333-8444-555555555555",deploymentReceiptId:1,runId:2,environment:"ulc-linz-production-only-evidence"},
    pr:candidate.finalPr,mainCiPassed:true,reviews:[],comments:[],
    issueComments:[{user:{login:"chatgpt-codex-connector[bot]"},body:"<!-- codex-review-state:v1 "+JSON.stringify({code_review:{commit_sha:d,status:"completed",has_any_findings:false,has_unresolved_findings:false}})+" -->"}],
    maintenanceEvidence:{mode:OPS_MODE,postV27:true,segments,finalChanges:app,verifiedFinalPRGates:true,verifiedFinalSourceTree:true}};
  assert.equal(admitV2Release(input).sourceMode,OPS_MODE);
  assert.throws(()=>admitV2Release({...input,issueComments:[]}),/STOP/);
  const swapped=[...segments.slice(0,-1),{...segments.at(-1),changes:app}];
  assert.equal(verifyReviewedOpsChain({...candidate,segments:swapped,finalChanges:inventories.at(-1)}).sourceMode,OPS_MODE);
  const deny=delta=>assert.throws(()=>verifyReviewedOpsChain({...candidate,...delta}),/ULC RELEASE V2 STOP/);
  deny({postV27:false});deny({verifiedFinalPRGates:false});deny({verifiedFinalSourceTree:false});deny({confirmation:"ULC-PRODUCTION-ONLY-APPROVED"});
  deny({finalChanges:inventories.at(-1)});deny({changes:candidate.changes.slice(1)});
  deny({compare:{...candidate.compare,total_commits:REVIEWED_CHAIN_LIMIT+1}});
  for(const field of ["verifiedReview","verifiedPRGates","verifiedMainCI","verifiedSourceTree"])
    deny({segments:[...segments.slice(0,-1),{...segments.at(-1),[field]:false}]});
  for(const path of ["apps/ulc-linz/worker/auth.ts","apps/ulc-linz/migrations/next.sql","apps/ulc-linz/wrangler.toml",".github/workflows/ulc-linz-production-only-release.yml","tooling/unknown.mjs"]){
    const changes=[...inventories.at(-1),{path,status:"M"}];
    assert.equal(isReviewedSourceMaintenance(changes),false);
    deny({segments:[...segments.slice(0,-1),{...segments.at(-1),changes}]});
  }
  assert.equal(isReviewedSourceMaintenance([{path:"AGENTS.md",status:"D"}]),false);
  assert.equal(isReviewedSourceMaintenance([{path:"tooling/ulc-linz-production-only-release.mjs",status:"A"}]),false);
});

test("CI registry-only maintenance retains exact independent review, tree, Main CI and real app gates",()=>{
  const helper={path:"tooling/postgres-test-image.mjs",status:"M"};
  const registry=[...ci,helper,
    {path:"tooling/ulc-linz-production-only-maintenance.mjs",status:"M"},
    {path:"tooling/ulc-linz-production-only-maintenance.test.mjs",status:"M"}];
  assert.equal(isReviewedSourceMaintenance(registry),true);
  assert.equal(isCiMaintenance(registry),false);
  for(const status of ["A","D","R"])assert.equal(isReviewedSourceMaintenance([{...helper,status}]),false);
  const candidate={...good,postV27:true,verifiedFinalPRGates:true,
    segments:[{...s,changes:registry}],changes:[...registry,...app]};
  assert.equal(verifyReviewedOpsChain(candidate).sourceMode,OPS_MODE);
  for(const field of ["verifiedPRGates","verifiedReview","verifiedMainCI","verifiedSourceTree"])
    assert.throws(()=>verifyReviewedOpsChain({...candidate,segments:[{...candidate.segments[0],[field]:false}]}),/STOP/);
  assert.throws(()=>verifyReviewedOpsChain({...candidate,finalChanges:registry,changes:registry}),/STOP/);
});

import {reviewInventoryDigest} from "./ulc-linz-production-only-ap20.mjs";
import {ap20DecisionFixture} from "./ulc-linz-production-only-ap20.test.mjs";
const ap20Flags={authorizationChanged:false,dataAccessChanged:false,dataWriteChanged:false,
  schemaChanged:false,securityControlsChanged:false,releasePolicyChanged:false,
  testProtectionReduced:false,uncertainScope:false};
function ap20Proof(prior,previousSha,changes){
  const inventory=changes.map(x=>({...x,beforeSha:"1".repeat(40),afterSha:"2".repeat(40),
    beforeMode:"100644",afterMode:"100644"}));
  const assessment={...ap20Flags,prNumber:prior.number,baseSha:previousSha,headSha:prior.head.sha,
    diffReviewed:true,inventorySha256:reviewInventoryDigest({baseSha:previousSha,headSha:prior.head.sha,changes:inventory})};
  const created="2026-12-17T19:00:00Z";
  const marker={id:1,user:{login:"martinirrgeher-cloud",type:"User"},author_association:"OWNER",created_at:created,updated_at:created,
    body:"<!-- ulc-ap20-scope:v2 "+JSON.stringify(assessment)+" -->"};
  return {reviewEvidence:{baseSha:previousSha,headSha:prior.head.sha,mergedSha:prior.merge_commit_sha,
    inventory,patchProofs:changes.map(x=>({...x,noncritical:true})),verifiedTree:true,
    verifiedPRGates:true,policyAlreadyPresent:true,decision:ap20DecisionFixture(prior,previousSha,marker)},reviews:[],comments:[],issueComments:[marker]};
}
const signed={sourceSha:a,productionVersion:"11111111-2222-4333-8444-555555555555",
  deploymentReceiptId:1,runId:2,environment:"ulc-linz-production-only-evidence"};
const ap20Pr=(sha,n)=>({...pr(sha,n),created_at:"2026-12-17T18:00:00Z"});
test("AP20 direct FAST and STANDARD app release require exact assessment, not independent review",()=>{
 for(const path of ["apps/ulc-linz/worker/start-help-ui.ts","apps/ulc-linz/worker/design-system.ts",
  "apps/ulc-linz/src/layout.css"]){
  const changes=[{path,status:"M"}],p=ap20Pr(b,2100);
  const proof=ap20Proof(p,a,changes);
  const input={baseline:signed,mainSha:b,pr:p,compare:{status:"ahead",total_commits:1,commits:[{sha:b}]},
    changes,ap20Review:proof.reviewEvidence,reviews:proof.reviews,comments:proof.comments,
    issueComments:proof.issueComments,mainCiPassed:true};
  const plan=admitV2Release(input);
  assert.equal(plan.reviewBasis,"verified-ap20-exact-scope");
  assert.equal(plan.risk,path.endsWith("design-system.ts")?"STANDARD":"FAST");
  for(const delta of [{ap20Review:undefined},{mainCiPassed:false},{issueComments:[]},
    {ap20Review:{...proof.reviewEvidence,verifiedTree:false}},
    {ap20Review:{...proof.reviewEvidence,policyAlreadyPresent:false}},
    {ap20Review:{...proof.reviewEvidence,decision:{...proof.reviewEvidence.decision,statuses:[]}}},
    {issueComments:[...proof.issueComments,{user:{login:"martinirrgeher-cloud"},body:"STOP"}]},
    {changes:[...changes,{path:"apps/ulc-linz/worker/index.ts",status:"M"}]}])
    assert.throws(()=>admitV2Release({...input,...delta}),/STOP/);
 }
});
test("AP20 policy first requires independent review; later FAST release retains cumulative CRITICAL risk",()=>{
 const policy=[{path:"tooling/ulc-linz-production-only-ap20.mjs",status:"A"},
  {path:"AGENTS.md",status:"M"},{path:".github/workflows/ulc-linz-production-only-ap20-decision.yml",status:"A"},
  {path:"tooling/ulc-linz-production-only-ap20-decision.mjs",status:"A"}];
 const final=[{path:"apps/ulc-linz/worker/start-help-ui.ts",status:"M"}];
 const prior={...s,changes:policy,pr:ap20Pr(b,2200)};
 const p=ap20Pr(c,2201),proof=ap20Proof(p,b,final);
 const maintenanceEvidence={mode:OPS_MODE,postV27:true,segments:[prior],finalChanges:final,
  verifiedFinalPRGates:true,verifiedFinalSourceTree:true};
 const input={baseline:signed,mainSha:c,pr:p,compare:{status:"ahead",total_commits:2,commits:[{sha:b},{sha:c}]},
  changes:[...policy,...final],ap20Review:proof.reviewEvidence,reviews:proof.reviews,comments:proof.comments,
  issueComments:proof.issueComments,mainCiPassed:true,maintenanceEvidence,confirmation:"ULC-PRODUCTION-ONLY-APPROVED:"+c};
 assert.equal(admitV2Release(input).risk,"CRITICAL");
 assert.equal(admitV2Release(input).reviewBasis,"verified-ap20-exact-scope");
 for(const delta of [{maintenanceEvidence:{...maintenanceEvidence,segments:[{...prior,verifiedReview:false}]}},
  {maintenanceEvidence:{...maintenanceEvidence,verifiedFinalPRGates:false}},
  {maintenanceEvidence:{...maintenanceEvidence,verifiedFinalSourceTree:false}},
  {confirmation:"ULC-PRODUCTION-ONLY-APPROVED"},{ap20Review:{...proof.reviewEvidence,policyAlreadyPresent:false}}])
  assert.throws(()=>admitV2Release({...input,...delta}),/STOP/);
});
test("AP20 cumulative normal app changes retain separate authenticated evidence for each segment",()=>{
 const first=[{path:"apps/ulc-linz/worker/start-help-ui.ts",status:"M"}],
  last=[{path:"apps/ulc-linz/worker/design-system.ts",status:"M"}];
 const p1=ap20Pr(b,2300),p2=ap20Pr(c,2301);
 const firstProof=ap20Proof(p1,a,first),finalProof=ap20Proof(p2,b,last);
 const segment={pr:p1,previousSha:a,changes:first,verifiedPRGates:true,
  verifiedReview:false,verifiedMainCI:true,verifiedSourceTree:true,ap20Review:firstProof};
 const maintenanceEvidence={mode:"reviewed-bounded-app-chain",segments:[segment],finalChanges:last};
 const input={baseline:signed,mainSha:c,pr:p2,compare:{status:"ahead",total_commits:2,commits:[{sha:b},{sha:c}]},
  changes:[...first,...last],maintenanceEvidence,ap20Review:finalProof.reviewEvidence,
  reviews:[],comments:[],issueComments:finalProof.issueComments,mainCiPassed:true};
 assert.equal(admitV2Release(input).risk,"STANDARD");
 const revoked={...firstProof,reviewEvidence:{...firstProof.reviewEvidence,decision:{...firstProof.reviewEvidence.decision,
  statuses:[...firstProof.reviewEvidence.decision.statuses,{...firstProof.reviewEvidence.decision.statuses[0],id:777,state:"failure"}]}}};
 for(const delta of [{ap20Review:undefined},{ap20Review:revoked},{verifiedPRGates:false},{verifiedMainCI:false},{verifiedSourceTree:false}])
  assert.throws(()=>admitV2Release({...input,maintenanceEvidence:{...maintenanceEvidence,
    segments:[{...segment,...delta}]}}),/STOP/);
});

test("reviewed UI composition: generic shell wiring, exact reviewed cumulative chain, fail closed",async()=>{
  const {isReviewedUiComposition,REVIEWED_UI_PATH}=await import("./ulc-linz-production-only-maintenance.mjs");
  const shell=[
    'import { ULC_EXISTING_HTML, ULC_EXISTING_CSS } from "./existing-ui";',
    'export const ULC_LINZ_APP_HTML = `<html>',
    '<div class="app-nav__overflow-footer">',
    '  <a href="/privacy">Privacy</a>','</div>',
    '${ULC_EXISTING_HTML}','`;',
    'export const ULC_LINZ_APP_CORE_CSS = `',
    '${ULC_EXISTING_CSS}','`;',
    'export const ULC_LINZ_APP_SCRIPT = `',
    'if (!hasPermission) return;','`;','',
  ].join("\n");
  const updated=shell.replace('ULC_EXISTING_HTML, ULC_EXISTING_CSS','ULC_EXISTING_CSS')
    .replace('export const ULC_LINZ_APP_HTML','import { ULC_EXAMPLE_HTML, ULC_EXAMPLE_CSS, ULC_EXAMPLE_SCRIPT } from "./example-ui";\nexport const ULC_LINZ_APP_HTML')
    .replace('  <a href','  <button class="app-nav__link" type="button" id="ulc-example" aria-haspopup="dialog" aria-controls="ulc-example-dialog">Example</button>\n  <a href')
    .replace('${ULC_EXISTING_HTML}','${ULC_EXAMPLE_HTML}')
    .replace('${ULC_EXISTING_CSS}','${ULC_EXISTING_CSS}\n${ULC_EXAMPLE_CSS}')
    .replace('if (!hasPermission) return;','if (!hasPermission) return;\n${ULC_EXAMPLE_SCRIPT}');
  const safePath=p=>/^apps\/ulc-linz\/worker\/(existing|example|u12)-ui\.ts$/.test(p);
  assert.equal(isReviewedUiComposition(shell,updated,safePath),true);
  // The surrounding source is a JavaScript template literal. Escaped markup
  // in the source label must not become active HTML when the template cooks.
  const escapedLabels=[
    "\\x3c/button\\x3e\\x3ca href=/logout\\x3e",
    "\\u003c/button\\u003e\\u003ca href=/logout\\u003e",
    "\\u{3c}img src=x onerror=alert(1)\\u{3e}",
    "\\\\", "Text\twith control",
  ];
  const escapedCandidates=escapedLabels.map(label=>updated.replace(">Example</button>",()=>">"+label+"</button>"));
  for(const candidate of escapedCandidates)
    assert.equal(isReviewedUiComposition(shell,candidate,safePath),false);

  for(const candidate of [updated.replace('!hasPermission','hasPermission'),
    updated.replace('example-ui','auth-ui'),updated.replace('type="button"','onclick="evil()" type="button"'),
    updated.replace('${ULC_EXAMPLE_SCRIPT}','${ULC_EXAMPLE_SCRIPT}\nfetch("/secret");'),
    updated.replace('${ULC_EXAMPLE_HTML}','${ULC_EXAMPLE_CSS}'),
    updated.replace('  <a href="/privacy">Privacy</a>','  <a href="/other">Privacy</a>')]){
    assert.equal(isReviewedUiComposition(shell,candidate,safePath),false);
  }
  const ui=[{path:REVIEWED_UI_PATH,status:"M"},{path:"apps/ulc-linz/worker/example-ui.ts",status:"A"}];
  const proof={base:a,head:d,main:b,verifiedTree:true,verifiedPRGates:true,before:shell,after:updated};
  const segment={...s,changes:ui,uiComposition:proof};
  const policy=[{path:"tooling/ulc-linz-production-only-maintenance.mjs",status:"M"}];
  const input={...good,postV27:true,verifiedFinalPRGates:true,segments:[segment],
    finalChanges:policy,changes:[...ui,...policy],safePath};
  assert.equal(verifyReviewedOpsChain(input).sourceMode,OPS_MODE);
  for(const bad of [{...segment,uiComposition:undefined},{...segment,verifiedReview:false},
    {...segment,uiComposition:{...proof,head:a}},{...segment,uiComposition:{...proof,verifiedTree:false}},
    {...segment,uiComposition:{...proof,after:updated.replace('!hasPermission','hasPermission')}}]){
    assert.throws(()=>verifyReviewedOpsChain({...input,segments:[bad]}),/ULC RELEASE V2 STOP/);
  }
  assert.throws(()=>verifyReviewedOpsChain({...input,confirmation:"GO"}),/ULC RELEASE V2 STOP/);
  const chain={...input,finalChanges:app,changes:[...ui,...app]};
  assert.equal(verifyReviewedOpsChain(chain).reviewedUiOnlyChain,true);
  // Direct reviewed shell changes use the same proof, with a different SHA
  // binding and no AP20 review exemption.
  const baseline={sourceSha:a,productionVersion:"11111111-2222-4333-8444-555555555555",
    deploymentReceiptId:1,runId:1,environment:"ulc-linz-production-only-evidence"};
  const bot={user:{login:"chatgpt-codex-connector[bot]"},body:"<!-- codex-review-state:v1 "+
    JSON.stringify({code_review:{commit_sha:d,status:"completed",has_any_findings:false,has_unresolved_findings:false}})+" -->"};
  const direct={baseline,mainSha:b,pr:pr(b,101),compare:{status:"ahead",total_commits:1,commits:[{sha:b}]},
    changes:ui,uiComposition:proof,confirmation:"ULC-PRODUCTION-ONLY-APPROVED:"+b,
    reviews:[],comments:[],issueComments:[bot],mainCiPassed:true};
  assert.equal(admitV2Release(direct).risk,"STANDARD");
  for(const candidate of escapedCandidates){
    const badProof={...proof,after:candidate};
    assert.throws(()=>admitV2Release({...direct,uiComposition:badProof}),/ULC RELEASE V2 STOP/);
    assert.throws(()=>verifyReviewedOpsChain({...input,segments:[{...segment,uiComposition:badProof}]}),/ULC RELEASE V2 STOP/);
  }

  for(const bad of [{uiComposition:undefined},{issueComments:[]},{confirmation:"GO"},
    {changes:[...ui,{path:"apps/ulc-linz/worker/auth.ts",status:"M"}]},
    {changes:[...ui,{path:"apps/ulc-linz/worker/app.ts",status:"M"}]}]){
    assert.throws(()=>admitV2Release({...direct,...bad}),/ULC RELEASE V2 STOP/);
  }
  const cumulative={...direct,mainSha:c,pr:pr(c,102),compare:input.compare,changes:input.changes,
    confirmation:input.confirmation,uiComposition:undefined,
    maintenanceEvidence:{mode:OPS_MODE,postV27:true,segments:[segment],finalChanges:policy,
      verifiedFinalPRGates:true,verifiedFinalSourceTree:true}};
  assert.equal(admitV2Release(cumulative).risk,"CRITICAL");
});
