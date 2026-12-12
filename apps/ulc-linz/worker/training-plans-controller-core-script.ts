/** B10: pure source partition, concatenated with no separator. Runtime script bytes are pinned. */
export const ULC_TRAINING_PLANS_CORE_SCRIPT = `
const trainingPlanElements = Object.freeze({
  quickAction: document.querySelector("#training-plan-quick-action"),
  accessLabel: document.querySelector("#training-plan-access-label"),
  message: document.querySelector("#training-plan-message"),
  groupPanel: document.querySelector("#training-plan-group-panel"),
  athletePanel: document.querySelector("#training-plan-athlete-panel"),
  subject: document.querySelector("#training-plan-subject"),
  attendanceFilter: document.querySelector("#training-plan-attendance-filter"),
  weekPrev: document.querySelector("#training-plan-week-prev"),
  weekToday: document.querySelector("#training-plan-week-today"),
  weekNext: document.querySelector("#training-plan-week-next"),
  weekLabel: document.querySelector("#training-plan-week-label"),
  week: document.querySelector("#training-plan-week"),
  overviewGroup: document.querySelector("#training-plan-overview-group"),
  overviewAttendanceFilter: document.querySelector("#training-plan-overview-attendance-filter"),
  overviewDays: document.querySelector("#training-plan-overview-days"),
  overview: document.querySelector("#training-plan-overview"),
  editor: document.querySelector("#training-plan-editor"),
  editorTitle: document.querySelector("#training-plan-editor-title"),
  editorMessage: document.querySelector("#training-plan-editor-message"),
  saveState: document.querySelector("#training-plan-save-state"),
  reload: document.querySelector("#training-plan-reload"),
  retry: document.querySelector("#training-plan-retry"),
  close: document.querySelector("#training-plan-close"),
  save: document.querySelector("#training-plan-save"),
  prevAthlete: document.querySelector("#training-plan-prev-athlete"),
  nextAthlete: document.querySelector("#training-plan-next-athlete"),
  distributeOpen: document.querySelector("#training-plan-distribute-open"),
  documentOpen: document.querySelector("#training-plan-document-open"),
  distribute: document.querySelector("#training-plan-distribute"),
  distributeClose: document.querySelector("#training-plan-distribute-close"),
  distributeList: document.querySelector("#training-plan-distribute-list"),
  distributeConfirm: document.querySelector("#training-plan-distribute-confirm"),
  leaveDialog: document.querySelector("#training-plan-leave-dialog"),
  leaveSave: document.querySelector("#training-plan-leave-save"),
  leaveDiscard: document.querySelector("#training-plan-leave-discard"),
  leaveStay: document.querySelector("#training-plan-leave-stay"),
  note: document.querySelector("#training-plan-note"),
  addExercise: document.querySelector("#training-plan-add-exercise"),
  addBlock: document.querySelector("#training-plan-add-block"),
  picker: document.querySelector("#training-plan-picker"),
  pickerTitle: document.querySelector("#training-plan-picker-title"),
  pickerClose: document.querySelector("#training-plan-picker-close"),
  pickerSearch: document.querySelector("#training-plan-picker-search"),
  pickerCategoryWrap: document.querySelector("#training-plan-picker-category-wrap"),
  pickerCategory: document.querySelector("#training-plan-picker-category"),
  pickerHint: document.querySelector("#training-plan-picker-hint"),
  pickerList: document.querySelector("#training-plan-picker-list"),
  pickerManual: document.querySelector("#training-plan-picker-manual"),
  blockTemplate: document.querySelector("#training-plan-block-template"),
  addTemplate: document.querySelector("#training-plan-add-template"),
  saveTemplate: document.querySelector("#training-plan-save-template"),
  saveTemplateMessage: document.querySelector("#training-plan-save-template-message"),
  saveTemplateName: document.querySelector("#training-plan-save-template-name"),
  saveTemplateAudience: document.querySelector("#training-plan-save-template-audience"),
  saveTemplateConfirm: document.querySelector("#training-plan-save-template-confirm"),
  saveTemplateCancel: document.querySelector("#training-plan-save-template-cancel"),
  itemCount: document.querySelector("#training-plan-item-count"),
  items: document.querySelector("#training-plan-items"),
  meta: document.querySelector("#training-plan-editor-meta"),
});

let trainingPlanSessionGeneration = 0;
let trainingPlansReady = false;
let trainingPlansCanEdit = false;
let trainingPlanSubjects = [];
let trainingPlanViewMode = "group";
let trainingPlanOverviewDayIndex = 0;
let trainingPlanOverviewAttendanceFilter = "all";
let trainingPlanOverviewGroups = [];
let trainingPlanSelectedOverviewGroupId = "";
let trainingPlanOverview = null;
let trainingPlanOverviewLoading = false;
let trainingPlanBlockTemplates = [];
let trainingPlanSelectedSubjectId = "";
let trainingPlanWeekStart = trainingPlanMonday(new Date());
let trainingPlanWeekPlans = [];
let trainingPlanWeekAttendance = [];
let trainingPlanAttendanceFilter = "all";
let trainingPlanWeekLoading = false;
let trainingPlanWeekLoaded = false;
let trainingPlanEditorDate = null;
let trainingPlanSelected = null;
let trainingPlanDraft = null;
let trainingPlanDirty = false;
let trainingPlanConflict = false;
let trainingPlanSaveBusy = false;
let trainingPlanSaveInFlight = null;
// In-memory, current-session only. A 409 means the PLAN is already committed;
// retrying the original POST could create a duplicate or stale CAS conflict.
let trainingPlanUsageRecovery = null;
// A copied plan may also be committed before its verified usage write fails.
// Remember only exact plan revisions for the current browser session.
let trainingPlanDistributionUsageRecovery = new Map();
let trainingPlanAutoSaveTimer = null;
let trainingPlanAutoSavePaused = false;
let trainingPlanRecoveredConflict = false;
const TRAINING_PLAN_AUTOSAVE_DELAY_MS = 850;
let trainingPlanTemplateBusy = false;
let trainingPlanSaveBackBusy = false;
let trainingPlanSaveBackItemId = null;
let trainingPlanSaveBackAudiences = [];
let trainingPlanSaveBackOperation = 0;
let trainingPlanChangeVersion = 0;
let trainingPlanPickerMode = null;
let trainingPlanPickerLoading = false;
let trainingPlanPickerAddedCounts = new Map();
let trainingPlanDistributeBusy = false;
let trainingPlanLeaveResolver = null;
let trainingPlanWeekRequestId = 0;
let trainingPlanDayRequestId = 0;
let trainingPlanSessionIdentityId = "";
// Old T51 tabs can ONLY read the legacy key. Never expose a T52 individual-set
// draft to those tabs: their clone function drops setDetails irreversibly.
const TRAINING_PLAN_LEGACY_LEAVE_BACKUP_KEY =
  "appbasis.training-plan.leave-backup.v1";
const TRAINING_PLAN_LEAVE_BACKUP_KEY =
  "appbasis.training-plan.leave-backup.v3";

function isTrainingPlanSubject(value) {
  return value !== null &&
    typeof value === "object" &&
    typeof value.id === "string" &&
    value.id.length > 0 &&
    typeof value.firstName === "string" &&
    typeof value.lastName === "string" &&
    typeof value.displayName === "string";
}

function isTrainingPlanOverviewGroup(value) {
  return value !== null &&
    typeof value === "object" &&
    typeof value.id === "string" &&
    value.id.length > 0 &&
    typeof value.name === "string" &&
    value.name.length > 0 &&
    (value.shortName === null || typeof value.shortName === "string");
}

function isTrainingPlanOverview(value) {
  return value !== null &&
    typeof value === "object" &&
    isTrainingPlanOverviewGroup(value.group) &&
    typeof value.weekStart === "string" &&
    /^\\d{4}-\\d{2}-\\d{2}$/.test(value.weekStart) &&
    typeof value.weekEnd === "string" &&
    /^\\d{4}-\\d{2}-\\d{2}$/.test(value.weekEnd) &&
    Array.isArray(value.dates) &&
    value.dates.length === 7 &&
    value.dates.every(
      (date) => typeof date === "string" && /^\\d{4}-\\d{2}-\\d{2}$/.test(date),
    ) &&
    Array.isArray(value.rows) &&
    value.rows.every(
      (row) =>
        row !== null &&
        typeof row === "object" &&
        isTrainingPlanSubject(row.subject) &&
        Array.isArray(row.cells) &&
        row.cells.length === 7 &&
        row.cells.every(
          (cell) =>
            cell !== null &&
            typeof cell === "object" &&
            typeof cell.planDate === "string" &&
            /^\\d{4}-\\d{2}-\\d{2}$/.test(cell.planDate) &&
            (cell.planId === null || typeof cell.planId === "string") &&
            Number.isSafeInteger(cell.durationMinutes) &&
            cell.durationMinutes >= 0 &&
            Number.isSafeInteger(cell.exerciseCount) &&
            cell.exerciseCount >= 0 &&
            Array.isArray(cell.attendanceStatuses) &&
            cell.attendanceStatuses.every(
              (status) =>
                status === "open" ||
                status === "present" ||
                status === "excused" ||
                status === "absent",
            ) &&
            new Set(cell.attendanceStatuses).size ===
              cell.attendanceStatuses.length,
        ),
    );
}

function isTrainingPlanBlockTemplateSummary(value) {
  return value !== null &&
    typeof value === "object" &&
    typeof value.id === "string" &&
    value.id.length > 0 &&
    Number.isSafeInteger(value.currentRevision) &&
    value.currentRevision >= 1 &&
    typeof value.name === "string" &&
    value.name.length > 0 &&
    typeof value.audienceName === "string" &&
    value.audienceName.length > 0 &&
    (value.durationMinutes === null ||
      (Number.isSafeInteger(value.durationMinutes) && value.durationMinutes >= 1)) &&
    Number.isSafeInteger(value.exerciseCount) &&
    value.exerciseCount >= 0;
}

function isTrainingPlanTemplateExercise(value) {
  return value !== null &&
    typeof value === "object" &&
    typeof value.sourceExerciseId === "string" &&
    value.sourceExerciseId.length > 0 &&
    typeof value.name === "string" &&
    value.name.length > 0 &&
    (value.sets === null || typeof value.sets === "string") &&
    (value.repetitions === null || typeof value.repetitions === "string") &&
    (value.amount === null || typeof value.amount === "string") &&
    (value.unit === null || typeof value.unit === "string") &&
    (value.comment === null || typeof value.comment === "string");
}

function isTrainingPlanBlockTemplate(value) {
  const item = value?.item;
  return value !== null &&
    typeof value === "object" &&
    typeof value.id === "string" &&
    value.id.length > 0 &&
    Number.isSafeInteger(value.currentRevision) &&
    value.currentRevision >= 1 &&
    item !== null &&
    typeof item === "object" &&
    item.kind === "block" &&
    item.sourceBlockId === value.id &&
    item.sourceBlockRevision === value.currentRevision &&
    typeof item.name === "string" &&
    item.name.length > 0 &&
    (item.durationMinutes === null ||
      (Number.isSafeInteger(item.durationMinutes) && item.durationMinutes >= 1)) &&
    (item.note === null || typeof item.note === "string") &&
    Array.isArray(item.exercises) &&
    item.exercises.every(isTrainingPlanTemplateExercise);
}

function isTrainingPlanBlockTemplateAudience(value) {
  return value !== null &&
    typeof value === "object" &&
    typeof value.id === "string" &&
    value.id.length > 0 &&
    typeof value.name === "string" &&
    value.name.length > 0 &&
    (value.shortName === null || typeof value.shortName === "string");
}

function isTrainingPlanSavedBlockTemplate(value) {
  return value !== null &&
    typeof value === "object" &&
    typeof value.id === "string" &&
    value.id.length > 0 &&
    value.currentRevision === 1 &&
    typeof value.name === "string" &&
    value.name.length > 0 &&
    typeof value.audienceId === "string" &&
    value.audienceId.length > 0 &&
    typeof value.audienceName === "string" &&
    value.audienceName.length > 0 &&
    (value.durationMinutes === null ||
      (Number.isSafeInteger(value.durationMinutes) && value.durationMinutes >= 1)) &&
    Number.isSafeInteger(value.exerciseCount) &&
    value.exerciseCount >= 0;
}

/* T52_INDIVIDUAL_TRAINING_SETS_V1 */
function isTrainingPlanDetailedSetRows(value) {
  return Array.isArray(value) && value.length >= 1 && value.length <= 30 &&
    value.every((row) => row !== null && typeof row === "object" &&
      !Array.isArray(row) &&
      (row.repetitions === null || typeof row.repetitions === "string") &&
      (row.amount === null || typeof row.amount === "string") &&
      (row.unit === null || typeof row.unit === "string") &&
      (row.amount !== null || row.unit === null));
}
function isTrainingPlanExercise(value) {
  return value !== null &&
    typeof value === "object" &&
    value.kind === "exercise" &&
    typeof value.itemId === "string" &&
    value.itemId.length > 0 &&
    (value.sourceExerciseId === null || typeof value.sourceExerciseId === "string") &&
    typeof value.name === "string" &&
    Number.isSafeInteger(value.sortOrder) &&
    value.sortOrder >= 0 &&
    (value.sets === null || typeof value.sets === "string") &&
    (value.repetitions === null || typeof value.repetitions === "string") &&
    (value.amount === null || typeof value.amount === "string") &&
    (value.unit === null || typeof value.unit === "string") &&
    (value.setDetails === undefined || isTrainingPlanDetailedSetRows(value.setDetails)) &&
    (value.comment === null || typeof value.comment === "string");
}

function isTrainingPlanItem(value) {
  if (isTrainingPlanExercise(value)) return true;
  return value !== null &&
    typeof value === "object" &&
    value.kind === "block" &&
    typeof value.itemId === "string" &&
    value.itemId.length > 0 &&
    (value.sourceBlockId === null || typeof value.sourceBlockId === "string") &&
    (value.sourceBlockRevision === null ||
      (Number.isSafeInteger(value.sourceBlockRevision) && value.sourceBlockRevision >= 1)) &&
    ((value.sourceBlockId === null && value.sourceBlockRevision === null) ||
      (value.sourceBlockId !== null && value.sourceBlockRevision !== null)) &&
    typeof value.name === "string" &&
    (value.durationMinutes === null ||
      (Number.isSafeInteger(value.durationMinutes) && value.durationMinutes >= 1)) &&
    (value.note === null || typeof value.note === "string") &&
    Number.isSafeInteger(value.sortOrder) &&
    value.sortOrder >= 0 &&
    Array.isArray(value.exercises) &&
    value.exercises.every((exercise) => isTrainingPlanExercise(exercise));
}

function isTrainingPlanSnapshot(value) {
  return value !== null &&
    typeof value === "object" &&
    typeof value.id === "string" &&
    value.id.length > 0 &&
    typeof value.subjectId === "string" &&
    typeof value.planDate === "string" &&
    /^\\d{4}-\\d{2}-\\d{2}$/.test(value.planDate) &&
    Number.isSafeInteger(value.currentRevision) &&
    value.currentRevision >= 1 &&
    typeof value.createdAt === "string" &&
    typeof value.updatedAt === "string" &&
    value.revision !== null &&
    typeof value.revision === "object" &&
    value.revision.revision === value.currentRevision &&
    (value.revision.note === null || typeof value.revision.note === "string") &&
    Array.isArray(value.revision.items) &&
    value.revision.items.every(isTrainingPlanItem) &&
    typeof value.revision.createdAt === "string";
}

function isTrainingPlanAttendance(value) {
  return value !== null &&
    typeof value === "object" &&
    typeof value.sessionId === "string" &&
    value.sessionId.length > 0 &&
    typeof value.sessionDate === "string" &&
    /^\\d{4}-\\d{2}-\\d{2}$/.test(value.sessionDate) &&
    (
      value.status === "open" ||
      value.status === "present" ||
      value.status === "excused" ||
      value.status === "absent"
    );
}

async function bootstrapTrainingPlans() {
  const generation = trainingPlanSessionGeneration;
  trainingPlansReady = false;
  trainingPlansCanEdit = false;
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
  trainingPlanWeekAttendance = [];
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
      features?.blockTemplateSaveBack !== true ||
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
    trainingPlanOverviewGroups = [];
    trainingPlanSelectedOverviewGroupId = "";
    trainingPlanOverview = null;
    trainingPlanOverviewLoading = false;
    trainingPlanBlockTemplates = [];
    trainingPlanWeekPlans = [];
    trainingPlanWeekAttendance = [];
    trainingPlanWeekLoaded = false;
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

function prepareTrainingPlansView() {
  if (!trainingPlansReady) return;
  renderTrainingPlanSubjects();
  renderTrainingPlanOverviewGroups();
  renderTrainingPlanBlockTemplates();
  renderTrainingPlanMode();
  renderTrainingPlanWeek();
  renderTrainingPlanOverview();
  void refreshTrainingPlanDependencies();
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
      trainingPlanWeekAttendance = [];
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

    const status = document.createElement("span");
    status.className = "training-plan-group-row__status";
    const statusTitle = document.createElement("strong");
    statusTitle.textContent = cell.planId ? "Plan" : trainingPlansCanEdit ? "＋ Plan" : "—";
    const statusDetail = document.createElement("span");
    statusDetail.textContent = trainingPlanAttendanceCompactLabel(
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

`;
