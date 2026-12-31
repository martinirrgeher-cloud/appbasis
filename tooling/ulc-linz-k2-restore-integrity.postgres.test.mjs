import "./ulc-linz-schema-dump-contract.test.mjs";
import { execFileSync } from "node:child_process";
import { buildSchemaDumpContract, compareSchemaDumpContracts } from "./ulc-linz-schema-dump-contract.mjs";
import {assertV28IsolatedRehearsal} from "./ulc-linz-v28-isolated-rehearsal.mjs";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { createPostgresDatabase } from "../packages/database/src/node-runtime.mjs";
import { ulcRestoreIntegritySql, ulcK2OwnerSchemaSql, ulcOfflineRestoreFenceAclSql, ULC_OFFLINE_RESTORE_FENCE_FUNCTIONS } from "./ulc-linz-k2-backup-plan.mjs";
import { reconcileVideoLabStatisticsRestore } from "./ulc-linz-videolab-restore-reconciliation.mjs";
import {reviewedV23HistoricalManifest} from "./test-fixtures/ulc-linz-reviewed-lifecycle.mjs";
import {buildV27ProtectedAclPlan,V27_PROTECTED_RETENTION_ROLE,V27_TABLES} from "./ulc-linz-v27-protected-acl.mjs";
import {runUlcRoleProfileMaintenance,normalizeRoleProfileRetentionPlan} from "./ulc-linz-role-profile-retention.mjs";

// This test MUST NOT connect to Preview, production Neon, or a restored
// quarantine. It creates and drops a disposable DB on the CI localhost PG18.
const DATABASE_URL = process.env.DATABASE_URL;
if (DATABASE_URL) {
  const u = new URL(DATABASE_URL);
  if (!["localhost", "127.0.0.1", "::1"].includes(u.hostname) ||
      u.port !== "5432" || u.username !== "postgres" ||
      u.pathname !== "/appbasis_identity_e2e") {
    throw new Error("K2 restore structure E2E requires isolated CI PostgreSQL 18.");
  }
}
const statements = text => text.split("--> statement-breakpoint").map(x => x.trim()).filter(Boolean);

test("K2 restore: historical 69/current T29 70 tables PASS; extra tables, missing catalog shape, fences, constraints or owner FAIL", {
  skip: !DATABASE_URL,
  timeout: 145_000,
}, async () => {
  const dbName = "ulc_k2_integrity_" + randomUUID().replaceAll("-", "").slice(0, 12);
  const target = new URL(DATABASE_URL);
  target.pathname = "/" + dbName;
  const admin = createPostgresDatabase(DATABASE_URL);
  let db = null;
  let created = false;
  const sourceName=dbName.replace("ulc_k2_integrity_","ulc_k2_integrity_source_");
  let sourceDb=null,sourceCreated=false;
  const query = (sql, parameters=[]) => db.client.unsafe(sql,parameters);
  const verified = async () => {
    const rows = await query(ulcRestoreIntegritySql("neondb"));
    assert.equal(rows.length, 1);
    assert.equal(typeof rows[0]?.restored_integrity_ok, "boolean");
    return rows[0].restored_integrity_ok;
  };
  try {
    const version = await admin.client.unsafe("SHOW server_version_num");
    assert.ok(Number(version[0]?.server_version_num)>=180000);
    await admin.client.unsafe("CREATE DATABASE "+dbName);
    created=true;
    db=createPostgresDatabase(target.toString());
    const {manifest,laterMigrations}=await reviewedV23HistoricalManifest();
    assert.equal(manifest.owners.length,8);
    const all=manifest.owners.flatMap(owner=>owner.migrations);
    assert.equal(all.length,52);
    const videoLabV20="apps/ulc-linz/migrations/0019_ulc_linz_video_measurements.sql";
    const videoLabV21="apps/ulc-linz/migrations/0020_ulc_linz_videolab_athlete_selection.sql";
    assert.equal(all.filter(path=>path===videoLabV20).length,1);
    assert.equal(all.filter(path=>path===videoLabV21).length,1);
    const videoLabV22="apps/ulc-linz/migrations/0021_ulc_linz_videolab_statistics_permission.sql";
    assert.equal(all.filter(path=>path===videoLabV22).length,1);
    const videoLabV23="apps/ulc-linz/migrations/0022_ulc_linz_videolab_distance.sql";
    assert.equal(all.filter(path=>path===videoLabV23).length,1);
    const paths=all.filter(path=>path!==videoLabV20 && path!==videoLabV21 && path!==videoLabV22 && path!==videoLabV23);
    assert.equal(paths.length,48);
    assert.equal(new Set(paths).size,48);
    for(const path of paths){
      const source=await readFile(new URL("../"+path,import.meta.url),"utf8");
      for(const stmt of statements(source)) await query(stmt);
    }
    const tableCount=await query("SELECT count(*)::int AS count FROM pg_catalog.pg_tables WHERE schemaname='public'");
    assert.equal(tableCount[0]?.count,69);
    assert.equal(await verified(),true);

    // Reconstruct ONLY the exact published T29 catalog-option CREATE TABLE
    // and index, no T29 data migration, on a disposable localhost database.
    const optionsSql=await readFile(new URL(
      "./ulc-linz-t29-exercise-options-migration.sql",import.meta.url,
    ),"utf8");
    const optionStart=optionsSql.indexOf(
      "CREATE TABLE IF NOT EXISTS public.ulc_linz_exercise_option (",
    );
    const optionEnd=optionsSql.indexOf("-- No accidental broadened DDL", optionStart);
    assert.ok(optionStart>0 && optionEnd>optionStart,"Published T29 DDL must be pinned");
    for(const stmt of optionsSql.slice(optionStart,optionEnd).split(";").map(x=>x.trim()).filter(Boolean)){
      await query(stmt);
    }
    const currentCount=await query("SELECT count(*)::int AS count FROM pg_catalog.pg_tables WHERE schemaname='public'");
    assert.equal(currentCount[0]?.count,70);
    assert.equal(await verified(),true,"exact current 70-table option schema must restore");

    // A fake 70th table cannot satisfy T29 shape.
    await query("ALTER TABLE public.ulc_linz_exercise_option RENAME TO ulc_linz_exercise_option_unexpected");
    assert.equal(await verified(),false);
    await query("ALTER TABLE public.ulc_linz_exercise_option_unexpected RENAME TO ulc_linz_exercise_option");
    assert.equal(await verified(),true);

    // A valid 70-table count is insufficient if option indexes or definitions
    // are damaged. The SAME index name with the WRONG indexed expression
    // must still fail closed.
    await query("DROP INDEX public.ulc_linz_exercise_option_active_label_uq");
    assert.equal(await verified(),false);
    await query("CREATE UNIQUE INDEX ulc_linz_exercise_option_active_label_uq ON public.ulc_linz_exercise_option (organization_id,kind,key)");
    assert.equal(await verified(),false,"same-name wrong-index contract must fail");
    await query("DROP INDEX public.ulc_linz_exercise_option_active_label_uq");
    await query("CREATE UNIQUE INDEX ulc_linz_exercise_option_active_label_uq ON public.ulc_linz_exercise_option (organization_id,kind,coalesce(parent_key,''),lower(label)) WHERE is_active");
    assert.equal(await verified(),true);

    // Non-key schema contracts are critical for T29 app persistence.
    await query("ALTER TABLE public.ulc_linz_exercise_option ALTER COLUMN revision SET DEFAULT 2");
    assert.equal(await verified(),false,"wrong column default must fail");
    await query("ALTER TABLE public.ulc_linz_exercise_option ALTER COLUMN revision SET DEFAULT 1");
    assert.equal(await verified(),true);
    await query("ALTER TABLE public.ulc_linz_exercise_option DROP CONSTRAINT ulc_linz_exercise_option_sort_order_check");
    await query("ALTER TABLE public.ulc_linz_exercise_option ADD CONSTRAINT ulc_linz_exercise_option_sort_order_check CHECK (sort_order >= 0)");
    assert.equal(await verified(),false,"same-name weakened CHECK must fail");
    await query("ALTER TABLE public.ulc_linz_exercise_option DROP CONSTRAINT ulc_linz_exercise_option_sort_order_check");
    await query("ALTER TABLE public.ulc_linz_exercise_option ADD CONSTRAINT ulc_linz_exercise_option_sort_order_check CHECK (sort_order BETWEEN 0 AND 100000)");
    assert.equal(await verified(),true);

    // Even a same-name PRIMARY KEY on other columns must fail.
    await query("ALTER TABLE public.ulc_linz_exercise_option DROP CONSTRAINT ulc_linz_exercise_option_pkey");
    await query("ALTER TABLE public.ulc_linz_exercise_option ADD CONSTRAINT ulc_linz_exercise_option_pkey PRIMARY KEY (organization_id,kind,label)");
    assert.equal(await verified(),false,"same-name wrong PRIMARY KEY must fail");
    await query("ALTER TABLE public.ulc_linz_exercise_option DROP CONSTRAINT ulc_linz_exercise_option_pkey");
    await query("ALTER TABLE public.ulc_linz_exercise_option ADD CONSTRAINT ulc_linz_exercise_option_pkey PRIMARY KEY (organization_id,kind,key)");
    assert.equal(await verified(),true);

    await query("CREATE TABLE public.k2_unexpected_extra (id integer PRIMARY KEY)");
    assert.equal(await verified(),false,"71st public table must be rejected");
    await query("DROP TABLE public.k2_unexpected_extra");
    assert.equal(await verified(),true);

    // Disabling an app-owned fence blocks the restore readiness assertion.
    await query("ALTER TABLE public.ulc_linz_training_registration DISABLE TRIGGER ulc_linz_training_registration_subject_fence");
    assert.equal(await verified(),false);
    await query("ALTER TABLE public.ulc_linz_training_registration ENABLE TRIGGER ulc_linz_training_registration_subject_fence");
    assert.equal(await verified(),true);

    // The documentation revision history has its own non-optional fence.
    await query("ALTER TABLE public.appbasis_training_documentation_revision DISABLE TRIGGER appbasis_training_documentation_guard_revision");
    assert.equal(await verified(),false);
    await query("ALTER TABLE public.appbasis_training_documentation_revision ENABLE TRIGGER appbasis_training_documentation_guard_revision");
    assert.equal(await verified(),true);

    // A NOT VALID constraint means the restore has not verified the full
    // schema's historical contents, regardless of the known table count.
    await query("ALTER TABLE public.appbasis_training_block ADD CONSTRAINT k2_unvalidated CHECK (id <> '') NOT VALID");
    assert.equal(await verified(),false);
    await query("ALTER TABLE public.appbasis_training_block DROP CONSTRAINT k2_unvalidated");
    assert.equal(await verified(),true);

    // Do not mistake an otherwise plausible table count for correct owners.
    await query("ALTER TABLE public.ulc_linz_membership RENAME TO ulc_linz_membership_missing_in_restore");
    assert.equal(await verified(),false);
    await query("ALTER TABLE public.ulc_linz_membership_missing_in_restore RENAME TO ulc_linz_membership");
    assert.equal(await verified(),true);

    // A real v20 restore with all three VideoLab tables is accepted, but arbitrary
    // 73-table shape or a disabled deletion fence must be rejected.
    const videoSource=await readFile(new URL("../"+videoLabV20,import.meta.url),"utf8");
    for(const stmt of statements(videoSource)) await query(stmt);
    assert.equal((await query("SELECT count(*)::int AS count FROM pg_catalog.pg_tables WHERE schemaname='public'"))[0]?.count,73);
    assert.equal(await verified(),true,"exact v20 restore must pass");
    await query("ALTER TABLE public.ulc_linz_video_measurement DISABLE TRIGGER ulc_linz_video_measurement_subject_fence");
    assert.equal(await verified(),false,"disabled VideoLab fence must fail");
    await query("ALTER TABLE public.ulc_linz_video_measurement ENABLE TRIGGER ulc_linz_video_measurement_subject_fence");
    await query("DROP INDEX public.ulc_video_sync_grant_expiry_idx");
    assert.equal(await verified(),false,"missing VideoLab index must fail");
    await query("CREATE INDEX ulc_video_sync_grant_expiry_idx ON public.ulc_linz_video_sync_grant(expires_at)");
    assert.equal(await verified(),true);
    await query("ALTER TABLE public.ulc_linz_video_measurement DROP CONSTRAINT ulc_video_measurement_catalog_fk");
    assert.equal(await verified(),false,"missing catalog reference must fail");
    await query("ALTER TABLE public.ulc_linz_video_measurement ADD CONSTRAINT ulc_video_measurement_catalog_fk FOREIGN KEY (organization_id,catalog_revision) REFERENCES ulc_linz_video_catalog(organization_id,revision)");
    assert.equal(await verified(),true);
    const selectionSource=await readFile(new URL("../"+videoLabV21,import.meta.url),"utf8");
    for(const stmt of statements(selectionSource))await query(stmt);
    assert.equal((await query("SELECT count(*)::int AS count FROM pg_catalog.pg_tables WHERE schemaname='public'"))[0]?.count,74);
    assert.equal(await verified(),true,"exact v21 restore must pass");
    await query("ALTER TABLE public.ulc_linz_video_athlete_selection DISABLE TRIGGER ulc_linz_video_selection_subject_fence");
    assert.equal(await verified(),false,"disabled selection fence must fail");
    await query("ALTER TABLE public.ulc_linz_video_athlete_selection ENABLE TRIGGER ulc_linz_video_selection_subject_fence");
    await query("DROP TABLE public.ulc_linz_exercise_option");
    assert.equal(await verified(),true,"canonical v21 schema without optional T29 table must pass");
    const statisticsSource=await readFile(new URL("../"+videoLabV22,import.meta.url),"utf8");
    for(const stmt of statements(statisticsSource))await query(stmt);
    assert.equal((await query("SELECT count(*)::int AS count FROM pg_catalog.pg_tables WHERE schemaname='public'"))[0]?.count,74);
    assert.equal(await verified(),true,"exact v22 restore must pass");
    await query("ALTER TABLE public.ulc_linz_video_measurement DISABLE TRIGGER ulc_linz_video_measurement_z_statistics_fence");
    assert.equal(await verified(),false,"disabled statistics deletion fence must fail");
    await query("ALTER TABLE public.ulc_linz_video_measurement ENABLE TRIGGER ulc_linz_video_measurement_z_statistics_fence");
    assert.equal(await verified(),true);
    // Partial V23 must not pass as either V22 or V23.
    const distanceSource=await readFile(new URL("../"+videoLabV23,import.meta.url),"utf8");
    const distanceStatements=statements(distanceSource);
    await query(distanceStatements[0]);
    assert.equal(await verified(),false,"partial V23 must fail closed");
    for(const stmt of distanceStatements.slice(1))await query(stmt);
    const definitions=await query("SELECT conname,pg_get_constraintdef(oid,true) AS definition FROM pg_constraint WHERE conname IN ('ulc_video_distance_shape','ulc_video_distance_catalog_shape') ORDER BY conname");
    assert.equal(await verified(),true,"exact V23 restore must pass: "+JSON.stringify(definitions));
    for(const [table,name,from,to] of [
      ["ulc_linz_video_measurement","ulc_video_distance_shape"," > 0::numeric"," >= 0::numeric"],
      ["ulc_linz_video_catalog","ulc_video_distance_catalog_shape"," <= 250"," <= 250 OR true"],
    ]){
      const definition=String(definitions.find(row=>row.conname===name)?.definition);
      const changed=definition.replace(from,to);
      assert.notEqual(changed,definition);
      await query("ALTER TABLE public."+table+" DROP CONSTRAINT "+name);
      try{
        await query("ALTER TABLE public."+table+" ADD CONSTRAINT "+name+" "+changed);
        assert.equal(await verified(),false,"modified same-name valid constraint must fail: "+name);
      }finally{
        await query("ALTER TABLE public."+table+" DROP CONSTRAINT IF EXISTS "+name);
        await query("ALTER TABLE public."+table+" ADD CONSTRAINT "+name+" "+definition);
      }
      assert.equal(await verified(),true);
    }
    await query("ALTER TABLE public.ulc_linz_video_measurement DISABLE TRIGGER ulc_video_distance_fence");
    assert.equal(await verified(),false,"disabled distance fence must fail");
    await query("ALTER TABLE public.ulc_linz_video_measurement ENABLE TRIGGER ulc_video_distance_fence");
    await query("ALTER TABLE public.ulc_linz_video_catalog DISABLE TRIGGER ulc_video_distance_catalog_fence");
    assert.equal(await verified(),false,"disabled catalog distance fence must fail");
    await query("ALTER TABLE public.ulc_linz_video_catalog ENABLE TRIGGER ulc_video_distance_catalog_fence");
    assert.equal(await verified(),true);
    // K2 pg_dump/pg_restore use --no-acl; reproduce the default PUBLIC EXECUTE
    // state, and prove that the *unchanged* integrity check rejects it until
    // the offline-only fixed deny reconstruction runs. No source ACL proof.
    for(const sig of ULC_OFFLINE_RESTORE_FENCE_FUNCTIONS)await query("GRANT EXECUTE ON FUNCTION "+sig+" TO PUBLIC");
    assert.equal(await verified(),false,"ACL-stripped restore must fail strict proof before reconstruction");
    await query(ulcOfflineRestoreFenceAclSql());
    assert.equal(await verified(),true,"fixed offline ACL reconstruction must satisfy exact V23 proof");
    await query("ALTER TABLE public.ulc_linz_video_catalog DISABLE TRIGGER ulc_video_distance_catalog_fence");
    await query(ulcOfflineRestoreFenceAclSql());
    assert.equal(await verified(),false,"ACL reconstruction must never conceal a disabled fence");
    await query("ALTER TABLE public.ulc_linz_video_catalog ENABLE TRIGGER ulc_video_distance_catalog_fence");
    assert.equal(await verified(),true);
    await query("CREATE FUNCTION public.k2_unrelated_function() RETURNS integer LANGUAGE sql AS 'SELECT 1'");
    await query(ulcOfflineRestoreFenceAclSql());
    assert.equal((await query("SELECT has_function_privilege('public','public.k2_unrelated_function()','EXECUTE') AS allowed"))[0]?.allowed,true);
    await query("DROP FUNCTION public.k2_unrelated_function()");
    await assert.rejects(admin.client.unsafe(ulcOfflineRestoreFenceAclSql()),/requires a disposable restore database/);
    // Historical Preview archives intentionally have the old minimal scope.
    const preview=await query(ulcRestoreIntegritySql("appbasis_ulc_linz_preview"));
    assert.equal(preview[0]?.restored_integrity_ok,true);

    // Rehearse a real older restored database and a distinct newer authoritative
    // database, using only disposable localhost PostgreSQL databases.
    await query("INSERT INTO public.appbasis_athlete(id,organization_id,first_name,last_name) VALUES('restore-vl-athlete','restore-vl-org','Test','Athlet')");
    await query("INSERT INTO public.ulc_linz_video_athlete_selection(organization_id,athlete_id,enabled) VALUES('restore-vl-org','restore-vl-athlete',true)");
    const catalog=JSON.stringify({disciplines:[{id:"d",name:"60 m",active:true}],schemas:[{id:"s",name:"Sprint",active:true,disciplineIds:["d"],labels:["Ziel"]}],distanceSchemas:[{id:"step3",name:"3. Schritt",active:true,disciplineIds:["d"]}]});
    await query("INSERT INTO public.ulc_linz_video_catalog(organization_id,revision,catalog) VALUES('restore-vl-org',1,$1::jsonb)",[catalog]);
    const insertMeasurement=async id=>query("INSERT INTO public.ulc_linz_video_measurement(id,organization_id,athlete_id,discipline_id,catalog_revision,discipline,schema_id,schema_name,recorded_at,duration_ms,split_marks,client_revision_ms) VALUES($1,'restore-vl-org','restore-vl-athlete','d',1,'60 m','s','Sprint',now(),1000,'[{},{}]'::jsonb,1)",[id]);
    await insertMeasurement("restore-deleted");
    await insertMeasurement("restore-keep");
    const distance={schemaId:"step3",schemaName:"3. Schritt",meters:1.86};
    await query("UPDATE public.ulc_linz_video_measurement SET distance_result=$1::jsonb",[JSON.stringify(distance)]);
    await db.client.end(); db=null;
    await admin.client.unsafe("CREATE DATABASE "+sourceName+" TEMPLATE "+dbName);
    sourceCreated=true;
    const sourceUrl=new URL(DATABASE_URL); sourceUrl.pathname="/"+sourceName;
    sourceDb=createPostgresDatabase(sourceUrl.toString());
    db=createPostgresDatabase(target.toString());
    await sourceDb.client.unsafe("SELECT public.ulc_linz_video_statistic_delete('restore-vl-org','restore-deleted')");
    const controls={
      kind:"disposable-postgres-test",authoritativeNewerSourceVerified:true,
      sourceEndpointDistinct:true,sourceWritesFrozen:true,targetWritesFrozen:true,quarantineUnrouted:true,
    };
    await assert.rejects(reconcileVideoLabStatisticsRestore(sourceDb.client,db.client,{...controls,sourceWritesFrozen:false}),/authority unproven/);
    const before=await query("SELECT id FROM public.ulc_linz_video_measurement ORDER BY id");
    assert.deepEqual(before.map(x=>x.id),["restore-deleted","restore-keep"]);
    const result=await reconcileVideoLabStatisticsRestore(sourceDb.client,db.client,controls);
    assert.equal(result.authoritativeKeyCount,1);
    assert.equal(result.erasedMeasurements,1);
    assert.equal(result.residualMeasurements,0);
    assert.equal(result.permitsPromotion,false);
    assert.deepEqual((await query("SELECT id,distance_result FROM public.ulc_linz_video_measurement ORDER BY id")).map(x=>({id:x.id,distance_result:x.distance_result})),[{id:"restore-keep",distance_result:distance}]);
    await assert.rejects(insertMeasurement("restore-deleted"),/permanently deleted/);
    await insertMeasurement("restore-new");
    const repeat=await reconcileVideoLabStatisticsRestore(sourceDb.client,db.client,controls);
    assert.equal(repeat.erasedMeasurements,0);
    assert.equal(repeat.authoritativeKeySetDigest,result.authoritativeKeySetDigest);
    // Future reviewed owner appends must also preserve the actual current
    // K2 structural contract; historical projection is not that proof.
    for(const path of laterMigrations){
      const sql=await readFile(new URL("../"+path,import.meta.url),"utf8");
      for(const stmt of statements(sql))await query(stmt);
    }
    assert.equal(await verified(),true,"current reviewed owner appends must preserve K2 integrity");
    {
      // AP5.1: actual owner-only maintenance, in this same isolated CI DB.
      // No production endpoint, no real data, no role/grant changes.
      const profileMigration=await readFile(new URL("../apps/ulc-linz/migrations/0023_ulc_linz_permission_profile_catalog.sql",import.meta.url),"utf8");
      const defaults=JSON.parse(profileMigration.match(/\$ap51\$([\s\S]*?)\$ap51\$/)[1]);
      const privateText=defaults.map((p,i)=>i===0?{...p,name:"Synthetic private name",description:"Synthetic private note"}:p);
      const table="public.ulc_linz_permission_profile_catalog";
      for(const [org,rev,profiles,actor,age] of [
        ["retention-test",1,defaults,"expired-actor","13 months"],
        ["retention-test",2,privateText,"erase-actor","2 months"],
        ["retention-test",3,privateText,"erase-actor","1 month"],
        ["retention-neighbor",1,defaults,"expired-actor","13 months"],
      ])await query("INSERT INTO "+table+"(organization_id,revision,profiles,actor_principal_id,created_at) VALUES($1,$2,$3::jsonb,$4,now()-$5::interval)",[org,rev,JSON.stringify(profiles),actor,age]);
      const plan={organizationId:"retention-test",expectedRevision:3,privateDecisionRef:"private-test-case-001",
        expireHistory:true,expireActors:true,deleteRevisions:[2],eraseActorIds:["erase-actor"],
        redactions:[{id:defaults[0].id,name:defaults[0].name,description:defaults[0].description}]};
      const run=(p,options={})=>runUlcRoleProfileMaintenance(db.client,p,{...options,disposableTest:true});
      const applyOptions=d=>({mode:"apply",confirmation:"AP5.1 RETENTION APPLY GO",approvedDigest:d});
      const before=await query("SELECT organization_id,revision,profiles,actor_principal_id FROM "+table+" WHERE organization_id IN ('retention-test','retention-neighbor') ORDER BY organization_id,revision");
      const preview=await run(plan);
      assert.deepEqual({deleted:preview.historyRowsToDelete,masks:preview.actorRowsToMask,newRevision:preview.createsRedactedRevision,applied:preview.applied},{deleted:3,masks:0,newRevision:true,applied:false});
      assert.deepEqual(await query("SELECT organization_id,revision,profiles,actor_principal_id FROM "+table+" WHERE organization_id IN ('retention-test','retention-neighbor') ORDER BY organization_id,revision"),before);
      await assert.rejects(run(plan,{mode:"apply",approvedDigest:preview.previewDigest}),/separate exact apply approval/);
      await assert.rejects(run(plan,applyOptions("a".repeat(64))),/preview drift/);
      await assert.rejects(run({...plan,expectedRevision:2,deleteRevisions:[]}),/stale current revision/);
      assert.throws(()=>normalizeRoleProfileRetentionPlan({...plan,deleteRevisions:[3]}),/only exact earlier revisions/);
      assert.throws(()=>normalizeRoleProfileRetentionPlan({...plan,redactions:[{...plan.redactions[0],active:false}]}),/invalid explicit text replacement/);
      await query("UPDATE "+table+" SET actor_principal_id='changed-actor' WHERE organization_id='retention-test' AND revision=2");
      await assert.rejects(run(plan,applyOptions(preview.previewDigest)),/preview drift/);
      await query("UPDATE "+table+" SET actor_principal_id='erase-actor' WHERE organization_id='retention-test' AND revision=2");
      const applied=await run(plan,applyOptions(preview.previewDigest));
      assert.equal(applied.applied,true);assert.equal(applied.currentRevision,4);assert.equal(applied.permitsRestorePromotion,false);
      const after=await query("SELECT organization_id,revision,profiles,actor_principal_id FROM "+table+" WHERE organization_id IN ('retention-test','retention-neighbor') ORDER BY organization_id,revision");
      assert.equal(after.length,2);
      assert.deepEqual(after.find(x=>x.organization_id==="retention-neighbor"),before.find(x=>x.organization_id==="retention-neighbor"));
      const retained=after.find(x=>x.organization_id==="retention-test");
      assert.equal(retained.revision,4);assert.equal(retained.actor_principal_id,"system:retention-redacted");
      assert.deepEqual(retained.profiles,defaults,"sanitized current template preserves all non-text fields");
      const neighborPlan={organizationId:"retention-neighbor",expectedRevision:1,privateDecisionRef:"private-test-case-002",
        expireHistory:true,expireActors:true,deleteRevisions:[],eraseActorIds:[],redactions:[]};
      const neighborPreview=await run(neighborPlan);
      assert.equal(neighborPreview.historyRowsToDelete,0,"never expire the latest template");
      assert.equal(neighborPreview.actorRowsToMask,1,"age limit includes latest actor");
      await run(neighborPlan,applyOptions(neighborPreview.previewDigest));
      const neighbor=await query("SELECT revision,profiles,actor_principal_id FROM "+table+" WHERE organization_id='retention-neighbor'");
      assert.deepEqual(neighbor.map(x=>({...x})),[{revision:1,profiles:defaults,actor_principal_id:"system:retention-redacted"}]);
      assert.equal(await verified(),true,"maintenance preserves strict V24 structure");
    }
    // The historical branch above deliberately dropped optional T29. First
    // prove the 75-table canonical predecessor cannot activate AP15 with 77,
    // then reconstruct the exact production-only T29 table to reach 78.
    // V25 is permissions-only, and V26 remains outside canonical migrations.
    const v26=await readFile(new URL("../apps/ulc-linz/proposals/ap15/migrations/0025_ulc_linz_masterdata_review.sql",import.meta.url),"utf8");
    const backupReady=async()=>Object.values((await query(ulcK2OwnerSchemaSql("neondb")))[0])[0];
    const countPublic=async()=>(await query("SELECT count(*)::int AS count FROM pg_catalog.pg_tables WHERE schemaname='public'"))[0]?.count;
    assert.equal(await countPublic(),75,"historical fixture dropped T29 above");
    assert.equal(await backupReady(),true);
    assert.equal(await verified(),true);
    const split=v26.indexOf("CREATE TABLE public.ulc_linz_person_created_event");
    assert.ok(split>0);
    await query(v26.slice(0,split));
    assert.equal(await verified(),false,"partial V26 must fail");
    assert.equal(await backupReady(),false);
    await query(v26.slice(split));
    assert.equal(await countPublic(),77);
    assert.equal(await verified(),false,"V26 on a predecessor missing T29 must fail");
    assert.equal(await backupReady(),false);
    for(const stmt of optionsSql.slice(optionStart,optionEnd).split(";").map(x=>x.trim()).filter(Boolean))await query(stmt);
    assert.equal(await countPublic(),78,"complete V26 must include the exact T29 table");
    const v26Verified=await verified();
    if(!v26Verified){
      // Only synthetic catalog metadata from this disposable CI DB; never
      // report row contents or credentials. Diagnose any deparser drift.
      const constraints=await query("SELECT conrelid::regclass::text AS relation,conname,contype,pg_get_constraintdef(oid,true) AS definition FROM pg_catalog.pg_constraint WHERE conrelid IN (to_regclass('public.ulc_linz_masterdata_review'),to_regclass('public.ulc_linz_person_created_event')) ORDER BY relation,conname");
      const indexes=await query("SELECT indrelid::regclass::text AS relation,pg_get_indexdef(indexrelid) AS definition FROM pg_catalog.pg_index WHERE indrelid IN (to_regclass('public.ulc_linz_masterdata_review'),to_regclass('public.ulc_linz_person_created_event')) ORDER BY relation,definition");
      assert.fail("complete V26 ACL-independent restore: "+JSON.stringify({constraints,indexes}));
    }
    assert.equal(await backupReady(),true);
    // No grants/production roles required: real K2 archive strips ACLs.
    await query("CREATE TABLE public.k2_v26_unexpected(id text)");
    assert.equal(await verified(),false,"79 tables must fail");
    assert.equal(await backupReady(),false);
    await query("DROP TABLE public.k2_v26_unexpected");
    await query("ALTER TABLE public.ulc_linz_masterdata_review DROP CONSTRAINT ulc_linz_masterdata_review_created_revision_check");
    await query("ALTER TABLE public.ulc_linz_masterdata_review ADD CONSTRAINT ulc_linz_masterdata_review_created_revision_check CHECK(created_revision >= 0)");
    assert.equal(await verified(),false,"same CHECK count but weakened definition must fail");
    assert.equal(await backupReady(),false);
    await query("ALTER TABLE public.ulc_linz_masterdata_review DROP CONSTRAINT ulc_linz_masterdata_review_created_revision_check");
    await query("ALTER TABLE public.ulc_linz_masterdata_review ADD CONSTRAINT ulc_linz_masterdata_review_created_revision_check CHECK(created_revision > 0)");
    assert.equal(await verified(),true);
    await query("DROP INDEX public.ulc_linz_masterdata_review_pending_idx");
    await query("CREATE INDEX ulc_linz_masterdata_review_pending_idx ON public.ulc_linz_masterdata_review(organization_id,created_at,value_kind,value_id)");
    assert.equal(await verified(),false,"same index name without pending predicate must fail");
    await query("DROP INDEX public.ulc_linz_masterdata_review_pending_idx");
    await query("CREATE INDEX ulc_linz_masterdata_review_pending_idx ON public.ulc_linz_masterdata_review(organization_id,created_at,value_kind,value_id) WHERE status='pending'");
    assert.equal(await verified(),true);
    await query("ALTER TABLE public.ulc_linz_person_created_event DROP CONSTRAINT ulc_linz_person_created_event_athlete_id_fkey");
    await query("ALTER TABLE public.ulc_linz_person_created_event ADD CONSTRAINT ulc_linz_person_created_event_athlete_id_fkey FOREIGN KEY(athlete_id) REFERENCES public.appbasis_athlete(id) ON DELETE SET NULL");
    assert.equal(await verified(),false,"changed FK deletion action must fail");
    await query("ALTER TABLE public.ulc_linz_person_created_event DROP CONSTRAINT ulc_linz_person_created_event_athlete_id_fkey");
    await query("ALTER TABLE public.ulc_linz_person_created_event ADD CONSTRAINT ulc_linz_person_created_event_athlete_id_fkey FOREIGN KEY(athlete_id) REFERENCES public.appbasis_athlete(id) ON DELETE CASCADE");
    assert.equal(await verified(),true);
    await query("DROP TABLE public.ulc_linz_person_created_event");
    await query("CREATE TABLE public.k2_v26_impostor(id text)");
    assert.equal(await verified(),false,"78-table impostor must fail");
    assert.equal(await backupReady(),false);

    // Reconstruct the genuine V26 predecessor and exercise the exact V27
    // privacy overlay, including altered audit constraints and the new FK fence.
    await query("DROP TABLE public.k2_v26_impostor");
    await query(v26.slice(split));
    assert.equal(await verified(),true);
    const v27=await readFile(new URL("../apps/ulc-linz/proposals/athlete-module-access/migrations/0026_ulc_linz_athlete_module_scope.sql",import.meta.url),"utf8");
    await db.client.begin(async tx=>{for(const statement of v27.split("--> statement-breakpoint"))if(statement.trim())await tx.unsafe(statement);});
    assert.equal(await countPublic(),81);
    assert.equal(await verified(),true,"exact V27 restore metadata");
    // Real non-owner ACL rehearsal; roles are transaction-local disposable
    // fixtures, never the canonical production login.
    await db.client.begin(async tx=>{
      const suffix=dbName.slice(-12),runtime="v27_runtime_"+suffix,backup="v27_backup_"+suffix,retention="v27_retention_"+suffix;
      for(const role of [runtime,backup,retention])await tx.unsafe("CREATE ROLE "+role+" NOLOGIN NOINHERIT");
      const plan=buildV27ProtectedAclPlan({ownerRole:"postgres",runtimeRole:runtime,backupRole:backup});
      for(const grant of [...plan.predecessorGrants,...plan.migrationGrants])await tx.unsafe(grant.replaceAll('"'+V27_PROTECTED_RETENTION_ROLE+'"','"'+retention+'"'));
      for(const role of [runtime,backup,retention]){
        await tx.unsafe("SET LOCAL ROLE "+role);
        for(const table of V27_TABLES){
          const rights=role===runtime?["SELECT","INSERT"]:role===backup||table.endsWith("_reservation")?["SELECT"]:["SELECT","UPDATE","DELETE"];
          const flags=await tx.unsafe("SELECT p,has_table_privilege(current_user,to_regclass($1),p) AS permitted FROM unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN']) p",["public."+table]);
          assert.equal(flags.length,8);
          for(const row of flags)assert.equal(row.permitted,rights.includes(row.p),role+":"+table+":"+row.p);
          await tx.unsafe("SELECT count(*) FROM public."+table);
          if(rights.includes("UPDATE"))await tx.unsafe("UPDATE public."+table+" SET actor_principal_id=NULL WHERE false");
          if(rights.includes("DELETE"))await tx.unsafe("DELETE FROM public."+table+" WHERE false");
        }
        await tx.unsafe("RESET ROLE");
      }
      for(const role of [runtime,backup,retention]){
        await tx.unsafe("DROP OWNED BY "+role);
        await tx.unsafe("DROP ROLE "+role);
      }
    });

    assert.equal(await backupReady(),true);
    await query("ALTER TABLE public.ulc_linz_membership DISABLE TRIGGER ulc_linz_reserve_athlete_identity");
    assert.equal(await verified(),false,"disabled V27 reservation fence");
    assert.equal(await backupReady(),false);
    await query("ALTER TABLE public.ulc_linz_membership ENABLE TRIGGER ulc_linz_reserve_athlete_identity");
    assert.equal(await verified(),true);
    await query("GRANT EXECUTE ON FUNCTION public.ulc_linz_reserve_athlete_identity() TO PUBLIC");
    assert.equal(await verified(),false,"PUBLIC execute drift");
    assert.equal(await backupReady(),false,"ACL-stripped V27 restore fails the schema prerequisite before reconstruction");
    await query(ulcOfflineRestoreFenceAclSql());
    assert.equal(await backupReady(),true,"reconstruct fixed denials before both schema gates");
    assert.equal(await verified(),true);
    await assertV28IsolatedRehearsal({db,admin,databaseUrl:DATABASE_URL,dbName});
    assert.equal(await verified(),true,"V27 legacy gate after V28 fixture teardown");
    await query("ALTER TABLE public.ulc_linz_user_role_change DROP CONSTRAINT ulc_linz_user_role_change_previous_athlete_id_fkey");
    assert.equal(await verified(),false,"missing subject-erasure FK");
    assert.equal(await backupReady(),false);

  } finally {
    if(sourceDb) await sourceDb.client.end().catch(()=>{});
    if(sourceCreated) await admin.client.unsafe("DROP DATABASE "+sourceName+" WITH (FORCE)");
    if(db) await db.client.end().catch(()=>{});
    if(created) await admin.client.unsafe("DROP DATABASE "+dbName+" WITH (FORCE)");
    await admin.client.end().catch(()=>{});
  }
});


test("AP26 generic schema contract: successive additive migrations, archive restore and drift", {
  skip: !DATABASE_URL,
  timeout: 90_000,
}, async () => {
  const container = process.env.ULC_V28_ISOLATED_PG_CONTAINER;
  assert.match(container ?? "", /^[a-f0-9]{64}$/);
  const suffix = randomUUID().replaceAll("-", "").slice(0, 12);
  const source = "ulc_ap26_src_" + suffix;
  const restored = "ulc_ap26_dst_" + suffix;
  const admin = createPostgresDatabase(DATABASE_URL);
  const docker = (args, options = {}) => execFileSync("docker", ["exec", ...args], {
    timeout: 20_000, maxBuffer: 8 * 1024 * 1024, ...options,
  });
  const sql = (db, command) => docker([container, "psql", "-X", "-U", "postgres", "-d", db,
    "-v", "ON_ERROR_STOP=1", "-tA", "-c", command], { encoding: "utf8" }).trim();
  const capture = db => buildSchemaDumpContract({
    shapeDump: docker([container, "pg_dump", "-U", "postgres", "--schema-only", "--no-owner", "--no-acl", "--encoding=UTF8", db]),
    ownerAclDump: docker([container, "pg_dump", "-U", "postgres", "--schema-only", "--encoding=UTF8", db]),
  });
  let sourceCreated = false;
  let restoredCreated = false;
  const migrate = command => sql(source, "BEGIN; " + command + "; COMMIT;");
  try {
    await admin.client.unsafe("CREATE DATABASE " + source);
    sourceCreated = true;
    assert.equal(sql(source, "SELECT current_database()"), source);
    migrate("CREATE TABLE public.athlete_fixture (tenant_id int, id int, PRIMARY KEY (tenant_id,id)); INSERT INTO public.athlete_fixture VALUES (1,1)");
    let previous = capture(source);
    const phases = [
      {
        migration: "CREATE TABLE public.goal_fixture (tenant_id int, id int, athlete_id int NOT NULL, PRIMARY KEY (tenant_id,id), FOREIGN KEY (tenant_id,athlete_id) REFERENCES public.athlete_fixture (tenant_id,id)); CREATE INDEX ON public.goal_fixture (tenant_id,athlete_id); INSERT INTO public.goal_fixture VALUES (1,10,1)",
        query: "SELECT tenant_id,id,athlete_id FROM public.goal_fixture ORDER BY tenant_id,id",
        result: "1|10|1",
      },
      {
        migration: "ALTER TABLE public.goal_fixture ADD COLUMN achieved boolean NOT NULL DEFAULT false; CREATE TABLE public.goal_note_fixture (tenant_id int, goal_id int, note text NOT NULL, FOREIGN KEY (tenant_id,goal_id) REFERENCES public.goal_fixture (tenant_id,id)); INSERT INTO public.goal_note_fixture VALUES (1,10,'synthetic')",
        query: "SELECT g.tenant_id,g.id,g.athlete_id,g.achieved,n.note FROM public.goal_fixture g JOIN public.goal_note_fixture n ON (g.tenant_id,g.id)=(n.tenant_id,n.goal_id) ORDER BY g.tenant_id,g.id",
        result: "1|10|1|f|synthetic",
      },
    ];
    for (const phase of phases) {
      migrate(phase.migration);
      const expected = capture(source);
      assert.equal(compareSchemaDumpContracts(previous, expected).shapeMatched, false);
      assert.deepEqual(capture(source), expected, "stable source without generated-key drift");
      assert.equal(sql(source, phase.query), phase.result);
      const archive = docker([container, "pg_dump", "-U", "postgres", "--format=custom", source]);
      assert.ok(archive.length > 100);
      await admin.client.unsafe("CREATE DATABASE " + restored);
      restoredCreated = true;
      assert.equal(sql(restored, "SELECT current_database()"), restored);
      docker(["-i", container, "pg_restore", "-U", "postgres", "--exit-on-error", "-d", restored], { input: archive });
      const parity = compareSchemaDumpContracts(expected, capture(restored));
      assert.equal(parity.shapeMatched, true);
      assert.equal(parity.ownerAclDdlMatched, true);
      assert.equal(parity.allowsRelease, false);
      assert.equal(sql(restored, phase.query), phase.result);
      sql(restored, "GRANT SELECT ON public.goal_fixture TO PUBLIC");
      const aclDrift = compareSchemaDumpContracts(expected, capture(restored));
      assert.equal(aclDrift.shapeMatched, true);
      assert.equal(aclDrift.ownerAclDdlMatched, false);
      sql(restored, "CREATE TABLE public.unexpected_fixture (id int)");
      assert.equal(compareSchemaDumpContracts(expected, capture(restored)).shapeMatched, false);
      assert.deepEqual(capture(source), expected, "restore and drift probes leave source unchanged");
      assert.equal(sql(source, phase.query), phase.result);
      await admin.client.unsafe("DROP DATABASE " + restored + " WITH (FORCE)");
      restoredCreated = false;
      previous = expected;
    }
    console.log("AP26 GENERIC SCHEMA CONTRACT REAL PG PASS", JSON.stringify({
      additiveMigrations: 2, archiveRestores: 2, shapeParity: true, ownerAclDdlParity: true,
      syntheticDataParity: true, aclDriftRejected: true, extraTableRejected: true, allowsRelease: false,
    }));
  } finally {
    try {
      if (restoredCreated) await admin.client.unsafe("DROP DATABASE " + restored + " WITH (FORCE)");
    } finally {
      try {
        if (sourceCreated) await admin.client.unsafe("DROP DATABASE " + source + " WITH (FORCE)");
      } finally {
        await admin.client.end();
      }
    }
  }
});



// Source-only replay of the actual reviewed ULC SQL chain. The imported
// unit tests run even when local PostgreSQL is unavailable.
import "./ulc-linz-schema-replay-contract.test.mjs";
import { loadSchemaReplay, HISTORICAL_SOURCE_COUNT, HISTORICAL_INVENTORY_SHA256 } from "./ulc-linz-schema-replay-contract.mjs";
import { createHash } from "node:crypto";
import { normalizeSchemaDump } from "./ulc-linz-schema-dump-contract.mjs";
import "./ulc-linz-schema-archive-order.test.mjs";
import { canonicalArchiveTocList } from "./ulc-linz-schema-archive-order.mjs";

test("AP26 ULC source replay: actual historical structure and full isolated archive restore", {
  skip: !DATABASE_URL,
  timeout: 180_000,
}, async () => {
  const plan=loadSchemaReplay();
  const container=process.env.ULC_V28_ISOLATED_PG_CONTAINER;
  assert.match(container??"",/^[a-f0-9]{64}$/);
  const suffix=randomUUID().replaceAll("-","").slice(0,12);
  const source="ulc_ap26_replay_src_"+suffix, restored="ulc_ap26_replay_dst_"+suffix,
    reference="ulc_ap26_replay_ref_"+suffix;
  const admin=createPostgresDatabase(DATABASE_URL);
  const docker=(args,options={})=>execFileSync("docker",["exec",...args],{timeout:30_000,maxBuffer:32*1024*1024,...options});
  const sql=(db,command)=>docker([container,"psql","-X","-U","postgres","-d",db,"-v","ON_ERROR_STOP=1","-tA","-c",command],{encoding:"utf8"}).trim();
  const capturePlain=db=>({
    shapeDump:docker([container,"pg_dump","-U","postgres","--schema-only","--no-owner","--no-acl","--encoding=UTF8",db]),
    ownerAclDump:docker([container,"pg_dump","-U","postgres","--schema-only","--encoding=UTF8",db]),
  });
  // pg_dump's dependency order may vary with object creation history.
  // Sort the complete archive TOC by object descriptors (not SQL lines),
  // render using pg_restore without a database target, and then compare ALL
  // emitted DDL exactly. The ordered list is never used for actual restore.
  const captureOrdered=db=>{
    const archive=docker([container,"pg_dump","-U","postgres","--schema-only","--format=custom","--encoding=UTF8",db]);
    const toc=docker(["-i",container,"pg_restore","--list"],{input:archive,encoding:"utf8"});
    const list=canonicalArchiveTocList(toc);
    const path=docker([container,"mktemp","/tmp/ulc_ap26_toc.XXXXXXXXXX"],{encoding:"utf8"}).trim();
    assert.match(path,/^\/tmp\/ulc_ap26_toc\.[A-Za-z0-9]+$/);
    try {
      docker(["-i",container,"sh","-c",'cat > "$1"',"sh",path],{input:list});
      const render=options=>docker(["-i",container,"pg_restore","--exit-on-error","--schema-only","--file=-","--use-list="+path,...options],{input:archive});
      return {shapeDump:render(["--no-owner","--no-acl"]),ownerAclDump:render([]),
        tocIdentity: createHash("sha256").update(list.replace(/^\d+; \d+ \d+ /gm,"")).digest("hex")};
    } finally { docker([container,"rm","-f","--",path]); }
  };
  const capture=db=>buildSchemaDumpContract(captureOrdered(db));
  // Diagnostic only, narrowly scoped to the isolated, synthetic SQL schemas.
  // On mismatch retain the first differing line in CI instead of just hashes.
  const diagnose=(label,before,after)=>{
    for(const field of ["shapeDump","ownerAclDump"]){
      const a=normalizeSchemaDump(before[field]).split("\n"),b=normalizeSchemaDump(after[field]).split("\n");
      const index=Array.from({length:Math.max(a.length,b.length)},(_,i)=>i).find(i=>a[i]!==b[i]);
      if(index!==undefined)console.log("AP26 schema comparison difference",JSON.stringify({
        label,field,line:index+1,before:a.slice(Math.max(0,index-2),index+3).map(x=>x.slice(0,250)),after:b.slice(Math.max(0,index-2),index+3).map(x=>x.slice(0,250)),beforeLines:a.length,afterLines:b.length,
      }));
    }
  };
  const inventory=db=>sql(db,"SELECT tablename FROM pg_catalog.pg_tables WHERE schemaname='public' ORDER BY tablename COLLATE \"C\"");
  let sourceCreated=false,restoredCreated=false,referenceCreated=false;
  try {
    assert.ok(Number(sql("appbasis_identity_e2e","SHOW server_version_num"))>=180000);
    await admin.client.unsafe("CREATE DATABASE "+source);
    sourceCreated=true;
    assert.equal(sql(source,"SELECT current_database()"),source);
    assert.equal(inventory(source),"");
    for(const [index,entry] of plan.entries.entries()){
      if(entry.sql!==null) {
        try {
          docker(["-i",container,"psql","-X","-U","postgres","-d",source,"-v","ON_ERROR_STOP=1","--single-transaction","-f","-"],{input:entry.sql,stdio:["pipe","pipe","pipe"]});
        } catch(error) {
          throw new Error("Isolated schema replay failed: "+entry.path+"\n"+String(error.stderr??"").slice(-2000),{cause:error});
        }
      }
      if(index+1===HISTORICAL_SOURCE_COUNT) {
        assert.equal(createHash("sha256").update(inventory(source)).digest("hex"),HISTORICAL_INVENTORY_SHA256,"historical V28 exact public table identity");
      }
    }
    const plainBefore=capturePlain(source), orderedBefore=captureOrdered(source);
    const rawSourceContract=buildSchemaDumpContract(orderedBefore);
    assert.deepEqual(capture(source),rawSourceContract);
    // PostgreSQL may flatten redundant parenthesized Boolean groups when
    // parsing deparsed CHECK expressions. Build the expected canonical
    // schema independently from the plain schema-only SQL with psql. The
    // actual archive restore still uses pg_restore and is NOT normalized again.
    await admin.client.unsafe("CREATE DATABASE "+reference);
    referenceCreated=true;
    assert.equal(sql(reference,"SELECT current_database()"),reference);
    assert.equal(inventory(reference),"");
    docker(["-i",container,"psql","-X","-U","postgres","-d",reference,"-v","ON_ERROR_STOP=1","--single-transaction","-f","-"],{input:plainBefore.ownerAclDump});
    const orderedReference=captureOrdered(reference);
    const expected=buildSchemaDumpContract(orderedReference);
    assert.equal(inventory(reference),inventory(source));
    assert.equal(orderedReference.tocIdentity,orderedBefore.tocIdentity,"exact schema objects survive reference parsing");
    const archive=docker([container,"pg_dump","-U","postgres","--format=custom",source]);
    assert.ok(archive.length>100);
    await admin.client.unsafe("CREATE DATABASE "+restored);
    restoredCreated=true;
    assert.equal(sql(restored,"SELECT current_database()"),restored);
    docker(["-i",container,"pg_restore","-U","postgres","--exit-on-error","-d",restored],{input:archive});
    const plainAfter=capturePlain(restored), orderedAfter=captureOrdered(restored);
    diagnose("plain",plainBefore,plainAfter);
    diagnose("ordered raw source",orderedBefore,orderedAfter);
    diagnose("ordered canonical reference",orderedReference,orderedAfter);
    assert.equal(orderedAfter.tocIdentity,orderedBefore.tocIdentity,"exact schema archive object descriptors (without transient IDs)");
    assert.deepEqual(compareSchemaDumpContracts(expected,buildSchemaDumpContract(orderedAfter)),{
      format:expected.format,shapeMatched:true,ownerAclDdlMatched:true,allowsRelease:false,
    });
    assert.equal(inventory(source),inventory(restored));
    // Drift probes use a fresh, uniquely named fixture on both disposable
    // comparison DBs. Future owner migrations need not retain any test table.
    const fixture="public.ap26_replay_drift_"+suffix, constraint="ap26_replay_check_"+suffix;
    const constraintBody="CHECK ((id>0) AND (id<100) AND (id<>42))";
    const fixtureSql="CREATE TABLE "+fixture+" (id integer CONSTRAINT "+constraint+" "+constraintBody+")";
    sql(reference,fixtureSql);
    sql(restored,fixtureSql);
    for(const db of [reference,restored])sql(db,"REVOKE ALL ON "+fixture+" FROM PUBLIC");
    const fixtureReference=captureOrdered(reference);
    const fixtureExpected=buildSchemaDumpContract(fixtureReference);
    assert.deepEqual(capture(restored),fixtureExpected);
    // A real grant changes owner/ACL evidence, but not structure.
    sql(restored,"GRANT SELECT ON "+fixture+" TO PUBLIC");
    const aclDrift=compareSchemaDumpContracts(fixtureExpected,capture(restored));
    assert.equal(aclDrift.shapeMatched,true);
    assert.equal(aclDrift.ownerAclDdlMatched,false);
    assert.equal(sql(restored,"SELECT count(*) FROM pg_catalog.aclexplode((SELECT relacl FROM pg_catalog.pg_class WHERE oid='"+fixture+"'::regclass)) WHERE grantee=0 AND privilege_type='SELECT'"),"1");
    sql(restored,"REVOKE SELECT ON "+fixture+" FROM PUBLIC");
    // A weakened CHECK with exactly the same name and object inventory
    // must not be hidden by canonicalization.
    sql(restored,"ALTER TABLE "+fixture+" DROP CONSTRAINT "+constraint+", ADD CONSTRAINT "+constraint+" CHECK (id>0)");
    const weakened=captureOrdered(restored);
    assert.equal(weakened.tocIdentity,fixtureReference.tocIdentity,"same-named CHECK drift does not alter object descriptors");
    assert.equal(compareSchemaDumpContracts(fixtureExpected,buildSchemaDumpContract(weakened)).shapeMatched,false);
    sql(restored,"INSERT INTO "+fixture+" VALUES (42)");
    assert.throws(()=>sql(reference,"INSERT INTO "+fixture+" VALUES (42)"),error=>String(error.stderr??"").includes("violates check constraint")&&String(error.stderr??"").includes(constraint));
    sql(restored,"DELETE FROM "+fixture);
    sql(restored,"ALTER TABLE "+fixture+" DROP CONSTRAINT "+constraint+", ADD CONSTRAINT "+constraint+" "+constraintBody);
    assert.equal(compareSchemaDumpContracts(fixtureExpected,capture(restored)).shapeMatched,true);
    // Additional object remains a separate negative probe.
    sql(restored,"CREATE TABLE public.ap26_replay_unexpected_"+suffix+" (id int)");
    assert.equal(compareSchemaDumpContracts(fixtureExpected,capture(restored)).shapeMatched,false);
    assert.deepEqual(capture(source),rawSourceContract);
    console.log("AP26 ULC ISOLATED SOURCE REPLAY PASS",JSON.stringify({
      sources:plan.entries.length,manifestSha256:plan.manifestSha256,
      canonicalReferenceViaPlainSql:true,exactSourceTocParity:true,schemaShapeAndDumpAclParity:true,
      aclDriftRejected:true,sameNameConstraintDriftRejected:true,extraTableRejected:true,
      productionAclParity:false,fullMigrationDataParity:false,allowsRelease:false,
    }));
  } finally {
    try {
      if(restoredCreated)await admin.client.unsafe("DROP DATABASE "+restored+" WITH (FORCE)");
    } finally {
      try {
        if(referenceCreated)await admin.client.unsafe("DROP DATABASE "+reference+" WITH (FORCE)");
      } finally {
        try {
          if(sourceCreated)await admin.client.unsafe("DROP DATABASE "+source+" WITH (FORCE)");
        } finally { await admin.client.end(); }
      }
    }
  }
});


