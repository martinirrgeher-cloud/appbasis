import test from "node:test";
import assert from "node:assert/strict";
import {analyzeCallgraph} from "./ulc-linz-callgraph-audit.mjs";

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
