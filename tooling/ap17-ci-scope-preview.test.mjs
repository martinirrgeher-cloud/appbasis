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
