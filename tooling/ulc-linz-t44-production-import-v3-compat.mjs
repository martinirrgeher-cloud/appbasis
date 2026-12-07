/**
 * T44: Production-only source compatibility fix for the T41 full catalog candidate.
 * Both inputs must be exactly the signed T29 baseline. No server, schema,
 * preview token, permissions or apply semantics are changed.
 *
 * The actual T43 Stage release already proved v3 import preview in the browser.
 * This module transfers only that one reviewed version literal to the isolated
 * 70-table Production candidate. It never writes/deploys itself.
 */
import {createHash} from "node:crypto";

export const T44_SIGNED_UI_BLOB="2674ef507fa13c5ab66dbedcf6a84e2ee5bfec60";
export const T44_SIGNED_BACKEND_BLOB="8c7dbcfd585941f648888c7342d0e4a19cd02db3";
const BEFORE='value.contractVersion !== "appbasis.exercise-catalog.exchange/v2"';
const AFTER='value.contractVersion !== "appbasis.exercise-catalog.exchange/v3"';
const gitBlob=source=>{
  const bytes=Buffer.from(source,"utf8");
  return createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex");
};
const fail=message=>{throw Error("T44 Production catalog contract STOP: "+message);};

export function patchT44ProductionImportPreviewV3(source,backendSource){
  if(typeof source!=="string"||gitBlob(source)!==T44_SIGNED_UI_BLOB)
    fail("UI is not the signed pre-T43 T29/T38 candidate");
  if(typeof backendSource!=="string"||gitBlob(backendSource)!==T44_SIGNED_BACKEND_BLOB)
    fail("Backend contract is not the exact signed T29 v3 version");
  if(!/ULC_EXERCISE_CATALOG_EXCHANGE_VERSION =\s*"appbasis\.exercise-catalog\.exchange\/v3"/.test(backendSource))
    fail("Backend does not advertise v3");
  const open=source.indexOf("function isExerciseCatalogImportPreview(");
  const close=source.indexOf("function isExerciseCatalogImportApplyEnvelope(",open);
  if(open<0||close<=open)fail("Preview and apply validators unavailable");
  const validator=source.slice(open,close);
  if(source.split(BEFORE).length!==2||source.includes(AFTER)||!validator.includes(BEFORE))
    fail("Not exactly one v2 preview validator in signed source");
  for(const anchor of [
    "value.applyAvailable !== false",
    "!Array.isArray(value.issues)",
    "value.rows.every((row)",
    "Array.isArray(row.draft.parameters)",
    "row.issues.every(isExerciseCatalogImportIssue)",
  ])if(!validator.includes(anchor))fail("Strict preview validation missing: "+anchor);
  if(!source.includes("isExerciseCatalogImportApplyEnvelope(payload?.apply)")||
    !source.includes("isExerciseCatalogImportPreview(payload?.preview)"))
    fail("Signed preview/apply gate missing");
  const result=source.replace(BEFORE,AFTER);
  if(result.slice(open,result.indexOf("function isExerciseCatalogImportApplyEnvelope(",open))!==
      validator.replace(BEFORE,AFTER))
    fail("Unexpected validator changes");
  if(result!==source.replace(BEFORE,AFTER))fail("Unexpected source modification");
  return result;
}
