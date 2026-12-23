/** Versioned ULC public-table inventory. Read-only source projection,
 * never migration execution, provider access or release authorization.
 * Historical inputs are immutable; a new version appends a reviewed overlay.
 */
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";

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
export function loadUlcSchemaCatalog(read,throughVersion=27){
  must(typeof read==="function"&&[24,25,26,27].includes(throughVersion),"unsupported version or source reader");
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
    catalog[version]=Object.freeze({version,tables:snapshot,tableCount:snapshot.length});
  };
  must(tables.length===ap13.tableCount,"V24 reviewed total differs");
  record(24);
  if(throughVersion>=25){
    const c=reviewed("ap14");
    must(c.migration.fromVersion===24&&c.migration.version===25&&c.physicalPredecessor.tableCount===tables.length&&c.changes.persistentTableDelta===0&&
      createdTables(pinned(c.migration.path,c.migration.sha256)).length===0,"V25 no-table-change contract");
    record(25);
  }
  for(const [version,slug] of [[26,"ap15"],[27,"athlete-module-access"]]){
    if(throughVersion<version)break;
    const c=reviewed(slug);
    must(c.migration.fromVersion===version-1&&c.migration.version===version&&c.predecessorTableCount===tables.length,"non-contiguous schema overlay V"+version);
    const additions=names(c.addedTables);
    must(equal(additions,createdTables(pinned(c.migration.path,c.migration.sha256))),"SQL table inventory drift V"+version);
    tables=names([...tables,...additions]);
    must(tables.length===c.targetTableCount,"reviewed total differs V"+version);
    record(version);
  }
  return Object.freeze(catalog);
}
export function readUlcSchemaCatalog(throughVersion=27){
  return loadUlcSchemaCatalog(path=>readFileSync(new URL(path,ROOT)),throughVersion);
}
