import { capabilityId } from "@appbasis/permissions";
import roleDataScope from "./role-data-scope.json";

/** ULC-owned, canonical module data contract. Scope is a characteristic of
 * data, not a permission given by the technical role. V27 VideoLab remains
 * a separate persistence/activation adapter. Never infer a grant from this catalog. */
export const ULC_MODULE_ACCESS_POLICY = Object.freeze({
  kindertraining: Object.freeze({label:"Kindertraining", data:"subject", administration:"v28"}),
  u12: Object.freeze({label:"U12", data:"subject", administration:"v28"}),
  u14: Object.freeze({label:"U14", data:"subject", administration:"v28"}),
  irrgeher: Object.freeze({label:"Irrgeher", data:"subject", administration:"v28"}),
  athletes: Object.freeze({label:"Stammdaten", data:"subject", administration:"v28"}),
  exercise_catalog: Object.freeze({label:"Übungskatalog", data:"shared", administration:"v28"}),
  training_blocks: Object.freeze({label:"Trainingsblöcke", data:"shared", administration:"v28"}),
  training_planning: Object.freeze({label:"Trainingsplanung", data:"subject", administration:"v28"}),
  training_documentation: Object.freeze({label:"Trainingsdokumentation", data:"subject", administration:"v28"}),
  countdown: Object.freeze({label:"Countdown", data:"personal", administration:"v28"}),
  videolab: Object.freeze({label:"VideoLab verbinden", data:"subject", administration:"v27-connection"}),
  videolab_statistics: Object.freeze({label:"Statistik · Zeitmessung", data:"subject", administration:"v27-statistics"}),
} as const);
export type UlcPolicyModule = keyof typeof ULC_MODULE_ACCESS_POLICY;
export type UlcV28Module = Exclude<UlcPolicyModule,"videolab"|"videolab_statistics">;
export type UlcScopeKind = "own"|"groups"|"organization"|"shared"|"personal";
export const ULC_POLICY_MODULE_KEYS = Object.freeze(Object.keys(ULC_MODULE_ACCESS_POLICY) as UlcPolicyModule[]);
export const ULC_V28_MODULE_KEYS = Object.freeze(ULC_POLICY_MODULE_KEYS.filter(
  (key): key is UlcV28Module => ULC_MODULE_ACCESS_POLICY[key].administration==="v28"));
export const ULC_MODULE_ADMIN_OPTIONS = Object.freeze(ULC_POLICY_MODULE_KEYS.filter(
  (key): key is Exclude<UlcPolicyModule,"videolab"> => key!=="videolab")
  .map(key=>Object.freeze({key,label:ULC_MODULE_ACCESS_POLICY[key].label})));
const SUBJECT_SCOPES = Object.freeze(["own","groups","organization"] as const);
const SHARED_SCOPE = Object.freeze(["shared"] as const);
const PERSONAL_SCOPE = Object.freeze(["personal"] as const);
export function ulcModuleScopeOptions(key: UlcPolicyModule): readonly UlcScopeKind[] {
  const policy=ULC_MODULE_ACCESS_POLICY[key];
  switch(policy.data) {
    case "subject": return SUBJECT_SCOPES;
    case "shared": return SHARED_SCOPE;
    case "personal": return PERSONAL_SCOPE;
  }
}

/** Capability naming for both historical and new module routes. The permission
 * store must still recognize the capability; naming alone is not authority. */
export function ulcModuleCapability(moduleKey:string,action:"view"|"edit") {
  const mapping=roleDataScope.principalPermissionMapping;
  return capabilityId(`${mapping.capabilityNamespace}:${moduleKey}:${action==="view"?mapping.viewAction:mapping.editAction}`);
}

export type UlcModuleLevel="none"|"view"|"edit";
export type UlcModulePermissionChoice=Readonly<{key:string;level:UlcModuleLevel}>;

/** One pure override calculation. The caller must be an authorized administrator,
 * check editable modules/role/CAS and commit via the canonical permission store.
 * Scoped V28 activation will use exactly this planner in the same scope transaction.
 * Does not touch unrelated capabilities or change any technical role. */
export function planUlcModulePermissionOverrides(
  current:Readonly<{grants:readonly string[];revokes:readonly string[];defaults:readonly string[]}>,
  choices:readonly UlcModulePermissionChoice[],
):Readonly<{grants:readonly string[];revokes:readonly string[]}> {
  const grants=new Set(current.grants),revokes=new Set(current.revokes),defaults=new Set(current.defaults);
  const seen=new Set<string>();
  for(const choice of choices){
    if(!ULC_MODULE_ADMIN_OPTIONS.some(entry=>entry.key===choice.key)||seen.has(choice.key)||
      !["none","view","edit"].includes(choice.level))throw new Error("Invalid module permission choice.");
    seen.add(choice.key);
    for(const [action,wanted] of [["view",choice.level!=="none"],["edit",choice.level==="edit"]] as const){
      const capability=ulcModuleCapability(choice.key,action);
      grants.delete(capability);revokes.delete(capability);
      if(wanted&&!defaults.has(capability))grants.add(capability);
      if(!wanted&&defaults.has(capability))revokes.add(capability);
    }
  }
  return Object.freeze({grants:Object.freeze([...grants].sort()),revokes:Object.freeze([...revokes].sort())});
}
