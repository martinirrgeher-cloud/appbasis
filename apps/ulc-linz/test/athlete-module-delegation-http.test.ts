import { describe, expect, it, vi } from "vitest";
import { athleteDelegationAdminHttp } from "../worker/athlete-module-delegation-http";
import { AthleteVideoAccessError } from "../worker/athlete-videolab-access";
import { UlcLinzAuthorizationDeniedError } from "../worker/authorization";
import { ULC_USER_ADMIN_SCRIPT } from "../worker/user-admin-ui";

const url = new URL("https://club.example/api/admin/users/athlete%20one/module-delegation");
const input={moduleKey:"u12",revision:0,roleRevision:0,level:"view",scope:{kind:"groups",groupIds:["g1"]}};
function fixture(){
  const authorize=vi.fn(async()=>({organizationId:"club",actorPrincipalId:"admin"}));
  const result={status:"configuration-only" as const,roleRevision:0,groups:[],modules:[]};
  const adminConfiguration=vi.fn(async()=>result);
  const call=(init?:RequestInit, target=url)=>athleteDelegationAdminHttp(new Request(target,init),target,{authorize,service:{adminConfiguration}});
  return {authorize,adminConfiguration,call};
}
const post=(body:unknown=input, headers:Record<string,string>={})=>({method:"POST",headers:{"content-type":"application/json",...headers},body:JSON.stringify(body)});
describe("V28 pending scope configuration HTTP",()=>{
  it("uses only the verified administrator context and decoded target",async()=>{
    const f=fixture();
    const r=await f.call(post());
    expect(r.status).toBe(200);
    expect(r.headers.get("cache-control")).toBe("private, no-store");
    expect(f.adminConfiguration).toHaveBeenCalledWith("club","admin","athlete one",input);
  });
  it("reads without writing, fails closed if schema is unavailable",async()=>{
    const f=fixture();
    await f.call();
    expect(f.adminConfiguration).toHaveBeenCalledWith("club","admin","athlete one",undefined);
    f.adminConfiguration.mockRejectedValueOnce(new AthleteVideoAccessError("UNAVAILABLE"));
    expect((await f.call()).status).toBe(503);
  });
  it("denies unauthorized actors, cross-origin, wrong method and query",async()=>{
    const f=fixture();
    f.authorize.mockRejectedValueOnce(new UlcLinzAuthorizationDeniedError());
    expect((await f.call()).status).toBe(403);
    expect((await f.call(post(input,{Origin:"https://other.example"}))).status).toBe(403);
    expect((await f.call({method:"PUT"})).status).toBe(405);
    expect((await f.call(undefined,new URL(url+"?org=other"))).status).toBe(400);
    expect(f.adminConfiguration).not.toHaveBeenCalled();
  });
  it("rejects malformed, oversized and non-JSON input before the service",async()=>{
    const f=fixture();
    for(const body of [null,[],true,"text"])expect((await f.call(post(body))).status).toBe(400);
    expect((await f.call(post("x".repeat(17000)))).status).toBe(413);
    expect((await f.call({method:"POST",body:"{" ,headers:{"content-type":"application/json"}})).status).toBe(400);
    expect((await f.call({method:"POST",body:"{}"})).status).toBe(415);
    expect(f.adminConfiguration).not.toHaveBeenCalled();
  });
  it("keeps stale and invalid responses distinct",async()=>{
    const f=fixture();
    f.adminConfiguration.mockRejectedValueOnce(new AthleteVideoAccessError("STALE"));
    expect((await f.call(post())).status).toBe(409);
    f.adminConfiguration.mockRejectedValueOnce(new AthleteVideoAccessError("INVALID"));
    expect((await f.call(post())).status).toBe(400);
  });
  it("offers a clearly inactive editor only when a configuration exists, also tracking unsaved edits",()=>{
    expect(ULC_USER_ADMIN_SCRIPT).toContain('["configuration-only","module-configuration"].includes(data.status)');
    expect(ULC_USER_ADMIN_SCRIPT).toContain("Diese Einstellungen sind noch nicht aktiv.");
    expect(ULC_USER_ADMIN_SCRIPT).toContain("snapshot.delegationDraftDirty=true");
    expect(ULC_USER_ADMIN_SCRIPT).toContain('"/module-delegation"');
    expect(()=>new Function(ULC_USER_ADMIN_SCRIPT)).not.toThrow();
  });
});
