import { globSync } from "node:fs";
import { sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL(".", import.meta.url));
// These fixtures retain their existing specialized workflow/DB bindings.
const SPECIAL = new Set([
  "test/athlete-v28-functional.postgres.e2e.test.ts",
  "test/athlete-v28-operational.postgres.e2e.test.ts",
  "test/registration-calendar.postgres.e2e.test.ts",
  "test/restored-production.postgres.e2e.test.ts",
  "test/restored-production-export.postgres.e2e.test.ts",
]);

export function selectPostgresTests(root = ROOT): string[] {
  const tests = globSync("test/**/*.postgres.e2e.test.ts", { cwd: root })
    .map(path => path.split(sep).join("/"))
    .filter(path => !SPECIAL.has(path))
    .sort();
  // Vitest interprets include entries as globs. Permit only literal, safe
  // repository-relative names so a test filename cannot change selection.
  if (!tests.length || tests.some(path => !/^test\/[A-Za-z0-9._/-]+$/.test(path))) {
    throw new Error("Missing or unsafe ULC PostgreSQL test selection");
  }
  return tests;
}
