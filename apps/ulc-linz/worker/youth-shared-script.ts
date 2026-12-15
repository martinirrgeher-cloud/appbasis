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
`;
