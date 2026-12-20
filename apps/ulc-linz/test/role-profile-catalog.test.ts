import { describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";
import {
  PostgresUlcRoleProfileCatalog, initialRoleProfiles, activeRoleProfiles,
  parseRoleProfile, validateRoleProfiles, upgradeLegacyRoleProfile,
} from "../worker/role-profile-catalog";
import { ULC_PERMISSION_PRESETS } from "../worker/user-admin-permission-profiles";
import { ULC_ROLE_PROFILE_HTML, ULC_ROLE_PROFILE_SCRIPT } from "../worker/role-profile-ui";

const id="a1234567-1234-4123-8123-123456789abc";
function profile(){
  return {...structuredClone(initialRoleProfiles().find(p=>p.id==="kindertrainer")!),id,name:"Jugendtrainer"};
}
function fixture(available=true){
  const store=new Map<string,{revision:number;profiles:unknown}>();
  const writes:unknown[][]=[];
  const service=new PostgresUlcRoleProfileCatalog({
    async unsafe(query,params=[]){
      if(query.startsWith("SELECT to_regclass"))return [{ready:available}];
      if(query.startsWith("SELECT revision,profiles")){
        const row=store.get(String(params[0]));return row?[row]:[];
      }
      if(query.startsWith("INSERT INTO public.ulc_linz_permission_profile_catalog")){
        const [org,expected,json,actor]=params;
        if((store.get(String(org))?.revision??0)!==expected)return [];
        const revision=Number(expected)+1;
        store.set(String(org),{revision,profiles:JSON.parse(String(json))});
        writes.push([org,expected,json,actor]);return [{revision}];
      }
      throw Error("Unexpected query: "+query);
    },
  });
  return {service,store,writes};
}
describe("AP5.1 role profile catalog",()=>{
  it("preserves exact existing defaults and initial SQL migration seed",async()=>{
    expect(initialRoleProfiles().map(({active,...p})=>p)).toEqual(ULC_PERMISSION_PRESETS);
    const sql=await readFile(new URL("../migrations/0023_ulc_linz_permission_profile_catalog.sql",import.meta.url),"utf8");
    const legacy=JSON.parse(sql.split("$ap51$")[1]!);
    expect(validateRoleProfiles(legacy.map(upgradeLegacyRoleProfile))).toEqual(initialRoleProfiles());
    expect(()=>parseRoleProfile(legacy[0])).toThrow();
    expect(sql).not.toMatch(/GRANT\s+(?:UPDATE|DELETE|ALL)/i);
    expect(sql).not.toMatch(/(?:INSERT INTO|UPDATE|DELETE FROM)\s+(?:public\.)?appbasis_permission_/i);
  });
  it("creates, edits, deactivates and reactivates a template without rights writes",async()=>{
    const {service,writes}=fixture();
    const created=await service.save("org-a","admin-a",{expectedRevision:0,profile:profile()});
    expect(created.revision).toBe(1);
    expect(activeRoleProfiles(created,"trainer").map(p=>p.name)).toContain("Jugendtrainer");
    const disabled=await service.save("org-a","admin-a",{expectedRevision:1,profile:{...profile(),active:false}});
    expect(activeRoleProfiles(disabled,"trainer").map(p=>p.name)).not.toContain("Jugendtrainer");
    const enabled=await service.save("org-a","admin-a",{expectedRevision:2,profile:{...profile(),name:"Jugendtrainer 2"}});
    expect(enabled.profiles.find(p=>p.id===id)?.active).toBe(true);
    expect((await service.read("org-b")).profiles).toEqual(initialRoleProfiles());
    expect(writes).toHaveLength(3);
    expect(writes.every(w=>w[0]==="org-a"&&w[3]==="admin-a")).toBe(true);
  });
  it("rejects stale edits, duplicate names, basis-role changes, forbidden modules and malformed keys",async()=>{
    const {service,writes}=fixture();
    await service.save("org","actor",{expectedRevision:0,profile:profile()});
    await expect(service.save("org","actor",{expectedRevision:0,profile:profile()})).rejects.toMatchObject({code:"STALE"});
    await expect(service.save("org","actor",{expectedRevision:1,profile:{...profile(),name:"  KINDERTRAINER  "}})).rejects.toMatchObject({code:"DUPLICATE"});
    const none=profile().modules.map(m=>({...m,level:"none"}));
    await expect(service.save("org","actor",{expectedRevision:1,profile:{...profile(),sourceRole:"parent",modules:none}})).rejects.toMatchObject({code:"DENIED"});
    expect(()=>parseRoleProfile({...profile(),sourceRole:"parent"})).toThrow();
    expect(()=>parseRoleProfile({...profile(),modules:profile().modules.slice(1)})).toThrow();
    expect(()=>parseRoleProfile({...profile(),modules:profile().modules.map(m=>({...m,key:"admin"}))})).toThrow();
    expect(()=>parseRoleProfile({...profile(),technicalRole:"admin"})).toThrow();
    expect(()=>validateRoleProfiles(initialRoleProfiles().slice(1))).toThrow();
    expect(writes).toHaveLength(1);
  });
  it("preserves AP5 defaults while schema is absent, refuses writes, never masks other SQL failures",async()=>{
    const {service,writes}=fixture(false);
    const catalog=await service.read("org");
    expect(catalog.available).toBe(false);
    expect(activeRoleProfiles(catalog,"trainer")).toEqual(ULC_PERMISSION_PRESETS.filter(p=>p.sourceRole==="trainer"));
    await expect(service.save("org","actor",{expectedRevision:0,profile:profile()})).rejects.toMatchObject({code:"UNAVAILABLE"});
    expect(writes).toHaveLength(0);
    const broken=new PostgresUlcRoleProfileCatalog({async unsafe(){throw Error("permission denied");}});
    await expect(broken.read("org")).rejects.toThrow("permission denied");
  });
  it("uses the existing AP5 controls and safe DOM, only explicit POST saves",()=>{
    expect(ULC_ROLE_PROFILE_HTML).toContain('data-masterdata-panel="role-profiles"');
    expect(ULC_ROLE_PROFILE_SCRIPT).toContain('dataset.userAccessChoice');
    expect(ULC_ROLE_PROFILE_SCRIPT).not.toContain("innerHTML");
    expect(ULC_ROLE_PROFILE_SCRIPT).toContain("expectedRevision");
    expect(ULC_ROLE_PROFILE_SCRIPT).toContain('ulc-role-profiles-session-reset');
    expect(()=>new Function(ULC_ROLE_PROFILE_SCRIPT)).not.toThrow();
  });
});

it("reads immutable AP5.1 profiles and derives the old effective Irrgeher staff choice",async()=>{
  const {service,store}=fixture();
  const old=initialRoleProfiles().map(p=>({...p,modules:p.modules.filter(m=>m.key!=="irrgeher")}));
  store.set("org",{revision:3,profiles:old});
  const catalog=await service.read("org");
  expect(catalog.revision).toBe(3);
  expect(catalog.profiles.find(p=>p.id==="kindertrainer")?.modules.find(m=>m.key==="irrgeher")?.level).toBe("edit");
  expect(catalog.profiles.find(p=>p.id==="leistungstrainer")?.modules.find(m=>m.key==="irrgeher")?.level).toBe("none");
});
