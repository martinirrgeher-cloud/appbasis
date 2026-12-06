/**
 * T34 OFFLINE only: reconstructing the T31 bridge is the authority for source
 * integrity. This module pins the future Stage packaging contract with
 * deliberately INVALID synthetic Hyperdrive IDs, so it CANNOT be published.
 *
 * A real Stage release MUST resolve verified live bindings, Cloudflare
 * version/route/traffic and backup gates in a separately approved workflow.
 */
import assert from "node:assert/strict";
import {renderUlcT19StageConfig}
  from "./ulc-linz-t19-stage-config.mjs";

const SHA=/^[a-f0-9]{40}$/;
const BASELINE="3de4e2ac2edfe3a68c320e06499b59ac9b724b6f";
const STAGE_URL="https://appbasis-ulc-linz.martin-irrgeher.workers.dev";
export const T34_SYNTHETIC_APP_ID="t34-offline-not-real-app-hyperdrive";
export const T34_SYNTHETIC_LOG_ID="t34-offline-not-real-security-log-hyperdrive";
export const T34_OFFLINE_CONFIG_NAME="wrangler.t34-stage-offline.generated.json";

function demand(value,reason){
  if(!value)throw Error("ULC T34 OFFLINE STOP: "+reason);
}

export function assertT34StageBridgeProof(proof){
  demand(proof&&typeof proof==="object","signed Stage bridge proof missing");
  const expected={
    featureId:"ulc-t31-staging-69-70-readiness-bridge",
    sourceBaselineMergeSha:BASELINE,
    readinessFilesChanged:3,
    maintenanceRoutesChanged:1,
    sourceFilesChanged:4,
    catalogWritesBlockedDuringBridge:true,
    stageOnlyGuardsVerified:4,
    otherFilesUnchanged:true,
    hasT29OptionsRuntime:false,
    requiresSeparateStageBridgeDeployGo:true,
    requiresSeparateStageDbGo:true,
    requiresSeparateT29StageWorkerGo:true,
    hasProviderWrites:false,
    deployApproved:false,
    databaseMigrations:0,
  };
  for(const [key,value] of Object.entries(expected)){
    demand(proof[key]===value,"bridge proof "+key+" differs");
  }
  demand(typeof proof.buildRoot==="string"&&
    typeof proof.bridgeRoot==="string"&&
    proof.bridgeRoot.startsWith(proof.buildRoot+"/")&&
    proof.buildRoot.includes("/ulc-t31-stage-bridge-"),
    "expected separately owned T31 source tree");
  return true;
}

export function renderT34OfflineStageConfig(buildSha){
  demand(typeof buildSha==="string"&&SHA.test(buildSha),
    "immutable exact Git SHA required");
  const config=renderUlcT19StageConfig({
    applicationHyperdriveId:T34_SYNTHETIC_APP_ID,
    securityHyperdriveId:T34_SYNTHETIC_LOG_ID,
    buildSha,
  });
  assert.equal(config.name,"appbasis-ulc-linz");
  assert.equal(config.main,"./worker/production-protected.ts");
  assert.equal(config.workers_dev,true);
  assert.equal(config.preview_urls,false);
  assert.equal(config.keep_vars,true);
  assert.equal(config.vars.APPBASIS_BASE_URL,STAGE_URL);
  assert.equal(config.vars.APPBASIS_BUILD_SHA,buildSha);
  assert.equal(config.vars.APPBASIS_RUNTIME_ENVIRONMENT,
    "generated-preview-ulc-linz");
  assert.equal(config.vars.APPBASIS_REGISTRATION_CALENDAR_V17,
    "t19-stage-protected");
  assert.equal(config.vars.APPBASIS_ULC_PILOT_TRAINING_WRITE_GUARD,
    "disabled");
  assert.deepEqual(config.hyperdrive,[
    {binding:"HYPERDRIVE",id:T34_SYNTHETIC_APP_ID},
    {binding:"SECURITY_LOG_HYPERDRIVE",id:T34_SYNTHETIC_LOG_ID},
  ]);
  assert.equal(config.r2_buckets,undefined);
  assert.deepEqual(config.secrets?.required,["BETTER_AUTH_SECRET"]);
  demand(!JSON.stringify(config).includes("appbasis-ulc-linz-production"),
    "production identity in Stage config");
  return config;
}

export function assertT34OfflineOnlyConfig(config,buildSha){
  demand(config&&typeof config==="object","config missing");
  // A future real Stage config with ACTUAL binding IDs must fail this offline
  // gate; it must never be smuggled into a provider-free test or deployed.
  const expected=renderT34OfflineStageConfig(buildSha);
  assert.deepEqual(config,expected,
    "T34 offline config must use SYNTHETIC bindings and reviewed Stage target");
  return Object.freeze({
    featureId:"ulc-t34-stage-bridge-offline-package",
    expectedSourceSha:buildSha,
    worker:config.name,
    origin:config.vars.APPBASIS_BASE_URL,
    stageOnly:true,
    dryRunOnly:true,
    providerCredentials:false,
    realHyperdriveBindings:false,
    cloudflareDeployment:false,
    schemaMigration:false,
    allowOperatorStageDeployGo:false,
  });
}
