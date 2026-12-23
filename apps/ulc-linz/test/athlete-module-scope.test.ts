import { describe, expect, it } from "vitest";
import { capabilityId, InMemoryPermissionStore, principalId, roleId } from "@appbasis/permissions";
import { ATHLETE_SCOPED_MODULES, assertAthleteScopedModuleAccess, parseAthleteDataScope, parseAthleteScopeAssignment, type AthleteDataTarget, type AthleteDataScopeDependencies, type AthleteScopedModule } from "../worker/athlete-module-scope";
import { UlcLinzAuthorizationDeniedError, type UlcLinzCurrentIdentity } from "../worker/authorization";

const org = "ulc-linz", actor = "athlete-user", self = "athlete-own", teammate = "athlete-team", outside = "athlete-other", group = "group-a";
const view = "ulc-linz:module:videolab:view", edit = "ulc-linz:module:videolab:edit";
const current: UlcLinzCurrentIdentity = {
  identity: { identityId: actor, username: "athlet", displayName: "Athlet", contactEmail: null, personId: null,
    mustChangePassword: false, createdAt: new Date(), updatedAt: new Date(), passwordChangedAt: new Date(), disabledAt: null, accountStatus: "active" },
  sessionToken: "fixture", access: "full",
};
function fixture(opts: { scope?: unknown; assignment?: unknown; sourceRole?: string; active?: boolean; organization?: string;
  role?: string; grants?: string[]; revokes?: string[]; groupActive?: boolean; member?: boolean; moduleKey?: AthleteScopedModule } = {}) {
  const key = opts.moduleKey ?? "videolab";
  const r = roleId(opts.role ?? "ulc-linz:athlete");
  const permissions = new InMemoryPermissionStore({
    knownCapabilities: [view, edit, `ulc-linz:module:${key}:view`, `ulc-linz:module:${key}:edit`].filter((v,i,a)=>a.indexOf(v)===i).map(capabilityId),
    roles: [{roleId:r,capabilities:[]}],
    principals: [{principalId:principalId(actor),roleIds:[r],grants:(opts.grants??[`ulc-linz:module:${key}:view`,`ulc-linz:module:${key}:edit`]).map(capabilityId),revokes:(opts.revokes??[]).map(capabilityId)}],
  });
  const deps: AthleteDataScopeDependencies = {
    permissions,
    memberships: {async resolveMembership(){return {organizationId:opts.organization??org,sourceRole:opts.sourceRole??"athlete",active:opts.active??true};}},
    subjectScopes: {async hasRelation(input){return input.identityId===actor&&input.organizationId===org&&input.subjectId===self&&input.relationType==="self";}},
    async readScopeAssignment(){return Object.hasOwn(opts,"assignment")?opts.assignment:{identityId:actor,organizationId:org,moduleKey:key,scope:opts.scope??{kind:"own"}};},
    subjects: {
      async isActiveSubject(input){return input.organizationId===org&&[self,teammate,outside].includes(input.subjectId);},
      async isActiveGroup(input){return input.organizationId===org&&input.groupId===group&&(opts.groupActive??true);},
      async isCurrentGroupMember(input){return input.organizationId===org&&input.groupId===group&&input.subjectId===teammate&&(opts.member??true);},
    },
  };
  return {deps, check:(target:AthleteDataTarget,action:"view"|"edit"="view",organizationId=org,identity=current)=>assertAthleteScopedModuleAccess(identity,deps,{organizationId,moduleKey:key,action,target})};
}
const subject = (subjectId:string):AthleteDataTarget=>({kind:"subject",subjectId});
const denied = (p:Promise<void>)=>expect(p).rejects.toBeInstanceOf(UlcLinzAuthorizationDeniedError);

describe("explicit athlete module scope contract",()=>{
  it("includes all approved functional modules but not administrative or unknown modules",()=>{
    expect(Object.keys(ATHLETE_SCOPED_MODULES)).toEqual(["kindertraining","u12","u14","irrgeher","athletes","exercise_catalog","training_blocks","training_planning","training_documentation","countdown","videolab","videolab_statistics"]);
    expect(()=>parseAthleteDataScope("user_management",{kind:"organization"})).toThrow(UlcLinzAuthorizationDeniedError);
    expect(()=>parseAthleteDataScope("__proto__",{kind:"organization"})).toThrow(UlcLinzAuthorizationDeniedError);
  });
  it("canonicalizes explicit group lists and rejects malformed, duplicate or unbounded scopes",()=>{
    expect(parseAthleteDataScope("videolab",{kind:"groups",groupIds:["b","a"]})).toEqual({kind:"groups",groupIds:["a","b"]});
    for(const input of [null,{}, {kind:"groups",groupIds:[]},{kind:"groups",groupIds:["a","a"]},{kind:"groups",groupIds:[" a"]},{kind:"groups",groupIds:[null]},{kind:"groups",groupIds:Array.from({length:101},(_,i)=>String(i))},{kind:"own",groupIds:["a"]},{kind:"shared"},{kind:"organization",unexpected:true}]){
      expect(()=>parseAthleteDataScope("videolab",input)).toThrow(UlcLinzAuthorizationDeniedError);
    }
    expect(()=>parseAthleteScopeAssignment({organizationId:org,identityId:actor,moduleKey:"videolab",scope:{kind:"own"},extra:true})).toThrow(UlcLinzAuthorizationDeniedError);
  });
  it("permits own records only through the explicit self relation",async()=>{
    const {check}=fixture();
    await expect(check(subject(self),"edit")).resolves.toBeUndefined();
    await denied(check(subject(teammate)));
    await denied(check(subject(outside),"edit"));
    await denied(check({kind:"group",groupId:group}));
    await denied(check({kind:"organization"}));
  });
  it("permits only explicitly assigned active groups and their current active subjects",async()=>{
    const opts={scope:{kind:"groups",groupIds:[group]}};
    const {check}=fixture(opts);
    await expect(check(subject(teammate),"edit")).resolves.toBeUndefined();
    await expect(check({kind:"group",groupId:group})).resolves.toBeUndefined();
    await denied(check(subject(self)));
    await denied(check(subject(outside)));
    await denied(check({kind:"group",groupId:"group-b"}));
    await denied(check({kind:"organization"}));
    await denied(fixture({...opts,groupActive:false}).check(subject(teammate)));
    await denied(fixture({...opts,member:false}).check(subject(teammate)));
  });
  it("requires explicit club-wide scope and remains tenant/active-subject bounded",async()=>{
    const {check}=fixture({scope:{kind:"organization"}});
    await expect(check({kind:"organization"})).resolves.toBeUndefined();
    await expect(check(subject(outside),"edit")).resolves.toBeUndefined();
    await denied(check(subject("inactive-or-deleted")));
    await denied(check(subject(outside),"view","foreign-org"));
  });
  it("never turns a scope assignment into a capability grant",async()=>{
    await denied(fixture({scope:{kind:"organization"},grants:[]}).check(subject(self)));
    await denied(fixture({grants:[edit]}).check(subject(self),"edit"));
    const read=fixture({grants:[view]});
    await expect(read.check(subject(self))).resolves.toBeUndefined();
    await denied(read.check(subject(self),"edit"));
    await denied(fixture({revokes:[view]}).check(subject(self),"edit"));
    await denied(fixture({revokes:[edit]}).check(subject(self),"edit"));
  });
  it("fails closed for missing, mismatched and malformed persisted assignments",async()=>{
    for(const assignment of [null,undefined,{identityId:"other",organizationId:org,moduleKey:"videolab",scope:{kind:"organization"}},{identityId:actor,organizationId:"foreign",moduleKey:"videolab",scope:{kind:"organization"}},{identityId:actor,organizationId:org,moduleKey:"videolab_statistics",scope:{kind:"organization"}}, {identityId:actor,organizationId:org,moduleKey:"videolab",scope:{kind:"groups",groupIds:[]}}]){
      await denied(fixture({assignment}).check(subject(self)));
    }
  });
  it("rechecks the scope and effective rights for an unchanged authenticated identity",async()=>{
    const {deps}=fixture({scope:{kind:"organization"}});
    let persistedScope: unknown={identityId:actor,organizationId:org,moduleKey:"videolab",scope:{kind:"organization"}};
    let permissions=deps.permissions;
    const check=()=>assertAthleteScopedModuleAccess(current,{...deps,permissions,readScopeAssignment:async()=>persistedScope},{organizationId:org,moduleKey:"videolab",action:"edit",target:subject(teammate)});
    await expect(check()).resolves.toBeUndefined();
    persistedScope={identityId:actor,organizationId:org,moduleKey:"videolab",scope:{kind:"own"}};
    await denied(check());
    persistedScope={identityId:actor,organizationId:org,moduleKey:"videolab",scope:{kind:"organization"}};
    permissions=fixture({revokes:[edit]}).deps.permissions;
    await denied(check());
  });
  it("does not elevate roles, inactive memberships or identity state",async()=>{
    for(const opts of [{sourceRole:"parent"},{sourceRole:"trainer"},{sourceRole:"admin"},{active:false},{role:"ulc-linz:admin"},{organization:"foreign"}]) await denied(fixture(opts).check(subject(self)));
    await expect(fixture().check(subject(self),"view",org,{...current,access:"password-change-required"})).rejects.toThrow();
    await denied(fixture().check(subject(self),"view",org,{...current,identity:{...current.identity,disabledAt:new Date()}}));
    await denied(fixture().check(subject(self),"view",org,{...current,identity:{...current.identity,mustChangePassword:true}}));
  });
  it("limits shared and personal modules to their specific target types",async()=>{
    const shared=fixture({moduleKey:"exercise_catalog",scope:{kind:"shared"}});
    await expect(shared.check({kind:"shared"},"edit")).resolves.toBeUndefined();
    await denied(shared.check(subject(self)));
    await denied(shared.check({kind:"organization"}));
    const personal=fixture({moduleKey:"countdown",scope:{kind:"personal"}});
    await expect(personal.check({kind:"personal",identityId:actor},"edit")).resolves.toBeUndefined();
    await denied(personal.check({kind:"personal",identityId:"other"}));
    await denied(personal.check({kind:"organization"}));
  });
});
