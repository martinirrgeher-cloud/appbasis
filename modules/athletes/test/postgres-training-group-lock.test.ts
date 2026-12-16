import { describe, expect, it } from "vitest";
import { lockTrainingGroupsForRead } from "../src/postgres-training-group-lock";

describe("transaction-bound group read lock",()=>{
  it("locks only the requested organization's group rows in stable order",async()=>{
    const calls:unknown[]=[];
    await lockTrainingGroupsForRead({async unsafe(sql,params){calls.push([sql,params]);return [];}}, "org-a");
    expect(calls).toEqual([["SELECT id FROM appbasis_training_group WHERE organization_id = $1 ORDER BY id FOR SHARE",["org-a"]]]);
  });
  it("rejects invalid tenant scope before any SQL",async()=>{
    let calls=0;
    const tx={async unsafe(){calls++;return [];}};
    for(const org of ["","  org","org ","x".repeat(201)])
      await expect(lockTrainingGroupsForRead(tx,org)).rejects.toThrow("organization invalid");
    expect(calls).toBe(0);
  });
});
