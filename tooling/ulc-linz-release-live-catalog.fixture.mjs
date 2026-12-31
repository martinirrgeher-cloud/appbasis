/** Synthetic catalog support shared by the standalone and composed tests.
 * No production access, no import of the implementation's privilege definitions.
 * Independent expected keys catch accidental missing fields in the verifier.
 */
export function populateN4FixtureCatalog(catalog){
  const n=JSON.stringify,defs=[
    ["database","neondb",["CONNECT","CREATE","TEMPORARY"]],
    ["relation",n(["public","goal"]),["SELECT","INSERT","UPDATE","DELETE","TRUNCATE","REFERENCES","TRIGGER","MAINTAIN"]],
    ["schema","public",["USAGE","CREATE"]],
    ["relation",n(["public","ulc_linz_security_event_log"]),["SELECT","INSERT","UPDATE","DELETE","TRUNCATE","REFERENCES","TRIGGER","MAINTAIN"]],
    ["column",n(["public","ulc_linz_security_event_log","retained_until"]),["SELECT","INSERT","UPDATE","REFERENCES"]],
    ["sequence",n(["public","ulc_linz_security_event_log_id_seq"]),["USAGE","SELECT","UPDATE"]],
    ["routine",n(["public","appbasis_ulc_linz_purge_expired_security_events",""]),["EXECUTE"]],
    ["type",n(["public","goal"]),["USAGE"]]
  ];
  catalog.objectInventory=defs.map(([kind,name])=>[kind,name]);
  catalog.protectedObjectOwners=[
    ["table","ulc_linz_security_event_log","neondb_owner"],
    ["sequence","ulc_linz_security_event_log_id_seq","neondb_owner"],
    ["function","appbasis_ulc_linz_purge_expired_security_events","neondb_owner"]
  ];
  catalog.rights=catalog.roles.flatMap(({rolname:r})=>defs.map(([kind,name,privs])=>[r,kind,name,Object.fromEntries([...privs,...privs.map(p=>p+" WITH GRANT OPTION")].map(p=>[p,p==="CONNECT"||name===n(["public","goal"])&&kind==="relation"&&(p==="SELECT"||p==="INSERT"&&r==="ulc_linz_application")]))]));
  return catalog;
}
