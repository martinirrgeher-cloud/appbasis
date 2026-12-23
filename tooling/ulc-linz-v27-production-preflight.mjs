/** Standalone operator diagnostic, no release/migration authority. Run only with
 * authorized existing production credentials on a trusted operator machine.
 * Does not need the migration-owner URL or a Cloudflare write token. */
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {verifyV27ReleaseDatabase,V27_ROLES} from "./ulc-linz-production-only-v27.mjs";
import {verifyV27SourceContract} from "./ulc-linz-v27-release-readiness.mjs";
import {resolveRetentionBindings} from "./ulc-linz-v27-retention-hyperdrive.mjs";
import {parseUlcLinzProductionDatabaseUrl,parseUlcLinzSecurityLogIngestDatabaseUrl,resolveUlcLinzProductionSecurityLogHyperdrive} from "./ulc-linz-m6-production-hyperdrive.mjs";
import {normalizeK04LiveWorkerBindings} from "./ulc-linz-k04-canonical-release-adapter.mjs";
import {trafficVersion} from "./ulc-linz-permanent-production-worker-release.mjs";

const worker="/workers/scripts/appbasis-ulc-linz-production";
const baselineVersion="cc3c30f9-39e3-4c1b-a1bd-dfd091011d33";
const auditRole="ulc_linz_security_log_ingest";
const must=(condition,reason)=>{if(!condition)throw Error(reason);};

function checkedUrl(value,parse,role){
  const u=new URL(value);
  const seen=new Set();
  for(const [key,val] of u.searchParams){
    must(!seen.has(key)&&((key==="sslmode"&&["require","verify-full"].includes(val))||
      (key==="channel_binding"&&["require","prefer"].includes(val))),"unsafe DB URL options");
    seen.add(key);
  }
  must(parse(value).user===role,"unexpected DB role");
  return value;
}

async function readOnlyLogin(createDb,url,role,check){
  const db=createDb(url);
  try{
    return await db.client.begin(async tx=>{
      await tx.unsafe("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY");
      const mode=await tx.unsafe("SHOW transaction_read_only");
      must(mode.length===1&&mode[0].transaction_read_only==="on","not read-only");
      const rows=await tx.unsafe("SELECT current_database() AS database, current_user AS role, session_user AS login");
      must(rows.length===1&&rows[0].database===V27_ROLES.databaseName&&rows[0].role===role&&rows[0].login===role,"login mismatch");
      if(check)return check(tx);
    });
  }finally{await db.client.end();}
}

export async function runV27ProductionPreflight({env,fetchImpl=globalThis.fetch,createDb,verifyDatabase=verifyV27ReleaseDatabase}){
  let stage="source/credentials";
  try{
    verifyV27SourceContract();
    const app=checkedUrl(env.ULC_LINZ_PRODUCTION_DATABASE_URL,parseUlcLinzProductionDatabaseUrl,V27_ROLES.runtimeRole);
    const audit=checkedUrl(env.ULC_LINZ_SECURITY_LOG_INGEST_DATABASE_URL,parseUlcLinzSecurityLogIngestDatabaseUrl,auditRole);
    const retention=checkedUrl(env.ULC_LINZ_PROTECTED_RETENTION_DATABASE_URL,parseUlcLinzProductionDatabaseUrl,V27_ROLES.retentionRole);
    const accountId=env.CLOUDFLARE_ACCOUNT_ID,apiToken=env.CLOUDFLARE_API_TOKEN;
    must(/^[a-f0-9]{32}$/i.test(accountId??"")&&typeof apiToken==="string"&&apiToken.length>0&&!/\s/.test(apiToken),"missing provider credentials");
    const base="https://api.cloudflare.com/client/v4/accounts/"+accountId;
    // Even the shared resolver may only send GET requests to this account,
    // with redirects forbidden. Never expose a raw provider/database error.
    const readFetch=(url,options={})=>{
      const parsed=new URL(url);
      must(parsed.origin==="https://api.cloudflare.com"&&parsed.href.startsWith(base+"/")&&
        (!options.method||options.method==="GET")&&!options.body,"non-read provider request refused");
      return fetchImpl(url,{...options,method:"GET",redirect:"error",signal:AbortSignal.timeout(30000)});
    };
    const get=async path=>{
      const response=await readFetch(base+path,{headers:{Authorization:"Bearer "+apiToken}});
      must(response.ok,"provider read failed");
      return response.json();
    };
    stage="live production bindings";
    const version=trafficVersion(await get(worker+"/deployments"));
    must(version===baselineVersion,"AP18 signed baseline changed");
    const bindings=normalizeK04LiveWorkerBindings(await get(worker+"/versions/"+version));
    const common={accountId,apiToken,fetchImpl:readFetch};
    const ids=await resolveRetentionBindings({...common,applicationUrl:app,retentionUrl:retention});
    const auditConfig=await resolveUlcLinzProductionSecurityLogHyperdrive({...common,databaseUrl:audit});
    const live=bindings.filter(b=>b.type==="hyperdrive");
    must(ids.runtimeRole===V27_ROLES.runtimeRole&&new Set([ids.applicationId,ids.retentionId,auditConfig.id]).size===3&&
      live.length===2&&live.some(b=>b.name==="HYPERDRIVE"&&b.id===ids.applicationId)&&
      live.some(b=>b.name==="SECURITY_LOG_HYPERDRIVE"&&b.id===auditConfig.id),"production binding separation");
    stage="retention login";
    await readOnlyLogin(createDb,retention,V27_ROLES.retentionRole);
    stage="security log login";
    await readOnlyLogin(createDb,audit,auditRole);
    stage="V26 schema and effective ACL";
    const proof=await readOnlyLogin(createDb,app,V27_ROLES.runtimeRole,tx=>verifyDatabase(tx,"pre"));
    must(proof?.status==="pre-migration-read-only-pass"&&proof.tables===78&&proof.allowsRelease===false,"invalid V26 proof");
    stage="production version recheck";
    must(trafficVersion(await get(worker+"/deployments"))===version,"production version changed");
    return Object.freeze({status:"PASS",tables:78,distinctLogins:3,distinctHyperdrives:3,providerWrites:0,databaseWrites:0,allowsRelease:false,allowsMigration:false});
  }catch{
    throw Error("V27 production preflight STOP: "+stage);
  }
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  try{
    const {createPostgresDatabase}=await import("../packages/database/src/node-runtime.mjs");
    const result=await runV27ProductionPreflight({env:process.env,createDb:createPostgresDatabase});
    console.log(JSON.stringify(result));
  }catch(error){
    console.error(error?.message?.startsWith("V27 production preflight STOP: ") ? error.message : "V27 production preflight STOP: operator setup");
    process.exitCode=1;
  }
}
