import { describe, expect, it } from "vitest";
import { InMemoryPermissionStore, principalId, roleId } from "@appbasis/permissions";
import type { AthleteMasterdataSnapshot, AthleteMasterdataPostgresClient } from "@appbasis/athletes";
import type { UlcLinzCurrentIdentity } from "../worker/authorization";
import { PostgresUlcGroupMasterdata, filterGroupMasterdata, assertOwnMasterdataGroup } from "../worker/group-masterdata-postgres";

const current: UlcLinzCurrentIdentity = {
  identity: {
    identityId: "identity", username: "trainer", displayName: "Trainer", contactEmail: null, personId: null,
    mustChangePassword: false, createdAt: new Date(), updatedAt: new Date(),
    passwordChangedAt: new Date(), disabledAt: null, accountStatus: "active",
  },
  sessionToken: "test", access: "full",
};
const group = (id: string, organizationId = "club", isActive = true) => ({
  id, organizationId, name:id, shortName:null, description:null, attendanceMode:"trainer_roll_call" as const, isActive, sortOrder:1,
});
const athlete = (id: string, organizationId = "club", isActive = true) => ({
  id, organizationId, firstName:"First", lastName:"Last", birthYear:null, notes:null, isActive,
});
const trainer = (id: string) => ({
  id, organizationId:"club", firstName:"First", lastName:"Last", phone:null, email:null, notes:null, isActive:true,
});
const membership = (athleteId: string, groupId: string, startedOn = "2026-01-01", endedOn: string|null = null) =>
  ({organizationId:"club",athleteId,groupId,startedOn,endedOn});
const scope = {organizationId:"club",trainerId:"t",groupIds:["own"],today:"2026-12-20"};
const snapshot: AthleteMasterdataSnapshot = {
  trainingGroups:[group("own"),group("foreign"),group("inactive","club",false)],
  athletes:[athlete("shared"),athlete("foreign"),athlete("expired"),athlete("future"),athlete("inactive","club",false),athlete("other","different")],
  trainers:[trainer("t"),trainer("foreign-t"),trainer("shared-t")],
  athleteContacts:[],
  athleteGroupMemberships:[
    membership("shared","own"),membership("shared","foreign"),membership("foreign","foreign"),
    membership("expired","own","2026-01-01","2026-12-19"),membership("future","own","2027-01-01"),
    membership("inactive","own"),membership("other","own"),
  ],
  trainerGroupMemberships:[
    {organizationId:"club",trainerId:"t",groupId:"own"},
    {organizationId:"club",trainerId:"shared-t",groupId:"own"},
    {organizationId:"club",trainerId:"shared-t",groupId:"foreign"},
    {organizationId:"club",trainerId:"foreign-t",groupId:"foreign"},
  ],
};
function fixture(options: {role?: string; active?:boolean; groupIds?:string[]; personGroups?:string[]} = {}) {
  const calls: {query:string; args:unknown[]|undefined}[] = [];
  const role = roleId("ulc-linz:"+(options.role ?? "trainer"));
  const permissions = new InMemoryPermissionStore({knownCapabilities:[],roles:[{roleId:role,capabilities:[]}],principals:[
    {principalId:principalId("identity"),roleIds:[role],grants:[],revokes:[]},
  ]});
  let transactions=0;
  const tx: AthleteMasterdataPostgresClient = {
    async unsafe(query,args) {
      calls.push({query,args});
      if(query.includes("FROM ulc_linz_membership")) return [{organization_id:"club",source_role:"trainer",active:options.active??true,subject_id:"t",today:scope.today}];
      if(query.includes("FROM appbasis_trainer WHERE") && query.includes("FOR SHARE")) return [{id:"t"}];
      if(query.includes("FROM appbasis_trainer_group_membership tm")) return (options.groupIds??["own"]).map(group_id=>({group_id}));
      if(query.includes("FOR UPDATE") && query.includes("FROM appbasis_athlete")) return [{id:args?.[1]}];
      if(query.includes("FROM appbasis_athlete_group_membership pm")) return (options.personGroups??["own"]).map(group_id=>({group_id}));
      if(query.startsWith("UPDATE appbasis_athlete")) return [{id:args?.[0],organization_id:"club",first_name:"New",last_name:"Last",birth_year:null,notes:null,is_active:true}];
      throw new Error("Unexpected SQL: "+query);
    },
  };
  const sql = {unsafe:tx.unsafe, async begin<T>(fn:(client:AthleteMasterdataPostgresClient)=>Promise<T>) {transactions++; return fn(tx);}};
  return {service:new PostgresUlcGroupMasterdata(sql,permissions),calls,transactions:()=>transactions};
}

describe("AP14 bounded group masterdata",()=>{
  it("only exposes own active people and assignments; a shared person is visible without foreign memberships",()=>{
    const result=filterGroupMasterdata(snapshot,scope);
    expect(result.athletes.map(a=>a.id)).toEqual(["shared"]);
    expect(result.trainers.map(t=>t.id)).toEqual(["t","shared-t"]);
    expect(result.trainingGroups.map(g=>g.id)).toEqual(["own"]);
    expect(result.athleteGroupMemberships.map(m=>m.groupId)).toEqual(["own"]);
    expect(result.trainerGroupMemberships.every(m=>m.groupId==="own")).toBe(true);
    expect(()=>assertOwnMasterdataGroup(scope,"foreign")).toThrow();
  });
  it("derives trainer scope without an organization-wide edit grant",async()=>{
    const f=fixture();
    expect(await f.service.access(current)).toEqual(scope);
    expect(f.transactions()).toBe(1);
    expect(f.calls.every(c=>c.query.includes("FOR SHARE"))).toBe(true);
  });
  it("denies wrong role, inactive account membership and no assigned active group",async()=>{
    for(const options of [{role:"functionary"},{active:false},{groupIds:[]}]){
      const f=fixture(options);
      await expect(f.service.access(current)).rejects.toThrow("access denied");
    }
  });
  it("allows shared athlete profile editing within the transaction using an own membership",async()=>{
    const f=fixture();
    const result=await f.service.updateAthlete(current,"shared",{firstName:"New",lastName:"Last",birthYear:null,notes:null});
    expect(result?.firstName).toBe("New");
    expect(f.transactions()).toBe(1);
    expect(f.calls.find(c=>c.query.includes("FROM appbasis_athlete_group_membership pm"))?.args).toEqual(["club","shared",'["own"]']);
    expect(f.calls.filter(c=>c.query.startsWith("UPDATE appbasis_athlete"))).toHaveLength(1);
  });
  it("denies a foreign person and foreign group before any write",async()=>{
    const f=fixture({personGroups:[]});
    await expect(f.service.updateAthlete(current,"foreign",{firstName:"New",lastName:"Last",birthYear:null,notes:null})).rejects.toThrow("access denied");
    await expect(f.service.createTrainer(current,{trainer:{firstName:"New",lastName:"Last"},groupId:"foreign"})).rejects.toThrow("access denied");
    await expect(f.service.endAthleteGroup(current,"shared","foreign")).rejects.toThrow("access denied");
    expect(f.calls.some(c=>/^\s*(UPDATE|INSERT|DELETE)\b/.test(c.query))).toBe(false);
  });
});
