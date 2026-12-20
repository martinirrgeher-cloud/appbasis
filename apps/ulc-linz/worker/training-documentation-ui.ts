export const ULC_TRAINING_DOCUMENTATION_HTML = `
          <section class="app-section" data-app-section="training-documentation" id="training-documentation" hidden>
            <section class="hero training-documentation-hero ab-training-page-header">
              <div>
                <p class="eyebrow">Training</p>
                <h1>Trainingsdokumentation</h1>
                <p class="summary">Geplantes Training übernehmen, tatsächliche Durchführung dokumentieren und abschließen.</p>
              </div>
              <button class="button button--secondary" type="button" data-open-view="training-plans">← Planung</button>
            </section>

            <p class="message message--error" id="training-documentation-message" role="alert" hidden></p>
            <p class="message message--success" id="training-documentation-success" role="status" hidden></p>

            <section class="card training-documentation-toolbar">
              <label>Gruppe
                <select id="training-documentation-group"><option value="">Alle Gruppen</option></select>
              </label>
              <label>Athlet
                <select id="training-documentation-subject">
                  <option value="">Athlet wählen</option>
                </select>
              </label>
              <label>Trainingstag
                <input id="training-documentation-date" type="date" />
              </label>
              <button class="button button--primary" id="training-documentation-load" type="button">Training laden</button>
            </section>

            <section class="training-documentation-day" id="training-documentation-day" hidden>
              <section class="card training-documentation-summary">
                <div>
                  <p class="eyebrow">Ist-Dokumentation</p>
                  <h2 id="training-documentation-title">Training</h2>
                  <p class="settings-note" id="training-documentation-meta"></p>
                </div>
                <div class="training-documentation-status-row">
                  <span class="training-documentation-status" id="training-documentation-status">Noch nicht begonnen</span>
                  <span class="training-documentation-attendance" id="training-documentation-attendance">Anwesenheit: offen</span>
                  <span class="training-documentation-progress" id="training-documentation-progress">Durchgeführt: –</span>
                </div>
                <div id="documentation-preview"></div>
                <div class="training-documentation-actions">
                  <button class="button button--primary" id="training-documentation-start" type="button">Dokumentation starten</button>
                  <button class="button button--secondary" id="training-documentation-refresh-attendance" type="button" hidden>Anwesenheit übernehmen</button>
                  <button class="button button--secondary" id="training-documentation-reopen" type="button" hidden>Wieder öffnen</button>
                </div>
              </section>

              <section class="card training-documentation-note-card" id="training-documentation-editor" hidden>
                <div class="training-documentation-section-heading">
                  <div>
                    <p class="eyebrow">Trainingstag</p>
                    <h2>Notiz</h2>
                  </div>
                  <small>Abweichungen und Beobachtungen zum gesamten Training.</small>
                </div>
                <label>Notiz zur tatsächlichen Durchführung
                  <textarea id="training-documentation-note" maxlength="3000" rows="3" placeholder="Abweichungen, Beobachtungen, Hinweise …"></textarea>
                </label>
              </section>

              <div class="training-documentation-section-heading training-documentation-items-heading">
                <div>
                  <p class="eyebrow">Durchführung</p>
                  <h2>Übungen &amp; Blöcke</h2>
                </div>
                <small>Planwerte bleiben unverändert; darunter dokumentierst du das tatsächliche Training.</small>
              </div>

              <section class="training-documentation-items" id="training-documentation-items"></section>
              <div class="training-documentation-manual-add" id="training-documentation-manual-add" hidden>
                <label>Neue Übung
                  <input id="training-documentation-new-exercise" type="text" maxlength="120" placeholder="z. B. Sprint 30 m" />
                </label>
                <button class="button button--secondary" type="button" id="training-documentation-add-exercise">+ Übung hinzufügen</button>
              </div>

              <section class="card training-documentation-savebar" id="training-documentation-savebar" hidden>
                <div>
                  <strong class="app-save-state" id="training-documentation-save-state" data-state="saved" role="status" aria-live="polite" aria-atomic="true">Gespeichert</strong>
                  <small>Änderungen werden automatisch gespeichert.</small>
                </div>
                <div class="training-documentation-save-actions">
                  <button class="button button--secondary" id="training-documentation-complete" type="button">Abschließen</button>
                  <button class="button button--primary" id="training-documentation-save" type="button">💾 Jetzt speichern</button>
                </div>
              </section>
            </section>

            <div class="training-documentation-leave-backdrop" id="training-documentation-leave-dialog" hidden>
              <section class="card training-documentation-leave-dialog" role="dialog" aria-modal="true" aria-labelledby="training-documentation-leave-title">
                <p class="eyebrow">Ungespeicherte Änderungen</p>
                <h2 id="training-documentation-leave-title">Dokumentation verlassen?</h2>
                <p class="settings-note">Du hast Änderungen, die noch nicht gespeichert wurden.</p>
                <div class="training-documentation-leave-actions">
                  <button class="button button--primary" id="training-documentation-leave-save" type="button">Speichern &amp; verlassen</button>
                  <button class="button button--danger" id="training-documentation-leave-discard" type="button">Änderungen verwerfen</button>
                  <button class="button button--secondary" id="training-documentation-leave-stay" type="button">Zurück</button>
                </div>
              </section>
            </div>
          </section>
`;

export const ULC_TRAINING_DOCUMENTATION_CSS = `
.training-documentation-hero {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  align-items: flex-start;
}

.training-documentation-toolbar {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(150px, .6fr) auto;
  gap: 10px;
  align-items: end;
  margin-bottom: var(--ab-space-2);
  padding: var(--ab-space-2);
}

.training-documentation-toolbar label,
.training-documentation-manual-add label,
.training-documentation-note-card label,
.training-documentation-field {
  display: grid;
  gap: 5px;
  font-size: .76rem;
  font-weight: 700;
  color: var(--secondary);
}

.training-documentation-toolbar select,
.training-documentation-toolbar input,
.training-documentation-manual-add input,
.training-documentation-note-card textarea,
.training-documentation-field input,
.training-documentation-field textarea {
  min-height: var(--ab-touch-target);
  min-width: 0;
  box-sizing: border-box;
  width: 100%;
}

.training-documentation-manual-add { display: grid; gap: 8px; align-items: end; }
.training-documentation-manual-add[hidden] { display: none; }
@media (min-width: 720px) { .training-documentation-manual-add { grid-template-columns: 1fr auto; } }
.training-documentation-day,
.training-documentation-items {
  display: grid;
  gap: 10px;
}

.training-documentation-summary,
.training-documentation-note-card {
  padding: 14px;
}

.training-documentation-summary {
  display: grid;
  gap: 10px;
}

.training-documentation-summary h2 {
  margin: 2px 0 0;
}

.training-documentation-status-row,
.training-documentation-actions,
.training-documentation-save-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.training-documentation-status,
.training-documentation-attendance,
.training-documentation-progress {
  display: inline-flex;
  align-items: center;
  min-height: 30px;
  border-radius: 999px;
  border: 1px solid var(--border);
  padding: 4px 10px;
  font-size: .72rem;
  font-weight: 800;
  background: var(--surface-muted, #f6f7f8);
}

.training-documentation-status[data-state="completed"],
.training-documentation-progress[data-state="complete"] {
  border-width: 2px;
}

.training-documentation-status[data-state="dirty"] {
  border-style: dashed;
}

.training-documentation-section-heading {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  align-items: end;
  margin-bottom: 10px;
}

.training-documentation-section-heading h2,
.training-documentation-section-heading p {
  margin: 0;
}

.training-documentation-section-heading small {
  max-width: 420px;
  color: var(--secondary);
  font-size: .72rem;
  line-height: 1.4;
  text-align: right;
}

.training-documentation-items-heading {
  margin: 4px 2px 0;
}

.training-documentation-item {
  min-width: 0;
  padding: var(--ab-space-2);
}
.training-documentation-item__head {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ab-space-2);
  align-items: center;
}
.training-documentation-item__head :is(h3, h4) {
  flex: 1 1 140px;
  min-width: 0;
  margin: 0;
}
.training-documentation-toggle {
  display: flex;
  align-items: center;
  gap: var(--ab-space-2);
  width: 100%;
  min-height: var(--ab-touch-target);
  padding: 0 4px;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: .9rem;
  text-align: left;
  overflow-wrap: anywhere;
  cursor: pointer;
}
.training-documentation-toggle small { display: block; color: var(--secondary); }
.training-documentation-body:not([hidden]) {
  display: grid;
  gap: var(--ab-space-2);
  margin-top: var(--ab-space-2);
  overflow-wrap: anywhere;
}

.training-documentation-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.training-documentation-actual-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}

.training-documentation-planned {
  padding: 9px 10px;
  border-radius: 10px;
  border-left: 3px solid var(--border);
  background: var(--surface-muted, #f6f7f8);
  color: var(--secondary);
  font-size: .75rem;
  line-height: 1.45;
}

.training-documentation-actual {
  display: grid;
  gap: 8px;
  padding: var(--ab-space-2);
  border-left: 3px solid var(--accent);
}

.training-documentation-group-label {
  color: var(--secondary);
  font-size: .68rem;
  font-weight: 900;
  letter-spacing: .06em;
  text-transform: uppercase;
}

.training-documentation-block-exercises {
  display: grid;
  gap: 8px;
  padding-left: 12px;
  border-left: 3px solid var(--border);
}

.training-documentation-exercise {
  display: grid;
  gap: 10px;
  padding: 11px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--surface, #fff);
}

.training-documentation-performed input { margin: 0; }
.training-documentation-performed {
  min-height: var(--ab-touch-target);
  display: inline-flex;
  gap: 7px;
  align-items: center;
  color: inherit;
  font-size: .78rem;
  font-weight: 800;
}

.training-documentation-savebar {
  position: sticky;
  bottom: 8px;
  z-index: 9;
  display: flex;
  justify-content: space-between;
  gap: 12px;
  align-items: center;
  padding: 12px 14px;
}

.training-documentation-savebar strong,
.training-documentation-savebar small {
  display: block;
}

.training-documentation-savebar small {
  color: var(--secondary);
  margin-top: 2px;
}

.training-documentation-leave-backdrop {
  position: fixed;
  inset: 0;
  z-index: 80;
  display: grid;
  place-items: center;
  padding: 16px;
  background: rgb(15 23 42 / .45);
}

.training-documentation-leave-backdrop[hidden] {
  display: none;
}

.training-documentation-leave-dialog {
  width: min(520px, 100%);
  padding: 18px;
}

.training-documentation-leave-actions {
  display: grid;
  gap: 8px;
  margin-top: 14px;
}

@media (max-width: 640px) {
  .training-documentation-hero {
    display: grid;
  }

  .training-documentation-toolbar {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--ab-space-2);
  }
  .training-documentation-toolbar button { padding-inline: 4px; }

  .training-documentation-grid {
    grid-template-columns: 1fr;
  }

  .training-documentation-actual-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .training-documentation-section-heading {
    display: grid;
    gap: 4px;
    align-items: start;
  }

  .training-documentation-section-heading small {
    max-width: none;
    text-align: left;
  }

  .training-documentation-savebar {
    display: grid;
    align-items: stretch;
  }

  .training-documentation-save-actions {
    justify-content: stretch;
  }

  .training-documentation-save-actions .button {
    flex: 1 1 0;
  }
}
/* Documentation save controls stay visible above phone safe areas. */
.training-documentation-savebar {
  bottom: max(8px, env(safe-area-inset-bottom));
}
.training-documentation-savebar > *,
.training-documentation-toolbar > *,
.training-documentation-actual-grid > * { min-width: 0; }
@media (max-width: 640px) {
  .training-documentation-savebar {
    padding: 10px;
    gap: 8px;
  }
  .training-documentation-save-actions { flex-wrap: nowrap; gap: 6px; }
  .training-documentation-save-actions .button {
    min-width: 0;
    min-height: var(--touch);
  }
}

/* Compact documentation status pills retain their full labels on phones. */
@media (max-width: 640px) {
  .training-documentation-status-row { gap: 6px; min-width: 0; }
  .training-documentation-status,
  .training-documentation-attendance,
  .training-documentation-progress {
    max-width: 100%;
    min-width: 0;
    overflow-wrap: anywhere;
    white-space: normal;
    line-height: 1.3;
  }
}

`;

export const ULC_TRAINING_DOCUMENTATION_SCRIPT = `
const trainingDocumentationElements = Object.freeze({
  quickAction: document.querySelector("#training-documentation-quick-action"),
  accessLabel: document.querySelector("#training-documentation-access-label"),
  message: document.querySelector("#training-documentation-message"),
  success: document.querySelector("#training-documentation-success"),
  group: document.querySelector("#training-documentation-group"),
  manualAdd: document.querySelector("#training-documentation-manual-add"),
  newExercise: document.querySelector("#training-documentation-new-exercise"),
  addExercise: document.querySelector("#training-documentation-add-exercise"),
  subject: document.querySelector("#training-documentation-subject"),
  date: document.querySelector("#training-documentation-date"),
  load: document.querySelector("#training-documentation-load"),
  day: document.querySelector("#training-documentation-day"),
  title: document.querySelector("#training-documentation-title"),
  meta: document.querySelector("#training-documentation-meta"),
  status: document.querySelector("#training-documentation-status"),
  attendance: document.querySelector("#training-documentation-attendance"),
  progress: document.querySelector("#training-documentation-progress"),
  start: document.querySelector("#training-documentation-start"),
  refreshAttendance: document.querySelector("#training-documentation-refresh-attendance"),
  reopen: document.querySelector("#training-documentation-reopen"),
  editor: document.querySelector("#training-documentation-editor"),
  note: document.querySelector("#training-documentation-note"),
  items: document.querySelector("#training-documentation-items"),
  savebar: document.querySelector("#training-documentation-savebar"),
  saveState: document.querySelector("#training-documentation-save-state"),
  save: document.querySelector("#training-documentation-save"),
  complete: document.querySelector("#training-documentation-complete"),
  leaveDialog: document.querySelector("#training-documentation-leave-dialog"),
  leaveSave: document.querySelector("#training-documentation-leave-save"),
  leaveDiscard: document.querySelector("#training-documentation-leave-discard"),
  leaveStay: document.querySelector("#training-documentation-leave-stay"),
});

let trainingDocumentationSessionGeneration = 0;
let trainingDocumentationReady = false;
let trainingDocumentationCanEdit = false;
let trainingDocumentationSubjects = [];
let trainingDocumentationGroups = [];
let trainingDocumentationMemberships = [];
let trainingDocumentationGroupRequired = false;
let trainingDocumentationSelectedGroupId = "";
let trainingDocumentationDay = null;
let trainingDocumentationDraft = null;
let trainingDocumentationDirty = false;
let trainingDocumentationBusy = false;
// A synchronous, identity-bound reservation serializes structural actions
// while ordinary autosave requests remain independent and editable.
let trainingDocumentationStructureReservation = null;
let trainingDocumentationLeaveResolver = null;
// F1.1: network writes are independent of structural loading and field editing.
const TRAINING_DOCUMENTATION_AUTOSAVE_DELAY_MS = 850;
let trainingDocumentationSaveTimer = null;
let trainingDocumentationSaveInFlight = null;
let trainingDocumentationSaveBusy = false;
let trainingDocumentationChangeVersion = 0;
let trainingDocumentationAutoSavePaused = false;

function trainingDocumentationIsOffline() {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

function setTrainingDocumentationSaveState(state, label) {
  if (!trainingDocumentationElements.saveState) return;
  trainingDocumentationElements.saveState.dataset.state = state;
  trainingDocumentationElements.saveState.textContent = label;
}

function cancelTrainingDocumentationAutoSave() {
  if (trainingDocumentationSaveTimer !== null) clearTimeout(trainingDocumentationSaveTimer);
  trainingDocumentationSaveTimer = null;
}

function scheduleTrainingDocumentationSave() {
  cancelTrainingDocumentationAutoSave();
  if (!trainingDocumentationDirty || !trainingDocumentationDay?.documentation ||
      !trainingDocumentationCanEdit || trainingDocumentationBusy ||
      trainingDocumentationSaveInFlight || trainingDocumentationAutoSavePaused ||
      trainingDocumentationIsOffline()) return;
  trainingDocumentationSaveTimer = setTimeout(() => {
    trainingDocumentationSaveTimer = null;
    if (!trainingDocumentationDirty || trainingDocumentationSaveInFlight ||
        trainingDocumentationBusy || trainingDocumentationAutoSavePaused ||
        trainingDocumentationIsOffline()) return;
    void saveTrainingDocumentation();
  }, TRAINING_DOCUMENTATION_AUTOSAVE_DELAY_MS);
}

async function saveTrainingDocumentationUntilClean() {
  cancelTrainingDocumentationAutoSave();
  while (trainingDocumentationDirty || trainingDocumentationSaveInFlight) {
    if (!(await saveTrainingDocumentation())) return false;
  }
  return true;
}


function isTrainingDocumentationSubject(value) {
  return value !== null &&
    typeof value === "object" &&
    typeof value.id === "string" &&
    value.id.length > 0 &&
    typeof value.displayName === "string" &&
    value.displayName.length > 0;
}

function isTrainingDocumentationPlan(value) {
  return value === null ||
    (
      value !== null &&
      typeof value === "object" &&
      typeof value.id === "string" &&
      typeof value.subjectId === "string" &&
      typeof value.planDate === "string" &&
      Number.isSafeInteger(value.currentRevision) &&
      value.currentRevision >= 1 &&
      value.revision !== null &&
      typeof value.revision === "object" &&
      Array.isArray(value.revision.items)
    );
}

function isTrainingDocumentationSnapshot(value) {
  return value === null ||
    (
      value !== null &&
      typeof value === "object" &&
      typeof value.id === "string" &&
      value.id.length > 0 &&
      typeof value.subjectId === "string" &&
      /^\\d{4}-\\d{2}-\\d{2}$/.test(value.sessionDate || "") &&
      (value.sourcePlanId === null || typeof value.sourcePlanId === "string") &&
      (value.sourcePlanRevision === null || Number.isSafeInteger(value.sourcePlanRevision)) &&
      ((value.sourcePlanId === null) === (value.sourcePlanRevision === null)) &&
      Number.isSafeInteger(value.currentRevision) &&
      ["draft", "completed"].includes(value.status) &&
      value.revision !== null &&
      typeof value.revision === "object" &&
      value.revision.revision === value.currentRevision &&
      Array.isArray(value.revision.items) &&
      Array.isArray(value.revision.attendance)
    );
}

function trainingDocumentationClone(value) {
  return JSON.parse(JSON.stringify(value));
}

function trainingDocumentationDraftFromSnapshot(snapshot) {
  return {
    note: snapshot?.revision?.note || "",
    items: trainingDocumentationClone(snapshot?.revision?.items || []),
  };
}

function resetTrainingDocumentationSessionState() {
  trainingDocumentationSessionGeneration += 1;
  trainingDocumentationReady = false;
  trainingDocumentationCanEdit = false;
  trainingDocumentationSubjects = [];
  trainingDocumentationGroups = [];
  trainingDocumentationMemberships = [];
  trainingDocumentationGroupRequired = false;
  trainingDocumentationSelectedGroupId = "";
  trainingDocumentationDay = null;
  trainingDocumentationDraft = null;
  trainingDocumentationDirty = false;
  trainingDocumentationBusy = false;
  trainingDocumentationStructureReservation = null;
  cancelTrainingDocumentationAutoSave();
  trainingDocumentationSaveInFlight = null;
  trainingDocumentationSaveBusy = false;
  trainingDocumentationChangeVersion = 0;
  trainingDocumentationAutoSavePaused = false;
  resolveTrainingDocumentationLeaveDecision("stay");
  renderTrainingDocumentationSubjects();
  renderTrainingDocumentationDay();
  refreshTrainingDocumentationControls();
}

async function bootstrapTrainingDocumentation() {
  const generation = ++trainingDocumentationSessionGeneration;
  trainingDocumentationReady = false;
  trainingDocumentationCanEdit = false;
  trainingDocumentationSubjects = [];
  trainingDocumentationGroups = [];
  trainingDocumentationMemberships = [];
  trainingDocumentationGroupRequired = false;
  trainingDocumentationSelectedGroupId = "";
  trainingDocumentationDay = null;
  trainingDocumentationDraft = null;
  trainingDocumentationDirty = false;
  trainingDocumentationBusy = false;
  trainingDocumentationStructureReservation = null;
  cancelTrainingDocumentationAutoSave();
  trainingDocumentationSaveInFlight = null;
  trainingDocumentationSaveBusy = false;
  trainingDocumentationChangeVersion = 0;
  trainingDocumentationAutoSavePaused = false;
  renderTrainingDocumentationGroups();
  renderTrainingDocumentationSubjects();
  renderTrainingDocumentationDay();
  refreshTrainingDocumentationControls();
  showMessage(trainingDocumentationElements.message, "");

  try {
    const payload = await requestJson("/api/modules/training-documentation");
    if (generation !== trainingDocumentationSessionGeneration) return;
    if (
      payload?.module?.moduleId !== "training_documentation" ||
      payload?.module?.features?.planSnapshot !== true ||
      payload?.module?.features?.manualSave !== true ||
      payload?.module?.features?.optimisticConcurrency !== true ||
      payload?.access?.view !== true ||
      typeof payload?.access?.edit !== "boolean" ||
      !Array.isArray(payload?.subjects) ||
      !payload.subjects.every(isTrainingDocumentationSubject) ||
      !Array.isArray(payload?.groups) ||
      !payload.groups.every((g) => g && typeof g.id === "string" && typeof g.name === "string") ||
      !Array.isArray(payload?.memberships) ||
      !payload.memberships.every((m) => m && typeof m.subjectId === "string" && typeof m.groupId === "string") ||
      typeof payload?.groupRequired !== "boolean"
    ) {
      throw new Error("INVALID_TRAINING_DOCUMENTATION_CONTRACT");
    }
    trainingDocumentationReady = true;
    trainingDocumentationCanEdit = payload.access.edit;
    trainingDocumentationSubjects = payload.subjects.slice();
    trainingDocumentationGroups = payload.groups.slice();
    trainingDocumentationMemberships = payload.memberships.slice();
    trainingDocumentationGroupRequired = payload.groupRequired;
    renderTrainingDocumentationGroups();
    renderTrainingDocumentationSubjects();
  } catch (error) {
    if (generation !== trainingDocumentationSessionGeneration) return;
    trainingDocumentationReady = false;
    trainingDocumentationCanEdit = false;
    trainingDocumentationSubjects = [];
    if (error?.status !== 403) {
      showMessage(
        trainingDocumentationElements.message,
        "Die Trainingsdokumentation ist derzeit nicht verfügbar.",
      );
    }
  } finally {
    if (generation === trainingDocumentationSessionGeneration) {
      refreshTrainingDocumentationControls();
      refreshAppAvailability();
    }
  }
}

function prepareTrainingDocumentationView() {
  if (!trainingDocumentationReady) return;
  renderTrainingDocumentationGroups();
  renderTrainingDocumentationSubjects();
  if (
    trainingDocumentationElements.date &&
    !trainingDocumentationElements.date.value
  ) {
    trainingDocumentationElements.date.value = localIsoDate(new Date());
  }
  if (
    trainingDocumentationElements.subject &&
    !trainingDocumentationElements.subject.value &&
    trainingDocumentationSubjects.length === 1
  ) {
    trainingDocumentationElements.subject.value =
      trainingDocumentationSubjects[0].id;
  }
  refreshTrainingDocumentationControls();
}

async function openTrainingDocumentationForDay(subjectId, sessionDate) {
  if (!trainingDocumentationReady) return false;
  const reservation = reserveTrainingDocumentationStructure();
  if (!reservation) return false;
  try {
    if ((trainingDocumentationDirty || trainingDocumentationSaveInFlight) &&
        !(await prepareTrainingDocumentationForLeave(reservation))) return false;
    if (!trainingDocumentationStructureIsCurrent(reservation)) return false;
    const member = trainingDocumentationMemberships.find((entry) => entry.subjectId === subjectId);
    if (member && trainingDocumentationGroups.some((entry) => entry.id === member.groupId)) {
      trainingDocumentationSelectedGroupId = member.groupId;
    } else if (!trainingDocumentationGroupRequired) {
      trainingDocumentationSelectedGroupId = "";
    }
    renderTrainingDocumentationGroups();
    renderTrainingDocumentationSubjects();
    if (trainingDocumentationElements.subject) {
      trainingDocumentationElements.subject.value = subjectId;
    }
    if (trainingDocumentationElements.date) {
      trainingDocumentationElements.date.value = sessionDate;
    }
    showAppSection("training-documentation");
    return await loadTrainingDocumentationDay(true, reservation);
  } finally {
    releaseTrainingDocumentationStructure(reservation);
  }
}

function renderTrainingDocumentationGroups() {
  const select = trainingDocumentationElements.group;
  if (!select) return;
  if (trainingDocumentationGroupRequired &&
      !trainingDocumentationGroups.some((g) => g.id === trainingDocumentationSelectedGroupId)) {
    trainingDocumentationSelectedGroupId = trainingDocumentationGroups[0]?.id || "";
  }
  select.replaceChildren();
  if (!trainingDocumentationGroupRequired) {
    const all = document.createElement("option");
    all.value = "";
    all.textContent = "Alle Gruppen";
    select.append(all);
  }
  for (const group of trainingDocumentationGroups) {
    const option = document.createElement("option");
    option.value = group.id;
    option.textContent = group.shortName ? group.name + " (" + group.shortName + ")" : group.name;
    select.append(option);
  }
  select.value = trainingDocumentationSelectedGroupId;
}

function trainingDocumentationVisibleSubjects() {
  const groupId = trainingDocumentationSelectedGroupId;
  if (!groupId && !trainingDocumentationGroupRequired) return trainingDocumentationSubjects;
  if (!groupId) return [];
  const allowed = new Set(trainingDocumentationMemberships
    .filter((entry) => entry.groupId === groupId).map((entry) => entry.subjectId));
  return trainingDocumentationSubjects.filter((entry) => allowed.has(entry.id));
}

function renderTrainingDocumentationSubjects() {
  const select = trainingDocumentationElements.subject;
  if (!select) return;
  const selected = select.value;
  select.replaceChildren();
  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = "Athlet wählen";
  select.append(placeholder);
  const visibleSubjects = trainingDocumentationVisibleSubjects();
  for (const subject of visibleSubjects) {
    const option = document.createElement("option");
    option.value = subject.id;
    option.textContent = subject.displayName;
    select.append(option);
  }
  if (visibleSubjects.some((entry) => entry.id === selected)) {
    select.value = selected;
  } else if (visibleSubjects.length === 1) {
    select.value = visibleSubjects[0].id;
  }
}

async function loadTrainingDocumentationDay(force = false, existingReservation = null) {
  if (!trainingDocumentationReady) return false;
  const ownsReservation = existingReservation === null;
  const reservation = existingReservation || reserveTrainingDocumentationStructure();
  if (!trainingDocumentationStructureIsCurrent(reservation)) return false;
  try {
    if ((trainingDocumentationDirty || trainingDocumentationSaveInFlight) &&
        !(await prepareTrainingDocumentationForLeave(reservation))) return false;
    if (!trainingDocumentationStructureIsCurrent(reservation)) return false;
    const subjectId = trainingDocumentationElements.subject?.value || "";
    const sessionDate = trainingDocumentationElements.date?.value || "";
    if (!subjectId || !/^\\d{4}-\\d{2}-\\d{2}$/.test(sessionDate)) {
      showMessage(
        trainingDocumentationElements.message,
        "Bitte Athlet und Trainingstag auswählen.",
      );
      return false;
    }

    setTrainingDocumentationBusy(true);
    showMessage(trainingDocumentationElements.message, "");
    showMessage(trainingDocumentationElements.success, "");
    const currentRequest = () => trainingDocumentationStructureIsCurrent(reservation) &&
      (trainingDocumentationElements.subject?.value || "") === subjectId &&
      (trainingDocumentationElements.date?.value || "") === sessionDate;
    try {
      const payload = await requestJson(
        "/api/modules/training-documentation/day?subjectId=" +
          encodeURIComponent(subjectId) +
          "&sessionDate=" +
          encodeURIComponent(sessionDate),
      );
      if (!currentRequest()) return false;
      if (
        !isTrainingDocumentationSubject(payload?.subject) ||
        payload.subject.id !== subjectId ||
        !isTrainingDocumentationPlan(payload?.plan) ||
        !isTrainingDocumentationSnapshot(payload?.documentation) ||
        !["present", "excused", "absent", "open"].includes(payload?.attendanceStatus)
      ) {
        throw new Error("INVALID_TRAINING_DOCUMENTATION_DAY");
      }
      if (
        payload.plan !== null &&
        (payload.plan.subjectId !== subjectId ||
          payload.plan.planDate !== sessionDate)
      ) {
        throw new Error("INVALID_TRAINING_DOCUMENTATION_PLAN_SCOPE");
      }
      if (
        payload.documentation !== null &&
        (payload.documentation.subjectId !== subjectId ||
          payload.documentation.sessionDate !== sessionDate)
      ) {
        throw new Error("INVALID_TRAINING_DOCUMENTATION_SCOPE");
      }
      trainingDocumentationDay = {
        subject: payload.subject,
        sessionDate,
        plan: payload.plan,
        sourceFocuses: payload.sourceFocuses,
        documentation: payload.documentation,
        attendanceStatus: payload.attendanceStatus,
      };
      trainingDocumentationDraft = payload.documentation
        ? trainingDocumentationDraftFromSnapshot(payload.documentation)
        : null;
      trainingDocumentationDirty = false;
      trainingDocumentationChangeVersion = 0;
      trainingDocumentationAutoSavePaused = false;
      renderTrainingDocumentationDay();
      return true;
    } catch (error) {
      if (!currentRequest()) return false;
      trainingDocumentationDay = null;
      trainingDocumentationDraft = null;
      trainingDocumentationDirty = false;
      renderTrainingDocumentationDay();
      showMessage(
        trainingDocumentationElements.message,
        error?.status === 403
          ? "Für die Trainingsdokumentation fehlt die Berechtigung."
          : "Das Training konnte nicht geladen werden.",
      );
      return false;
    } finally {
      if (trainingDocumentationStructureIsCurrent(reservation)) {
        setTrainingDocumentationBusy(false);
      }
    }
  } finally {
    if (ownsReservation) releaseTrainingDocumentationStructure(reservation);
  }
}

function renderTrainingDocumentationDay() {
  const day = trainingDocumentationDay;
  if (trainingDocumentationElements.day) {
    trainingDocumentationElements.day.hidden = day === null;
  }
  if (!day) {
    if (trainingDocumentationElements.manualAdd) trainingDocumentationElements.manualAdd.hidden = true;
    trainingDocumentationElements.items?.replaceChildren();
    if (trainingDocumentationElements.editor) {
      trainingDocumentationElements.editor.hidden = true;
    }
    if (trainingDocumentationElements.savebar) {
      trainingDocumentationElements.savebar.hidden = true;
    }
    return;
  }

  const preview = document.querySelector("#documentation-preview");
  if (preview) {
    preview.replaceChildren();
    if (day.plan && !day.documentation) {
      const plan = day.plan.revision;
      if (plan.note) preview.append(document.createTextNode(plan.note));
      renderDocumentationStructure(preview, plan.items, plan.focuses, item => {
        const card = document.createElement("details");
        const summary = document.createElement("summary");
        summary.textContent = item.name + " · " + trainingPlanItemCompactSummary(item);
        card.append(summary);
        for (const e of item.exercises || [item]) {
          const line = document.createElement("p");
          line.textContent = e.name + " · " + trainingPlanItemCompactSummary(e);
          card.append(line);
          for (const row of e.setDetails || []) {
            const set = document.createElement("div");
            set.textContent = [row.repetitions, row.amount, row.unit].filter(Boolean).join(" · ");
            card.append(set);
          }
        }
        return card;
      });
    }
  }
  const subjectLabel = day.subject.displayName;
  const dateLabel =
    typeof trainingPlanDateLabel === "function"
      ? trainingPlanDateLabel(day.plan?.planDate || day.documentation?.sessionDate || trainingDocumentationElements.date?.value || "")
      : (day.plan?.planDate || day.documentation?.sessionDate || trainingDocumentationElements.date?.value || "");
  if (trainingDocumentationElements.title) {
    trainingDocumentationElements.title.textContent =
      subjectLabel + " · " + dateLabel;
  }
  if (trainingDocumentationElements.meta) {
    trainingDocumentationElements.meta.textContent = day.plan
      ? "Planrevision " + String(day.plan.currentRevision) +
        (day.documentation
          ? day.documentation.sourcePlanRevision === null
            ? " · Dokumentation ohne Planbezug"
            : " · Dokumentation basiert auf Planrevision " +
              String(day.documentation.sourcePlanRevision)
          : "")
      : "Spontantraining – ohne vorherigen Trainingsplan.";
  }
  if (trainingDocumentationElements.attendance) {
    const attendanceState =
      day.documentation?.revision?.attendance?.[0]?.status ||
      day.attendanceStatus;
    trainingDocumentationElements.attendance.textContent =
      "Anwesenheit: " + trainingDocumentationAttendanceLabel(attendanceState);
    trainingDocumentationElements.attendance.dataset.state = attendanceState;
  }

  const documentation = day.documentation;
  const completed = documentation?.status === "completed";
  if (trainingDocumentationElements.status) {
    const statusState = documentation
      ? completed
        ? "completed"
        : trainingDocumentationDirty
          ? "dirty"
          : "draft"
      : "idle";
    trainingDocumentationElements.status.dataset.state = statusState;
    trainingDocumentationElements.status.textContent = documentation
      ? completed
        ? "Abgeschlossen"
        : trainingDocumentationDirty
          ? "Ungespeichert"
          : "Entwurf"
      : "Noch nicht begonnen";
  }
  if (trainingDocumentationElements.saveState && documentation && !completed) {
    setTrainingDocumentationSaveState(
      trainingDocumentationAutoSavePaused ? "error" :
        trainingDocumentationSaveBusy ? "saving" :
          trainingDocumentationDirty ? "dirty" : "saved",
      trainingDocumentationAutoSavePaused ? "Speicherstand prüfen" :
        trainingDocumentationSaveBusy ? "Speichert …" :
          trainingDocumentationDirty
            ? trainingDocumentationIsOffline()
              ? "Offline – ungespeichert"
              : "Ungespeichert – Autosave ausstehend"
            : "Gespeichert",
    );
  }
  renderTrainingDocumentationProgress();
  if (trainingDocumentationElements.start) {
    trainingDocumentationElements.start.hidden = documentation !== null;
    trainingDocumentationElements.start.disabled =
      !trainingDocumentationCanEdit || trainingDocumentationBusy;
  }
  if (trainingDocumentationElements.refreshAttendance) {
    trainingDocumentationElements.refreshAttendance.hidden =
      documentation === null || completed;
  }
  if (trainingDocumentationElements.reopen) {
    trainingDocumentationElements.reopen.hidden = !completed;
  }
  if (trainingDocumentationElements.editor) {
    trainingDocumentationElements.editor.hidden = documentation === null;
  }
  if (trainingDocumentationElements.note) {
    trainingDocumentationElements.note.value =
      trainingDocumentationDraft?.note || "";
    trainingDocumentationElements.note.disabled =
      completed || !trainingDocumentationCanEdit ||
    trainingDocumentationBusy || trainingDocumentationStructureReservation !== null;
  }
  if (trainingDocumentationElements.savebar) {
    trainingDocumentationElements.savebar.hidden =
      documentation === null || completed;
  }
  if (trainingDocumentationElements.manualAdd) {
    trainingDocumentationElements.manualAdd.hidden = documentation === null ||
      completed || documentation.sourcePlanId !== null || !trainingDocumentationCanEdit;
  }
  renderTrainingDocumentationItems();
  refreshTrainingDocumentationControls();
}

function renderTrainingDocumentationProgress() {
  const element = trainingDocumentationElements.progress;
  if (!element) return;
  const items = trainingDocumentationDraft?.items || [];
  let total = 0;
  let performed = 0;
  const count = (entry) => {
    total += 1;
    if (entry?.performed !== false) performed += 1;
  };
  for (const item of items) {
    count(item);
    if (item?.kind === "block" && Array.isArray(item.exercises)) {
      for (const exercise of item.exercises) count(exercise);
    }
  }
  element.textContent =
    total > 0
      ? "Durchgeführt: " + String(performed) + " / " + String(total)
      : "Durchgeführt: –";
  element.dataset.state =
    total > 0 && performed === total ? "complete" : "open";
}

function renderTrainingDocumentationItems() {
  const container = trainingDocumentationElements.items;
  if (!container) return;
  container.replaceChildren();
  const items = trainingDocumentationDraft?.items || [];
  const completed =
    trainingDocumentationDay?.documentation?.status === "completed";
  if (!items.length && !trainingDocumentationDay?.sourceFocuses?.length) {
    const empty = document.createElement("section");
    empty.className = "card training-documentation-item";
    empty.textContent = trainingDocumentationDay?.documentation?.sourcePlanId === null
      ? "Noch keine Übungen erfasst. Du kannst eine Übung hinzufügen oder nur eine Notiz speichern."
      : "Der übernommene Trainingsplan enthält keine Inhalte.";
    container.append(empty);
    return;
  }

  renderDocumentationStructure(container, items, trainingDocumentationDay?.sourceFocuses,
    (item,index) => item.kind === "block" ? trainingDocumentationBlockElement(item,index,completed)
      : trainingDocumentationExerciseElement(item,index,null,completed));
}

function renderDocumentationStructure(container, items, focuses = [], create) {
  let parent = container;
  let next = 0;
  for (let i=0; i<=items.length; i++) {
    while (focuses[next]?.start === i) {
      const section = document.createElement("details");
      section.className = "plan-focus";
      section.open = true;
      const title = document.createElement("summary");
      title.textContent = focuses[next++].name;
      section.append(title);
      container.append(section);
      parent = section;
    }
    if (items[i]) parent.append(create(items[i], i));
  }
}

// Expansion belongs to the draft object, never to the saved revision or row index.
const trainingDocumentationExpansion = new WeakMap();

function trainingDocumentationItemHeader(card, item, itemIndex, childIndex, completed) {
  const head = document.createElement("div");
  head.className = "training-documentation-item__head";
  const title = document.createElement(childIndex === null ? "h3" : "h4");
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "training-documentation-toggle ab-disclosure-toggle";
  const copy = document.createElement("span");
  const kind = document.createElement("small");
  kind.textContent = item.kind === "block" ? "Block" : childIndex === null ? "Übung" : "Übung im Block";
  copy.append(kind, item.name);
  toggle.append(copy);
  title.append(toggle);
  const body = document.createElement("div");
  body.id = "training-documentation-body-" + itemIndex + (childIndex === null ? "" : "-" + childIndex);
  body.className = "training-documentation-body";
  toggle.setAttribute("aria-controls", body.id);
  body.hidden = !(trainingDocumentationExpansion.get(item) ?? (itemIndex === 0 && childIndex === null));
  toggle.setAttribute("aria-expanded", String(!body.hidden));
  toggle.addEventListener("click", () => {
    body.hidden = !body.hidden;
    trainingDocumentationExpansion.set(item, !body.hidden);
    toggle.setAttribute("aria-expanded", String(!body.hidden));
  });
  head.append(title, trainingDocumentationPerformedControl(
    item, completed, () => markTrainingDocumentationDirty(),
  ));
  card.append(head, body);
  return { head, body };
}

function trainingDocumentationBlockElement(item, itemIndex, completed) {
  const card = document.createElement("section");
  card.className = "card training-documentation-item";

  const { body } = trainingDocumentationItemHeader(card, item, itemIndex, null, completed);

  const planned = document.createElement("div");
  planned.className = "training-documentation-planned";
  planned.textContent =
    "Geplant: " +
    (item.plannedDurationMinutes
      ? String(item.plannedDurationMinutes) + " min"
      : "ohne Dauer") +
    (item.plannedNote ? " · " + item.plannedNote : "");
  body.append(planned);

  const actual = document.createElement("div");
  actual.className = "training-documentation-actual";
  const actualLabel = document.createElement("span");
  actualLabel.className = "training-documentation-group-label";
  actualLabel.textContent = "Tatsächlich";
  const grid = document.createElement("div");
  grid.className = "training-documentation-grid";
  grid.append(
    trainingDocumentationInputField(
      "Dauer (min)",
      item.actualDurationMinutes,
      "number",
      completed,
      (value) => {
        item.actualDurationMinutes =
          value === "" ? null : Math.max(1, Number(value) || 1);
        markTrainingDocumentationDirty();
      },
    ),
    trainingDocumentationInputField(
      "Notiz zum Block",
      item.actualNote,
      "textarea",
      completed,
      (value) => {
        item.actualNote = value || null;
        markTrainingDocumentationDirty();
      },
    ),
  );
  actual.append(actualLabel, grid);
  body.append(actual);

  if (Array.isArray(item.exercises) && item.exercises.length > 0) {
    const exercises = document.createElement("div");
    exercises.className = "training-documentation-block-exercises";
    item.exercises.forEach((exercise, childIndex) => {
      exercises.append(
        trainingDocumentationExerciseElement(
          exercise,
          itemIndex,
          childIndex,
          completed,
        ),
      );
    });
    body.append(exercises);
  }
  return card;
}

function trainingDocumentationExerciseElement(
  item,
  itemIndex,
  childIndex,
  completed,
) {
  const card = document.createElement("section");
  card.className =
    childIndex === null
      ? "card training-documentation-item"
      : "training-documentation-exercise";

  const { head, body } = trainingDocumentationItemHeader(card, item, itemIndex, childIndex, completed);
  if (childIndex === null && trainingDocumentationDay?.documentation?.sourcePlanId === null &&
      !completed && trainingDocumentationCanEdit) {
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "button button--secondary";
    remove.textContent = "Entfernen";
    remove.disabled = trainingDocumentationBusy ||
      trainingDocumentationStructureReservation !== null;
    remove.addEventListener("click", () => {
      // Guard the mutation itself: an already-queued click can arrive after
      // the structural reservation has locked the editor.
      if (trainingDocumentationBusy || trainingDocumentationStructureReservation !== null ||
          !trainingDocumentationCanEdit ||
          trainingDocumentationDay?.documentation?.status !== "draft" ||
          trainingDocumentationDay.documentation.sourcePlanId !== null ||
          trainingDocumentationDraft?.items?.[itemIndex] !== item) return;
      trainingDocumentationDraft.items.splice(itemIndex, 1);
      markTrainingDocumentationDirty();
      renderTrainingDocumentationItems();
    });
    head.append(remove);
  }

  const planned = document.createElement("div");
  planned.className = "training-documentation-planned";
  planned.textContent = trainingDocumentationPlannedExerciseLabel(item);
  body.append(planned);

  const actual = document.createElement("div");
  actual.className = "training-documentation-actual";
  const actualLabel = document.createElement("span");
  actualLabel.className = "training-documentation-group-label";
  actualLabel.textContent = "Tatsächlich";
  const grid = document.createElement("div");
  grid.className = "training-documentation-actual-grid";
  const fields = [
    ["Sätze", "actualSets"],
    ["Wiederholungen", "actualRepetitions"],
    ["Menge", "actualAmount"],
    ["Einheit", "actualUnit"],
  ];
  if (item.actualSetDetails) {
    item.actualSetDetails.forEach((row,i) => {
      for (const [key,label] of [["repetitions","Wdh."],["amount","Menge"],["unit","Einheit"]]) {
        grid.append(trainingDocumentationInputField("Satz "+(i+1)+" · "+label,row[key],"text",completed,
          value => { row[key] = value || null; markTrainingDocumentationDirty(); }));
      }
    });
  }
  for (const [label, key] of item.actualSetDetails ? [] : fields) {
    grid.append(
      trainingDocumentationInputField(
        label,
        item[key],
        "text",
        completed,
        (value) => {
          item[key] = value || null;
          markTrainingDocumentationDirty();
        },
      ),
    );
  }
  actual.append(
    actualLabel,
    grid,
    trainingDocumentationInputField(
      "Kommentar",
      item.actualComment,
      "textarea",
      completed,
      (value) => {
        item.actualComment = value || null;
        markTrainingDocumentationDirty();
      },
    ),
  );
  body.append(actual);
  return card;
}

function trainingDocumentationPerformedControl(item, completed, onChange) {
  const label = document.createElement("label");
  label.className = "training-documentation-performed";
  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.checked = item.performed !== false;
  checkbox.disabled =
    completed || !trainingDocumentationCanEdit ||
    trainingDocumentationBusy || trainingDocumentationStructureReservation !== null;
  checkbox.addEventListener("change", () => {
    if (checkbox.disabled || trainingDocumentationBusy ||
        trainingDocumentationStructureReservation !== null) return;
    item.performed = checkbox.checked;
    onChange();
  });
  const text = document.createElement("span");
  text.textContent = "Durchgeführt";
  label.append(checkbox, text);
  return label;
}

function trainingDocumentationInputField(
  labelText,
  value,
  kind,
  completed,
  onInput,
) {
  const label = document.createElement("label");
  label.className = "training-documentation-field";
  const caption = document.createElement("span");
  caption.textContent = labelText;
  const input =
    kind === "textarea"
      ? document.createElement("textarea")
      : document.createElement("input");
  if (kind !== "textarea") input.type = kind;
  if (kind === "number") {
    input.min = "1";
    input.step = "1";
  }
  if (kind === "textarea") input.rows = 2;
  input.value = value ?? "";
  input.disabled =
    completed || !trainingDocumentationCanEdit ||
    trainingDocumentationBusy || trainingDocumentationStructureReservation !== null;
  input.addEventListener("input", () => {
    if (input.disabled || trainingDocumentationBusy ||
        trainingDocumentationStructureReservation !== null) return;
    onInput(input.value);
  });
  label.append(caption, input);
  return label;
}

function trainingDocumentationPlannedExerciseLabel(item) {
  const parts = [];
  for (const [i,row] of (item.plannedSetDetails || []).entries()) {
    parts.push("Satz "+(i+1)+" · "+[row.repetitions && row.repetitions+" Wdh.",row.amount,row.unit].filter(Boolean).join(" "));
  }
  if (item.plannedSets) parts.push("Sätze " + item.plannedSets);
  if (item.plannedRepetitions) {
    parts.push("Wdh. " + item.plannedRepetitions);
  }
  if (item.plannedAmount) {
    parts.push(
      "Menge " +
        item.plannedAmount +
        (item.plannedUnit ? " " + item.plannedUnit : ""),
    );
  } else if (item.plannedUnit) {
    parts.push("Einheit " + item.plannedUnit);
  }
  if (item.plannedComment) parts.push(item.plannedComment);
  return "Geplant: " + (parts.length > 0 ? parts.join(" · ") : "keine Detailwerte");
}

function trainingDocumentationAttendanceLabel(status) {
  if (status === "present") return "Anwesend";
  if (status === "excused") return "Entschuldigt";
  if (status === "absent") return "Abwesend";
  return "Offen";
}

function markTrainingDocumentationDirty() {
  if (!trainingDocumentationDay?.documentation ||
      trainingDocumentationDay.documentation.status === "completed" ||
      !trainingDocumentationCanEdit || trainingDocumentationBusy ||
      trainingDocumentationStructureReservation !== null) return;
  trainingDocumentationDirty = true;
  trainingDocumentationChangeVersion += 1;
  renderTrainingDocumentationProgress();
  setTrainingDocumentationSaveState(
    trainingDocumentationAutoSavePaused ? "error" :
      trainingDocumentationSaveBusy ? "saving" : "dirty",
    trainingDocumentationAutoSavePaused ? "Speicherstand prüfen" :
      trainingDocumentationSaveBusy ? "Speichert … · weitere Änderungen offen" :
        trainingDocumentationIsOffline() ? "Offline – ungespeichert" :
          "Ungespeichert – Autosave ausstehend",
  );
  showMessage(trainingDocumentationElements.success, "");
  renderTrainingDocumentationStatusOnly();
  refreshTrainingDocumentationControls();
  scheduleTrainingDocumentationSave();
}

function renderTrainingDocumentationStatusOnly() {
  if (!trainingDocumentationElements.status) return;
  const documentation = trainingDocumentationDay?.documentation;
  trainingDocumentationElements.status.textContent = documentation
    ? documentation.status === "completed"
      ? "Abgeschlossen"
      : trainingDocumentationDirty
        ? "Ungespeichert"
        : "Entwurf"
    : "Noch nicht begonnen";
}

function trainingDocumentationSelectionMatchesLoadedDay() {
  const day = trainingDocumentationDay;
  return Boolean(day && day.sessionDate &&
    day.subject?.id === (trainingDocumentationElements.subject?.value || "") &&
    day.sessionDate === (trainingDocumentationElements.date?.value || ""));
}

async function startTrainingDocumentation() {
  const day = trainingDocumentationDay;
  if (!day || day.documentation || !trainingDocumentationCanEdit) return;
  if (!trainingDocumentationSelectionMatchesLoadedDay()) {
    showMessage(trainingDocumentationElements.message,
      "Auswahl geändert. Bitte Athlet und Trainingstag zuerst laden.");
    return;
  }
  const reservation = reserveTrainingDocumentationStructure();
  if (!reservation) return;
  const sessionDate = day.sessionDate;
  try {
    if (!trainingDocumentationSelectionMatchesLoadedDay()) return;
    setTrainingDocumentationBusy(true);
    showMessage(trainingDocumentationElements.message, "");
    showMessage(trainingDocumentationElements.success, "");
    try {
      const payload = await requestJson(
        "/api/modules/training-documentation/start",
        {
          method: "POST",
          headers: {"X-ULC-Documentation":"sets-v1"},
          body: JSON.stringify({ subjectId: day.subject.id, sessionDate }),
        },
      );
      if (!trainingDocumentationStructureHasDay(reservation, day)) return;
      if (!isTrainingDocumentationSnapshot(payload?.documentation) ||
          payload.documentation?.subjectId !== day.subject.id ||
          payload.documentation?.sessionDate !== sessionDate) {
        throw new Error("INVALID_TRAINING_DOCUMENTATION_START");
      }
      if (payload.documentation.sourcePlanId && (payload.documentation.sourcePlanId !== day.plan?.id ||
          payload.documentation.sourcePlanRevision !== day.plan.currentRevision)) {
        await loadTrainingDocumentationDay(true,reservation);
        return;
      }
      day.sourceFocuses = payload.documentation.sourcePlanId ? day.plan?.revision.focuses : undefined;
      day.documentation = payload.documentation;
      trainingDocumentationDraft =
        trainingDocumentationDraftFromSnapshot(payload.documentation);
      trainingDocumentationDirty = false;
      trainingDocumentationChangeVersion = 0;
      trainingDocumentationAutoSavePaused = false;
      showMessage(
        trainingDocumentationElements.success,
        day.plan ? "Plan wurde als Dokumentationsgrundlage übernommen." : "Spontantraining gestartet.",
      );
      renderTrainingDocumentationDay();
    } catch (error) {
      if (trainingDocumentationStructureHasDay(reservation, day)) {
        showMessage(
          trainingDocumentationElements.message,
          error?.status === 403
            ? "Für diesen Athleten oder diese Gruppe fehlt die Berechtigung."
            : "Die Dokumentation konnte nicht gestartet werden.",
        );
      }
    } finally {
      if (trainingDocumentationStructureIsCurrent(reservation)) {
        setTrainingDocumentationBusy(false);
      }
    }
  } finally {
    releaseTrainingDocumentationStructure(reservation);
  }
}

function saveTrainingDocumentation() {
  if (trainingDocumentationSaveInFlight) return trainingDocumentationSaveInFlight;
  if (!trainingDocumentationDirty) return Promise.resolve(true);
  if (trainingDocumentationAutoSavePaused) return Promise.resolve(false);
  // Awaiters see the fully settled write *including* queue cleanup.
  // This prevents a just-acknowledged first save from hiding the trailing
  // revision while a later edit is already waiting.
  const operation = performTrainingDocumentationSave().finally(() => {
    if (trainingDocumentationSaveInFlight !== operation) return;
    trainingDocumentationSaveInFlight = null;
    if (trainingDocumentationDirty && !trainingDocumentationAutoSavePaused) {
      scheduleTrainingDocumentationSave();
    }
  });
  trainingDocumentationSaveInFlight = operation;
  return operation;
}

async function performTrainingDocumentationSave() {
  const day = trainingDocumentationDay;
  const documentation = day?.documentation;
  const draft = trainingDocumentationDraft;
  if (!documentation || !draft || documentation.status !== "draft" ||
      !trainingDocumentationCanEdit || trainingDocumentationBusy) return false;
  if (!trainingDocumentationDirty) return true;
  if (trainingDocumentationIsOffline()) {
    setTrainingDocumentationSaveState("dirty", "Offline – ungespeichert");
    showMessage(trainingDocumentationElements.message,
      "Keine Internetverbindung. Die Änderungen bleiben in dieser geöffneten Ansicht erhalten.");
    return false;
  }
  const generation = trainingDocumentationSessionGeneration;
  const version = trainingDocumentationChangeVersion;
  const isCurrent = () => generation === trainingDocumentationSessionGeneration &&
    trainingDocumentationDay === day && day.documentation?.id === documentation.id &&
    day.subject?.id === documentation.subjectId &&
    day.sessionDate === documentation.sessionDate;
  const body = JSON.stringify({
    expectedRevision: documentation.currentRevision,
    note: draft.note || null,
    items: trainingDocumentationClone(draft.items),
  });
  trainingDocumentationSaveBusy = true;
  setTrainingDocumentationSaveState("saving", "Speichert …");
  refreshTrainingDocumentationControls();
  showMessage(trainingDocumentationElements.message, "");
  try {
    const payload = await requestJson(
      "/api/modules/training-documentation/" + encodeURIComponent(documentation.id) + "/update",
      { method: "POST", body },
    );
    if (!isTrainingDocumentationSnapshot(payload?.documentation) ||
        payload.documentation?.id !== documentation.id ||
        payload.documentation?.subjectId !== documentation.subjectId ||
        payload.documentation?.sessionDate !== documentation.sessionDate) {
      throw new Error("INVALID_TRAINING_DOCUMENTATION_SAVE");
    }
    if (!isCurrent()) return false;
    day.documentation = payload.documentation;
    if (trainingDocumentationChangeVersion === version) {
      // Preserve the live draft and its item-object references. Editor input
      // listeners close over those items; cloning the confirmed payload here
      // would make subsequent exercise edits change stale, detached objects.
      // Only the confirmed revision is updated on day.documentation.
      trainingDocumentationDirty = false;
      setTrainingDocumentationSaveState("saved", "Gespeichert");
    } else {
      // Keep later edits and use the newly confirmed revision for the next POST.
      trainingDocumentationDirty = true;
      setTrainingDocumentationSaveState("dirty", "Weitere Änderungen offen");
    }
    trainingDocumentationAutoSavePaused = false;
    if (typeof clearBackgroundAttendanceSaveError === "function") {
      clearBackgroundAttendanceSaveError("training-documentation");
    }
    renderTrainingDocumentationStatusOnly();
    return true;
  } catch (error) {
    if (!isCurrent()) return false;
    // The response can be lost after a committed POST. Never replay on reconnect
    // or after the user continues typing; only explicit, checked retry is safe.
    trainingDocumentationDirty = true;
    trainingDocumentationAutoSavePaused = true;
    const conflict = error?.code === "TRAINING_DOCUMENTATION_CONFLICT";
    setTrainingDocumentationSaveState("error",
      conflict ? "Konflikt – neu laden" :
        error?.code === "ULC_WRITE_TEMPORARILY_BUSY" ? "Speichern gesperrt" :
          "Speicherstand prüfen");
    showMessage(trainingDocumentationElements.message,
      conflict ? "Der Server hat bereits eine andere Revision. Bitte den aktuellen Stand prüfen, bevor du lokale Änderungen verwirfst." :
        error?.code === "ULC_WRITE_TEMPORARILY_BUSY" ?
          "Speichern ist vorübergehend gesperrt. Dein Entwurf bleibt in dieser Ansicht erhalten." :
          "Speicherergebnis unklar. Bitte mit „Prüfen & speichern“ zuerst die Serverrevision kontrollieren.");
    return false;
  } finally {
    if (isCurrent()) {
      trainingDocumentationSaveBusy = false;
      refreshTrainingDocumentationControls();
    }
  }
}

async function trainingDocumentationVerifyBeforeRetry() {
  const day = trainingDocumentationDay;
  const documentation = day?.documentation;
  if (!documentation || !trainingDocumentationDraft ||
      trainingDocumentationSaveInFlight || trainingDocumentationBusy) return false;
  if (trainingDocumentationIsOffline()) {
    showMessage(trainingDocumentationElements.message,
      "Offline – Serverstand kann nicht geprüft werden.");
    return false;
  }
  const generation = trainingDocumentationSessionGeneration;
  setTrainingDocumentationBusy(true);
  try {
    const payload = await requestJson(
      "/api/modules/training-documentation/day?subjectId=" +
        encodeURIComponent(day.subject.id) + "&sessionDate=" +
        encodeURIComponent(documentation.sessionDate),
    );
    if (generation !== trainingDocumentationSessionGeneration ||
        day !== trainingDocumentationDay) return false;
    if (!isTrainingDocumentationSnapshot(payload?.documentation) ||
        payload.documentation?.id !== documentation.id ||
        payload.documentation?.subjectId !== documentation.subjectId ||
        payload.documentation?.sessionDate !== documentation.sessionDate ||
        payload.documentation.currentRevision !== documentation.currentRevision) {
      setTrainingDocumentationSaveState("error", "Konflikt – aktuellen Stand laden");
      showMessage(trainingDocumentationElements.message,
        "Der Serverstand hat sich geändert. Lokale Eingaben bleiben erhalten. Bitte aktuellen Tag neu laden und Unterschiede prüfen.");
      return false;
    }
    trainingDocumentationAutoSavePaused = false;
    showMessage(trainingDocumentationElements.message, "");
    return true;
  } catch {
    showMessage(trainingDocumentationElements.message,
      "Serverstand konnte nicht geprüft werden. Keine erneute Speicherung ausgelöst.");
    return false;
  } finally {
    if (generation === trainingDocumentationSessionGeneration) {
      setTrainingDocumentationBusy(false);
    }
  }
}

async function refreshTrainingDocumentationAttendance() {
  const day = trainingDocumentationDay;
  const documentation = day?.documentation;
  if (!documentation || documentation.status !== "draft" ||
      !trainingDocumentationCanEdit) return;
  const reservation = reserveTrainingDocumentationStructure();
  if (!reservation) return;
  try {
    if ((trainingDocumentationDirty || trainingDocumentationSaveInFlight) &&
        !(await saveTrainingDocumentationUntilClean())) {
      if (trainingDocumentationStructureIsCurrent(reservation)) {
        showMessage(trainingDocumentationElements.message,
          "Anwesenheit kann erst übernommen werden, wenn die offenen Änderungen bestätigt sind.");
      }
      return;
    }
    if (!trainingDocumentationStructureHasDay(reservation, day, documentation.id)) return;
    setTrainingDocumentationBusy(true);
    showMessage(trainingDocumentationElements.message, "");
    try {
      const current = day.documentation;
      const payload = await requestJson(
        "/api/modules/training-documentation/" +
          encodeURIComponent(current.id) + "/refresh-attendance",
        {
          method: "POST",
          body: JSON.stringify({ expectedRevision: current.currentRevision }),
        },
      );
      if (!trainingDocumentationStructureHasDay(reservation, day, documentation.id)) return;
      if (!isTrainingDocumentationSnapshot(payload?.documentation) ||
          payload.documentation?.id !== documentation.id ||
          payload.documentation?.subjectId !== day.subject.id ||
          payload.documentation?.sessionDate !== documentation.sessionDate) {
        throw new Error("INVALID_TRAINING_DOCUMENTATION_ATTENDANCE");
      }
      day.documentation = payload.documentation;
      trainingDocumentationDraft =
        trainingDocumentationDraftFromSnapshot(payload.documentation);
      trainingDocumentationDirty = false;
      showMessage(trainingDocumentationElements.success,
        "Aktuelle Anwesenheit wurde übernommen.");
      renderTrainingDocumentationDay();
    } catch {
      if (trainingDocumentationStructureHasDay(reservation, day, documentation.id)) {
        showMessage(trainingDocumentationElements.message,
          "Die Anwesenheit konnte nicht übernommen werden.");
      }
    } finally {
      if (trainingDocumentationStructureIsCurrent(reservation)) {
        setTrainingDocumentationBusy(false);
      }
    }
  } finally {
    releaseTrainingDocumentationStructure(reservation);
  }
}

async function completeTrainingDocumentation() {
  const day = trainingDocumentationDay;
  const documentation = day?.documentation;
  if (!documentation || documentation.status !== "draft" ||
      !trainingDocumentationCanEdit) return;
  const reservation = reserveTrainingDocumentationStructure();
  if (!reservation) return;
  try {
    if ((trainingDocumentationDirty || trainingDocumentationSaveInFlight) &&
        !(await saveTrainingDocumentationUntilClean())) {
      if (trainingDocumentationStructureIsCurrent(reservation)) {
        showMessage(trainingDocumentationElements.message,
          "Abschließen ist erst nach bestätigter Speicherung möglich.");
      }
      return;
    }
    if (!trainingDocumentationStructureHasDay(reservation, day, documentation.id)) return;
    if (!window.confirm("Trainingsdokumentation wirklich abschließen?")) return;
    if (!trainingDocumentationStructureHasDay(reservation, day, documentation.id)) return;
    setTrainingDocumentationBusy(true);
    showMessage(trainingDocumentationElements.message, "");
    try {
      const current = day.documentation;
      const payload = await requestJson(
        "/api/modules/training-documentation/" +
          encodeURIComponent(current.id) + "/complete",
        {
          method: "POST",
          body: JSON.stringify({ expectedRevision: current.currentRevision }),
        },
      );
      if (!trainingDocumentationStructureHasDay(reservation, day, documentation.id)) return;
      if (!isTrainingDocumentationSnapshot(payload?.documentation) ||
          payload.documentation?.id !== documentation.id ||
          payload.documentation?.subjectId !== day.subject.id ||
          payload.documentation?.sessionDate !== documentation.sessionDate ||
          payload.documentation.status !== "completed") {
        throw new Error("INVALID_TRAINING_DOCUMENTATION_COMPLETE");
      }
      day.documentation = payload.documentation;
      trainingDocumentationDraft =
        trainingDocumentationDraftFromSnapshot(payload.documentation);
      trainingDocumentationDirty = false;
      showMessage(trainingDocumentationElements.success,
        "Trainingsdokumentation abgeschlossen.");
      renderTrainingDocumentationDay();
    } catch {
      if (trainingDocumentationStructureHasDay(reservation, day, documentation.id)) {
        showMessage(trainingDocumentationElements.message,
          "Die Trainingsdokumentation konnte nicht abgeschlossen werden.");
      }
    } finally {
      if (trainingDocumentationStructureIsCurrent(reservation)) {
        setTrainingDocumentationBusy(false);
      }
    }
  } finally {
    releaseTrainingDocumentationStructure(reservation);
  }
}

async function reopenTrainingDocumentation() {
  const day = trainingDocumentationDay;
  const documentation = day?.documentation;
  if (!documentation || documentation.status !== "completed" ||
      !trainingDocumentationCanEdit) return;
  const reservation = reserveTrainingDocumentationStructure();
  if (!reservation) return;
  try {
    setTrainingDocumentationBusy(true);
    showMessage(trainingDocumentationElements.message, "");
    try {
      const payload = await requestJson(
        "/api/modules/training-documentation/" +
          encodeURIComponent(documentation.id) + "/reopen",
        {
          method: "POST",
          body: JSON.stringify({
            expectedRevision: documentation.currentRevision,
          }),
        },
      );
      if (!trainingDocumentationStructureHasDay(reservation, day, documentation.id)) return;
      if (!isTrainingDocumentationSnapshot(payload?.documentation) ||
          payload.documentation?.id !== documentation.id ||
          payload.documentation?.subjectId !== day.subject.id ||
          payload.documentation?.sessionDate !== documentation.sessionDate ||
          payload.documentation.status !== "draft") {
        throw new Error("INVALID_TRAINING_DOCUMENTATION_REOPEN");
      }
      day.documentation = payload.documentation;
      trainingDocumentationDraft =
        trainingDocumentationDraftFromSnapshot(payload.documentation);
      trainingDocumentationDirty = false;
      showMessage(
        trainingDocumentationElements.success,
        "Dokumentation ist wieder als Entwurf geöffnet.",
      );
      renderTrainingDocumentationDay();
    } catch {
      if (trainingDocumentationStructureHasDay(reservation, day, documentation.id)) {
        showMessage(
          trainingDocumentationElements.message,
          "Die Dokumentation konnte nicht wieder geöffnet werden.",
        );
      }
    } finally {
      if (trainingDocumentationStructureIsCurrent(reservation)) {
        setTrainingDocumentationBusy(false);
      }
    }
  } finally {
    releaseTrainingDocumentationStructure(reservation);
  }
}

function reserveTrainingDocumentationStructure() {
  if (trainingDocumentationBusy || trainingDocumentationStructureReservation !== null) return null;
  const reservation = { generation: trainingDocumentationSessionGeneration };
  trainingDocumentationStructureReservation = reservation;
  refreshTrainingDocumentationControls();
  // Structural controls and exercise inputs lock while an existing CAS POST
  // is draining. The network autosave itself is not blocked by this token.
  renderTrainingDocumentationItems();
  return reservation;
}

function trainingDocumentationStructureIsCurrent(reservation) {
  return reservation !== null &&
    trainingDocumentationStructureReservation === reservation &&
    reservation.generation === trainingDocumentationSessionGeneration;
}

function trainingDocumentationStructureHasDay(reservation, day, documentationId = null) {
  return trainingDocumentationStructureIsCurrent(reservation) &&
    trainingDocumentationDay === day &&
    (documentationId === null || day?.documentation?.id === documentationId) &&
    (day?.documentation === null ||
      (day?.documentation?.subjectId === day?.subject?.id &&
        day?.documentation?.sessionDate === day?.sessionDate));
}

function releaseTrainingDocumentationStructure(reservation) {
  if (trainingDocumentationStructureReservation !== reservation) return;
  trainingDocumentationStructureReservation = null;
  refreshTrainingDocumentationControls();
  renderTrainingDocumentationItems();
}

function setTrainingDocumentationBusy(value) {
  trainingDocumentationBusy = Boolean(value);
  refreshTrainingDocumentationControls();
  renderTrainingDocumentationItems();
}

function refreshTrainingDocumentationControls() {
  const structureBusy = trainingDocumentationBusy || trainingDocumentationStructureReservation !== null;
  const documentation = trainingDocumentationDay?.documentation;
  const completed = documentation?.status === "completed";
  if (trainingDocumentationElements.quickAction) {
    trainingDocumentationElements.quickAction.disabled =
      !trainingDocumentationReady;
  }
  if (trainingDocumentationElements.accessLabel) {
    trainingDocumentationElements.accessLabel.textContent =
      trainingDocumentationReady
        ? trainingDocumentationCanEdit
          ? "Lesen und Bearbeiten freigeschaltet."
          : "Nur Lesen freigeschaltet."
        : "Für deinen Benutzer derzeit nicht freigeschaltet.";
  }
  if (trainingDocumentationElements.group) {
    trainingDocumentationElements.group.disabled = !trainingDocumentationReady || structureBusy;
  }
  if (trainingDocumentationElements.addExercise) {
    trainingDocumentationElements.addExercise.disabled = !trainingDocumentationCanEdit || structureBusy;
  }
  if (trainingDocumentationElements.subject) {
    trainingDocumentationElements.subject.disabled =
      !trainingDocumentationReady || structureBusy;
  }
  if (trainingDocumentationElements.date) {
    trainingDocumentationElements.date.disabled =
      !trainingDocumentationReady || structureBusy;
  }
  if (trainingDocumentationElements.load) {
    trainingDocumentationElements.load.disabled =
      !trainingDocumentationReady || structureBusy;
  }
  if (trainingDocumentationElements.note) {
    trainingDocumentationElements.note.disabled =
      !trainingDocumentationCanEdit ||
      structureBusy ||
      !documentation ||
      completed;
  }
  if (trainingDocumentationElements.start) {
    trainingDocumentationElements.start.disabled =
      !trainingDocumentationCanEdit ||
      structureBusy ||
      !trainingDocumentationDay ||
      !trainingDocumentationSelectionMatchesLoadedDay();
    trainingDocumentationElements.start.title =
      trainingDocumentationDay && !trainingDocumentationSelectionMatchesLoadedDay()
        ? "Bitte Athlet und Trainingstag zuerst laden." : "";
  }
  if (trainingDocumentationElements.refreshAttendance) {
    trainingDocumentationElements.refreshAttendance.disabled =
      !trainingDocumentationCanEdit ||
      structureBusy ||
      !documentation ||
      completed;
  }
  if (trainingDocumentationElements.save) {
    trainingDocumentationElements.save.disabled =
      !trainingDocumentationCanEdit ||
      structureBusy ||
      trainingDocumentationSaveBusy ||
      !documentation ||
      completed ||
      !trainingDocumentationDirty;
    trainingDocumentationElements.save.textContent =
      trainingDocumentationAutoSavePaused ? "Prüfen & speichern" : "💾 Jetzt speichern";
  }
  if (trainingDocumentationElements.complete) {
    trainingDocumentationElements.complete.disabled =
      !trainingDocumentationCanEdit ||
      structureBusy ||
      !documentation ||
      completed;
  }
  if (trainingDocumentationElements.reopen) {
    trainingDocumentationElements.reopen.disabled =
      !trainingDocumentationCanEdit ||
      structureBusy ||
      !completed;
  }
}

function requestTrainingDocumentationLeaveDecision() {
  if (!trainingDocumentationDirty) return Promise.resolve("discard");
  if (trainingDocumentationLeaveResolver !== null) {
    return Promise.resolve("stay");
  }
  if (trainingDocumentationElements.leaveDialog) {
    trainingDocumentationElements.leaveDialog.hidden = false;
  }
  return new Promise((resolve) => {
    trainingDocumentationLeaveResolver = resolve;
    queueMicrotask(() => trainingDocumentationElements.leaveSave?.focus());
  });
}

function resolveTrainingDocumentationLeaveDecision(decision) {
  if (trainingDocumentationElements.leaveDialog) {
    trainingDocumentationElements.leaveDialog.hidden = true;
  }
  const resolve = trainingDocumentationLeaveResolver;
  trainingDocumentationLeaveResolver = null;
  if (resolve) resolve(decision);
}

async function prepareTrainingDocumentationForLeave(reservation = null) {
  if (trainingDocumentationBusy ||
      (trainingDocumentationStructureReservation !== null &&
        trainingDocumentationStructureReservation !== reservation)) return false;
  if (trainingDocumentationSaveInFlight) await trainingDocumentationSaveInFlight;
  if (!trainingDocumentationDirty) return true;
  if (!trainingDocumentationAutoSavePaused &&
      await saveTrainingDocumentationUntilClean()) return true;
  // Day/athlete switches and sign-out may not silently discard a pending draft.
  const decision = await requestTrainingDocumentationLeaveDecision();
  if (decision === "stay") return false;
  if (decision === "save") {
    if (trainingDocumentationAutoSavePaused &&
        !(await trainingDocumentationVerifyBeforeRetry())) return false;
    return saveTrainingDocumentationUntilClean();
  }
  cancelTrainingDocumentationAutoSave();
  trainingDocumentationDirty = false;
  trainingDocumentationAutoSavePaused = false;
  trainingDocumentationDraft = trainingDocumentationDay?.documentation
    ? trainingDocumentationDraftFromSnapshot(trainingDocumentationDay.documentation)
    : null;
  renderTrainingDocumentationDay();
  return true;
}

trainingDocumentationElements.group?.addEventListener("change", async () => {
  const reservation = reserveTrainingDocumentationStructure();
  if (!reservation) {
    renderTrainingDocumentationGroups();
    return;
  }
  try {
    const next = trainingDocumentationElements.group?.value || "";
    if ((trainingDocumentationDirty || trainingDocumentationSaveInFlight) &&
        !(await prepareTrainingDocumentationForLeave(reservation))) {
      renderTrainingDocumentationGroups();
      return;
    }
    if (!trainingDocumentationStructureIsCurrent(reservation)) return;
    trainingDocumentationSelectedGroupId = next;
    trainingDocumentationDay = null;
    trainingDocumentationDraft = null;
    trainingDocumentationDirty = false;
    renderTrainingDocumentationSubjects();
    renderTrainingDocumentationDay();
  } finally {
    releaseTrainingDocumentationStructure(reservation);
  }
});
trainingDocumentationElements.addExercise?.addEventListener("click", () => {
  if (!trainingDocumentationDraft || trainingDocumentationBusy ||
      trainingDocumentationStructureReservation !== null ||
      !trainingDocumentationCanEdit || trainingDocumentationDay?.documentation?.status !== "draft" ||
      trainingDocumentationDay.documentation.sourcePlanId !== null) return;
  const name = trainingDocumentationElements.newExercise?.value?.trim() || "";
  if (!name || name.length > 120 || trainingDocumentationDraft.items.length >= 200) {
    showMessage(trainingDocumentationElements.message, "Bitte einen gültigen Übungsnamen eingeben (max. 120 Zeichen).");
    return;
  }
  const added = { kind: "exercise", name, performed: true };
  trainingDocumentationExpansion.set(added, true);
  trainingDocumentationDraft.items.push(added);
  if (trainingDocumentationElements.newExercise) trainingDocumentationElements.newExercise.value = "";
  markTrainingDocumentationDirty();
  renderTrainingDocumentationItems();
});
for (const select of [trainingDocumentationElements.subject, trainingDocumentationElements.date]) {
  select?.addEventListener("change", () => refreshTrainingDocumentationControls());
}
trainingDocumentationElements.load?.addEventListener("click", () => {
  void loadTrainingDocumentationDay();
});
trainingDocumentationElements.start?.addEventListener("click", () => {
  void startTrainingDocumentation();
});
trainingDocumentationElements.save?.addEventListener("click", () => {
  void (async () => {
    cancelTrainingDocumentationAutoSave();
    if (trainingDocumentationAutoSavePaused &&
        !(await trainingDocumentationVerifyBeforeRetry())) return;
    await saveTrainingDocumentationUntilClean();
  })();
});
trainingDocumentationElements.refreshAttendance?.addEventListener(
  "click",
  () => void refreshTrainingDocumentationAttendance(),
);
trainingDocumentationElements.complete?.addEventListener("click", () => {
  void completeTrainingDocumentation();
});
trainingDocumentationElements.reopen?.addEventListener("click", () => {
  void reopenTrainingDocumentation();
});
trainingDocumentationElements.note?.addEventListener("input", () => {
  if (!trainingDocumentationDraft || !trainingDocumentationCanEdit ||
      trainingDocumentationBusy || trainingDocumentationStructureReservation !== null ||
      trainingDocumentationElements.note?.disabled) return;
  trainingDocumentationDraft.note =
    trainingDocumentationElements.note?.value || "";
  markTrainingDocumentationDirty();
});
trainingDocumentationElements.leaveSave?.addEventListener("click", () => {
  resolveTrainingDocumentationLeaveDecision("save");
});
trainingDocumentationElements.leaveDiscard?.addEventListener("click", () => {
  resolveTrainingDocumentationLeaveDecision("discard");
});
trainingDocumentationElements.leaveStay?.addEventListener("click", () => {
  resolveTrainingDocumentationLeaveDecision("stay");
});
window.addEventListener("offline", () => {
  cancelTrainingDocumentationAutoSave();
  if (trainingDocumentationDirty && !trainingDocumentationSaveBusy &&
      !trainingDocumentationAutoSavePaused) {
    setTrainingDocumentationSaveState("dirty", "Offline – ungespeichert");
  }
});
window.addEventListener("online", () => {
  if (trainingDocumentationDirty && !trainingDocumentationAutoSavePaused &&
      !trainingDocumentationSaveInFlight) scheduleTrainingDocumentationSave();
});
window.addEventListener("beforeunload", (event) => {
  if (!trainingDocumentationDirty && !trainingDocumentationSaveInFlight &&
      !trainingDocumentationBusy) return;
  event.preventDefault();
  event.returnValue = "";
});
`;
