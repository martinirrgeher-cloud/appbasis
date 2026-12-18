/** AP10.6 source-only evidence/approval model. No credentials, network or DDL.
 * Inputs named authenticated* are obtained by a future separately approved operator
 * from GitHub/provider APIs, NOT from the migration requester or CI environment flags.
 */
import {createHash} from "node:crypto";
import {parseAdditiveColumns} from "./ulc-linz-production-only-additive.mjs";

const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const sha = /^[a-f0-9]{40}$/;
const hex = /^[a-f0-9]{64}$/;
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const id = n => Number.isSafeInteger(n) && n > 0;
const must = (ok,reason) => {if(!ok) throw Error("AP10.6 STOP: "+reason);};
const names = ["previousSource","candidateSource","migrationPath","fromVersion","toVersion",
  "migrationSha256","oldSchemaSourceSha256","targetSchemaSourceSha256"];
const prefix = "AP10 isolated readiness and authenticated protected HTTP: ";
const types = Object.freeze({text:"text",uuid:"uuid",integer:"int4",bigint:"int8",boolean:"bool",
  date:"date","timestamp with time zone":"timestamptz",jsonb:"jsonb",numeric:"numeric"});
export const canonicalSql = columns => {
  must(Array.isArray(columns)&&columns.length>=1&&columns.length<=20,"invalid column count");
  return columns.map(c=>{
    must(c && /^ulc_linz_[a-z][a-z0-9_]{0,52}$/.test(c.table) &&
      /^[a-z][a-z0-9_]{0,62}$/.test(c.column) && Object.hasOwn(types,c.type),"invalid typed column");
    return 'ALTER TABLE ONLY public."'+c.table+'" ADD COLUMN "'+c.column+'" pg_catalog."'+types[c.type]+'";\n';
  }).join("");
};

// This authenticates relationships in already authenticated GitHub response/log data.
// The actual GET transport and its trust boundary are a separate activation requirement;
// never call this with a requester-provided run/job, forged log or purported PASS boolean.
export function readReadinessEvidence({expected,authenticatedRun:run,authenticatedJob:job,authenticatedLog:log}={}){
  must(expected&&sha.test(expected.previousSource)&&sha.test(expected.candidateSource)&&
    expected.previousSource!==expected.candidateSource&&id(expected.fromVersion)&&
    expected.toVersion===expected.fromVersion+1&&
    ["migrationSha256","oldSchemaSourceSha256","targetSchemaSourceSha256"].every(k=>hex.test(expected[k]))&&
    expected.oldSchemaSourceSha256!==expected.targetSchemaSourceSha256,
    "invalid independently derived immutable migration plan");
  must(run?.repository?.full_name==="martinirrgeher-cloud/appbasis"&&run.head_repository?.full_name===run.repository.full_name&&run.path===".github/workflows/ci.yml"&&
    run.event==="push"&&run.head_branch==="main"&&run.head_sha===expected.candidateSource&&
    run.status==="completed"&&run.conclusion==="success"&&run.run_attempt===1&&id(run.id),
    "exact successful main CI run required");
  must(job?.run_id===run.id&&job.run_attempt===1&&job.head_branch==="main"&&job.head_sha===expected.candidateSource&&job.name==="Identity PostgreSQL E2E"&&
    job.status==="completed"&&job.conclusion==="success"&&id(job.id)&&
    Array.isArray(job.steps)&&job.steps.filter(s=>s.name==="AP10 verify migration readiness against last signed Worker (isolated PostgreSQL)").length===1&&
    job.steps.some(s=>s.name==="AP10 verify migration readiness against last signed Worker (isolated PostgreSQL)"&&s.status==="completed"&&s.conclusion==="success"),
    "exact executed PostgreSQL candidate gate required");
  must(typeof log==="string"&&log.length<=25000000,"missing or excessive authenticated CI log");
  const lines=log.split(/\r?\n/).map(line=>line.replace(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z /,""));
  const records=lines.filter(line=>line.startsWith(prefix)).map(line=>line.slice(prefix.length));
  const projectionPrefix="AP106 CI TEST PROJECTION: ";
  const projections=lines.filter(line=>line.startsWith(projectionPrefix)).map(line=>line.slice(projectionPrefix.length));
  must(records.length===1&&projections.length===1,"exactly one executed readiness record and test projection required; skipped/historical gates are not proof");
  const bytes=records[0],projectionBytes=projections[0];
  const proof=JSON.parse(bytes),projection=JSON.parse(projectionBytes);
  must(names.every(k=>proof[k]===expected[k])&&id(proof.receiptId)&&id(proof.receiptRunId)&&
    proof.receiptId===expected.receiptId&&proof.receiptRunId===expected.receiptRunId&&
    hex.test(proof.readinessReportSha256)&&proof.readinessProjectionSha256===hash(projectionBytes),
    "stale receipt, migration, schema or test report");
  const keys=[...names,"receiptId","receiptRunId","readinessReportSha256","readinessProjectionSha256"];
  must(Object.keys(proof).length===keys.length&&keys.every(k=>Object.hasOwn(proof,k))&&
    Object.keys(projection).length===5&&projection.title==="AP10 candidate migration readiness gate"&&
    projection.status==="passed"&&projection.numPassedTests===1&&projection.numFailedTests===0&&
    projection.readinessReportSha256===proof.readinessReportSha256,
    "unexpected readiness record or executed test projection");
  return Object.freeze({sha256:hash(JSON.stringify({runId:run.id,jobId:job.id,record:bytes})),runId:run.id});
}

// Offline envelope only. Backup/binding are exact independently verified evidence bytes;
// no claim that hashing them verifies provider state. A future trusted operator must
// independently authenticate those records and compare current live state before approval.
export function buildApprovalEnvelope({expected,migrationText,authenticatedRun,authenticatedJob,authenticatedLog,
  verifiedBackupBytes,verifiedBindingBytes,nonce,generation,targetTag,inventorySha256}={}){
  const readiness=readReadinessEvidence({expected,authenticatedRun,authenticatedJob,authenticatedLog});
  must(typeof migrationText==="string"&&hash(migrationText)===expected.migrationSha256,"exact reviewed SQL bytes mismatch");
  const columns=parseAdditiveColumns(migrationText);
  must(uuid.test(nonce||"")&&uuid.test(generation||"")&&hex.test(targetTag||"")&&hex.test(inventorySha256||""),
    "target generation, nonce or inventory missing");
  for(const bytes of [verifiedBackupBytes,verifiedBindingBytes])
    must(Buffer.isBuffer(bytes)&&bytes.length>0&&bytes.length<=1000000,"missing independent backup/binding evidence bytes");
  return Object.freeze({protocol:"ap106-additive-v1",nonce,generation,targetTag,inventorySha256,
    previousSource:expected.previousSource,candidateSource:expected.candidateSource,
    fromVersion:expected.fromVersion,toVersion:expected.toVersion,receiptId:expected.receiptId,
    candidateRunId:readiness.runId,migrationSha256:expected.migrationSha256,
    oldSchemaSourceSha256:expected.oldSchemaSourceSha256,targetSchemaSourceSha256:expected.targetSchemaSourceSha256,
    readinessEvidenceSha256:readiness.sha256,backupEvidenceSha256:hash(verifiedBackupBytes),
    bindingEvidenceSha256:hash(verifiedBindingBytes),canonicalSha256:hash(canonicalSql(columns)),columns});
}

// Read-only transport for a separately authorized operator. It deliberately
// cannot nominate a repo, host or endpoint and never sends its token to log storage.
export async function fetchCandidateReadiness({runId,jobId,githubReadToken,expected}={}){
  must(id(runId)&&id(jobId)&&typeof githubReadToken==="string"&&githubReadToken.length>0&&
    !/[\r\n]/.test(githubReadToken),"read-only GitHub evidence access required");
  const api="https://api.github.com/repos/martinirrgeher-cloud/appbasis";
  const get=path=>fetch(api+path,{method:"GET",redirect:"manual",signal:AbortSignal.timeout(30000),
    headers:{Authorization:"Bearer "+githubReadToken,Accept:"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28"}});
  const read=async(response,limit)=>{
    must(response.ok&&response.body,"GitHub evidence response unsuccessful");
    const reader=response.body.getReader();
    const parts=[];let size=0;
    try {
      while(true){
        const {done,value}=await reader.read();
        if(done)break;
        size+=value.byteLength;must(size<=limit,"GitHub evidence response too large");
        parts.push(Buffer.from(value));
      }
    } finally {await reader.cancel();reader.releaseLock();}
    return Buffer.concat(parts).toString("utf8");
  };
  const [runResponse,jobResponse,logResponse]=await Promise.all([
    get("/actions/runs/"+runId),get("/actions/jobs/"+jobId),get("/actions/jobs/"+jobId+"/logs")]);
  const run=JSON.parse(await read(runResponse,1000000)),job=JSON.parse(await read(jobResponse,1000000));
  must(run.id===runId&&job.id===jobId,"unexpected GitHub run or job");
  let raw=logResponse;
  if(raw.status===302){
    const location=new URL(raw.headers.get("location")||"");
    must(location.protocol==="https:"&&!location.username&&!location.password&&!location.port&&
      (location.hostname.endsWith(".blob.core.windows.net")||location.hostname.endsWith(".actions.githubusercontent.com")),
      "unrecognized signed GitHub log-storage host");
    raw=await fetch(location.href,{method:"GET",redirect:"error",signal:AbortSignal.timeout(30000)});
  }
  const authenticatedLog=await read(raw,25000000);
  const responses={authenticatedRun:run,authenticatedJob:job,authenticatedLog};
  readReadinessEvidence({expected,...responses});
  return responses;
}
