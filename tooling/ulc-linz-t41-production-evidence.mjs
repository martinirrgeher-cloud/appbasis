/**
 * Provider-read-only, pure T41 preflight proof.
 * NO URL, password, R2 object key or Cloudflare token is included in results.
 */
import {
  parseUlcLinzProductionDatabaseUrl,
  parseUlcLinzSecurityLogIngestDatabaseUrl,
  validateUlcLinzProductionHyperdrive,
  validateUlcLinzProductionSecurityLogHyperdrive,
} from "./ulc-linz-m6-production-hyperdrive.mjs";

function stop(message){throw Error("T41 production evidence STOP: "+message);}
function requireTrue(ok,message){if(!ok)stop(message);}
// libpq accepts host/port/user/dbname/password and even service options
// from URI query parameters, overriding the hierarchical URI authority.
// Never let a visually correct signed URL select another Neon branch in psql.
function requireNoLibpqTargetOverrides(value,label){
  let uri;
  try{uri=new URL(value);}catch{stop(label+" is not a valid URL");}
  const allowed=new Map([
    ["sslmode",new Set(["require","verify-full"])],
    ["channel_binding",new Set(["require","prefer"])],
  ]);
  const keys=[...uri.searchParams.keys()];
  if(keys.length!==new Set(keys).size)
    stop(label+" contains duplicate libpq URL parameters");
  for(const [key,val] of uri.searchParams){
    if(!allowed.has(key)||!allowed.get(key).has(val))
      stop(label+" contains a non-whitelisted libpq override or connection parameter");
  }
}
export function verifyT41ExactProductionUrls({applicationUrl,migrationUrl,securityLogUrl}={}){
  requireNoLibpqTargetOverrides(applicationUrl,"Production app URL");
  requireNoLibpqTargetOverrides(migrationUrl,"Production owner SQL URL");
  requireNoLibpqTargetOverrides(securityLogUrl,"Production security-log URL");
  // The M6 parser pins the *exact* production Neon origin, not merely two
  // mutually equal hosts (which might both point at a wrong cloned branch).
  const app=parseUlcLinzProductionDatabaseUrl(applicationUrl);
  const migration=parseUlcLinzProductionDatabaseUrl(migrationUrl);
  const audit=parseUlcLinzSecurityLogIngestDatabaseUrl(securityLogUrl);
  requireTrue(app.user==="ulc_linz_application","Production application role changed");
  requireTrue(migration.user==="neondb_owner","Migration role is not the Production table owner");
  requireTrue(app.host===migration.host&&app.host===audit.host&&
    app.port===migration.port&&app.port===audit.port&&
    app.database===migration.database&&app.database===audit.database,
    "Production Hyperdrive, audit and owner SQL endpoints differ");
  return Object.freeze({exactProductionOriginVerified:true,port:app.port,
    database:"neondb",migrationRole:"neondb_owner"});
}
export function verifyT41ProductionBackupSourceUrl(value){
  // K2 uses a separately scoped backup-secret URL. Prove its actual dump
  // source is the identical, hard-pinned Production origin *in the backup run*.
  // Never emit credentials or the full URL as step output.
  requireNoLibpqTargetOverrides(value,"K2 backup source URL");
  const source=parseUlcLinzProductionDatabaseUrl(value);
  requireTrue(["ulc_linz_backup","ulc_linz_application","neondb_owner"].includes(source.user),
    "K2 source role does not belong to the approved Production role set");
  return Object.freeze({actualProductionBackupSourceVerified:true,
    database:"neondb",providerWrites:0});
}
export function verifyT41BoundProductionHyperdrives({
  applicationUrl,securityLogUrl,applicationHyperdriveId,securityLogHyperdriveId,
  applicationConfig,securityLogConfig,
}={}){
  requireTrue(typeof applicationHyperdriveId==="string"&&
    typeof securityLogHyperdriveId==="string"&&
    applicationHyperdriveId.length>0&&securityLogHyperdriveId.length>0&&
    applicationHyperdriveId!==securityLogHyperdriveId,
    "Original production Hyperdrive identities missing or duplicate");
  const actual=validateUlcLinzProductionHyperdrive(applicationConfig,applicationUrl);
  const audit=validateUlcLinzProductionSecurityLogHyperdrive(securityLogConfig,securityLogUrl);
  requireTrue(actual.id===applicationHyperdriveId&&audit.id===securityLogHyperdriveId,
    "Live T40 Worker is bound to different Hyperdrives than verified Production Neon");
  return Object.freeze({liveT40BindingsMatchExactProductionOrigin:true,
    separateSecurityLogHyperdrive:true,providerWrites:0});
}
export function verifyT41EncryptedBackupJobs({run,jobs,now=Date.now()}={}){
  requireTrue(run&&typeof run==="object"&&jobs&&typeof jobs==="object",
    "K2 source evidence missing");
  const age=now-Date.parse(run.created_at);
  requireTrue(run.status==="completed"&&run.conclusion==="success"&&
    run.path===".github/workflows/ulc-linz-k2-encrypted-backup.yml"&&
    run.head_branch==="main"&&["schedule","workflow_dispatch"].includes(run.event)&&
    Number.isFinite(age)&&age>=0&&age<=48*60*60*1000,
    "K2 run is not fresh, successful and on approved Production workflow");
  requireTrue(jobs.total_count===1&&Array.isArray(jobs.jobs)&&jobs.jobs.length===1,
    "K2 job evidence incomplete or paginated");
  const job=jobs.jobs[0];
  requireTrue(job.name==="ULC-Datenbank separat und verschlüsselt sichern"&&
    job.status==="completed"&&job.conclusion==="success"&&Array.isArray(job.steps),
    "K2 encrypted backup job is not the approved successful backup job");
  function singleStep(name){
    const hits=job.steps.filter(x=>x.name===name);
    requireTrue(hits.length===1,"K2 backup step absent or ambiguous: "+name);
    return hits[0];
  }
  requireTrue(singleStep("Confirm local preflight passed without uploading").conclusion==="skipped",
    "Successful K2 apply=false/preflight did NOT persist an R2 backup");
  requireTrue(singleStep("Verify exact ULC Production Neon source origin before backup dump").conclusion==="success",
    "K2 upload does not prove its dump source was the exact pinned Production Neon endpoint");
  requireTrue(singleStep("Verify target is ULC and capture consistent PostgreSQL custom dump").conclusion==="success",
    "K2 actual Production pg_dump step was not completed");
  requireTrue(singleStep("Create bounded manifest, encrypt archive, remove plaintext").conclusion==="success",
    "K2 encrypted ciphertext creation did not succeed");
  requireTrue(singleStep("Require exact ULC R2 30-day backup lifecycle").conclusion==="success",
    "K2 EU-R2 lifecycle evidence missing");
  const uploaded=singleStep("Store immutable ciphertext and verify provider metadata");
  const existing=singleStep("Verify pre-existing immutable daily backup before new dump");
  // An old immutable object may predate the new strict source-origin proof.
  // Until the ciphertext carries its own immutable origin attestation, do
  // NOT accept a "verified existing" object. Require a *new* upload by the
  // strict K2 job, AFTER its production-source verification step passed.
  requireTrue(uploaded.conclusion==="success"&&existing.conclusion==="success",
    "T41 requires a NEW encrypted R2 backup uploaded under exact Production source-proof");
  return Object.freeze({encryptedR2BackupVerified:true,
    providerWrites:0,runId:run.id,evidence:"new-production-origin-pinned-upload"});
}


// Recheck exactly the preflight-selected backup, not merely a later green run.
// Actual R2 existence, restore or row/ACL parity are not claimed here.
export function verifyT41PinnedBackupJobs({expectedRunId,run,jobs,now=Date.now()}={}){
  requireTrue(Number.isSafeInteger(expectedRunId)&&expectedRunId>0&&
    run?.id===expectedRunId,"K2 selected backup identity changed");
  const proof=verifyT41EncryptedBackupJobs({run,jobs,now});
  const job=jobs.jobs[0];
  requireTrue(job.run_id===expectedRunId&&Number.isSafeInteger(job.id)&&job.id>0&&
    typeof run.head_sha==="string"&&/^[a-f0-9]{40}$/.test(run.head_sha)&&
    job.head_sha===run.head_sha,"K2 backup job/source identity mismatch");
  return Object.freeze({...proof,checkId:"backup:production-origin-new-upload",
    sourceSha:run.head_sha,jobId:job.id,evaluatedAt:new Date(now).toISOString(),
    expiresAt:new Date(Date.parse(run.created_at)+48*60*60*1000).toISOString(),
    restored:false,objectReadbackCurrent:false});
}
