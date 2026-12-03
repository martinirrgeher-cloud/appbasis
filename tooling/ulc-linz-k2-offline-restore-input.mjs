import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { assertUlcBackupKey } from "./ulc-linz-k2-backup-plan.mjs";

/**
 * GitHub manual text inputs sometimes contain surrounding whitespace copied
 * from a table or code block. Remove only ASCII boundary whitespace and keep
 * the existing exact ULC backup key/date/database validator authoritative.
 *
 * In particular, interior whitespace, Unicode lookalikes, alternate database
 * names, archive suffixes and invalid calendar days must remain rejected.
 */
export function normalizeUlcOfflineRestoreBackupKey(value, databaseName) {
  if (typeof value !== "string") {
    throw new Error("ULC offline restore requires an exact daily backup key.");
  }
  const normalized = value.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, "");
  return assertUlcBackupKey(normalized, databaseName);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const key = normalizeUlcOfflineRestoreBackupKey(
      process.env.BACKUP_KEY,
      process.env.APPBASIS_ULC_EXPECTED_DATABASE_NAME,
    );
    process.stdout.write(key + "\n");
  } catch {
    // Do not echo any rejected operator input (it may contain control chars).
    console.error("ULC offline restore backup key must use the exact approved daily scope.");
    process.exitCode = 1;
  }
}
