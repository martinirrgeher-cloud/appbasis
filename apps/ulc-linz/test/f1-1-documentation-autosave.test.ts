import { afterEach, describe, expect, it, vi } from "vitest";
import { ULC_TRAINING_DOCUMENTATION_SCRIPT, ULC_TRAINING_DOCUMENTATION_HTML } from "../worker/training-documentation-ui";
import { ULC_TRAINING_PLAN_PERSISTENCE_SCRIPT } from "../worker/training-plan-persistence-controller-script";
import { ULC_U12_SCRIPT } from "../worker/u12-ui";
import { ULC_LINZ_APP_SCRIPT } from "../worker/ui";
import { ULC_EXERCISE_CATALOG_HTML, ULC_EXERCISE_CATALOG_SCRIPT } from "../worker/exercise-catalog-ui";
import { ULC_MASTERDATA_EDITOR_CONTROLLER_SCRIPT } from "../worker/masterdata-editor-controller-script";
import { ULC_LINZ_APP_HTML } from "../worker/ui";

afterEach(() => vi.useRealTimers());

function documentationHarness(write: (url: string, init?: { method?: string; body?: string }) => Promise<unknown>) {
  const script = ULC_TRAINING_DOCUMENTATION_SCRIPT;
  const slice = (from: string, to: string) => {
    const start = script.indexOf(from);
    const end = script.indexOf(to, start + from.length);
    expect(start).toBeGreaterThanOrEqual(0);
    expect(end).toBeGreaterThan(start);
    return script.slice(start, end);
  };
  const basics = slice("function trainingDocumentationIsOffline()", "function isTrainingDocumentationSubject(");
  const markDirty = slice("function markTrainingDocumentationDirty()", "function renderTrainingDocumentationStatusOnly()");
  const save = slice("function saveTrainingDocumentation()", "async function refreshTrainingDocumentationAttendance()");
  const device = { onLine: true };
  const statuses: string[] = [];
  const make = new Function("write", "device", "statuses", `
    let trainingDocumentationSessionGeneration = 1;
    let trainingDocumentationReady = true;
    let trainingDocumentationCanEdit = true;
    let trainingDocumentationDay = {
      subject: { id: "athlete-1" }, sessionDate: "2026-12-13",
      documentation: { id: "doc-1", subjectId: "athlete-1", sessionDate: "2026-12-13",
        currentRevision: 1, status: "draft",
        revision: { note: "", items: [], attendance: [] } }
    };
    let trainingDocumentationDraft = { note: "",
      items: [{ kind: "exercise", name: "Sprint", actualComment: "Vorher" }] };
    let trainingDocumentationDirty = false;
    let trainingDocumentationBusy = false;
    let trainingDocumentationStructureReservation = null;
    let trainingDocumentationSaveBusy = false;
    let trainingDocumentationSaveInFlight = null;
    let trainingDocumentationSaveTimer = null;
    let trainingDocumentationChangeVersion = 0;
    let trainingDocumentationAutoSavePaused = false;
    const TRAINING_DOCUMENTATION_AUTOSAVE_DELAY_MS = 850;
    const navigator = device;
    const trainingDocumentationElements = { saveState: { dataset: {}, textContent: "" },
      message: { textContent: "" }, success: { textContent: "" } };
    function showMessage(el, text) { el.textContent = text; }
    function refreshTrainingDocumentationControls() {}
    function renderTrainingDocumentationProgress() {}
    function renderTrainingDocumentationStatusOnly() {}
    function trainingDocumentationClone(v) { return JSON.parse(JSON.stringify(v)); }
    function trainingDocumentationDraftFromSnapshot(v) {
      return { note: v.revision.note || "", items: trainingDocumentationClone(v.revision.items) };
    }
    function isTrainingDocumentationSnapshot(v) { return v && v.status === "draft" && Number.isInteger(v.currentRevision) && Array.isArray(v.revision?.items); }
    function requestJson(url, init) { return write(url, init); }
    function clearBackgroundAttendanceSaveError() {}
    function setTrainingDocumentationBusy(v) { trainingDocumentationBusy = v; }
    ${basics}
    ${markDirty}
    ${save}
    return {
      edit(note) { trainingDocumentationDraft.note = note; markTrainingDocumentationDirty(); },
      captureItem() { return trainingDocumentationDraft.items[0]; },
      editCapturedItem(item, comment) { item.actualComment = comment; markTrainingDocumentationDirty(); },
      saveTrainingDocumentation, saveTrainingDocumentationUntilClean,
      getDraft: () => ({ ...trainingDocumentationDraft }),
      getRevision: () => trainingDocumentationDay.documentation.currentRevision,
      getState: () => trainingDocumentationElements.saveState.textContent,
      isDirty: () => trainingDocumentationDirty,
      isPaused: () => trainingDocumentationAutoSavePaused,
      setOnline(v) { device.onLine = v; },
      resetSession() { trainingDocumentationSessionGeneration += 1; }
    };
  `);
  const app = make(write, device, statuses);
  return app as {
    edit: (note: string) => void;
    captureItem: () => { kind: string; name: string; actualComment: string };
    editCapturedItem: (item: { actualComment: string }, comment: string) => void;
    saveTrainingDocumentation: () => Promise<boolean>;
    saveTrainingDocumentationUntilClean: () => Promise<boolean>;
    getDraft: () => { note: string; items: unknown[] };
    getRevision: () => number;
    getState: () => string;
    isDirty: () => boolean;
    isPaused: () => boolean;
    setOnline: (value: boolean) => void;
    resetSession: () => void;
  };
}

describe("F1.1 background documentation autosave", () => {
  it("uses 850 ms debounce, serial CAS writes and keeps edits typed during a write", async () => {
    vi.useFakeTimers();
    const writes: Array<{
      payload: { expectedRevision: number; note: string; items: unknown[] };
      resolve: (value: unknown) => void;
    }> = [];
    const app = documentationHarness(async (_url, init) => new Promise(resolve => {
      writes.push({ payload: JSON.parse(init!.body!), resolve });
    }));
    app.edit("erste");
    app.edit("erste und zweite");
    await vi.advanceTimersByTimeAsync(849);
    expect(writes).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(writes).toHaveLength(1);
    expect(writes[0]!.payload.expectedRevision).toBe(1);
    expect(writes[0]!.payload.note).toBe("erste und zweite");
    app.edit("während Übertragung");
    expect(app.getDraft().note).toBe("während Übertragung");
    expect(writes).toHaveLength(1);
    writes[0]!.resolve({ documentation: { id: "doc-1", subjectId: "athlete-1", sessionDate: "2026-12-13", status: "draft", currentRevision: 2,
      revision: { note: "erste und zweite", items: [] } } });
    await vi.advanceTimersByTimeAsync(0);
    expect(app.getRevision()).toBe(2);
    expect(app.isDirty()).toBe(true);
    expect(app.isPaused()).toBe(false);
    for (let attempt = 0; attempt < 3 && writes.length < 2; attempt++) {
      await vi.advanceTimersByTimeAsync(850);
    }
    expect(writes).toHaveLength(2);
    expect(writes[1]!.payload.expectedRevision).toBe(2);
    expect(writes[1]!.payload.note).toBe("während Übertragung");
    writes[1]!.resolve({ documentation: { id: "doc-1", subjectId: "athlete-1", sessionDate: "2026-12-13", status: "draft", currentRevision: 3,
      revision: { note: "während Übertragung", items: [] } } });
    await Promise.resolve();
    await Promise.resolve();
    expect(app.getRevision()).toBe(3);
    expect(app.isDirty()).toBe(false);
    expect(app.getState()).toBe("Gespeichert");
  });

  it("rejects a CAS reply containing a foreign athlete or date even with the same documentation ID", async () => {
    vi.useFakeTimers();
    const writes: Array<{ resolve: (value: unknown) => void }> = [];
    const app = documentationHarness(async () => new Promise(resolve => {
      writes.push({ resolve });
    }));
    app.edit("A note");
    await vi.advanceTimersByTimeAsync(850);
    expect(writes).toHaveLength(1);
    writes[0]!.resolve({ documentation: {
      id: "doc-1", subjectId: "athlete-2", sessionDate: "2026-12-13",
      status: "draft", currentRevision: 2, revision: { note: "A note", items: [] },
    } });
    await vi.advanceTimersByTimeAsync(0);
    expect(app.getRevision()).toBe(1);
    expect(app.isDirty()).toBe(true);
    expect(app.isPaused()).toBe(true);
    expect(app.getState()).toBe("Speicherstand prüfen");
  });

  it("keeps live exercise input references valid after an acknowledged autosave", async () => {
    vi.useFakeTimers();
    const writes: Array<{ body: { expectedRevision: number; items: Array<{ actualComment: string }> };
      resolve: (value: unknown) => void }> = [];
    const app = documentationHarness(async (_url, init) => new Promise(resolve => {
      writes.push({ body: JSON.parse(init!.body!), resolve });
    }));
    const fieldItem = app.captureItem();
    app.edit("Notiz");
    await vi.advanceTimersByTimeAsync(850);
    expect(writes).toHaveLength(1);
    writes[0]!.resolve({ documentation: { id: "doc-1", subjectId: "athlete-1", sessionDate: "2026-12-13", status: "draft", currentRevision: 2,
      revision: { note: "Notiz", items: [{ kind: "exercise", name: "Sprint", actualComment: "Vorher" }] } } });
    await vi.advanceTimersByTimeAsync(0);
    expect(app.isDirty()).toBe(false);
    expect(app.captureItem()).toBe(fieldItem);
    app.editCapturedItem(fieldItem, "Nach erstem Autosave");
    await vi.advanceTimersByTimeAsync(850);
    expect(writes).toHaveLength(2);
    expect(writes[1]!.body.expectedRevision).toBe(2);
    expect(writes[1]!.body.items[0]!.actualComment).toBe("Nach erstem Autosave");
    writes[1]!.resolve({ documentation: { id: "doc-1", subjectId: "athlete-1", sessionDate: "2026-12-13", status: "draft", currentRevision: 3,
      revision: { note: "Notiz", items: [{ kind: "exercise", name: "Sprint", actualComment: "Nach erstem Autosave" }] } } });
    await vi.advanceTimersByTimeAsync(0);
    expect(app.isDirty()).toBe(false);
  });

  it("never automatically repeats an uncertain POST after further editing", async () => {
    vi.useFakeTimers();
    let attempts = 0;
    const app = documentationHarness(async () => {
      attempts += 1;
      throw new Error("response lost");
    });
    app.edit("entwurf");
    await vi.advanceTimersByTimeAsync(850);
    expect(attempts).toBe(1);
    expect(app.isPaused()).toBe(true);
    app.edit("weiter geschrieben");
    await vi.advanceTimersByTimeAsync(3000);
    expect(attempts).toBe(1);
    expect(app.getDraft().note).toBe("weiter geschrieben");
    expect(app.getState()).toBe("Speicherstand prüfen");
  });

  it("keeps an offline draft local and starts an unsent autosave after reconnect", async () => {
    vi.useFakeTimers();
    const writes: Array<{ resolve: (value: unknown) => void }> = [];
    const app = documentationHarness(async () => new Promise(resolve => {
      writes.push({ resolve });
    }));
    app.setOnline(false);
    app.edit("nur lokal");
    await vi.advanceTimersByTimeAsync(3000);
    expect(writes).toHaveLength(0);
    expect(app.getState()).toContain("Offline");
    app.setOnline(true);
    app.edit("wieder online");
    await vi.advanceTimersByTimeAsync(850);
    expect(writes).toHaveLength(1);
    writes[0]!.resolve({ documentation: { id: "doc-1", subjectId: "athlete-1", sessionDate: "2026-12-13", status: "draft", currentRevision: 2,
      revision: { note: "wieder online", items: [] } } });
    await Promise.resolve();
    await Promise.resolve();
    expect(app.isDirty()).toBe(false);
  });

  it("keeps menu switching nonblocking but preserves strict day/athlete CAS safety", () => {
    expect(ULC_LINZ_APP_SCRIPT).toContain('backgroundFlushAttendanceOnLeave("training-documentation"');
    expect(ULC_LINZ_APP_SCRIPT).toContain('backgroundFlushAttendanceOnLeave("training-plans"');
    expect(ULC_LINZ_APP_SCRIPT).toContain("trainingDocumentationAutoSavePaused");
    expect(ULC_TRAINING_DOCUMENTATION_SCRIPT).toContain("await trainingDocumentationSaveInFlight");
    expect(ULC_TRAINING_DOCUMENTATION_SCRIPT).toContain("trainingDocumentationVerifyBeforeRetry");
    expect(ULC_TRAINING_DOCUMENTATION_HTML).toContain("Änderungen werden automatisch gespeichert.");
  });

  it("new edits do not clear a prior ambiguous youth or plan write", () => {
    const u12Mark = ULC_U12_SCRIPT.slice(
      ULC_U12_SCRIPT.indexOf("function markU12DraftDirty()"),
      ULC_U12_SCRIPT.indexOf("function renderU12ContentRows()"),
    );
    const planMark = ULC_TRAINING_PLAN_PERSISTENCE_SCRIPT.slice(
      ULC_TRAINING_PLAN_PERSISTENCE_SCRIPT.indexOf("function markTrainingPlanDirty(render)"),
      ULC_TRAINING_PLAN_PERSISTENCE_SCRIPT.indexOf("function cancelTrainingPlanAutoSave()"),
    );
    expect(u12Mark).not.toContain("u12AutoSaveFailed = false");
    expect(ULC_U12_SCRIPT).toContain("// Definitive client-side validation failure: no request was sent.");
    const saver = ULC_U12_SCRIPT.slice(ULC_U12_SCRIPT.indexOf("async function saveU12Attendance()"),
      ULC_U12_SCRIPT.indexOf("async function u12FlushChanges()"));
    const validation = saver.slice(saver.indexOf("if (invalidTitleIndex !== -1)"),
      saver.indexOf("if (u12IsOffline())"));
    expect(validation).not.toContain("u12AutoSaveFailed = true");
    expect(planMark).not.toContain("trainingPlanAutoSavePaused = false");
  });

  it("uses the same manual save semantics in catalog and masterdata", () => {
    expect(ULC_EXERCISE_CATALOG_HTML).toContain('id="exercise-catalog-save-state"');
    expect(ULC_EXERCISE_CATALOG_SCRIPT).toContain("markExerciseCatalogDirty()");
    expect(ULC_EXERCISE_CATALOG_SCRIPT).toContain('setExerciseCatalogSaveState("saving", "Speichert …")');
    expect(ULC_LINZ_APP_HTML).toContain('id="masterdata-save-state"');
    expect(ULC_MASTERDATA_EDITOR_CONTROLLER_SCRIPT).toContain('setMasterdataSaveState("saving", "Speichert …")');
    expect(ULC_MASTERDATA_EDITOR_CONTROLLER_SCRIPT).toContain('setMasterdataSaveState("saved", "Gespeichert")');
    expect(ULC_MASTERDATA_EDITOR_CONTROLLER_SCRIPT).toContain('setMasterdataSaveState("dirty", "Ungespeichert – manuell speichern")');
  });

  it("prevents data loss and scroll locks on manual editor module changes", () => {
    expect(ULC_LINZ_APP_SCRIPT).toContain("closeExerciseCatalogEditor(false)");
    expect(ULC_LINZ_APP_SCRIPT).toContain("closeTrainingBlockEditor(false)");
    expect(ULC_LINZ_APP_SCRIPT).toContain("if (trainingPlanPickerMode !== null) closeTrainingPlanPicker()");
  });

  it("never disables documentation input fields or rebuilds them during autosave", () => {
    const script = ULC_TRAINING_DOCUMENTATION_SCRIPT;
    const save = script.slice(script.indexOf("async function performTrainingDocumentationSave()"),
      script.indexOf("async function trainingDocumentationVerifyBeforeRetry()"));
    expect(save).not.toContain("setTrainingDocumentationBusy(true)");
    expect(save).not.toContain("renderTrainingDocumentationDay()");
    expect(save).toContain("trainingDocumentationSaveBusy = true");
    expect(script).toContain("!trainingDocumentationCanEdit || trainingDocumentationBusy");
    expect(script).toContain("cancelTrainingDocumentationAutoSave()");
  });

});
