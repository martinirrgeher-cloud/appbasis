import {describe,expect,it} from "vitest";
import {ULC_LINZ_APP_SCRIPT,ULC_LINZ_APP_HTML} from "../worker/ui";
import {ULC_TRAINING_PLANS_SCRIPT} from "../worker/training-plans-ui";

function segment(source:string,start:string,end:string):string {
  const from=source.indexOf(start);
  const until=source.indexOf(end,from+start.length);
  expect(from).toBeGreaterThan(0);
  expect(until).toBeGreaterThan(from);
  return source.slice(from,until);
}

describe("K03b canonical P02b: registration and planning load on demand",()=>{
  it("preserves the single secure registration GET at sign-in but defers all seven weekday data GETs",()=>{
    const initial=segment(ULC_LINZ_APP_SCRIPT,
      "async function bootstrapSelfRegistration() {",
      "async function loadSelfRegistration(");
    expect(initial).toContain("const generation = attendanceSessionGeneration;");
    expect(initial).toContain("requestJson(");
    expect(initial).toContain("/api/modules/kindertraining/registration?sessionDate=");
    expect(initial).toContain("isSelfRegistrationOption(option, probeDate)");
    expect(initial).toContain("selfRegistrationReady = true;");
    expect(initial).toContain("selfRegistrationWeekLoaded = false;");
    expect(initial).toContain("refreshAppAvailability();");
    expect(initial).not.toContain("await loadSelfRegistration(");
    expect(initial).not.toContain("registrationWeekDates(");
    const weekly=segment(ULC_LINZ_APP_SCRIPT,
      "async function loadSelfRegistration(",
      "function isSelfRegistrationOption(");
    expect(weekly).toContain("if (selfRegistrationLoading ||");
    expect(weekly).toContain("dates.map((sessionDate)");
    expect(weekly).toContain("if (generation !== attendanceSessionGeneration) return;");
    expect(weekly).toContain("selfRegistrationWeekLoaded = true;");
    expect(weekly).toContain("selfRegistrationWeekLoaded = false;");
    expect(weekly).not.toContain("method: \"POST\"");
  });
  it("loads registration week only on authorized screen opening with in-flight/loaded guard",()=>{
    const screen=segment(ULC_LINZ_APP_SCRIPT,
      "function prepareSelfRegistrationView() {",
      "function localWeekStart(");
    expect(screen).toContain("selfRegistrationReady && !selfRegistrationLoading &&");
    expect(screen).toContain("!selfRegistrationWeekLoaded) void loadSelfRegistration()");
    const display=segment(ULC_LINZ_APP_SCRIPT,
      "function showAppSection(section) {",
      "function prepareKindertrainingView()");
    expect(display).toContain('section === "registration" && selfRegistrationReady');
    expect(display).toContain('if (target === "registration") prepareSelfRegistrationView()');
    expect(ULC_LINZ_APP_HTML).toContain('data-app-section="registration"');
  });
  it("invalidates deferred registration state on sign-out and a new login",()=>{
    const reset=segment(ULC_LINZ_APP_SCRIPT,
      "function resetAttendanceSessionState() {",
      "function resetMasterdataSessionState()");
    expect(reset).toContain("attendanceSessionGeneration += 1");
    expect(reset).toContain("selfRegistrationWeekLoaded = false;");
    expect(reset).toContain("selfRegistrationNoteDrafts.clear();");
    const start=segment(ULC_LINZ_APP_SCRIPT,
      "async function bootstrapSelfRegistration() {",
      "async function loadSelfRegistration(");
    expect(start).toContain("selfRegistrationWeekLoaded = false;");
    expect(ULC_LINZ_APP_SCRIPT).toContain('await requestJson("/api/auth/sign-out"');
    expect(ULC_LINZ_APP_SCRIPT).toContain("resetAttendanceSessionState();");
  });
  it("keeps both generated scripts parseable and refuses registration writes during login",()=>{
    expect(()=>new Function(ULC_LINZ_APP_SCRIPT)).not.toThrow();
    expect(()=>new Function(ULC_TRAINING_PLANS_SCRIPT)).not.toThrow();
    const login=segment(ULC_LINZ_APP_SCRIPT,
      "async function bootstrapSelfRegistration() {",
      "async function loadSelfRegistration(");
    expect(login).not.toContain('method: "POST"');
    expect(login).toContain("isSelfRegistrationOption(option, probeDate)");
    expect(login).toContain("selfRegistrationReady = true;");
  });
  it("defers planning overview until planning is opened without bypassing role or CAS checks",()=>{
    const bootstrap=segment(ULC_TRAINING_PLANS_SCRIPT,
      "async function bootstrapTrainingPlans() {",
      "function prepareTrainingPlansView()");
    expect(bootstrap).toContain('requestJson("/api/modules/training-plans")');
    expect(bootstrap).toContain("payload?.access?.view !== true");
    expect(bootstrap).toContain("trainingPlansReady = true;");
    expect(bootstrap).toContain("renderTrainingPlanOverview();");
    expect(bootstrap).not.toContain("await loadTrainingPlanOverview();");
    const prepare=segment(ULC_TRAINING_PLANS_SCRIPT,
      "function prepareTrainingPlansView() {",
      "function renderTrainingPlanMode()");
    expect(prepare).toContain("void refreshTrainingPlanDependencies()");
    expect(prepare).toContain("void loadTrainingPlanActiveView()");
    const onDemand=segment(ULC_TRAINING_PLANS_SCRIPT,
      "async function loadTrainingPlanActiveView() {",
      "function trainingPlanUpdateWeekLabel()");
    expect(onDemand).toContain("return loadTrainingPlanOverview()");
    expect(onDemand).toContain("return loadTrainingPlanWeek()");
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain("trainingPlanSessionGeneration");
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain("cancelTrainingPlanAutoSave");
    expect(ULC_TRAINING_PLANS_SCRIPT).toContain("optimisticConcurrency");
  });
});
