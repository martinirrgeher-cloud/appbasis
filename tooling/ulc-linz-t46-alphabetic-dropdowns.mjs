/**
 * T46: the single alphabetical rule for named ULC Linz dropdowns.
 * Source-only: it overlays the exact live-signed T45 Worker in isolated
 * Stage and Production worktrees, preserving users, DB, rights and secrets.
 */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {
  assembleT45CatalogImportRepair,cleanupT45CatalogImportRepair,
} from "./ulc-linz-t45-catalog-import-repair.mjs";

export function t46OrderUlcLabelOptions(input) {
  const values=Array.from(input);
  const pinned=[];
  while(values.length && (values[0].value===""||values[0].value==="all")) {
    pinned.push(values.shift());
  }
  const action=values.filter(x=>x.value==="__new__");
  const named=values.filter(x=>x.value!=="__new__");
  named.sort((a,b)=>
    String(a.textContent||"").trim().localeCompare(
      String(b.textContent||"").trim(),"de-AT",{sensitivity:"base",numeric:true}
    )||String(a.value).localeCompare(String(b.value),"de-AT")
  );
  return [...pinned,...named,...action];
}

const T46_RUNTIME=[
  "/* T46_ALPHABETISCHE_DROPDOWNS_V1 */",
  t46OrderUlcLabelOptions.toString(),
  "\nfunction t46NamedDropdownMaySort(select) {\n  if (!select || select.tagName !== \"SELECT\" || select.dataset.ulcOrder === \"preserve\") return false;\n  const name = String(select.id || \"\") + \"-\" + String(select.name || \"\");\n  if (/(?:^|[-_])(date|datum|week|woche|time|zeit|month|monat|year|jahr|hour|stunde|minute|weekday|wochentag|revision|version)(?:$|[-_])/i.test(name)) return false;\n  const values = Array.from(select.options || []).filter(function (option) {\n    return option.value !== \"\" && option.value !== \"all\" && option.value !== \"__new__\";\n  });\n  if (values.length < 2) return false;\n  if (values.every(function (option) {\n    return /^(?:[0-9]{4}-[0-9]{2}-[0-9]{2}|[0-9]{1,2}:[0-9]{2}|[0-9]+)$/.test(option.value);\n  })) return false;\n  return true;\n}\nfunction t46AlphabetizeNativeSelect(select) {\n  if (!t46NamedDropdownMaySort(select)) return;\n  const groups = Array.from(select.children).filter(function (child) {\n    return child.tagName === \"OPTGROUP\";\n  });\n  const targets = groups.length ? groups : [select];\n  for (const target of targets) {\n    const current = Array.from(target.children).filter(function (child) {\n      return child.tagName === \"OPTION\";\n    });\n    if (current.length < 2) continue;\n    const sorted = t46OrderUlcLabelOptions(current);\n    if (current.every(function (option, index) { return sorted[index] === option; })) continue;\n    const selected = Array.from(select.selectedOptions || []);\n    for (const option of sorted) target.append(option);\n    if (select.multiple) {\n      for (const option of select.options) option.selected = selected.includes(option);\n    } else if (selected.length && select.contains(selected[0])) {\n      selected[0].selected = true;\n    }\n  }\n}\nfunction t46CollectDropdowns(node, set) {\n  if (!node || node.nodeType !== 1) return;\n  if (node.tagName === \"SELECT\") set.add(node);\n  if (typeof node.closest === \"function\") {\n    const select = node.closest(\"select\");\n    if (select) set.add(select);\n  }\n  if (typeof node.querySelectorAll === \"function\") {\n    for (const select of node.querySelectorAll(\"select\")) set.add(select);\n  }\n}\nif (typeof MutationObserver !== \"undefined\" && document.body) {\n  const t46DropdownObserver = new MutationObserver(function (changes) {\n    const selects = new Set();\n    for (const change of changes) {\n      t46CollectDropdowns(change.target, selects);\n      for (const node of change.addedNodes) t46CollectDropdowns(node, selects);\n    }\n    for (const select of selects) t46AlphabetizeNativeSelect(select);\n  });\n  t46DropdownObserver.observe(document.body, { childList: true, subtree: true });\n  for (const select of document.querySelectorAll(\"select\")) t46AlphabetizeNativeSelect(select);\n}\n",
].join("\n");
export const T46_BROWSER_SCRIPT=T46_RUNTIME;

const UI="apps/ulc-linz/worker/ui.ts";
const ANCHOR='export const ULC_LINZ_APP_SCRIPT = '+
  String.fromCharCode(96)+'const SETTINGS_KEY = "ulc-linz.countdown.settings.v1";';
const ensure=(value,message)=>{if(!value)throw Error("T46 SOURCE STOP: "+message);};

export async function assembleT46AlphabeticDropdowns({keepBuild=false}={}){
  ensure(typeof keepBuild==="boolean","invalid keepBuild argument");
  ensure(!T46_RUNTIME.includes(String.fromCharCode(96))&&
    !T46_RUNTIME.includes("$"+"{"),
    "runtime cannot contain template-literal delimiters or substitution");
  let source,retained=false;
  try {
    source=await assembleT45CatalogImportRepair({keepBuild:true});
    ensure(source.featureId==="ulc-t45-catalog-import-repair"&&
      source.databaseMigrations===0&&source.providerWrites===0&&
      source.deployApproved===false&&source.requires70TableSchema===true&&
      source.stageAndProductionImportPreviewContract==="v3",
      "signed T45 base is not the expected protected 70-table Worker");
    const pathFor=root=>join(root,UI);
    for(const root of [source.stageRoot,source.productionRoot]) {
      const file=pathFor(root);
      const original=await readFile(file,"utf8");
      ensure(original.split(ANCHOR).length===2 &&
        !original.includes("T46_ALPHABETISCHE_DROPDOWNS_V1"),
        "signed UI no longer matches the known insertion anchor");
      const updated=original.replace(ANCHOR,ANCHOR+"\n"+T46_RUNTIME+"\n");
      await writeFile(file,updated,{mode:0o644});
      assert.equal(await readFile(file,"utf8"),updated);
      const catalog=await readFile(join(root,"apps/ulc-linz/worker/exercise-catalog-ui.ts"),"utf8");
      const manager=await readFile(join(root,"apps/ulc-linz/worker/exercise-catalog-options-ui.ts"),"utf8");
      ensure(updated.includes("ULC_EXERCISE_CATALOG_SCRIPT")&&
        catalog.includes("T42_STAGE_IMPORT_PREVIEW_DIAGNOSTICS_V1")&&
        catalog.includes("appbasis.exercise-catalog.exchange/v3")&&
        catalog.includes("isExerciseCatalogImportApplyEnvelope(payload?.apply)")&&
        manager.includes("data-exercise-options-source"),
        "existing T45 signed v3 catalog and option-manager files must remain");
    }
    const proof=Object.freeze({
      featureId:"ulc-t46-alphabetical-named-dropdowns",
      baseFeatureId:source.featureId,
      alphabeticLocale:"de-AT",
      appliesTo:"ULC native selects across catalog, masterdata, attendance, plans and blocks",
      preserves:"selected values, placeholders, add-new action, time and date ordering",
      changedUiFilesPerTarget:1,
      changedDatabaseTables:0,databaseMigrations:0,providerWrites:0,
      deployApproved:false,requires70TableSchema:true,
      separateStageGoRequired:true,separateProductionGoRequired:true,
    });
    retained=keepBuild;
    return keepBuild?{...source,...proof}:proof;
  }finally {
    if(source&&!retained)await cleanupT45CatalogImportRepair(source);
  }
}
export async function cleanupT46AlphabeticDropdowns(source){
  await cleanupT45CatalogImportRepair(source);
}
if(process.argv[1]&&import.meta.url===new URL("file://"+process.argv[1]).href){
  process.stdout.write(JSON.stringify(await assembleT46AlphabeticDropdowns())+"\n");
}
