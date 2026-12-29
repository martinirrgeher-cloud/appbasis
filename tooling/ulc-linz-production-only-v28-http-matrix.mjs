/** Single current V28 compiled HTTP contract for Worker-first and recovery
 * attestation. Pure evidence validation; no provider, DB, or candidate code.
 * The historical exact-attestation verifier is deliberately independent. */
import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
const must=(v,why)=>{if(!v)throw Error("V28 HTTP MATRIX STOP: "+why);};

export function assertV28WorkerFirstMatrix(matrix,plan={preTables:81,postTables:82}){
  const {preTables,postTables}=plan;
  must(preTables===81&&postTables===82,"unexpected V28 schema contract");
  const rows=matrix?.matrix;
  const phases=[["historical",preTables,200],["candidate",preTables,200],
    ["historical",postTables,500],["candidate",postTables,200],
    ["candidate",preTables,200],["candidate",postTables,200]];
  must(matrix?.outboundRequests===0&&Array.isArray(rows)&&rows.length===phases.length&&
    phases.every(([bundle,schema,status],i)=>rows[i]?.bundle===bundle&&rows[i].schema===schema&&
      rows[i].session===status&&rows[i].protectedRead===status&&
      (i===5?rows[i].restored===true:rows[i].restored===undefined)),"predecessor/target/restore phase mismatch");
  const [,pre,,post,back,restored]=rows;
  must([pre,back].every(x=>x.delegation===503&&x.canonicalDelegation===undefined&&x.noncanonicalDelegation===undefined),
    "predecessor delegation must remain unavailable");
  must(post.noncanonicalDelegation===503&&restored.noncanonicalDelegation===undefined&&restored.validSignIn===200&&
    [post,restored].every(x=>x.delegation===200&&x.canonicalDelegation?.foreignDenied===true&&
      Number.isSafeInteger(x.canonicalDelegation.initialRevision)&&x.canonicalDelegation.initialRevision>=0&&
      x.canonicalDelegation.revokedRevision===x.canonicalDelegation.initialRevision+2)&&
    post.canonicalDelegation.initialRevision===0&&
    restored.canonicalDelegation.initialRevision===post.canonicalDelegation.revokedRevision,
    "canonical positive grant/revoke or negative tenant/owner proof missing");
  return true;
}

// Standalone trusted validator for the Python attestation consumer. Only
// evidence JSON enters stdin; no dynamic imports or executable payloads.
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    assertV28WorkerFirstMatrix(JSON.parse(readFileSync(0,"utf8")));
    process.stdout.write("V28 HTTP MATRIX PASS\n");
  }catch{
    process.stderr.write("V28 HTTP MATRIX STOP\n");
    process.exitCode=1;
  }
}
