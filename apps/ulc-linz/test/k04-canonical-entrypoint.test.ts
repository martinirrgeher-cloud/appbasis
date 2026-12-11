import { describe,expect,it } from "vitest";
import { protectedUlcProductionRuntimeOptions } from "../worker/production-protected";
import { protectedUlcCanonicalRuntimeOptions } from "../worker/canonical-protected";

describe("K04 canonical Stage/Production runtime admission",()=>{
  it("keeps Production runtime strict in the canonical JS and denies unknown targets", () => {
    const source = {
      connectionString: "postgresql://ulc_linz_application@prod.test/neondb",
      securityLogConnectionString: "postgresql://log@prod.test/neondb",
      baseURL: "https://appbasis-ulc-linz-production.martin-irrgeher.workers.dev",
      secret: "s".repeat(32),
      registrationCalendarActivation: "isolated-preview-v17" as const,
    };
    const candidate=protectedUlcCanonicalRuntimeOptions(source);
    expect(candidate).toMatchObject({
      exerciseOptionsProductionActivation:"t54-verified-protected-production",
      exerciseCatalogRuntimeMode:"standard-module-protected-production",
      trainingBlockUsageMode:"protected-production-verified-subject",
      trainingDocumentationRuntimeMode:"protected-production",
      trainingSessionWriteGuardMode:"require-live-training-actor-transaction",
    });
    const {exerciseOptionsProductionActivation: _k04Only,...original}=candidate;
    expect(original).toEqual(protectedUlcProductionRuntimeOptions(source));
    expect(candidate).not.toHaveProperty("exerciseOptionsPreviewActivation");
    expect(Object.isFrozen(candidate)).toBe(true);
    expect(() => protectedUlcCanonicalRuntimeOptions({
      ...source,baseURL:"https://other.example.test",
    })).toThrow(/Unreviewed canonical ULC runtime target/);
    expect(() => protectedUlcCanonicalRuntimeOptions({
      ...source,baseURL:"https://appbasis-ulc-linz.martin-irrgeher.workers.dev/",
    })).toThrow(/Unreviewed canonical ULC runtime target/);
  });

  it("uses exact protected 70-table T54 Stage admission, never Production admission", () => {
    const input={
      connectionString:"postgresql://appbasis_ulc_linz_preview_application@stage.test/appbasis_ulc_linz_preview",
      securityLogConnectionString:"postgresql://audit@stage.test/appbasis_ulc_linz_preview",
      baseURL:"https://appbasis-ulc-linz.martin-irrgeher.workers.dev",
      secret:"s".repeat(32),
      exerciseCatalogRuntimeMode:"legacy" as const,
      trainingSessionWriteGuardMode:"require-live-athlete-transaction" as const,
      registrationCalendarActivation:"isolated-preview-v17" as const,
      exerciseCatalogMediaStore:{put:()=>Promise.resolve(),get:()=>Promise.resolve(null),delete:()=>Promise.resolve()},
    };
    const stage=protectedUlcCanonicalRuntimeOptions(input);
    expect(stage).toMatchObject({
      baseURL:input.baseURL,
      connectionString:input.connectionString,
      securityLogConnectionString:input.securityLogConnectionString,
      secret:input.secret,
      exerciseCatalogRuntimeMode:"standard-module-protected-preview",
      exerciseOptionsPreviewActivation:"t54-verified-isolated-preview",
      trainingBlockUsageMode:"isolated-preview-verified-subject",
      trainingDocumentationRuntimeMode:"protected-stage",
      trainingSessionWriteGuardMode:"require-live-training-actor-transaction",
      exerciseCatalogMediaStore:null,
    });
    expect(stage).not.toHaveProperty("registrationCalendarActivation");
    expect(stage).not.toHaveProperty("exerciseOptionsProductionActivation");
    expect(Object.isFrozen(stage)).toBe(true);
    expect(input.exerciseCatalogRuntimeMode).toBe("legacy");
  });
});
