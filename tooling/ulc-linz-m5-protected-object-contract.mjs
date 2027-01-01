/** Shared M5 security-log object ACL policy. Pure data, no I/O or credentials.
 * The existing M5 access verifier and AP26 live catalog use identical grants.
 */
export const M5_SECURITY_GROUPS=Object.freeze({
  ingest:"ulc_linz_security_event_ingest",
  cleanup:"ulc_linz_security_event_cleanup",
  read:"ulc_linz_security_event_read",
});
export const M5_INGEST_COLUMNS=Object.freeze([
  "schema_version","app_id","category","event_type","occurred_at",
  "actor_principal_id","organization_id","action","target_type","target_id",
  "operation","http_status","error_code","reason_code","retained_until",
]);
export const M5_LOG_TABLE="ulc_linz_security_event_log";
export const M5_LOG_SEQUENCE="ulc_linz_security_event_log_id_seq";
export const M5_PURGE_ROUTINE="appbasis_ulc_linz_purge_expired_security_events";

/** [object kind, object name, column or null, grantee, privilege].
 * Non-owner direct grants are exhaustive; no grant options are authorized.
 */
export function expectedM5ProtectedGrants(backup){
  const g=M5_SECURITY_GROUPS;
  return [
    ...M5_INGEST_COLUMNS.map(column=>["column",M5_LOG_TABLE,column,g.ingest,"INSERT"]),
    ["sequence",M5_LOG_SEQUENCE,null,g.ingest,"USAGE"],
    ["column",M5_LOG_TABLE,"retained_until",g.cleanup,"SELECT"],
    ["function",M5_PURGE_ROUTINE,null,g.cleanup,"EXECUTE"],
    ["table",M5_LOG_TABLE,null,g.read,"SELECT"],
    ["table",M5_LOG_TABLE,null,backup,"SELECT"],
    ["sequence",M5_LOG_SEQUENCE,null,backup,"SELECT"],
  ];
}
