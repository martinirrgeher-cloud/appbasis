/** T42: Stage-only, no backend changes. Keep the T39 source and all validation strict.
 *  Makes exact import-preview failures visible without leaking untrusted server data.
 */
import {createHash} from "node:crypto";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";

const UI="apps/ulc-linz/worker/exercise-catalog-ui.ts";
const SIGNED_T29_UI="2674ef507fa13c5ab66dbedcf6a84e2ee5bfec60";
const blob=s=>{const b=Buffer.from(s,"utf8");return createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");};
function requireExact(source,from,to){
  if(source.split(from).length!==2)throw Error("T42 STOP: import UI patch anchor differs from signed T29");
  return source.replace(from,to);
}
export function patchT42ImportPreviewUi(source){
  if(blob(source)!==SIGNED_T29_UI)throw Error("T42 STOP: signed T29 exercise-catalog-ui.ts drift");
  const parsed=[
    "    // T42_STAGE_IMPORT_PREVIEW_DIAGNOSTICS_V1",
    "    const payload = await response.json().catch(() => {",
    "      const problem = new Error(\"IMPORT_RESPONSE_NOT_JSON\");",
    "      problem.status = response.status;",
    "      problem.code = \"IMPORT_RESPONSE_NOT_JSON\";",
    "      throw problem;",
    "    });",
    "    if (!response.ok) {",
    "      const problem = new Error(\"IMPORT_PREVIEW_SERVER_ERROR\");",
    "      problem.status = response.status;",
    "      problem.code = typeof payload?.error?.code === \"string\" ? payload.error.code : \"IMPORT_PREVIEW_SERVER_ERROR\";",
    "      // Only pre-existing, reviewed import validation messages may be shown.",
    "      problem.safeMessage = [\"INVALID_XLSX\",\"INVALID_EXCHANGE_CONTRACT\",\"IMPORT_ROW_LIMIT_EXCEEDED\"].includes(problem.code) &&",
    "        typeof payload?.error?.message === \"string\" && payload.error.message.length <= 280 &&",
    "        [...payload.error.message].every(character => character.charCodeAt(0) >= 32 && character.charCodeAt(0) !== 127) ? payload.error.message : null;",
    "      throw problem;",
    "    }",
    "    if (!isExerciseCatalogImportPreview(payload?.preview) ||",
    "        !isExerciseCatalogImportApplyEnvelope(payload?.apply)) {",
    "      const problem = new Error(\"INVALID_IMPORT_PREVIEW_CONTRACT\");",
    "      problem.code = \"INVALID_IMPORT_PREVIEW_CONTRACT\";",
    "      throw problem;",
    "    }"
  ].join("\n");
  const original=[
    "    const payload = await response.json().catch(() => null);",
    "    if (!response.ok) {",
    "      const error = new Error(payload?.error?.code || \"IMPORT_PREVIEW_FAILED\");",
    "      error.status = response.status;",
    "      error.code = payload?.error?.code;",
    "      throw error;",
    "    }",
    "    if (",
    "      !isExerciseCatalogImportPreview(payload?.preview) ||",
    "      !isExerciseCatalogImportApplyEnvelope(payload?.apply)",
    "    ) {",
    "      throw new Error(\"INVALID_IMPORT_PREVIEW_CONTRACT\");",
    "    }"
  ].join("\n");
  source=requireExact(source,original,parsed);
  const oldCatch=[
    "    const message =",
    "      error?.status === 403",
    "        ? \"Für den Import fehlt die Bearbeitungsberechtigung.\"",
    "        : error?.status === 413 || error?.code === \"IMPORT_FILE_TOO_LARGE\"",
    "          ? \"Die Importdatei darf höchstens 5 MB groß sein.\"",
    "          : error?.code === \"IMPORT_ROW_LIMIT_EXCEEDED\"",
    "            ? \"Die Importdatei enthält mehr als 1.000 Übungen.\"",
    "            : \"Die XLSX-/Excel-XML-Datei konnte nicht als Importvorschau gelesen werden.\";"
  ].join("\n");
  const newCatch=[
    "    const message =",
    "      error?.status === 401 ? \"Deine Anmeldung ist abgelaufen. Bitte erneut anmelden.\"",
    "      : error?.status === 403 ? \"Für den Import fehlt die Bearbeitungsberechtigung.\"",
    "      : error?.status === 413 || error?.code === \"IMPORT_FILE_TOO_LARGE\" ? \"Die Importdatei darf höchstens 5 MB groß sein.\"",
    "      : error?.code === \"IMPORT_ROW_LIMIT_EXCEEDED\" ? \"Die Importdatei enthält mehr als 1.000 Übungen.\"",
    "      : error?.code === \"INVALID_XLSX\" || error?.code === \"INVALID_EXCHANGE_CONTRACT\"",
    "        ? (error.safeMessage || \"Die Importdatei erfüllt nicht den erwarteten Übungskatalog-Vertrag.\")",
    "      : error?.code === \"INVALID_IMPORT_PREVIEW_CONTRACT\" ? \"Die Datei wurde beantwortet, aber die Importvorschau entspricht nicht dem erwarteten Datenformat (CLIENT_CONTRACT). Es wurde nichts gespeichert.\"",
    "      : error?.status === 415 ? \"Der Server akzeptiert dieses Dateiformat nicht.\"",
    "      : error?.status >= 500 ? \"Der Importserver meldet einen technischen Fehler (SERVER_5XX). Es wurde nichts gespeichert.\"",
    "      : error?.code === \"IMPORT_RESPONSE_NOT_JSON\" ? \"Die Serverantwort war kein gültiges JSON (CLIENT_JSON). Es wurde nichts gespeichert.\"",
    "      : error?.status ? \"Importvorschau abgebrochen (HTTP \" + String(error.status) + \"). Es wurde nichts gespeichert.\"",
    "      : \"Die Importvorschau konnte nicht dargestellt werden (CLIENT_RENDER). Es wurde nichts gespeichert.\";"
  ].join("\n");
  source=requireExact(source,oldCatch,newCatch);
  if(!source.includes("isExerciseCatalogImportPreview(payload?.preview)")||!source.includes("isExerciseCatalogImportApplyEnvelope(payload?.apply)"))
    throw Error("T42 STOP: import preview validation missing");
  return source;
}
export async function applyT42StageImportUi({stageRoot,productionRoot}){
  if(!stageRoot?.endsWith("/preview")||!productionRoot?.endsWith("/production"))
    throw Error("T42 STOP: not T38 owned Stage/Production worktrees");
  const stage=join(stageRoot,UI),prod=join(productionRoot,UI);
  const before=await readFile(stage,"utf8"),prodBefore=await readFile(prod,"utf8");
  if(before!==prodBefore)throw Error("T42 STOP: T38 Stage baseline differs from Production for this UI");
  const after=patchT42ImportPreviewUi(before);
  await writeFile(stage,after,{mode:0o644});
  if(await readFile(stage,"utf8")!==after||await readFile(prod,"utf8")!==prodBefore)
    throw Error("T42 STOP: Stage-only readback or Production immutability failed");
  return Object.freeze({stageOnly:true,changedUiFiles:1,providerWrites:0,databaseWrites:0,productionUntouched:true});
}
