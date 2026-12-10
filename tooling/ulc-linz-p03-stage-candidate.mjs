/**
 * P03: additive *Stage-only* timing of the Worker API request lifecycle.
 * Everything is assembled on the exact signed P02 + T54/T52/P01 worker,
 * without touching the original app, production worker, SQL, auth or roles.
 */
import {createHash} from "node:crypto";
import {copyFile,readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {assembleP02StageCandidate,cleanupP02StageCandidate,P02_STAGE_MARKER,
  P02_REVISION} from "./ulc-linz-p02-stage-candidate.mjs";

export const P03_REVISION="ulc-p03-stage-request-breakdown-20261210";
export const P03_STAGE_MARKER="ULC_LINZ_P03_STAGE_CANDIDATE:"+P03_REVISION;
const INDEX="apps/ulc-linz/worker/index.ts";
const UI="apps/ulc-linz/worker/ui.ts";
const METRICS="apps/ulc-linz/worker/performance-metrics.ts";
const TEST_SOURCE="tooling/fixtures/ulc-linz-p03/p03-stage-timing.test.ts";
const TEST_TARGET="apps/ulc-linz/test/p03-stage-timing.test.ts";
const must=(condition,reason)=>{if(!condition)throw Error("ULC P03 STAGE SOURCE STOP: "+reason);};
const replaceExact=(source,from,to,label)=>{
  must(source.split(from).length===2,"unexpected source version: "+label);
  return source.replace(from,to);
};

export function graftP03StageIndex(index){
  must(index.includes("export default createGeneratedWorker()")&&
    index.includes("flushSecurityEventsSafely(runtime)")&&
    index.includes("closeRuntimeSafely(runtime)")&&
    !index.includes("ulcP03ServerTimingResponse"),
    "untrusted Worker lifecycle for Stage instrumentation");
  const helper=String.raw`
/** P03 Stage ONLY: four aggregate clock durations, no route IDs, SQL,
 * database detail, cookies, tokens, user names or body content. */
export function ulcP03ServerTimingResponse(
  response: Response,
  values: { initMs: number; handlerMs: number; finalizeMs: number; totalMs: number },
): Response {
  const valuesToPublish = [values.initMs, values.handlerMs,
    values.finalizeMs, values.totalMs];
  if (valuesToPublish.some(v => !Number.isFinite(v) || v < 0)) return response;
  const duration = (v: number) => String(Math.max(0,
    Math.min(120000, Math.round(v * 10) / 10)));
  const headers = new Headers(response.headers);
  headers.set("server-timing",
    ["ulc_init", "ulc_handler", "ulc_finalize", "ulc_total"]
      .map((key, index) => key + ";dur=" + duration(valuesToPublish[index]!))
      .join(", "));
  // Strengthen cache protection for Stage API responses; preserve all other
  // response status, body, cookies, redirects and security headers.
  headers.set("cache-control", "private, no-store");
  return new Response(response.body, {
    status: response.status, statusText: response.statusText, headers,
  });
}
`;
  let result=replaceExact(index,"export function createGeneratedWorker(",helper+
    "\nexport function createGeneratedWorker(","add typed Stage-only response helper");
  result=replaceExact(result,
    "      let runtime: GeneratedPostgresApplicationRuntime | null = null;\n      let response: Response;",
    String.raw`      // P03 clocks are enabled only on the dedicated protected Preview Worker.
      const ulcP03TimingEnabled = isRecord(env) &&
        env.APPBASIS_RUNTIME_ENVIRONMENT === "generated-preview-ulc-linz" &&
        env.APPBASIS_GENERATED_APP_ID === "ulc-linz" &&
        url.pathname.startsWith("/api/") &&
        !url.pathname.startsWith("/api/health");
      const ulcP03Start = ulcP03TimingEnabled ? performance.now() : 0;
      let ulcP03InitEnd = ulcP03Start;
      let ulcP03Ready = false;
      let runtime: GeneratedPostgresApplicationRuntime | null = null;
      let response: Response;\`,
    "Stage request stopwatch");
  result=replaceExact(result,
    "        runtime = await runtimeFactory(runtimeOptions);\n        if (url.pathname === ",
    String.raw`        runtime = await runtimeFactory(runtimeOptions);
        if (ulcP03TimingEnabled) {
          ulcP03Ready = true;
          ulcP03InitEnd = performance.now();
        }
        if (url.pathname === \`,
    "runtime initialization time");
  result=replaceExact(result,
    '      } catch {\n        logWorkerError("generated_worker_request_failed", "UNEXPECTED_RUNTIME_ERROR");',
    String.raw`      } catch {
        if (ulcP03TimingEnabled && !ulcP03Ready) {
          ulcP03InitEnd = performance.now();
        }
        logWorkerError("generated_worker_request_failed", "UNEXPECTED_RUNTIME_ERROR");\`,
    "failed initialization response remains unchanged");
  result=replaceExact(result,
    "      if (runtime !== null) {\n        await flushSecurityEventsSafely(runtime);\n        await closeRuntimeSafely(runtime);\n      }\n      return response;",
    String.raw`      const ulcP03HandlerEnd = ulcP03TimingEnabled ? performance.now() : 0;
      if (runtime !== null) {
        await flushSecurityEventsSafely(runtime);
        await closeRuntimeSafely(runtime);
      }
      if (ulcP03TimingEnabled) {
        const finished = performance.now();
        response = ulcP03ServerTimingResponse(response, {
          initMs: ulcP03InitEnd - ulcP03Start,
          handlerMs: ulcP03Ready ? ulcP03HandlerEnd - ulcP03InitEnd : 0,
          finalizeMs: finished - ulcP03HandlerEnd,
          totalMs: finished - ulcP03Start,
        });
      }
      return response;\`,
    "auth/security-flush/cleanup unchanged, append read-only Stage timing");
  must(result.includes("ulcP03ServerTimingResponse(response")&&
    result.includes("await flushSecurityEventsSafely(runtime)")&&
    result.includes("await closeRuntimeSafely(runtime)"),
    "P03 lifecycle not preserved");
  return result;
}

export function graftP03StageMetrics(metrics){
  must(metrics.includes("ULC_PERFORMANCE_SCRIPT")&&
    metrics.includes("Browser timings only; no server or database attribution")&&
    !metrics.includes("recordStageTiming"),"untrusted P01 performance source");
  let next=replaceExact(metrics,
    '    const match = /^(nav|api\\\\.get|api\\\\.write)\\\\.([a-z0-9-]+)$/.exec(label);',
    String.raw`    const stage = /^(server\\.(?:init|handler|finalize|total)|status\\.(?:401|403|404|409|429|5xx|network|other))\\.([a-z0-9-]+)$/.exec(label);
    if (stage) return moduleNames.has(stage[2]);
    const match = /^(nav|api\\.get|api\\.write)\\.([a-z0-9-]+)$/.exec(label);\`,
    "fixed stage metrics whitelist");
  const addon=String.raw`
  /** Parse only four fixed Server-Timing names and finite numbers.
   * Any new/hostile headers, descriptions or URLs are silently discarded.
   */
  function recordStageTiming(path, header, startedInGeneration = generation) {
    if (typeof header !== "string" || header.length > 200) return;
    const group = groupForRequest(path);
    const seen = new Set();
    for (const component of header.split(",")) {
      const match = /^\\s*(ulc_init|ulc_handler|ulc_finalize|ulc_total);dur=(\\d{1,6}(?:\\.\\d)?)\\s*$/.exec(component);
      if (!match || seen.has(match[1])) continue;
      seen.add(match[1]);
      const n = Number(match[2]);
      if (!Number.isFinite(n) || n < 0 || n > 120000) continue;
      const phase = {
        ulc_init: "init", ulc_handler: "handler",
        ulc_finalize: "finalize", ulc_total: "total",
      }[match[1]];
      if (phase) record("server." + phase + "." + group,
        n, false, startedInGeneration);
    }
  }

  function recordStageStatus(path, status, startedInGeneration = generation) {
    const category = status === "network" ? "network"
      : status === 401 || status === 403 || status === 404 ||
        status === 409 || status === 429 ? String(status)
      : status >= 500 && status <= 599 ? "5xx" : "other";
    record("status." + category + "." + groupForRequest(path),
      0, false, startedInGeneration);
  }
`;
  next=replaceExact(next,"  function percentile(samples, ratio) {",
    addon+"\n  function percentile(samples, ratio) {",
    "P03 server aggregates and HTTP error-status buckets");
  next=replaceExact(next,
    'scope: "Browser timings only; no server or database attribution"',
    'scope: "Browser and Stage Worker lifecycle timings; no SQL or database attribution"',
    "P03 scope explicitly disclaims SQL/database");
  next=replaceExact(next,
    "    now, apiLabel, navigationLabel, record, epoch: () => generation,",
    "    now, apiLabel, navigationLabel, record, recordStageTiming, recordStageStatus,\n    epoch: () => generation,",
    "P03 safe browser reporter methods");
  return next;
}

export function graftP03StageUi(ui){
  must(ui.includes(P02_STAGE_MARKER)&&
    ui.includes('ulcPerf.apiLabel(path, init.method)')&&
    !ui.includes(P03_STAGE_MARKER),
    "expected fingerprinted P02 browser bundle missing");
  let next=replaceExact(ui,
    'const SETTINGS_KEY = "ulc-linz.countdown.settings.v1";',
    'const SETTINGS_KEY = "ulc-linz.countdown.settings.v1";\n/* '+P03_STAGE_MARKER+' */',
    "P03 live JS marker");
  next=replaceExact(next,
    '  } catch {\n    ulcPerf.record(metricLabel, ulcPerf.now() - requestStartedAt, true, metricGeneration);',
    '  } catch {\n    ulcPerf.recordStageStatus(path, "network", metricGeneration);\n    ulcPerf.record(metricLabel, ulcPerf.now() - requestStartedAt, true, metricGeneration);',
    "network diagnostic without private URL");
  next=replaceExact(next,
    '  let payload = null;\n  try {\n    if (response.headers.get("content-type")?.includes("application/json")) {',
    '  ulcPerf.recordStageTiming(path, response.headers.get("server-timing"), metricGeneration);\n  let payload = null;\n  try {\n    if (response.headers.get("content-type")?.includes("application/json")) {',
    "capture Stage Worker timings even on 401/403/5xx");
  next=replaceExact(next,
    '  if (!response.ok) {\n    ulcPerf.record(metricLabel, ulcPerf.now() - requestStartedAt, true, metricGeneration);',
    '  if (!response.ok) {\n    ulcPerf.recordStageStatus(path, response.status, metricGeneration);\n    ulcPerf.record(metricLabel, ulcPerf.now() - requestStartedAt, true, metricGeneration);',
    "classify errors with fixed code categories only");
  return next;
}

export async function assembleP03StageCandidate({keepBuild=false}={}){
  must(typeof keepBuild==="boolean","invalid keepBuild argument");
  let source,retain=false;
  try {
    source=await assembleP02StageCandidate({keepBuild:true});
    must(source.featureId==="ulc-p02-fast-start-static-assets"&&
      source.candidateRevision===P02_REVISION&&
      source.databaseMigrations===0&&source.providerWrites===0&&
      source.deployApproved===false,"signed P02+T54 Stage baseline missing");
    // All P03 instrumentation is Stage-exclusive, not even composed into Prod.
    const root=source.stageRoot;
    const indexPath=join(root,INDEX),uiPath=join(root,UI),
      metricsPath=join(root,METRICS);
    const beforeIndex=await readFile(indexPath,"utf8");
    const beforeUi=await readFile(uiPath,"utf8");
    const beforeMetrics=await readFile(metricsPath,"utf8");
    const afterIndex=graftP03StageIndex(beforeIndex);
    const afterUi=graftP03StageUi(beforeUi);
    const afterMetrics=graftP03StageMetrics(beforeMetrics);
    await writeFile(indexPath,afterIndex,"utf8");
    await writeFile(uiPath,afterUi,"utf8");
    await writeFile(metricsPath,afterMetrics,"utf8");
    await copyFile(TEST_SOURCE,join(root,TEST_TARGET));
    const candidateDigest=createHash("sha256")
      .update("ulc-p03-stage-api-lifecycle-v1\0")
      .update(source.candidateDigest).update("\0")
      .update(afterIndex).update("\0").update(afterUi).update("\0")
      .update(afterMetrics).digest("hex");
    must(/^[0-9a-f]{64}$/.test(candidateDigest),"invalid P03 digest");
    retain=keepBuild;
    return Object.freeze({...source,
      featureId:"ulc-p03-stage-api-lifecycle-breakdown",
      candidateRevision:P03_REVISION,candidateDigest,
      providerWrites:0,databaseMigrations:0,deployApproved:false,
      requiresSeparateStageWorkerGo:true,
      requiresSeparateProductionPermissionGo:true});
  }finally{if(source&&!retain)await cleanupP02StageCandidate(source);}
}
export async function cleanupP03StageCandidate(proof){
  if(proof)await cleanupP02StageCandidate(proof);
}
if(process.argv[1]&&import.meta.url==="file://"+process.argv[1]){
  const proof=await assembleP03StageCandidate();
  console.log(JSON.stringify({revision:proof.candidateRevision,
    digest:proof.candidateDigest,providerWrites:proof.providerWrites,
    databaseMigrations:proof.databaseMigrations,deployApproved:proof.deployApproved}));
}
