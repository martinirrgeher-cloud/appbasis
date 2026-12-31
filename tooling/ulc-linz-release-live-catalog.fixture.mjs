/** Synthetic catalog support shared by standalone and composed tests.
 * Independent M5 fixture; do not generate expectations using production policy.
 */
export function populateN4FixtureCatalog(catalog,logins){
  const n=JSON.stringify,table="ulc_linz_security_event_log",seq=table+"_id_seq",routine="appbasis_ulc_linz_purge_expired_security_events";
  const ingestColumns=["schema_version","app_id","category","event_type","occurred_at",
    "actor_principal_id","organization_id","action","target_type","target_id","operation","http_status","error_code","reason_code","retained_until"];
  const groups=["ulc_linz_security_event_ingest","ulc_linz_security_event_cleanup","ulc_linz_security_event_read"],backup="ulc_linz_backup",owner="neondb_owner";
  const tableRights=["SELECT","INSERT","UPDATE","DELETE","TRUNCATE","REFERENCES","TRIGGER","MAINTAIN"];
  const defs=[
    ["database","neondb",["CONNECT","CREATE","TEMPORARY"]],
    ["relation",n(["public","goal"]),tableRights],
    ["schema","public",["USAGE","CREATE"]],
    ["relation",n(["public",table]),tableRights],
    ...["id","recorded_at",...ingestColumns].map(column=>["column",n(["public",table,column]),["SELECT","INSERT","UPDATE","REFERENCES"]]),
    ["sequence",n(["public",seq]),["USAGE","SELECT","UPDATE"]],
    ["routine",n(["public",routine,""]),["EXECUTE"]],
    ["type",n(["public","goal"]),["USAGE"]]
  ];
  catalog.objectInventory=defs.map(([kind,name])=>[kind,name]);
  catalog.protectedLogStructure=[["r","p",false,false,false,false]];
  catalog.protectedObjectOwners=[["table",table,owner],["sequence",seq,owner],["function",routine,owner]];
  catalog.protectedGrants=[
    ...ingestColumns.map(c=>["column",table,c,groups[0],"INSERT",false,owner]),
    ["sequence",seq,null,groups[0],"USAGE",false,owner],
    ["column",table,"retained_until",groups[1],"SELECT",false,owner],
    ["function",routine,null,groups[1],"EXECUTE",false,owner],
    ["table",table,null,groups[2],"SELECT",false,owner],
    ["table",table,null,backup,"SELECT",false,owner],
    ["sequence",seq,null,backup,"SELECT",false,owner],
  ];
  const has=(r,kind,name,p)=>{
    if(name==="neondb")return p==="CONNECT";
    if(kind==="schema"&&name==="public")return p==="USAGE";
    if(name===n(["public","goal"])&&kind==="relation")return p==="SELECT"||p==="INSERT"&&r==="ulc_linz_application";
    if(r===owner&&[table,seq,routine].includes(JSON.parse(name.startsWith("[")?name:"[]")[1]))return true;
    const principal=logins.includes(r)?groups[logins.indexOf(r)]:r;
    if(kind==="relation"&&name===n(["public",table]))return p==="SELECT"&&[groups[2],backup].includes(principal);
    if(kind==="column"){
      const col=JSON.parse(name)[2];
      return p==="SELECT"&&([groups[2],backup].includes(principal)||principal===groups[1]&&col==="retained_until")||
        p==="INSERT"&&principal===groups[0]&&ingestColumns.includes(col);
    }
    if(kind==="sequence"&&name===n(["public",seq]))return p==="USAGE"&&principal===groups[0]||p==="SELECT"&&principal===backup;
    if(kind==="routine"&&name===n(["public",routine,""]))return p==="EXECUTE"&&principal===groups[1];
    return false;
  };
  catalog.rights=catalog.roles.flatMap(({rolname:r})=>defs.map(([kind,name,privs])=>[r,kind,name,
    Object.fromEntries([...privs,...privs.map(p=>p+" WITH GRANT OPTION")].map(p=>[p,has(r,kind,name,p)]))]));
  return catalog;
}
