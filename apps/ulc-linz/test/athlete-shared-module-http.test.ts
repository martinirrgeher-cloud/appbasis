import {describe,expect,it,vi} from "vitest";
import {PostgresAthleteSharedModuleHttp,sharedModuleRoute} from "../worker/athlete-shared-module-http";
import type {UlcLinzCurrentIdentity} from "../worker/authorization";
import type {PermissionPostgresClient} from "@appbasis/permissions";
import {withDelegatedAthleteTarget} from "../worker/athlete-module-delegation-postgres";
vi.mock("../worker/athlete-module-delegation-postgres",async original=>({...await original<typeof import("../worker/athlete-module-delegation-postgres")>(),withDelegatedAthleteTarget:vi.fn()}));
const current={identity:{identityId:"athlete"}} as UlcLinzCurrentIdentity;
const prefix="/api/modules/";
function fixture(role="athlete"){
  const tx={unsafe:vi.fn(async()=>[])} as PermissionPostgresClient;
  const sql={unsafe:vi.fn(async()=>[{source_role:role,organization_id:"club"}]),begin:vi.fn(async(run:(tx:PermissionPostgresClient)=>Promise<unknown>)=>run(tx))};
  const gateway=new PostgresAthleteSharedModuleHttp(sql as never,["exercise_catalog","training_blocks"]);
  const dispatch=vi.fn(async()=>new Response(null,{status:204}));
  const request=new Request("https://club.example"+prefix+"exercise-catalog",{method:"POST"});
  return {tx,sql,gateway,dispatch,request};
}
describe("AP24 shared module closed admission",()=>{
  it("only admits explicit template operations, not history, media, mutations of vocabulary or hard deletion",()=>{
    for(const [path,method] of [["exercise-catalog/id/usage","GET"],["exercise-catalog/id/private-media","GET"],["exercise-catalog/id/private-media/a/content","GET"],["exercise-catalog/import-apply","POST"],["exercise-catalog/options","POST"],["training-blocks/id/delete-unused","POST"],["training-blocks/id/usage","GET"]]){
      expect(sharedModuleRoute(prefix+path,method!)).toBeNull();
    }
    expect(sharedModuleRoute(prefix+"exercise-catalog/id/favorite","PUT")?.action).toBe("view");
    expect(sharedModuleRoute(prefix+"training-blocks/id/revisions/3","GET")?.action).toBe("view");
    expect(sharedModuleRoute(prefix+"training-blocks/id/update","POST")?.action).toBe("edit");
  });
  it("leaves staff to their existing authorization and denies nonallowlisted athlete requests",async()=>{
    const staff=fixture("trainer");
    expect(await staff.gateway.handle(staff.request,new URL(staff.request.url),current,staff.dispatch)).toBeNull();
    expect(staff.dispatch).not.toHaveBeenCalled();
    const f=fixture();
    const denied=new Request("https://club.example"+prefix+"training-blocks/id/delete-unused",{method:"POST"});
    expect((await f.gateway.handle(denied,new URL(denied.url),current,f.dispatch))?.status).toBe(403);
    expect(f.dispatch).not.toHaveBeenCalled();
  });
  it("dispatches inside the central transaction and rolls back a failed handler response",async()=>{
    const f=fixture();
    vi.mocked(withDelegatedAthleteTarget).mockImplementation(async(sql,_current,_input,resolve,operate)=>sql.begin(async(tx)=>operate(tx,await resolve(tx))));
    f.dispatch.mockResolvedValueOnce(new Response(null,{status:409}));
    expect((await f.gateway.handle(f.request,new URL(f.request.url),current,f.dispatch))?.status).toBe(409);
    expect(f.tx.unsafe).toHaveBeenCalledWith("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ");
    expect(f.dispatch).toHaveBeenCalledWith(f.tx,expect.objectContaining({moduleKey:"exercise_catalog",action:"edit"}),{organizationId:"club",actorPrincipalId:"athlete",canEdit:true});
    await expect(f.sql.begin.mock.results[0]!.value).rejects.toThrow("Delegated operation rejected");
  });
});
