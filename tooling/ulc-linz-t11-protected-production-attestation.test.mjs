import assert from "node:assert/strict";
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
