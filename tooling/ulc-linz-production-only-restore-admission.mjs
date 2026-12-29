import {createHash} from "node:crypto";

export const RESTORE_WORKFLOW=".github/workflows/ulc-linz-k2-offline-restore.yml";
export const RESTORE_MAX_AGE_MS=90*24*60*60*1000;
const jobName="Echten EU-R2-Ciphertext nur in kurzlebiges, netzloses PostgreSQL 18 einspielen";
const restoreStep="Restore actual ULC dump in network-disabled disposable PostgreSQL 18";
const requiredSteps=[
 "Require exact explicit operator confirmation and immutable main","Check out pinned repository","Set up Node",
 "Verify source key, encryption tools and recovery safety contract","Validate EU bucket and authenticated encryption key (read-only)",
 "Read exact immutable backup and verify provider checksum","Authenticate encrypted archive and check exact ULC backup manifest",
 restoreStep,"Destroy transient confidential backup files",
];
const sha=/^[a-f0-9]{40}$/,hex=/^[a-f0-9]{64}$/;
const marker="ULC_K2_RESTORE_PROOF_V1 ";
const must=(v,why)=>{if(!v)throw Error("RESTORE ADMISSION STOP: "+why);};
const id=v=>Number.isSafeInteger(v)&&v>0;
const time=v=>typeof v==="string"?Date.parse(v):NaN;
const hash=v=>createHash("sha256").update(v).digest("hex");
export const RESTORE_PROVENANCE_PATHS=Object.freeze([
 RESTORE_WORKFLOW,"tooling/ulc-linz-k2-restore-proof.mjs","tooling/ulc-linz-k2-backup-plan.mjs",
 "tooling/ulc-linz-k2-offline-restore-input.mjs","tooling/ulc-linz-k2-offline-restore-workflow.test.mjs",
 "tooling/ulc-linz-production-only-schema-catalog.mjs","tooling/ulc-linz-v27-restore-shape.mjs",
 "tooling/ulc-linz-ap15-restore-shape.mjs","tooling/m4-backup-crypto.mjs","tooling/postgres-test-image.mjs",
 "apps/ulc-linz/worker/v27-schema-contract.ts","apps/ulc-linz/worker/role-profile-schema-readiness.ts",
 "apps/ulc-linz/schema-compatibility.json","apps/ulc-linz/worker/schema-inventory-contract.ts",
 "apps/ulc-linz/privacy/m5-data-inventory.json","tooling/ulc-linz-t29-exercise-options-migration.sql",
 "apps/ulc-linz/worker/v28-schema-contract.ts","tooling/ulc-linz-v28-admission-candidate.mjs",
 "apps/ulc-linz/proposals/athlete-module-access-v28/compatibility-candidate.json",
 "apps/ulc-linz/proposals/athlete-module-access-v28/migrations/0027_ulc_linz_athlete_module_delegation.sql",
 "apps/ulc-linz/proposals/ap13/compatibility.json","apps/ulc-linz/proposals/ap14/compatibility.json",
 "apps/ulc-linz/proposals/ap15/compatibility.json","apps/ulc-linz/proposals/athlete-module-access/compatibility.json",
]);
// Use the canonical no-renames AMD path inventory from the release runner.
// A deleted/renamed-away migration matters just as much as an added one.
// Unknown quoting or ambiguous paths are never silently discarded.
const migrationRoots=Object.freeze([
 "apps/ulc-linz/migrations/","packages/identity/drizzle/","packages/permissions/migrations/",
 "modules/athletes/migrations/","modules/exercise-catalog/migrations/","modules/training-blocks/migrations/",
 "modules/training-documentation/migrations/","modules/training-plans/migrations/",
]);
const schemaFiles=new Set(["apps/ulc-linz/appbasis.database.json",
 "apps/ulc-linz/schema-compatibility.json","apps/ulc-linz/worker/schema-inventory-contract.ts",
 "apps/ulc-linz/privacy/m5-data-inventory.json","tooling/ulc-linz-t29-exercise-options-migration.sql"]);
export function restoreSchemaChanges(changes){
 must(Array.isArray(changes),"schema diff inventory missing");
 const seen=new Set(),result=[];
 for(const entry of changes){
  const path=entry?.path;
  must(["A","M","D"].includes(entry?.status)&&typeof path==="string"&&
   /^[A-Za-z0-9._/ -]+$/.test(path)&&!path.startsWith("/")&&
   path.split("/").every(x=>x&&x!=="."&&x!=="..")&&!seen.has(path),"ambiguous canonical schema diff path");
  seen.add(path);
  if(schemaFiles.has(path)||migrationRoots.some(root=>path.startsWith(root))||
   (path.startsWith("apps/ulc-linz/proposals/")&&(/\.sql$|\/compatibility(?:-candidate)?\.json$/.test(path))))
    result.push(entry);
 }
 return result;
}
export function readK2RestoreJob({run,jobs}={}){
 must(id(run?.id)&&run.path===RESTORE_WORKFLOW&&run.head_branch==="main"&&run.event==="workflow_dispatch"&&
  run.run_attempt===1&&run.status==="completed"&&run.conclusion==="success"&&sha.test(run.head_sha||""),"latest protected main restore run not successful");
 must(jobs?.total_count===1&&jobs.jobs?.length===1,"restore job inventory missing or ambiguous");
 const job=jobs.jobs[0];
 must(id(job.id)&&job.run_id===run.id&&job.head_sha===run.head_sha&&job.name===jobName&&
  job.status==="completed"&&job.conclusion==="success"&&Array.isArray(job.steps),"restore job identity or outcome mismatch");
 let previous=0;
 for(const name of requiredSteps){
  const found=job.steps.filter(s=>s.name===name);
  must(found.length===1&&found[0].status==="completed"&&found[0].conclusion==="success"&&
   Number.isSafeInteger(found[0].number)&&found[0].number>previous,"required ordered restore step missing or failed: "+name);
  previous=found[0].number;
 }
 return job;
}
export function readK2RestoreMarker(log){
 must(typeof log==="string"&&Buffer.byteLength(log)<=2*1024*1024,"missing or oversized restore log");
 const rows=log.split(/\r?\n/).filter(l=>/^\d{4}-\d{2}-\d{2}T[^ ]+Z ULC_K2_RESTORE_PROOF_V1 /.test(l));
 must(rows.length===1,"exactly one emitted restore proof required");
 let proof;try{proof=JSON.parse(rows[0].slice(rows[0].indexOf(marker)+marker.length));}catch{must(false,"invalid restore marker JSON");}
 return proof;
}
// Pure verification; caller must also prove immutable source lineage and schema
// inputs via reviewed Git objects, and use actual current DB table count.
export function verifyK2RestoreAdmission({run,jobs,log,tableCount,sourceVerified,now=Date.now(),expected}={}){
 const job=readK2RestoreJob({run,jobs}),proof=readK2RestoreMarker(log);
 const step=job.steps.find(s=>s.name===restoreStep);
 const keys=["version","checkId","status","runnerSha","runId","runAttempt","backupSourceSha","ciphertextSha256",
  "backupKeySha256","backupCreatedAt","completedAt","elapsedSeconds","restoredPublicTableCount","restoreContractSha256",
  "scope","networkIsolated","productionWrites","restorePromotionAuthorized","exactCurrentSchemaParityProven",
  "sourceRowParityProven","originalAclParityProven","mediaRecoveryProven","legalDeletionReconciliationProven"];
 must(proof&&typeof proof==="object"&&!Array.isArray(proof)&&Object.keys(proof).length===keys.length&&keys.every(k=>Object.hasOwn(proof,k)),"restore proof shape mismatch");
 must(proof.version===1&&proof.checkId==="restore:k2-authenticated-isolated-pg18"&&proof.status==="PASS"&&
  proof.runnerSha===run.head_sha&&proof.runId===run.id&&proof.runAttempt===1&&sha.test(proof.backupSourceSha||"")&&
  [proof.ciphertextSha256,proof.backupKeySha256,proof.restoreContractSha256].every(x=>typeof x==="string"&&hex.test(x))&&
  proof.scope==="supported-owner-schema-and-write-fence-integrity-isolated-pg18"&&proof.networkIsolated===true&&proof.productionWrites===0&&
  ["restorePromotionAuthorized","exactCurrentSchemaParityProven","sourceRowParityProven","originalAclParityProven","mediaRecoveryProven","legalDeletionReconciliationProven"].every(k=>proof[k]===false),
  "restore proof identity, isolation or limitation mismatch");
 const completed=time(proof.completedAt),created=time(proof.backupCreatedAt),started=time(step.started_at),ended=time(step.completed_at);
 must([now,completed,created,started,ended].every(Number.isFinite)&&created<=started&&started<=completed&&completed<=ended+1000&&completed<=now&&now-completed<=RESTORE_MAX_AGE_MS&&
  Number.isSafeInteger(proof.elapsedSeconds)&&proof.elapsedSeconds>=0,"restore proof stale or invalid time");
 must(id(tableCount)&&proof.restoredPublicTableCount===tableCount,"restored and current public table counts differ");
 must(sourceVerified===true,"restore source or backup schema inputs not verified");
 const proofSha256=hash(JSON.stringify(proof));
 if(expected!==undefined)must(expected?.runId===run.id&&expected.jobId===job.id&&expected.proofSha256===proofSha256,"selected restore evidence drift");
 return Object.freeze({checkId:proof.checkId,status:"verified",runId:run.id,jobId:job.id,proofSha256,runnerSha:proof.runnerSha,
  backupSourceSha:proof.backupSourceSha,restoredPublicTableCount:tableCount,evaluatedAt:new Date(now).toISOString(),
  expiresAt:new Date(completed+RESTORE_MAX_AGE_MS).toISOString(),exactCurrentSchemaParityProven:false,
  originalAclParityProven:false,sourceRowParityProven:false,legalDeletionReconciliationProven:false,releaseAuthorized:false});
}
// GitHub provides a short-lived log download redirect. Never forward the
// Actions token to the storage host, log its signed URL, or retain raw logs.
export async function fetchK2RestoreJobLog({repo,jobId,token,fetchFn=fetch,maxBytes=2*1024*1024}={}){
 must([2*1024*1024,32*1024*1024].includes(maxBytes)&&repo==="martinirrgeher-cloud/appbasis"&&id(jobId)&&typeof token==="string"&&token.length>0,"invalid log source");
 let response,download;
 try{
  response=await fetchFn("https://api.github.com/repos/"+repo+"/actions/jobs/"+jobId+"/logs",{
   headers:{Authorization:"Bearer "+token,Accept:"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28"},
   redirect:"manual",signal:AbortSignal.timeout(30000)});
  must(response.status===302,"restore log redirect unavailable");
  const url=new URL(response.headers.get("location")||"");
  must(url.protocol==="https:"&&!url.username&&!url.password&&!url.port&&
   (url.hostname.endsWith(".blob.core.windows.net")||url.hostname.endsWith(".actions.githubusercontent.com")),"untrusted restore log host");
  download=await fetchFn(url,{redirect:"error",signal:AbortSignal.timeout(30000)});
  must(download.ok&&download.body,"restore log download unavailable");
  const chunks=[];let size=0;
  for await(const chunk of download.body){size+=chunk.byteLength;must(size<=maxBytes,"restore log exceeds bound");chunks.push(Buffer.from(chunk));}
  return Buffer.concat(chunks).toString("utf8");
 }catch{throw Error("RESTORE ADMISSION STOP: authenticated bounded job log unavailable");}
}
