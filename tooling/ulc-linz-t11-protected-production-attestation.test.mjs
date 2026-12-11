import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { dirname,join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { verifyUlcT11ProtectedProductionComposition } from "./ulc-linz-t11-protected-production-attestation.mjs";
const root=dirname(dirname(fileURLToPath(import.meta.url)));
const load=async()=>JSON.parse(await readFile(join(root,
  "apps/ulc-linz/privacy/t11-documentation-release-go-20261204.json"),"utf8"));
test("T11 protected candidate advances exact six-module scope without altering historical T10 evidence", async()=>{
 const r=await verifyUlcT11ProtectedProductionComposition(root);
 assert.deepEqual(r.verifiedModuleIds,["exercise-catalog","training-blocks","training-documentation"]);
 assert.equal(r.version,"T11-protected-20261204");
 assert.deepEqual(new Set(r.restrictedSourceReplacements),new Set([
   "apps/ulc-linz/worker/postgres.ts",
   "apps/ulc-linz/worker/training-documentation-write-actor.ts",
   "modules/training-documentation/src/postgres-repository.ts"
 ]));
 for(const k of ["legalApproved","deploymentAuthorized","productionMigrationAuthorized",
   "privateMediaAllowed","oldRestorePromotionAllowed"]) assert.equal(r[k],false,k);
 assert.equal(r.historicalT10Preserved,true);
});
test("K03b attests all T10→T11 reviewed source from immutable commit, not mutable main",async()=>{
 const manifest=JSON.parse(await readFile(join(root,
   "apps/ulc-linz/production-scoped-module-lifecycle.json"),"utf8"));
 const t11=JSON.parse(await readFile(join(root,
   "apps/ulc-linz/privacy/t11-documentation-candidate-attestation.json"),"utf8"));
 const original="39e2be22c5340dc01519404d17a3987274f938c1";
 const overrides=new Set([
   "apps/ulc-linz/worker/postgres.ts",
   "apps/ulc-linz/worker/training-documentation-write-actor.ts",
   "modules/training-documentation/src/postgres-repository.ts",
 ]);
 const refs=[manifest.productionEntrypoint,manifest.productionEntrypointTest,
   ...manifest.runtimeGuardEvidence,...manifest.moduleLifecycle.flatMap(m=>m.evidence)];
 const newRefs=new Map([...t11.reviewedSource,...t11.reviewedTests]
   .map(x=>[x.path,x.gitBlobSha]));
 const changed=[];
 for(const ref of refs){
   const process=spawnSync("git",["show",original+":"+ref.path],
     {cwd:root,encoding:null,maxBuffer:4_000_000});
   assert.equal(process.status,0,ref.path);
   const bytes=process.stdout;
   const sha=createHash("sha1")
     .update("blob "+bytes.length+"\0","utf8").update(bytes).digest("hex");
   if(sha!==ref.gitBlobSha){
     assert.ok(overrides.has(ref.path),ref.path);
     assert.equal(newRefs.get(ref.path),sha,ref.path);
     changed.push(ref.path);
   }
 }
 assert.deepEqual(new Set(changed),overrides);
});

test("T11 production scope denies unapproved authority, other DBs, DDL and undo of stop rules", async()=>{
 const a=await load();
 const tamper=[
   {...a,appId:"ulc-linz-preview"},
   {...a,scope:"public"},
   {...a,operatorGo:{...a.operatorGo,decision:"unknown"}},
   {...a,operatorGo:{...a.operatorGo,recordedIssueCommentId:0}},
   {...a,approvedWork:"all-modules"},
   {...a,candidateCommit:"f".repeat(40)},
   {...a,target:{...a.target,branchId:"br-foreign"}},
   {...a,target:{...a.target,cloudflareWorker:"other-worker"}},
   {...a,migration:{...a.migration,mode:"truncate"}},
   {...a,migration:{...a.migration,gitBlobSha:"f".repeat(40)}},
   {...a,migration:{...a.migration,productionApplied:true}},
   {...a,bounds:{...a.bounds,privateMedia:"enabled"}},
   {...a,bounds:{...a.bounds,genericModuleLifecycles:"ready"}},
   {...a,verifiedPreflight:{...a.verifiedPreflight,postgresE2eRunId:0}}
 ];
 for(const item of tamper){
   await assert.rejects(verifyUlcT11ProtectedProductionComposition(root,item),
      /ULC T11 production protection denied/);
 }
});
