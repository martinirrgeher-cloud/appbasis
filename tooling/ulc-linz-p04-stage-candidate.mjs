/**
 * P04a: a *single* authorized Stage-only weekly Kindertraining read.
 * Assemble the exact signed P03/P02/P01/T52/T54 Worker; leave Production
 * and all existing single-day, save, CAS and permission contracts unchanged.
 */
import {createHash} from "node:crypto";
import {copyFile,readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {assembleP03StageCandidate,cleanupP03StageCandidate,
  P03_STAGE_MARKER,P03_REVISION} from "./ulc-linz-p03-stage-candidate.mjs";

export const P04_REVISION="ulc-p04a-stage-kindertraining-week-read-20261210";
export const P04_STAGE_MARKER="ULC_LINZ_P04_STAGE_CANDIDATE:"+P04_REVISION;
const INDEX="apps/ulc-linz/worker/index.ts";
const UI="apps/ulc-linz/worker/ui.ts";
const FIXTURE="tooling/fixtures/ulc-linz-p04/p04-stage-week-batch.test.ts";
const TARGET="apps/ulc-linz/test/p04-stage-week-batch.test.ts";
const stop=reason=>{throw Error("ULC P04 STAGE SOURCE STOP: "+reason);};
const must=(condition,reason)=>{if(!condition)stop(reason);};
function replaceExact(source,from,to,label){
  must(typeof source==="string"&&typeof from==="string"&&
    source.split(from).length===2,"unexpected source version: "+label);
  return source.replace(from,to);
}

/** Handler only exists in Stage-composed code, never the Productive Worker. */
export function graftP04StageIndex(index){
  must(index.includes("ulcP03ServerTimingResponse")&&
    !index.includes("parseP04WeekSessionsQuery")&&
    index.includes("async function kindertrainingSessionResponse(")&&
    index.includes('url.pathname === "/api/modules/kindertraining/session"'),
    "unexpected P03/T54 protected Stage baseline");
  const handler=[
    "/** P04a: exact, bounded, ordered weekdays of one ISO-Monday week.",
    " * The caller still fetches the authoritative calendar separately.",
    " * This pure parser does not grant access or query any data. */",
    "export function parseP04WeekSessionsQuery(url: URL): {",
    "  groupId: string; weekStart: string; dates: string[];",
    "} {",
    '  const keys=[...url.searchParams.keys()];',
    '  if (keys.length!==3 ||',
    '    new Set(keys).size!==3 ||',
    '    keys.some(key=>!["groupId","weekStart","sessionDates"].includes(key))) {',
    '    throw new InvalidKindertrainingRequestError();',
    '  }',
    '  const groupId=url.searchParams.get("groupId")||"";',
    '  const weekStart=url.searchParams.get("weekStart")||"";',
    '  const raw=url.searchParams.get("sessionDates")||"";',
    '  if (!groupId || groupId.length>200 || groupId.trim()!==groupId ||',
    '    !raw || raw.length>76) throw new InvalidKindertrainingRequestError();',
    '  let allowed: readonly string[];',
    '  try { allowed=attendanceWeekDates(weekStart); }',
    '  catch { throw new InvalidKindertrainingRequestError(); }',
    '  const dates=raw.split(",");',
    '  if (dates.length<1 || dates.length>7 ||',
    '      dates.some(day=>day.length!==10)) {',
    '    throw new InvalidKindertrainingRequestError();',
    '  }',
    '  let last=-1;',
    '  for (const date of dates) {',
    '    const index=allowed.indexOf(date);',
    '    if (index<=last) throw new InvalidKindertrainingRequestError();',
    '    last=index;',
    '  }',
    '  return {groupId,weekStart,dates};',
    '}',
    '',
    '/** One identity/permission check and one runtime for <=7 authorized',
    ' * read-only daily snapshots. Individual failures stay individual; never',
    ' * expose errors, unauthorized group IDs or partial response outside scope. */',
    'async function kindertrainingWeekSessionsResponse(',
    '  request: Request, runtime: GeneratedPostgresApplicationRuntime,',
    '  url: URL,',
    '): Promise<Response> {',
    '  if (request.method!=="GET") {',
    '    return methodNotAllowedFor("GET","Kindertraining week sessions");',
    '  }',
    '  const access=await authorizeKindertrainingRequest(request,runtime,url,"view");',
    '  if (access instanceof Response) return access;',
    '  let query: ReturnType<typeof parseP04WeekSessionsQuery>;',
    '  try { query=parseP04WeekSessionsQuery(url); }',
    '  catch { return invalidKindertrainingSession(); }',
    '  if (!kindertrainingGroupAllowed(access,query.groupId)) {',
    '    return kindertrainingGroupScopeDenied(runtime,access,"view");',
    '  }',
    '  const available=await runtime.kindertraining.listGroups(access.organizationId);',
    '  if (!available.some(group=>group.id===query.groupId)) {',
    '    return kindertrainingGroupNotFound();',
    '  }',
    '  const settled=await Promise.allSettled(query.dates.map(sessionDate=>',
    '    runtime.kindertraining.readSnapshot(access.organizationId,',
    '      query.groupId,sessionDate)));',
    '  const days=settled.map((result,index)=>({',
    '    sessionDate:query.dates[index],',
    '    status:result.status==="fulfilled" ? "ok" : "unavailable",',
    '    snapshot:result.status==="fulfilled" ? result.value : null,',
    '  }));',
    '  return Response.json({groupId:query.groupId,',
    '    weekStart:query.weekStart,days},{',
    '    headers:{"cache-control":"private, no-store"},',
    '  });',
    '}',
    '',
  ].join("\n");
  let next=replaceExact(index,"async function kindertrainingSessionResponse(",
    handler+"async function kindertrainingSessionResponse(",
    "bounded authorized session batch");
  next=replaceExact(next,
    '        } else if (url.pathname === "/api/modules/kindertraining/session") {',
    '        } else if (url.pathname === "/api/modules/kindertraining/sessions") {\n'+
    '          response = await kindertrainingWeekSessionsResponse(request,runtime,url);\n'+
    '        } else if (url.pathname === "/api/modules/kindertraining/session") {',
    "new route before old single-day route");
  must(next.includes("ulcP03ServerTimingResponse")&&
    next.includes('url.pathname === "/api/modules/kindertraining/sessions"')&&
    next.includes("await Promise.allSettled(query.dates.map")&&
    next.includes("kindertrainingGroupAllowed(access,query.groupId)"),
    "session auth and read-only routing not preserved");
  return next;
}

/** Preserve existing seven independent GETs as fallback without retries of
 * any writes. Auth 401/403 is always a hard stop, never bypassed by fallback. */
export function graftP04StageUi(ui){
  must(ui.includes(P03_STAGE_MARKER)&&
    !ui.includes(P04_STAGE_MARKER)&&
    ui.includes("async function loadKindertrainingWeek("),
    "expected P03 live browser bundle missing");
  const old=[
    "    const responses = await Promise.allSettled(",
    "      dates.map((sessionDate) =>",
    "        requestJson(",
    '          "/api/modules/kindertraining/session?groupId=" +',
    '            encodeURIComponent(groupId) +',
    '            "&sessionDate=" +',
    "            encodeURIComponent(sessionDate),",
    "        ),",
    "      ),",
    "    );",
  ].join("\n");
  const replacement=[
    '    // P04a: one authorization/runtime round-trip for the known calendar',
    '    // dates. Never cache snapshots: fresh GETs preserve revision/CAS edits.',
    '    // The existing seven-per-day path remains the safe fallback.',
    '    const legacyDailyRead = () => Promise.allSettled(',
    '      dates.map((sessionDate) =>',
    '        requestJson(',
    '          "/api/modules/kindertraining/session?groupId=" +',
    '            encodeURIComponent(groupId) +',
    '            "&sessionDate=" +',
    '            encodeURIComponent(sessionDate),',
    '        ),',
    '      ),',
    '    );',
    '    const responses = dates.length === 0 ? [] : await (async () => {',
    '      try {',
    '        const batch = await requestJson(',
    '          "/api/modules/kindertraining/sessions?groupId=" +',
    '            encodeURIComponent(groupId) +',
    '            "&weekStart=" + encodeURIComponent(weekStart) +',
    '            "&sessionDates=" + encodeURIComponent(dates.join(",")),',
    '        );',
    '        if (batch?.groupId !== groupId || batch?.weekStart !== weekStart ||',
    '            !Array.isArray(batch.days) || batch.days.length !== dates.length ||',
    '            !batch.days.every((entry,index)=>',
    '              entry?.sessionDate === dates[index] &&',
    '              (entry?.status === "unavailable" && entry.snapshot === null ||',
    '               entry?.status === "ok" && entry.snapshot &&',
    '                 typeof entry.snapshot === "object"))) {',
    '          throw new Error("INVALID_KINDERTRAINING_BATCH");',
    '        }',
    '        return batch.days.map(entry=>entry.status === "ok"',
    '          ? { status:"fulfilled", value:{snapshot:entry.snapshot} }',
    '          : { status:"rejected", reason:null });',
    '      } catch (error) {',
    '        // Never reinterpret denied data access as a transport failure.',
    '        if (error?.status === 401 || error?.status === 403) throw error;',
    '        return legacyDailyRead();',
    '      }',
    '    })();',
  ].join("\n");
  let next=replaceExact(ui,old,replacement,
    "existing calendar-bounded seven-day session read");
  next=replaceExact(next,
    '/* '+P03_STAGE_MARKER+' */',
    '/* '+P03_STAGE_MARKER+' */\n/* '+P04_STAGE_MARKER+' */',
    "verified P03 session marker");
  must(next.includes("const legacyDailyRead")&&
    next.includes('error?.status === 401 || error?.status === 403')&&
    next.includes(P04_STAGE_MARKER),"fallback/authorization guard missing");
  return next;
}

export async function assembleP04StageCandidate({keepBuild=false}={}){
  must(typeof keepBuild==="boolean","invalid keepBuild argument");
  let source,retain=false;
  try {
    source=await assembleP03StageCandidate({keepBuild:true});
    must(source.featureId==="ulc-p03-stage-api-lifecycle-breakdown"&&
      source.candidateRevision===P03_REVISION&&
      source.databaseMigrations===0&&source.providerWrites===0&&
      source.deployApproved===false,"signed P03 Stage source missing");
    const root=source.stageRoot;
    const indexPath=join(root,INDEX),uiPath=join(root,UI);
    const oldIndex=await readFile(indexPath,"utf8");
    const oldUi=await readFile(uiPath,"utf8");
    const nextIndex=graftP04StageIndex(oldIndex);
    const nextUi=graftP04StageUi(oldUi);
    await writeFile(indexPath,nextIndex,"utf8");
    await writeFile(uiPath,nextUi,"utf8");
    await copyFile(FIXTURE,join(root,TARGET));
    const candidateDigest=createHash("sha256")
      .update("ulc-p04a-stage-week-sessions-v1\0")
      .update(source.candidateDigest).update("\0")
      .update(nextIndex).update("\0").update(nextUi).digest("hex");
    must(/^[0-9a-f]{64}$/.test(candidateDigest),"invalid P04 digest");
    retain=keepBuild;
    return Object.freeze({...source,
      featureId:"ulc-p04a-kindertraining-week-batch",
      candidateRevision:P04_REVISION,candidateDigest,
      providerWrites:0,databaseMigrations:0,deployApproved:false,
      requiresSeparateStageWorkerGo:true,
      requiresSeparateProductionPermissionGo:true});
  }finally{if(source&&!retain)await cleanupP03StageCandidate(source);}
}
export async function cleanupP04StageCandidate(proof){
  if(proof)await cleanupP03StageCandidate(proof);
}
if(process.argv[1]&&import.meta.url==="file://"+process.argv[1]){
  const proof=await assembleP04StageCandidate();
  console.log(JSON.stringify({revision:proof.candidateRevision,
    digest:proof.candidateDigest,providerWrites:proof.providerWrites,
    databaseMigrations:proof.databaseMigrations,deployApproved:proof.deployApproved}));
}
