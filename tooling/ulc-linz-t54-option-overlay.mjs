/**
 * T54 proposal: bounded changes to the signed T52 dual-source candidate.
 * NO provider writes, migrations, secrets, traffic or deployment actions.
 */
import {readFile,writeFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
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
export function patchT54CatalogRuntime(source){
  // Standard-module duplicate detection reads every existing exercise.
  // Include inactive vocabulary in its READ definition so historical rows
  // can be normalized. All new assignments remain separately active-only
  // in assertUlcExerciseItemVocabulary under the original org write lock.
  return change(source,
    '    const selected=(await this.#vocabulary.list(organizationId))\n      .filter(option=>option.isActive);',
    '    const selected=await this.#vocabulary.list(organizationId);',
    "standard-module duplicate candidate historical vocabulary");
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
export function patchT54TrainingBlocksUi(source){
  return change(source,
    '    ...trainingBlocks.map((block) => block.revision.category?.trim()),\n    current,',
    '    // Only this opened historic block may retain an older text category.\n    // Do not offer other unregistered legacy values for new block usage.\n    current,',
    "do not reoffer unregistered block categories");
}

export function patchT54TrainingBlocksService(source){
  let s=source;
  s=change(s,
    '} from "@appbasis/training-blocks";\n',
    '} from "@appbasis/training-blocks";\nimport type {PostgresUlcExerciseOptionRepository} from "./exercise-catalog-options";\n',
    "narrow vocabulary service import");
  s=change(s,
    '  usageWriteMode = "legacy",\n}: {',
    '  usageWriteMode = "legacy",\n  vocabulary,\n}: {',
    "vocabulary injection");
  s=change(s,
    '  exerciseCatalog: UlcTrainingBlockExerciseReader;\n  /**',
    '  exerciseCatalog: UlcTrainingBlockExerciseReader;\n  vocabulary?:Pick<PostgresUlcExerciseOptionRepository,"list"|"withWriteLock">;\n  /**',
    "narrow vocabulary interface");
  s=change(s,
    '  async function assertReferences(\n    organizationId: string,\n    input: CreateTrainingBlockDraftInput | UpdateTrainingBlockDraftInput,\n  ): Promise<void> {\n    const draft = normalizeTrainingBlockDraft(input);',
    '  async function withCategoryWriteLock<T>(org:string,operation:()=>Promise<T>):Promise<T>{\n    return vocabulary ? await vocabulary.withWriteLock(org,async()=>operation()) : operation();\n  }\n  async function assertReferences(\n    organizationId: string,\n    input: CreateTrainingBlockDraftInput | UpdateTrainingBlockDraftInput,\n    retainedCategory:string|null=null,\n  ): Promise<void> {\n    const draft = normalizeTrainingBlockDraft(input);\n    if(vocabulary&&draft.category!==null){\n      const categories=await vocabulary.list(organizationId);\n      const match=categories.find(o=>o.kind==="category"&&o.key===draft.category);\n      // UPDATE may retain the exact historical category, never choose\n      // another inactive/deleted one or duplicate an inactive category.\n      if((!match||!match.isActive)&&retainedCategory!==draft.category)\n        throw new TrainingBlockValidationError("Training block category is unavailable.");\n    }',
    "category allowlist under shared option advisory mutex");
  s=change(s,
    '    async create(\n      organizationId: string,\n      input: CreateTrainingBlockDraftInput,\n    ) {\n      await assertReferences(organizationId, input);\n      return blocks.create(organizationId, input);\n    },',
    '    async create(\n      organizationId: string,\n      input: CreateTrainingBlockDraftInput,\n    ) {\n      return withCategoryWriteLock(organizationId,async()=>{\n        await assertReferences(organizationId, input);\n        return blocks.create(organizationId, input);\n      });\n    },',
    "locked category check and block creation");
  s=change(s,
    '    async duplicate(\n      organizationId: string,\n      blockId: string,\n      input: DuplicateTrainingBlockInput = {},\n    ) {\n      const source = await blocks.findCurrent(organizationId, blockId);',
    '    async duplicate(\n      organizationId: string,\n      blockId: string,\n      input: DuplicateTrainingBlockInput = {},\n    ) {\n      return withCategoryWriteLock(organizationId,async()=>{\n      const source = await blocks.findCurrent(organizationId, blockId);',
    "locked duplicate start");
  s=change(s,
    '      return blocks.duplicate(organizationId, blockId, input);\n    },',
    '      return blocks.duplicate(organizationId, blockId, input);\n      });\n    },',
    "locked duplicate end");
  s=change(s,
    '    async update(\n      organizationId: string,\n      blockId: string,\n      expectedRevision: number,\n      input: UpdateTrainingBlockDraftInput,\n    ) {\n      const exists = await assertUpdatePrecondition(',
    '    async update(\n      organizationId: string,\n      blockId: string,\n      expectedRevision: number,\n      input: UpdateTrainingBlockDraftInput,\n    ) {\n      return withCategoryWriteLock(organizationId,async()=>{\n      const exists = await assertUpdatePrecondition(',
    "locked update start");
  s=change(s,
    '      if (!exists) return undefined;\n      await assertReferences(organizationId, input);\n      return blocks.update(',
    '      if (!exists) return undefined;\n      const previous=await blocks.findCurrent(organizationId,blockId);\n      await assertReferences(organizationId, input,previous?.revision.category??null);\n      return blocks.update(',
    "retain exact old category only");
  s=change(s,
    '        input,\n      );\n    },\n    deactivate(',
    '        input,\n      );\n      });\n    },\n    deactivate(',
    "locked update end");
  return s;
}
export function patchT54PostgresWiring(source){
  return change(source,
    '      exerciseCatalog: new PostgresExerciseCatalogRepository(applicationSql),\n      ...(verifiedBlockUsageMode',
    '      exerciseCatalog: new PostgresExerciseCatalogRepository(applicationSql),\n      vocabulary: exerciseCatalogOptions,\n      ...(verifiedBlockUsageMode',
    "connect option advisory lock to all block writes");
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


/**
 * T54 Stage alone has an explicitly approved DELETE grant on the option table.
 * The signed T29/52 70-table guard still DENIES DELETE. Leaving that guard
 * unchanged makes EVERY protected Stage API return HTTP 500 at startup.
 *
 * Patch only the disposable, independently reconstructed Stage source.
 * Production keeps its old, strict non-DELETE admission until a separate GO.
 * Both paths continue to reject TRUNCATE and keep all other guard checks.
 */
export function patchT54StageDeleteReadiness(source,name){
  const legacy="AND NOT has_table_privilege(current_user,'public.ulc_linz_exercise_option','DELETE,TRUNCATE')";
  if(name==="exercise-catalog-protected-runtime-readiness.ts" ||
     name==="training-block-verified-runtime-readiness.ts"){
    const preview=name.startsWith("exercise-catalog-")
      ? 'return assertProtectedCatalogReadiness(applicationSql, "preview");'
      : 'return assertVerifiedBlockUsageReadiness(applicationSql, "preview");';
    if(!source.includes(preview) ||
       !source.includes("row?.public_tables === 70 && row?.t29_option_schema_ready === true"))
      stop("Stage-only 70-table guard missing: "+name);
    return change(source,legacy,
      "AND has_table_privilege(current_user,'public.ulc_linz_exercise_option','DELETE')\n"+
      "            AND NOT has_table_privilege(current_user,'public.ulc_linz_exercise_option','TRUNCATE')",
      "T54 Stage-only DELETE privilege, never TRUNCATE: "+name);
  }
  if(name==="training-documentation-production-readiness.ts"){
    if(!source.includes('row?.database_name !== "appbasis_ulc_linz_preview"')||
       !source.includes('row?.principal_name !== "appbasis_ulc_linz_preview_application"')||
       !source.includes("row?.public_tables === 70 && row?.t29_option_schema_ready === true"))
      stop("Stage-only documentation guard missing");
    return change(source,
      '"'+"  "+legacy+'",',
      '"  AND has_table_privilege(current_user,\'public.ulc_linz_exercise_option\',\'DELETE\')",\n'+
      '        "  AND NOT has_table_privilege(current_user,\'public.ulc_linz_exercise_option\',\'TRUNCATE\')",',
      "T54 Stage-only documentation DELETE privilege, never TRUNCATE");
  }
  stop("unknown Stage readiness guard "+name);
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
        // Historical T29 source is the original reviewed Git blob, NOT the
        // evolving canonical options file. Never let a new main revision
        // modify the SHA-bound T54 Stage/Production replay.
        const pinnedId=name==="exercise-catalog-options.ts"
          ?"097ef138b0b428343e56e0f425e4f4bd77ff7a33"
          :"944a49524710bc98e47e8b7f19cbabd5b3d1c275";
        const pinned=spawnSync("git",["cat-file","blob",pinnedId],
          {encoding:null,maxBuffer:4*1024*1024});
        if(pinned.error||pinned.status!==0||!Buffer.isBuffer(pinned.stdout))
          stop("historical T29 option Git blob unavailable "+name);
        const bytes=pinned.stdout;
        const actual=createHash("sha1")
          .update("blob "+bytes.length+"\\0").update(bytes).digest("hex");
        if(actual!==pinnedId||!old.equals(bytes))
          stop("T29 signed option baseline drift "+name);
        await writeFile(join(root,relative),await readFile(OVERLAY+name));
      }
      for(const [name,patch] of [
        ["exercise-catalog-service.ts",patchT54CatalogService],
        ["exercise-catalog-ui.ts",patchT54CatalogUi],
        ["exercise-catalog-runtime.ts",patchT54CatalogRuntime],
        ["exercise-catalog-single-sheet.ts",patchT54SingleSheet],
        ["training-blocks-service.ts",patchT54TrainingBlocksService],
        ["training-blocks-ui.ts",patchT54TrainingBlocksUi],
        ["postgres.ts",patchT54PostgresWiring],
      ]){
        const dest=join(root,ROOT+name);
        await writeFile(dest,patch(await readFile(dest,"utf8")),{encoding:"utf8"});
      }
    }
    // The historical T19 Stage-only and T29 70-table guards must be retained.
    // Apply T54's additional DELETE requirement only to isolated Stage, never
    // to the independently reconstructed production candidate.
    for(const name of [
      "exercise-catalog-protected-runtime-readiness.ts",
      "training-block-verified-runtime-readiness.ts",
      "training-documentation-production-readiness.ts",
    ]){
      const target=join(base.stageRoot,ROOT+name);
      await writeFile(target,patchT54StageDeleteReadiness(
        await readFile(target,"utf8"),name),{encoding:"utf8"});
    }
    // Do NOT reuse the signed T52 digest after changing Worker files.
    // Bind both independently reconstructed full app trees plus each modified
    // file into a fresh immutable T54 candidate identity for future attestation.
    const changed=[
      "exercise-catalog-options.ts","exercise-catalog-options-ui.ts",
      "exercise-catalog-service.ts","exercise-catalog-ui.ts",
      "exercise-catalog-runtime.ts",
      "exercise-catalog-single-sheet.ts","training-blocks-service.ts",
      "training-blocks-ui.ts","postgres.ts",
      // Security-admission bytes are part of the signed candidate identity.
      "exercise-catalog-protected-runtime-readiness.ts",
      "training-block-verified-runtime-readiness.ts",
      "training-documentation-production-readiness.ts",
    ];
    const hash=createHash("sha256").update("t54-stage-prod-option-lifecycle-v2-guard-fix\0")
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
