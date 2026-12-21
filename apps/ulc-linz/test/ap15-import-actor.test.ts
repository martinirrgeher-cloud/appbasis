import {describe,it,expect,vi} from "vitest";
import {withAp15ImportActor} from "../worker/ap15-import-actor";

describe("AP15 Excel import actor",()=>{
  it("preserves V25/default service and forwards only the authenticated actor on creates",async()=>{
    const service = {
      createAthlete:vi.fn<Parameters<typeof withAp15ImportActor>[0]["createAthlete"]>(),
      updateAthleteIfUnchanged:vi.fn<Parameters<typeof withAp15ImportActor>[0]["updateAthleteIfUnchanged"]>(),
      createAthleteGroupMembership:vi.fn<Parameters<typeof withAp15ImportActor>[0]["createAthleteGroupMembership"]>(),
    };
    expect(withAp15ImportActor(service)).toBe(service);
    const wrapped=withAp15ImportActor(service,"session-actor");
    const input={firstName:"Test",lastName:"Athlete",birthYear:null,notes:null};
    await wrapped.createAthlete("club",input);
    expect(service.createAthlete).toHaveBeenCalledExactlyOnceWith("club",input,"session-actor");
    await wrapped.createAthleteGroupMembership("club",{athleteId:"a",groupId:"g",startedOn:"2026-12-21",endedOn:null});
    expect(service.createAthleteGroupMembership).toHaveBeenCalledExactlyOnceWith("club",{athleteId:"a",groupId:"g",startedOn:"2026-12-21",endedOn:null});
    expect(service.createAthlete).toHaveBeenCalledTimes(1);
  });
});
