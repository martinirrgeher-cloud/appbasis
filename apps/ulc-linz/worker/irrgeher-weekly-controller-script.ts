/**
 * B07: Controller extracted from worker/ui.ts without altering its runtime JS.
 * The app still concatenates this script into the same shared scope, so
 * existing state, CAS/autosave and event handlers keep their exact behavior.
 * Do not turn this into an independently loaded script without a scope audit.
 */
export const ULC_IRG_WEEKLY_CONTROLLER_SCRIPT = `async function bootstrapKindertraining() {
  const generation = attendanceSessionGeneration;
  kindertrainingReady = false;
  kindertrainingWriteAllowed = true;
  clearKindertrainingWeekAutosave();
  kindertrainingGroups = [];
  kindertrainingSnapshot = null;
  kindertrainingWeekStart = localWeekStart(new Date());
  kindertrainingWeekSnapshots = [];
  kindertrainingWeekCalendarDates = [];
  kindertrainingWeekCalendarLoadError = false;
  kindertrainingWeekDirtyDates = new Set();
  kindertrainingWeekExpandedDates = new Set();
  kindertrainingLoadedGroupId = "";
  kindertrainingMatrixOpen = false;
  refreshAppAvailability();
  showMessage(elements.kindertrainingMessage, "");
  showMessage(elements.kindertrainingSuccess, "");
  renderKindertrainingWeekLabel();
  renderKindertrainingWeek();

  try {
    const payload = await requestJson("/api/modules/kindertraining");
    if (generation !== attendanceSessionGeneration) return;
    const groups = payload?.trainingGroups;
    kindertrainingReady =
      payload?.module?.moduleId === "kindertraining" &&
      payload?.access?.view === true &&
      Array.isArray(groups);
    kindertrainingWriteAllowed = payload?.access?.edit !== false;
    if (!kindertrainingReady) throw new Error("INVALID_KINDERTRAINING_CONTRACT");

    kindertrainingGroups = groups
      .filter(
        (group) =>
          typeof group?.id === "string" &&
          group.id.length > 0 &&
          typeof group?.name === "string" &&
          group.name.length > 0 &&
          (group.shortName === null || typeof group.shortName === "string") &&
          ["trainer_roll_call", "self_registration"].includes(
            group.attendanceMode,
          ),
      )
      .map((group) => ({
        id: group.id,
        name: group.name,
        shortName: group.shortName,
        attendanceMode: group.attendanceMode,
      }));
    if (kindertrainingGroups.length !== groups.length) {
      throw new Error("INVALID_KINDERTRAINING_GROUPS");
    }
    renderKindertrainingGroups();
    if (kindertrainingGroups.length === 0) {
      showMessage(
        elements.kindertrainingMessage,
        "Für die Anwesenheit ist noch keine aktive Trainingsgruppe angelegt.",
      );
    } else if (elements.kindertrainingGroup?.value &&
        document.querySelector("[data-app-section='kindertraining']:not([hidden])")) {
      // ANW-01: at login, read module access only. Fetch the full week
      // on actual attendance entry, never speculatively on the home page.
      await loadKindertrainingWeek();
    }
  } catch (error) {
    if (generation !== attendanceSessionGeneration) return;
    kindertrainingReady = false;
    kindertrainingGroups = [];
    renderKindertrainingGroups();
    renderKindertrainingWeek();
    showMessage(
      elements.kindertrainingMessage,
      error?.status === 403
        ? "Für Anwesenheit fehlt die Berechtigung."
        : "Anwesenheit ist derzeit nicht verfügbar.",
    );
  }
  if (generation === attendanceSessionGeneration) {
    refreshAppAvailability();
  }
}

function renderKindertrainingWeekLabel() {
  if (!elements.kindertrainingWeekLabel) return;
  const start = kindertrainingWeekStart || localWeekStart(new Date());
  const end = shiftIsoDate(start, 6);
  elements.kindertrainingWeekLabel.textContent =
    germanDate(start) + " – " + germanDate(end);
}

function withKindertrainingWeekDraft(snapshot) {
  return {
    ...snapshot,
    draftState: snapshot.session?.state || "scheduled",
    draftNote: snapshot.session?.note || "",
  };
}

function kindertrainingRegistrationLabel(intention) {
  return {
    unknown: "Offen",
    attending: "Kommt",
    not_attending: "Abgesagt",
    maybe: "Vielleicht",
  }[intention] || "Offen";
}

function kindertrainingAttendanceLabel(status) {
  return {
    open: "Noch offen",
    present: "Da",
    excused: "Entschuldigt",
    absent: "Fehlt",
  }[status] || "Noch offen";
}

function kindertrainingWeekCounts(snapshot) {
  const registration = { unknown: 0, attending: 0, not_attending: 0, maybe: 0 };
  const attendance = { open: 0, present: 0, excused: 0, absent: 0 };
  for (const participant of snapshot.participants) {
    if (Object.prototype.hasOwnProperty.call(registration, participant.intention)) {
      registration[participant.intention] += 1;
    }
    if (Object.prototype.hasOwnProperty.call(attendance, participant.status)) {
      attendance[participant.status] += 1;
    }
  }
  return { registration, attendance };
}

function renderKindertrainingRegistrationMatrix() {
  const toggle = elements.kindertrainingMatrixToggle;
  const panel = elements.kindertrainingRegistrationMatrix;
  const scroll = elements.kindertrainingRegistrationMatrixScroll;
  if (!toggle || !panel || !scroll) return;
  const groupId = elements.kindertrainingGroup?.value || "";
  const group = kindertrainingGroups.find((entry) => entry.id === groupId);
  // Use only already authorized, server-filtered attendance snapshots.
  // No separate query exposes other athletes' registration information.
  const available = kindertrainingReady && !kindertrainingLoading &&
    kindertrainingLoadedGroupId === groupId &&
    group?.attendanceMode === "self_registration" &&
    kindertrainingWeekSnapshots.length > 0;
  toggle.hidden = !available;
  toggle.disabled = !available || kindertrainingWeekSaving;
  toggle.setAttribute("aria-expanded", available && kindertrainingMatrixOpen ? "true" : "false");
  toggle.textContent = kindertrainingMatrixOpen && available
    ? "Wochenmatrix schließen" : "Wochenmatrix anzeigen";
  panel.hidden = !available || !kindertrainingMatrixOpen;
  if (panel.hidden) {
    scroll.replaceChildren();
    return;
  }

  const dates = kindertrainingWeekCalendarDates;
  const weekDates = registrationWeekDates(kindertrainingWeekStart || localWeekStart(new Date()));
  const snapshots = new Map(kindertrainingWeekSnapshots.map((day) => [day.sessionDate, day]));
  const people = new Map();
  for (const date of dates) {
    const day = snapshots.get(date);
    if (!day) continue;
    for (const person of day.participants) {
      if (!people.has(person.athleteId)) {
        people.set(person.athleteId, {
          id: person.athleteId,
          name: person.lastName + ", " + person.firstName,
        });
      }
    }
  }
  const roster = [...people.values()].sort((a, b) =>
    a.name.localeCompare(b.name, "de") || a.id.localeCompare(b.id));
  const table = document.createElement("table");
  table.className = "kindertraining-registration-matrix__table";
  const caption = document.createElement("caption");
  caption.textContent = "Voranmeldungen vom " +
    germanDate(weekDates[0]) + " bis " + germanDate(weekDates[6]);
  table.append(caption);

  const head = document.createElement("thead");
  const headings = document.createElement("tr");
  const athleteHeading = document.createElement("th");
  athleteHeading.scope = "col";
  athleteHeading.textContent = "Athlet";
  headings.append(athleteHeading);
  for (const date of dates) {
    const th = document.createElement("th");
    th.scope = "col";
    th.textContent = germanWeekday(date).slice(0, 2) + " " + date.slice(-2);
    th.title = germanWeekday(date) + ", " + germanDate(date);
    headings.append(th);
  }
  head.append(headings);
  table.append(head);

  const body = document.createElement("tbody");
  for (const person of roster) {
    const row = document.createElement("tr");
    const name = document.createElement("th");
    name.scope = "row";
    name.textContent = person.name;
    row.append(name);
    for (const date of dates) {
      const cell = document.createElement("td");
      const day = snapshots.get(date);
      const participant = day?.participants.find((item) => item.athleteId === person.id);
      const cancelled = day?.draftState === "cancelled";
      const intention = participant?.intention;
      const valid = ["attending", "maybe", "not_attending", "unknown"].includes(intention);
      const label = !day || !participant ? "–" : cancelled ? "Entfällt" :
        !valid ? "–" : {
          attending: "Ja", maybe: "?", not_attending: "Nein", unknown: "Offen",
        }[intention];
      if (participant && !cancelled && valid) cell.dataset.intention = intention;
      cell.textContent = label;
      cell.title = person.name + " · " + germanDate(date) + ": " +
        (!day ? "Nicht geladen" : !participant ? "Nicht zugeordnet" :
          cancelled ? "Training abgesagt" : kindertrainingRegistrationLabel(intention));
      row.append(cell);
    }
    body.append(row);
  }
  if (roster.length === 0) {
    const row = document.createElement("tr");
    const empty = document.createElement("td");
    empty.colSpan = dates.length + 1;
    empty.textContent = "Für diese Woche sind keine Teilnehmer geladen.";
    row.append(empty);
    body.append(row);
  }
  table.append(body);

  const foot = document.createElement("tfoot");
  const totals = document.createElement("tr");
  const totalLabel = document.createElement("th");
  totalLabel.scope = "row";
  totalLabel.textContent = "Kommen";
  totals.append(totalLabel);
  for (const date of dates) {
    const cell = document.createElement("td");
    const day = snapshots.get(date);
    cell.textContent = !day ? "–" : day.draftState === "cancelled" ? "Entfällt" :
      String(day.participants.filter((person) => person.intention === "attending").length);
    cell.title = "Zahl der Zusagen am " + germanDate(date);
    totals.append(cell);
  }
  foot.append(totals);
  table.append(foot);
  scroll.replaceChildren(table);
}

function renderKindertrainingWeek() {
  const root = elements.kindertrainingWeek;
  const container = elements.kindertrainingWeekDays;
  if (!root || !container) return;
  container.replaceChildren();
  renderKindertrainingRegistrationMatrix();

  const groupId = elements.kindertrainingGroup?.value || "";
  if (!kindertrainingReady || !groupId) {
    root.hidden = true;
    return;
  }
  root.hidden = false;

  if (kindertrainingLoading) {
    const loading = document.createElement("div");
    loading.className = "card kindertraining-week-empty";
    loading.textContent = "Anwesenheitswoche wird geladen …";
    container.append(loading);
    refreshKindertrainingWeekControls();
    return;
  }

  if (kindertrainingWeekCalendarLoadError ||
      (kindertrainingWeekCalendarDates.length === 0 && kindertrainingWeekFailedDates.size === 0)) {
    const empty = document.createElement("div");
    empty.className = "card kindertraining-week-empty";
    empty.textContent = kindertrainingWeekCalendarLoadError
      ? "Trainingskalender nicht geladen. Bitte „Neu laden“ versuchen."
      : "Für diese Woche sind keine Trainingstage geplant.";
    container.append(empty);
    refreshKindertrainingWeekControls();
    return;
  }

  // Show only calendar-approved dates. Existing test sessions outside the
  // updated schedule are intentionally not shown in the current week view.
  for (const sessionDate of kindertrainingWeekCalendarDates) {
    const snapshot = kindertrainingWeekSnapshots.find(
      (entry) => entry.sessionDate === sessionDate,
    );
    if (!snapshot) {
      const unavailable = document.createElement("div");
      unavailable.className = "card kindertraining-week-day kindertraining-week-day--unavailable";
      const label = document.createElement("strong");
      label.textContent = germanWeekday(sessionDate) + " · " + germanDate(sessionDate);
      const message = document.createElement("small");
      message.textContent = kindertrainingWeekFailedDates.has(sessionDate)
        ? "Nicht geladen – über „Neu laden“ erneut versuchen."
        : "Noch keine Anwesenheitsdaten geladen.";
      unavailable.append(label, message);
      container.append(unavailable);
      continue;
    }
    const expanded = kindertrainingWeekExpandedDates.has(snapshot.sessionDate);
    const counts = kindertrainingWeekCounts(snapshot);
    const day = document.createElement("section");
    day.className = "card kindertraining-week-day";
    day.dataset.sessionDate = snapshot.sessionDate;

    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "kindertraining-day-toggle ab-disclosure-toggle";
    toggle.dataset.kindertrainingDayToggle = snapshot.sessionDate;
    toggle.setAttribute("aria-expanded", expanded ? "true" : "false");
    toggle.disabled = kindertrainingWeekSaving;

    const title = document.createElement("span");
    title.className = "kindertraining-day-title";
    const weekday = document.createElement("strong");
    weekday.textContent = germanWeekday(snapshot.sessionDate);
    const date = document.createElement("small");
    date.textContent = germanDate(snapshot.sessionDate);
    title.append(weekday, date);

    const registrationSummary = document.createElement("span");
    registrationSummary.className = "kindertraining-day-registration-summary";
    registrationSummary.textContent =
      "Voranmeldung: " +
      counts.registration.attending +
      " kommt · " +
      counts.registration.maybe +
      " vielleicht · " +
      counts.registration.not_attending +
      " abgesagt · " +
      counts.registration.unknown +
      " offen";

    toggle.append(title, registrationSummary);
    day.append(toggle);

    if (!expanded) {
      container.append(day);
      continue;
    }

    const details = document.createElement("div");
    details.className = "kindertraining-day-details";

    const attendanceSummary = document.createElement("div");
    attendanceSummary.className = "kindertraining-summary";
    for (const item of [
      ["present", "Da"],
      ["excused", "Entschuldigt"],
      ["absent", "Fehlt"],
      ["open", "Noch offen"],
    ]) {
      const box = document.createElement("div");
      box.className = "kindertraining-summary__item";
      const count = document.createElement("strong");
      count.textContent = String(counts.attendance[item[0]]);
      const label = document.createElement("span");
      label.textContent = item[1];
      box.append(count, label);
      attendanceSummary.append(box);
    }
    details.append(attendanceSummary);

    const sessionControls = document.createElement("div");
    sessionControls.className = "kindertraining-day-session-controls";
    const stateLabel = document.createElement("label");
    stateLabel.textContent = "Training";
    const state = document.createElement("select");
    state.dataset.kindertrainingStateDate = snapshot.sessionDate;
    state.disabled = !kindertrainingWriteAllowed || kindertrainingWeekSaving;
    for (const item of [
      ["scheduled", "Geplant"],
      ["cancelled", "Abgesagt"],
    ]) {
      const option = document.createElement("option");
      option.value = item[0];
      option.textContent = item[1];
      state.append(option);
    }
    state.value = snapshot.draftState || "scheduled";
    stateLabel.append(state);

    const noteLabel = document.createElement("label");
    noteLabel.textContent = "Notiz";
    const note = document.createElement("input");
    note.type = "text";
    note.maxLength = 3000;
    note.placeholder = "Optional";
    note.value = snapshot.draftNote || "";
    note.dataset.kindertrainingNoteDate = snapshot.sessionDate;
    note.disabled = !kindertrainingWriteAllowed || kindertrainingWeekSaving;
    noteLabel.append(note);
    sessionControls.append(stateLabel, noteLabel);
    details.append(sessionControls);

    const bulk = document.createElement("div");
    bulk.className = "kindertraining-bulk-actions";
    for (const item of [
      ["present", "Alle anwesend"],
      ["open", "Alle offen"],
    ]) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "button button--secondary";
      button.dataset.kindertrainingBulkDate = snapshot.sessionDate;
      button.dataset.status = item[0];
      button.textContent = item[1];
      button.disabled = !kindertrainingWriteAllowed || kindertrainingWeekSaving;
      bulk.append(button);
    }
    details.append(bulk);

    const participants = document.createElement("div");
    participants.className = "kindertraining-participants";
    if (snapshot.participants.length === 0) {
      const empty = document.createElement("div");
      empty.className = "kindertraining-empty";
      empty.textContent = "Für diesen Tag sind keine Teilnehmer zugeordnet.";
      participants.append(empty);
    } else {
      for (const participant of snapshot.participants) {
        const row = document.createElement("article");
        row.className = "kindertraining-participant";

        const identity = document.createElement("div");
        identity.className = "kindertraining-participant__identity";
        const name = document.createElement("strong");
        name.textContent = participant.lastName + ", " + participant.firstName;
        const registration = document.createElement("span");
        registration.className = "kindertraining-registration";
        registration.dataset.intention = participant.intention;
        registration.textContent =
          "Voranmeldung: " + kindertrainingRegistrationLabel(participant.intention);
        identity.append(name, registration);
        if (participant.registrationNote) {
          const dayNote = document.createElement("small");
          dayNote.className = "kindertraining-registration-note";
          dayNote.textContent = "Hinweis: " + participant.registrationNote;
          identity.append(dayNote);
        }

        const statuses = document.createElement("div");
        statuses.className = "kindertraining-statuses";
        statuses.setAttribute(
          "aria-label",
          "Anwesenheit für " + participant.firstName + " " + participant.lastName,
        );
        for (const status of ["open", "present", "excused", "absent"]) {
          const button = document.createElement("button");
          button.type = "button";
          button.className = "kindertraining-status";
          button.dataset.kindertrainingDate = snapshot.sessionDate;
          button.dataset.athleteId = participant.athleteId;
          button.dataset.status = status;
          button.setAttribute(
            "aria-pressed",
            participant.status === status ? "true" : "false",
          );
          button.textContent = kindertrainingAttendanceLabel(status);
          button.disabled = !kindertrainingWriteAllowed || kindertrainingWeekSaving;
          statuses.append(button);
        }
        row.append(identity, statuses);
        participants.append(row);
      }
    }
    details.append(participants);
    day.append(details);
    container.append(day);
  }
  refreshKindertrainingWeekControls();
  renderKindertrainingRegistrationMatrix();
}

function refreshKindertrainingWeekControls() {
  const hasGroup = Boolean(elements.kindertrainingGroup?.value);
  const busyWeek = kindertrainingLoading || kindertrainingWeekSaving;
  if (elements.kindertrainingGroup) {
    elements.kindertrainingGroup.disabled = !kindertrainingReady || busyWeek;
  }
  for (const control of [
    elements.kindertrainingWeekPrev,
    elements.kindertrainingWeekNext,
    elements.kindertrainingWeekCurrent,
    elements.kindertrainingWeekReload,
  ]) {
    if (control) control.disabled = !kindertrainingReady || !hasGroup || busyWeek;
  }
  if (elements.kindertrainingWeekSave) {
    elements.kindertrainingWeekSave.disabled =
      !kindertrainingReady ||
      !kindertrainingWriteAllowed ||
      !hasGroup ||
      busyWeek ||
      kindertrainingWeekDirtyDates.size === 0;
  }
  if (elements.kindertrainingWeekState) {
    elements.kindertrainingWeekState.dataset.state = kindertrainingWeekSaving
      ? "saving"
      : kindertrainingWeekDirtyDates.size > 0 ? "dirty" : "saved";
    elements.kindertrainingWeekState.textContent = kindertrainingWeekSaving
      ? "Änderungen werden gespeichert …"
      : kindertrainingWeekDirtyDates.size > 0
        ? kindertrainingWeekAutosaveTimer !== null
          ? "Automatisches Speichern vorgemerkt …"
          : String(kindertrainingWeekDirtyDates.size) + " Tag(e) noch ungespeichert"
        : "Gespeichert";
  }
}

function isKindertrainingWeekCalendar(payload, groupId, weekStart) {
  const allDates = registrationWeekDates(weekStart);
  const dates = payload?.dates;
  if (payload?.groupId !== groupId || payload?.weekStart !== weekStart ||
      !Array.isArray(dates)) return false;
  const positions = dates.map(date => allDates.indexOf(date));
  return positions.every((index, position) => index >= 0 &&
    (position === 0 || index > positions[position - 1]));
}

async function loadKindertrainingWeek({ preserveExpansion = false } = {}) {
  if (!kindertrainingReady || kindertrainingLoading || kindertrainingWeekSaving) return;
  const groupId = elements.kindertrainingGroup?.value || "";
  if (!groupId) {
    renderKindertrainingWeek();
    return;
  }
  const generation = attendanceSessionGeneration;
  const loadId = ++kindertrainingWeekLoadId;
  const weekStart = kindertrainingWeekStart || localWeekStart(new Date());
  kindertrainingLoading = true;
  showMessage(elements.kindertrainingMessage, "");
  showMessage(elements.kindertrainingSuccess, "");
  renderKindertrainingWeekLabel();
  renderKindertrainingWeek();

  try {
    const calendar = await requestJson(
      "/api/modules/kindertraining/calendar?groupId=" +
      encodeURIComponent(groupId) + "&weekStart=" + encodeURIComponent(weekStart),
    );
    if (generation !== attendanceSessionGeneration ||
        loadId !== kindertrainingWeekLoadId) return;
    if (!isKindertrainingWeekCalendar(calendar, groupId, weekStart)) {
      throw new Error("Invalid authorized attendance calendar.");
    }
    const dates = calendar.dates;
    // P04a: one authorization/runtime round-trip for the known calendar
    // dates. Never cache snapshots: fresh GETs preserve revision/CAS edits.
    // The existing seven-per-day path remains the safe fallback.
    const legacyDailyRead = () => Promise.allSettled(
      dates.map((sessionDate) =>
        requestJson(
          "/api/modules/kindertraining/session?groupId=" +
            encodeURIComponent(groupId) +
            "&sessionDate=" +
            encodeURIComponent(sessionDate),
        ),
      ),
    );
    const responses = dates.length === 0 ? [] : await (async () => {
      try {
        const batch = await requestJson(
          "/api/modules/kindertraining/sessions?groupId=" +
            encodeURIComponent(groupId) +
            "&weekStart=" + encodeURIComponent(weekStart) +
            "&sessionDates=" + encodeURIComponent(dates.join(",")),
        );
        if (batch?.groupId !== groupId || batch?.weekStart !== weekStart ||
            !Array.isArray(batch.days) || batch.days.length !== dates.length ||
            !batch.days.every((entry,index)=>
              entry?.sessionDate === dates[index] &&
              (entry?.status === "unavailable" && entry.snapshot === null ||
               entry?.status === "ok" && entry.snapshot &&
                 typeof entry.snapshot === "object"))) {
          throw new Error("INVALID_KINDERTRAINING_BATCH");
        }
        return batch.days.map(entry=>entry.status === "ok"
          ? { status:"fulfilled", value:{snapshot:entry.snapshot} }
          : { status:"rejected", reason:null });
      } catch (error) {
        // Never reinterpret denied data access as a transport failure.
        if (error?.status === 401 || error?.status === 403) throw error;
        return legacyDailyRead();
      }
    })();
    if (
      generation !== attendanceSessionGeneration ||
      loadId !== kindertrainingWeekLoadId
    ) return;

    const snapshots = [];
    const failedDates = new Set();
    for (const [index, response] of responses.entries()) {
      const snapshot = response.status === "fulfilled" ? response.value?.snapshot : null;
      if (isKindertrainingSnapshot(snapshot, groupId, dates[index])) {
        snapshots.push(withKindertrainingWeekDraft(snapshot));
      } else {
        failedDates.add(dates[index]);
      }
    }
    kindertrainingWeekStart = weekStart;
    kindertrainingWeekCalendarDates = [...dates];
    kindertrainingWeekCalendarLoadError = false;
    kindertrainingWeekSnapshots = snapshots;
    kindertrainingWeekFailedDates = failedDates;
    if (failedDates.size > 0) {
      showMessage(
        elements.kindertrainingMessage,
        String(failedDates.size) + " Trainingstag(e) konnten nicht geladen werden. " +
          "Die übrigen geplanten Tage bleiben sichtbar. Bitte „Neu laden“ versuchen.",
      );
    }
    kindertrainingWeekDirtyDates = new Set();
    kindertrainingLoadedGroupId = groupId;

    if (!preserveExpansion) {
      kindertrainingWeekExpandedDates = new Set();
      // A newly selected week starts fully collapsed; days open on demand.
    } else {
      kindertrainingWeekExpandedDates = new Set(
        [...kindertrainingWeekExpandedDates].filter((date) => dates.includes(date)),
      );

    }
  } catch (error) {
    if (
      generation !== attendanceSessionGeneration ||
      loadId !== kindertrainingWeekLoadId
    ) return;
    kindertrainingWeekCalendarDates = [];
    kindertrainingWeekCalendarLoadError = true;
    kindertrainingWeekSnapshots = [];
    kindertrainingWeekFailedDates = new Set();
    kindertrainingWeekDirtyDates = new Set();
    kindertrainingLoadedGroupId = groupId;
    showMessage(
      elements.kindertrainingMessage,
      error?.status === 403
        ? "Für die Anwesenheit dieser Trainingsgruppe fehlt die Berechtigung."
        : error?.status === 404
          ? "Die Trainingsgruppe wurde nicht gefunden."
          : "Die Anwesenheitswoche konnte nicht geladen werden.",
    );
  } finally {
    if (
      generation === attendanceSessionGeneration &&
      loadId === kindertrainingWeekLoadId
    ) {
      kindertrainingLoading = false;
      renderKindertrainingWeekLabel();
      renderKindertrainingWeek();
      refreshAppAvailability();
    }
  }
}

function clearKindertrainingWeekAutosave() {
  if (kindertrainingWeekAutosaveTimer === null) return;
  window.clearTimeout(kindertrainingWeekAutosaveTimer);
  kindertrainingWeekAutosaveTimer = null;
}

function scheduleKindertrainingWeekAutosave() {
  clearKindertrainingWeekAutosave();
  if (
    !kindertrainingReady ||
    kindertrainingLoading ||
    kindertrainingWeekSaving ||
    kindertrainingWeekDirtyDates.size === 0
  ) return;
  // Debounce rapid status taps and note entry to avoid a request per keystroke.
  kindertrainingWeekAutosaveTimer = window.setTimeout(() => {
    kindertrainingWeekAutosaveTimer = null;
    void saveKindertrainingWeek();
  }, 1200);
}

async function flushKindertrainingWeekChanges() {
  clearKindertrainingWeekAutosave();
  if (kindertrainingWeekDirtyDates.size === 0) return true;
  const saved = await saveKindertrainingWeek();
  return saved && kindertrainingWeekDirtyDates.size === 0;
}

async function moveKindertrainingWeek(offset) {
  if (kindertrainingLoading || kindertrainingWeekSaving) return;
  if (!(await flushKindertrainingWeekChanges())) return;
  kindertrainingWeekStart =
    offset === 0
      ? localWeekStart(new Date())
      : shiftIsoDate(
          kindertrainingWeekStart || localWeekStart(new Date()),
          offset * 7,
        );
  renderKindertrainingWeekLabel();
  await loadKindertrainingWeek();
}

async function reloadKindertrainingWeek() {
  if (kindertrainingLoading || kindertrainingWeekSaving) return;
  if (!(await flushKindertrainingWeekChanges())) return;
  await loadKindertrainingWeek({ preserveExpansion: true });
}

async function handleKindertrainingWeekGroupChange() {
  if (kindertrainingLoading || kindertrainingWeekSaving) return;
  const nextGroupId = elements.kindertrainingGroup?.value || "";
  if (
    kindertrainingWeekDirtyDates.size > 0 &&
    kindertrainingLoadedGroupId &&
    nextGroupId !== kindertrainingLoadedGroupId
  ) {
    if (!(await flushKindertrainingWeekChanges())) {
      if (elements.kindertrainingGroup) {
        elements.kindertrainingGroup.value = kindertrainingLoadedGroupId;
      }
      return;
    }
  }
  kindertrainingWeekSnapshots = [];
  kindertrainingWeekCalendarDates = [];
  kindertrainingWeekCalendarLoadError = false;
  kindertrainingWeekExpandedDates = new Set();
  kindertrainingWeekFailedDates = new Set();
  kindertrainingLoadedGroupId = "";
  kindertrainingMatrixOpen = false;
  syncKindertrainingCategoryShortcut();
  renderKindertrainingWeek();
  if (nextGroupId) await loadKindertrainingWeek();
}

function updateKindertrainingWeekSnapshot(sessionDate, update) {
  let changed = false;
  kindertrainingWeekSnapshots = kindertrainingWeekSnapshots.map((snapshot) => {
    if (snapshot.sessionDate !== sessionDate) return snapshot;
    const updated = update(snapshot);
    if (updated !== snapshot) changed = true;
    return updated;
  });
  return changed;
}

function markKindertrainingWeekDirty(sessionDate) {
  if (!kindertrainingWriteAllowed) return;
  kindertrainingWeekDirtyDates.add(sessionDate);
  showMessage(elements.kindertrainingSuccess, "");
  scheduleKindertrainingWeekAutosave();
  refreshKindertrainingWeekControls();
}

function handleKindertrainingWeekClick(event) {
  if (kindertrainingLoading || kindertrainingWeekSaving) return;

  const toggle = event.target?.closest?.("[data-kindertraining-day-toggle]");
  if (toggle && elements.kindertrainingWeekDays?.contains(toggle)) {
    const sessionDate = toggle.dataset.kindertrainingDayToggle || "";
    if (kindertrainingWeekExpandedDates.has(sessionDate)) {
      kindertrainingWeekExpandedDates.delete(sessionDate);
    } else {
      kindertrainingWeekExpandedDates.add(sessionDate);
    }
    renderKindertrainingWeek();
    return;
  }

  if (!kindertrainingWriteAllowed) return;
  const bulk = event.target?.closest?.("[data-kindertraining-bulk-date][data-status]");
  if (bulk && elements.kindertrainingWeekDays?.contains(bulk)) {
    const sessionDate = bulk.dataset.kindertrainingBulkDate || "";
    const status = bulk.dataset.status || "";
    if (!["open", "present"].includes(status)) return;
    // ANW-03: tapping an already selected bulk status must not schedule
    // another POST. Keep any existing dirty draft exactly as it is.
    const changed = updateKindertrainingWeekSnapshot(sessionDate, (snapshot) =>
      snapshot.participants.every((participant) => participant.status === status)
        ? snapshot
        : ({
            ...snapshot,
            participants: snapshot.participants.map((participant) => ({
              ...participant,
              status,
            })),
          }),
    );
    if (!changed) return;
    markKindertrainingWeekDirty(sessionDate);
    renderKindertrainingWeek();
    return;
  }

  const statusButton = event.target?.closest?.(
    "[data-kindertraining-date][data-athlete-id][data-status]",
  );
  if (!statusButton || !elements.kindertrainingWeekDays?.contains(statusButton)) return;
  const sessionDate = statusButton.dataset.kindertrainingDate || "";
  const athleteId = statusButton.dataset.athleteId || "";
  const status = statusButton.dataset.status || "";
  if (!["open", "present", "excused", "absent"].includes(status)) return;

  const changed = updateKindertrainingWeekSnapshot(sessionDate, (snapshot) =>
    snapshot.participants.some((participant) =>
      participant.athleteId === athleteId && participant.status !== status)
      ? ({
          ...snapshot,
          participants: snapshot.participants.map((participant) =>
            participant.athleteId === athleteId
              ? { ...participant, status }
              : participant,
          ),
        })
      : snapshot,
  );
  if (!changed) return;
  markKindertrainingWeekDirty(sessionDate);
  renderKindertrainingWeek();
}

function handleKindertrainingWeekChange(event) {
  if (!kindertrainingWriteAllowed || kindertrainingLoading || kindertrainingWeekSaving) return;
  const control = event.target;
  const sessionDate = control?.dataset?.kindertrainingStateDate || "";
  if (!sessionDate) return;
  const state = control.value;
  if (!["scheduled", "cancelled"].includes(state)) return;
  const changed = updateKindertrainingWeekSnapshot(sessionDate, (snapshot) =>
    snapshot.draftState === state ? snapshot : ({
      ...snapshot,
      draftState: state,
    }),
  );
  if (!changed) return;
  markKindertrainingWeekDirty(sessionDate);
}

function handleKindertrainingWeekInput(event) {
  if (!kindertrainingWriteAllowed || kindertrainingLoading || kindertrainingWeekSaving) return;
  const control = event.target;
  const sessionDate = control?.dataset?.kindertrainingNoteDate || "";
  if (!sessionDate) return;
  const changed = updateKindertrainingWeekSnapshot(sessionDate, (snapshot) =>
    snapshot.draftNote === control.value ? snapshot : ({
      ...snapshot,
      draftNote: control.value,
    }),
  );
  if (!changed) return;
  markKindertrainingWeekDirty(sessionDate);
}

async function saveKindertrainingWeek() {
  if (!kindertrainingWriteAllowed) return false;
  clearKindertrainingWeekAutosave();
  if (
    !kindertrainingReady ||
    kindertrainingLoading ||
    kindertrainingWeekSaving
  ) return false;
  if (kindertrainingWeekDirtyDates.size === 0) return true;

  const generation = attendanceSessionGeneration;
  // When the user changes the group select, unsaved days still belong to
  // the previous group. Never send those drafts to the newly selected group.
  const groupId = kindertrainingLoadedGroupId || elements.kindertrainingGroup?.value || "";
  const dirtySnapshots = kindertrainingWeekSnapshots.filter((snapshot) =>
    kindertrainingWeekDirtyDates.has(snapshot.sessionDate),
  );
  if (!groupId || dirtySnapshots.length === 0) return false;

  // Offline drafts stay in memory. Never dispatch a POST while the browser
  // reports offline; reconnect alone must not trigger a silent replay.
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    showMessage(elements.kindertrainingSuccess, "");
    showMessage(
      elements.kindertrainingMessage,
      "Keine Verbindung: Änderungen sind noch nicht gespeichert und bleiben in dieser Ansicht erhalten. Nach Wiederherstellung der Verbindung bewusst speichern; Seite nicht schließen.",
    );
    refreshKindertrainingWeekControls();
    return false;
  }

  kindertrainingWeekSaving = true;
  showMessage(elements.kindertrainingMessage, "");
  showMessage(elements.kindertrainingSuccess, "");
  renderKindertrainingWeek();

  try {
    const results = await Promise.allSettled(
      dirtySnapshots.map(async (snapshot) => {
        const payload = await requestJson("/api/modules/kindertraining/session", {
          method: "POST",
          body: JSON.stringify({
            groupId,
            sessionDate: snapshot.sessionDate,
            state: snapshot.draftState || "scheduled",
            note: (snapshot.draftNote || "").trim() || null,
            expectedRevision: snapshot.session?.revision ?? null,
            attendance: snapshot.participants.map((participant) => ({
              athleteId: participant.athleteId,
              status: participant.status,
            })),
          }),
        });
        const saved = payload?.snapshot;
        if (!isKindertrainingSnapshot(saved, groupId, snapshot.sessionDate)) {
          throw new Error("INVALID_KINDERTRAINING_WEEK_SAVE");
        }
        return withKindertrainingWeekDraft(saved);
      }),
    );
    if (generation !== attendanceSessionGeneration) return false;

    const failedDates = [];
    let conflictCount = 0;
    let accessChangedCount = 0;
    let savedCount = 0;
    results.forEach((result, index) => {
      const sessionDate = dirtySnapshots[index].sessionDate;
      if (result.status === "fulfilled") {
        savedCount += 1;
        kindertrainingWeekDirtyDates.delete(sessionDate);
        updateKindertrainingWeekSnapshot(sessionDate, () => result.value);
      } else {
        failedDates.push(germanDate(sessionDate));
        if (result.reason?.status === 409) conflictCount += 1;
        if (result.reason?.status === 403) accessChangedCount += 1;
      }
    });

    if (failedDates.length > 0) {
      const guidance = accessChangedCount > 0
        ? "Die Berechtigung zum Bearbeiten mindestens eines Trainings wurde entzogen. Bitte den Administrator kontaktieren und lokale Änderungen vor dem Neuladen notieren."
        : conflictCount > 0
          ? "Mindestens ein Training wurde zwischenzeitlich geändert. Nicht neu laden, bevor die lokalen Änderungen gesichert sind."
          : "Der Speicherstatus ist unklar (z. B. bei Verbindungsabbruch). Bitte nicht mehrfach auf Speichern drücken; zuerst Verbindung und Serverstand prüfen.";
      showMessage(
        elements.kindertrainingMessage,
        "Nicht bestätigt gespeichert: " + failedDates.join(", ") +
          ". Die Entwürfe bleiben markiert. " + guidance,
      );
    }
    if (savedCount > 0) {
      showMessage(
        elements.kindertrainingSuccess,
        savedCount === 1
          ? "1 Trainingstag wurde gespeichert."
          : String(savedCount) + " Trainingstage wurden gespeichert.",
        "success",
      );
    }
    return failedDates.length === 0;
  } finally {
    if (generation === attendanceSessionGeneration) {
      kindertrainingWeekSaving = false;
      renderKindertrainingWeek();
      refreshAppAvailability();
    }
  }
}


`;
