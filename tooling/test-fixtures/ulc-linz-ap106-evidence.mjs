import {createHash,randomUUID} from "node:crypto";
const hash=s=>createHash("sha256").update(s).digest("hex");
export function syntheticEvidence({generation=randomUUID(),targetTag="c".repeat(64),inventorySha256="d".repeat(64),
  sql="ALTER TABLE public.ulc_linz_ap106_sample ADD COLUMN distance integer;\n"}={}){
  const expected={previousSource:"1".repeat(40),candidateSource:"2".repeat(40),migrationPath:"apps/ulc-linz/migrations/0024_ulc_linz_example.sql",
    fromVersion:24,toVersion:25,migrationSha256:hash(sql),oldSchemaSourceSha256:"a".repeat(64),
    targetSchemaSourceSha256:"b".repeat(64),receiptId:10,receiptRunId:11};
  const authenticatedRun={id:12,repository:{full_name:"martinirrgeher-cloud/appbasis"},head_repository:{full_name:"martinirrgeher-cloud/appbasis"},path:".github/workflows/ci.yml",
    event:"push",head_branch:"main",head_sha:expected.candidateSource,status:"completed",conclusion:"success",run_attempt:1};
  const authenticatedJob={id:13,run_id:12,run_attempt:1,head_branch:"main",head_sha:expected.candidateSource,name:"Identity PostgreSQL E2E",
    status:"completed",conclusion:"success",steps:[{name:"AP10 verify migration readiness against last signed Worker (isolated PostgreSQL)",status:"completed",conclusion:"success"}]};
  const readinessReportSha256="e".repeat(64);
  const projection=JSON.stringify({title:"AP10 candidate migration readiness gate",status:"passed",numPassedTests:1,
    numFailedTests:0,readinessReportSha256});
  const authenticatedLog="2026-12-18T12:00:00.123Z AP106 CI TEST PROJECTION: "+projection+"\n"+
    "2026-12-18T12:00:00.123Z AP10 isolated readiness and authenticated protected HTTP: "+
    JSON.stringify({...expected,readinessReportSha256,readinessProjectionSha256:hash(projection)})+"\n";
  return {expected,authenticatedRun,authenticatedJob,authenticatedLog,migrationText:sql,nonce:randomUUID(),
    generation,targetTag,inventorySha256,verifiedBackupBytes:Buffer.from("synthetic backup proof"),
    verifiedBindingBytes:Buffer.from("synthetic provider readback")};
}
