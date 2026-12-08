import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {inspectOne,diagnose,NON_MUTATING_METHOD}
  from "./ulc-linz-t54-stage-http-diagnostic.mjs";

test("T54 audit never sends credentials, post, or reads protected response bodies",async()=>{
 const requests=[];
 const result=await diagnose({request:async(url,init)=>{
   requests.push({url,init});
   return {
     status:url.endsWith("/api/modules/exercise-catalog/options")?503:401,
     headers:{get:()=>null},
     get body(){throw Error("do not read response body");},
     async text(){throw Error("do not read text");},
     async json(){throw Error("do not read JSON");},
   };
 }});
 assert.equal(result.length,10);
 assert.equal(requests.length,10);
 assert.equal(NON_MUTATING_METHOD,"GET");
 assert.equal(requests.every(x=>x.init.method==="GET"&&
   !x.init.body&&!x.init.headers.Authorization&&
   !x.init.headers.Cookie&&x.init.redirect==="manual"),true);
 assert.equal(result.some(x=>x.serverError),true);
 assert.equal(result.some(x=>x.isAuthorizationDenied),true);
});
test("T54 audit permits only pinned Stage and Production GET destinations",async()=>{
 await assert.rejects(()=>inspectOne({
  base:"https://evil.example",path:"/api/health",
 }),/STOP/);
 await assert.rejects(()=>inspectOne({
  base:"https://appbasis-ulc-linz.martin-irrgeher.workers.dev",
  path:"/api/admin/users",
 }),/STOP/);
});
test("T54 diagnostic CI source contains no provider mutation or secrets",async()=>{
 const code=await readFile(new URL("./ulc-linz-t54-stage-http-diagnostic.mjs",import.meta.url),"utf8");
 const wf=await readFile(new URL("../.github/workflows/ulc-linz-t54-http-readonly-diagnostic.yml",import.meta.url),"utf8");
 for(const bad of [
  /wrangler\s+deploy/,/\bGRANT\b/,/\bALTER TABLE\b/,/\bDELETE FROM\b/,
  /method\s*:\s*["']POST["']/,/response\.text\(/,/response\.json\(/,
  /Authorization\s*:/,/\bCookie\s*:/,
 ])assert.doesNotMatch(code,bad);
 assert.doesNotMatch(wf,/secrets\./);
 assert.doesNotMatch(wf,/deployments:\s*write|contents:\s*write/);
 assert.match(wf,/pull_request:/);
});
