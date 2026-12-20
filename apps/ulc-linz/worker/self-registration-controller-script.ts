/**
 * B07: Controller extracted from worker/ui.ts without altering its runtime JS.
 * The app still concatenates this script into the same shared scope, so
 * existing state, CAS/autosave and event handlers keep their exact behavior.
 * Do not turn this into an independently loaded script without a scope audit.
 */
export const ULC_SELF_REGISTRATION_CONTROLLER_SCRIPT = `async function bootstrapSelfRegistration() {
  const generation = attendanceSessionGeneration;
  resetCompactSaves();
  compactWeeks = [];
  registrationTargets.clear();
  selfRegistrationReady = false;
  selfRegistrationLoading = false;
  selfRegistrationSavingKeys = new Set();
  selfRegistrationWeekStart = localWeekStart(new Date());
  selfRegistrationWeekLoaded = false;
  selfRegistrationOptions = [];
  selfRegistrationNoteDrafts.clear();
  closeSelfRegistrationProxy();
  renderSelfRegistrationWeekLabel();
  renderSelfRegistration();
  refreshAppAvailability();

  const probeDate = localIsoDate(new Date());
  try {
    const probe = await requestJson(
      "/api/modules/kindertraining/registration?sessionDate=" +
        encodeURIComponent(probeDate),
    );
    if (generation !== attendanceSessionGeneration) return;
    if (
      probe?.sessionDate !== probeDate ||
      !Array.isArray(probe?.options) ||
      !probe.options.every((option) =>
        isSelfRegistrationOption(option, probeDate),
      )
    ) {
      throw new Error("INVALID_SELF_REGISTRATION_CONTRACT");
    }
    // The single day GET proves access and contract. The other six
    // weekday GETs are deferred until the registration screen is opened.
    selfRegistrationReady = true;
    selfRegistrationWeekLoaded = false;
    renderSelfRegistration();
    refreshAppAvailability();
  } catch (error) {
    if (generation !== attendanceSessionGeneration) return;
    selfRegistrationReady = false;
    selfRegistrationOptions = [];
    if (error?.status !== 403) {
      showMessage(
        elements.registrationMessage,
        "Die Trainingsanmeldung konnte nicht geladen werden.",
      );
    }
    renderSelfRegistration();
    refreshAppAvailability();
  }
}

async function loadSelfRegistration(
  bootstrap = false,
  prefetched = new Map(),
) {
  if (selfRegistrationLoading || (!selfRegistrationReady && !bootstrap)) return;
  const generation = attendanceSessionGeneration;
  const weekStart =
    selfRegistrationWeekStart || localWeekStart(new Date());
  const dates = registrationWeekDates(weekStart);
  const wasReady = selfRegistrationReady;
  if (selfRegistrationSavingKeys.size) return;
  const previous = compactFailures.size ? compactWeeks : [];
  compactWeeks = [];
  selfRegistrationLoading = true;
  showMessage(elements.registrationMessage, "");
  showMessage(elements.registrationSuccess, "");
  renderSelfRegistrationWeekLabel();
  renderSelfRegistration();
  refreshAppAvailability();

  try {
    const response = await requestJson("/api/modules/kindertraining/registration?weekStart=" +
      encodeURIComponent(weekStart));
    if (generation !== attendanceSessionGeneration) return;
    if (response?.monday !== weekStart || !Array.isArray(response.weeks) || (response.athleteId !== null && !response.athleteId)) {
      throw new Error("INVALID_WEEK");
    }
    const compact = [];
    for (const week of response.weeks) {
      for (const day of week.days) {
        if (!dates.includes(day.sessionDate) || !day.options.every(o =>
            isSelfRegistrationOption(o,day.sessionDate) && o.group.id === week.group.id &&
            o.athlete?.id && isRegistrationWindowContract(o.registrationWindow))) throw Error("INVALID_DAY");
      }
      if (week.compact) compact.push({...week,self:response.athleteId});
    }
    const payloads = dates.map((sessionDate) => prefetched.has(sessionDate)
      ? prefetched.get(sessionDate)
      : {sessionDate, options:response.weeks.filter(w => !w.compact)
          .flatMap(w => w.days.find(d => d.sessionDate === sessionDate)?.options || [])});
    const options = [];
    for (let index = 0; index < dates.length; index += 1) {
      const sessionDate = dates[index];
      const payload = payloads[index];
      if (
        payload?.sessionDate !== sessionDate ||
        !Array.isArray(payload?.options) ||
        !payload.options.every((option) =>
          isSelfRegistrationOption(option, sessionDate),
        )
      ) {
        throw new Error("INVALID_SELF_REGISTRATION_CONTRACT");
      }
      options.push(...payload.options);
    }
    selfRegistrationWeekStart = weekStart;
    compactWeeks = compact;
    selfRegistrationOptions = options;
    selfRegistrationWeekLoaded = true;
    selfRegistrationReady = true;
  } catch (error) {
    if (generation !== attendanceSessionGeneration) return;
    selfRegistrationOptions = [];
    selfRegistrationWeekLoaded = false;
    if (!error?.status && ![...compactFailures.values()].some(f => [403,404].includes(f.status))) {
      // A transport failure leaves the last confirmation visible but read-only.
      compactWeeks = previous;
    }
    if (!wasReady || error?.status === 403) {
      selfRegistrationReady = false;
    }
    if (error?.status !== 403) {
      showMessage(
        elements.registrationMessage,
        "Die Trainingsanmeldung für diese Woche konnte nicht geladen werden.",
      );
    }
  } finally {
    if (generation === attendanceSessionGeneration) {
      selfRegistrationLoading = false;
      renderSelfRegistrationWeekLabel();
      renderSelfRegistration();
      refreshAppAvailability();
    }
  }
}

function isSelfRegistrationOption(option, sessionDate) {
  return (
    option !== null &&
    typeof option === "object" &&
    option?.sessionDate === sessionDate &&
    option?.group !== null &&
    typeof option?.group === "object" &&
    typeof option.group.id === "string" &&
    option.group.id.length > 0 &&
    typeof option.group.name === "string" &&
    option.group.name.length > 0 &&
    (option.group.shortName === null ||
      typeof option.group.shortName === "string") &&
    (option.sessionState === null ||
      option.sessionState === "scheduled" ||
      option.sessionState === "cancelled") &&
    ["unknown", "attending", "not_attending", "maybe"].includes(
      option.intention,
    ) &&
    (option.revision === null ||
      (Number.isSafeInteger(option.revision) && option.revision >= 1)) &&
    (!("note" in option) || option.note === null ||
      (typeof option.note === "string" && option.note.length <= 160 &&
        !/[\x00-\x1f\x7f]/.test(option.note))) &&
    (!("registrationWindow" in option) ||
      isRegistrationWindowContract(option.registrationWindow))
  );
}

function isRegistrationWindowContract(window) {
  return window !== null && typeof window === "object" &&
    typeof window.visible === "boolean" &&
    typeof window.scheduledWeekday === "boolean" &&
    typeof window.exceptionalTrainingDay === "boolean" &&
    typeof window.isLate === "boolean" &&
    typeof window.mayEdit === "boolean" &&
    ["open", "non-training-day", "too-far-ahead",
     "cancelled", "deadline-passed", "past-training-day"].includes(window.reason) &&
    (window.deadlineLocal === null ||
      (typeof window.deadlineLocal === "string" &&
       /^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}$/.test(window.deadlineLocal)));
}

function registrationWindowExplanation(window) {
  const messages = {
    "non-training-day": "Kein regulärer Trainingstag.",
    "too-far-ahead": "Anmeldung für diesen Tag noch nicht freigegeben.",
    "past-training-day": "Der Trainingstag liegt in der Vergangenheit.",
    "deadline-passed": "Der Anmeldeschluss ist abgelaufen.",
    "cancelled": "Dieses Training wurde abgesagt.",
  };
  const deadline = window.deadlineLocal
    ? "Anmeldeschluss: " + germanDate(window.deadlineLocal.slice(0, 10)) +
      " um " + window.deadlineLocal.slice(11) + " Uhr."
    : "";
  const late = window.isLate && window.mayEdit ? "Nachmeldung möglich." : "";
  return [messages[window.reason], deadline, late].filter(Boolean).join(" ");
}

function selfRegistrationLabel(intention) {
  return {
    unknown: "Noch offen",
    attending: "Ich komme",
    not_attending: "Abgesagt",
    maybe: "Vielleicht",
  }[intention] || "Noch offen";
}

// A week is still queried in full to handle exceptions and stored records,
// but days without any authorized registration option are not training days.
let compactWeeks = [];
const registrationTargets = new Map();
const intentionLabels = { attending:"Komme", maybe:"Vielleicht", not_attending:"Nein", unknown:"Offen" };
const intentionSigns = { attending:"✓", maybe:"?", not_attending:"×", unknown:"–" };

function registrationNode(tag, text, className) {
  const node = document.createElement(tag);
  node.textContent = text || "";
  if (className) node.className = className;
  return node;
}

function renderCompactWeek(container, week, dates) {
  const groupId = week.group.id;
  const people = new Map();
  for (const day of week.days) for (const {athlete} of day.options) people.set(athlete.id,athlete);
  const previous = registrationTargets.get(groupId);
  const target = people.has(previous) ? previous : week.self || people.keys().next().value;
  const panel = registrationNode("section", "", "compact-week");
  panel.append(registrationNode("strong", week.group.name));
  const select = registrationNode("select");
  select.setAttribute("aria-label","Anmeldung für");
  const display = person => person.firstName + " " + person.lastName;
  for (const person of people.values()) select.add(new Option(display(person), person.id));
  select.disabled = !target;
  if (!target) select.add(new Option("Keine Auswahl für diese Woche", ""));
  else if (!people.has(target)) select.add(new Option("Ich", target));
  select.value = target || "";
  select.onchange = () => { registrationTargets.set(groupId, select.value); renderSelfRegistration(); };
  const lookup = (date,id) => week.days.find(day => day.sessionDate === date)?.options.find(o => o.athlete.id === id);
  const matrix = registrationNode("div","","compact-matrix");
  const overlay = registrationNode("dialog","","compact-overlay");
  overlay.setAttribute("aria-label","Gruppenmatrix");
  const header = registrationNode("header");
  const close = registrationNode("button","×","button button--secondary");
  close.type = "button";
  close.setAttribute("aria-label","Gruppenmatrix schließen");
  header.append(registrationNode("strong","Gruppenmatrix"),registrationNode("span",isoRegistrationWeekLabel(dates[0])),close);
  overlay.append(header,matrix);
  close.onclick = () => overlay.close();
  const toggle = registrationNode("button","Gruppenmatrix","button button--secondary");
  toggle.type = "button";
  toggle.disabled = !people.size;
  toggle.setAttribute("aria-haspopup","dialog");
  toggle.onclick = () => { overlay.showModal(); close.focus(); };
  overlay.onclose = () => { if (toggle.isConnected) toggle.focus(); };
  panel.append(select,toggle,overlay);
  const table = registrationNode("table");
  const head = table.insertRow();
  head.append(registrationNode("th","Athlet"));
  for (const date of dates) head.append(registrationNode("th",germanWeekday(date).slice(0,2)));
  for (const person of people.values()) {
    const row = table.insertRow();
    row.append(registrationNode("th",display(person)));
    for (const date of dates) {
      const o = lookup(date,person.id);
      const cell = row.insertCell();
      if (!o) { cell.textContent = "·"; continue; }
      const cancelled = o.sessionState === "cancelled" || o.registrationWindow.reason === "cancelled";
      const key = JSON.stringify([groupId,date,person.id]);
      const link = registrationNode("button");
      link.type = "button";
      const update = () => {
        const value = cancelled ? "unknown" : compactIntention(key,o);
        link.textContent = intentionSigns[value];
        link.dataset.rsvp = value;
        link.setAttribute("aria-busy",String(compactPending.has(key)));
        link.setAttribute("aria-label",display(person)+" "+date+" "+(cancelled ? "Abgesagt" : intentionLabels[value])+
          (compactFailures.has(key) ? " · nicht bestätigt" : ""));
      };
      compactViews.set(key,update);
      update();
      link.onclick = () => {
        overlay.close();
        registrationTargets.set(groupId,person.id);
        renderSelfRegistration();
        const day = [...container.querySelectorAll(".compact-day")].find(node =>
          node.dataset.group === groupId && node.dataset.date === date);
        day?.focus();
      };
      cell.append(link);
    }
  }
  matrix.append(table);
  for (const date of dates) {
    const o = lookup(date,target);
    const day = registrationNode("div","","compact-day");
    day.dataset.group = groupId;
    day.dataset.date = date;
    day.tabIndex = -1;
    const label = germanWeekday(date).slice(0,2)+" "+date.slice(8)+"."+date.slice(5,7)+".";
    day.append(registrationNode("strong",label));
    panel.append(day);
    if (!o) { day.append(registrationNode("small","Kein Training / keine Zuordnung")); continue; }
    const key = JSON.stringify([groupId,date,target]);
    const locked = !selfRegistrationWeekLoaded || o.sessionState === "cancelled" || !o.registrationWindow.mayEdit;
    const draft = selfRegistrationNoteDrafts.get(key);
    const note = registrationNode("input");
    note.type = "text";
    note.maxLength = 160;
    note.value = draft ?? o.note ?? "";
    note.placeholder = "Hinweis für Gruppe und Trainer (160)";
    note.setAttribute("aria-label",label+" Hinweis");
    note.disabled = locked;
    note.hidden = draft === undefined;
    note.oninput = () => {
      // Retain even a revert to the old value while a different note is in flight.
      selfRegistrationNoteDrafts.set(key,note.value);
      saveCompactRegistration(week,o,key,compactIntention(key,o));
    };
    const controls = registrationNode("div","","compact-status");
    const buttons = new Map();
    for (const value of ["attending","maybe","not_attending"]) {
      const button = registrationNode("button",intentionLabels[value]);
      button.type = "button";
      button.disabled = locked;
      buttons.set(value,button);
      button.onclick = () => saveCompactRegistration(week,o,key,compactIntention(key,o) === value ? "unknown" : value);
      controls.append(button);
    }
    const pen = registrationNode("button","✎");
    pen.type = "button";
    pen.dataset.rsvp = note.value ? "attending" : "unknown";
    pen.setAttribute("aria-label",note.value ? "Hinweis vorhanden" : "Hinweis");
    pen.onclick = () => { note.hidden = !note.hidden; if (!note.hidden) note.focus(); };
    controls.append(pen);
    day.append(controls,note);
    const reason = registrationWindowExplanation(o.registrationWindow);
    if (reason) day.append(registrationNode("small",reason));
    const status = registrationNode("small","","compact-save");
    status.setAttribute("role","status");
    const info = registrationNode("details");
    const audit = registrationNode("small");
    info.append(registrationNode("summary","Änderung"),audit);
    day.append(status,info);
    const updateMatrix = compactViews.get(key);
    const update = () => {
      updateMatrix();
      for (const [value,button] of buttons) {
        const active = compactIntention(key,o) === value;
        button.dataset.rsvp = active ? value : "unknown";
        button.setAttribute("aria-pressed",String(active));
      }
      pen.dataset.rsvp = note.value ? "attending" : "unknown";
      pen.setAttribute("aria-label",note.value ? "Hinweis vorhanden" : "Hinweis");
      info.hidden = !o.updatedAt;
      if (o.updatedAt) audit.textContent = new Date(o.updatedAt).toLocaleString("de-AT")+" · "+(o.actor || "Benutzer nicht verfügbar");
      status.textContent = compactPending.has(key) ? "Wird gespeichert …" : "";
      const failure = compactFailures.get(key);
      if (failure) {
        status.textContent = (failure.status === 409 ? "Versionskonflikt. " : "") +
          "Nicht bestätigt: " + intentionLabels[failure.intention] + ". Server: " + intentionLabels[o.intention] +
          (selfRegistrationNoteDrafts.has(key) ? " · Hinweis: " + (o.note || "–") : "");
        const retry = registrationNode("button","Erneut versuchen","button button--secondary");
        retry.type = "button";
        retry.disabled = locked || selfRegistrationConflictReloadPending;
        if (selfRegistrationConflictReloadPending) {
          note.disabled = true;
          for (const button of buttons.values()) button.disabled = true;
        }
        retry.onclick = () => saveCompactRegistration(week,o,key,failure.intention);
        const discard = registrationNode("button","Verwerfen","button button--secondary");
        discard.type = "button";
        discard.disabled = selfRegistrationConflictReloadPending;
        discard.onclick = () => {
          compactFailures.delete(key);
          if (!compactFailures.size) showMessage(elements.registrationMessage,"");
          selfRegistrationNoteDrafts.delete(key);
          note.value = o.note || "";
          update();
        };
        status.append(retry,discard);
      }
    };
    compactViews.set(key,update);
    update();
  }
  container.append(panel);
}

const compactPending = new Map();
const compactFailures = new Map();
const compactViews = new Map();

function resetCompactSaves() {
  for (const pending of compactPending.values()) clearTimeout(pending.timer);
  compactPending.clear();
  compactFailures.clear();
  compactViews.clear();
}

function compactIntention(key, option) {
  return compactPending.get(key)?.intention ?? option.intention;
}

// One serial writer per group/day/athlete. The option remains the last
// confirmed server snapshot. Editing never mutates its revision or audit.
function saveCompactRegistration(week,option,key,intention) {
  if (!selfRegistrationWeekLoaded || selfRegistrationLoading || !compactWeeks.includes(week) ||
      (compactFailures.has(key) && selfRegistrationConflictReloadPending) ||
      !option.registrationWindow.mayEdit || option.sessionState === "cancelled") return;
  const pending = compactPending.get(key) || {
    generation:attendanceSessionGeneration, timer:null, sending:false, version:0,
  };
  compactPending.set(key,pending);
  compactFailures.delete(key);
  if (!compactFailures.size) showMessage(elements.registrationMessage,"");
  selfRegistrationSavingKeys.add(key);
  pending.intention = intention;
  pending.version++;
  clearTimeout(pending.timer);
  pending.timer = setTimeout(() => {
    pending.timer = null;
    if (!pending.sending) void flushCompactRegistration(week,option,key,pending);
  },300);
  compactViews.get(key)?.();
  refreshAppAvailability();
}

async function flushCompactRegistration(week,option,key,pending) {
  const current = () => pending.generation === attendanceSessionGeneration &&
    compactPending.get(key) === pending && compactWeeks.includes(week);
  if (!current()) return;
  const target = option.athlete.id;
  const proxy = target !== week.self;
  const {intention,version} = pending;
  const note = selfRegistrationNoteDrafts.get(key);
  const revision = option.revision;
  pending.sending = true;
  try {
    if (intention !== option.intention || (note !== undefined && note.trim() !== (option.note || ""))) {
      const payload = await requestJson("/api/modules/kindertraining/registration" + (proxy ? "/proxy" : ""), {
        method:"POST", body:JSON.stringify({
          groupId:week.group.id,sessionDate:option.sessionDate,intention,expectedRevision:revision,
          ...(proxy && {targetAthleteId:target}), ...(note !== undefined && {note:note.trim() || null}),
        }),
      });
      if (!current()) return;
      const saved = payload?.option;
      if (saved?.intention !== intention || saved.revision !== (revision ?? 0)+1 ||
          (note !== undefined && (saved.note ?? "") !== note.trim()) ||
          (proxy ? saved.athlete?.id !== target :
            saved.group?.id !== week.group.id || saved.sessionDate !== option.sessionDate)) throw Error("Invalid confirmation");
      Object.assign(option,saved);
      updateRegistrationSummary(week.group.id,target,option.sessionDate,intention);
    }
    if (version === pending.version) selfRegistrationNoteDrafts.delete(key);
  } catch (error) {
    if (!current()) return;
    compactFailures.set(key,{intention:pending.intention,status:error?.status});
    clearTimeout(pending.timer);
    selfRegistrationConflictReloadPending = true;
  } finally {
    if (current()) {
      pending.sending = false;
      if (!compactFailures.has(key) && version !== pending.version) {
        if (pending.timer === null) void flushCompactRegistration(week,option,key,pending);
      } else {
        compactPending.delete(key);
        selfRegistrationSavingKeys.delete(key);
        compactViews.get(key)?.();
        if (!selfRegistrationSavingKeys.size && !compactFailures.size)
          showMessage(elements.registrationMessage,"");
        refreshAppAvailability();
        if (selfRegistrationConflictReloadPending && !selfRegistrationSavingKeys.size) {
          selfRegistrationConflictReloadPending = false;
          // Even a transport error may have committed. Retry only from a new weekly read.
          await loadSelfRegistration();
          if (pending.generation === attendanceSessionGeneration) {
            showMessage(elements.registrationMessage,!selfRegistrationReady ? "Kein Zugriff auf die Anmeldung." :
              selfRegistrationWeekLoaded ? "Änderung nicht bestätigt. Bitte Serverstand prüfen." :
              "Änderung nicht bestätigt. Bitte Woche neu laden.");
          }
        }
      }
    }
  }
}

function updateRegistrationSummary(groupId,id,date,intention) {
  const registration = trainingPlanRegistrations.find(row =>
    row.groupId === groupId && row.subjectId === id && row.date === date);
  if (registration) { registration.intention = intention; renderTrainingPlanWeek(); }
  if (trainingPlanOverview?.group.id === groupId) {
    const cell = trainingPlanOverview.rows.find(r => r.subject.id === id)?.cells.find(c => c.planDate === date);
    if (cell && "intention" in cell) { cell.intention = intention; renderTrainingPlanOverview(); }
  }
}

function visibleSelfRegistrationDates(dates, options) {
  const visible = new Set(options.map((option) => option.sessionDate));
  return dates.filter((date) => visible.has(date));
}

function renderSelfRegistration() {
  compactViews.clear();
  const container = elements.registrationList;
  if (!container) return;
  const collapsed = new Set(Array.from(
    container.querySelectorAll("details[data-session-date]:not([open])"),
    (day) => day.dataset.sessionDate,
  ));
  container.replaceChildren();

  if (selfRegistrationLoading) {
    const loading = document.createElement("div");
    loading.className = "card registration-empty";
    loading.textContent = "Trainingsanmeldung wird geladen …";
    container.append(loading);
    return;
  }

  if (!selfRegistrationReady) return;
  const dates = registrationWeekDates(
    selfRegistrationWeekStart || localWeekStart(new Date()),
  );
  for (const week of compactWeeks) renderCompactWeek(container, week, dates);
  if (!selfRegistrationOptions.length && compactWeeks.length) return;
  if (selfRegistrationOptions.length === 0) {
    const empty = document.createElement("div");
    empty.className = "registration-empty";
    empty.textContent =
      "Für diese Woche ist keine Gruppe mit Selbstanmeldung verfügbar.";
    container.append(empty);
    return;
  }

  for (const sessionDate of visibleSelfRegistrationDates(dates, selfRegistrationOptions)) {
    const day = document.createElement("details");
    day.className = "registration-day";
    day.dataset.sessionDate = sessionDate;
    day.open = !collapsed.has(sessionDate);

    const dayHead = document.createElement("summary");
    dayHead.className = "registration-day__head ab-disclosure";
    const dayName = document.createElement("strong");
    dayName.textContent = germanWeekday(sessionDate);
    const dayDate = document.createElement("span");
    dayDate.textContent = germanDate(sessionDate);
    dayHead.append(dayName, dayDate);
    day.append(dayHead);

    const dayOptions = selfRegistrationOptions.filter(
      (option) => option.sessionDate === sessionDate,
    );
    for (const option of dayOptions) {
      const card = document.createElement("article");
      card.className = "card registration-card";

      const head = document.createElement("div");
      head.className = "registration-card__head";
      const identity = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = option.group.name;
      const meta = document.createElement("small");
      meta.textContent = option.group.shortName || germanWeekday(option.sessionDate);
      identity.append(title, meta);

      const current = document.createElement("span");
      current.className = "registration-current";
      current.dataset.intention = option.intention;
      const optionKey = option.group.id + "|" + option.sessionDate;
      const optionSaving = selfRegistrationSavingKeys.has(optionKey);
      current.dataset.saving = optionSaving ? "true" : "false";
      current.textContent = selfRegistrationLabel(option.intention);
      current.setAttribute(
        "aria-label",
        optionSaving
          ? selfRegistrationLabel(option.intention) + " – wird gespeichert"
          : selfRegistrationLabel(option.intention),
      );
      head.append(identity, current);
      card.append(head);
      const registrationWindow = option.registrationWindow;
      const canEditRegistration = registrationWindow?.mayEdit !== false;
      if (registrationWindow) {
        const hint = document.createElement("p");
        hint.className = "settings-note";
        hint.textContent = registrationWindowExplanation(registrationWindow);
        if (hint.textContent) card.append(hint);
      }

      if (option.sessionState === "cancelled" ||
          registrationWindow?.reason === "cancelled") {
        const cancelled = document.createElement("p");
        cancelled.className = "registration-cancelled";
        cancelled.textContent = "Dieses Training wurde abgesagt.";
        card.append(cancelled);
        day.append(card);
        continue;
      }

      const actions = document.createElement("div");
      actions.className = "registration-actions";
      for (const action of [
        { intention: "attending", label: "Komme" },
        { intention: "maybe", label: "Vielleicht" },
        { intention: "not_attending", label: "Absage" },
        { intention: "unknown", label: "Offen" },
      ]) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "button button--secondary registration-action";
        button.dataset.registrationGroup = option.group.id;
        button.dataset.registrationDate = option.sessionDate;
        button.dataset.intention = action.intention;
        button.textContent = action.label;
        button.setAttribute(
          "aria-pressed",
          option.intention === action.intention ? "true" : "false",
        );
        button.disabled =
          optionSaving ||
          selfRegistrationLoading ||
          !canEditRegistration;
        actions.append(button);
      }
      card.append(actions);
      const noteBox = document.createElement("div");
      noteBox.className = "registration-note-editor";
      const noteLabel = document.createElement("label");
      noteLabel.textContent = "Hinweis für diesen Trainingstag (optional)";
      const noteInput = document.createElement("input");
      noteInput.type = "text";
      noteInput.maxLength = 160;
      noteInput.placeholder = "z. B. komme 15 Minuten später";
      noteInput.dataset.registrationNoteInput = "true";
      noteInput.value = selfRegistrationNoteDrafts.has(optionKey)
        ? selfRegistrationNoteDrafts.get(optionKey)
        : option.note || "";
      noteInput.disabled = optionSaving || selfRegistrationLoading ||
        !canEditRegistration;
      const noteSave = document.createElement("button");
      noteSave.type = "button";
      noteSave.className = "button button--secondary";
      noteSave.textContent = "Hinweis speichern";
      noteSave.dataset.registrationGroup = option.group.id;
      noteSave.dataset.registrationDate = option.sessionDate;
      noteSave.dataset.registrationNoteSave = "true";
      noteSave.disabled = optionSaving || !canEditRegistration ||
        noteInput.value.trim() === (option.note || "");
      noteInput.addEventListener("input", () => {
        if (noteInput.value.trim() === (option.note || "")) {
          selfRegistrationNoteDrafts.delete(optionKey);
        } else {
          selfRegistrationNoteDrafts.set(optionKey, noteInput.value);
        }
        noteSave.disabled = noteInput.disabled ||
          !selfRegistrationNoteDrafts.has(optionKey);
      });
      noteLabel.append(noteInput);
      const noteHelp = document.createElement("small");
      noteHelp.textContent = "Max. 160 Zeichen. Für Gruppenmitglieder mit Stellvertretungszugang und Trainer sichtbar; keine Gesundheitsdaten eingeben.";
      noteBox.append(noteLabel, noteSave, noteHelp);
      card.append(noteBox);
      const proxy = document.createElement("button");
      proxy.type = "button";
      proxy.className = "button button--secondary registration-proxy-open";
      proxy.dataset.registrationProxyGroup = option.group.id;
      proxy.dataset.registrationProxyDate = option.sessionDate;
      proxy.textContent = "Für Kollegen anmelden";
      proxy.disabled = optionSaving || selfRegistrationLoading ||
        !canEditRegistration;
      card.append(proxy);
      day.append(card);
    }
    container.append(day);
  }
}

function requestCloseSelfRegistrationProxy() {
  if (selfRegistrationProxy?.saving) {
    showMessage(elements.registrationProxyError,
      "Die stellvertretende Anmeldung wird noch gespeichert.");
    return;
  }
  if (selfRegistrationProxy?.noteDrafts?.size > 0 &&
      !window.confirm("Ungespeicherte stellvertretende Hinweise verwerfen?")) {
    return;
  }
  closeSelfRegistrationProxy();
}

function closeSelfRegistrationProxy() {
  selfRegistrationProxyRequestId += 1;
  selfRegistrationProxy = null;
  if (elements.registrationProxyDialog?.open) {
    elements.registrationProxyDialog.close();
  }
  elements.registrationProxyAthlete?.replaceChildren();
  if (elements.registrationProxyNote) elements.registrationProxyNote.value = "";
  showMessage(elements.registrationProxyError, "");
}

function isSelfRegistrationProxyRoster(roster, groupId, sessionDate) {
  if (!roster || roster.group?.id !== groupId ||
      roster.sessionDate !== sessionDate ||
      !["scheduled", "cancelled", null].includes(roster.sessionState) ||
      !Array.isArray(roster.options) ||
      ("registrationWindow" in roster &&
       !isRegistrationWindowContract(roster.registrationWindow))) return false;
  const seen = new Set();
  for (const entry of roster.options) {
    const athlete = entry?.athlete;
    if (typeof athlete?.id !== "string" || !athlete.id ||
        typeof athlete.firstName !== "string" ||
        typeof athlete.lastName !== "string" ||
        seen.has(athlete.id) ||
        !["unknown", "attending", "not_attending", "maybe"].includes(entry.intention) ||
        !(entry.revision === null ||
          (Number.isSafeInteger(entry.revision) && entry.revision >= 1)) ||
        !(!("note" in entry) || entry.note === null ||
          (typeof entry.note === "string" && entry.note.length <= 160 &&
            !/[\x00-\x1f\x7f]/.test(entry.note)))) {
      return false;
    }
    seen.add(athlete.id);
  }
  return true;
}

function renderSelfRegistrationProxy() {
  const state = selfRegistrationProxy;
  const selector = elements.registrationProxyAthlete;
  if (!state || !selector) return;
  const options = state.roster?.options || [];
  const previousId = selector.value;
  selector.replaceChildren();
  for (const option of options) {
    const item = document.createElement("option");
    item.value = option.athlete.id;
    item.textContent = option.athlete.lastName + ", " + option.athlete.firstName;
    selector.append(item);
  }
  if (options.some((option) => option.athlete.id === previousId)) {
    selector.value = previousId;
  }
  const selected = options.find((option) => option.athlete.id === selector.value);
  const policyLocked = state.roster?.canEdit === false || state.roster?.registrationWindow?.mayEdit === false;
  selector.disabled = state.loading || state.saving || options.length === 0;
  const noteInput = elements.registrationProxyNote;
  const noteSave = elements.registrationProxyNoteSave;
  if (noteInput) {
    noteInput.value = selected
      ? (state.noteDrafts.has(selected.athlete.id)
          ? state.noteDrafts.get(selected.athlete.id) : selected.note || "")
      : "";
    noteInput.disabled = state.loading || state.saving || !selected ||
      state.roster?.sessionState === "cancelled" || policyLocked;
  }
  if (noteSave) {
    noteSave.disabled = state.loading || state.saving || !selected ||
      state.roster?.sessionState === "cancelled" || policyLocked ||
      !state.noteDrafts.has(selected?.athlete.id);
  }
  if (elements.registrationProxyContext) {
    elements.registrationProxyContext.textContent =
      state.groupName + " · " + germanDate(state.sessionDate) +
      (state.roster?.registrationWindow
        ? " · " + registrationWindowExplanation(state.roster.registrationWindow)
        : "");
  }
  if (elements.registrationProxyCurrent) {
    elements.registrationProxyCurrent.textContent = state.loading
      ? "Gruppenmitglieder werden geladen …"
      : state.saving
        ? "Anmeldung wird gespeichert …"
        : state.roster?.sessionState === "cancelled"
          ? "Dieses Training wurde abgesagt."
          : selected
            ? "Aktuell: " + selfRegistrationLabel(selected.intention)
            : "Keine anderen berechtigten Gruppenmitglieder vorhanden.";
  }
  for (const button of elements.registrationProxyActions?.querySelectorAll(
    "[data-registration-proxy-intention]",
  ) || []) {
    button.disabled = state.loading || state.saving || !selected ||
      state.roster?.sessionState === "cancelled" || policyLocked;
    button.setAttribute("aria-pressed",
      selected?.intention === button.dataset.registrationProxyIntention ? "true" : "false");
  }
}

async function openSelfRegistrationProxy(groupId, sessionDate) {
  if (!selfRegistrationReady || selfRegistrationLoading ||
      selfRegistrationSavingKeys.size > 0) return;
  const option = selfRegistrationOptions.find((entry) =>
    entry.group.id === groupId && entry.sessionDate === sessionDate);
  if (!option || option.sessionState === "cancelled" ||
      option.registrationWindow?.mayEdit === false) return;
  const generation = attendanceSessionGeneration;
  const requestId = ++selfRegistrationProxyRequestId;
  selfRegistrationProxy = {
    groupId, sessionDate, groupName: option.group.name,
    roster: null, loading: true, saving: false, noteDrafts: new Map(),
  };
  showMessage(elements.registrationProxyError, "");
  if (!elements.registrationProxyDialog?.open) {
    elements.registrationProxyDialog?.showModal();
  }
  renderSelfRegistrationProxy();
  try {
    const payload = await requestJson(
      "/api/modules/kindertraining/registration/proxy?groupId=" +
        encodeURIComponent(groupId) + "&sessionDate=" + encodeURIComponent(sessionDate),
    );
    if (generation !== attendanceSessionGeneration ||
        requestId !== selfRegistrationProxyRequestId) return;
    if (!isSelfRegistrationProxyRoster(payload?.roster, groupId, sessionDate)) {
      throw new Error("INVALID_PROXY_REGISTRATION_CONTRACT");
    }
    selfRegistrationProxy.roster = payload.roster;
  } catch (error) {
    if (generation !== attendanceSessionGeneration ||
        requestId !== selfRegistrationProxyRequestId) return;
    showMessage(elements.registrationProxyError,
      error?.status === 403 ? "Keine Berechtigung für diese Anmeldung." :
      "Gruppenmitglieder konnten nicht geladen werden.");
  } finally {
    if (generation === attendanceSessionGeneration &&
        requestId === selfRegistrationProxyRequestId && selfRegistrationProxy) {
      selfRegistrationProxy.loading = false;
      renderSelfRegistrationProxy();
    }
  }
}

async function saveSelfRegistrationProxy(intention) {
  const state = selfRegistrationProxy;
  const id = elements.registrationProxyAthlete?.value || "";
  if (!state || !state.roster || state.saving || state.loading ||
      state.roster.sessionState === "cancelled" ||
      state.roster.canEdit === false || state.roster.registrationWindow?.mayEdit === false ||
      !["unknown", "attending", "not_attending", "maybe"].includes(intention)) return;
  const selected = state.roster.options.find((option) => option.athlete.id === id);
  if (!selected) return;
  const noteDraft = state.noteDrafts.get(id);
  const noteChanged = noteDraft !== undefined &&
    noteDraft.trim() !== (selected.note || "");
  if (selected.intention === intention && !noteChanged) return;
  const generation = attendanceSessionGeneration;
  const requestId = selfRegistrationProxyRequestId;
  state.saving = true;
  showMessage(elements.registrationProxyError, "");
  renderSelfRegistrationProxy();
  try {
    const payload = await requestJson("/api/modules/kindertraining/registration/proxy", {
      method: "POST",
      body: JSON.stringify({
        groupId: state.groupId,
        sessionDate: state.sessionDate,
        targetAthleteId: id,
        intention,
        expectedRevision: selected.revision,
        ...(noteChanged ? { note: noteDraft } : {}),
      }),
    });
    if (generation !== attendanceSessionGeneration ||
        requestId !== selfRegistrationProxyRequestId) return;
    const saved = payload?.option;
    if (saved?.athlete?.id !== id ||
        !["unknown", "attending", "not_attending", "maybe"].includes(saved.intention) ||
        !Number.isSafeInteger(saved.revision) || saved.revision < 1 ||
        (noteChanged && (saved.note ?? null) !== (noteDraft.trim() || null))) {
      throw new Error("INVALID_PROXY_REGISTRATION_SAVE");
    }
    state.roster.options = state.roster.options.map((option) =>
      option.athlete.id === id ? saved : option);
    if (noteChanged) state.noteDrafts.delete(id);
  } catch (error) {
    if (generation !== attendanceSessionGeneration ||
        requestId !== selfRegistrationProxyRequestId) return;
    showMessage(elements.registrationProxyError,
      error?.status === 409
        ? "Anmeldung zwischenzeitlich geändert oder nicht mehr möglich. Bitte schließen und erneut öffnen."
        : error?.status === 404 || error?.status === 403
          ? "Keine Berechtigung mehr für diese Person oder Gruppe."
          : "Stellvertretende Anmeldung konnte nicht gespeichert werden.");
  } finally {
    if (generation === attendanceSessionGeneration &&
        requestId === selfRegistrationProxyRequestId && selfRegistrationProxy === state) {
      state.saving = false;
      renderSelfRegistrationProxy();
    }
  }
}

async function handleSelfRegistrationClick(event) {
  const generation = attendanceSessionGeneration;
  const control = event.target?.closest?.("[data-registration-group]");
  if (
    !control ||
    !selfRegistrationReady ||
    selfRegistrationLoading
  ) {
    return;
  }
  const groupId = control.dataset.registrationGroup || "";
  const sessionDate = control.dataset.registrationDate || "";
  const noteOnly = control.dataset.registrationNoteSave === "true";
  const clickedIntention = control.dataset.intention || "";
  if (
    !groupId ||
    !sessionDate ||
    (!noteOnly && !["unknown", "attending", "not_attending", "maybe"].includes(clickedIntention))
  ) {
    return;
  }
  const optionKey = groupId + "|" + sessionDate;
  if (selfRegistrationSavingKeys.has(optionKey)) return;

  const option = selfRegistrationOptions.find(
    (candidate) =>
      candidate.group.id === groupId &&
      candidate.sessionDate === sessionDate,
  );
  if (!option || option.sessionState === "cancelled" ||
      option.registrationWindow?.mayEdit === false) return;
  const intention = noteOnly ? option.intention : clickedIntention;
  const noteDraft = selfRegistrationNoteDrafts.get(optionKey);
  const noteChanged = noteDraft !== undefined &&
    noteDraft.trim() !== (option.note || "");
  if (noteOnly && !noteChanged) return;
  if (!noteOnly && option.intention === intention && !noteChanged) return;

  const previous = option;
  selfRegistrationSavingKeys.add(optionKey);
  selfRegistrationOptions = selfRegistrationOptions.map((candidate) =>
    candidate.group.id === groupId &&
    candidate.sessionDate === sessionDate
      ? { ...candidate, intention }
      : candidate,
  );
  showMessage(elements.registrationMessage, "");
  showMessage(elements.registrationSuccess, "");
  renderSelfRegistration();
  refreshAppAvailability();

  try {
    const payload = await requestJson(
      "/api/modules/kindertraining/registration",
      {
        method: "POST",
        body: JSON.stringify({
          expectedRevision: previous.revision,
          groupId,
          intention,
          sessionDate,
          ...(noteChanged ? { note: noteDraft } : {}),
        }),
      },
    );
    if (generation !== attendanceSessionGeneration) return;
    const saved = payload?.option;
    if (!isSelfRegistrationOption(saved, sessionDate) ||
        (noteChanged && (saved.note ?? null) !== (noteDraft.trim() || null))) {
      throw new Error("INVALID_SELF_REGISTRATION_SAVE");
    }
    selfRegistrationOptions = selfRegistrationOptions.map((candidate) =>
      candidate.group.id === groupId &&
      candidate.sessionDate === sessionDate
        ? { ...saved, ...(previous.registrationWindow
            ? { registrationWindow: previous.registrationWindow } : {}) }
        : candidate,
    );
    if (noteChanged) selfRegistrationNoteDrafts.delete(optionKey);

  } catch (error) {
    if (generation !== attendanceSessionGeneration) return;
    selfRegistrationOptions = selfRegistrationOptions.map((candidate) =>
      candidate.group.id === groupId &&
      candidate.sessionDate === sessionDate
        ? previous
        : candidate,
    );
    if (
      error?.status === 409 &&
      error?.code === "TRAINING_REGISTRATION_CONFLICT"
    ) {
      selfRegistrationConflictReloadPending = true;
      showMessage(
        elements.registrationMessage,
        "Die Anmeldung wurde zwischenzeitlich geändert. Die aktuelle Woche wird nach den laufenden Speicherungen neu geladen.",
      );
      return;
    }
    showMessage(
      elements.registrationMessage,
      error?.status === 404
        ? "Die Trainingsgruppe ist für diesen Tag nicht mehr verfügbar."
        : error?.status === 409
          ? "Für dieses Training ist die Selbstanmeldung nicht mehr möglich."
          : "Die Trainingsanmeldung konnte nicht gespeichert werden.",
    );
  } finally {
    if (generation === attendanceSessionGeneration) {
      selfRegistrationSavingKeys.delete(optionKey);
      renderSelfRegistration();
      refreshAppAvailability();

      if (
        selfRegistrationConflictReloadPending &&
        selfRegistrationSavingKeys.size === 0
      ) {
        selfRegistrationConflictReloadPending = false;
        await loadSelfRegistration();
      }
    }
  }
}

async function moveSelfRegistrationWeek(offset) {
  if (selfRegistrationLoading || selfRegistrationSavingKeys.size > 0) return;
  if ((selfRegistrationNoteDrafts.size > 0 || compactFailures.size > 0) &&
      !window.confirm("Ungespeicherte Anmeldungen oder Hinweise verwerfen und die Woche wechseln?")) {
    return;
  }
  compactFailures.clear();
  selfRegistrationNoteDrafts.clear();
  selfRegistrationWeekStart =
    offset === 0
      ? localWeekStart(new Date())
      : shiftIsoDate(
          selfRegistrationWeekStart || localWeekStart(new Date()),
          offset * 7,
        );
  renderSelfRegistrationWeekLabel();
  await loadSelfRegistration();
}

function isoRegistrationWeekLabel(isoDate) {
  // The ISO week-year is the year containing Thursday of the selected week.
  const thursday = new Date(isoDate + "T12:00:00Z");
  thursday.setUTCDate(thursday.getUTCDate() + 4 - (thursday.getUTCDay() || 7));
  const weekYear = thursday.getUTCFullYear();
  // ISO week 1 contains January 4; compare Thursdays to avoid partial weeks.
  const firstThursday = new Date(Date.UTC(weekYear, 0, 4, 12));
  firstThursday.setUTCDate(
    firstThursday.getUTCDate() + 4 - (firstThursday.getUTCDay() || 7),
  );
  const weekNumber =
    1 + Math.round((thursday.getTime() - firstThursday.getTime()) / 604800000);
  return "KW " + String(weekNumber).padStart(2, "0") + "/" + weekYear;
}

function renderSelfRegistrationWeekLabel() {
  if (!elements.registrationWeekLabel) return;
  const start = selfRegistrationWeekStart || localWeekStart(new Date());
  const end = shiftIsoDate(start, 6);
  elements.registrationWeekLabel.textContent =
    isoRegistrationWeekLabel(start) + " · " +
    germanDate(start) + " – " + germanDate(end);
}

function prepareSelfRegistrationView() {
  if (!selfRegistrationWeekStart) {
    selfRegistrationWeekStart = localWeekStart(new Date());
  }
  renderSelfRegistrationWeekLabel();
  // No speculative data loading: only an authenticated, already
  // authorized screen enters here. Existing request-generation and
  // in-flight guards prevent stale writes and duplicate weekly reads.
  if (selfRegistrationReady && !selfRegistrationLoading &&
      !selfRegistrationWeekLoaded) void loadSelfRegistration();
}

function localWeekStart(date) {
  const copy = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    12,
    0,
    0,
    0,
  );
  const day = copy.getDay();
  copy.setDate(copy.getDate() - (day === 0 ? 6 : day - 1));
  return localIsoDate(copy);
}

function registrationWeekDates(weekStart) {
  return Array.from({ length: 7 }, (_, index) =>
    shiftIsoDate(weekStart, index),
  );
}

function shiftIsoDate(value, days) {
  const parts = String(value).split("-").map(Number);
  if (
    parts.length !== 3 ||
    !Number.isSafeInteger(parts[0]) ||
    !Number.isSafeInteger(parts[1]) ||
    !Number.isSafeInteger(parts[2])
  ) {
    return value;
  }
  const date = new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0, 0);
  date.setDate(date.getDate() + days);
  return localIsoDate(date);
}

function germanWeekday(value) {
  const parts = String(value).split("-").map(Number);
  if (parts.length !== 3) return "";
  const date = new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0, 0);
  return new Intl.DateTimeFormat("de-AT", { weekday: "long" }).format(date);
}

`;
