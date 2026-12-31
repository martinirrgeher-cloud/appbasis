import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { inspectReleaseAttestationClaims, verifyReleaseAttestations, RECEIPT_PREDICATE, BUILD_PREDICATE } from "./ulc-linz-release-attested-inputs.mjs";

const hash=x=>createHash("sha256").update(x).digest("hex");
const d=x=>x.repeat(64),git=x=>x.repeat(40);
const now=Date.parse("2026-12-31T12:00:00.000Z");
const at=offset=>new Date(now+offset).toISOString();
const statement=(predicateType,sha,predicate)=>[{verificationResult:{statement:{
  _type:"https://in-toto.io/Statement/v1",predicateType,subject:[{name:"subject",digest:{sha256:sha}}],predicate,
}}}];
function fixture() {
  const artifactBytes=Buffer.from("exact opaque Worker package");
  const schema={replayManifestSha256:d("a"),contract:{format:"pg-dump-schema-ddl-v1",shapeSha256:d("b"),ownerAclDdlSha256:d("c")}};
  const base={sourceSha:git("1"),treeSha:git("2"),workerArtifactSha256:d("3"),runtimeConfigSha256:d("4"),targetSha256:d("5"),schema};
  const receipt={kind:"ulc-release-receipt-v1",...base,activeWorkerVersion:"worker-v1",previousReceiptSha256:d("6"),runId:123,recordedAt:at(-86400000)};
  const receiptBytes=Buffer.from(JSON.stringify(receipt)),receiptSha256=hash(receiptBytes);
  const rp={kind:receipt.kind,receiptSha256,sourceSha:base.sourceSha,targetSha256:base.targetSha256,runId:receipt.runId,recordedAt:receipt.recordedAt};
  const bp={kind:"ulc-release-build-v1",...base,sourceSha:git("7"),treeSha:git("8"),workerArtifactSha256:hash(artifactBytes),
    runId:124,issuedAt:at(-60000),expiresAt:at(60000)};
  const trust={targetSha256:base.targetSha256,receiptSigner:{workflowPath:".github/workflows/receipt.yml",controllerSha:git("9")},
    buildSigner:{workflowPath:".github/workflows/build.yml",controllerSha:git("a")},maxBuildAgeMs:86400000};
  return {receiptBytes,artifactBytes,receiptResult:statement(RECEIPT_PREDICATE,receiptSha256,rp),
    buildResult:statement(BUILD_PREDICATE,hash(artifactBytes),bp),trust,now};
}
const body=result=>result[0].verificationResult.statement;
const inspect=f=>inspectReleaseAttestationClaims(f);
test("semantic claims bind exact bytes, identities and external policy without claiming signature authority",()=>{
  const f=fixture(),p=inspect(f);
  assert.equal(p.baseline.receiptSha256,hash(f.receiptBytes));
  assert.equal(p.candidate.workerArtifactSha256,hash(f.artifactBytes));
  assert.equal(p.receiptSignatureVerified,false);
  assert.equal(p.buildSignatureVerified,false);
  assert.equal(p.latestReceiptVerified,false);
  assert.equal(p.allowsRelease,false);
  assert.equal(p.deploymentAuthorized,false);
  assert.throws(()=>p.candidate.schema.contract.shapeSha256="bad",TypeError);
  const another=fixture();another.trust.buildSigner.controllerSha=git("b");
  assert.notEqual(inspect(another).candidate.buildEvidenceSha256,p.candidate.buildEvidenceSha256);
});
test("subject, predicate type, artifact bytes, claims and target mismatch stop",()=>{
  for(const mutate of [
    f=>{f.receiptBytes=Buffer.from(f.receiptBytes.toString()+"\n");},
    f=>{f.artifactBytes=Buffer.from("different artifact");},
    f=>{body(f.receiptResult).subject[0].digest.sha256=d("e");},
    f=>{body(f.buildResult).subject.push(body(f.buildResult).subject[0]);},
    f=>{body(f.buildResult).predicateType=RECEIPT_PREDICATE;},
    f=>{body(f.buildResult).predicate.workerArtifactSha256=d("e");},
    f=>{body(f.buildResult).predicate.targetSha256=d("e");},
    f=>{body(f.receiptResult).predicate.runId++;},
    f=>{body(f.buildResult).predicate.allowsRelease=true;},
    f=>{f.trust.targetSha256=d("e");},
    f=>{f.buildResult.push(f.buildResult[0]);},
    f=>{f.receiptResult=[];},
    f=>{f.trust.buildSigner.workflowPath="../unknown.yml";},
  ]) {const f=fixture();mutate(f);assert.throws(()=>inspect(f),/STOP/);}
});
test("canonical receipt cannot contain duplicate fields even with matching subject digest",()=>{
  const f=fixture();
  f.receiptBytes=Buffer.from(f.receiptBytes.toString().replace('{"kind":','{"kind":"ulc-release-receipt-v1","kind":'));
  const sha=hash(f.receiptBytes);body(f.receiptResult).subject[0].digest.sha256=sha;body(f.receiptResult).predicate.receiptSha256=sha;
  assert.throws(()=>inspect(f),/non-canonical receipt/);
});
test("expiry boundary, future timestamps, invalid signed interval and foreign schema block",()=>{
  for(const mutate of [
    f=>{f.now=Date.parse(body(f.buildResult).predicate.expiresAt);},
    f=>{body(f.buildResult).predicate.issuedAt=at(1);},
    f=>{body(f.buildResult).predicate.expiresAt=at(31*86400000);},
    f=>{body(f.buildResult).predicate.expiresAt="2026-02-31T12:00:00.000Z";},
    f=>{body(f.buildResult).predicate.schema.contract.shapeSha256="invalid";},
  ]) {const f=fixture();mutate(f);assert.throws(()=>inspect(f));}
  const f=fixture();f.now=Date.parse(body(f.buildResult).predicate.expiresAt)-1;
  assert.equal(inspect(f).candidate.workerArtifactSha256,hash(f.artifactBytes));
});
test("CLI orchestration fixture verifies exact private subject, protected signer flags and fail-closed exit (not a signature test)",t=>{
  const f=fixture(),dir=mkdtempSync(join(tmpdir(),"ulc-attest-cli-fixture-"));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  // A deliberately fake executable tests transport and command construction
  // only. Real GitHub signature/trust-root verification is not simulated as
  // live evidence and no token/network access is required by this test.
  const calls=join(dir,"calls.jsonl");
  const tool=join(dir,"gh");
  writeFileSync(tool,"#!"+process.execPath+"\n"+`
const fs=require("node:fs");
const crypto=require("node:crypto");
const a=process.argv.slice(2);
const get=k=>a[a.indexOf(k)+1];
const subject=fs.readFileSync(a[2]);
const sha=crypto.createHash("sha256").update(subject).digest("hex");
const bundle=JSON.parse(fs.readFileSync(get("--bundle"),"utf8"));
fs.appendFileSync(process.env.ULC_TEST_CALLS,JSON.stringify({a,sha,cwd:process.cwd(),mode:fs.statSync(a[2]).mode&511})+"\\n");
if(process.env.ULC_TEST_FAIL==="1")process.exit(1);
process.stdout.write(JSON.stringify(bundle));
`,{mode:0o700});
  const oldPath=process.env.PATH,oldCalls=process.env.ULC_TEST_CALLS,oldFail=process.env.ULC_TEST_FAIL,oldNow=Date.now;
  try {
    process.env.PATH=dir+":"+oldPath;process.env.ULC_TEST_CALLS=calls;process.env.ULC_TEST_FAIL="0";Date.now=()=>now;
    const input={receiptBytes:f.receiptBytes,artifactBytes:f.artifactBytes,trust:f.trust,
      receiptBundleBytes:Buffer.from(JSON.stringify(f.receiptResult)),buildBundleBytes:Buffer.from(JSON.stringify(f.buildResult))};
    const output=verifyReleaseAttestations(input);
    assert.equal(output.latestReceiptVerified,false);assert.equal(output.allowsRelease,false);
    const entries=readFileSync(calls,"utf8").trim().split("\n").map(JSON.parse);
    assert.equal(entries.length,2);
    for(const [i,e] of entries.entries()){
      const cfg=i===0?f.trust.receiptSigner:f.trust.buildSigner,get=k=>e.a[e.a.indexOf(k)+1];
      assert.deepEqual(e.a.slice(0,2),["attestation","verify"]);
      assert.equal(get("--repo"),"martinirrgeher-cloud/appbasis");
      assert.equal(get("--source-ref"),"refs/heads/main");
      assert.equal(get("--source-digest"),cfg.controllerSha);
      assert.equal(get("--signer-digest"),cfg.controllerSha);
      assert.equal(get("--predicate-type"),i===0?RECEIPT_PREDICATE:BUILD_PREDICATE);
      assert.equal(get("--cert-identity"),"https://github.com/martinirrgeher-cloud/appbasis/"+cfg.workflowPath+"@refs/heads/main");
      assert.ok(e.a.includes("--deny-self-hosted-runners"));
      assert.equal(e.mode,0o600);
      assert.equal(e.sha,hash(i===0?f.receiptBytes:f.artifactBytes));
    }
    process.env.ULC_TEST_FAIL="1";
    assert.throws(()=>verifyReleaseAttestations(input),/verification failed/);
  } finally {Date.now=oldNow;
    for(const [key,value] of [["PATH",oldPath],["ULC_TEST_CALLS",oldCalls],["ULC_TEST_FAIL",oldFail]]) {
      if(value===undefined)delete process.env[key];else process.env[key]=value;
    }
  }
});
