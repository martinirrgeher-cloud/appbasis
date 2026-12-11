/**
 * P05: profile the actual youth endpoint and defer hidden attendance session
 * requests at sign-in while preserving the original per-module rights check.
 *
 * Stage-only overlay on the successful signed P04+P03+P02+P01+T52/T54 Worker.
 * No SQL, provider mutations, changes to Production, shortcuts for permission
 * gates, or cross-session personally identifiable data caching.
 */
import {createHash} from "node:crypto";
import {copyFile,readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {assembleP04StageCandidate,cleanupP04StageCandidate,
  P04_REVISION,P04_STAGE_MARKER} from "./ulc-linz-p04-stage-candidate.mjs";

export const P05_REVISION="ulc-p05-stage-youth-lazy-session-endpoint-metrics-20261211";
export const P05_STAGE_MARKER="ULC_LINZ_P05_STAGE_CANDIDATE:"+P05_REVISION;
const U12="apps/ulc-linz/worker/u12-ui.ts";
const UI="apps/ulc-linz/worker/ui.ts";
const METRICS="apps/ulc-linz/worker/performance-metrics.ts";
const P01TEST="apps/ulc-linz/test/p01-performance-measurement.test.ts";
const P03TEST="apps/ulc-linz/test/p03-stage-timing.test.ts";
const FIXTURE="tooling/fixtures/ulc-linz-p05/p05-lazy-youth.test.ts";
const TARGET="apps/ulc-linz/test/p05-lazy-youth.test.ts";
const must=(condition,why)=>{if(!condition)throw Error("ULC P05 STAGE SOURCE STOP: "+why);};
function unique(source,from,to,what){
  must(typeof source==="string"&&typeof from==="string"&&
    source.split(from).length===2,"unexpected source contract: "+what);
  return source.replace(from,to);
}

/**
 * This canonical U12 controller is compiled three times via the existing
 * youth adapter (u12, u14, kids). Keep one access-aware GET /module during
 * bootstrap to compute menu permissions. Only its dependent GET /session and
 * the separate Kids calendar/category GETs are deferred to existing
 * prepareU12View / prepareU14View / prepareKidsView on entering the section.
 *
 * If a section is already open during a racing bootstrap, start its original
 * load there. No new cache, no data reuse, no mutations or save adjustments.
 */
export function graftP05YouthUi(u12){
  must(u12.includes('async function bootstrapU12()')&&
    u12.includes("function prepareU12View()")&&
    u12.includes("await loadU12Attendance();")&&
    !u12.includes("P05_SESSION_LAZY_BOOT"),
    "untrusted T54 signed youth controller");
  const old=[
    "    if (groups.length === 0) {",
    '      showMessage(u12Ui.message, "Es ist noch keine aktive U12-Gruppe zugeordnet.");',
    "    } else if (u12Ui.group?.value) {",
    "      await loadU12Attendance();",
    "    }",
  ].join("\n");
  const replacement=[
    "    if (groups.length === 0) {",
    '      showMessage(u12Ui.message, "Es ist noch keine aktive U12-Gruppe zugeordnet.");',
    "    } else if (u12Ui.group?.value) {",
    "      // P05_SESSION_LAZY_BOOT: module access is already verified above;",
    "      // the full session/calendar/category list is not needed at login.",
    "      // This is the existing view's own loading path and server auth,",
    "      // not a cached or privileged result or a background prefetch.",
    '      if (document.querySelector("[data-app-section=\'u12\']:not([hidden])")) {',
    "        await loadU12Attendance();",
    "      }",
    "    }",
  ].join("\n");
  const next=unique(u12,old,replacement,
    "common U12/U14/Kids session load only when visible");
  must(next.includes("P05_SESSION_LAZY_BOOT")&&
    next.includes("function prepareU12View()")&&
    next.includes("async function saveU12Attendance()")&&
    next.includes("scheduleU12AutoSave()"),"lost safety-critical attendance code");
  return next;
}

/**
 * The old monitor grouped every Kindertraining URL in one bucket, concealing
 * whether P04's legacy week-batch is used or the actual Kids API is hit.
 * Labels below are a literal fixed whitelist, never a dynamic path/ID/date.
 */
export function graftP05StageMetrics(metrics){
  must(metrics.includes("function groupForRequest(path)")&&
    metrics.includes("function recordStageTiming(")&&
    metrics.includes("const moduleNames = new Set([")&&
    !metrics.includes("kindertraining-week"),
    "P03 Stage-only diagnostic source missing");
  let next=unique(metrics,
    '    "auth", "other",',
    [
    '    "auth", "other",',
    '    "kids-session", "youth-categories",',
    '    "kindertraining-calendar", "kindertraining-session",',
    '    "kindertraining-week", "kindertraining-registration",',
    ].join("\n"),
    "static measurement labels");
  next=unique(next,
    '    const route = String(path || "").split("?", 1)[0];',
    [
    '    const route = String(path || "").split("?", 1)[0];',
    '    // P05 fixed, privacy-preserving endpoint types: no query/ID/date.',
    '    if (route === "/api/modules/kindertraining/sessions")',
    '      return "kindertraining-week";',
    '    if (route === "/api/modules/kindertraining/session")',
    '      return "kindertraining-session";',
    '    if (route === "/api/modules/kindertraining/calendar")',
    '      return "kindertraining-calendar";',
    '    if (route === "/api/modules/kindertraining/registration" ||',
    '        route === "/api/modules/kindertraining/registration/proxy")',
    '      return "kindertraining-registration";',
    '    if (route === "/api/modules/kids/session") return "kids-session";',
    '    if (route === "/api/modules/youth-categories")',
    '      return "youth-categories";',
    ].join("\n"),
    "fixed endpoint categories, never user parameters");
  must(next.includes('"kindertraining-week"')&&
    next.includes('return "kids-session"')&&
    next.includes("startedInGeneration !== generation")&&
    next.includes("function recordStageStatus(")&&
    next.includes("function recordStageTiming("),
    "Stage metrics confidentiality/reset not preserved");
  return next;
}

export function graftP05UiMarker(ui){
  must(ui.includes(P04_STAGE_MARKER)&&!ui.includes(P05_STAGE_MARKER),
    "signed Stage P04 browser marker missing");
  return unique(ui,"/* "+P04_STAGE_MARKER+" */",
    "/* "+P04_STAGE_MARKER+" */\n/* "+P05_STAGE_MARKER+" */",
    "P05 mobile version marker");
}

export async function assembleP05StageCandidate({keepBuild=false}={}){
  must(typeof keepBuild==="boolean","invalid keepBuild argument");
  let source,retain=false;
  try {
    source=await assembleP04StageCandidate({keepBuild:true});
    must(source.featureId==="ulc-p04a-kindertraining-week-batch"&&
      source.candidateRevision===P04_REVISION&&
      source.databaseMigrations===0&&source.providerWrites===0&&
      source.deployApproved===false,"signed P04 Stage source missing");
    // All P05 overlays are strictly Stage-only. Original Production full Worker
    // remains byte-identical to the signed previous baseline.
    const root=source.stageRoot;
    const u12Path=join(root,U12),uiPath=join(root,UI),
      metricsPath=join(root,METRICS);
    const oldYouth=await readFile(u12Path,"utf8");
    const oldUi=await readFile(uiPath,"utf8");
    const oldMetrics=await readFile(metricsPath,"utf8");
    const newYouth=graftP05YouthUi(oldYouth);
    const newUi=graftP05UiMarker(oldUi);
    const newMetrics=graftP05StageMetrics(oldMetrics);
    // Historical P01/P03 tests asserted the old aggregate-only route name.
    // Update their Stage-only expectation to the *more precise* fixed name;
    // all error handling and browser/Worker contracts remain tested.
    const p01Path=join(root,P01TEST),p03Path=join(root,P03TEST);
    const oldP01Test=await readFile(p01Path,"utf8");
    const oldP03Test=await readFile(p03Path,"utf8");
    const newP01Test=unique(oldP01Test,
      '      .toBe("api.get.kindertraining");',
      '      .toBe("api.get.kindertraining-session");',
      "original P01 exact session route mapping");
    const newP03Test=unique(unique(oldP03Test,
      '"server."+phase+".kindertraining"',
      '"server."+phase+".kindertraining-registration"',
      "original P03 registration server split"),
      '"status.403.kindertraining"',
      '"status.403.kindertraining-registration"',
      "original P03 registration status split");
    await writeFile(u12Path,newYouth,"utf8");
    await writeFile(uiPath,newUi,"utf8");
    await writeFile(metricsPath,newMetrics,"utf8");
    await writeFile(p01Path,newP01Test,"utf8");
    await writeFile(p03Path,newP03Test,"utf8");
    await copyFile(FIXTURE,join(root,TARGET));
    const candidateDigest=createHash("sha256")
      .update("ulc-p05-youth-lazy-and-endpoint-timings-v1\0")
      .update(source.candidateDigest).update("\0")
      .update(newYouth).update("\0").update(newUi).update("\0")
      .update(newMetrics).update("\0")
      .update(newP01Test).update("\0").update(newP03Test).digest("hex");
    must(/^[0-9a-f]{64}$/.test(candidateDigest),"invalid P05 digest");
    retain=keepBuild;
    return Object.freeze({...source,
      featureId:"ulc-p05-stage-youth-lazy-endpoint-timing",
      candidateRevision:P05_REVISION,candidateDigest,
      providerWrites:0,databaseMigrations:0,deployApproved:false,
      requiresSeparateStageWorkerGo:true,
      requiresSeparateProductionPermissionGo:true});
  }finally{if(source&&!retain)await cleanupP04StageCandidate(source);}
}
export async function cleanupP05StageCandidate(proof){
  if(proof)await cleanupP04StageCandidate(proof);
}
if(process.argv[1]&&import.meta.url==="file://"+process.argv[1]){
  const proof=await assembleP05StageCandidate();
  console.log(JSON.stringify({revision:proof.candidateRevision,
    digest:proof.candidateDigest,providerWrites:proof.providerWrites,
    databaseMigrations:proof.databaseMigrations,deployApproved:proof.deployApproved}));
}
