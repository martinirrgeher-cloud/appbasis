/** AP15: merge current catalog references only; retired source keys remain
 * addressable by historic training/block revisions. The caller must hold
 * the existing organization T29 advisory write lock in the same transaction.
 */
import type { UlcExerciseOption } from "./exercise-catalog-options";
import { Ap15ReviewConflict, type Ap15Transaction } from "./ap15-review-postgres";

const itemTables = ["public.ulc_linz_exercise_catalog_item","public.appbasis_exercise_catalog_item"] as const;
const paramTables = ["public.ulc_linz_exercise_parameter","public.appbasis_exercise_catalog_parameter"] as const;
const fail = (code:string): never => { throw new Ap15ReviewConflict(code); };

export function assertAp15OptionMergeCompatible(source:UlcExerciseOption,target:UlcExerciseOption):void {
  if (!source.isActive || !target.isActive || source.kind!==target.kind || source.key===target.key)
    fail("AP15_INVALID_MERGE_TARGET");
  if (source.kind==="subcategory" && source.parentKey!==target.parentKey)
    fail("AP15_INCOMPATIBLE_OPTION_PARENT");
  if (source.kind==="parameter" && (source.inputType!==target.inputType || source.unit!==target.unit))
    fail("AP15_INCOMPATIBLE_PARAMETER");
}

/** Schema-level FK/legacy constraints remain authoritative; a collision or
 * invalid legacy target aborts the whole enclosing review transaction. */
export async function mergeAp15CurrentOptionReferences(
  tx:Ap15Transaction, organizationId:string, source:UlcExerciseOption,target:UlcExerciseOption,
):Promise<void> {
  assertAp15OptionMergeCompatible(source,target);
  // Identifiers below are all compile-time constants, never supplied by a user.
  // T29's org advisory lock fences normal writers (including imports).
  try {
    if(source.kind==="category"){
      // A category's children have their own stable identity and review history.
      // No automatic reparenting, duplicating, or retiring an unrelated option:
      // each non-null subcategory used in a current exercise must already exist
      // as an active compatible target child. Old child rows remain historical.
      for(const table of itemTables){
        const blocked=await tx.unsafe(
          `SELECT EXISTS (SELECT 1 FROM ${table} AS e WHERE e.organization_id=$1 AND e.category_key=$2 AND e.subcategory IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.ulc_linz_exercise_option AS child WHERE child.organization_id=e.organization_id AND child.kind='subcategory' AND child.parent_key=$3 AND child.is_active=true AND lower(child.label)=lower(e.subcategory))) AS blocked`,
          [organizationId,source.key,target.key]);
        if(blocked.length!==1||blocked[0]?.blocked!==false)fail("AP15_TARGET_SUBCATEGORY_MISSING");
      }
      for(const table of itemTables){
        await tx.unsafe(
          `UPDATE ${table} AS e SET category_key=$3,subcategory=CASE WHEN e.subcategory IS NULL THEN NULL ELSE (SELECT child.label FROM public.ulc_linz_exercise_option child WHERE child.organization_id=e.organization_id AND child.kind='subcategory' AND child.parent_key=$3 AND child.is_active=true AND lower(child.label)=lower(e.subcategory)) END,updated_at=now() WHERE e.organization_id=$1 AND e.category_key=$2`,
          [organizationId,source.key,target.key]);
      }
    }else if(source.kind==="subcategory"){
      if(!source.parentKey)fail("AP15_INVALID_OPTION_PARENT");
      for(const table of itemTables){
        await tx.unsafe(
          `UPDATE ${table} SET subcategory=$4,updated_at=now() WHERE organization_id=$1 AND category_key=$2 AND lower(subcategory)=lower($3)`,
          [organizationId,source.parentKey,source.label,target.label]);
      }
    }else if(source.kind==="material"){
      // Replace source and coalesce an existing target in the array, retaining
      // the first position and every unrelated entry (including its order).
      for(const table of itemTables){
        await tx.unsafe(
          `UPDATE ${table} AS e SET equipment=ARRAY(SELECT mapped.value FROM (SELECT CASE WHEN lower(u.label) IN (lower($2),lower($3)) THEN $3 ELSE u.label END AS value,u.pos,row_number() OVER (PARTITION BY CASE WHEN lower(u.label) IN (lower($2),lower($3)) THEN $3 ELSE u.label END ORDER BY u.pos) AS n FROM unnest(e.equipment) WITH ORDINALITY AS u(label,pos)) mapped WHERE mapped.value<>$3 OR mapped.n=1 ORDER BY mapped.pos),updated_at=now() WHERE e.organization_id=$1 AND EXISTS(SELECT 1 FROM unnest(e.equipment) AS v(label) WHERE lower(v.label)=lower($2))`,
          [organizationId,source.label,target.label]);
      }
    }else{
      // Never discard a second parameter from the same exercise, even if its
      // displayed value seems identical: default/range/step/required may differ.
      // Existing per-exercise units and numerical defaults are not changed.
      for(const table of paramTables){
        const blocked=await tx.unsafe(
          `SELECT EXISTS (SELECT 1 FROM ${table} AS p WHERE p.organization_id=$1 AND p.parameter_key=$2 AND (p.input_type<>$4 OR EXISTS (SELECT 1 FROM ${table} AS t WHERE t.organization_id=p.organization_id AND t.exercise_id=p.exercise_id AND t.parameter_key=$3))) AS blocked`,
          [organizationId,source.key,target.key,target.inputType]);
        if(blocked.length!==1||blocked[0]?.blocked!==false)fail("AP15_PARAMETER_REFERENCE_CONFLICT");
      }
      for(const table of paramTables){
        await tx.unsafe(
          `UPDATE ${table} SET parameter_key=$3,label=$4,updated_at=now() WHERE organization_id=$1 AND parameter_key=$2`,
          [organizationId,source.key,target.key,target.label]);
      }
    }
  } catch(error) {
    // Older legacy tables can restrict category/parameter keys. Do not copy
    // partial references or weaken those independent schema constraints.
    if(["23505","23514","23503"].includes(String((error as {code?:unknown})?.code)))
      fail("AP15_OPTION_REFERENCE_CONFLICT");
    throw error;
  }
}
