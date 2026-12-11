import {describe,expect,it} from "vitest";
import {ULC_PERFORMANCE_SCRIPT} from "../worker/performance-metrics";
import {ULC_LINZ_APP_SCRIPT} from "../worker/ui";
import {ulcP03ServerTimingResponse} from "../worker/index";

type Report = {
  version:number;scope:string;
  metrics:Array<{group:string;calls:number;errors:number;
    meanMs:number;p50Ms:number;p95Ms:number}>;
};
type BrowserPerf={
  recordStageTiming(path:string,header:string|null,generation?:number):void;
  recordStageStatus(path:string,status:number|string,generation?:number):void;
  epoch():number;reset():void;
};
function createReporter(){
  const target={} as {ulcPerformanceReport():Report};
  const perf=new Function("window","performance",ULC_PERFORMANCE_SCRIPT+
    "\nreturn ulcPerf;")(target,{now:()=>1}) as BrowserPerf;
  return {perf,report:()=>target.ulcPerformanceReport()};
}
describe("K03b canonical Stage-gated API timing and confidentiality",()=>{
  it("adds only fixed numeric Server-Timing parts to Stage API responses and preserves all response fields",async()=>{
    const initial=new Response(JSON.stringify({error:{code:"FORBIDDEN"}}),{
      status:403,statusText:"Forbidden",headers:{
        "content-type":"application/json","set-cookie":"session=opaque; HttpOnly",
        "x-content-type-options":"nosniff","x-test":"kept",
      },
    });
    const output=ulcP03ServerTimingResponse(initial,{
      initMs:40.15,handlerMs:101.75,finalizeMs:3.37,totalMs:145.27,
    });
    expect(output.status).toBe(403);
    expect(output.statusText).toBe("Forbidden");
    expect(output.headers.get("set-cookie")).toBe("session=opaque; HttpOnly");
    expect(output.headers.get("x-content-type-options")).toBe("nosniff");
    expect(output.headers.get("x-test")).toBe("kept");
    expect(output.headers.get("cache-control")).toBe("private, no-store");
    expect(output.headers.get("server-timing")).toBe(
      "ulc_init;dur=40.2, ulc_handler;dur=101.8, "+
      "ulc_finalize;dur=3.4, ulc_total;dur=145.3");
    expect(await output.json()).toEqual({error:{code:"FORBIDDEN"}});
  });

  it("does not invent timing on invalid measurements and clamps giant values",()=>{
    const raw=new Response("ok");
    expect(ulcP03ServerTimingResponse(raw,{
      initMs:-1,handlerMs:1,finalizeMs:1,totalMs:1})).toBe(raw);
    expect(ulcP03ServerTimingResponse(raw,{
      initMs:Number.NaN,handlerMs:1,finalizeMs:1,totalMs:1})).toBe(raw);
    const valid=ulcP03ServerTimingResponse(new Response(null,{status:204}),{
      initMs:999999,handlerMs:0,finalizeMs:0,totalMs:999999});
    expect(valid.status).toBe(204);
    expect(valid.headers.get("server-timing")).toContain("ulc_init;dur=120000");
  });

  it("aggregates fixed Stage phases and HTTP status categories without paths/IDs or headers",()=>{
    const {perf,report}=createReporter();
    const privatePath="/api/modules/kindertraining/registration?"+
      "sessionDate=2026-12-10&userId=private-secret";
    perf.recordStageTiming(privatePath,
      "ulc_init;dur=312.4, ulc_handler;dur=620.1, "+
      "ulc_finalize;dur=26.2, ulc_total;dur=958.7");
    perf.recordStageStatus(privatePath,403);
    perf.recordStageStatus("/api/auth/session",401);
    perf.recordStageStatus("/api/modules/training-plans",503);
    perf.recordStageStatus("/api/modules/training-plans","network");
    const result=report();
    expect(result.version).toBe(1);
    expect(result.scope).toContain("Stage Worker");
    expect(result.scope).toContain("no SQL");
    for(const phase of ["init","handler","finalize","total"]){
      expect(result.metrics.some(row=>row.group===
        "server."+phase+".kindertraining-registration"&&row.calls===1)).toBe(true);
    }
    for(const group of ["status.403.kindertraining-registration","status.401.auth",
      "status.5xx.training-plans","status.network.training-plans"]){
      expect(result.metrics.find(row=>row.group===group)).toMatchObject({
        calls:1,meanMs:0,errors:0});
    }
    const exported=JSON.stringify(result);
    for(const privateText of ["private-secret","sessionDate","userId",
      "/api/modules/","ulc_init","ulc_handler", "session=opaque"]){
      expect(exported).not.toContain(privateText);
    }
  });

  it("rejects untrusted Server-Timing descriptions, overlong values and replayed pre-logout observations",()=>{
    const {perf,report}=createReporter();
    const path="/api/modules/training-plans?token=hidden";
    const originalEpoch=perf.epoch();
    perf.recordStageTiming(path,"ulc_init;dur=100, "+
      'ulc_handler;dur=300;desc="PRIVATE", '+
      "ulc_total;dur=400, server_secret;dur=500");
    perf.recordStageTiming(path,"ulc_init;dur=40, ulc_init;dur=10");
    perf.recordStageTiming(path,"ulc_init;dur=-3, ulc_total;dur=NaN");
    perf.recordStageTiming(path,"ulc_total;dur=999999999");
    perf.recordStageTiming(path,"x".repeat(201));
    expect(report().metrics.find(row=>row.group==="server.init.training-plans"))
      .toMatchObject({calls:2,meanMs:70});
    expect(report().metrics.find(row=>row.group==="server.total.training-plans"))
      .toMatchObject({calls:1,meanMs:400});
    expect(report().metrics.some(x=>x.group.includes("secret"))).toBe(false);
    perf.reset();
    perf.recordStageTiming(path,"ulc_init;dur=6",originalEpoch);
    perf.recordStageStatus(path,500,originalEpoch);
    expect(report().metrics).toEqual([]);
  });

  it("canonical client handles successful/failed responses while Worker timing stays Preview-gated",async()=>{
    // Canonical source must not adopt a historical Stage-only release marker.
    // The existing environment gate is retained: never emit Server-Timing
    // phase headers from the Production or other generated Workers.
    const {createGeneratedWorker}=await import("../worker/index");
    expect(typeof createGeneratedWorker).toBe("function");
    const workerSource=createGeneratedWorker.toString();
    expect(workerSource).toContain("generated-preview-ulc-linz");
    expect(workerSource).toContain("APPBASIS_GENERATED_APP_ID");
    expect(workerSource).toContain("ulcP03ServerTimingResponse");
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      'ulcPerf.recordStageTiming(path, response.headers.get("server-timing"), metricGeneration)');
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "ulcPerf.recordStageStatus(path, response.status, metricGeneration)");
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      'ulcPerf.recordStageStatus(path, "network", metricGeneration)');
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      'credentials: "same-origin"');
    expect(()=>new Function(ULC_LINZ_APP_SCRIPT)).not.toThrow();
  });
});
