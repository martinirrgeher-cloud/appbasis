import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { inspectReleaseGitHubRecords, verifyLatestReleaseEvidence } from "./ulc-linz-release-github-evidence.mjs";
import { inspectReleaseAttestationClaims, RECEIPT_PREDICATE, BUILD_PREDICATE } from "./ulc-linz-release-attested-inputs.mjs";

const hash=x=>createHash("sha256").update(x).digest("hex");
const d=x=>x.repeat(64),git=x=>x.repeat(40);
const now=Date.parse("2026-12-31T12:00:00.000Z"),at=offset=>new Date(now+offset).toISOString();
const full="martinirrgeher-cloud/appbasis",repo={id:1331284462,full_name:full},env="ulc-linz-production-only-evidence";
const bot={login:"github-actions[bot]",type:"Bot"};
const statement=(predicateType,sha,predicate)=>[{verificationResult:{statement:{
  _type:"https://in-toto.io/Statement/v1",predicateType,subject:[{name:"subject",digest:{sha256:sha}}],predicate,
}}}];
function fixture() {
  const artifactBytes=Buffer.from("exact Worker artifact");
  const common={sourceSha:git("1"),treeSha:git("2"),workerArtifactSha256:d("3"),runtimeConfigSha256:d("4"),targetSha256:d("5"),
    schema:{replayManifestSha256:d("a"),contract:{format:"pg-dump-schema-ddl-v1",shapeSha256:d("b"),ownerAclDdlSha256:d("c")}}};
  const receipt={kind:"ulc-release-receipt-v1",...common,activeWorkerVersion:"worker-v1",previousReceiptSha256:d("6"),runId:123,recordedAt:at(-120000)};
  const receiptBytes=Buffer.from(JSON.stringify(receipt)),receiptSha256=hash(receiptBytes);
  const rp={kind:receipt.kind,receiptSha256,sourceSha:receipt.sourceSha,targetSha256:receipt.targetSha256,runId:123,recordedAt:receipt.recordedAt};
  const bp={kind:"ulc-release-build-v1",...common,sourceSha:git("7"),treeSha:git("8"),workerArtifactSha256:hash(artifactBytes),runId:124,
    issuedAt:at(-60000),expiresAt:at(60000)};
  const receiptResult=statement(RECEIPT_PREDICATE,receiptSha256,rp),buildResult=statement(BUILD_PREDICATE,hash(artifactBytes),bp);
  const signerTrust={targetSha256:common.targetSha256,receiptSigner:{workflowPath:".github/workflows/receipt.yml",controllerSha:git("9")},
    buildSigner:{workflowPath:".github/workflows/build.yml",controllerSha:git("a")},maxBuildAgeMs:86400000};
  const attested=inspectReleaseAttestationClaims({receiptBytes,artifactBytes,receiptResult,buildResult,trust:signerTrust,now});
  const trust={anchor:{deploymentId:100,receiptSha256:d("6")},receiptRun:{workflowId:11,event:"workflow_dispatch",actor:"martinirrgeher-cloud",jobs:[{name:"record",steps:["verify","record"]}]},
    buildRun:{workflowId:12,event:"push",actor:"martinirrgeher-cloud",jobs:[{name:"build",steps:["build","attest"]}]}};
  const latest={id:101,environment:env,creator:bot,sha:receipt.sourceSha,created_at:at(-119000),payload:{
    kind:"ulc-generic-release-live-v1",receiptSha256,previousReceiptSha256:receipt.previousReceiptSha256,sourceSha:receipt.sourceSha,
    targetSha256:receipt.targetSha256,activeWorkerVersion:receipt.activeWorkerVersion,runId:123}};
  const prior={...latest,id:100,sha:git("3"),created_at:at(-200000),payload:{...latest.payload,sourceSha:git("3"),receiptSha256:d("6"),previousReceiptSha256:d("f"),activeWorkerVersion:"worker-v0",runId:122}};
  const status={id:1001,state:"success",creator:bot,environment:env,environment_url:"https://appbasis-ulc-linz-production.martin-irrgeher.workers.dev",
    description:"ULC generic release LIVE verified",log_url:"https://github.com/"+full+"/actions/runs/123",created_at:at(-118000)};
  function run(rule,signer,runId,claimOffset) {return {id:runId,workflow_id:rule.workflowId,event:rule.event,head_sha:signer.controllerSha,head_branch:"main",
    path:signer.workflowPath,repository:repo,head_repository:repo,actor:{login:rule.actor},run_attempt:1,status:"completed",conclusion:"success",
    created_at:at(claimOffset-10000),updated_at:at(claimOffset+5000)};}
  function jobs(rule,signer,runId) {return {total_count:1,jobs:[{id:runId+1000,name:rule.jobs[0].name,run_id:runId,run_attempt:1,head_sha:signer.controllerSha,status:"completed",conclusion:"success",
    steps:rule.jobs[0].steps.map((name,i)=>({name,number:i+1,status:"completed",conclusion:"success"}))}]};}
  const records=structuredClone({deployments:[latest,prior],statuses:[status],
    receiptRun:run(trust.receiptRun,signerTrust.receiptSigner,123,-120000),receiptJobs:jobs(trust.receiptRun,signerTrust.receiptSigner,123),
    buildRun:run(trust.buildRun,signerTrust.buildSigner,124,-60000),buildJobs:jobs(trust.buildRun,signerTrust.buildSigner,124),
    finalDeployments:[latest,prior],finalStatuses:[status]});
  // Separate snapshots (structuredClone preserves aliases within one input).
  records.finalDeployments=structuredClone(records.finalDeployments);records.finalStatuses=structuredClone(records.finalStatuses);
  return {attested,signerTrust,trust,records,now,receiptBytes,artifactBytes,receiptResult,buildResult};
}
const inspect=f=>inspectReleaseGitHubRecords(f);
test("anchored direct successor and exact already accepted anchor are verified structurally, never authenticated by fixture",()=>{
  const f=fixture(),p=inspect(f);
  assert.equal(p.deployment.id,101);assert.equal(p.receiptRun.runId,123);assert.equal(p.buildRun.runId,124);
  assert.equal(p.latestReceiptVerified,false);assert.equal(p.runEvidenceVerified,false);assert.equal(p.allowsRelease,false);
  f.trust.anchor={deploymentId:101,receiptSha256:f.attested.baseline.receiptSha256};
  assert.deepEqual(inspect(f),p);
});
test("latest partial, foreign, missing, replayed or skipped receipts fail closed; no historical fallback",()=>{
  for(const mutate of [
    f=>{f.records.deployments=[];},
    f=>{f.records.deployments.pop();},
    f=>{f.records.deployments[0].payload.kind="legacy";},
    f=>{f.records.deployments[0].payload.receiptSha256=d("e");},
    f=>{f.records.deployments[0].payload.previousReceiptSha256=d("e");},
    f=>{f.records.deployments[0].payload.activeWorkerVersion="wrong";},
    f=>{f.records.deployments[0].payload.targetSha256=d("e");},
    f=>{f.records.deployments[0].creator={login:"owner",type:"User"};},
    f=>{f.records.deployments[1].payload.receiptSha256=d("e");},
    f=>{f.records.deployments.reverse();},
    f=>{f.records.statuses[0].state="in_progress";},
    f=>{f.records.statuses[0].description="not verified";},
    f=>{f.records.statuses[0].log_url="https://github.com/foreign/repo";},
    f=>{f.records.statuses=[];},
    f=>{f.trust.anchor.receiptSha256="0".repeat(64);},
    f=>{f.trust.anchor.deploymentId=99;},
  ]) {const f=fixture();mutate(f);assert.throws(()=>inspect(f),/STOP/);}
});
test("foreign workflow, run, repository, actor, attempt, failed/partial job or unordered steps stop",()=>{
  for(const mutate of [
    f=>{f.records.receiptRun.workflow_id++;},
    f=>{f.records.receiptRun.path=".github/workflows/foreign.yml";},
    f=>{f.records.receiptRun.head_sha=git("f");},
    f=>{f.records.receiptRun.head_branch="draft";},
    f=>{f.records.receiptRun.event="push";},
    f=>{f.records.buildRun.repository={id:1,full_name:full};},
    f=>{f.records.buildRun.actor.login="foreign";},
    f=>{f.records.buildRun.run_attempt=2;},
    f=>{f.records.buildRun.conclusion="failure";},
    f=>{f.records.receiptJobs.total_count=2;},
    f=>{f.records.buildJobs.jobs[0].run_id=999;},
    f=>{f.records.buildJobs.jobs[0].conclusion="skipped";},
    f=>{f.records.buildJobs.jobs[0].steps[1].conclusion="failure";},
    f=>{f.records.receiptJobs.jobs[0].steps[1].number=1;},
    f=>{f.records.receiptJobs.jobs[0].steps.push({...f.records.receiptJobs.jobs[0].steps[0]});},
    f=>{f.records.receiptRun.updated_at=at(-119000);},
    f=>{f.records.buildRun.created_at=at(-59000);},
  ]) {const f=fixture();mutate(f);assert.throws(()=>inspect(f),/STOP/);}
});
test("fresh readback detects deployment/status drift and build expiry at boundary",()=>{
  for(const mutate of [
    f=>{f.records.finalDeployments[0].id=102;},
    f=>{f.records.finalDeployments[0].payload.receiptSha256=d("e");},
    f=>{f.records.finalStatuses[0].id++;},
    f=>{f.records.finalStatuses[0].state="failure";},
    f=>{f.now=Date.parse(f.attested.build.expiresAt);},
  ]) {const f=fixture();mutate(f);assert.throws(()=>inspect(f),/STOP/);}
});
test("synthetic transport fixture: actual orchestration makes bounded GETs, does not trust caller output or follow redirects",async t=>{
  const f=fixture(),dir=mkdtempSync(join(tmpdir(),"ulc-github-evidence-fixture-"));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  // Fake gh and fetch exercise orchestration only. No test creates genuine
  // signed evidence, sends a token, contacts GitHub or changes a deployment.
  writeFileSync(join(dir,"gh"),"#!"+process.execPath+"\n"+`
const fs=require("node:fs");
const args=process.argv.slice(2);
process.stdout.write(fs.readFileSync(args[args.indexOf("--bundle")+1],"utf8"));
`,{mode:0o700});
  const oldPath=process.env.PATH,oldFetch=globalThis.fetch,oldNow=Date.now;
  const calls=[],list="/deployments?environment="+env+"&per_page=2&page=1",statusPath="/deployments/101/statuses?per_page=1&page=1";
  const data=new Map([[list,f.records.deployments],[statusPath,f.records.statuses],
    ["/actions/runs/123",f.records.receiptRun],["/actions/runs/124",f.records.buildRun],
    ["/actions/runs/123/jobs?per_page=100&page=1",f.records.receiptJobs],["/actions/runs/124/jobs?per_page=100&page=1",f.records.buildJobs]]);
  try {
    process.env.PATH=dir+":"+oldPath;Date.now=()=>now;
    globalThis.fetch=async (url,options)=>{
      const prefix="https://api.github.com/repos/"+full;
      assert.ok(url.startsWith(prefix));const path=url.slice(prefix.length);
      assert.equal(options.method,"GET");assert.equal(options.redirect,"error");assert.equal(options.cache,"no-store");
      assert.equal(options.headers.Authorization,"Bearer fixture-token");assert.ok(data.has(path));calls.push(path);
      return new Response(JSON.stringify(data.get(path)));
    };
    const input={receiptBytes:f.receiptBytes,artifactBytes:f.artifactBytes,signerTrust:f.signerTrust,trust:f.trust,token:"fixture-token",
      receiptBundleBytes:Buffer.from(JSON.stringify(f.receiptResult)),buildBundleBytes:Buffer.from(JSON.stringify(f.buildResult))};
    const result=await verifyLatestReleaseEvidence(input);
    assert.equal(result.allowsRelease,false);assert.equal(result.deploymentAuthorized,false);
    assert.equal(calls.length,8);assert.equal(calls[0],list);assert.equal(calls.at(-2),list);assert.equal(calls.at(-1),statusPath);
    const goodFetch=globalThis.fetch;
    // Exactly 4 MiB is accepted; padding is valid JSON whitespace. No call
    // to text()/json() is possible on the synthetic streaming responses.
    globalThis.fetch=async(url,options)=>{
      if(!url.endsWith(list))return goodFetch(url,options);
      const raw=Buffer.from(JSON.stringify(f.records.deployments)),padding=Buffer.alloc(4*1024*1024-raw.length,32);
      return {ok:true,headers:new Headers(),body:new ReadableStream({
        start(c){c.enqueue(raw);c.enqueue(padding);c.close();}
      })};
    };
    assert.equal((await verifyLatestReleaseEvidence(input)).allowsRelease,false);
    // Oversized advertised body: no body read at all, request aborted.
    let advertisedRead=false,advertisedSignal;
    globalThis.fetch=async(url,options)=>{
      advertisedSignal=options.signal;
      return {ok:true,headers:new Headers({"content-length":String(4*1024*1024+1)}),body:{getReader(){advertisedRead=true;throw Error("must not read");}}};
    };
    await assert.rejects(verifyLatestReleaseEvidence(input),/response exceeds 4 MiB/);
    assert.equal(advertisedRead,false);assert.equal(advertisedSignal.aborted,true);
    // Chunked response with no advertised length: stop on first excess
    // byte, never pull any later data. Exercise in concurrent job reads
    // and prove that the shared controller aborts all five requests.
    let pulls=0,cancelled=false;const signals=[];
    globalThis.fetch=async(url,options)=>{
      if(url.includes("/actions/runs/")||url.endsWith(statusPath))signals.push(options.signal);
      if(!url.includes("/actions/runs/123/jobs?"))return goodFetch(url,options);
      return {ok:true,headers:new Headers(),body:new ReadableStream({
        pull(c){pulls++;c.enqueue(new Uint8Array(pulls===1?4*1024*1024:1));},
        cancel(){cancelled=true;}
      },{highWaterMark:0})};
    };
    await assert.rejects(verifyLatestReleaseEvidence(input),/response exceeds 4 MiB/);
    assert.equal(pulls,2);assert.equal(cancelled,true);assert.equal(signals.length,5);
    assert.ok(signals.every(signal=>signal.aborted));
    // Reject invalid UTF-8 rather than quietly replacing malformed bytes.
    globalThis.fetch=async()=>new Response(new Uint8Array([0x22,0xff,0x22]));
    await assert.rejects(verifyLatestReleaseEvidence(input),/authenticated GitHub read failed/);
    globalThis.fetch=async()=>({ok:false});
    await assert.rejects(verifyLatestReleaseEvidence(input),/authenticated GitHub read failed/);
  } finally {globalThis.fetch=oldFetch;Date.now=oldNow;if(oldPath===undefined)delete process.env.PATH;else process.env.PATH=oldPath;}
});
