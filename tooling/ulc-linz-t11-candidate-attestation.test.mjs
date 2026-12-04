import assert from "node:assert/strict";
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
