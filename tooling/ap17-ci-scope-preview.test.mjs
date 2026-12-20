import test from "node:test";
import assert from "node:assert/strict";
import { previewScope, dependencyClosure } from "./ap17-ci-scope-preview.mjs";
test("shadow planner never authorizes skipping checks for invalid inputs",()=>{
  for(const input of [undefined,null,{}, {event:"push"}, {event:"pull_request",base:"bad",head:"bad"}]){
    const result=previewScope(input);
    assert.equal(result.scope,"full");
    assert.deepEqual(result.required,["all"]);
    assert.equal(result.activation,false);
  }
});

const m=(root,name,deps={})=>({root,manifest:{name:"@appbasis/"+name,dependencies:deps}});
const inventory=[m("packages/database","database"),m("modules/plans","plans",{"@appbasis/database":"workspace:*"}),m("apps/ulc-linz","ulc",{"@appbasis/plans":"workspace:*"}),m("apps/other","other",{"@appbasis/database":"workspace:*"})];
test("manifest closure includes reverse consumers and forward dependencies",()=>{
  assert.deepEqual(dependencyClosure(inventory,["modules/plans/src/index.ts"]),{affected:["@appbasis/plans","@appbasis/ulc"],workspaceChecks:["@appbasis/database","@appbasis/plans","@appbasis/ulc"]});
  assert.equal(dependencyClosure(inventory,["packages/database/src/index.ts"]).affected.length,4);
});
test("manifest closure rejects unknown paths, dependencies and cycles",()=>{
  assert.throws(()=>dependencyClosure(inventory,["tooling/ci.mjs"]));
  assert.throws(()=>dependencyClosure([...inventory,m("apps/missing","missing",{"@appbasis/unknown":"workspace:*"})],["apps/ulc-linz/a.ts"]));
  assert.throws(()=>dependencyClosure([m("apps/a","a",{"@appbasis/b":"workspace:*"}),m("apps/b","b",{"@appbasis/a":"workspace:*"})],["apps/a/a.ts"]));
});

import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
test("shadow planner evaluates exact Git commits but never authorizes skips",()=>{
  const cwd=mkdtempSync(join(tmpdir(),"ap17-"));
  const git=(...args)=>execFileSync("git",args,{cwd,encoding:"utf8",stdio:["ignore","pipe","pipe"]}).trim();
  try{
    git("init");git("config","user.email","test@example.invalid");git("config","user.name","Test");
    mkdirSync(join(cwd,"modules/plans/src"),{recursive:true});
    writeFileSync(join(cwd,"modules/plans/package.json"),JSON.stringify({name:"@appbasis/plans"}));
    writeFileSync(join(cwd,"modules/plans/src/index.ts"),"export const n=1;");
    git("add",".");git("commit","-m","base");const base=git("rev-parse","HEAD");
    writeFileSync(join(cwd,"modules/plans/src/index.ts"),"export const n=2;");
    git("commit","-am","change");const head=git("rev-parse","HEAD");
    const result=previewScope({event:"pull_request",base,head,cwd});
    assert.equal(result.scope,"workspace-candidate");
    assert.deepEqual(result.candidate.affected,["@appbasis/plans"]);
    assert.deepEqual(result.required,["all"]);assert.equal(result.activation,false);
    assert.equal(previewScope({event:"pull_request",base:head,head:base,cwd}).scope,"full");
    writeFileSync(join(cwd,"modules/plans/package.json"),JSON.stringify({name:"@appbasis/plans",version:"1.0.0"}));
    git("commit","-am","manifest");assert.equal(previewScope({event:"pull_request",base:head,head:git("rev-parse","HEAD"),cwd}).scope,"full");
  }finally{rmSync(cwd,{recursive:true,force:true});}
});
