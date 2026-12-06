import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

const sql=await readFile(new URL("./ulc-linz-t31-bridge-rollback-readonly.sql",import.meta.url),"utf8");
const domain=await readFile(new URL("../apps/ulc-linz/worker/exercise-catalog-domain.ts",import.meta.url),"utf8");

function valuesInside(text,marker,end){
  const at=text.indexOf(marker);
  assert.notEqual(at,-1,"missing expected list: "+marker);
  const finish=text.indexOf(end,at+marker.length);
  assert.ok(finish>at,"missing expected list end: "+end);
  return text.slice(at+marker.length,finish);
}
function sorted(values){
  assert.equal(new Set(values).size,values.length,"duplicate allowlist key");
  return values.slice().sort();
}
test("T31 catalog rollback gate has EXACT historical allowed categories and parameters",()=>{
  const domainCategories=[...valuesInside(domain,"export const ULC_EXERCISE_CATEGORIES = Object.freeze([",
    "] as const);").matchAll(/\bkey: "([a-z0-9_]+)"/g)].map(m=>m[1]);
  const domainParameters=[...valuesInside(domain,"export const ULC_EXERCISE_PARAMETER_KEYS = Object.freeze([",
    "] as const);").matchAll(/"([a-z0-9_]+)"/g)].map(m=>m[1]);
  const sqlCategories=[...valuesInside(sql,"builtin_category(key) AS (VALUES",
    "\n),\nbuiltin_parameter(key)").matchAll(/\('([a-z0-9_]+)'\)/g)].map(m=>m[1]);
  const sqlParameters=[...valuesInside(sql,"builtin_parameter(key) AS (VALUES",
    "\n),\ncatalog_keys AS").matchAll(/\('([a-z0-9_]+)'\)/g)].map(m=>m[1]);
  assert.deepEqual(sorted(sqlCategories),sorted(domainCategories),
    "SQL must track complete T22 category validator");
  assert.deepEqual(sorted(sqlParameters),sorted(domainParameters),
    "SQL must track complete T22 parameter validator");
});
test("T31 rollback evidence is strictly read-only and fails closed on unknown persisted keys",()=>{
  const query=sql.replace(/^--.*$/gm,"");
  assert.doesNotMatch(query,/\b(?:INSERT|UPDATE|DELETE|TRUNCATE|ALTER|DROP|CREATE|GRANT|REVOKE|DO|CALL|EXECUTE)\b/i);
  assert.match(sql,/SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY/);
  assert.match(sql,/current_setting\('transaction_read_only'\)/);
  assert.match(sql,/organization_id='ulc-linz-preview'/);
  assert.match(sql,/current_database\(\) AS database_name/);
  assert.match(sql,/current_user AS principal_name/);
  assert.match(sql,/to_regclass\('public\.ulc_linz_exercise_option'\)/);
  assert.match(sql,/unreadable_category_refs=0/);
  assert.match(sql,/unreadable_parameter_refs=0/);
  assert.match(sql,/bridge_data_compatible_only/);
  for(const name of [
    "ulc_linz_exercise_catalog_item",
    "appbasis_exercise_catalog_item",
    "ulc_linz_exercise_parameter",
    "appbasis_exercise_catalog_parameter",
  ])assert.match(sql,new RegExp(name));
  // The SQL cannot enforce Cloudflare write drain. It is not a GO token.
  assert.match(sql,/Traffic must first be durably stopped\/drained OUTSIDE/);
  assert.match(sql,/NOT "rollback approved"/);
});
