/** Protected manual-only adapter for the existing canonical origin audit.
 * No artifact is executed or extracted to a caller-controlled path. No
 * provider credentials are sent to GitHub or docker image acquisition.
 */
import { createHash, X509Certificate } from "node:crypto";
import { execFileSync } from "node:child_process";
import { appendFileSync, mkdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { liveFailureDetail } from "./ulc-linz-release-live-diagnostics.mjs";
import { validN4SecurityRoleTrust } from "./ulc-linz-release-live-database.mjs";
import { observeReleaseBootstrap } from "./ulc-linz-release-live-target.mjs";
import { runReleaseLivePreflight } from "./ulc-linz-release-live-preflight.mjs";

const REPO="martinirrgeher-cloud/appbasis", CONFIRM="CHECK-ULC-N4-LIVE-ONLY", BOOT_CONFIRM="CHECK-ULC-N4-BOOTSTRAP-ONLY";
export const N4_CLIENT_IMAGE="postgres:18-alpine@sha256:9a8afca54e7861fd90fab5fdf4c42477a6b1cb7d293595148e674e0a3181de15";
const MIB=1024*1024, MAX_ZIP=44*MIB;
const SHA=/^[a-f0-9]{40}$/, DIGEST=/^[a-f0-9]{64}$/, RUN=/^[1-9][0-9]{0,15}$/;
const FIELDS={"receipt.json":65536,"receipt.bundle.json":4*MIB,"worker-artifact.bin":32*MIB,"build.bundle.json":4*MIB};
const privateNames=["ULC_N4_LIVE_PREFLIGHT_POLICY","ULC_N4_BOOTSTRAP_POLICY","ULC_N4_POSTGRES_CA_PEM","CLOUDFLARE_ACCOUNT_ID","CLOUDFLARE_API_TOKEN","ULC_LINZ_PRODUCTION_OWNER_DATABASE_URL"];
class N4StopError extends Error {}
const stop=(ok,code)=>{if(!ok)throw new N4StopError(code);};
const hash=x=>createHash("sha256").update(x).digest("hex");
const match=(re,x)=>typeof x==="string"&&re.test(x);
const exact=(x,fields)=>x!==null&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).sort().join(",")===[...fields].sort().join(",");
const signatureRule=x=>exact(x,["workflowPath","controllerSha"])&&match(SHA,x.controllerSha)&&match(/^\.github\/workflows\/[a-zA-Z0-9_-]+\.yml$/,x.workflowPath);
function policyRule(x,events){return exact(x,["workflowId","event","actor","jobs"])&&Number.isSafeInteger(x.workflowId)&&x.workflowId>0&&events.includes(x.event)&&match(/^[a-zA-Z0-9_-]+(?:\[bot\])?$/,x.actor)&&Array.isArray(x.jobs)&&x.jobs.length>0&&x.jobs.length<=20&&x.jobs.every(j=>exact(j,["name","steps"])&&typeof j.name==="string"&&j.name.length>0&&Array.isArray(j.steps)&&j.steps.length>0&&j.steps.length<=100&&j.steps.every(s=>typeof s==="string"&&s.length>0));}
// Only fixed codes originating in this adapter may leave the protected runner.
const inputCodes=new Set(["DISPATCH","PROTECTED_INPUTS_POLICY","PROTECTED_INPUTS_CA","PROTECTED_INPUTS_ACCOUNT","PROTECTED_INPUTS_PROVIDER_TOKEN","PROTECTED_INPUTS_DB","PROTECTED_INPUTS_GITHUB_TOKEN","POLICY","POLICY_SIZE","POLICY_JSON","POLICY_FORMAT","POLICY_HEAD","POLICY_CA_PIN","POLICY_CLIENT_VERSION","TRUST","ACL_PIN","BOOTSTRAP_ANCHOR","TLS_CA_FORMAT","TLS_CA_HASH","DB_TARGET_URL","DB_TARGET_HOST","DB_TARGET_PORT","DB_TARGET_NAME","DB_TARGET_ROLE","DB_TARGET_PASSWORD","DB_TARGET_FRAGMENT","DB_OPTIONS","DB_PIN","PROVIDER_ACCOUNT","PROVIDER_TOKEN"]);
function requiredInputs(e,policyName){
  for(const [name,code] of [[policyName,"POLICY"],["ULC_N4_POSTGRES_CA_PEM","CA"],["CLOUDFLARE_ACCOUNT_ID","ACCOUNT"],["CLOUDFLARE_API_TOKEN","PROVIDER_TOKEN"],["ULC_LINZ_PRODUCTION_OWNER_DATABASE_URL","DB"],["GH_TOKEN","GITHUB_TOKEN"]]){
    stop(typeof e[name]==="string"&&e[name].length>0,"PROTECTED_INPUTS_"+code);
  }
}
function parsePolicy(raw){
  stop(raw.length<=48000,"POLICY_SIZE");
  try{return JSON.parse(raw);}catch{throw new N4StopError("POLICY_JSON");}
}
export function safeFailure(stage,error){
  if(!["INPUT","SETUP","HEAD_LOCAL","HEAD_REMOTE","ARCHIVE","CLIENTS","CLIENT_PULL","LIVE","FINAL_HEAD","REPORT"].includes(stage))return "ULC_N4_LIVE_PREFLIGHT_STOP:UNCLASSIFIED";
  const code=error instanceof N4StopError?error.message:null;
  const detail=stage==="INPUT"?(inputCodes.has(code)?code:"UNCLASSIFIED"):
    stage==="CLIENTS"&&code==="CLIENT_VERSION"?code:stage==="LIVE"?(liveFailureDetail(error)??"UNCLASSIFIED"):null;
  return "ULC_N4_LIVE_PREFLIGHT_STOP:"+stage+(detail?":"+detail:"");
}
export function parseN4ProtectedInputs(e){
  stop(e.GITHUB_REPOSITORY===REPO&&e.GITHUB_EVENT_NAME==="workflow_dispatch"&&e.GITHUB_REF==="refs/heads/main"&&e.GITHUB_RUN_ATTEMPT==="1"&&e.ULC_N4_CONFIRMATION===CONFIRM&&match(SHA,e.GITHUB_SHA)&&e.ULC_N4_EXPECTED_HEAD===e.GITHUB_SHA&&match(RUN,e.GITHUB_RUN_ID),"DISPATCH");
  requiredInputs(e,"ULC_N4_LIVE_PREFLIGHT_POLICY");
  const p=parsePolicy(e.ULC_N4_LIVE_PREFLIGHT_POLICY);
  stop(exact(p,["format","controllerSha","evidenceArchiveId","evidenceArchiveSha256","caSha256","pgClientVersion","signerTrust","trust","ciTrust","aclTrust"])&&p.format==="ulc-n4-live-runner-policy-v2"&&p.controllerSha===e.GITHUB_SHA&&Number.isSafeInteger(p.evidenceArchiveId)&&p.evidenceArchiveId>0&&match(DIGEST,p.evidenceArchiveSha256)&&match(DIGEST,p.caSha256)&&match(/^18\.[0-9]+$/,p.pgClientVersion),"POLICY");
  const s=p.signerTrust,t=p.trust,a=p.aclTrust;
  stop(exact(s,["targetSha256","receiptSigner","buildSigner","maxBuildAgeMs"])&&match(DIGEST,s.targetSha256)&&signatureRule(s.receiptSigner)&&signatureRule(s.buildSigner)&&Number.isSafeInteger(s.maxBuildAgeMs)&&s.maxBuildAgeMs>0&&s.maxBuildAgeMs<=30*86400000&&exact(t,["anchor","receiptRun","buildRun"])&&exact(t.anchor,["deploymentId","receiptSha256"])&&Number.isSafeInteger(t.anchor.deploymentId)&&t.anchor.deploymentId>0&&match(DIGEST,t.anchor.receiptSha256)&&policyRule(t.receiptRun,["workflow_dispatch"])&&policyRule(t.buildRun,["workflow_dispatch","push"])&&policyRule(p.ciTrust,["push"]),"TRUST");
  stop(exact(a,["effectiveAclFormat","effectiveAclSha256","receiptSha256","databaseTargetSha256","securityRoleTrust"])&&a.effectiveAclFormat==="ulc-release-effective-acl-v4"&&[a.effectiveAclSha256,a.receiptSha256,a.databaseTargetSha256].every(x=>match(DIGEST,x))&&validN4SecurityRoleTrust(a.securityRoleTrust),"ACL_PIN");
  return parseConnection(e,p,a.databaseTargetSha256);
}
export function parseN4BootstrapInputs(e){
  stop(e.GITHUB_REPOSITORY===REPO&&e.GITHUB_EVENT_NAME==="workflow_dispatch"&&e.GITHUB_REF==="refs/heads/main"&&e.GITHUB_RUN_ATTEMPT==="1"&&e.ULC_N4_CONFIRMATION===BOOT_CONFIRM&&match(SHA,e.GITHUB_SHA)&&e.ULC_N4_EXPECTED_HEAD===e.GITHUB_SHA&&match(RUN,e.GITHUB_RUN_ID),"DISPATCH");
  requiredInputs(e,"ULC_N4_BOOTSTRAP_POLICY");
  const p=parsePolicy(e.ULC_N4_BOOTSTRAP_POLICY);
  stop(exact(p,["format","controllerSha","caSha256","pgClientVersion","anchor"])&&p.format==="ulc-n4-bootstrap-policy-v2","POLICY_FORMAT");
  stop(p.controllerSha===e.GITHUB_SHA,"POLICY_HEAD");
  stop(match(DIGEST,p.caSha256),"POLICY_CA_PIN");
  stop(match(/^18\.[0-9]+$/,p.pgClientVersion),"POLICY_CLIENT_VERSION");
  const a=p.anchor;
  stop(exact(a,["sourceSha","activeWorkerVersion","databaseTargetSha256","securityRoleTrust"])&&match(SHA,a.sourceSha)&&match(/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/,a.activeWorkerVersion)&&match(DIGEST,a.databaseTargetSha256)&&validN4SecurityRoleTrust(a.securityRoleTrust),"BOOTSTRAP_ANCHOR");
  return parseConnection(e,p,a.databaseTargetSha256,true);
}
function bootstrapCa(raw,pin){
  // GitHub browser secret entry can change CRLF/LF or the final newline.
  // Never strip other whitespace, accept bare CR, or bypass the independent pin.
  stop(raw.length<=48000&&!/\r(?!\n)/.test(raw),"TLS_CA_FORMAT");
  const canonical=raw.replace(/\r\n/g,"\n").replace(/\n$/,"");
  stop(canonical.startsWith("-----BEGIN CERTIFICATE-----\n")&&canonical.endsWith("\n-----END CERTIFICATE-----"),"TLS_CA_FORMAT");
  const crlf=canonical.replace(/\n/g,"\r\n");
  stop([canonical,canonical+"\n",crlf,crlf+"\r\n"].some(x=>hash(x)===pin),"TLS_CA_HASH");
  return canonical+"\n";
}
function parseConnection(e,p,databaseTargetSha256,bootstrap=false){
  const raw=e.ULC_N4_POSTGRES_CA_PEM;
  const ca=bootstrap?bootstrapCa(raw,p.caSha256):raw;
  if(!bootstrap)stop(ca.length<=48000&&hash(ca)===p.caSha256,"TLS_CA_HASH");
  // The protected CA input must consist solely of PEM CA certificates, not a
  // private key or arbitrary content. libpq performs real verify-full later.
  const certs=ca.match(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g)??[];
  stop(certs.length>0&&certs.length<=16&&ca.replace(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g,"").trim()==="","TLS_CA_FORMAT");
  try{stop(certs.every(x=>new X509Certificate(x).ca),"TLS_CA_FORMAT");}catch{throw new N4StopError("TLS_CA_FORMAT");}
  let u,user,password;
  try{u=new URL(e.ULC_LINZ_PRODUCTION_OWNER_DATABASE_URL);user=decodeURIComponent(u.username);password=decodeURIComponent(u.password);}catch{throw new N4StopError("DB_TARGET_URL");}
  const host=u.hostname,port=u.port?Number(u.port):5432,database=u.pathname.slice(1);
  stop(["postgres:","postgresql:"].includes(u.protocol),"DB_TARGET_URL");
  stop(match(/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/,host)&&!host.includes("-pooler."),"DB_TARGET_HOST");
  stop(port===5432,"DB_TARGET_PORT");
  stop(database==="neondb","DB_TARGET_NAME");
  stop(user==="neondb_owner","DB_TARGET_ROLE");
  stop(password.length>0&&password.length<=1024&&!/[\x00-\x1f\x7f]/.test(password),"DB_TARGET_PASSWORD");
  stop(!u.hash,"DB_TARGET_FRAGMENT");
  const opts=[...u.searchParams];
  stop(new Set(opts.map(([k])=>k)).size===opts.length&&opts.every(([k,v])=>k==="sslmode"?["require","verify-full"].includes(v):k==="channel_binding"?["require","prefer"].includes(v):false),"DB_OPTIONS");
  stop(hash(JSON.stringify({format:"ulc-release-database-target-v1",host,port,database}))===databaseTargetSha256,"DB_PIN");
  stop(match(/^[a-f0-9]{32}$/,e.CLOUDFLARE_ACCOUNT_ID),"PROVIDER_ACCOUNT");
  stop(e.CLOUDFLARE_API_TOKEN.length>=20&&e.CLOUDFLARE_API_TOKEN.length<=4096&&!/[\r\n]/.test(e.CLOUDFLARE_API_TOKEN),"PROVIDER_TOKEN");
  return {policy:p,ca,connection:{host,port,database,user,password},accountId:e.CLOUDFLARE_ACCOUNT_ID,apiToken:e.CLOUDFLARE_API_TOKEN,token:e.GH_TOKEN};
}
function fixedExec(cmd,args,{env,timeout=30000,maxBuffer=4*MIB}={}){return execFileSync(cmd,args,{env,timeout,maxBuffer,stdio:["ignore","pipe","pipe"]});}
// gh api writes the response body to a pipe as binary bytes. Do not use
// undocumented flags, JSON formatting, a TTY, or a text encoding here.
// The production caller supplies only the fixed GitHub host and job read token.
export function downloadN4EvidenceArchive(artifactId,ghEnv){
  stop(Number.isSafeInteger(artifactId)&&artifactId>0,"ARCHIVE_ID");
  return fixedExec("gh",["api","--method","GET","repos/"+REPO+"/actions/artifacts/"+artifactId+"/zip"],{env:ghEnv,timeout:60000,maxBuffer:MAX_ZIP});
}
// ZIP members are bytes only, never extracted. No additional, duplicated or
// traversing entries; the independent digest covers the exact archive.
export function readN4EvidenceArchive(path,bytes,policy){
  stop(Buffer.isBuffer(bytes)&&bytes.length>0&&bytes.length<=MAX_ZIP&&hash(bytes)===policy.evidenceArchiveSha256,"ARCHIVE_DIGEST");
  writeFileSync(path,bytes,{flag:"wx",mode:0o600});
  const unzipEnv={PATH:"/usr/bin:/bin",HOME:"/",LC_ALL:"C"};
  const names=fixedExec("/usr/bin/unzip",["-Z1",path],{env:unzipEnv,maxBuffer:8192}).toString("utf8").trimEnd().split("\n");
  stop(names.length===4&&names.sort().join("\n")===Object.keys(FIELDS).sort().join("\n"),"ARCHIVE_MEMBERS");
  const data=Object.fromEntries(Object.entries(FIELDS).map(([name,maxBuffer])=>{
    const value=fixedExec("/usr/bin/unzip",["-p",path,name],{env:unzipEnv,maxBuffer});stop(value.length>0&&value.length<=maxBuffer,"ARCHIVE_SIZE");return [name,value];
  }));
  stop(hash(data["receipt.json"])===policy.aclTrust.receiptSha256,"RECEIPT_PIN");
  return {receiptBytes:data["receipt.json"],receiptBundleBytes:data["receipt.bundle.json"],artifactBytes:data["worker-artifact.bin"],buildBundleBytes:data["build.bundle.json"]};
}
// Same pinned PostgreSQL-18 image already used by K2. It starts only client
// executables, not a server. Wrapper only propagates libpq variables, and
// plaintext credentials are never interpolated into command arguments.
export function clientWrapper(command,runId,uid,gid){
  stop(["pg_dump","psql"].includes(command)&&match(RUN,runId)&&Number.isInteger(uid)&&uid>0&&Number.isInteger(gid)&&gid>0,"CLIENT_WRAPPER");
  return `#!/bin/bash\nset -euo pipefail\nexec /usr/bin/docker run --rm --pull=never --read-only --cap-drop=ALL --security-opt=no-new-privileges --label ulc-n4-run=${runId} --user ${uid}:${gid} --mount "type=bind,src=$PGSSLROOTCERT,dst=/ulc-ca.pem,readonly" --env PGHOST --env PGPORT --env PGDATABASE --env PGUSER --env PGPASSWORD --env PGSSLMODE --env PGSSLROOTCERT=/ulc-ca.pem --env PGCHANNELBINDING=require --env PGPASSFILE --env PGSERVICEFILE --env PGCONNECT_TIMEOUT --env PGCLIENTENCODING --env PGOPTIONS --env LC_ALL --entrypoint /usr/local/bin/${command} ${N4_CLIENT_IMAGE} "$@"\n`;
}
function safeSummary(result,head){
  const r=result?.report;
  stop(result?.format==="ulc-release-live-preflight-result-v1"&&result.plan?.candidate?.sourceSha===head&&r?.status==="BLOCKED"&&r.preflightReady===false&&r.allowsRelease===false&&r.deploymentAuthorized===false&&result.allowsRelease===false&&result.deploymentAuthorized===false&&r.checks.filter(x=>x.checkId==="live-target-and-schema-match"&&x.status==="VERIFIED").length===1&&[r.reportSha256,r.sourceReportSha256,r.providerEvidenceSha256,r.databaseEvidenceSha256].every(x=>match(DIGEST,x)),"REPORT");
  return JSON.stringify({sourceSha:head,liveTargetAndSchemaMatch:"VERIFIED",status:"BLOCKED",preflightReady:false,allowsRelease:false,deploymentAuthorized:false,reportSha256:r.reportSha256,sourceReportSha256:r.sourceReportSha256,providerEvidenceSha256:r.providerEvidenceSha256,databaseEvidenceSha256:r.databaseEvidenceSha256});
}
// Allowlist only candidate fingerprints, never raw provider/catalog/DDL data.
export function bootstrapSummary(result,head){
  const p=result?.provider,d=result?.database,c=d?.schema;
  stop(result?.format==="ulc-release-bootstrap-v1"&&result.referenceValuesApproved===false&&result.baselineAuthenticated===false&&result.allowsRelease===false&&result.deploymentAuthorized===false&&p?.providerReadPerformed===true&&d?.databaseReadPerformed===true&&d.referenceValuesApproved===false&&d.allowsRelease===false&&d.deploymentAuthorized===false&&match(SHA,head)&&match(SHA,p.productionBuildSha)&&match(/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/,p.productionVersion)&&d.databaseTargetSha256===p.productionDatabaseSha256&&d.effectiveAclFormat==="ulc-release-effective-acl-v4"&&c?.format==="pg-dump-schema-ddl-v1"&&[p.targetSha256,p.runtimeConfigSha256,d.databaseTargetSha256,c.shapeSha256,c.ownerAclDdlSha256,d.effectiveAclSha256].every(x=>match(DIGEST,x)),"BOOTSTRAP_REPORT");
  return JSON.stringify({format:"ulc-n4-bootstrap-candidates-v1",controllerSha:head,productionBuildSha:p.productionBuildSha,activeWorkerVersion:p.productionVersion,targetSha256:p.targetSha256,runtimeConfigSha256:p.runtimeConfigSha256,databaseTargetSha256:d.databaseTargetSha256,schema:{format:c.format,shapeSha256:c.shapeSha256,ownerAclDdlSha256:c.ownerAclDdlSha256},effectiveAclFormat:d.effectiveAclFormat,effectiveAclSha256:d.effectiveAclSha256,status:"BLOCKED",referenceValuesApproved:false,baselineAuthenticated:false,preflightReady:false,allowsRelease:false,deploymentAuthorized:false});
}
async function main(){
  let stage="INPUT",dir;
  try{
    const boot=process.env.ULC_N4_CONFIRMATION===BOOT_CONFIRM;
    const input=boot?parseN4BootstrapInputs(process.env):parseN4ProtectedInputs(process.env),p=input.policy,head=p.controllerSha;
    // Remove protected values from the inherited environment before GitHub CLI,
    // Git, Docker or unzip execute. Keep only the job token for GitHub reads.
    for(const n of privateNames)delete process.env[n];
    stage="SETUP";
    const repo=realpathSync(process.env.GITHUB_WORKSPACE),temp=realpathSync(process.env.RUNNER_TEMP),runId=process.env.GITHUB_RUN_ID;
    dir=join(temp,"ulc-n4-live-"+runId);mkdirSync(dir,{mode:0o700});
    const gitEnv={PATH:process.env.PATH,HOME:"/",GIT_CONFIG_NOSYSTEM:"1",GIT_CONFIG_GLOBAL:"/dev/null",GIT_NO_REPLACE_OBJECTS:"1",LC_ALL:"C"};
    stage="HEAD_LOCAL";
    stop(fixedExec("/usr/bin/git",["-C",repo,"rev-parse","HEAD"],{env:gitEnv}).toString().trim()===head,"HEAD");
    const ghEnv={PATH:process.env.PATH,HOME:dir,GH_CONFIG_DIR:dir,GH_HOST:"github.com",GH_TOKEN:input.token,GH_PROMPT_DISABLED:"1",GH_NO_UPDATE_NOTIFIER:"1",GH_NO_EXTENSION_UPDATE_NOTIFIER:"1",LC_ALL:"C"};
    const mainHead=()=>JSON.parse(fixedExec("gh",["api","--method","GET","repos/"+REPO+"/git/ref/heads/main"],{env:ghEnv,maxBuffer:65536})).object?.sha;
    stage="HEAD_REMOTE";stop(mainHead()===head,"HEAD");
    let evidence;
    if(!boot){stage="ARCHIVE";const bytes=downloadN4EvidenceArchive(p.evidenceArchiveId,ghEnv);evidence=readN4EvidenceArchive(join(dir,"evidence.zip"),bytes,p);}
    stage="CLIENTS";
    const caFile=join(dir,"ca.pem"),bin=join(dir,"bin");writeFileSync(caFile,input.ca,{mode:0o600,flag:"wx"});mkdirSync(bin,{mode:0o700});
    const dockerEnv={PATH:process.env.PATH,HOME:dir,LC_ALL:"C"};
    stage="CLIENT_PULL";fixedExec("/usr/bin/docker",["pull",N4_CLIENT_IMAGE],{env:dockerEnv,timeout:120000});
    stage="CLIENTS";
    for(const cmd of ["pg_dump","psql"]){
      const output=fixedExec("/usr/bin/docker",["run","--rm","--pull=never","--network=none","--read-only","--cap-drop=ALL","--security-opt=no-new-privileges","--label","ulc-n4-run="+runId,"--entrypoint","/usr/local/bin/"+cmd,N4_CLIENT_IMAGE,"--version"],{env:dockerEnv,maxBuffer:4096}).toString().trim();
      stop(output===`${cmd} (PostgreSQL) ${p.pgClientVersion}`,"CLIENT_VERSION");
      writeFileSync(join(bin,cmd),clientWrapper(cmd,runId,process.getuid(),process.getgid()),{mode:0o700,flag:"wx"});
    }
    process.env.PATH=bin+":"+process.env.PATH;
    stage="LIVE";
    const result=boot?await observeReleaseBootstrap({accountId:input.accountId,apiToken:input.apiToken,connection:{...input.connection,caFile},anchor:p.anchor}):await runReleaseLivePreflight({sourceInput:{repositoryDir:repo,...evidence,signerTrust:p.signerTrust,trust:p.trust,ciTrust:p.ciTrust,token:input.token},accountId:input.accountId,apiToken:input.apiToken,connection:{...input.connection,caFile},aclTrust:p.aclTrust,expectedSourceSha:head});
    stage="FINAL_HEAD";stop(mainHead()===head,"FINAL_HEAD");
    stage="REPORT";const summary=boot?bootstrapSummary(result,head):safeSummary(result,head);
    if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,"\n### N4.3b "+(boot?"BOOTSTRAP CANDIDATES (NOT APPROVED; RELEASE BLOCKED)":"(READ ONLY; RELEASE BLOCKED)")+"\n\n`"+summary+"`\n");
    console.log(summary);
  }catch(error){console.error(safeFailure(stage,error));process.exitCode=1;}
  finally{if(dir)rmSync(dir,{recursive:true,force:true});}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)await main();
