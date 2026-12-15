/**
 * T29: organization-scoped catalog option CRUD (no implicit permission grants).
 * Permission gate lives in the caller: catalog:edit OR separately athletes:edit
 * in the central Stammdaten view. A module editor needs no Stammdaten access.
 * Stable keys do not change when labels change. Subcategories/materials remain
 * legacy text values and are atomically cascaded on rename.
 */
import {
  ULC_EXERCISE_CATEGORIES,
  ULC_EXERCISE_PARAMETER_KEYS,
  UlcExerciseCatalogValidationError,
  type CreateUlcExerciseCatalogItemInput,
} from "./exercise-catalog-domain";

export type UlcExerciseOptionKind = "category" | "subcategory" | "material" | "parameter";
export interface UlcExerciseOption {
  readonly kind: UlcExerciseOptionKind;
  readonly key: string;
  readonly label: string;
  readonly parentKey: string | null;
  readonly unit: string;
  readonly inputType: "number" | "text" | null;
  readonly sortOrder: number;
  readonly revision: number;
  readonly isActive: boolean;
}
export interface UlcExerciseOptionTx {
  unsafe(query: string, values?: (string | number | boolean | null)[]):
    PromiseLike<readonly Record<string, unknown>[]>;
}
export interface UlcExerciseOptionSqlClient extends UlcExerciseOptionTx {
  begin<T>(fn: (tx: UlcExerciseOptionTx)=>Promise<T>): PromiseLike<T>;
}
export class UlcExerciseOptionConflictError extends Error {
  readonly code = "EXERCISE_OPTION_CONFLICT";
  constructor() {
    super("Exercise option was changed or the label already exists.");
    this.name = "UlcExerciseOptionConflictError";
  }
}
const KINDS: readonly UlcExerciseOptionKind[] =
  ["category","subcategory","material","parameter"];
const KEY = /^[a-z][a-z0-9_]{0,79}$/;
const DEFAULT_PARAMETERS: readonly (readonly [string,string,string,"number"|"text"])[] = [
  ["sets","Sätze","","number"],["repetitions","Wiederholungen","","number"],
  ["distance_m","Distanz","m","number"],["weight_kg","Gewicht","kg","number"],
  ["duration_s","Dauer","s","number"],["target_time_s","Zielzeit","s","number"],
  ["intensity_percent","Intensität","%","number"],["rest_s","Pause","s","number"],
  ["series_rest_s","Serienpause","s","number"],["approach_distance_m","Anlauf","m","number"],
  ["flying_distance_m","Fliegende Distanz","m","number"],["contacts","Kontakte","","number"],
  ["resistance_kg","Widerstand","kg","number"],["height_cm","Höhe","cm","number"],
  ["tempo_text","Tempo","","text"],["surface_text","Untergrund","","text"],
  ["start_position_text","Startposition","","text"],["note_text","Zusatzhinweis","","text"],
];
if (DEFAULT_PARAMETERS.map(p=>p[0]).join("|") !==
    ULC_EXERCISE_PARAMETER_KEYS.join("|")) throw new Error("T29 seed drift");
export const ULC_EXERCISE_DEFAULT_OPTIONS: readonly UlcExerciseOption[] =
  Object.freeze([
    ...ULC_EXERCISE_CATEGORIES.map((item,index)=>Object.freeze({
      kind:"category" as const,key:item.key,label:item.label,parentKey:null,
      inputType:null,unit:"",sortOrder:(index+1)*10,revision:1,isActive:true,
    })),
    ...DEFAULT_PARAMETERS.map(([key,label,unit,inputType],index)=>Object.freeze({
      kind:"parameter" as const,key,label,unit,inputType,parentKey:null,
      sortOrder:(index+1)*10,revision:1,isActive:true,
    })),
  ]);

function invalid(message: string): never {
  throw new UlcExerciseCatalogValidationError(message);
}
function requireId(value: unknown): string {
  if(typeof value!=="string"||!value||value.length>200||value.trim()!==value)
    return invalid("Organization invalid");
  return value;
}
function requireKey(value: unknown): string {
  if(typeof value!=="string"||!KEY.test(value))
    return invalid("Option key invalid");
  return value;
}
function requireLabel(value: unknown,kind: UlcExerciseOptionKind): string {
  const max=(kind==="category"||kind==="subcategory")?100:80;
  if(typeof value!=="string"||!value||value.length>max||
     value.trim()!==value||/[\x00-\x1f\x7f]/.test(value)||
     (kind==="material"&&value.includes(";")))
    return invalid("Option label invalid");
  return value;
}
export type UlcExerciseOptionMutation =
  | {action:"create";kind:UlcExerciseOptionKind;label:string;
     parentKey?:string;unit?:string;inputType?:"number"|"text"}
  | {action:"rename"|"activate"|"deactivate"|"delete";kind:UlcExerciseOptionKind;
     key:string;label:string;expectedRevision:number}
  | {action:"updateUnit";kind:"parameter";key:string;label:string;
     unit:string;expectedRevision:number};
export function parseUlcExerciseOptionMutation(body: unknown): UlcExerciseOptionMutation {
  if(!body||typeof body!=="object"||Array.isArray(body))
    return invalid("Option payload must be an object");
  const x=body as Record<string,unknown>;
  if(Object.getOwnPropertySymbols(x).length!==0||
    !["create","rename","activate","deactivate","delete","updateUnit"].includes(String(x.action))||
    !KINDS.includes(x.kind as UlcExerciseOptionKind))
    return invalid("Option action/kind invalid");
  const kind=x.kind as UlcExerciseOptionKind;
  const label=requireLabel(x.label,kind);
  if(x.action==="create"){
    if(Object.keys(x).some(key=>!["action","kind","label","parentKey","unit","inputType"].includes(key)))
      return invalid("Unknown option create field");
    const parentKey=x.parentKey===undefined?undefined:requireKey(x.parentKey);
    const inputType=x.inputType===undefined?"number":x.inputType;
    const unit=x.unit===undefined?"":x.unit;
    if((kind==="subcategory") !== (parentKey!==undefined) ||
       (kind!=="parameter" && (x.unit!==undefined||x.inputType!==undefined)) ||
       (kind==="parameter" && !["number","text"].includes(String(inputType))) ||
       typeof unit!=="string"||unit.length>20||unit.trim()!==unit||
       /[\x00-\x1f\x7f]/.test(unit))
      return invalid("Invalid parent or parameter metadata");
    return kind==="parameter"
      ? {action:"create",kind,label,inputType:inputType as "number"|"text",unit}
      : {action:"create",kind,label,...(parentKey?{parentKey}:{})};
  }
  const requiresUnit=x.action==="updateUnit";
  if(Object.keys(x).sort().join("|")!==
    ["action","kind","key","label","expectedRevision",...(requiresUnit?["unit"]:[])].sort().join("|") ||
    !Number.isSafeInteger(x.expectedRevision)||Number(x.expectedRevision)<1)
      return invalid("Invalid option mutation or revision");
  const key=requireKey(x.key);
  if(requiresUnit){
    if(kind!=="parameter"||typeof x.unit!=="string"||
       x.unit.length>20||x.unit.trim()!==x.unit||
       /[\x00-\x1f\x7f]/.test(x.unit))return invalid("Invalid parameter unit");
    return {action:"updateUnit",kind:"parameter",key,label,
      unit:x.unit,expectedRevision:Number(x.expectedRevision)};
  }
  return {action:x.action as "rename"|"activate"|"deactivate"|"delete",
    kind,key,label,expectedRevision:Number(x.expectedRevision)};
}
function rowOption(row:Record<string,unknown>): UlcExerciseOption {
  const {kind,key,label,sort_order,revision,is_active,parent_key,input_type,unit}=row;
  if(!KINDS.includes(kind as UlcExerciseOptionKind)||
     typeof key!=="string"||!KEY.test(key)||
     typeof label!=="string"||!label||
     !(parent_key===null||(typeof parent_key==="string"&&KEY.test(parent_key)))||
     !(input_type===null||input_type==="number"||input_type==="text")||
     typeof unit!=="string"||!Number.isSafeInteger(sort_order)||
     !Number.isSafeInteger(revision)||Number(revision)<1||
     typeof is_active!=="boolean") throw new Error("INVALID_OPTION_DB_ROW");
  return Object.freeze({kind:kind as UlcExerciseOptionKind,key,label,
    parentKey:parent_key,inputType:input_type,unit,
    sortOrder:sort_order,revision,isActive:is_active} as UlcExerciseOption);
}
export class PostgresUlcExerciseOptionRepository {
  readonly #sql:UlcExerciseOptionSqlClient;
  constructor(sql:UlcExerciseOptionSqlClient){this.#sql=sql;}
  async list(organizationId:string,tx:UlcExerciseOptionTx=this.#sql):Promise<readonly UlcExerciseOption[]>{
    const rows=await tx.unsafe([
      "SELECT kind,key,label,parent_key,input_type,unit,sort_order,revision,is_active",
      "FROM public.ulc_linz_exercise_option",
      "WHERE organization_id=$1",
      "ORDER BY CASE kind WHEN 'category' THEN 0 WHEN 'subcategory' THEN 1",
      "WHEN 'material' THEN 2 ELSE 3 END,lower(label),key",
    ].join(" "),[requireId(organizationId)]);
    return Object.freeze(rows.map(rowOption));
  }
  /** Hold a SHARED transaction advisory lock until the entire catalog
   * overview (items plus option labels) has been fetched. Option renames
   * and catalog writes take the EXCLUSIVE lock with the same per-org key.
   * This prevents a mixed before/after rename response even when the item
   * and vocabulary repositories use different pooled SQL connections.
   * Concurrent catalog readers may proceed together.
   */
  withReadLock<T>(organizationId:string,
    callback:()=>Promise<T>):PromiseLike<T>{
    const org=requireId(organizationId);
    return this.#sql.begin(async(tx)=>{
      await tx.unsafe(
        "SELECT pg_advisory_xact_lock_shared(hashtextextended("+
          "jsonb_build_array('ulc-t29-exercise-vocabulary',$1::text)::text,0))",
        [org]);
      return callback();
    });
  }
  /** All option writes and every exercise create/update use the SAME org-wide
   * PostgreSQL advisory transaction lock. No option rename can interleave
   * between option allowlist validation and an exercise's own SQL transaction.
   * The inner exercise repository can use its existing transaction unchanged.
   */
  withWriteLock<T>(organizationId:string,
    callback:(tx:UlcExerciseOptionTx)=>Promise<T>):PromiseLike<T>{
    const org=requireId(organizationId);
    return this.#sql.begin(async(tx)=>{
      await tx.unsafe(
        "SELECT pg_advisory_xact_lock(hashtextextended("+
          "jsonb_build_array('ulc-t29-exercise-vocabulary',$1::text)::text,0))",
        [org]);
      return callback(tx);
    });
  }
  async save(organizationId:string,raw:unknown):Promise<UlcExerciseOption>{
    const org=requireId(organizationId),body=parseUlcExerciseOptionMutation(raw);
    return this.withWriteLock(org,async(tx)=>{
    let rows:readonly Record<string,unknown>[];
    try {
      if(body.action==="create"){
        const key="x_"+crypto.randomUUID().replace(/-/g,"");
        rows=await tx.unsafe([
          "INSERT INTO public.ulc_linz_exercise_option",
          "(organization_id,kind,key,label,parent_key,input_type,unit,sort_order)",
          "SELECT $1,$2,$3,$4,$5,$6,$7,COALESCE((",
          " SELECT max(sort_order)+10 FROM public.ulc_linz_exercise_option",
          " WHERE organization_id=$1 AND kind=$2),10)",
          "WHERE ($2 <> 'subcategory' OR EXISTS (SELECT 1 FROM",
          " public.ulc_linz_exercise_option WHERE organization_id=$1",
          " AND kind='category' AND key=$5 AND is_active=true))",
          // Old catalog items store text-based material/subcategory labels.
          // Reusing a *deactivated* label would make its historical refs
          // indistinguishable and a future rename could rewrite them.
          // Advisory org lock serializes this check with concurrent option writes.
          "AND ($2 NOT IN ('material','subcategory') OR NOT EXISTS (",
          " SELECT 1 FROM public.ulc_linz_exercise_option AS reserved",
          " WHERE reserved.organization_id=$1 AND reserved.kind=$2",
          " AND lower(reserved.label)=lower($4)",
          " AND ($2 <> 'subcategory' OR",
          "   reserved.parent_key IS NOT DISTINCT FROM $5)))",
          "RETURNING kind,key,label,parent_key,input_type,unit,sort_order,revision,is_active",
        ].join(" "),[
          org,body.kind,key,body.label,
          body.action==="create" && body.kind==="subcategory"?body.parentKey??null:null,
          body.kind==="parameter"?body.inputType??"number":null,
          body.kind==="parameter"?body.unit??"":"",
        ]);
      } else if(body.action==="rename"){
        rows=await tx.unsafe([
          "WITH old AS MATERIALIZED (",
          " SELECT origin.kind,origin.key,origin.label,origin.parent_key",
          " FROM public.ulc_linz_exercise_option AS origin",
          " WHERE origin.organization_id=$1 AND origin.kind=$2",
          "   AND origin.key=$3 AND origin.revision=$5 AND origin.is_active=true",
          "   AND ($2 NOT IN ('material','subcategory') OR NOT EXISTS (",
          "     SELECT 1 FROM public.ulc_linz_exercise_option AS reserved",
          "     WHERE reserved.organization_id=$1 AND reserved.kind=$2",
          "       AND reserved.key<>origin.key",
          "       AND lower(reserved.label)=lower($4)",
          "       AND ($2 <> 'subcategory' OR",
          "          reserved.parent_key IS NOT DISTINCT FROM origin.parent_key)))",
          " FOR UPDATE",
          "), updated AS (",
          " UPDATE public.ulc_linz_exercise_option AS item",
          " SET label=$4,revision=item.revision+1,updated_at=now() FROM old",
          " WHERE item.organization_id=$1 AND item.kind=old.kind AND item.key=old.key",
          " RETURNING item.kind,item.key,item.label,item.parent_key,item.input_type,",
          "           item.unit,item.sort_order,item.revision,item.is_active",
          "), sub_refs AS (",
          " UPDATE public.ulc_linz_exercise_catalog_item AS e",
          " SET subcategory=$4,updated_at=now() FROM old,updated",
          " WHERE old.kind='subcategory' AND e.organization_id=$1",
          " AND e.category_key=old.parent_key AND e.subcategory=old.label",
          " RETURNING e.id",
          "), sub_refs_standard AS (",
          " UPDATE public.appbasis_exercise_catalog_item AS e",
          " SET subcategory=$4,updated_at=now() FROM old,updated",
          " WHERE old.kind='subcategory' AND e.organization_id=$1",
          " AND e.category_key=old.parent_key AND e.subcategory=old.label",
          " RETURNING e.id",
          "), material_refs AS (",
          " UPDATE public.ulc_linz_exercise_catalog_item AS e",
          " SET equipment=ARRAY(SELECT CASE WHEN m=old.label THEN $4 ELSE m END",
          " FROM unnest(e.equipment) AS m),updated_at=now() FROM old,updated",
          " WHERE old.kind='material' AND e.organization_id=$1",
          " AND old.label=ANY(e.equipment) RETURNING e.id",
          "), material_refs_standard AS (",
          " UPDATE public.appbasis_exercise_catalog_item AS e",
          " SET equipment=ARRAY(SELECT CASE WHEN m=old.label THEN $4 ELSE m END",
          " FROM unnest(e.equipment) AS m),updated_at=now() FROM old,updated",
          " WHERE old.kind='material' AND e.organization_id=$1",
          " AND old.label=ANY(e.equipment) RETURNING e.id",
          "), param_refs AS (",
          " UPDATE public.ulc_linz_exercise_parameter AS p",
          " SET label=$4,updated_at=now() FROM old,updated",
          " WHERE old.kind='parameter' AND p.organization_id=$1",
          " AND p.parameter_key=old.key RETURNING p.exercise_id",
          "), param_refs_standard AS (",
          " UPDATE public.appbasis_exercise_catalog_parameter AS p",
          " SET label=$4,updated_at=now() FROM old,updated",
          " WHERE old.kind='parameter' AND p.organization_id=$1",
          " AND p.parameter_key=old.key RETURNING p.exercise_id",
          ") SELECT updated.*,(SELECT count(*) FROM sub_refs) AS sub_count,",
          " (SELECT count(*) FROM sub_refs_standard) AS standard_sub_count,",
          " (SELECT count(*) FROM material_refs) AS material_count,",
          " (SELECT count(*) FROM material_refs_standard) AS standard_material_count,",
          " (SELECT count(*) FROM param_refs) AS param_count,",
          " (SELECT count(*) FROM param_refs_standard) AS standard_param_count FROM updated",
        ].join(" "),[org,body.kind,body.key,body.label,body.expectedRevision]);
      }else if(body.action==="updateUnit"){
        // Changing vocabulary metadata must NEVER reinterpret persisted
        // exercise values; historical item-level units stay unchanged.
        rows=await tx.unsafe([
          "UPDATE public.ulc_linz_exercise_option",
          "SET unit=$5,revision=revision+1,updated_at=now()",
          "WHERE organization_id=$1 AND kind='parameter' AND key=$2",
          "AND label=$3 AND revision=$4",
          "RETURNING kind,key,label,parent_key,input_type,unit,sort_order,revision,is_active",
        ].join(" "),[org,body.key,body.label,body.expectedRevision,body.unit]);
      }else if(body.action==="activate"||body.action==="deactivate"){
        rows=await tx.unsafe([
          "UPDATE public.ulc_linz_exercise_option",
          "SET is_active=$5,revision=revision+1,updated_at=now()",
          "WHERE organization_id=$1 AND kind=$2 AND key=$3",
          "AND label=$4 AND revision=$6 AND is_active<>$5",
          "RETURNING kind,key,label,parent_key,input_type,unit,sort_order,revision,is_active",
        ].join(" "),[org,body.kind,body.key,body.label,
          body.action==="activate",body.expectedRevision]);
      }else{
        // Deletion requires a separate narrow DELETE privilege grant.
        // Lock ALL related catalog write targets before verifying absence
        // of references. This covers legacy + standard repositories, archived
        // exercises and independent imported catalog writes.
        await tx.unsafe([
          "LOCK TABLE public.ulc_linz_exercise_catalog_item,",
          "public.appbasis_exercise_catalog_item,",
          "public.ulc_linz_exercise_parameter,",
          "public.appbasis_exercise_catalog_parameter,",
          "public.appbasis_training_block_revision,",
          "public.appbasis_training_block_revision_item_parameter IN SHARE MODE",
        ].join(" "));
        const existing=await tx.unsafe([
          "SELECT kind,key,label,parent_key,input_type,unit,sort_order,revision,is_active",
          "FROM public.ulc_linz_exercise_option",
          "WHERE organization_id=$1 AND kind=$2 AND key=$3",
          "AND label=$4 AND revision=$5 FOR UPDATE",
        ].join(" "),[org,body.kind,body.key,body.label,body.expectedRevision]);
        if(existing.length!==1||!existing[0])throw new UlcExerciseOptionConflictError();
        const current=rowOption(existing[0]);
        const references=await tx.unsafe([
          "SELECT (",
          "EXISTS (SELECT 1 FROM public.ulc_linz_exercise_catalog_item e",
          " WHERE e.organization_id=$1 AND (",
          " ($2='category' AND e.category_key=$3) OR",
          " ($2='subcategory' AND e.category_key=$5",
          "  AND lower(e.subcategory)=lower($4)) OR",
          " ($2='material' AND EXISTS (SELECT 1 FROM unnest(e.equipment)",
          "  AS v(material) WHERE lower(v.material)=lower($4))))) OR",
          "EXISTS (SELECT 1 FROM public.appbasis_exercise_catalog_item e",
          " WHERE e.organization_id=$1 AND (",
          " ($2='category' AND e.category_key=$3) OR",
          " ($2='subcategory' AND e.category_key=$5",
          "  AND lower(e.subcategory)=lower($4)) OR",
          " ($2='material' AND EXISTS (SELECT 1 FROM unnest(e.equipment)",
          "  AS v(material) WHERE lower(v.material)=lower($4))))) OR",
          "EXISTS (SELECT 1 FROM public.ulc_linz_exercise_parameter p",
          " WHERE p.organization_id=$1 AND $2='parameter' AND p.parameter_key=$3) OR",
          "EXISTS (SELECT 1 FROM public.appbasis_exercise_catalog_parameter p",
          " WHERE p.organization_id=$1 AND $2='parameter' AND p.parameter_key=$3) OR",
          "EXISTS (SELECT 1 FROM public.ulc_linz_exercise_option child",
          " WHERE child.organization_id=$1 AND $2='category'",
          " AND child.kind='subcategory' AND child.parent_key=$3) OR",
          "EXISTS (SELECT 1 FROM public.appbasis_training_block_revision b",
          " WHERE b.organization_id=$1 AND $2='category' AND b.category=$3) OR",
          "EXISTS (SELECT 1 FROM public.appbasis_training_block_revision_item_parameter bp",
          " WHERE bp.organization_id=$1 AND $2='parameter'",
          " AND bp.parameter_key=$3)",
          ") AS in_use",
        ].join(" "),[org,body.kind,body.key,body.label,current.parentKey]);
        if(references.length!==1||references[0]?.in_use!==false)
          throw new UlcExerciseOptionConflictError();
        rows=await tx.unsafe([
          "DELETE FROM public.ulc_linz_exercise_option",
          "WHERE organization_id=$1 AND kind=$2 AND key=$3",
          "AND label=$4 AND revision=$5",
          "RETURNING kind,key,label,parent_key,input_type,unit,sort_order,revision,is_active",
        ].join(" "),[org,body.kind,body.key,body.label,body.expectedRevision]);
      }
    }catch(error){
      if((error as {code?:unknown})?.code==="23505")
        throw new UlcExerciseOptionConflictError();
      throw error;
    }
    if(rows.length===0)throw new UlcExerciseOptionConflictError();
    if(rows.length!==1||!rows[0])throw new Error("INVALID_OPTION_WRITE_RESULT");
    return rowOption(rows[0]);
    });
  }
}
/** Existing assignments remain valid when an option is deactivated.
 * Only the EXACT already-stored association may be retained by UPDATE;
 * CREATE and any newly selected inactive value remain forbidden.
 */
export function assertUlcExerciseItemVocabulary(
 input:CreateUlcExerciseCatalogItemInput,
 options:readonly UlcExerciseOption[],
 previous?:Pick<CreateUlcExerciseCatalogItemInput,
  "categoryKey"|"subcategory"|"equipment"|"parameters">,
):void{
  const valid=(kind:UlcExerciseOptionKind,
    matches:(option:UlcExerciseOption)=>boolean,
    wasPreviouslyAssigned:boolean)=>{
    const option=options.find(o=>o.kind===kind&&matches(o));
    return option!==undefined&&(option.isActive||wasPreviouslyAssigned);
  };
  if(!valid("category",o=>o.key===input.categoryKey,
    previous?.categoryKey===input.categoryKey))
    invalid("Unbekannte oder deaktivierte Übungskategorie");
  if(input.subcategory&&!valid("subcategory",o=>
    o.parentKey===input.categoryKey&&o.label===input.subcategory,
    previous?.categoryKey===input.categoryKey&&
    previous?.subcategory===input.subcategory))
    invalid("Unbekannte oder deaktivierte Unterkategorie");
  for(const label of input.equipment??[])
    if(!valid("material",o=>o.label===label,
      previous?.equipment?.includes(label)===true))
      invalid("Unbekanntes oder deaktiviertes Material");
  for(const param of input.parameters??[])
    if(!valid("parameter",o=>o.key===param.key&&
      o.inputType===param.inputType,
      previous?.parameters?.some(p=>p.key===param.key&&
        p.inputType===param.inputType)===true))
      invalid("Unbekannter oder deaktivierter Planungsparameter");
}
