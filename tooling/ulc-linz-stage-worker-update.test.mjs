import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {
  verifyStageUpdateSession,normalizeStageUpdateEvidence,
  STAGE_WORKFLOW,STAGE_ENV,STAGE_STATUS,
} from "./ulc-linz-stage-worker-update.mjs";

const SHA="a".repeat(40);
const PREVIOUS="12345678-1111-2222-3333-1234567890ab";
const NEXT="98765432-1111-2222-3333-1234567890ab";
const PROD="99999999-1111-2222-3333-1234567890ab";
function session(overrides={}){
  return {
    GITHUB_EVENT_NAME:"workflow_dispatch",
    GITHUB_REPOSITORY:"martinirrgeher-cloud/appbasis",
    GITHUB_REF:"refs/heads/main",GITHUB_RUN_ATTEMPT:"1",
    GITHUB_SHA:SHA,GITHUB_RUN_ID:"123456",
    GITHUB_WORKFLOW_REF:"martinirrgeher-cloud/appbasis/.github/workflows/"+
      STAGE_WORKFLOW+"@refs/heads/main",
    STAGE_GO:"ULC-STAGE-WORKER-ONLY",...overrides,
  };
}
test("only explicit first-attempt exact-main Stage dispatch can invoke a Worker update",()=>{
  assert.equal(verifyStageUpdateSession(session()),true);
  for(const [key,value] of [
    ["GITHUB_EVENT_NAME","push"],["GITHUB_EVENT_NAME","pull_request"],
    ["GITHUB_REPOSITORY","somewhere/other"],
    ["GITHUB_REF","refs/heads/feature/danger"],
    ["GITHUB_RUN_ATTEMPT","2"],["GITHUB_SHA","a".repeat(39)],
    ["GITHUB_RUN_ID","0"],
    ["GITHUB_WORKFLOW_REF","other.yml@refs/heads/main"],
    ["STAGE_GO",""],["STAGE_GO","RELEASE-PRODUCTION"],
  ]){
    assert.throws(()=>verifyStageUpdateSession(session({[key]:value})),/STOP/,
      "must deny "+key+"="+value);
  }
});
function evidence(overrides={},statusOverrides={}){
  const deployment={
    id:1717,environment:STAGE_ENV,sha:SHA,
    creator:{login:"github-actions[bot]"},
    payload:{runSha:SHA,runId:123456,
      previousStageVersion:PREVIOUS,stageVersion:NEXT,
      stageBuildSha:SHA,productionVersion:PROD,
      candidateRevision:"ulc-p01-t54-stage-baseline-20261210",
      candidateDigest:"c".repeat(64),parentEvidenceId:null,
      prodEvidenceId:777,...overrides},
  };
  const status={creator:{login:"github-actions[bot]"},
    state:"success",description:STAGE_STATUS,
    environment_url:"https://appbasis-ulc-linz.martin-irrgeher.workers.dev",
    ...statusOverrides};
  return {deployment,status};
}
test("Stage-only signed evidence rejects wrong version, status and creator",()=>{
  const valid=evidence();
  assert.equal(normalizeStageUpdateEvidence(valid.deployment,valid.status).stageVersion,NEXT);
  for(const payload of [
    {stageVersion:PREVIOUS},
    {stageBuildSha:"d".repeat(40)},
    {runSha:"e".repeat(40)},
    {productionVersion:"bad"},
    {candidateDigest:"unreviewed"},
    {candidateRevision:""},
  ]){
    const x=evidence(payload);
    assert.throws(()=>normalizeStageUpdateEvidence(x.deployment,x.status),/STOP/);
  }
  for(const status of [
    {state:"failure"},{creator:{login:"untrusted"}},
    {description:"a forged success"},{environment_url:"https://elsewhere"},
  ]){
    const x=evidence({},status);
    assert.throws(()=>normalizeStageUpdateEvidence(x.deployment,x.status),/STOP/);
  }
});
test("stable Stage release never contains a Production job, SQL write or push trigger",async()=>{
  const [yaml,code,source]=await Promise.all([
    readFile(".github/workflows/ulc-linz-stage-worker-update.yml","utf8"),
    readFile("tooling/ulc-linz-stage-worker-update.mjs","utf8"),
    readFile("tooling/ulc-linz-p01-stage-candidate.mjs","utf8"),
  ]);
  assert.match(yaml,/name: ULC Linz – Testversion aktualisieren/);
  assert.match(yaml,/on:\n  workflow_dispatch:/);
  assert.match(yaml,/environment: generated-preview-ulc-linz/);
  assert.match(yaml,/group: m6-ulc-production-runtime-config/);
  assert.match(yaml,/cancel-in-progress: false/);
  assert.equal((yaml.match(/^  stage-only:/gm)||[]).length,1);
  assert.doesNotMatch(yaml,/^\s{2}production-worker-only:/m);
  assert.doesNotMatch(yaml,/^\s{2}push:/m);
  assert.doesNotMatch(yaml,/^\s{2}pull_request:/m);
  assert.doesNotMatch(yaml,/CLOUDFLARE_API_WRITE_TOKEN/);
  assert.doesNotMatch(yaml,/ULC_LINZ_PRODUCTION_DATABASE_URL/);
  assert.match(yaml,/STAGE_GO: ULC-STAGE-WORKER-ONLY/);
  assert.match(code,/readT54ProductionEvidence/);
  assert.match(code,/verifyGreenMainCI/);
  assert.match(code,/SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY/);
  assert.match(code,/preview database origin\/roles drifted/);
  assert.match(code,/await deployed\(PROD\)===b.prod/);
  assert.match(code,/--dry-run/);
  assert.match(code,/source.stageRoot/);
  assert.match(code,/APPBASIS_BUILD_SHA/);
  assert.match(code,/STAGE P01 LIVE PASS/);
  assert.doesNotMatch(code,/ALTER TABLE|DROP TABLE|TRUNCATE TABLE|GRANT DELETE|REVOKE DELETE/);
  assert.doesNotMatch(code,/wrangler[\s\S]{0,80}--name",PROD/);
  assert.match(source,/deployApproved:false/);
  assert.match(source,/requiresSeparateStageWorkerGo:true/);
});
