import { configDefaults, defineConfig } from "vitest/config";
import baseConfig from "./vitest.config.ts";
import { selectPostgresTests } from "./postgres-test-selection.ts";

// Ordinary PostgreSQL tests run on the isolated CI database. Missing DB
// credentials must not turn a required PostgreSQL run into a skipped PASS.
if (!process.env.DATABASE_URL?.trim()) {
  throw new Error("ULC PostgreSQL tests require a disposable DATABASE_URL");
}

export default defineConfig({
  ...baseConfig,
  test: {
    ...baseConfig.test,
    include: selectPostgresTests(),
    exclude: configDefaults.exclude,
    maxWorkers: 2,
    passWithNoTests: false,
  },
});
