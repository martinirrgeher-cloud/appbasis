// AP9: GitHub GET-only evidence monitor. No database or R2 credentials.
// This verifies the age of an actual previously uploaded backup, not current
// object availability, a guaranteed RPO, or a successful restore.
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
import {verifyT41EncryptedBackupJobs} from "./ulc-linz-t41-production-evidence.mjs";
const HOUR=3600000;
const ROOT="https://api.github.com/repos/martinirrgeher-cloud/appbasis";
export async function inspectBackupFreshness({read,now=Date.now()}={}){
 if(typeof read!=="function"||!Number.isFinite(now))throw Error("K2 evidence input invalid");
 const data=await read("/actions/workflows/ulc-linz-k2-encrypted-backup.yml/runs?branch=main&status=completed&per_page=20");
 if(!Array.isArray(data?.workflow_runs))throw Error("K2 backup history unavailable");
 const candidates=data.workflow_runs.filter(r=>Number.isSafeInteger(r.id)&&r.id>0&&
  r.status==="completed"&&r.conclusion==="success"&&r.run_attempt===1&&
  now-Date.parse(r.created_at)>=0&&now-Date.parse(r.created_at)<=48*HOUR)
  .sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at));
 for(const run of candidates){
  const jobs=await read("/actions/runs/"+run.id+"/jobs?per_page=100&page=1");
  try{verifyT41EncryptedBackupJobs({run,jobs,now});}catch{continue;}
  const ageHours=(now-Date.parse(run.created_at))/HOUR;
  return {status:ageHours>26?"WARNING":"PASS",ageHours:Math.round(ageHours*10)/10,runId:run.id};
 }
 return {status:"CRITICAL",ageHours:null,runId:null};
}
async function main(){
 const token=process.env.GH_TOKEN;
 if(process.env.GITHUB_REPOSITORY!=="martinirrgeher-cloud/appbasis"||!token)
  throw Error("K2 monitor repository or read credential unavailable");
 const read=async path=>{
  const response=await fetch(ROOT+path,{method:"GET",redirect:"manual",
   headers:{Authorization:"Bearer "+token,Accept:"application/vnd.github+json"},
   signal:AbortSignal.timeout(30000)});
  if(!response.ok)throw Error("K2 GitHub evidence read failed");
  return response.json();
 };
 const result=await inspectBackupFreshness({read});
 console.log("ULC K2 backup upload evidence: "+JSON.stringify(result));
 if(result.status!=="PASS"){
  console.error("::error title=ULC backup evidence "+result.status+"::Latest proven upload older than 26h or unavailable within 48h");
  process.exitCode=1;
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)
 main().catch(()=>{console.error("ULC K2 backup evidence unavailable");process.exitCode=1;});
