#!/usr/bin/env node
/**
 * K03b: read-only, deterministic manifest for the assembled P05 source tree.
 * No deployments, provider calls, DB migrations or changes to main.
 *
 * node tooling/ulc-linz-k03b-parity.mjs
 * node tooling/ulc-linz-k03b-parity.mjs --compare /path/to/canonical/root
 *
 * --compare exits nonzero unless *all* selected canonical files are byte equal.
 * The output intentionally excludes source text, secrets and environment values.
 */
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {resolve,join} from "node:path";
import {assembleP05StageCandidate,cleanupP05StageCandidate,
  P05_REVISION} from "./ulc-linz-p05-stage-candidate.mjs";

const paths=Object.freeze([
  "apps/ulc-linz/worker/index.ts",
  "apps/ulc-linz/worker/ui.ts",
  "apps/ulc-linz/worker/u12-ui.ts",
  "apps/ulc-linz/worker/youth-attendance-ui.ts",
  "apps/ulc-linz/worker/performance-metrics.ts",
  "apps/ulc-linz/worker/exercise-catalog-ui.ts",
  "apps/ulc-linz/worker/training-blocks-ui.ts",
  "apps/ulc-linz/worker/training-plans-ui.ts",
  "apps/ulc-linz/worker/training-documentation-ui.ts",
]);
function sha256(bytes){return createHash("sha256").update(bytes).digest("hex");}
async function digestTree(root){
  const entries=[];
  for(const path of paths){
    const bytes=await readFile(join(root,path));
    entries.push({path,bytes:bytes.length,sha256:sha256(bytes)});
  }
  return entries;
}
const args=process.argv.slice(2);
if(args.length!==0 && !(args.length===2 && args[0]==="--compare" && args[1])){
  throw Error("usage: node tooling/ulc-linz-k03b-parity.mjs [--compare CANONICAL_ROOT]");
}
const candidate=await assembleP05StageCandidate({keepBuild:true});
try {
  if(candidate.candidateRevision!==P05_REVISION ||
      candidate.providerWrites!==0 || candidate.databaseMigrations!==0 ||
      candidate.deployApproved!==false) {
    throw Error("K03b STOP: reconstructed Stage contract differs");
  }
  const stage=await digestTree(candidate.stageRoot);
  const manifest={schemaVersion:1,source:"P05 assembled offline",
    revision:candidate.candidateRevision,candidateDigest:candidate.candidateDigest,
    productionModified:false,files:stage};
  if(args.length){
    const canonical=await digestTree(resolve(args[1]));
    const mismatch=stage.filter((entry,i)=>entry.sha256!==canonical[i].sha256);
    manifest.comparison={comparedFiles:paths.length,byteIdentical:mismatch.length===0,
      mismatchedPaths:mismatch.map(x=>x.path)};
    process.stdout.write(JSON.stringify(manifest,null,2)+"\n");
    if(mismatch.length)process.exitCode=1;
  }else{
    process.stdout.write(JSON.stringify(manifest,null,2)+"\n");
  }
}finally{
  await cleanupP05StageCandidate(candidate);
}
