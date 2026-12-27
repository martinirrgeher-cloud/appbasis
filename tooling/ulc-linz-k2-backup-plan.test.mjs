import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {spawnSync} from "node:child_process";
import {
  ulcBackupPlan,
  ulcReleaseBackupPlan,
  ULC_REQUIRED_OWNER_TABLES,
  ulcRequiredOwnerSchemaSql,
  ulcK2OwnerSchemaSql,
  ulcRestoreIntegritySql,
  ulcR2Endpoint,
  assertUlcBackupBucket,
  assertUlcNeonDatabaseUrl,
  assertUlcBackupSourceDatabase,
  assertIsolatedUlcRestoreTarget,
  assertUlcBackupKey,
  assertUlcBackupR2Lifecycle,
} from "./ulc-linz-k2-backup-plan.mjs";

const SOURCE = "postgresql://readonly:secret@ep-ulcprod.aws-eu-central-1.neon.tech/neondb?sslmode=require";
const RESTORE = "postgresql://restore:secret@ep-ulcrestore.aws-eu-central-1.neon.tech/neondb?sslmode=require";

test("ULC backup keys are daily, app-isolated, date-bound and immutable by convention", () => {
  const plan = ulcBackupPlan(new Date("2026-11-14T17:05:00.000Z"), "appbasis_ulc_linz_preview");
  assert.deepEqual(plan, {
    schemaVersion: 1,
    appId: "ulc-linz",
    kind: "daily",
    createdAt: "2026-11-14T17:05:00.000Z",
    date: "2026-11-14",
    databaseName: "appbasis_ulc_linz_preview",
    key: "appbasis/ulc-linz/pilot/db/appbasis_ulc_linz_preview/daily/2026-11-14.tar.aesgcm",
  });
  assert.equal(assertUlcBackupKey(plan.key, "appbasis_ulc_linz_preview"), plan.key);
  assert.throws(() => assertUlcBackupKey(plan.key, "appbasis_ulc_linz_production"), /approved database scope/);
  assert.throws(() => ulcBackupPlan(new Date(), ""), /missing or invalid/);
  assert.throws(() => ulcBackupPlan(new Date("bad"), "appbasis_ulc_linz_preview"), /timestamp/);
  assert.throws(() => assertUlcBackupKey("appbasis/m3-preview/m4/daily/2026-11-14.tar.aesgcm", "appbasis_ulc_linz_preview"), /approved database scope/);
});

test("Release V2: release backup is fresh and immutable even if today's daily key already exists",()=>{
  const now=new Date("2026-12-07T21:59:30.000Z");
  const sourceSha="c660c50da5632fb3de3983b467b489239f50b74b";
  const first=ulcReleaseBackupPlan(now,"neondb",sourceSha,"47915445578");
  const second=ulcReleaseBackupPlan(now,"neondb",sourceSha,"47915445579");
  const daily=ulcBackupPlan(now,"neondb");
  assert.equal(first.kind,"daily","unchanged AES manifest protocol and retention class");
  assert.equal(first.releaseCheckpoint,true);
  assert.notEqual(first.key,daily.key);
  assert.notEqual(first.key,second.key);
  assert.equal(first.key,
    "appbasis/ulc-linz/pilot/db/neondb/daily/2026-12-07-release-"+
    sourceSha+"-47915445578.tar.aesgcm");
  assert.equal(assertUlcBackupKey(first.key,"neondb"),first.key);
  assert.equal(assertUlcBackupKey(daily.key,"neondb"),daily.key);
  for(const [sha,runId] of [
    ["abc","47915445578"],[sourceSha,"1"],[sourceSha,"0"],
    [sourceSha,"-1"],[sourceSha,"47915445578/../"],
    [sourceSha.toUpperCase(),"47915445578"]
  ])assert.throws(()=>ulcReleaseBackupPlan(now,"neondb",sha,runId),/requires exact immutable/);
  assert.throws(()=>assertUlcBackupKey(first.key.replace("-release-","-overwrite-"),"neondb"),/approved database scope/);
  assert.throws(()=>assertUlcBackupKey(first.key,"other_app_database"),/approved database scope/);
});

test("Release V2: protected manual release checkpoint does not modify daily schedule or retention gates",()=>{
  const workflow=readFileSync(new URL("../.github/workflows/ulc-linz-k2-encrypted-backup.yml",import.meta.url),"utf8");
  assert.match(workflow,/release_checkpoint:/);
  assert.match(workflow,/expected_head_sha:/);
  assert.match(workflow,/RELEASE_CHECKPOINT: \$\{\{ inputs\.release_checkpoint && 'true' \|\| 'false' \}\}/);
  assert.match(workflow,/test "\$MANUAL_APPLY" = true/);
  assert.match(workflow,/test "\$EXPECTED_HEAD_SHA" = "\$GITHUB_SHA"/);
  assert.match(workflow,/test "\$GITHUB_RUN_ATTEMPT" = 1/);
  assert.match(workflow,/plan-release "\$GITHUB_SHA" "\$GITHUB_RUN_ID"/);
  assert.match(workflow,/--if-none-match '\*'/);
  assert.match(workflow,/name: Verify exact ULC Production Neon source origin before backup dump/);
  assert.match(workflow,/name: Store immutable ciphertext and verify provider metadata/);
  assert.match(workflow,/cron: "19 3 \* \* \*"/);
  const c=workflow.match(/- name: Create secure temporary workspace and fixed daily object key[\s\S]+?- name: Verify pre-existing/);
  assert.ok(c&&c[0].includes('PLAN="$(node ./tooling/ulc-linz-k2-backup-plan.mjs plan)"'));
  assert.ok(c&&c[0].includes('PLAN="$(node ./tooling/ulc-linz-k2-backup-plan.mjs plan-release "$GITHUB_SHA" "$GITHUB_RUN_ID")"'));
  assert.match(workflow,/name: Require exact ULC R2 30-day backup lifecycle/);
  assert.doesNotMatch(workflow,/put-bucket-lifecycle|delete-object|rm -rf "\$BUCKET"/);
});

test("ULC exports require an explicit Neon TLS source and a distinct branch endpoint", () => {
  assert.equal(assertUlcNeonDatabaseUrl(SOURCE), true);
  assert.equal(assertIsolatedUlcRestoreTarget(SOURCE, RESTORE), true);
  assert.throws(() => assertIsolatedUlcRestoreTarget(SOURCE, SOURCE), /separate/);
  assert.throws(() => assertIsolatedUlcRestoreTarget(SOURCE, SOURCE.replace("neondb?", "anotherdb?")), /separate/);
  assert.throws(() => assertUlcNeonDatabaseUrl("postgres://role@localhost/db?sslmode=require"), /Neon/);
  assert.throws(() => assertUlcNeonDatabaseUrl(SOURCE.replace("sslmode=require", "sslmode=disable")), /Neon/);
});

test("ULC backups require a dedicated EU-bound R2 endpoint", () => {
  assert.equal(ulcR2Endpoint("a".repeat(32), "eu"), "https://"+"a".repeat(32)+".eu.r2.cloudflarestorage.com");
  assert.throws(() => ulcR2Endpoint("a".repeat(32), "default"), /EU-jurisdiction/);
  assert.equal(assertUlcBackupBucket("ulc-linz-pilot-backup"), "ulc-linz-pilot-backup");
  assert.throws(() => assertUlcBackupBucket("ULC Backup"), /invalid/);
});

test("rejects noncanonical object names and other app scopes", () => {
  for (const name of [
    "../appbasis/ulc-linz/pilot/db/appbasis_ulc_linz_preview/daily/2026-11-14.tar.aesgcm",
    "appbasis/ulc-linz/pilot/db/appbasis_ulc_linz_preview/daily/2026-02-30.tar.aesgcm",
    "appbasis/ulc-linz/pilot/db/appbasis_ulc_linz_preview/weekly/2026-11-14.tar.aesgcm",
    "appbasis/ulc-linz/pilot/db/appbasis_ulc_linz_preview/daily/2026-11-14.sql",
  ]) assert.throws(() => assertUlcBackupKey(name, "appbasis_ulc_linz_preview"));
});

test("ULC backup and restore require all eight installed data owners", () => {
  assert.equal(ULC_REQUIRED_OWNER_TABLES.length, 8);
  assert.equal(new Set(ULC_REQUIRED_OWNER_TABLES).size, 8);
  const sql = ulcRequiredOwnerSchemaSql();
  assert.ok(sql.startsWith("SELECT "));
  for (const table of ULC_REQUIRED_OWNER_TABLES) {
    assert.ok(sql.includes('to_regclass(\'public."' + table + '"\') IS NOT NULL'));
  }
  assert.equal((sql.match(/to_regclass/g) || []).length, 8);
  assert.ok(sql.includes('public."user"'), "reserved identity table must be quoted");
});

test("source database must match the exact approved logical ULC database", () => {
  const preview = SOURCE.replace("/neondb?", "/appbasis_ulc_linz_preview?");
  assert.equal(assertUlcBackupSourceDatabase(preview, "appbasis_ulc_linz_preview"), true);
  assert.throws(() => assertUlcBackupSourceDatabase(SOURCE, "appbasis_ulc_linz_preview"), /does not match/);
  assert.throws(() => assertUlcBackupSourceDatabase(preview, ""), /missing or invalid/);
  assert.throws(() => assertUlcBackupSourceDatabase(preview, "../ulc"), /missing or invalid/);
});

test("K2 manual preflight cannot enable scheduled backups or write an R2 object", () => {
  const workflow = readFileSync(
    new URL("../.github/workflows/ulc-linz-k2-encrypted-backup.yml", import.meta.url),
    "utf8",
  );
  assert.match(workflow, /if \[\[ "\$GITHUB_EVENT_NAME" == "schedule" \]\]/);
  assert.match(workflow, /if \[\[ "\$ENABLED" != "1" \]\]/);
  assert.match(workflow, /elif \[\[ "\$GITHUB_EVENT_NAME" == "workflow_dispatch" \]\]/);
  assert.match(workflow, /if \[\[ "\$MANUAL_APPLY" == "true" \]\]/);
  assert.match(workflow, /echo "run=preflight" >> "\$GITHUB_OUTPUT"/);
  assert.match(workflow, /if: steps\.gate\.outputs\.run == 'preflight'/);
  assert.match(workflow, /name: Store immutable ciphertext and verify provider metadata\n\s+if: steps\.gate\.outputs\.run == 'upload'/);
  assert.match(workflow, /if: always\(\) && steps\.setup\.outputs\.workspace != ''/);
  assert.doesNotMatch(workflow, /if: steps\.gate\.outputs\.run == '1'/);
});

test("K2 owner-schema SQL is exported into both PostgreSQL Docker containers", () => {
  for (const workflowName of [
    "ulc-linz-k2-encrypted-backup.yml",
    "ulc-linz-k2-isolated-restore.yml",
  ]) {
    const workflow = readFileSync(
      new URL("../.github/workflows/" + workflowName, import.meta.url),
      "utf8",
    );
    assert.match(
      workflow,
      /export ULC_REQUIRED_SCHEMA_SQL="\$\(node \.\/tooling\/ulc-linz-k2-backup-plan\.mjs schema-sql\)"/,
      workflowName + " must export the schema query",
    );
    assert.match(
      workflow,
      /--env ULC_REQUIRED_SCHEMA_SQL \\/,
      workflowName + " must forward the exported schema query to Docker",
    );
    assert.doesNotMatch(
      workflow,
      /(?<!export )ULC_REQUIRED_SCHEMA_SQL="\$\(node \.\/tooling\/ulc-linz-k2-backup-plan\.mjs schema-sql\)"/,
      workflowName + " must not create a shell-only variable",
    );
  }
});

test("K2 restore apply=false verifies the ciphertext without requiring an empty quarantine database", () => {
  const workflow = readFileSync(
    new URL("../.github/workflows/ulc-linz-k2-isolated-restore.yml", import.meta.url),
    "utf8",
  );

  const preflight = workflow.split("      - name: Create private workspace and download ciphertext")[0];
  assert.match(preflight, /node \.\/tooling\/ulc-linz-k2-backup-plan\.mjs targets/);
  assert.match(preflight, /node \.\/tooling\/ulc-linz-k2-backup-plan\.mjs bucket/);
  assert.match(preflight, /aws s3api head-bucket/);
  assert.doesNotMatch(preflight, /ULC_RESTORE_SQL|ULC K2 quarantine target already has tables/);

  const archiveIndex = workflow.indexOf("      - name: Authenticate archive and validate isolated manifest");
  const dumpIndex = workflow.indexOf("      - name: Verify dump is readable by PostgreSQL 18");
  const guardIndex = workflow.indexOf("      - name: Check quarantine is empty immediately before approved restore");
  const restoreIndex = workflow.indexOf("      - name: Restore only into the verified empty quarantine database");
  assert.ok(archiveIndex > 0 && dumpIndex > archiveIndex && guardIndex > dumpIndex &&
    restoreIndex > guardIndex, "archive verification precedes the actual restore-only guard");

  const guarded = workflow.slice(guardIndex, restoreIndex);
  assert.match(guarded, /if: \$\{\{ inputs\.apply == true \}\}/);
  assert.match(guarded, /ULC_RESTORE_SQL=SELECT count\(\*\) FROM pg_class/);
  assert.match(guarded, /test "\$EMPTY" = "0" \|\|/);
  assert.match(guarded, /quarantine target already has tables; stop without changes/);

  const writer = workflow.slice(restoreIndex);
  assert.match(writer, /if: inputs\.apply == true/);
  assert.match(writer, /pg_restore --single-transaction --no-owner --no-acl --exit-on-error/);
  assert.doesNotMatch(preflight, /pg_restore --single-transaction/);
});

test("disabled scheduled K2 backups fail visibly instead of falsely reporting success", () => {
  const workflow = readFileSync(
    new URL("../.github/workflows/ulc-linz-k2-encrypted-backup.yml", import.meta.url),
    "utf8",
  );
  const scheduledGate = workflow.split('if [[ "$GITHUB_EVENT_NAME" == "schedule" ]]')[1]
    ?.split('elif [[ "$GITHUB_EVENT_NAME" == "workflow_dispatch" ]]')[0];
  assert.ok(scheduledGate, "scheduled gate must exist");
  assert.match(scheduledGate, /SCHEDULED BACKUP FAILED/);
  assert.match(scheduledGate, /::error title=ULC K2 daily backup missing/);
  assert.match(scheduledGate, /exit 1/);
  assert.doesNotMatch(scheduledGate, /exit 0/);
  assert.match(workflow, /echo "run=preflight" >> "\$GITHUB_OUTPUT"/);
  assert.match(workflow, /if: steps\.gate\.outputs\.run == 'upload'/);
});

test("ULC backup requires an enabled exact-prefix R2 expiration of 30 days", () => {
  const prefix = "appbasis/ulc-linz/pilot/db/neondb/daily/";
  const approved = { Rules: [
    { ID: "AbortIncomplete", Status: "Enabled", Filter: { Prefix: "" }, AbortIncompleteMultipartUpload: { DaysAfterInitiation: 7 } },
    { ID: "ULC-30-day", Status: "Enabled", Filter: { Prefix: prefix }, Expiration: { Days: 30 } },
    { ID: "OtherFiles", Status: "Enabled", Filter: { Prefix: "other/" }, Expiration: { Days: 14 } },
  ] };
  assert.deepEqual(assertUlcBackupR2Lifecycle(approved, "neondb"),
    { prefix, days: 30, valid: true });
  for (const policy of [
    null, {}, { Rules: [] },
    { Rules: [{ ID: "ULC-30", Status: "Disabled", Filter: { Prefix: prefix }, Expiration: { Days: 30 } }] },
    { Rules: [{ Status: "Enabled", Filter: { Prefix: prefix }, Expiration: { Days: 31 } }] },
    { Rules: [{ Status: "Enabled", Filter: { Prefix: "" }, Expiration: { Days: 30 } }] },
    { Rules: [{ Status: "Enabled", Filter: { Prefix: prefix + "2026" }, Expiration: { Days: 30 } }] },
    { Rules: [{ Status: "Enabled", Filter: { Prefix: prefix }, Expiration: { Date: "2026-12-21T00:00:00Z" } }] },
    { Rules: [{ Status: "Enabled", Filter: { And: { Prefix: prefix } }, Expiration: { Days: 30 } }] },
    { Rules: [approved.Rules[1], approved.Rules[1]] },
    { Rules: [approved.Rules[1], { Status: "Enabled", Filter: { Prefix: "" }, Expiration: { Days: 90 } }] },
  ]) {
    assert.throws(() => assertUlcBackupR2Lifecycle(policy, "neondb"), /retention/);
  }
  assert.throws(() => assertUlcBackupR2Lifecycle(approved, "appbasis_ulc_linz_preview"), /retention/);
});

test("ULC upload workflow enforces R2 30-day expiry before creating ciphertext", () => {
  const workflow = readFileSync(
    new URL("../.github/workflows/ulc-linz-k2-encrypted-backup.yml", import.meta.url),
    "utf8",
  );
  const lifecycleAt = workflow.indexOf("      - name: Require exact ULC R2 30-day backup lifecycle");
  const workspaceAt = workflow.indexOf("      - name: Create secure temporary workspace and fixed daily object key");
  const uploadAt = workflow.indexOf("      - name: Store immutable ciphertext and verify provider metadata");
  assert.ok(lifecycleAt > 0 && workspaceAt > lifecycleAt && uploadAt > workspaceAt);
  const part = workflow.slice(lifecycleAt, workspaceAt);
  assert.match(part, /if: steps\.gate\.outputs\.run == 'upload'/);
  assert.match(part, /get-bucket-lifecycle-configuration/);
  assert.match(part, /secrets\.APPBASIS_ULC_R2_LIFECYCLE_READ_ACCESS_KEY_ID/);
  assert.match(part, /secrets\.APPBASIS_ULC_R2_LIFECYCLE_READ_SECRET_ACCESS_KEY/);
  assert.match(part, /lifecycle read credential missing/);
  assert.doesNotMatch(part, /secrets\.APPBASIS_ULC_R2_BACKUP_(?:ACCESS_KEY_ID|SECRET_ACCESS_KEY)/);
  assert.match(workflow.slice(uploadAt), /secrets\.APPBASIS_ULC_R2_BACKUP_ACCESS_KEY_ID/);
  assert.match(workflow.slice(uploadAt), /secrets\.APPBASIS_ULC_R2_BACKUP_SECRET_ACCESS_KEY/);
  assert.match(part, /ulc-linz-k2-backup-plan\.mjs lifecycle/);
  assert.doesNotMatch(part, /put-bucket-lifecycle|delete-object|aws s3api put-object/);
});

test("ULC repeated same-day apply verifies immutable ciphertext and never overwrites it", () => {
  const workflow = readFileSync(
    new URL("../.github/workflows/ulc-linz-k2-encrypted-backup.yml", import.meta.url),
    "utf8",
  );
  const lifecycleAt = workflow.indexOf("      - name: Require exact ULC R2 30-day backup lifecycle");
  const setupAt = workflow.indexOf("      - name: Create secure temporary workspace and fixed daily object key");
  const existingAt = workflow.indexOf("      - name: Verify pre-existing immutable daily backup before new dump");
  const dumpAt = workflow.indexOf("      - name: Verify target is ULC and capture consistent PostgreSQL custom dump");
  const encryptAt = workflow.indexOf("      - name: Create bounded manifest, encrypt archive, remove plaintext");
  const putAt = workflow.indexOf("      - name: Store immutable ciphertext and verify provider metadata");
  assert.ok(lifecycleAt > 0 && setupAt > lifecycleAt && existingAt > setupAt &&
    dumpAt > existingAt && encryptAt > dumpAt && putAt > encryptAt);
  const existing = workflow.slice(existingAt, dumpAt);
  assert.match(existing, /aws s3api head-object/);
  assert.match(existing, /aws s3api get-object/);
  assert.match(existing, /sha256sum/);
  assert.match(existing, /decryptM4BackupFile/);
  assert.match(existing, /tar -xOf/);
  assert.match(existing, /sourceGitSha/);
  assert.match(existing, /appbasisapp/);
  assert.match(existing, /already_exists=true/);
  assert.match(existing, /already_exists=false/);
  assert.match(existing, /No new object written/);
  assert.doesNotMatch(existing, /aws s3api put-object|aws s3api delete-object/);
  assert.match(workflow.slice(dumpAt, encryptAt), /steps\.existing\.outputs\.already_exists != 'true'/);
  assert.match(workflow.slice(encryptAt, putAt), /steps\.existing\.outputs\.already_exists != 'true'/);
  const upload = workflow.slice(putAt);
  assert.match(upload, /steps\.existing\.outputs\.already_exists != 'true'/);
  assert.match(upload, /--if-none-match '\*'/);
  assert.match(upload, /aws s3api head-object/);
  assert.match(upload, /30-day retention verified/);
  assert.match(workflow, /if: steps\.gate\.outputs\.run == 'preflight'/);
});


test("K2 restored production structural attestation is metadata-only and strict", () => {
  const sql = ulcRestoreIntegritySql("neondb");
  assert.match(sql, /pg_catalog\.pg_tables/);
  assert.match(sql, /schemaname='public'\)\=69/);
  assert.match(sql, /schemaname='public'\)\=70/);
  assert.match(sql, /schemaname='public'\)\=72/);
  assert.match(sql, /schemaname='public'\)\=73/);
  assert.match(sql, /schemaname='public'\)\=74/);
  assert.match(sql, /ulc_linz_video_selection_subject_fence/);
  assert.match(sql, /schemaname='public'\)\=76/);
  assert.match(sql, /schemaname='public'\)\=78/);
  assert.match(sql, /ulc_linz_masterdata_review_pending_idx/);
  assert.match(sql, /ulc_linz_person_created_event_recent_idx/);
  assert.match(sql, /ulc_linz_permission_profile_catalog/);
  assert.match(sql, /ulc_role_profile_org_check/);
  assert.match(sql, /ulc_role_profile_array_check/);
  assert.match(sql, /distance_result/);
  assert.match(sql, /pg_catalog\.regexp_replace\(pg_catalog\.pg_get_constraintdef\(c\.oid,true\)/);
  assert.match(sql, /ulc_video_distance_shape/);
  assert.match(sql, /ulc_video_distance_catalog_shape/);
  assert.match(sql, /ulc_video_distance_catalog_fence/);
  assert.match(sql, /ulc_video_distance_fence/);
  assert.match(sql, /pg_catalog\.sha256/);
  assert.match(sql, /ulc_video_measurement_catalog_fk/);
  assert.match(sql, /ulc_linz_video_measurement_subject_fence/);
  assert.match(sql, /ulc_linz_video_delete_on_athlete_marker/);
  assert.match(sql, /ulc_linz_video_delete_on_training_subject_marker/);
  assert.match(sql, /public\.ulc_linz_exercise_option/);
  assert.match(sql, /ulc_linz_exercise_option_pkey/);
  assert.match(sql, /ulc_linz_exercise_option_active_label_uq/);
  assert.match(sql, /a\.attnum>0 AND NOT a\.attisdropped/);
  assert.match(sql, /pg_catalog\.pg_get_expr/);
  assert.match(sql, /pg_catalog\.pg_get_constraintdef/);
  assert.match(sql, /pg_catalog\.pg_get_indexdef/);
  assert.match(sql, /PRIMARY KEY \(organization_id, kind, key\)/);
  assert.ok(sql.includes("COALESCE(parent_key, ''''::text), lower(label)"));
  assert.match(sql, /WHERE is_active/);
  assert.match(sql, /NOT x\.convalidated\)=0/);
  assert.match(sql, /expected_fences/);
  assert.match(sql, /ulc_linz_training_attendance_subject_fence/);
  assert.match(sql, /ulc_linz_training_registration_subject_fence/);
  assert.match(sql, /ulc_linz_training_registration_change_subject_fence/);
  assert.match(sql, /appbasis_training_documentation_guard_root/);
  assert.match(sql, /appbasis_training_documentation_guard_revision/);
  assert.match(sql, /t\.tgenabled IN \('O','A'\)/);
  assert.match(sql, /t\.tgtype::integer & 23/);
  assert.match(sql, /AS restored_integrity_ok/);
  for (const table of ULC_REQUIRED_OWNER_TABLES) {
    assert.ok(sql.includes('public."' + table + '"'));
  }
  assert.doesNotMatch(sql, /(?:SELECT\s+\*|FROM\s+(?:public\.)?(?:appbasis_|ulc_linz_|user\b)|\b(?:INSERT|UPDATE|DELETE|GRANT|TRUNCATE)\b)/i);
  const preview = ulcRestoreIntegritySql("appbasis_ulc_linz_preview");
  assert.match(preview, /AS restored_integrity_ok/);
  assert.doesNotMatch(preview, /pg_catalog\.pg_tables|expected_fences/);
  assert.throws(() => ulcRestoreIntegritySql("not a database"), /name is missing or invalid/);
});

 test("K2 production gate admits only complete AP15 pairs, preserves preview minimum",()=>{
  const sql=ulcK2OwnerSchemaSql("neondb");
  assert.match(sql,/schemaname='public'\)<=76/);
  assert.match(sql,/schemaname='public'\)=78/);
  assert.match(sql,/ulc_linz_masterdata_review/);
  assert.match(sql,/ulc_linz_person_created_event/);
  assert.doesNotMatch(sql,/has_table_privilege|ulc_linz_backup/);
  assert.equal(ulcK2OwnerSchemaSql("appbasis_ulc_linz_preview"),ulcRequiredOwnerSchemaSql());
});

// Both consumers export the query into Docker and pass it to psql --command.
// A single Linux argument or env entry has its own 128 KiB kernel limit,
// independently of the total environment size. Test the actual OS boundary.
test("K2 production SQL fits both process argument and environment transport",()=>{
  for(const sql of [ulcRestoreIntegritySql("neondb"),ulcK2OwnerSchemaSql("neondb")]){
    assert.ok(Buffer.byteLength("ULC_RESTORE_INTEGRITY_SQL="+sql+"\0","utf8")<96*1024,
      "individual SQL environment entry must retain margin below Linux MAX_ARG_STRLEN");
    if(process.platform==="linux"){
      const child=spawnSync(process.execPath,["-e",
        "if(process.argv[1]!==process.env.ULC_RESTORE_INTEGRITY_SQL)process.exit(1)",sql],
        {env:{ULC_RESTORE_INTEGRITY_SQL:sql},encoding:"utf8"});
      assert.ifError(child.error);
      assert.equal(child.status,0,child.stderr);
    }
  }
});

// AP26.4: exercise the same declaration and decision functions as the real
// runtime and existing K2 source, rather than a new version-specific workflow.
import {createHash} from "node:crypto";
import {loadUlcSchemaCatalog,projectUlcSchemaCatalog,readUlcSchemaCatalog,ULC_SCHEMA_REGISTRY_PATH} from "./ulc-linz-production-only-schema-catalog.mjs";
import {ulcSchemaInventoryProfiles,matchUlcRuntimeInventoryProfile,ULC_PUBLIC_TABLE_INVENTORY_SQL} from "../apps/ulc-linz/worker/schema-inventory-contract.ts";
import {isUlcCurrentSchemaAccepted,isUlcT54SchemaAccepted} from "../apps/ulc-linz/worker/videolab-schema-readiness.ts";
const sha256=value=>createHash("sha256").update(value).digest("hex");
const sourceRead=path=>readFileSync(new URL("../"+path,import.meta.url));
const inventoryDigest=tables=>sha256([...tables].sort().join("\n"));
test("AP26 schema identity: reviewed profiles agree with actual pinned inventory, runtime and K2",()=>{
  const registry=JSON.parse(sourceRead(ULC_SCHEMA_REGISTRY_PATH));
  const profiles=ulcSchemaInventoryProfiles(registry),catalog=readUlcSchemaCatalog();
  assert.equal(registry.releaseInventoryVersion,27);
  assert.deepEqual(Object.keys(catalog),["24","25","26","27"]);
  for(const p of profiles){
    const c=catalog[p.version];
    assert.equal(c.tableCount,p.tableCount);
    assert.equal(inventoryDigest(c.tables),p.inventorySha256);
    const v27=p.baseContract==="v27"?true:null;
    assert.equal(matchUlcRuntimeInventoryProfile(profiles,c.tableCount,p.inventorySha256,v27)?.version,p.version);
    // Real runtime entrypoint is directly imported by Node release tooling,
    // not only by the bundled Worker. Keep this integration covered.
    assert.equal(isUlcCurrentSchemaAccepted(c.tableCount,true,true,true,true,true,true,v27,p.inventorySha256),true);
    assert.equal(isUlcT54SchemaAccepted("production",c.tableCount,true,true,true,true,true,true,v27,p.inventorySha256),true);
    assert.equal(isUlcT54SchemaAccepted("preview",c.tableCount,true,true,true,true,true,true,v27,p.inventorySha256),false);
    assert.equal(isUlcCurrentSchemaAccepted(c.tableCount,true,true,true,true,true,true,v27),false);
    assert.equal(isUlcCurrentSchemaAccepted(c.tableCount,true,true,true,true,false,true,v27,p.inventorySha256),false);
    assert.equal(matchUlcRuntimeInventoryProfile(profiles,c.tableCount,inventoryDigest([...c.tables.slice(1),"unreviewed_same_size_decoy"]),v27),null);
    assert.equal(matchUlcRuntimeInventoryProfile(profiles,c.tableCount,p.inventorySha256,false),null);
    assert.equal(matchUlcRuntimeInventoryProfile(profiles,c.tableCount,p.inventorySha256,undefined),null);
    assert.equal(matchUlcRuntimeInventoryProfile(profiles,c.tableCount,null,v27),null);
    assert.equal(matchUlcRuntimeInventoryProfile(profiles,c.tableCount+1,p.inventorySha256,v27),null);
    for(const sql of [ulcK2OwnerSchemaSql("neondb"),ulcRestoreIntegritySql("neondb")]){
      assert.ok(sql.includes(ULC_PUBLIC_TABLE_INVENTORY_SQL+"='"+p.inventorySha256+"'"));
    }
  }
  assert.equal(matchUlcRuntimeInventoryProfile(profiles,81,profiles[1].inventorySha256,null),null);
  assert.equal(matchUlcRuntimeInventoryProfile(profiles,78,profiles[0].inventorySha256,true),null);
});
test("AP26 schema identity: arbitrary reviewed additive profile uses the same engine, not a special version",()=>{
  const r=JSON.parse(sourceRead(ULC_SCHEMA_REGISTRY_PATH)),base=readUlcSchemaCatalog()[27];
  const version=base.version+1,name="synthetic_future_table",slug="synthetic-future";
  const migrationPath="apps/ulc-linz/proposals/"+slug+"/migrations/0001_demo.sql";
  const contractPath="apps/ulc-linz/proposals/"+slug+"/compatibility.json";
  const migration="CREATE TABLE public."+name+" (id text PRIMARY KEY);";
  const c={automaticApply:false,requiresSeparateApproval:true,predecessorTableCount:base.tableCount,
    targetTableCount:base.tableCount+1,addedTables:[name],
    migration:{fromVersion:base.version,version,path:migrationPath,sha256:sha256(migration)}};
  const contract=JSON.stringify(c);
  const digest=inventoryDigest([...base.tables,name]);
  r.profiles.push({version,contractPath,contractSha256:sha256(contract),tableCount:c.targetTableCount,
    inventorySha256:digest,baseContract:"v27"});
  const overlay=new Map([[contractPath,contract],[migrationPath,migration]]);
  const read=path=>overlay.get(path)??sourceRead(path);
  const future=projectUlcSchemaCatalog(read,r,version)[version];
  assert.deepEqual(future.tables,[...base.tables,name].sort());
  assert.equal(matchUlcRuntimeInventoryProfile(ulcSchemaInventoryProfiles(r),future.tableCount,digest,true)?.version,version);
  // A registered compatibility candidate is NOT automatically the release inventory.
  assert.equal(projectUlcSchemaCatalog(read,r)[version],undefined);
  assert.equal(matchUlcRuntimeInventoryProfile(ulcSchemaInventoryProfiles(r),future.tableCount,digest,false),null);
  assert.equal(matchUlcRuntimeInventoryProfile(ulcSchemaInventoryProfiles(r),future.tableCount,inventoryDigest([...base.tables,"same_count_decoy"]),true),null);
  overlay.set(migrationPath,migration.replace(name,"drift"));
  assert.throws(()=>projectUlcSchemaCatalog(read,r,version),/digest mismatch/);
  overlay.set(migrationPath,migration);
  const bad=structuredClone(r);bad.profiles.at(-1).inventorySha256="a".repeat(64);
  assert.throws(()=>projectUlcSchemaCatalog(read,bad,version),/table identity differs/);
  assert.throws(()=>projectUlcSchemaCatalog(read,bad),/table identity differs/);
  const downgraded=structuredClone(r);downgraded.profiles.at(-1).baseContract="ap15";
  assert.throws(()=>ulcSchemaInventoryProfiles(downgraded),/Invalid or non-additive/);
  const duplicate=structuredClone(r);duplicate.profiles.at(-1).inventorySha256=r.profiles[1].inventorySha256;
  assert.throws(()=>ulcSchemaInventoryProfiles(duplicate),/Invalid or non-additive/);
});

test("AP26 schema identity: historical reads are bounded and the current registry is bound byte-for-byte",()=>{
  const accesses=[];
  const old=loadUlcSchemaCatalog(path=>{accesses.push(path);return sourceRead(path)},24);
  assert.deepEqual(Object.keys(old),["24"]);
  assert.ok(!accesses.some(path=>/ap14|ap15|athlete-module-access|schema-compatibility/.test(path)));
  assert.throws(()=>loadUlcSchemaCatalog(path=>path===ULC_SCHEMA_REGISTRY_PATH?
    Buffer.concat([sourceRead(path),Buffer.from(" ")]):sourceRead(path)),/digest mismatch/);
});

import {reviewedUlcInventoryIdentity} from "./ulc-linz-production-only-schema-catalog.mjs";
import {buildUlcTransitionPlan,assessUlcTransitionObservations,normalizeUlcTransitionInventory,ULC_TRANSITION_CHECKS,ULC_TRANSITION_INVENTORY_SQL} from "./ulc-linz-production-only-transition-evidence.mjs";
const transitionSha="1".repeat(40),transitionEnv="2".repeat(64),transitionProof="3".repeat(64);
const transitionTime="2026-09-10T12:00:00.000Z";
function transitionFixture(){
  const registry=JSON.parse(sourceRead(ULC_SCHEMA_REGISTRY_PATH));
  const plan=buildUlcTransitionPlan({read:sourceRead,registry,sourceSha:transitionSha,fromVersion:26,toVersion:27});
  const catalog=readUlcSchemaCatalog();
  const observations=ULC_TRANSITION_CHECKS.map(({id,phase})=>({
    checkId:id,phase,scope:"isolated-postgres",sourceSha:transitionSha,planSha256:plan.planSha256,
    environmentSha256:transitionEnv,runId:12,jobId:34,proofSha256:transitionProof,observedAt:transitionTime,status:"PASS",
    ...(["pre:inventory","post:inventory","restore:inventory"].includes(id)?{tables:[...catalog[phase==="pre"?26:27].tables]}:{})
  }));
  return {plan,observations,environmentSha256:transitionEnv,runId:12,jobId:34,now:Date.parse(transitionTime)};
}
test("AP26.4b transition binds pre/post to real reviewed source catalogue and migration",()=>{
  const f=transitionFixture(),catalog=readUlcSchemaCatalog();
  assert.equal(f.plan.preTables,78);
  assert.equal(f.plan.postTables,81);
  assert.equal(f.plan.preInventorySha256,inventoryDigest(catalog[26].tables));
  assert.equal(f.plan.postInventorySha256,inventoryDigest(catalog[27].tables));
  const contract=JSON.parse(sourceRead("apps/ulc-linz/proposals/athlete-module-access/compatibility.json"));
  assert.equal(f.plan.migrationSha256,contract.migration.sha256);
  const registry=JSON.parse(sourceRead(ULC_SCHEMA_REGISTRY_PATH));
  assert.throws(()=>buildUlcTransitionPlan({read:sourceRead,registry,sourceSha:transitionSha,fromVersion:26,toVersion:28}),/invalid source or transition/);
  assert.throws(()=>buildUlcTransitionPlan({read:sourceRead,registry,sourceSha:transitionSha,fromVersion:27,toVersion:28}),/unsupported modern transition/);
  assert.throws(()=>buildUlcTransitionPlan({read:path=>path===contract.migration.path?Buffer.from("wrong"):sourceRead(path),registry,sourceSha:transitionSha,fromVersion:26,toVersion:27}),/digest mismatch/);
});
test("AP26.4b arbitrary future additive profile uses the same transition plan",()=>{
  const registry=JSON.parse(sourceRead(ULC_SCHEMA_REGISTRY_PATH)),base=readUlcSchemaCatalog()[27];
  const version=base.version+1,table="synthetic_future_table";
  const contractPath="apps/ulc-linz/proposals/synthetic-future/compatibility.json",migrationPath="apps/ulc-linz/proposals/synthetic-future/migrations/0001_demo.sql";
  const migration="CREATE TABLE public."+table+" (id text PRIMARY KEY);";
  const contract=JSON.stringify({automaticApply:false,requiresSeparateApproval:true,predecessorTableCount:base.tableCount,
    targetTableCount:base.tableCount+1,addedTables:[table],migration:{fromVersion:base.version,version,path:migrationPath,sha256:sha256(migration)}});
  registry.profiles.push({version,contractPath,contractSha256:sha256(contract),tableCount:base.tableCount+1,
    inventorySha256:inventoryDigest([...base.tables,table]),baseContract:"v27"});
  const plan=buildUlcTransitionPlan({read:path=>path===contractPath?contract:path===migrationPath?migration:sourceRead(path),
    registry,sourceSha:transitionSha,fromVersion:base.version,toVersion:version});
  assert.equal(plan.preTables,base.tableCount);
  assert.equal(plan.postTables,base.tableCount+1);
  assert.equal(plan.migrationSha256,sha256(migration));
  assert.equal(registry.releaseInventoryVersion,27);
});
test("AP26.4b reported-complete isolated observations never authorize operations",()=>{
  const f=transitionFixture(),out=assessUlcTransitionObservations(f);
  assert.equal(out.status,"reported-complete");
  assert.equal(out.checks.length,ULC_TRANSITION_CHECKS.length);
  assert.ok(out.checks.every(c=>c.status==="reported-pass"));
  for(const key of ["evidenceAuthenticated","operationalAdmissionVerified","allowsRelease","allowsMigration","allowsRestorePromotion"])
    assert.equal(out[key],false,key);
  const rows=f.observations.find(r=>r.checkId==="post:inventory").tables.map(name=>({name}));
  assert.deepEqual(normalizeUlcTransitionInventory(rows),rows.map(r=>r.name));
  assert.throws(()=>normalizeUlcTransitionInventory([...rows,rows[0]]),/invalid catalogue inventory/);
  assert.throws(()=>normalizeUlcTransitionInventory([{name:"invalid space"}]),/invalid catalogue inventory/);
  assert.throws(()=>normalizeUlcTransitionInventory([{name:"x",extra:true}]),/invalid catalogue rows/);
  assert.match(ULC_TRANSITION_INVENTORY_SQL,/FROM pg_catalog.pg_tables/);
});
test("AP26.4b every required check fails closed when absent, skipped, duplicated or foreign",()=>{
  for(const {id} of ULC_TRANSITION_CHECKS){
    const fixture=transitionFixture();
    function check(observations,reason){
      const o=assessUlcTransitionObservations({...fixture,observations});
      assert.equal(o.status,"blocked",id);
      assert.equal(o.checks.find(c=>c.id===id).reason,reason,id);
      assert.equal(o.allowsRelease,false);
    }
    const row=fixture.observations.find(r=>r.checkId===id);
    check(fixture.observations.filter(r=>r.checkId!==id),"MISSING_CHECK");
    check([...fixture.observations,row],"DUPLICATE_CHECK");
    for(const status of ["FAIL","SKIP","PASS_WITH_WARNINGS"])
      check(fixture.observations.map(r=>r===row?{...r,status}:r),"CHECK_NOT_PASSED");
    for(const changed of [{sourceSha:"4".repeat(40)},{planSha256:"4".repeat(64)},{scope:"production"},
      {environmentSha256:"4".repeat(64)},{runId:99},{jobId:99},{proofSha256:"invalid"},{phase:"other"},
      {observedAt:"2026-09-11T12:00:00.000Z"},{observedAt:"2026-09-10"}]){
      check(fixture.observations.map(r=>r===row?{...r,...changed}:r),"INVALID_OR_FOREIGN_EVIDENCE");
    }
  }
});
test("AP26.4b names not just counts, restore parity and unknown IDs block",()=>{
  const f=transitionFixture();
  for(const id of ["pre:inventory","post:inventory","restore:inventory"]){
    const rows=f.observations.map(r=>r.checkId===id?{...r,tables:[...r.tables.slice(1),"same_count_decoy"]}:r);
    const out=assessUlcTransitionObservations({...f,observations:rows});
    assert.equal(out.checks.find(c=>c.id===id).reason,"INVENTORY_MISMATCH");
  }
  assert.equal(assessUlcTransitionObservations({...f,observations:[...f.observations,{checkId:"unreviewed"}]}).status,"blocked");
  assert.throws(()=>assessUlcTransitionObservations({...f,plan:{...f.plan,postTables:82}}),/invalid transition plan/);
  assert.throws(()=>assessUlcTransitionObservations({...f,now:NaN}),/invalid rehearsal binding or clock/);
});

test("AP26.4b K2 and transition share the reviewed inventory identity",()=>{
  const catalog=readUlcSchemaCatalog();
  for(const version of [26,27]){
    const identity=reviewedUlcInventoryIdentity(catalog,version);
    assert.equal(identity.inventorySha256,inventoryDigest(catalog[version].tables));
    for(const sql of [ulcK2OwnerSchemaSql("neondb"),ulcRestoreIntegritySql("neondb")])
      assert.ok(sql.includes(ULC_PUBLIC_TABLE_INVENTORY_SQL+"='"+identity.inventorySha256+"'"));
    assert.throws(()=>reviewedUlcInventoryIdentity({...catalog,[version]:{...catalog[version],tables:[...catalog[version].tables].reverse()}},version),/projected inventory differs/);
    assert.throws(()=>reviewedUlcInventoryIdentity({...catalog,[version]:{...catalog[version],tableCount:1}},version),/projected inventory differs/);
  }
  assert.throws(()=>reviewedUlcInventoryIdentity(catalog,28),/missing projected inventory/);
});
