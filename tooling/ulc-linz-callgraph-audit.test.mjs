import test from "node:test";
import assert from "node:assert/strict";
import {analyzeCallgraph,buildTestInventory} from "./ulc-linz-callgraph-audit.mjs";

const files=[
  ".github/workflows/ci.yml","package.json",
  "tooling/active.mjs","tooling/active.test.mjs",
  "tooling/lost.test.mjs","tooling/unused.mjs",
  "apps/ulc-linz/test/worker.test.ts",
  "apps/ulc-linz/worker/index.ts","apps/ulc-linz/worker/shared.ts",
];
const contents=new Map([
  [".github/workflows/ci.yml","on: pull_request\nrun: node tooling/active.mjs"],
  ["package.json",'{"scripts":{"verify":"node --test tooling/active.test.mjs"}}'],
  ["tooling/active.mjs",'import {name} from "../apps/ulc-linz/worker/shared.ts";'],
  ["tooling/active.test.mjs",'import "./active.mjs";'],
  ["tooling/lost.test.mjs",'import "../tooling/unused.mjs";'],
  ["tooling/unused.mjs","export const abandoned = true;"],
  ["apps/ulc-linz/test/worker.test.ts",'import "../worker/index.ts";'],
  ["apps/ulc-linz/worker/index.ts",'import "./shared.ts";'],
  ["apps/ulc-linz/worker/shared.ts","export const name = 1;"],
]);
test("tracked workflows, package scripts, Vitest and Worker roots reach source dependencies",()=>{
  const r=analyzeCallgraph({files,contents});
  assert.equal(r.sourceFiles,9);
  assert.equal(r.workflowFiles,1);
  assert.equal(r.testFiles,3);
  assert.equal(r.toolingTests,2);
  assert.equal(r.unreachedTooling,2);
  assert.ok(r.staticUnreferencedTooling.includes("tooling/lost.test.mjs"));
  assert.ok(!r.staticUnreferencedTooling.includes("tooling/active.mjs"));
  assert.equal(r.safety.includes("before deleting"),true);
});
test("no source content is never treated as proof of an orphan",()=>{
  const reduced=new Map(contents);
  reduced.delete("tooling/active.mjs");
  const r=analyzeCallgraph({files,contents:reduced});
  assert.equal(r.unknownContent,1);
  assert.ok(!r.staticUnreferencedTooling.includes("tooling/active.mjs"));
});


test("inventory tracks package-relative tests, workflow mentions and unreferenced tests without declaring them obsolete",()=>{
  const paths=[...files,"apps/ulc-linz/package.json","apps/ulc-linz/test/roles.postgres.e2e.test.ts","apps/ulc-linz/test/discovery.spec.ts","apps/ulc-linz/proposals/example/migrations/0001.sql","tooling/check.sql"];
  const bodies=new Map(contents);
  bodies.set("apps/ulc-linz/package.json",JSON.stringify({scripts:{pg:"vitest run ./test/roles.postgres.e2e.test.ts",missing:"vitest run ./test/missing.test.ts"}}));
  bodies.set(".github/workflows/ci.yml","run: node --test tooling/active.test.mjs");
  const report=buildTestInventory({files:paths,contents:bodies});
  const byPath=new Map(report.testFiles.map(entry=>[entry.path,entry]));
  assert.equal(report.summary.tests,5);
  assert.equal(report.summary.explicitReferences,2);
  assert.equal(report.summary.noExplicitReference,3);
  assert.equal(report.summary.byArea["ulc-linz"],3);
  assert.deepEqual(byPath.get("tooling/active.test.mjs").explicitReferences,[".github/workflows/ci.yml","package.json#verify"]);
  assert.deepEqual(byPath.get("apps/ulc-linz/test/roles.postgres.e2e.test.ts").explicitReferences,["apps/ulc-linz/package.json#pg"]);
  assert.equal(byPath.get("apps/ulc-linz/test/roles.postgres.e2e.test.ts").kind,"postgres-candidate");
  assert.equal(byPath.get("apps/ulc-linz/test/discovery.spec.ts").disposition,"UNREVIEWED");
  assert.deepEqual(report.migrationCandidates,["apps/ulc-linz/proposals/example/migrations/0001.sql"]);
  assert.equal(report.summary.unresolvedReferences,1);
});

test("ambiguous or missing source cannot imply resolved test selection",()=>{
  const paths=["package.json","apps/a/package.json","apps/a/test/shared.test.ts","test/shared.test.ts",".github/workflows/ci.yml"];
  const bodies=new Map([["package.json","not json"],["apps/a/package.json",JSON.stringify({scripts:{test:"vitest run test/shared.test.ts"}})]]);
  const report=buildTestInventory({files:paths,contents:bodies});
  assert.equal(report.summary.explicitReferences,0);
  assert.equal(report.summary.unresolvedReferences,1);
  assert.deepEqual(report.unknownSources,[".github/workflows/ci.yml","package.json"]);
  assert.ok(report.testFiles.every(entry=>entry.disposition==="UNREVIEWED"));
});
