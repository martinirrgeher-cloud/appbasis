// Copied into the isolated T15 runtime as test/t15-production-calendar-admission.test.ts.
// This must NOT be run against the intentionally unchanged original T11 source.
import { describe, expect, it } from "vitest";
import { protectedUlcProductionRuntimeOptions } from "../worker/production-protected";
import type { GeneratedPostgresApplicationRuntimeOptions } from "../worker/postgres";

const base = {
  connectionString: "postgresql://ulc_linz_application@example.test/neondb",
  securityLogConnectionString: "postgresql://security@example.test/neondb",
  baseURL: "https://appbasis-ulc-linz-production.martin-irrgeher.workers.dev",
  secret: "S".repeat(32),
} satisfies GeneratedPostgresApplicationRuntimeOptions;

describe("T15 live protected entrypoint: preserve only separately attested production calendar", () => {
  it("preserves the protected-production-v17 mode through the actual production entrypoint", () => {
    const input: GeneratedPostgresApplicationRuntimeOptions = {
      ...base,
      registrationCalendarActivation: "protected-production-v17",
    };
    const output = protectedUlcProductionRuntimeOptions(input);
    expect(output.registrationCalendarActivation).toBe("protected-production-v17");
    expect(output.trainingSessionWriteGuardMode).toBe("require-live-training-actor-transaction");
    expect(output.exerciseCatalogMediaStore).toBeNull();
    expect(output.exerciseCatalogRuntimeMode).toBe("standard-module-protected-production");
    expect(output.trainingBlockUsageMode).toBe("protected-production-verified-subject");
    expect(output.trainingDocumentationRuntimeMode).toBe("protected-production");
    expect(output.baseURL).toBe(base.baseURL);
    expect(output.connectionString).toBe(base.connectionString);
    expect(Object.isFrozen(output)).toBe(true);
    expect(input.registrationCalendarActivation).toBe("protected-production-v17");
  });

  it("still strips preview-only or missing calendar modes, including when other options present", () => {
    for (const activation of ["isolated-preview-v17", undefined] as const) {
      const output = protectedUlcProductionRuntimeOptions({
        ...base,
        ...(activation === undefined ? {} : { registrationCalendarActivation: activation }),
        trainingSessionWriteGuardMode: "require-live-athlete-transaction",
      });
      expect(output).not.toHaveProperty("registrationCalendarActivation");
      expect(output.trainingSessionWriteGuardMode).toBe("require-live-training-actor-transaction");
      expect(output.exerciseCatalogMediaStore).toBeNull();
      expect(Object.isFrozen(output)).toBe(true);
    }
  });
});
