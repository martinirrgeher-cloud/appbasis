/**
 * B08: one canonical, fully preserved Masterdata controller source section.
 * It is assembled at the original position into the same shared app script
 * and intentionally retains the current authorization, CAS and form behavior.
 * Do not turn into a separate browser JS module without a shared-state audit.
 */
export const ULC_MASTERDATA_EDITOR_CONTROLLER_SCRIPT = `function masterdataCanCreatePerson() {
  return masterdataCanEdit || (typeof masterdataGroupEditIds !== "undefined" && masterdataGroupEditIds.length > 0);
}
function masterdataCanEditGroup(groupId) {
  return masterdataCanEdit || (typeof masterdataGroupEditIds !== "undefined" && masterdataGroupEditIds.includes(groupId));
}
function masterdataCanEditPerson(type, item) {
  if (!item || item.isActive === false) return false;
  if (masterdataCanEdit) return true;
  if (typeof masterdataDelegatedEdit!=="undefined"&&masterdataDelegatedEdit) return type==="athlete";
  if (!masterdataCanCreatePerson() || !masterdataSnapshot) return false;
  const today=localDateValue(new Date());
  const memberships=type==="athlete" ? masterdataSnapshot.athleteGroupMemberships : masterdataSnapshot.trainerGroupMemberships;
  return (memberships || []).some(m=>masterdataCanEditGroup(m.groupId) &&
    (type==="athlete" ? m.athleteId===item.id && m.startedOn<=today && (m.endedOn==null || m.endedOn>=today) : m.trainerId===item.id));
}
function openMasterdataEntityOverlay(action) {
  if (action?.type === "athlete") {
    openMasterdataAthleteOverlay(action.id);
    return;
  }
  if (action?.type === "trainer") {
    openMasterdataTrainerOverlay(action.id);
    return;
  }
  if (action?.type === "group") {
    openMasterdataGroupOverlay(action.id);
  }
}

function selectedMasterdataTrainer() {
  if (!masterdataSnapshot || !masterdataTrainerOverlayId) return null;
  return (
    masterdataSnapshot.trainers.find(
      (trainer) => trainer.id === masterdataTrainerOverlayId,
    ) || null
  );
}

function openMasterdataTrainerOverlay(trainerId) {
  if (!masterdataSnapshot) return;
  const trainer = masterdataSnapshot.trainers.find((item) => item.id === trainerId);
  if (!trainer) return;
  masterdataEdit = null;
  masterdataTrainerOverlayId = trainerId;
  showMasterdataTrainerOverlayMode("detail");
}

function openNewMasterdataTrainer() {
  if (!masterdataCanCreatePerson()) return;
  masterdataTrainerOverlayId = null;
  masterdataEdit = null;
  elements.trainerForm?.reset();
  refreshMasterdataEditMode();
  showMasterdataTrainerOverlayMode("trainer");
  if (elements.trainerOverlayTitle) elements.trainerOverlayTitle.textContent = "Trainer anlegen";
  if (elements.trainerOverlayMeta) elements.trainerOverlayMeta.textContent = "Neuen Trainer erfassen";
  elements.trainerFirstName?.focus();
}

function closeMasterdataTrainerOverlay() {
  masterdataTrainerOverlayMode = "closed";
  masterdataTrainerOverlayId = null;
  masterdataEdit = null;
  elements.trainerForm?.reset();
  elements.trainerGroupForm?.reset();
  if (elements.trainerIdentityAdmin) elements.trainerIdentityAdmin.hidden = true;
  refreshMasterdataEditMode();
  if (elements.trainerOverlay) elements.trainerOverlay.hidden = true;
  document.body.classList.remove("masterdata-athlete-overlay-open");
}

function showMasterdataTrainerOverlayMode(mode) {
  masterdataTrainerOverlayMode = mode;
  if (elements.trainerOverlay) elements.trainerOverlay.hidden = false;
  document.body.classList.add("masterdata-athlete-overlay-open");
  if (elements.trainerDetail) elements.trainerDetail.hidden = mode !== "detail";
  if (elements.trainerForm) elements.trainerForm.hidden = mode !== "trainer";
  if (elements.trainerGroupForm) elements.trainerGroupForm.hidden = mode !== "group";
  if (elements.trainerIdentityAdmin) elements.trainerIdentityAdmin.hidden = mode !== "identity";
  if (masterdataSnapshot) renderMasterdataTrainerOverlay(masterdataSnapshot);
}

function renderMasterdataTrainerOverlay(snapshot) {
  if (masterdataTrainerOverlayMode === "closed") return;
  const trainer = selectedMasterdataTrainer();
  if (masterdataTrainerOverlayMode === "trainer" && trainer === null) return;
  if (trainer === null) {
    closeMasterdataTrainerOverlay();
    return;
  }
  const groupsById = new Map(
    snapshot.trainingGroups.map((group) => [group.id, group.name]),
  );
  const groups = (snapshot.trainerGroupMemberships || [])
    .filter((membership) => membership.trainerId === trainer.id)
    .map((membership) => groupsById.get(membership.groupId))
    .filter(Boolean);

  if (elements.trainerOverlayTitle) {
    elements.trainerOverlayTitle.textContent =
      String(trainer.firstName || "") + " " + String(trainer.lastName || "");
  }
  if (elements.trainerOverlayMeta) {
    elements.trainerOverlayMeta.textContent = [
      groups.length ? groups.join(", ") : "keine Gruppe",
      trainer.phone || null,
      trainer.email || null,
      trainer.isActive === false ? "inaktiv" : null,
    ].filter(Boolean).join(" · ");
  }
  if (elements.trainerDetailNotes) {
    const notes = String(trainer.notes || "").trim();
    elements.trainerDetailNotes.textContent = notes;
    elements.trainerDetailNotes.hidden = notes.length === 0;
  }
  const editable = masterdataCanEditPerson("trainer",trainer);
  for (const control of [
    elements.trainerDetailEdit,
    elements.trainerDetailGroup,
  ]) {
    if (control) control.disabled = !editable;
  }
  if (elements.trainerDetailUser) elements.trainerDetailUser.disabled = !masterdataCanEdit || trainer.isActive === false;
  if (elements.trainerDetailDeactivate) {
    elements.trainerDetailDeactivate.hidden = trainer.isActive === false || !masterdataCanEdit;
    elements.trainerDetailDeactivate.disabled = !masterdataCanEdit || trainer.isActive === false;
  }
  if (elements.trainerDetailReactivate) {
    elements.trainerDetailReactivate.hidden = trainer.isActive !== false || !masterdataCanEdit;
    elements.trainerDetailReactivate.disabled = !masterdataCanEdit;
  }
  if (elements.trainerGroupTrainer) elements.trainerGroupTrainer.value = trainer.id;
  if (elements.trainerUserTrainer) elements.trainerUserTrainer.value = trainer.id;
  if (elements.trainerIdentityTrainer) elements.trainerIdentityTrainer.value = trainer.id;
  if (masterdataTrainerOverlayMode === "identity") renderTrainerIdentityAdmin();
}

function openNewMasterdataTrainerGroup() {
  const trainer = selectedMasterdataTrainer();
  if (!masterdataCanEditPerson("trainer",trainer)) return;
  elements.trainerGroupForm?.reset();
  renderMasterdataAssignmentOptions(masterdataSnapshot);
  if (elements.trainerGroupTrainer) elements.trainerGroupTrainer.value = trainer.id;
  showMasterdataTrainerOverlayMode("group");
}

function openMasterdataTrainerIdentity() {
  const trainer = selectedMasterdataTrainer();
  if (!trainer || !masterdataCanEdit || trainer.isActive === false) return;
  showMasterdataTrainerOverlayMode("identity");
  if (!trainerIdentityAdminReady && !trainerIdentityLoading) {
    void loadTrainerIdentityAdmin();
  }
}

function selectedMasterdataGroup() {
  if (!masterdataSnapshot || !masterdataGroupOverlayId) return null;
  return (
    masterdataSnapshot.trainingGroups.find(
      (group) => group.id === masterdataGroupOverlayId,
    ) || null
  );
}

// Keep keyboard users within the group sheet and return to the opener on dismissal.
let masterdataGroupReturnFocus = null;

function openMasterdataGroupOverlay(groupId) {
  if (!masterdataSnapshot) return;
  const group = masterdataSnapshot.trainingGroups.find((item) => item.id === groupId);
  if (!group) return;
  masterdataEdit = null;
  masterdataGroupOverlayId = groupId;
  showMasterdataGroupOverlayMode("detail");
}

function openNewMasterdataGroup() {
  if (!masterdataCanEdit) return;
  masterdataGroupOverlayId = null;
  masterdataEdit = null;
  elements.groupForm?.reset();
  if (elements.groupAttendanceMode) {
    elements.groupAttendanceMode.value = "trainer_roll_call";
  }
  if (elements.groupSortOrder) elements.groupSortOrder.value = "100";
  refreshMasterdataEditMode();
  showMasterdataGroupOverlayMode("group");
  if (elements.groupOverlayTitle) elements.groupOverlayTitle.textContent = "Trainingsgruppe anlegen";
  if (elements.groupOverlayMeta) elements.groupOverlayMeta.textContent = "Neue Trainingsgruppe erfassen";
  elements.groupName?.focus();
}

function masterdataGroupFocusableControls() {
  const dialog = elements.groupOverlay?.querySelector('[role="dialog"]');
  if (!dialog) return [];
  return [...dialog.querySelectorAll('a[href], button, input, select, textarea, [tabindex]')]
    .filter((control) => !control.disabled && !control.hidden &&
      !control.closest('[hidden], [inert]') &&
      control.getAttribute('tabindex') !== '-1' &&
      control.getClientRects().length > 0);
}

function handleMasterdataGroupOverlayKeydown(event) {
  if (elements.groupOverlay?.hidden !== false ||
      masterdataGroupOverlayMode === "closed") return;
  if (event.key === "Escape") {
    event.preventDefault();
    closeMasterdataGroupOverlay();
    return;
  }
  if (event.key !== "Tab") return;
  const controls = masterdataGroupFocusableControls();
  if (!controls.length) {
    event.preventDefault();
    elements.groupOverlayClose?.focus();
    return;
  }
  const first = controls[0], last = controls[controls.length - 1];
  const current = document.activeElement;
  if (event.shiftKey && (current === first || !controls.includes(current))) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (current === last || !controls.includes(current))) {
    event.preventDefault();
    first.focus();
  }
}

function closeMasterdataGroupOverlay({ force = false } = {}) {
  // Interactive dismissal is blocked while saving; session teardown must
  // always discard the pending UI state, even if a request never finishes.
  if (groupCalendarState?.saving && !force) {
    showMessage(calendarUi.message, "Speichervorgang läuft noch.");
    return;
  }
  resetGroupCalendar();
  masterdataGroupOverlayMode = "closed";
  masterdataGroupOverlayId = null;
  masterdataEdit = null;
  elements.groupForm?.reset();
  if (elements.groupAttendanceMode) {
    elements.groupAttendanceMode.value = "trainer_roll_call";
  }
  if (elements.groupSortOrder) elements.groupSortOrder.value = "100";
  refreshMasterdataEditMode();
  if (elements.groupOverlay) elements.groupOverlay.hidden = true;
  document.body.classList.remove("masterdata-athlete-overlay-open");
  const returnFocus = masterdataGroupReturnFocus;
  masterdataGroupReturnFocus = null;
  if (!force && returnFocus?.isConnected &&
      !returnFocus.closest?.('[hidden], [inert]')) {
    returnFocus.focus();
  }
}

function showMasterdataGroupOverlayMode(mode) {
  const previousMode = masterdataGroupOverlayMode;
  const wasHidden = elements.groupOverlay?.hidden !== false;
  if (wasHidden) {
    const opener = document.activeElement;
    masterdataGroupReturnFocus =
      opener && typeof opener.focus === "function" ? opener : null;
  }
  masterdataGroupOverlayMode = mode;
  if (elements.groupOverlay) elements.groupOverlay.hidden = false;
  document.body.classList.add("masterdata-athlete-overlay-open");
  if (elements.groupDetail) elements.groupDetail.hidden = mode !== "detail";
  if (elements.groupForm) elements.groupForm.hidden = mode !== "group";
  if (calendarUi.panel) calendarUi.panel.hidden = mode !== "calendar";
  if (masterdataSnapshot) renderMasterdataGroupOverlay(masterdataSnapshot);
  if (mode === "calendar") calendarUi.back?.focus();
  else if (mode === "group") elements.groupName?.focus();
  else if (previousMode === "calendar") calendarUi.open?.focus();
  else if (wasHidden) elements.groupOverlayClose?.focus();
}

function renderMasterdataGroupOverlay(snapshot) {
  if (masterdataGroupOverlayMode === "closed") return;
  const group = selectedMasterdataGroup();
  if (masterdataGroupOverlayMode === "group" && group === null) return;
  if (group === null) {
    closeMasterdataGroupOverlay();
    return;
  }
  if (elements.groupOverlayTitle) elements.groupOverlayTitle.textContent = String(group.name || "");
  if (elements.groupOverlayMeta) {
    elements.groupOverlayMeta.textContent = [
      group.shortName || null,
      group.attendanceMode === "self_registration"
        ? "Selbstanmeldung"
        : "Trainer-Erfassung",
      group.isActive === false ? "inaktiv" : "aktiv",
    ].filter(Boolean).join(" · ");
  }
  if (elements.groupDetailDescription) {
    const description = String(group.description || "").trim();
    elements.groupDetailDescription.textContent = description;
    elements.groupDetailDescription.hidden = description.length === 0;
  }
  if (elements.groupDetailEdit) {
    elements.groupDetailEdit.disabled = !masterdataCanEdit || group.isActive === false;
  }
  refreshGroupCalendarAvailability();
}

function selectedMasterdataAthlete() {
  if (!masterdataSnapshot || !masterdataAthleteOverlayId) return null;
  return (
    masterdataSnapshot.athletes.find(
      (athlete) => athlete.id === masterdataAthleteOverlayId,
    ) || null
  );
}

function openMasterdataAthleteOverlay(athleteId) {
  if (!masterdataSnapshot) return;
  const athlete = masterdataSnapshot.athletes.find(
    (item) => item.id === athleteId,
  );
  if (!athlete) return;
  masterdataEdit = null;
  masterdataContactEdit = null;
  masterdataAthleteOverlayId = athleteId;
  showMasterdataAthleteOverlayMode("detail");
}

function openNewMasterdataAthlete(context = null) {
  if (!masterdataCanCreatePerson() || !masterdataSnapshot) return;
  const source = context?.source;
  const fromU12 = source === "u12";
  const fromYouth = ["u12", "u14", "kids"].includes(source);
  const areaUi = source === "u14" ? u14Ui : source === "kids" ? kidsUi : u12Ui;
  const validGroup = masterdataSnapshot.trainingGroups.some((group) =>
    group.id === context?.groupId && group.isActive !== false && masterdataCanEditGroup(group.id));
  if (fromYouth && !validGroup) {
    showMessage(areaUi.message, "Die Trainingsgruppe ist in den Stammdaten nicht verfügbar.");
    return;
  }
  masterdataAthleteCreateContext = fromYouth
    ? { source, groupId: context.groupId, startedOn: context.startedOn }
    : null;
  masterdataAthleteOverlayId = null;
  masterdataEdit = null;
  masterdataContactEdit = null;
  elements.athleteForm?.reset();
  elements.athleteCreateContacts?.replaceChildren();
  showMessage(elements.athleteCreateMessage, "");
  replaceSelectOptions(
    elements.athleteCreateGroup,
    masterdataSnapshot.trainingGroups.filter((group) => group.isActive !== false && masterdataCanEditGroup(group.id)),
    masterdataCanEdit ? "Ohne Gruppe" : "Gruppe auswählen",
    (group) => group.id,
    (group) => group.name,
  );
  if (elements.athleteCreateGroup) {
    elements.athleteCreateGroup.required = !masterdataCanEdit;
    elements.athleteCreateGroup.value = fromYouth ? context.groupId : "";
    elements.athleteCreateGroup.disabled = fromYouth;
  }
  if (elements.athleteCreateStartedOn) {
    elements.athleteCreateStartedOn.value = fromYouth
      ? context.startedOn : localDateValue(new Date());
    elements.athleteCreateStartedOn.disabled = fromYouth;
  }
  refreshMasterdataEditMode();
  if (fromYouth && elements.athleteOverlay && !masterdataAthleteOverlayHome) {
    // The shared dialog lives inside the hidden masterdata section.
    // Move only this dialog to the body, preserving its original location.
    masterdataAthleteOverlayHome = {
      parent: elements.athleteOverlay.parentNode,
      next: elements.athleteOverlay.nextSibling,
    };
    document.body.append(elements.athleteOverlay);
  }
  showMasterdataAthleteOverlayMode("athlete");
  if (elements.athleteOverlayTitle) {
    elements.athleteOverlayTitle.textContent = "Athlet anlegen";
  }
  if (elements.athleteOverlayMeta) {
    elements.athleteOverlayMeta.textContent = fromYouth
      ? "Neue Teilnahme: Gruppe wird automatisch zugeordnet"
      : "Stammdaten, Gruppe und Kontaktpersonen gemeinsam erfassen";
  }
  elements.athleteFirstName?.focus();
}

function addMasterdataNewAthleteContact() {
  const host = elements.athleteCreateContacts;
  if (!host || host.children.length >= 6 || masterdataEdit?.type === "athlete") return;
  const row = document.createElement("fieldset");
  row.className = "athlete-create-contact";
  const title = document.createElement("legend");
  title.textContent = "Kontaktperson " + (host.children.length + 1);
  row.append(title);
  const grid = document.createElement("div");
  grid.className = "settings-grid";
  function field(labelText, key, options = {}) {
    const label = document.createElement("label");
    label.textContent = labelText;
    const input = document.createElement("input");
    input.dataset.athleteNewContact = key;
    input.maxLength = options.maxLength || 80;
    input.required = !!options.required;
    if (options.type) input.type = options.type;
    if (options.minLength) input.minLength = options.minLength;
    if (options.inputMode) input.inputMode = options.inputMode;
    label.append(input);
    grid.append(label);
  }
  field("Name", "contactName", { maxLength: 120, required: true });
  field("Beziehung", "relationship");
  field("Telefon", "phone", { maxLength: 80, required: true, minLength: 3, inputMode: "tel" });
  field("Notiz", "notes", { maxLength: 3000 });
  const emergency = document.createElement("label");
  emergency.className = "setting-checkbox";
  const check = document.createElement("input");
  check.type = "checkbox";
  check.dataset.athleteNewContact = "isEmergency";
  check.checked = true;
  const text = document.createElement("span");
  text.textContent = "Notfallkontakt";
  emergency.append(check, text);
  grid.append(emergency);
  row.append(grid);
  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "button button--secondary";
  remove.textContent = "Kontaktperson entfernen";
  remove.addEventListener("click", () => {
    row.remove();
    [...host.children].forEach((child, i) => {
      const legend = child.querySelector("legend");
      if (legend) legend.textContent = "Kontaktperson " + (i + 1);
    });
    elements.athleteCreateContactAdd.disabled = host.children.length >= 6;
  });
  row.append(remove);
  host.append(row);
  elements.athleteCreateContactAdd.disabled = host.children.length >= 6;
  row.querySelector('[data-athlete-new-contact="contactName"]')?.focus();
}

function closeMasterdataAthleteOverlay() {
  const youthSource = masterdataAthleteCreateContext?.source;
  masterdataAthleteCreateContext = null;
  elements.athleteCreateContacts?.replaceChildren();
  if (elements.athleteCreateContactAdd) elements.athleteCreateContactAdd.disabled = false;
  showMessage(elements.athleteCreateMessage, "");
  masterdataAthleteOverlayMode = "closed";
  document.dispatchEvent?.(new CustomEvent("ulc-videolab-athlete-open",{detail:null}));
  masterdataAthleteOverlayId = null;
  masterdataEdit = null;
  masterdataContactEdit = null;
  elements.athleteForm?.reset();
  elements.athleteContactForm?.reset();
  elements.athleteGroupForm?.reset();
  elements.athleteUserForm?.reset();
  refreshMasterdataEditMode();
  if (elements.athleteOverlay) elements.athleteOverlay.hidden = true;
  document.body.classList.remove("masterdata-athlete-overlay-open");
  if (masterdataAthleteOverlayHome && elements.athleteOverlay) {
    const { parent, next } = masterdataAthleteOverlayHome;
    masterdataAthleteOverlayHome = null;
    if (parent) parent.insertBefore(
      elements.athleteOverlay,
      next?.parentNode === parent ? next : null,
    );
  }
  if (["u12", "u14", "kids"].includes(youthSource) &&
      document.querySelector('[data-app-section="' + youthSource + '"]:not([hidden])')) {
    const add = youthSource === "u14" ? u14Ui.addAthlete :
      youthSource === "kids" ? kidsUi.addAthlete : u12Ui.addAthlete;
    add?.focus();
  }
}

function showMasterdataAthleteOverlayMode(mode) {
  masterdataAthleteOverlayMode = mode;
  if (elements.athleteOverlay) elements.athleteOverlay.hidden = false;
  document.body.classList.add("masterdata-athlete-overlay-open");
  if (elements.athleteDetail) elements.athleteDetail.hidden = mode !== "detail";
  if (elements.athleteForm) elements.athleteForm.hidden = mode !== "athlete";
  if (elements.athleteContactForm) {
    elements.athleteContactForm.hidden = mode !== "contact";
  }
  if (elements.athleteGroupForm) {
    elements.athleteGroupForm.hidden = mode !== "group";
  }
  if (elements.athleteUserForm) {
    elements.athleteUserForm.hidden = mode !== "user";
  }
  if (elements.athleteEditCancel) {
    elements.athleteEditCancel.hidden = mode !== "athlete";
  }
  if (masterdataSnapshot) renderMasterdataAthleteOverlay(masterdataSnapshot);
  const selected = mode === "detail" ? selectedMasterdataAthlete() : null;
  document.dispatchEvent?.(new CustomEvent("ulc-videolab-athlete-open",{detail:selected
    ? {id:selected.id,editable:masterdataCanEdit && selected.isActive !== false}:null}));
}

function renderMasterdataAthleteOverlay(snapshot) {
  if (masterdataAthleteOverlayMode === "closed") return;
  const athlete = selectedMasterdataAthlete();

  if (masterdataAthleteOverlayMode === "athlete" && athlete === null) {
    return;
  }
  if (athlete === null) {
    closeMasterdataAthleteOverlay();
    return;
  }

  const memberships = (snapshot.athleteGroupMemberships || []).filter(
    (membership) =>
      membership.athleteId === athlete.id &&
      (membership.endedOn === null || membership.endedOn === undefined),
  );
  const activeGroups = Array.from(new Map(memberships
    .map((membership) => snapshot.trainingGroups.find((group) => group.id === membership.groupId))
    .filter(Boolean)
    .map((group) => [group.id, group])).values());
  const groupNames = activeGroups.map((group) => group.name);
  const groupList = document.getElementById("athlete-detail-groups");
  if (groupList) {
    groupList.replaceChildren();
    for (const group of activeGroups) {
      const row = document.createElement("span");
      row.textContent = group.name;
      if (masterdataCanEditPerson("athlete",athlete) && masterdataCanEditGroup(group.id)) {
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "button button--secondary masterdata-row__action";
        remove.textContent = "×";
        remove.setAttribute("aria-label", group.name + " entfernen");
        remove.disabled = masterdataLoading;
        remove.addEventListener("click", async () => {
          if (!masterdataCanEditPerson("athlete",athlete) || !masterdataCanEditGroup(group.id) || masterdataLoading || selectedMasterdataAthlete()?.id !== athlete.id) return;
          if (!window.confirm("Gruppenzuordnung " + group.name + " beenden? Bisherige Trainingsdaten bleiben erhalten.")) return;
          remove.disabled = true;
          try {
            await submitMasterdataForm("/api/modules/athletes/masterdata/athlete-group-memberships/end", {
              athleteId: athlete.id, groupId: group.id,
            }, null);
          } finally {
            if (remove.isConnected) remove.disabled = !masterdataCanEditPerson("athlete",athlete) || !masterdataCanEditGroup(group.id);
          }
        });
        row.append(remove);
      }
      groupList.append(row);
    }
  }

  if (elements.athleteOverlayTitle) {
    elements.athleteOverlayTitle.textContent =
      String(athlete.firstName || "") + " " + String(athlete.lastName || "");
  }
  if (elements.athleteOverlayMeta) {
    elements.athleteOverlayMeta.textContent = [
      athlete.birthYear === null || athlete.birthYear === undefined
        ? "Jahrgang nicht erfasst"
        : "Jahrgang " + String(athlete.birthYear),
      groupNames.length ? groupNames.join(", ") : "keine aktive Gruppe",
      athlete.isActive === false ? "inaktiv" : null,
    ].filter(Boolean).join(" · ");
  }
  if (elements.athleteDetailNotes) {
    const notes = String(athlete.notes || "").trim();
    elements.athleteDetailNotes.textContent = notes;
    elements.athleteDetailNotes.hidden = notes.length === 0;
  }

  const editable = masterdataCanEditPerson("athlete",athlete);
  for (const control of [
    elements.athleteDetailEdit,
    elements.athleteDetailContactNew,
    elements.athleteDetailGroupNew,
  ]) {
    if (control) control.disabled = !editable || (control===elements.athleteDetailGroupNew&&typeof masterdataDelegatedEdit!=="undefined"&&masterdataDelegatedEdit);
  }
  if (elements.athleteDetailUser) elements.athleteDetailUser.disabled = !masterdataCanEdit || athlete.isActive === false;
  if (elements.athleteDetailDeactivate) {
    elements.athleteDetailDeactivate.hidden = athlete.isActive === false || !masterdataCanEdit;
    elements.athleteDetailDeactivate.disabled = !masterdataCanEdit || athlete.isActive === false;
  }

  if (elements.athleteDetailReactivate) {
    elements.athleteDetailReactivate.hidden = athlete.isActive !== false || !masterdataCanEdit;
    elements.athleteDetailReactivate.disabled = !masterdataCanEdit || masterdataLoading;
    elements.athleteDetailReactivate.title =
      "Athlet wieder aktivieren; Gruppenzuordnungen anschließend neu vergeben";
  }
  renderMasterdataAthleteContacts(snapshot, athlete.id);
  if (elements.athleteContactAthlete) {
    elements.athleteContactAthlete.value = athlete.id;
  }
  if (elements.athleteGroupAthlete) {
    elements.athleteGroupAthlete.value = athlete.id;
  }
}

function openNewMasterdataAthleteContact() {
  const athlete = selectedMasterdataAthlete();
  if (!masterdataCanEditPerson("athlete",athlete)) return;
  masterdataContactEdit = null;
  elements.athleteContactForm?.reset();
  if (elements.athleteContactPriority) elements.athleteContactPriority.value = "1";
  if (elements.athleteContactEmergency) elements.athleteContactEmergency.checked = true;
  if (elements.athleteContactAthlete) {
    elements.athleteContactAthlete.value = athlete.id;
    elements.athleteContactAthlete.disabled = false;
  }
  if (elements.athleteContactFormTitle) {
    elements.athleteContactFormTitle.textContent = "Kontakt anlegen";
  }
  if (elements.athleteContactSubmitButton) {
    elements.athleteContactSubmitButton.textContent = "Kontakt anlegen";
  }
  showMasterdataAthleteOverlayMode("contact");
  elements.athleteContactName?.focus();
}

function athleteGroupAssignmentMessageElement() {
  const form = elements.athleteGroupForm;
  if (!form) return elements.masterdataMessage;
  let message = form.querySelector("#athlete-group-message");
  if (!message) {
    message = document.createElement("p");
    message.id = "athlete-group-message";
    message.className = "message message--error";
    message.setAttribute("role", "alert");
    message.hidden = true;
    form.insertBefore(message, form.querySelector(".masterdata-form-actions"));
  }
  return message;
}

function athleteGroupAssignmentDateHint(body) {
  const started = body?.startedOn || "";
  const overlaps = (masterdataSnapshot?.athleteGroupMemberships || []).filter(
    (m) => m.athleteId === body?.athleteId && m.groupId === body?.groupId &&
      (m.endedOn == null || m.endedOn >= started),
  );
  if (overlaps.some((m) => m.endedOn == null)) {
    return "Für diese Gruppe besteht bereits eine laufende oder zukünftige Zuordnung. Bitte prüfe die vorhandene Zuordnung.";
  }
  const lastEnd = overlaps.map((m) => m.endedOn).sort().at(-1);
  if (lastEnd) {
    const next = new Date(lastEnd + "T00:00:00Z");
    if (Number.isFinite(next.getTime())) {
      next.setUTCDate(next.getUTCDate() + 1);
      const format = (value) => value.split("-").reverse().join(".");
      return "Die Zuordnung überschneidet sich mit einer bisherigen Zuordnung derselben Gruppe (gültig bis einschließlich " +
        format(lastEnd) + "). Wähle als neues Beginndatum frühestens den " +
        format(next.toISOString().slice(0, 10)) + ".";
    }
  }
  return "Die Gruppenzuordnung wurde abgelehnt. Bitte prüfe Trainingsgruppe, Beginndatum und bestehende Zuordnungen.";
}

function openNewMasterdataAthleteGroup() {
  if(typeof masterdataDelegatedEdit!=="undefined"&&masterdataDelegatedEdit)return;
  const athlete = selectedMasterdataAthlete();
  if (!masterdataCanEditPerson("athlete",athlete)) return;
  elements.athleteGroupForm?.reset();
  showMessage(athleteGroupAssignmentMessageElement(), "");
  renderMasterdataAssignmentOptions(masterdataSnapshot);
  if (elements.athleteGroupAthlete) {
    elements.athleteGroupAthlete.value = athlete.id;
  }
  if (elements.athleteGroupStartedOn) {
    elements.athleteGroupStartedOn.value = localDateValue(new Date());
  }
  showMasterdataAthleteOverlayMode("group");
}

function openMasterdataAthleteUser() {
  const athlete = selectedMasterdataAthlete();
  if (!athlete || !masterdataCanEdit || athlete.isActive === false) return;
  elements.athleteUserForm?.reset();
  showMessage(elements.athleteUserMessage, "");
  showMessage(elements.athleteUserSuccess, "");
  if (elements.athleteUserDisplayName) {
    elements.athleteUserDisplayName.value =
      String(athlete.firstName || "") + " " + String(athlete.lastName || "");
  }
  showMasterdataAthleteOverlayMode("user");
  elements.athleteUserUsername?.focus();
}

async function createAthleteUser(event) {
  event.preventDefault();
  const athlete = selectedMasterdataAthlete();
  if (!athlete || !masterdataCanEdit || athlete.isActive === false) return;

  const username = elements.athleteUserUsername?.value.trim() || "";
  const displayName = elements.athleteUserDisplayName?.value.trim() || "";
  const contactEmail = elements.athleteUserEmail?.value.trim() || "";
  const temporaryPassword = elements.athleteUserPassword?.value || "";

  showMessage(elements.athleteUserMessage, "");
  showMessage(elements.athleteUserSuccess, "");

  try {
    await requestJson("/api/admin/athlete-users", {
      method: "POST",
      body: JSON.stringify({
        username,
        displayName,
        temporaryPassword,
        athleteId: athlete.id,
        ...(contactEmail ? { contactEmail } : {}),
      }),
    });
    elements.athleteUserForm?.reset();
    if (elements.athleteUserDisplayName) {
      elements.athleteUserDisplayName.value =
        String(athlete.firstName || "") + " " + String(athlete.lastName || "");
    }
    showMessage(
      elements.athleteUserSuccess,
      "Athleten-Benutzer wurde angelegt. Beim ersten Login ist ein Passwortwechsel erforderlich.",
    );
  } catch (error) {
    showMessage(
      elements.athleteUserMessage,
      error?.status === 403
        ? "Athleten-Benutzer können nur von Administratoren angelegt werden."
        : error?.status === 404
          ? "Der ausgewählte Athlet ist nicht mehr verfügbar."
          : error?.status === 409
            ? "Benutzername oder Athlet ist bereits mit einem aktiven Benutzer verknüpft."
            : error?.status === 400
              ? "Bitte Benutzername, Passwort und Eingaben prüfen."
              : "Der Athleten-Benutzer konnte nicht angelegt werden.",
    );
  }
}

function beginMasterdataEdit(action) {
  const type = action?.type;
  const id = typeof action?.id === "string" ? action.id : "";
  const item = action?.item;
  if (!["athlete", "trainer", "group"].includes(type) || !id || !item) return;
  if (type === "group" ? !masterdataCanEdit : !masterdataCanEditPerson(type,item)) return;

  cancelMasterdataEdit();
  masterdataEdit = { type, id };

  if (type === "athlete") {
    showMasterdataTab("athletes");
    if (elements.athleteFirstName) elements.athleteFirstName.value = String(item.firstName || "");
    if (elements.athleteLastName) elements.athleteLastName.value = String(item.lastName || "");
    if (elements.athleteBirthYear) {
      elements.athleteBirthYear.value =
        item.birthYear === null || item.birthYear === undefined ? "" : String(item.birthYear);
    }
    if (elements.athleteNotes) elements.athleteNotes.value = String(item.notes || "");
    masterdataAthleteOverlayId = id;
    showMasterdataAthleteOverlayMode("athlete");
  } else if (type === "trainer") {
    showMasterdataTab("trainers");
    if (elements.trainerFirstName) elements.trainerFirstName.value = String(item.firstName || "");
    if (elements.trainerLastName) elements.trainerLastName.value = String(item.lastName || "");
    if (elements.trainerPhone) elements.trainerPhone.value = String(item.phone || "");
    if (elements.trainerEmail) elements.trainerEmail.value = String(item.email || "");
    if (elements.trainerNotes) elements.trainerNotes.value = String(item.notes || "");
    masterdataTrainerOverlayId = id;
    showMasterdataTrainerOverlayMode("trainer");
  } else {
    showMasterdataTab("groups");
    if (elements.groupName) elements.groupName.value = String(item.name || "");
    if (elements.groupShortName) elements.groupShortName.value = String(item.shortName || "");
    if (elements.groupDescription) elements.groupDescription.value = String(item.description || "");
    if (elements.groupAttendanceMode) {
      elements.groupAttendanceMode.value =
        item.attendanceMode === "self_registration"
          ? "self_registration"
          : "trainer_roll_call";
    }
    if (elements.groupSortOrder) elements.groupSortOrder.value = String(item.sortOrder ?? 100);
    masterdataGroupOverlayId = id;
    showMasterdataGroupOverlayMode("group");
  }

  refreshMasterdataEditMode();
}

function cancelMasterdataEdit() {
  const previousType = masterdataEdit?.type;
  masterdataEdit = null;
  if (previousType === "athlete") {
    elements.athleteForm?.reset();
    if (masterdataAthleteOverlayId) showMasterdataAthleteOverlayMode("detail");
  }
  if (previousType === "trainer") {
    elements.trainerForm?.reset();
    if (masterdataTrainerOverlayId) showMasterdataTrainerOverlayMode("detail");
  }
  if (previousType === "group") {
    elements.groupForm?.reset();
    if (elements.groupAttendanceMode) {
      elements.groupAttendanceMode.value = "trainer_roll_call";
    }
    if (elements.groupSortOrder) elements.groupSortOrder.value = "100";
    if (masterdataGroupOverlayId) showMasterdataGroupOverlayMode("detail");
  }
  refreshMasterdataEditMode();
}

function refreshMasterdataEditMode() {
  const athleteEditing = masterdataEdit?.type === "athlete";
  const trainerEditing = masterdataEdit?.type === "trainer";
  const groupEditing = masterdataEdit?.type === "group";

  if (elements.athleteCreateExtras) {
    elements.athleteCreateExtras.hidden = athleteEditing;
    elements.athleteCreateExtras.disabled = athleteEditing;
  }
  if (elements.athleteFormTitle) {
    elements.athleteFormTitle.textContent = athleteEditing ? "Athlet bearbeiten" : "Athlet anlegen";
  }
  if (elements.athleteSubmitButton) {
    elements.athleteSubmitButton.textContent = athleteEditing ? "Änderungen speichern" : "Athlet anlegen";
  }
  if (elements.athleteEditCancel) {
    elements.athleteEditCancel.hidden = masterdataAthleteOverlayMode !== "athlete";
  }

  const needsTrainerGroup = !masterdataCanEdit && masterdataCanCreatePerson() && !trainerEditing;
  if (elements.trainerCreateGroupField) elements.trainerCreateGroupField.hidden = !needsTrainerGroup;
  if (elements.trainerCreateGroup) {
    elements.trainerCreateGroup.required = needsTrainerGroup;
    elements.trainerCreateGroup.disabled = !needsTrainerGroup;
    if (needsTrainerGroup && masterdataSnapshot) replaceSelectOptions(elements.trainerCreateGroup,masterdataSnapshot.trainingGroups.filter(g=>g.isActive!==false && masterdataCanEditGroup(g.id)),"Gruppe auswählen",g=>g.id,g=>g.name);
  }
  if (elements.trainerFormTitle) {
    elements.trainerFormTitle.textContent = trainerEditing ? "Trainer bearbeiten" : "Trainer anlegen";
  }
  if (elements.trainerSubmitButton) {
    elements.trainerSubmitButton.textContent = trainerEditing ? "Änderungen speichern" : "Trainer anlegen";
  }
  if (elements.trainerEditCancel) elements.trainerEditCancel.hidden = masterdataTrainerOverlayMode !== "trainer";

  if (elements.groupFormTitle) {
    elements.groupFormTitle.textContent = groupEditing ? "Trainingsgruppe bearbeiten" : "Trainingsgruppe anlegen";
  }
  if (elements.groupSubmitButton) {
    elements.groupSubmitButton.textContent = groupEditing ? "Änderungen speichern" : "Gruppe anlegen";
  }
  if (elements.groupEditCancel) elements.groupEditCancel.hidden = masterdataGroupOverlayMode !== "group";
}

function renderMasterdataAssignmentOptions(snapshot) {
  replaceSelectOptions(
    elements.athleteGroupAthlete,
    snapshot.athletes.filter((item) => item?.isActive !== false),
    "Athlet auswählen",
    (item) => String(item?.id || ""),
    (item) => String(item?.lastName || "") + ", " + String(item?.firstName || ""),
  );
  replaceSelectOptions(
    elements.athleteContactAthlete,
    snapshot.athletes.filter((item) => item?.isActive !== false),
    "Athlet auswählen",
    (item) => String(item?.id || ""),
    (item) => String(item?.lastName || "") + ", " + String(item?.firstName || ""),
  );
  replaceSelectOptions(
    elements.trainerGroupTrainer,
    snapshot.trainers.filter((item) => item?.isActive !== false),
    "Trainer auswählen",
    (item) => String(item?.id || ""),
    (item) => String(item?.lastName || "") + ", " + String(item?.firstName || ""),
  );
  const activeGroups = snapshot.trainingGroups.filter((item) => item?.isActive !== false && masterdataCanEditGroup(item.id));
  for (const select of [elements.athleteGroupGroup, elements.trainerGroupGroup]) {
    const assigned = select === elements.athleteGroupGroup && masterdataAthleteOverlayId
      ? new Set((snapshot.athleteGroupMemberships || [])
        .filter((m) => m.athleteId === masterdataAthleteOverlayId && m.endedOn == null)
        .map((m) => m.groupId))
      : new Set();
    replaceSelectOptions(
      select,
      activeGroups.filter((group) => !assigned.has(group.id)),
      "Gruppe auswählen",
      (item) => String(item?.id || ""),
      (item) => String(item?.name || ""),
    );
  }
  if (elements.athleteGroupStartedOn && !elements.athleteGroupStartedOn.value) {
    elements.athleteGroupStartedOn.value = localDateValue(new Date());
  }
}

function replaceSelectOptions(select, items, placeholder, valueOf, labelOf) {
  if (!select) return;
  const previous = select.value;
  select.replaceChildren();
  const empty = document.createElement("option");
  empty.value = "";
  empty.textContent = placeholder;
  select.append(empty);
  for (const item of items) {
    const value = valueOf(item);
    if (!value) continue;
    const option = document.createElement("option");
    option.value = value;
    option.textContent = labelOf(item);
    select.append(option);
  }
  if ([...select.options].some((option) => option.value === previous)) {
    select.value = previous;
  }
}

function localDateValue(date) {
  const year = String(date.getFullYear());
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return year + "-" + month + "-" + day;
}

let masterdataQuickCreateSaving = false;

function readMasterdataNewAthleteContacts() {
  const rows = [...(elements.athleteCreateContacts?.children ?? [])];
  return rows.map((row, index) => {
    const value = (field) => row.querySelector(
      '[data-athlete-new-contact="' + field + '"]',
    )?.value?.trim() ?? "";
    return {
      contactName: value("contactName"),
      relationship: emptyToNull(value("relationship")),
      phone: value("phone"),
      notes: emptyToNull(value("notes")),
      isEmergency: row.querySelector(
        '[data-athlete-new-contact="isEmergency"]',
      )?.checked === true,
      priority: index + 1,
    };
  });
}

async function createMasterdataAthlete(event) {
  event.preventDefault();
  const editId = masterdataEdit?.type === "athlete" ? masterdataEdit.id : null;
  if (masterdataQuickCreateSaving || !masterdataReady || (editId ? !masterdataCanEditPerson("athlete",masterdataSnapshot?.athletes.find(a=>a.id===editId)) : !masterdataCanCreatePerson())) return;
  const birthYearRaw = elements.athleteBirthYear?.value.trim() || "";
  const athleteInput = {
    firstName: elements.athleteFirstName?.value ?? "",
    lastName: elements.athleteLastName?.value ?? "",
    ...(editId ? { birthYear: birthYearRaw === "" ? null : Number(birthYearRaw) } :
      birthYearRaw === "" ? {} : { birthYear: Number(birthYearRaw) }),
    notes: emptyToNull(elements.athleteNotes?.value),
  };
  if (editId) {
    const saved = await submitMasterdataForm(
      "/api/modules/athletes/masterdata/athletes/" +
        encodeURIComponent(editId) + "/update",
      athleteInput,
      elements.athleteForm,
    );
    if (saved) cancelMasterdataEdit();
    return;
  }

  const context = masterdataAthleteCreateContext;
  const youthSource = ["u12", "u14", "kids"].includes(context?.source);
  const groupId = youthSource ? context.groupId :
    (elements.athleteCreateGroup?.value || "");
  const startedOn = youthSource ? context.startedOn :
    (elements.athleteCreateStartedOn?.value || "");
  if (!masterdataCanEdit && !masterdataCanEditGroup(groupId)) {
    showMessage(elements.athleteCreateMessage,"Bitte eine eigene Trainingsgruppe wählen."); return;
  }
  const contacts = readMasterdataNewAthleteContacts();
  if (groupId && (!masterdataSnapshot?.trainingGroups.some(
      (group) => group.id === groupId && group.isActive !== false,
    ) || !/^\\d{4}-\\d{2}-\\d{2}$/.test(startedOn))) {
    showMessage(elements.athleteCreateMessage,
      "Bitte eine gültige aktive Trainingsgruppe und ein Startdatum wählen.");
    return;
  }
  const generation = masterdataSessionGeneration;
  masterdataQuickCreateSaving = true;
  setMasterdataFormsDisabled(true);
  showMessage(elements.athleteCreateMessage, "");
  showMessage(elements.masterdataSuccess, "");
  try {
    const result = await requestJson(
      "/api/modules/athletes/masterdata/athletes/create-complete",
      {
        method: "POST",
        body: JSON.stringify({
          ...athleteInput,
          groupId: groupId || null,
          startedOn: groupId ? startedOn : null,
          contacts,
        }),
      },
    );
    if (generation !== masterdataSessionGeneration) return;
    // The backend commits athlete, contacts, and group in one transaction.
    // Refresh failure must not prompt a second create (duplicate risk).
    const createdId = result?.athlete?.id;
    closeMasterdataAthleteOverlay();
    const refreshed = await refreshMasterdataAfterMutation();
    if (generation !== masterdataSessionGeneration) return;
    if (youthSource) {
      if (context.source === "u14") {
        u14Snapshot = null; u14Present = new Map(); u14DirtyDates.clear();
        await loadU14Attendance();
      } else if (context.source === "kids") {
        kidsSnapshot = null; kidsPresent = new Map(); kidsDirtyDates.clear();
        await loadKidsAttendance();
      } else {
        u12Snapshot = null; u12Present = new Map(); u12DirtyDates.clear();
        await loadU12Attendance();
      }
      if (generation !== masterdataSessionGeneration) return;
      const targetUi = context.source === "u14" ? u14Ui :
        context.source === "kids" ? kidsUi : u12Ui;
      showMessage(targetUi.success, refreshed
        ? "Neues Kind angelegt und der Trainingsgruppe zugeordnet."
        : "Kind und Gruppenzuordnung angelegt. Stammdaten konnten nicht neu geladen werden.");
    } else if (refreshed && createdId) {
      showMasterdataTab("athletes");
      openMasterdataAthleteOverlay(createdId);
      showMessage(elements.masterdataSuccess,
        "Athlet, Gruppenzuordnung und Kontakte wurden gemeinsam gespeichert.");
    } else {
      showMessage(elements.masterdataSuccess,
        "Athlet wurde angelegt. Stammdaten bitte erneut laden.");
    }
  } catch (error) {
    if (generation !== masterdataSessionGeneration) return;
    showMessage(elements.athleteCreateMessage,
      error?.status === 403
        ? "Du darfst Athleten nicht anlegen."
        : error?.status === 400
          ? "Bitte Namen, Jahrgang, Gruppenzuordnung und Kontakte prüfen."
          : "Athlet konnte nicht gespeichert werden. Keine Teilanlage übernommen.");
  } finally {
    masterdataQuickCreateSaving = false;
    setMasterdataFormsDisabled(false);
    if (["u12", "u14", "kids"].includes(masterdataAthleteCreateContext?.source)) {
      if (elements.athleteCreateGroup) elements.athleteCreateGroup.disabled = true;
      if (elements.athleteCreateStartedOn) elements.athleteCreateStartedOn.disabled = true;
    }
    if (elements.athleteCreateExtras?.hidden) elements.athleteCreateExtras.disabled = true;
  }
}

async function createMasterdataTrainer(event) {
  event.preventDefault();
  const editId = masterdataEdit?.type === "trainer" ? masterdataEdit.id : null;
  if (!masterdataCanCreatePerson()) return;
  const groupId = elements.trainerCreateGroup?.value || "";
  if (!editId && !masterdataCanEdit && !masterdataCanEditGroup(groupId)) {showMessage(elements.masterdataMessage,"Bitte eine eigene Trainingsgruppe wählen.");return;}
  const saved = await submitMasterdataForm(
    editId
      ? "/api/modules/athletes/masterdata/trainers/" + encodeURIComponent(editId) + "/update"
      : "/api/modules/athletes/masterdata/trainers",
    {
      firstName: elements.trainerFirstName?.value ?? "",
      lastName: elements.trainerLastName?.value ?? "",
      phone: emptyToNull(elements.trainerPhone?.value),
      email: emptyToNull(elements.trainerEmail?.value),
      notes: emptyToNull(elements.trainerNotes?.value),
      ...(!editId && !masterdataCanEdit ? {groupId} : {}),
    },
    elements.trainerForm,
  );
  if (saved) {
    if (editId) cancelMasterdataEdit();
    else closeMasterdataTrainerOverlay();
  }
}

async function createMasterdataGroup(event) {
  event.preventDefault();
  const sortOrderRaw = elements.groupSortOrder?.value.trim() || "100";
  const editId = masterdataEdit?.type === "group" ? masterdataEdit.id : null;
  const saved = await submitMasterdataForm(
    editId
      ? "/api/modules/athletes/masterdata/training-groups/" + encodeURIComponent(editId) + "/update"
      : "/api/modules/athletes/masterdata/training-groups",
    {
      name: elements.groupName?.value ?? "",
      shortName: emptyToNull(elements.groupShortName?.value),
      description: emptyToNull(elements.groupDescription?.value),
      attendanceMode:
        elements.groupAttendanceMode?.value === "self_registration"
          ? "self_registration"
          : "trainer_roll_call",
      sortOrder: Number(sortOrderRaw),
    },
    elements.groupForm,
  );
  if (saved) {
    if (editId) cancelMasterdataEdit();
    else closeMasterdataGroupOverlay();
  }
}

async function createAthleteGroupMembership(event) {
  event.preventDefault();
  const athleteId =
    masterdataAthleteOverlayId ||
    elements.athleteGroupAthlete?.value ||
    "";
  const groupId = elements.athleteGroupGroup?.value ?? "";
  if ((masterdataSnapshot?.athleteGroupMemberships || []).some(
      (m) => m.athleteId === athleteId && m.groupId === groupId && m.endedOn == null)) {
    showMessage(athleteGroupAssignmentMessageElement(), "Diese Gruppe ist dem Athleten bereits zugeordnet.");
    return;
  }
  const saved = await submitMasterdataForm(
    "/api/modules/athletes/masterdata/athlete-group-memberships",
    {
      athleteId,
      groupId,
      startedOn: elements.athleteGroupStartedOn?.value ?? "",
    },
    elements.athleteGroupForm,
  );
  if (saved && athleteId) {
    masterdataAthleteOverlayId = athleteId;
    showMasterdataAthleteOverlayMode("detail");
  }
}

async function createTrainerGroupMembership(event) {
  event.preventDefault();
  const trainerId =
    masterdataTrainerOverlayId ||
    elements.trainerGroupTrainer?.value ||
    "";
  const saved = await submitMasterdataForm(
    "/api/modules/athletes/masterdata/trainer-group-memberships",
    {
      trainerId,
      groupId: elements.trainerGroupGroup?.value ?? "",
    },
    elements.trainerGroupForm,
  );
  if (saved && trainerId) {
    masterdataTrainerOverlayId = trainerId;
    showMasterdataTrainerOverlayMode("detail");
  }
}

async function reactivateMasterdataEntity(action) {
  if (!masterdataReady || masterdataLoading || !masterdataCanEdit) return;
  const type = action?.type === "athlete" ? "athletes" : action?.type === "trainer" ? "trainers" : null;
  const id = typeof action?.id === "string" ? action.id : "";
  if (!type || !id) return;
  if (!window.confirm("Datensatz wieder aktivieren? Frühere Gruppenzuordnungen werden nicht automatisch wiederhergestellt.")) return;
  setMasterdataFormsDisabled(true);
  showMessage(elements.masterdataMessage, "");
  try {
    await requestJson(
      "/api/modules/athletes/masterdata/" + type + "/" + encodeURIComponent(id) + "/reactivate",
      { method: "POST" },
    );
    await refreshMasterdataAfterMutation();
  } catch (error) {
    showMessage(elements.masterdataMessage,
      error?.status === 403
        ? "Du darfst Stammdaten ansehen, aber nicht bearbeiten."
        : error?.status === 404
          ? "Der Datensatz wurde nicht gefunden oder ist bereits aktiv."
          : "Der Datensatz konnte nicht wieder aktiviert werden.");
  } finally {
    setMasterdataFormsDisabled(false);
  }
}

async function deactivateMasterdataEntity(action) {
  if (!masterdataReady || masterdataLoading) return;
  const type = action?.type === "athlete" ? "athletes" : action?.type === "trainer" ? "trainers" : null;
  const id = typeof action?.id === "string" ? action.id : "";
  if (type === null || !id) return;
  const label = type === "athletes" ? "diesen Athleten" : "diesen Trainer";
  if (!window.confirm("Möchtest du " + label + " wirklich deaktivieren?")) return;
  setMasterdataFormsDisabled(true);
  showMessage(elements.masterdataMessage, "");
  try {
    await requestJson(
      "/api/modules/athletes/masterdata/" + type + "/" + encodeURIComponent(id) + "/deactivate",
      { method: "POST" },
    );
    await refreshMasterdataAfterMutation();
  } catch (error) {
    showMessage(
      elements.masterdataMessage,
      error?.status === 403
        ? "Du darfst Stammdaten ansehen, aber nicht bearbeiten."
        : error?.status === 404
          ? "Der Stammdatensatz ist nicht mehr aktiv oder wurde nicht gefunden."
          : "Der Stammdatensatz konnte nicht deaktiviert werden.",
    );
  } finally {
    setMasterdataFormsDisabled(false);
  }
}

function setMasterdataSaveState(state, label) {
  const element = document.querySelector("#masterdata-save-state");
  if (!element) return;
  element.hidden = false;
  element.dataset.state = state;
  element.textContent = label;
}

for (const form of document.querySelectorAll(".masterdata-form")) {
  for (const eventName of ["input", "change"]) {
    form.addEventListener(eventName, () => {
      const current = document.querySelector("#masterdata-save-state");
      if (current?.dataset.state === "saving") return;
      setMasterdataSaveState("dirty", "Ungespeichert – manuell speichern");
    });
  }
}

async function submitMasterdataForm(path, body, form) {
  const groupAssignment = path === "/api/modules/athletes/masterdata/athlete-group-memberships";
  const errorTarget = groupAssignment ? athleteGroupAssignmentMessageElement() : elements.masterdataMessage;
  if (!masterdataReady || masterdataLoading) {
    if (groupAssignment) showMessage(errorTarget, "Stammdaten werden noch geladen. Bitte versuche es erneut.");
    return false;
  }
  setMasterdataFormsDisabled(true);
  setMasterdataSaveState("saving", "Speichert …");
  showMessage(elements.masterdataMessage, "");
  if (groupAssignment) showMessage(errorTarget, "");
  showMessage(elements.masterdataSuccess, "");
  try {
    try {
      await requestJson(path, {
        method: "POST",
        body: JSON.stringify(body),
      });
    } catch (error) {
      setMasterdataSaveState("error",
        error?.status === 400 ? "Eingaben prüfen" : "Speicherstand prüfen");
      showMessage(
        errorTarget,
        error?.status === 403
          ? "Du darfst Stammdaten ansehen, aber nicht bearbeiten."
          : error?.status === 400
            ? (groupAssignment ? athleteGroupAssignmentDateHint(body) : "Bitte prüfe die eingegebenen Stammdaten.")
            : "Die Stammdaten konnten nicht gespeichert werden.",
      );
      return false;
    }

    setMasterdataSaveState("saved", "Gespeichert");
    form?.reset();
    if (form === elements.groupForm) {
      if (elements.groupAttendanceMode) {
        elements.groupAttendanceMode.value = "trainer_roll_call";
      }
      if (elements.groupSortOrder) {
        elements.groupSortOrder.value = "100";
      }
    }
    if (form === elements.athleteGroupForm && elements.athleteGroupStartedOn) {
      elements.athleteGroupStartedOn.value = localDateValue(new Date());
    }
    const refreshed = await refreshMasterdataAfterMutation();
    if (refreshed) {
      showMessage(elements.masterdataSuccess, "Stammdaten wurden gespeichert.");
    } else {
      showMessage(elements.masterdataMessage, "");
      showMessage(
        elements.masterdataSuccess,
        "Stammdaten wurden gespeichert. Die aktualisierte Liste konnte nicht geladen werden; bitte die Ansicht neu öffnen.",
      );
    }
    return true;
  } finally {
    setMasterdataFormsDisabled(false);
  }
}

function setMasterdataFormsDisabled(disabled) {
  for (const control of document.querySelectorAll(".masterdata-form input, .masterdata-form select, .masterdata-form button, .masterdata-row__action")) {
    control.disabled = disabled;
  }
  setTrainerIdentityControlsDisabled(disabled || trainerIdentityLoading);
}

function emptyToNull(value) {
  const normalized = typeof value === "string" ? value.trim() : "";
  return normalized.length === 0 ? null : normalized;
}

`;
