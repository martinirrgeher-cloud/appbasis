/** AP26.N4.3b: bounded read-only Worker and Hyperdrive observation.
 * Does not authenticate the supplied baseline or prove DB/schema/ACL parity.
 * Never release authority. Only the protected composed preflight may consume it.
 */
import { createHash } from "node:crypto";
import { observeReleaseLiveDatabase, observeReleaseBootstrapDatabase } from "./ulc-linz-release-live-database.mjs";
const ORIGIN="https://api.cloudflare.com/client/v4/accounts/";
const WORKERS=["appbasis-ulc-linz","appbasis-ulc-linz-production"];
const HOST=".martin-irrgeher.workers.dev";
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const ID=/^[a-f0-9]{32}$/;
const SHA=/^[a-f0-9]{40}$/;
const DIGEST=/^[a-f0-9]{64}$/;
const stop=(ok,why)=>{if(!ok)throw Error("ULC live target STOP: "+why);};
const hash=x=>createHash("sha256").update(JSON.stringify(x)).digest("hex");
const object=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const freeze=x=>{if(x&&typeof x==="object"){Object.values(x).forEach(freeze);Object.freeze(x);}return x;};
const equal=(a,b)=>hash(a)===hash(b);
const byName=(a,b)=>a.name<b.name?-1:a.name>b.name?1:0;
const match=(pattern,v)=>typeof v==="string"&&pattern.test(v);
function result(x){stop(x?.success===true&&object(x.result),"invalid provider response");return x.result;}
function ingress(x,name){
  const r=result(x);stop(r.name===name&&r.subdomain?.enabled===true&&r.subdomain?.previews_enabled===false&&
    Array.isArray(r.references?.domains)&&r.references.domains.length===0,"worker ingress drift");
  return {name,url:"https://"+name+HOST};
}
function active(x){
  const r=result(x),d=r.deployments?.[0];
  stop(Array.isArray(r.deployments)&&d&&match(UUID,d.id)&&Array.isArray(d.versions)&&d.versions.length===1&&
    d.versions[0]?.percentage===100&&match(UUID,d.versions[0]?.version_id),"not a single 100% active Worker version");
  return {deploymentId:d.id,version:d.versions[0].version_id};
}
function bindings(x,version){
  const r=result(x),a=r.resources?.bindings,b=r.bindings;
  stop(r.id===version&&!(Array.isArray(a)&&Array.isArray(b)),"version identity or ambiguous bindings");
  const rows=Array.isArray(a)?a:b;
  stop(Array.isArray(rows)&&rows.length>0&&rows.length<=100,"missing or oversized bindings");
  const seen=new Set();
  return rows.map(v=>{
    stop(object(v)&&match(/^[A-Z_][A-Z0-9_]{0,127}$/,v.name)&&!seen.has(v.name)&&
      ["plain_text","secret_text","hyperdrive"].includes(v.type),"unknown or duplicate binding");
    seen.add(v.name);
    if(v.type==="hyperdrive")stop(match(ID,v.id),"invalid Hyperdrive id");
    if(v.type==="plain_text")stop(typeof v.text==="string"&&v.text.length<=65536,"missing plain-text value");
    // Never carry secret values through the observer. Hash plain text too;
    // only the build SHA is separately extracted for the signed receipt check.
    return {name:v.name,type:v.type,value:v.type==="hyperdrive"?v.id:v.type==="plain_text"?hash(v.text):null,
      ...(v.name==="APPBASIS_BUILD_SHA"&&v.type==="plain_text"?{buildSha:v.text}:{})};
  }).sort(byName);
}
function origin(x,id){
  const r=result(x),o=r.origin;
  stop(r.id===id&&typeof r.name==="string"&&r.name.length>0&&object(o)&&o.scheme==="postgres"&&
    match(/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/,o.host)&&!o.host.includes("-pooler.")&&
    match(/^[a-zA-Z0-9_-]{1,63}$/,o.database)&&match(/^[a-zA-Z0-9_.-]{1,63}$/,o.user)&&
    (o.port===undefined||o.port===5432)&&r.caching?.disabled===true,"invalid or cached Hyperdrive origin");
  return {id,name:r.name,host:o.host,port:5432,database:o.database,user:o.user};
}
function worker({name,worker,deployment,version,origins}){
  const target=ingress(worker,name),traffic=active(deployment),rows=bindings(version,traffic.version);
  const build=rows.find(x=>x.name==="APPBASIS_BUILD_SHA");
  stop(match(SHA,build?.buildSha),"missing canonical build SHA");
  stop(rows.some(x=>x.name==="APPBASIS_BASE_URL"&&x.type==="plain_text"&&x.value===hash(target.url)),"canonical Worker URL binding differs");
  const hyper=rows.filter(x=>x.type==="hyperdrive");
  stop(["HYPERDRIVE","SECURITY_LOG_HYPERDRIVE"].every(n=>hyper.some(x=>x.name===n))&&hyper.length<=4&&
    Array.isArray(origins)&&origins.length===hyper.length,"required database binding missing");
  const mapped=hyper.map((h,i)=>({binding:h.name,...origin(origins[i],h.value)}));
  const vars=rows.filter(x=>x.name!=="APPBASIS_BUILD_SHA");
  const app=mapped.find(x=>x.binding==="HYPERDRIVE"),audit=mapped.find(x=>x.binding==="SECURITY_LOG_HYPERDRIVE");
  stop(app.host===audit.host&&app.database===audit.database&&app.user!==audit.user,"application/audit role or database mismatch");
  return {target,traffic,buildSha:build.buildSha,configSha256:hash(vars),origins:mapped};
}
function snapshot(accountId,stage,production,canary){
  stop(match(ID,accountId)&&stage.name===WORKERS[0]&&production.name===WORKERS[1],"wrong account or Worker target");
  const s=worker(stage),p=worker(production),all=[...s.origins,...p.origins];
  stop(s.traffic.version!==p.traffic.version&&new Set(all.map(x=>x.id)).size===all.length,"shared Worker version or Hyperdrive");
  stop(s.origins.every(x=>p.origins.every(y=>x.host!==y.host)),"Stage/Production origin alias");
  stop(canary?.kind==="ulc-linz-k04-canonical"&&canary.gitSha===p.buildSha,"production canary mismatch");
  // The target hash deliberately includes both environment boundaries plus
  // every observed Hyperdrive identity and origin, not live version IDs.
  const targetSha256=hash({format:"ulc-release-provider-target-v1",accountId,stage:{...s.target,origins:s.origins},production:{...p.target,origins:p.origins}});
  const runtimeConfigSha256=hash({format:"ulc-release-provider-runtime-v1",productionConfigSha256:p.configSha256});
  const {host,port,database}=p.origins.find(o=>o.binding==="HYPERDRIVE");
  const productionDatabaseSha256=hash({format:"ulc-release-database-target-v1",host,port,database});
  return {targetSha256,runtimeConfigSha256,productionDatabaseSha256,stageVersion:s.traffic.version,productionVersion:p.traffic.version,
    stageDeploymentId:s.traffic.deploymentId,productionDeploymentId:p.traffic.deploymentId,
    stageBuildSha:s.buildSha,productionBuildSha:p.buildSha,stageConfigSha256:s.configSha256};
}
function compare({accountId,first,second,baseline}){
  stop(match(SHA,baseline?.sourceSha)&&match(UUID,baseline.activeWorkerVersion)&&
    match(DIGEST,baseline.targetSha256)&&match(DIGEST,baseline.runtimeConfigSha256),"invalid baseline identity");
  const a=snapshot(accountId,first.stage,first.production,first.canary),b=snapshot(accountId,second.stage,second.production,second.canary);
  stop(equal(a,b),"live observation changed between reads");
  stop(a.productionVersion===baseline.activeWorkerVersion&&a.productionBuildSha===baseline.sourceSha&&
    a.targetSha256===baseline.targetSha256&&a.runtimeConfigSha256===baseline.runtimeConfigSha256,"signed baseline identity differs");
  return a;
}
function compareBootstrap({accountId,first,second,anchor}){
  stop(match(SHA,anchor?.sourceSha)&&match(UUID,anchor.activeWorkerVersion)&&match(DIGEST,anchor.databaseTargetSha256),"invalid independent bootstrap identity");
  const a=snapshot(accountId,first.stage,first.production,first.canary),b=snapshot(accountId,second.stage,second.production,second.canary);
  stop(equal(a,b),"live observation changed between reads");
  stop(a.productionVersion===anchor.activeWorkerVersion&&a.productionBuildSha===anchor.sourceSha&&a.productionDatabaseSha256===anchor.databaseTargetSha256,"independent bootstrap identity differs");
  return a;
}
export function inspectReleaseBootstrapTarget(input){
  return freeze({...compareBootstrap(input),providerReadPerformed:false,referenceValuesApproved:false,baselineAuthenticated:false,allowsRelease:false,deploymentAuthorized:false});
}
// Pure diagnostics: no caller-supplied fixture can acquire authenticated status.
export function inspectReleaseLiveTarget(input){return freeze({...compare(input),providerReadPerformed:false,baselineAuthenticated:false,allowsRelease:false,deploymentAuthorized:false});}
// Pure fingerprint bootstrap helper. Not an authenticated receipt or live proof.
export function inspectReleaseTargetFingerprint({accountId,stage,production,canary}){
  return freeze({...snapshot(accountId,stage,production,canary),providerReadPerformed:false,allowsRelease:false,deploymentAuthorized:false});
}
async function readJson(url,token){
  try{
    const r=await fetch(url,{method:"GET",redirect:"error",signal:AbortSignal.timeout(15000),headers:{Accept:"application/json","Cache-Control":"no-cache",...(token?{Authorization:"Bearer "+token}:{})}});
    stop(r.ok&&r.body,"GET failed");
    const reader=r.body.getReader(),chunks=[];let size=0;
    try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;stop(size<=2*1024*1024,"oversized GET response");chunks.push(value);}}
    finally{await reader.cancel();}
    return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(Buffer.concat(chunks)));
  }catch{throw Error("ULC live target STOP: bounded read-only GET failed");}
}
/** Real fixed-host GETs; no configurable URLs, callbacks, status or clock.
 * A protected controller must authenticate the baseline separately.
 */
async function observe({accountId,apiToken,baseline,anchor},database){
  stop(match(ID,accountId)&&typeof apiToken==="string"&&apiToken.length>=20&&apiToken.length<=4096,"invalid protected provider credentials");
  const boot=anchor!==undefined,expected=structuredClone(boot?anchor:baseline),started=Date.now();
  const compareReads=(first,second)=>boot?compareBootstrap({accountId,first,second,anchor:expected}):compare({accountId,first,second,baseline:expected});
  const get=path=>readJson(ORIGIN+accountId+path,apiToken);
  async function observeWorker(name){
    const [worker,deployment]=await Promise.all([get("/workers/workers/"+name),get("/workers/scripts/"+name+"/deployments")]);
    ingress(worker,name);const {version:id}=active(deployment);
    const version=await get("/workers/scripts/"+name+"/versions/"+id);
    const rows=bindings(version,id).filter(x=>x.type==="hyperdrive");
    stop(rows.length>=2&&rows.length<=4,"Hyperdrive GET budget exceeded");
    const origins=await Promise.all(rows.map(x=>get("/hyperdrive/configs/"+x.value)));
    return {name,worker,deployment,version,origins};
  }
  async function read(){
    const [stage,production,canary]=await Promise.all([observeWorker(WORKERS[0]),observeWorker(WORKERS[1]),readJson("https://"+WORKERS[1]+HOST+"/api/health/canonical-build")]);
    return {stage,production,canary};
  }
  const first=await read();
  const initial=compareReads(first,first);
  const dbProof=database?(boot?observeReleaseBootstrapDatabase({connection:database.connection,anchor:expected,provider:{...initial,providerReadPerformed:true}}):observeReleaseLiveDatabase({connection:database.connection,baseline:expected,provider:{...initial,providerReadPerformed:true},aclTrust:database.aclTrust})):null;
  const second=await read(),observedAt=Date.now();
  stop(observedAt>=started&&observedAt-started<=(database?270000:90000),"observation window exceeded");
  const proof=compareReads(first,second);
  if(boot)return freeze({format:"ulc-release-bootstrap-v1",provider:{...proof,observedAt:new Date(observedAt).toISOString(),providerReadPerformed:true},database:dbProof,referenceValuesApproved:false,baselineAuthenticated:false,allowsRelease:false,deploymentAuthorized:false});
  const report={format:"ulc-release-live-target-v1",...proof,observedAt:new Date(observedAt).toISOString(),providerReadPerformed:true,baselineAuthenticated:false,allowsRelease:false,deploymentAuthorized:false};
  const provider=freeze({...report,evidenceSha256:hash(report)});
  return database?freeze({provider,database:dbProof,allowsRelease:false,deploymentAuthorized:false}):provider;
}
export function observeReleaseLiveTarget({accountId,apiToken,baseline}){return observe({accountId,apiToken,baseline},null);}
/** Fixed real database observation between the two provider reads; no callback. */
export function observeReleaseLiveTargetAndDatabase({accountId,apiToken,baseline,connection,aclTrust}){
  return observe({accountId,apiToken,baseline},structuredClone({connection,aclTrust}));
}

export function observeReleaseBootstrap({accountId,apiToken,anchor,connection}){
  stop(anchor!==undefined,"missing bootstrap anchor");
  return observe({accountId,apiToken,anchor},structuredClone({connection}));
}
