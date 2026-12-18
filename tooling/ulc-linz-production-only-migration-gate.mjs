/** CI-only migration readiness gate: GitHub GET and disposable PostgreSQL.
 * No cloud credentials, provider operations, database GO or production HTTP/ACL readback.
 */
import {createHash} from "node:crypto";
import {spawnSync,execFileSync} from "node:child_process";
import {appendFileSync,mkdtempSync,readFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {assertPreviousProductionReceipt,PERMANENT_EVIDENCE} from "./ulc-linz-production-only-contract.mjs";
const ROOT=fileURLToPath(new URL("../",import.meta.url));
const REPO="martinirrgeher-cloud/appbasis";
const SHA=/^[a-f0-9]{40}$/;
const MANIFEST="apps/ulc-linz/appbasis.database.json";
const MIGRATION=/^apps\/ulc-linz\/migrations\/[0-9]{4}_[a-z0-9_]+\.sql$/;
const OVERLAYS=["tooling/ulc-linz-t29-exercise-options-migration.sql",
  "apps/ulc-linz/proposals/t54/migrations/option-delete-privilege.sql"];
const must=(ok,why)=>{if(!ok)throw Error("AP10 MIGRATION READINESS STOP: "+why);};
const hash=s=>createHash("sha256").update(s).digest("hex");
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const git=(...args)=>execFileSync("git",args,{cwd:ROOT,encoding:"utf8",maxBuffer:8*1024*1024,
  stdio:["ignore","pipe","pipe"]});
const text=(sha,path)=>{must(SHA.test(sha)&&typeof path==="string"&&/^[a-zA-Z0-9_./-]+$/.test(path)&&
  !path.includes("..")&&!path.startsWith("/"),"invalid immutable Git locator");
  return git("show",sha+":"+path);};
export const touchesMigration=paths=>paths.some(p=>p===MANIFEST||OVERLAYS.includes(p)||
  /^apps\/ulc-linz\/migrations\//.test(p)||
  /^packages\/(?:identity\/drizzle|permissions\/migrations)\//.test(p)||
  /^modules\/(?:athletes|exercise-catalog|training-blocks|training-documentation|training-plans)\/migrations\//.test(p));
export function planMigrationReadiness({previousSource,candidateSource,oldManifest,targetManifest,readText}={}){
  must(SHA.test(previousSource||"")&&SHA.test(candidateSource||"")&&previousSource!==candidateSource&&
    oldManifest?.application==="ulc-linz"&&targetManifest?.application==="ulc-linz"&&
    oldManifest.manifestVersion===1&&targetManifest.manifestVersion===1&&
    oldManifest.dialect==="postgresql"&&targetManifest.dialect==="postgresql"&&
    Array.isArray(oldManifest.owners)&&oldManifest.owners.length>0&&
    Array.isArray(targetManifest.owners)&&targetManifest.owners.length===oldManifest.owners.length&&
    typeof readText==="function","missing signed source or canonical manifests");
  let migrationPath,fromVersion,toVersion;
  for(let i=0;i<oldManifest.owners.length;i++){
    const a=oldManifest.owners[i],b=targetManifest.owners[i];
    must(a?.id===b?.id&&a.root===b.root&&Number.isSafeInteger(a.schemaVersion)&&
      Number.isSafeInteger(b.schemaVersion)&&Array.isArray(a.migrations)&&Array.isArray(b.migrations)&&
      a.migrations.length===a.schemaVersion&&b.migrations.length===b.schemaVersion&&
      same(a.migrations,b.migrations.slice(0,a.migrations.length)),"owner identity/order or previous migration history changed");
    const rest=x=>Object.fromEntries(Object.entries(x).filter(([k])=>k!=="schemaVersion"&&k!=="migrations"));
    must(same(rest(a),rest(b)),"owner metadata changed");
    for(const path of a.migrations)
      must(readText(previousSource,path)===readText(candidateSource,path),"previous migration bytes changed: "+path);
    if(a.schemaVersion!==b.schemaVersion){
      must(a.id==="ulc-linz-lifecycle"&&a.root==="apps/ulc-linz"&&migrationPath===undefined&&
        b.schemaVersion===a.schemaVersion+1&&MIGRATION.test(b.migrations.at(-1)||""),
        "only one next ULC lifecycle migration is supported; separate reviewed rehearsal required");
      migrationPath=b.migrations.at(-1);fromVersion=a.schemaVersion;toVersion=b.schemaVersion;
    }
  }
  must(migrationPath!==undefined,"no single new canonical migration; do not infer compatibility");
  for(const path of OVERLAYS)must(readText(previousSource,path)===readText(candidateSource,path),"production overlay changed");
  const sourceDigest=(sha,m)=>hash(JSON.stringify({manifest:m,files:[...m.owners.flatMap(o=>o.migrations),...OVERLAYS]
    .map(path=>[path,hash(readText(sha,path))])}));
  return {previousSource,candidateSource,migrationPath,fromVersion,toVersion,
    migrationSha256:hash(readText(candidateSource,migrationPath)),
    oldSchemaSourceSha256:sourceDigest(previousSource,oldManifest),
    targetSchemaSourceSha256:sourceDigest(candidateSource,targetManifest)};
}
export function verifyReadinessReport(report){
  const cases=Array.isArray(report?.testResults)?report.testResults.flatMap(x=>
    Array.isArray(x.assertionResults)?x.assertionResults:[]):[];
  const passed=cases.filter(x=>x.status==="passed");
  must(report?.success===true&&report.numPassedTests===1&&report.numFailedTests===0&&
    passed.length===1&&passed[0].title==="AP10 candidate migration readiness gate"&&
    !cases.some(x=>x.status==="failed"),"actual selected candidate test did not pass (skip is not PASS)");
  return true;
}
async function run(){
  const {GITHUB_REPOSITORY:repo,GITHUB_EVENT_NAME:event,EVENT_BASE_SHA:base,EVENT_HEAD_SHA:head,GH_TOKEN:token}=process.env;
  must(repo===REPO&&["pull_request","push"].includes(event)&&SHA.test(base||"")&&SHA.test(head||"")&&
    git("rev-parse","HEAD").trim()===head,"CI exact source identity missing");
  const changed=git("diff","--name-only","--no-renames","-z",base,head,"--").split("\0").filter(Boolean);
  if(!touchesMigration(changed)){console.log("AP10 migration readiness: no schema-source changes");return;}
  must(git("merge-base","--all",base,head).trim()===base&&typeof token==="string"&&token.length>0,
    "schema candidate requires current ancestor and read-only GitHub token");
  const get=async path=>{
    const response=await fetch("https://api.github.com/repos/"+REPO+path,{
      headers:{Authorization:"Bearer "+token,Accept:"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28"},
      redirect:"error",signal:AbortSignal.timeout(30000)});
    must(response.ok,"GitHub read-only evidence HTTP "+response.status);return response.json();
  };
  const receipts=await get("/deployments?environment="+encodeURIComponent(PERMANENT_EVIDENCE)+"&per_page=1&page=1");
  must(Array.isArray(receipts)&&receipts.length===1,"latest signed Worker receipt missing");
  const raw=receipts[0],payload=typeof raw.payload==="string"?JSON.parse(raw.payload):raw.payload;
  const receipt={...raw,payload};
  const previous=receipt.sha,runId=payload?.runId,id=receipt.id;
  must(SHA.test(previous||"")&&Number.isSafeInteger(runId)&&runId>0&&Number.isSafeInteger(id)&&id>0&&
    git("merge-base","--all",previous,head).trim()===previous,"last live signed source is not an ancestor");
  const [statuses,run,jobs]=await Promise.all([get("/deployments/"+id+"/statuses?per_page=100"),
    get("/actions/runs/"+runId),get("/actions/runs/"+runId+"/jobs?per_page=100&page=1")]);
  assertPreviousProductionReceipt({plan:{baseline:{sourceSha:previous,productionVersion:payload.productionVersion,
    deploymentReceiptId:id,runId,environment:PERMANENT_EVIDENCE}},receipt,statuses,run,jobs});
  const oldManifest=JSON.parse(text(previous,MANIFEST)),targetManifest=JSON.parse(text(head,MANIFEST));
  const plan=planMigrationReadiness({previousSource:previous,candidateSource:head,oldManifest,targetManifest,readText:text});
  // Refuse unregistered migration inputs, including a separate migration on
  // a different owner. Do not equate this narrow lane with full compatibility.
  must(changed.filter(p=>touchesMigration([p])).every(p=>p===MANIFEST||p===plan.migrationPath),
    "additional schema inputs changed; separate exact reviewed rehearsal needed");
  const local=new URL(process.env.DATABASE_URL||"");
  must(["postgres:","postgresql:"].includes(local.protocol)&&["localhost","127.0.0.1"].includes(local.hostname)&&
    local.port==="5432"&&local.username==="postgres"&&local.pathname==="/appbasis_identity_e2e",
    "refusing non-disposable database");
  git("diff","--quiet","HEAD","--");
  const dir=mkdtempSync(join(tmpdir(),"ulc-ap10-ci-"));
  const reportFile=join(dir,"readiness.json");
  let reportSha256,readinessProjection;
  try {
    const child=spawnSync("pnpm",["--filter","@appbasis/app-ulc-linz","exec","vitest","run","--maxWorkers=1",
      "./test/p4-three-protected-modules-real-role.postgres.e2e.test.ts","-t","AP10 candidate migration readiness gate",
      "--reporter=json","--outputFile="+reportFile],{
      cwd:ROOT,stdio:"inherit",timeout:420000,env:{...process.env,GH_TOKEN:"",GITHUB_TOKEN:"",
        AP10_V24_READINESS_REHEARSAL:"0",AP10_MIGRATION_BASE_SHA:previous,AP10_MIGRATION_SQL_PATH:plan.migrationPath}});
    must(!child.error&&child.status===0,"old or new Worker readiness/HTTP admission failed; Worker-first bridge before DB GO");
    const reportBytes=readFileSync(reportFile);
    const report=JSON.parse(reportBytes.toString("utf8"));
    verifyReadinessReport(report);
    reportSha256=hash(reportBytes);
    const passed=report.testResults.flatMap(r=>r.assertionResults??[]).find(c=>c.status==="passed");
    // Publish only the validated synthetic test projection, not the raw reporter output.
    readinessProjection=JSON.stringify({title:passed.title,status:passed.status,numPassedTests:report.numPassedTests,
      numFailedTests:report.numFailedTests,readinessReportSha256:reportSha256});
  } finally {rmSync(dir,{recursive:true,force:true});}
  git("diff","--quiet","HEAD","--");
  const [latest,latestStatuses]=await Promise.all([
    get("/deployments?environment="+encodeURIComponent(PERMANENT_EVIDENCE)+"&per_page=1&page=1"),
    get("/deployments/"+id+"/statuses?per_page=100")]);
  must(Array.isArray(latest)&&latest.length===1&&latest[0].id===id&&latest[0].sha===previous&&
    Array.isArray(latestStatuses)&&latestStatuses[0]?.state==="success"&&
    latestStatuses[0]?.creator?.login==="github-actions[bot]","signed receipt drifted during rehearsal");
  const summary="AP10 isolated readiness and authenticated protected HTTP: "+JSON.stringify({...plan,receiptId:id,receiptRunId:runId,readinessReportSha256:reportSha256,readinessProjectionSha256:hash(readinessProjection)})+
    "\nOld/old, old/target, candidate/target and repeated old/target readiness and authenticated protected HTTP PASS; persisted synthetic plans and role denials verified; existing disposable-fixture security metadata unchanged; live binding/readback, reviewed new-object ACLs and separate DB GO mandatory.\n";
  console.log("AP106 CI TEST PROJECTION: "+readinessProjection);
  console.log(summary);
  if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,summary);
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)await run();
