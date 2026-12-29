/** Single current V28 compiled HTTP contract for CI, Worker-first and
 * recovery attestation. Pure evidence validation; no provider, DB or
 * candidate code. Historical exact-attestation verification stays separate. */
import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {isDeepStrictEqual} from "node:util";
const must=(v,why)=>{if(!v)throw Error("V28 HTTP MATRIX STOP: "+why);};
const sha=(v,n)=>typeof v==="string"&&(n===40?/^[a-f0-9]{40}$/:/^[a-f0-9]{64}$/).test(v);
const oid=v=>typeof v==="string"&&/^[1-9][0-9]*$/.test(v)&&Number(v)<=4294967295;

export function assertV28WorkerFirstMatrix(matrix,plan={preTables:81,postTables:82}){
  const {preTables,postTables}=plan;
  must(preTables===81&&postTables===82,"unexpected V28 schema contract");
  // Exact observed row shape: optional fields are absent unless that phase
  // actually executes the check. JSON key order does not matter. All
  // reported HTTP results, including fresh sign-in, are contract values.
  const row=(bundle,schema,status,extra={})=>({bundle,schema,session:status,protectedRead:status,...extra});
  const revision=initialRevision=>({initialRevision,revokedRevision:initialRevision+2,foreignDenied:true});
  const expectedRows=[row("historical",preTables,200),row("candidate",preTables,200,{delegation:503}),
    row("historical",postTables,500,{validSignIn:500}),
    row("candidate",postTables,200,{delegation:200,noncanonicalDelegation:503,canonicalDelegation:revision(0),validSignIn:200}),
    row("candidate",preTables,200,{delegation:503}),
    row("candidate",postTables,200,{restored:true,delegation:200,canonicalDelegation:revision(2),validSignIn:200})];
  must(isDeepStrictEqual(matrix?.matrix,expectedRows),"phase, sign-in or positive grant/revoke/negative tenant proof mismatch");
  const r=matrix.isolatedRestore;
  must(sha(matrix.candidateSourceSha,40)&&sha(matrix.candidateJsSha256,64)&&sha(r?.archiveSha256,64)&&
    sha(r?.aclParity?.sha256,64)&&oid(r?.sourceDatabaseOid)&&oid(r?.restoredDatabaseOid)&&
    r.sourceDatabaseOid!==r.restoredDatabaseOid,"invalid source, archive or restore identity");
  // Exact emitted evidence envelope: validate every fixed claim, and both
  // restore diagnostics. Variable digests/identities are shape-checked here;
  // authenticated callers still bind their exact values to source/artifact.
  const expected={matrix:expectedRows,candidateSourceSha:matrix.candidateSourceSha,candidateJsSha256:matrix.candidateJsSha256,
    exactHistoricJs:true,exactCandidateJs:true,isolatedPostgres:true,syntheticSignedSession:true,
    old82Compatible:false,candidate82Compatible:true,canonicalBuildCanaryOnlyOn82:false,
    isolatedRestore:{archiveSha256:r.archiveSha256,sourceDatabaseOid:r.sourceDatabaseOid,restoredDatabaseOid:r.restoredDatabaseOid,
      rowParityTables:postTables,aclParity:{sha256:r.aclParity.sha256,tableCount:postTables,tenantFenceVerified:true,driftDenied:true},
      ownerReview:{owners:8,sourceAndRestoredDiagnosticMatch:true,fullErasureVerified:false,humanReviewRequired:true}},
    candidateSigned:false,currentProviderReceiptVerified:false,allowsLegacyRollback:false,allowsRelease:false,allowsMigration:false,outboundRequests:0};
  must(isDeepStrictEqual(matrix,expected),"incomplete, contradictory or operationally overstated evidence envelope");
  return true;
}

// Standalone trusted validator for Python; only evidence JSON enters stdin.
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    assertV28WorkerFirstMatrix(JSON.parse(readFileSync(0,"utf8")));
    process.stdout.write("V28 HTTP MATRIX PASS\n");
  }catch{
    process.stderr.write("V28 HTTP MATRIX STOP\n");
    process.exitCode=1;
  }
}
