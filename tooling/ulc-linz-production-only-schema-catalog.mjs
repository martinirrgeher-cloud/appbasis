/** Versioned ULC public-table inventory. Read-only source projection,
 * never migration execution, provider access or release authorization.
 * Historical inputs are immutable; a new version appends a reviewed overlay.
 */
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {ulcSchemaInventoryProfiles} from "../apps/ulc-linz/worker/schema-inventory-contract.ts";
export const ULC_SCHEMA_REGISTRY_PATH="apps/ulc-linz/schema-compatibility.json";

const ROOT=new URL("../",import.meta.url);
const must=(ok,why)=>{if(!ok)throw Error("ULC SCHEMA CATALOG STOP: "+why);};
const pins=Object.freeze({
  "apps/ulc-linz/privacy/m5-data-inventory.json":"1407ce3169bfce4c7b94567611a98e7019c5c58eb5ebd729e9fdbb6c67dbee37",
  "apps/ulc-linz/proposals/ap13/compatibility.json":"3cde448a2531f211c568ea6fdb7e87cd3ba48da181c5bc1e101007cc970e1064",
  "apps/ulc-linz/proposals/ap14/compatibility.json":"09d5aa1621f60b8fb8582750607dc167d330b18716b76ab6b60c7116a79cbe2f",
  "apps/ulc-linz/proposals/ap15/compatibility.json":"e102098c066dd8ada87cf77163aad639b21f07b06149b3fc3e0ad2374d88dca5",
  "apps/ulc-linz/proposals/athlete-module-access/compatibility.json":"bd1f4a39b2bdaba17039940d9035b6fac1983eb31b5144cf9591a2527fd3f53f",
  "tooling/ulc-linz-t29-exercise-options-migration.sql":"312719e002b925c12acd22589d1ad691b9a6f9a5604c17d69f2a1b10f699d10b",
});
const inventoryPath="apps/ulc-linz/privacy/m5-data-inventory.json";
const compatibility=slug=>"apps/ulc-linz/proposals/"+slug+"/compatibility.json";
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function names(values){
  must(Array.isArray(values)&&values.every(v=>typeof v==="string"&&/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(v))&&new Set(values).size===values.length,"invalid or duplicate table name");
  return [...values].sort();
}
// Only these immutable, reviewed migrations are projected. This deliberately
// does not claim to parse arbitrary PostgreSQL DDL or infer future versions.
function createdTables(sql){
  return names([...sql.matchAll(/^\s*CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?public\.([a-z_][a-z0-9_]*)\s*\(/gim)].map(x=>x[1]));
}
/** Pure projection engine. A supplied registry is source data, not a
 * verified release receipt. The production-facing loader below binds it to
 * the checked-out, reviewed registry bytes before using it. */
export function projectUlcSchemaCatalog(read,registry,throughVersion){
  must(typeof read==="function","unsupported source reader");
  const historicalOnly=throughVersion===24||throughVersion===25;
  const profiles=historicalOnly?[]:ulcSchemaInventoryProfiles(registry);
  const target=historicalOnly?throughVersion:throughVersion??registry.releaseInventoryVersion;
  must([24,25,...profiles.map(p=>p.version)].includes(target),"unsupported version");
  // Explicit historical projections must not read later sources. The
  // default release projection validates every declared compatibility
  // profile, even a future one not selected as the release inventory.
  const validateThrough=throughVersion??profiles.at(-1)?.version??target;
  const pinned=(path,digest=pins[path])=>{
    must(typeof path==="string"&&/^[a-zA-Z0-9_./-]+$/.test(path)&&!path.includes("..")&&!path.startsWith("/")&&/^[a-f0-9]{64}$/.test(digest||""),"unreviewed source reference");
    const bytes=read(path);
    must((typeof bytes==="string"||Buffer.isBuffer(bytes))&&createHash("sha256").update(bytes).digest("hex")===digest,"digest mismatch "+path);
    return bytes.toString();
  };
  const reviewed=slug=>JSON.parse(pinned(compatibility(slug)));
  const inventory=JSON.parse(pinned(inventoryPath));
  const base=names(inventory.persistentTables.map(t=>t.id));
  must(base.length===inventory.repositorySchemaReview.persistentTableInventoryCount&&
    base.length===inventory.repositorySchemaReview.declaredTableCount,"historical inventory count drift");
  const option=createdTables(pinned("tooling/ulc-linz-t29-exercise-options-migration.sql"));
  must(equal(option,["ulc_linz_exercise_option"]),"T29 table contract");
  const ap13=reviewed("ap13");
  const catalog={};
  let tables=names([...base,...option]);
  const record=version=>{
    const snapshot=Object.freeze([...tables]);
    if(version<=target)catalog[version]=Object.freeze({version,tables:snapshot,tableCount:snapshot.length});
  };
  must(tables.length===ap13.tableCount,"V24 reviewed total differs");
  record(24);
  if(validateThrough>=25){
    const c=reviewed("ap14");
    must(c.migration.fromVersion===24&&c.migration.version===25&&c.physicalPredecessor.tableCount===tables.length&&c.changes.persistentTableDelta===0&&
      createdTables(pinned(c.migration.path,c.migration.sha256)).length===0,"V25 no-table-change contract");
    record(25);
  }
  for(const profile of profiles){
    const {version,contractPath,contractSha256}=profile;
    if(version>validateThrough)break;
    // Historical pins remain immutable. New additive phases use precisely
    // the same normalized source contract; no version-specific loop branch.
    if(version===26||version===27)
      must(pins[contractPath]===contractSha256,"historical compatibility digest drift V"+version);
    const c=JSON.parse(pinned(contractPath,contractSha256));
    must(c.automaticApply===false&&c.requiresSeparateApproval===true&&
      c.migration.fromVersion===version-1&&c.migration.version===version&&c.predecessorTableCount===tables.length,
      "non-contiguous or unreviewed schema overlay V"+version);
    const additions=names(c.addedTables);
    must(equal(additions,createdTables(pinned(c.migration.path,c.migration.sha256))),"SQL table inventory drift V"+version);
    tables=names([...tables,...additions]);
    must(tables.length===c.targetTableCount&&tables.length===profile.tableCount&&
      createHash("sha256").update(tables.join("\n"),"utf8").digest("hex")===profile.inventorySha256,
      "reviewed table identity differs V"+version);
    record(version);
  }
  return Object.freeze(catalog);
}
export function loadUlcSchemaCatalog(read,throughVersion){
  must(typeof read==="function","unsupported source reader");
  // Historical calls against signed V24/V25 trees predate the registry.
  if(throughVersion===24||throughVersion===25)
    return projectUlcSchemaCatalog(read,null,throughVersion);
  // Bind the source reader to the exact registry bytes in the reviewed
  // checkout. No mutable observed digest and no second hand-maintained pin.
  const expected=readFileSync(new URL(ULC_SCHEMA_REGISTRY_PATH,ROOT));
  const supplied=read(ULC_SCHEMA_REGISTRY_PATH);
  must((typeof supplied==="string"||Buffer.isBuffer(supplied))&&
    createHash("sha256").update(supplied).digest("hex")===createHash("sha256").update(expected).digest("hex"),
    "digest mismatch "+ULC_SCHEMA_REGISTRY_PATH);
  return projectUlcSchemaCatalog(read,JSON.parse(expected.toString()),throughVersion);
}
export function readUlcSchemaCatalog(throughVersion){
  return loadUlcSchemaCatalog(path=>readFileSync(new URL(path,ROOT)),throughVersion);
}

// Shared verified inventory identity for transition reports and K2 SQL.
// The supplied catalogue must come from the pinned projection above.
// Inventory identity alone is never an object/ACL/tenant/restore proof.
export function reviewedUlcInventoryIdentity(catalog,version){
  const entry=catalog?.[version];
  must(entry?.version===version&&Number.isSafeInteger(entry.tableCount),"missing projected inventory");
  const tables=names(entry.tables);
  must(tables.length===entry.tableCount&&equal(tables,entry.tables),"projected inventory differs");
  return Object.freeze({tableCount:tables.length,inventorySha256:createHash("sha256").update(tables.join("\n"),"utf8").digest("hex")});
}
