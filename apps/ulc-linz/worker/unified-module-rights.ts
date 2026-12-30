import { ULC_V28_MODULE_KEYS, type UlcV28Module, type UlcModuleLevel } from "./module-access-policy";
import { parseAthleteDataScope, type AthleteDataScope } from "./athlete-module-scope";
import { AthleteVideoAccessError } from "./athlete-videolab-access";

export type UnifiedRole = "trainer" | "athlete";
export type UnifiedScopeChoice = "own" | "groups" | "organization";
export const IRRGEHER_TRAINING_GROUP = "ulc-linz-irg";
export const UNIFIED_ATTENDANCE_MODULES = ["kindertraining","u12","u14","irrgeher"] as const;
export type UnifiedAttendanceModule = typeof UNIFIED_ATTENDANCE_MODULES[number];
export const UNIFIED_TRAINING_MODULES = ["training_planning","training_documentation"] as const;
export type UnifiedModuleInput = Readonly<{
  moduleKey:UlcV28Module;
  revision:number;
  level:UlcModuleLevel;
  /** Fixed scope is represented by null in requests, derived on the server. */
  scope:AthleteDataScope|null;
}>;
export type UnifiedScopeOptions = readonly UnifiedScopeChoice[];
export const isUnifiedRole=(v:unknown):v is UnifiedRole => v==="trainer"||v==="athlete";
export function isAttendanceModule(key:string):key is UnifiedAttendanceModule {
  return UNIFIED_ATTENDANCE_MODULES.some(k=>k===key);
}
export function isTrainingModule(key:string):boolean {
  return UNIFIED_TRAINING_MODULES.some(k=>k===key);
}
export function unifiedScopeOptions(role:UnifiedRole,key:UlcV28Module|"videolab"|"videolab_statistics"):UnifiedScopeOptions {
  if(key==="athletes") return ["groups","organization"];
  if(key==="videolab"||key==="videolab_statistics")return role==="athlete"?["own","groups","organization"]:["groups","organization"];
  if(isTrainingModule(key)&&role==="athlete")return ["own","groups"];
  return [];
}
const fail=():never=>{throw new AthleteVideoAccessError("INVALID");};
export function exactInput(value:unknown,keys:readonly string[]):Record<string,unknown> {
  if(!value||typeof value!=="object"||Array.isArray(value)||Object.keys(value).length!==keys.length||
    keys.some(k=>!Object.hasOwn(value,k)))return fail();
  return value as Record<string,unknown>;
}
export function unifiedRevision(value:unknown):number {
  if(typeof value!=="number"||!Number.isSafeInteger(value)||value<0||value>=2147483647)return fail();
  return value;
}
export function unifiedLevel(value:unknown):UlcModuleLevel {
  if(value!=="none"&&value!=="view"&&value!=="edit")return fail();
  return value;
}
export function parseUnifiedModuleInputs(role:UnifiedRole,raw:unknown):readonly UnifiedModuleInput[] {
  if(!Array.isArray(raw)||raw.length!==ULC_V28_MODULE_KEYS.length)return fail();
  const seen=new Set<string>();
  const entries=raw.map(value=>{
    const row=exactInput(value,["moduleKey","revision","level","scope"]);
    const key=row.moduleKey;
    if(typeof key!=="string"||!ULC_V28_MODULE_KEYS.some(k=>k===key)||seen.has(key))return fail();
    seen.add(key);
    const moduleKey=key as UlcV28Module,level=unifiedLevel(row.level),revision=unifiedRevision(row.revision);
    const options=unifiedScopeOptions(role,moduleKey);
    if(level==="none"||options.length===0){
      if(row.scope!==null)return fail();
      return {moduleKey,revision,level,scope:null};
    }
    const scope=parseAthleteDataScope(moduleKey,row.scope);
    if(!options.some(k=>k===scope.kind))return fail();
    if(isTrainingModule(moduleKey)&&scope.kind==="groups"&&
      (scope.groupIds.length!==1||scope.groupIds[0]!==IRRGEHER_TRAINING_GROUP))return fail();
    return {moduleKey,revision,level,scope};
  });
  return entries;
}
/** Fixed group is resolved from the authoritative training-module mapping. */
export function materializeUnifiedScope(input:UnifiedModuleInput,attendanceGroup?:string):AthleteDataScope|null {
  if(input.level==="none")return null;
  if(isAttendanceModule(input.moduleKey)){
    if(!attendanceGroup)return fail();
    return {kind:"groups",groupIds:[attendanceGroup]};
  }
  if(isTrainingModule(input.moduleKey))return input.scope??{kind:"groups",groupIds:[IRRGEHER_TRAINING_GROUP]};
  if(input.moduleKey==="countdown")return {kind:"personal"};
  if(input.moduleKey==="exercise_catalog"||input.moduleKey==="training_blocks")return {kind:"shared"};
  return input.scope??fail();
}
/** A stale/broader historical scope never becomes an implicit new scope. */
export function validUnifiedStoredScope(role:UnifiedRole,key:UlcV28Module,scope:AthleteDataScope|null,attendanceGroup?:string):boolean {
  if(!scope)return false;
  if(isAttendanceModule(key))return scope.kind==="groups"&&scope.groupIds.length===1&&scope.groupIds[0]===attendanceGroup;
  if(isTrainingModule(key))return (role==="athlete"&&scope.kind==="own")||
    (scope.kind==="groups"&&scope.groupIds.length===1&&scope.groupIds[0]===IRRGEHER_TRAINING_GROUP);
  if(key==="athletes")return scope.kind==="groups"||scope.kind==="organization";
  if(key==="countdown")return scope.kind==="personal";
  return scope.kind==="shared";
}
