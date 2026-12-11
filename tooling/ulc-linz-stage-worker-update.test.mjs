import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {
  verifyStageUpdateSession,normalizeStageUpdateEvidence,
  STAGE_WORKFLOW,STAGE_ENV,STAGE_STATUS,
  waitForStageWorkerReadback,waitForStageBundle,waitForP02LiveAssets,
  verifyStageUpdateReceiptTarget,requireP02SignedP01Parent,requireP03SignedP02Parent,requireP04SignedP03Parent,requireP05SignedP04Parent,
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
  assert.match(code,/STAGE P05 LIVE PASS/);
  assert.match(code,/assembleP05StageCandidate/);
  assert.match(code,/requireP05SignedP04Parent\(prior,prod\)/);
  assert.doesNotMatch(code,/prior\?\.stageVersion\|\|prod\.stageVersion/);
  assert.doesNotMatch(code,/prior\?\.evidenceId\|\|null/);
  assert.match(code,/candidateRevision===P05_REVISION/);
  assert.match(code,/waitForP02LiveAssets/);
  assert.match(code,/P03_STAGE_MARKER/);
  assert.match(code,/P04_STAGE_MARKER/);
  assert.match(code,/P05_STAGE_MARKER/);
  assert.match(code,/P05_SESSION_LAZY_BOOT/);
  assert.match(code,/kindertraining-week/);
  assert.match(code,/kids-session/);
  assert.match(code,/kindertraining\/sessions/);
  assert.match(code,/server-timing/);
  assert.match(code,/private|no-store/);
  assert.match(code,/verifiedStageVersion:updated/);
  assert.match(code,/verifiedStageBuildSha:actualBuildSha/);
  assert.match(code,/stage===own\.verifiedStageVersion/);
  assert.match(code,/actualBuildSha===own\.verifiedStageBuildSha/);
  assert.match(code,/waitForStageWorkerReadback/);
  assert.match(code,/waitForStageBundle/);
  assert.doesNotMatch(code,/ALTER TABLE|DROP TABLE|TRUNCATE TABLE|GRANT DELETE|REVOKE DELETE/);
  assert.doesNotMatch(code,/wrangler[\s\S]{0,80}--name",PROD/);
  assert.match(source,/deployApproved:false/);
  assert.match(source,/requiresSeparateStageWorkerGo:true/);
});


test("read-only Stage polling handles previous version and transient version 404 without redeploy",async()=>{
  let reads=0,opens=0,sleeps=0;
  const result=await waitForStageWorkerReadback({
    previousVersion:PREVIOUS,
    readVersion:async()=>++reads===1?PREVIOUS:NEXT,
    readWorker:async version=>{
      assert.equal(version,NEXT);
      if(++opens===1)throw Error("ULC STAGE WORKER STOP: Cloudflare GET /workers/scripts/appbasis-ulc-linz/versions/"+version+" HTTP 404");
      return {success:true,result:{resources:{bindings:[]}}};
    },
    maxAttempts:5,sleep:async()=>{sleeps++;},
  });
  assert.equal(result.version,NEXT);
  assert.equal(reads,3);
  assert.equal(opens,2);
  assert.equal(sleeps,2);
  await assert.rejects(()=>waitForStageWorkerReadback({
    previousVersion:PREVIOUS,readVersion:async()=>PREVIOUS,
    readWorker:async()=>{throw Error("should not be called");},
    maxAttempts:2,sleep:async()=>{},
  }),/DO NOT RETRY deploy/);
  let attempts=0;
  await assert.rejects(()=>waitForStageWorkerReadback({
    previousVersion:PREVIOUS,readVersion:async()=>NEXT,
    readWorker:async()=>{attempts++;throw Error("Cloudflare GET HTTP 403");},
    maxAttempts:5,sleep:async()=>{throw Error("no repeat expected");},
  }),/HTTP 403/);
  assert.equal(attempts,1);
});
test("Stage JS propagation waits for all P01/T52/T54 markers, not merely HTTP 200",async()=>{
  const markers=["P01","T52","T54"];
  let seen=0,slept=0;
  assert.equal(await waitForStageBundle({
    requiredMarkers:markers,maxAttempts:4,
    fetchBundle:async()=>{
      const index=seen++;
      return index===0
        ?{ok:false,status:404}
        :{ok:true,status:200,text:async()=>index===1?"P01 T52":"P01 T52 T54"};
    },sleep:async()=>{slept++;},
  }),true);
  assert.equal(seen,3);
  assert.equal(slept,2);
  await assert.rejects(()=>waitForStageBundle({
    requiredMarkers:markers,maxAttempts:2,
    fetchBundle:async()=>({ok:true,status:200,text:async()=>"P01 only"}),
    sleep:async()=>{},
  }),/DO NOT RETRY deploy/);
  await assert.rejects(()=>waitForStageBundle({
    requiredMarkers:markers,maxAttempts:2,
    fetchBundle:async()=>({ok:false,status:401}),
    sleep:async()=>{throw Error("unexpected retry");},
  }),/unexpected HTTP 401/);
});
test("receipt refuses any drift from exact Stage version and actual live build SHA",()=>{
  const valid={
    previousStageVersion:PREVIOUS,verifiedStageVersion:NEXT,
    actualStageVersion:NEXT,expectedBuildSha:SHA,actualBuildSha:SHA,
  };
  assert.equal(verifyStageUpdateReceiptTarget(valid),true);
  for(const delta of [
    {verifiedStageVersion:PREVIOUS},
    {actualStageVersion:PROD},
    {actualBuildSha:"b".repeat(40)},
    {actualBuildSha:null},
    {expectedBuildSha:"invalid"},
  ]){
    assert.throws(()=>verifyStageUpdateReceiptTarget({...valid,...delta}),/STOP/);
  }
});


test("P02 read-only live public-asset smoke waits for propagation and no private cache",async()=>{
  const css="/assets/ulc-app-abc-1.css",js="/assets/ulc-app-def-2.js";
  const old="<html><script type=\"module\" src=\"/app.js\"></script></html>";
  const html='<html><link rel="stylesheet" href="'+css+'"><script type="module" src="'+js+'"></script></html>';
  const safe=(data,type,immutable)=>new Response(data,{
    status:200,headers:{
      "cache-control":immutable?"public, max-age=31536000, immutable":"no-store",
      "content-type":type,"x-content-type-options":"nosniff",
    },
  });
  let pages=0,sleeps=0;
  const result=await waitForP02LiveAssets({
    maxAttempts:5,sleep:async()=>{sleeps++;},
    get:async path=>{
      if(path==="/")return safe(++pages===1?old:html,"text/html",false);
      if(pages===2)return new Response(null,{status:404});
      if(path===js)return safe(
        "/* ULC_LINZ_P02_STAGE_CANDIDATE:ulc-p02a-p02b-stage-faststart-20261210 */"+
        "/* ULC_LINZ_P01_STAGE_CANDIDATE:ulc-p01-t54-stage-baseline-20261210 */",
        "text/javascript",true);
      if(path===css)return safe("body{}","text/css",true);
      throw Error("untrusted path");
    },
  });
  assert.equal(result.js,js);
  assert.equal(result.css,css);
  assert.equal(pages,3);
  assert.equal(sleeps,2);
  await assert.rejects(()=>waitForP02LiveAssets({
    maxAttempts:2,sleep:async()=>{},
    get:async path=>path==="/"?safe(html,"text/html",false):
      new Response("sensitive",{status:200,headers:{
        "cache-control":"private", "content-type":"text/javascript",
        "x-content-type-options":"nosniff",
      }}),
  }),/unsafe static asset headers/);
  await assert.rejects(()=>waitForP02LiveAssets({
    maxAttempts:2,sleep:async()=>{},
    get:async path=>path==="/"?safe(old,"text/html",false):
      new Response(null,{status:404}),
  }),/DO NOT RETRY deploy/);
  await assert.rejects(()=>waitForP02LiveAssets({
    maxAttempts:2,sleep:async()=>{},
    get:async path=>path==="/"?safe(html,"text/html",true):
      safe("irrelevant","text/javascript",true),
  }),/Stage HTML must remain no-store/);
});


test("P02 must have exact signed P01 predecessor; no T54-only or forged source",()=>{
  const actual={
    stageVersion:NEXT,stageBuildSha:SHA,evidenceId:8453789304,
    productionVersion:PROD,candidateRevision:"ulc-p01-t54-stage-baseline-20261210",
  };
  const expected={productionVersion:PROD};
  assert.equal(requireP02SignedP01Parent(actual,expected),true);
  for(const candidate of [
    null,undefined,{},
    {...actual,candidateRevision:"ulc-t54-option-lifecycle-stage"},
    {...actual,candidateRevision:"ulc-p02a-p02b-stage-faststart-20261210"},
    {...actual,productionVersion:PREVIOUS},
    {...actual,evidenceId:null},
    {...actual,stageVersion:"untrusted"},
    {...actual,stageBuildSha:"wrong"},
  ]){
    assert.throws(()=>requireP02SignedP01Parent(candidate,expected),
      /signed successful P01 Stage predecessor receipt required/,
      "must not permit a P02 deploy without signed P01 receipt");
  }
  assert.throws(()=>requireP02SignedP01Parent(actual,
    {productionVersion:PREVIOUS}),/signed successful P01 Stage predecessor receipt required/);
});


test("P03 must chain to signed successful P02 Stage, never direct to T54/P01",()=>{
  const existing={
    stageVersion:NEXT,stageBuildSha:SHA,evidenceId:8454856169,
    productionVersion:PROD,
    candidateRevision:"ulc-p02a-p02b-stage-faststart-20261210",
  };
  const expected={productionVersion:PROD};
  assert.equal(requireP03SignedP02Parent(existing,expected),true);
  for(const candidate of [
    null,undefined,{}, {...existing,candidateRevision:"ulc-t54-option-lifecycle-stage"},
    {...existing,candidateRevision:"ulc-p01-t54-stage-baseline-20261210"},
    {...existing,candidateRevision:"ulc-p03-stage-request-breakdown-20261210"},
    {...existing,productionVersion:PREVIOUS},
    {...existing,evidenceId:null},{...existing,stageVersion:"bad"},
    {...existing,stageBuildSha:"bad"},
  ]){
    assert.throws(()=>requireP03SignedP02Parent(candidate,expected),
      /signed successful P02 Stage predecessor receipt required/);
  }
  assert.throws(()=>requireP03SignedP02Parent(existing,
    {productionVersion:PREVIOUS}),/signed successful P02 Stage predecessor receipt required/);
});


test("P04 must require signed P03 LIVE Stage; P02/T54 direct jumps fail closed",()=>{
  const existing={
    stageVersion:NEXT,stageBuildSha:SHA,evidenceId:8456062068,
    productionVersion:PROD,
    candidateRevision:"ulc-p03-stage-request-breakdown-20261210",
  };
  const expected={productionVersion:PROD};
  assert.equal(requireP04SignedP03Parent(existing,expected),true);
  for(const candidate of [
    null,undefined,{}, {...existing,candidateRevision:"ulc-p02a-p02b-stage-faststart-20261210"},
    {...existing,candidateRevision:"ulc-p01-t54-stage-baseline-20261210"},
    {...existing,candidateRevision:"ulc-p04a-stage-kindertraining-week-read-20261210"},
    {...existing,productionVersion:PREVIOUS},
    {...existing,evidenceId:null},{...existing,stageVersion:"bad"},
    {...existing,stageBuildSha:"bad"},
  ]){
    assert.throws(()=>requireP04SignedP03Parent(candidate,expected),
      /signed successful P03 Stage predecessor receipt required/);
  }
  assert.throws(()=>requireP04SignedP03Parent(existing,
    {productionVersion:PREVIOUS}),/signed successful P03 Stage predecessor receipt required/);
});


test("P05 requires signed P04 Stage LIVE; P03/T54 direct jumps fail closed",()=>{
  const existing={
    stageVersion:NEXT,stageBuildSha:SHA,evidenceId:8463105322,
    productionVersion:PROD,
    candidateRevision:"ulc-p04a-stage-kindertraining-week-read-20261210",
  };
  const expected={productionVersion:PROD};
  assert.equal(requireP05SignedP04Parent(existing,expected),true);
  for(const candidate of [
    null,undefined,{}, {...existing,candidateRevision:"ulc-p03-stage-request-breakdown-20261210"},
    {...existing,candidateRevision:"ulc-p02a-p02b-stage-faststart-20261210"},
    {...existing,candidateRevision:"ulc-p05-stage-youth-lazy-session-endpoint-metrics-20261211"},
    {...existing,productionVersion:PREVIOUS},
    {...existing,evidenceId:null},{...existing,stageVersion:"bad"},
    {...existing,stageBuildSha:"bad"},
  ]){
    assert.throws(()=>requireP05SignedP04Parent(candidate,expected),
      /signed successful P04 Stage predecessor receipt required/);
  }
  assert.throws(()=>requireP05SignedP04Parent(existing,
    {productionVersion:PREVIOUS}),/signed successful P04 Stage predecessor receipt required/);
});
