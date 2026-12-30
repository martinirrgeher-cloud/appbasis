import {describe,expect,it,vi} from "vitest";
import {AthleteVideoLabHttp} from "../worker/athlete-videolab-http";
import {AthleteVideoAccessError,effectiveVideoAccess,type VideoLabAccessConfig} from "../worker/athlete-videolab-access";
import {resolveBoundUnifiedModuleAccess,assertBoundUnifiedTarget} from "../worker/athlete-module-delegation-postgres";
import {PostgresUlcVideoLabRepository} from "../worker/videolab-postgres";
import type {UlcLinzCurrentIdentity} from "../worker/authorization";

vi.mock("../worker/athlete-videolab-access",async original=>({...await original<typeof import("../worker/athlete-videolab-access")>(),
  lockVideoActor:vi.fn(async()=>"club"),videoLabScopeReady:vi.fn(async()=>true),readVideoLabScope:vi.fn(),effectiveVideoAccess:vi.fn()}));
vi.mock("../worker/athlete-module-delegation-postgres",async original=>({...await original<typeof import("../worker/athlete-module-delegation-postgres")>(),
  resolveBoundUnifiedModuleAccess:vi.fn(),assertBoundUnifiedTarget:vi.fn()}));
const caller:UlcLinzCurrentIdentity={identity:{identityId:"member",username:"member",displayName:"Member",contactEmail:null,personId:null,mustChangePassword:false,createdAt:new Date(),updatedAt:new Date(),passwordChangedAt:new Date(),disabledAt:null,accountStatus:"active"},access:"full",sessionToken:"test"};
const config:VideoLabAccessConfig={revision:1,connection:null,statistics:{level:"view",scope:{kind:"groups",groupIds:["team"]}}};
function service(role:"athlete"|"trainer",trainerActive=true){
  const tx={unsafe:vi.fn(async(q:string)=>q.includes("AS present")?[{present:true}]:q.includes("JOIN public.appbasis_trainer")?(trainerActive?[{id:"trainer-subject"}]:[]):[{source_role:role}])};
  let rollbacks=0;
  const gateway=new AthleteVideoLabHttp({unsafe:tx.unsafe,begin:async(fn:(q:unknown)=>Promise<unknown>)=>{try{return await fn(tx);}catch(e){rollbacks++;throw e;}}} as never);
  const request=(path:string,method="GET",body?:unknown)=>{const url=new URL("https://club.invalid/api/modules/videolab"+path);return gateway.handle(new Request(url,{method,...(body===undefined?{}:{body:JSON.stringify(body)})}),url,async()=>caller);};
  return {request,rolledBack:()=>rollbacks};
}
describe("AP24.1 independent V28 VideoLab routes",()=>{
  it("denies VideoLab and statistics for a trainer whose linked subject was deactivated",async()=>{
    vi.mocked(effectiveVideoAccess).mockResolvedValue({...config,connection:{kind:"groups",groupIds:["team"]}});
    const f=service("trainer",false);
    expect((await f.request("/link/access"))?.status).toBe(403);
    expect((await f.request("/statistics/access"))?.status).toBe(403);
    expect(f.rolledBack()).toBe(2);
  });
  it("statistics view does not implicitly grant a connection, masterdata, or publishing",async()=>{
    vi.mocked(effectiveVideoAccess).mockResolvedValue(config);
    vi.mocked(resolveBoundUnifiedModuleAccess).mockRejectedValue(new AthleteVideoAccessError("DENIED"));
    for(const role of ["athlete","trainer"] as const){
      const f=service(role);
      expect((await f.request("/link/access"))?.status).toBe(403);
      const stats=await f.request("/statistics/access");
      expect(await stats?.json()).toEqual({view:true,edit:false});
      expect((await f.request("/statistics/measurement","DELETE",{removeFromStatistics:true}))?.status).toBe(403);
      expect((await f.request("/athlete-selection?athleteId=member"))?.status).toBe(403);
      expect(f.rolledBack()).toBe(3);
    }
  });
  it("both roles may view only in-scope masterdata; view cannot edit opt-in or read the whole catalog",async()=>{
    const available=vi.spyOn(PostgresUlcVideoLabRepository.prototype,"selectionAvailable").mockResolvedValue(true);
    const selection=vi.spyOn(PostgresUlcVideoLabRepository.prototype,"athleteSelection").mockResolvedValue(true);
    vi.mocked(effectiveVideoAccess).mockResolvedValue({...config,statistics:{level:"none",scope:null}});
    vi.mocked(resolveBoundUnifiedModuleAccess).mockImplementation(async(_tx,_current,_org,_module,action)=>{
      if(action==="edit")throw new AthleteVideoAccessError("DENIED");
      return {organizationId:"club",identityId:"member",moduleKey:"athletes",scope:{kind:"groups",groupIds:["team"]}};
    });
    vi.mocked(assertBoundUnifiedTarget).mockImplementation(async(_tx,_assignment,target)=>{if(target.kind!=="subject"||target.subjectId!=="in-scope")throw new AthleteVideoAccessError("DENIED");});
    try{
      for(const role of ["athlete","trainer"] as const){
        const f=service(role);
        expect(await (await f.request("/athlete-selection?athleteId=in-scope"))?.json()).toEqual({enabled:true,canEdit:false});
        expect((await f.request("/athlete-selection?athleteId=foreign"))?.status).toBe(403);
        expect((await f.request("/athlete-selection","POST",{athleteId:"in-scope",enabled:false,expectedEnabled:true}))?.status).toBe(403);
        expect((await f.request("/catalog"))?.status).toBe(403);
        expect((await f.request("/statistics/access"))?.status).toBe(403);
      }
      expect(selection).toHaveBeenCalledTimes(2);
      expect(selection).toHaveBeenCalledWith("club","in-scope");
    }finally{available.mockRestore();selection.mockRestore();}
  });
});
