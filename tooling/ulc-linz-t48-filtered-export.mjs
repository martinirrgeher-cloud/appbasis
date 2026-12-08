/**
 * T48: only filtered catalog rows in human-editable XLSX.
 * Read-only auth-scoped POST; no data write, SQL migration or provider effect.
 * The full vocabulary and similar-exercise name list remain available as
 * hidden Excel dropdown sources to keep the returned subset re-importable.
 */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {
  assembleT47CatalogFilters,cleanupT47CatalogFilters,
} from "./ulc-linz-t47-catalog-filters.mjs";

export function t48ValidateVisibleExportSelection(body,authorizedIds){
  if(body===null||typeof body!=="object"||Array.isArray(body)||
    Object.keys(body).length!==1||
    !Object.prototype.hasOwnProperty.call(body,"itemIds")||
    !Array.isArray(body.itemIds))
    throw Error("T48 INVALID EXPORT SELECTION");
  const values=body.itemIds;
  if(values.length<1||values.length>4000||
    !values.every(id=>typeof id==="string"&&id.length>0&&id.length<=128)||
    new Set(values).size!==values.length)
    throw Error("T48 INVALID EXPORT IDS");
  const allowed=new Set(authorizedIds);
  if(!values.every(id=>allowed.has(id)))
    throw Error("T48 ID NOT IN AUTHORIZED CATALOG");
  return values;
}
export const T48_SERVER_VALIDATOR="function t48ValidateVisibleExportSelection(\n  body: unknown, authorizedIds: readonly string[],\n): readonly string[] {\n  if (body===null||typeof body!==\"object\"||Array.isArray(body)||\n      Object.keys(body).length!==1||\n      !Object.prototype.hasOwnProperty.call(body,\"itemIds\")||\n      !Array.isArray((body as {itemIds?: unknown}).itemIds))\n    throw Error(\"T48 INVALID EXPORT SELECTION\");\n  const values=(body as {itemIds:unknown[]}).itemIds;\n  if (values.length<1||values.length>4000||\n      !values.every(id=>typeof id===\"string\"&&id.length>0&&id.length<=128)||\n      new Set(values).size!==values.length)\n    throw Error(\"T48 INVALID EXPORT IDS\");\n  const allowed=new Set(authorizedIds);\n  if (!values.every(id=>allowed.has(id as string)))\n    throw Error(\"T48 ID NOT IN AUTHORIZED CATALOG\");\n  return values as string[];\n}";
function exactly(text,before,after,description){
  if(text.split(before).length!==2)throw Error("T48 SOURCE STOP: "+description);
  return text.replace(before,after);
}
export function patchT48CatalogUi(input){
  let s=input;
  if(s.includes("T48_FILTERED_XLSX_EXPORT_V1")||
    !s.includes("T47_CATALOG_DEPENDENT_FILTERS_V1")||
    !s.includes("T42_STAGE_IMPORT_PREVIEW_DIAGNOSTICS_V1"))
    throw Error("T48 SOURCE STOP: unexpected T45/T47 catalog UI");
  s=exactly(s,
    "async function downloadExerciseCatalogWorkbook(path, filename, successMessage) {",
    "/* T48_FILTERED_XLSX_EXPORT_V1 */\nasync function downloadExerciseCatalogWorkbook(path, filename, successMessage, itemIds = null) {",
    "download function signature");
  s=exactly(s,
    '    const response = await fetch(path, {\n      method: "GET",\n      headers: {\n        accept: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",\n      },\n    });',
    '    const filtered = Array.isArray(itemIds);\n    const response = await fetch(path, {\n      method: filtered ? "POST" : "GET",\n      headers: {\n        accept: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",\n        ...(filtered ? { "content-type": "application/json" } : {}),\n      },\n      ...(filtered ? { body: JSON.stringify({itemIds}) } : {}),\n    });',
    "GET template unchanged; filtered export uses read-only POST");
  s=exactly(s,
    'elements.exerciseCatalogExport?.addEventListener("click", () => {\n  void downloadExerciseCatalogWorkbook(\n    "/api/modules/exercise-catalog/export.xlsx",\n    "ulc-uebungskatalog-export.xlsx",\n    "Übungskatalog wurde exportiert.",\n  );\n});',
    'elements.exerciseCatalogExport?.addEventListener("click", () => {\n  if (!exerciseCatalogReady || exerciseCatalogBusy) return;\n  const visible = exerciseCatalogFilteredItems();\n  if (visible.length === 0) {\n    showMessage(elements.exerciseCatalogMessage, "Keine Übungen entsprechen der aktuellen Suche und den Filtern.");\n    return;\n  }\n  void downloadExerciseCatalogWorkbook(\n    "/api/modules/exercise-catalog/export.xlsx",\n    "ulc-uebungskatalog-export.xlsx",\n    String(visible.length) + " gefilterte Übungen wurden exportiert.",\n    visible.map(item => item.id),\n  );\n});',
    "send exact search + all active filter result IDs");
  return s;
}
export function patchT48CatalogRouter(input){
  let s=input;
  if(s.includes("T48_FILTERED_XLSX_EXPORT_V1")||
    !s.includes("createUlcExerciseCatalogSingleSheetWorkbook"))
    throw Error("T48 SOURCE STOP: unsigned router");
  s=exactly(s,
    "async function exerciseCatalogWorkbookResponse(",
    T48_SERVER_VALIDATOR+"\nasync function exerciseCatalogWorkbookResponse(",
    "inject typed authorization-scope validator");
  s=exactly(s,
    '  if (request.method !== "GET") {\n    return methodNotAllowedFor("GET", "exercise catalog workbook");\n  }',
    '  /* T48_FILTERED_XLSX_EXPORT_V1 */\n  if (request.method !== "GET" && (mode === "template" || request.method !== "POST")) {\n    return methodNotAllowedFor(mode === "template" ? "GET" : "GET, POST", "exercise catalog workbook");\n  }',
    "keep legacy GET + template GET; allow only export POST");
  s=exactly(s,
    '  const catalog = await runtime.exerciseCatalog.list(\n    access.organizationId,\n    access.actorPrincipalId,\n  );\n  const workbook = createUlcExerciseCatalogSingleSheetWorkbook(catalog, mode);',
    '  let selectedBody: unknown;\n  if (request.method === "POST") {\n    const contentType = (request.headers.get("content-type") ?? "").split(";",1)[0]!.trim().toLowerCase();\n    if (contentType !== "application/json") return invalidExerciseCatalogInput();\n    try {\n      const bytes = await readRequestBytesLimited(request, 300000);\n      selectedBody = JSON.parse(new TextDecoder().decode(bytes)) as unknown;\n    } catch { return invalidExerciseCatalogInput(); }\n  }\n  const catalog = await runtime.exerciseCatalog.list(\n    access.organizationId,\n    access.actorPrincipalId,\n  );\n  let selectedIds: readonly string[] | undefined;\n  if (request.method === "POST") {\n    try {\n      selectedIds = t48ValidateVisibleExportSelection(\n        selectedBody,catalog.items.map(item=>item.id)\n      );\n    } catch { return invalidExerciseCatalogInput(); }\n  }\n  const workbook = createUlcExerciseCatalogSingleSheetWorkbook(catalog, mode, selectedIds);',
    "validate post-body IDs against actual authorized organization catalog");
  return s;
}
export function patchT48SingleSheetWorkbook(input){
  let s=input;
  if(s.includes("T48_FILTERED_XLSX_EXPORT_V1")||
    !s.includes("createUlcExerciseCatalogSingleSheetWorkbook"))
    throw Error("T48 SOURCE STOP: unsigned xlsx writer");
  s=exactly(s,
    "export function createUlcExerciseCatalogSingleSheetWorkbook(\n  catalog:UlcExerciseCatalogOverview,mode:Mode,\n):Uint8Array{",
    "/* T48_FILTERED_XLSX_EXPORT_V1 */\nexport function createUlcExerciseCatalogSingleSheetWorkbook(\n  catalog:UlcExerciseCatalogOverview,mode:Mode,\n  selectedItemIds?:readonly string[],\n):Uint8Array{",
    "optional filtered identifiers");
  s=exactly(s,
    '  if(mode==="export"){\n    ensureUniqueLabels(catalog.items.map(x=>x.name),"Übungsname");\n    for(const item of [...catalog.items].sort((a,b)=>a.name.localeCompare(b.name,"de")))\n      rows.push(valuesFor(item,catalog,counts));\n  }',
    '  if(mode==="export"){\n    ensureUniqueLabels(catalog.items.map(x=>x.name),"Übungsname");\n    // Full catalog stays in scope for similar names and hidden XLSX dropdowns;\n    // the visible exercise table contains only the requested filtered rows.\n    const visible = selectedItemIds ? new Set(selectedItemIds) : null;\n    if(visible && (visible.size !== selectedItemIds!.length ||\n      !selectedItemIds!.every(id=>catalog.items.some(item=>item.id===id))))\n      throw Error("T48 INVALID EXPORT SELECTION");\n    for(const item of [...catalog.items].filter(item=>!visible||visible.has(item.id))\n      .sort((a,b)=>a.name.localeCompare(b.name,"de")))\n      rows.push(valuesFor(item,catalog,counts));\n  }',
    "selected visible exercise rows and full reference vocabulary");
  return s;
}

const ROOT="apps/ulc-linz/worker/";
const PATHS={
  ui:ROOT+"exercise-catalog-ui.ts",
  router:ROOT+"index.ts",
  xlsx:ROOT+"exercise-catalog-single-sheet.ts",
};
export async function assembleT48FilteredCatalogExport({keepBuild=false}={}){
  if(typeof keepBuild!=="boolean")throw Error("T48 SOURCE STOP: invalid option");
  let source,retained=false;
  try {
    source=await assembleT47CatalogFilters({keepBuild:true});
    if(source.featureId!=="ulc-t47-dependent-subcategory-and-material-filters"||
      source.requires70TableSchema!==true||
      source.databaseMigrations!==0||source.providerWrites!==0||
      source.deployApproved!==false)
      throw Error("T48 SOURCE STOP: signed T47 source expected");
    let previous=null;
    for(const root of [source.stageRoot,source.productionRoot]){
      const transformed={};
      for(const [key,path] of Object.entries(PATHS)){
        const before=await readFile(join(root,path),"utf8");
        const after=key==="ui"?patchT48CatalogUi(before)
          :key==="router"?patchT48CatalogRouter(before)
          :patchT48SingleSheetWorkbook(before);
        await writeFile(join(root,path),after,{mode:0o644});
        assert.equal(await readFile(join(root,path),"utf8"),after);
        transformed[key]=after;
      }
      if(previous){
        for(const key of Object.keys(PATHS))
          assert.equal(previous[key],transformed[key],"T48 Stage/Prod drift: "+key);
      }
      previous=transformed;
    }
    const proof=Object.freeze({
      featureId:"ulc-t48-filtered-catalog-export",
      baseFeatureId:source.featureId,
      input:"visible exercise IDs from full client search and filters",
      method:"authorized read-only POST with bounded selection",
      format:"same single-sheet editable XLSX and full helper vocabularies",
      preserves:"T45 v3 XLSX import, T46 alphabetic menus, T47 dependent filters",
      modifiedSourceFilesPerTarget:3,
      databaseMigrations:0,providerWrites:0,deployApproved:false,
      requires70TableSchema:true,
      separateStageGoRequired:true,separateProductionGoRequired:true,
    });
    retained=keepBuild;
    return keepBuild?{...source,...proof}:proof;
  }finally {
    if(source&&!retained)await cleanupT47CatalogFilters(source);
  }
}
export async function cleanupT48FilteredCatalogExport(source){
  await cleanupT47CatalogFilters(source);
}
if(process.argv[1]&&import.meta.url===new URL("file://"+process.argv[1]).href){
  process.stdout.write(JSON.stringify(await assembleT48FilteredCatalogExport())+"\n");
}
