/** B10: pure source partition, concatenated with no separator. Runtime script bytes are pinned. */
export const ULC_TRAINING_PLANS_SAVE_SCRIPT = `function trainingPlanDraftPayload(draft, includeIds) {
  return {
    note: trainingPlanOptionalText(draft.note),
    items: draft.items.map((item) => {
      if (item.kind === "exercise") {
        return trainingPlanExercisePayload(item, includeIds, true);
      }
      return {
        kind: "block",
        ...(includeIds && item.itemId ? { itemId: item.itemId } : {}),
        sourceBlockId: item.sourceBlockId,
        sourceBlockRevision: item.sourceBlockRevision,
        name: item.name,
        durationMinutes: item.durationMinutes,
        note: trainingPlanOptionalText(item.note),
        exercises: item.exercises.map((exercise) =>
          trainingPlanExercisePayload(exercise, includeIds, false),
        ),
      };
    }),
  };
}

function trainingPlanExercisePayload(item, includeIds, includeKind) {
  return {
    ...(includeKind ? { kind: "exercise" } : {}),
    ...(includeIds && item.itemId ? { itemId: item.itemId } : {}),
    sourceExerciseId: item.sourceExerciseId,
    name: item.name,
    sets: Array.isArray(item.setDetails) ? String(item.setDetails.length) : trainingPlanOptionalText(item.sets),
    repetitions: Array.isArray(item.setDetails) ? null : trainingPlanOptionalText(item.repetitions),
    amount: Array.isArray(item.setDetails) ? null : trainingPlanOptionalText(item.amount),
    unit: Array.isArray(item.setDetails) ? null : trainingPlanOptionalText(item.unit),
    ...(Array.isArray(item.setDetails) ? {
      setDetails: item.setDetails.map((row) => ({
        repetitions: trainingPlanOptionalText(row.repetitions),
        amount: trainingPlanOptionalText(row.amount),
        unit: row.amount?.trim() ? trainingPlanOptionalText(row.unit) : null,
      })),
    } : {}),
    comment: trainingPlanOptionalText(item.comment),
  };
}

function trainingPlanOptionalText(value) {
  const normalized = (value || "").trim();
  return normalized.length === 0 ? null : normalized;
}

function trainingPlanApplySavedIds(draft, savedItems) {
  if (draft.items.length !== savedItems.length) {
    throw new Error("INVALID_TRAINING_PLAN_SAVE");
  }

  draft.items.forEach((item, index) => {
    const saved = savedItems[index];
    if (!saved || saved.kind !== item.kind) {
      throw new Error("INVALID_TRAINING_PLAN_SAVE");
    }
    if (
      item.kind === "block" &&
      (saved.kind !== "block" ||
        item.exercises.length !== saved.exercises.length)
    ) {
      throw new Error("INVALID_TRAINING_PLAN_SAVE");
    }
  });

  draft.items.forEach((item, index) => {
    const saved = savedItems[index];
    if (!saved || saved.kind !== item.kind) {
      throw new Error("INVALID_TRAINING_PLAN_SAVE");
    }
    item.itemId = saved.itemId;
    if (item.kind === "block" && saved.kind === "block") {
      item.exercises.forEach((exercise, childIndex) => {
        const savedExercise = saved.exercises[childIndex];
        if (!savedExercise) {
          throw new Error("INVALID_TRAINING_PLAN_SAVE");
        }
        exercise.itemId = savedExercise.itemId;
      });
    }
  });
}

function replaceTrainingPlanOverviewSummary(saved) {
  if (!trainingPlanOverview) return;
  const row = trainingPlanOverview.rows.find(
    (candidate) => candidate.subject.id === saved.subjectId,
  );
  const cell = row?.cells.find(
    (candidate) => candidate.planDate === saved.planDate,
  );
  if (!cell) return;
  cell.planId = saved.id;
  cell.durationMinutes = saved.revision.items.reduce(
    (total, item) =>
      total +
      (item.kind === "block" && item.durationMinutes !== null
        ? item.durationMinutes
        : 0),
    0,
  );
  cell.exerciseCount = trainingPlanExerciseCount(saved.revision.items);
}

function replaceTrainingPlanWeekSnapshot(saved) {
  const index = trainingPlanWeekPlans.findIndex(
    (value) => value.planDate === saved.planDate,
  );
  if (index === -1) {
    trainingPlanWeekPlans.push(saved);
  } else {
    trainingPlanWeekPlans[index] = saved;
  }
  trainingPlanWeekPlans.sort((a, b) => a.planDate.localeCompare(b.planDate));
}

async function reloadTrainingPlanEditor() {
  if (!trainingPlanEditorDate || trainingPlanWeekLoading) return;
  const generation = trainingPlanSessionGeneration;
  const date = trainingPlanEditorDate;
  if (trainingPlanElements.reload) trainingPlanElements.reload.hidden = true;
  const reloaded = await loadTrainingPlanWeek();
  if (generation !== trainingPlanSessionGeneration) return;
  if (!reloaded) {
    trainingPlanConflict = true;
    trainingPlanDirty = true;
    trainingPlanSetSaveState("conflict", "Neu laden fehlgeschlagen");
    showMessage(
      trainingPlanElements.editorMessage,
      "Der aktuelle Stand konnte nicht geladen werden. Deine Änderungen bleiben erhalten.",
    );
    if (trainingPlanElements.reload) trainingPlanElements.reload.hidden = false;
    refreshTrainingPlanEditorState();
    return;
  }
  const plan =
    trainingPlanWeekPlans.find((value) => value.planDate === date) || null;
  trainingPlanSelected = plan;
  trainingPlanDraft = plan
    ? trainingPlanDraftFromSnapshot(plan)
    : { note: "", items: [] };
  if (trainingPlanRecoveredConflict) {
    // The user explicitly chose to discard the preserved local draft.
    trainingPlanClearLeaveBackup(trainingPlanSelectedSubjectId, date);
  }
  trainingPlanRecoveredConflict = false;
  trainingPlanAutoSavePaused = false;
  trainingPlanConflict = false;
  trainingPlanDirty = false;
  trainingPlanChangeVersion = 0;
  populateTrainingPlanEditor();
}

function refreshTrainingPlanGroupEditorActions() {
  const rows = trainingPlanVisibleOverviewRows();
  const index = rows.findIndex(
    (row) => row.subject.id === trainingPlanSelectedSubjectId,
  );
  const groupMode =
    trainingPlanViewMode === "group" &&
    trainingPlanOverview !== null &&
    trainingPlanEditorDate !== null &&
    index >= 0;

  if (trainingPlanElements.prevAthlete) {
    trainingPlanElements.prevAthlete.hidden = !groupMode;
    trainingPlanElements.prevAthlete.disabled =
      !groupMode || index <= 0 || trainingPlanSaveBusy;
  }
  if (trainingPlanElements.nextAthlete) {
    trainingPlanElements.nextAthlete.hidden = !groupMode;
    trainingPlanElements.nextAthlete.disabled =
      !groupMode || index < 0 || index >= rows.length - 1 || trainingPlanSaveBusy;
  }
  if (trainingPlanElements.distributeOpen) {
    trainingPlanElements.distributeOpen.hidden = !groupMode;
    trainingPlanElements.distributeOpen.disabled =
      !groupMode ||
      !trainingPlansCanEdit ||
      trainingPlanSaveBusy ||
      trainingPlanTemplateBusy ||
      trainingPlanSaveBackBusy ||
      trainingPlanConflict;
  }
}

async function navigateTrainingPlanGroupAthlete(delta) {
  if (!trainingPlanEditorDate || !trainingPlanOverview) return;
  const rows = trainingPlanVisibleOverviewRows();
  const index = rows.findIndex(
    (row) => row.subject.id === trainingPlanSelectedSubjectId,
  );
  const target = rows[index + delta];
  if (!target) return;
  const date = trainingPlanEditorDate;
  if (!(await closeTrainingPlanEditor(false))) return;
  await openTrainingPlanFromOverview(target.subject.id, date);
}

function closeTrainingPlanDistribution() {
  if (trainingPlanDistributeBusy) return false;
  if (trainingPlanElements.distribute) {
    trainingPlanElements.distribute.hidden = true;
  }
  return true;
}

function renderTrainingPlanDistribution() {
  const container = trainingPlanElements.distributeList;
  if (!container) return;
  container.replaceChildren();
  if (trainingPlanElements.distributeClose) {
    trainingPlanElements.distributeClose.disabled = trainingPlanDistributeBusy;
  }
  if (!trainingPlanOverview || !trainingPlanEditorDate) return;
  const dayIndex = trainingPlanOverview.dates.indexOf(trainingPlanEditorDate);
  if (dayIndex < 0) return;

  for (const row of trainingPlanVisibleOverviewRows()) {
    if (row.subject.id === trainingPlanSelectedSubjectId) continue;
    const cell = row.cells[dayIndex];
    if (!cell) continue;
    const label = document.createElement("label");
    label.className = "training-plan-distribute-row";
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.value = row.subject.id;
    checkbox.disabled = Boolean(cell.planId) || trainingPlanDistributeBusy;
    const name = document.createElement("span");
    name.textContent = row.subject.displayName;
    const status = document.createElement("small");
    status.textContent = cell.planId
      ? "Plan vorhanden"
      : trainingPlanAttendanceCompactLabel(cell.attendanceStatuses);
    label.append(checkbox, name, status);
    container.append(label);
  }

  if (container.childElementCount === 0) {
    const empty = document.createElement("p");
    empty.className = "settings-note";
    empty.textContent = "Keine weiteren Athleten für diesen Tag verfügbar.";
    container.append(empty);
  }
}

async function openTrainingDocumentationFromPlan() {
  if (!trainingPlanEditorDate) return;
  if (trainingPlanDirty) {
    if (!(await saveTrainingPlanUntilClean())) return;
  }
  if (!trainingPlanSelected) {
    showMessage(
      trainingPlanElements.editorMessage,
      "Der Plan muss zuerst gespeichert werden, bevor er dokumentiert werden kann.",
    );
    trainingPlanElements.save?.focus();
    return;
  }
  if (
    typeof openTrainingDocumentationForDay !== "function" ||
    !trainingDocumentationReady
  ) {
    showMessage(
      trainingPlanElements.editorMessage,
      "Die Trainingsdokumentation ist für deinen Benutzer derzeit nicht verfügbar.",
    );
    return;
  }

  const subjectId = trainingPlanSelectedSubjectId;
  const sessionDate = trainingPlanEditorDate;
  if (!(await closeTrainingPlanEditor(true))) return;
  await openTrainingDocumentationForDay(subjectId, sessionDate);
}

async function openTrainingPlanDistribution() {
  if (!trainingPlanOverview || !trainingPlanEditorDate || !trainingPlansCanEdit) {
    return;
  }
  if ((trainingPlanDirty || trainingPlanSaveInFlight) &&
      !(await saveTrainingPlanUntilClean())) {
    showMessage(
      trainingPlanElements.editorMessage,
      "Der Plan konnte noch nicht gespeichert werden. Verteilung erst nach erfolgreichem Speichern möglich.",
    );
    return;
  }
  if (!trainingPlanSelected) {
    showMessage(
      trainingPlanElements.editorMessage,
      "Der Plan muss zuerst gespeichert werden, bevor er verteilt werden kann.",
    );
    trainingPlanElements.save?.focus();
    return;
  }
  renderTrainingPlanDistribution();
  if (trainingPlanElements.distribute) {
    trainingPlanElements.distribute.hidden = false;
  }
}

async function distributeTrainingPlan() {
  if (
    !trainingPlanSelected ||
    !trainingPlanEditorDate ||
    !trainingPlanOverview ||
    trainingPlanDistributeBusy
  ) return;
  const selected = [
    ...(trainingPlanElements.distributeList?.querySelectorAll(
      "input[type='checkbox']:checked:not(:disabled)",
    ) || []),
  ].map((input) => input.value);
  if (selected.length === 0) return;

  const sourcePlanId = trainingPlanSelected.id;
  const expectedSourceRevision = trainingPlanSelected.currentRevision;
  const targetDate = trainingPlanEditorDate;
  trainingPlanDistributeBusy = true;
  if (trainingPlanElements.distributeConfirm) {
    trainingPlanElements.distributeConfirm.disabled = true;
  }
  renderTrainingPlanDistribution();

  let copied = 0;
  let skipped = 0;
  let completed = false;
  try {
    for (const subjectId of selected) {
      try {
        const payload = await requestTrainingPlanCopyWithUsageRecovery(
          sourcePlanId,
          expectedSourceRevision,
          subjectId,
          targetDate,
        );
        const plan = payload?.plan;
        if (!isTrainingPlanSnapshot(plan)) {
          throw new Error("INVALID_TRAINING_PLAN_COPY");
        }
        replaceTrainingPlanOverviewSummary(plan);
        copied += 1;
      } catch (error) {
        if (
          error?.status === 409 &&
          error?.code === "TRAINING_PLAN_TARGET_OCCUPIED"
        ) {
          skipped += 1;
          continue;
        }
        throw error;
      }
    }
    renderTrainingPlanOverview();
    completed = true;
    showMessage(
      trainingPlanElements.editorMessage,
      "Plan auf " +
        String(copied) +
        " Athlet" +
        (copied === 1 ? "en" : "en") +
        " kopiert" +
        (skipped > 0 ? "; " + String(skipped) + " bereits belegt." : "."),
      "success",
    );
  } catch (error) {
    if (
      error?.status === 409 &&
      error?.code === "TRAINING_PLAN_CONFLICT"
    ) {
      trainingPlanConflict = true;
      if (trainingPlanElements.reload) {
        trainingPlanElements.reload.hidden = false;
      }
      showMessage(
        trainingPlanElements.editorMessage,
        "Der Quellplan wurde inzwischen geändert. Die Verteilung wurde gestoppt. Bitte neu laden.",
      );
    } else {
      showMessage(
        trainingPlanElements.editorMessage,
        "Der Plan konnte nicht vollständig verteilt werden.",
      );
    }
  } finally {
    trainingPlanDistributeBusy = false;
    if (trainingPlanElements.distributeConfirm) {
      trainingPlanElements.distributeConfirm.disabled = false;
    }
    if (trainingPlanElements.distributeClose) {
      trainingPlanElements.distributeClose.disabled = false;
    }
    if (completed) {
      closeTrainingPlanDistribution();
    } else {
      renderTrainingPlanDistribution();
    }
    refreshTrainingPlanEditorState();
  }
}

function refreshTrainingPlanEditorState() {
  const readonly = !trainingPlansCanEdit;
  // Keep field input responsive during network saves; structural operations
  // are guarded individually against a busy save.
  if (trainingPlanElements.editor) trainingPlanElements.editor.inert = false;
  if (trainingPlanElements.note) {
    trainingPlanElements.note.disabled =
      readonly || trainingPlanConflict;
  }
  refreshTrainingPlanTemplateControls();
  refreshTrainingPlanSaveBackButtons();
  if (trainingPlanElements.meta) {
    trainingPlanElements.meta.textContent = trainingPlanSelected
      ? "Version " + String(trainingPlanSelected.currentRevision)
      : readonly
        ? "Noch kein gespeicherter Plan."
        : "Neuer Plan";
  }
  if (trainingPlanElements.save) {
    trainingPlanElements.save.hidden = !trainingPlanAutoSavePaused || trainingPlanConflict;
    trainingPlanElements.save.disabled =
      readonly ||
      trainingPlanConflict ||
      trainingPlanSaveBusy ||
      trainingPlanTemplateBusy ||
      trainingPlanSaveBackBusy ||
      !trainingPlanDirty;
  }
  if (trainingPlanElements.documentOpen) {
    trainingPlanElements.documentOpen.disabled =
      trainingPlanConflict ||
      trainingPlanSaveBusy ||
      trainingPlanTemplateBusy ||
      trainingPlanSaveBackBusy ||
      trainingPlanDistributeBusy ||
      trainingPlanEditorDate === null ||
      (!trainingPlanSelected && !trainingPlanDirty) ||
      typeof trainingDocumentationReady !== "boolean" ||
      !trainingDocumentationReady;
  }
  if (readonly) {
    trainingPlanSetSaveState("saved", "Nur Lesen");
  } else if (!trainingPlanDirty && !trainingPlanSaveBusy && !trainingPlanConflict) {
    trainingPlanSetSaveState("saved", trainingPlanSelected ? "Gespeichert" : "Noch nicht gespeichert");
  }
}

function resetTrainingPlanSessionState() {
  // A revoked or changed session must not start a delayed write or reuse an
  // in-flight response to mutate the next user's editor state.
  cancelTrainingPlanAutoSave();
  trainingPlanSessionGeneration += 1;
  // Never carry a private, owner-bound retry into a different login.
  trainingPlanUsageRecovery = null;
  trainingPlanDistributionUsageRecovery.clear();
  trainingPlanWeekRequestId += 1;
  trainingPlanDayRequestId += 1;
  trainingPlanSaveBackOperation += 1;

  trainingPlansReady = false;
  trainingPlansCanEdit = false;
  trainingPlanSubjects = [];
  trainingPlanViewMode = "group";
  trainingPlanOverviewGroups = [];
  trainingPlanSelectedOverviewGroupId = "";
  trainingPlanOverview = null;
  trainingPlanOverviewLoading = false;
  trainingPlanBlockTemplates = [];
  trainingPlanSelectedSubjectId = "";
  trainingPlanWeekStart = trainingPlanMonday(new Date());
  trainingPlanWeekPlans = [];
  trainingPlanWeekAttendance = [];
  trainingPlanWeekLoading = false;
  trainingPlanWeekLoaded = false;
  trainingPlanPickerLoading = false;
  trainingPlanSaveBackBusy = false;
  trainingPlanSaveBackItemId = null;
  trainingPlanSaveBackAudiences = [];
  void closeTrainingPlanEditor(true);
  closeTrainingPlanPicker();
  closeTrainingPlanDistribution();
  renderTrainingPlanSubjects();
  renderTrainingPlanOverviewGroups();
  renderTrainingPlanBlockTemplates();
  renderTrainingPlanMode();
  renderTrainingPlanWeek();
  renderTrainingPlanOverview();
  refreshTrainingPlanControls();
  showMessage(trainingPlanElements.message, "");
  refreshAppAvailability();
}

function setTrainingPlanSessionIdentity(identityId) {
  const next =
    typeof identityId === "string" && identityId.trim().length > 0
      ? identityId.trim()
      : "";
  if (next === trainingPlanSessionIdentityId) return;
  trainingPlanSessionIdentityId = next;

  // Reject backups from other sessions in BOTH generations. An old T51 tab
  // may still be open, but can never read the new T52/v3 backup key.
  for (const key of [
    TRAINING_PLAN_LEAVE_BACKUP_KEY,
    TRAINING_PLAN_LEGACY_LEAVE_BACKUP_KEY,
  ]) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const value = JSON.parse(raw);
      if (
        next.length === 0 ||
        value === null ||
        typeof value !== "object" ||
        value.identityId !== next
      ) {
        localStorage.removeItem(key);
      }
    } catch {
      try { localStorage.removeItem(key); } catch {}
    }
  }
}

function trainingPlanLegacyBackupHasIndividualSets(items) {
  return items.some((item) => {
    if (!item || typeof item !== "object") return true;
    if (item.kind === "exercise") {
      return Object.prototype.hasOwnProperty.call(item, "setDetails");
    }
    if (item.kind !== "block" || !Array.isArray(item.exercises)) return true;
    return item.exercises.some((exercise) =>
      !exercise || typeof exercise !== "object" ||
      Object.prototype.hasOwnProperty.call(exercise, "setDetails"));
  });
}

function trainingPlanReadLeaveBackup() {
  let selectedKey = TRAINING_PLAN_LEAVE_BACKUP_KEY;
  try {
    let raw = localStorage.getItem(selectedKey);
    // Migrate only if no v3 draft already exists. Never allow the obsolete
    // T51 backup to overwrite a newer T52/v3 draft for the same day.
    const fromLegacy = !raw;
    if (fromLegacy) {
      selectedKey = TRAINING_PLAN_LEGACY_LEAVE_BACKUP_KEY;
      raw = localStorage.getItem(selectedKey);
    }
    if (!raw) return null;
    const value = JSON.parse(raw);
    if (
      value === null ||
      typeof value !== "object" ||
      value.version !== (fromLegacy ? 2 : 3) ||
      typeof value.identityId !== "string" ||
      value.identityId.length === 0 ||
      value.identityId !== trainingPlanSessionIdentityId ||
      typeof value.subjectId !== "string" ||
      typeof value.planDate !== "string" ||
      !/^\\d{4}-\\d{2}-\\d{2}$/.test(value.planDate) ||
      !(
        value.planId === null ||
        (typeof value.planId === "string" && value.planId.length > 0)
      ) ||
      !(
        value.expectedRevision === null ||
        (Number.isSafeInteger(value.expectedRevision) &&
          value.expectedRevision >= 1)
      ) ||
      value.draft === null ||
      typeof value.draft !== "object" ||
      typeof value.draft.note !== "string" ||
      !Array.isArray(value.draft.items)
    ) {
      throw new Error("INVALID_TRAINING_PLAN_LEAVE_BACKUP");
    }
    if (!fromLegacy) return value;
    if (trainingPlanLegacyBackupHasIndividualSets(value.draft.items)) {
      throw new Error("INVALID_LEGACY_TRAINING_PLAN_SET_DETAILS");
    }

    // Only the v3 client understands setDetails. A validated T51 draft may
    // be moved forward, never back. Commit before removing the old key.
    const upgraded = {...value, version: 3};
    try {
      localStorage.setItem(TRAINING_PLAN_LEAVE_BACKUP_KEY, JSON.stringify(upgraded));
    } catch {
      // Quota/Storage denial must not destroy the only recoverable T51 copy.
      return null;
    }
    try { localStorage.removeItem(TRAINING_PLAN_LEGACY_LEAVE_BACKUP_KEY); } catch {}
    return upgraded;
  } catch {
    // Deleting an invalid old backup must NEVER remove an unrelated v3 draft.
    try { localStorage.removeItem(selectedKey); } catch {}
    return null;
  }
}

function trainingPlanRestoreLeaveBackup(plan, date) {
  const backup = trainingPlanReadLeaveBackup();
  if (
    !backup ||
    backup.subjectId !== trainingPlanSelectedSubjectId ||
    backup.planDate !== date
  ) {
    return null;
  }

  const baseStillCurrent =
    backup.planId === null
      ? plan === null
      : plan !== null &&
        plan.id === backup.planId &&
        plan.currentRevision === backup.expectedRevision;

  try {
    return {
      draft: {
        note: backup.draft.note,
        items: backup.draft.items.map(trainingPlanCloneItem),
      },
      // A revision mismatch can be our own save finishing after pagehide or
      // another writer. Preserve the draft but NEVER auto-replay it.
      conflict: !baseStillCurrent,
    };
  } catch {
    trainingPlanClearLeaveBackup(trainingPlanSelectedSubjectId, date);
    return null;
  }
}

function trainingPlanWriteLeaveBackup(existing) {
  if (
    !trainingPlanDraft ||
    !trainingPlanEditorDate ||
    trainingPlanSessionIdentityId.length === 0
  ) return;
  try {
    localStorage.setItem(
      TRAINING_PLAN_LEAVE_BACKUP_KEY,
      JSON.stringify({
        version: 3,
        identityId: trainingPlanSessionIdentityId,
        subjectId: trainingPlanSelectedSubjectId,
        planDate: trainingPlanEditorDate,
        planId: existing?.id || null,
        expectedRevision: existing?.currentRevision || null,
        draft: trainingPlanDraft,
      }),
    );
  } catch {
    // beforeunload remains the fallback when browser storage is unavailable.
  }
}

function trainingPlanClearLeaveBackup(subjectId, planDate) {
  // Discard both generations for THIS authenticated user, subject and day.
  // Never rely on trainingPlanReadLeaveBackup here: it chooses v3 first and
  // would leave a stale T51 copy to be silently replayed next time.
  if (!trainingPlanSessionIdentityId || !subjectId || !planDate) return;
  for (const key of [
    TRAINING_PLAN_LEAVE_BACKUP_KEY,
    TRAINING_PLAN_LEGACY_LEAVE_BACKUP_KEY,
  ]) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const backup = JSON.parse(raw);
      if (
        backup &&
        typeof backup === "object" &&
        backup.identityId === trainingPlanSessionIdentityId &&
        backup.subjectId === subjectId &&
        backup.planDate === planDate
      ) {
        localStorage.removeItem(key);
      }
    } catch {
      // Storage denial must not touch a different identity/date or discard
      // an unreadable backup that the caller did not explicitly identify.
    }
  }
}

function persistTrainingPlanOnPageHide() {
  if (
    !trainingPlanDraft ||
    !trainingPlanEditorDate ||
    !trainingPlanDirty ||
    !trainingPlansCanEdit ||
    trainingPlanConflict
  ) return;

  trainingPlanWriteLeaveBackup(trainingPlanSelected);
}

function trainingPlanSetSaveState(state, text) {
  if (!trainingPlanElements.saveState) return;
  trainingPlanElements.saveState.dataset.state = state;
  trainingPlanElements.saveState.textContent = text;
}

function trainingPlanMonday(value) {
  const date = new Date(value);
  const day = date.getDay();
  const delta = day === 0 ? -6 : 1 - day;
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + delta);
  return trainingPlanLocalIso(date);
}

function trainingPlanLocalIso(value) {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return year + "-" + month + "-" + day;
}

function trainingPlanAddDays(value, days) {
  const date = new Date(value + "T12:00:00");
  date.setDate(date.getDate() + days);
  return trainingPlanLocalIso(date);
}

function trainingPlanDayLabel(value) {
  return new Date(value + "T12:00:00").toLocaleDateString("de-AT", {
    weekday: "short",
  });
}

function trainingPlanShortDate(value) {
  return new Date(value + "T12:00:00").toLocaleDateString("de-AT", {
    day: "2-digit",
    month: "2-digit",
  });
}

function trainingPlanDateLabel(value) {
  return new Date(value + "T12:00:00").toLocaleDateString("de-AT", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

for (const control of document.querySelectorAll("[data-training-plan-mode]")) {
  control.addEventListener("click", () => {
    void showTrainingPlanMode(control.dataset.trainingPlanMode || "group");
  });
}
trainingPlanElements.overviewGroup?.addEventListener("change", () => {
  trainingPlanSelectedOverviewGroupId =
    trainingPlanElements.overviewGroup?.value || "";
  trainingPlanOverview = null;
  void loadTrainingPlanOverview();
});
trainingPlanElements.overviewAttendanceFilter?.addEventListener("change", () => {
  const value = trainingPlanElements.overviewAttendanceFilter?.value || "all";
  trainingPlanOverviewAttendanceFilter =
    value === "present" ||
    value === "excused" ||
    value === "absent" ||
    value === "open" ||
    value === "none"
      ? value
      : "all";
  renderTrainingPlanOverview();
});
trainingPlanElements.overviewDays?.addEventListener("click", (event) => {
  const control = event.target?.closest?.("[data-training-plan-overview-day]");
  if (!control) return;
  const index = Number(control.dataset.trainingPlanOverviewDay);
  if (!Number.isSafeInteger(index) || index < 0 || index > 6) return;
  trainingPlanOverviewDayIndex = index;
  renderTrainingPlanOverview();
});
trainingPlanElements.overview?.addEventListener("click", (event) => {
  const control = event.target?.closest?.(
    "[data-training-plan-overview-subject]",
  );
  if (!control) return;
  void openTrainingPlanFromOverview(
    control.dataset.trainingPlanOverviewSubject || "",
    control.dataset.trainingPlanOverviewDate || "",
  );
});
trainingPlanElements.subject?.addEventListener("change", () => {
  void (async () => {
    const nextSubjectId = trainingPlanElements.subject?.value || "";
    if (!(await closeTrainingPlanEditor(false))) {
      if (trainingPlanElements.subject) {
        trainingPlanElements.subject.value = trainingPlanSelectedSubjectId;
      }
      return;
    }
    trainingPlanSelectedSubjectId = nextSubjectId;
    trainingPlanWeekPlans = [];
    trainingPlanWeekAttendance = [];
    trainingPlanWeekLoaded = false;
    await loadTrainingPlanWeek();
  })();
});
trainingPlanElements.weekPrev?.addEventListener("click", () => {
  void (async () => {
    if (!(await closeTrainingPlanEditor(false))) return;
    trainingPlanWeekStart = trainingPlanAddDays(trainingPlanWeekStart, -7);
    trainingPlanOverviewDayIndex = trainingPlanDefaultOverviewDayIndex();
    trainingPlanWeekPlans = [];
    trainingPlanWeekAttendance = [];
    trainingPlanWeekLoaded = false;
    trainingPlanOverview = null;
    renderTrainingPlanMode();
    await loadTrainingPlanActiveView();
  })();
});
trainingPlanElements.weekToday?.addEventListener("click", () => {
  void (async () => {
    if (!(await closeTrainingPlanEditor(false))) return;
    trainingPlanWeekStart = trainingPlanMonday(new Date());
    trainingPlanOverviewDayIndex = trainingPlanDefaultOverviewDayIndex();
    trainingPlanWeekPlans = [];
    trainingPlanWeekAttendance = [];
    trainingPlanWeekLoaded = false;
    trainingPlanOverview = null;
    renderTrainingPlanMode();
    await loadTrainingPlanActiveView();
  })();
});
trainingPlanElements.weekNext?.addEventListener("click", () => {
  void (async () => {
    if (!(await closeTrainingPlanEditor(false))) return;
    trainingPlanWeekStart = trainingPlanAddDays(trainingPlanWeekStart, 7);
    trainingPlanOverviewDayIndex = trainingPlanDefaultOverviewDayIndex();
    trainingPlanWeekPlans = [];
    trainingPlanWeekAttendance = [];
    trainingPlanWeekLoaded = false;
    trainingPlanOverview = null;
    renderTrainingPlanMode();
    await loadTrainingPlanActiveView();
  })();
});
trainingPlanElements.attendanceFilter?.addEventListener("change", () => {
  const value = trainingPlanElements.attendanceFilter?.value || "all";
  trainingPlanAttendanceFilter =
    value === "present" ||
    value === "excused" ||
    value === "absent" ||
    value === "open" ||
    value === "none"
      ? value
      : "all";
  renderTrainingPlanWeek();
});
trainingPlanElements.week?.addEventListener("click", (event) => {
  if (trainingPlanWeekLoading || !trainingPlanWeekLoaded) return;
  const control = event.target?.closest?.("[data-training-plan-day]");
  if (!control) return;
  openTrainingPlanEditor(control.dataset.trainingPlanDay || "");
});
trainingPlanElements.close?.addEventListener("click", () => {
  void closeTrainingPlanEditor(false);
});
trainingPlanElements.save?.addEventListener("click", () => {
  void saveTrainingPlan();
});
trainingPlanElements.prevAthlete?.addEventListener("click", () => {
  void navigateTrainingPlanGroupAthlete(-1);
});
trainingPlanElements.nextAthlete?.addEventListener("click", () => {
  void navigateTrainingPlanGroupAthlete(1);
});
trainingPlanElements.distributeOpen?.addEventListener("click", () => {
  void openTrainingPlanDistribution();
});
trainingPlanElements.documentOpen?.addEventListener("click", () => {
  void openTrainingDocumentationFromPlan();
});
trainingPlanElements.distributeClose?.addEventListener(
  "click",
  closeTrainingPlanDistribution,
);
trainingPlanElements.distributeConfirm?.addEventListener("click", () => {
  void distributeTrainingPlan();
});
trainingPlanElements.leaveSave?.addEventListener("click", () => {
  resolveTrainingPlanLeaveDecision("save");
});
trainingPlanElements.leaveDiscard?.addEventListener("click", () => {
  resolveTrainingPlanLeaveDecision("discard");
});
trainingPlanElements.leaveStay?.addEventListener("click", () => {
  resolveTrainingPlanLeaveDecision("stay");
});
trainingPlanElements.reload?.addEventListener("click", () => void reloadTrainingPlanEditor());
trainingPlanElements.retry?.addEventListener("click", () => {
  if (trainingPlanConflict) return;
  trainingPlanDirty = true;
  trainingPlanAutoSavePaused = false;
  void saveTrainingPlanUntilClean();
});
window.addEventListener("offline", () => {
  if (!trainingPlanDirty || !trainingPlanDraft) return;
  cancelTrainingPlanAutoSave();
  if (!trainingPlanSaveBusy) {
    trainingPlanSetSaveState("dirty", "Offline – noch nicht gespeichert");
    showMessage(trainingPlanElements.editorMessage,
      "Keine Internetverbindung. Der Entwurf bleibt auf diesem Gerät erhalten.");
  }
});
window.addEventListener("online", () => {
  if (!trainingPlanDirty || trainingPlanConflict || !trainingPlansCanEdit) return;
  // A failed request may already have committed. Never replay it on reconnect.
  if (trainingPlanAutoSavePaused) {
    trainingPlanSetSaveState("error", "Speicherstand prüfen");
    return;
  }
  showMessage(trainingPlanElements.editorMessage, "");
  scheduleTrainingPlanSave();
});
trainingPlanElements.note?.addEventListener("input", () => {
  if (!trainingPlanDraft) return;
  trainingPlanDraft.note = trainingPlanElements.note?.value || "";
  markTrainingPlanDirty();
});
trainingPlanElements.addExercise?.addEventListener("click", () => {
  void openTrainingPlanPicker("exercise");
});
trainingPlanElements.addBlock?.addEventListener("click", () => {
  void openTrainingPlanPicker("block");
});
trainingPlanElements.pickerClose?.addEventListener("click", closeTrainingPlanPicker);
trainingPlanElements.pickerSearch?.addEventListener("input", renderTrainingPlanPicker);
trainingPlanElements.pickerCategory?.addEventListener("change", renderTrainingPlanPicker);
trainingPlanElements.pickerList?.addEventListener("click", handleTrainingPlanPickerClick);
trainingPlanElements.pickerManual?.addEventListener("click", () => {
  if (!trainingPlanDraft || trainingPlanSaveBusy) return;
  trainingPlanDraft.items.push(newTrainingPlanExerciseDraft());
  closeTrainingPlanPicker();
  markTrainingPlanDirty(true);
});
trainingPlanElements.blockTemplate?.addEventListener("change", () => {
  refreshTrainingPlanTemplateControls();
});
trainingPlanElements.addTemplate?.addEventListener("click", () => {
  void addTrainingPlanBlockTemplate();
});
trainingPlanElements.saveTemplateName?.addEventListener("input", () => {
  refreshTrainingPlanSaveBackControls();
});
trainingPlanElements.saveTemplateAudience?.addEventListener("change", () => {
  refreshTrainingPlanSaveBackControls();
});
trainingPlanElements.saveTemplateCancel?.addEventListener("click", () => {
  closeTrainingPlanSaveTemplate(false);
});
trainingPlanElements.saveTemplateConfirm?.addEventListener("click", () => {
  void saveTrainingPlanBlockTemplate();
});
window.addEventListener("pagehide", persistTrainingPlanOnPageHide);
document.addEventListener("keydown", (event) => {
  if (
    event.key === "Escape" &&
    trainingPlanElements.leaveDialog &&
    !trainingPlanElements.leaveDialog.hidden
  ) {
    resolveTrainingPlanLeaveDecision("stay");
    return;
  }
  if (
    event.key === "Escape" &&
    trainingPlanElements.picker &&
    !trainingPlanElements.picker.hidden
  ) {
    closeTrainingPlanPicker();
    return;
  }
  if (
    event.key === "Escape" &&
    trainingPlanElements.saveTemplate &&
    !trainingPlanElements.saveTemplate.hidden
  ) {
    closeTrainingPlanSaveTemplate(false);
  }
});
window.addEventListener("beforeunload", (event) => {
  if (
    !trainingPlanDirty &&
    !trainingPlanSaveBusy &&
    !trainingPlanSaveBackBusy &&
    !trainingPlanDistributeBusy
  ) return;
  event.preventDefault();
  event.returnValue = "";
});
`;
