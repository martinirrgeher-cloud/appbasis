import {describe,expect,it} from "vitest";
import {ULC_PERFORMANCE_SCRIPT} from "../worker/performance-metrics";
import {ULC_U12_SCRIPT} from "../worker/u12-ui";
import {ULC_U14_SCRIPT,ULC_KIDS_SCRIPT} from "../worker/youth-attendance-ui";
import {ULC_LINZ_APP_SCRIPT} from "../worker/ui";

type PerfReporter={
  apiLabel(path:string,method:string):string;
  recordStageTiming(path:string,header:string,epoch?:number):void;
  recordStageStatus(path:string,status:number|string,epoch?:number):void;
  epoch():number;reset():void;
};
type Report={scope:string;metrics:Array<{group:string;calls:number;errors:number}>};
function reporter(){
  const target={} as {ulcPerformanceReport():Report};
  const perf=new Function("window","performance",
    ULC_PERFORMANCE_SCRIPT+"\nreturn ulcPerf;")(
    target,{now:()=>15}) as PerfReporter;
  return {perf,read:()=>target.ulcPerformanceReport()};
}

describe("P05: deferred U12/U14/Kids session load with unchanged auth and writes",()=>{
  for(const [name,script,section] of [
    ["U12",ULC_U12_SCRIPT,"u12"],
    ["U14",ULC_U14_SCRIPT,"u14"],
    ["Kindertraining (Kids)",ULC_KIDS_SCRIPT,"kids"],
  ] as const){
    it(name+": permission metadata at login, session fetch only when section visible",()=>{
      const upper=section.charAt(0).toUpperCase()+section.slice(1);
      const begin=script.indexOf("async function bootstrap"+upper+"()");
      expect(begin).toBeGreaterThan(0);
      const end=script.indexOf("// Older ",begin);
      expect(end).toBeGreaterThan(begin);
      const bootstrap=script.slice(begin,end);
      expect(bootstrap).toContain('requestJson("/api/modules/'+section+'")');
      expect(bootstrap).toContain("P05_SESSION_LAZY_BOOT");
      expect(bootstrap).toContain(
        '[data-app-section=\''+section+'\']:not([hidden])');
      expect(bootstrap).toContain("await load"+upper+"Attendance()");
      const prepare="function prepare"+upper+"View()";
      expect(script).toContain(prepare);
      const start=script.indexOf(prepare);
      const tail=script.slice(start,start+1300);
      expect(tail).toContain("load"+upper+"Attendance()");
      expect(script).toContain("async function save"+upper+"Attendance()");
      expect(script).toContain("schedule"+upper+"AutoSave()");
      expect(()=>new Function(script)).not.toThrow();
    });
  }
  it("all three lazy sections still have guarded autosave, revisions and no identity bypass",()=>{
    for(const script of [ULC_U12_SCRIPT,ULC_U14_SCRIPT,ULC_KIDS_SCRIPT]){
      expect(script).toContain("attendanceSessionGeneration");
      expect(script).toContain("DirtyDates");
      expect(script).toContain("await requestJson(");
      expect(script).toContain("expectedRevision");
      expect(script).toContain("AutoSaveFailed");
    }
    expect(ULC_LINZ_APP_SCRIPT).toContain("ULC_LINZ_P05_STAGE_CANDIDATE:");
    expect(ULC_LINZ_APP_SCRIPT).toContain("ULC_LINZ_P04_STAGE_CANDIDATE:");
  });
});
describe("P05: privacy-safe endpoint-specific API performance labels",()=>{
  it("separates P04 legacy batch, calendars, self-registration and actual Kids session",()=>{
    const {perf,read}=reporter();
    const routes=[
      ["/api/modules/kindertraining/sessions?groupId=private&sessionDates=2026-12-11","kindertraining-week"],
      ["/api/modules/kindertraining/session?groupId=private","kindertraining-session"],
      ["/api/modules/kindertraining/calendar?groupId=private","kindertraining-calendar"],
      ["/api/modules/kindertraining/registration?sessionDate=private","kindertraining-registration"],
      ["/api/modules/kindertraining/registration/proxy?token=private","kindertraining-registration"],
      ["/api/modules/kids/session?groupId=private&sessionDate=private","kids-session"],
      ["/api/modules/youth-categories","youth-categories"],
      ["/api/modules/kids","kids"],
    ] as const;
    for(const [path,name] of routes){
      expect(perf.apiLabel(path,"GET")).toBe("api.get."+name);
      perf.recordStageTiming(path,
        "ulc_init;dur=250.2, ulc_handler;dur=600.8, "+
        "ulc_finalize;dur=0, ulc_total;dur=851");
    }
    perf.recordStageStatus("/api/modules/kindertraining/registration?userId=private",403);
    const report=read();
    for(const name of new Set(routes.map(x=>x[1]))){
      expect(report.metrics.some(row=>row.group==="server.total."+name)).toBe(true);
    }
    expect(report.metrics.find(row=>row.group==="status.403.kindertraining-registration"))
      .toMatchObject({calls:1});
    const json=JSON.stringify(report);
    for(const text of ["private","groupId","sessionDates","userId",
      "token=","/api/modules","ulc_handler"])expect(json).not.toContain(text);
  });
  it("rejects stale pre-logout observations and never exports dynamic paths",()=>{
    const {perf,read}=reporter();
    const epoch=perf.epoch();
    perf.reset();
    perf.recordStageTiming("/api/modules/kids/session?sessionDate=private",
      "ulc_init;dur=250",epoch);
    perf.recordStageStatus("/api/modules/kindertraining/registration?token=private",
      403,epoch);
    expect(read().metrics).toEqual([]);
  });
});
