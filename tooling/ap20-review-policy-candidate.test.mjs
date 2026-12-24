import test from "node:test";
import assert from "node:assert/strict";
import {classifyReviewCandidate,reviewInventoryDigest} from "./ap20-review-policy-candidate.mjs";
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
