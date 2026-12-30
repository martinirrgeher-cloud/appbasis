/** Exact V27 predecessor source contract for the reviewed V28 Worker-first lane.
 * Never changes the historical V27 compatibility manifest or its strict verifier.
 * The only authorized substitution is the already reviewed V28 retention workflow:
 * check both the archived original and the exact current workflow independently.
 * No database, provider, or release approval authority. */
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
const ROOT=new URL("../",import.meta.url);
const CONTRACT="apps/ulc-linz/proposals/athlete-module-access/compatibility.json";
const CONTRACT_SHA="bd1f4a39b2bdaba17039940d9035b6fac1983eb31b5144cf9591a2527fd3f53f";
const WORKFLOW=".github/workflows/m5-ulc-protected-lifecycle-operations.yml";
const ARCHIVE="tooling/test-fixtures/ulc-linz-v27-lifecycle-workflow.yml.txt";
const HISTORICAL_WORKFLOW_SHA="cb849c5866d2724066865af605e5e7aae501c9637a70c402cf12b8fcc3efeff5";
const V28_WORKFLOW_SHA="cb9414151e741532c07ce50d4f4881fef44a04519c3206bbb502a0f56cad1971";
const hash=bytes=>createHash("sha256").update(bytes).digest("hex");
const must=(v,why)=>{if(!v)throw Error("V28 V27-PREDECESSOR SOURCE STOP: "+why);};
const read=path=>readFileSync(new URL(path,ROOT));
export function verifyV28WorkerFirstV27SourceContract(readSource=read){
  const bytes=readSource(CONTRACT);
  must(hash(bytes)===CONTRACT_SHA,"historical compatibility manifest drift");
  const c=JSON.parse(bytes);
  const entries=[c.canonicalManifest,c.independentInventory,...c.predecessorContracts,...c.predecessorOverlays,
    c.migration,c.aclContract,c.privacyOverlay,c.restoreStructure,c.runtimeSchemaContract,c.releaseReadiness,
    c.protectedAclPlan,c.retentionBinding,c.retentionHyperdrive,c.retentionWorkflow];
  must(entries.length===21&&new Set(entries.map(e=>e.path)).size===21&&
    c.retentionWorkflow.path===WORKFLOW&&c.retentionWorkflow.sha256===HISTORICAL_WORKFLOW_SHA,
    "historical V27 pin inventory drift");
  for(const entry of entries){
    const path=entry.path===WORKFLOW?ARCHIVE:entry.path;
    must(typeof path==="string"&&/^[a-zA-Z0-9_./-]+$/.test(path)&&!path.includes("..")&&!path.startsWith("/")&&
      hash(readSource(path))===entry.sha256,"pinned source drift: "+path);
  }
  must(hash(readSource(WORKFLOW))===V28_WORKFLOW_SHA,"reviewed V28 retention workflow drift");
  return c;
}
