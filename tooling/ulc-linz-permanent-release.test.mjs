import test from "node:test";
import {createHash} from "node:crypto";
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {spawnSync} from "node:child_process";
import {
  BOOTSTRAP,BOOTSTRAP_RUN_ID,RELEASE_EVIDENCE_ENVIRONMENT,
  SIGNED_WORKFLOW_PATH,RELEASE_STATUS_DESCRIPTION,T50_RECORD_ONLY_FAILURE,
  verifyT50RecordOnlyFailure,
  verifyReleaseSession,readLastSuccessfulRelease,
  verifyPreviousRuntime,verifyCandidateAdvance,
  verifySameRunStageJob,verifyGreenMainCI,recordSuccessfulRelease,
} from "./ulc-linz-release-provenance.mjs";
import {
  CANDIDATE_REVISION,CANDIDATE_FEATURE,CANDIDATE_RUNTIME_MARKER,
  canonicalUlcSourceDigest,assembleUlcReleaseCandidate,
  cleanupUlcReleaseCandidate,CANDIDATE_WORKER_FILES,
} from "./ulc-linz-release-candidate.mjs";

const SHA="f".repeat(40);
const REPO="martinirrgeher-cloud/appbasis";
const VERSION1="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const VERSION2="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const VERSION3="cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const DIGEST="d".repeat(64);
const REVISION="ulc-new-tested-feature-v1";
const ENV={GITHUB_EVENT_NAME:"workflow_dispatch",GITHUB_REF:"refs/heads/main",
  GITHUB_RUN_ATTEMPT:"1",GITHUB_SHA:SHA,GITHUB_RUN_ID:"123456",
  GITHUB_REPOSITORY:REPO};
const success=json=>({ok:true,status:200,json:async()=>json});
function fakeApi(initial=[]){
  let deployments=[...initial],nextId=100,calls=[];
  const request=async(url,options)=>{
    const u=new URL(url),p=u.pathname,method=options.method;
    calls.push({p,method,body:options.body?JSON.parse(options.body):null});
    if(method==="GET"&&p.endsWith("/deployments")&&
      u.searchParams.get("environment")==="ulc-linz-t54-production-cutover-evidence")
      return success([]);
    if(method==="GET"&&p.endsWith("/deployments"))return success(deployments);
    if(method==="GET"&&/\/deployments\/\d+\/statuses$/.test(p)){
      const id=Number(p.split("/").at(-2));
      return success(deployments.find(d=>d.id===id)?._statuses||[]);
    }
    if(method==="GET"&&p.includes("/compare/"))return success({status:"ahead"});
    if(method==="POST"&&p.endsWith("/deployments")){
      const body=JSON.parse(options.body);
      const deployment={
        id:++nextId,sha:body.ref,
        environment:body.environment,payload:body.payload,_statuses:[],
        created_at:new Date().toISOString(),
        creator:{login:"github-actions[bot]",type:"Bot"},
      };
      deployments.unshift(deployment);
      return success(deployment);
    }
    if(method==="POST"&&/\/deployments\/\d+\/statuses$/.test(p)){
      const id=Number(p.split("/").at(-2));
      const d=deployments.find(x=>x.id===id);
      d._statuses.unshift({...JSON.parse(options.body),
        creator:{login:"github-actions[bot]",type:"Bot"}});
      return success({id:777,state:d._statuses[0].state});
    }
    if(method==="GET"&&/\/actions\/runs\/\d+$/.test(p)){
      const id=Number(p.split("/").at(-1));
      return success({
        id,head_sha:id===123456?SHA:BOOTSTRAP.sha,
        event:"workflow_dispatch",head_branch:"main",run_attempt:1,
        path:SIGNED_WORKFLOW_PATH,
        status:id===123456?"in_progress":"completed",
        conclusion:id===123456?null:"success",
      });
    }
    if(method==="GET"&&/\/actions\/runs\/\d+\/jobs$/.test(p)){
      const id=Number(p.split("/").at(-2));
      return success({total_count:2,jobs:[
        {name:"testversion-worker-only",run_id:id,
          status:"completed",conclusion:"success"},
        {name:"production-worker-only",run_id:id,
          status:id===123456?"in_progress":"completed",
          conclusion:id===123456?null:"success"},
      ]});
    }
    if(method==="GET"&&p.endsWith("/actions/workflows/ci.yml/runs"))
      return success({workflow_runs:[{
        id:9,head_sha:SHA,event:"push",head_branch:"main",
        name:"CI",status:"completed",conclusion:"success",
      }]});
    throw Error("Unexpected fake REST request: "+method+" "+url);
  };
  return {request,deployments,calls};
}
function signed({state="success",runId=987,sha=BOOTSTRAP.sha}={}){
  return {
    id:34,sha,environment:RELEASE_EVIDENCE_ENVIRONMENT,
    creator:{login:"github-actions[bot]",type:"Bot"},
    created_at:new Date(Date.now()-10000).toISOString(),
    payload:{
      schemaTables:70,runSha:sha,runId,stageVersion:VERSION1,
      productionVersion:VERSION2,stageBuildSha:sha,
      candidateRevision:REVISION,candidateDigest:DIGEST,
    },
    _statuses:[{
      state,creator:{login:"github-actions[bot]",type:"Bot"},
      description:RELEASE_STATUS_DESCRIPTION,
      environment_url:"https://appbasis-ulc-linz-production.martin-irrgeher.workers.dev",
    }],
  };
}
test("One click is ONLY first manual dispatch on main; SHA/attempt/name fail closed",()=>{
  assert.equal(verifyReleaseSession(ENV).sha,SHA);
  for(const partial of [
    {GITHUB_REF:"refs/heads/test"},
    {GITHUB_EVENT_NAME:"push"},
    {GITHUB_EVENT_NAME:"pull_request"},
    {GITHUB_RUN_ATTEMPT:"2"},
    {GITHUB_SHA:"not-a-sha"},
    {GITHUB_RUN_ID:"none"},
    {GITHUB_REPOSITORY:"../private"},
  ])assert.throws(()=>verifyReleaseSession({...ENV,...partial}),/STOP/);
});
test("Known-good T49 production baseline bootstrap is immutable, only until first successful ledger entry",async()=>{
  assert.equal(BOOTSTRAP.source,"signed-t49-bootstrap");
  assert.equal(BOOTSTRAP_RUN_ID,48043691908);
  assert.equal(BOOTSTRAP.productionVersion,"9d4fc3c4-2f2b-47c9-a808-9b689ad8a9f0");
  assert.equal(BOOTSTRAP.sha,"ce0e67c621a90dc542c3192c29b280a8d5ccbd87");
  assert.equal(BOOTSTRAP.candidateRevision,"ulc-t48-filtered-export-20261208",
    "T49 baseline is immutable even when future reviewed feature revisions change");
  assert.equal((await readLastSuccessfulRelease({
    repo:REPO,sha:SHA,token:"testtoken",request:fakeApi().request
  })).productionVersion,BOOTSTRAP.productionVersion);
});
test("Live Worker versions and deployed Stage SHA are checked against last success",()=>{
  const item=signed();
  const previous={schemaTables:70,productionVersion:VERSION2,
    stageVersion:VERSION1,stageBuildSha:item.sha};
  assert.equal(verifyPreviousRuntime({
    previous,productionVersion:VERSION2,stageVersion:VERSION1,
    stageBuildSha:item.sha,
  }),true);
  const variants=[
    {productionVersion:VERSION3,stageVersion:VERSION1,stageBuildSha:item.sha},
    {productionVersion:VERSION2,stageVersion:VERSION3,stageBuildSha:item.sha},
    {productionVersion:VERSION2,stageVersion:VERSION1,stageBuildSha:SHA},
  ];
  for(const variant of variants)
    assert.throws(()=>verifyPreviousRuntime({previous,...variant}),/STOP/);
});
test("Never republish legacy Worker-only code after T54 Production writes individual sets",()=>{
  assert.throws(()=>verifyCandidateAdvance({
    previous:{...BOOTSTRAP,source:"t54-production-deployment",
      candidateRevision:"ulc-t54-prod-two-phase-bridge-final-v1"},
    revision:"ulc-t51-compact-plan-block-parameters-20261208",
    digest:"f".repeat(64),
  }),/T54\/v3 Production is live.*STOP/);
});
test("No new feature means no deployment; changed source digest mandatory on repeat",()=>{
  assert.throws(()=>verifyCandidateAdvance({
    previous:BOOTSTRAP,revision:BOOTSTRAP.candidateRevision,digest:DIGEST,
  }),/nothing to publish|no new reviewed feature revision|nothing to deploy/i);
  assert.equal(verifyCandidateAdvance({
    previous:BOOTSTRAP,revision:REVISION,digest:DIGEST,
  }),true);
  assert.throws(()=>verifyCandidateAdvance({
    previous:{...BOOTSTRAP,candidateRevision:"old",candidateDigest:DIGEST},
    revision:REVISION,digest:DIGEST,
  }),/identical Worker code/);
});
test("Persistent GitHub deployment proof loads exact latest successful version",async()=>{
  const api=fakeApi([signed()]);
  const item=await readLastSuccessfulRelease({
    repo:REPO,sha:SHA,token:"testtoken",request:api.request,
  });
  assert.equal(item.source,"github-deployment");
  assert.equal(item.productionVersion,VERSION2);
  assert.equal(item.stageVersion,VERSION1);
  assert.equal(item.candidateRevision,REVISION);
  assert.equal(item.candidateDigest,DIGEST);
  assert.equal(item.deploymentId,34);
  assert.ok(api.calls.some(c=>c.p.includes("/compare/")));
});
test("Fail closed when latest deployment is pending, invalid, foreign or ancestry diverges",async()=>{
  for(const variant of [
    signed({state:"in_progress"}),
    {...signed(),payload:{...signed().payload,stageVersion:"not-an-id"}},
    {...signed(),environment:"wrong"},
    {...signed(),payload:{...signed().payload,candidateDigest:null}},
    {...signed(),creator:{login:"foreign-user",type:"User"}},
    {...signed(),_statuses:[{...signed()._statuses[0],creator:{login:"other-bot"}}]},
  ]){
    const api=fakeApi([variant]);
    await assert.rejects(readLastSuccessfulRelease({
      repo:REPO,sha:SHA,token:"testtoken",request:api.request,
    }),/STOP/);
  }
  const api=fakeApi([signed()]);
  const divergent=async(u,o)=>{
    if(u.includes("/compare/"))return success({status:"diverged"});
    return api.request(u,o);
  };
  await assert.rejects(readLastSuccessfulRelease({
    repo:REPO,sha:SHA,token:"testtoken",request:divergent,
  }),/STOP/);
});
test("Actual same-run LIVE Stage success must precede any Production write",async()=>{
  const api=fakeApi();
  assert.equal(await verifySameRunStageJob({
    repo:REPO,sha:SHA,runId:123456,token:"testtoken",request:api.request,
  }),true);
  for(const property of [
    "conclusion","status","run_id",
  ]){
    const blocked=async(u,o)=>{
      if(u.includes("/jobs")){
        const job={name:"testversion-worker-only",run_id:123456,
          status:"completed",conclusion:"success"};
        job[property]=property==="conclusion"?"failure":
          property==="status"?"in_progress":123457;
        return success({total_count:1,jobs:[job]});
      }
      return api.request(u,o);
    };
    await assert.rejects(verifySameRunStageJob({
      repo:REPO,sha:SHA,runId:123456,token:"testtoken",request:blocked,
    }),/STOP/);
  }
});
test("Latest successful current-main push CI is required to deploy",async()=>{
  const api=fakeApi();
  assert.equal(await verifyGreenMainCI({
    repo:REPO,sha:SHA,token:"testtoken",request:api.request,
  }),9);
  const failed=async(u,o)=>{
    if(u.includes("/ci.yml/runs"))return success({workflow_runs:[{
      id:8,head_sha:SHA,event:"push",head_branch:"main",
      name:"CI",status:"completed",conclusion:"failure",
    }]});
    return api.request(u,o);
  };
  await assert.rejects(verifyGreenMainCI({
    repo:REPO,sha:SHA,token:"testtoken",request:failed,
  }),/STOP/);
});
test("Production LIVE PASS records durable exact Stage/Prod version; a partial write blocks next run",async()=>{
  const api=fakeApi();
  const recorded=await recordSuccessfulRelease({
    repo:REPO,sha:SHA,runId:123456,token:"testtoken",
    previous:BOOTSTRAP,stageVersion:VERSION1,productionVersion:VERSION2,
    candidateRevision:REVISION,candidateDigest:DIGEST,request:api.request,
  });
  assert.equal(recorded.source,"github-deployment");
  assert.equal(recorded.productionVersion,VERSION2);
  assert.equal(recorded.stageVersion,VERSION1);
  assert.equal(recorded.sha,SHA);
  assert.ok(api.calls.some(c=>c.method==="POST"&&c.p.endsWith("/deployments")));
  assert.ok(api.calls.some(c=>c.method==="POST"&&c.p.includes("/statuses")));
  await assert.rejects(recordSuccessfulRelease({
    repo:REPO,sha:SHA,runId:123456,token:"testtoken",previous:BOOTSTRAP,
    stageVersion:VERSION1,productionVersion:VERSION2,
    candidateRevision:REVISION,candidateDigest:DIGEST,request:api.request,
  }),/STOP/);
  const pending=fakeApi([signed({state:"in_progress"})]);
  await assert.rejects(readLastSuccessfulRelease({
    repo:REPO,sha:SHA,token:"testtoken",request:pending.request,
  }),/STOP/);
});
test("Permanent workflow has ZERO operator fields and no push-triggered deploy",async()=>{
  const wf=await readFile(new URL(
    "../.github/workflows/ulc-linz-worker-release.yml",import.meta.url),"utf8");
  assert.match(wf,/name: ULC Linz – Update veröffentlichen/);
  assert.match(wf,/on:\n  workflow_dispatch:/);
  const invalidYamlNames=wf.split("\n").filter(line=>
    /^\s*-\s*name:\s+[^"'[{].*:\s/.test(line));
  assert.deepEqual(invalidYamlNames,[],
    "GitHub Actions YAML: colon-space in an unquoted step name makes the workflow invalid");
  assert.doesNotMatch(wf,/^\s+inputs:|\$\{\{\s*inputs\./m);
  assert.doesNotMatch(wf,/^\s+push:|\bEXPECTED_HEAD_SHA\b|\bCONFIRMATION\b|\bRECOVERY_ATTESTATION\b/m);
  assert.match(wf,/environment: generated-preview-ulc-linz/);
  assert.match(wf,/environment: m4-dr/);
  assert.match(wf,/needs: testversion-worker-only/);
  assert.match(wf,/concurrency:/);
  assert.match(wf,/deployments: write/);
  assert.match(wf,/node tooling\/ulc-linz-permanent-production-worker-release.mjs record/);
  assert.match(wf,/node tooling\/ulc-linz-permanent-stage-worker-release.mjs preflight/);
  assert.match(wf,/node tooling\/ulc-linz-permanent-production-worker-release.mjs preflight/);
});
test("Protected release runners do not pin historic Worker version for every update",async()=>{
  const stage=await readFile(new URL(
    "./ulc-linz-permanent-stage-worker-release.mjs",import.meta.url),"utf8");
  const prod=await readFile(new URL(
    "./ulc-linz-permanent-production-worker-release.mjs",import.meta.url),"utf8");
  for(const source of [stage,prod]){
    assert.match(source,/assembleUlcReleaseCandidate\(\{keepBuild:true\}\)/);
    assert.match(source,/verifyCandidateAdvance/);
    assert.match(source,/verifyGreenMainCI/);
    assert.match(source,/CANDIDATE_RUNTIME_MARKER/);
    // Production preserves the immutable combined release ledger; Stage
    // additionally incorporates independently verified Stage-only evidence.
    assert.match(source,/verifyReleaseSession/);
    assert.match(source,/databaseMigrations===0/);
    assert.match(source,/requires70TableSchema===true/);
    assert.doesNotMatch(source,/EXPECTED_HEAD_SHA|CONFIRMATION|RECOVERY_ATTESTATION/);
    assert.doesNotMatch(source,/9d4fc3c4-2f2b-47c9-a808-9b689ad8a9f0|1abec3f1-5ca1/);
    assert.doesNotMatch(source,/\b(DROP TABLE|TRUNCATE|UPDATE public\.|DELETE FROM)\b/i);
  }
  assert.match(stage,/readEffectiveStageReleaseRecord/);
  assert.match(stage,/stageEvidenceId/);
  assert.match(prod,/readLastSuccessfulRelease/);
  assert.match(stage,/verifyPreviousRuntime/);
  assert.match(stage,/generated-preview-ulc-linz/);
  assert.match(stage,/cfg\.keep_vars===true/);
  assert.match(prod,/verifySameRunStageJob/);
  assert.match(prod,/verifyFreshExistingBackup/);
  assert.match(prod,/verifyT41BoundProductionHyperdrives/);
  assert.match(prod,/recordSuccessfulRelease/);
  assert.match(prod,/wrangler","versions","upload"/);
  assert.match(prod,/wrangler","versions","deploy"/);
  assert.match(prod,/JSON\.stringify\(bindings\)===JSON\.stringify\(old\.bindings\)/);
});
function currentWorktrees(){
  const p=spawnSync("git",["worktree","list","--porcelain"],{encoding:"utf8"});
  assert.ifError(p.error);
  assert.equal(p.status,0);
  return p.stdout.split("\n").filter(x=>x.startsWith("worktree ")).sort();
}
test("Candidate adapter composes exact same signed Stage/Production Worker without altering checkout",async()=>{
  const prior=currentWorktrees();
  let owned;
  try{
    owned=await assembleUlcReleaseCandidate({keepBuild:true});
    assert.equal(owned.featureId,CANDIDATE_FEATURE);
    assert.equal(owned.candidateRevision,CANDIDATE_REVISION);
    assert.match(owned.candidateDigest,/^[a-f0-9]{64}$/);
    assert.equal(owned.candidateRuntimeMarker,CANDIDATE_RUNTIME_MARKER);
    assert.equal(owned.requires70TableSchema,true);
    assert.equal(owned.databaseMigrations,0);
    assert.equal(owned.providerWrites,0);
    assert.equal(owned.deployApproved,false);
    for(const file of CANDIDATE_WORKER_FILES){
      const stage=await readFile(owned.stageRoot+"/"+file,"utf8");
      const prod=await readFile(owned.productionRoot+"/"+file,"utf8");
      assert.equal(stage,prod);
      if(file.endsWith("/worker/ui.ts")){
        assert.ok(stage.includes(CANDIDATE_RUNTIME_MARKER),
          "the signed revision must be visible in LIVE /app.js");
      }
    }
    const canonical=await canonicalUlcSourceDigest(
      owned.stageRoot,CANDIDATE_RUNTIME_MARKER);
    const productionCanonical=await canonicalUlcSourceDigest(
      owned.productionRoot,CANDIDATE_RUNTIME_MARKER);
    assert.equal(owned.candidateStageDigest,canonical);
    assert.equal(owned.candidateProductionDigest,productionCanonical);
    const combine=(stage,prod)=>createHash("sha256")
      .update("ulc-signed-release-source-pair-v1\x00")
      .update(stage).update("\x00").update(prod).digest("hex");
    assert.equal(owned.candidateDigest,combine(canonical,productionCanonical),
      "revision-only marker must not count as changed Worker code");
    // All modules count, not just the exercise catalog: modifying an
    // unrelated training plan module must change the candidate digest.
    const extra=owned.stageRoot+"/apps/ulc-linz/worker/training-plans-ui.ts";
    const original=await readFile(extra,"utf8");
    try{
      await writeFile(extra,original+"\n// noncatalog release digest test\n");
      const changed=await canonicalUlcSourceDigest(
        owned.stageRoot,CANDIDATE_RUNTIME_MARKER);
      assert.notEqual(changed,canonical,
        "training plan/attendance changes must also trigger deployment");
      assert.notEqual(combine(changed,productionCanonical),owned.candidateDigest,
        "either environment must affect combined signed release provenance");
    }finally{
      await writeFile(extra,original);
    }
  }finally{
    if(owned)await cleanupUlcReleaseCandidate(owned);
    assert.deepEqual(currentWorktrees(),prior);
  }
});

test("GitHub REST actual run.path is branchless; dispatch/main/SHA gates remain",()=>{
  assert.equal(SIGNED_WORKFLOW_PATH,
    ".github/workflows/ulc-linz-worker-release.yml");
  assert.doesNotMatch(SIGNED_WORKFLOW_PATH,/@refs\/heads\/main$/);
  for(const variant of [
    {...ENV,GITHUB_REF:"refs/heads/another"},
    {...ENV,GITHUB_RUN_ATTEMPT:"2"},
    {...ENV,GITHUB_EVENT_NAME:"push"},
  ])assert.throws(()=>verifyReleaseSession(variant),/STOP/);
});
test("T50 record-only red job is accepted ONLY with pinned immutable LIVE steps and Worker IDs",async()=>{
  const fixed=T50_RECORD_ONLY_FAILURE;
  const evidence={
    ...signed({runId:fixed.runId,sha:fixed.sha}),
    payload:{
      ...signed({runId:fixed.runId,sha:fixed.sha}).payload,
      runId:fixed.runId,runSha:fixed.sha,stageBuildSha:fixed.sha,
      candidateRevision:fixed.candidateRevision,
      stageVersion:fixed.stageVersion,productionVersion:fixed.productionVersion,
    },
  };
  const run={
    id:fixed.runId,head_sha:fixed.sha,event:"workflow_dispatch",
    head_branch:"main",run_attempt:1,path:SIGNED_WORKFLOW_PATH,
    status:"completed",conclusion:"failure",
  };
  const stage={
    name:"testversion-worker-only",run_id:fixed.runId,
    status:"completed",conclusion:"success",
  };
  const stepNames=new Map([
    [2,"Require single approved main-run Stage success before any Provider mutation"],
    [3,"Run actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1"],
    [4,"Run pnpm/action-setup@0977fd99725f1db4007ccb2928dbb4e90d06cc86"],
    [5,"Run actions/setup-node@820762786026740c76f36085b0efc47a31fe5020"],
    [6,"Verify current signed candidate, provenance and XLSX without provider writes"],
    [7,"READ-ONLY main-CI/last-release/Production70/Stage/Auth/Hyperdrive/K2 preflight"],
    [8,"Build matching reviewed Production Worker, TypeScript/XLSX/Wrangler dry-run"],
    [9,"Upload new Production version WITHOUT traffic change; verify every old binding"],
    [10,"Fence then deploy NEW Production version to 100%; verify Auth/Privacy LIVE"],
    [11,"Record signed success in durable GitHub deployment evidence (no Worker write)"],
    [12,"Cleanup only owned temporary Production source worktrees/secrets"],
  ]);
  const prod={
    name:"production-worker-only",run_id:fixed.runId,
    status:"completed",conclusion:"failure",
    steps:[...stepNames].map(([number,name])=>({
      number,name,status:"completed",conclusion:number===11?"failure":"success",
    })),
  };
  assert.equal(verifyT50RecordOnlyFailure({record:{
    runId:fixed.runId,sha:fixed.sha,stageVersion:fixed.stageVersion,
    productionVersion:fixed.productionVersion,
    candidateRevision:fixed.candidateRevision,
  },run,jobs:[stage,prod]}),true);
  const api=fakeApi([evidence]);
  const request=async(url,options)=>{
    if(url.endsWith("/actions/runs/"+fixed.runId))
      return success(run);
    if(url.includes("/actions/runs/"+fixed.runId+"/jobs"))
      return success({total_count:2,jobs:[stage,prod]});
    return api.request(url,options);
  };
  const item=await readLastSuccessfulRelease({
    repo:REPO,sha:fixed.sha,token:"testtoken",request,
  });
  assert.equal(item.source,"github-deployment");
  assert.equal(item.productionVersion,fixed.productionVersion);
  assert.equal(item.stageVersion,fixed.stageVersion);
  assert.equal(item.runId,fixed.runId);
  for(const [label,payload] of [
    ["wrong run path",{run:{...run,path:SIGNED_WORKFLOW_PATH+"@refs/heads/main"}}],
    ["wrong event",{run:{...run,event:"push"}}],
    ["wrong run SHA",{run:{...run,head_sha:SHA}}],
    ["wrong previous prod UUID",{evidence:{...evidence,payload:{
      ...evidence.payload,productionVersion:VERSION3}}}],
    ["wrong previous Stage UUID",{evidence:{...evidence,payload:{
      ...evidence.payload,stageVersion:VERSION1}}}],
    ["wrong revision",{evidence:{...evidence,payload:{
      ...evidence.payload,candidateRevision:REVISION}}}],
    ["different red run ID",{evidence:{...evidence,payload:{
      ...evidence.payload,runId:fixed.runId+2}}}],
    ["stage not successful",{stage:{...stage,conclusion:"failure"}}],
    ["prod write step failed",{prod:{...prod,steps:prod.steps.map(s=>
      s.number===10?{...s,conclusion:"failure"}:s)}}],
    ["prod upload step skipped",{prod:{...prod,steps:prod.steps.map(s=>
      s.number===9?{...s,conclusion:"skipped"}:s)}}],
    ["record did not fail",{prod:{...prod,steps:prod.steps.map(s=>
      s.number===11?{...s,conclusion:"success"}:s)}}],
    ["post cleanup failed",{prod:{...prod,steps:prod.steps.map(s=>
      s.number===12?{...s,conclusion:"failure"}:s)}}],
    ["extra job",{jobs:[stage,prod,{name:"unknown",run_id:fixed.runId,
      conclusion:"success",status:"completed"}]}],
  ]){
    const variantApi=fakeApi([payload.evidence??evidence]);
    const vRun=payload.run??run;
    const vStage=payload.stage??stage;
    const vProd=payload.prod??prod;
    const vJobs=payload.jobs??[vStage,vProd];
    const variantRequest=async(url,options)=>{
      if(url.endsWith("/actions/runs/"+fixed.runId))return success(vRun);
      if(url.includes("/actions/runs/"+fixed.runId+"/jobs"))
        return success({total_count:vJobs.length,jobs:vJobs});
      return variantApi.request(url,options);
    };
    await assert.rejects(readLastSuccessfulRelease({
      repo:REPO,sha:fixed.sha,token:"testtoken",request:variantRequest,
    }),/STOP/,label);
  }
  // Other historical failed runs remain blocked even with valid Stage/Prod
  // evidence; the exceptional T50 UUID+SHA+run combination cannot be reused.
  const unrelated={...signed(),payload:{...signed().payload,
    runId:987,candidateRevision:REVISION}};
  const oldApi=fakeApi([unrelated]);
  const otherRequest=async(url,options)=>{
    if(url.endsWith("/actions/runs/987"))return success({
      ...run,id:987,head_sha:unrelated.sha,
    });
    if(url.includes("/actions/runs/987/jobs"))
      return success({total_count:2,jobs:[
        {...stage,run_id:987},{...prod,run_id:987},
      ]});
    return oldApi.request(url,options);
  };
  await assert.rejects(readLastSuccessfulRelease({
    repo:REPO,sha:SHA,token:"testtoken",request:otherRequest,
  }),/STOP/);
});
