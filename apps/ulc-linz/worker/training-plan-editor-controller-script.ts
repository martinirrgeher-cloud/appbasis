/** B10: one ordered fragment of the SAME classic browser script; not a separate runtime module. */
export const ULC_TRAINING_PLAN_EDITOR_SCRIPT = `function renderTrainingPlanItems() {
  const container = trainingPlanElements.items;
  if (!container || !trainingPlanDraft) return;
  container.replaceChildren();
  const editable = trainingPlansCanEdit && !trainingPlanConflict;
  const structural =
    editable &&
    !trainingPlanSaveBusy &&
    !trainingPlanTemplateBusy &&
    !trainingPlanSaveBackBusy;

  if (trainingPlanElements.itemCount) {
    trainingPlanElements.itemCount.textContent = String(
      trainingPlanDraft.items.length,
    );
  }
  if (trainingPlanElements.addExercise) {
    trainingPlanElements.addExercise.disabled = !structural;
  }
  if (trainingPlanElements.addBlock) {
    trainingPlanElements.addBlock.disabled = !structural;
  }
  refreshTrainingPlanTemplateControls();

  if (trainingPlanDraft.items.length === 0) {
    const empty = document.createElement("p");
    empty.className = "settings-note";
    empty.textContent = editable
      ? "Noch keine Inhalte. Füge eine Übung oder einen Block hinzu."
      : "Keine Inhalte eingetragen.";
    container.append(empty);
    return;
  }

  trainingPlanDraft.items.forEach((item, index) => {
    const card = document.createElement("details");
    card.className = "training-plan-item";
    card.open = item.itemId === null;

    const summary = document.createElement("summary");
    summary.className = "training-plan-item-summary ab-disclosure";
    const summaryMain = document.createElement("span");
    const title = document.createElement("strong");
    title.textContent = item.name || (item.kind === "block" ? "Block" : "Übung");
    const meta = document.createElement("span");
    meta.textContent = trainingPlanItemCompactSummary(item);
    const refreshSummary = () => {
      title.textContent =
        item.name || (item.kind === "block" ? "Block" : "Übung");
      meta.textContent = trainingPlanItemCompactSummary(item);
    };
    summaryMain.append(title, meta);
    summary.append(summaryMain);
    card.append(summary);

    const editor = document.createElement("div");
    editor.className = "training-plan-item-editor";
    const header = document.createElement("div");
    header.className = "training-plan-item__header";
    const kind = document.createElement("strong");
    kind.textContent = item.kind === "block" ? "Block bearbeiten" : "Übung bearbeiten";
    const actions = trainingPlanActionButtons(
      index,
      trainingPlanDraft.items.length,
      structural,
      () => trainingPlanMoveItem(index, -1),
      () => trainingPlanMoveItem(index, 1),
      () => trainingPlanRemoveItem(index),
    );
    header.append(kind, actions);
    editor.append(header);

    if (item.kind === "block") {
      editor.append(
        trainingPlanBlockFields(
          item,
          index,
          editable,
          structural,
          refreshSummary,
        ),
      );
    } else {
      editor.append(
        trainingPlanExerciseFields(item, editable, refreshSummary),
      );
    }
    card.append(editor);
    container.append(card);
  });
}

function trainingPlanItemCompactSummary(item) {
  if (item.kind === "block") {
    const names = item.exercises
      .map((exercise) => exercise.name)
      .filter(Boolean);
    const exerciseSummary =
      names.length === 0
        ? null
        : names.slice(0, 3).join(", ") +
          (names.length > 3 ? " +" + String(names.length - 3) : "");
    return [
      item.durationMinutes === null
        ? null
        : String(item.durationMinutes) + " Min.",
      String(item.exercises.length) +
        " Übung" +
        (item.exercises.length === 1 ? "" : "en"),
      exerciseSummary,
      item.note || null,
    ].filter(Boolean).join(" · ") || "Block";
  }
  if (Array.isArray(item.setDetails) && item.setDetails.length > 0) {
    const compact = item.setDetails.slice(0, 3).map((row, index) =>
      String(index + 1) + ": " + (row.repetitions || "–") + " Wdh." +
      (row.amount ? " × " + row.amount + (row.unit ? " " + row.unit : "") : ""));
    return [compact.join(" / ") +
      (item.setDetails.length > 3 ? " / +" + String(item.setDetails.length - 3) : ""),
      item.comment || null].filter(Boolean).join(" · ");
  }
  const prescription = [
    item.sets && item.repetitions
      ? item.sets + " × " + item.repetitions
      : item.sets
        ? item.sets + " Sätze"
        : item.repetitions
          ? item.repetitions + " Wdh."
          : null,
    item.amount
      ? item.amount + (item.unit ? " " + item.unit : "")
      : null,
  ].filter(Boolean).join(" · ");
  return [prescription || null, item.comment || null]
    .filter(Boolean)
    .join(" · ") || "Übung";
}

function trainingPlanActionButtons(index, length, enabled, up, down, remove) {
  const actions = document.createElement("div");
  actions.className = "training-plan-item__actions";
  const upButton = trainingPlanMiniButton("↑", "Nach oben", up);
  const downButton = trainingPlanMiniButton("↓", "Nach unten", down);
  const removeButton = trainingPlanMiniButton("×", "Entfernen", remove);
  upButton.disabled = !enabled || index === 0;
  downButton.disabled = !enabled || index === length - 1;
  removeButton.disabled = !enabled;
  actions.append(upButton, downButton, removeButton);
  return actions;
}

function trainingPlanMiniButton(text, label, handler) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "training-plan-mini";
  button.textContent = text;
  button.setAttribute("aria-label", label);
  button.addEventListener("click", handler);
  return button;
}

function trainingPlanBlockFields(
  item,
  itemIndex,
  editable,
  structural,
  refreshSummary,
) {
  const wrapper = document.createElement("div");
  const grid = document.createElement("div");
  grid.className = "training-plan-grid";
  grid.append(
    trainingPlanTextField("Name", item.name, 120, editable, (value) => {
      item.name = value;
      refreshSummary();
      markTrainingPlanDirty();
    }, true),
    trainingPlanNumberField("Dauer (Min.)", item.durationMinutes, editable, (value) => {
      item.durationMinutes = value;
      refreshSummary();
      markTrainingPlanDirty();
    }),
    trainingPlanTextField("Notiz", item.note, 3000, editable, (value) => {
      item.note = value;
      refreshSummary();
      markTrainingPlanDirty();
    }, true),
  );
  wrapper.append(grid);

  const add = document.createElement("button");
  add.type = "button";
  add.className = "button button--secondary";
  add.textContent = "Übung im Block hinzufügen";
  add.disabled = !structural;
  add.addEventListener("click", () => {
    if (
      trainingPlanSaveBusy ||
      trainingPlanTemplateBusy ||
      trainingPlanSaveBackBusy
    ) return;
    item.exercises.push(newTrainingPlanExerciseDraft());
    markTrainingPlanDirty(true);
  });
  wrapper.append(add);

  const saveTemplateAction = document.createElement("div");
  saveTemplateAction.className = "training-plan-save-template-action";
  const saveTemplate = document.createElement("button");
  saveTemplate.type = "button";
  saveTemplate.className = "button button--secondary";
  saveTemplate.dataset.trainingPlanSaveTemplate = item.itemId || "";
  saveTemplate.dataset.trainingPlanSaveTemplateIndex = String(itemIndex);
  saveTemplate.textContent = "Als Vorlage speichern";
  saveTemplate.disabled = !trainingPlanCanSaveBlockTemplate(item);
  saveTemplate.addEventListener("click", () => {
    void openTrainingPlanSaveTemplate(item);
  });
  saveTemplateAction.append(saveTemplate);
  wrapper.append(saveTemplateAction);

  const children = document.createElement("div");
  children.className = "training-plan-child-list";
  item.exercises.forEach((exercise, childIndex) => {
    const child = document.createElement("details");
    child.className = "training-plan-child";
    child.open = exercise.itemId === null;

    const summary = document.createElement("summary");
    summary.className = "training-plan-child-summary ab-disclosure";
    const main = document.createElement("span");
    const title = document.createElement("strong");
    title.textContent = exercise.name || "Übung " + String(childIndex + 1);
    const meta = document.createElement("span");
    meta.textContent = trainingPlanItemCompactSummary(exercise);
    const refreshChildSummary = () => {
      title.textContent =
        exercise.name || "Übung " + String(childIndex + 1);
      meta.textContent = trainingPlanItemCompactSummary(exercise);
    };
    main.append(title, meta);
    summary.append(main);

    const editor = document.createElement("div");
    editor.className = "training-plan-item-editor";
    const header = document.createElement("div");
    header.className = "training-plan-item__header";
    const label = document.createElement("strong");
    label.textContent = "Übung " + String(childIndex + 1);
    const actions = trainingPlanActionButtons(
      childIndex,
      item.exercises.length,
      structural,
      () => trainingPlanMoveChild(itemIndex, childIndex, -1),
      () => trainingPlanMoveChild(itemIndex, childIndex, 1),
      () => trainingPlanRemoveChild(itemIndex, childIndex),
    );
    header.append(label, actions);
    editor.append(
      header,
      trainingPlanExerciseFields(
        exercise,
        editable,
        refreshChildSummary,
      ),
    );
    child.append(summary, editor);
    children.append(child);
  });
  if (item.exercises.length > 0) wrapper.append(children);
  return wrapper;
}

/* T51_COMPACT_EXERCISE_FIELDS_V1 */
// A plan stores just ONE numeric amount/unit pair. Only name this
// field after the catalog when a single numeric option can be bound
// without ambiguity. Never invent or discard other catalog values.
function trainingPlanNumericCatalogParameter(item) {
  if (!item?.sourceExerciseId || !Array.isArray(exerciseCatalogItems))
    return null;
  const catalog = exerciseCatalogItems.find(
    (entry) => entry.id === item.sourceExerciseId,
  );
  if (!catalog || !Array.isArray(catalog.parameters)) return null;
  const numeric = catalog.parameters.filter((parameter) =>
    parameter.inputType === "number" &&
    parameter.key !== "sets" && parameter.key !== "repetitions");
  // Legacy amount/unit are independent free-text fields. Only infer
  // a numeric parameter for a completely blank amount AND unit.
  // Never reinterpret a filled unitless value such as "10 m" as kg.
  if (item.unit) {
    if (!item.amount) return null;
    const matches = numeric.filter((parameter) =>
      parameter.unit === item.unit);
    return matches.length === 1 ? matches[0] : null;
  }
  if (item.amount) return null;
  return numeric.length === 1 ? numeric[0] : null;
}
function trainingPlanDetailedNumericParameter(item) {
  const rows = Array.isArray(item.setDetails) ? item.setDetails : [];
  // Legacy unitless amounts must NOT silently become kilograms.
  if (rows.some((row) => (row.amount && !row.unit) || (!row.amount && row.unit))) return null;
  const valued = rows.find((row) => row.amount && row.unit);
  const inferred = trainingPlanNumericCatalogParameter({
    ...item, amount: valued?.amount || "", unit: valued?.unit || "",
  });
  return inferred && rows.every((row) => !row.unit || row.unit === inferred.unit)
    ? inferred : null;
}
function trainingPlanExerciseFields(item, editable, refreshSummary) {
  const grid = document.createElement("div");
  grid.className = "training-plan-grid training-plan-exercise-grid";

  const name = trainingPlanTextField("Name", item.name, 160, editable, (value) => {
    item.name = value;
    refreshSummary();
    markTrainingPlanDirty();
  }, true);
  name.classList.add("training-plan-field--name");

  const sets = trainingPlanTextField("Sätze", item.sets, 80, editable, (value) => {
    item.sets = value;
    refreshSummary();
    markTrainingPlanDirty();
  });
  const repetitions = trainingPlanTextField(
    "Wdh.",
    item.repetitions,
    80,
    editable,
    (value) => {
      item.repetitions = value;
      refreshSummary();
      markTrainingPlanDirty();
    },
  );
  const numericParameter = trainingPlanNumericCatalogParameter(item);
  const amountLabel = numericParameter
    ? numericParameter.label +
      (numericParameter.unit ? " (" + numericParameter.unit + ")" : "")
    : "Menge";
  const amount = trainingPlanTextField(amountLabel, item.amount, 80, editable, (value) => {
    item.amount = value;
    // A blank optional planned weight is NOT an execution measurement.
    // Keep unit NULL when empty so converting back to a template works.
    if (numericParameter) item.unit = value.trim() ? numericParameter.unit : "";
    refreshSummary();
    markTrainingPlanDirty();
  });
  amount.classList.add("training-plan-field--amount");
  const unit = numericParameter ? null : trainingPlanTextField(
    "Einheit", item.unit, 80, editable, (value) => {
      item.unit = value;
      refreshSummary();
      markTrainingPlanDirty();
    });
  const comment = trainingPlanTextField(
    "Kommentar",
    item.comment,
    2000,
    editable,
    (value) => {
      item.comment = value;
      refreshSummary();
      markTrainingPlanDirty();
    },
    true,
  );
  comment.classList.add("training-plan-field--comment");

  // Preserve multiline comments but use one row until expanded.
  const commentArea = comment.querySelector("textarea");
  if (commentArea) commentArea.rows = 1;
  grid.append(name, sets, repetitions, amount);
  if (unit) grid.append(unit);
  grid.append(comment);
  const wrapper = document.createElement("div");
  wrapper.className = "training-plan-sets-wrapper";
  const switchButton = document.createElement("button");
  switchButton.type = "button";
  switchButton.className = "button button--secondary training-plan-sets-switch";
  switchButton.disabled = !editable;
  const rowsContainer = document.createElement("div");
  rowsContainer.className = "training-plan-set-list";
  const showError = (message) => showMessage(trainingPlanElements.editorMessage, message);
  const update = () => {
    const active = Array.isArray(item.setDetails) && item.setDetails.length > 0;
    for (const field of [sets, repetitions, amount, unit].filter(Boolean)) {
      field.style.display = active ? "none" : "";
    }
    switchButton.textContent = active ? "Zur einfachen Eingabe" : "Sätze einzeln planen";
    switchButton.hidden = !editable && !active;
    rowsContainer.replaceChildren();
    rowsContainer.hidden = !active;
    if (!active) return;
    const numericParameter = trainingPlanDetailedNumericParameter(item);
    item.setDetails.forEach((set, index) => {
      const row = document.createElement("div");
      row.className = "training-plan-set-row";
      const number = document.createElement("strong");
      number.textContent = "Satz " + String(index + 1);
      const rep = trainingPlanTextField("Wdh.", set.repetitions || "", 80, editable, (value) => {
        set.repetitions = value;
        refreshSummary(); markTrainingPlanDirty();
      });
      const loadLabel = numericParameter
        ? numericParameter.label + (numericParameter.unit ? " (" + numericParameter.unit + ")" : "")
        : "Menge";
      let unitControl = null;
      const load = trainingPlanTextField(loadLabel, set.amount || "", 80, editable, (value) => {
        set.amount = value;
        if (numericParameter) set.unit = value.trim() ? numericParameter.unit : "";
        if (!value.trim()) {
          set.unit = "";
          if (unitControl) unitControl.value = "";
        }
        refreshSummary(); markTrainingPlanDirty();
      });
      rep.querySelector("input")?.setAttribute("inputmode", "numeric");
      load.querySelector("input")?.setAttribute("inputmode", "decimal");
      row.append(number, rep, load);
      if (!numericParameter) {
        const unitField = trainingPlanTextField("Einheit", set.unit || "", 80, editable, (value) => {
          set.unit = set.amount?.trim() ? value : "";
          if (!set.amount?.trim()) {
            const input = unitField.querySelector("input");
            if (input) input.value = "";
          }
          refreshSummary(); markTrainingPlanDirty();
        });
        unitControl = unitField.querySelector("input");
        row.append(unitField);
      }
      const remove = trainingPlanMiniButton("×", "Satz " + String(index + 1) + " entfernen", () => {
        if (!editable || item.setDetails.length <= 1) return;
        item.setDetails.splice(index, 1);
        item.sets = String(item.setDetails.length);
        refreshSummary(); markTrainingPlanDirty(); update();
      });
      remove.disabled = !editable || item.setDetails.length <= 1;
      row.append(remove);
      rowsContainer.append(row);
    });
    if (editable && item.setDetails.length < 30) {
      const add = document.createElement("button");
      add.type = "button"; add.className = "button button--secondary";
      add.textContent = "+ Satz hinzufügen";
      add.addEventListener("click", () => {
        const last = item.setDetails[item.setDetails.length - 1];
        item.setDetails.push({...last});
        item.sets = String(item.setDetails.length);
        refreshSummary(); markTrainingPlanDirty(); update();
      });
      rowsContainer.append(add);
    }
  };
  switchButton.addEventListener("click", () => {
    if (!editable) return;
    if (Array.isArray(item.setDetails) && item.setDetails.length > 0) {
      const [first] = item.setDetails;
      const same = item.setDetails.every((row) =>
        row.repetitions === first.repetitions && row.amount === first.amount && row.unit === first.unit);
      if (!same) {
        showError("Die Sätze haben verschiedene Werte. Eine einfache Eingabe würde Daten verlieren.");
        return;
      }
      item.sets = String(item.setDetails.length);
      item.repetitions = first.repetitions || "";
      item.amount = first.amount || "";
      item.unit = first.unit || "";
      item.setDetails = null;
      // Re-create the inherited T51 widgets so their unit labels and
      // captured callbacks match the converted prescription exactly.
      // Reassigning input.value alone keeps a stale kg binding alive.
    } else {
      const count = item.sets.trim() === "" ? 1 : Number(item.sets);
      if (!Number.isSafeInteger(count) || count < 1 || count > 30) {
        showError("Für Einzelsätze bitte 1 bis 30 Sätze festlegen.");
        return;
      }
      item.setDetails = Array.from({length:count}, () => ({
        repetitions:item.repetitions || "",
        amount:item.amount || "",
        unit:item.amount?.trim() ? item.unit || "" : "",
      }));
      item.sets = String(count);
      item.repetitions = ""; item.amount = ""; item.unit = "";
    }
    showError(""); refreshSummary(); markTrainingPlanDirty();
    wrapper.replaceWith(trainingPlanExerciseFields(item, editable, refreshSummary));
  });
  wrapper.append(grid, switchButton, rowsContainer);
  update();
  return wrapper;
}

function trainingPlanTextField(label, value, maxLength, editable, onInput, wide) {
  const wrapper = document.createElement("label");
  if (wide) wrapper.className = "training-plan-wide";
  wrapper.append(document.createTextNode(label));
  const input = document.createElement(maxLength > 160 ? "textarea" : "input");
  if (input.tagName === "TEXTAREA") input.rows = 2;
  input.maxLength = maxLength;
  input.value = value || "";
  input.disabled = !editable;
  input.addEventListener("input", () => onInput(input.value));
  wrapper.append(input);
  return wrapper;
}

function trainingPlanNumberField(label, value, editable, onInput) {
  const wrapper = document.createElement("label");
  wrapper.append(document.createTextNode(label));
  const input = document.createElement("input");
  input.type = "number";
  input.min = "1";
  input.max = "2147483647";
  input.step = "1";
  input.inputMode = "numeric";
  input.value = value === null ? "" : String(value);
  input.disabled = !editable;
  input.addEventListener("input", () => {
    const parsed = input.value === "" ? null : Number(input.value);
    onInput(
      parsed === null || (Number.isSafeInteger(parsed) && parsed >= 1)
        ? parsed
        : null,
    );
  });
  wrapper.append(input);
  return wrapper;
}

function trainingPlanCanSaveBlockTemplate(item) {
  return trainingPlansCanEdit &&
    !trainingPlanDirty &&
    !trainingPlanConflict &&
    !trainingPlanSaveBusy &&
    !trainingPlanTemplateBusy &&
    !trainingPlanSaveBackBusy &&
    trainingPlanSelected !== null &&
    item?.kind === "block" &&
    !item.exercises.some((exercise) => Array.isArray(exercise.setDetails) && exercise.setDetails.length) &&
    typeof item.itemId === "string" &&
    item.itemId.length > 0;
}

function refreshTrainingPlanSaveBackButtons() {
  const buttons =
    trainingPlanElements.items?.querySelectorAll?.(
      "[data-training-plan-save-template]",
    ) || [];
  for (const button of buttons) {
    const itemIndex = Number(
      button.dataset.trainingPlanSaveTemplateIndex,
    );
    const item =
      Number.isSafeInteger(itemIndex) && itemIndex >= 0
        ? trainingPlanDraft?.items[itemIndex]
        : undefined;
    if (item?.kind === "block" && item.itemId) {
      button.dataset.trainingPlanSaveTemplate = item.itemId;
    }
    button.disabled = !trainingPlanCanSaveBlockTemplate(item);
  }
}

function renderTrainingPlanSaveBackAudiences() {
  const select = trainingPlanElements.saveTemplateAudience;
  if (!select) return;
  select.replaceChildren();
  if (trainingPlanSaveBackAudiences.length === 0) {
    const option = document.createElement("option");
    option.value = "";
    option.textContent = "Keine aktive Trainingsgruppe verfügbar";
    select.append(option);
    select.value = "";
    return;
  }
  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = "Trainingsgruppe auswählen";
  select.append(placeholder);
  for (const audience of trainingPlanSaveBackAudiences) {
    const option = document.createElement("option");
    option.value = audience.id;
    option.textContent =
      audience.shortName && audience.shortName !== audience.name
        ? audience.name + " (" + audience.shortName + ")"
        : audience.name;
    select.append(option);
  }
  select.value = "";
}

function closeTrainingPlanSaveTemplate(force) {
  if (!force && trainingPlanSaveBackBusy) return false;
  trainingPlanSaveBackOperation += 1;
  trainingPlanSaveBackBusy = false;
  trainingPlanSaveBackItemId = null;
  trainingPlanSaveBackAudiences = [];
  if (trainingPlanElements.saveTemplate) {
    trainingPlanElements.saveTemplate.hidden = true;
  }
  if (trainingPlanElements.saveTemplateName) {
    trainingPlanElements.saveTemplateName.value = "";
  }
  renderTrainingPlanSaveBackAudiences();
  showMessage(trainingPlanElements.saveTemplateMessage, "");
  refreshTrainingPlanTemplateControls();
  refreshTrainingPlanSaveBackButtons();
  refreshTrainingPlanGroupEditorActions();
  return true;
}

async function openTrainingPlanSaveTemplate(item) {
  if (!trainingPlanCanSaveBlockTemplate(item)) return;
  trainingPlanSaveBackItemId = item.itemId;
  trainingPlanSaveBackBusy = true;
  const operation = ++trainingPlanSaveBackOperation;
  trainingPlanSaveBackAudiences = [];
  refreshTrainingPlanTemplateControls();
  if (trainingPlanElements.saveTemplate) {
    trainingPlanElements.saveTemplate.hidden = false;
  }
  if (trainingPlanElements.saveTemplateName) {
    trainingPlanElements.saveTemplateName.value = item.name;
  }
  renderTrainingPlanSaveBackAudiences();
  showMessage(trainingPlanElements.saveTemplateMessage, "");
  if (trainingPlanElements.saveTemplateConfirm) {
    trainingPlanElements.saveTemplateConfirm.disabled = true;
  }

  try {
    const payload = await requestJson(
      "/api/modules/training-plans/block-template-save-options",
    );
    if (
      !Array.isArray(payload?.audiences) ||
      !payload.audiences.every(isTrainingPlanOverviewGroup)
    ) {
      throw new Error("INVALID_TRAINING_PLAN_TEMPLATE_AUDIENCES");
    }
    if (
      operation !== trainingPlanSaveBackOperation ||
      trainingPlanSaveBackItemId !== item.itemId
    ) return;
    trainingPlanSaveBackAudiences = payload.audiences.slice();
    renderTrainingPlanSaveBackAudiences();
    if (trainingPlanSaveBackAudiences.length === 0) {
      showMessage(
        trainingPlanElements.saveTemplateMessage,
        "Es ist keine aktive Trainingsgruppe für eine Blockvorlage verfügbar.",
      );
    }
  } catch (error) {
    if (operation !== trainingPlanSaveBackOperation) return;
    trainingPlanSaveBackAudiences = [];
    renderTrainingPlanSaveBackAudiences();
    showMessage(
      trainingPlanElements.saveTemplateMessage,
      error?.status === 403
        ? "Du hast keine Berechtigung, Blockvorlagen anzulegen."
        : "Die Trainingsgruppen konnten nicht geladen werden.",
    );
  } finally {
    if (operation === trainingPlanSaveBackOperation) {
      trainingPlanSaveBackBusy = false;
      refreshTrainingPlanTemplateControls();
      refreshTrainingPlanSaveBackControls();
      refreshTrainingPlanSaveBackButtons();
    }
  }
}

function refreshTrainingPlanSaveBackControls() {
  const audienceId =
    trainingPlanElements.saveTemplateAudience?.value || "";
  const name = (trainingPlanElements.saveTemplateName?.value || "").trim();
  const blocked =
    trainingPlanSaveBackBusy ||
    trainingPlanSaveBackItemId === null ||
    audienceId.length === 0 ||
    name.length === 0;
  if (trainingPlanElements.saveTemplateName) {
    trainingPlanElements.saveTemplateName.disabled =
      trainingPlanSaveBackBusy;
  }
  if (trainingPlanElements.saveTemplateAudience) {
    trainingPlanElements.saveTemplateAudience.disabled =
      trainingPlanSaveBackBusy ||
      trainingPlanSaveBackAudiences.length === 0;
  }
  if (trainingPlanElements.saveTemplateConfirm) {
    trainingPlanElements.saveTemplateConfirm.disabled = blocked;
  }
  if (trainingPlanElements.saveTemplateCancel) {
    trainingPlanElements.saveTemplateCancel.disabled =
      trainingPlanSaveBackBusy;
  }
}

async function saveTrainingPlanBlockTemplate() {
  if (
    trainingPlanSaveBackBusy ||
    trainingPlanSaveBackItemId === null ||
    trainingPlanDirty ||
    trainingPlanConflict ||
    trainingPlanSaveBusy ||
    trainingPlanTemplateBusy ||
    trainingPlanSelected === null
  ) return;

  const audienceId =
    trainingPlanElements.saveTemplateAudience?.value || "";
  const name = (trainingPlanElements.saveTemplateName?.value || "").trim();
  if (audienceId.length === 0 || name.length === 0) return;

  const itemId = trainingPlanSaveBackItemId;
  const selectedPlan = trainingPlanSelected;
  const operation = ++trainingPlanSaveBackOperation;
  trainingPlanSaveBackBusy = true;
  refreshTrainingPlanTemplateControls();
  refreshTrainingPlanSaveBackControls();
  refreshTrainingPlanSaveBackButtons();
  showMessage(trainingPlanElements.saveTemplateMessage, "");

  try {
    const payload = await requestJson(
      "/api/modules/training-plans/block-templates",
      {
        method: "POST",
        body: JSON.stringify({
          planId: selectedPlan.id,
          blockItemId: itemId,
          expectedRevision: selectedPlan.currentRevision,
          audienceId,
          name,
        }),
      },
    );
    const template = payload?.template;
    if (!isTrainingPlanSavedBlockTemplate(template)) {
      throw new Error("INVALID_TRAINING_PLAN_SAVED_TEMPLATE");
    }
    if (operation !== trainingPlanSaveBackOperation) return;

    trainingPlanBlockTemplates = trainingPlanBlockTemplates
      .filter((candidate) => candidate.id !== template.id)
      .concat([
        {
          id: template.id,
          currentRevision: template.currentRevision,
          name: template.name,
          audienceName: template.audienceName,
          durationMinutes: template.durationMinutes,
          exerciseCount: template.exerciseCount,
        },
      ])
      .sort(
        (left, right) =>
          left.name.localeCompare(right.name, "de", {
            sensitivity: "base",
          }) || left.id.localeCompare(right.id),
      );
    renderTrainingPlanBlockTemplates();
    closeTrainingPlanSaveTemplate(true);
    trainingPlanSetSaveState("saved", "Vorlage angelegt");
  } catch (error) {
    if (operation !== trainingPlanSaveBackOperation) return;
    let message = "Die Blockvorlage konnte nicht angelegt werden.";
    if (error?.status === 403) {
      message = "Du hast keine Berechtigung, Blockvorlagen anzulegen.";
    } else if (error?.status === 409) {
      message =
        "Der Trainingsplan wurde inzwischen geändert. Bitte zuerst neu laden.";
    } else if (error?.status === 404) {
      message =
        "Der gespeicherte Planblock ist nicht mehr verfügbar. Bitte neu laden.";
    } else if (error?.status === 400) {
      message =
        "Dieser Planblock lässt sich nicht eindeutig als Blockvorlage abbilden. Prüfe Katalogübungen und Planwerte.";
    }
    showMessage(trainingPlanElements.saveTemplateMessage, message);
  } finally {
    if (operation === trainingPlanSaveBackOperation) {
      trainingPlanSaveBackBusy = false;
      refreshTrainingPlanSaveBackControls();
      refreshTrainingPlanSaveBackButtons();
    }
  }
}

function trainingPlanBlockDraftFromTemplate(template) {
  return {
    kind: "block",
    itemId: null,
    sourceBlockId: template.item.sourceBlockId,
    sourceBlockRevision: template.item.sourceBlockRevision,
    name: template.item.name,
    durationMinutes: template.item.durationMinutes,
    note: template.item.note || "",
    exercises: template.item.exercises.map((exercise) => ({
      itemId: null,
      sourceExerciseId: exercise.sourceExerciseId,
      name: exercise.name,
      sets: exercise.sets || "",
      repetitions: exercise.repetitions || "",
      amount: exercise.amount || "",
      unit: exercise.unit || "",
      comment: exercise.comment || "",
    })),
  };
}

async function addTrainingPlanBlockTemplate() {
  if (
    !trainingPlanDraft ||
    !trainingPlanEditorDate ||
    !trainingPlansCanEdit ||
    trainingPlanConflict ||
    trainingPlanSaveBusy ||
    trainingPlanTemplateBusy ||
    trainingPlanSaveBackBusy
  ) return false;

  const summary = selectedTrainingPlanBlockTemplate();
  if (summary === null) return false;

  const editorDate = trainingPlanEditorDate;
  trainingPlanTemplateBusy = true;
  refreshTrainingPlanTemplateControls();
  renderTrainingPlanItems();
  showMessage(trainingPlanElements.editorMessage, "");

  try {
    const payload = await requestJson(
      "/api/modules/training-plans/block-templates/" +
        encodeURIComponent(summary.id) +
        "?revision=" +
        encodeURIComponent(String(summary.currentRevision)),
    );
    const template = payload?.template;
    if (
      !isTrainingPlanBlockTemplate(template) ||
      template.id !== summary.id ||
      template.currentRevision !== summary.currentRevision
    ) {
      throw new Error("INVALID_TRAINING_PLAN_BLOCK_TEMPLATE");
    }
    if (
      trainingPlanEditorDate !== editorDate ||
      !trainingPlanDraft
    ) {
      return false;
    }

    trainingPlanDraft.items.push(
      trainingPlanBlockDraftFromTemplate(template),
    );
    if (trainingPlanElements.blockTemplate) {
      trainingPlanElements.blockTemplate.value = "";
    }
    markTrainingPlanDirty(true);
    return true;
  } catch (error) {
    if (error?.status === 404) {
      trainingPlanBlockTemplates = trainingPlanBlockTemplates.filter(
        (template) =>
          !(
            template.id === summary.id &&
            template.currentRevision === summary.currentRevision
          ),
      );
      renderTrainingPlanBlockTemplates();
      showMessage(
        trainingPlanElements.editorMessage,
        "Die Blockvorlage wurde geändert oder archiviert. Bitte neu auswählen.",
      );
    } else {
      showMessage(
        trainingPlanElements.editorMessage,
        "Die Blockvorlage konnte nicht geladen werden.",
      );
    }
    return false;
  } finally {
    trainingPlanTemplateBusy = false;
    renderTrainingPlanItems();
    refreshTrainingPlanEditorState();
  }
}

`;
