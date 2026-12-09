/**
 * Source-only PR gate: compile independently reconstructed Production Bridge
 * and Final Worker, including final-only stale-browser v3 contract.
 * No Cloudflare, Neon, migrations, GRANT or deploy.
 */
import {spawnSync} from "node:child_process";
import {overlaySignedT30Tests} from "./ulc-linz-t30-test-fixture.mjs";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {assembleT54ProductionCutoverSources,
  cleanupT54ProductionCutoverSources} from "./ulc-linz-t54-production-cutover.mjs";

function must(ok,msg){if(!ok)throw Error("T54 OFFLINE PRODUCTION STOP: "+msg);}
function exec(args,cwd){
  const env={...process.env};
  for(const name of ["CLOUDFLARE_API_TOKEN","CLOUDFLARE_API_WRITE_TOKEN",
    "ULC_LINZ_PRODUCTION_DATABASE_URL","ULC_LINZ_PRODUCTION_MIGRATION_DATABASE_URL",
    "ULC_LINZ_SECURITY_LOG_INGEST_DATABASE_URL",
    "ULC_LINZ_PRODUCTION_BETTER_AUTH_SECRET"]){
    delete env[name];
  }
  const p=spawnSync("pnpm",args,{cwd,env,stdio:"inherit",timeout:300000});
  must(p.status===0&&!p.error,"pnpm "+args.join(" ")+" failed or timed out");
}
async function run(){
  must(process.env.GITHUB_EVENT_NAME==="pull_request"&&
    process.env.GITHUB_REPOSITORY==="martinirrgeher-cloud/appbasis",
    "only ephemeral PR checkout may execute source-only generated build tests");
  const source=await assembleT54ProductionCutoverSources({keepBuild:true});
  try{
    must(source.deployApproved===false&&source.providerWrites===0&&
      source.databaseMigrations===0,"provider mutation proposed by source");
    const rel="apps/ulc-linz/worker/";
    const old=await readFile(join(source.bridge.productionRoot,rel+"training-plans-http.ts"),"utf8");
    const stage=await readFile(join(source.final.stageRoot,rel+"training-plans-http.ts"),"utf8");
    const final=await readFile(join(source.final.productionRoot,rel+"training-plans-http.ts"),"utf8");
    must(!old.includes("ULC_T54_V3_CLIENT_CONTRACT_GUARD_V1")&&
      !stage.includes("ULC_T54_V3_CLIENT_CONTRACT_GUARD_V1")&&
      final.includes("ULC_T54_V3_CLIENT_CONTRACT_GUARD_V1"),
      "v3 browser contract not isolated to Production Final");
    for(const root of [source.bridge.productionRoot,source.final.productionRoot]){
      await overlaySignedT30Tests(root); // pinned and test-only
      exec(["install","--frozen-lockfile"],root);
      exec(["--filter","@appbasis/training-plans","typecheck"],root);
      exec(["--filter","@appbasis/app-ulc-linz","typecheck"],root);
    }
    exec(["--filter","@appbasis/app-ulc-linz","exec","vitest","run",
      "test/training-plans-ui.test.ts","test/training-plans-service.test.ts",
      "test/production-protected.test.ts"],source.final.productionRoot);
    console.log("T54 OFFLINE Production legacy client-v3 protection + both TS builds PASS");
  }finally{await cleanupT54ProductionCutoverSources(source);}
}
if(process.argv[1]&&import.meta.url===new URL("file://"+process.argv[1]).href){
  must(process.argv.length===3&&process.argv[2]==="verify",
    "only source-only verify mode exists");
  await run();
}
