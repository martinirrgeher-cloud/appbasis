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

  for (const id of ["plan-focus","plan-history"]) {
    const button = document.querySelector("#"+id);
    if (button) { button.hidden = !editable; button.disabled = !structural; }
  }
  const picker = document.querySelector("#plan-focus");
  if (picker) renderFocusOptions(picker);
  const focuses = trainingPlanDraft.focuses || [];
  if (trainingPlanDraft.items.length === 0 && !focuses.length) {
    const empty = document.createElement("p");
    empty.className = "settings-note";
    empty.textContent = editable
      ? "Noch keine Inhalte. Füge eine Übung oder einen Block hinzu."
      : "Keine Inhalte eingetragen.";
    container.append(empty);
    return;
  }

  let parent = container;
  let next = 0;
  function boundaries(index) {
    while (focuses[next]?.start === index) {
      parent = renderPlanFocus(container, focuses[next], next, structural);
      next++;
    }
  }
  trainingPlanDraft.items.forEach((item, index) => {
    boundaries(index);
    const card = document.createElement("details");
    card.className = "training-plan-item";
    card.open = expandedPlanItems.has(item);
    card.ontoggle = () => card.open ? expandedPlanItems.add(item) : expandedPlanItems.delete(item);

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
    parent.append(card);
    planFocusTarget(item, index, structural, parent, card);
  });
  boundaries(trainingPlanDraft.items.length);
}

let trainingPlanInsertFocus = null;
let trainingPlanSelection = null;
const closedFocuses = new WeakSet();
const expandedPlanItems = new WeakSet();

function insertPlanItem(item, focus = trainingPlanInsertFocus) {
  const { items, focuses = [] } = trainingPlanDraft;
  const target = focuses.indexOf(focus);
  const position = focuses[target + 1]?.start ?? items.length;
  items.splice(position, 0, item);
  for (const later of focuses.slice(target + 1)) later.start++;
}

function removePlanItem(index) {
  for (const section of trainingPlanDraft.focuses || []) {
    if (section.start > index) section.start--;
  }
  return trainingPlanDraft.items.splice(index, 1)[0];
}

function movePlanFocus(index, delta) {
  if (trainingPlanSaveBusy || trainingPlanConflict || trainingPlanTemplateBusy || trainingPlanSaveBackBusy) return;
  const { focuses, items } = trainingPlanDraft;
  const parts = focuses.map((focus, i) => ({
    focus, contents: items.slice(focus.start, focuses[i + 1]?.start ?? items.length),
  }));
  items.length = focuses[0].start;
  parts.splice(index + delta, 0, parts.splice(index, 1)[0]);
  trainingPlanDraft.focuses = parts.map(({focus, contents}) => {
    focus.start = items.length;
    items.push(...contents);
    return focus;
  });
  markTrainingPlanDirty(true);
}

function renderFocusOptions(select, current) {
  select.replaceChildren();
  const categories = exerciseCatalogReady ? trainingBlockAvailableCategories() : [];
  if (!current) select.add(new Option(categories.length ? "＋ Schwerpunkt" : "Keine Kategorie verfügbar", ""));
  else if (!categories.some(c => c.label === current)) {
    const historical = new Option(current, current);
    historical.disabled = true;
    select.add(historical);
  }
  for (const {key,label} of categories) select.add(new Option(categoryLabel(key),label));
  select.value = current || "";
  if (!categories.length) select.disabled = true;
}

function renderPlanFocus(container, focus, i, enabled) {
  const { focuses, items } = trainingPlanDraft;
  const section = document.createElement("details");
  section.className = "plan-focus";
  section.open = !closedFocuses.has(focus);
  section.ontoggle = () => section.open ? closedFocuses.delete(focus) : closedFocuses.add(focus);
  const heading = document.createElement("summary");
  const end = focuses[i+1]?.start ?? items.length;
  const title = () => { heading.textContent = focus.name + " · " + (end - focus.start); };
  title();
  section.append(heading);
  container.append(section);
  if (!trainingPlansCanEdit) return section;
  const tools = document.createElement("div");
  tools.className = "plan-focus-tools";
  const name = document.createElement("select");
  name.setAttribute("aria-label", "Schwerpunkt");
  name.disabled = !enabled;
  renderFocusOptions(name,focus.name);
  name.onchange = () => { focus.name = name.value; title(); markTrainingPlanDirty(); };
  tools.append(name, trainingPlanActionButtons(i, focuses.length, enabled,
    () => movePlanFocus(i,-1), () => movePlanFocus(i,1), () => {
      if (trainingPlanSaveBusy || trainingPlanConflict || trainingPlanTemplateBusy || trainingPlanSaveBackBusy) return;
      if (end > focus.start && !confirm("Schwerpunkt entfernen und Inhalte behalten?")) return;
      focuses.splice(i,1);
      markTrainingPlanDirty(true);
    }));
  function action(label, run) {
    const button = trainingPlanMiniButton(label, label, run);
    button.className = "button button--secondary";
    button.disabled = !enabled;
    tools.append(button);
  }
  action("+ Übung", () => openTrainingPlanPicker("exercise", focus));
  action("+ Block", () => openTrainingPlanPicker("block", focus));
  const candidates = items.slice(focus.start,end).filter(item => item.kind === "exercise");
  if (candidates.length) action("Als Block speichern", async () => {
    const selected = candidates;
    const draft = trainingPlanDraft;
    if (trainingPlanDirty && !await saveTrainingPlanUntilClean()) return;
    if (draft !== trainingPlanDraft || !selected.every(item => item.itemId && draft.items.includes(item))) return;
    await openTrainingPlanSaveTemplate({kind:"block", itemId:selected[0].itemId, name:focus.name}, selected);
  });
  section.append(tools);
  return section;
}

function planFocusTarget(item, index, enabled, parent, card) {
  const { focuses = [] } = trainingPlanDraft;
  if (!focuses.length || !trainingPlansCanEdit) return;
  const controls = document.createElement("div");
  controls.className = "plan-focus-tools";
  const select = document.createElement("select");
  select.setAttribute("aria-label", "Verschieben in");
  select.disabled = !enabled;
  select.add(new Option("Ohne Schwerpunkt", "-1"));
  focuses.forEach((f,i) => {
    select.add(new Option(f.name, String(i)));
    if (f.start <= index) select.value = String(i);
  });
  select.onchange = () => {
    if (trainingPlanSaveBusy || trainingPlanConflict) return;
    insertPlanItem(removePlanItem(index), focuses[Number(select.value)] || null);
    markTrainingPlanDirty(true);
  };
  controls.append(select);
  card.after(controls);
}

function defaultTransferGroup(groups, subject, context) {
  const valid = groups.filter(group => subject?.groupIds.includes(group.id));
  if (valid.some(group => group.id === context)) return context;
  return valid.length === 1 ? valid[0].id : "";
}

// Both dialogs begin in the editor's group. Re-evaluate memberships for
// the chosen day without using a filter value as a permission or a scope.
async function installPlanTransferFilter(group, date, render, error) {
  const draft = trainingPlanDraft;
  const editorDate = trainingPlanEditorDate;
  const athlete = trainingPlanSelectedSubjectId;
  const token = {};
  group.transferToken = token;
  let generation = 0;
  let subjects = [];
  const current = () => group.transferToken === token && draft === trainingPlanDraft &&
    athlete === trainingPlanSelectedSubjectId && editorDate === trainingPlanEditorDate;
  group.replaceChildren(new Option("Gruppe auswählen",""));
  for (const g of trainingPlanOverviewGroups) group.add(new Option(g.name,g.id));
  group.add(new Option("Alle Berechtigten","*"));
  const filter = () => {
    if (!current()) return;
    render(subjects.filter(s => (group.value === "*" || s.groupIds.includes(group.value)) &&
      (s.id !== athlete || date.value !== editorDate)));
  };
  const load = async initial => {
    const id = ++generation;
    subjects = [];
    group.disabled = true;
    date.disabled = initial;
    render([]);
    const day = initial ? editorDate : date.value;
    try {
      if (!day || !date.validity.valid) return;
      const data = await requestJson("/api/modules/training-plans/transfer-options?date=" + encodeURIComponent(day));
      if (!current() || generation !== id) return;
      if (data.date !== day || !Array.isArray(data.subjects) ||
          !data.subjects.every(s => isTrainingPlanSubject(s) && Array.isArray(s.groupIds))) throw Error("TRANSFER_OPTIONS");
      if (initial) {
        const context = trainingPlanViewMode === "group" ? trainingPlanSelectedOverviewGroupId : "";
        group.value = defaultTransferGroup(trainingPlanOverviewGroups, data.subjects.find(s => s.id === athlete),context);
      }
      subjects = data.subjects;
      group.disabled = false;
      filter();
    } catch {
      if (current() && generation === id) error("Auswahl konnte nicht geladen werden.");
    } finally {
      if (current() && generation === id) date.disabled = false;
    }
  };
  group.onchange = filter;
  date.onchange = () => load(false);
  await load(true);
}

async function loadPlanHistory() {
  const draft = trainingPlanDraft;
  const group = document.createElement("select");
  group.setAttribute("aria-label","Trainingsgruppe");
  const athlete = document.createElement("select");
  athlete.setAttribute("aria-label","Quellathlet");
  const version = trainingPlanChangeVersion;
  if (!draft || trainingPlanConflict || trainingPlanSaveBusy || !trainingPlansCanEdit) return;
  const dialog = document.createElement("dialog");
  dialog.className = "plan-history";
  const date = document.createElement("input");
  date.type = "date";
  date.value = trainingPlanEditorDate;
  date.setAttribute("aria-label", "Quelldatum");
  const preview = document.createElement("pre");
  const actions = document.createElement("div");
  actions.className = "plan-focus-tools";
  const button = (label, run) => {
    const control = trainingPlanMiniButton(label,label,run);
    control.className = "button button--secondary";
    return control;
  };
  dialog.append("Übernehmen von",group,"Quelldatum",date,"Quellathlet",athlete,preview,actions,
    button("Schließen", () => dialog.close()));
  trainingPlanElements.items.append(dialog);
  dialog.onclose = () => dialog.remove();
  dialog.showModal();
  let request = 0;
  const reset = () => {
    request++;
    actions.replaceChildren();
    preview.textContent = "";
  };
  void installPlanTransferFilter(group,date,people => {
    reset();
    athlete.replaceChildren(new Option("Athlet auswählen",""));
    for (const person of people) athlete.add(new Option(person.displayName,person.id));
    athlete.disabled = !people.length;
  }, message => { preview.textContent = message; });
  athlete.onchange = async () => {
    reset();
    const id = request;
    const day = date.value;
    const subject = athlete.value;
    if (!subject || !day || !date.validity.valid) return;
    preview.textContent = "Lädt …";
    try {
      const {plan} = await requestJson("/api/modules/training-plans/day?subjectId=" +
        encodeURIComponent(subject) + "&planDate=" + encodeURIComponent(day));
      if (request !== id || date.value !== day || draft !== trainingPlanDraft || !dialog.open) return;
      if (!isTrainingPlanSnapshot(plan) || plan.subjectId !== subject || plan.planDate !== day) {
        preview.textContent = "Kein Plan verfügbar."; return;
      }
      const source = trainingPlanDraftFromSnapshot(plan);
      const lines = [day + " · Version " + plan.currentRevision, source.note];
      for (let i=0; i<=source.items.length; i++) {
        for (const f of source.focuses.filter(f => f.start === i)) lines.push("▸ " + f.name);
        const item = source.items[i];
        if (item) lines.push(item.name + " · " + trainingPlanItemCompactSummary(item),
          ...(item.exercises || []).map(x => "  " + x.name + " · " + trainingPlanItemCompactSummary(x)));
      }
      preview.textContent = lines.join("\\n");
      const occupied = !!(trainingPlanSelected || draft.note || draft.items.length || draft.focuses?.length);
      const boundary = document.createElement("select");
      if (draft.focuses?.length && (source.focuses[0]?.start ?? source.items.length) > 0) {
        boundary.required = true;
        boundary.setAttribute("aria-label","Schwerpunkt für Inhalte ohne Zuordnung beim Ergänzen");
        renderFocusOptions(boundary);
        actions.append("Beim Ergänzen ohne Schwerpunkt zuordnen:",boundary);
      }
      function apply(append) {
        if (draft !== trainingPlanDraft || trainingPlanConflict || trainingPlanSaveBusy ||
            trainingPlanChangeVersion !== version || request !== id || date.value !== day || !trainingPlansCanEdit) return;
        if (occupied && !confirm(append ? "Tagesplan ergänzen?" : "Tagesplan ersetzen?")) return;
        const count = source.items.length + (append ? draft.items.length : 0);
        const exercises = trainingPlanExerciseCount(source.items) + (append ? trainingPlanExerciseCount(draft.items) : 0);
        if (count > 200 || exercises > 500 || (append && draft.historySources?.length >= 12)) {
          preview.textContent = "Zu viele Inhalte für einen Tagesplan."; return;
        }
        const note = [append && draft.note, source.note].filter(Boolean).join("\\n");
        if (note.length > 3000) { preview.textContent = "Gemeinsame Notiz ist zu lang."; return; }
        for (const item of source.items) {
          item.itemId = null;
          for (const child of item.exercises || []) child.itemId = null;
        }
        const offset = append ? draft.items.length : 0;
        const sections = append ? [...(draft.focuses || [])] : [];
        if (sections.length && (source.focuses[0]?.start ?? source.items.length) > 0) {
          if (!boundary.value) { boundary.reportValidity(); return; }
          sections.push({name:boundary.value, start:offset});
        }
        if (sections.length + source.focuses.length > 200) { preview.textContent = "Zu viele Schwerpunkte."; return; }
        draft.historySources = [...(append ? draft.historySources || [] : []),
          {planId:plan.id, revision:plan.currentRevision, subjectId:subject, planDate:day}];
        draft.focuses = sections.concat(source.focuses.map(f => ({...f,start:f.start+offset})));
        draft.items = append ? draft.items.concat(source.items) : source.items;
        draft.note = note;
        trainingPlanElements.note.value = note;
        dialog.close();
        markTrainingPlanDirty(true);
      }
      if (occupied) actions.append(button("Ergänzen", () => apply(true)));
      actions.append(button(occupied ? "Ersetzen" : "Übernehmen", () => apply(false)));
    } catch { if (id === request) preview.textContent = "Vorlage konnte nicht geladen werden."; }
  };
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
    child.open = expandedPlanItems.has(exercise);
    child.ontoggle = () => child.open ? expandedPlanItems.add(exercise) : expandedPlanItems.delete(exercise);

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
  if(typeof trainingPlanDelegatedSubject!=="undefined"&&trainingPlanDelegatedSubject)return false;
  return trainingPlansCanEdit &&
    !trainingPlanDirty &&
    !trainingPlanConflict &&
    !trainingPlanSaveBusy &&
    !trainingPlanTemplateBusy &&
    !trainingPlanSaveBackBusy &&
    trainingPlanSelected !== null &&
    item?.kind === "block" &&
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

let planTemplateOrigin = null;
let planAudienceIds = new Set();
let planOptionsReady = false;
function renderTrainingPlanSaveBackAudiences() {
  const container = trainingPlanElements.saveTemplateAudience;
  if (!container) return;
  container.replaceChildren();
  renderAudienceChips(container, trainingPlanSaveBackAudiences, planAudienceIds,
    !planOptionsReady || trainingPlanSaveBackBusy, audience => audience.name);
}

function selectedPlanExercises() {
  if (!trainingPlanSelection) return null;
  const checks = document.querySelectorAll("#plan-exercise-selection input");
  return trainingPlanSelection.filter((item,index) => checks[index]?.checked);
}

function closeTrainingPlanSaveTemplate(force) {
  if (!force && trainingPlanSaveBackBusy) return false;
  trainingPlanSaveBackOperation += 1;
  trainingPlanSaveBackBusy = false;
  planTemplateOrigin = null;
  trainingPlanSelection = null;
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

async function openTrainingPlanSaveTemplate(item, selection = null) {
  if (!trainingPlanCanSaveBlockTemplate(item)) return;
  planTemplateOrigin = {draft:trainingPlanDraft,version:trainingPlanChangeVersion,selectedPlan:trainingPlanSelected};
  trainingPlanSelection = selection;
  document.querySelector("#plan-replace-label").hidden = !selection;
  document.querySelector("#plan-replace").checked = !!selection;
  planAudienceIds = new Set();
  planOptionsReady = false;
  const category = document.querySelector("#plan-block-category");
  category.replaceChildren(new Option("Ohne Kategorie",""));
  for (const option of trainingBlockAvailableCategories()) {
    category.add(new Option(option.label, option.key, false, !!selection && option.label === item.name));
  }
  document.querySelector("#plan-block-duration").value = item.durationMinutes ?? "";
  document.querySelector("#plan-block-note").value = item.note || "";
  const choices = document.querySelector("#plan-exercise-selection");
  choices.hidden = !selection;
  choices.open = false;
  const list = choices.querySelector("div");
  list.replaceChildren();
  for (const exercise of selection || []) {
    const label = document.createElement("label");
    const check = document.createElement("input");
    check.type = "checkbox";
    check.checked = true;
    check.onchange = refreshTrainingPlanSaveBackControls;
    label.append(check,exercise.name);
    list.append(label);
  }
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
    planOptionsReady = true;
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
  const name = (trainingPlanElements.saveTemplateName?.value || "").trim();
  const blocked = trainingPlanSaveBackBusy || !planOptionsReady ||
    trainingPlanSaveBackItemId === null || !name || selectedPlanExercises()?.length === 0;
  renderTrainingPlanSaveBackAudiences();
  for (const control of document.querySelectorAll("#plan-block-category,#plan-block-duration,#plan-block-note,#plan-replace,#plan-exercise-selection input"))
    control.disabled = trainingPlanSaveBackBusy;
  if (trainingPlanElements.saveTemplateName) {
    trainingPlanElements.saveTemplateName.disabled =
      trainingPlanSaveBackBusy;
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

  const name = (trainingPlanElements.saveTemplateName?.value || "").trim();
  const selected = selectedPlanExercises();
  const duration = document.querySelector("#plan-block-duration");
  if (!planOptionsReady || !name || selected?.length === 0 || !duration.reportValidity()) return;
  const itemId = selected?.[0]?.itemId || trainingPlanSaveBackItemId;
  const replace = selected && document.querySelector("#plan-replace").checked;
  if (!planTemplateOrigin) return;
  const {draft, version, selectedPlan} = planTemplateOrigin;
  const unchanged = () => draft === trainingPlanDraft && version === trainingPlanChangeVersion &&
    selectedPlan === trainingPlanSelected && !trainingPlanDirty && !trainingPlanConflict;
  if (!unchanged()) {
    showMessage(trainingPlanElements.saveTemplateMessage, "Plan geändert. Bitte Auswahl erneut öffnen.");
    return;
  }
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
          ...(selected && { exerciseIds: selected.map(item => item.itemId) }),
          expectedRevision: selectedPlan.currentRevision,
          audienceIds: [...planAudienceIds],
          category: document.querySelector("#plan-block-category").value || null,
          durationMinutes: duration.value ? Number(duration.value) : null,
          note: document.querySelector("#plan-block-note").value.trim() || null,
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
    if (!unchanged()) return;
    trainingPlanSetSaveState("saved", "Vorlage angelegt");
    if (replace &&
        selected.every(item => trainingPlanDraft.items.includes(item))) {
      const first = trainingPlanDraft.items.indexOf(selected[0]);
      for (const item of selected.slice(1).reverse()) removePlanItem(trainingPlanDraft.items.indexOf(item));
      trainingPlanDraft.items[first] = {
        kind:"block", itemId:null, sourceBlockId:template.id, sourceBlockRevision:template.currentRevision,
        name:template.name, durationMinutes:template.durationMinutes, note:template.note || "",
        exercises:selected.map(item => ({...item,itemId:null})),
      };
      markTrainingPlanDirty(true);
    }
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
      setDetails: exercise.setDetails?.map(row => ({...row})) || null,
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
  const originalDraft = trainingPlanDraft;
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
      trainingPlanDraft !== originalDraft || trainingPlanEditorDate !== editorDate ||
      !trainingPlanDraft
    ) {
      return false;
    }

    insertPlanItem(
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
