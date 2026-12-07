import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import test from "node:test";

import { assertUlcBackupKey, ulcReleaseBackupPlan } from "./ulc-linz-k2-backup-plan.mjs";
import { normalizeUlcOfflineRestoreBackupKey } from "./ulc-linz-k2-offline-restore-input.mjs";

const workflow = readFileSync(
  new URL("../.github/workflows/ulc-linz-k2-offline-restore.yml", import.meta.url),
  "utf8",
);

function step(name) {
  const part = workflow.split("      - name: " + name + "\n")[1]?.split("\n      - name: ")[0];
  assert.ok(part, "Missing safeguarded step: " + name);
  return part;
}

const key = "appbasis/ulc-linz/pilot/db/neondb/daily/2026-12-03.tar.aesgcm";

test("K2 offline restore has one explicit main-only entrypoint and uses proven ULC backup environment", () => {
  assert.match(workflow, /^name: ULC Linz K2/m);
  assert.match(workflow, /^on:\n  workflow_dispatch:/m);
  assert.doesNotMatch(workflow, /^  (?:push|pull_request|schedule|workflow_run):/m);
  assert.match(workflow, /permissions:\n  contents: read/);
  assert.match(workflow, /environment: ulc-linz-k2-backup/);
  assert.match(workflow, /group: ulc-linz-k2-pilot-backup/);
  assert.match(workflow, /cancel-in-progress: false/);
  assert.match(workflow, /if: github.ref == 'refs\/heads\/main'/);
  const authorization = step("Require exact explicit operator confirmation and immutable main");
  assert.match(authorization, /GITHUB_RUN_ATTEMPT" = 1/);
  assert.match(authorization, /GITHUB_EVENT_NAME" = workflow_dispatch/);
  assert.match(authorization, /CONFIRMATION" = VERIFY-ULC-OFFLINE-RESTORE/);
  assert.match(authorization, /APPBASIS_ULC_EXPECTED_DATABASE_NAME" = neondb/);
  assert.match(authorization, /APPBASIS_ULC_R2_JURISDICTION" = eu/);
});

test("only fixed scoped ULC daily archive keys are accepted", () => {
  assert.equal(assertUlcBackupKey(key, "neondb"), key);
  for (const unsafe of [
    key.replace("/neondb/", "/another/"),
    key.replace("/daily/", "/weekly/"),
    key.replace("ulc-linz", "different-app"),
    key.replace(".tar.aesgcm", ".sql"),
    key.replace("2026-12-03", "2026-02-30"),
  ]) assert.throws(() => assertUlcBackupKey(unsafe, "neondb"));
  const check = step("Verify source key, encryption tools and recovery safety contract");
  assert.match(check, /ulc-linz-k2-offline-restore-input\.mjs/);
  assert.match(check, /ulc-linz-k2-backup-plan\.mjs key "\$NORMALIZED_BACKUP_KEY"/);
  assert.match(check, /printf 'BACKUP_KEY=%s\\n' "\$NORMALIZED_BACKUP_KEY" >> "\$GITHUB_ENV"/);
  assert.doesNotMatch(check, /APPBASIS_ULC_SOURCE_DATABASE_URL|neondb_owner/);
});

test("Release V2: offline recovery accepts immutable release key and verifies only ISO date + source SHA",()=>{
  const sha="c660c50da5632fb3de3983b467b489239f50b74b";
  const release=ulcReleaseBackupPlan(new Date("2026-12-07T21:59:30.000Z"),"neondb",sha,"47915445578");
  assert.equal(normalizeUlcOfflineRestoreBackupKey(release.key,"neondb"),release.key);
  const manifest={schemaVersion:1,appId:"ulc-linz",backupKind:"daily",
    objectKey:release.key,sourceGitSha:sha,
    createdAt:"2026-12-07T21:59:30.000Z",dumpFile:"database.pgdump"};
  const source=step("Authenticate encrypted archive and check exact ULC backup manifest");
  assert.ok(source.includes('BASENAME="$(basename "$BACKUP_KEY")"'));
  assert.ok(source.includes('DAY="
  const storage = step("Validate EU bucket and authenticated encryption key (read-only)");
  assert.match(storage, /ulc-linz-k2-backup-plan\.mjs bucket/);
  assert.match(storage, /APPBASIS_ULC_R2_BACKUP_ACCESS_KEY_ID/);
  assert.match(storage, /parseM4BackupEncryptionKey/);
  assert.match(storage, /aws s3api head-bucket/);
  const read = step("Read exact immutable backup and verify provider checksum");
  assert.match(read, /aws s3api head-object/);
  assert.match(read, /aws s3api get-object/);
  assert.match(read, /sha256sum/);
  assert.match(read, /Metadata\.appbasisapp == "ulc-linz"/);
  assert.match(read, /Metadata\.sourcecommit/);
  assert.match(read, /Metadata\.sha256/);
  assert.match(read, /ContentLength/);
});

test("decrypt only a strictly whitelisted authenticated archive and matching manifest", () => {
  const stepText = step("Authenticate encrypted archive and check exact ULC backup manifest");
  assert.match(stepText, /decryptM4BackupFile/);
  assert.match(stepText, /printf 'database\.pgdump\\nmanifest\.json\\n'/);
  assert.match(stepText, /cmp -s "\$WORK\/expected-entries\.txt" "\$WORK\/actual-entries\.txt"/);
  assert.match(stepText, /--no-same-owner --no-same-permissions/);
  assert.match(stepText, /sourceGitSha==\$commit/);
  assert.match(stepText, /objectKey==\$key/);
  assert.match(stepText, /backupKind=="daily"/);
  assert.match(stepText, /test -s "\$WORK\/database\.pgdump"/);
});

test("the ONLY actual pg_restore is inside a disposable, unnetworked and read-only-rootfs PG18 container", () => {
  const restore = step("Restore actual ULC dump in network-disabled disposable PostgreSQL 18");
  assert.match(restore, /docker run --rm --network none --read-only/);
  assert.match(restore, /--tmpfs \/tmp:rw,nosuid,nodev/);
  assert.match(restore, /--pids-limit 256 --memory 2g --cpus 2/);
  assert.match(restore, /--user postgres -i/);
  const image = restore.match(/postgres:18\.\d+-alpine@sha256:[a-f0-9]{64}/)?.[0];
  assert.ok(image, "restore must use a pinned PostgreSQL 18 minor release");
  const ci = readFileSync(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8");
  assert.ok(ci.includes(`image: ${image}\n`), "CI must exercise the same restore image");
  assert.match(restore, /< "\$WORK\/database\.pgdump"/);
  assert.match(restore, /initdb -D "\$PGDATA"/);
  assert.match(restore, /pg_ctl -D "\$PGDATA"/);
  assert.match(restore, /pg_restore --single-transaction --no-owner --no-acl --exit-on-error/);
  assert.match(restore, /--dbname=ulc_k2_recovered/);
  assert.match(restore, /ULC_REQUIRED_SCHEMA_SQL/);
  assert.match(restore, /ULC_RESTORE_INTEGRITY_SQL/);
  assert.match(restore, /ulc_linz_operations\.club_admin_recovery_audit/);
  assert.doesNotMatch(restore, /--publish|--network host|--network bridge|--volume|--mount/);
  assert.doesNotMatch(restore, /NEON_API_KEY|APPBASIS_ULC_SOURCE_DATABASE_URL|APPBASIS_ULC_RESTORE_DATABASE_URL/);
});

test("workflow has no external data-mutation path, secret exposure or persistent artifact", () => {
  assert.doesNotMatch(workflow, /(?:aws s3api (?:put|delete)-object|wrangler versions deploy|neon branches promote|pg_restore.*APPBASIS_ULC_RESTORE_DATABASE_URL|actions\/upload-artifact|pg_dump --dbname)/);
  assert.doesNotMatch(workflow, /secrets\.APPBASIS_ULC_RESTORE_DATABASE_URL|NEON_API_KEY/);
  assert.doesNotMatch(workflow, /echo "\$APPBASIS_ULC_BACKUP_ENCRYPTION_KEY"|cat "\$WORK\/database\.pgdump"/);
  const cleanup = step("Destroy transient confidential backup files");
  assert.match(cleanup, /if: always\(\) && steps\.backup\.outputs\.workspace != ''/);
  assert.match(cleanup, /rm -rf -- "\$WORK"/);
});

test("manual backup key whitespace is normalized only at ASCII boundaries", () => {
  const clean = normalizeUlcOfflineRestoreBackupKey(key, "neondb");
  assert.equal(clean, key);
  for (const raw of ["\t" + key, " " + key + "\r\n", "\t  " + key + " \n\t"]) {
    assert.equal(normalizeUlcOfflineRestoreBackupKey(raw, "neondb"), key);
  }
  for (const raw of [
    key.replace("/daily/", "/daily/ "),
    key.replace("/daily/", "/daily/\t"),
    key.replace("/neondb/", "/otherdb/"),
    key.replace("2026-12-03", "2026-02-30"),
    "appbasis/ulc-linz/pilot/db/neondb/daily/2026-12-03.sql",
    "\u200b" + key,
    key + "\u200b",
    "\nMALICIOUS_ENV=yes\n" + key + "\nTRAILING=bad",
  ]) {
    assert.throws(() => normalizeUlcOfflineRestoreBackupKey(raw, "neondb"));
  }
  assert.throws(() => normalizeUlcOfflineRestoreBackupKey(42, "neondb"));
  assert.throws(() => normalizeUlcOfflineRestoreBackupKey(key, "anotherdb"));
});

test("offline restore does not receive live Neon source URL or request Neon credentials", () => {
  assert.doesNotMatch(workflow, /secrets\.APPBASIS_ULC_SOURCE_DATABASE_URL/);
  assert.doesNotMatch(workflow, /ulc-linz-k2-backup-plan\.mjs source/);
});
+'{BASENAME:0:10}"'));
  assert.ok(source.includes('test "
  const storage = step("Validate EU bucket and authenticated encryption key (read-only)");
  assert.match(storage, /ulc-linz-k2-backup-plan\.mjs bucket/);
  assert.match(storage, /APPBASIS_ULC_R2_BACKUP_ACCESS_KEY_ID/);
  assert.match(storage, /parseM4BackupEncryptionKey/);
  assert.match(storage, /aws s3api head-bucket/);
  const read = step("Read exact immutable backup and verify provider checksum");
  assert.match(read, /aws s3api head-object/);
  assert.match(read, /aws s3api get-object/);
  assert.match(read, /sha256sum/);
  assert.match(read, /Metadata\.appbasisapp == "ulc-linz"/);
  assert.match(read, /Metadata\.sourcecommit/);
  assert.match(read, /Metadata\.sha256/);
  assert.match(read, /ContentLength/);
});

test("decrypt only a strictly whitelisted authenticated archive and matching manifest", () => {
  const stepText = step("Authenticate encrypted archive and check exact ULC backup manifest");
  assert.match(stepText, /decryptM4BackupFile/);
  assert.match(stepText, /printf 'database\.pgdump\\nmanifest\.json\\n'/);
  assert.match(stepText, /cmp -s "\$WORK\/expected-entries\.txt" "\$WORK\/actual-entries\.txt"/);
  assert.match(stepText, /--no-same-owner --no-same-permissions/);
  assert.match(stepText, /sourceGitSha==\$commit/);
  assert.match(stepText, /objectKey==\$key/);
  assert.match(stepText, /backupKind=="daily"/);
  assert.match(stepText, /test -s "\$WORK\/database\.pgdump"/);
});

test("the ONLY actual pg_restore is inside a disposable, unnetworked and read-only-rootfs PG18 container", () => {
  const restore = step("Restore actual ULC dump in network-disabled disposable PostgreSQL 18");
  assert.match(restore, /docker run --rm --network none --read-only/);
  assert.match(restore, /--tmpfs \/tmp:rw,nosuid,nodev/);
  assert.match(restore, /--pids-limit 256 --memory 2g --cpus 2/);
  assert.match(restore, /--user postgres -i/);
  const image = restore.match(/postgres:18\.\d+-alpine@sha256:[a-f0-9]{64}/)?.[0];
  assert.ok(image, "restore must use a pinned PostgreSQL 18 minor release");
  const ci = readFileSync(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8");
  assert.ok(ci.includes(`image: ${image}\n`), "CI must exercise the same restore image");
  assert.match(restore, /< "\$WORK\/database\.pgdump"/);
  assert.match(restore, /initdb -D "\$PGDATA"/);
  assert.match(restore, /pg_ctl -D "\$PGDATA"/);
  assert.match(restore, /pg_restore --single-transaction --no-owner --no-acl --exit-on-error/);
  assert.match(restore, /--dbname=ulc_k2_recovered/);
  assert.match(restore, /ULC_REQUIRED_SCHEMA_SQL/);
  assert.match(restore, /ULC_RESTORE_INTEGRITY_SQL/);
  assert.match(restore, /ulc_linz_operations\.club_admin_recovery_audit/);
  assert.doesNotMatch(restore, /--publish|--network host|--network bridge|--volume|--mount/);
  assert.doesNotMatch(restore, /NEON_API_KEY|APPBASIS_ULC_SOURCE_DATABASE_URL|APPBASIS_ULC_RESTORE_DATABASE_URL/);
});

test("workflow has no external data-mutation path, secret exposure or persistent artifact", () => {
  assert.doesNotMatch(workflow, /(?:aws s3api (?:put|delete)-object|wrangler versions deploy|neon branches promote|pg_restore.*APPBASIS_ULC_RESTORE_DATABASE_URL|actions\/upload-artifact|pg_dump --dbname)/);
  assert.doesNotMatch(workflow, /secrets\.APPBASIS_ULC_RESTORE_DATABASE_URL|NEON_API_KEY/);
  assert.doesNotMatch(workflow, /echo "\$APPBASIS_ULC_BACKUP_ENCRYPTION_KEY"|cat "\$WORK\/database\.pgdump"/);
  const cleanup = step("Destroy transient confidential backup files");
  assert.match(cleanup, /if: always\(\) && steps\.backup\.outputs\.workspace != ''/);
  assert.match(cleanup, /rm -rf -- "\$WORK"/);
});

test("manual backup key whitespace is normalized only at ASCII boundaries", () => {
  const clean = normalizeUlcOfflineRestoreBackupKey(key, "neondb");
  assert.equal(clean, key);
  for (const raw of ["\t" + key, " " + key + "\r\n", "\t  " + key + " \n\t"]) {
    assert.equal(normalizeUlcOfflineRestoreBackupKey(raw, "neondb"), key);
  }
  for (const raw of [
    key.replace("/daily/", "/daily/ "),
    key.replace("/daily/", "/daily/\t"),
    key.replace("/neondb/", "/otherdb/"),
    key.replace("2026-12-03", "2026-02-30"),
    "appbasis/ulc-linz/pilot/db/neondb/daily/2026-12-03.sql",
    "\u200b" + key,
    key + "\u200b",
    "\nMALICIOUS_ENV=yes\n" + key + "\nTRAILING=bad",
  ]) {
    assert.throws(() => normalizeUlcOfflineRestoreBackupKey(raw, "neondb"));
  }
  assert.throws(() => normalizeUlcOfflineRestoreBackupKey(42, "neondb"));
  assert.throws(() => normalizeUlcOfflineRestoreBackupKey(key, "anotherdb"));
});

test("offline restore does not receive live Neon source URL or request Neon credentials", () => {
  assert.doesNotMatch(workflow, /secrets\.APPBASIS_ULC_SOURCE_DATABASE_URL/);
  assert.doesNotMatch(workflow, /ulc-linz-k2-backup-plan\.mjs source/);
});
+'{BASH_REMATCH[1]}" = "$COMMIT"'));
  assert.ok(!source.includes('DAY="$(basename "$BACKUP_KEY" .tar.aesgcm)"'));
  const start=source.indexOf('BASENAME="$(basename "$BACKUP_KEY")"');
  const end=source.indexOf('jq -e --arg key "$BACKUP_KEY"',start);
  assert.ok(start>=0&&end>start,"must derive date and source SHA before signed manifest check");
  const assignment='COMMIT="$(jq -er \'.Metadata.sourcecommit\' "$WORK/object.json")"';
  let bash=source.slice(start,end);
  assert.equal(bash.split(assignment).length-1,1);
  bash=bash.replace(assignment,'COMMIT="$EXPECTED_COMMIT"');
  bash="set -euo pipefail\n"+bash+"\nprintf '%s' \"$DAY\"\n";
  const run=(backupKey,commit)=>spawnSync("bash",["-ceu",bash],{
    env:{...process.env,BACKUP_KEY:backupKey,EXPECTED_COMMIT:commit},encoding:"utf8"
  });
  const result=run(release.key,sha);
  assert.equal(result.status,0,result.stderr);
  assert.equal(result.stdout,"2026-12-07");
  assert.equal(manifest.createdAt.startsWith(result.stdout),true);
  assert.equal(manifest.sourceGitSha,sha);
  assert.equal(run(key,sha).status,0,"original daily format must remain restorable");
  assert.equal(run(release.key,"a".repeat(40)).status,1,
    "release filename and signed source metadata must match");
});

test("read-only provider steps use exactly the backup credentials with checked encryption", () => {
  const storage = step("Validate EU bucket and authenticated encryption key (read-only)");
  assert.match(storage, /ulc-linz-k2-backup-plan\.mjs bucket/);
  assert.match(storage, /APPBASIS_ULC_R2_BACKUP_ACCESS_KEY_ID/);
  assert.match(storage, /parseM4BackupEncryptionKey/);
  assert.match(storage, /aws s3api head-bucket/);
  const read = step("Read exact immutable backup and verify provider checksum");
  assert.match(read, /aws s3api head-object/);
  assert.match(read, /aws s3api get-object/);
  assert.match(read, /sha256sum/);
  assert.match(read, /Metadata\.appbasisapp == "ulc-linz"/);
  assert.match(read, /Metadata\.sourcecommit/);
  assert.match(read, /Metadata\.sha256/);
  assert.match(read, /ContentLength/);
});

test("decrypt only a strictly whitelisted authenticated archive and matching manifest", () => {
  const stepText = step("Authenticate encrypted archive and check exact ULC backup manifest");
  assert.match(stepText, /decryptM4BackupFile/);
  assert.match(stepText, /printf 'database\.pgdump\\nmanifest\.json\\n'/);
  assert.match(stepText, /cmp -s "\$WORK\/expected-entries\.txt" "\$WORK\/actual-entries\.txt"/);
  assert.match(stepText, /--no-same-owner --no-same-permissions/);
  assert.match(stepText, /sourceGitSha==\$commit/);
  assert.match(stepText, /objectKey==\$key/);
  assert.match(stepText, /backupKind=="daily"/);
  assert.match(stepText, /test -s "\$WORK\/database\.pgdump"/);
});

test("the ONLY actual pg_restore is inside a disposable, unnetworked and read-only-rootfs PG18 container", () => {
  const restore = step("Restore actual ULC dump in network-disabled disposable PostgreSQL 18");
  assert.match(restore, /docker run --rm --network none --read-only/);
  assert.match(restore, /--tmpfs \/tmp:rw,nosuid,nodev/);
  assert.match(restore, /--pids-limit 256 --memory 2g --cpus 2/);
  assert.match(restore, /--user postgres -i/);
  const image = restore.match(/postgres:18\.\d+-alpine@sha256:[a-f0-9]{64}/)?.[0];
  assert.ok(image, "restore must use a pinned PostgreSQL 18 minor release");
  const ci = readFileSync(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8");
  assert.ok(ci.includes(`image: ${image}\n`), "CI must exercise the same restore image");
  assert.match(restore, /< "\$WORK\/database\.pgdump"/);
  assert.match(restore, /initdb -D "\$PGDATA"/);
  assert.match(restore, /pg_ctl -D "\$PGDATA"/);
  assert.match(restore, /pg_restore --single-transaction --no-owner --no-acl --exit-on-error/);
  assert.match(restore, /--dbname=ulc_k2_recovered/);
  assert.match(restore, /ULC_REQUIRED_SCHEMA_SQL/);
  assert.match(restore, /ULC_RESTORE_INTEGRITY_SQL/);
  assert.match(restore, /ulc_linz_operations\.club_admin_recovery_audit/);
  assert.doesNotMatch(restore, /--publish|--network host|--network bridge|--volume|--mount/);
  assert.doesNotMatch(restore, /NEON_API_KEY|APPBASIS_ULC_SOURCE_DATABASE_URL|APPBASIS_ULC_RESTORE_DATABASE_URL/);
});

test("workflow has no external data-mutation path, secret exposure or persistent artifact", () => {
  assert.doesNotMatch(workflow, /(?:aws s3api (?:put|delete)-object|wrangler versions deploy|neon branches promote|pg_restore.*APPBASIS_ULC_RESTORE_DATABASE_URL|actions\/upload-artifact|pg_dump --dbname)/);
  assert.doesNotMatch(workflow, /secrets\.APPBASIS_ULC_RESTORE_DATABASE_URL|NEON_API_KEY/);
  assert.doesNotMatch(workflow, /echo "\$APPBASIS_ULC_BACKUP_ENCRYPTION_KEY"|cat "\$WORK\/database\.pgdump"/);
  const cleanup = step("Destroy transient confidential backup files");
  assert.match(cleanup, /if: always\(\) && steps\.backup\.outputs\.workspace != ''/);
  assert.match(cleanup, /rm -rf -- "\$WORK"/);
});

test("manual backup key whitespace is normalized only at ASCII boundaries", () => {
  const clean = normalizeUlcOfflineRestoreBackupKey(key, "neondb");
  assert.equal(clean, key);
  for (const raw of ["\t" + key, " " + key + "\r\n", "\t  " + key + " \n\t"]) {
    assert.equal(normalizeUlcOfflineRestoreBackupKey(raw, "neondb"), key);
  }
  for (const raw of [
    key.replace("/daily/", "/daily/ "),
    key.replace("/daily/", "/daily/\t"),
    key.replace("/neondb/", "/otherdb/"),
    key.replace("2026-12-03", "2026-02-30"),
    "appbasis/ulc-linz/pilot/db/neondb/daily/2026-12-03.sql",
    "\u200b" + key,
    key + "\u200b",
    "\nMALICIOUS_ENV=yes\n" + key + "\nTRAILING=bad",
  ]) {
    assert.throws(() => normalizeUlcOfflineRestoreBackupKey(raw, "neondb"));
  }
  assert.throws(() => normalizeUlcOfflineRestoreBackupKey(42, "neondb"));
  assert.throws(() => normalizeUlcOfflineRestoreBackupKey(key, "anotherdb"));
});

test("offline restore does not receive live Neon source URL or request Neon credentials", () => {
  assert.doesNotMatch(workflow, /secrets\.APPBASIS_ULC_SOURCE_DATABASE_URL/);
  assert.doesNotMatch(workflow, /ulc-linz-k2-backup-plan\.mjs source/);
});
