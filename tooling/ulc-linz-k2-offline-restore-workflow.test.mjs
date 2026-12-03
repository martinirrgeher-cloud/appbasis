import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import test from "node:test";

import { assertUlcBackupKey } from "./ulc-linz-k2-backup-plan.mjs";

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
  assert.match(step("Verify source key, encryption tools and recovery safety contract"),
    /ulc-linz-k2-backup-plan\.mjs key "\$CLEAN_BACKUP_KEY"/);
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
  assert.match(restore, /postgres:18-alpine@sha256:/);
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

test("pasted leading/trailing tabs and spaces are removed before the strict key validator", () => {
  const verifier = step("Verify source key, encryption tools and recovery safety contract");
  const shellLine = String.raw`CLEAN_BACKUP_KEY="$(printf '%s' "$BACKUP_KEY" | sed -e 's/^[[:blank:]]*//' -e 's/[[:blank:]]*$//')"`;
  assert.ok(verifier.includes(shellLine), "only outer ASCII blanks may be normalized");
  assert.match(verifier, /ulc-linz-k2-backup-plan\.mjs key "\$CLEAN_BACKUP_KEY"/);
  assert.match(verifier, /printf 'BACKUP_KEY=%s\\n' "\$CLEAN_BACKUP_KEY" >> "\$GITHUB_ENV"/);
  const normalize = (raw) => execFileSync("bash", ["-c",
    `printf '%s' "$BACKUP_KEY" | sed -e 's/^[[:blank:]]*//' -e 's/[[:blank:]]*$//'`],
    { encoding: "utf8", env: { ...process.env, BACKUP_KEY: raw } });
  for (const raw of ["\t" + key, " \t" + key + "\t ", key]) {
    const cleaned = normalize(raw);
    assert.equal(cleaned, key);
    assert.equal(assertUlcBackupKey(cleaned, "neondb"), key);
  }
  for (const raw of [
    "\t" + key.replace("/neondb/", "/another/") + "\t",
    key.replace("/daily/", "/weekly/"),
    key.replace("/daily/", "/daily/ \t"),
    key.slice(0, -4) + "\nunsafe",
  ]) {
    assert.throws(() => assertUlcBackupKey(normalize(raw), "neondb"));
  }
});
