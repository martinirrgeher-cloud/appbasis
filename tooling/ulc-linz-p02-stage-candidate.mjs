/**
 * P02a/P02b – source-only, Stage-first performance candidate.
 *
 * Compose exactly the signed T52/T54 + reviewed P01 Worker; never ship
 * the stale pre-T54 UI from PR #858. All transformations below are exact,
 * fail-closed and applied to disposable stage/production source worktrees.
 *
 * No provider access, secrets, database SQL, migration, grants or deployment.
 */
import {createHash} from "node:crypto";
import {copyFile,readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {assembleP01StageCandidate,cleanupP01StageCandidate,P01_STAGE_MARKER} from "./ulc-linz-p01-stage-candidate.mjs";

export const P02_REVISION="ulc-p02a-p02b-stage-faststart-20261210";
export const P02_STAGE_MARKER="ULC_LINZ_P02_STAGE_CANDIDATE:"+P02_REVISION;
const UI="apps/ulc-linz/worker/ui.ts";
const PLAN="apps/ulc-linz/worker/training-plans-ui.ts";
const TESTS=Object.freeze([
  ["tooling/fixtures/ulc-linz-p02/p02-versioned-assets.test.ts",
   "apps/ulc-linz/test/p02-versioned-assets.test.ts"],
  ["tooling/fixtures/ulc-linz-p02/p02-deferred-bootstraps.test.ts",
   "apps/ulc-linz/test/p02-deferred-bootstraps.test.ts"],
]);
const stop=reason=>{throw Error("ULC P02 STAGE SOURCE STOP: "+reason);};
const must=(condition,reason)=>{if(!condition)stop(reason);};
function uniqueReplace(source,from,to,label){
  must(typeof source==="string"&&typeof from==="string"&&
    source.split(from).length===2,"unexpected source version: "+label);
  return source.replace(from,to);
}

/** Reviewed P02a static-public asset serving code; pinned to PR #858.
 * Public JS/CSS only. HTML/auth/API/PWA paths stay no-store.
 */
const PUBLIC_ASSET_FOOTER = "/**\n * P02: Versioned, PUBLIC code-only assets. Use separate deterministic fingerprints\n * (not a security signature) so a new deployment never reuses a stale JS/CSS\n * cache entry. Neither the HTML nor authenticated API responses are cacheable.\n *\n * The fingerprints are generated once per isolated Worker startup. The old\n * /app.js and /app.css paths remain no-store for legacy references.\n */\nfunction ulcStaticAssetFingerprint(source: string): string {\n  let left = 0x811c9dc5;\n  let right = 0x7dc4e1f3;\n  for (let i = 0; i < source.length; i++) {\n    const code = source.charCodeAt(i);\n    left = Math.imul(left ^ code, 0x01000193);\n    right = Math.imul(right ^ code, 0x5bd1e995);\n  }\n  return (left >>> 0).toString(36) + \"-\" +\n    (right >>> 0).toString(36) + \"-\" + source.length.toString(36);\n}\n\nexport const ULC_LINZ_STATIC_ASSETS = Object.freeze({\n  css: \"/assets/ulc-app-\" + ulcStaticAssetFingerprint(ULC_LINZ_APP_CSS) + \".css\",\n  js: \"/assets/ulc-app-\" + ulcStaticAssetFingerprint(ULC_LINZ_APP_SCRIPT) + \".js\",\n});\nconst ULC_LINZ_VERSIONED_HTML = ULC_LINZ_APP_HTML\n  .replace('href=\"/app.css\"', 'href=\"' + ULC_LINZ_STATIC_ASSETS.css + '\"')\n  .replace('src=\"/app.js\"', 'src=\"' + ULC_LINZ_STATIC_ASSETS.js + '\"');\n\nexport function generatedUiResponse(request: Request): Response | null {\n  const pathname = new URL(request.url).pathname;\n  if (request.method !== \"GET\" && request.method !== \"HEAD\") return null;\n  const pwaResponse = generatedPwaResponse(request);\n  if (pwaResponse !== null) return pwaResponse;\n\n  if (pathname === \"/\") {\n    return staticResponse(\n      ULC_LINZ_VERSIONED_HTML,\n      \"text/html; charset=utf-8\",\n      request.method === \"HEAD\",\n      true,\n    );\n  }\n  if (pathname === \"/datenschutz\" || pathname === \"/datenschutz/\") {\n    return staticResponse(\n      ULC_LINZ_PRIVACY_HTML,\n      \"text/html; charset=utf-8\",\n      request.method === \"HEAD\",\n      true,\n    );\n  }\n  if (pathname === ULC_LINZ_STATIC_ASSETS.css) {\n    return staticResponse(\n      ULC_LINZ_APP_CSS,\n      \"text/css; charset=utf-8\",\n      request.method === \"HEAD\",\n      false,\n      true,\n    );\n  }\n  if (pathname === ULC_LINZ_STATIC_ASSETS.js) {\n    return staticResponse(\n      ULC_LINZ_APP_SCRIPT,\n      \"text/javascript; charset=utf-8\",\n      request.method === \"HEAD\",\n      false,\n      true,\n    );\n  }\n  // Old, non-versioned aliases remain uncached to prevent stale responses.\n  if (pathname === \"/app.css\") {\n    return staticResponse(\n      ULC_LINZ_APP_CSS,\n      \"text/css; charset=utf-8\",\n      request.method === \"HEAD\",\n    );\n  }\n  if (pathname === \"/app.js\") {\n    return staticResponse(\n      ULC_LINZ_APP_SCRIPT,\n      \"text/javascript; charset=utf-8\",\n      request.method === \"HEAD\",\n    );\n  }\n  return null;\n}\n\nfunction staticResponse(\n  body: string,\n  contentType: string,\n  headOnly: boolean,\n  html = false,\n  immutable = false,\n): Response {\n  const headers = new Headers({\n    \"cache-control\": immutable ? \"public, max-age=31536000, immutable\" : \"no-store\",\n    \"content-type\": contentType,\n    \"x-content-type-options\": \"nosniff\",\n  });\n  if (html) {\n    headers.set(\"x-frame-options\", \"DENY\");\n    headers.set(\n      \"content-security-policy\",\n      \"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'; form-action 'self'\",\n    );\n  }\n  return new Response(headOnly ? undefined : body, { status: 200, headers });\n}\n";

/** Reassemble only the expensive secondary GETs when their area is opened.
 * IMPORTANT: Permissions are still checked by the existing module bootstrap
 * and all existing session guards, CAS rules, drafts and writes are intact.
 */
export function graftP02Ui(ui){
  must(ui.includes(P01_STAGE_MARKER)&&
    ui.includes("T46_ALPHABETISCHE_DROPDOWNS_V1")&&
    ui.includes("ULC_LINZ_CANDIDATE_REVISION:ulc-t52-individual-sets-stage-20261208"),
    "signed T54+P01 Stage UI not present");
  let next=ui;
  next=uniqueReplace(next,
    'let selfRegistrationWeekStart = "";\nlet selfRegistrationOptions = [];',
    'let selfRegistrationWeekStart = "";\nlet selfRegistrationWeekLoaded = false;\nlet selfRegistrationOptions = [];',
    "new session-only weekly-loaded flag");
  next=uniqueReplace(next,
    '  selfRegistrationWeekStart = "";\n  selfRegistrationOptions = [];\n  selfRegistrationNoteDrafts.clear();',
    '  selfRegistrationWeekStart = "";\n  selfRegistrationWeekLoaded = false;\n  selfRegistrationOptions = [];\n  selfRegistrationNoteDrafts.clear();',
    "logout invalidates pending/loaded week");
  next=uniqueReplace(next,
    '  selfRegistrationWeekStart = localWeekStart(new Date());\n  selfRegistrationOptions = [];\n  selfRegistrationNoteDrafts.clear();',
    '  selfRegistrationWeekStart = localWeekStart(new Date());\n  selfRegistrationWeekLoaded = false;\n  selfRegistrationOptions = [];\n  selfRegistrationNoteDrafts.clear();',
    "session start clears weekly readiness");
  next=uniqueReplace(next,
    '    selfRegistrationReady = true;\n    await loadSelfRegistration(true, new Map([[probeDate, probe]]));',
    [
      '    // The single day GET proves access and contract. The other six',
      '    // weekday GETs are deferred until the registration screen is opened.',
      '    selfRegistrationReady = true;',
      '    selfRegistrationWeekLoaded = false;',
      '    renderSelfRegistration();',
      '    refreshAppAvailability();',
    ].join("\n"),
    "don't fetch entire registration week during sign-in");
  next=uniqueReplace(next,
    '    selfRegistrationWeekStart = weekStart;\n    selfRegistrationOptions = options;\n    selfRegistrationReady = true;',
    '    selfRegistrationWeekStart = weekStart;\n    selfRegistrationOptions = options;\n    selfRegistrationWeekLoaded = true;\n    selfRegistrationReady = true;',
    "mark completed valid weekly data only");
  next=uniqueReplace(next,
    '    selfRegistrationOptions = [];\n    if (!wasReady || error?.status === 403) {',
    '    selfRegistrationOptions = [];\n    selfRegistrationWeekLoaded = false;\n    if (!wasReady || error?.status === 403) {',
    "a failed registration week is never marked loaded");
  next=uniqueReplace(next,
    'function prepareSelfRegistrationView() {\n  if (!selfRegistrationWeekStart) {\n    selfRegistrationWeekStart = localWeekStart(new Date());\n  }\n  renderSelfRegistrationWeekLabel();\n}',
    [
      'function prepareSelfRegistrationView() {',
      '  if (!selfRegistrationWeekStart) {',
      '    selfRegistrationWeekStart = localWeekStart(new Date());',
      '  }',
      '  renderSelfRegistrationWeekLabel();',
      '  // No speculative data loading: only an authenticated, already',
      '  // authorized screen enters here. Existing request-generation and',
      '  // in-flight guards prevent stale writes and duplicate weekly reads.',
      '  if (selfRegistrationReady && !selfRegistrationLoading &&',
      '      !selfRegistrationWeekLoaded) void loadSelfRegistration();',
      '}',
    ].join("\n"),
    "fetch week once when registration is actually visible");
  const marker='/* '+P02_STAGE_MARKER+' */';
  next=uniqueReplace(next,'const SETTINGS_KEY = "ulc-linz.countdown.settings.v1";',
    'const SETTINGS_KEY = "ulc-linz.countdown.settings.v1";\n'+marker,
    "only this reviewed candidate is served");
  // The old generatedUiResponse footer is still no-store. Only replace this
  // exact static route implementation; do not graft the stale P02 UI body.
  const staticStart=next.indexOf("export function generatedUiResponse(request: Request)");
  must(staticStart>0&&next.indexOf("export function generatedUiResponse(request: Request)",staticStart+1)<0,
    "P01 generated route footer absent or duplicated");
  const existing=next.slice(staticStart);
  must(existing.includes('if (pathname === "/app.js")')&&
    existing.includes('if (pathname === "/app.css")')&&
    existing.includes('"cache-control": "no-store"')&&
    !existing.includes("immutable")&&
    existing.endsWith("}\n"),
    "original no-store HTML/JS/CSS footer changed");
  next=next.slice(0,staticStart)+PUBLIC_ASSET_FOOTER;
  must(next.includes(P02_STAGE_MARKER)&&
    next.includes('ULC_LINZ_VERSIONED_HTML')&&
    next.includes('public, max-age=31536000, immutable'),
    "P02 startup or public assets did not graft");
  return next;
}

export function graftP02Plan(plan){
  return uniqueReplace(plan,
    '    renderTrainingPlanBlockTemplates();\n    renderTrainingPlanMode();\n    await loadTrainingPlanOverview();',
    [
      '    renderTrainingPlanBlockTemplates();',
      '    renderTrainingPlanMode();',
      '    // The screen is still permission-gated by this bootstrap, while its',
      '    // expensive group overview is fetched only by prepareTrainingPlansView',
      '    // via the existing loadTrainingPlanActiveView/GET guards.',
      '    renderTrainingPlanOverview();',
    ].join("\n"),
    "defer full planning overview until screen is opened");
}

export async function assembleP02StageCandidate({keepBuild=false}={}){
  must(typeof keepBuild==="boolean","invalid keepBuild argument");
  let source,retain=false;
  try{
    source=await assembleP01StageCandidate({keepBuild:true});
    must(source.featureId==="ulc-p01-local-performance-metrics"&&
      source.databaseMigrations===0&&source.providerWrites===0&&
      source.deployApproved===false&&
      source.requiresTrainingPlanSchemaVersion===3,
      "missing signed P01+T54 Stage baseline");
    const digest=createHash("sha256").update("ulc-p02-startup-assets-v1\0")
      .update(source.candidateDigest).update("\0");
    for(const root of [source.stageRoot,source.productionRoot]){
      const uiPath=join(root,UI),planPath=join(root,PLAN);
      const oldUi=await readFile(uiPath,"utf8");
      const oldPlan=await readFile(planPath,"utf8");
      const newUi=graftP02Ui(oldUi);
      const newPlan=graftP02Plan(oldPlan);
      await writeFile(uiPath,newUi,"utf8");
      await writeFile(planPath,newPlan,"utf8");
      for(const [fixture,target] of TESTS)await copyFile(fixture,join(root,target));
      digest.update(root===source.stageRoot?"stage\0":"production\0")
        .update(newUi).update("\0").update(newPlan).update("\0");
    }
    const candidateDigest=digest.digest("hex");
    must(/^[0-9a-f]{64}$/.test(candidateDigest)&&
      candidateDigest!==source.candidateDigest,
      "P02 candidate digest invalid");
    retain=keepBuild;
    return Object.freeze({
      ...source,featureId:"ulc-p02-fast-start-static-assets",
      candidateRevision:P02_REVISION,candidateDigest,
      databaseMigrations:0,providerWrites:0,deployApproved:false,
      requiresSeparateStageWorkerGo:true,
      requiresSeparateProductionPermissionGo:true,
    });
  }finally{if(source&&!retain)await cleanupP01StageCandidate(source);}
}
export async function cleanupP02StageCandidate(proof){
  if(proof)await cleanupP01StageCandidate(proof);
}
if(process.argv[1]&&import.meta.url==="file://"+process.argv[1]){
  const proof=await assembleP02StageCandidate();
  console.log(JSON.stringify({revision:proof.candidateRevision,
    digest:proof.candidateDigest,providerWrites:proof.providerWrites,
    databaseMigrations:proof.databaseMigrations,
    deployApproved:proof.deployApproved}));
}
