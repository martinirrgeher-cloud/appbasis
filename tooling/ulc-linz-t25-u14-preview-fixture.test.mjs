import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const source = await readFile(
  fileURLToPath(new URL("./ulc-linz-t25-u14-preview-fixture.sql", import.meta.url)),
  "utf8",
);
const sql = source.replace(/^\s*--.*$/gm, "").trim();

test("T25 cannot run without explicit Preview DB, least-privilege app role and original U12 mapping", () => {
  assert.match(sql, /^DO \$ulc_t25_stage_u14\$/);
  assert.match(sql, /\$ulc_t25_stage_u14\$;$/);
  assert.match(sql, /current_database\(\) <> 'appbasis_ulc_linz_preview'/);
  assert.match(sql, /current_user <> 'appbasis_ulc_linz_preview_application'/);
  assert.match(sql, /NOT r\.rolsuper/);
  assert.match(sql, /NOT r\.rolbypassrls/);
  assert.match(sql, /organization_id = 'ulc-linz'/);
  assert.match(sql, /v_org CONSTANT text := 'ulc-linz-preview'/);
  assert.match(sql, /module_id = 'u12'/);
  assert.match(sql, /group_id = '6d474a2e-c551-43c4-83cd-2800b661c679'/);
  for (const table of ["appbasis_training_group", "ulc_linz_training_module_group", "ulc_linz_youth_group_category"]) {
    for (const privilege of ["SELECT", "INSERT"]) {
      assert.ok(sql.includes("has_table_privilege(current_user, 'public." + table + "', '" + privilege + "')"));
    }
  }
  assert.doesNotMatch(sql, /has_table_privilege\([^\n]*'SELECT,INSERT'/);
});

test("T25 fixture writes only one synthetic group, one module mapping and nine nonpersonal category labels", () => {
  const writeTables = [...sql.matchAll(/\bINSERT INTO public\.([a-z_]+)/g)].map(m => m[1]);
  assert.deepEqual(writeTables, [
    "appbasis_training_group",
    "ulc_linz_training_module_group",
    "ulc_linz_youth_group_category",
  ]);
  assert.doesNotMatch(sql, /\b(?:UPDATE\s+public\.|DELETE\s+FROM|TRUNCATE|ALTER\s+TABLE|DROP\s+TABLE|CREATE\s+TABLE|GRANT|REVOKE)\b/i);
  assert.match(sql, /v_group CONSTANT text := '6db78c15-cbee-503c-a7f4-bc4f585c96b1'/);
  assert.match(sql, /'Test U14'/);
  assert.match(sql, /'trainer_roll_call'/);
  assert.equal((sql.match(/\bON CONFLICT\b/g) || []).length, 3);

  const expected = new Map([
    ["endurance", "Ausdauer"], ["hurdles", "Hürden"],
    ["jump", "Sprung"], ["other", "Sonstiges"],
    ["sprint", "Sprint / Schnelligkeit"], ["strength", "Kraft"],
    ["technique", "Technik"], ["throw", "Wurf / Stoß"],
    ["warmup", "Aufwärmen"],
  ]);
  const pairs = [...sql.matchAll(/^\s+\('([a-z_]+)', '([^']+)'\),?$/gm)].map(x => [x[1], x[2]]);
  assert.equal(pairs.length, 18, "expected catalog inserted and independently verified, 9 each");
  for (const part of [pairs.slice(0, 9), pairs.slice(9)]) {
    assert.equal(new Set(part.map(([code]) => code)).size, 9);
    assert.deepEqual(new Map(part), expected);
  }
  assert.match(sql, /v_existing_categories NOT IN \(0, 9\)/);
  assert.match(sql, /c\.is_active AND c\.revision = 1/);
  assert.match(sql, /RAISE EXCEPTION 'T25 STOP: U14 group\/module invariant failed'/);
  assert.match(sql, /RAISE EXCEPTION 'T25 STOP: unexpected U14 category set or metadata'/);
});

test("T25 fixture does not create calendar rules, actual trainers, athletes or sessions", () => {
  const writeTables = [...sql.matchAll(/\bINSERT INTO public\.([a-z_]+)/g)].map(m => m[1]);
  assert.ok(!writeTables.some(t => /calendar|trainer|athlete|session|registration|account|user|security|permission/.test(t)));
});
