/**
 * Provider-free full Stage/Production typecheck and option-lifecycle tests.
 * Reconstructs from immutable T52 provenance; does not execute SQL/Cloudflare.
 */
import {cp} from "node:fs/promises";
import {spawnSync} from "node:child_process";
import {join} from "node:path";
import {assembleT54VocabularyCandidate} from "./ulc-linz-t54-option-overlay.mjs";
import {cleanupT52IndividualSets} from "./ulc-linz-t52-individual-sets.mjs";

function run(cmd,args,cwd){
 const r=spawnSync(cmd,args,{cwd,stdio:"inherit",
  env:{...process.env,CLOUDFLARE_API_TOKEN:"",
    CLOUDFLARE_ACCOUNT_ID:"",DATABASE_URL:""}});
 if(r.error||r.status!==0)throw Error(
  "T54 OFFLINE STOP: "+cmd+" "+args.join(" ")+" failed");
}
let proof;
try{
 proof=await assembleT54VocabularyCandidate({keepBuild:true});
 for(const root of [proof.stageRoot,proof.productionRoot]){
  run("node",[join(process.cwd(),
    "tooling/ulc-linz-t30-test-fixture.mjs"),root],process.cwd());
  await cp("tooling/ulc-linz-t54-fixtures/exercise-options-lifecycle.test.ts",
    join(root,"apps/ulc-linz/test/t54-exercise-options-lifecycle.test.ts"));
  await cp("tooling/ulc-linz-t54-fixtures/training-block-category-gate.test.ts",
    join(root,"apps/ulc-linz/test/t54-training-block-category-gate.test.ts"));
  await cp("tooling/ulc-linz-t54-fixtures/standard-module-inactive-duplicates.test.ts",
    join(root,"apps/ulc-linz/test/t54-standard-module-inactive-duplicates.test.ts"));
  run("pnpm",["install","--frozen-lockfile"],root);
  run("pnpm",["--filter","@appbasis/app-ulc-linz","typecheck"],root);
  run("pnpm",["--filter","@appbasis/app-ulc-linz","exec","vitest","run",
    "test/t54-exercise-options-lifecycle.test.ts",
    "test/t54-training-block-category-gate.test.ts",
    "test/t54-standard-module-inactive-duplicates.test.ts",
    "test/exercise-catalog-options.test.ts",
    "test/exercise-catalog-service.test.ts",
    "test/exercise-catalog-ui.test.ts"],root);
 }
 console.log("T54 OFFLINE Stage+Production typechecks, options/service/UI and previous T52 full source PASS");
}finally{
 if(proof)await cleanupT52IndividualSets(proof);
}
