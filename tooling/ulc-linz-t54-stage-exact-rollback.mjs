/**
 * T54 incident: exact-version Stage-only rollback to signed T52.
 * Only one Cloudflare POST changes Stage 100% traffic. No Worker upload, SQL,
 * secrets, role changes, GitHub evidence writes or Production mutations.
 */
import {readEffectiveStageReleaseRecord} from "./ulc-linz-t52-stage-provenance.mjs";
import {readLatestT54StageEvidence} from "./ulc-linz-t54-stage-provenance.mjs";
import {verifyGreenMainCI} from "./ulc-linz-release-provenance.mjs";
const STAGE="appbasis-ulc-linz",PROD="appbasis-ulc-linz-production";
const STAGE_URL="https://appbasis-ulc-linz.martin-irrgeher.workers.dev";
const PROD_URL="https://appbasis-ulc-linz-production.martin-irrgeher.workers.dev";
export const T52_VERSION="29f54795-715b-454d-87d5-1a93a87515d9";
export const T54_BROKEN_VERSION="5e7511db-6ca3-4c0c-ae46-7da381264497";
export const T54_FAILED_SHA="0ac1598514bde155cfd41412808205a447a1709b";
const T54_FAILED_RUN=48171119307;
const T52_EVIDENCE_ID=8390005163;
const WORKFLOW="ulc-linz-t54-stage-exact-rollback.yml";
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const SHA=/^[a-f0-9]{40}$/;
const STOP=why=>{throw Error("T54 STAGE ROLLBACK STOP: "+why);};
const must=(condition,why)=>{if(!condition)STOP(why);};
const getEnv=name=>{
  const value=process.env[name];
  must(typeof value==="string"&&value.length>0,"missing "+name);
  return value;
};
export function guardOperator(e){
  must(e.GITHUB_REPOSITORY==="martinirrgeher-cloud/appbasis"&&
    e.GITHUB_REF==="refs/heads/main"&&
    e.GITHUB_EVENT_NAME==="workflow_dispatch"&&
    e.GITHUB_RUN_ATTEMPT==="1"&&SHA.test(e.GITHUB_SHA||"")&&
    e.GITHUB_WORKFLOW_REF?.includes("/"+WORKFLOW+"@refs/heads/main"),
    "must be an explicitly started first-attempt, exact main Stage rollback");
  return true;
}
export function rollbackPayload(){
  return {strategy:"percentage",
    versions:[{version_id:T52_VERSION,percentage:100}]};
}
export function trafficVersion(response){
  const vs=response?.result?.deployments?.[0]?.versions;
  must(response?.success===true&&Array.isArray(vs)&&vs.length===1&&
    vs[0].percentage===100&&UUID.test(vs[0].version_id||""),
    "Worker does not have exactly one 100 percent traffic version");
  return vs[0].version_id;
}
export function bindings(response){
  const b=response?.result?.resources?.bindings;
  must(response?.success===true&&Array.isArray(b),"version metadata incomplete");
  const names=new Set();
  return b.map(x=>{
    must(typeof x?.name==="string"&&!names.has(x.name)&&
      typeof x.type==="string","duplicate/invalid Worker bindings");
    names.add(x.name);
    return {
      name:x.name,type:x.type,
      id:x.type==="hyperdrive"?x.id:null,
      text:x.type==="plain_text"&&x.name!=="APPBASIS_BUILD_SHA"?x.text:null,
    };
  }).sort((a,b)=>a.name.localeCompare(b.name));
}
function workerIdentity(response,name){
  const x=response?.result;
  must(response?.success===true&&x?.name===name&&
    x.subdomain?.enabled===true&&x.subdomain?.previews_enabled===false&&
    Array.isArray(x.references?.domains)&&x.references.domains.length===0,
    "Worker domain/subdomain identity drift "+name);
}
function workerBuild(response,sha){
  const b=response?.result?.resources?.bindings;
  must(response?.success===true&&Array.isArray(b)&&
    b.filter(x=>x.name==="APPBASIS_BUILD_SHA"&&x.type==="plain_text"&&
      x.text===sha).length===1,
    "Worker build sha differs from signed source");
}
export function verifyFailedRun(run,jobs){
  must(run?.id===T54_FAILED_RUN&&run.head_sha===T54_FAILED_SHA&&
    run.event==="workflow_dispatch"&&run.head_branch==="main"&&
    run.run_attempt===1&&run.status==="completed"&&
    run.conclusion==="failure"&&
    run.path===".github/workflows/ulc-linz-t54-stage-only-release.yml",
    "T54 failure run identity changed");
  must(jobs?.total_count===1&&Array.isArray(jobs.jobs)&&
    jobs.jobs.length===1,"T54 failure run contains other jobs");
  const job=jobs.jobs[0];
  const required=[
    ["T54 Stage-only source integrity and signed T52 provenance tests OFFLINE","success"],
    ["T54 Stage-only signed T52-live and Stage DELETE privilege preflight READ ONLY","success"],
    ["T54 full-worker build, module regression tests and Wrangler DRY-RUN OFFLINE","success"],
    ["T54 deploy to TESTVERSION ONLY; verify live feature and unchanged Production","failure"],
    ["Record separate signed T54 Stage-only success; Production release ledger untouched","skipped"],
  ];
  must(job.run_id===T54_FAILED_RUN&&job.name==="t54-testversion-only"&&
    job.status==="completed"&&job.conclusion==="failure"&&
    Array.isArray(job.steps)&&required.every(([name,result])=>
      job.steps.filter(x=>x.name===name&&x.status==="completed"&&
        x.conclusion===result).length===1),
    "T54 incident did not fail after upload as reviewed");
  return true;
}
export function verifyT52Evidence(e){
  must(e?.schemaTables===70&&e.stageEvidenceId===T52_EVIDENCE_ID&&
    e.stageVersion===T52_VERSION&&
    e.candidateRevision==="ulc-t52-individual-sets-stage-20261208"&&
    SHA.test(e.stageBuildSha||"")&&UUID.test(e.productionVersion||"")&&
    e.productionVersion!==T52_VERSION&&
    e.productionVersion!==T54_BROKEN_VERSION,
    "signed T52 evidence does not confirm the exact old Worker");
  return true;
}
function makeClient(request=fetch){
  const account=getEnv("CLOUDFLARE_ACCOUNT_ID");
  const cfToken=getEnv("CLOUDFLARE_API_TOKEN");
  const ghToken=getEnv("GH_TOKEN");
  must(/^[0-9a-f]{32}$/.test(account),"Cloudflare account scope invalid");
  const base="https://api.cloudflare.com/client/v4/accounts/"+account;
  async function get(url,token){
    const r=await request(url,{method:"GET",redirect:"manual",
      headers:{Authorization:"Bearer "+token,Accept:"application/json"},
      signal:AbortSignal.timeout(30000)});
    must(r?.ok===true,"provider status GET "+r?.status);
    return r.json();
  }
  return {
    gh:p=>get("https://api.github.com/repos/martinirrgeher-cloud/appbasis"+p,ghToken),
    cf:p=>get(base+p,cfToken),
    async writeStageRollback(){
      const r=await request(base+"/workers/scripts/"+STAGE+"/deployments",{
        method:"POST",redirect:"manual",
        headers:{Authorization:"Bearer "+cfToken,Accept:"application/json",
          "Content-Type":"application/json"},
        body:JSON.stringify(rollbackPayload()),
        signal:AbortSignal.timeout(30000),
      });
      must(r?.ok===true,"single Stage rollback HTTP "+r?.status+"; DO NOT RETRY");
      const data=await r.json();
      must(data?.success===true,
        "single Stage rollback API failed; DO NOT RETRY");
    },
  };
}
async function checkMain(c){
  const b=await c.gh("/branches/main");
  must(b?.commit?.sha===getEnv("GITHUB_SHA"),"main advanced; no rollback");
}
const traffic=(c,name)=>c.cf("/workers/scripts/"+name+"/deployments").then(trafficVersion);
const version=(c,name,id)=>c.cf("/workers/scripts/"+name+"/versions/"+id);
async function http(url,{request=fetch,readBody=false}={}){
  const r=await request(url,{method:"GET",redirect:"manual",
    headers:{"Cache-Control":"no-cache"},
    signal:AbortSignal.timeout(30000)});
  return {status:r.status,text:readBody&&r.ok?await r.text():""};
}
async function probe(origin,mode,request=fetch){
  const health=await http(origin+"/api/health",{request});
  must(health.status===200,"health endpoint down "+mode);
  const a=await http(origin+"/app.js",{request,readBody:true});
  must(a.status===200,"public UI script down "+mode);
  if(mode==="before"){
    must(a.text.includes("T52_INDIVIDUAL_TRAINING_SETS_V1")&&
      a.text.includes("data-exercise-options-edit-unit-submit")&&
      a.text.includes("data-exercise-options-delete"),
      "actual Stage UI is not broken T54 candidate");
  }
  if(mode==="after"){
    must(a.text.includes("T52_INDIVIDUAL_TRAINING_SETS_V1")&&
      a.text.includes("ULC_LINZ_CANDIDATE_REVISION:ulc-t52-individual-sets-stage-20261208")&&
      !a.text.includes("data-exercise-options-edit-unit-submit")&&
      !a.text.includes("data-exercise-options-delete"),
      "T52-only Stage UI not restored");
  }
  for(const ep of ["/api/modules/exercise-catalog/options",
    "/api/modules/training-plans","/api/modules/training-documentation"]){
    const x=await http(origin+ep,{request});
    if(mode!=="before")
      must([401,403].includes(x.status),
        "protected "+mode+" API unhealthy "+ep+" HTTP "+x.status);
  }
  return true;
}
export async function inspect({request=fetch}={}){
  guardOperator(process.env);
  const c=makeClient(request);
  await checkMain(c);
  await verifyGreenMainCI({repo:getEnv("GITHUB_REPOSITORY"),
    sha:getEnv("GITHUB_SHA"),token:getEnv("GH_TOKEN"),request});
  const e=await readEffectiveStageReleaseRecord({
    repo:getEnv("GITHUB_REPOSITORY"),sha:getEnv("GITHUB_SHA"),
    token:getEnv("GH_TOKEN"),request});
  verifyT52Evidence(e);
  must((await readLatestT54StageEvidence({
    repo:getEnv("GITHUB_REPOSITORY"),sha:getEnv("GITHUB_SHA"),
    token:getEnv("GH_TOKEN"),request}))===null,
    "signed T54 evidence already exists; no rollback");
  const [run,jobs,stageWorker,prodWorker,stage,production,oldRaw,badRaw]=
    await Promise.all([
      c.gh("/actions/runs/"+T54_FAILED_RUN),
      c.gh("/actions/runs/"+T54_FAILED_RUN+"/jobs?per_page=100&page=1"),
      c.cf("/workers/workers/"+STAGE),
      c.cf("/workers/workers/"+PROD),
      traffic(c,STAGE),traffic(c,PROD),
      version(c,STAGE,T52_VERSION),version(c,STAGE,T54_BROKEN_VERSION),
    ]);
  verifyFailedRun(run,jobs);
  workerIdentity(stageWorker,STAGE);
  workerIdentity(prodWorker,PROD);
  must(stage===T54_BROKEN_VERSION&&production===e.productionVersion,
    "exact broken Stage @100% or signed Production baseline differs");
  workerBuild(oldRaw,e.stageBuildSha);
  workerBuild(badRaw,T54_FAILED_SHA);
  const before=bindings(badRaw);
  must(JSON.stringify(before)===JSON.stringify(bindings(oldRaw)),
    "T52 and T54 Worker secret/auth/Hyperdrive bindings differ");
  must(before.some(x=>x.name==="BETTER_AUTH_SECRET"&&x.type==="secret_text")&&
    before.some(x=>x.name==="APPBASIS_RUNTIME_ENVIRONMENT"&&
      x.text==="generated-preview-ulc-linz")&&
    before.some(x=>x.name==="APPBASIS_BASE_URL"&&x.text===STAGE_URL)&&
    before.some(x=>x.name==="HYPERDRIVE"&&x.type==="hyperdrive")&&
    before.some(x=>x.name==="SECURITY_LOG_HYPERDRIVE"&&x.type==="hyperdrive"),
    "Stage auth/Hyperdrive/Worker configuration drift");
  await probe(STAGE_URL,"before",request);
  await probe(PROD_URL,"production",request);
  return {c,e,production,request};
}
export async function applyRollback({request=fetch}={}){
  const {c,e,production}=await inspect({request});
  // Repeat volatile checks just before the ONLY mutation.
  await checkMain(c);
  must(await traffic(c,STAGE)===T54_BROKEN_VERSION&&
    await traffic(c,PROD)===production,"traffic changed during rollback");
  workerBuild(await version(c,STAGE,T52_VERSION),e.stageBuildSha);
  // Exactly one write. Never retry even if the response is ambiguous.
  await c.writeStageRollback();
  let restored=false;
  for(let n=0;n<16;n++){
    if(await traffic(c,STAGE)===T52_VERSION){restored=true;break;}
    await new Promise(resolve=>setTimeout(resolve,2000));
  }
  must(restored,"old Stage 100% version not observed; DO NOT RETRY");
  must(await traffic(c,PROD)===production,"Production changed unexpectedly");
  let healthy=false;
  for(let n=0;n<16;n++){
    try{await probe(STAGE_URL,"after",request);healthy=true;break;}
    catch(error){
      if(n===15)throw error;
      await new Promise(resolve=>setTimeout(resolve,2000));
    }
  }
  must(healthy,"Stage T52 auth not restored; no success claim");
  await probe(PROD_URL,"production",request);
  await checkMain(c);
  console.log("T54 STAGE EXACT ROLLBACK PASS: T52="+T52_VERSION+
    " @100%; Stage protected APIs 401/403; Production preserved;"+
    " no Worker upload, SQL, secrets, or role change");
}
if(process.argv[1]&&import.meta.url===new URL("file://"+process.argv[1]).href){
  if(process.argv[2]==="preflight"){
    await inspect();
    console.log("T54 EXACT STAGE ROLLBACK PREFLIGHT PASS (READ ONLY)");
  }else if(process.argv[2]==="apply")await applyRollback();
  else STOP("invalid mode");
}
