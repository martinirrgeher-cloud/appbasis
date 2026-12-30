/**
 * K03c: strictly offline, provider-free canonical ULC Worker bundle comparison.
 *
 * The checked-out canonical source is built twice, using the existing Stage
 * and Production Wrangler config renderers. Only disposable synthetic binding
 * IDs are used. This is NOT a releasable artifact, provenance proof, runtime
 * database attestation or permission to replace historical release scripts.
 *
 * CLI: node tooling/ulc-linz-k03c-canonical-offline-build.mjs verify
 */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {mkdtemp,mkdir,readFile,readdir,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {renderK04CanonicalWorkerConfigs} from "./ulc-linz-k04-canonical-release-adapter.mjs";

const ROOT=resolve(fileURLToPath(new URL("../",import.meta.url)));
const APP=join(ROOT,"apps/ulc-linz");
const REFERENCE=join(ROOT,"apps/reference");
const STAGE="appbasis-ulc-linz";
const PROD="appbasis-ulc-linz-production";
const STAGE_URL="https://appbasis-ulc-linz.martin-irrgeher.workers.dev";
const PROD_URL="https://appbasis-ulc-linz-production.martin-irrgeher.workers.dev";
const ENTRY="./worker/canonical-protected.ts";
const SHA=/^[a-f0-9]{40}$/;
const SYNTHETIC=Object.freeze({
  stageApp:"00000000-0000-4000-8000-000000000001",
  stageAudit:"00000000-0000-4000-8000-000000000002",
  prodApp:"00000000-0000-4000-8000-000000000003",
  prodAudit:"00000000-0000-4000-8000-000000000004",
});
const PROHIBITED_ENV=Object.freeze([
  "CLOUDFLARE_API_TOKEN","CLOUDFLARE_ACCOUNT_ID",
  "CLOUDFLARE_API_WRITE_TOKEN","DATABASE_URL","APPBASIS_DATABASE_URL",
  "ULC_LINZ_PRODUCTION_DATABASE_URL",
  "ULC_LINZ_PRODUCTION_MIGRATION_DATABASE_URL",
  "NEON_API_KEY","ULC_LINZ_PRODUCTION_BETTER_AUTH_SECRET",
  "GH_TOKEN","GITHUB_TOKEN",
]);

function stop(message){throw Error("K03c CANONICAL OFFLINE STOP: "+message);}
function must(condition,message){if(!condition)stop(message);}
function shell(cmd,args,cwd,env=process.env){
  const child=spawnSync(cmd,args,{cwd,env,encoding:"utf8",
    maxBuffer:16*1024*1024,timeout:180000,stdio:["ignore","pipe","pipe"]});
  if(child.error||child.status!==0) {
    // Surface compiler errors, but never dump the process environment.
    const reason=(child.stderr||child.stdout||child.error?.message||"").slice(-5000);
    stop(cmd+" offline step failed ("+String(child.status)+"): "+reason);
  }
  return (child.stdout||"")+"\n"+(child.stderr||"");
}
function sourceHead(){
  const output=shell("git",["rev-parse","HEAD"],ROOT).trim();
  must(SHA.test(output),"invalid checked-out commit");
  return output;
}
function status(){return shell("git",["status","--porcelain"],ROOT).trim();}
function noProviderEnvironment(){
  must(process.env.CI==="true"&&process.env.GITHUB_EVENT_NAME==="pull_request"&&
    process.env.GITHUB_REPOSITORY==="martinirrgeher-cloud/appbasis",
    "only independent pull-request CI checkout is permitted");
  const expected=process.env.K03C_EXPECTED_HEAD;
  must(SHA.test(expected||"")&&sourceHead()===expected,
    "checkout must equal the PR head, not an unreviewed synthetic merge");
  for(const name of PROHIBITED_ENV)
    must(!process.env[name],"provider or GitHub credential is forbidden: "+name);
  must(status()==="","working tree must be clean before offline build");
  return expected;
}
function validateConfig(config,kind,sha){
  const stage=kind==="stage";
  must(config&&typeof config==="object"&&!Array.isArray(config),
    "invalid "+kind+" config");
  must(config.name===(stage?STAGE:PROD)&&config.main===ENTRY&&
    config.keep_vars===true&&config.preview_urls===false&&
    // ULC has NO custom Production domain: BOTH workers require workers.dev.
    // The historical 'Production OFF' assumption caused the 12 Dec outage.
    config.workers_dev===true &&
    config.vars?.APPBASIS_BASE_URL===(stage?STAGE_URL:PROD_URL)&&
    config.vars?.APPBASIS_BUILD_SHA===sha,
    kind+" entrypoint, target, URL or immutable marker drift");
  must(config.compatibility_flags?.includes("nodejs_compat")&&
    (stage?config.compatibility_date==="2026-08-14":
      config.compatibility_date==="2026-08-21"),
    kind+" compatibility settings drift");
  const expected=stage
    ?[SYNTHETIC.stageApp,SYNTHETIC.stageAudit]
    :[SYNTHETIC.prodApp,SYNTHETIC.prodAudit];
  must(config.hyperdrive?.length===2 &&
    config.hyperdrive[0]?.binding==="HYPERDRIVE" &&
    config.hyperdrive[1]?.binding==="SECURITY_LOG_HYPERDRIVE" &&
    config.hyperdrive[0]?.id===expected[0]&&
    config.hyperdrive[1]?.id===expected[1],
    kind+" must contain two DISTINCT SYNTHETIC Hyperdrive IDs");
  must(config.r2_buckets===undefined &&
    config.routes===undefined&&config.route===undefined &&
    config.dispatch_namespaces===undefined &&
    config.durable_objects===undefined &&
    config.env===undefined &&
    config.unsafe===undefined,
    kind+" unexpectedly declares media, routes or other resources");
  if(stage){
    must(config.vars?.APPBASIS_RUNTIME_ENVIRONMENT==="generated-preview-ulc-linz"&&
      config.vars?.APPBASIS_REGISTRATION_CALENDAR_V17==="t19-stage-protected"&&
      config.vars?.APPBASIS_ULC_PILOT_TRAINING_WRITE_GUARD==="disabled",
      "stage security and calendar markers drift");
  }else{
    must(config.vars?.APPBASIS_RUNTIME_ENVIRONMENT===undefined &&
      config.vars?.APPBASIS_REGISTRATION_CALENDAR_V17===undefined,
      "stage-only runtime flags must not enter production");
  }
  // Existing release paths explicitly omit metadata-only "secrets" before
  // invoking Wrangler. Never synthesize a value for BETTER_AUTH_SECRET.
  const safe={...config};
  delete safe.secrets;
  must(!JSON.stringify(safe).includes("BETTER_AUTH_SECRET"),
    "worker secrets must NOT be supplied in offline build");
  return safe;
}
async function jsArtifacts(path){
  const found=[];
  async function visit(root,rel){
    const children=await readdir(root,{withFileTypes:true});
    for(const entry of children){
      must(!entry.isSymbolicLink(),"offline artifact includes symlink");
      const next=join(root,entry.name), name=rel?rel+"/"+entry.name:entry.name;
      if(entry.isDirectory())await visit(next,name);
      else if(entry.isFile()&&/\.(?:m?js)$/.test(entry.name)){
        const bytes=await readFile(next);
        found.push({name,bytes:bytes.length,
          sha256:createHash("sha256").update(bytes).digest("hex")});
      }
    }
  }
  await visit(path,"");
  found.sort((a,b)=>a.name.localeCompare(b.name,"en"));
  must(found.length>0&&found.every(x=>x.bytes>1000),
    "Wrangler did not produce substantial JavaScript bundles");
  return found;
}

async function verify(){
  must(process.argv.length===3&&process.argv[2]==="verify",
    "only explicit verify mode exists; no release command is implemented");
  const head=noProviderEnvironment();
  const temp=await mkdtemp(join(tmpdir(),"ulc-k03c-canonical-offline-"));
  const configs=[
    join(APP,"wrangler.k03c-stage.OFFLINE.generated.json"),
    join(APP,"wrangler.k03c-production.OFFLINE.generated.json"),
  ];
  try{
    const pair=renderK04CanonicalWorkerConfigs({
      buildSha:head,
      stageBindings:[
        {name:"HYPERDRIVE",type:"hyperdrive",id:SYNTHETIC.stageApp},
        {name:"SECURITY_LOG_HYPERDRIVE",type:"hyperdrive",id:SYNTHETIC.stageAudit},
        {name:"BETTER_AUTH_SECRET",type:"secret_text"},
        {name:"APPBASIS_BASE_URL",type:"plain_text",text:STAGE_URL},
        {name:"APPBASIS_RUNTIME_ENVIRONMENT",type:"plain_text",
          text:"generated-preview-ulc-linz"},
        {name:"APPBASIS_GENERATED_APP_ID",type:"plain_text",text:"ulc-linz"},
        {name:"APPBASIS_REGISTRATION_CALENDAR_V17",type:"plain_text",
          text:"t19-stage-protected"},
        {name:"APPBASIS_ULC_PILOT_TRAINING_WRITE_GUARD",type:"plain_text",
          text:"disabled"},
      ],
      productionBindings:[
        {name:"HYPERDRIVE",type:"hyperdrive",id:SYNTHETIC.prodApp},
        {name:"SECURITY_LOG_HYPERDRIVE",type:"hyperdrive",id:SYNTHETIC.prodAudit},
        {name:"BETTER_AUTH_SECRET",type:"secret_text"},
        {name:"APPBASIS_BASE_URL",type:"plain_text",text:PROD_URL},
        {name:"APPBASIS_GENERATED_APP_ID",type:"plain_text",text:"ulc-linz"},
      ],
    });
    const stage=validateConfig(pair.stage,"stage",head);
    const prod=validateConfig(pair.production,"production",head);
    for(let i=0;i<configs.length;i++)
      await writeFile(configs[i],JSON.stringify(i===0?stage:prod,null,2)+"\n",
        {flag:"wx",mode:0o600});
    const artifacts=[];
    for(const [index,kind] of ["stage","production"].entries()){
      const output=join(temp,kind);
      await mkdir(output,{recursive:true});
      const args=["exec","wrangler","deploy","--cwd","../ulc-linz",
        "--config",configs[index].split("/").at(-1),
        "--dry-run","--outdir",output,
        "--experimental-provision=false",
        "--experimental-auto-create=false"];
      const cleanEnv={...process.env};
      for(const name of PROHIBITED_ENV)delete cleanEnv[name];
      // Fail-closed: none of these commands contains upload/deploy without
      // the Wrangler --dry-run switch; no real provider ID is present.
      const log=shell("pnpm",args,REFERENCE,cleanEnv);
      must(/dry.run|dry run/i.test(log),
        kind+" Wrangler output did not confirm a dry run");
      artifacts.push(await jsArtifacts(output));
    }
    assert.deepEqual(artifacts[0],artifacts[1],
      "canonical Stage and Production JS bundles differ despite same entrypoint");
    console.log("ULC CANONICAL JS EVIDENCE "+JSON.stringify({head,files:artifacts[1].map(f=>({path:f.name,hash:f.sha256}))}));
    console.log("K03c canonical OFFLINE two-config Wrangler dry-run PASS; "+
      "same JS bundle digests for Stage and Production; "+
      "two synthetic Hyperdrive pairs, no provider credentials, PR "+head.slice(0,12));
  }finally{
    await Promise.all(configs.map(file=>rm(file,{force:true})));
    await rm(temp,{recursive:true,force:true});
    must(status()==="","offline build mutated the checked-out source");
  }
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))
  await verify();
