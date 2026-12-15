import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

type Owner = {id:string; root:string; schemaVersion:number; migrations:string[]};
type Inventory = {
  application:string;
  persistentOwners:Owner[];
  persistentTables:{id:string;owner:string}[];
  repositorySchemaReview:{declaredMigrationCount:number; declaredTableCount:number;
    persistentTableInventoryCount:number; expectedLifecycleSchemaVersion:number};
};
type Manifest = {application:string;manifestVersion:number;dialect:string;owners:Owner[]};

const fields = ({id,root,schemaVersion,migrations}:Owner) => ({id,root,schemaVersion,migrations});
async function reviewedInventory():Promise<Inventory> {
  return JSON.parse(await readFile(new URL("../privacy/m5-data-inventory.json",import.meta.url),"utf8")) as Inventory;
}

// Shared assertion against the independently reviewed privacy inventory.
// A missing, duplicated, reordered or unreviewed migration still fails closed.
export async function canonicalTestMigrations(input:unknown):Promise<string[]> {
  const manifest=input as Manifest;
  const inventory=await reviewedInventory();
  assert.equal(manifest.application,"ulc-linz");
  assert.equal(manifest.manifestVersion,1);
  assert.equal(manifest.dialect,"postgresql");
  assert.equal(inventory.application,"ulc-linz");
  assert.deepEqual(manifest.owners.map(fields),inventory.persistentOwners.map(fields));
  assert.equal(new Set(manifest.owners.map(o=>o.id)).size,manifest.owners.length);
  for(const owner of manifest.owners) {
    assert.equal(owner.schemaVersion,owner.migrations.length);
    for(const path of owner.migrations) {
      assert.ok(path.startsWith(owner.root+"/") && path.endsWith(".sql") &&
        !path.includes("..") && !path.includes("\\"),"invalid owner migration path: "+path);
    }
  }
  const paths=manifest.owners.flatMap(o=>o.migrations);
  assert.equal(paths.length,inventory.repositorySchemaReview.declaredMigrationCount);
  assert.equal(new Set(paths).size,paths.length);
  assert.equal(manifest.owners.find(o=>o.id==="ulc-linz-lifecycle")?.schemaVersion,
    inventory.repositorySchemaReview.expectedLifecycleSchemaVersion);
  return paths;
}

export async function canonicalTestTableCount():Promise<number> {
  const inventory=await reviewedInventory();
  const ids=inventory.persistentTables.map(t=>t.id);
  assert.equal(new Set(ids).size,ids.length);
  assert.equal(ids.length,inventory.repositorySchemaReview.declaredTableCount);
  assert.equal(ids.length,inventory.repositorySchemaReview.persistentTableInventoryCount);
  return ids.length;
}
