import {test} from "node:test";
import assert from "node:assert/strict";
import {canonicalArchiveTocList} from "./ulc-linz-schema-archive-order.mjs";

test("canonical TOC rendering orders complete entries, retaining IDs, ACL and owner",()=>{
  const a="; Archive created at now\n4; 1259 42 TABLE public thing owner\n7; 0 0 ACL public TABLE thing owner\n";
  const b="; Other archive header\n9; 0 0 ACL public TABLE thing owner\n8; 1259 88 TABLE public thing owner\n";
  assert.equal(canonicalArchiveTocList(a),"7; 0 0 ACL public TABLE thing owner\n4; 1259 42 TABLE public thing owner\n");
  assert.equal(canonicalArchiveTocList(b),"9; 0 0 ACL public TABLE thing owner\n8; 1259 88 TABLE public thing owner\n");
  assert.equal(canonicalArchiveTocList(a.replace("thing owner","thing other")),"7; 0 0 ACL public TABLE thing owner\n4; 1259 42 TABLE public thing other\n");
});
test("unsupported, missing or ambiguous entries cannot silently disappear",()=>{
  const line="4; 1259 42 TABLE public thing owner\n";
  for(const bad of ["; only header\n",line+"unparseable\n",line+line.replace("4;","7;"),line+line.replace("thing","another"),null]){
    assert.throws(()=>canonicalArchiveTocList(bad));
  }
});
