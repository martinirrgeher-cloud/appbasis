// B37: retain immutable T52/v3 SQL-blob proof and TP-02 archive deduplication.
import {test} from "node:test";
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {createHash} from "node:crypto";

test("T52 proposes only additive v3 migration after exactly 48 historical migrations",async()=>{
  const read=path=>readFile(new URL("../"+path,import.meta.url),"utf8");
  const candidatePath="apps/ulc-linz/proposals/t52/migrations/training-plans-v3/0002_appbasis_training_plan_individual_sets.sql";
  const candidate=await read(candidatePath);
  // TP-04: move the immutable T52/v3 SQL blob proof out of the retired
  // one-shot T54 Production uploader into a still-running source test.
  const bytes=Buffer.from(candidate,"utf8");
  const blob=createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex");
  assert.equal(blob,"97ce7a43b3bfce84a4a4c2f238a6ca80020a3afb",
    "T52 reviewed v3 migration blob changed");
  const proposal=await read("apps/ulc-linz/proposals/t52-training-plan-individual-sets.sql");
  const normalized=sql=>sql.split("\n").filter(line=>!line.trimStart().startsWith("--")).join("\n").trim();
  assert.equal(normalized(candidate),normalized(proposal));
  const statements=normalized(candidate).split(";").map(s=>s.trim()).filter(Boolean);
  assert.equal(statements.length,3,"Neon cannot split on semicolons inside string literals");
  assert.match(statements[0],/^ALTER TABLE appbasis_training_plan_revision_item\s+ADD COLUMN set_details jsonb$/);
  assert.match(statements[1],/^ALTER TABLE appbasis_training_plan_revision_item\s+ADD CONSTRAINT appbasis_training_plan_set_details_valid\s+CHECK\s*\(/);
  assert.match(statements[2],/^COMMENT ON COLUMN appbasis_training_plan_revision_item\.set_details\s+IS /);
  assert.match(statements[1],/jsonb_array_length\(set_details\) BETWEEN 1 AND 30/);
  assert.match(statements[1],/sets_value = jsonb_array_length\(set_details\)::text/);
  assert.match(statements[1],/item_kind = 'exercise'/);
  assert.doesNotMatch(normalized(candidate),/\b(?:DROP|TRUNCATE|DELETE|UPDATE|INSERT|GRANT|REVOKE)\b/i);
  const app=JSON.parse(await read("apps/ulc-linz/appbasis.database.json"));
  const module=JSON.parse(await read("modules/training-plans/appbasis.module.json"));
  // Source v22 adds three independent VideoLab migrations. Reconstruct the
  // historical T52 48-migration baseline only after an exact v22 assertion.
  const current=app.owners.flatMap(owner=>owner.migrations);
  const lifecycle=app.owners.find(owner=>owner.id==="ulc-linz-lifecycle");
  const videolab="apps/ulc-linz/migrations/0019_ulc_linz_video_measurements.sql";
  const selection="apps/ulc-linz/migrations/0020_ulc_linz_videolab_athlete_selection.sql";
  const statistics="apps/ulc-linz/migrations/0021_ulc_linz_videolab_statistics_permission.sql";
  assert.equal(current.length,51);
  assert.equal(new Set(current).size,51);
  assert.equal(lifecycle.schemaVersion,22);
  assert.equal(lifecycle.migrations.length,22);
  assert.equal(lifecycle.migrations.at(-3),videolab);
  assert.equal(lifecycle.migrations.at(-2),selection);
  assert.equal(lifecycle.migrations.at(-1),statistics);
  const all=current.filter(path=>path!==videolab && path!==selection && path!==statistics);
  assert.equal(all.length,48);
  assert.equal(new Set(all).size,48);
  assert.equal(all.includes(candidatePath),false);
  const plan=app.owners.find(owner=>owner.id==="training-plans");
  assert.equal(plan.schemaVersion,2);
  assert.deepEqual(plan.migrations,module.database.migrations);
  assert.equal(module.database.schemaVersion,2);
  assert.equal(module.database.migrations.length,2);
  // An unregistered SQL file inside the ACTIVE module/migrations folder
  // would break module-definition registry and all other apps.
  const activeMigrationFiles=(await readdir(new URL("../modules/training-plans/migrations/",import.meta.url)))
    .filter(name=>name.endsWith(".sql")).sort();
  assert.deepEqual(activeMigrationFiles,
    module.database.migrations.map(path=>path.split("/").at(-1)).sort());
  const v3=structuredClone(app);
  const historical=v3.owners.find(owner=>owner.id==="ulc-linz-lifecycle");
  assert.equal(historical.schemaVersion,22);
  assert.equal(historical.migrations.pop(),statistics);
  assert.equal(historical.migrations.pop(),selection);
  assert.equal(historical.migrations.at(-1),videolab);
  historical.schemaVersion=19;
  historical.migrations.pop();
  const future=v3.owners.find(owner=>owner.id==="training-plans");
  future.schemaVersion=3;
  future.migrations.push(candidatePath);
  assert.equal(v3.owners.flatMap(owner=>owner.migrations).length,49);
  assert.deepEqual(future.migrations,[...plan.migrations,candidatePath]);
});

test("TP-02 eliminates exact T52 copies while preserving the two divergent historical snapshots",async()=>{
  const base=new URL("../apps/ulc-linz/proposals/t52/overlays/",import.meta.url);
  const collect=async(dir,prefix="")=>{
    const found=[];
    for(const entry of await readdir(dir,{withFileTypes:true})){
      if(entry.isDirectory()) found.push(...await collect(new URL(entry.name+"/",dir),prefix+entry.name+"/"));
      else if(entry.isFile()) found.push(prefix+entry.name);
    }
    return found;
  };
  assert.deepEqual((await collect(base)).sort(),[
    "apps/ulc-linz/worker/training-plans-http.ts",
    "apps/ulc-linz/worker/training-plans-service.ts",
  ]);
  const worker=await readFile(new URL("./ulc-linz-t52-individual-sets.mjs",import.meta.url),"utf8");
  assert.match(worker,/HISTORICAL_T52_ONLY/);
  assert.match(worker,/join\(process\.cwd\(\),path\)/);
});
