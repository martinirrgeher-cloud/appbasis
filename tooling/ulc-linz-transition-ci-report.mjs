// AP26.4d: source-only verification report. Operational admission remains a
// separate protected decision; diagnostic results never grant it.
import {createHash} from "node:crypto";
import {appendFileSync,readFileSync} from "node:fs";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {assertV28WorkerFirstMatrix} from "./ulc-linz-production-only-v28-http-matrix.mjs";
import {compiledTransitionCheckIds,transitionSoftwareExitCode} from "./ulc-linz-transition-compiled-checks.mjs";
export {compiledTransitionCheckIds} from "./ulc-linz-transition-compiled-checks.mjs";

const sha=/^[a-f0-9]{40}$/, digest=/^[a-f0-9]{64}$/;
const hash=value=>createHash("sha256").update(value).digest("hex");
const isPass=row=>row?.session===200&&row?.protectedRead===200;
const validOutcome=value=>["success","failure","cancelled","skipped",""].includes(value);
const stop=message=>{throw Error("TRANSITION CI REPORT STOP: "+message);};

export function readUniqueTransitionMarker(log,prefix){
  const found=log.split(/\r?\n/).filter(line=>line.includes(prefix));
  if(found.length!==1)stop("missing or duplicate matrix");
  return JSON.parse(found[0].slice(found[0].indexOf(prefix)+prefix.length).trim());
}

// The plan supplies actual schema counts; the old/new/rollback phases are
// stable for additive transitions, not tied to AP24's version numbers.
export function assessCompiledTransitionMatrix({plan,sourceSha,manifest,matrix,historicalJsSha256,declaredPostCompatibility}){
  if(!sha.test(sourceSha??"")||plan?.sourceSha!==sourceSha||
     !digest.test(plan.planSha256??"")||!Number.isSafeInteger(plan.preTables)||plan.preTables<1||!Number.isSafeInteger(plan.postTables)||plan.preTables>=plan.postTables)
    stop("invalid transition plan or source");
  const b=manifest?.result,m=matrix;
  if(!digest.test(historicalJsSha256??"")||b?.historicalExpectedJsSha256!==historicalJsSha256||
     b?.historicalRebuiltJsSha256!==historicalJsSha256||b?.historicalReceiptJsDigestMatched!==true||
     b?.candidateSourceSha!==sourceSha||b?.allowsRelease!==false||b?.candidateSigned!==false||
     m?.candidateSourceSha!==sourceSha||!digest.test(m.candidateJsSha256??"")||
     b.candidateJsSha256!==hash(JSON.stringify([{path:"canonical-protected.js",hash:m.candidateJsSha256}]))||
     m.exactHistoricJs!==true||m.exactCandidateJs!==true||m.isolatedPostgres!==true||
     m.syntheticSignedSession!==true||m.outboundRequests!==0||m.allowsRelease!==false||
     m.allowsMigration!==false||m.allowsLegacyRollback!==false||m.candidateSigned!==false||
     m.currentProviderReceiptVerified!==false||!Array.isArray(m.matrix)||![5,6].includes(m.matrix.length))
    stop("foreign, incomplete or operationally overstated matrix");
  const restored=m.matrix.length===6;
  const expected=[["historical",plan.preTables],["candidate",plan.preTables],
    ["historical",plan.postTables],["candidate",plan.postTables],["candidate",plan.preTables]];
  if(restored)expected.push(["candidate",plan.postTables]);
  for(let i=0;i<expected.length;i++){
    const row=m.matrix[i], [bundle,schema]=expected[i];
    if(row?.bundle!==bundle||row.schema!==schema||(i===5?row.restored!==true:row.restored!==undefined)||![row.session,row.protectedRead].every(n=>Number.isSafeInteger(n)&&n>=100&&n<=599))
      stop("unexpected matrix phase");
  }
  const [oldPre,newPre,oldPost,newPost,newBack,newRestored]=m.matrix;
  const recovery=m.isolatedRestore;
  const acl=recovery?.aclParity,owners=recovery?.ownerReview;
  if(owners!==undefined&&(!restored||owners?.owners!==8||owners?.sourceAndRestoredDiagnosticMatch!==true||owners?.fullErasureVerified!==false||owners?.humanReviewRequired!==true))stop("invalid isolated owner diagnostic");
  if(acl!==undefined&&(!restored||!digest.test(acl?.sha256??"")||acl?.tableCount!==plan.postTables||acl?.tenantFenceVerified!==true||acl?.driftDenied!==true))stop("invalid isolated ACL evidence");
  if(restored?(!digest.test(recovery?.archiveSha256??"")||!/^\d+$/.test(recovery?.sourceDatabaseOid??"")||!/^\d+$/.test(recovery?.restoredDatabaseOid??"")||recovery.sourceDatabaseOid===recovery.restoredDatabaseOid||recovery.rowParityTables!==plan.postTables||newRestored.validSignIn!==200||!isPass(newRestored)):recovery!==undefined)
    stop("missing or inconsistent isolated recovery evidence");
  if(declaredPostCompatibility?.historical!==isPass(oldPost)||declaredPostCompatibility?.candidate!==isPass(newPost))stop("matrix compatibility flags disagree");
  return Object.freeze({scope:"isolated-compiled-http",sourceSha,planSha256:plan.planSha256,
    matrixSha256:hash(JSON.stringify(m)),manifestSha256:hash(JSON.stringify(manifest)),
    historicalPreCompatible:isPass(oldPre),candidatePreCompatible:isPass(newPre),
    historicalPostCompatible:isPass(oldPost),candidatePostCompatible:isPass(newPost),
    candidatePreAfterReversal:isPass(newBack),candidateRestoredPostCompatible:restored&&isPass(newRestored),
    ...(acl?{restoredAclAndTenantFence:true}:{}),
    ...(owners?{restoredOwnerDiagnosticParity:true,fullErasureVerified:false}:{}),
    verifiedRecoveryBuild:false,evidenceAuthenticated:false,allowsRelease:false});
}

// Outcomes are original Actions step outcomes, not continue-on-error
// conclusions. Missing/skipped/cancelled never become PASS.
export function summarizeTransitionCi({sourceSha,softwareOutcome,runtimeOutcome,bundleOutcome,httpOutcome,compatibility=null,evidenceError=false}){
  if(!sha.test(sourceSha??"")||![softwareOutcome,runtimeOutcome,bundleOutcome,httpOutcome].every(validOutcome))
    stop("invalid CI outcome binding");
  const status=value=>value==="success"?"PASS":value==="failure"?"FAIL":"NOT_COMPLETED";
  const software=status(softwareOutcome);
  const infrastructure=runtimeOutcome==="failure"||bundleOutcome==="failure"?"FAIL":
    runtimeOutcome==="success"&&bundleOutcome==="success"?"PASS":"NOT_COMPLETED";
  const valid=compatibility?.scope==="isolated-compiled-http"&&compatibility.sourceSha===sourceSha&&compatibility.allowsRelease===false;
  const compiled=httpOutcome==="success"&&valid&&infrastructure==="PASS"&&software==="PASS"&&!evidenceError?"PASS":
    httpOutcome==="failure"||evidenceError||httpOutcome==="success"?"FAIL":"NOT_COMPLETED";
  const reasons=[];
  if(software!=="PASS")reasons.push("SOFTWARE_VERIFICATION_INCOMPLETE");
  if(infrastructure!=="PASS")reasons.push("TEST_INFRASTRUCTURE_INCOMPLETE");
  if(compiled!=="PASS")reasons.push("COMPILED_HTTP_VERIFICATION_INCOMPLETE");
  if(compiled==="PASS"&&!compatibility.historicalPreCompatible)reasons.push("HISTORICAL_PRE_SCHEMA_INCOMPATIBLE");
  if(compiled==="PASS"&&!compatibility.candidatePreCompatible)reasons.push("CANDIDATE_PRE_SCHEMA_INCOMPATIBLE");
  if(compiled==="PASS"&&!compatibility.candidatePostCompatible)reasons.push("CANDIDATE_POST_SCHEMA_INCOMPATIBLE");
  if(compiled==="PASS"&&!compatibility.candidateRestoredPostCompatible)reasons.push("CANDIDATE_RESTORED_POST_SCHEMA_UNVERIFIED");
  reasons.push("VERIFIED_RECOVERY_BUILD_MISSING","OPERATIONAL_ADMISSION_NOT_VERIFIED");
  return Object.freeze({formatVersion:1,sourceSha,software,infrastructure,compiled,
    compatibility:compiled==="PASS"?compatibility:null,workerChecks:compiled==="PASS"?compiledTransitionCheckIds(compatibility):[],releaseAdmission:"BLOCKED",reasons,
    allowsRelease:false,allowsMigration:false,allowsRestorePromotion:false});
}

async function main(){
  const env=process.env,sourceSha=env.AP24_EXPECTED_HEAD;
  let compatibility=null,evidenceError=false;
  if(env.HTTP_OUTCOME==="success"){
    try{
      const {buildV28TransitionPlan}=await import("./ulc-linz-v28-admission-candidate.mjs");
      const {V28_HISTORICAL_BUNDLE}=await import("./ulc-linz-v28-offline-bundle-evidence.mjs");
      const matrix=readUniqueTransitionMarker(readFileSync(join(env.RUNNER_TEMP,"ap24-compiled-matrix.log"),"utf8"),"AP24 COMPILED HTTP MATRIX ");
      const manifest=JSON.parse(readFileSync(join(env.RUNNER_TEMP,"ap24-verified-compiled/current-evidence.json"),"utf8"));
      const plan=buildV28TransitionPlan(sourceSha);
      // A current AP24 CI may report PASS only if the emitted evidence is
      // accepted by the very same contract as its protected consumers.
      assertV28WorkerFirstMatrix(matrix,plan);
      compatibility=assessCompiledTransitionMatrix({plan,sourceSha,manifest,matrix,historicalJsSha256:V28_HISTORICAL_BUNDLE.bundleSha256,
        declaredPostCompatibility:{historical:matrix.old82Compatible,candidate:matrix.candidate82Compatible}});
    }catch{evidenceError=true;}
  }
  const result=summarizeTransitionCi({sourceSha,softwareOutcome:env.SOFTWARE_OUTCOME??"",
    runtimeOutcome:env.RUNTIME_OUTCOME??"",bundleOutcome:env.BUNDLE_OUTCOME??"",httpOutcome:env.HTTP_OUTCOME??"",compatibility,evidenceError});
  console.log("ULC_TRANSITION_CI_REPORT_V1 "+JSON.stringify(result));
  if(env.GITHUB_STEP_SUMMARY)appendFileSync(env.GITHUB_STEP_SUMMARY,
    "## Transition verification (source only)\n\n"+
    "| Scope | Result |\n| --- | --- |\n"+
    "| PostgreSQL software verification | "+result.software+" |\n"+
    "| Isolated test infrastructure | "+result.infrastructure+" |\n"+
    "| Compiled HTTP verification | "+result.compiled+" |\n"+
    "| Candidate post-schema compatibility | "+(result.compatibility?result.compatibility.candidatePostCompatible?"PASS (isolated)":"BLOCKED":"NOT_COMPLETED")+" |\n"+
    "| Candidate on restored schema | "+(result.compatibility?result.compatibility.candidateRestoredPostCompatible?"PASS (isolated)":"BLOCKED":"NOT_COMPLETED")+" |\n"+
    "| Release / recovery admission | BLOCKED |\n\n"+
    result.reasons.map(reason=>"- "+reason).join("\n")+"\n");
  // Exit reflects software/isolated compatibility only; the structured
  // operational release admission above remains BLOCKED in every case.
  process.exitCode=transitionSoftwareExitCode(result);
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)await main();
