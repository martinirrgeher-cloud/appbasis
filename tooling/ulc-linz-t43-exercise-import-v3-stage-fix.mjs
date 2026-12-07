/**
 * T43: exactly one Stage-only import-preview contract update.
 *
 * The current Stage backend emits exchange/v3, while the signed T29/T42
 * browser preview validator only accepts exchange/v2. Preserve all remaining
 * row, token, permission, and apply validation.
 */
import {createHash} from "node:crypto";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {applyT42StageImportUi} from "./ulc-linz-t42-import-preview-ui-fix.mjs";

const UI="apps/ulc-linz/worker/exercise-catalog-ui.ts";
const T29_SIGNED_UI_BLOB="2674ef507fa13c5ab66dbedcf6a84e2ee5bfec60";
const BASELINE_T42_MARKER="T42_STAGE_IMPORT_PREVIEW_DIAGNOSTICS_V1";
const V2='value.contractVersion !== "appbasis.exercise-catalog.exchange/v2"';
const V3='value.contractVersion !== "appbasis.exercise-catalog.exchange/v3"';
const blob=text=>{
  const b=Buffer.from(text,"utf8");
  return createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");
};
function requireExact(value,count,label){
  if(count!==1)throw new Error("T43 STOP: "+label+" does not occur exactly once ("+count+")");
  return value;
}
export function patchT43StageImportContractUi(source){
  if(!source.includes(BASELINE_T42_MARKER))throw new Error("T43 STOP: missing verified T42 diagnostics baseline");
  if(source.includes(V3))throw new Error("T43 STOP: contract already migrated");
  requireExact(source,source.split(V2).length-1,"v2 import preview contract gate");
  const original=source.slice(source.indexOf("function isExerciseCatalogImportPreview("),
    source.indexOf("function isExerciseCatalogImportApplyEnvelope("));
  if(!original.includes(V2)||
    !original.includes("value.applyAvailable !== false")||
    !original.includes("value.rows.every(")||
    !original.includes("Array.isArray(row.draft.parameters)")||
    !source.includes("isExerciseCatalogImportApplyEnvelope(payload?.apply)"))
    throw new Error("T43 STOP: import preview validation diverged");
  const after=source.replace(V2,V3);
  const updated=after.slice(after.indexOf("function isExerciseCatalogImportPreview("),
    after.indexOf("function isExerciseCatalogImportApplyEnvelope("));
  if(updated!==original.replace(V2,V3))
    throw new Error("T43 STOP: unexpected preview validator change");
  if(after.split("CLIENT_CONTRACT").length!==source.split("CLIENT_CONTRACT").length)
    throw new Error("T43 STOP: T42 diagnostics changed");
  return after;
}
export async function applyT43StageImportContractUi(owned){
  const {stageRoot,productionRoot}=owned;
  if(!stageRoot?.endsWith("/preview")||!productionRoot?.endsWith("/production"))
    throw new Error("T43 STOP: not an isolated T38 Stage/Production worktree");
  const initialStage=join(stageRoot,UI),prod=join(productionRoot,UI);
  const initial=await readFile(initialStage,"utf8");
  const initialProd=await readFile(prod,"utf8");
  if(initial!==initialProd||blob(initialProd)!==T29_SIGNED_UI_BLOB)
    throw new Error("T43 STOP: signed initial Stage/Production UI mismatch");
  const t42=await applyT42StageImportUi(owned);
  if(t42.stageOnly!==true||t42.productionUntouched!==true||
    t42.databaseWrites!==0||t42.providerWrites!==0)
    throw new Error("T43 STOP: T42 predecessor proof invalid");
  const stageAfterT42=await readFile(initialStage,"utf8");
  const stageAfterT43=patchT43StageImportContractUi(stageAfterT42);
  await writeFile(initialStage,stageAfterT43,{mode:0o644});
  if(await readFile(initialStage,"utf8")!==stageAfterT43||
    await readFile(prod,"utf8")!==initialProd||
    blob(await readFile(prod,"utf8"))!==T29_SIGNED_UI_BLOB)
    throw new Error("T43 STOP: Stage readback or Production immutability failed");
  return Object.freeze({stageOnly:true,changedUiFiles:1,providerWrites:0,databaseWrites:0,
    productionUntouched:true,serverCodeUntouched:true,previewVersion:"v3",predecessor:"T42"});
}
