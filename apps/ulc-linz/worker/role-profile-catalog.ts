import {
  ULC_PERMISSION_PRESETS, ULC_USER_ACCESS_MODULES, ULC_PERMISSION_EDITABLE_BY_ROLE,
  type UlcPermissionPreset, type UlcUserSourceRole, type UlcUserAccessChoice,
} from "./user-admin-permission-profiles";
import type { UlcUserAccessSql } from "./user-admin-access";

export interface UlcRoleProfile extends UlcPermissionPreset { readonly active: boolean }
export interface UlcRoleProfileCatalog {
  readonly available: boolean;
  readonly revision: number;
  readonly profiles: readonly UlcRoleProfile[];
}
export class UlcRoleProfileError extends Error {
  constructor(readonly code: "INVALID" | "STALE" | "DUPLICATE" | "UNAVAILABLE" | "DENIED" | "LIMIT") {
    super("Role profile " + code.toLowerCase());
    this.name = "UlcRoleProfileError";
  }
}
const TABLE="public.ulc_linz_permission_profile_catalog";
const BASE_ROLES: readonly UlcUserSourceRole[]=["admin","trainer","athlete","parent","functionary"];
const LEVELS: readonly UlcUserAccessChoice[]=["none","view","edit"];
const BUILTIN_IDS=new Set(ULC_PERMISSION_PRESETS.map(p=>p.id));
const NEW_ID=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const CONTROL=/[\u0000-\u001f\u007f]/;
const MAX_PROFILES=500;
const invalid=():never=>{throw new UlcRoleProfileError("INVALID");};
function record(value:unknown):Record<string,unknown> {
  if(value===null||typeof value!=="object"||Array.isArray(value))return invalid();
  return value as Record<string,unknown>;
}
function keys(value:Record<string,unknown>,expected:readonly string[]) {
  if(Object.keys(value).length!==expected.length||expected.some(k=>!Object.prototype.hasOwnProperty.call(value,k)))invalid();
}
function identifier(value:unknown):value is string {
  return typeof value==="string"&&value.length>=1&&value.length<=200&&value===value.trim()&&!CONTROL.test(value);
}
function label(value:unknown,max:number,empty=false):string {
  if(typeof value!=="string"||CONTROL.test(value))return invalid();
  const s=value.trim().normalize("NFC");
  if(s.length>max||(!empty&&!s))return invalid();
  return s;
}
export function normalizeRoleProfileName(name:string):string {
  return name.normalize("NFC").trim().toLocaleLowerCase("de-AT");
}
export function parseRoleProfile(value:unknown):UlcRoleProfile {
  const x=record(value);
  keys(x,["id","name","description","sourceRole","modules","active"]);
  if(typeof x.id!=="string"||(!BUILTIN_IDS.has(x.id)&&!NEW_ID.test(x.id))||
     !BASE_ROLES.includes(x.sourceRole as UlcUserSourceRole)||typeof x.active!=="boolean"||
     !Array.isArray(x.modules)||x.modules.length!==ULC_USER_ACCESS_MODULES.length)return invalid();
  const sourceRole=x.sourceRole as UlcUserSourceRole;
  const byKey=new Map<string,UlcUserAccessChoice>();
  for(const entry of x.modules){
    const row=record(entry);
    keys(row,["key","level"]);
    if(typeof row.key!=="string"||!ULC_USER_ACCESS_MODULES.some(m=>m.key===row.key)||
      byKey.has(row.key)||!LEVELS.includes(row.level as UlcUserAccessChoice))return invalid();
    const level=row.level as UlcUserAccessChoice;
    if(level!=="none"&&!ULC_PERMISSION_EDITABLE_BY_ROLE[sourceRole].includes(row.key))
      throw new UlcRoleProfileError("DENIED");
    byKey.set(row.key,level);
  }
  return {id:x.id,name:label(x.name,100),description:label(x.description,240,true),
    sourceRole,active:x.active,modules:ULC_USER_ACCESS_MODULES.map(m=>({key:m.key,level:byKey.get(m.key)!}))};
}
export function initialRoleProfiles():readonly UlcRoleProfile[] {
  return ULC_PERMISSION_PRESETS.map(p=>({...p,active:true}));
}
/** AP5.1 stored snapshots are immutable. Adapt their one older module shape
 * at read time; all new writes still require the complete current schema. */
export function upgradeLegacyRoleProfile(value:unknown):unknown {
  const x=record(value);
  if(!Array.isArray(x.modules) || x.modules.length!==ULC_USER_ACCESS_MODULES.length-1) return value;
  if(x.modules.some(m=>record(m).key==="irrgeher"))return value;
  const legacy=x.modules.find(m=>record(m).key==="kindertraining");
  // Old staff needed edit for matrix read; never turn a historical view-only profile into access.
  const level=(x.sourceRole==="trainer"||x.sourceRole==="admin") && legacy && record(legacy).level==="edit" ? "edit" : "none";
  return {...x,modules:[...x.modules,{key:"irrgeher",level}]};
}
export function validateRoleProfiles(value:unknown):readonly UlcRoleProfile[] {
  if(!Array.isArray(value)||value.length<BUILTIN_IDS.size||value.length>MAX_PROFILES)return invalid();
  const profiles=value.map(parseRoleProfile);
  if(new Set(profiles.map(p=>p.id)).size!==profiles.length||
     new Set(profiles.map(p=>normalizeRoleProfileName(p.name))).size!==profiles.length)return invalid();
  for(const builtin of ULC_PERMISSION_PRESETS)
    if(!profiles.some(p=>p.id===builtin.id&&p.sourceRole===builtin.sourceRole))return invalid();
  return profiles;
}
export function activeRoleProfiles(catalog:UlcRoleProfileCatalog,sourceRole:UlcUserSourceRole):readonly UlcPermissionPreset[] {
  return catalog.profiles.filter(p=>p.active&&p.sourceRole===sourceRole)
    .map(({id,name,description,sourceRole,modules})=>({id,name,description,sourceRole,modules}));
}
export function roleProfileOptions() {
  const labels={admin:"Administrator",trainer:"Trainer",athlete:"Athlet",parent:"Eltern",functionary:"Funktionär"};
  return {modules:ULC_USER_ACCESS_MODULES,roles:BASE_ROLES.map(key=>({
    key,label:labels[key],editableModules:ULC_PERMISSION_EDITABLE_BY_ROLE[key],
  }))};
}
export class PostgresUlcRoleProfileCatalog {
  constructor(private readonly sql:UlcUserAccessSql, private readonly irrgeherReady:()=>Promise<boolean> = async()=>true) {}
  async read(organizationId:string):Promise<UlcRoleProfileCatalog> {
    if(!identifier(organizationId))return invalid();
    // Worker-first rollout: only a genuinely absent relation may use the
    // AP5 defaults. Permission/shape/connection errors are never hidden.
    const exists=await this.sql.unsafe("SELECT to_regclass('"+TABLE+"') IS NOT NULL AS ready");
    if(exists.length!==1||typeof exists[0]?.ready!=="boolean")return invalid();
    if(exists[0].ready===false)return {available:false,revision:0,profiles:initialRoleProfiles()};
    const rows=await this.sql.unsafe(
      "SELECT revision,profiles FROM "+TABLE+" WHERE organization_id=$1 ORDER BY revision DESC LIMIT 1",[organizationId]);
    if(rows.length===0)return {available:true,revision:0,profiles:initialRoleProfiles()};
    const row=rows[0];
    if(rows.length!==1||!row||typeof row.revision!=="number"||
      !Number.isInteger(row.revision)||row.revision<1)return invalid();
    const profiles=Array.isArray(row.profiles)?row.profiles.map(upgradeLegacyRoleProfile):row.profiles;
    return {available:true,revision:row.revision,profiles:validateRoleProfiles(profiles)};
  }
  async save(organizationId:string,actorPrincipalId:string,input:unknown):Promise<UlcRoleProfileCatalog> {
    if(!identifier(organizationId)||!identifier(actorPrincipalId))return invalid();
    const body=record(input);
    keys(body,["expectedRevision","profile"]);
    const expected=body.expectedRevision;
    if(typeof expected!=="number"||!Number.isInteger(expected)||expected<0||expected>=2147483647)return invalid();
    const submitted=parseRoleProfile(body.profile);
    const ready=await this.irrgeherReady();
    const legacyShape=(p:UlcRoleProfile)=>({...p,modules:p.modules.filter(m=>m.key!=="irrgeher")});
    const profile=ready?submitted:parseRoleProfile(upgradeLegacyRoleProfile(legacyShape(submitted)));
    if(!ready && JSON.stringify(submitted)!==JSON.stringify(profile))throw new UlcRoleProfileError("UNAVAILABLE");
    const current=await this.read(organizationId);
    if(!current.available)throw new UlcRoleProfileError("UNAVAILABLE");
    if(current.revision!==expected)throw new UlcRoleProfileError("STALE");
    const previous=current.profiles.find(p=>p.id===profile.id);
    if(previous&&previous.sourceRole!==profile.sourceRole)throw new UlcRoleProfileError("DENIED");
    if(!previous&&(!NEW_ID.test(profile.id)||current.profiles.length>=MAX_PROFILES))
      throw new UlcRoleProfileError(current.profiles.length>=MAX_PROFILES?"LIMIT":"INVALID");
    if(current.profiles.some(p=>p.id!==profile.id&&normalizeRoleProfileName(p.name)===normalizeRoleProfileName(profile.name)))
      throw new UlcRoleProfileError("DUPLICATE");
    if(previous&&JSON.stringify(previous)===JSON.stringify(profile))return current;
    const profiles=validateRoleProfiles(previous?current.profiles.map(p=>p.id===profile.id?profile:p):[...current.profiles,profile]);
    // The unique organization/revision key also fences simultaneous writers.
    // The actor and snapshot are inserted together; existing permissions are
    // never read or mutated here. No DELETE or UPDATE path exists.
    const rows=await this.sql.unsafe(
      "INSERT INTO "+TABLE+" (organization_id,revision,profiles,actor_principal_id) "+
      "SELECT $1,$2::integer+1,$3::jsonb,$4 WHERE $2::integer=COALESCE((SELECT max(revision) FROM "+TABLE+
      " WHERE organization_id=$1),0) ON CONFLICT(organization_id,revision) DO NOTHING RETURNING revision",
      [organizationId,expected,JSON.stringify(ready?profiles:profiles.map(legacyShape)),actorPrincipalId]);
    if(rows.length===0)throw new UlcRoleProfileError("STALE");
    if(rows.length!==1||rows[0]?.revision!==expected+1)return invalid();
    return {available:true,revision:expected+1,profiles};
  }
}
