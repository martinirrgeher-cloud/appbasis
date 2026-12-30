import { configDefaults, defineConfig } from "vitest/config";
import baseConfig from "./vitest.config.ts";

// Ordinary PostgreSQL tests run on the isolated CI database. Missing DB
// credentials must not turn a required PostgreSQL run into a skipped PASS.
if (!process.env.DATABASE_URL?.trim()) {
  throw new Error("ULC PostgreSQL tests require a disposable DATABASE_URL");
}

export default defineConfig({
  ...baseConfig,
  test: {
    ...baseConfig.test,
    include: ["test/**/*.postgres.e2e.test.ts"],
    exclude: [
      ...configDefaults.exclude,
      // Dedicated V28 K2 rehearsal with separately bound fixture databases.
      "test/athlete-v28-functional.postgres.e2e.test.ts",
      "test/athlete-v28-operational.postgres.e2e.test.ts",
      // Explicit G-04 fixture run, serial in the existing CI workflow.
      "test/registration-calendar.postgres.e2e.test.ts",
      // Dedicated restore evidence only; never in the generic PG lane.
      "test/restored-production.postgres.e2e.test.ts",
      "test/restored-production-export.postgres.e2e.test.ts",
    ],
    maxWorkers: 2,
    passWithNoTests: false,
  },
});
