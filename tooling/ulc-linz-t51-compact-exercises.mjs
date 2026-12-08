/**
 * T51 – Compact training plan and block exercise editors.
 * Only signed, no-SQL client UI changes to the immutable T50 candidate.
 * Training-plans' persisted format supports one numeric (amount, unit) only:
 * never fabricate extra editable fields or serialize options in comments.
 */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {
  assembleT50SharedBlockCategories,cleanupT50SharedBlockCategories,
} from "./ulc-linz-t50-shared-block-categories.mjs";
const PLANS="apps/ulc-linz/worker/training-plans-ui.ts";
const BLOCKS="apps/ulc-linz/worker/training-blocks-ui.ts";
function once(s,from,to,reason) {
  if(s.split(from).length!==2)
    throw Error("T51 SOURCE STOP: "+reason+" (count "+(s.split(from).length-1)+")");
  return s.replace(from,to);
}
export function patchT51TrainingPlansUi(input) {
  let s=input;
  if(s.includes("T51_COMPACT_EXERCISE_FIELDS_V1") ||
    !s.includes("function trainingPlanExerciseFields(item, editable, refreshSummary)"))
    throw Error("T51 SOURCE STOP: unreviewed planning UI");
  s=once(s,
    "function trainingPlanExerciseFields(item, editable, refreshSummary) {",
    [
      "/* T51_COMPACT_EXERCISE_FIELDS_V1 */",
      "// A plan stores just ONE numeric amount/unit pair. Only name this",
      "// field after the catalog when a single numeric option can be bound",
      "// without ambiguity. Never invent or discard other catalog values.",
      "function trainingPlanNumericCatalogParameter(item) {",
      "  if (!item?.sourceExerciseId || !Array.isArray(exerciseCatalogItems))",
      "    return null;",
      "  const catalog = exerciseCatalogItems.find(",
      "    (entry) => entry.id === item.sourceExerciseId,",
      "  );",
      "  if (!catalog || !Array.isArray(catalog.parameters)) return null;",
      "  const numeric = catalog.parameters.filter((parameter) =>",
      "    parameter.inputType === \"number\" &&",
      "    parameter.key !== \"sets\" && parameter.key !== \"repetitions\");",
      "  // Legacy amount/unit are independent free-text fields. Only infer",
      "  // a numeric parameter for a completely blank amount AND unit.",
      "  // Never reinterpret a filled unitless value such as \"10 m\" as kg.",
      "  if (item.unit) {",
      "    if (!item.amount) return null;",
      "    const matches = numeric.filter((parameter) =>",
      "      parameter.unit === item.unit);",
      "    return matches.length === 1 ? matches[0] : null;",
      "  }",
      "  if (item.amount) return null;",
      "  return numeric.length === 1 ? numeric[0] : null;",
      "}",
      "function trainingPlanExerciseFields(item, editable, refreshSummary) {",
    ].join("\n"),
    "add unambiguous catalog numeric label resolver");
  s=once(s,
    '  const amount = trainingPlanTextField("Menge", item.amount, 80, editable, (value) => {\n    item.amount = value;\n    refreshSummary();\n    markTrainingPlanDirty();\n  });\n  const unit = trainingPlanTextField("Einheit", item.unit, 80, editable, (value) => {\n    item.unit = value;\n    refreshSummary();\n    markTrainingPlanDirty();\n  });',
    [
      "  const numericParameter = trainingPlanNumericCatalogParameter(item);",
      "  const amountLabel = numericParameter",
      "    ? numericParameter.label +",
      "      (numericParameter.unit ? \" (\" + numericParameter.unit + \")\" : \"\")",
      "    : \"Menge\";",
      "  const amount = trainingPlanTextField(amountLabel, item.amount, 80, editable, (value) => {",
      "    item.amount = value;",
      "    // A blank optional planned weight is NOT an execution measurement.",
      "    // Keep unit NULL when empty so converting back to a template works.",
      "    if (numericParameter) item.unit = value.trim() ? numericParameter.unit : \"\";",
      "    refreshSummary();",
      "    markTrainingPlanDirty();",
      "  });",
      "  amount.classList.add(\"training-plan-field--amount\");",
      "  const unit = numericParameter ? null : trainingPlanTextField(",
      "    \"Einheit\", item.unit, 80, editable, (value) => {",
      "      item.unit = value;",
      "      refreshSummary();",
      "      markTrainingPlanDirty();",
      "    });",
    ].join("\n"),
    "replace generic amount/unit with correctly named numeric field");
  s=once(s,
    '  grid.append(name, sets, repetitions, amount, unit, comment);\n  return grid;',
    [
      "  // Preserve multiline comments but use one row until expanded.",
      "  const commentArea = comment.querySelector(\"textarea\");",
      "  if (commentArea) commentArea.rows = 1;",
      "  grid.append(name, sets, repetitions, amount);",
      "  if (unit) grid.append(unit);",
      "  grid.append(comment);",
      "  return grid;",
    ].join("\n"),
    "only render legacy unit input if numeric parameter cannot be identified");
  s=once(s,
    '  const primary = (item.parameters || []).find(\n    (parameter) =>\n      parameter.key !== "sets" &&\n      parameter.key !== "repetitions" &&\n      parameter.inputType === "number" &&\n      defaults.has(parameter.key),\n  );',
    [
      "  const numeric = (item.parameters || []).filter((parameter) =>",
      "    parameter.key !== \"sets\" &&",
      "    parameter.key !== \"repetitions\" &&",
      "    parameter.inputType === \"number\");",
      "  const withDefault = numeric.filter((parameter) =>",
      "    defaults.has(parameter.key));",
      "  const primary = withDefault[0] ||",
      "    (numeric.length === 1 ? numeric[0] : null);",
    ].join("\n"),
    "keep optional single numeric catalog parameter visible even with no default");
  // An optional unfilled amount must not leave a phantom unit behind:
  // save-back-to-template validates amount+unit as an atomic pair.
  s=once(s,
    '    unit: primary?.unit || "",',
    '    unit: primary && defaults.get(primary.key) ? primary.unit : "",',
    "empty optional numeric values may not persist an unattached unit");
  // Compact on phones but keep 40px controls, all edit actions and multiline notes.
  s=once(s,
    ".training-plan-exercise-grid textarea { min-height: 58px; }",
    ".training-plan-exercise-grid textarea { min-height: 40px; }",
    "keep multiline comments compact");
  s=once(s,
    "/* Narrow-day editor: retain all six actions without horizontal overflow. */",
    [
      "/* T51: compact exercise editor only; all legacy values and controls stay. */",
      "@media (max-width: 480px) {",
      "  .training-plan-item { padding: 7px; gap: 5px; }",
      "  .training-plan-item__header { gap: 5px; }",
      "  .training-plan-child-list { gap: 5px; padding-left: 0; border-left: 0; }",
      "  .training-plan-child { gap: 5px; padding: 6px; }",
      "  .training-plan-exercise-grid { gap: 5px; }",
      "  .training-plan-exercise-grid input,",
      "  .training-plan-exercise-grid textarea { min-height: 40px; padding: 6px 8px; }",
      "  .training-plan-item-editor { min-width: 0; }",
      "}",
      "/* Narrow-day editor: retain all six actions without horizontal overflow. */",
    ].join("\n"),
    "compact mobile planning editor after the existing mobile styles");
  s=once(s,
    '    label.textContent = "Übung " + String(childIndex + 1) + " bearbeiten";',
    '    label.textContent = "Übung " + String(childIndex + 1);',
    "remove redundant editor header text");
  return s;
}
export function patchT51TrainingBlocksUi(input) {
  let s=input;
  if(s.includes("T51_COMPACT_BLOCK_EXERCISES_V1") ||
    !s.includes("function renderTrainingBlockExercises()"))
    throw Error("T51 SOURCE STOP: unreviewed block UI");
  s=once(s,
    "/* Compact block editor and info-dialog actions remain visible on small screens. */",
    [
      "/* T51_COMPACT_BLOCK_EXERCISES_V1 */",
      "@media (max-width: 480px) {",
      "  .training-block-exercise { padding: 7px; }",
      "  .training-block-exercise__header { gap: 5px; }",
      "  .training-block-exercise__header > div:first-child { min-width: 0; }",
      "  .training-block-exercise__meta {",
      "    display: inline; max-width: none; overflow: visible;",
      "    white-space: normal; text-overflow: clip; font-size: .73rem;",
      "  }",
      "  .training-block-exercise__meta::before { content: \" · \"; }",
      "  .training-block-exercise__editor { margin-top: 5px; padding-top: 5px; }",
      "  .training-block-exercise__comment { margin-top: 5px; }",
      "  .training-block-parameters { gap: 5px; margin-top: 5px; }",
      "  .training-block-parameters--prescription { padding: 5px; }",
      "  .training-block-parameter input { min-height: 40px; }",
      "}",
      "/* Compact block editor and info-dialog actions remain visible on small screens. */",
    ].join("\n"),
    "reduce exercise card spacing after existing mobile styles while keeping all controls");
  return s;
}
export async function assembleT51CompactExercises({keepBuild=false}={}) {
  if(typeof keepBuild!=="boolean") throw Error("T51 SOURCE STOP: invalid option");
  let source,retained=false;
  try {
    source=await assembleT50SharedBlockCategories({keepBuild:true});
    if(source.featureId!=="ulc-t50-shared-block-categories-info-row"||
      source.requires70TableSchema!==true||
      source.databaseMigrations!==0||source.providerWrites!==0||
      source.deployApproved!==false)
      throw Error("T51 SOURCE STOP: signed T50 source expected");
    let previous=null;
    for(const root of [source.stageRoot,source.productionRoot]){
      const planBefore=await readFile(join(root,PLANS),"utf8");
      const blocksBefore=await readFile(join(root,BLOCKS),"utf8");
      const plans=patchT51TrainingPlansUi(planBefore);
      const blocks=patchT51TrainingBlocksUi(blocksBefore);
      await writeFile(join(root,PLANS),plans,{mode:0o644});
      await writeFile(join(root,BLOCKS),blocks,{mode:0o644});
      assert.equal(await readFile(join(root,PLANS),"utf8"),plans);
      assert.equal(await readFile(join(root,BLOCKS),"utf8"),blocks);
      if(previous){
        assert.equal(previous.plans,plans,"T51 Stage/Prod planning drift");
        assert.equal(previous.blocks,blocks,"T51 Stage/Prod block drift");
      }
      previous={plans,blocks};
    }
    const proof=Object.freeze({
      featureId:"ulc-t51-compact-plan-block-parameters",
      baseFeatureId:source.featureId,
      optionalNumericParametersLabeled:true,
      legacyPlanFieldsPreserved:true,
      storedPlanShapeUnchanged:true,
      compactMobileExerciseEditors:true,
      modifiedSourceFilesPerTarget:2,
      databaseMigrations:0,providerWrites:0,deployApproved:false,
      requires70TableSchema:true,
      separateStageGoRequired:true,separateProductionGoRequired:true,
    });
    retained=keepBuild;
    return keepBuild?{...source,...proof}:proof;
  }finally {
    if(source&&!retained)await cleanupT50SharedBlockCategories(source);
  }
}
export async function cleanupT51CompactExercises(source) {
  await cleanupT50SharedBlockCategories(source);
}
if(process.argv[1]&&import.meta.url===new URL("file://"+process.argv[1]).href)
  process.stdout.write(JSON.stringify(await assembleT51CompactExercises())+"\n");
