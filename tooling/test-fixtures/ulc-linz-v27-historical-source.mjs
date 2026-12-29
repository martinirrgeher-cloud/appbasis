/** Test-only historical source fixture. The real V27 verifier and its pins
 * are never modified or given a fallback. Only its isolated checkout receives
 * the archived exact V27 workflow bytes; all other source comes from the
 * actual checkout, so unrelated pinned drift continues to fail. */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {copyFileSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {dirname,join} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";

const ROOT=fileURLToPath(new URL("../../",import.meta.url));
const CONTRACT="apps/ulc-linz/proposals/athlete-module-access/compatibility.json";
const WORKFLOW=".github/workflows/m5-ulc-protected-lifecycle-operations.yml";
const ARCHIVE="tooling/test-fixtures/ulc-linz-v27-lifecycle-workflow.yml.txt";
const digest=bytes=>createHash("sha256").update(bytes).digest("hex");
const historicalWorkflowSha256="cb849c5866d2724066865af605e5e7aae501c9637a70c402cf12b8fcc3efeff5";

export function currentV27WorkflowMatches(){
  return digest(readFileSync(join(ROOT,WORKFLOW)))===historicalWorkflowSha256;
}

export async function withHistoricalV27Source(check){
  const c=JSON.parse(readFileSync(join(ROOT,CONTRACT),"utf8"));
  assert.deepEqual(c.retentionWorkflow,{path:WORKFLOW,sha256:historicalWorkflowSha256});
  const archive=readFileSync(join(ROOT,ARCHIVE));
  assert.equal(digest(archive),historicalWorkflowSha256);
  const root=mkdtempSync(join(tmpdir(),"ulc-v27-historical-source-"));
  function copy(path){
    assert.match(path,/^[a-zA-Z0-9_./-]+$/);
    assert.ok(!path.startsWith("/")&&!path.includes(".."));
    const target=join(root,path);
    mkdirSync(dirname(target),{recursive:true});
    copyFileSync(join(ROOT,path),target);
  }
  try{
    // Copy the real modules (not stubs or rewritten imports). These are
    // dependency-free source modules, executed in the disposable root only.
    for(const name of ["ulc-linz-production-only-v27","ulc-linz-production-only-ap18",
      "ulc-linz-production-only-ap18-recovery","ulc-linz-production-only-vl05",
      "ulc-linz-ap15-restore-shape","ulc-linz-k2-backup-plan",
      "ulc-linz-production-only-schema-catalog","ulc-linz-v28-admission-candidate",
      "ulc-linz-production-only-transition-evidence","ulc-linz-production-only-restore-admission",
      "ulc-linz-v28-offline-bundle-evidence","ulc-linz-transition-compiled-checks"])copy("tooling/"+name+".mjs");
    for(const path of [CONTRACT,"apps/ulc-linz/schema-compatibility.json",
      "apps/ulc-linz/worker/schema-inventory-contract.ts",
      "apps/ulc-linz/worker/role-profile-schema-readiness.ts",
      "apps/ulc-linz/worker/v28-schema-contract.ts",
      "apps/ulc-linz/worker/v28-privacy-sql.ts"])copy(path);
    for(const entry of [c.canonicalManifest,c.independentInventory,...c.predecessorContracts,
      ...c.predecessorOverlays,c.migration,c.aclContract,c.privacyOverlay,c.restoreStructure,
      c.runtimeSchemaContract,c.releaseReadiness,c.protectedAclPlan,c.retentionBinding,
      c.retentionHyperdrive,c.retentionWorkflow])copy(entry.path);
    writeFileSync(join(root,WORKFLOW),archive);
    const readiness=await import(pathToFileURL(join(root,"tooling/ulc-linz-v27-release-readiness.mjs")).href);
    const admission=await import(pathToFileURL(join(root,"tooling/ulc-linz-production-only-v27.mjs")).href);
    await check({readiness,admission,replaceWorkflow:bytes=>writeFileSync(join(root,WORKFLOW),bytes)});
  }finally{rmSync(root,{recursive:true,force:true});}
}
