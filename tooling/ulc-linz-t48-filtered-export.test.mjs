// B36: retain bounded export input validation and fail-closed source guards.
// Obsolete signed T45–T48 Worker reconstruction was removed from per-push CI.
import test from "node:test";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {runInNewContext} from "node:vm";
import {
  t48ValidateVisibleExportSelection,T48_SERVER_VALIDATOR,
  patchT48CatalogUi,patchT48CatalogRouter,patchT48SingleSheetWorkbook,
} from "./ulc-linz-t48-filtered-export.mjs";

const requireApp=createRequire(new URL("../apps/ulc-linz/package.json",import.meta.url));
const ts=requireApp("typescript");
const compile=source=>ts.transpileModule(source,{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
  reportDiagnostics:true,
});
const allowed=["a","b","z"];
test("Read-only POST subset validates a single, bounded, unique, authorized ID list",()=>{
  assert.deepEqual(t48ValidateVisibleExportSelection({itemIds:["z","a"]},allowed),["z","a"]);
  for(const payload of [
    null,{},[],{itemIds:[]},{itemIds:["a","a"]},{itemIds:["foreign"]},
    {itemIds:[7]},{itemIds:[""]},{itemIds:["a"],includeAll:true},
    {itemIds:Array.from({length:4001},()=> "a")},
  ])assert.throws(()=>t48ValidateVisibleExportSelection(payload,allowed),/T48/);
  const bytes="x".repeat(129);
  assert.throws(()=>t48ValidateVisibleExportSelection({itemIds:[bytes]},[bytes]),/T48/);
});
test("The exact generated TypeScript backend validator matches the JS-tested contract",()=>{
  const text=compile(T48_SERVER_VALIDATOR+"\nexports.validate=t48ValidateVisibleExportSelection;").outputText;
  const exports={};
  runInNewContext(text,{exports,Set,Object,Array,Error});
  assert.deepEqual([...exports.validate({itemIds:["z","a"]},allowed)],["z","a"]);
  assert.throws(()=>exports.validate({itemIds:["z","z"]},allowed),/T48 INVALID EXPORT IDS/);
  assert.throws(()=>exports.validate({itemIds:["foreign"]},allowed),/T48 ID NOT IN AUTHORIZED/);
});
test("Always reject attempts to patch wrong, unrelated or already changed sources",()=>{
  assert.throws(()=>patchT48CatalogUi("unrelated"),/T48 SOURCE STOP/);
  assert.throws(()=>patchT48CatalogRouter("unrelated"),/T48 SOURCE STOP/);
  assert.throws(()=>patchT48SingleSheetWorkbook("unrelated"),/T48 SOURCE STOP/);
});
