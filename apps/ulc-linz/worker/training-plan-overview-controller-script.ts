/** B10: one ordered fragment of the SAME classic browser script; not a separate runtime module. */
export const ULC_TRAINING_PLAN_OVERVIEW_SCRIPT = `async function bootstrapTrainingPlans() {
  const generation = trainingPlanSessionGeneration;
  trainingPlansReady = false;
  trainingPlansCanEdit = false;
  trainingPlanDelegatedSubject = false;
  trainingPlanBootstrapDependenciesAt = 0;
  trainingPlanSubjects = [];
  trainingPlanViewMode = "group";
  trainingPlanOverviewDayIndex = trainingPlanDefaultOverviewDayIndex();
  trainingPlanOverviewGroups = [];
  trainingPlanSelectedOverviewGroupId = "";
  trainingPlanOverview = null;
  trainingPlanOverviewLoading = false;
  trainingPlanBlockTemplates = [];
  trainingPlanSaveBackBusy = false;
  trainingPlanSaveBackItemId = null;
  trainingPlanSaveBackAudiences = [];
  trainingPlanWeekPlans = [];
  trainingPlanWeekAttendance = []; trainingPlanRegistrations = [];
  trainingPlanWeekLoaded = false;
  void closeTrainingPlanEditor(true);
  refreshAppAvailability();
  showMessage(trainingPlanElements.message, "");

  try {
    const payload = await requestJson("/api/modules/training-plans");
    if (generation !== trainingPlanSessionGeneration) return;
    const features = payload?.module?.features;
    if (
      payload?.module?.moduleId !== "training_planning" ||
      payload?.module?.capabilities?.view !== "training-plans:view" ||
      payload?.module?.capabilities?.edit !== "training-plans:edit" ||
      features?.weekView !== true ||
      features?.autosave !== true ||
      features?.manualSave !== true ||
      features?.confirmOnLeave !== true ||
      features?.planCopy !== true ||
      features?.optimisticConcurrency !== true ||
      features?.attendanceSummary !== true ||
      features?.attendanceFilter !== true ||
      features?.groupWeekOverview !== true ||
      features?.blockTemplateAdoption !== true ||
      (features?.blockTemplateSaveBack !== true && !(features?.delegatedSubject===true&&features?.blockTemplateSaveBack===false)) ||
      payload?.access?.view !== true ||
      typeof payload?.access?.edit !== "boolean" ||
      !Array.isArray(payload?.subjects) ||
      !payload.subjects.every(isTrainingPlanSubject) ||
      !Array.isArray(payload?.overviewGroups) ||
      !payload.overviewGroups.every(isTrainingPlanOverviewGroup) ||
      !Array.isArray(payload?.blockTemplates) ||
      !payload.blockTemplates.every(isTrainingPlanBlockTemplateSummary)
    ) {
      throw new Error("INVALID_TRAINING_PLAN_CONTRACT");
    }

    trainingPlansReady = true;
    trainingPlansCanEdit = payload.access.edit;
    trainingPlanDelegatedSubject = features?.delegatedSubject===true;
    trainingPlanSubjects = payload.subjects.slice();
    trainingPlanOverviewGroups = payload.overviewGroups.slice();
    if (
      !trainingPlanOverviewGroups.some(
        (group) => group.id === trainingPlanSelectedOverviewGroupId,
      )
    ) {
      trainingPlanSelectedOverviewGroupId =
        trainingPlanOverviewGroups[0]?.id || "";
    }
    trainingPlanBlockTemplates = payload.blockTemplates.slice();
    // The full validated/authorized module response is already in memory.
    trainingPlanBootstrapDependenciesAt = Date.now();
    if (
      !trainingPlanSubjects.some(
        (subject) => subject.id === trainingPlanSelectedSubjectId,
      )
    ) {
      trainingPlanSelectedSubjectId = trainingPlanSubjects[0]?.id || "";
    }
    renderTrainingPlanSubjects();
    renderTrainingPlanOverviewGroups();
    renderTrainingPlanBlockTemplates();
    renderTrainingPlanMode();
    // The screen is still permission-gated by this bootstrap, while its
    // expensive group overview is fetched only by prepareTrainingPlansView
    // via the existing loadTrainingPlanActiveView/GET guards.
    renderTrainingPlanOverview();
  } catch (error) {
    if (generation !== trainingPlanSessionGeneration) return;
    trainingPlansReady = false;
    trainingPlansCanEdit = false;
  trainingPlanDelegatedSubject = false;
    trainingPlanBootstrapDependenciesAt = 0;
    trainingPlanOverviewGroups = [];
    trainingPlanSelectedOverviewGroupId = "";
    trainingPlanOverview = null;
    trainingPlanOverviewLoading = false;
    trainingPlanBlockTemplates = [];
    trainingPlanWeekPlans = [];
    trainingPlanWeekAttendance = [];
    trainingPlanWeekLoaded = false;
    trainingPlanRegistrations = [];
    renderTrainingPlanSubjects();
    renderTrainingPlanOverviewGroups();
    renderTrainingPlanBlockTemplates();
    renderTrainingPlanMode();
    renderTrainingPlanWeek();
    renderTrainingPlanOverview();
    showMessage(
      trainingPlanElements.message,
      error?.status === 403
        ? "Für die Trainingsplanung fehlt die Berechtigung."
        : "Die Trainingsplanung ist derzeit nicht verfügbar.",
    );
  }
  if (generation === trainingPlanSessionGeneration) {
    refreshAppAvailability();
  }
}

// Consume the bootstrap snapshot at most once, only while fresh. Re-opening
// planning later still refreshes permissions, subjects and templates as before.
function consumeTrainingPlanBootstrapDependencies(now = Date.now()) {
  const loadedAt = trainingPlanBootstrapDependenciesAt;
  trainingPlanBootstrapDependenciesAt = 0;
  return loadedAt > 0 && now >= loadedAt &&
    now - loadedAt <= TRAINING_PLAN_BOOTSTRAP_REUSE_MS;
}

function prepareTrainingPlansView() {
  if (!trainingPlansReady) return;
  renderTrainingPlanSubjects();
  renderTrainingPlanOverviewGroups();
  renderTrainingPlanBlockTemplates();
  renderTrainingPlanMode();
  renderTrainingPlanWeek();
  renderTrainingPlanOverview();
  if (!consumeTrainingPlanBootstrapDependencies()) {
    void refreshTrainingPlanDependencies();
  }
  void loadTrainingPlanActiveView();
}

function renderTrainingPlanMode() {
  const groupMode = trainingPlanViewMode === "group";
  if (trainingPlanElements.groupPanel) {
    trainingPlanElements.groupPanel.hidden = !groupMode;
  }
  if (trainingPlanElements.athletePanel) {
    trainingPlanElements.athletePanel.hidden = groupMode;
  }
  for (const control of document.querySelectorAll("[data-training-plan-mode]")) {
    control.setAttribute(
      "aria-selected",
      control.dataset.trainingPlanMode === trainingPlanViewMode
        ? "true"
        : "false",
    );
  }
  trainingPlanUpdateWeekLabel();
}

async function showTrainingPlanMode(mode) {
  const next = mode === "athlete" ? "athlete" : "group";
  if (next === trainingPlanViewMode) return;
  if (!(await closeTrainingPlanEditor(false))) return;
  trainingPlanWeekRequestId += 1;
  trainingPlanViewMode = next;
  renderTrainingPlanMode();
  await loadTrainingPlanActiveView();
}

async function loadTrainingPlanActiveView() {
  if (trainingPlanViewMode === "group") {
    if (
      trainingPlanSelectedOverviewGroupId &&
      trainingPlanOverview === null &&
      !trainingPlanOverviewLoading
    ) {
      return loadTrainingPlanOverview();
    }
    renderTrainingPlanOverview();
    return true;
  }
  if (
    trainingPlanSelectedSubjectId &&
    !trainingPlanWeekLoaded &&
    !trainingPlanWeekLoading
  ) {
    return loadTrainingPlanWeek();
  }
  renderTrainingPlanWeek();
  return true;
}

function trainingPlanUpdateWeekLabel() {
  if (!trainingPlanElements.weekLabel) return;
  const end = trainingPlanAddDays(trainingPlanWeekStart, 6);
  trainingPlanElements.weekLabel.textContent =
    trainingPlanDateLabel(trainingPlanWeekStart) +
    " – " +
    trainingPlanDateLabel(end);
}

async function refreshTrainingPlanDependencies() {
  const generation = trainingPlanSessionGeneration;
  try {
    const payload = await requestJson("/api/modules/training-plans");
    if (generation !== trainingPlanSessionGeneration) return;
    if (
      payload?.module?.moduleId !== "training_planning" ||
      payload?.access?.view !== true ||
      typeof payload?.access?.edit !== "boolean" ||
      !Array.isArray(payload?.subjects) ||
      !payload.subjects.every(isTrainingPlanSubject) ||
      !Array.isArray(payload?.overviewGroups) ||
      !payload.overviewGroups.every(isTrainingPlanOverviewGroup) ||
      !Array.isArray(payload?.blockTemplates) ||
      !payload.blockTemplates.every(isTrainingPlanBlockTemplateSummary)
    ) {
      throw new Error("INVALID_TRAINING_PLAN_DEPENDENCY_REFRESH");
    }
    trainingPlansCanEdit = payload.access.edit;
    trainingPlanDelegatedSubject = payload?.module?.features?.delegatedSubject === true;
    trainingPlanSubjects = payload.subjects.slice();
    trainingPlanOverviewGroups = payload.overviewGroups.slice();
    trainingPlanBlockTemplates = payload.blockTemplates.slice();

    if (
      !trainingPlanSubjects.some(
        (subject) => subject.id === trainingPlanSelectedSubjectId,
      )
    ) {
      trainingPlanSelectedSubjectId = trainingPlanSubjects[0]?.id || "";
      trainingPlanWeekPlans = [];
      trainingPlanWeekAttendance = []; trainingPlanRegistrations = [];
      trainingPlanWeekLoaded = false;
    }
    if (
      !trainingPlanOverviewGroups.some(
        (group) => group.id === trainingPlanSelectedOverviewGroupId,
      )
    ) {
      trainingPlanSelectedOverviewGroupId =
        trainingPlanOverviewGroups[0]?.id || "";
      trainingPlanOverview = null;
    }
    renderTrainingPlanSubjects();
    renderTrainingPlanOverviewGroups();
    renderTrainingPlanBlockTemplates();
    if (trainingPlanPickerMode === "block") renderTrainingPlanPicker();
  } catch {
    if (generation !== trainingPlanSessionGeneration) return;
    // Keep the last valid dependency snapshot visible.
  }
}

function refreshTrainingPlanControls() {
  if (trainingPlanElements.quickAction) {
    trainingPlanElements.quickAction.disabled = !trainingPlansReady;
  }
  if (trainingPlanElements.accessLabel) {
    trainingPlanElements.accessLabel.textContent = trainingPlansReady
      ? trainingPlansCanEdit
        ? "Lesen und Bearbeiten freigeschaltet."
        : "Nur Lesen freigeschaltet."
      : "Für deinen Benutzer derzeit nicht freigeschaltet.";
  }
  const disabled =
    !trainingPlansReady ||
    trainingPlanSubjects.length === 0 ||
    trainingPlanWeekLoading;
  if (trainingPlanElements.subject) trainingPlanElements.subject.disabled = disabled;
  if (trainingPlanElements.attendanceFilter) {
    trainingPlanElements.attendanceFilter.disabled = disabled;
    trainingPlanElements.attendanceFilter.value = trainingPlanAttendanceFilter;
  }
  if (trainingPlanElements.weekPrev) trainingPlanElements.weekPrev.disabled = disabled;
  if (trainingPlanElements.weekToday) trainingPlanElements.weekToday.disabled = disabled;
  if (trainingPlanElements.weekNext) trainingPlanElements.weekNext.disabled = disabled;
  if (trainingPlanElements.overviewGroup) {
    trainingPlanElements.overviewGroup.disabled =
      !trainingPlansReady ||
      trainingPlanOverviewGroups.length === 0 ||
      trainingPlanOverviewLoading;
  }
  refreshTrainingPlanTemplateControls();
}

function renderTrainingPlanSubjects() {
  const select = trainingPlanElements.subject;
  if (!select) return;
  select.replaceChildren();
  if (trainingPlanSubjects.length === 0) {
    const option = document.createElement("option");
    option.value = "";
    option.textContent = "Keine aktiven Athleten";
    select.append(option);
    select.value = "";
    return;
  }
  for (const subject of trainingPlanSubjects) {
    const option = document.createElement("option");
    option.value = subject.id;
    option.textContent = subject.displayName;
    select.append(option);
  }
  if (
    trainingPlanSubjects.some(
      (subject) => subject.id === trainingPlanSelectedSubjectId,
    )
  ) {
    select.value = trainingPlanSelectedSubjectId;
  }
}

function renderTrainingPlanOverviewGroups() {
  const select = trainingPlanElements.overviewGroup;
  if (!select) return;
  select.replaceChildren();

  if (trainingPlanOverviewGroups.length === 0) {
    const option = document.createElement("option");
    option.value = "";
    option.textContent = "Keine aktive Trainingsgruppe";
    select.append(option);
    select.value = "";
    return;
  }

  for (const group of trainingPlanOverviewGroups) {
    const option = document.createElement("option");
    option.value = group.id;
    option.textContent = group.shortName
      ? group.name + " (" + group.shortName + ")"
      : group.name;
    select.append(option);
  }
  select.value = trainingPlanSelectedOverviewGroupId;
}

async function loadTrainingPlanOverview() {
  if (
    !trainingPlansReady ||
    trainingPlanOverviewLoading ||
    !trainingPlanSelectedOverviewGroupId
  ) {
    renderTrainingPlanOverview();
    return false;
  }

  const generation = trainingPlanSessionGeneration;
  const groupId = trainingPlanSelectedOverviewGroupId;
  const weekStart = trainingPlanWeekStart;
  trainingPlanOverviewLoading = true;
  trainingPlanOverview = null;
  refreshTrainingPlanControls();
  renderTrainingPlanOverview();
  showMessage(trainingPlanElements.message, "");

  try {
    const payload = await requestJson(
      "/api/modules/training-plans/overview?groupId=" +
        encodeURIComponent(groupId) +
        "&weekStart=" +
        encodeURIComponent(weekStart),
    );
    if (generation !== trainingPlanSessionGeneration) return false;
    if (
      !isTrainingPlanOverview(payload?.overview) ||
      payload.overview.group.id !== groupId ||
      payload.overview.weekStart !== weekStart
    ) {
      throw new Error("INVALID_TRAINING_PLAN_OVERVIEW");
    }
    if (
      trainingPlanSelectedOverviewGroupId !== groupId ||
      trainingPlanWeekStart !== weekStart
    ) {
      return false;
    }
    trainingPlanOverview = payload.overview;
    return true;
  } catch (error) {
    if (generation !== trainingPlanSessionGeneration) return false;
    if (
      trainingPlanSelectedOverviewGroupId !== groupId ||
      trainingPlanWeekStart !== weekStart
    ) {
      return false;
    }
    showMessage(
      trainingPlanElements.message,
      error?.status === 400
        ? "Die Gruppenübersicht ist für diese Woche nicht verfügbar."
        : "Die Gruppenübersicht konnte nicht geladen werden. Bitte Gruppe oder Woche erneut wählen.",
    );
    return false;
  } finally {
    if (generation !== trainingPlanSessionGeneration) return;
    const requestOutdated =
      trainingPlanSelectedOverviewGroupId !== groupId ||
      trainingPlanWeekStart !== weekStart;
    trainingPlanOverviewLoading = false;
    refreshTrainingPlanControls();
    renderTrainingPlanOverview();
    if (
      requestOutdated &&
      trainingPlanViewMode === "group" &&
      trainingPlanOverview === null &&
      trainingPlanSelectedOverviewGroupId
    ) {
      void loadTrainingPlanOverview();
    }
  }
}

function renderTrainingPlanOverview() {
  const container = trainingPlanElements.overview;
  const days = trainingPlanElements.overviewDays;
  if (!container || !days) return;
  container.replaceChildren();
  days.replaceChildren();

  trainingPlanUpdateWeekLabel();

  const dates =
    trainingPlanOverview?.dates ||
    Array.from({ length: 7 }, (_, index) =>
      trainingPlanAddDays(trainingPlanWeekStart, index),
    );
  trainingPlanOverviewDayIndex = Math.max(
    0,
    Math.min(6, trainingPlanOverviewDayIndex),
  );

  dates.forEach((date, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "training-plan-day-tab";
    button.dataset.trainingPlanOverviewDay = String(index);
    button.setAttribute(
      "aria-selected",
      index === trainingPlanOverviewDayIndex ? "true" : "false",
    );
    const day = document.createElement("strong");
    day.textContent = trainingPlanDayLabel(date);
    const shortDate = document.createElement("span");
    shortDate.textContent = trainingPlanShortDate(date);
    button.append(day, shortDate);
    days.append(button);
  });

  if (!trainingPlanSelectedOverviewGroupId) {
    const empty = document.createElement("p");
    empty.className = "settings-note";
    empty.textContent = "Für die Gruppenplanung ist keine aktive Trainingsgruppe verfügbar.";
    container.append(empty);
    return;
  }

  if (trainingPlanOverviewLoading) {
    const loading = document.createElement("p");
    loading.className = "settings-note";
    loading.textContent = "Gruppenplanung wird geladen …";
    container.append(loading);
    return;
  }

  if (!trainingPlanOverview) {
    const empty = document.createElement("div");
    empty.className = "training-plan-group-row";
    const text = document.createElement("div");
    text.className = "training-plan-group-row__main";
    const title = document.createElement("strong");
    title.textContent = "Gruppenplanung derzeit nicht verfügbar";
    const detail = document.createElement("span");
    detail.textContent = "Gruppe oder Woche erneut wählen.";
    text.append(title, detail);
    empty.append(text);
    container.append(empty);
    return;
  }

  const date = trainingPlanOverview.dates[trainingPlanOverviewDayIndex];
  if (!date) return;

  if (trainingPlanOverview.rows.length === 0) {
    const empty = document.createElement("p");
    empty.className = "settings-note";
    empty.textContent = "Keine aktiven Athleten in dieser Gruppe.";
    container.append(empty);
    return;
  }

  const visibleRows = trainingPlanOverview.rows.filter((row) => {
    const cell = row.cells[trainingPlanOverviewDayIndex];
    if (!cell) return false;
    if (trainingPlanOverviewAttendanceFilter.startsWith("rsvp-")) {
      return !!cell.intention && "rsvp-"+cell.intention === trainingPlanOverviewAttendanceFilter;
    }
    if (trainingPlanOverviewAttendanceFilter === "all") return true;
    if (trainingPlanOverviewAttendanceFilter === "none") {
      return cell.attendanceStatuses.length === 0;
    }
    return cell.attendanceStatuses.includes(
      trainingPlanOverviewAttendanceFilter,
    );
  });

  if (visibleRows.length === 0) {
    const empty = document.createElement("p");
    empty.className = "settings-note";
    empty.textContent = "Für diesen Anwesenheitsfilter gibt es keine Athleten.";
    container.append(empty);
    return;
  }

  for (const row of visibleRows) {
    const cell = row.cells[trainingPlanOverviewDayIndex];
    if (!cell) continue;

    const button = document.createElement("button");
    button.type = "button";
    button.className = "training-plan-group-row";
    button.dataset.trainingPlanOverviewSubject = row.subject.id;
    button.dataset.trainingPlanOverviewDate = cell.planDate;
    button.dataset.hasPlan = cell.planId ? "true" : "false";

    const main = document.createElement("span");
    main.className = "training-plan-group-row__main";
    const name = document.createElement("strong");
    name.textContent = row.subject.displayName;
    const detail = document.createElement("span");
    detail.textContent = cell.planId
      ? [
          cell.durationMinutes > 0
            ? String(cell.durationMinutes) + " Min."
            : null,
          String(cell.exerciseCount) +
            " Übung" +
            (cell.exerciseCount === 1 ? "" : "en"),
        ].filter(Boolean).join(" · ")
      : "Noch kein Trainingsplan";
    main.append(name, detail);
    if (cell.focusNames?.length) {
      const sections = document.createElement("small");
      sections.textContent = cell.focusNames.join(" · ");
      main.append(sections);
    }
    if (cell.intention) {
      const badge = document.createElement("small");
      badge.dataset.rsvp = cell.intention;
      badge.textContent = "Anmeldung · " + intentionLabels[cell.intention];
      main.append(badge);
    }

    const status = document.createElement("span");
    status.className = "training-plan-group-row__status";
    const statusTitle = document.createElement("strong");
    statusTitle.textContent = cell.planId ? "Plan" : trainingPlansCanEdit ? "＋ Plan" : "—";
    const statusDetail = document.createElement("span");
    statusDetail.textContent = "Ist · " + trainingPlanAttendanceCompactLabel(
      cell.attendanceStatuses,
    );
    status.append(statusTitle, statusDetail);

    button.append(main, status);
    container.append(button);
  }
}

function trainingPlanAttendanceCompactLabel(statuses) {
  if (!Array.isArray(statuses) || statuses.length === 0) return "kein Eintrag";
  return statuses
    .map((status) => {
      if (status === "present") return "✓ anwesend";
      if (status === "excused") return "– entschuldigt";
      if (status === "absent") return "✕ abwesend";
      if (status === "open") return "? offen";
      return "";
    })
    .filter(Boolean)
    .join(" · ");
}

function trainingPlanVisibleOverviewRows() {
  if (!trainingPlanOverview) return [];
  return trainingPlanOverview.rows.filter((row) => {
    const cell = row.cells[trainingPlanOverviewDayIndex];
    if (!cell) return false;
    if (trainingPlanOverviewAttendanceFilter.startsWith("rsvp-")) {
      return !!cell.intention && "rsvp-"+cell.intention === trainingPlanOverviewAttendanceFilter;
    }
    if (trainingPlanOverviewAttendanceFilter === "all") return true;
    if (trainingPlanOverviewAttendanceFilter === "none") {
      return cell.attendanceStatuses.length === 0;
    }
    return cell.attendanceStatuses.includes(
      trainingPlanOverviewAttendanceFilter,
    );
  });
}

function trainingPlanDefaultOverviewDayIndex() {
  const today = trainingPlanLocalIso(new Date());
  const end = trainingPlanAddDays(trainingPlanWeekStart, 6);
  if (today < trainingPlanWeekStart || today > end) return 0;
  const start = new Date(trainingPlanWeekStart + "T12:00:00");
  const current = new Date(today + "T12:00:00");
  return Math.max(
    0,
    Math.min(6, Math.round((current.getTime() - start.getTime()) / 86400000)),
  );
}

async function openTrainingPlanFromOverview(subjectId, date) {
  if (!(await closeTrainingPlanEditor(false))) return;
  if (!trainingPlanSubjects.some((subject) => subject.id === subjectId)) return;

  const generation = trainingPlanSessionGeneration;
  const requestId = ++trainingPlanDayRequestId;
  if (trainingPlanSelectedSubjectId !== subjectId) {
    trainingPlanWeekRequestId += 1;
    trainingPlanWeekPlans = [];
    trainingPlanWeekAttendance = [];
    trainingPlanWeekLoaded = false;
    trainingPlanRegistrations = [];
  }
  trainingPlanSelectedSubjectId = subjectId;
  if (trainingPlanElements.subject) {
    trainingPlanElements.subject.value = subjectId;
  }
  showMessage(trainingPlanElements.message, "");

  try {
    const payload = await requestJson(
      "/api/modules/training-plans/day?subjectId=" +
        encodeURIComponent(subjectId) +
        "&planDate=" +
        encodeURIComponent(date),
    );
    if (
      payload?.subjectId !== subjectId ||
      payload?.planDate !== date ||
      !(
        payload?.plan === null ||
        (
          isTrainingPlanSnapshot(payload?.plan) &&
          payload.plan.subjectId === subjectId &&
          payload.plan.planDate === date
        )
      )
    ) {
      throw new Error("INVALID_TRAINING_PLAN_DAY");
    }
    if (
      generation !== trainingPlanSessionGeneration ||
      requestId !== trainingPlanDayRequestId ||
      trainingPlanSelectedSubjectId !== subjectId
    ) {
      return;
    }
    openTrainingPlanEditor(date, payload.plan);
  } catch (error) {
    if (
      generation !== trainingPlanSessionGeneration ||
      requestId !== trainingPlanDayRequestId ||
      trainingPlanSelectedSubjectId !== subjectId
    ) {
      return;
    }
    showMessage(
      trainingPlanElements.message,
      error?.status === 400
        ? "Der ausgewählte Tagesplan ist nicht mehr verfügbar."
        : "Der Tagesplan konnte nicht geladen werden.",
    );
  }
}

function renderTrainingPlanBlockTemplates() {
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
    const registrations = payload.registrations ?? [];
    if (!Array.isArray(registrations) || !registrations.every(row =>
        row?.subjectId === subjectId && typeof row.groupName === "string" &&
        typeof row.groupId === "string" && row.date >= weekStart && row.date <= payload.weekEnd &&
        Object.hasOwn(intentionLabels, row.intention))) throw Error("Invalid registrations");
    trainingPlanRegistrations = registrations;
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
    trainingPlanWeekAttendance = []; trainingPlanRegistrations = [];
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
    const registrations = trainingPlanRegistrations.filter(row => row.date === date && row.subjectId === trainingPlanSelectedSubjectId);
    const attendance = trainingPlanAttendanceForDate(date);
    if (
      trainingPlanWeekLoaded &&
      (trainingPlanAttendanceFilter.startsWith("rsvp-")
        ? !registrations.some(row => "rsvp-"+row.intention === trainingPlanAttendanceFilter)
        : !trainingPlanAttendanceMatchesFilter(attendance))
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
    for (const row of registrations) {
      const badge = document.createElement("small");
      badge.dataset.rsvp = row.intention;
      badge.textContent = row.groupName + " · Anmeldung " + intentionLabels[row.intention];
      summary.append(badge);
    }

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
  for (const focus of plan.revision.focuses || []) values.push(focus.name);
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
    focuses: (plan.revision.focuses || []).map(f => ({...f})),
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

`;
