/**
 * B09 – a single stateless code path shared by U12, U14 and Kindertraining.
 * Embedded once into the existing app script; NOT a module that owns session state.
 * It may not read group, identity, network, edit-revision or autosave globals.
 * Keep exact schema/CSV and phone security behavior when extending this file.
 */
export const ULC_YOUTH_SHARED_SCRIPT = `
/* B09: one production implementation of stateless youth validation and formatting.
 * The U12/U14/Kids controllers still own their own CAS, calendars and state. */
function youthSharedValidGroup(group) {
  return !!group && typeof group === "object" &&
    typeof group.id === "string" && group.id.length > 0 &&
    typeof group.name === "string" && group.name.length > 0 &&
    (group.shortName === null || typeof group.shortName === "string");
}


function youthSharedValidSnapshot(snapshot, date, groupId, validateGroup, statuses) {
  if (!snapshot || typeof snapshot !== "object" ||
      snapshot.sessionDate !== date || !validateGroup(snapshot.group) ||
      snapshot.group.id !== groupId || !Array.isArray(snapshot.participants) ||
      !Array.isArray(snapshot.contentTitles) || snapshot.contentTitles.length > 5 ||
      !snapshot.contentTitles.every((title) =>
        typeof title === "string" && title.length > 0 &&
        title.length <= 120 && title.trim() === title) ||
      !Array.isArray(snapshot.contentItems) ||
      snapshot.contentItems.length !== snapshot.contentTitles.length ||
      !snapshot.contentItems.every((meta, i) =>
        meta && typeof meta === "object" &&
        typeof meta.code === "string" && typeof meta.detail === "string" &&
        meta.detail.length <= 200 && meta.detail.trim() === meta.detail &&
        (meta.code === "" || /^[a-z][a-z0-9_]{0,79}$/.test(meta.code)))) return false;
  if (snapshot.trainers !== undefined && (!Array.isArray(snapshot.trainers) ||
      snapshot.trainers.length > 100 ||
      new Set(snapshot.trainers.map((trainer) => trainer?.trainerId)).size !== snapshot.trainers.length ||
      !snapshot.trainers.every((trainer) => trainer &&
        typeof trainer.trainerId === "string" && trainer.trainerId.length > 0 &&
        typeof trainer.firstName === "string" && typeof trainer.lastName === "string" &&
        typeof trainer.present === "boolean"))) return false;
  if (snapshot.session !== null && (
      typeof snapshot.session !== "object" ||
      typeof snapshot.session.revision !== "string" ||
      !["scheduled", "cancelled"].includes(snapshot.session.state) ||
      (snapshot.session.note !== null && (typeof snapshot.session.note !== "string" || snapshot.session.note.length > 3000)))) return false;
  const ids = new Set();
  for (const person of snapshot.participants) {
    if (!person || typeof person.athleteId !== "string" || !person.athleteId ||
        typeof person.firstName !== "string" || typeof person.lastName !== "string" ||
        !statuses.includes(person.status) ||
        !Array.isArray(person.contentSlots) ||
        person.contentSlots.length > snapshot.contentTitles.length ||
        new Set(person.contentSlots).size !== person.contentSlots.length ||
        !person.contentSlots.every((slot) => Number.isInteger(slot) &&
          slot >= 1 && slot <= snapshot.contentTitles.length) ||
        (person.status !== "present" && person.contentSlots.length > 0) ||
        (person.notes !== null && typeof person.notes !== "string") ||
        !Array.isArray(person.contacts) ||
        !person.contacts.every((contact) =>
          contact && typeof contact.id === "string" &&
          typeof contact.contactName === "string" &&
          typeof contact.phone === "string" &&
          typeof contact.isEmergency === "boolean" &&
          (contact.priority === undefined ||
            (Number.isSafeInteger(contact.priority) && contact.priority >= 1 &&
             contact.priority <= 1000)) &&
          (contact.relationship === null || typeof contact.relationship === "string") &&
          (contact.notes === null || typeof contact.notes === "string")) ||
        ids.has(person.athleteId)) return false;
    ids.add(person.athleteId);
  }
  return true;
}


function youthSharedDialablePhone(rawPhone) {
  if (typeof rawPhone !== "string") return null;
  const phone = rawPhone.trim();
  // The domestic trunk prefix in +43 (0)664 must not be dialed as +430664.
  // Only strip the documented optional (0) pattern for known country codes
  // that drop the leading zero internationally. For others, fail closed:
  // some countries (e.g. Italy) use a significant domestic zero.
  const optionalTrunk = /^\\+(43|49|41|44)\\s*\\(0\\)\\s*/.exec(phone);
  let dial = phone;
  if (optionalTrunk) {
    const localNumber = phone.slice(optionalTrunk[0].length);
    if (!/^[1-9]/.test(localNumber)) return null;
    dial = "+" + optionalTrunk[1] + localNumber;
  } else if (phone.includes("(0)")) {
    return null; // Never guess whether a parenthesized zero is significant.
  }
  if (!dial || !dial.split("").every((char, index) =>
      (char >= "0" && char <= "9") ||
      " ()/.-".includes(char) || (index === 0 && char === "+"))) return null;
  const digits = dial.split("").filter((char) => char >= "0" && char <= "9").join("");
  if (digits.length < 3 || digits.length > 15) return null;
  return "tel:" + (dial.startsWith("+") ? "+" : "") + digits;
}


function youthSharedStatisticsCsvValue(value) {
  const text = String(value ?? "");
  // Protect spreadsheet consumers against formula injection in names and labels.
  const safe = /^[\\s]*[=+@\\-\\t\\r]/.test(text) ? "'" + text : text;
  return '"' + safe.replace(/"/g, '""') + '"';
}


function youthSharedDisplayedAttendanceStatus(person, checked, touched) {
  return touched ? (checked ? "present" : "absent") : person.status;
}


function youthSharedStatisticsDefaultRange() {
  const today = new Date();
  const day = today.getDate();
  const start = new Date(today.getFullYear(), today.getMonth() - 3, 1);
  const endOfMonth = new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate();
  start.setDate(Math.min(day, endOfMonth));
  return { from: localIsoDate(start), to: localIsoDate(today) };
}


function youthSharedStatisticsRows(report) {
  const rows = [["Bereich", "Datum/Monat", "Name/Kategorie", "Kennzahl", "Wert", "Zusatz"]];
  const add = (...cells) => rows.push(cells);
  add("Übersicht", "", "", "Trainings", report.summary.trainings, "");
  add("Übersicht", "", "", "Anwesenheiten", report.summary.attendance, "");
  add("Übersicht", "", "", "Trainer-Einsätze", report.summary.trainerAttendances, "");
  add("Übersicht", "", "", "Kategorien", report.summary.categories, "");
  add("Übersicht", "", "", "Geklärte Status", report.summary.evaluatedStatuses, "");
  add("Übersicht", "", "", "Offene Status", report.summary.openStatuses, "");
  for (const month of report.months) {
    add("Monate", month.month, "", "Trainings", month.trainings, "");
    add("Monate", month.month, "", "Anwesenheiten", month.attendance, "");
    add("Monate", month.month, "", "Trainer-Einsätze", month.trainerAttendances, "");
  }
  for (const training of report.trainings) {
    add("Trainings", training.date, "", "Anwesende", training.presentCount, "");
    add("Trainings", training.date, "", "Erfasste", training.registeredCount, "");
    add("Trainings", training.date, "", "Offene", training.openCount, "");
    add("Trainings", training.date, "", "Kategorien", training.categoryCount, "");
    add("Trainings", training.date, "", "Trainer", training.trainerPresentCount, "");
  }
  for (const athlete of report.athletes) {
    const name = athlete.lastName + " " + athlete.firstName;
    add("Athleten", "", name, "Anwesend", athlete.attended, "");
    add("Athleten", "", name, "Gewertet", athlete.evaluated, "");
    add("Athleten", "", name, "Offen", athlete.openCount, "");
    add("Athleten", "", name, "Quote (%)", athlete.attendancePercent ?? "", "");
    for (const category of athlete.categories || []) {
      add("Athleten-Kategorien", "", name, category.label, category.count, "");
    }
  }
  for (const category of report.categories) {
    add("Kategorien", "", category.label, "Trainings", category.trainings, "");
    add("Kategorien", "", category.label, "Zuordnungen", category.assignments, "");
  }
  for (const trainer of report.trainers) {
    add("Trainer", "", trainer.lastName + " " + trainer.firstName, "Einsätze", trainer.attended, "");
  }
  if (report.summary.unidentifiedTrainerAttendances > 0) {
    add("Trainer", "", "Nicht mehr zuordenbar", "Einsätze",
      report.summary.unidentifiedTrainerAttendances, "");
  }
  return rows;
}

function youthSharedRenderStatistics(report, ui, prefix, label, appendLine, formatDate) {
  if (!report || !report.summary || !Array.isArray(report.trainings) ||
      !Array.isArray(report.months) || !Array.isArray(report.athletes) ||
      !Array.isArray(report.categories) || !Array.isArray(report.trainers)) {
    throw new Error(label + "_STATISTICS_INVALID");
  }
  ui.statsSummary?.replaceChildren();
  const assessed = report.summary.evaluatedStatuses;
  const open = report.summary.openStatuses;
  if (!Number.isSafeInteger(assessed) || assessed < 0 ||
      !Number.isSafeInteger(open) || open < 0) {
    throw new Error(label + "_STATISTICS_INVALID");
  }
  if (ui.statsCompleteness) {
    const total = assessed + open;
    ui.statsCompleteness.textContent =
      "Status geklärt: " + assessed + " von " + total +
      " vorhandenen Anwesenheitseinträgen · " + open + " offen. " +
      "Nicht angelegte Einträge werden nicht als Fehlzeiten gewertet.";
  }
  const kpis = [
    ["Trainings", report.summary.trainings],
    ["Anwesenheiten", report.summary.attendance],
    ["Trainer-Einsätze", report.summary.trainerAttendances],
    ["Kategorien", report.summary.categories],
  ];
  for (const [label, count] of kpis) {
    const card = document.createElement("div");
    card.className = prefix + "-statistics-kpi";
    const strong = document.createElement("strong");
    strong.textContent = String(count);
    const small = document.createElement("small");
    small.textContent = label;
    card.append(strong, small);
    ui.statsSummary?.append(card);
  }
  ui.statsMonths?.replaceChildren();
  ui.statsTrainings?.replaceChildren();
  ui.statsAthletes?.replaceChildren();
  ui.statsCategories?.replaceChildren();
  ui.statsTrainers?.replaceChildren();
  for (const month of report.months) {
    const label = month.month.slice(5) + "." + month.month.slice(0, 4);
    const average = month.trainings === 0 ? "–" :
      (month.attendance / month.trainings).toLocaleString("de-AT", {
        maximumFractionDigits: 1,
      });
    appendLine(ui.statsMonths, label,
      month.attendance + " Anwesenheiten",
      month.trainings + " Trainings · Ø " + average + " anwesend · " +
        month.trainerAttendances + " Trainer-Einsätze");
  }
  for (const training of report.trainings) {
    appendLine(
      ui.statsTrainings, formatDate(training.date),
      training.presentCount + " anwesend",
      training.categoryCount + " Kategorien · " +
        (training.registeredCount - training.openCount) + " / " +
        training.registeredCount + " Status geklärt · " +
        training.trainerPresentCount + " Trainer",
    );
  }
  for (const athlete of report.athletes) {
    const details = document.createElement("details");
    details.className = prefix + "-statistics-athlete";
    const summary = document.createElement("summary");
    summary.className = "ab-disclosure";
    const name = document.createElement("span");
    name.textContent = athlete.lastName + " " + athlete.firstName;
    const count = document.createElement("strong");
    count.textContent = athlete.attended + " / " + athlete.evaluated +
      (athlete.attendancePercent === null ? " · –" : " · " + athlete.attendancePercent + " %");
    summary.append(name, count);
    const contents = document.createElement("div");
    contents.className = prefix + "-statistics-athlete__detail";
    const explanation = document.createElement("small");
    explanation.textContent = "Quote: anwesend / (anwesend + abwesend + entschuldigt). " +
      "Offene und nicht vorhandene Einträge zählen nicht als Fehlzeit.";
    contents.append(explanation);
    if (athlete.openCount > 0) {
      const openStatus = document.createElement("small");
      openStatus.textContent = athlete.openCount + " vorhandene Einträge noch offen";
      contents.append(openStatus);
    }
    if (!Array.isArray(athlete.categories) || athlete.categories.length === 0) {
      const empty = document.createElement("small");
      empty.textContent = "Keine standardisierten Trainingsinhalte zugeordnet.";
      contents.append(empty);
    } else {
      for (const category of athlete.categories) {
        const row = document.createElement("div");
        const label = document.createElement("span");
        label.textContent = category.label;
        const value = document.createElement("strong");
        value.textContent = category.count + " ×";
        row.append(label, value);
        contents.append(row);
      }
    }
    details.append(summary, contents);
    ui.statsAthletes?.append(details);
  }
  for (const category of report.categories) {
    appendLine(
      ui.statsCategories, category.label, category.trainings + " Trainings",
      category.assignments + " Athleten-Zuordnungen",
    );
  }
  for (const trainer of report.trainers) {
    appendLine(ui.statsTrainers,
      trainer.lastName + " " + trainer.firstName,
      trainer.attended + " Trainings");
  }
  if (report.summary.unidentifiedTrainerAttendances > 0) {
    appendLine(ui.statsTrainers, "Nicht mehr zuordenbar",
      report.summary.unidentifiedTrainerAttendances + " Einsätze",
      "Trainer ist nicht mehr in den Stammdaten vorhanden");
  }
  for (const [list, hasEntries, emptyText] of [
    [ui.statsMonths, report.months.length > 0, "Keine Monatsdaten im Zeitraum."],
    [ui.statsTrainings, report.trainings.length > 0, "Keine gespeicherten " + label + "-Trainings im Zeitraum."],
    [ui.statsAthletes, report.athletes.length > 0, "Keine " + label + "-Athleten im Zeitraum."],
    [ui.statsCategories, report.categories.length > 0, "Keine standardisierten Kategorien verwendet."],
    [ui.statsTrainers, report.trainers.length > 0 ||
      report.summary.unidentifiedTrainerAttendances > 0, "Keine Trainer-Einsätze im Zeitraum."],
  ]) {
    if (!hasEntries && list) {
      const empty = document.createElement("p");
      empty.className = prefix + "-statistics-state";
      empty.textContent = emptyText;
      list.append(empty);
    }
  }
}
`;
