/**
 * T54 proposal: bounded changes to the signed T52 dual-source candidate.
 * NO provider writes, migrations, secrets, traffic or deployment actions.
 */
import {readFile,writeFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {join} from "node:path";
import {assembleT52StageCandidate} from "./ulc-linz-t52-stage-only-release.mjs";
import {cleanupT52IndividualSets} from "./ulc-linz-t52-individual-sets.mjs";

const ROOT="apps/ulc-linz/worker/";
const OVERLAY="apps/ulc-linz/proposals/t54/overlays/apps/ulc-linz/worker/";
function stop(message){throw Error("T54 SAFE OVERLAY STOP: "+message);}
function change(source,from,to,what){
  if(source.split(from).length!==2)stop("source drift: "+what);
  return source.replace(from,to);
}
export function patchT54CatalogService(source){
  let s=change(source,
    "    input: CreateUlcExerciseCatalogItemInput,\n  ): Promise<UlcExerciseCatalogItem> {\n    const allowed = options === undefined ? undefined : await options.list(organizationId);",
    "    input: CreateUlcExerciseCatalogItemInput,\n    previous?: UlcExerciseCatalogRecord | null,\n  ): Promise<UlcExerciseCatalogItem> {\n    const allowed = options === undefined ? undefined : await options.list(organizationId);",
    "catalog normalizedForWrite signature");
  s=change(s,
    "assertUlcExerciseItemVocabulary(input,allowed);",
    "assertUlcExerciseItemVocabulary(input,allowed,previous??undefined);",
    "grandfathered validation");
  s=change(s,
    "      const updateWithCheckedOptionLock=async()=>{\n        const item = await normalizedForWrite(organizationId,exerciseId,input);",
    "      const updateWithCheckedOptionLock=async()=>{\n        // Read under the same org lock; no new inactive assignment allowed.\n        const previous=await repository.read(organizationId,identityId,exerciseId);\n        const item = await normalizedForWrite(organizationId,exerciseId,input,previous);",
    "update read-before-validation");
  return s;
}
export function patchT54CatalogUi(source){
  let s=source;
  s=change(s,
    "      unit: previous.unit || meta.unit,",
    "      unit: previous.unit,",
    "preserve explicitly empty stored parameter units on ordinary edit");
  s=change(s,
    '  const values=exerciseCatalogActiveOptions("category");\n  return values.length?values:EXERCISE_CATEGORIES;',
    '  const selected=exerciseCatalogSelectedSnapshot?.categoryKey;\n  const values=exerciseCatalogVocabulary.filter(o=>o.kind==="category"&&\n    (o.isActive||(selected&&o.key===selected)));\n  return exerciseCatalogVocabulary.length?values:EXERCISE_CATEGORIES;',
    "new vs existing category");
  s=change(s,
    '  return values.length?values:EXERCISE_PARAMETER_META;',
    '  return exerciseCatalogVocabulary.length?values:EXERCISE_PARAMETER_META;',
    "do not reoffer inactive parameter defaults");
  s=change(s,
    '  return exerciseCatalogCategories().find((category) => category.key === key)?.label || key;',
    '  return exerciseCatalogVocabulary.find(o=>o.kind==="category"&&o.key===key)?.label||\n    EXERCISE_CATEGORIES.find(o=>o.key===key)?.label||key;',
    "historic category label");
  s=change(s,
    '  return exerciseCatalogParameterMeta().find((parameter) => parameter.key === key) || null;',
    '  return exerciseCatalogVocabulary.find(o=>o.kind==="parameter"&&o.key===key)||\n    (exerciseCatalogVocabulary.length?null:\n      EXERCISE_PARAMETER_META.find(o=>o.key===key)||null);',
    "historic parameter details");
  s=change(s,
    '  if (elements.exerciseCatalogName) elements.exerciseCatalogName.value = item.name || "";\n  if (elements.exerciseCatalogCategory) elements.exerciseCatalogCategory.value = item.categoryKey || "";',
    '  if (elements.exerciseCatalogName) elements.exerciseCatalogName.value = item.name || "";\n  // Selected snapshot was just assigned; rebuild active+previous categories\n  // before assigning an inactive historical category to the select.\n  replaceExerciseCatalogSelectOptions(elements.exerciseCatalogCategory,\n    exerciseCatalogCategories().map(category=>({value:category.key,label:category.label})));\n  if (elements.exerciseCatalogCategory) elements.exerciseCatalogCategory.value = item.categoryKey || "";',
    "rebuild selected inactive category after snapshot");
  s=change(s,
    '    !exerciseCatalogCategories().some((category) => category.key === item.categoryKey) ||',
    '    !(exerciseCatalogVocabulary.length\n      ? exerciseCatalogVocabulary.some(o=>o.kind==="category"&&o.key===item.categoryKey)\n      : EXERCISE_CATEGORIES.some(o=>o.key===item.categoryKey)) ||',
    "existing inactive category stays readable");
  s=change(s,
    '  const values=exerciseCatalogActiveOptions("subcategory")\n    .filter(option=>option.parentKey===category)\n    .map(option=>({value:option.label,label:option.label}));',
    '  const values=exerciseCatalogVocabulary\n    .filter(option=>option.kind==="subcategory"&&option.parentKey===category&&\n      (option.isActive||option.label===selected))\n    .map(option=>({value:option.label,\n      label:option.label+(option.isActive?"":" (inaktiv)")}));',
    "retain stored inactive subcategory");
  s=change(s,
    '  const values=exerciseCatalogActiveOptions("material");\n  if(values.length===0){',
    '  const values=exerciseCatalogVocabulary.filter(o=>o.kind==="material"&&\n    (o.isActive||preserved.has(o.label)));\n  if(values.length===0){',
    "retain stored inactive material");
  s=change(s,
    '    caption.textContent=item.label;\n    label.append(input,caption);',
    '    caption.textContent=item.label+(item.isActive?"":" (inaktiv)");\n    label.append(input,caption);',
    "inactive material label");
  return s;
}
export function patchT54SingleSheet(source){
 let s=source;
 s=change(s,
   '  const cats=active(catalog,"category");\n  const subs=active(catalog,"subcategory");\n  const mats=active(catalog,"material");\n  const pars=active(catalog,"parameter");\n  const normalizedNames=new Set<string>();',
   '  // Inactive choices remain valid only on the SAME stored exercise row.\n  // The spreadsheet dropdowns remain active-only; old exports can roundtrip.\n  const normalizedNames=new Set<string>();',
   "single-sheet active-only row lists");
 s=change(s,
   '    normalizedNames.add(NORMALIZE(name));\n    const category=byLabel(cats,cell(cs,1),"Kategorie");',
   '    normalizedNames.add(NORMALIZE(name));\n    const stored=catalog.items.find(item=>NORMALIZE(item.name)===NORMALIZE(name));\n    const retained=(kind:UlcExerciseOption["kind"],predicate:(o:UlcExerciseOption)=>boolean)=>\n      options(catalog).filter(o=>o.kind===kind&&(o.isActive||(stored&&predicate(o))));\n    const cats=retained("category",o=>stored?.categoryKey===o.key);\n    const subs=retained("subcategory",o=>stored?.categoryKey===o.parentKey&&stored?.subcategory===o.label);\n    const mats=retained("material",o=>stored?.equipment.includes(o.label)===true);\n    const pars=retained("parameter",o=>stored?.parameters.some(p=>p.key===o.key)===true);\n    const category=byLabel(cats,cell(cs,1),"Kategorie");',
   "same-row only grandfathered workbook import");
 return s;
}

export async function assembleT54VocabularyCandidate({keepBuild=false}={}){
  if(typeof keepBuild!=="boolean")stop("keepBuild invalid");
  const base=await assembleT52StageCandidate();
  let retain=false;
  try{
    if(base.featureId!=="ulc-t52-individual-training-sets"||
       base.databaseMigrations!==0||base.providerWrites!==0||
       base.requiresTrainingPlanSchemaVersion!==3)
      stop("T52 source base/Stage v3 contract drift");
    for(const root of [base.stageRoot,base.productionRoot]){
      for(const name of ["exercise-catalog-options.ts","exercise-catalog-options-ui.ts"]){
        const relative=ROOT+name;
        const old=await readFile(join(root,relative));
        const pinned=await readFile(relative);
        if(!old.equals(pinned))stop("T29 signed option baseline drift "+name);
        await writeFile(join(root,relative),await readFile(OVERLAY+name));
      }
      for(const [name,patch] of [
        ["exercise-catalog-service.ts",patchT54CatalogService],
        ["exercise-catalog-ui.ts",patchT54CatalogUi],
        ["exercise-catalog-single-sheet.ts",patchT54SingleSheet],
      ]){
        const dest=join(root,ROOT+name);
        await writeFile(dest,patch(await readFile(dest,"utf8")),{encoding:"utf8"});
      }
    }
    // Do NOT reuse the signed T52 digest after changing five Worker files.
    // Bind both independently reconstructed full app trees plus each modified
    // file into a fresh immutable T54 candidate identity for future attestation.
    const changed=[
      "exercise-catalog-options.ts","exercise-catalog-options-ui.ts",
      "exercise-catalog-service.ts","exercise-catalog-ui.ts",
      "exercise-catalog-single-sheet.ts",
    ];
    const hash=createHash("sha256").update("t54-stage-prod-option-lifecycle-v1\0")
      .update(base.candidateDigest).update("\0");
    for(const root of [base.stageRoot,base.productionRoot]){
      for(const file of changed){
        hash.update(file).update("\0")
          .update(await readFile(join(root,ROOT+file))).update("\0");
      }
    }
    const candidateDigest=hash.digest("hex");
    if(candidateDigest===base.candidateDigest)stop("T54 digest failed to advance from T52");
    retain=keepBuild;
    return {
      ...base,featureId:"ulc-t54-option-lifecycle-and-units",
      candidateRevision:"ulc-t54-option-lifecycle-unit-stage",
      candidateDigest,
      providerWrites:0,databaseMigrations:0,
      requiresSeparateStagePermissionGo:true,requiresSeparateProductionPermissionGo:true,
      deployApproved:false,
    };
  }finally{
    if(!retain)await cleanupT52IndividualSets(base);
  }
}
