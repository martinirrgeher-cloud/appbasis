import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { verifyUlcT11DocumentationCandidate } from "./ulc-linz-t11-candidate-attestation.mjs";

const root=dirname(dirname(fileURLToPath(import.meta.url)));
const load=async()=>JSON.parse(await readFile(join(root,
  "apps/ulc-linz/privacy/t11-documentation-candidate-attestation.json"),"utf8"));
test("T11 pins the reviewed runtime, SQL, group-rights tests, and historical T10 without live GO",async()=>{
  const result=await verifyUlcT11DocumentationCandidate(root);
  assert.equal(result.status,"candidate-technical-only");
  assert.equal(result.verifiedSourceCount,16);
  assert.equal(result.verifiedTestCount,9);
  assert.equal(result.manifestMigrationCount,48);
  for(const key of ["legalApproved","deploymentAuthorized",
      "productionMigrationAuthorized","liveFunctionalAcceptance"])
    assert.equal(result[key],false,key);
});
test("K03b keeps original T11 Postgres provenance without repinning canonical source",async()=>{
  const candidate="39e2be22c5340dc01519404d17a3987274f938c1";
  const path="apps/ulc-linz/worker/postgres.ts";
  const expected="bc5e22aaef1305d0cbae0820aacacf70c57d46a1";
  const source=spawnSync("git",["show",candidate+":"+path],
    {cwd:root,encoding:null,maxBuffer:4_000_000});
  assert.equal(source.status,0);
  const bytes=source.stdout;
  const sha=createHash("sha1")
    .update("blob "+bytes.length+"\0","utf8").update(bytes).digest("hex");
  assert.equal(sha,expected);
  const manifest=await load();
  const entry=manifest.reviewedSource.find(x=>x.path===path);
  assert.equal(entry?.gitBlobSha,expected);
  const result=await verifyUlcT11DocumentationCandidate(root);
  assert.equal(result.verifiedSourceCount,16);
  // Even an EXISTING, but unrelated, source blob must not re-pin T11.
  const tampered={...manifest,reviewedSource:manifest.reviewedSource.map(x=>
    x.path===path?{...x,gitBlobSha:"47b8dd3204040bfbd20a317f973c6e1184178e13"}:x)};
  await assert.rejects(verifyUlcT11DocumentationCandidate(root,tampered),
    /ULC T11 candidate review denied/);
});

test("K03b keeps every originally signed T11 source and test SHA bound to the reviewed commit",async()=>{
  const evidence=await load();
  const reviewed="39e2be22c5340dc01519404d17a3987274f938c1";
  assert.equal(evidence.reviewedSource.length,16);
  assert.equal(evidence.reviewedTests.length,9);
  for(const entry of [...evidence.reviewedSource,...evidence.reviewedTests]) {
    const source=spawnSync("git",["show",reviewed+":"+entry.path],
      {cwd:root,encoding:null,maxBuffer:4_000_000});
    assert.equal(source.status,0,entry.path);
    const original=source.stdout;
    const sha=bytes=>createHash("sha1")
      .update("blob "+bytes.length+"\\0","utf8").update(bytes).digest("hex");
    if(entry.path==="apps/ulc-linz/test/t10-scoped-lifecycle-evidence.test.ts"){
      // The signed 2026-12-04 follow-up changes the T10 scope regression
      // and its manifest together. Prove BOTH immutable Git objects.
      assert.equal(sha(original),"dbaee8f7de735b78978a9654b66dddada984025e");
      const followup=spawnSync("git",["show",
        "f1c80017bbd93f3766cfc6c3cc9037affc339b06:"+entry.path],
        {cwd:root,encoding:null,maxBuffer:4_000_000});
      assert.equal(followup.status,0,entry.path);
      assert.equal(sha(followup.stdout),entry.gitBlobSha,entry.path);
      assert.equal(entry.gitBlobSha,"ea3db8ef1527a5bab7bb689f8efdfbb8871d980e");
    }else{
      assert.equal(sha(original),entry.gitBlobSha,entry.path);
    }
  }
  const result=await verifyUlcT11DocumentationCandidate(root);
  assert.equal(result.verifiedSourceCount,16);
  assert.equal(result.verifiedTestCount,9);
});

test("T11 candidate fails closed on tampering, missing security scope or attempted authorization",async()=>{
  const valid=await load();
  const cases=[
    {...valid,appId:"other"},
    {...valid,scope:"public"},
    {...valid,candidateOnly:false},
    {...valid,limitations:{...valid.limitations,deployment:"authorized"}},
    {...valid,limitations:{...valid.limitations,privateMedia:"enabled"}},
    {...valid,limitations:{...valid.limitations,historicalT10:"repinned"}},
    {...valid,historicT10:{...valid.historicT10,gitBlobSha:"f".repeat(40)}},
    {...valid,reviewedSource:valid.reviewedSource.slice(1)},
    {...valid,reviewedSource:valid.reviewedSource.map((r,i)=>
      i===0?{...r,gitBlobSha:"f".repeat(40)}:r)},
    {...valid,reviewedSource:valid.reviewedSource.map((r,i)=>
      i===0?{...r,path:"apps/ulc-linz/worker/index.ts"}:r)},
    {...valid,reviewedTests:valid.reviewedTests.slice(1)},
    {...valid,reviewedTests:valid.reviewedTests.map((r,i)=>
      i===0?{...r,gitBlobSha:"f".repeat(40)}:r)},
  ];
  for(const changed of cases){
    await assert.rejects(verifyUlcT11DocumentationCandidate(root,changed),
      /ULC T11 candidate review denied/);
  }
});
