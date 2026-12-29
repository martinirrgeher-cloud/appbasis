import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect,it } from "vitest";
import contract from "../proposals/athlete-module-access/compatibility.json";
import {historicalV27PinnedEntries,historicalV27SourcePath} from "../../../tooling/test-fixtures/ulc-linz-v27-historical-pins.ts";

it("pins the V26 physical predecessor and V27 overlay without altering the frozen manifest",async()=>{
  // Check the exact archived V27 workflow and all other original pins against
  // the checkout. Live V27 admission separately rejects evolved workflow bytes.
  for(const entry of historicalV27PinnedEntries(contract)){
    const source=await readFile(new URL("../../../"+historicalV27SourcePath(entry),import.meta.url));
    expect(createHash("sha256").update(source).digest("hex"),entry.path).toBe(entry.sha256);
  }
  expect(contract).toMatchObject({status:"source-only",automaticApply:false,requiresSeparateApproval:true,predecessorTableCount:78,targetTableCount:81,migration:{owner:"ulc-linz-lifecycle",fromVersion:26,version:27,atomic:true}});
  const sql=await readFile(new URL("../../../"+contract.migration.path,import.meta.url),"utf8");
  expect([...sql.matchAll(/CREATE TABLE public\.([a-z_]+)/g)].map(m=>m[1])).toEqual(contract.addedTables);
  expect(sql).toContain("LOCK TABLE public.ulc_linz_membership IN SHARE ROW EXCLUSIVE MODE NOWAIT");
  expect(sql).toContain("REVOKE ALL ON FUNCTION public.ulc_linz_reserve_athlete_identity() FROM PUBLIC");
  expect(sql).not.toMatch(/GRANT\s/i);
});
