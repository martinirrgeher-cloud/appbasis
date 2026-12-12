/** B10: pure source partition, concatenated with no separator. Runtime script bytes are pinned. */
export const ULC_TRAINING_PLANS_EDITOR_SCRIPT = `function trainingPlanTextField(label, value, maxLength, editable, onInput, wide) {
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
      !payload.audiences.every(isTrainingPlanBlockTemplateAudience)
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

async function openTrainingPlanPicker(mode) {
  const generation = trainingPlanSessionGeneration;
  if (
    !trainingPlanDraft ||
    !trainingPlansCanEdit ||
    trainingPlanConflict ||
    trainingPlanSaveBusy ||
    trainingPlanTemplateBusy ||
    trainingPlanSaveBackBusy
  ) return;
  trainingPlanPickerMode = mode;
  trainingPlanPickerAddedCounts = new Map();
  if (trainingPlanElements.picker) trainingPlanElements.picker.hidden = false;
  document.body.classList.add("training-plan-picker-open");
  if (trainingPlanElements.pickerSearch) trainingPlanElements.pickerSearch.value = "";
  if (trainingPlanElements.pickerManual) {
    trainingPlanElements.pickerManual.hidden = mode !== "exercise";
  }
  if (trainingPlanElements.pickerCategoryWrap) {
    trainingPlanElements.pickerCategoryWrap.hidden = mode !== "exercise";
  }
  if (trainingPlanElements.pickerCategory) {
    trainingPlanElements.pickerCategory.value = "";
  }
  if (trainingPlanElements.pickerTitle) {
    trainingPlanElements.pickerTitle.textContent =
      mode === "exercise" ? "Übung aus Katalog" : "Trainingsblock auswählen";
  }

  if (mode === "exercise") {
    renderTrainingPlanPickerCategories();
    trainingPlanPickerLoading = true;
    renderTrainingPlanPicker();
    try {
      const payload = await requestJson("/api/modules/exercise-catalog");
      if (generation !== trainingPlanSessionGeneration) return;
      const items = payload?.catalog?.items;
      const vocabulary = payload?.catalog?.vocabulary;
      if (
        payload?.module?.moduleId !== "exercise_catalog" ||
        payload?.access?.view !== true ||
        !Array.isArray(items) ||
        !Array.isArray(vocabulary) ||
        !vocabulary.every(isExerciseCatalogOption)
      ) {
        throw new Error("INVALID_TRAINING_PLAN_EXERCISE_PICKER");
      }
      // A second trainer can add options after our last catalog load. Always
      // validate this response's items against its OWN vocabulary, then apply
      // the new options without losing an open editor's local selections.
      const priorVocabulary = exerciseCatalogVocabulary;
      let validItems = false;
      try {
        exerciseCatalogVocabulary = vocabulary.slice();
        validItems = items.every(isExerciseCatalogItem);
      } finally {
        exerciseCatalogVocabulary = priorVocabulary;
      }
      if (!validItems) throw new Error("INVALID_TRAINING_PLAN_EXERCISE_PICKER");
      applyExerciseCatalogVocabulary(vocabulary);
      exerciseCatalogItems = items.slice();
      renderTrainingPlanPickerCategories();
    } catch {
      if (generation !== trainingPlanSessionGeneration) return;
      showMessage(
        trainingPlanElements.editorMessage,
        "Der Übungskatalog konnte nicht aktualisiert werden. Der zuletzt geladene Stand bleibt verfügbar.",
      );
    } finally {
      if (generation === trainingPlanSessionGeneration) {
        trainingPlanPickerLoading = false;
        renderTrainingPlanPicker();
      }
    }
  } else {
    await refreshTrainingPlanDependencies();
    renderTrainingPlanPicker();
  }
  trainingPlanElements.pickerSearch?.focus();
}

function closeTrainingPlanPicker() {
  trainingPlanPickerMode = null;
  trainingPlanPickerLoading = false;
  if (trainingPlanElements.picker) trainingPlanElements.picker.hidden = true;
  document.body.classList.remove("training-plan-picker-open");
  if (trainingPlanElements.pickerList) trainingPlanElements.pickerList.replaceChildren();
  if (trainingPlanDirty) scheduleTrainingPlanSave();
}

function renderTrainingPlanPickerCategories() {
  const select = trainingPlanElements.pickerCategory;
  if (!select) return;
  const selected = select.value;
  select.replaceChildren();
  const all = document.createElement("option");
  all.value = "";
  all.textContent = "Alle Kategorien";
  select.append(all);
  const keys = [...new Set(
    exerciseCatalogItems
      .filter((item) => item.isActive)
      .map((item) => item.categoryKey),
  )].sort((left, right) =>
    categoryLabel(left).localeCompare(categoryLabel(right), "de"),
  );
  for (const key of keys) {
    const option = document.createElement("option");
    option.value = key;
    option.textContent = categoryLabel(key);
    select.append(option);
  }
  select.value = keys.includes(selected) ? selected : "";
}

function renderTrainingPlanPicker() {
  const container = trainingPlanElements.pickerList;
  if (!container || trainingPlanPickerMode === null) return;
  container.replaceChildren();

  const query = (trainingPlanElements.pickerSearch?.value || "")
    .trim()
    .toLocaleLowerCase("de");

  if (trainingPlanPickerLoading) {
    const loading = document.createElement("div");
    loading.className = "card";
    loading.textContent = "Wird geladen …";
    container.append(loading);
    return;
  }

  if (trainingPlanPickerMode === "exercise") {
    const categoryKey = trainingPlanElements.pickerCategory?.value || "";
    const items = exerciseCatalogItems
      .filter((item) => item.isActive)
      .filter((item) => !categoryKey || item.categoryKey === categoryKey)
      .filter((item) => {
        if (!query) return true;
        return [
          item.name,
          categoryLabel(item.categoryKey),
          ...(item.equipment || []),
        ].join(" ").toLocaleLowerCase("de").includes(query);
      })
      .slice()
      .sort((left, right) =>
        left.name.localeCompare(right.name, "de", { sensitivity: "base" }),
      );

    if (trainingPlanElements.pickerHint) {
      trainingPlanElements.pickerHint.textContent =
        "Katalogübung auswählen. Die Auswahl bleibt offen, damit mehrere Übungen nacheinander ergänzt werden können.";
    }
    if (items.length === 0) {
      const empty = document.createElement("div");
      empty.className = "card";
      empty.textContent = "Keine passende Katalogübung gefunden.";
      container.append(empty);
      return;
    }
    for (const item of items) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "training-plan-picker-option";
      button.dataset.trainingPlanPickExercise = item.id;
      const main = document.createElement("span");
      const title = document.createElement("strong");
      title.textContent = item.name;
      const meta = document.createElement("span");
      meta.textContent = [
        categoryLabel(item.categoryKey),
        item.isFavorite ? "★ Favorit" : null,
        item.equipment?.length ? item.equipment.join(", ") : null,
      ].filter(Boolean).join(" · ");
      main.append(title, meta);
      const icon = document.createElement("span");
      icon.className = "training-plan-picker-option__icon";
      const addedCount =
        trainingPlanPickerAddedCounts.get("exercise:" + item.id) || 0;
      icon.textContent = addedCount > 0 ? "✓ " + String(addedCount) + "×" : "＋";
      button.dataset.addedCount = String(addedCount);
      button.append(main, icon);
      container.append(button);
    }
    return;
  }

  const selectedGroup = trainingPlanOverviewGroups.find(
    (group) => group.id === trainingPlanSelectedOverviewGroupId,
  );
  const groupTerms = selectedGroup
    ? [selectedGroup.name, selectedGroup.shortName]
        .filter(Boolean)
        .map((value) => String(value).toLocaleLowerCase("de"))
    : [];
  const matchScore = (template) => {
    const audience = template.audienceName.toLocaleLowerCase("de");
    return groupTerms.some((term) => audience.includes(term)) ? 0 : 1;
  };
  const templates = trainingPlanBlockTemplates
    .filter((template) =>
      !query ||
      (template.name + " " + template.audienceName)
        .toLocaleLowerCase("de")
        .includes(query),
    )
    .slice()
    .sort(
      (left, right) =>
        matchScore(left) - matchScore(right) ||
        left.name.localeCompare(right.name, "de", { sensitivity: "base" }),
    );
  if (trainingPlanElements.pickerHint) {
    trainingPlanElements.pickerHint.textContent =
      "Passende Blöcke der gewählten Gruppe stehen oben. Die Auswahl bleibt für mehrere Blöcke geöffnet.";
  }
  if (templates.length === 0) {
    const empty = document.createElement("div");
    empty.className = "card";
    empty.textContent = "Keine passende Blockvorlage verfügbar.";
    container.append(empty);
    return;
  }
  for (const template of templates) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "training-plan-picker-option";
    button.dataset.trainingPlanPickBlock =
      template.id + "::" + String(template.currentRevision);
    const main = document.createElement("span");
    const title = document.createElement("strong");
    title.textContent = template.name;
    const meta = document.createElement("span");
    meta.textContent = [
      template.audienceName,
      template.durationMinutes === null
        ? null
        : String(template.durationMinutes) + " Min.",
      String(template.exerciseCount) + " Übung" +
        (template.exerciseCount === 1 ? "" : "en"),
    ].filter(Boolean).join(" · ");
    main.append(title, meta);
    const icon = document.createElement("span");
    icon.className = "training-plan-picker-option__icon";
    const addedCount =
      trainingPlanPickerAddedCounts.get(
        "block:" + template.id + "::" + String(template.currentRevision),
      ) || 0;
    icon.textContent = addedCount > 0 ? "✓ " + String(addedCount) + "×" : "＋";
    button.dataset.addedCount = String(addedCount);
    button.append(main, icon);
    container.append(button);
  }
}

function trainingPlanPickerRecordAdded(key) {
  const count = trainingPlanPickerAddedCounts.get(key) || 0;
  trainingPlanPickerAddedCounts.set(key, count + 1);
  renderTrainingPlanPicker();
}

function trainingPlanExerciseDraftFromCatalog(item) {
  const defaults = new Map(
    (item.parameters || [])
      .filter((parameter) => parameter.defaultValue !== null)
      .map((parameter) => [parameter.key, parameter.defaultValue]),
  );
  const sets = defaults.get("sets") || "";
  const repetitions = defaults.get("repetitions") || "";
  const numeric = (item.parameters || []).filter((parameter) =>
    parameter.key !== "sets" &&
    parameter.key !== "repetitions" &&
    parameter.inputType === "number");
  const withDefault = numeric.filter((parameter) =>
    defaults.has(parameter.key));
  const primary = withDefault[0] ||
    (numeric.length === 1 ? numeric[0] : null);
  const additional = (item.parameters || [])
    .filter(
      (parameter) =>
        parameter.key !== "sets" &&
        parameter.key !== "repetitions" &&
        parameter !== primary &&
        defaults.has(parameter.key),
    )
    .map((parameter) =>
      parameter.label + ": " + defaults.get(parameter.key) +
      (parameter.unit ? " " + parameter.unit : ""),
    )
    .join(" · ");

  return {
    kind: "exercise",
    itemId: null,
    sourceExerciseId: item.id,
    name: item.name,
    sets,
    repetitions,
    amount: primary ? defaults.get(primary.key) || "" : "",
    unit: primary && defaults.get(primary.key) ? primary.unit : "",
    comment: additional ? "Planwerte: " + additional : "",
  };
}

async function handleTrainingPlanPickerClick(event) {
  const exerciseButton = event.target.closest("[data-training-plan-pick-exercise]");
  if (exerciseButton) {
    const item = exerciseCatalogItems.find(
      (candidate) =>
        candidate.id === exerciseButton.dataset.trainingPlanPickExercise &&
        candidate.isActive,
    );
    if (!item || !trainingPlanDraft || trainingPlanSaveBusy) return;
    trainingPlanDraft.items.push(trainingPlanExerciseDraftFromCatalog(item));
    markTrainingPlanDirty(true);
    trainingPlanSetSaveState("dirty", "Übung hinzugefügt");
    trainingPlanPickerRecordAdded("exercise:" + item.id);
    return;
  }

  const blockButton = event.target.closest("[data-training-plan-pick-block]");
  if (blockButton) {
    const value = blockButton.dataset.trainingPlanPickBlock || "";
    if (trainingPlanElements.blockTemplate) {
      trainingPlanElements.blockTemplate.value = value;
    }
    const added = await addTrainingPlanBlockTemplate();
    if (added) {
      trainingPlanPickerRecordAdded("block:" + value);
      trainingPlanSetSaveState("dirty", "Block hinzugefügt");
    }
  }
}

function newTrainingPlanExerciseDraft() {
  return {
    kind: "exercise",
    itemId: null,
    sourceExerciseId: null,
    name: "Neue Übung",
    sets: "",
    repetitions: "",
    amount: "",
    unit: "",
    comment: "",
  };
}

function newTrainingPlanBlockDraft() {
  return {
    kind: "block",
    itemId: null,
    sourceBlockId: null,
    sourceBlockRevision: null,
    name: "Neuer Block",
    durationMinutes: null,
    note: "",
    exercises: [],
  };
}

function trainingPlanMoveItem(index, delta) {
  if (
    !trainingPlanDraft ||
    trainingPlanSaveBusy ||
    trainingPlanTemplateBusy ||
    trainingPlanSaveBackBusy
  ) return;
  const target = index + delta;
  if (target < 0 || target >= trainingPlanDraft.items.length) return;
  const values = trainingPlanDraft.items;
  [values[index], values[target]] = [values[target], values[index]];
  markTrainingPlanDirty(true);
}

function trainingPlanRemoveItem(index) {
  if (
    !trainingPlanDraft ||
    trainingPlanSaveBusy ||
    trainingPlanTemplateBusy ||
    trainingPlanSaveBackBusy
  ) return;
  trainingPlanDraft.items.splice(index, 1);
  markTrainingPlanDirty(true);
}

function trainingPlanMoveChild(itemIndex, childIndex, delta) {
  if (
    !trainingPlanDraft ||
    trainingPlanSaveBusy ||
    trainingPlanTemplateBusy ||
    trainingPlanSaveBackBusy
  ) return;
  const block = trainingPlanDraft.items[itemIndex];
  if (block?.kind !== "block") return;
  const target = childIndex + delta;
  if (target < 0 || target >= block.exercises.length) return;
  [block.exercises[childIndex], block.exercises[target]] =
    [block.exercises[target], block.exercises[childIndex]];
  markTrainingPlanDirty(true);
}

function trainingPlanRemoveChild(itemIndex, childIndex) {
  if (
    !trainingPlanDraft ||
    trainingPlanSaveBusy ||
    trainingPlanTemplateBusy ||
    trainingPlanSaveBackBusy
  ) return;
  const block = trainingPlanDraft.items[itemIndex];
  if (block?.kind !== "block") return;
  block.exercises.splice(childIndex, 1);
  markTrainingPlanDirty(true);
}

function markTrainingPlanDirty(render) {
  if (
    !trainingPlanDraft ||
    !trainingPlansCanEdit ||
    trainingPlanConflict
  ) return;
  trainingPlanDirty = true;
  trainingPlanChangeVersion += 1;
  trainingPlanAutoSavePaused = false;
  // Keep a same-identity, same-day recovery copy before any delayed network
  // write. Never persist a session token or a whole organization snapshot.
  trainingPlanWriteLeaveBackup(trainingPlanSelected);
  trainingPlanSetSaveState("dirty", "Speichert automatisch …");
  refreshTrainingPlanSaveBackButtons();
  refreshTrainingPlanEditorState();
  if (render) renderTrainingPlanItems();
  scheduleTrainingPlanSave();
}

function cancelTrainingPlanAutoSave() {
  if (trainingPlanAutoSaveTimer !== null) {
    clearTimeout(trainingPlanAutoSaveTimer);
    trainingPlanAutoSaveTimer = null;
  }
}

function trainingPlanIsOffline() {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

function scheduleTrainingPlanSave() {
  cancelTrainingPlanAutoSave();
  if (!trainingPlanDraft || !trainingPlanEditorDate || !trainingPlanDirty ||
      !trainingPlansCanEdit || trainingPlanConflict || trainingPlanAutoSavePaused ||
      trainingPlanIsOffline()) return;
  trainingPlanAutoSaveTimer = setTimeout(() => {
    trainingPlanAutoSaveTimer = null;
    if (trainingPlanTemplateBusy || trainingPlanSaveBackBusy ||
        trainingPlanPickerMode !== null) {
      // Choosing exercises/blocks changes the item structure. Defer the
      // snapshot until the picker closes to avoid an ID-shape mismatch.
      scheduleTrainingPlanSave();
      return;
    }
    void saveTrainingPlan();
  }, TRAINING_PLAN_AUTOSAVE_DELAY_MS);
}

async function saveTrainingPlanUntilClean() {
  cancelTrainingPlanAutoSave();
  while (trainingPlanDirty) {
    const saved = await saveTrainingPlan();
    if (!saved) return false;
  }
  return true;
}

// All manual, automatic and leave-triggered writes join one active request.
// The trailing dirty revision is saved only after the first request has
// returned its new CAS revision; no parallel writes against a stale revision.
function saveTrainingPlan() {
  cancelTrainingPlanAutoSave();
  if (trainingPlanSaveInFlight) return trainingPlanSaveInFlight;
  const generation = trainingPlanSessionGeneration;
  const attempt = performTrainingPlanSave();
  trainingPlanSaveInFlight = attempt;
  return attempt.finally(() => {
    if (generation !== trainingPlanSessionGeneration) return;
    if (trainingPlanSaveInFlight === attempt) trainingPlanSaveInFlight = null;
    if (trainingPlanDirty && !trainingPlanConflict && !trainingPlanAutoSavePaused) {
      scheduleTrainingPlanSave();
    }
  });
}

function sameTrainingPlanUsageRecovery(pending, subjectId, planDate) {
  return pending !== null &&
    pending.subjectId === subjectId &&
    pending.planDate === planDate &&
    pending.sessionGeneration === trainingPlanSessionGeneration &&
    pending.identityId === trainingPlanSessionIdentityId;
}

async function completeVerifiedTrainingPlanUsage(pending) {
  const result = await requestJson(
    "/api/modules/training-plans/" +
      encodeURIComponent(pending.planId) +
      "/finalize-usage",
    {
      method: "POST",
      body: JSON.stringify({ expectedRevision: pending.currentRevision }),
    },
  );
  const plan = result?.plan;
  if (
    result?.usageReconciled !== true ||
    !isTrainingPlanSnapshot(plan) ||
    plan.id !== pending.planId ||
    plan.currentRevision !== pending.currentRevision ||
    plan.subjectId !== pending.subjectId ||
    plan.planDate !== pending.planDate
  ) {
    throw new Error("INVALID_TRAINING_PLAN_USAGE_RECOVERY");
  }
  return result;
}

async function finalizeTrainingPlanUsageRecovery(pending) {
  const result = await completeVerifiedTrainingPlanUsage(pending);
  if (trainingPlanUsageRecovery === pending) trainingPlanUsageRecovery = null;
  return result;
}

// The multi-athlete distribution flow also persists the target plan before
// booking its sourced blocks. On a partial 409 the same recipient must be
// finalized; repeating /copy instead would only cause a target-occupied 409.
async function requestTrainingPlanCopyWithUsageRecovery(
  sourcePlanId,
  expectedSourceRevision,
  subjectId,
  targetDate,
) {
  const key = JSON.stringify([
    sourcePlanId,
    expectedSourceRevision,
    subjectId,
    targetDate,
  ]);
  const previous = trainingPlanDistributionUsageRecovery.get(key);
  if (
    previous &&
    previous.sessionGeneration === trainingPlanSessionGeneration &&
    previous.identityId === trainingPlanSessionIdentityId
  ) {
    const result = await completeVerifiedTrainingPlanUsage(previous);
    trainingPlanDistributionUsageRecovery.delete(key);
    return result;
  }
  trainingPlanDistributionUsageRecovery.delete(key);
  try {
    return await requestJson(
      "/api/modules/training-plans/" +
        encodeURIComponent(sourcePlanId) +
        "/copy",
      {
        method: "POST",
        body: JSON.stringify({
          expectedSourceRevision,
          targetSubjectId: subjectId,
          targetDate,
        }),
      },
    );
  } catch (error) {
    if (
      error?.status !== 409 ||
      error?.code !== "ULC_TRAINING_PLAN_USAGE_INCOMPLETE" ||
      typeof error?.planId !== "string" ||
      error.planId.trim() !== error.planId ||
      error.planId.length === 0 ||
      !Number.isSafeInteger(error?.currentRevision) ||
      error.currentRevision < 1
    ) {
      throw error;
    }
    const pending = {
      planId: error.planId,
      currentRevision: error.currentRevision,
      subjectId,
      planDate: targetDate,
      sessionGeneration: trainingPlanSessionGeneration,
      identityId: trainingPlanSessionIdentityId,
    };
    trainingPlanDistributionUsageRecovery.set(key, pending);
    const result = await completeVerifiedTrainingPlanUsage(pending);
    trainingPlanDistributionUsageRecovery.delete(key);
    return result;
  }
}

async function requestTrainingPlanSaveWithUsageRecovery(
  writePlan,
  subjectId,
  planDate,
) {
  if (sameTrainingPlanUsageRecovery(trainingPlanUsageRecovery, subjectId, planDate)) {
    // A previous POST has *already* saved the plan. Only complete its usage
    // booking, even if the user clicked the normal retry/save control.
    return finalizeTrainingPlanUsageRecovery(trainingPlanUsageRecovery);
  }
  trainingPlanUsageRecovery = null;
  try {
    return await writePlan();
  } catch (error) {
    if (
      error?.status !== 409 ||
      error?.code !== "ULC_TRAINING_PLAN_USAGE_INCOMPLETE" ||
      typeof error?.planId !== "string" ||
      error.planId.trim() !== error.planId ||
      error.planId.length === 0 ||
      !Number.isSafeInteger(error?.currentRevision) ||
      error.currentRevision < 1
    ) {
      throw error;
    }
    // The same authenticated response supplies the persisted plan identity,
    // never guessed from the draft or a client-created ID.
    const pending = {
      planId: error.planId,
      currentRevision: error.currentRevision,
      subjectId,
      planDate,
      sessionGeneration: trainingPlanSessionGeneration,
      identityId: trainingPlanSessionIdentityId,
    };
    trainingPlanUsageRecovery = pending;
    return finalizeTrainingPlanUsageRecovery(pending);
  }
}

async function performTrainingPlanSave() {
  if (
    !trainingPlanDraft ||
    !trainingPlanEditorDate ||
    !trainingPlansCanEdit ||
    trainingPlanConflict
  ) return false;
  if (!trainingPlanDirty) return true;
  if (trainingPlanIsOffline()) {
    // No request was sent: the same-day recovery draft remains intact.
    trainingPlanSetSaveState("dirty", "Offline – noch nicht gespeichert");
    showMessage(trainingPlanElements.editorMessage,
      "Keine Internetverbindung. Der Entwurf bleibt auf diesem Gerät erhalten.");
    return false;
  }
  if (
    trainingPlanSaveBusy ||
    trainingPlanTemplateBusy ||
    trainingPlanSaveBackBusy
  ) {
    return false;
  }

  trainingPlanSaveBusy = true;
  refreshTrainingPlanEditorState();
  const version = trainingPlanChangeVersion;
  const existing = trainingPlanSelected;
  const subjectId = trainingPlanSelectedSubjectId;
  const planDate = trainingPlanEditorDate;
  const generation = trainingPlanSessionGeneration;
  const identityId = trainingPlanSessionIdentityId;
  const draft = trainingPlanDraft;
  const isCurrent = () =>
    generation === trainingPlanSessionGeneration &&
    identityId === trainingPlanSessionIdentityId &&
    draft === trainingPlanDraft &&
    subjectId === trainingPlanSelectedSubjectId &&
    planDate === trainingPlanEditorDate;
  trainingPlanSetSaveState("saving", "Speichert …");

  try {
    const draftPayload = trainingPlanDraftPayload(trainingPlanDraft, existing !== null);
    const payload = await requestTrainingPlanSaveWithUsageRecovery(
      () => existing
        ? requestJson(
            "/api/modules/training-plans/" +
              encodeURIComponent(existing.id) +
              "/update",
            {
              method: "POST",
              headers: { "X-ULC-Training-Plan-Contract": "t52-v3" },
              body: JSON.stringify({
                expectedRevision: existing.currentRevision,
                ...draftPayload,
              }),
            },
          )
        : requestJson("/api/modules/training-plans", {
            method: "POST",
            body: JSON.stringify({
              subjectId,
              planDate,
              ...draftPayload,
            }),
          }),
      subjectId,
      planDate,
    );

    const saved = payload?.plan;
    if (
      !isTrainingPlanSnapshot(saved) ||
      saved.subjectId !== subjectId ||
      saved.planDate !== planDate
    ) {
      throw new Error("INVALID_TRAINING_PLAN_SAVE");
    }

    if (!isCurrent()) return false;
    trainingPlanApplySavedIds(draft, saved.revision.items);
    trainingPlanSelected = saved;
    replaceTrainingPlanWeekSnapshot(saved);
    if (trainingPlanChangeVersion === version) {
      trainingPlanDirty = false;
      trainingPlanClearLeaveBackup(subjectId, planDate);
      trainingPlanSetSaveState("saved", "Automatisch gespeichert");
    } else {
      // A user can continue typing while a request is in flight. The first
      // server response supplies the next expectedRevision for the trailing
      // save; the newer local draft must stay in recovery storage.
      trainingPlanDirty = true;
      trainingPlanWriteLeaveBackup(saved);
      trainingPlanSetSaveState("dirty", "Weitere Änderungen …");
    }
    showMessage(trainingPlanElements.editorMessage, "");
    if (trainingPlanElements.retry) trainingPlanElements.retry.hidden = true;
    renderTrainingPlanWeek();
    replaceTrainingPlanOverviewSummary(saved);
    if (trainingPlanViewMode === "group") renderTrainingPlanOverview();
    return true;
  } catch (error) {
    if (!isCurrent()) return false;
    trainingPlanAutoSavePaused = true;
    if (
      error?.status === 409 &&
      (error?.code === "TRAINING_PLAN_CONFLICT" ||
        error?.code === "TRAINING_PLAN_TARGET_OCCUPIED")
    ) {
      trainingPlanConflict = true;
      trainingPlanDirty = true;
      trainingPlanSetSaveState("conflict", "Konflikt");
      showMessage(
        trainingPlanElements.editorMessage,
        "Der Plan wurde inzwischen geändert. Bitte den aktuellen Stand neu laden.",
      );
      if (trainingPlanElements.reload) trainingPlanElements.reload.hidden = false;
    } else {
      trainingPlanDirty = true;
      const bookingPending = sameTrainingPlanUsageRecovery(
        trainingPlanUsageRecovery,
        subjectId,
        planDate,
      );
      trainingPlanSetSaveState(
        "error",
        bookingPending ? "Nutzungsbuchung offen" : "Speichern fehlgeschlagen",
      );
      showMessage(
        trainingPlanElements.editorMessage,
        bookingPending
          ? 'Der Trainingsplan wurde bereits gespeichert. Nur die Nutzungsbuchung ist noch offen. Mit "Erneut speichern" wird ausschließlich diese Buchung abgeschlossen.'
          : error?.status === 400
            ? "Bitte Eingaben prüfen. Der Plan wurde nicht gespeichert."
            : "Speicherergebnis unklar. Bitte Verbindung und aktuellen Plan prüfen, bevor du erneut speicherst.",
      );
      if (trainingPlanElements.retry) trainingPlanElements.retry.hidden = false;
    }
    return false;
  } finally {
    if (isCurrent()) {
      trainingPlanSaveBusy = false;
      if (trainingPlanConflict) {
        renderTrainingPlanItems();
      }
      refreshTrainingPlanEditorState();
    }
  }
}

`;
