import { describe, expect, it, vi } from "vitest";
import { PostgresScopedAthleteReader } from "../src";

const athlete={id:"a",organization_id:"club",first_name:"A",last_name:"B",birth_year:2000,notes:null,is_active:true};
const group={id:"g",organization_id:"club",name:"G",short_name:null,description:null,attendance_mode:"trainer_roll_call",is_active:true,sort_order:1};
const membership={organization_id:"club",athlete_id:"a",group_id:"g",started_on:"2025-01-01",ended_on:null};
const contact={id:"c",organization_id:"club",athlete_id:"a",contact_name:"C",relationship:null,phone:"123",is_emergency:false,priority:1,notes:null};
const snapshot={athletes:[athlete],training_groups:[group],athlete_group_memberships:[membership],athlete_contacts:[] as typeof contact[]};
describe("scoped read-only athlete adapter",()=>{
  it("binds tenant, explicit IDs and personal-field flag, without a trainer query",async()=>{
    const unsafe=vi.fn().mockResolvedValue([snapshot]);
    const data=await new PostgresScopedAthleteReader({unsafe}).readAthleteSubset("club",["a"],["g"]);
    expect(unsafe.mock.calls[0]?.[1]).toEqual(["club",'["a"]','["g"]',false]);
    expect(unsafe.mock.calls[0]?.[0]).not.toContain("appbasis_trainer");
    expect(data.athletes.map(a=>a.id)).toEqual(["a"]);
    expect(data.athleteGroupMemberships).toHaveLength(1);
    expect(data.athleteContacts).toEqual([]);
  });
  it.each([
    {...snapshot,athletes:[{...athlete,organization_id:"foreign"}]},
    {...snapshot,athletes:[{...athlete,id:"other"}]},
    {...snapshot,training_groups:[{...group,id:"other"}]},
    {...snapshot,athlete_group_memberships:[{...membership,group_id:"other"}]},
    {...snapshot,athlete_contacts:[contact]},
    {...snapshot,athletes:[{...athlete,notes:"private"}]},
  ])("rejects unexpected rows on the minimal read",async(row)=>{
    const unsafe=vi.fn().mockResolvedValue([row]);
    await expect(new PostgresScopedAthleteReader({unsafe}).readAthleteSubset("club",["a"],["g"])).rejects.toThrow();
  });
  it("allows explicit personal fields only for the authorized subject",async()=>{
    const unsafe=vi.fn().mockResolvedValueOnce([{...snapshot,athlete_contacts:[contact]}])
      .mockResolvedValueOnce([{...snapshot,athlete_contacts:[{...contact,athlete_id:"other"}]}]);
    const reader=new PostgresScopedAthleteReader({unsafe});
    expect((await reader.readAthleteSubset("club",["a"],["g"],true)).athleteContacts).toHaveLength(1);
    await expect(reader.readAthleteSubset("club",["a"],["g"],true)).rejects.toThrow();
  });
  it("does not read personal data for shared group vocabulary",async()=>{
    const unsafe=vi.fn().mockResolvedValue([group]);
    expect(await new PostgresScopedAthleteReader({unsafe}).readActiveTrainingGroups("club")).toHaveLength(1);
    expect(unsafe.mock.calls[0]?.[1]).toEqual(["club"]);
    expect(unsafe.mock.calls[0]?.[0]).not.toContain("appbasis_athlete");
  });
});
