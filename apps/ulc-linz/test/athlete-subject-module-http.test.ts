import {describe,expect,it,vi} from "vitest";
import {delegatedSubjectModule,delegatedSubjectRoute,PostgresAthleteSubjectModuleHttp} from "../worker/athlete-subject-module-http";
import {withDelegatedAthleteScope,bindAthleteDelegationReader} from "../worker/athlete-module-delegation-postgres";
import {AthleteVideoAccessError} from "../worker/athlete-videolab-access";
import type {UlcLinzCurrentIdentity} from "../worker/authorization";
vi.mock("../worker/athlete-module-delegation-postgres",async original=>({...await original<typeof import("../worker/athlete-module-delegation-postgres")>(),withDelegatedAthleteScope:vi.fn(),bindAthleteDelegationReader:vi.fn()}));
const p="/api/modules/";
const current={identity:{identityId:"athlete"}} as UlcLinzCurrentIdentity;
describe("AP24 subject module route boundaries",()=>{
  it("maps every scoped module and rejects dangerous unrelated routes",()=>{
    for(const [path,module] of [["athletes","athletes"],["training-plans","training_planning"],["training-documentation","training_documentation"],["kids","kindertraining"],["kindertraining","irrgeher"],["u12","u12"],["u14","u14"]]){
      expect(delegatedSubjectModule(p+path)).toBe(module);
      expect(delegatedSubjectRoute(p+path,"GET")).toBe("view");
    }
    for(const [path,method,action] of [["athletes/export.xlsx","GET","view"],["athletes/masterdata/athletes/create-complete","POST","edit"],["athletes/masterdata/training-groups","POST","edit"],["athletes/masterdata/athletes/id/deactivate","POST","edit"],["training-plans/block-templates","POST","edit"],["athletes/masterdata/athlete-group-memberships","POST","edit"]]){
      expect(delegatedSubjectRoute(p+path,method!)).toBe(action);
    }
    for(const [path,method] of [["athletes/masterdata/delete-all","POST"],["training-plans/unrelated","GET"],["u12/session","PATCH"]]){
      expect(delegatedSubjectRoute(p+path,method!)).toBeNull();
    }
    expect(delegatedSubjectRoute(p+"youth-categories","GET","u12")).toBe("view");
    expect(delegatedSubjectRoute(p+"youth-categories","POST","u12")).toBeNull();
    expect(delegatedSubjectRoute(p+"athletes/masterdata/athletes/id/update","POST")).toBe("edit");
    expect(delegatedSubjectRoute(p+"athletes/masterdata/athlete-contacts/c/delete","POST")).toBe("edit");
    expect(delegatedSubjectRoute(p+"training-plans/exercise-options","GET")).toBe("view");
    expect(delegatedSubjectRoute(p+"training-plans/id/copy","POST")).toBe("edit");
    expect(delegatedSubjectRoute(p+"u12/session","POST")).toBe("edit");
    expect(delegatedSubjectModule(p+"kindertraining/registration")).toBeNull();
  });
  it("uses the unified V28 scoped routes for both roles, denies unsupported operations, and only allows exact V27 predecessor fallback",async()=>{
    const dispatch=vi.fn(async()=>new Response(null,{status:204}));
    const request=new Request("https://club.example"+p+"athletes/export.xlsx");
    const gateway=(role:string,present:boolean)=>new PostgresAthleteSubjectModuleHttp({
      unsafe:async(q:string)=>q.includes("AS present")?[{present}]:[{source_role:role,organization_id:"club"}]
    } as never,["athletes","training_documentation"]);
    vi.mocked(withDelegatedAthleteScope).mockRejectedValue(new AthleteVideoAccessError("DENIED"));
    for(const role of ["trainer","athlete"]){
      const service=gateway(role,true);
      expect((await service.handle(request,new URL(request.url),current,dispatch))?.status).toBe(403);
      expect(withDelegatedAthleteScope).toHaveBeenLastCalledWith(expect.anything(),current,{organizationId:"club",moduleKey:"athletes",action:"view"},expect.any(Function));
      const unknown=new Request("https://club.example"+p+"athletes/masterdata/delete-all",{method:"POST"});
      expect((await service.handle(unknown,new URL(unknown.url),current,dispatch))?.status).toBe(403);
      expect(await gateway(role,false).handle(new Request("https://club.example"+p+"training-documentation"),new URL("https://club.example"+p+"training-documentation"),current,dispatch)).toBeNull();
    }
    expect(dispatch).not.toHaveBeenCalled();
    expect(withDelegatedAthleteScope).toHaveBeenCalledTimes(2);
  });
});
