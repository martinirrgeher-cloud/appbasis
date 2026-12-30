import {describe,expect,it,vi} from "vitest";
import {readScopedAthleteRoster} from "../worker/athlete-subject-runtime";
import type {AthleteScopeAssignment} from "../worker/athlete-module-scope";

const assignment:AthleteScopeAssignment={organizationId:"club",identityId:"user",moduleKey:"athletes",scope:{kind:"groups",groupIds:["g"]}};
const row=(id:string)=>({id,organization_id:"club",first_name:"A",last_name:"B",birth_year:2000,notes:null,is_active:true});
const subset=(id:string)=>({training_groups:[],athletes:[row(id)],athlete_contacts:[],athlete_group_memberships:[]});
describe("AP24 scoped roster",()=>{
  it("uses only server-resolved identifiers, tenant and explicit group scope",async()=>{
    const unsafe=vi.fn().mockResolvedValueOnce([{id:"a"}]).mockResolvedValueOnce([{id:"g"}]).mockResolvedValueOnce([subset("a")]);
    const snapshot=await readScopedAthleteRoster({unsafe} as never,assignment);
    expect(unsafe.mock.calls[0]?.[0]).toContain("actor.source_role IN ('athlete','trainer')");
    expect(unsafe.mock.calls[0]?.[1]).toEqual(["club","user",'["g"]']);
    expect(unsafe.mock.calls[2]?.[1]).toEqual(["club",'["a"]','["g"]',false]);
    expect(snapshot.athletes.map(a=>a.id)).toEqual(["a"]);
    expect(snapshot.trainers).toEqual([]);
    expect(snapshot.athleteContacts).toEqual([]);
  });
  it("fails closed if a repository returns a subject beyond the allowed IDs",async()=>{
    const unsafe=vi.fn().mockResolvedValueOnce([{id:"a"}]).mockResolvedValueOnce([{id:"g"}]).mockResolvedValueOnce([subset("other")]);
    await expect(readScopedAthleteRoster({unsafe} as never,assignment)).rejects.toThrow();
  });
});
