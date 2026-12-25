/** AP20.2: risk-based review only, not a deployment authorization.
 * Trusted input: the authenticated, exact-inventory owner assessment AND the
 * runner's actual immutable before/after blobs and Git patch. Mechanical
 * vetoes are defence in depth, not a semantic proof of arbitrary TypeScript.
 * Unknown/critical scope remains independently reviewed.
 */
export const AP202_POLICY_PATH="tooling/ulc-linz-production-only-ap202-risk.mjs";
export const AP202_VERSION=3;
const PATH=/^[a-zA-Z0-9_./-]+$/;
const APP=/^apps\/ulc-linz\/(worker|src|test|docs)\//;
const MODULE=/^modules\/[a-z][a-z0-9-]*\/(src|test)\//;
const DOC=/^docs\/ulc-linz\//;
const CODE=/\.(?:ts|tsx|js|jsx|mjs)$/;
const CRITICAL_COMPONENT=/(?:^|[\/._-])(?:auth(?:entication|orization|orize)?|login|identity|account|user|users|admin|provisioning|provision|access|acl|rls|permission|permissions|role|roles|grant|revoke|scope|security|privacy|private|secret|secrets|credential|credentials|token|password|session|sessions|audit|actor|owner|guard|policy|production|preview|protected|release|deploy|backup|restore|recovery|retention|deletion|erasure|delete|export|lifecycle|migration|migrations|schema|route|routing|http|api|ingress|provider|billing|payment|telemetry|config|fixtures|helpers|setup|review|admission|gate|contract|runbook)(?:[\/._-]|$)/i;
const DATA_COMPONENT=/(?:^|[\/._-])(?:postgres|repository|persistence|database|sql)(?:[\/._-]|$)/i;
const PROTECTED_RUNTIME=new Set(["apps/ulc-linz/worker/app.ts","apps/ulc-linz/worker/index.ts",
  "apps/ulc-linz/worker/postgres.ts","apps/ulc-linz/worker/ui.ts"]);
const REVIEW_FLAGS=["authorizationChanged","dataAccessChanged","dataWriteChanged","schemaChanged",
  "securityControlsChanged","releasePolicyChanged","testProtectionReduced","uncertainScope",
  "privacyChanged","providerChanged","externalCommunicationChanged","secretHandlingChanged","protectedRuntimeChanged"];
export function validAp202Assessment(a){
  return a?.policyVersion===AP202_VERSION&&a.diffReviewed===true&&a.callPathsReviewed===true&&
    a.functionalRegressionPassed===true&&a.testProtectionVerified===true&&
    REVIEW_FLAGS.every(key=>a[key]===false)&&typeof a.readOnlyQueryChanged==="boolean"&&
    a.readContractVerified===a.readOnlyQueryChanged;
}
// Role/category exclusion, not an enumerated list of existing feature files.
// New ordinary modules/views/domain sources are eligible. Configuration,
// shared platform packages, protected entrypoints, migrations, runtime and
// infrastructure cannot enter this lane.
export function ap202PathKind(path){
  if(typeof path!=="string"||!PATH.test(path)||path.startsWith("/")||
    path.split("/").some(part=>!part||part==="."||part==="..")||
    CRITICAL_COMPONENT.test(path)||PROTECTED_RUNTIME.has(path)||
    /(?:^|\/)(?:\.env|\.git|wrangler|package\.json|tsconfig|pnpm-lock)/i.test(path))return null;
  const app=APP.exec(path),mod=MODULE.exec(path);
  if(!app&&!mod&&!DOC.test(path))return null;
  if(DOC.test(path)||app?.[1]==="docs")return /\.md$/i.test(path)?"docs":null;
  if(app?.[1]==="test"||mod?.[1]==="test"||/\.test\.(?:ts|tsx|js|mjs)$/.test(path))
    return CODE.test(path)&&/\.test\.(?:ts|tsx|js|mjs)$/.test(path)?"test":null;
  if(DATA_COMPONENT.test(path))return CODE.test(path)?"read-only-query":null;
  if(/\.css$/.test(path))return "layout";
  return CODE.test(path)?"functional":null;
}
export const isAp202ReviewablePath=path=>ap202PathKind(path)!==null;
export const isAp202DeployablePath=path=>["functional","layout","read-only-query"].includes(ap202PathKind(path));
// Explicit security effects, on removed AND added lines. A positive marker
// alone is never sufficient. Names and tokens are deliberately conservative;
// the full call-path assessment is still required for indirect effects.
const SECURITY=/\b\w*(?:CanEdit|CanView|CanRead|CanWrite|IsAdmin|IsTrainer|HasPermission|Authorization|Permission|DataScope|AccessDenied|AllowedActor|Guard|Authoriz)\w*\b|\b(?:auth\w*|authoriz\w*|assert\w*(?:Actor|Permission|Scope|Session|Owner)|permission\w*|scope\w*|membership\w*|isAdmin|isTrainer|canEdit|canView|canRead|canWrite|hasPermission|capabilit\w*|roles?|session\w*|credentials?\w*|password\w*|secrets?\w*|tokens?\w*|tenant\w*|organizationId|organization_id|orgId|principal\w*|userId|user_id|(?:is|has)?(?:Allowed|Denied|Authenticated)|\w*Postgres\w*|\w*Sql\w*|\w*Sqlite\w*|fetch|XMLHttpRequest|sendBeacon|WebSocket|EventSource|localStorage|sessionStorage|indexedDB|document\.cookie|innerHTML|outerHTML|insertAdjacentHTML|dangerouslySetInnerHTML|eval|__proto__|Reflect|GRANT\s+|REVOKE\s+|SELECT\s+[^;]*\s+FROM|INSERT\s+INTO|UPDATE\s+[^;]*\s+SET|DELETE\s+FROM|TRUNCATE\s+|DROP\s+(?:TABLE|SCHEMA|ROLE|DATABASE)|ALTER\s+(?:TABLE|ROLE|SCHEMA|DATABASE)|CREATE\s+TABLE|EXECUTE\s+|SECURITY\s+DEFINER)\b|(?:\/api\/|\/auth\/)|\b(?:require|import)\s*\(|\bnew\s+(?:Worker|SharedWorker)\s*\(|\b(?:process\.env|node:(?:fs|child_process|net|http|https|vm)|db\.query|db\.execute|database\.query)\b|\b(?:skip|only|todo)\s*\(|(?:\.skip|\.only|\.todo)\b|<\s*(?:script|iframe|object|embed)\b|\bon[a-z]+\s*=\s*["']|javascript\s*:|\\u(?:[a-fA-F0-9]{4}|\{)/i;
const TEST_BYPASS=/\b(?:skip|only|todo)\s*\(|\.(?:skip|only|todo)\b|\b(?:process\.exit|Deno\.exit|eval|vi\.disable|jest\.disable)\b|\b(?:mock|stub|spyOn)\s*\([^\n]*(?:auth|permission|scope|secret|security|access)/i;
const TEST_EXTERNAL=/\b(?:fetch|XMLHttpRequest|sendBeacon|WebSocket|EventSource|process\.env|node:(?:child_process|net|http|https|vm)|GRANT|REVOKE|TRUNCATE|DROP|INSERT\s+INTO|DELETE\s+FROM|UPDATE\s+[^;]*\s+SET|ALTER\s+TABLE|CREATE\s+TABLE)\b/i;
const STYLE_RISK=/(?:url\s*\(|@import\b|expression\s*\(|javascript\s*:|behavior\s*:|<\s*script|\\)/i;
const controls=/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u202a-\u202e\u2066-\u2069]/;
function regularText(source){return typeof source==="string"&&source.length<=1024*1024&&!controls.test(source);}
const securityLine=line=>/\bFunction\s*\(/.test(line)||SECURITY.test(line.replace(/\brole=["'](?:button|status|alert|dialog|list|listitem|tab|tabpanel|tablist|group|region|presentation|img|menu|menuitem)["']/gi,""));
function securityWindows(source){
  if(source===null)return [];
  const lines=source.split("\n");
  return lines.flatMap((line,i)=>securityLine(line)?[lines.slice(Math.max(0,i-3),i+4).join("\n")]:[]);
}
// Existing ordinary tests can update only concrete number/string expected
// values in simple equality assertions. Test names, inputs, assertions,
// polarity and the rest of the source must remain unchanged, or a new test
// must be appended. Boolean/security assertions and broad rewrites STOP.
const EXPECTED="[AP202_EXPECTED_LITERAL]";
const literal=/(?:-?\d+(?:\.\d+)?|"[A-Za-z0-9 _.,:;!?+/-]{1,120}"|'[A-Za-z0-9 _.,:;!?+/-]{1,120}')/.source;
const expectedAssert=new RegExp("(\\bassert\\.(?:equal|strictEqual)\\([^\\n;]+?,\\s*)"+literal+"(\\s*\\)\\s*;)", "g");
const expectedVitest=new RegExp("(\\bexpect\\([^\\n;]+?\\)\\.toBe\\(\\s*)"+literal+"(\\s*\\)\\s*;)", "g");
const normalizedTests=source=>source.includes(EXPECTED)?null:source.replace(expectedAssert,"$1"+EXPECTED+"$2").replace(expectedVitest,"$1"+EXPECTED+"$2");
function testsPreserved(before,after){
  if(before.endsWith("\n")&&after.startsWith(before))return true;
  if(securityWindows(before).length||securityWindows(after).length)return false;
  const a=normalizedTests(before),b=normalizedTests(after);
  return a!==null&&b!==null&&(a===b||a.endsWith("\n")&&b.startsWith(a));
}
function changedLines(patch){
  if(typeof patch!=="string"||patch.length===0||patch.length>1024*1024)return null;
  let inHunk=false;const lines=[];
  for(const line of patch.split("\n")){
    if(line.startsWith("diff --git ")){inHunk=false;continue;}
    if(/^@@ -\d+(?:,\d+)? \+\d+(?:,\d+)? @@/.test(line)){inHunk=true;continue;}
    if(inHunk&&(line.startsWith("+")||line.startsWith("-")))lines.push(line.slice(1));
  }
  return lines.length?lines:null;
}
// Narrow DB exception: an existing plain, organization-bound SELECT literal
// can reduce/reorder its explicit projection. Wildcards are not proof of
// column identity: without a verified schema, even a bare identifier may
// be a SQL special expression or a system column rather than table data.
// All surrounding source, FROM/WHERE, parameters, ordering and other bytes
// must match. No new query, binding, write, interpolation, SQL function,
// join, subquery or statement. Broader equivalence needs independent review.
function readOnlyProjectionProof(before,after){
  const parse=source=>{
    const candidates=[...source.matchAll(/\x60(\s*SELECT\s+[^\x60]+)\x60/gi)];
    return candidates.map(m=>{
      const sql=m[1];
      if(/\$\{|;|--|\/\*|\b(?:INSERT|UPDATE|DELETE|INTO|DROP|ALTER|GRANT|REVOKE|UNION|JOIN|WITH|EXECUTE|COPY|FOR\s+UPDATE)\b/i.test(sql))return null;
      const shape=/^(\s*SELECT\s+)([\s\S]+?)(\s+FROM\s+(?:[a-z_][a-z0-9_]*\.)?[a-z_][a-z0-9_]*(?:\s+(?:AS\s+)?[a-z_][a-z0-9_]*)?\s+WHERE\s+[\s\S]+)$/i.exec(sql);
      if(!shape||!/(?:^|\W)(?:organization_id|organizationId)\s*=\s*\$[1-9][0-9]*(?:\W|$)/i.test(shape[3])||
        /[()'"\x60\\]|\b(?:OR|NOT|SELECT)\b/i.test(shape[3]))return null;
      const cols=shape[2].split(",").map(s=>s.trim());
      if(!cols.length||!cols.every(c=>/^(?:[a-z_][a-z0-9_]*\.)?[a-z_][a-z0-9_]*(?:\s+AS\s+[a-z_][a-z0-9_]*)?$/i.test(c))||
        new Set(cols).size!==cols.length)return null;
      const normalized=source.slice(0,m.index)+ "\x60"+shape[1]+"[AP202_READ_PROJECTION]"+shape[3]+"\x60"+source.slice(m.index+m[0].length);
      return {cols,normalized};
    }).filter(Boolean);
  };
  if(before.includes("[AP202_READ_PROJECTION]")||after.includes("[AP202_READ_PROJECTION]"))return false;
  const a=parse(before),b=parse(after);
  return a.some(x=>b.some(y=>x.normalized===y.normalized&&
    y.cols.every(col=>x.cols.includes(col))&&
    JSON.stringify(x.cols)!==JSON.stringify(y.cols)));
}
export function ap202SourceProof({path,status,before,after,patch,legacyLayout=false}={}){
  const kind=ap202PathKind(path),no={kind,noncritical:false};
  if(!kind||!["A","M"].includes(status)||!regularText(after)||
    (status==="A"?before!==null:(!regularText(before)||before===after)))return no;
  const lines=changedLines(patch);
  if(!lines)return no;
  if(kind==="read-only-query")
    return {...no,noncritical:status==="M"&&readOnlyProjectionProof(before,after)};
  if(kind==="test"){
    // Append or add regressions, or modify only bounded expected literals of
    // ordinary tests without changing inputs, names or assertion structure.
    const delta=lines.join("\n");
    return {...no,noncritical:!TEST_BYPASS.test(delta)&&!/\bFunction\s*\(|\b(?:assert|expect|test|it)\s*(?:=|\.[a-zA-Z]+\s*=)|\b(?:vi|jest)\.(?:mock|spyOn)\s*\(\s*["'](?:node:assert|vitest|node:test)/.test(delta)&&!TEST_EXTERNAL.test(delta)&&
      (status==="A"||testsPreserved(before,after))};
  }
  if(kind==="docs")return {...no,noncritical:!/<\s*(?:script|iframe|object|embed)\b/i.test(after)};
  if(kind==="layout")return {...no,noncritical:!STYLE_RISK.test(lines.join("\n"))&&!lines.some(securityLine)};
  if(lines.some(securityLine)||securityLine(lines.join("\n"))||JSON.stringify(securityWindows(before))!==JSON.stringify(securityWindows(after)))return no;
  return {kind:legacyLayout?"layout":kind,noncritical:true};
}
