/** Source-only schema replay. No database or release authority. */
import { createHash } from "node:crypto";
import { readFileSync, lstatSync, realpathSync } from "node:fs";
import { resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
export const HISTORICAL_SOURCE_COUNT = 61;
export const HISTORICAL_INVENTORY_SHA256 = "53ef35feab23f5419a9d44c22e4bee3932f1cfe46c4035280dbd350b2882527f";
const HISTORICAL_PREFIX_SHA256 = "4cfdf1957558129d0604cc60c9ec8e6735941173716e88571bf5e5cf434a5a63";
const digest = value => createHash("sha256").update(value).digest("hex");
const requireThat = (ok, reason) => { if (!ok) throw Error("ULC schema replay STOP: " + reason); };
const pathValid = value => typeof value === "string" && /^[a-zA-Z0-9_/-]+(?:[a-zA-Z0-9_.-]*\/)*[a-zA-Z0-9_-]+\.sql$/.test(value) &&
  !value.startsWith("/") && !value.split("/").some(part => part === "." || part === ".." || part === "");
const shaValid = value => typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);

export function verifySchemaReplay({ manifest, app, read }) {
  requireThat(manifest?.format === "ulc-schema-replay-v1" && Array.isArray(manifest.entries) &&
    manifest.entries.length >= HISTORICAL_SOURCE_COUNT && typeof read === "function", "manifest");
  requireThat(app?.application === "ulc-linz" && app.manifestVersion === 1 && app.dialect === "postgresql" && Array.isArray(app.owners), "app manifest");
  const entries = manifest.entries;
  requireThat(entries.every(e => e && Object.keys(e).sort().join(",") === "mode,owner,path,sha256" &&
    pathValid(e.path) && shaValid(e.sha256) && ["sql","t29-shape","data-only"].includes(e.mode) &&
    (e.owner === null || typeof e.owner === "string" && e.owner.length > 0)), "invalid entry");
  requireThat(digest(JSON.stringify(entries.slice(0, HISTORICAL_SOURCE_COUNT).map(({path,sha256,mode,owner})=>({path,sha256,mode,owner})))) === HISTORICAL_PREFIX_SHA256, "historical prefix differs");
  requireThat(new Set(entries.map(e=>e.path)).size === entries.length, "duplicate source");
  // New sources must be full registered migrations. Historic special projections
  // are the only exceptions; none may be added by editing a mode.
  requireThat(entries.slice(HISTORICAL_SOURCE_COUNT).every(e=>e.mode==="sql" && e.owner!==null), "new source must be registered full SQL");
  const owners = new Set(), declared = new Set();
  for (const owner of app.owners) {
    requireThat(owner && typeof owner.id==="string" && owner.id.length>0 && !owners.has(owner.id) &&
      typeof owner.root==="string" && Array.isArray(owner.migrations) && owner.migrations.length===owner.schemaVersion,
      "invalid owner");
    owners.add(owner.id);
    for(const path of owner.migrations) {
      requireThat(pathValid(path) && path.startsWith(owner.root+"/") && !declared.has(path), "invalid or duplicate declared source");
      declared.add(path);
    }
    requireThat(same(entries.filter(e=>e.owner===owner.id).map(e=>e.path),owner.migrations), "owner chain differs: "+owner.id);
  }
  requireThat(entries.every(e=>e.owner===null || owners.has(e.owner)), "undeclared owner");
  const replay = entries.map(e => {
    const bytes = read(e.path);
    requireThat(Buffer.isBuffer(bytes) && digest(bytes)===e.sha256,"source digest differs: "+e.path);
    const sql = new TextDecoder("utf-8",{fatal:true}).decode(bytes);
    if(e.mode==="data-only")return Object.freeze({...e,sql:null});
    if(e.mode==="t29-shape") {
      // Only the exact structural part of T29. Database-name guard, production
      // data rewrite and application role grant are deliberately not replayed.
      const start=sql.indexOf("CREATE TABLE IF NOT EXISTS public.ulc_linz_exercise_option");
      const end=sql.indexOf("WITH orgs AS (");
      requireThat(start>=0&&end>start,"T29 structural projection");
      return Object.freeze({...e,sql:sql.slice(start,end)});
    }
    return Object.freeze({...e,sql});
  });
  return Object.freeze({entries:Object.freeze(replay),manifestSha256:digest(JSON.stringify(entries.map(({path,sha256,mode,owner})=>({path,sha256,mode,owner})))),allowsRelease:false});
}

export function loadSchemaReplay() {
  const root=realpathSync(ROOT);
  const read = path => {
    const file=resolve(root,path);
    requireThat(file.startsWith(root+sep) && realpathSync(file)===file && lstatSync(file).isFile(),"not regular source: "+path);
    return readFileSync(file);
  };
  return verifySchemaReplay({
    manifest:JSON.parse(read("tooling/ulc-linz-schema-replay-manifest.json")),
    app:JSON.parse(read("apps/ulc-linz/appbasis.database.json")),
    read,
  });
}
