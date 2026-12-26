import {describe,expect,it,vi} from "vitest";
import {delegatedSubjectModule,delegatedSubjectRoute,PostgresAthleteSubjectModuleHttp} from "../worker/athlete-subject-module-http";
import {withDelegatedAthleteScope,bindAthleteDelegationReader} from "../worker/athlete-module-delegation-postgres";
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
    for(const [path,method] of [["athletes/export.xlsx","GET"],["athletes/masterdata/athletes/create-complete","POST"],["athletes/masterdata/training-groups","POST"],["athletes/masterdata/athletes/id/deactivate","POST"],["training-plans/block-templates","POST"],["athletes/masterdata/athlete-group-memberships","POST"]]){
      expect(delegatedSubjectRoute(p+path,method!)).toBeNull();
    }
    expect(delegatedSubjectRoute(p+"athletes/masterdata/athletes/id/update","POST")).toBe("edit");
    expect(delegatedSubjectRoute(p+"athletes/masterdata/athlete-contacts/c/delete","POST")).toBe("edit");
    expect(delegatedSubjectRoute(p+"training-plans/exercise-options","GET")).toBe("view");
    expect(delegatedSubjectRoute(p+"training-plans/id/copy","POST")).toBe("edit");
    expect(delegatedSubjectRoute(p+"u12/session","POST")).toBe("edit");
    expect(delegatedSubjectModule(p+"kindertraining/registration")).toBeNull();
  });
  it("leaves staff and original own documentation path alone; denies unsupported athlete operations",async()=>{
    const dispatch=vi.fn(async()=>new Response(null,{status:204}));
    const request=new Request("https://club.example"+p+"athletes/export.xlsx");
    const staff=new PostgresAthleteSubjectModuleHttp({unsafe:async()=>[{source_role:"trainer",organization_id:"club"}]} as never,["athletes"]);
    expect(await staff.handle(request,new URL(request.url),current,dispatch)).toBeNull();
    const athlete=new PostgresAthleteSubjectModuleHttp({unsafe:async()=>[{source_role:"athlete",organization_id:"club"}]} as never,["athletes","training_documentation"]);
    expect((await athlete.handle(request,new URL(request.url),current,dispatch))?.status).toBe(403);
    vi.mocked(bindAthleteDelegationReader).mockReturnValueOnce({readCurrentDelegation:async()=>null});
    const legacy=new Request("https://club.example"+p+"training-documentation");
    expect(await athlete.handle(legacy,new URL(legacy.url),current,dispatch)).toBeNull();
    expect(dispatch).not.toHaveBeenCalled();
    expect(withDelegatedAthleteScope).not.toHaveBeenCalled();
  });
});
