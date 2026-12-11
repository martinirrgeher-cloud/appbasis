import { describe, expect, it } from "vitest";

import {
  ULC_LINZ_APP_CSS,
  ULC_LINZ_APP_HTML,
  ULC_LINZ_APP_SCRIPT,
} from "../worker/ui";

describe("ULC weekly self-registration and account switching", () => {
  it("shows ISO calendar week and week-year across year boundaries without changing navigation", () => {
    const start = ULC_LINZ_APP_SCRIPT.indexOf("function isoRegistrationWeekLabel(isoDate)");
    const end = ULC_LINZ_APP_SCRIPT.indexOf("\nfunction renderSelfRegistrationWeekLabel()", start);
    expect(start).toBeGreaterThanOrEqual(0);
    expect(end).toBeGreaterThan(start);
    const functionSource = ULC_LINZ_APP_SCRIPT.slice(start, end);
    const weekLabel = new Function(functionSource + "\nreturn isoRegistrationWeekLabel;")() as
      (date: string) => string;

    expect(weekLabel("2020-12-28")).toBe("KW 53/2020");
    expect(weekLabel("2021-01-01")).toBe("KW 53/2020");
    expect(weekLabel("2021-01-04")).toBe("KW 01/2021");
    expect(weekLabel("2026-12-28")).toBe("KW 53/2026");
    expect(weekLabel("2027-01-04")).toBe("KW 01/2027");
    const labelSource = ULC_LINZ_APP_SCRIPT.slice(
      ULC_LINZ_APP_SCRIPT.indexOf("function renderSelfRegistrationWeekLabel()"),
      ULC_LINZ_APP_SCRIPT.indexOf("\nfunction prepareSelfRegistrationView()"),
    );
    expect(labelSource).toContain("isoRegistrationWeekLabel(start)");
    expect(labelSource).toContain("germanDate(start) + \" – \" + germanDate(end)");
    expect(ULC_LINZ_APP_HTML).toContain('id="registration-week-prev"');
    expect(ULC_LINZ_APP_HTML).toContain('id="registration-week-next"');
    expect(ULC_LINZ_APP_HTML).toContain('id="registration-week-current"');
    expect(ULC_LINZ_APP_HTML).toContain('id="registration-reload"');
  });

  it("announces the entire selected week without replacing the existing navigation", () => {
    expect(ULC_LINZ_APP_HTML).toContain(
      'id="registration-week-label" role="status" aria-live="polite" aria-atomic="true"',
    );
    expect(ULC_LINZ_APP_HTML).toContain('id="registration-week-prev"');
    expect(ULC_LINZ_APP_HTML).toContain('id="registration-week-next"');
    expect(ULC_LINZ_APP_HTML).toContain('id="registration-week-current"');
    expect(ULC_LINZ_APP_HTML).toContain('id="registration-list" aria-live="polite"');
    expect(ULC_LINZ_APP_SCRIPT).toContain("elements.registrationWeekLabel.textContent");
  });

  it("uses explicit 160-character day notes with draft recovery for own and colleague registration", () => {
    expect(ULC_LINZ_APP_HTML).toContain('id="registration-proxy-note"');
    expect(ULC_LINZ_APP_HTML).toContain('id="registration-proxy-note-save"');
    expect(ULC_LINZ_APP_HTML).toContain('maxlength="160"');
    expect(ULC_LINZ_APP_CSS).toContain(".registration-note-editor");
    expect(ULC_LINZ_APP_SCRIPT).toContain("let selfRegistrationNoteDrafts = new Map();");
    expect(ULC_LINZ_APP_SCRIPT).toContain("noteInput.maxLength = 160;");
    expect(ULC_LINZ_APP_SCRIPT).toContain("noteSave.dataset.registrationNoteSave");
    expect(ULC_LINZ_APP_SCRIPT).toContain("const noteOnly = control.dataset.registrationNoteSave");
    expect(ULC_LINZ_APP_SCRIPT).toContain("const noteChanged = noteDraft !== undefined");
    expect(ULC_LINZ_APP_SCRIPT).toContain('...(noteChanged ? { note: noteDraft } : {})');
    expect(ULC_LINZ_APP_SCRIPT).toContain("selfRegistrationNoteDrafts.delete(optionKey)");
    expect(ULC_LINZ_APP_SCRIPT).toContain("selfRegistrationNoteDrafts.clear()");
    expect(ULC_LINZ_APP_SCRIPT).toContain("Ungespeicherte Anmeldehinweise");
    expect(ULC_LINZ_APP_SCRIPT).toContain("state.noteDrafts.delete(id)");
    expect(ULC_LINZ_APP_SCRIPT).toContain("participant.registrationNote");
    expect(ULC_LINZ_APP_SCRIPT).toContain('dayNote.textContent = "Hinweis: "');
    expect(ULC_LINZ_APP_SCRIPT).not.toContain("dayNote.innerHTML");
  });


  it("protects note drafts and in-flight note saves across sign-out and dialog dismissal", () => {
    const signOutStart = ULC_LINZ_APP_SCRIPT.indexOf("async function handleSignOut()");
    const signOutEnd = ULC_LINZ_APP_SCRIPT.indexOf("async function acceptSession", signOutStart);
    const signOut = ULC_LINZ_APP_SCRIPT.slice(signOutStart, signOutEnd);
    const savingGuard = signOut.indexOf("selfRegistrationSavingKeys.size > 0 || selfRegistrationProxy?.saving");
    const draftGuard = signOut.indexOf("selfRegistrationNoteDrafts.size > 0 ||");
    const lock = signOut.indexOf("setAuthenticatedAppInteractionLocked(true)");
    const revoke = signOut.indexOf('requestJson("/api/auth/sign-out", { method: "POST" })');

    expect(savingGuard).toBeGreaterThanOrEqual(0);
    expect(draftGuard).toBeGreaterThan(savingGuard);
    expect(lock).toBeGreaterThan(draftGuard);
    expect(revoke).toBeGreaterThan(lock);
    expect(signOut).toContain("selfRegistrationProxy?.noteDrafts?.size");
    expect(signOut).toContain("Ungespeicherte Anmeldehinweise verwerfen und abmelden?");
    expect(ULC_LINZ_APP_SCRIPT).toContain("function requestCloseSelfRegistrationProxy()");
    const closeStart = ULC_LINZ_APP_SCRIPT.indexOf("function requestCloseSelfRegistrationProxy()");
    const closeEnd = ULC_LINZ_APP_SCRIPT.indexOf("function closeSelfRegistrationProxy()", closeStart);
    const close = ULC_LINZ_APP_SCRIPT.slice(closeStart, closeEnd);
    expect(close.indexOf("selfRegistrationProxy?.saving")).toBeGreaterThanOrEqual(0);
    expect(close.indexOf("selfRegistrationProxy?.noteDrafts?.size")).toBeGreaterThan(
      close.indexOf("selfRegistrationProxy?.saving"),
    );
    const cancelStart = ULC_LINZ_APP_SCRIPT.indexOf(
      'elements.registrationProxyDialog?.addEventListener("cancel",',
    );
    const cancelEnd = ULC_LINZ_APP_SCRIPT.indexOf(
      'elements.registrationProxyDialog?.addEventListener("close",', cancelStart,
    );
    const cancel = ULC_LINZ_APP_SCRIPT.slice(cancelStart, cancelEnd);
    expect(cancel).toContain("if (selfRegistrationProxy?.saving)");
    expect(cancel).toContain("event.preventDefault()");
    expect(cancel).toContain("selfRegistrationProxy?.noteDrafts?.size");
  });

  it("keeps colleague proxy selection separate from the already accepted own registration flow", () => {
    expect(ULC_LINZ_APP_HTML).toContain('id="registration-proxy-dialog"');
    expect(ULC_LINZ_APP_HTML).toContain('id="registration-proxy-athlete"');
    expect(ULC_LINZ_APP_HTML).toContain('data-registration-proxy-intention="attending"');
    expect(ULC_LINZ_APP_CSS).toContain(".registration-proxy-dialog");
    expect(ULC_LINZ_APP_SCRIPT).toContain("async function openSelfRegistrationProxy(groupId, sessionDate)");
    expect(ULC_LINZ_APP_SCRIPT).toContain("async function saveSelfRegistrationProxy(intention)");
    expect(ULC_LINZ_APP_SCRIPT).toContain("function closeSelfRegistrationProxy()");
    expect(ULC_LINZ_APP_SCRIPT).toContain("selfRegistrationProxyRequestId += 1;");
    expect(ULC_LINZ_APP_SCRIPT).toContain("if (generation !== attendanceSessionGeneration ||");
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      '"/api/modules/kindertraining/registration/proxy?groupId="',
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      'requestJson("/api/modules/kindertraining/registration/proxy", {',
    );
    const proxyStart = ULC_LINZ_APP_SCRIPT.indexOf(
      "async function openSelfRegistrationProxy(groupId, sessionDate)",
    );
    const proxyEnd = ULC_LINZ_APP_SCRIPT.indexOf(
      "\nasync function saveSelfRegistrationProxy(", proxyStart,
    );
    expect(proxyStart).toBeGreaterThanOrEqual(0);
    expect(ULC_LINZ_APP_SCRIPT.slice(proxyStart, proxyEnd)).toContain(
      "entry.group.id === groupId && entry.sessionDate === sessionDate",
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain("targetAthleteId: id,");
    expect(ULC_LINZ_APP_SCRIPT).toContain("expectedRevision: selected.revision");
    expect(ULC_LINZ_APP_SCRIPT).toContain("closeSelfRegistrationProxy();");
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      '"/api/modules/kindertraining/registration",',
    );
  });


  it("keeps sign-out directly reachable and resolves local work before revoking the session", () => {
    expect(ULC_LINZ_APP_HTML).toContain('id="app-sign-out"');
    expect(ULC_LINZ_APP_HTML).toContain('id="password-sign-out"');
    expect(ULC_LINZ_APP_HTML).toContain("Abmelden / Benutzer wechseln");
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "secondaryAvailable > 0 || elements.appSignOut !== null",
    );

    const signOutStart = ULC_LINZ_APP_SCRIPT.indexOf(
      "async function handleSignOut()",
    );
    const signOutEnd = ULC_LINZ_APP_SCRIPT.indexOf(
      "\nasync function acceptSession",
      signOutStart,
    );
    const signOutScript = ULC_LINZ_APP_SCRIPT.slice(signOutStart, signOutEnd);
    const closeEditorIndex = signOutScript.indexOf(
      "await closeTrainingPlanEditor(false)",
    );
    const closeBlockIndex = signOutScript.indexOf(
      "await prepareTrainingBlockForSessionEnd()",
    );
    const closeExerciseIndex = signOutScript.indexOf(
      "prepareExerciseCatalogForSessionEnd()",
    );
    const countdownDecisionIndex = signOutScript.indexOf(
      "Der Countdown läuft noch. Wirklich abmelden und den Countdown beenden?",
    );
    const lockIndex = signOutScript.indexOf(
      "setAuthenticatedAppInteractionLocked(true)",
    );
    const revokeIndex = signOutScript.indexOf(
      'requestJson("/api/auth/sign-out", { method: "POST" })',
    );

    expect(signOutStart).toBeGreaterThanOrEqual(0);
    expect(signOutEnd).toBeGreaterThan(signOutStart);
    expect(closeEditorIndex).toBeGreaterThanOrEqual(0);
    expect(closeBlockIndex).toBeGreaterThan(closeEditorIndex);
    expect(closeExerciseIndex).toBeGreaterThan(closeBlockIndex);
    expect(countdownDecisionIndex).toBeGreaterThan(closeExerciseIndex);
    expect(lockIndex).toBeGreaterThan(countdownDecisionIndex);
    expect(revokeIndex).toBeGreaterThan(lockIndex);
    expect(signOutScript).toContain("resetCountdown();");
    expect(signOutScript).toContain('setTrainingPlanSessionIdentity("");');
    expect(signOutScript).toContain("resetAttendanceSessionState();");
    expect(signOutScript).toContain("resetMasterdataSessionState();");
    expect(signOutScript).toContain("resetTrainingBlockSessionState();");
    expect(signOutScript).toContain("resetExerciseCatalogSessionState();");
    expect(signOutScript).toContain("resetTrainingPlanSessionState();");
    expect(signOutScript).toContain('showView("login");');
    expect(signOutScript).toContain(
      "setAuthenticatedAppInteractionLocked(false)",
    );
    expect(signOutScript).toContain('elements.currentPassword.value = "";');
    expect(signOutScript).toContain('elements.newPassword.value = "";');
    expect(signOutScript).toContain('elements.confirmPassword.value = "";');
    expect(signOutScript).not.toContain("window.location.reload();");
  });

  it("clears identity-scoped masterdata and invalidates stale loads on account switch", () => {
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "let masterdataSessionGeneration = 0;",
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "masterdataSessionGeneration += 1;",
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain("masterdataSnapshot = null;");
    expect(ULC_LINZ_APP_SCRIPT).toContain("trainerIdentityBindings = [];");
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "elements.trainerUserForm?.reset();",
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "if (generation !== masterdataSessionGeneration) return false;",
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "if (generation !== masterdataSessionGeneration) return;",
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "elements.athleteList?.replaceChildren();",
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "elements.trainerIdentityList?.replaceChildren();",
    );
  });

  it("invalidates attendance and registration requests across account switches", () => {
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "let attendanceSessionGeneration = 0;",
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "attendanceSessionGeneration += 1;",
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "const generation = attendanceSessionGeneration;",
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "if (generation !== attendanceSessionGeneration) return;",
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "if (generation === attendanceSessionGeneration) {",
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "selfRegistrationOptions = [];",
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "kindertrainingSnapshot = null;",
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "elements.kindertrainingParticipants.replaceChildren();",
    );
  });

  it("shows a Monday-to-Sunday registration week with direct week navigation", () => {
    expect(ULC_LINZ_APP_HTML).toContain('id="registration-week-prev"');
    expect(ULC_LINZ_APP_HTML).toContain('id="registration-week-next"');
    expect(ULC_LINZ_APP_HTML).toContain('id="registration-week-current"');
    expect(ULC_LINZ_APP_HTML).toContain('id="registration-week-label"');
    expect(ULC_LINZ_APP_HTML).not.toContain('id="registration-date"');
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "const dates = registrationWeekDates(weekStart);",
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain("Promise.all(");
    // Bootstrap keeps a single rights/format probe; the seven-day week is
    // fetched only after the authorized registration view is opened.
    const bootstrap = ULC_LINZ_APP_SCRIPT.slice(
      ULC_LINZ_APP_SCRIPT.indexOf("async function bootstrapSelfRegistration() {"),
      ULC_LINZ_APP_SCRIPT.indexOf("async function loadSelfRegistration("),
    );
    expect(bootstrap).toContain("isSelfRegistrationOption(option, probeDate)");
    expect(bootstrap).not.toContain("await loadSelfRegistration(");
    expect(ULC_LINZ_APP_SCRIPT).toContain("selfRegistrationWeekLoaded = true;");
    expect(ULC_LINZ_APP_SCRIPT).toContain("prefetched.has(sessionDate)");
    expect(ULC_LINZ_APP_SCRIPT).toContain("Array.from({ length: 7 }");
    expect(ULC_LINZ_APP_SCRIPT).toContain("offset * 7");
    expect(ULC_LINZ_APP_CSS).toContain(".registration-week-nav {");
    expect(ULC_LINZ_APP_CSS).toContain(".registration-day__head {");
  });

  it("keys registration updates by both group and date", () => {
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "button.dataset.registrationDate = option.sessionDate;",
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "candidate.group.id === groupId &&\n      candidate.sessionDate === sessionDate",
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      'const optionKey = groupId + "|" + sessionDate;',
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "selfRegistrationSavingKeys.add(optionKey);",
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "? { ...candidate, intention }",
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "sessionDate,\n          ...(noteChanged ? { note: noteDraft } : {}),\n        }),",
    );
  });

  it("keeps registration responsive while individual days save in the background", () => {
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "let selfRegistrationSavingKeys = new Set();",
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "const optionSaving = selfRegistrationSavingKeys.has(optionKey);",
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      'current.dataset.saving = optionSaving ? "true" : "false";',
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      '" – wird gespeichert"',
    );
    expect(ULC_LINZ_APP_SCRIPT).not.toContain(
      '(optionSaving ? " · speichert …" : "")',
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "selfRegistrationSavingKeys.delete(optionKey);",
    );
    expect(ULC_LINZ_APP_SCRIPT).not.toContain(
      "selfRegistrationSavingKey !== null",
    );
  });

  it("does not inject a success banner after normal registration saves", () => {
    const handlerStart = ULC_LINZ_APP_SCRIPT.indexOf(
      "async function handleSelfRegistrationClick(event)",
    );
    const handlerEnd = ULC_LINZ_APP_SCRIPT.indexOf(
      "\nasync function moveSelfRegistrationWeek",
      handlerStart,
    );
    const handler = ULC_LINZ_APP_SCRIPT.slice(handlerStart, handlerEnd);

    expect(handler).not.toContain(
      "showMessage(\n      elements.registrationSuccess,\n      germanWeekday(saved.sessionDate)",
    );
  });

  it("defers conflict reloads until all concurrent registration saves settle", () => {
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "let selfRegistrationConflictReloadPending = false;",
    );

    const handlerStart = ULC_LINZ_APP_SCRIPT.indexOf(
      "async function handleSelfRegistrationClick(event)",
    );
    const handlerEnd = ULC_LINZ_APP_SCRIPT.indexOf(
      "\nasync function moveSelfRegistrationWeek",
      handlerStart,
    );
    const handler = ULC_LINZ_APP_SCRIPT.slice(handlerStart, handlerEnd);
    const conflictIndex = handler.indexOf(
      "selfRegistrationConflictReloadPending = true;",
    );
    const deleteIndex = handler.lastIndexOf(
      "selfRegistrationSavingKeys.delete(optionKey);",
    );
    const settledIndex = handler.indexOf(
      "selfRegistrationSavingKeys.size === 0",
      deleteIndex,
    );
    const reloadIndex = handler.indexOf(
      "await loadSelfRegistration();",
      settledIndex,
    );

    expect(conflictIndex).toBeGreaterThanOrEqual(0);
    expect(deleteIndex).toBeGreaterThan(conflictIndex);
    expect(settledIndex).toBeGreaterThan(deleteIndex);
    expect(reloadIndex).toBeGreaterThan(settledIndex);
    expect(handler).not.toContain(
      "selfRegistrationSavingKeys.delete(optionKey);\n      await loadSelfRegistration();",
    );
  });

  it("renders trainer attendance as a whole week with registration and actual attendance separated", () => {
    expect(ULC_LINZ_APP_HTML).toContain('id="kindertraining-week-prev"');
    expect(ULC_LINZ_APP_HTML).toContain('id="kindertraining-week-next"');
    expect(ULC_LINZ_APP_HTML).toContain('id="kindertraining-week-current"');
    expect(ULC_LINZ_APP_HTML).toContain('id="kindertraining-week-label"');
    expect(ULC_LINZ_APP_HTML).toContain('id="kindertraining-week-save"');
    expect(ULC_LINZ_APP_HTML).not.toContain('id="kindertraining-date"');
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "kindertrainingWeekSnapshots = snapshots;",
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      '"Voranmeldung: " +',
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      '"Voranmeldung: " + kindertrainingRegistrationLabel(participant.intention)',
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "let kindertrainingWeekDirtyDates = new Set();",
    );
    expect(ULC_LINZ_APP_SCRIPT).toContain("Promise.allSettled(");
    expect(ULC_LINZ_APP_SCRIPT).toContain(
      "kindertrainingWeekDirtyDates.add(sessionDate);",
    );
    expect(ULC_LINZ_APP_CSS).toContain(".kindertraining-week-savebar {");
    expect(ULC_LINZ_APP_CSS).toContain("position: sticky;");
  });
});
