import test from "node:test";
import assert from "node:assert/strict";
import {
  assertT34StageBridgeProof,assertT34OfflineOnlyConfig,
  renderT34OfflineStageConfig,T34_SYNTHETIC_APP_ID,T34_SYNTHETIC_LOG_ID,
} from "./ulc-linz-t34-stage-release-prep.mjs";

const SHA="80baf9eb1ede6fe435a6fa81a2cb5af560344cdd";
const proof=Object.freeze({
  featureId:"ulc-t31-staging-69-70-readiness-bridge",
  sourceBaselineMergeSha:"3de4e2ac2edfe3a68c320e06499b59ac9b724b6f",
  readinessFilesChanged:3,maintenanceRoutesChanged:1,sourceFilesChanged:4,
  catalogWritesBlockedDuringBridge:true,stageOnlyGuardsVerified:4,
  otherFilesUnchanged:true,hasT29OptionsRuntime:false,
  requiresSeparateStageBridgeDeployGo:true,
  requiresSeparateStageDbGo:true,requiresSeparateT29StageWorkerGo:true,
  hasProviderWrites:false,deployApproved:false,databaseMigrations:0,
  buildRoot:"/tmp/ulc-t31-stage-bridge-test-owned",
  bridgeRoot:"/tmp/ulc-t31-stage-bridge-test-owned/bridge",
});

test("T34 requires the entire signed T31 Stage bridge attestation",()=>{
  assert.equal(assertT34StageBridgeProof(proof),true);
  for(const [field,value] of [
    ["deployApproved",true],
    ["databaseMigrations",1],
    ["catalogWritesBlockedDuringBridge",false],
    ["hasT29OptionsRuntime",true],
    ["otherFilesUnchanged",false],
    ["stageOnlyGuardsVerified",3],
    ["sourceFilesChanged",3],
    ["sourceBaselineMergeSha","a".repeat(40)],
    ["bridgeRoot","/tmp/not-owned/bridge"],
  ])assert.throws(()=>assertT34StageBridgeProof({...proof,[field]:value}));
});

test("T34 uses Stage T22 config and only deliberately invalid offline bindings",()=>{
  const cfg=renderT34OfflineStageConfig(SHA);
  assert.equal(cfg.name,"appbasis-ulc-linz");
  assert.equal(cfg.main,"./worker/production-protected.ts");
  assert.equal(cfg.vars.APPBASIS_BUILD_SHA,SHA);
  assert.equal(cfg.vars.APPBASIS_BASE_URL,
    "https://appbasis-ulc-linz.martin-irrgeher.workers.dev");
  assert.equal(cfg.vars.APPBASIS_RUNTIME_ENVIRONMENT,
    "generated-preview-ulc-linz");
  assert.equal(cfg.vars.APPBASIS_REGISTRATION_CALENDAR_V17,
    "t19-stage-protected");
  assert.equal(cfg.hyperdrive.length,2);
  assert.equal(cfg.hyperdrive[0].id,T34_SYNTHETIC_APP_ID);
  assert.equal(cfg.hyperdrive[1].id,T34_SYNTHETIC_LOG_ID);
  assert.equal(cfg.r2_buckets,undefined);
  assert.equal(cfg.preview_urls,false);
  assert.equal(cfg.keep_vars,true);
  const seal=assertT34OfflineOnlyConfig(cfg,SHA);
  assert.equal(seal.dryRunOnly,true);
  assert.equal(seal.cloudflareDeployment,false);
  assert.equal(seal.realHyperdriveBindings,false);
  assert.equal(seal.schemaMigration,false);
});

test("T34 rejects real bindings, wrong Worker, altered routes and commits",()=>{
  for(const sha of ["","main","A".repeat(40),"a".repeat(39),
    "a".repeat(41),"a".repeat(40)+"\n"]){
    assert.throws(()=>renderT34OfflineStageConfig(sha));
  }
  const cfg=renderT34OfflineStageConfig(SHA);
  for(const mutant of [
    {...cfg,name:"appbasis-ulc-linz-production"},
    {...cfg,main:"./worker/index.ts"},
    {...cfg,workers_dev:false},
    {...cfg,preview_urls:true},
    {...cfg,vars:{...cfg.vars,APPBASIS_BUILD_SHA:"b".repeat(40)}},
    {...cfg,vars:{...cfg.vars,APPBASIS_RUNTIME_ENVIRONMENT:"production"}},
    {...cfg,vars:{...cfg.vars,APPBASIS_BASE_URL:"https://another.workers.dev"}},
    {...cfg,hyperdrive:[{binding:"HYPERDRIVE",id:"real-id"}]},
    {...cfg,hyperdrive:[{binding:"HYPERDRIVE",id:"real-app"},
      {binding:"SECURITY_LOG_HYPERDRIVE",id:"real-security"}]},
    {...cfg,r2_buckets:[{binding:"EXERCISE_MEDIA",bucket_name:"prod"}]},
  ])assert.throws(()=>assertT34OfflineOnlyConfig(mutant,SHA));
  assert.throws(()=>assertT34OfflineOnlyConfig(cfg,"c".repeat(40)));
});
