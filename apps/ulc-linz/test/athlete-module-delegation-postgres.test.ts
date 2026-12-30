import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { athleteDelegationSchemaReady, bindAthleteDelegationReader, PostgresAthleteModuleDelegation, readDelegatedAthleteSubjectIds, withDelegatedAthleteTarget } from "../worker/athlete-module-delegation-postgres";
import { lockVideoActor, type AthleteAccessSql } from "../worker/athlete-videolab-access";
import type { UlcLinzCurrentIdentity } from "../worker/authorization";
import { can, PostgresPrincipalPermissionAdministration, type PermissionPostgresClient } from "@appbasis/permissions";

vi.mock("../worker/athlete-videolab-access", async importOriginal => ({
  ...await importOriginal<typeof import("../worker/athlete-videolab-access")>(),
  lockVideoActor: vi.fn(async () => "club"),
}));
vi.mock("@appbasis/permissions", async importOriginal => ({
  ...await importOriginal<typeof import("@appbasis/permissions")>(),
  can: vi.fn(async () => true),
}));

const org="club", actor="admin", target="athlete";
const config={ moduleKey:"u12", revision:0, roleRevision:0, level:"edit", scope:{kind:"groups",groupIds:["g1"]} };
function fixture(opts:{ready?:boolean;roleRevision?:number;rowOrg?:string;groupExists?:boolean;present?:boolean|"malformed";sourceRole?:string}={}){
  const rows:Record<string,unknown>[]=[];
  const queries:{query:string;parameters:unknown[]}[]=[];
  const unsafe=vi.fn(async(query:string,parameters:unknown[]=[])=>{
    queries.push({query,parameters});
    if(query.includes("SELECT source_role,organization_id FROM ulc_linz_membership"))return [{source_role:opts.sourceRole??"athlete",organization_id:org}];
    if(query.includes(" AS present"))return [{present:opts.present??true}];
    if(query.includes("AS ready"))return [{ready:opts.ready??true}];
    if(query.includes("coalesce(max(revision)"))return [{revision:opts.roleRevision??0}];
    if(query.includes("SELECT DISTINCT ON (module_key)"))return rows.slice(-1);
    if(query.includes("SELECT m.group_id FROM public.ulc_linz_training_module_group"))return opts.groupExists===false?[]:[{group_id:"g1"}];
    if(query.includes("SELECT id FROM public.appbasis_training_group"))return opts.groupExists===false?[]:[{id:parameters[1]}];
    if(query.includes("INSERT INTO public.ulc_linz_athlete_module_delegation")){
      rows.push({ identity_id:parameters[0], organization_id:opts.rowOrg??parameters[1], module_key:parameters[2],revision:parameters[3],role_revision:parameters[4],level:parameters[5],scope:parameters[6]===null?null:JSON.parse(String(parameters[6])),state:query.includes("'active'")?"active":"pending" });
      return [{revision:parameters[3]}];
    }
    if(query.includes("SELECT id,name FROM public.appbasis_training_group"))return [{id:"g1",name:"U12"}];
    if(query.includes("SELECT a.id FROM public.appbasis_athlete"))return [{id:"subject-1"}];
    if(query.includes("SELECT id FROM public.appbasis_athlete WHERE"))return [{id:parameters[1]}];
    if(query.includes("SELECT ag.athlete_id FROM public.appbasis_athlete_group_membership"))return parameters[2]==="subject-1"?[{athlete_id:parameters[2]}]:[];
    if(query.includes("FROM appbasis_permission_principal_role"))return [{role_id:"ulc-linz:athlete"}];
    if(query.includes("FROM appbasis_permission_principal_grant")||query.includes("FROM appbasis_permission_principal_revoke"))return [];
    if(query.includes("FROM appbasis_permission_principal")||query.includes("UPDATE appbasis_permission_principal"))return [{principal_id:parameters[0]}];
    if(query.includes("FROM appbasis_permission_role_capability"))return [];
    if(query.includes("FROM appbasis_permission_role"))return [{role_id:"ulc-linz:athlete"}];
    throw new Error("Unexpected query: "+query);
  });
  const client={unsafe} as PermissionPostgresClient;
  const sql={...client,begin:async <T>(run:(tx:PermissionPostgresClient)=>Promise<T>)=>run(client)} as AthleteAccessSql;
  return {service:new PostgresAthleteModuleDelegation(sql),sql,client,queries,rows};
}

describe("V28 source-only delegation persistence (mocked transaction; no DDL execution)",()=>{
  it("proposes one isolated table, owner cascade, explicit module/scope constraints and no public grant/backfill",()=>{
    const sql=readFileSync(new URL("../proposals/athlete-module-access-v28/migrations/0027_ulc_linz_athlete_module_delegation.sql",import.meta.url),"utf8");
    expect(sql.match(/CREATE TABLE /g)).toHaveLength(1);
    expect(sql).toContain("CREATE UNIQUE INDEX ulc_linz_membership_identity_org_v28_uidx ON public.ulc_linz_membership (identity_id, organization_id)");
    expect(sql).toContain("FOREIGN KEY (identity_id, organization_id) REFERENCES public.ulc_linz_membership(identity_id, organization_id)");
    expect(sql).toContain("ON UPDATE RESTRICT ON DELETE CASCADE NOT DEFERRABLE");
    expect(sql).toContain("PRIMARY KEY (identity_id, module_key, revision)");
    expect(sql).toContain("role_revision integer NOT NULL CHECK (role_revision >= 0)");
    expect(sql).toContain("REVOKE ALL ON TABLE public.ulc_linz_athlete_module_delegation FROM PUBLIC");
    expect(sql).not.toMatch(/\bALTER TABLE\b|\bINSERT INTO\b|\bGRANT\s+(SELECT|ALL|INSERT)\b/);
  });
  it("denies absent schema and requires verified runtime table privileges",async()=>{
    const f=fixture({ready:false});
    await expect(athleteDelegationSchemaReady(f.client)).resolves.toBe(false);
    await expect(f.service.adminConfiguration(org,actor,target,config)).rejects.toMatchObject({code:"UNAVAILABLE"});
    expect(f.rows).toHaveLength(0);
    expect(f.queries[0]?.query).toContain("PRIMARY KEY (identity_id, module_key, revision)");
  });
  it("stores explicit pending configuration after admin and athlete locks; no grants are changed",async()=>{
    const f=fixture();
    const initial=await f.service.adminConfiguration(org,actor,target);
    expect(initial.modules).toHaveLength(10);
    expect(initial.modules.every(m=>m.active===false&&m.level==="none")).toBe(true);
    const result=await f.service.adminConfiguration(org,actor,target,config);
    expect(result.status).toBe("configuration-only");
    expect(result.modules.find(m=>m.moduleKey==="u12")).toEqual({...config,label:"U12",scopeOptions:["own","groups","organization"],revision:1,active:false});
    expect(result.modules.find(m=>m.moduleKey==="countdown")?.scopeOptions).toEqual(["personal"]);
    expect(result.modules.find(m=>m.moduleKey==="exercise_catalog")?.scopeOptions).toEqual(["shared"]);
    expect(vi.mocked(lockVideoActor)).toHaveBeenCalledWith(f.client,actor,"admin",org);
    expect(vi.mocked(lockVideoActor)).toHaveBeenCalledWith(f.client,target,"athlete",org,true);
    expect(f.queries.every(q=>!q.query.includes("principal_grant")&&!q.query.includes("principal_revoke"))).toBe(true);
    const version=f.queries.findIndex(q=>q.query.includes("UPDATE appbasis_permission_principal"));
    const append=f.queries.findIndex(q=>q.query.includes("INSERT INTO public.ulc_linz_athlete_module_delegation"));
    expect(version).toBeGreaterThanOrEqual(0);
    expect(version).toBeLessThan(append);
    expect(f.queries.some(q=>q.query.includes("FOR SHARE")&&q.parameters[0]===org&&q.parameters[1]==="g1")).toBe(true);
    await expect(f.service.adminConfiguration(org,actor,target,config)).rejects.toMatchObject({code:"STALE"});
  });
  it("commits canonical permissions and explicit scope for an admitted module only, without modifying other capabilities",async()=>{
    const f=fixture();
    const update=vi.spyOn(PostgresPrincipalPermissionAdministration.prototype,"replacePrincipalPermissions").mockResolvedValue(undefined as never);
    try{
      const service=new PostgresAthleteModuleDelegation(f.sql,["u12"]);
      const result=await service.adminConfiguration(org,actor,target,config);
      expect(update).toHaveBeenCalledWith(target,{grants:["ulc-linz:module:u12:edit","ulc-linz:module:u12:view"],revokes:[]},expect.objectContaining({actorPrincipalId:actor}),{expectedGrants:[],expectedRevokes:[]});
      expect(f.rows[0]?.state).toBe("active");
      expect(result.modules.find(m=>m.moduleKey==="u12")).toMatchObject({active:true,activationAvailable:true,effectiveLevel:"edit"});
      await service.adminConfiguration(org,actor,target,{...config,revision:1,level:"none",scope:null});
      expect(update).toHaveBeenLastCalledWith(target,{grants:[],revokes:[]},expect.anything(),expect.anything());
      expect(f.rows[1]?.state).toBe("active");
      await expect(service.adminConfiguration(org,actor,target,{...config,revision:2,scope:{kind:"own"}})).rejects.toMatchObject({code:"INVALID"});
    }finally{update.mockRestore();}
  });
  it("does not append scope revision when canonical permission write fails",async()=>{
    const f=fixture();
    const update=vi.spyOn(PostgresPrincipalPermissionAdministration.prototype,"replacePrincipalPermissions").mockRejectedValue(new Error("write rejected"));
    try{
      await expect(new PostgresAthleteModuleDelegation(f.sql,["u12"]).adminConfiguration(org,actor,target,config)).rejects.toThrow("write rejected");
      expect(f.rows).toHaveLength(0);
    }finally{update.mockRestore();}
  });
  it("rejects invalid groups, stale role revision, self administration and unauthorized admin",async()=>{
    await expect(fixture({groupExists:false}).service.adminConfiguration(org,actor,target,config)).rejects.toMatchObject({code:"INVALID"});
    await expect(fixture({roleRevision:2}).service.adminConfiguration(org,actor,target,config)).rejects.toMatchObject({code:"STALE"});
    await expect(fixture().service.adminConfiguration(org,actor,actor,config)).rejects.toMatchObject({code:"DENIED"});
    vi.mocked(can).mockResolvedValueOnce(false);
    const f=fixture();
    await expect(f.service.adminConfiguration(org,actor,target,config)).rejects.toMatchObject({code:"DENIED"});
    expect(f.rows).toHaveLength(0);
  });
  it("binds the persisted row to the identity/organization and exposes the current role epoch to the future guard",async()=>{
    const f=fixture();
    await f.service.adminConfiguration(org,actor,target,config);
    const read=bindAthleteDelegationReader(f.client);
    await expect(read.readCurrentDelegation({organizationId:org,identityId:target,moduleKey:"u12"})).resolves.toEqual({currentRoleRevision:0,latest:null});
    f.rows[0]!.state="active"; // fixture only: no production method writes active rows
    await expect(read.readCurrentDelegation({organizationId:org,identityId:target,moduleKey:"u12"})).resolves.toEqual({currentRoleRevision:0,latest:{identityId:target,organizationId:org,...config,revision:1}});
    await expect(read.readCurrentDelegation({organizationId:"foreign",identityId:target,moduleKey:"u12"})).rejects.toMatchObject({code:"DENIED"});
  });
  it("uses a bound, explicit subject collection query; denies pending, stale, unauthorized or non-subject use",async()=>{
    const f=fixture();
    const current:UlcLinzCurrentIdentity={
      identity:{identityId:target,username:"athlete",displayName:"Athlete",contactEmail:null,personId:null,mustChangePassword:false,createdAt:new Date(0),updatedAt:new Date(0),passwordChangedAt:new Date(0),disabledAt:null,accountStatus:"active"},
      access:"full",sessionToken:"test"
    };
    await f.service.adminConfiguration(org,actor,target,config);
    await expect(readDelegatedAthleteSubjectIds(f.client,current,org,"u12")).rejects.toMatchObject({code:"DENIED"});
    expect(f.queries.some(q=>q.query.includes("SELECT a.id FROM public.appbasis_athlete"))).toBe(false);
    f.rows[0]!.state="active";
    await expect(readDelegatedAthleteSubjectIds(f.client,current,org,"u12")).resolves.toEqual(["subject-1"]);
    const query=f.queries.find(q=>q.query.includes("SELECT a.id FROM public.appbasis_athlete"))!;
    expect(query.query).toContain("a.organization_id=$1");
    expect(query.query).toContain("ag.group_id IN (SELECT jsonb_array_elements_text($3::jsonb))");
    expect(query.query).toContain("ag.ended_on");
    expect(query.parameters).toEqual([org,target,JSON.stringify(["g1"])]);
    f.rows[0]!.role_revision=2;
    await expect(readDelegatedAthleteSubjectIds(f.client,current,org,"u12")).rejects.toMatchObject({code:"DENIED"});
    await expect(readDelegatedAthleteSubjectIds(f.client,current,org,"countdown")).rejects.toMatchObject({code:"DENIED"});
    vi.mocked(can).mockResolvedValueOnce(false);
    await expect(readDelegatedAthleteSubjectIds(f.client,current,org,"u12")).rejects.toMatchObject({code:"DENIED"});
  });

  it("uses one locked scope decision for actual targets and never executes unapproved operations",async()=>{
    const f=fixture();
    const current:UlcLinzCurrentIdentity={
      identity:{identityId:target,username:"athlete",displayName:"Athlete",contactEmail:null,personId:null,mustChangePassword:false,createdAt:new Date(0),updatedAt:new Date(0),passwordChangedAt:new Date(0),disabledAt:null,accountStatus:"active"},
      access:"full",sessionToken:"test"
    };
    await f.service.adminConfiguration(org,actor,target,config);
    const input={organizationId:org,moduleKey:"u12" as const,action:"edit" as const};
    const resolve=vi.fn(async()=>({kind:"subject" as const,subjectId:"subject-1"}));
    const operation=vi.fn(async()=>({saved:true}));
    await expect(withDelegatedAthleteTarget(f.sql,current,input,resolve,operation)).rejects.toMatchObject({code:"DENIED"});
    expect(resolve).not.toHaveBeenCalled();expect(operation).not.toHaveBeenCalled();
    f.rows[0]!.state="active";
    await expect(withDelegatedAthleteTarget(f.sql,current,input,resolve,operation)).resolves.toEqual({saved:true});
    expect(operation).toHaveBeenCalledWith(f.client,{kind:"subject",subjectId:"subject-1"});
    expect(f.queries.some(q=>q.query.includes("FOR SHARE OF ag,g")&&q.parameters.join(",")==="club,g1,subject-1")).toBe(true);
    operation.mockClear();
    await expect(withDelegatedAthleteTarget(f.sql,current,input,async()=>({kind:"subject",subjectId:"outside"}),operation)).rejects.toMatchObject({code:"DENIED"});
    await expect(withDelegatedAthleteTarget(f.sql,current,input,async()=>({kind:"organization"}),operation)).rejects.toMatchObject({code:"DENIED"});
    f.rows[0]!.level="view";
    await expect(withDelegatedAthleteTarget(f.sql,current,input,resolve,operation)).rejects.toMatchObject({code:"DENIED"});
    expect(operation).not.toHaveBeenCalled();
  });

  it("countdown distinguishes exact V27 fallback, blocked V28, and locked explicit V28 history",async()=>{
    const current:UlcLinzCurrentIdentity={
      identity:{identityId:target,username:"athlete",displayName:"Athlete",contactEmail:null,personId:null,mustChangePassword:false,createdAt:new Date(0),updatedAt:new Date(0),passwordChangedAt:new Date(0),disabledAt:null,accountStatus:"active"},
      access:"full",sessionToken:"test"
    };
    const legacy=fixture({present:false,ready:false});
    await expect(legacy.service.authorizePersonalCountdown(current)).resolves.toBeNull();
    expect(legacy.queries.every(q=>!q.query.includes("AS ready"))).toBe(true);
    const staff=fixture({sourceRole:"trainer",present:true,ready:false});
    await expect(staff.service.authorizePersonalCountdown(current)).resolves.toBeNull();
    expect(staff.queries.every(q=>!q.query.includes(" AS present"))).toBe(true);
    for(const f of [fixture({present:"malformed"}),fixture({present:true,ready:false})]){
      await expect(f.service.authorizePersonalCountdown(current)).resolves.toBe(false);
      expect(f.queries.every(q=>!q.query.includes("SELECT DISTINCT ON"))).toBe(true);
    }
    const empty=fixture();
    await expect(empty.service.authorizePersonalCountdown(current)).resolves.toBe(false);
    expect(vi.mocked(lockVideoActor)).toHaveBeenCalledWith(empty.client,target,"athlete",org);
    for(const [state,level,scope,epoch,expected] of [
      ["pending","view",{kind:"personal"},0,false],
      ["active","none",null,0,false],
      ["active","view",{kind:"personal"},1,false],
      ["active","view",{kind:"personal"},0,true]
    ] as const){
      const f=fixture();
      f.rows.push({identity_id:target,organization_id:org,module_key:"countdown",revision:1,role_revision:epoch,state,level,scope});
      await expect(f.service.authorizePersonalCountdown(current)).resolves.toBe(expected);
    }
  });

});
