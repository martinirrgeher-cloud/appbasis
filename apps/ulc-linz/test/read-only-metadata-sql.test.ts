import assert from "node:assert/strict";
import { it } from "vitest";
import { assertReadOnlyMetadataQueries } from "./support/read-only-metadata-sql.ts";

const setup="SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY";
const check=(query:string)=>assertReadOnlyMetadataQueries([setup,query]);

it("accepts metadata SELECTs with privilege names, quoted values and nested comments",()=>{
  for(const sql of [
    "SELECT has_column_privilege(current_user, 'a', 'b', 'SELECT WITH GRANT OPTION,INSERT WITH GRANT OPTION')",
    "SELECT has_table_privilege(current_user, 'a', p||' WITH GRANT OPTION') FROM unnest(ARRAY['DELETE','UPDATE','TRUNCATE']) p",
    "SELECT 'it''s GRANT; DELETE FROM public.x', \"update\" FROM pg_catalog.pg_class",
    "/* UPDATE /* nested DROP */ comment */ SELECT 1 -- GRANT\n;",
    "SELECT $$DROP TABLE harmless;$$, $tag$WITH GRANT OPTION$tag$, $1",
    "SELECT (SELECT count(*) FROM pg_catalog.pg_tables), 'public.role_grant'",
  ])assert.doesNotThrow(()=>check(sql),sql);
});

it("rejects actual writes, additional commands, row locks and data-modifying CTEs",()=>{
  for(const sql of [
    "GRANT SELECT ON public.x TO app","INSERT INTO public.x VALUES (1)",
    "SELECT 1; DELETE FROM public.x","SELECT 'GRANT'; /* comment */ ALTER TABLE x ADD COLUMN y int",
    "SELECT (WITH changed AS (DELETE FROM x RETURNING *) SELECT count(*) FROM changed)",
    "WITH changed AS (UPDATE x SET a=1 RETURNING *) SELECT * FROM changed",
    "SELECT * INTO new_table FROM old_table","SELECT * FROM x FOR UPDATE",
    "SELECT * FROM x FOR NO KEY UPDATE","SELECT * FROM x FOR KEY SHARE","SELECT * FROM x FOR SHARE",
    "SELECT pg_catalog.nextval('s')","SELECT pg_catalog.\"setval\"('s',1)",
    "SELECT set_config('transaction_read_only','off',true)","SELECT pg_advisory_lock(1)",
    "SELECT 1;;","SELECT 'unterminated","SELECT /* unterminated","SELECT $tag$unterminated",
    "SELECT 'ambiguous\\' ; DELETE FROM x",
  ])assert.throws(()=>check(sql),undefined,sql);
});

it("requires the exact read-only isolation and exactly two issued commands",()=>{
  for(const statements of [
    ["SELECT 1"],[setup],[setup,"SELECT 1","SELECT 2"],
    ["SET TRANSACTION READ WRITE","SELECT 1"],
    ["SET TRANSACTION ISOLATION LEVEL READ COMMITTED, READ ONLY","SELECT 1"],
    [setup+"; SET TRANSACTION READ WRITE","SELECT 1"],
  ])assert.throws(()=>assertReadOnlyMetadataQueries(statements));
});
