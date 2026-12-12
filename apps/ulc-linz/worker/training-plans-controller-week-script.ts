/** B10: pure source partition, concatenated with no separator. Runtime script bytes are pinned. */
export const ULC_TRAINING_PLANS_WEEK_SCRIPT = `function renderTrainingPlanBlockTemplates() {
  const select = trainingPlanElements.blockTemplate;
  if (!select) return;
  const selected = select.value;
  select.replaceChildren();

  if (trainingPlanBlockTemplates.length === 0) {
    const option = document.createElement("option");
    option.value = "";
    option.textContent = "Keine verfügbare Blockvorlage";
    select.append(option);
    select.value = "";
    refreshTrainingPlanTemplateControls();
    return;
  }

  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = "Blockvorlage auswählen";
  select.append(placeholder);

  for (const template of trainingPlanBlockTemplates) {
    const option = document.createElement("option");
    option.value =
      template.id + "::" + String(template.currentRevision);
    option.textContent =
      template.name +
      " · " +
      template.audienceName +
      " · " +
      String(template.exerciseCount) +
      " Übung" +
      (template.exerciseCount === 1 ? "" : "en");
    select.append(option);
  }

  if (
    trainingPlanBlockTemplates.some(
      (template) =>
        template.id + "::" + String(template.currentRevision) === selected,
    )
  ) {
    select.value = selected;
  } else {
    select.value = "";
  }
  refreshTrainingPlanTemplateControls();
}

function selectedTrainingPlanBlockTemplate() {
  const value = trainingPlanElements.blockTemplate?.value || "";
  const separator = value.lastIndexOf("::");
  if (separator <= 0) return null;
  const id = value.slice(0, separator);
  const revision = Number(value.slice(separator + 2));
  return (
    trainingPlanBlockTemplates.find(
      (template) =>
        template.id === id &&
        template.currentRevision === revision,
    ) || null
  );
}

function refreshTrainingPlanTemplateControls() {
  const blocked =
    !trainingPlansCanEdit ||
    trainingPlanConflict ||
    trainingPlanSaveBusy ||
    trainingPlanTemplateBusy ||
    trainingPlanSaveBackBusy;
  if (trainingPlanElements.blockTemplate) {
    trainingPlanElements.blockTemplate.disabled =
      blocked || trainingPlanBlockTemplates.length === 0;
  }
  if (trainingPlanElements.addTemplate) {
    trainingPlanElements.addTemplate.disabled =
      blocked ||
      trainingPlanBlockTemplates.length === 0 ||
      selectedTrainingPlanBlockTemplate() === null;
  }
}

async function loadTrainingPlanWeek() {
  if (
    !trainingPlansReady ||
    trainingPlanWeekLoading ||
    !trainingPlanSelectedSubjectId
  ) return false;

  const generation = trainingPlanSessionGeneration;
  const requestId = ++trainingPlanWeekRequestId;
  trainingPlanWeekLoading = true;
  trainingPlanWeekLoaded = false;
  refreshTrainingPlanControls();
  renderTrainingPlanWeek();
  showMessage(trainingPlanElements.message, "");
  const subjectId = trainingPlanSelectedSubjectId;
  const weekStart = trainingPlanWeekStart;
  try {
    const payload = await requestJson(
      "/api/modules/training-plans/week?subjectId=" +
        encodeURIComponent(subjectId) +
        "&weekStart=" +
        encodeURIComponent(weekStart),
    );
    if (
      payload?.subjectId !== subjectId ||
      payload?.weekStart !== weekStart ||
      typeof payload?.weekEnd !== "string" ||
      !Array.isArray(payload?.plans) ||
      !payload.plans.every(isTrainingPlanSnapshot) ||
      payload.plans.some(
        (plan) =>
          plan.subjectId !== subjectId ||
          plan.planDate < weekStart ||
          plan.planDate > payload.weekEnd,
      ) ||
      !Array.isArray(payload?.attendance) ||
      !payload.attendance.every(isTrainingPlanAttendance) ||
      payload.attendance.some(
        (entry) =>
          entry.sessionDate < weekStart ||
          entry.sessionDate > payload.weekEnd,
      )
    ) {
      throw new Error("INVALID_TRAINING_PLAN_WEEK");
    }
    if (
      generation !== trainingPlanSessionGeneration ||
      requestId !== trainingPlanWeekRequestId ||
      trainingPlanSelectedSubjectId !== subjectId ||
      trainingPlanWeekStart !== weekStart
    ) {
      return false;
    }
    trainingPlanWeekPlans = payload.plans.slice();
    trainingPlanWeekAttendance = payload.attendance.slice();
    trainingPlanWeekLoaded = true;
    return true;
  } catch (error) {
    if (
      generation !== trainingPlanSessionGeneration ||
      requestId !== trainingPlanWeekRequestId ||
      trainingPlanSelectedSubjectId !== subjectId ||
      trainingPlanWeekStart !== weekStart
    ) {
      return false;
    }
    trainingPlanWeekPlans = [];
    trainingPlanWeekAttendance = [];
    showMessage(
      trainingPlanElements.message,
      error?.status === 400
        ? "Die ausgewählte Woche oder der Athlet ist nicht mehr verfügbar."
        : "Die Trainingswoche konnte nicht geladen werden.",
    );
    return false;
  } finally {
    if (generation !== trainingPlanSessionGeneration) return;
    const requestOutdated =
      requestId !== trainingPlanWeekRequestId ||
      trainingPlanSelectedSubjectId !== subjectId ||
      trainingPlanWeekStart !== weekStart;
    trainingPlanWeekLoading = false;
    refreshTrainingPlanControls();
    renderTrainingPlanWeek();
    if (
      requestOutdated &&
      trainingPlanViewMode === "athlete" &&
      !trainingPlanWeekLoaded &&
      trainingPlanSelectedSubjectId
    ) {
      void loadTrainingPlanWeek();
    }
  }
}

function renderTrainingPlanWeek() {
  const container = trainingPlanElements.week;
  if (!container) return;
  container.replaceChildren();

  trainingPlanUpdateWeekLabel();

  if (!trainingPlanSelectedSubjectId) {
    const empty = document.createElement("div");
    empty.className = "card";
    empty.textContent = "Für die Trainingsplanung ist kein aktiver Athlet verfügbar.";
    container.append(empty);
    return;
  }

  let renderedDays = 0;
  for (let index = 0; index < 7; index += 1) {
    const date = trainingPlanAddDays(trainingPlanWeekStart, index);
    const attendance = trainingPlanAttendanceForDate(date);
    if (
      trainingPlanWeekLoaded &&
      !trainingPlanAttendanceMatchesFilter(attendance)
    ) {
      continue;
    }

    const plan =
      trainingPlanWeekPlans.find((value) => value.planDate === date) || null;
    const card = document.createElement("article");
    card.className = "training-plan-day";
    card.dataset.hasPlan = plan ? "true" : "false";

    const button = document.createElement("button");
    button.type = "button";
    button.className = "training-plan-day__button";
    button.dataset.trainingPlanDay = date;
    button.disabled = trainingPlanWeekLoading || !trainingPlanWeekLoaded;

    const headline = document.createElement("div");
    headline.className = "training-plan-day__date";
    const day = document.createElement("strong");
    day.textContent = trainingPlanDayLabel(date);
    const shortDate = document.createElement("span");
    shortDate.textContent = trainingPlanShortDate(date);
    headline.append(day, shortDate);

    const attendanceSummary = trainingPlanAttendanceSummaryElement(attendance);

    const summary = document.createElement("div");
    summary.className = "training-plan-day__summary";
    const title = document.createElement("b");
    title.textContent = plan ? "Plan vorhanden" : "Noch kein Plan";
    const detail = document.createElement("span");
    detail.textContent = trainingPlanWeekLoading
      ? "Woche wird geladen …"
      : !trainingPlanWeekLoaded
        ? "Woche ist derzeit nicht verfügbar."
        : plan
          ? trainingPlanSummary(plan)
          : trainingPlansCanEdit
            ? "Öffnen und Training anlegen."
            : "Kein Training eingetragen.";
    summary.append(title, detail);

    button.append(headline, attendanceSummary, summary);
    card.append(button);
    container.append(card);
    renderedDays += 1;
  }

  if (
    renderedDays === 0 &&
    trainingPlanWeekLoaded &&
    trainingPlanAttendanceFilter !== "all"
  ) {
    const empty = document.createElement("div");
    empty.className = "card";
    empty.textContent = "Keine Tage entsprechen dem Anwesenheitsfilter.";
    container.append(empty);
  }
}

function trainingPlanAttendanceForDate(date) {
  return trainingPlanWeekAttendance.filter(
    (entry) => entry.sessionDate === date,
  );
}

function trainingPlanAttendanceMatchesFilter(entries) {
  if (trainingPlanAttendanceFilter === "all") return true;
  if (trainingPlanAttendanceFilter === "none") return entries.length === 0;
  return entries.some(
    (entry) => entry.status === trainingPlanAttendanceFilter,
  );
}

function trainingPlanAttendanceSummaryElement(entries) {
  const wrapper = document.createElement("div");
  wrapper.className = "training-plan-day__attendance";

  if (!trainingPlanWeekLoaded || entries.length === 0) {
    const badge = document.createElement("span");
    badge.className = "training-plan-attendance-badge";
    badge.dataset.status = "none";
    badge.textContent = trainingPlanWeekLoading
      ? "Anwesenheit wird geladen"
      : trainingPlanWeekLoaded
        ? "Kein Anwesenheitseintrag"
        : "Anwesenheit nicht verfügbar";
    wrapper.append(badge);
    return wrapper;
  }

  const counts = new Map();
  for (const entry of entries) {
    counts.set(entry.status, (counts.get(entry.status) || 0) + 1);
  }
  for (const status of ["present", "excused", "absent", "open"]) {
    const count = counts.get(status) || 0;
    if (count === 0) continue;
    const badge = document.createElement("span");
    badge.className = "training-plan-attendance-badge";
    badge.dataset.status = status;
    badge.textContent =
      trainingPlanAttendanceLabel(status) +
      (count > 1 ? " ×" + String(count) : "");
    wrapper.append(badge);
  }
  return wrapper;
}

function trainingPlanAttendanceLabel(status) {
  if (status === "present") return "Anwesend";
  if (status === "excused") return "Entschuldigt";
  if (status === "absent") return "Abwesend";
  if (status === "open") return "Offen";
  return "Kein Eintrag";
}

function trainingPlanSummary(plan) {
  const itemCount = plan.revision.items.length;
  const exerciseCount = trainingPlanExerciseCount(plan.revision.items);
  const values = [];
  if (itemCount > 0) {
    values.push(String(itemCount) + " Inhalt(e)");
    values.push(String(exerciseCount) + " Übung(en)");
  }
  if (plan.revision.note) values.push(plan.revision.note);
  values.push("Version " + String(plan.currentRevision));
  return values.join(" · ");
}

function trainingPlanExerciseCount(items) {
  let count = 0;
  for (const item of items) {
    count += item.kind === "exercise" ? 1 : item.exercises.length;
  }
  return count;
}

function openTrainingPlanEditor(date, planOverride) {
  if (!trainingPlansReady || !trainingPlanSelectedSubjectId) return;
  cancelTrainingPlanAutoSave();
  trainingPlanAutoSavePaused = false;
  const plan =
    planOverride === undefined
      ? trainingPlanWeekPlans.find((value) => value.planDate === date) || null
      : planOverride;
  trainingPlanEditorDate = date;
  trainingPlanSelected = plan;
  trainingPlanDraft = plan
    ? trainingPlanDraftFromSnapshot(plan)
    : { note: "", items: [] };
  const recovered = trainingPlanRestoreLeaveBackup(plan, date);
  if (recovered) {
    trainingPlanDraft = recovered.draft;
  }
  trainingPlanDirty = recovered !== null;
  trainingPlanRecoveredConflict = recovered?.conflict === true;
  trainingPlanConflict = trainingPlanRecoveredConflict;
  trainingPlanAutoSavePaused = trainingPlanRecoveredConflict;
  trainingPlanSaveBusy = false;
  trainingPlanTemplateBusy = false;
  trainingPlanSaveBackBusy = false;
  trainingPlanSaveBackItemId = null;
  trainingPlanSaveBackAudiences = [];
  trainingPlanChangeVersion = recovered ? 1 : 0;
  populateTrainingPlanEditor();
  if (trainingPlanRecoveredConflict) {
    // The previous request may have reached the server after the browser
    // closed. Never replay a stale backup against a newer revision.
    trainingPlanSetSaveState("conflict", "Entwurf gesichert – Konflikt");
    showMessage(
      trainingPlanElements.editorMessage,
      "Eine neuere Planversion liegt vor. Dein lokaler Entwurf wird hier schreibgeschützt angezeigt und bleibt gesichert. Übertrage benötigte Änderungen, bevor du den aktuellen Stand lädst.",
    );
    if (trainingPlanElements.reload) {
      trainingPlanElements.reload.hidden = false;
      trainingPlanElements.reload.textContent =
        "Aktuellen Stand laden (lokalen Entwurf verwerfen)";
    }
  } else if (recovered) {
    trainingPlanSetSaveState("dirty", "Wiederhergestellt – speichert automatisch");
    scheduleTrainingPlanSave();
  }
}

function populateTrainingPlanEditor() {
  if (!trainingPlanDraft || !trainingPlanEditorDate) return;
  if (trainingPlanElements.editor) trainingPlanElements.editor.hidden = false;
  if (trainingPlanElements.editorTitle) {
    const subject = trainingPlanSubjects.find(
      (candidate) => candidate.id === trainingPlanSelectedSubjectId,
    );
    trainingPlanElements.editorTitle.textContent =
      (subject?.displayName ? subject.displayName + " · " : "") +
      trainingPlanDayLabel(trainingPlanEditorDate) +
      ", " +
      trainingPlanDateLabel(trainingPlanEditorDate);
  }
  if (trainingPlanElements.note) {
    trainingPlanElements.note.value = trainingPlanDraft.note;
    trainingPlanElements.note.disabled = !trainingPlansCanEdit || trainingPlanConflict;
  }
  showMessage(trainingPlanElements.editorMessage, "");
  if (trainingPlanElements.reload) trainingPlanElements.reload.hidden = true;
  if (trainingPlanElements.retry) trainingPlanElements.retry.hidden = true;
  renderTrainingPlanBlockTemplates();
  renderTrainingPlanItems();
  refreshTrainingPlanEditorState();
}

function requestTrainingPlanLeaveDecision() {
  if (!trainingPlanDirty) return Promise.resolve("discard");
  if (trainingPlanLeaveResolver !== null) return Promise.resolve("stay");
  if (trainingPlanElements.leaveDialog) {
    trainingPlanElements.leaveDialog.hidden = false;
  }
  return new Promise((resolve) => {
    trainingPlanLeaveResolver = resolve;
    queueMicrotask(() => trainingPlanElements.leaveSave?.focus());
  });
}

function resolveTrainingPlanLeaveDecision(decision) {
  if (trainingPlanElements.leaveDialog) {
    trainingPlanElements.leaveDialog.hidden = true;
  }
  const resolve = trainingPlanLeaveResolver;
  trainingPlanLeaveResolver = null;
  if (resolve) resolve(decision);
}

async function closeTrainingPlanEditor(force) {
  if (trainingPlanDistributeBusy) {
    showMessage(
      trainingPlanElements.editorMessage,
      "Die Verteilung läuft noch. Bitte zuerst abschließen lassen.",
    );
    return false;
  }
  trainingPlanDayRequestId += 1;
  closeTrainingPlanPicker();
  closeTrainingPlanDistribution();
  if (!force) {
    if (trainingPlanTemplateBusy || trainingPlanSaveBackBusy) return false;
    if (trainingPlanSaveInFlight) {
      await trainingPlanSaveInFlight;
    }
    // Flush the pending debounce before leaving, including when navigating to
    // another athlete/week. On a failed or conflicting write, keep the draft
    // and ask whether to retry, discard or remain here.
    if (trainingPlanDirty && !trainingPlanConflict && !trainingPlanAutoSavePaused) {
      await saveTrainingPlanUntilClean();
    }
    if (trainingPlanDirty) {
      const decision = await requestTrainingPlanLeaveDecision();
      if (decision === "stay") return false;
      if (decision === "save" && !(await saveTrainingPlanUntilClean())) {
        return false;
      }
      if (decision === "discard" && trainingPlanEditorDate) {
        trainingPlanClearLeaveBackup(
          trainingPlanSelectedSubjectId,
          trainingPlanEditorDate,
        );
      }
    }
  } else {
    resolveTrainingPlanLeaveDecision("stay");
  }
  cancelTrainingPlanAutoSave();
  trainingPlanSaveInFlight = null;
  trainingPlanAutoSavePaused = false;
  trainingPlanRecoveredConflict = false;
  closeTrainingPlanSaveTemplate(true);
  trainingPlanEditorDate = null;
  trainingPlanSelected = null;
  trainingPlanDraft = null;
  trainingPlanDirty = false;
  trainingPlanConflict = false;
  trainingPlanSaveBusy = false;
  trainingPlanTemplateBusy = false;
  if (trainingPlanElements.editor) trainingPlanElements.editor.hidden = true;
  showMessage(trainingPlanElements.editorMessage, "");
  return true;
}

function trainingPlanDraftFromSnapshot(plan) {
  return {
    note: plan.revision.note || "",
    items: plan.revision.items.map(trainingPlanCloneItem),
  };
}

function trainingPlanCloneItem(item) {
  if (item.kind === "exercise") {
    return {
      kind: "exercise",
      itemId: item.itemId,
      sourceExerciseId: item.sourceExerciseId,
      name: item.name,
      sets: item.sets || "",
      repetitions: item.repetitions || "",
      amount: item.amount || "",
      unit: item.unit || "",
      setDetails: Array.isArray(item.setDetails) ? item.setDetails.map((row) => ({...row})) : null,
      comment: item.comment || "",
    };
  }
  return {
    kind: "block",
    itemId: item.itemId,
    sourceBlockId: item.sourceBlockId,
    sourceBlockRevision: item.sourceBlockRevision,
    name: item.name,
    durationMinutes: item.durationMinutes,
    note: item.note || "",
    exercises: item.exercises.map((exercise) => ({
      itemId: exercise.itemId,
      sourceExerciseId: exercise.sourceExerciseId,
      name: exercise.name,
      sets: exercise.sets || "",
      repetitions: exercise.repetitions || "",
      amount: exercise.amount || "",
      unit: exercise.unit || "",
      setDetails: Array.isArray(exercise.setDetails) ? exercise.setDetails.map((row) => ({...row})) : null,
      comment: exercise.comment || "",
    })),
  };
}

function renderTrainingPlanItems() {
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

`;
