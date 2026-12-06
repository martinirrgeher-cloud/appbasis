import {describe,expect,it} from "vitest";
import {createGeneratedWorker} from "../worker/index";
import type {GeneratedPostgresApplicationRuntime} from "../worker/postgres";

// T31 fixture is copied ONLY to the temporary signed Stage bridge source.
// No real DB, Cloudflare account, credential or application state is accessed.
describe("T31 catalog write maintenance before and after the 69/70 schema change",()=>{
  it("rejects every catalog mutation before runtime creation, even on nested routes",async()=>{
    let runtimeCreates=0;
    const worker=createGeneratedWorker(async()=>{
      runtimeCreates++;
      throw Error("T31 unexpected runtime creation");
    });
    const target="https://appbasis-ulc-linz.martin-irrgeher.workers.dev";
    for(const [method,path] of [
      ["POST","/api/modules/exercise-catalog"],
      ["POST","/api/modules/exercise-catalog/exercise-1/update"],
      ["POST","/api/modules/exercise-catalog/exercise-1/deactivate"],
      ["POST","/api/modules/exercise-catalog/exercise-1/reactivate"],
      ["POST","/api/modules/exercise-catalog/exercise-1/usage"],
      ["POST","/api/modules/exercise-catalog/exercise-1/private-media"],
      ["PUT","/api/modules/exercise-catalog/exercise-1/favorite"],
      ["DELETE","/api/modules/exercise-catalog/exercise-1/private-media/media-1"],
      ["PATCH","/api/modules/exercise-catalog/exercise-1/update"],
    ] as const){
      const response=await worker.fetch(new Request(target+path,{method}),{});
      expect(response.status,method+" "+path).toBe(503);
      expect(response.headers.get("cache-control")).toBe("private, no-store");
      expect((await response.json()).error.code)
        .toBe("ULC_T31_CATALOG_WRITE_MAINTENANCE");
    }
    expect(runtimeCreates).toBe(0);
  });

  it("keeps health and static read paths available and never intercepts other modules",async()=>{
    let calls=0;
    const worker=createGeneratedWorker(async()=>{
      calls++;
      throw Error("T31 simulated no DB; no provider used");
    });
    const target="https://appbasis-ulc-linz.martin-irrgeher.workers.dev";
    const health=await worker.fetch(new Request(target+"/api/health"),{});
    expect(health.status).toBe(200);
    expect((await health.json()).status).toBe("ok");
    expect(calls).toBe(0);
    // GET reads and unrelated attendance writes must pass the T31 catalog
    // maintenance boundary (fake runtime intentionally fails immediately).
    for(const [method,path] of [
      ["GET","/api/modules/exercise-catalog"],
      ["GET","/api/modules/exercise-catalog/exercise-1"],
      ["POST","/api/modules/training-blocks"],
      ["POST","/api/modules/athletes/masterdata"],
    ] as const){
      const response=await worker.fetch(new Request(target+path,{method}),{
        APPBASIS_RUNTIME_ENVIRONMENT:"generated-preview-ulc-linz",
      });
      expect(response.status).not.toBe(503);
    }
    expect(calls).toBe(0); // Missing runtime configuration fails closed, not maintenance.
  });
});
