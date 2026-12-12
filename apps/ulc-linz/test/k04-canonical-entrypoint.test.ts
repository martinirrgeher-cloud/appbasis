import { describe,expect,it } from "vitest";
import { protectedUlcProductionRuntimeOptions } from "../worker/production-protected";
import { createCanonicalUlcWorker,protectedUlcCanonicalRuntimeOptions } from "../worker/canonical-protected";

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
    expect(candidate).not.toHaveProperty("registrationCalendarActivation");
    expect(Object.isFrozen(candidate)).toBe(true);
    expect(() => protectedUlcCanonicalRuntimeOptions({
      ...source,baseURL:"https://other.example.test",
    })).toThrow(/Unreviewed canonical ULC runtime target/);
    expect(() => protectedUlcCanonicalRuntimeOptions({
      ...source,baseURL:"https://appbasis-ulc-linz.martin-irrgeher.workers.dev/",
    })).toThrow(/Unreviewed canonical ULC runtime target/);
  });

  it("canonical live canary cannot succeed on wrong target, absent SHA or unsafe HTTP method", async()=>{
    const worker=createCanonicalUlcWorker();
    const origin="https://appbasis-ulc-linz.martin-irrgeher.workers.dev";
    const path="/api/health/canonical-build";
    const env={
      APPBASIS_BASE_URL:origin,APPBASIS_BUILD_SHA:"a".repeat(40),
    };
    const good=await worker.fetch(new Request(origin+path),env);
    expect(good.status).toBe(200);
    expect(good.headers.get("cache-control")).toBe("no-store");
    expect(await good.json()).toEqual({
      kind:"ulc-linz-k04-canonical",gitSha:"a".repeat(40),
    });
    const denyMethod=await worker.fetch(new Request(origin+path,{method:"POST"}),env);
    expect(denyMethod.status).toBe(405);
    for(const altered of [
      {...env,APPBASIS_BASE_URL:"https://another.invalid"},
      {...env,APPBASIS_BUILD_SHA:"not-a-sha"},
      {...env,APPBASIS_BUILD_SHA:undefined},
      {},
    ]) {
      const bad=await worker.fetch(new Request(origin+path),altered);
      expect(bad.status).toBe(503);
      expect((await bad.json()).error.code).toBe("CANONICAL_BUILD_NOT_CONFIGURED");
    }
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
      registrationCalendarActivation:"isolated-preview-v17",
      trainingBlockUsageMode:"isolated-preview-verified-subject",
      trainingDocumentationRuntimeMode:"protected-stage",
      trainingSessionWriteGuardMode:"require-live-training-actor-transaction",
      exerciseCatalogMediaStore:null,
    });
    // Restore only the existing explicit v17 Preview opt-in; NEVER invent it.
    // The protected Stage T19 marker stays disabled until separate operator GO.
    const {registrationCalendarActivation: _stageCalendar, ...withoutCalendarInput}=input;
    const noCalendar=protectedUlcCanonicalRuntimeOptions(withoutCalendarInput);
    expect(noCalendar).not.toHaveProperty("registrationCalendarActivation");
    expect(noCalendar.exerciseOptionsPreviewActivation)
      .toBe("t54-verified-isolated-preview");
    expect(stage).not.toHaveProperty("exerciseOptionsProductionActivation");
    expect(Object.isFrozen(stage)).toBe(true);
    expect(input.exerciseCatalogRuntimeMode).toBe("legacy");
  });
});
