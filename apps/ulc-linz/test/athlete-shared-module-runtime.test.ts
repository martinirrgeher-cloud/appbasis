import {describe,expect,it,vi} from "vitest";
import {createAthleteSharedModuleRuntime} from "../worker/athlete-shared-module-runtime";

describe("AP24 shared template runtime, no database or migration",()=>{
  it("uses only the locked transaction and does not query any person or block-usage information",async()=>{
    const unsafe=vi.fn(async(_query:string,_parameters?:unknown[])=>[]);
    const runtime=await createAthleteSharedModuleRuntime({unsafe},"club","standard-module-protected-production");
    expect(await runtime.trainingBlocks.listOverview("club","athlete")).toEqual([]);
    const queries=unsafe.mock.calls.map(([query])=>query);
    expect(queries.some(sql=>sql.includes("appbasis_training_group")&&sql.includes("FOR SHARE"))).toBe(true);
    expect(queries.some(sql=>sql.includes("appbasis_training_block_favorite"))).toBe(true);
    expect(queries.some(sql=>/appbasis_athlete|appbasis_trainer|appbasis_training_block_usage|SET TRANSACTION/.test(sql))).toBe(false);
    await expect(runtime.trainingBlocks.listOverview("foreign","athlete")).rejects.toThrow("organization boundary");
  });
  it("rejects unprotected runtime before any query",async()=>{
    const unsafe=vi.fn(async()=>[]);
    await expect(createAthleteSharedModuleRuntime({unsafe},"club","legacy")).rejects.toThrow("Protected catalog required");
    expect(unsafe).not.toHaveBeenCalled();
  });
});
