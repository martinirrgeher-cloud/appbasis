import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, writeFileSync, rmSync, mkdirSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { inspectReleaseGitHubRecords, verifyLatestReleaseEvidence, inspectCandidateSourceCI } from "./ulc-linz-release-github-evidence.mjs";
import { inspectReleaseAttestationClaims, RECEIPT_PREDICATE, BUILD_PREDICATE } from "./ulc-linz-release-attested-inputs.mjs";
import { loadSchemaReplay } from "./ulc-linz-schema-replay-contract.mjs";
import { buildGitBoundShadowPlan } from "./ulc-linz-release-git-source.mjs";
import { inspectReleasePreflight, runReleaseSourcePreflight } from "./ulc-linz-release-preflight.mjs";
import { runReleaseLivePreflight } from "./ulc-linz-release-live-preflight.mjs";
import { inspectReleaseTargetFingerprint } from "./ulc-linz-release-live-target.mjs";
import {populateN4FixtureCatalog} from "./ulc-linz-release-live-catalog.fixture.mjs";
import { inspectReleaseEffectiveAclFingerprint } from "./ulc-linz-release-live-database.mjs";
import { buildSchemaDumpContract } from "./ulc-linz-schema-dump-contract.mjs";

const hash=x=>createHash("sha256").update(x).digest("hex");
const d=x=>x.repeat(64),git=x=>x.repeat(40);
const now=Date.parse("2026-12-31T12:00:00.000Z"),at=offset=>new Date(now+offset).toISOString();
const full="martinirrgeher-cloud/appbasis",repo={id:1331284462,full_name:full},env="ulc-linz-production-only-evidence";
const bot={login:"github-actions[bot]",type:"Bot"};
const statement=(predicateType,sha,predicate)=>[{verificationResult:{statement:{
  _type:"https://in-toto.io/Statement/v1",predicateType,subject:[{name:"subject",digest:{sha256:sha}}],predicate,
}}}];
function fixture(source={}) {
  const artifactBytes=Buffer.from("exact Worker artifact");
  const common={sourceSha:git("1"),treeSha:git("2"),workerArtifactSha256:d("3"),runtimeConfigSha256:d("4"),targetSha256:d("5"),
    schema:{replayManifestSha256:d("a"),contract:{format:"pg-dump-schema-ddl-v1",shapeSha256:d("b"),ownerAclDdlSha256:d("c")}},...source.baseline};
  const receipt={kind:"ulc-release-receipt-v1",...common,activeWorkerVersion:source.activeWorkerVersion??"worker-v1",previousReceiptSha256:d("6"),runId:123,recordedAt:at(-120000)};
  const receiptBytes=Buffer.from(JSON.stringify(receipt)),receiptSha256=hash(receiptBytes);
  const rp={kind:receipt.kind,receiptSha256,sourceSha:receipt.sourceSha,targetSha256:receipt.targetSha256,runId:123,recordedAt:receipt.recordedAt};
  const bp={kind:"ulc-release-build-v1",...common,sourceSha:git("7"),treeSha:git("8"),workerArtifactSha256:hash(artifactBytes),runId:124,...source.candidate,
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

function ciFixture(sourceSha) {
  const trust={workflowId:332259776,event:"push",actor:"martinirrgeher-cloud",jobs:[
    {name:"Quality gate",steps:["Typecheck","Verify repository and toolchain"]},
    {name:"Identity PostgreSQL E2E",steps:["Run real PostgreSQL identity E2E tests"]},
  ]};
  const run={name:"CI",id:125,workflow_id:trust.workflowId,event:"push",head_sha:sourceSha,head_branch:"main",
    path:".github/workflows/ci.yml",repository:repo,head_repository:repo,actor:{login:trust.actor},run_attempt:1,
    status:"completed",conclusion:"success",created_at:at(-90000),updated_at:at(-80000)};
  const inventory={total_count:trust.jobs.length,jobs:trust.jobs.map((j,i)=>({name:j.name,id:1300+i,run_id:125,run_attempt:1,
    head_sha:sourceSha,status:"completed",conclusion:"success",steps:j.steps.map((name,n)=>({name,number:n+1,status:"completed",conclusion:"success"}))}))};
  return {sourceSha,trust,history:{total_count:1,workflow_runs:[run]},inventory,now};
}
test("exact candidate main push CI is distinct from build/signer CI; latest failure never falls back",()=>{
  const f=ciFixture(git("7"));assert.equal(inspectCandidateSourceCI(f).sourceCiVerified,false);
  for(const mutate of [
    f=>{f.history.workflow_runs[0].head_sha=git("9");},
    f=>{f.history.workflow_runs[0].event="pull_request";},
    f=>{f.history.workflow_runs[0].path=".github/workflows/build.yml";},
    f=>{f.history.workflow_runs[0].conclusion="failure";},
    f=>{f.history.workflow_runs[0].run_attempt=2;},
    f=>{f.inventory.jobs[0].steps[0].conclusion="skipped";},
    f=>{f.inventory.jobs.pop();},
    f=>{f.history.workflow_runs.push({...f.history.workflow_runs[0]});},
  ]) {const g=ciFixture(git("7"));mutate(g);assert.throws(()=>inspectCandidateSourceCI(g),/STOP/);}
});

function localGitFixture(t,ui="apps/ulc-linz/src/view.tsx") {
  const dir=mkdtempSync(join(tmpdir(),"ulc-preflight-git-"));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.startsWith("GIT_")));
  const git=(...args)=>execFileSync("git",["-C",dir,...args],{env:{...env,GIT_CONFIG_GLOBAL:"/dev/null",GIT_CONFIG_NOSYSTEM:"1"},stdio:["ignore","pipe","pipe"]}).toString().trim();
  const write=(path,data)=>{const file=join(dir,path);mkdirSync(dirname(file),{recursive:true});writeFileSync(file,data);};
  git("init","-q","--object-format=sha1");git("config","user.name","AP26 test");git("config","user.email","ap26@example.invalid");git("config","commit.gpgsign","false");
  const original=path=>readFileSync(new URL("../"+path,import.meta.url));
  const replay=loadSchemaReplay();
  for(const entry of replay.entries)write(entry.path,original(entry.path));
  for(const path of ["apps/ulc-linz/appbasis.database.json","tooling/ulc-linz-schema-replay-manifest.json"])write(path,original(path));
  write(ui,"export const view = 1;");
  const commit=message=>{git("add","-A");git("commit","-qm",message);return {sourceSha:git("rev-parse","HEAD"),treeSha:git("rev-parse","HEAD^{tree}")};};
  const baseline={...commit("base"),schema:{replayManifestSha256:replay.manifestSha256,
    contract:{format:"pg-dump-schema-ddl-v1",shapeSha256:d("b"),ownerAclDdlSha256:d("c")}}};
  write(ui,"export const view = 2;");
  return {dir,baseline,candidate:commit("candidate")};
}
test("composed preflight real Git objects plus synthetic transport: exact CI and source proof, remaining live gates BLOCKED",async t=>{
  const local=localGitFixture(t),f=fixture(local),ci=ciFixture(local.candidate.sourceSha);
  const dir=mkdtempSync(join(tmpdir(),"ulc-source-preflight-transport-"));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  // Synthetic CLI/fetch only. Real Git commits, actual replay SQL, actual
  // composition. No real signature, provider or GitHub network operation.
  writeFileSync(join(dir,"gh"),"#!"+process.execPath+"\n"+`
const fs=require("node:fs");
const args=process.argv.slice(2);
process.stdout.write(fs.readFileSync(args[args.indexOf("--bundle")+1],"utf8"));
`,{mode:0o700});
  const oldPath=process.env.PATH,oldFetch=globalThis.fetch,oldNow=Date.now;
  const calls=[],list="/deployments?environment="+env+"&per_page=2&page=1",statusPath="/deployments/101/statuses?per_page=1&page=1";
  const ciPath="/actions/workflows/"+ci.trust.workflowId+"/runs?branch=main&head_sha="+ci.sourceSha+"&event=push&per_page=1&page=1";
  const data=new Map([[list,f.records.deployments],[statusPath,f.records.statuses],
    ["/actions/runs/123",f.records.receiptRun],["/actions/runs/124",f.records.buildRun],
    ["/actions/runs/123/jobs?per_page=100&page=1",f.records.receiptJobs],["/actions/runs/124/jobs?per_page=100&page=1",f.records.buildJobs],
    [ciPath,ci.history],["/actions/runs/125/jobs?per_page=100&page=1",ci.inventory]]);
  const input={repositoryDir:local.dir,receiptBytes:f.receiptBytes,artifactBytes:f.artifactBytes,signerTrust:f.signerTrust,trust:f.trust,ciTrust:ci.trust,token:"fixture-token",
    receiptBundleBytes:Buffer.from(JSON.stringify(f.receiptResult)),buildBundleBytes:Buffer.from(JSON.stringify(f.buildResult))};
  try {
    process.env.PATH=dir+":"+oldPath;Date.now=()=>now;
    globalThis.fetch=async(url,options)=>{
      const prefix="https://api.github.com/repos/"+full;
      assert.ok(url.startsWith(prefix));const path=url.slice(prefix.length);
      assert.equal(options.method,"GET");assert.equal(options.redirect,"error");assert.ok(data.has(path));calls.push(path);
      return new Response(JSON.stringify(data.get(path)));
    };
    const result=await runReleaseSourcePreflight(input);
    assert.equal(result.plan.risk,"FAST");
    assert.equal(result.report.sourceEvidenceVerified,true);assert.equal(result.report.status,"BLOCKED");
    assert.equal(result.report.checks.filter(x=>x.status==="VERIFIED").length,4);
    assert.ok(result.report.blockedPreflightChecks.includes("live-target-and-schema-match"));
    assert.ok(result.report.blockedPreflightChecks.includes("stage-acceptance"));
    assert.equal(result.report.preflightReady,false);assert.equal(result.allowsRelease,false);
    assert.equal(calls.length,10);assert.equal(calls.at(-2),ciPath);
    const {reportSha256,...report}=result.report;assert.equal(reportSha256,hash(JSON.stringify(report)));
    // Caller-assembled fixtures remain non-authenticating even when flags
    // are spoofed; mismatched exact identities must be rejected.
    const source=buildGitBoundShadowPlan({repositoryDir:local.dir,baseline:f.attested.baseline,candidate:f.attested.candidate});
    const github=inspect(f);
    const evidence={format:"ulc-release-verified-evidence-v1",attested:f.attested,github,allowsRelease:false,deploymentAuthorized:false};
    const inspected=inspectReleasePreflight({evidence,source,ci:inspectCandidateSourceCI(ci),now});
    assert.equal(inspected.checks.filter(x=>x.status==="VERIFIED").length,0);
    assert.throws(()=>inspectReleasePreflight({evidence,source,ci:{...inspectCandidateSourceCI(ci),sourceSha:git("f")},now}),/identity mismatch/);
    ci.history.workflow_runs[0].conclusion="failure";calls.length=0;
    await assert.rejects(runReleaseSourcePreflight(input),/latest source CI is not successful/);
    assert.equal(calls.at(-1),ciPath);assert.equal(calls.length,9);
  } finally {globalThis.fetch=oldFetch;Date.now=oldNow;if(oldPath===undefined)delete process.env.PATH;else process.env.PATH=oldPath;}
});


test("critical source plan retains independent review and recovery requirements before any production GO",t=>{
  const local=localGitFixture(t,"apps/ulc-linz/src/auth.ts"),f=fixture(local),ci=ciFixture(local.candidate.sourceSha);
  const source=buildGitBoundShadowPlan({repositoryDir:local.dir,baseline:f.attested.baseline,candidate:f.attested.candidate});
  assert.equal(source.plan.risk,"CRITICAL");
  const evidence={format:"ulc-release-verified-evidence-v1",attested:f.attested,github:inspect(f),allowsRelease:false,deploymentAuthorized:false};
  const result=inspectReleasePreflight({evidence,source,ci:inspectCandidateSourceCI(ci),now});
  assert.ok(result.blockedPreflightChecks.includes("independent-exact-scope-review"));
  assert.ok(result.blockedPreflightChecks.includes("isolated-restore-proof"));
  assert.ok(result.checks.some(x=>x.checkId==="authenticated-plan-bound-production-approval"&&x.status==="BLOCKED"));
  assert.equal(result.preflightReady,false);
});


test("N4.3b composed readback: exact source, two Worker observations around six DB metadata calls, remaining gates BLOCKED (synthetic transport)",async t=>{
  const local=localGitFixture(t),accountId="a".repeat(32),uuid=n=>`${n.repeat(8)}-${n.repeat(4)}-${n.repeat(4)}-${n.repeat(4)}-${n.repeat(12)}`;
  const groups=["ulc_linz_security_event_ingest","ulc_linz_security_event_cleanup","ulc_linz_security_event_read"];
  const logins=["fixture_evidence_ingest","fixture_evidence_cleanup","fixture_evidence_read"];
  const roles=["neondb_owner","ulc_linz_application","ulc_linz_backup","ulc_linz_protected_retention",...groups,...logins];
  const wrap=result=>({success:true,result});
  const connection={host:"prod.neon.example.invalid",port:5432,database:"neondb",user:roles[0],password:"fixture-secret",caFile:"/protected/ca.pem"};
  const buildSha=local.baseline.sourceSha;
  function worker(prod){
    const name=prod?"appbasis-ulc-linz-production":"appbasis-ulc-linz",version=uuid(prod?"b":"a"),host=prod?connection.host:"stage.neon.example.invalid",database=prod?connection.database:"preview",app=(prod?"3":"1").repeat(32),audit=(prod?"4":"2").repeat(32);
    return {name,worker:wrap({name,subdomain:{enabled:true,previews_enabled:false},references:{domains:[]}}),deployment:wrap({deployments:[{id:uuid(prod?"d":"c"),versions:[{version_id:version,percentage:100}]}]}),version:wrap({id:version,resources:{bindings:[{name:"HYPERDRIVE",type:"hyperdrive",id:app},{name:"SECURITY_LOG_HYPERDRIVE",type:"hyperdrive",id:audit},{name:"APPBASIS_BUILD_SHA",type:"plain_text",text:buildSha},{name:"APPBASIS_BASE_URL",type:"plain_text",text:"https://"+name+".martin-irrgeher.workers.dev"}]}}),origins:[wrap({id:app,name:"app",origin:{scheme:"postgres",host,port:5432,database,user:roles[1]},caching:{disabled:true}}),wrap({id:audit,name:"audit",origin:{scheme:"postgres",host,port:5432,database,user:logins[0]},caching:{disabled:true}})]};
  }
  const stage=worker(false),production=worker(true),canary={kind:"ulc-linz-k04-canonical",gitSha:buildSha};
  const target=inspectReleaseTargetFingerprint({accountId,stage,production,canary});
  const dump=ddl=>["--","-- PostgreSQL database dump","--","","\\restrict A","",ddl,"","--","-- PostgreSQL database dump complete","--","","\\unrestrict A",""].join("\n");
  const shapeDump=dump("CREATE TABLE public.goal (id integer);"),ownerAclDump=dump("ALTER TABLE public.goal OWNER TO neondb_owner;");
  const catalog={database:"neondb",user:roles[0],readOnly:true,version:"170005",roles:roles.map(rolname=>({rolname,rolsuper:false,rolinherit:true,rolcreaterole:false,rolcreatedb:false,rolcanlogin:!groups.includes(rolname),rolreplication:false,rolbypassrls:false,rolconnlimit:-1,rolvaliduntil:null})),memberships:[],roleSettings:[],rights:[]};
  populateN4FixtureCatalog(catalog,logins);
  catalog.roleInventory=structuredClone(catalog.roles);
  catalog.membershipEdges=logins.map((login,i)=>[login,groups[i],roles[0],false,true,true]);
  catalog.memberships=roles.flatMap(a=>roles.filter(b=>a!==b).map(b=>[a,b,...(logins.includes(a)&&groups[logins.indexOf(a)]===b?[true,true,true,false]:[false,false,false,false])]));
  catalog.parameters=["session_replication_role"];catalog.parameterAcls=[];catalog.parameterRights=roles.map(r=>[r,"session_replication_role",{"SET":false,"ALTER SYSTEM":false,"SET WITH GRANT OPTION":false,"ALTER SYSTEM WITH GRANT OPTION":false}]);
  const securityRoleTrust={cleanupRoleSha256:hash(JSON.stringify({format:"ulc-release-db-role-v1",name:logins[1]})),readRoleSha256:hash(JSON.stringify({format:"ulc-release-db-role-v1",name:logins[2]}))};
  const acl=inspectReleaseEffectiveAclFingerprint({connection,catalog,securityRoleTrust});
  assert.equal(acl.effectiveAclFormat,"ulc-release-effective-acl-v4");
  const common={targetSha256:target.targetSha256,runtimeConfigSha256:target.runtimeConfigSha256,schema:{...local.baseline.schema,contract:buildSchemaDumpContract({shapeDump,ownerAclDump})}};
  const f=fixture({baseline:{...local.baseline,...common},candidate:{...local.candidate,...common},activeWorkerVersion:target.productionVersion}),ci=ciFixture(local.candidate.sourceSha);
  const aclTrust={...acl,securityRoleTrust,receiptSha256:f.attested.baseline.receiptSha256};
  const dir=mkdtempSync(join(tmpdir(),"ulc-live-preflight-"));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const log=join(dir,"db-calls");
  writeFileSync(join(dir,"gh"),"#!"+process.execPath+"\n"+`const fs=require('node:fs');const a=process.argv.slice(2);process.stdout.write(fs.readFileSync(a[a.indexOf('--bundle')+1],'utf8'));`,{mode:0o700});
  for(const cmd of ["pg_dump","psql"]){writeFileSync(join(dir,cmd),"#!"+process.execPath+"\n"+`
const fs=require('node:fs');const a=process.argv.slice(2);const assert=require('node:assert/strict');
assert.equal(process.env.PGSSLMODE,'verify-full');assert.equal(process.env.PGHOST,${JSON.stringify(connection.host)});assert.match(process.env.PGOPTIONS,/default_transaction_read_only=on/);assert.equal(process.env.PGUSER,'neondb_owner');assert.ok(a.every(x=>!x.includes('fixture-secret')));
fs.appendFileSync(${JSON.stringify(log)},${JSON.stringify(cmd+"\n")});
if(${JSON.stringify(cmd)}==='pg_dump'){assert.ok(a.includes('--schema-only'));process.stdout.write(a.includes('--no-owner')?${JSON.stringify(shapeDump)}:${JSON.stringify(ownerAclDump)});}
else{assert.ok(a.includes('-X'));assert.match(a.at(-1),/BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY/);assert.match(a.at(-1),/ROLLBACK;/);process.stdout.write(${JSON.stringify(JSON.stringify(catalog))});}
`,{mode:0o700});}
  const oldPath=process.env.PATH,oldFetch=globalThis.fetch,oldNow=Date.now;
  const list="/deployments?environment="+env+"&per_page=2&page=1",statusPath="/deployments/101/statuses?per_page=1&page=1",ciPath="/actions/workflows/"+ci.trust.workflowId+"/runs?branch=main&head_sha="+ci.sourceSha+"&event=push&per_page=1&page=1";
  const gh=new Map([[list,f.records.deployments],[statusPath,f.records.statuses],["/actions/runs/123",f.records.receiptRun],["/actions/runs/124",f.records.buildRun],["/actions/runs/123/jobs?per_page=100&page=1",f.records.receiptJobs],["/actions/runs/124/jobs?per_page=100&page=1",f.records.buildJobs],[ciPath,ci.history],["/actions/runs/125/jobs?per_page=100&page=1",ci.inventory]]);
  const sourceInput={repositoryDir:local.dir,receiptBytes:f.receiptBytes,artifactBytes:f.artifactBytes,signerTrust:f.signerTrust,trust:f.trust,ciTrust:ci.trust,token:"fixture-token",receiptBundleBytes:Buffer.from(JSON.stringify(f.receiptResult)),buildBundleBytes:Buffer.from(JSON.stringify(f.buildResult))};
  const events=[];
  try{
    process.env.PATH=dir+":"+oldPath;Date.now=()=>now;
    globalThis.fetch=async(url,options)=>{
      const u=new URL(url);assert.equal(options.method,"GET");assert.equal(options.redirect,"error");
      if(u.hostname==="api.github.com"){events.push("github");const path=url.slice(("https://api.github.com/repos/"+full).length);assert.ok(gh.has(path));return Response.json(gh.get(path));}
      if(u.hostname.endsWith(".workers.dev")){events.push("canary");return Response.json(canary);}
      assert.equal(u.hostname,"api.cloudflare.com");events.push("provider");const base="/client/v4/accounts/"+accountId;
      for(const row of [stage,production]){
        if(u.pathname===base+"/workers/workers/"+row.name)return Response.json(row.worker);
        if(u.pathname===base+"/workers/scripts/"+row.name+"/deployments")return Response.json(row.deployment);
        if(u.pathname===base+"/workers/scripts/"+row.name+"/versions/"+row.version.result.id)return Response.json(row.version);
        for(const origin of row.origins)if(u.pathname===base+"/hyperdrive/configs/"+origin.result.id)return Response.json(origin);
      }throw Error("unexpected read");
    };
    await assert.rejects(runReleaseLivePreflight({sourceInput,accountId,apiToken:"fixture-cloudflare-token",connection,aclTrust}),/exact expected source SHA/);
    await assert.rejects(runReleaseLivePreflight({sourceInput,accountId,apiToken:"fixture-cloudflare-token",connection,aclTrust,expectedSourceSha:"f".repeat(40)}),/signed candidate differs/);
    assert.equal(events.filter(x=>x!=="github").length,0);events.length=0;
    const result=await runReleaseLivePreflight({sourceInput,accountId,apiToken:"fixture-cloudflare-token",connection,aclTrust,expectedSourceSha:local.candidate.sourceSha});
    assert.equal(result.report.checks.filter(row=>row.status==="VERIFIED").length,5);
    assert.ok(!result.report.blockedPreflightChecks.includes("live-target-and-schema-match"));
    assert.ok(result.report.blockedPreflightChecks.includes("stage-acceptance"));
    assert.equal(result.report.status,"BLOCKED");assert.equal(result.report.preflightReady,false);assert.equal(result.allowsRelease,false);
    assert.equal(events.filter(x=>x==="github").length,10);assert.equal(events.filter(x=>x==="provider").length,20);assert.equal(events.filter(x=>x==="canary").length,2);
    assert.deepEqual(readFileSync(log,"utf8").trim().split("\n"),["pg_dump","pg_dump","psql","pg_dump","pg_dump","psql"]);
    assert.doesNotMatch(JSON.stringify(result),/fixture-secret|prod.neon.example.invalid|fixture_evidence_(?:ingest|cleanup|read)/);
    const {reportSha256,...r}=result.report;assert.equal(reportSha256,hash(JSON.stringify(r)));
    // Reuse the same provider + native-client transport fixture for the actual
    // legacy transition wrapper, not merely its pure subject constructor.
    const {observeLegacyTransition,prepareApprovedLegacyTransition}=await import("./ulc-linz-release-transition.mjs");
    const legacyTrust={deploymentId:101,runId:123,workflowId:11,sourceSha:buildSha,activeWorkerVersion:target.productionVersion};
    const legacyList="/deployments?environment="+env+"&per_page=1&page=1";
    gh.set(legacyList,[{...f.records.deployments[0],payload:{kind:"ulc-permanent-production-worker-live",mainSha:buildSha,runId:123,productionVersion:target.productionVersion,
      priorProductionVersion:uuid("e"),stageVersion:uuid("a"),stageUnchanged:true,databaseWrites:0,roleChanges:0,secretChanges:0,stageTrafficChanges:0,prodIngressWorkersDev:true,
      sourceMode:"canonical-protected-one-worker",sourceReviewedSha:buildSha,bundleDigest:d("3"),existingBackupRunId:999}}]);
    gh.set(statusPath,[{...f.records.statuses[0],description:"Permanent Production-only technical LIVE PASS; awaiting Fachabnahme",log_url:null}]);
    gh.set("/actions/runs/123",{...f.records.receiptRun,head_sha:buildSha,path:".github/workflows/ulc-linz-production-only-release.yml"});
    const oldSteps=["Require independent Production GO and exact new-main-only main runner BEFORE provider access",
      "READ-ONLY live Production latest signed Production baseline, source+main-CI, auth, Hyperdrives, G04-v17 Neon70 and existing K2 backup",
      "OFFLINE build reviewed permanent canonical JS for both Stage and Production; byte-identical with route ON (NO PROVIDER WRITE)",
      "Upload single NEW Production Worker version WITHOUT changing traffic; recheck every binding (NO STAGE)",
      "Immutable pre-deploy source/live fence; deploy ONLY checked Production version to 100%; smoke and URL ON",
      "Sign independent Permanent Production-only LIVE receipt; user Fachabnahme and Stage mirroring still separate"];
    gh.set("/actions/runs/123/jobs?per_page=100&page=1",{total_count:1,jobs:[{...f.records.receiptJobs.jobs[0],head_sha:buildSha,name:"production-only-worker",steps:oldSteps.map((name,i)=>({name,number:i+1,status:"completed",conclusion:"success"}))}]});
    const transitionInput={legacyTrust,anchor:{sourceSha:buildSha,activeWorkerVersion:target.productionVersion,databaseTargetSha256:acl.databaseTargetSha256,securityRoleTrust},token:"fixture-token",accountId,apiToken:"fixture-cloudflare-token",connection};
    events.length=0;writeFileSync(log,"");
    const transition=await observeLegacyTransition(transitionInput);
    assert.equal(transition.legacyLedgerReadVerified,true);assert.equal(transition.liveReadVerified,true);assert.equal(transition.referenceValuesApproved,false);
    assert.equal(transition.originalArtifactVerified,false);assert.equal(transition.allowsRelease,false);
    assert.equal(events.filter(x=>x==="github").length,12);assert.ok(events.slice(0,6).every(x=>x==="github"));assert.ok(events.slice(-6).every(x=>x==="github"));
    assert.equal(events.filter(x=>x==="provider").length,20);assert.equal(events.filter(x=>x==="canary").length,2);
    assert.deepEqual(readFileSync(log,"utf8").trim().split("\n"),["pg_dump","pg_dump","psql","pg_dump","pg_dump","psql"]);
    assert.doesNotMatch(transition.subjectBytes.toString("utf8"),/fixture-secret|prod.neon.example.invalid|fixture_evidence_(?:ingest|cleanup|read)|workerArtifactSha256/);
    const prepared=await prepareApprovedLegacyTransition({...transitionInput,approvedAnchorSha256:transition.anchorSha256,signerRunId:456});
    assert.ok(prepared.subjectBytes.equals(transition.subjectBytes));assert.equal(prepared.signatureVerified,false);assert.equal(prepared.allowsRelease,false);
    await assert.rejects(prepareApprovedLegacyTransition({...transitionInput,approvedAnchorSha256:d("f"),signerRunId:456}),/fresh legacy anchor differs/);

  }finally{globalThis.fetch=oldFetch;Date.now=oldNow;if(oldPath===undefined)delete process.env.PATH;else process.env.PATH=oldPath;}
});

test("N4.4 legacy transition binds latest old receipt, real run structure and stable observation without inventing an artifact",async t=>{
  const {inspectLegacyTransitionLedger}=await import("./ulc-linz-release-github-evidence.mjs");
  const {inspectLegacyTransition}=await import("./ulc-linz-release-transition.mjs");
  const {parseLegacyTransitionSubject,LEGACY_TRANSITION_PREDICATE}=await import("./ulc-linz-release-transition-contract.mjs");
  const {inspectLegacyTransitionAttestation}=await import("./ulc-linz-release-attested-inputs.mjs");
  const f=fixture(),v="11111111-2222-3333-4444-555555555555",old="11111111-2222-3333-4444-555555555556";
  const trust={deploymentId:101,runId:123,workflowId:11,sourceSha:git("1"),activeWorkerVersion:v};
  const deployments=[{...f.records.deployments[0],payload:{kind:"ulc-permanent-production-worker-live",mainSha:trust.sourceSha,runId:trust.runId,productionVersion:v,
    priorProductionVersion:old,stageVersion:old,stageUnchanged:true,databaseWrites:0,roleChanges:0,secretChanges:0,stageTrafficChanges:0,
    prodIngressWorkersDev:true,sourceReviewedSha:git("2"),sourceMode:"canonical-protected-one-worker",bundleDigest:d("3"),existingBackupRunId:999}}];
  const statuses=[{...f.records.statuses[0],description:"Permanent Production-only technical LIVE PASS; awaiting Fachabnahme",log_url:null}];
  const run={...f.records.receiptRun,head_sha:trust.sourceSha,path:".github/workflows/ulc-linz-production-only-release.yml"};
  const stepNames=[
    "Require independent Production GO and exact new-main-only main runner BEFORE provider access",
    "READ-ONLY live Production latest signed Production baseline, source+main-CI, auth, Hyperdrives, G04-v17 Neon70 and existing K2 backup",
    "OFFLINE build reviewed permanent canonical JS for both Stage and Production; byte-identical with route ON (NO PROVIDER WRITE)",
    "Upload single NEW Production Worker version WITHOUT changing traffic; recheck every binding (NO STAGE)",
    "Immutable pre-deploy source/live fence; deploy ONLY checked Production version to 100%; smoke and URL ON",
    "Sign independent Permanent Production-only LIVE receipt; user Fachabnahme and Stage mirroring still separate",
  ];
  const jobs={total_count:1,jobs:[{...f.records.receiptJobs.jobs[0],head_sha:trust.sourceSha,name:"production-only-worker",steps:stepNames.map((name,i)=>({name,number:i+1,status:"completed",conclusion:"success"}))}]};
  const input={trust,deployments,statuses,run,jobs,now},ledger=inspectLegacyTransitionLedger(input);
  assert.equal(ledger.legacyLedgerReadVerified,false);
  const live={format:"ulc-release-bootstrap-v1",referenceValuesApproved:false,baselineAuthenticated:false,allowsRelease:false,deploymentAuthorized:false,
    provider:{productionVersion:v,productionBuildSha:trust.sourceSha,productionDatabaseSha256:d("4"),targetSha256:d("5"),runtimeConfigSha256:d("6")},
    database:{databaseTargetSha256:d("4"),schema:f.attested.baseline.schema.contract,effectiveAclFormat:"ulc-release-effective-acl-v4",effectiveAclSha256:d("7"),referenceValuesApproved:false,allowsRelease:false,deploymentAuthorized:false}};
  const candidate=inspectLegacyTransition({first:ledger,live,last:ledger}),anchor=parseLegacyTransitionSubject(candidate.subjectBytes);
  assert.equal(anchor.legacy.legacyBundleDigest,d("3"));assert.equal("workerArtifactSha256" in anchor,false);
  assert.equal(candidate.status,"BLOCKED");assert.equal(candidate.liveReadVerified,false);assert.equal(candidate.originalArtifactVerified,false);
  const policy={anchorSha256:candidate.anchorSha256,signer:f.signerTrust.receiptSigner,signerRunId:456};
  const result=statement(LEGACY_TRANSITION_PREDICATE,candidate.anchorSha256,{kind:anchor.kind,anchorSha256:candidate.anchorSha256,runId:456,observedAt:at(-1000)});
  const signedInput={subjectBytes:candidate.subjectBytes,result,trust:policy,now};
  assert.equal(inspectLegacyTransitionAttestation(signedInput).signatureVerified,false);
  assert.throws(()=>inspectLegacyTransitionAttestation({...signedInput,trust:{...policy,anchorSha256:d("f")}}),/STOP/);
  assert.throws(()=>inspectLegacyTransitionAttestation({...signedInput,result:f.receiptResult}),/STOP/);
  assert.throws(()=>parseLegacyTransitionSubject(Buffer.concat([candidate.subjectBytes,Buffer.from("\n")])),/STOP/);
  assert.throws(()=>inspectLegacyTransition({first:ledger,live,last:{...ledger,status:{statusId:999}}}),/STOP/);
  assert.throws(()=>inspectLegacyTransition({first:ledger,live:{...live,provider:{...live.provider,productionBuildSha:git("9")}},last:ledger}),/STOP/);
  for(const mutate of [
    x=>x.deployments[0].id++,x=>x.deployments[0].payload.kind="ulc-generic-release-live-v1",x=>x.deployments[0].payload.databaseWrites=1,
    x=>x.statuses[0].state="failure",x=>x.statuses[0].log_url="https://github.com/foreign",x=>x.run.run_attempt++,
    x=>x.jobs.jobs[0].steps[3].conclusion="skipped",x=>x.run.head_repository={id:1,full_name:"foreign/repo"},
    x=>x.jobs.jobs[0].steps[4].number=1,x=>x.deployments=[],
  ]){const x=structuredClone(input);mutate(x);assert.throws(()=>inspectLegacyTransitionLedger(x),/STOP/);}
  // Stable semantic change cannot reuse an independently approved anchor.
  const changed=inspectLegacyTransition({first:ledger,last:ledger,live:{...live,database:{...live.database,effectiveAclSha256:d("8")}}});
  assert.notEqual(changed.anchorSha256,candidate.anchorSha256);
  assert.throws(()=>inspectLegacyTransitionAttestation({...signedInput,subjectBytes:changed.subjectBytes}),/STOP/);
  // The actual read wrapper obtains its own bounded snapshots (synthetic transport).
  const {readLegacyTransitionLedger}=await import("./ulc-linz-release-github-evidence.mjs");
  const {verifyLegacyTransitionAttestation}=await import("./ulc-linz-release-attested-inputs.mjs");
  const dir=mkdtempSync(join(tmpdir(),"ulc-transition-fixture-"));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  writeFileSync(join(dir,"gh"),"#!"+process.execPath+"\n"+`
const fs=require("node:fs");const args=process.argv.slice(2);
if(!args.includes("--deny-self-hosted-runners")||!args.includes(${JSON.stringify(LEGACY_TRANSITION_PREDICATE)})||!args.includes(${JSON.stringify(policy.signer.controllerSha)}))process.exit(1);
process.stdout.write(fs.readFileSync(args[args.indexOf("--bundle")+1],"utf8"));
`,{mode:0o700});
  const oldFetch=globalThis.fetch,oldNow=Date.now,oldPath=process.env.PATH;
  const list="/deployments?environment="+env+"&per_page=1&page=1",statusPath="/deployments/101/statuses?per_page=1&page=1";
  const data=new Map([[list,deployments],[statusPath,statuses],["/actions/runs/123",run],["/actions/runs/123/jobs?per_page=100&page=1",jobs]]);
  const calls=[];
  try{
    Date.now=()=>now;process.env.PATH=dir+":"+oldPath;
    globalThis.fetch=async(url,opts)=>{
      const prefix="https://api.github.com/repos/"+full;
      assert.ok(url.startsWith(prefix));const path=url.slice(prefix.length);
      assert.equal(opts.method,"GET");assert.equal(opts.redirect,"error");assert.equal(opts.headers.Authorization,"Bearer fixture-token");
      assert.ok(data.has(path));calls.push(path);return new Response(JSON.stringify(data.get(path)));
    };
    const read=await readLegacyTransitionLedger({trust,token:"fixture-token"});
    assert.equal(read.legacyLedgerReadVerified,true);assert.equal(read.allowsRelease,false);
    assert.equal(calls.length,6);assert.deepEqual(calls.slice(-2),[list,statusPath]);
    const verified=verifyLegacyTransitionAttestation({subjectBytes:candidate.subjectBytes,bundleBytes:Buffer.from(JSON.stringify(result)),trust:policy});
    assert.equal(verified.signatureVerified,true);assert.equal(verified.baselineAuthenticated,false);
    assert.equal(verified.originalArtifactVerified,false);
    const good=globalThis.fetch;let count=0;
    globalThis.fetch=async(url,opts)=>url.endsWith(list)&&++count===2?new Response(JSON.stringify([{...deployments[0],id:102}])):good(url,opts);
    await assert.rejects(readLegacyTransitionLedger({trust,token:"fixture-token"}),/latest legacy record differs/);
  }finally{globalThis.fetch=oldFetch;Date.now=oldNow;if(oldPath===undefined)delete process.env.PATH;else process.env.PATH=oldPath;}

});
