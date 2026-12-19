import { afterEach, describe, expect, it, vi } from "vitest";
import { ULC_TRAINING_DOCUMENTATION_SCRIPT } from "../worker/training-documentation-ui";

afterEach(() => vi.useRealTimers());

type Pending = { url: string; resolve: (value: unknown) => void };
const snapshot = (athlete: string, revision: number, note = "") => ({
  id: "doc-" + athlete, subjectId: athlete, sessionDate: "2026-12-13",
  status: "draft", currentRevision: revision, sourcePlanId: null,
  sourcePlanRevision: null,
  revision: { revision, note, items: [], attendance: [] },
});
const response = (athlete: string) => ({
  subject: { id: athlete, displayName: "Athlete " + athlete },
  plan: null, documentation: snapshot(athlete, 1),
  attendanceStatus: "present",
});

function harness(write: (url: string, init?: { body?: string }) => Promise<unknown>) {
  const script = ULC_TRAINING_DOCUMENTATION_SCRIPT;
  const slice = (from: string, to: string) => {
    const start = script.indexOf(from), end = script.indexOf(to, start + from.length);
    expect(start).toBeGreaterThanOrEqual(0);
    expect(end).toBeGreaterThan(start);
    return script.slice(start, end);
  };
  const basics = slice("function trainingDocumentationIsOffline()", "function isTrainingDocumentationSubject(");
  const load = slice("async function loadTrainingDocumentationDay(", "function renderTrainingDocumentationDay()");
  const mark = slice("function markTrainingDocumentationDirty()", "function renderTrainingDocumentationStatusOnly()");
  const saving = slice("function trainingDocumentationSelectionMatchesLoadedDay()", "async function refreshTrainingDocumentationAttendance()");
  const structural = slice("async function refreshTrainingDocumentationAttendance()", "function requestTrainingDocumentationLeaveDecision()");
  const leave = slice("function requestTrainingDocumentationLeaveDecision()", 'trainingDocumentationElements.group?.addEventListener("change"');
  const code = [
    'let trainingDocumentationSessionGeneration = 1;',
    'let trainingDocumentationReady = true, trainingDocumentationCanEdit = true;',
    'let trainingDocumentationBusy = false, trainingDocumentationStructureReservation = null;',
    'let trainingDocumentationSaveBusy = false, trainingDocumentationSaveInFlight = null;',
    'let trainingDocumentationSaveTimer = null, trainingDocumentationChangeVersion = 0;',
    'let trainingDocumentationAutoSavePaused = false, trainingDocumentationDirty = false;',
    'let trainingDocumentationLeaveResolver = null;',
    'let trainingDocumentationDay = {subject:{id:"A",displayName:"Athlete A"},sessionDate:"2026-12-13",plan:null,',
    ' documentation:' + JSON.stringify(snapshot("A", 1)) + ',attendanceStatus:"present"};',
    'let trainingDocumentationDraft = {note:"",items:[]};',
    'const TRAINING_DOCUMENTATION_AUTOSAVE_DELAY_MS = 850;',
    'const navigator = {onLine:true};',
    'const trainingDocumentationElements = {subject:{value:"A",disabled:false},',
    'date:{value:"2026-12-13",disabled:false},message:{textContent:""},',
    'success:{textContent:""},status:{textContent:""},',
    'saveState:{textContent:"",dataset:{}}};',
    'function requestJson(url,init){return write(url,init);}',
    'function showMessage(el,msg){if(el)el.textContent=msg;}',
    'function renderTrainingDocumentationDay(){}',
    'function renderTrainingDocumentationItems(){}',
    'function renderTrainingDocumentationProgress(){}',
    'function renderTrainingDocumentationStatusOnly(){}',
    'function renderTrainingDocumentationGroups(){}',
    'function renderTrainingDocumentationSubjects(){}',
    'function showAppSection(){}',
    'function isTrainingDocumentationSubject(x){return !!x&&typeof x.id==="string"&&typeof x.displayName==="string";}',
    'function isTrainingDocumentationPlan(x){return x===null;}',
    'function isTrainingDocumentationSnapshot(x){return x===null||!!x&&typeof x.id==="string"&&',
    'typeof x.subjectId==="string"&&Number.isSafeInteger(x.currentRevision)&&',
    '["draft","completed"].includes(x.status)&&Array.isArray(x.revision?.items);}',
    'function trainingDocumentationClone(v){return JSON.parse(JSON.stringify(v));}',
    'function trainingDocumentationDraftFromSnapshot(x){return {note:x?.revision?.note||"",',
    'items:trainingDocumentationClone(x?.revision?.items||[])};}',
    'function clearBackgroundAttendanceSaveError(){}',
    basics, load, mark, saving, structural, leave,
    'return {markDirty(text){trainingDocumentationDraft.note=text;markTrainingDocumentationDirty();},',
    'selectAthlete(id){trainingDocumentationElements.subject.value=id;},',
    'selectDate(date){trainingDocumentationElements.date.value=date;},',
    'setUnstarted(){trainingDocumentationDay.documentation=null;trainingDocumentationDraft=null;},',
    'start(){return startTrainingDocumentation();},',
    'loadDay(){return loadTrainingDocumentationDay(true);},',
    'refreshAttendance(){return refreshTrainingDocumentationAttendance();},',
    'getDay(){return trainingDocumentationDay;},',
    'getReservation(){return trainingDocumentationStructureReservation;},',
    'getMessage(){return trainingDocumentationElements.message.textContent;},',
    'resetSession(){trainingDocumentationSessionGeneration+=1;',
    'trainingDocumentationStructureReservation=null;}};',
  ].join("\n");
  return new Function("write", code)(write) as {
    markDirty: (text: string) => void;
    selectAthlete: (id: string) => void;
    selectDate: (date: string) => void;
    setUnstarted: () => void;
    start: () => Promise<void>;
    loadDay: () => Promise<boolean>;
    refreshAttendance: () => Promise<void>;
    getDay: () => { subject: { id: string }; documentation: { id: string } };
    getReservation: () => unknown;
    getMessage: () => string;
    resetSession: () => void;
  };
}

function deferred() {
  const requests: Pending[] = [];
  const write = (url: string) => new Promise<unknown>(resolve => {
    requests.push({ url, resolve });
  });
  return { requests, write };
}

describe("F1.1 P1 structural action isolation", () => {
  it("B loads after A autosave; concurrent attendance for A cannot overwrite B", async () => {
    vi.useFakeTimers();
    const network = deferred(), app = harness(network.write);
    app.markDirty("A changed");
    await vi.advanceTimersByTimeAsync(850);
    expect(network.requests).toHaveLength(1);
    expect(network.requests[0]!.url).toContain("/doc-A/update");
    app.selectAthlete("B");
    const loadingB = app.loadDay();
    expect(app.getReservation()).not.toBeNull();
    const refreshingA = app.refreshAttendance();
    await Promise.resolve();
    expect(network.requests).toHaveLength(1);
    network.requests[0]!.resolve({ documentation: snapshot("A", 2, "A changed") });
    await vi.advanceTimersByTimeAsync(0);
    expect(network.requests).toHaveLength(2);
    expect(network.requests[1]!.url).toContain("subjectId=B");
    expect(network.requests.some(x => x.url.includes("/refresh-attendance"))).toBe(false);
    network.requests[1]!.resolve(response("B"));
    expect(await loadingB).toBe(true);
    await refreshingA;
    expect(app.getDay().subject.id).toBe("B");
    expect(app.getDay().documentation.id).toBe("doc-B");
    expect(app.getReservation()).toBeNull();
  });

  it("attendance wins first; load B waits until attendance of A finishes", async () => {
    vi.useFakeTimers();
    const network = deferred(), app = harness(network.write);
    app.markDirty("A changed");
    await vi.advanceTimersByTimeAsync(850);
    const refreshingA = app.refreshAttendance();
    app.selectAthlete("B");
    expect(await app.loadDay()).toBe(false);
    expect(network.requests).toHaveLength(1);
    network.requests[0]!.resolve({ documentation: snapshot("A", 2, "A changed") });
    await vi.advanceTimersByTimeAsync(0);
    expect(network.requests).toHaveLength(2);
    expect(network.requests[1]!.url).toContain("/doc-A/refresh-attendance");
    expect(await app.loadDay()).toBe(false);
    network.requests[1]!.resolve({ documentation: snapshot("A", 3, "A changed") });
    await refreshingA;
    expect(app.getDay().subject.id).toBe("A");
    expect(app.getDay().documentation.id).toBe("doc-A");
    expect(app.getReservation()).toBeNull();
    const loadingB = app.loadDay();
    expect(network.requests).toHaveLength(3);
    network.requests[2]!.resolve(response("B"));
    expect(await loadingB).toBe(true);
    expect(app.getDay().subject.id).toBe("B");
  });


  it("never starts the stale loaded athlete or date after picker changes", async () => {
    const network = deferred(), app = harness(network.write);
    app.setUnstarted();
    app.selectAthlete("B");
    await app.start();
    expect(network.requests).toHaveLength(0);
    expect(app.getMessage()).toContain("zuerst laden");
    app.selectAthlete("A");
    app.selectDate("2026-12-14");
    await app.start();
    expect(network.requests).toHaveLength(0);
    app.selectDate("2026-12-13");
    const start = app.start();
    expect(network.requests).toHaveLength(1);
    expect(network.requests[0]!.url).toContain("/training-documentation/start");
    network.requests[0]!.resolve({ documentation: snapshot("A", 1) });
    await start;
    expect(app.getDay().subject.id).toBe("A");
    expect(app.getDay().documentation.id).toBe("doc-A");
  });

  it("blocks exercise removal before any draft mutation during structure reservation", () => {
    const script = ULC_TRAINING_DOCUMENTATION_SCRIPT;
    const from = script.indexOf("const trainingDocumentationExpansion =");
    const to = script.indexOf("function trainingDocumentationPerformedControl(", from);
    expect(from).toBeGreaterThanOrEqual(0);
    expect(to).toBeGreaterThan(from);
    const source = script.slice(from, to);
    const app = new Function(`
      let trainingDocumentationBusy = false;
      let trainingDocumentationStructureReservation = null;
      let trainingDocumentationCanEdit = true;
      let trainingDocumentationDay = {documentation:{status:"draft",sourcePlanId:null}};
      const item = {kind:"exercise",name:"Sprint"};
      let trainingDocumentationDraft = {items:[item]};
      let dirtyCalls = 0;
      const document = {createElement: tag => ({
        tag, children:[], events:{}, textContent:"", disabled:false,
        setAttribute(name,value){this[name]=value;},
        append(...nodes){this.children.push(...nodes);},
        addEventListener(type,handler){this.events[type]=handler;}
      })};
      function trainingDocumentationPerformedControl(){return document.createElement("input");}
      function trainingDocumentationInputField(){return document.createElement("input");}
      function trainingDocumentationPlannedExerciseLabel(){return "";}
      function markTrainingDocumentationDirty(){dirtyCalls++;}
      function renderTrainingDocumentationItems(){}
      ${source}
      return {
        button(){
          const card = trainingDocumentationExerciseElement(item,0,null,false);
          return card.children[0].children.find(node=>node.textContent==="Entfernen");
        },
        reserve(){trainingDocumentationStructureReservation={generation:1};},
        release(){trainingDocumentationStructureReservation=null;},
        getCount(){return trainingDocumentationDraft.items.length;},
        getDirtyCalls(){return dirtyCalls;}
      };
    `)() as {
      button: () => {disabled: boolean; events: {click: () => void}};
      reserve: () => void;
      release: () => void;
      getCount: () => number;
      getDirtyCalls: () => number;
    };
    const queuedClick = app.button();
    expect(queuedClick.disabled).toBe(false);
    app.reserve();
    expect(app.button().disabled).toBe(true);
    queuedClick.events.click(); // Simulates a stale queued click after lock.
    expect(app.getCount()).toBe(1);
    expect(app.getDirtyCalls()).toBe(0);
    app.release();
    queuedClick.events.click();
    expect(app.getCount()).toBe(0);
    expect(app.getDirtyCalls()).toBe(1);
  });

  it("ignores stale day GET after session changes", async () => {
    const network = deferred(), app = harness(network.write);
    app.selectAthlete("B");
    const loading = app.loadDay();
    expect(network.requests).toHaveLength(1);
    app.resetSession();
    network.requests[0]!.resolve(response("B"));
    expect(await loading).toBe(false);
    expect(app.getDay().subject.id).toBe("A");
  });

  it("rejects foreign athlete attendance snapshots", async () => {
    const network = deferred(), app = harness(network.write);
    const refresh = app.refreshAttendance();
    expect(network.requests).toHaveLength(1);
    network.requests[0]!.resolve({ documentation: snapshot("B", 2) });
    await refresh;
    expect(app.getDay().subject.id).toBe("A");
    expect(app.getDay().documentation.id).toBe("doc-A");
    expect(app.getMessage()).toContain("nicht übernommen");
    expect(app.getReservation()).toBeNull();
  });
});
