import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { loadSchemaReplay, verifySchemaReplay, HISTORICAL_SOURCE_COUNT } from "./ulc-linz-schema-replay-contract.mjs";

const read=path=>readFileSync(new URL("../"+path,import.meta.url));
const fixture=()=>({manifest:JSON.parse(read("tooling/ulc-linz-schema-replay-manifest.json")),app:JSON.parse(read("apps/ulc-linz/appbasis.database.json")),read});
test("actual immutable migration prefix and registered complete source inventory",()=>{
  const plan=loadSchemaReplay();
  assert.ok(plan.entries.length>=HISTORICAL_SOURCE_COUNT);
  assert.equal(plan.entries.filter(e=>e.mode==="data-only").length,1);
  assert.equal(plan.entries.filter(e=>e.mode==="t29-shape").length,1);
  const projected=plan.entries.find(e=>e.mode==="t29-shape").sql;
  assert.match(projected,/CREATE TABLE IF NOT EXISTS public\.ulc_linz_exercise_option/);
  assert.match(projected,/ADD CONSTRAINT ulc_linz_exercise_parameter_key_check/);
  assert.doesNotMatch(projected,/BEGIN;|WITH orgs|GRANT |current_database/);
  assert.equal(plan.allowsRelease,false);
});
test("reordered, rewritten, removed or undigested historical sources fail closed",()=>{
  for(const mutate of [
    x=>x.manifest.entries.reverse(),
    x=>x.manifest.entries.splice(1,1),
    x=>x.manifest.entries[0].sha256="0".repeat(64),
    x=>x.manifest.entries[0].mode="data-only",
    x=>{x.read=p=>p===x.manifest.entries[0].path?Buffer.from("SELECT 1"):read(p);},
    x=>x.app.owners[0].migrations.reverse(),
    x=>x.app.owners.pop(),
  ]) {const x=fixture();mutate(x);assert.throws(()=>verifySchemaReplay(x),/STOP/);}
});
test("a future registered suffix is accepted without changing the verifier and an omitted source is denied",()=>{
  const x=fixture(), owner=x.app.owners.at(-1), path=owner.root+"/migrations/ap26_test_new.sql";
  const bytes=Buffer.from("CREATE TABLE public.ap26_fixture(id text);");
  owner.migrations.push(path);owner.schemaVersion++;
  assert.throws(()=>verifySchemaReplay(x),/owner chain differs/);
  x.manifest.entries.push({path,sha256:createHash("sha256").update(bytes).digest("hex"),mode:"sql",owner:owner.id});
  x.read=p=>p===path?bytes:read(p);
  assert.equal(verifySchemaReplay(x).entries.at(-1).sql,bytes.toString());
  x.manifest.entries.at(-1).mode="data-only";
  assert.throws(()=>verifySchemaReplay(x),/registered full SQL/);
});

// Source-only controller contract, exercised by the existing PostgreSQL CI suite.
import "./ulc-linz-release-shadow-plan.test.mjs";

import "./ulc-linz-release-git-source.test.mjs";

import "./ulc-linz-release-attested-inputs.test.mjs";

import "./ulc-linz-release-github-evidence.test.mjs";
