import assert from "node:assert/strict";
import { test } from "node:test";
import { buildSchemaDumpContract, compareSchemaDumpContracts, normalizeSchemaDump } from "./ulc-linz-schema-dump-contract.mjs";

const dump = (key, ddl) => [
  "--", "-- PostgreSQL database dump", "--", "",
  "\\restrict " + key, "", "-- Dumped by pg_dump version 18.1", "",
  ddl, "", "--", "-- PostgreSQL database dump complete", "--", "",
  "\\unrestrict " + key, "", "",
].join("\n");

test("AP26 schema DDL contract ignores only generated outer key; detects structural and ACL drift", () => {
  const shape = "CREATE TABLE public.goal (id integer);";
  const acl = shape + "\nALTER TABLE public.goal OWNER TO postgres;";
  const capture = (key, s = shape, a = acl) => buildSchemaDumpContract({
    shapeDump: dump(key, s), ownerAclDump: Buffer.from(dump(key, a)),
  });
  const expected = capture("KeyOne");
  assert.deepEqual(expected, capture("OtherKey"));
  assert.deepEqual(compareSchemaDumpContracts(expected, capture("KeyTwo")), {
    format: expected.format, shapeMatched: true, ownerAclDdlMatched: true, allowsRelease: false,
  });
  assert.equal(compareSchemaDumpContracts(expected, capture("KeyTwo", shape + "\nCREATE TABLE public.note (id integer);")).shapeMatched, false);
  const aclDrift = compareSchemaDumpContracts(expected, capture("KeyTwo", shape, acl + "\nGRANT SELECT ON public.goal TO PUBLIC;"));
  assert.equal(aclDrift.shapeMatched, true);
  assert.equal(aclDrift.ownerAclDdlMatched, false);
  const body = "COMMENT ON TABLE public.goal IS 'line one\n\\restrict BodyKey\nline three';";
  assert.ok(normalizeSchemaDump(dump("KeyOne", body)).includes(body));
  assert.throws(() => normalizeSchemaDump(dump("KeyOne", shape).replace("\\unrestrict KeyOne", "\\unrestrict Wrong")));
  assert.throws(() => normalizeSchemaDump(dump("KeyOne", shape).split("-- PostgreSQL database dump complete")[0]));
  assert.throws(() => normalizeSchemaDump(Buffer.from([0xff])));
  assert.throws(() => compareSchemaDumpContracts({}, expected));
});

test("AP26 schema DDL contract rejects non-string or malformed digests on either side", () => {
  const valid = buildSchemaDumpContract({
    shapeDump: dump("KeyOne", "CREATE TABLE public.goal (id integer);"),
    ownerAclDump: dump("KeyTwo", "CREATE TABLE public.goal (id integer);"),
  });
  for (const field of ["shapeSha256", "ownerAclDdlSha256"]) {
    const hash = valid[field];
    for (const value of [[hash], new String(hash), { toString: () => hash }, null, undefined, 42,
      hash.toUpperCase(), hash + "\n", hash.slice(1)]) {
      const malformed = { ...valid, [field]: value };
      assert.throws(() => compareSchemaDumpContracts(malformed, malformed), /Invalid schema dump contract/);
      assert.throws(() => compareSchemaDumpContracts(valid, malformed), /Invalid schema dump contract/);
      assert.throws(() => compareSchemaDumpContracts(malformed, valid), /Invalid schema dump contract/);
    }
  }
  assert.equal(compareSchemaDumpContracts(valid, JSON.parse(JSON.stringify(valid))).shapeMatched, true);
});
