import {test} from "node:test";
import assert from "node:assert/strict";
import {classifyK03b,sourceManifest} from "./ulc-linz-k03b-source-inventory.mjs";

test("K03b maps equal source to unchanged, not a second implementation",()=>{
  assert.equal(classifyK03b({main:"a",stage:"a",production:"a"}),"shared-unchanged");
  assert.equal(classifyK03b({main:"a",stage:"b",production:"b"}),"shared-candidate-drift");
  assert.equal(classifyK03b({main:"a",stage:"b",production:"a"}),"stage-only");
  assert.equal(classifyK03b({main:"a",stage:"a",production:"b"}),"production-only");
  assert.equal(classifyK03b({main:"a",stage:"b",production:"c"}),"mixed-drift");
});

test("K03b inventory keeps missing and mixed paths visible and ordered",()=>{
  const report=sourceManifest(new Map([["b","x"]]),
    new Map([["a","y"],["b","x"]]),new Map([["a","y"],["b","x"]]));
  assert.deepEqual(report.files.map(x=>x.path),["a","b"]);
  assert.equal(report.files[0].main,null);
  assert.equal(report.files[0].classification,"shared-candidate-drift");
  assert.equal(report.summary["shared-unchanged"],1);
  assert.equal(report.needsCanonicalMigration,true);
});
