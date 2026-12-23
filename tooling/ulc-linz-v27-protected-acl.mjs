/** Generates reviewable owner grant statements, never executes SQL or creates roles.
 * Existing owner privileges must be separately approved per owner. */
export const V27_PROTECTED_RETENTION_ROLE="ulc_linz_protected_retention";
export const V27_RETENTION_BASE_ACL=Object.freeze({
  ulc_linz_membership:["SELECT","UPDATE","DELETE"],ulc_linz_subject_scope:["SELECT","DELETE"],
  ulc_linz_lifecycle_deletion:["SELECT","INSERT","DELETE"],ulc_linz_lifecycle_audit:["SELECT","INSERT","DELETE"],
  appbasis_identity_operation:["SELECT","INSERT","UPDATE","DELETE"],user:["SELECT","UPDATE","DELETE"],
  appbasis_identity_security_state:["SELECT","UPDATE","DELETE"],verification:["SELECT","UPDATE"],
  appbasis_person:["SELECT","DELETE"],account:["SELECT"],session:["SELECT","UPDATE","DELETE"],
  appbasis_permission_principal:["SELECT","UPDATE","DELETE"],appbasis_permission_principal_role:["SELECT","DELETE"],
  appbasis_permission_principal_grant:["SELECT","DELETE"],appbasis_permission_principal_revoke:["SELECT","DELETE"],
  appbasis_permission_role:["SELECT"],appbasis_permission_role_capability:["SELECT"],appbasis_permission_capability:["SELECT"],
  appbasis_permission_administration_audit:["INSERT"],
  ulc_linz_masterdata_review:["SELECT","UPDATE"],ulc_linz_person_created_event:["SELECT","DELETE"]
});
export const V27_TABLES=["ulc_linz_athlete_module_scope","ulc_linz_athlete_identity_reservation","ulc_linz_user_role_change"];
const ident=s=>{if(typeof s!=="string"||! /^[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,62}$/.test(s))throw Error("Invalid approved ACL identifier");return '"'+s+'"';};
export function buildV27ProtectedAclPlan({ownerRole,runtimeRole,backupRole,retentionRole=V27_PROTECTED_RETENTION_ROLE}){
  if(retentionRole!==V27_PROTECTED_RETENTION_ROLE||new Set([ownerRole,runtimeRole,backupRole,retentionRole]).size!==4)throw Error("Distinct approved roles required");
  [ownerRole,runtimeRole,backupRole,retentionRole].forEach(ident);
  const grant=(table,rights,role)=>"GRANT "+rights.join(", ")+" ON TABLE public."+ident(table)+" TO "+ident(role)+";";
  return Object.freeze({
    status:"source-only",automaticApply:false,
    predecessorGrants:[
      "GRANT USAGE ON SCHEMA public TO "+ident(retentionRole)+";",
      ...Object.entries(V27_RETENTION_BASE_ACL).map(([table,rights])=>grant(table,rights,retentionRole)),
      // PostgreSQL row locks require UPDATE on at least one column; never grant role state or ID writes.
      "GRANT UPDATE (description) ON TABLE public.appbasis_permission_role TO "+ident(retentionRole)+";",
      ...["ulc_linz_lifecycle_audit_event_id_seq","appbasis_permission_administration_audit_event_id_seq"].map(seq=>"GRANT USAGE ON SEQUENCE public."+ident(seq)+" TO "+ident(retentionRole)+";")
    ],
    migrationGrants:V27_TABLES.flatMap(table=>[
      "REVOKE ALL ON TABLE public."+ident(table)+" FROM PUBLIC, "+[runtimeRole,backupRole,retentionRole].map(ident).join(", ")+";",
      grant(table,["SELECT","INSERT"],runtimeRole),
      grant(table,["SELECT"],backupRole),
      grant(table,table===V27_TABLES[1]?["SELECT"]:["SELECT","UPDATE","DELETE"],retentionRole)
    ])
  });
}
