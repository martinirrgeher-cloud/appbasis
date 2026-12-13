import {describe,expect,it} from "vitest";
import {parseP04WeekSessionsQuery} from "../worker/index";
import {ULC_LINZ_APP_SCRIPT} from "../worker/ui";

const path="/api/modules/kindertraining/sessions";
const monday="2026-12-07";
const mondayDates=["2026-12-07","2026-12-08","2026-12-09",
  "2026-12-10","2026-12-11","2026-12-12","2026-12-13"];
function query(groupId="my-group",weekStart=monday,dates=[mondayDates[0]!]){
  const url=new URL("https://example.test"+path);
  url.searchParams.set("groupId",groupId);
  url.searchParams.set("weekStart",weekStart);
  url.searchParams.set("sessionDates",dates.join(","));
  return url;
}
describe("K03b canonical P04: bounded, authorized and uncached weekly reads",()=>{
  it("accepts a single day or strictly increasing subset of one Monday week",()=>{
    expect(parseP04WeekSessionsQuery(query())).toEqual({
      groupId:"my-group",weekStart:monday,dates:["2026-12-07"],
    });
    expect(parseP04WeekSessionsQuery(query("another","2026-12-07",[
      mondayDates[1]!,mondayDates[3]!,mondayDates[6]!,
    ]))).toEqual({
      groupId:"another",weekStart:monday,
      dates:["2026-12-08","2026-12-10","2026-12-13"],
    });
    expect(parseP04WeekSessionsQuery(query("my-group",monday,mondayDates)))
      .toMatchObject({dates:mondayDates});
  });
  it("keeps a bounded calendar week correct across an ISO year boundary",()=>{
    const weekStart="2026-12-28";
    const dates=["2026-12-28","2026-12-31","2027-01-03"];
    expect(parseP04WeekSessionsQuery(query("my-group",weekStart,dates)))
      .toEqual({groupId:"my-group",weekStart,dates});
    expect(()=>parseP04WeekSessionsQuery(query("my-group",weekStart,
      ["2027-01-04"]))).toThrow();
  });
  it("fails closed on duplicate, unsorted, out-of-week and invalid dates",()=>{
    const invalid=[
      query("my-group",monday,[mondayDates[0]!,mondayDates[0]!]),
      query("my-group",monday,[mondayDates[3]!,mondayDates[1]!]),
      query("my-group",monday,["2026-12-14"]),
      query("my-group",monday,["2026-12-03"]),
      query("my-group",monday,[]),
      query("my-group",monday,Array(8).fill("2026-12-07")),
      query("my-group","2026-12-08",["2026-12-08"]),
      query("my-group","2026-12-07",["2026-12-32"]),
      query(" my-group",monday),
      query("",monday),
      query("a".repeat(201),monday),
    ];
    const extra=query();extra.searchParams.set("other","bad");
    invalid.push(extra);
    const duplicate=query();duplicate.searchParams.append("groupId","other");
    invalid.push(duplicate);
    const empty=query();empty.searchParams.delete("sessionDates");
    invalid.push(empty);
    for(const url of invalid){
      expect(()=>parseP04WeekSessionsQuery(url)).toThrow();
    }
  });
  it("includes the validated date list in the browser's one-request batch only",()=>{
    const script=ULC_LINZ_APP_SCRIPT;
    expect(script).not.toContain("ULC_LINZ_P04_STAGE_CANDIDATE:");
    expect(script).toContain('"/api/modules/kindertraining/sessions?groupId=" +');
    expect(script).toContain('encodeURIComponent(dates.join(","))');
    expect(script).toContain("const legacyDailyRead = () => Promise.allSettled(");
    expect(script).toContain("INVALID_KINDERTRAINING_BATCH");
    expect(script).toContain('if (error?.status === 401 || error?.status === 403) throw error;');
    expect(script).toContain("if (generation !== attendanceSessionGeneration ||");
    expect(script).toContain("kindertrainingWeekFailedDates = failedDates;");
    expect(script).toContain("clearKindertrainingWeekAutosave()");
    expect(script).toContain("async function saveKindertrainingWeek");
    expect(()=>new Function(script)).not.toThrow();
  });

  it("ANW-01 keeps the weekly matrix lazy at login and navigates to the selected group", () => {
    const script = ULC_LINZ_APP_SCRIPT;
    const start = script.indexOf("async function bootstrapKindertraining()");
    const end = script.indexOf("function renderKindertrainingWeekLabel()", start);
    expect(start).toBeGreaterThan(0);
    expect(end).toBeGreaterThan(start);
    expect(script.slice(start, end)).toContain(
      `document.querySelector("[data-app-section='kindertraining']:not([hidden])")`,
    );
    expect(script).toContain("deferKindertrainingLoad = false");
    expect(script).toContain(
      'navigateAppSection("kindertraining", { deferKindertrainingLoad: true })',
    );
    expect(script).toContain("kindertrainingLoadedGroupId !== elements.kindertrainingGroup.value");
    expect(() => new Function(script)).not.toThrow();
  });
});
