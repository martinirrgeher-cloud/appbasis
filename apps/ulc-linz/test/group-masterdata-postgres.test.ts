import { describe, expect, it, vi } from "vitest";
import {PostgresAthleteMasterdataRepository,type AthleteMasterdataSnapshot,type AthleteMasterdataPostgresClient} from "@appbasis/athletes";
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
  let transactions=0;
  const tx: AthleteMasterdataPostgresClient = {
    async unsafe(query,args) {
      calls.push({query,args});
      if(query.includes("FROM appbasis_permission_principal WHERE")) return [{principal_id:"identity"}];
      if(query.includes("FROM appbasis_permission_principal_role")) return [{role_id:"ulc-linz:"+(options.role??"trainer")}];
      if(query.includes("FROM appbasis_permission_role WHERE")) return [{role_id:"ulc-linz:trainer"}];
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
  return {service:new PostgresUlcGroupMasterdata(sql),calls,transactions:()=>transactions};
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

describe("AP24.1 same scoped native special functions",()=>{
  it("binds masterdata scope and writes to the authenticated actor, with no club-wide fallback",async()=>{
    const {createUnifiedMasterdataRuntime}=await import("../worker/unified-masterdata-runtime");
    const read=vi.spyOn(PostgresAthleteMasterdataRepository.prototype,"readOrganizationSnapshot").mockResolvedValue(snapshot);
    const write=vi.spyOn(PostgresAthleteMasterdataRepository.prototype,"updateAthlete").mockResolvedValue(athlete("shared"));
    const tx={unsafe:vi.fn(async(query:string,args?:unknown[])=>{
      if(query.includes("AS today"))return [{today:scope.today}];
      if(query.includes("SELECT id FROM appbasis_athlete"))return [{id:args?.[1]}];
      if(query.includes("FROM appbasis_athlete_group_membership pm"))return args?.[1]==="shared"?[{group_id:"own"}]:[];
      throw Error("unexpected SQL "+query);
    })};
    try{
      for(const identityId of ["trainer-id","athlete-id"]){
        const actor={...current,identity:{...current.identity,identityId}};
        const assignment={organizationId:"club",identityId,moduleKey:"athletes" as const,scope:{kind:"groups" as const,groupIds:["own"]}};
        const assertTarget=vi.fn(async()=>{});
        const readonly=await createUnifiedMasterdataRuntime(tx as never,assignment,assertTarget,false,false,actor);
        expect(readonly.groupMasterdata).toBeUndefined();
        expect((await readonly.athleteMasterdata.readOrganizationSnapshot("club")).athletes.map(a=>a.id)).toEqual(["shared"]);
        await expect(readonly.athleteMasterdata.readOrganizationSnapshot("foreign")).rejects.toThrow("access denied");
        const edit=await createUnifiedMasterdataRuntime(tx as never,assignment,assertTarget,true,false,actor);
        await expect(edit.athleteMasterdata.createTrainingGroup("club",{name:"forbidden"})).rejects.toThrow("access denied");
        await expect(edit.groupMasterdata!.updateAthlete(actor,"foreign",{firstName:"Changed",lastName:"Last",birthYear:null,notes:null})).rejects.toThrow("access denied");
        await expect(edit.groupMasterdata!.updateAthlete(actor,"shared",{firstName:"Changed",lastName:"Last",birthYear:null,notes:null})).resolves.toMatchObject({id:"shared"});
        expect(assertTarget).toHaveBeenCalledWith({kind:"group",groupId:"own"});
        expect(tx.unsafe).toHaveBeenCalledWith(expect.stringContaining("$4::date"),["club","shared",'["own"]',scope.today]);
      }
      expect(write).toHaveBeenCalledTimes(2);
    }finally{read.mockRestore();write.mockRestore();}
  });
  it("retains historical attendance memberships and same-group trainers but strips unrelated contacts and notes",async()=>{
    const {createScopedAthleteYouthRuntime}=await import("../worker/athlete-youth-runtime");
    const read=vi.spyOn(PostgresAthleteMasterdataRepository.prototype,"readOrganizationSnapshot").mockResolvedValue({...snapshot,trainers:snapshot.trainers.map(t=>({...t,notes:"private",phone:"private",email:"private"}))});
    try{
      const assertTarget=vi.fn(async()=>{});
      const tx={unsafe:vi.fn()};
      const bound=await createScopedAthleteYouthRuntime(tx as never,{organizationId:"club",identityId:"actor",moduleKey:"u12",scope:{kind:"groups",groupIds:["own"]}},assertTarget,false,false);
      const data=await bound.masterdata.readOrganizationSnapshot("club");
      expect(data.athletes.map(a=>a.id)).toEqual(["shared","expired","future","inactive"]);
      expect(data.trainers.map(t=>t.id)).toEqual(["t","shared-t"]);
      expect(data.trainers.every(t=>t.notes===null&&t.phone===null&&t.email===null)).toBe(true);
      expect(data.athleteContacts).toEqual([]);
      expect(data.athleteGroupMemberships.every(m=>m.groupId==="own")).toBe(true);
      await expect(bound.masterdata.readOrganizationSnapshot("foreign")).rejects.toThrow("access denied");
      expect(assertTarget).toHaveBeenCalledWith({kind:"group",groupId:"own"});
    }finally{read.mockRestore();}
  });
});
