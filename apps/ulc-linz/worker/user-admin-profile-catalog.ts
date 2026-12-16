import {
  ULC_PERMISSION_PRESETS, ULC_USER_ACCESS_MODULES, ULC_PERMISSION_EDITABLE_BY_ROLE,
  type UlcPermissionPreset, type UlcUserSourceRole, type UlcUserAccessChoice,
} from "./user-admin-permission-profiles";
import type { UlcUserAccessSql } from "./user-admin-access";

export interface UlcStoredPermissionProfile extends UlcPermissionPreset { readonly active: boolean; }
export interface UlcPermissionProfileCatalog {
  readonly revision: number;
  readonly profiles: readonly UlcStoredPermissionProfile[];
}
export const ULC_PERMISSION_PROFILE_LIMIT = 500;
export class UlcProfileCatalogError extends Error {
  constructor(readonly code: "INVALID" | "STALE" | "NOT_FOUND" | "DUPLICATE" | "LIMIT" | "CORRUPT") {
    super("Permission profile catalog: " + code);
    this.name = "UlcProfileCatalogError";
  }
}
const roles: readonly UlcUserSourceRole[] = ["admin","trainer","athlete","parent","functionary"];
const levels: readonly UlcUserAccessChoice[] = ["none","view","edit"];
const builtins = new Map(ULC_PERMISSION_PRESETS.map(p => [p.id,p.sourceRole]));
const controlChars = /[\u0000-\u001f\u007f]/;

function record(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) throw new UlcProfileCatalogError("INVALID");
  return value as Record<string, unknown>;
}
function exactKeys(value: Record<string, unknown>, keys: readonly string[]) {
  if (Object.keys(value).length !== keys.length || keys.some(k => !Object.hasOwn(value,k))) throw new UlcProfileCatalogError("INVALID");
}
function identifier(value: unknown): value is string {
  return typeof value === "string" && value.length >= 1 && value.length <= 200 &&
    value.trim() === value && !controlChars.test(value);
}
function profileId(value: unknown): value is string {
  return typeof value === "string" && /^[a-zA-Z0-9_-]{1,100}$/.test(value);
}
function text(value: unknown,min:number,max:number): string {
  if (typeof value !== "string" || controlChars.test(value)) throw new UlcProfileCatalogError("INVALID");
  const clean=value.trim().normalize("NFC");
  if(clean.length<min||clean.length>max)throw new UlcProfileCatalogError("INVALID");
  return clean;
}
function nameKey(name:string){return name.normalize("NFC").toLocaleLowerCase("de-AT");}
function role(value:unknown):UlcUserSourceRole{
  if(typeof value!=="string"||!roles.includes(value as UlcUserSourceRole))throw new UlcProfileCatalogError("INVALID");
  return value as UlcUserSourceRole;
}
function modules(value:unknown,sourceRole:UlcUserSourceRole):UlcPermissionPreset["modules"]{
  if(!Array.isArray(value)||value.length!==ULC_USER_ACCESS_MODULES.length)throw new UlcProfileCatalogError("INVALID");
  const map=new Map<string,UlcUserAccessChoice>();
  for(const raw of value){
    const item=record(raw);exactKeys(item,["key","level"]);
    if(typeof item.key!=="string"||!ULC_USER_ACCESS_MODULES.some(m=>m.key===item.key)||
      map.has(item.key)||typeof item.level!=="string"||!levels.includes(item.level as UlcUserAccessChoice))
      throw new UlcProfileCatalogError("INVALID");
    const level=item.level as UlcUserAccessChoice;
    if(!ULC_PERMISSION_EDITABLE_BY_ROLE[sourceRole].includes(item.key)&&level!=="none")throw new UlcProfileCatalogError("INVALID");
    map.set(item.key,level);
  }
  return ULC_USER_ACCESS_MODULES.map(({key})=>({key,level:map.get(key)!}));
}
function normalizeProfile(value:unknown):UlcStoredPermissionProfile{
  const p=record(value);exactKeys(p,["id","name","description","sourceRole","active","modules"]);
  if(!profileId(p.id)||typeof p.active!=="boolean")throw new UlcProfileCatalogError("INVALID");
  const sourceRole=role(p.sourceRole);
  return {id:p.id,name:text(p.name,1,100),description:text(p.description,0,500),
    sourceRole,active:p.active,modules:modules(p.modules,sourceRole)};
}
function initialCatalog():UlcPermissionProfileCatalog{
  return {revision:0,profiles:ULC_PERMISSION_PRESETS.map(p=>normalizeProfile({...p,active:true}))};
}
function parseStored(revision:unknown,raw:unknown):UlcPermissionProfileCatalog{
  try{
    if(typeof revision!=="number"||!Number.isSafeInteger(revision)||revision<1||typeof raw!=="string")
      throw new UlcProfileCatalogError("INVALID");
    const list:unknown=JSON.parse(raw);
    if(!Array.isArray(list)||list.length<builtins.size||list.length>ULC_PERMISSION_PROFILE_LIMIT)throw new UlcProfileCatalogError("INVALID");
    const profiles=list.map(normalizeProfile);
    if(new Set(profiles.map(p=>p.id)).size!==profiles.length||
      new Set(profiles.map(p=>nameKey(p.name))).size!==profiles.length||
      [...builtins].some(([id,sourceRole])=>!profiles.some(p=>p.id===id&&p.sourceRole===sourceRole)))
      throw new UlcProfileCatalogError("INVALID");
    return {revision,profiles};
  }catch{throw new UlcProfileCatalogError("CORRUPT");}
}

/** App-local configuration. No account mutation or role assignment. The HTTP
 * layer obtains organization and actor from the authenticated admin guard. */
export class PostgresUlcPermissionProfileCatalog{
  constructor(private readonly sql:UlcUserAccessSql){}
  async read(organizationId:string):Promise<UlcPermissionProfileCatalog>{
    if(!identifier(organizationId))throw new UlcProfileCatalogError("INVALID");
    const rows=await this.sql.unsafe(
      "SELECT revision, profiles::text AS profiles_json FROM public.ulc_linz_permission_profile_catalog "+
      "WHERE organization_id=$1 ORDER BY revision DESC LIMIT 1",[organizationId]);
    if(rows.length===0)return initialCatalog();
    if(rows.length!==1||!rows[0])throw new UlcProfileCatalogError("CORRUPT");
    return parseStored(rows[0].revision,rows[0].profiles_json);
  }
  async activeForRole(organizationId:string,sourceRole:UlcUserSourceRole):Promise<readonly UlcPermissionPreset[]>{
    return (await this.read(organizationId)).profiles.filter(p=>p.active&&p.sourceRole===sourceRole);
  }
  async save(organizationId:string,actorPrincipalId:string,input:unknown):Promise<UlcPermissionProfileCatalog>{
    if(!identifier(organizationId)||!identifier(actorPrincipalId))throw new UlcProfileCatalogError("INVALID");
    const item=record(input);exactKeys(item,["id","expectedRevision","name","description","sourceRole","active","modules"]);
    if((item.id!==null&&!profileId(item.id))||typeof item.expectedRevision!=="number"||
      !Number.isSafeInteger(item.expectedRevision)||item.expectedRevision<0||item.expectedRevision>=2147483647)
      throw new UlcProfileCatalogError("INVALID");
    const profile=normalizeProfile({id:item.id??crypto.randomUUID(),name:item.name,description:item.description,
      sourceRole:item.sourceRole,active:item.active,modules:item.modules});
    const catalog=await this.read(organizationId);
    if(catalog.revision!==item.expectedRevision)throw new UlcProfileCatalogError("STALE");
    const previous=catalog.profiles.find(p=>p.id===profile.id);
    if(item.id!==null&&!previous)throw new UlcProfileCatalogError("NOT_FOUND");
    if(item.id===null&&previous)throw new UlcProfileCatalogError("STALE");
    if(previous&&previous.sourceRole!==profile.sourceRole)throw new UlcProfileCatalogError("INVALID");
    if(catalog.profiles.some(p=>p.id!==profile.id&&nameKey(p.name)===nameKey(profile.name)))throw new UlcProfileCatalogError("DUPLICATE");
    if(!previous&&catalog.profiles.length>=ULC_PERMISSION_PROFILE_LIMIT)throw new UlcProfileCatalogError("LIMIT");
    if(previous&&JSON.stringify(previous)===JSON.stringify(profile))return catalog;
    const profiles=previous?catalog.profiles.map(p=>p.id===profile.id?profile:p):[...catalog.profiles,profile];
    const revision=catalog.revision+1;
    // The unique organization/revision key prevents concurrent overwrites,
    // including two first saves from the same original default catalog.
    const saved=await this.sql.unsafe(
      "INSERT INTO public.ulc_linz_permission_profile_catalog(organization_id, revision, profiles, actor_principal_id) "+
      "VALUES($1,$2,$3::jsonb,$4) ON CONFLICT(organization_id,revision) DO NOTHING RETURNING revision",
      [organizationId,revision,JSON.stringify(profiles),actorPrincipalId]);
    if(saved.length!==1||saved[0]?.revision!==revision)throw new UlcProfileCatalogError("STALE");
    return {revision,profiles};
  }
}
