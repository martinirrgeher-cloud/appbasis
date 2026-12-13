import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {dirname,join,resolve} from "node:path";

const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const read=path=>readFile(join(root,path),"utf8");

test("K03a: active U12/U14/Kids and legacy Kindertraining are distinct UI contracts",async()=>{
  const [ui,youth,u12,registration,weekly]=await Promise.all([
    read("apps/ulc-linz/worker/ui.ts"),
    read("apps/ulc-linz/worker/youth-attendance-ui.ts"),
    read("apps/ulc-linz/worker/u12-ui.ts"),
    read("apps/ulc-linz/worker/self-registration-controller-script.ts"),
    read("apps/ulc-linz/worker/irrgeher-weekly-controller-script.ts"),
  ]);
  for(const name of ["U12","U14","KIDS"]){
    assert.ok(ui.includes("$"+"{ULC_"+name+"_HTML}"),"missing "+name+" active view");
    assert.ok(ui.includes("$"+"{ULC_"+name+"_SCRIPT}"),"missing "+name+" JS bootstrap");
  }
  assert.ok(ui.includes('data-app-section="kindertraining"'),
    "old Kindertraining weekly view must not vanish without verified migration");
  assert.ok(ui.includes("$"+"{ULC_IRG_WEEKLY_CONTROLLER_SCRIPT}"),
    "legacy weekly controller must remain composed into the runtime");
  assert.ok(ui.includes("$"+"{ULC_SELF_REGISTRATION_CONTROLLER_SCRIPT}"),
    "self registration controller must remain composed into the runtime");
  assert.ok(weekly.includes("async function loadKindertrainingWeek("));
  assert.ok(registration.includes("async function bootstrapSelfRegistration()"));
  assert.ok(registration.includes("/api/modules/kindertraining/registration"),
    "independent self registration must remain");
  assert.ok(youth.includes('areaUi(ULC_U12_SCRIPT, "u14", "u14")'));
  assert.ok(youth.includes('areaUi(ULC_U12_SCRIPT, "kids", "kindertraining")'));
  assert.ok(u12.includes("async function bootstrapU12()"));
  assert.ok(u12.includes("function prepareU12View()"));
  assert.ok(u12.includes("async function loadU12Attendance("));
  assert.ok(u12.includes("scheduleU12AutoSave()"));
  assert.ok(u12.includes("expectedRevision"));
});

test("K03a: backend routes preserve separate kids sessions and shared calendars",async()=>{
  const index=await read("apps/ulc-linz/worker/index.ts");
  for(const route of [
    'url.pathname === "/api/modules/kindertraining"',
    'url.pathname === "/api/modules/kindertraining/calendar"',
    'url.pathname === "/api/modules/kindertraining/session"',
    'url.pathname === "/api/modules/kindertraining/registration"',
    'url.pathname === "/api/modules/youth-categories"',
    'url.pathname === "/api/modules/u12"',
  ]){
    assert.ok(index.includes(route),"protected route missing: "+route);
  }
  assert.ok(index.includes('url.pathname === "/api/modules/kindertraining/registration/proxy"'));
  assert.ok(index.includes('detailedYouthAreaResponse(request, runtime, url)'));
  assert.ok(index.includes("async function detailedYouthAreaResponse("));
  assert.ok(index.includes("authorizeDetailedYouthArea("));
  assert.ok(index.includes('const area = pieces[3] === "u14" ? "u14" : "kids"'));
  assert.ok(index.includes("async function kindertrainingCalendarResponse("));
  assert.ok(index.includes('async function kindertrainingSessionResponse('));
  // K03b: the previously Stage-only, reviewed P04 weekly GET is now
  // canonical. Keep the old daily route and all tenant/authorization fences.
  assert.ok(index.includes('url.pathname === "/api/modules/kindertraining/sessions"'),
    "signed P04 week GET missing from canonical source");
  assert.ok(index.includes("async function kindertrainingWeekSessionsResponse("));
  assert.ok(index.includes('authorizeKindertrainingRequest(request,runtime,url,"view")'),
    "missing weekly view authorization");
  assert.ok(index.includes('kindertrainingGroupAllowed(access,query.groupId)'),
    "weekly batch must enforce group scope");
  assert.ok(index.includes('if (request.method!=="GET")'),
    "weekly batch must reject all write methods");
  // ANW-02: batching is delegated to the service, which keeps per-day
  // Promise.allSettled semantics without repeating masterdata snapshots.
  const service=await read("apps/ulc-linz/worker/kindertraining-service.ts");
  assert.ok(index.includes("runtime.kindertraining.readWeekSnapshots("),
    "weekly route must delegate bounded request-local batch reads");
  assert.ok(service.includes("return Promise.allSettled(sessionDates.map("),
    "weekly read must preserve independent per-day failures");
  assert.ok(index.includes('headers:{"cache-control":"private, no-store"}'),
    "protected weekly data must never be cached");
});

test("K03a: immutable P01-P05 history and B31 current Stage-only operator remain inventoried",async()=>{
  const [p01,p02,p03,p04,p05,runner,workflow]=await Promise.all([
    read("tooling/ulc-linz-p01-stage-candidate.mjs"),
    read("tooling/ulc-linz-p02-stage-candidate.mjs"),
    read("tooling/ulc-linz-p03-stage-candidate.mjs"),
    read("tooling/ulc-linz-p04-stage-candidate.mjs"),
    read("tooling/ulc-linz-p05-stage-candidate.mjs"),
    read("tooling/ulc-linz-stage-worker-update.mjs"),
    read(".github/workflows/ulc-linz-stage-worker-update.yml"),
  ]);
  assert.ok(p01.includes('assembleT54VocabularyCandidate({keepBuild:true})'));
  assert.ok(p02.includes("assembleP01StageCandidate({keepBuild:true})"));
  assert.ok(p03.includes("assembleP02StageCandidate({keepBuild:true})"));
  assert.ok(p04.includes("assembleP03StageCandidate({keepBuild:true})"));
  assert.ok(p05.includes("assembleP04StageCandidate({keepBuild:true})"));
  assert.ok(p04.includes("graftP04StageIndex"));
  assert.ok(p05.includes("graftP05YouthUi"));
  assert.ok(p05.includes("graftP05StageMetrics"));
  // Historical P01–P05 assembly remains inspectable and unchanged, but
  // B31 deliberately no longer uses the outdated P05 candidate as active code.
  assert.ok(!runner.includes("assembleP05StageCandidate("));
  assert.ok(runner.includes("P05_REVISION")&&
    runner.includes("LEGACY_ENV"),
    "historic P05 evidence must still be authenticated as B31 bootstrap");
  assert.ok(runner.includes("renderK04CanonicalWorkerConfigs")&&
    runner.includes("assertB31RollbackTarget")&&
    runner.includes("previewDatabase()"),
    "current Stage must be canonical, preview-isolated and rollback-guarded");
  assert.ok(workflow.includes("B31_ACTION:")&&
    workflow.includes("B31_GO:")&&
    !workflow.includes("production-worker-only:"),
    "active Stage workflow cannot add Production release steps");
  assert.match(workflow,/^\s*workflow_dispatch:/m);
  assert.doesNotMatch(workflow,/^\s*push:/m);
  assert.doesNotMatch(workflow,/^\s*schedule:/m);
  assert.ok(workflow.includes("refs/heads/main"));
});

test("K03a: source contract explains legacy uncertainty and non-negotiable safety gates",async()=>{
  const doc=await read("docs/ulc-linz/K03-CANONICAL-SOURCE-CONTRACT.md");
  for(const term of [
    "1.450,3 ms","5.894,6 ms",
    "kindertraining-week","kids-session","kindertraining-calendar",
    "Selbstanmeldung","historische","P04","P05",
    "Production","Stage","Rollback","CAS","Autosave",
  ]){
    assert.ok(doc.includes(term),"missing recorded impact or safety gate: "+term);
  }
});
