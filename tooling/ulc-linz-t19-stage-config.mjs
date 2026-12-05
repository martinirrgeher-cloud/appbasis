/**
 * Generate the ONLY allowed T19 stage Worker config. Stage DB/Hyperdrives and
 * the existing stage Better Auth secret are reused; production endpoints and
 * production secrets are never accepted.
 */
import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { renderGeneratedPreviewWranglerConfig } from "./generated-preview-deploy-config.mjs";
import { STAGING_WORKER, STAGING_URL, STAGING_CALENDAR_MARKER } from "./ulc-linz-t19-stage-release.mjs";

const SHA = /^[a-f0-9]{40}$/;
function must(v,reason) {if(!v)throw new Error("ULC T19 Stage config denied: "+reason)}
export function renderUlcT19StageConfig({applicationHyperdriveId,securityHyperdriveId,buildSha}) {
  must(SHA.test(buildSha||""),"expected exact Git head");
  must(applicationHyperdriveId&&securityHyperdriveId&&applicationHyperdriveId!==securityHyperdriveId,
    "distinct existing Stage Hyperdrive IDs required");
  const cfg = renderGeneratedPreviewWranglerConfig({
    appId: "ulc-linz",
    hyperdriveId: applicationHyperdriveId,
    securityLogHyperdriveId: securityHyperdriveId,
    baseURL: STAGING_URL,
    buildSha,
    entrypoint: "./worker/production-protected.ts",
  });
  const result = {
    ...cfg,
    vars: {
      ...cfg.vars,
      APPBASIS_RUNTIME_ENVIRONMENT: "generated-preview-ulc-linz",
      APPBASIS_GENERATED_APP_ID: "ulc-linz",
      // NOT "enabled": that legacy flag would select a preview calendar mode
      // which the published protected production entrypoint intentionally strips.
      APPBASIS_REGISTRATION_CALENDAR_V17: STAGING_CALENDAR_MARKER,
      APPBASIS_ULC_PILOT_TRAINING_WRITE_GUARD: "disabled",
    },
  };
  must(result.name===STAGING_WORKER&&result.workers_dev===true&&
    result.preview_urls===false&&result.keep_vars===true&&
    result.main==="./worker/production-protected.ts"&&
    result.vars.APPBASIS_BASE_URL===STAGING_URL&&
    result.vars.APPBASIS_REGISTRATION_CALENDAR_V17==="t19-stage-protected"&&
    result.vars.APPBASIS_ULC_PILOT_TRAINING_WRITE_GUARD==="disabled"&&
    result.hyperdrive.length===2&&!result.r2_buckets,
    "unexpected Stage target, media or release variables");
  must(!JSON.stringify(result).includes("appbasis-ulc-linz-production"),
    "production Worker/domain must not enter Stage config");
  return Object.freeze(result);
}
async function cli() {
  const [mode,outputPath] = process.argv.slice(2);
  if(mode!=="write"||!outputPath||!resolve(outputPath).startsWith("/"))
    throw new Error("Usage: node stage-config.mjs write ABSOLUTE_OUTPUT");
  const config=renderUlcT19StageConfig({
    applicationHyperdriveId: process.env.APPBASIS_HYPERDRIVE_ID,
    securityHyperdriveId: process.env.APPBASIS_SECURITY_LOG_HYPERDRIVE_ID,
    buildSha: process.env.GITHUB_SHA,
  });
  await writeFile(outputPath, JSON.stringify(config,null,2)+"\n",{encoding:"utf8",mode:0o600,flag:"wx"});
  console.log("T19 Stage Worker target, two Hyperdrives, isolation and protected calendar marker validated.");
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)
  cli().catch(e=>{console.error(e instanceof Error?e.message:"Stage config error");process.exitCode=1;});
