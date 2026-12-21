import {describe,it,expect} from "vitest";
import {assertAp15Access} from "../worker/ap15-access";
import type {Ap15Transaction} from "../worker/ap15-review-postgres";
function fixture({role="trainer",org="club",revoke=false,inherited=true,grant=false,activeTrainer=true,mismatch=false,membership=true,activeRole=true}={}){
  const calls:{sql:string;params:unknown[]|undefined}[]=[];
  const tx:Ap15Transaction={unsafe:async(sql,params)=>{
    calls.push({sql,params});
    if(sql.includes("FROM appbasis_permission_principal WHERE"))return [{principal_id:"id"}];
    if(sql.includes("FROM ulc_linz_membership"))return membership?[{organization_id:org,source_role:role,subject_id:"trainer"}]:[];
    if(sql.includes("FROM appbasis_permission_principal_role"))return [{role_id:mismatch?"wrong":"ulc-linz:"+role}];
    if(sql.includes("FROM appbasis_permission_role WHERE"))return activeRole?[{role_id:"ulc-linz:"+role}]:[];
    if(sql.includes("FROM appbasis_permission_capability"))return [{capability_id:params?.[0]}];
    if(sql.includes("FROM appbasis_permission_principal_revoke"))return revoke?[{capability_id:params?.[1]}]:[];
    if(sql.includes("FROM appbasis_permission_principal_grant"))return grant?[{capability_id:params?.[1]}]:[];
    if(sql.includes("FROM appbasis_permission_role_capability"))return inherited?[{capability_id:params?.[1]}]:[];
    if(sql.includes("FROM appbasis_trainer"))return activeTrainer?[{id:"trainer"}]:[];
    throw Error("unexpected SQL");
  }};
  return {tx,calls};
}
async function deny(tx:Ap15Transaction,mode:"propose"|"review"="propose",org?:string){
  try{await assertAp15Access(tx,"id",mode,"masterdata",org);return "allowed";}catch(e){return (e as Error).message;}
}
describe("AP15 live role, tenant and capability guard",()=>{
  it("allows only trainer with live view, locks principal before other reads",async()=>{
    const f=fixture();
    expect(await assertAp15Access(f.tx,"id","propose","masterdata","club")).toEqual({organizationId:"club",identityId:"id"});
    expect(f.calls[0]!.sql.includes("principal WHERE")).toBe(true);
    expect(f.calls.every(c=>c.sql.includes("FOR SHARE"))).toBe(true);
  });
  it("respects capability of the actual proposal surface, not an unrelated OR",async()=>{
    const f=fixture({inherited:false,grant:true});
    await assertAp15Access(f.tx,"id","propose","exercise-catalog");
    expect(f.calls.some(c=>c.params?.includes("ulc-linz:module:exercise_catalog:view"))).toBe(true);
    expect(f.calls.some(c=>c.params?.includes("ulc-linz:module:athletes:view"))).toBe(false);
  });
  it("review requires admin role and edit authority",async()=>{
    const f=fixture({role:"admin"});
    expect(await assertAp15Access(f.tx,"id","review","masterdata")).toEqual({organizationId:"club",identityId:"id"});
    expect(f.calls.some(c=>c.params?.includes("ulc-linz:module:athletes:edit"))).toBe(true);
    expect(await deny(fixture().tx,"review")).toBe("AP15_ACCESS_DENIED");
    expect(await deny(fixture({role:"admin"}).tx)).toBe("AP15_ACCESS_DENIED");
  });
  it("revokes win, role/membership/tenant failures and absent grants deny",async()=>{
    for(const f of [fixture({revoke:true,grant:true}),fixture({inherited:false}),fixture({mismatch:true}),fixture({activeRole:false}),fixture({membership:false}),fixture({activeTrainer:false}),fixture({role:"athlete"}),fixture({role:"functionary"})])
      expect(await deny(f.tx)).toBe("AP15_ACCESS_DENIED");
    expect(await deny(fixture().tx,"propose","other")).toBe("AP15_ACCESS_DENIED");
  });
});
