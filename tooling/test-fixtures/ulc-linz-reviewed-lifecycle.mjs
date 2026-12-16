import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

export async function reviewedLifecycleOwner() {
  const inventory = JSON.parse(await readFile(
    new URL("../../apps/ulc-linz/privacy/m5-data-inventory.json", import.meta.url), "utf8"));
  const matches = inventory.persistentOwners.filter(owner => owner.id === "ulc-linz-lifecycle");
  assert.equal(matches.length, 1);
  const { id, root, schemaVersion, migrations } = matches[0];
  assert.equal(root, "apps/ulc-linz");
  assert.equal(migrations.length, schemaVersion);
  assert.equal(new Set(migrations).size, migrations.length);
  return { id, root, schemaVersion, migrations };
}

/** Synthetic HISTORICAL rehearsals only. Require the complete current
 * reviewed owner inventory and exact historical V23 prefix. Never use the
 * projected manifest as a live schema attestation or migration plan. */
export function projectReviewedV23HistoricalManifest({app,inventory,historical}){
  const fields=({id,root,schemaVersion,migrations})=>({id,root,schemaVersion,migrations});
  const valid=o=>typeof o?.root==="string"&&Number.isInteger(o.schemaVersion)&&Array.isArray(o.migrations)&&
    o.migrations.length===o.schemaVersion&&new Set(o.migrations).size===o.migrations.length&&
    o.migrations.every(p=>typeof p==="string"&&p.startsWith(o.root+"/")&&p.endsWith(".sql")&&!p.includes("..")&&!p.includes("\\"));
  assert.equal(app?.application,"ulc-linz");assert.equal(app.manifestVersion,1);assert.equal(app.dialect,"postgresql");
  assert.equal(inventory?.application,"ulc-linz");
  assert.equal(historical?.application,"ulc-linz");assert.equal(historical.manifestVersion,1);assert.equal(historical.dialect,"postgresql");
  assert.ok(app.owners.every(valid)&&historical.owners.every(valid)&&inventory.persistentOwners.every(valid));
  assert.equal(historical.owners.length,8);
  assert.equal(historical.owners.flatMap(o=>o.migrations).length,52);
  assert.deepEqual(app.owners.map(o=>o.id),historical.owners.map(o=>o.id));
  assert.deepEqual(app.owners.map(fields),inventory.persistentOwners.map(fields));
  const all=app.owners.flatMap(o=>o.migrations);
  assert.equal(new Set(all).size,all.length);
  assert.equal(inventory.repositorySchemaReview.declaredMigrationCount,all.length);
  let laterMigrations=[];
  for(let i=0;i<historical.owners.length;i++){
    const old=historical.owners[i],current=app.owners[i];
    assert.equal(current.root,old.root);
    if(old.id!=="ulc-linz-lifecycle")assert.deepEqual(fields(current),fields(old));
    else{
      assert.equal(old.schemaVersion,23);
      assert.equal(inventory.repositorySchemaReview.expectedLifecycleSchemaVersion,current.schemaVersion);
      assert.deepEqual(current.migrations.slice(0,23),old.migrations);
      laterMigrations=current.migrations.slice(23);
      laterMigrations.forEach((path,j)=>assert.match(path,new RegExp("^apps/ulc-linz/migrations/"+String(23+j).padStart(4,"0")+"_ulc_linz_[a-z0-9_]+\\.sql$")));
    }
  }
  return {manifest:structuredClone(historical),laterMigrations};
}
export async function reviewedV23HistoricalManifest(){
  const load=async path=>JSON.parse(await readFile(new URL(path,import.meta.url),"utf8"));
  const [app,inventory,historical]=await Promise.all([
    "../../apps/ulc-linz/appbasis.database.json","../../apps/ulc-linz/privacy/m5-data-inventory.json",
    "./ulc-linz-v23-historical-manifest.json"].map(load));
  return projectReviewedV23HistoricalManifest({app,inventory,historical});
}
