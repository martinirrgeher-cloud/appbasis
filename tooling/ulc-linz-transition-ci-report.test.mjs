import {test} from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {assessCompiledTransitionMatrix,summarizeTransitionCi,readUniqueTransitionMarker,compiledTransitionCheckIds} from "./ulc-linz-transition-ci-report.mjs";

const sourceSha="a".repeat(40),old="b".repeat(64),candidate="c".repeat(64);
const hash=value=>createHash("sha256").update(value).digest("hex");
// Intentionally non-V28 numbers to show the report follows the plan.
const plan={sourceSha,preTables:10,postTables:12,planSha256:"d".repeat(64)};
const manifest={result:{historicalExpectedJsSha256:old,historicalRebuiltJsSha256:old,
  historicalReceiptJsDigestMatched:true,candidateSourceSha:sourceSha,allowsRelease:false,candidateSigned:false,
  candidateJsSha256:hash(JSON.stringify([{path:"canonical-protected.js",hash:candidate}]))}};
const row=(bundle,schema,n)=>({bundle,schema,session:n,protectedRead:n});
const matrix={candidateSourceSha:sourceSha,candidateJsSha256:candidate,exactHistoricJs:true,exactCandidateJs:true,
  isolatedPostgres:true,syntheticSignedSession:true,outboundRequests:0,allowsRelease:false,allowsMigration:false,
  allowsLegacyRollback:false,candidateSigned:false,currentProviderReceiptVerified:false,
  matrix:[row("historical",10,200),row("candidate",10,200),row("historical",12,500),row("candidate",12,500),row("candidate",10,200)]};
const evidence={plan,sourceSha,manifest,matrix,historicalJsSha256:old,declaredPostCompatibility:{historical:false,candidate:false}};
const outcomes={sourceSha,softwareOutcome:"success",runtimeOutcome:"success",bundleOutcome:"success",httpOutcome:"success"};

test("ordinary software and diagnostic execution pass while actual compatibility and release remain blocked",()=>{
  const compatibility=assessCompiledTransitionMatrix(evidence);
  assert.equal(compatibility.historicalPreCompatible,true);
  assert.equal(compatibility.candidatePostCompatible,false);
  assert.equal(compatibility.candidatePreAfterReversal,true);
  assert.equal(compatibility.verifiedRecoveryBuild,false);
  const report=summarizeTransitionCi({...outcomes,compatibility});
  assert.equal(report.software,"PASS");
  assert.equal(report.compiled,"PASS");
  assert.equal(report.releaseAdmission,"BLOCKED");
  assert.ok(report.reasons.includes("CANDIDATE_POST_SCHEMA_INCOMPATIBLE"));
  assert.equal(report.allowsRelease,false);
  assert.equal(report.allowsRestorePromotion,false);
});
test("even positive post-schema HTTP is not an authenticated restore or recovery build",()=>{
  const changed={...matrix,matrix:matrix.matrix.map((r,i)=>i===3?row("candidate",12,200):r)};
  const compatibility=assessCompiledTransitionMatrix({...evidence,matrix:changed,declaredPostCompatibility:{historical:false,candidate:true}});
  const report=summarizeTransitionCi({...outcomes,compatibility});
  assert.equal(compatibility.candidatePostCompatible,true);
  assert.equal(compatibility.candidateRestoredPostCompatible,false);
  assert.equal(report.releaseAdmission,"BLOCKED");
  assert.ok(report.reasons.includes("OPERATIONAL_ADMISSION_NOT_VERIFIED"));
});
test("a fresh restored database and complete row parity prove isolated compiled recovery only",()=>{
  const restored={...matrix,matrix:[...matrix.matrix.slice(0,3),row("candidate",12,200),matrix.matrix[4],{...row("candidate",12,200),restored:true,validSignIn:200}],isolatedRestore:{archiveSha256:"f".repeat(64),sourceDatabaseOid:"100",restoredDatabaseOid:"200",rowParityTables:12}};
  const args={...evidence,matrix:restored,declaredPostCompatibility:{historical:false,candidate:true}};
  const compatibility=assessCompiledTransitionMatrix(args);
  assert.equal(compatibility.candidateRestoredPostCompatible,true);
  assert.equal(compatibility.verifiedRecoveryBuild,false);
  assert.deepEqual(compiledTransitionCheckIds(compatibility),["pre:legacy-runtime","post:compatible-runtime","restore:compatible-runtime"]);
  const aclParity={sha256:"e".repeat(64),tableCount:12,tenantFenceVerified:true,driftDenied:true};
  const ownerReview={owners:8,sourceAndRestoredDiagnosticMatch:true,fullErasureVerified:false,humanReviewRequired:true};
  const expanded=assessCompiledTransitionMatrix({...args,matrix:{...restored,isolatedRestore:{...restored.isolatedRestore,aclParity,ownerReview}}});
  assert.deepEqual(compiledTransitionCheckIds(expanded),["pre:legacy-runtime","post:compatible-runtime","restore:compatible-runtime","restore:acl-and-tenant-fence"]);
  assert.equal(expanded.restoredOwnerDiagnosticParity,true);
  assert.equal(expanded.fullErasureVerified,false);
  assert.throws(()=>assessCompiledTransitionMatrix({...args,matrix:{...restored,isolatedRestore:{...restored.isolatedRestore,aclParity:{...aclParity,driftDenied:false}}}}),/ACL evidence/);
  assert.throws(()=>assessCompiledTransitionMatrix({...args,matrix:{...restored,isolatedRestore:{...restored.isolatedRestore,ownerReview:{...ownerReview,fullErasureVerified:true}}}}),/owner diagnostic/);
  assert.equal(summarizeTransitionCi({...outcomes,compatibility}).releaseAdmission,"BLOCKED");
  for(const field of [{rowParityTables:11},{restoredDatabaseOid:"100"},{archiveSha256:"bad"}])assert.throws(()=>assessCompiledTransitionMatrix({...args,matrix:{...restored,isolatedRestore:{...restored.isolatedRestore,...field}}}),/recovery evidence/);
  assert.throws(()=>assessCompiledTransitionMatrix({...args,matrix:{...restored,matrix:restored.matrix.slice(0,5)}}),/recovery evidence/);
});
test("runtime failure, skipped software or absent diagnostic evidence never imply success",()=>{
  const compatibility=assessCompiledTransitionMatrix(evidence);
  const r=summarizeTransitionCi({...outcomes,runtimeOutcome:"failure",bundleOutcome:"skipped",httpOutcome:"skipped"});
  assert.equal(r.software,"PASS");
  assert.equal(r.infrastructure,"FAIL");
  assert.equal(r.compiled,"NOT_COMPLETED");
  assert.equal(r.releaseAdmission,"BLOCKED");
  assert.equal(summarizeTransitionCi({...outcomes,softwareOutcome:"skipped",compatibility}).compiled,"FAIL");
  assert.equal(summarizeTransitionCi({...outcomes,evidenceError:true}).compiled,"FAIL");
  assert.equal(summarizeTransitionCi({...outcomes}).compiled,"FAIL");
});
test("foreign source, altered manifest, duplicate phase and contradictory claims are rejected",()=>{
  assert.throws(()=>assessCompiledTransitionMatrix({...evidence,matrix:{...matrix,candidateSourceSha:"e".repeat(40)}}),/foreign/);
  assert.throws(()=>assessCompiledTransitionMatrix({...evidence,matrix:{...matrix,candidateJsSha256:"e".repeat(64)}}),/foreign/);
  assert.throws(()=>assessCompiledTransitionMatrix({...evidence,matrix:{...matrix,matrix:[...matrix.matrix.slice(0,4),matrix.matrix[3]]}}),/phase/);
  assert.throws(()=>assessCompiledTransitionMatrix({...evidence,declaredPostCompatibility:{historical:false,candidate:true}}),/disagree/);
  assert.throws(()=>readUniqueTransitionMarker("MARK {}\nMARK {}","MARK "),/duplicate/);
  assert.deepEqual(readUniqueTransitionMarker("some log\nMARK {\"a\":1}","MARK "),{a:1});
});
test("the existing CI keeps all ordinary tests before diagnostic execution and enforces the final gate",()=>{
  const ci=readFileSync(new URL("../.github/workflows/ci.yml",import.meta.url),"utf8");
  const pg=ci.slice(ci.indexOf("  identity-postgres-e2e:"),ci.indexOf("  quality-gate:"));
  assert.ok(pg.indexOf("Preflight isolated Worker runtime")<pg.indexOf("Run real PostgreSQL identity"));
  assert.ok(pg.indexOf("Run m3-preview PostgreSQL E2E tests")<pg.indexOf("Record completed PostgreSQL software verification"));
  assert.ok(pg.indexOf("Record completed PostgreSQL software verification")<pg.indexOf("Recover immutable AP24"));
  assert.ok(pg.indexOf("Recover immutable AP24")<pg.indexOf("Verify exact AP24 compiled canonical HTTP matrix"));
  assert.ok(pg.indexOf("Verify exact AP24 compiled canonical HTTP matrix")<pg.indexOf("Report software verification and enforce separate transition admission"));
  assert.match(pg,/RUNTIME_OUTCOME: \$\{\{ steps\.ap24-runtime\.outcome \}\}/);
  // The final report must always execute for the same transition scope as
  // the diagnostics, including failed/skipped diagnostic outcomes. Do not
  // repeat a historical PR number in every assertion.
  const steps=pg.split(/^      - name: /m).slice(1);
  const condition=name=>{
    const found=steps.filter(step=>step.startsWith(name+"\n"));
    assert.equal(found.length,1,name);
    const matches=[...found[0].matchAll(/^        if: (.+)$/gm)];
    assert.equal(matches.length,1,name);
    return matches[0][1].trim().replace(/^\$\{\{\s*|\s*\}\}$/g,"");
  };
  const scope=condition("Preflight isolated Worker runtime (no provider access)");
  // Retain a restricted PR selector (legacy numeric PR or exact branch).
  // A push, unrelated PR or unrestricted condition must not enter this lane.
  // The exact approved selector is shared by every diagnostic step.
  assert.equal(scope,"github.event_name == 'pull_request' && (github.event.pull_request.number == 1063 || github.head_ref == 'ap24-v28-final-release' || github.head_ref == 'ap24-v28-release-controller')");
  assert.equal(condition("Record completed PostgreSQL software verification"),scope);
  assert.equal(condition("Recover immutable AP24 compiled bundle evidence (test-only)"),scope+" && steps.ap24-runtime.outcome == 'success'");
  assert.equal(condition("Verify exact AP24 compiled canonical HTTP matrix on disposable PostgreSQL"),scope+" && steps.ap24-bundles.outcome == 'success'");
  assert.equal(condition("Retain tested AP24 offline recovery candidate"),scope+" && steps.ap24-http.outcome == 'success'");
  assert.equal(condition("Report software verification and enforce separate transition admission"),"always() && "+scope);
  assert.doesNotMatch(pg,/echo "blocked=true"/);
});

import {transitionSoftwareExitCode} from './ulc-linz-transition-compiled-checks.mjs';
test("software green only when actual candidate and restore compatibility pass; operating permission remains false",()=>{
 const c={scope:'isolated-compiled-http',sourceSha,allowsRelease:false,verifiedRecoveryBuild:false,evidenceAuthenticated:false,
  historicalPreCompatible:true,historicalPostCompatible:false,candidatePreCompatible:true,candidatePostCompatible:true,
  candidatePreAfterReversal:true,candidateRestoredPostCompatible:true,restoredAclAndTenantFence:true};
 const report=summarizeTransitionCi({...outcomes,compatibility:c});
 assert.equal(transitionSoftwareExitCode(report),0);
 assert.equal(report.releaseAdmission,'BLOCKED');
 for(const k of ['allowsRelease','allowsMigration','allowsRestorePromotion'])assert.equal(report[k],false);
 for(const k of ['historicalPreCompatible','candidatePreCompatible','candidatePostCompatible','candidatePreAfterReversal','candidateRestoredPostCompatible','restoredAclAndTenantFence'])
  assert.equal(transitionSoftwareExitCode({...report,compatibility:{...c,[k]:false}}),1,k);
 for(const k of ['software','infrastructure','compiled'])assert.equal(transitionSoftwareExitCode({...report,[k]:'FAIL'}),1,k);
 assert.equal(transitionSoftwareExitCode({...report,allowsRelease:true}),1);
 assert.equal(transitionSoftwareExitCode({...report,releaseAdmission:'PASS'}),1);
 assert.equal(transitionSoftwareExitCode(summarizeTransitionCi({...outcomes,compatibility:c,evidenceError:true})),1);
});
