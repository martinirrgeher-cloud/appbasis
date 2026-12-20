import test from "node:test";
import assert from "node:assert/strict";
import { previewScope } from "./ap17-ci-scope-preview.mjs";
test("shadow planner never authorizes skipping checks for invalid inputs",()=>{
  for(const input of [undefined,null,{}, {event:"push"}, {event:"pull_request",base:"bad",head:"bad"}]){
    const result=previewScope(input);
    assert.equal(result.scope,"full");
    assert.deepEqual(result.required,["all"]);
    assert.equal(result.activation,false);
  }
});
