/** B10: one ordered fragment of the SAME classic browser script; not a separate runtime module. */
export const ULC_TRAINING_PLAN_PICKER_SCRIPT = `async function openTrainingPlanPicker(mode, focus = null) {
  trainingPlanInsertFocus = focus;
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
  if (trainingPlanElements.pickerFilter) {
    trainingPlanElements.pickerFilter.hidden = mode !== "exercise";
    trainingPlanElements.pickerFilter.setAttribute("aria-expanded", "false");
  }
  if (trainingPlanElements.pickerCategoryWrap) trainingPlanElements.pickerCategoryWrap.hidden = true;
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
      const payload = await requestJson(typeof trainingPlanDelegatedSubject!=="undefined"&&trainingPlanDelegatedSubject?"/api/modules/training-plans/exercise-options":"/api/modules/exercise-catalog");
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

  ulcRenderFilterChips(document.querySelector("#training-plan-picker-chips"), [
    [trainingPlanPickerMode === "exercise" ? trainingPlanElements.pickerCategory : null, "", "Kategorie"],
  ], trainingPlanElements.pickerFilter);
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
    insertPlanItem(trainingPlanExerciseDraftFromCatalog(item));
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
  removePlanItem(index);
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

`;
