import { describe,it,expect } from "vitest";
import { PostgresUlcPermissionProfileCatalog } from "../worker/user-admin-profile-catalog";
import { ULC_PERMISSION_PRESETS, ULC_USER_ACCESS_MODULES } from "../worker/user-admin-permission-profiles";
import type { UlcUserAccessSql } from "../worker/user-admin-access";
import { ULC_ROLE_PROFILE_HTML, ULC_ROLE_PROFILE_SCRIPT } from "../worker/role-profile-catalog-ui";
function fixture(){
  const saved=new Map<string,{revision:number;profiles_json:string}>();
  const writes:unknown[][]=[];
  const sql:UlcUserAccessSql={async unsafe(query,args=[]){
    const org=String(args[0]);
    if(query.startsWith("SELECT revision")){const p=saved.get(org);return p?[p]:[];}
    if(!query.startsWith("INSERT INTO public.ulc_linz_permission_profile_catalog"))throw Error("Unexpected SQL");
    const revision=Number(args[1]);
    if((saved.get(org)?.revision??0)>=revision)return [];
    saved.set(org,{revision,profiles_json:String(args[2])});writes.push(args);return [{revision}];
  }};
  return {repo:new PostgresUlcPermissionProfileCatalog(sql),saved,writes};
}
const modules=ULC_USER_ACCESS_MODULES.map(m=>({key:m.key,level:"none"}));
const draft=(changes:Record<string,unknown>={})=>({id:null,expectedRevision:0,name:"Assistenztrainer",description:"",sourceRole:"trainer",active:true,modules,...changes});
describe("AP5.1 independent role templates",()=>{
  it("uses the six existing templates without writing or mutating account permissions",async()=>{
    const {repo,writes}=fixture();const initial=await repo.read("org-a");
    expect(initial.revision).toBe(0);
    expect(initial.profiles).toEqual(ULC_PERMISSION_PRESETS.map(p=>({...p,active:true})));
    const p=initial.profiles[0]!;
    expect((await repo.save("org-a","actor",{...p,expectedRevision:0})).revision).toBe(0);
    expect(writes).toHaveLength(0);
  });
  it("creates, duplicates, deactivates and reactivates only scoped templates",async()=>{
    const {repo,writes}=fixture();const first=await repo.save("org-a","actor",draft());
    const p=first.profiles.find(x=>x.name==="Assistenztrainer")!;
    expect(first.revision).toBe(1);expect((await repo.read("org-b")).profiles).toHaveLength(6);
    expect((await repo.activeForRole("org-a","trainer")).map(x=>x.id)).toContain(p.id);
    expect((await repo.save("org-a","actor",{...p,active:false,expectedRevision:1})).revision).toBe(2);
    expect((await repo.activeForRole("org-a","trainer")).map(x=>x.id)).not.toContain(p.id);
    expect((await repo.save("org-a","actor",{...p,expectedRevision:2})).revision).toBe(3);
    const copy=await repo.save("org-a","actor",{...p,id:null,name:"Assistenztrainer (Kopie)",expectedRevision:3});
    expect(copy.profiles).toHaveLength(8);expect(copy.profiles.find(x=>x.name==="Assistenztrainer (Kopie)")?.id).not.toBe(p.id);
    expect(writes.every(args=>args[0]==="org-a"&&args[3]==="actor")).toBe(true);
    expect((await repo.read("org-b")).revision).toBe(0);
  });
  it("rejects stale drafts, duplicate names, role changes, illegal capabilities and malformed input",async()=>{
    const {repo,writes}=fixture();const p=(await repo.save("org-a","actor",draft())).profiles.find(x=>x.name==="Assistenztrainer")!;
    await expect(repo.save("org-a","actor",draft({name:"Andere"}))).rejects.toMatchObject({code:"STALE"});
    await expect(repo.save("org-a","actor",draft({name:" assistenztrainer ",expectedRevision:1}))).rejects.toMatchObject({code:"DUPLICATE"});
    await expect(repo.save("org-a","actor",{...p,sourceRole:"admin",expectedRevision:1})).rejects.toMatchObject({code:"INVALID"});
    await expect(repo.save("org-b","actor",{...p,expectedRevision:0})).rejects.toMatchObject({code:"NOT_FOUND"});
    await expect(repo.save("org-a","actor",draft({name:"Eltern Zusatz",sourceRole:"parent",modules:modules.map(m=>m.key==="athletes"?{...m,level:"edit"}:m),expectedRevision:1}))).rejects.toMatchObject({code:"INVALID"});
    await expect(repo.save("org-a","actor",draft({expectedRevision:1,organizationId:"org-b"}))).rejects.toMatchObject({code:"INVALID"});
    await expect(repo.save("org-a","actor",draft({expectedRevision:1,modules:[...modules,modules[0]]}))).rejects.toMatchObject({code:"INVALID"});
    expect(writes).toHaveLength(1);
  });
  it("does not reactivate defaults when persistence is corrupt or unavailable",async()=>{
    const {repo,saved}=fixture();saved.set("org-a",{revision:1,profiles_json:"[]"});
    await expect(repo.read("org-a")).rejects.toMatchObject({code:"CORRUPT"});
    const failed=new PostgresUlcPermissionProfileCatalog({async unsafe(){throw Error("SQL unavailable");}});
    await expect(failed.activeForRole("org-a","trainer")).rejects.toThrow("SQL unavailable");
  });
  it("has the compact editor, explicit save, role fence and safe DOM",()=>{
    expect(ULC_ROLE_PROFILE_HTML).toContain('data-masterdata-panel="role-profiles"');
    expect(ULC_ROLE_PROFILE_HTML).toContain('id="role-profile-copy"');
    expect(ULC_ROLE_PROFILE_HTML).toContain('id="role-profile-toggle"');
    expect(ULC_ROLE_PROFILE_SCRIPT).toContain("field('sourceRole').disabled=busy||!!draft.id");
    expect(ULC_ROLE_PROFILE_SCRIPT).toContain("expectedRevision:payload.catalog.revision");
    expect(ULC_ROLE_PROFILE_SCRIPT).not.toContain("innerHTML");
    expect(()=>new Function(ULC_ROLE_PROFILE_SCRIPT)).not.toThrow();
  });
});
