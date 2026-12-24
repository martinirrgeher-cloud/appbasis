import test from "node:test";
import assert from "node:assert/strict";
import {classifyReviewCandidate,reviewInventoryDigest,isAp20PatchNoncritical,verifyAp20ReviewAdmission,buildAp20AssessmentComment} from "./ulc-linz-production-only-ap20.mjs";
const baseSha="a".repeat(40),headSha="b".repeat(40);
const f=(path,more={})=>({path,status:"M",beforeSha:"c".repeat(40),
  afterSha:"d".repeat(40),beforeMode:"100644",afterMode:"100644",...more});
const flags={authorizationChanged:false,dataAccessChanged:false,dataWriteChanged:false,
  schemaChanged:false,securityControlsChanged:false,releasePolicyChanged:false,
  testProtectionReduced:false,uncertainScope:false};
function input(changes){const data={baseSha,headSha,changes};return {...data,assessment:{
  ...flags,baseSha,headSha,diffReviewed:true,inventorySha256:reviewInventoryDigest(data)}};}
test("FAST layout/help UI can be noncritical; no deployment grant",()=>{
  for(const path of ["apps/ulc-linz/src/layout.css","apps/ulc-linz/worker/start-help-ui.ts"]){
    const result=classifyReviewCandidate(input([f(path)]));
    assert.equal(result.reviewRisk,"FAST");assert.equal(result.requiresIndependentReview,false);
    assert.equal(result.deploymentAuthorized,false);
  }
});
test("STANDARD pure domain/controller with focused test qualifies",()=>{
 const r=classifyReviewCandidate(input([f("apps/ulc-linz/worker/exercise-catalog-domain.ts"),
 f("apps/ulc-linz/test/exercise-catalog-domain.test.ts")]));
 assert.equal(r.reviewRisk,"STANDARD");assert.equal(r.requiresIndependentReview,false);
});
test("new regular source is possible; unknown modes or file identity fail",()=>{
 const file=f("apps/ulc-linz/worker/help-panel-ui.ts",{status:"A",beforeSha:null,beforeMode:null});
 assert.equal(classifyReviewCandidate(input([file])).reviewRisk,"FAST");
 for(const bad of [{afterMode:"120000"},{afterSha:null},{beforeSha:baseSha},{status:"R"}])
  assert.equal(classifyReviewCandidate({baseSha,headSha,changes:[{...file,...bad}]}).reviewRisk,"CRITICAL");
});
test("critical paths always remain critical, including additive SQL and central UI",()=>{
 for(const path of ["apps/ulc-linz/worker/ui.ts","apps/ulc-linz/worker/index.ts",
  "apps/ulc-linz/worker/exercise-catalog-postgres.ts","apps/ulc-linz/worker/role-profile-ui.ts",
  "apps/ulc-linz/worker/registration-calendar-http.ts","apps/ulc-linz/worker/training-plan-persistence-controller-script.ts",
  "apps/ulc-linz/migrations/9999.sql","AGENTS.md","tooling/ap20-review-policy-candidate.mjs",
  ".github/workflows/ci.yml","apps/ulc-linz/appbasis.database.json"]){
   assert.equal(classifyReviewCandidate({baseSha,headSha,changes:[f(path)]}).reviewRisk,"CRITICAL",path);
 }
 const changes=[f("apps/ulc-linz/worker/start-help-ui.ts"),f("apps/ulc-linz/worker/ui.ts")];
 assert.equal(classifyReviewCandidate({baseSha,headSha,changes}).requiresIndependentReview,true);
});
test("scope flags, missing or stale assessment and mixed inventories fail closed",()=>{
 const good=input([f("apps/ulc-linz/worker/start-help-ui.ts")]);
 for(const flag of Object.keys(flags)){
  for(const value of [true,undefined])assert.equal(classifyReviewCandidate({...good,assessment:{...good.assessment,[flag]:value}}).reviewRisk,"CRITICAL");
 }
 for(const assessment of [null,{...good.assessment,headSha:baseSha},{...good.assessment,inventorySha256:"f".repeat(64)},{...good.assessment,diffReviewed:false}])
  assert.equal(classifyReviewCandidate({...good,assessment}).reviewRisk,"CRITICAL");
 for(const changes of [[...good.changes,...good.changes],[{...good.changes[0],afterSha:"e".repeat(40)}],[{...good.changes[0],status:"D"}]])
  assert.equal(classifyReviewCandidate({...good,changes}).reviewRisk,"CRITICAL");
});
test("test-only and docs-only cannot authorize app deployment",()=>{
 for(const path of ["apps/ulc-linz/test/help.test.ts","docs/ULC-LINZ-PLUS-DELIVERY.md"])
  assert.equal(classifyReviewCandidate({baseSha,headSha,changes:[f(path)]}).requiresIndependentReview,true);
});

const mergedSha="e".repeat(40);
const time="2026-12-24T10:00:00Z";
const pr={number:2000,merged:true,created_at:"2026-12-24T09:00:00Z",merged_at:"2026-12-24T11:00:00Z",merge_commit_sha:mergedSha,
 base:{ref:"main"},head:{sha:headSha,repo:{full_name:"martinirrgeher-cloud/appbasis",owner:{login:"martinirrgeher-cloud"}}},
 user:{login:"martinirrgeher-cloud"}};
const goodReview=()=>{
 const x=input([f("apps/ulc-linz/worker/start-help-ui.ts")]);
 const changes=x.changes.map(({path,status})=>({path,status}));
 const marker={id:1,user:{login:"martinirrgeher-cloud",type:"User"},author_association:"OWNER",created_at:time,updated_at:time,
 body:"<!-- ulc-ap20-scope:v1 "+JSON.stringify({...x.assessment,prNumber:pr.number})+" -->"};
 const reviewEvidence={baseSha,headSha,mergedSha,verifiedTree:true,verifiedPRGates:true,
  policyAlreadyPresent:true,inventory:x.changes,patchProofs:changes.map(c=>({...c,noncritical:true}))};
 return {pr,previousSha:baseSha,mergedSha,changes,reviewEvidence,reviews:[],comments:[],issueComments:[marker]};
};
test("authenticated exact noncritical assessment is not independent review",()=>{
 assert.equal(verifyAp20ReviewAdmission(goodReview()),true);
 for(const key of ["verifiedTree","verifiedPRGates","policyAlreadyPresent"]){
  const g=goodReview();g.reviewEvidence[key]=false;
  assert.equal(verifyAp20ReviewAdmission(g),false,key);
 }
 for(const key of ["baseSha","headSha","mergedSha"]){
  const g=goodReview();g.reviewEvidence[key]="f".repeat(40);
  assert.equal(verifyAp20ReviewAdmission(g),false,key);
 }
 for(const key of ["reviews","comments","issueComments"]){
  const g=goodReview();g[key].push({user:{login:"chatgpt-codex-connector[bot]"}});
  assert.equal(verifyAp20ReviewAdmission(g),false,key);
 }
});
test("reject forged edited stale incomplete evidence and changed inventory",()=>{
 for(const delta of [{user:{login:"someone-else",type:"User"}},{author_association:"CONTRIBUTOR"},
  {updated_at:"2026-12-24T11:01:00Z"},{created_at:"2026-12-24T11:01:00Z"},{body:"<!-- ulc-ap20-scope:v1 invalid -->"}]){
   const g=goodReview();Object.assign(g.issueComments[0],delta);
   assert.equal(verifyAp20ReviewAdmission(g),false,JSON.stringify(delta));
 }
 for(const delta of [{patchProofs:[]},{inventory:[]},{patchProofs:[{path:"apps/ulc-linz/worker/start-help-ui.ts",status:"M",noncritical:false}]}]){
   const g=goodReview();Object.assign(g.reviewEvidence,delta);
   assert.equal(verifyAp20ReviewAdmission(g),false);
 }
 const g=goodReview();g.issueComments.push({...g.issueComments[0],body:"<!-- ulc-ap20-scope:v1 invalid -->"});
 assert.equal(verifyAp20ReviewAdmission(g),false);
});
test("actual immutable changed lines veto sensitive code and missing textual diff",()=>{
 const patch=(a,b)=>"diff --git a/x b/x\n--- a/x\n+++ b/x\n@@ -1 +1 @@\n-"+a+"\n+"+b;
 assert.equal(isAp20PatchNoncritical(patch("const name = 'Help'","const name = 'Hilfe'")),true);
 for(const code of ["if (!authorizeUser()) return;","fetch('/api/athletes')","element.innerHTML = text","const sql = 'SELECT * FROM athletes'","test.skip('important')","state.organizationId = id"]){
   assert.equal(isAp20PatchNoncritical(patch(code,"// removed")),false,code);
   assert.equal(isAp20PatchNoncritical(patch("const name = 'Help'",code)),false,code);
 }
 assert.equal(isAp20PatchNoncritical("Binary files a/x and b/x differ"),false);
});

test("assessment comment builder refuses critical or incomplete scope",()=>{
 const g=goodReview(),inventory=g.reviewEvidence.inventory;
 const body=buildAp20AssessmentComment({prNumber:pr.number,baseSha,headSha,changes:inventory,
  assessment:{...flags,diffReviewed:true}});
 g.issueComments[0].body=body;
 assert.match(body,/AP20 gezielte Diff-Pruefung: PASS/);
 assert.equal(verifyAp20ReviewAdmission(g),true);
 assert.throws(()=>buildAp20AssessmentComment({prNumber:pr.number,baseSha,headSha,changes:inventory,
  assessment:{...flags,uncertainScope:true,diffReviewed:true}}),/critical/);
});
