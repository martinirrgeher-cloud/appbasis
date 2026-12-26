import { assertUlcLinzPersonalModuleAccess } from "../worker/scoped-module-authorization";
import { readFileSync } from "node:fs";
import { InMemoryPermissionStore, principalId, roleId } from "@appbasis/permissions";
import { assertUlcLinzModuleAccess, type UlcLinzCurrentIdentity } from "../worker/authorization";
import { describe, expect, it } from "vitest";
import { ULC_MODULE_ACCESS_POLICY, ULC_MODULE_ADMIN_OPTIONS, ULC_V28_MODULE_KEYS, ulcModuleScopeOptions, ulcModuleCapability, planUlcModulePermissionOverrides } from "../worker/module-access-policy";
import { ULC_USER_ACCESS_MODULES, ULC_PERMISSION_EDITABLE_BY_ROLE } from "../worker/user-admin-permission-profiles";
import { ATHLETE_DELEGATION_MODULES, parseAthleteDelegationChange } from "../worker/athlete-module-delegation";
import { ATHLETE_SCOPED_MODULES } from "../worker/athlete-module-scope";
import { ULC_USER_ADMIN_SCRIPT } from "../worker/user-admin-ui";
const cap=(key:string,action:"view"|"edit")=>ulcModuleCapability(key,action);

describe("central ULC module policy",()=>{
  it("uses the identical catalog for admin, V28 assignments and runtime scope validation",()=>{
    expect(ULC_USER_ACCESS_MODULES).toBe(ULC_MODULE_ADMIN_OPTIONS);
    expect(ATHLETE_DELEGATION_MODULES).toBe(ULC_V28_MODULE_KEYS);
    expect(Object.keys(ULC_MODULE_ACCESS_POLICY)).toEqual(Object.keys(ATHLETE_SCOPED_MODULES));
    for(const moduleKey of ULC_V28_MODULE_KEYS){
      const allowed=ulcModuleScopeOptions(moduleKey);
      for(const kind of allowed){
        const scope=kind==="groups"?{kind,groupIds:["g1"]}:{kind};
        expect(parseAthleteDelegationChange({moduleKey,revision:0,roleRevision:0,level:"edit",scope}).scope).toEqual(scope);
      }
    }
    expect(ulcModuleScopeOptions("exercise_catalog")).toEqual(["shared"]);
    expect(ulcModuleScopeOptions("countdown")).toEqual(["personal"]);
    expect(ULC_V28_MODULE_KEYS).not.toContain("videolab_statistics");
    expect(ULC_USER_ADMIN_SCRIPT).toContain("current.scopeOptions.map");
    expect(ULC_PERMISSION_EDITABLE_BY_ROLE.athlete).toEqual(["training_documentation","countdown"]);
    // Static DDL has to carry the same closed module domain as runtime. No DDL execution.
    const migration=readFileSync(new URL("../proposals/athlete-module-access-v28/migrations/0027_ulc_linz_athlete_module_delegation.sql",import.meta.url),"utf8");
    const allowed=migration.match(/module_key text NOT NULL CHECK \(module_key IN \(([^)]+)\)\)/)?.[1];
    expect(allowed?.split(",").map(key=>key.trim().replace(/^'|'$/g,""))).toEqual(ULC_V28_MODULE_KEYS);

  });
  it("sets view/edit together without touching unrelated permissions and honors role defaults",()=>{
    const read=cap("exercise_catalog","view"),edit=cap("exercise_catalog","edit");
    const untouched=cap("countdown","view");
    const state={grants:[untouched,edit],revokes:[read,"other:capability"],defaults:[read]};
    const result=planUlcModulePermissionOverrides(state,[{key:"exercise_catalog",level:"view"}]);
    expect(result).toEqual({grants:[untouched],revokes:["other:capability"]});
    const elevated=planUlcModulePermissionOverrides({...result,defaults:[read]},[{key:"exercise_catalog",level:"edit"}]);
    expect(elevated.grants).toEqual([untouched,edit].sort());
    const revoked=planUlcModulePermissionOverrides({...elevated,defaults:[read]},[{key:"exercise_catalog",level:"none"}]);
    expect(revoked.grants).toEqual([untouched]);
    expect(revoked.revokes).toEqual(["other:capability",read].sort());
  });
  it("does not allow arbitrary administrative capabilities or duplicate changes",()=>{
    const state={grants:[],revokes:[],defaults:[]};
    expect(()=>planUlcModulePermissionOverrides(state,[{key:"user_admin",level:"edit"}])).toThrow();
    expect(()=>planUlcModulePermissionOverrides(state,[{key:"videolab",level:"edit"}])).toThrow();
    expect(()=>planUlcModulePermissionOverrides(state,[{key:"u12",level:"edit"},{key:"u12",level:"none"}])).toThrow();
  });
  it("uses the central personal check without granting other subjects or legacy club-wide access",async()=>{
    const identityId="athlete",organizationId="club",role=roleId("ulc-linz:athlete");
    const current:UlcLinzCurrentIdentity={identity:{identityId,username:"athlete",displayName:"Athlete",contactEmail:null,personId:null,mustChangePassword:false,createdAt:new Date(0),updatedAt:new Date(0),passwordChangedAt:new Date(0),disabledAt:null,accountStatus:"active"},access:"full",sessionToken:"test"};
    const permissions=new InMemoryPermissionStore({knownCapabilities:[cap("countdown","view"),cap("u12","view")],roles:[{roleId:role,capabilities:[]}],principals:[{principalId:principalId(identityId),roleIds:[role],grants:[cap("countdown","view"),cap("u12","view")],revokes:[]}]});
    const dependencies={permissions,memberships:{async resolveMembership(){return {organizationId,sourceRole:"athlete",active:true};}},subjectScopes:{async hasRelation(){return false;}}};
    const request={organizationId,moduleKey:"countdown",action:"view" as const,targetIdentityId:identityId};
    await expect(assertUlcLinzPersonalModuleAccess(current,dependencies,request)).resolves.toBeUndefined();
    await expect(assertUlcLinzPersonalModuleAccess(current,dependencies,{...request,targetIdentityId:"other"})).rejects.toMatchObject({code:"ULC_LINZ_ACCESS_DENIED"});
    await expect(assertUlcLinzPersonalModuleAccess(current,dependencies,{...request,moduleKey:"u12"})).rejects.toMatchObject({code:"ULC_LINZ_ACCESS_DENIED"});
    await expect(assertUlcLinzModuleAccess(current,dependencies,{organizationId,moduleKey:"u12",action:"view",scope:"organization"})).rejects.toMatchObject({code:"ULC_LINZ_ACCESS_DENIED"});
  });

});
