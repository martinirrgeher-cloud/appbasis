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
  requireTrue(singleStep("Require exact ULC R2 30-day backup lifecycle").conclusion==="success",
    "K2 EU-R2 lifecycle evidence missing");
  const uploaded=singleStep("Store immutable ciphertext and verify provider metadata");
  const existing=singleStep("Verify pre-existing immutable daily backup before new dump");
  requireTrue(uploaded.conclusion==="success"||
    (uploaded.conclusion==="skipped"&&existing.conclusion==="success"),
    "Neither actual encrypted R2 upload nor verified immutable existing daily backup");
  return Object.freeze({encryptedR2BackupVerified:true,
    providerWrites:0,runId:run.id,
    evidence:uploaded.conclusion==="success"?"uploaded-and-verified":"existing-and-verified"});
}
