/**
 * T52: versioned individual-set planning, strictly layered AFTER T51.
 * The builder is NOT referenced by the live release candidate before a
 * separately approved database migration and schema-proof gate.
 */
import assert from "node:assert/strict";
import {readFile, writeFile, mkdir} from "node:fs/promises";
import {join, dirname} from "node:path";
import {assembleT51CompactExercises,cleanupT51CompactExercises} from "./ulc-linz-t51-compact-exercises.mjs";
const PLAN="apps/ulc-linz/worker/training-plans-ui.ts";
// TP-02: only these two T52 snapshots differ from today's canonical sources.
// The historical candidate assembler is retained solely for offline regression;
// its one-shot T52/T54 deployment workflows are already retired.
const HISTORICAL_T52_ONLY=new Set([
  "apps/ulc-linz/worker/training-plans-http.ts",
  "apps/ulc-linz/worker/training-plans-service.ts",
]);
const OWNED=[
  "modules/training-plans/src/training-plan.ts",
  "modules/training-plans/src/repository.ts",
  "modules/training-plans/src/index.ts",
  "modules/training-plans/src/service.ts",
  "modules/training-plans/src/postgres-repository.ts",
  "modules/training-plans/src/in-memory-repository.ts",
  "apps/ulc-linz/worker/training-plans-http.ts",
  "apps/ulc-linz/worker/training-plans-service.ts",
  "apps/ulc-linz/worker/training-documentation-service.ts",
  "apps/ulc-linz/worker/training-documentation-http.ts",
  "apps/ulc-linz/test/training-documentation-service.test.ts",
  "modules/training-plans/test/postgres-repository.postgres.e2e.ts",
  "modules/training-plans/test/schema.test.ts",
  "modules/training-plans/test/training-plan.test.ts",
];
function once(source,oldText,newText,reason) {
  const count=source.split(oldText).length-1;
  if(count!==1)throw Error("T52 SOURCE STOP: "+reason+" ("+count+")");
  return source.replace(oldText,newText);
}
function within(source,from,to,oldText,newText,reason) {
  const start=source.indexOf(from);
  const end=source.indexOf(to,start+from.length);
  if(start<0||end<0)throw Error("T52 SOURCE STOP: missing function "+reason);
  return source.slice(0,start)+
    once(source.slice(start,end),oldText,newText,reason)+source.slice(end);
}
export function patchT52TrainingPlansUi(input) {
  let s=input;
  if(!s.includes("T51_COMPACT_EXERCISE_FIELDS_V1") ||
    s.includes("T52_INDIVIDUAL_TRAINING_SETS_V1"))
    throw Error("T52 SOURCE STOP: expected T51-only planning UI");

  s=once(s,
    "function isTrainingPlanExercise(value) {",
    [
      "/* T52_INDIVIDUAL_TRAINING_SETS_V1 */",
      "function isTrainingPlanDetailedSetRows(value) {",
      "  return Array.isArray(value) && value.length >= 1 && value.length <= 30 &&",
      "    value.every((row) => row !== null && typeof row === \"object\" &&",
      "      !Array.isArray(row) &&",
      "      (row.repetitions === null || typeof row.repetitions === \"string\") &&",
      "      (row.amount === null || typeof row.amount === \"string\") &&",
      "      (row.unit === null || typeof row.unit === \"string\") &&",
      "      (row.amount !== null || row.unit === null));",
      "}",
      "function isTrainingPlanExercise(value) {",
    ].join("\n"),
    "add read-only snapshot validator");

  s=within(s,
    "function isTrainingPlanExercise(value) {",
    "function isTrainingPlanItem(value) {",
    '    (value.unit === null || typeof value.unit === "string") &&\n    (value.comment === null || typeof value.comment === "string");',
    '    (value.unit === null || typeof value.unit === "string") &&\n    (value.setDetails === undefined || isTrainingPlanDetailedSetRows(value.setDetails)) &&\n    (value.comment === null || typeof value.comment === "string");',
    "accept only validated new snapshots while leaving legacy snapshots valid");

  s=within(s,
    "function trainingPlanCloneItem(item) {",
    "function renderTrainingPlanItems() {",
    '      unit: item.unit || "",\n      comment: item.comment || "",',
    '      unit: item.unit || "",\n      setDetails: Array.isArray(item.setDetails) ? item.setDetails.map((row) => ({...row})) : null,\n      comment: item.comment || "",',
    "preserve standalone detailed sets when opening a saved plan");
  s=within(s,
    "function trainingPlanCloneItem(item) {",
    "function renderTrainingPlanItems() {",
    '      unit: exercise.unit || "",\n      comment: exercise.comment || "",',
    '      unit: exercise.unit || "",\n      setDetails: Array.isArray(exercise.setDetails) ? exercise.setDetails.map((row) => ({...row})) : null,\n      comment: exercise.comment || "",',
    "preserve detailed sets inside blocks");

  s=within(s,
    "function trainingPlanItemCompactSummary(item) {",
    "function trainingPlanActionButtons(",
    '  const prescription = [',
    [
      "  if (Array.isArray(item.setDetails) && item.setDetails.length > 0) {",
      "    const compact = item.setDetails.slice(0, 3).map((row, index) =>",
      "      String(index + 1) + \": \" + (row.repetitions || \"–\") + \" Wdh.\" +",
      "      (row.amount ? \" × \" + row.amount + (row.unit ? \" \" + row.unit : \"\") : \"\"));",
      "    return [compact.join(\" / \") +",
      "      (item.setDetails.length > 3 ? \" / +\" + String(item.setDetails.length - 3) : \"\"),",
      "      item.comment || null].filter(Boolean).join(\" · \");",
      "  }",
      "  const prescription = [",
    ].join("\n"),
    "show real per-set summary instead of a misleading uniform weight");

  s=within(s,
    "function trainingPlanExercisePayload(item, includeIds, includeKind) {",
    "function trainingPlanOptionalText(",
    '    sets: trainingPlanOptionalText(item.sets),\n    repetitions: trainingPlanOptionalText(item.repetitions),\n    amount: trainingPlanOptionalText(item.amount),\n    unit: trainingPlanOptionalText(item.unit),',
    [
      "    sets: Array.isArray(item.setDetails) ? String(item.setDetails.length) : trainingPlanOptionalText(item.sets),",
      "    repetitions: Array.isArray(item.setDetails) ? null : trainingPlanOptionalText(item.repetitions),",
      "    amount: Array.isArray(item.setDetails) ? null : trainingPlanOptionalText(item.amount),",
      "    unit: Array.isArray(item.setDetails) ? null : trainingPlanOptionalText(item.unit),",
      "    ...(Array.isArray(item.setDetails) ? {",
      "      setDetails: item.setDetails.map((row) => ({",
      "        repetitions: trainingPlanOptionalText(row.repetitions),",
      "        amount: trainingPlanOptionalText(row.amount),",
      "        unit: row.amount?.trim() ? trainingPlanOptionalText(row.unit) : null,",
      "      })),",
      "    } : {}),",
    ].join("\n"),
    "serialize individual values as versioned typed array, never in comments");

  s=once(s,
    '    item?.kind === "block" &&\n    typeof item.itemId === "string"',
    '    item?.kind === "block" &&\n    !item.exercises.some((exercise) => Array.isArray(exercise.setDetails) && exercise.setDetails.length) &&\n    typeof item.itemId === "string"',
    "disable lossy export of detailed sets to a uniform block template");

  s=once(s,
    "function trainingPlanExerciseFields(item, editable, refreshSummary) {",
    [
      "function trainingPlanDetailedNumericParameter(item) {",
      "  const rows = Array.isArray(item.setDetails) ? item.setDetails : [];",
      "  // Legacy unitless amounts must NOT silently become kilograms.",
      "  if (rows.some((row) => (row.amount && !row.unit) || (!row.amount && row.unit))) return null;",
      "  const valued = rows.find((row) => row.amount && row.unit);",
      "  const inferred = trainingPlanNumericCatalogParameter({",
      "    ...item, amount: valued?.amount || \"\", unit: valued?.unit || \"\",",
      "  });",
      "  return inferred && rows.every((row) => !row.unit || row.unit === inferred.unit)",
      "    ? inferred : null;",
      "}",
      "function trainingPlanExerciseFields(item, editable, refreshSummary) {",
    ].join("\n"),
    "catalog parameter label for detailed rows without reinterpreting legacy units");

  s=within(s,
    "function trainingPlanExerciseFields(item, editable, refreshSummary) {",
    "function trainingPlanTextField(",
    '  grid.append(comment);\n  return grid;',
    [
      "  grid.append(comment);",
      "  const wrapper = document.createElement(\"div\");",
      "  wrapper.className = \"training-plan-sets-wrapper\";",
      "  const switchButton = document.createElement(\"button\");",
      "  switchButton.type = \"button\";",
      "  switchButton.className = \"button button--secondary training-plan-sets-switch\";",
      "  switchButton.disabled = !editable;",
      "  const rowsContainer = document.createElement(\"div\");",
      "  rowsContainer.className = \"training-plan-set-list\";",
      "  const showError = (message) => showMessage(trainingPlanElements.editorMessage, message);",
      "  const update = () => {",
      "    const active = Array.isArray(item.setDetails) && item.setDetails.length > 0;",
      "    for (const field of [sets, repetitions, amount, unit].filter(Boolean)) {",
      "      field.style.display = active ? \"none\" : \"\";",
      "    }",
      "    switchButton.textContent = active ? \"Zur einfachen Eingabe\" : \"Sätze einzeln planen\";",
      "    switchButton.hidden = !editable && !active;",
      "    rowsContainer.replaceChildren();",
      "    rowsContainer.hidden = !active;",
      "    if (!active) return;",
      "    const numericParameter = trainingPlanDetailedNumericParameter(item);",
      "    item.setDetails.forEach((set, index) => {",
      "      const row = document.createElement(\"div\");",
      "      row.className = \"training-plan-set-row\";",
      "      const number = document.createElement(\"strong\");",
      "      number.textContent = \"Satz \" + String(index + 1);",
      "      const rep = trainingPlanTextField(\"Wdh.\", set.repetitions || \"\", 80, editable, (value) => {",
      "        set.repetitions = value;",
      "        refreshSummary(); markTrainingPlanDirty();",
      "      });",
      "      const loadLabel = numericParameter",
      "        ? numericParameter.label + (numericParameter.unit ? \" (\" + numericParameter.unit + \")\" : \"\")",
      "        : \"Menge\";",
      "      let unitControl = null;",
      "      const load = trainingPlanTextField(loadLabel, set.amount || \"\", 80, editable, (value) => {",
      "        set.amount = value;",
      "        if (numericParameter) set.unit = value.trim() ? numericParameter.unit : \"\";",
      "        if (!value.trim()) {",
      "          set.unit = \"\";",
      "          if (unitControl) unitControl.value = \"\";",
      "        }",
      "        refreshSummary(); markTrainingPlanDirty();",
      "      });",
      "      rep.querySelector(\"input\")?.setAttribute(\"inputmode\", \"numeric\");",
      "      load.querySelector(\"input\")?.setAttribute(\"inputmode\", \"decimal\");",
      "      row.append(number, rep, load);",
      "      if (!numericParameter) {",
      "        const unitField = trainingPlanTextField(\"Einheit\", set.unit || \"\", 80, editable, (value) => {",
      "          set.unit = set.amount?.trim() ? value : \"\";",
      "          if (!set.amount?.trim()) {",
      "            const input = unitField.querySelector(\"input\");",
      "            if (input) input.value = \"\";",
      "          }",
      "          refreshSummary(); markTrainingPlanDirty();",
      "        });",
      "        unitControl = unitField.querySelector(\"input\");",
      "        row.append(unitField);",
      "      }",
      "      const remove = trainingPlanMiniButton(\"×\", \"Satz \" + String(index + 1) + \" entfernen\", () => {",
      "        if (!editable || item.setDetails.length <= 1) return;",
      "        item.setDetails.splice(index, 1);",
      "        item.sets = String(item.setDetails.length);",
      "        refreshSummary(); markTrainingPlanDirty(); update();",
      "      });",
      "      remove.disabled = !editable || item.setDetails.length <= 1;",
      "      row.append(remove);",
      "      rowsContainer.append(row);",
      "    });",
      "    if (editable && item.setDetails.length < 30) {",
      "      const add = document.createElement(\"button\");",
      "      add.type = \"button\"; add.className = \"button button--secondary\";",
      "      add.textContent = \"+ Satz hinzufügen\";",
      "      add.addEventListener(\"click\", () => {",
      "        const last = item.setDetails[item.setDetails.length - 1];",
      "        item.setDetails.push({...last});",
      "        item.sets = String(item.setDetails.length);",
      "        refreshSummary(); markTrainingPlanDirty(); update();",
      "      });",
      "      rowsContainer.append(add);",
      "    }",
      "  };",
      "  switchButton.addEventListener(\"click\", () => {",
      "    if (!editable) return;",
      "    if (Array.isArray(item.setDetails) && item.setDetails.length > 0) {",
      "      const [first] = item.setDetails;",
      "      const same = item.setDetails.every((row) =>",
      "        row.repetitions === first.repetitions && row.amount === first.amount && row.unit === first.unit);",
      "      if (!same) {",
      "        showError(\"Die Sätze haben verschiedene Werte. Eine einfache Eingabe würde Daten verlieren.\");",
      "        return;",
      "      }",
      "      item.sets = String(item.setDetails.length);",
      "      item.repetitions = first.repetitions || \"\";",
      "      item.amount = first.amount || \"\";",
      "      item.unit = first.unit || \"\";",
      "      item.setDetails = null;",
      "      // Re-create the inherited T51 widgets so their unit labels and",
      "      // captured callbacks match the converted prescription exactly.",
      "      // Reassigning input.value alone keeps a stale kg binding alive.",
      "    } else {",
      "      const count = item.sets.trim() === \"\" ? 1 : Number(item.sets);",
      "      if (!Number.isSafeInteger(count) || count < 1 || count > 30) {",
      "        showError(\"Für Einzelsätze bitte 1 bis 30 Sätze festlegen.\");",
      "        return;",
      "      }",
      "      item.setDetails = Array.from({length:count}, () => ({",
      "        repetitions:item.repetitions || \"\",",
      "        amount:item.amount || \"\",",
      "        unit:item.amount?.trim() ? item.unit || \"\" : \"\",",
      "      }));",
      "      item.sets = String(count);",
      "      item.repetitions = \"\"; item.amount = \"\"; item.unit = \"\";",
      "    }",
      "    showError(\"\"); refreshSummary(); markTrainingPlanDirty();",
      "    wrapper.replaceWith(trainingPlanExerciseFields(item, editable, refreshSummary));",
      "  });",
      "  wrapper.append(grid, switchButton, rowsContainer);",
      "  update();",
      "  return wrapper;",
    ].join("\n"),
    "editable, mobile-first set rows with lossless simple/detailed conversion");

  s=once(s,
    "/* T51: compact exercise editor only; all legacy values and controls stay. */",
    [
      "/* T52: independent loads and reps per set; existing layouts untouched. */",
      ".training-plan-sets-wrapper { display: grid; gap: 7px; min-width: 0; }",
      ".training-plan-sets-switch { justify-self: start; font-size: .79rem; padding: 6px 9px; }",
      ".training-plan-set-list { display: grid; gap: 6px; min-width: 0; }",
      ".training-plan-set-row {",
      "  display: grid; grid-template-columns: minmax(48px,.7fr) minmax(58px,1fr)",
      "    minmax(96px,1.5fr) auto; align-items: end; gap: 5px; min-width: 0;",
      "  padding: 6px; border: 1px solid var(--border); border-radius: 7px;",
      "}",
      ".training-plan-set-row strong { align-self: center; font-size: .77rem; }",
      ".training-plan-set-row label { display: grid; gap: 2px; min-width: 0; font-size: .72rem; }",
      ".training-plan-set-row input { min-width: 0; width: 100%; min-height: 40px; padding: 6px; }",
      ".training-plan-set-row .training-plan-mini { min-width: 32px; min-height: 40px; }",
      "@media (max-width: 480px) {",
      "  .training-plan-set-row { grid-template-columns: 35px minmax(50px,.8fr) minmax(84px,1.3fr) auto; gap: 4px; padding: 4px; }",
      "  .training-plan-set-row:has(label:nth-of-type(3)) { grid-template-columns: 35px repeat(3,minmax(0,1fr)) auto; }",
      "}",
      "/* T51: compact exercise editor only; all legacy values and controls stay. */",
    ].join("\n"),
    "40px touch targets and narrow-screen layout");

  return s;
}

export async function assembleT52IndividualSets({keepBuild=false}={}) {
  if(typeof keepBuild!=="boolean") throw Error("T52 SOURCE STOP: invalid parameter");
  let source,retained=false;
  try {
    source=await assembleT51CompactExercises({keepBuild:true});
    assert.equal(source.featureId,"ulc-t51-compact-plan-block-parameters");
    assert.equal(source.databaseMigrations,0);
    let previous=null;
    for(const root of [source.stageRoot,source.productionRoot]) {
      const current=await readFile(join(root,PLAN),"utf8");
      const updated=patchT52TrainingPlansUi(current);
      await writeFile(join(root,PLAN),updated,{mode:0o644});
      // TP-02: current canonical files replace twelve byte-identical old
      // copies. Preserve only two divergent historical T52 service overlays.
      // All writes stay in disposable test roots; the live code is unchanged.
      const overlays=[];
      for(const path of OWNED){
        const archivedPath=path.includes("/test/")
          ? path+".source" : path;
        const sourcePath=HISTORICAL_T52_ONLY.has(path)
          ? join(process.cwd(),"apps/ulc-linz/proposals/t52/overlays",archivedPath)
          : join(process.cwd(),path);
        const reviewed=await readFile(sourcePath,"utf8");
        const inherited=await readFile(join(root,path));
        assert.ok(inherited.length>0 && reviewed.length>0,
          "T52 SOURCE STOP: missing known backend source "+path);
        await writeFile(join(root,path),reviewed,{mode:0o644});
        overlays.push(path);
      }
      assert.equal(await readFile(join(root,PLAN),"utf8"),updated);
      if(previous){
        assert.equal(previous,updated,"T52 Stage/Production UI drift");
      }
      previous=updated;
      assert.equal(overlays.length,OWNED.length);
      // A disposable test tree gets the proposal SQL, never an activated
      // module migration or any release/production manifest change.
      const proposal="apps/ulc-linz/proposals/t52-training-plan-individual-sets.sql";
      const target=join(root,proposal);
      await mkdir(dirname(target),{recursive:true});
      await writeFile(target,await readFile(join(process.cwd(),proposal)));
      // Versioned v3 proposal is copied only into disposable builds,
      // never inserted into either protected active migration manifest.
      const candidateMigration="apps/ulc-linz/proposals/t52/migrations/training-plans-v3/0002_appbasis_training_plan_individual_sets.sql";
      const candidateTarget=join(root,candidateMigration);
      await mkdir(dirname(candidateTarget),{recursive:true});
      await writeFile(candidateTarget,await readFile(join(process.cwd(),candidateMigration)));
    }
    const proof=Object.freeze({
      featureId:"ulc-t52-individual-training-sets",
      baseFeatureId:source.featureId,
      databaseMigrations:0,
      proposedDatabaseMigrations:1,
      requiresTrainingPlanSchemaVersion:3,
      providerWrites:0,deployApproved:false,
      requiresSeparateDatabaseMigrationGo:true,
      requiresSeparateWorkerReleaseGo:true,
    });
    retained=keepBuild;
    return keepBuild?{...source,...proof}:proof;
  }finally {
    if(source&&!retained)await cleanupT51CompactExercises(source);
  }
}
export async function cleanupT52IndividualSets(source){
  await cleanupT51CompactExercises(source);
}
if(process.argv[1] && import.meta.url === new URL("file://"+process.argv[1]).href)
  process.stdout.write(JSON.stringify(await assembleT52IndividualSets())+"\n");
