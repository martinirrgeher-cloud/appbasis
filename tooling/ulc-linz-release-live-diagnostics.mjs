/** Value-free diagnostics for protected N4 observations. Never serialize an
 * exception, response, stderr, connection, expected or observed value.
 * Only private error identities created from fixed registries can be rendered.
 */
const messages=Object.freeze({
  "target": {
    "GET failed": "GET_FAILED",
    "Hyperdrive GET budget exceeded": "HYPERDRIVE_GET_BUDGET_EXCEEDED",
    "Stage/Production origin alias": "STAGE_PRODUCTION_ORIGIN_ALIAS",
    "application/audit role or database mismatch": "APPLICATION_AUDIT_ROLE_OR_DATABASE_MISMATCH",
    "bounded read-only GET failed": "BOUNDED_READ_ONLY_GET_FAILED",
    "canonical Worker URL binding differs": "CANONICAL_WORKER_URL_BINDING_DIFFERS",
    "independent bootstrap Worker version differs": "BOOTSTRAP_WORKER_VERSION_DIFFERS",
    "independent bootstrap build differs": "BOOTSTRAP_BUILD_DIFFERS",
    "independent bootstrap database differs": "BOOTSTRAP_DATABASE_DIFFERS",
    "invalid Hyperdrive id": "INVALID_HYPERDRIVE_ID",
    "invalid baseline identity": "INVALID_BASELINE_IDENTITY",
    "invalid independent bootstrap identity": "INVALID_INDEPENDENT_BOOTSTRAP_IDENTITY",
    "invalid or cached Hyperdrive origin": "INVALID_OR_CACHED_HYPERDRIVE_ORIGIN",
    "invalid protected provider credentials": "INVALID_PROTECTED_PROVIDER_CREDENTIALS",
    "invalid provider response": "INVALID_PROVIDER_RESPONSE",
    "live observation changed between reads": "LIVE_OBSERVATION_CHANGED_BETWEEN_READS",
    "missing bootstrap anchor": "MISSING_BOOTSTRAP_ANCHOR",
    "missing canonical build SHA": "MISSING_CANONICAL_BUILD_SHA",
    "missing or oversized bindings": "MISSING_OR_OVERSIZED_BINDINGS",
    "missing plain-text value": "MISSING_PLAIN_TEXT_VALUE",
    "not a single 100% active Worker version": "NOT_A_SINGLE_100_ACTIVE_WORKER_VERSION",
    "observation window exceeded": "OBSERVATION_WINDOW_EXCEEDED",
    "oversized GET response": "OVERSIZED_GET_RESPONSE",
    "production canary mismatch": "PRODUCTION_CANARY_MISMATCH",
    "required database binding missing": "REQUIRED_DATABASE_BINDING_MISSING",
    "shared Worker version or Hyperdrive": "SHARED_WORKER_VERSION_OR_HYPERDRIVE",
    "signed baseline identity differs": "SIGNED_BASELINE_IDENTITY_DIFFERS",
    "unknown or duplicate binding": "UNKNOWN_OR_DUPLICATE_BINDING",
    "version identity or ambiguous bindings": "VERSION_IDENTITY_OR_AMBIGUOUS_BINDINGS",
    "worker ingress drift": "WORKER_INGRESS_DRIFT",
    "wrong account or Worker target": "WRONG_ACCOUNT_OR_WORKER_TARGET"
  },
  "database": {
    "bounded read-only metadata command failed": "BOUNDED_READ_ONLY_METADATA_COMMAND_FAILED",
    "catalog response invalid": "CATALOG_RESPONSE_INVALID",
    "database observation window exceeded": "DATABASE_OBSERVATION_WINDOW_EXCEEDED",
    "database target does not match observed Worker baseline": "DATABASE_TARGET_DOES_NOT_MATCH_OBSERVED_WORKER_BASELINE",
    "duplicate effective parameter privilege record": "DUPLICATE_EFFECTIVE_PARAMETER_PRIVILEGE_RECORD",
    "effective ACL differs from protected pin": "EFFECTIVE_ACL_DIFFERS_FROM_PROTECTED_PIN",
    "incomplete direct or transitive role membership coverage": "INCOMPLETE_DIRECT_OR_TRANSITIVE_ROLE_MEMBERSHIP_COVERAGE",
    "incomplete effective parameter privilege coverage": "INCOMPLETE_EFFECTIVE_PARAMETER_PRIVILEGE_COVERAGE",
    "incomplete read-only catalog evidence": "INCOMPLETE_READ_ONLY_CATALOG_EVIDENCE",
    "invalid direct production inspection target": "INVALID_DIRECT_PRODUCTION_INSPECTION_TARGET",
    "invalid global role inventory": "INVALID_GLOBAL_ROLE_INVENTORY",
    "invalid protected object ownership": "INVALID_PROTECTED_OBJECT_OWNERSHIP",
    "invalid protected owner membership": "INVALID_PROTECTED_OWNER_MEMBERSHIP",
    "invalid catalog object inventory": "INVALID_CATALOG_OBJECT_INVENTORY",
    "missing independent security login identity pins": "MISSING_INDEPENDENT_SECURITY_LOGIN_IDENTITY_PINS",
    "security login differs from independent identity pin": "SECURITY_LOGIN_DIFFERS_FROM_INDEPENDENT_IDENTITY_PIN",
    "invalid security group membership": "INVALID_SECURITY_GROUP_MEMBERSHIP",
    "invalid security login membership": "INVALID_SECURITY_LOGIN_MEMBERSHIP",
    "security login differs from provider origin": "SECURITY_LOGIN_DIFFERS_FROM_PROVIDER_ORIGIN",
    "invalid protected role inventory": "INVALID_PROTECTED_ROLE_INVENTORY",
    "malformed effective membership path": "MALFORMED_EFFECTIVE_MEMBERSHIP_PATH",
    "malformed effective parameter privilege matrix": "MALFORMED_EFFECTIVE_PARAMETER_PRIVILEGE_MATRIX",
    "malformed effective privilege matrix": "MALFORMED_EFFECTIVE_PRIVILEGE_MATRIX",
    "malformed parameter ACL grant": "MALFORMED_PARAMETER_ACL_GRANT",
    "malformed parameter ACL record": "MALFORMED_PARAMETER_ACL_RECORD",
    "malformed role membership edge": "MALFORMED_ROLE_MEMBERSHIP_EDGE",
    "malformed role settings": "MALFORMED_ROLE_SETTINGS",
    "missing independently approved ACL pin for receipt and database": "MISSING_INDEPENDENTLY_APPROVED_ACL_PIN_FOR_RECEIPT_AND_DATABASE",
    "missing or duplicate parameter inventory": "MISSING_OR_DUPLICATE_PARAMETER_INVENTORY",
    "missing protected TLS credentials": "MISSING_PROTECTED_TLS_CREDENTIALS",
    "M5 protected log structure": "M5_PROTECTED_LOG_STRUCTURE",
    "M5 operational database CONNECT required": "M5_OPERATIONAL_DATABASE_CONNECT_REQUIRED",
    "M5 operational schema USAGE required": "M5_OPERATIONAL_SCHEMA_USAGE_REQUIRED",
    "M5 direct protected grant boundary": "M5_DIRECT_PROTECTED_GRANT_BOUNDARY",
    "M5 effective protected privilege boundary": "M5_EFFECTIVE_PROTECTED_PRIVILEGE_BOUNDARY",
    "M5 required protected column inventory": "M5_REQUIRED_PROTECTED_COLUMN_INVENTORY",
    "missing role privilege coverage": "MISSING_ROLE_PRIVILEGE_COVERAGE",
    "privileged application role": "PRIVILEGED_APPLICATION_ROLE",
    "schema or direct owner/ACL DDL differs from receipt": "SCHEMA_OR_DIRECT_OWNER_ACL_DDL_DIFFERS_FROM_RECEIPT",
    "schema or effective ACL changed between bootstrap reads": "SCHEMA_OR_EFFECTIVE_ACL_CHANGED_BETWEEN_BOOTSTRAP_READS",
    "schema or effective ACL changed between reads": "SCHEMA_OR_EFFECTIVE_ACL_CHANGED_BETWEEN_READS",
    "unbound bootstrap database read request": "UNBOUND_BOOTSTRAP_DATABASE_READ_REQUEST",
    "unbound bootstrap database target": "UNBOUND_BOOTSTRAP_DATABASE_TARGET",
    "unbound database read request": "UNBOUND_DATABASE_READ_REQUEST",
    "unsafe cross-role membership": "UNSAFE_CROSS_ROLE_MEMBERSHIP",
    "unsafe owner membership": "UNSAFE_OWNER_MEMBERSHIP"
  },
  "preflight": {
    "exact expected source SHA required": "EXACT_EXPECTED_SOURCE_SHA_REQUIRED",
    "live check missing or ambiguous": "LIVE_CHECK_MISSING_OR_AMBIGUOUS",
    "live evidence expired or out of order": "LIVE_EVIDENCE_EXPIRED_OR_OUT_OF_ORDER",
    "live evidence not bound to exact source baseline": "LIVE_EVIDENCE_NOT_BOUND_TO_EXACT_SOURCE_BASELINE",
    "signed candidate differs from expected source SHA": "SIGNED_CANDIDATE_DIFFERS_FROM_EXPECTED_SOURCE_SHA",
    "source proof missing or expired": "SOURCE_PROOF_MISSING_OR_EXPIRED"
  }
});
const scopes=new Set(["PROVIDER_FIRST","PROVIDER_SECOND","STAGE","PRODUCTION","CANARY","WORKER","DEPLOYMENT","VERSION","HYPERDRIVE","IDENTITY_FIRST","IDENTITY_FINAL","DATABASE","MEASUREMENT_1","MEASUREMENT_2","SHAPE_DUMP","OWNER_ACL_DUMP","CATALOG","SCHEMA","ACL","SOURCE_EVIDENCE","SOURCE_CHECK","LIVE_CHECK"]);
const codes=new Set(["UNCLASSIFIED","GET_HTTP_401","GET_HTTP_403","GET_HTTP_404","GET_HTTP_429","GET_HTTP_4XX","GET_HTTP_5XX","GET_HTTP_OTHER","GET_TIMEOUT","GET_TRANSPORT","GET_BODY_INVALID","GET_BODY_TOO_LARGE","GET_BODY_MISSING","CLI_TIMEOUT","CLI_OUTPUT_LIMIT","CLI_START","CLI_TLS","CLI_CHANNEL_BINDING","CLI_AUTH","CLI_PERMISSION","CLI_CONNECTION","CLI_SQL","CLI_EXIT","CATALOG_JSON","SCHEMA_DUMP_INVALID"]);
const known=new WeakMap();
class ProtectedFailure extends Error {}
function make(code,message,scope=[]){
 const e=new ProtectedFailure(message);
 known.set(e,{code,scope});return e;
}
export function liveFailure(kind,why){
 const registry=Object.hasOwn(messages,kind)?messages[kind]:null;
 const code=registry&&Object.hasOwn(registry,why)?registry[why]:null;
 return make(code??"UNCLASSIFIED",code?"ULC live "+kind+" STOP: "+why:"ULC live STOP: unclassified");
}
export function fixedLiveFailure(code){
 return make(codes.has(code)?code:"UNCLASSIFIED","ULC live STOP: "+(codes.has(code)?code:"UNCLASSIFIED"));
}
function wrap(scope,error){
 const info=known.get(error);
 const s=scopes.has(scope)?scope:"UNCLASSIFIED";
 return make(info?.code??"UNCLASSIFIED",info?error.message:"ULC live STOP: unclassified",[s,...(info?.scope??[])]);
}
export function inLiveScope(scope,fn){try{return fn();}catch(e){throw wrap(scope,e);}}
export async function inLiveScopeAsync(scope,fn){try{return await fn();}catch(e){throw wrap(scope,e);}}
export function liveFailureDetail(error){
 const info=known.get(error);
 return info?[...info.scope,info.code].join(":"):null;
}
export function httpFailure(status){
 return fixedLiveFailure([401,403,404,429].includes(status)?"GET_HTTP_"+status:status>=400&&status<500?"GET_HTTP_4XX":status>=500&&status<600?"GET_HTTP_5XX":"GET_HTTP_OTHER");
}
/** Classify native errors locally; stderr is never returned, printed or stored
 * in the error. This is diagnostic only and never grants authority. */
export function cliFailure(error){
 if(error?.code==="ETIMEDOUT")return fixedLiveFailure("CLI_TIMEOUT");
 if(error?.code==="ENOBUFS"||error?.code==="ERR_CHILD_PROCESS_STDIO_MAXBUFFER")return fixedLiveFailure("CLI_OUTPUT_LIMIT");
 if(error?.code==="ENOENT"||error?.code==="EACCES")return fixedLiveFailure("CLI_START");
 const raw=typeof error?.stderr==="string"?error.stderr.slice(0,32768):Buffer.isBuffer(error?.stderr)?error.stderr.subarray(0,32768).toString("utf8"):"";
 const rules=[
  ["CLI_CHANNEL_BINDING",/channel binding/i],
  ["CLI_TLS",/certificate verify failed|certificate .*does not match|root certificate file|SSL error|SSL connection is required|server does not support SSL|certificate authentication failed/i],
  ["CLI_AUTH",/password authentication failed|no password supplied|28P01|28000/i],
  ["CLI_PERMISSION",/permission denied|42501/i],
  ["CLI_TIMEOUT",/statement timeout|lock timeout|connection timed out|timeout expired|57014/i],
  ["CLI_CONNECTION",/could not connect|connection refused|could not translate host name|connection to server .*failed|server closed the connection/i],
  ["CLI_SQL",/\b(?:ERROR|FATAL):/i]
 ];
 for(const [code,re] of rules)if(re.test(raw))return fixedLiveFailure(code);
 return fixedLiveFailure("CLI_EXIT");
}
