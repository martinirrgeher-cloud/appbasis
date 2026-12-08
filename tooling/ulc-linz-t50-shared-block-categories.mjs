/**
 * T50: same live, organization-scoped category vocabulary for exercises and
 * training blocks; single-row information tabs on mobile.
 *
 * Pure source overlay, applied AFTER signed T48 stage+production reconstruction.
 * No SQL changes, provider writes, right changes or deployment.
 */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {
  assembleT48FilteredCatalogExport,cleanupT48FilteredCatalogExport,
} from "./ulc-linz-t48-filtered-export.mjs";

const ROOT="apps/ulc-linz/worker/";
const BLOCKS=ROOT+"training-blocks-ui.ts";
const CATALOG=ROOT+"exercise-catalog-ui.ts";
const ROUTER=ROOT+"index.ts";

function once(input,from,to,what) {
  if (input.split(from).length!==2)
    throw Error("T50 SOURCE STOP: missing or ambiguous "+what);
  return input.replace(from,to);
}
function exactCount(input,from,count,what) {
  if(input.split(from).length!==count+1)
    throw Error("T50 SOURCE STOP: unexpected "+what);
  return input;
}
export function t50ResolveCreatedCategoryKey(response) {
  const created=response?.option;
  const options=response?.options;
  if(created?.kind!=="category" || created.isActive!==true ||
     typeof created.key!=="string" || !created.key ||
     !Array.isArray(options) || !options.some(option=>
       option?.kind==="category" && option.isActive===true &&
       option.key===created.key))
    throw Error("SHARED_BLOCK_CATEGORY_NOT_RETURNED");
  return created.key;
}
export function patchT50TrainingBlocksUi(input) {
  let s=input;
  if(s.includes("T50_SHARED_BLOCK_CATEGORIES_V1") ||
    !s.includes("function renderTrainingBlockCategoryEditor()") ||
    !s.includes("async function saveTrainingBlock()") ||
    !s.includes("function renderTrainingBlockExerciseInfo()"))
    throw Error("T50 SOURCE STOP: signed block UI unavailable");
  s=exactCount(s,"for (const category of EXERCISE_CATEGORIES)",2,
    "historical static category lists")
    .replaceAll("for (const category of EXERCISE_CATEGORIES)",
      "for (const category of exerciseCatalogCategories())");
  s=exactCount(s,"EXERCISE_CATEGORIES.some((category) => category.key === value)",2,
    "historical legacy category guards")
    .replaceAll("EXERCISE_CATEGORIES.some((category) => category.key === value)",
      "exerciseCatalogCategories().some((category) => category.key === value)");
  s=once(s,
    "  create.textContent = \"＋ Neue Kategorie anlegen\";",
    "  create.textContent = \"＋ Gemeinsame Kategorie anlegen\";",
    "shared category action label");
  s=once(s,
    "Neue Kategorie\n                        <input id=\"training-block-custom-category\"",
    "Neue gemeinsame Kategorie\n                        <input id=\"training-block-custom-category\"",
    "shared category field label");
  s=once(s,
    "function resetTrainingBlockFilters() {",
    [
      "/* T50_SHARED_BLOCK_CATEGORIES_V1 */",
      t50ResolveCreatedCategoryKey.toString(),
      "function refreshTrainingBlockSharedCategories() {",
      "  if (!trainingBlocksReady) return;",
      "  renderTrainingBlocks();",
      "  // Preserve typed local custom-category drafts while async vocabularies reload.",
      "  if (trainingBlockDraft && !trainingBlockSaveBusy &&",
      "      trainingBlockElements.category?.value !== \"__new__\") {",
      "    renderTrainingBlockCategoryEditor();",
      "  }",
      "}",
      "function resetTrainingBlockFilters() {",
    ].join("\n"),
    "category refresh hook");

  s=once(s,
    '    const payload = await requestJson("/api/modules/training-blocks");\n    if (generation !== trainingBlockSessionGeneration) return;',
    [
      '    const [payload,categoriesPayload] = await Promise.all([',
      '      requestJson("/api/modules/training-blocks"),',
      '      requestJson("/api/modules/training-blocks/categories"),',
      '    ]);',
      '    if (generation !== trainingBlockSessionGeneration) return;',
      '    if (!Array.isArray(categoriesPayload?.options) ||',
      '        !categoriesPayload.options.every(isExerciseCatalogOption))',
      '      throw new Error("INVALID_SHARED_TRAINING_BLOCK_CATEGORIES");',
      '    applyExerciseCatalogVocabulary(categoriesPayload.options);',
    ].join("\n"),
    "category dependency during first blocks bootstrap");
  s=once(s,
    '    const payload = await requestJson("/api/modules/training-blocks");\n    if (\n      generation !== trainingBlockSessionGeneration ||',
    [
      '    const [payload,categoriesPayload] = await Promise.all([',
      '      requestJson("/api/modules/training-blocks"),',
      '      requestJson("/api/modules/training-blocks/categories"),',
      '    ]);',
      '    if (',
      '      generation !== trainingBlockSessionGeneration ||',
    ].join("\n"),
    "category dependency during block overview refresh");
  s=once(s,
    '      requestId !== trainingBlockAudienceRequestId\n    ) return;\n    if (\n      payload?.module?.moduleId',
    [
      '      requestId !== trainingBlockAudienceRequestId',
      '    ) return;',
      '    if (!Array.isArray(categoriesPayload?.options) ||',
      '        !categoriesPayload.options.every(isExerciseCatalogOption))',
      '      throw new Error("INVALID_SHARED_TRAINING_BLOCK_CATEGORIES");',
      '    applyExerciseCatalogVocabulary(categoriesPayload.options);',
      '    if (',
      '      payload?.module?.moduleId',
    ].join("\n"),
    "safe refresh contract after matching generation");

  s=once(s,
    "  trainingBlockSaveBusy = true;\n  trainingBlockSavePending = false;\n  refreshTrainingBlockParityMetadata();",
    "  trainingBlockSaveBusy = true;\n  trainingBlockSavePending = false;\n  // Lock category controls before any awaited shared-option or block write.\n  refreshTrainingBlockEditorLock();\n  refreshTrainingBlockParityMetadata();",
    "lock category while saving to prevent lost writes");
  s=once(s,
    "  const creating = trainingBlockSelected === null;\n  let saveSucceeded = false;",
    "  const creating = trainingBlockSelected === null;\n  let blockWriteStarted = false;\n  let saveSucceeded = false;",
    "block-write uncertainty guard");
  s=once(s,
    "  try {\n    const response = trainingBlockSelected\n      ? await requestJson(",
    [
      "  try {",
      "    let resolvedPayload = payload;",
      "    if (trainingBlockElements.category?.value === \"__new__\") {",
      "      // A shared category is created with the narrow training-blocks edit",
      "      // permission, never by granting access to catalog item editing.",
      "      const label = String(payload.category || \"\").trim();",
      "      const created = await requestJson(\"/api/modules/training-blocks/categories\", {",
      "        method: \"POST\",",
      "        body: JSON.stringify({action: \"create\", kind: \"category\", label}),",
      "      });",
      "      if (!isExerciseCatalogOption(created?.option) ||",
      "          !Array.isArray(created?.options) ||",
      "          !created.options.every(isExerciseCatalogOption)) {",
      "        throw new Error(\"INVALID_SHARED_BLOCK_CATEGORY_OPTIONS\");",
      "      }",
      "      const categoryKey = t50ResolveCreatedCategoryKey(created);",
      "      resolvedPayload = {...payload,category:categoryKey};",
      "      if (trainingBlockDraft) trainingBlockDraft.category = categoryKey;",
      "      applyExerciseCatalogVocabulary(created.options);",
      "      renderTrainingBlockCategoryEditor();",
      "    }",
      "    blockWriteStarted = true;",
      "    const response = trainingBlockSelected",
      "      ? await requestJson(",
    ].join("\n"),
    "protected save entry");
  s=once(s,
    "              ...payload,\n            }),",
    "              ...resolvedPayload,\n            }),",
    "resolved update body");
  s=once(s,
    "      : await requestJson(\"/api/modules/training-blocks\", {\n          method: \"POST\",\n          body: JSON.stringify(payload),",
    "      : await requestJson(\"/api/modules/training-blocks\", {\n          method: \"POST\",\n          body: JSON.stringify(resolvedPayload),",
    "resolved create body");
  s=once(s,
    "  } catch (error) {\n    trainingBlockDirty = true;\n    if (error?.status === 409",
    "  } catch (error) {\n    trainingBlockDirty = true;\n    if (!blockWriteStarted && trainingBlockElements.category?.value === \"__new__\") {\n      setTrainingBlockSaveState(\"error\", \"Kategorie nicht gespeichert\");\n      if (trainingBlockElements.retry) trainingBlockElements.retry.hidden = false;\n      showMessage(trainingBlockElements.editorMessage,\n        error?.status === 403\n          ? \"Gemeinsame Kategorien dürfen nur mit Bearbeitungsrecht für Trainingsblöcke angelegt werden.\"\n          : \"Die gemeinsame Kategorie konnte nicht gespeichert werden. Bitte vor einem erneuten Versuch die Kategorien im Übungskatalog prüfen.\");\n    } else if (error?.status === 409",
    "shared option pre-write error");
  s=once(s,
    "      creating &&\n      !(",
    "      creating && blockWriteStarted &&\n      !(",
    "distinguish option write from block creation");
  s=once(s,
    ".training-block-info-body {",
    [
      "/* All five exercise detail sections remain in ONE visible row on phones. */",
      ".training-block-info-tabs {",
      "  display: grid;",
      "  grid-template-columns: repeat(5, minmax(0, 1fr));",
      "  gap: 3px;",
      "  min-width: 0;",
      "  overflow-x: hidden;",
      "}",
      ".training-block-info-tabs button {",
      "  min-width: 0;",
      "  white-space: nowrap;",
      "  padding-inline: 2px;",
      "  font-size: clamp(.64rem, 2.25vw, .84rem);",
      "}",
      "@media (max-width: 320px) {",
      "  .training-block-info-tabs { display: flex; overflow-x: auto; }",
      "  .training-block-info-tabs button { flex: 0 0 auto; padding-inline: 6px; }",
      "}",
      ".training-block-info-body {",
    ].join("\n"),
    "compact details tab layout");
  return s;
}
export function patchT50ExerciseCatalogUi(input) {
  let s=input;
  if(s.includes("T50_SHARED_BLOCK_CATEGORIES_V1") ||
    !s.includes("T48_FILTERED_XLSX_EXPORT_V1") ||
    !s.includes("T47_CATALOG_DEPENDENT_FILTERS_V1") ||
    !s.includes("function applyExerciseCatalogVocabulary(options)"))
    throw Error("T50 SOURCE STOP: signed dynamic catalog UI unavailable");
  s=once(s,
    "  exerciseCatalogVocabulary=options.slice();\n  if(exerciseCatalogReady){",
    "  exerciseCatalogVocabulary=options.slice();\n  refreshTrainingBlockSharedCategories();\n  if(exerciseCatalogReady){",
    "shared vocabulary updates");
  s=once(s,
    "    initializeExerciseCatalogFilters();\n    renderExerciseCatalogList();",
    "    initializeExerciseCatalogFilters();\n    renderExerciseCatalogList();\n    /* T50_SHARED_BLOCK_CATEGORIES_V1 */\n    refreshTrainingBlockSharedCategories();",
    "bootstrap loads shared category choices");
  return s;
}

export function patchT50TrainingBlocksRouter(input) {
  let s=input;
  if(s.includes("T50_SHARED_BLOCK_CATEGORIES_V1") ||
    !s.includes("async function exerciseCatalogOptionsHttpResponse(") ||
    !s.includes("async function authorizeTrainingBlocksRequest(") ||
    !s.includes("runtime.exerciseCatalogOptions"))
    throw Error("T50 SOURCE STOP: guarded 70-table options router unavailable");
  s=once(s,
    '        } else if (url.pathname === "/api/modules/training-blocks") {',
    '        } else if (url.pathname === "/api/modules/training-blocks/categories") {\n'+
    '          response = await trainingBlockSharedCategoriesResponse(request,runtime,url);\n'+
    '        } else if (url.pathname === "/api/modules/training-blocks") {',
    "narrow route before dynamic block id path");
  const handler=[
    "/* T50_SHARED_BLOCK_CATEGORIES_V1 */",
    "async function trainingBlockSharedCategoriesResponse(",
    "  request:Request,runtime:GeneratedPostgresApplicationRuntime,url:URL,",
    "):Promise<Response>{",
    "  if(request.method!==\"GET\" && request.method!==\"POST\")",
    "    return methodNotAllowedFor(\"GET, POST\",\"training-blocks shared categories\");",
    "  if([...url.searchParams.keys()].length!==0)return invalidExerciseCatalogInput();",
    "  const access=await authorizeTrainingBlocksRequest(",
    "    request,runtime,url,request.method===\"GET\"?\"view\":\"edit\");",
    "  if(access instanceof Response)return access;",
    "  if(!runtime.exerciseCatalogOptions)return Response.json(",
    "    {error:{code:\"EXERCISE_OPTIONS_UNAVAILABLE\"}},",
    "    {status:503,headers:{\"cache-control\":\"private, no-store\"}});",
    "  try {",
    "    if(request.method===\"GET\")return Response.json({",
    "      options:await runtime.exerciseCatalogOptions.list(access.organizationId),",
    "    },{headers:{\"cache-control\":\"private, no-store\"}});",
    "    if(Number(request.headers.get(\"content-length\")||\"0\")>4096)",
    "      return invalidExerciseCatalogInput();",
    "    // Only category creation is delegated. No material/parameter/subcategory",
    "    // edits, catalog item writes or broad cross-module permissions.",
    "    const body=await exerciseCatalogJsonBody(request,",
    "      [\"action\",\"kind\",\"label\"],[\"action\",\"kind\",\"label\"]);",
    "    if(body.action!==\"create\"||body.kind!==\"category\")",
    "      return invalidExerciseCatalogInput();",
    "    const option=await runtime.exerciseCatalogOptions.save(access.organizationId,body);",
    "    return Response.json({option,",
    "      options:await runtime.exerciseCatalogOptions.list(access.organizationId),",
    "    },{status:201,headers:{\"cache-control\":\"private, no-store\"}});",
    "  }catch(error){",
    "    const conflict=ulcWriteLockConflictHttpResponse(error);",
    "    if(conflict!==null)return conflict;",
    "    if(error instanceof UlcExerciseOptionConflictError)",
    "      return Response.json({error:{code:error.code}},",
    "        {status:409,headers:{\"cache-control\":\"private, no-store\"}});",
    "    if(error instanceof UlcExerciseCatalogValidationError||",
    "       error instanceof InvalidExerciseCatalogRequestError)",
    "      return invalidExerciseCatalogInput();",
    "    throw error;",
    "  }",
    "}",
    "",
  ].join("\n");
  s=once(s,"async function trainingBlocksModuleResponse(",
    handler+"async function trainingBlocksModuleResponse(",
    "read/write permission-isolated category handler");
  return s;
}

export async function assembleT50SharedBlockCategories({keepBuild=false}={}) {
  if(typeof keepBuild!=="boolean") throw Error("T50 SOURCE STOP: invalid option");
  let source,retained=false;
  try {
    source=await assembleT48FilteredCatalogExport({keepBuild:true});
    if(source.featureId!=="ulc-t48-filtered-catalog-export" ||
      source.requires70TableSchema!==true ||
      source.databaseMigrations!==0 || source.providerWrites!==0 ||
      source.deployApproved!==false)
      throw Error("T50 SOURCE STOP: signed T48 source expected");
    let previous=null;
    for(const root of [source.stageRoot,source.productionRoot]) {
      const blocksBefore=await readFile(join(root,BLOCKS),"utf8");
      const catalogBefore=await readFile(join(root,CATALOG),"utf8");
      const routerBefore=await readFile(join(root,ROUTER),"utf8");
      const blocks=patchT50TrainingBlocksUi(blocksBefore);
      const catalog=patchT50ExerciseCatalogUi(catalogBefore);
      const router=patchT50TrainingBlocksRouter(routerBefore);
      await writeFile(join(root,BLOCKS),blocks,{mode:0o644});
      await writeFile(join(root,CATALOG),catalog,{mode:0o644});
      await writeFile(join(root,ROUTER),router,{mode:0o644});
      assert.equal(await readFile(join(root,BLOCKS),"utf8"),blocks);
      assert.equal(await readFile(join(root,CATALOG),"utf8"),catalog);
      assert.equal(await readFile(join(root,ROUTER),"utf8"),router);
      if(previous){
        assert.equal(previous.blocks,blocks,"T50 Stage/Prod blocks drift");
        assert.equal(previous.catalog,catalog,"T50 Stage/Prod catalog drift");
        assert.equal(previous.router,router,"T50 Stage/Prod router drift");
      }
      previous={blocks,catalog,router};
    }
    const proof=Object.freeze({
      featureId:"ulc-t50-shared-block-categories-info-row",
      baseFeatureId:source.featureId,
      sharedVocabulary:true,legacyBlockCategoriesPreserved:true,
      customCategoryWritesToSharedOptions:true,
      fullMobileInfoTabsInOneRow:true,
      modifiedSourceFilesPerTarget:3,
      databaseMigrations:0,providerWrites:0,deployApproved:false,
      requires70TableSchema:true,
      separateStageGoRequired:true,separateProductionGoRequired:true,
    });
    retained=keepBuild;
    return keepBuild?{...source,...proof}:proof;
  }finally {
    if(source&&!retained)await cleanupT48FilteredCatalogExport(source);
  }
}
export async function cleanupT50SharedBlockCategories(source) {
  await cleanupT48FilteredCatalogExport(source);
}
if(process.argv[1] && import.meta.url===new URL("file://"+process.argv[1]).href)
  process.stdout.write(JSON.stringify(await assembleT50SharedBlockCategories())+"\n");
