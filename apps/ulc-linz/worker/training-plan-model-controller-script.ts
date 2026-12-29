/** B10: one ordered fragment of the SAME classic browser script; not a separate runtime module. */
export const ULC_TRAINING_PLAN_MODEL_SCRIPT = `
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
  pickerFilter: document.querySelector("#training-plan-picker-filter"),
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
let trainingPlanDelegatedSubject = false;
// A successful login bootstrap can satisfy the FIRST immediate page open.
// Never persist the organization-scoped snapshot across sessions.
let trainingPlanBootstrapDependenciesAt = 0;
const TRAINING_PLAN_BOOTSTRAP_REUSE_MS = 10000;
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
let trainingPlanRegistrations = [];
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
const TRAINING_PLAN_FOCUS_BACKUP_KEY = "appbasis.training-plan.leave-backup.ap13";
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


function isTrainingPlanSavedBlockTemplate(value) {
  return value !== null &&
    typeof value === "object" &&
    typeof value.id === "string" &&
    value.id.length > 0 &&
    value.currentRevision === 1 &&
    typeof value.name === "string" &&
    value.name.length > 0 &&
    (value.audienceId === null || (typeof value.audienceId === "string" && value.audienceId.length > 0)) &&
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
    (value.revision.focuses === undefined || (Array.isArray(value.revision.focuses) &&
      value.revision.focuses.every((f,i,all) => typeof f?.name === "string" &&
        Number.isSafeInteger(f.start) && f.start >= (all[i-1]?.start ?? 0) &&
        f.start <= value.revision.items.length))) &&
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

`;
