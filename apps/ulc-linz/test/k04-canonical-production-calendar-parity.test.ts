import { describe, expect, it } from "vitest";
import { protectedUlcCanonicalRuntimeOptions } from "../worker/canonical-protected";
import { protectedUlcProductionRuntimeOptions } from "../worker/production-protected";
import {
  isUlcG04ProtectedProductionOrigin,
  assertUlcG04ProductionCalendarReadiness,
} from "../worker/registration-calendar-activation";
import type { GeneratedPostgresApplicationRuntimeOptions } from "../worker/postgres";

const PRODUCTION="https://appbasis-ulc-linz-production.martin-irrgeher.workers.dev";
const STAGE="https://appbasis-ulc-linz.martin-irrgeher.workers.dev";
const base: GeneratedPostgresApplicationRuntimeOptions = {
  connectionString:"postgresql://ulc_linz_application@prod.test/neondb",
  securityLogConnectionString:"postgresql://audit@prod.test/neondb",
  baseURL:PRODUCTION,
  secret:"s".repeat(32),
};

describe("K04 single source must retain signed T15 production calendar independently of Stage",()=>{
  it("preserves only the production-specific v17 mode through BOTH protected entrypoints",()=>{
    const source={...base,registrationCalendarActivation:"protected-production-v17" as const};
    const expected=protectedUlcProductionRuntimeOptions(source);
    const canonical=protectedUlcCanonicalRuntimeOptions(source);
    // Historical T15 source is SHA-pinned in main. Only its separately
    // assembled, signed production release had the reviewed T15 override.
    // The new canonical adapter restores that mode without changing the
    // protected legacy file, preserving historical offline source checks.
    expect(expected).not.toHaveProperty("registrationCalendarActivation");
    expect(canonical.registrationCalendarActivation).toBe("protected-production-v17");
    expect(canonical.exerciseOptionsProductionActivation).toBe("t54-verified-protected-production");
    expect(canonical.trainingSessionWriteGuardMode).toBe("require-live-training-actor-transaction");
    expect(canonical.exerciseOptionsPreviewActivation).toBeUndefined();
    expect(canonical.exerciseCatalogMediaStore).toBeNull();
    expect(Object.isFrozen(canonical)).toBe(true);
    expect(source.registrationCalendarActivation).toBe("protected-production-v17");
  });

  it("does not activate production calendar when flag is missing or belongs to isolated Preview",()=>{
    for(const mode of [undefined,"isolated-preview-v17" as const]){
      const source={...base,...(mode?{registrationCalendarActivation:mode}:{})};
      const protectedProduction=protectedUlcProductionRuntimeOptions(source);
      const canonical=protectedUlcCanonicalRuntimeOptions(source);
      expect(protectedProduction).not.toHaveProperty("registrationCalendarActivation");
      expect(canonical).not.toHaveProperty("registrationCalendarActivation");
    }
    const previewInput={...base,baseURL:STAGE,
      registrationCalendarActivation:"protected-production-v17" as const};
    const stage=protectedUlcCanonicalRuntimeOptions(previewInput);
    expect(stage).not.toHaveProperty("registrationCalendarActivation");
    expect(stage.exerciseOptionsProductionActivation).toBeUndefined();
    expect(stage.exerciseOptionsPreviewActivation).toBe("t54-verified-isolated-preview");
  });

  it("requires the T15 exact production origin and four existing bindings, never Preview variables",()=>{
    const env={
      APPBASIS_BASE_URL:PRODUCTION,
      HYPERDRIVE:{},
      SECURITY_LOG_HYPERDRIVE:{},
      BETTER_AUTH_SECRET:"s".repeat(32),
    };
    expect(isUlcG04ProtectedProductionOrigin(PRODUCTION,env)).toBe(true);
    for(const candidate of [
      {...env,APPBASIS_BASE_URL:STAGE},
      {...env,APPBASIS_RUNTIME_ENVIRONMENT:"generated-preview-ulc-linz"},
      {...env,APPBASIS_GENERATED_APP_ID:"ulc-linz"},
      {...env,APPBASIS_REGISTRATION_CALENDAR_V17:"enabled"},
      {...env,HYPERDRIVE:null},
      {...env,SECURITY_LOG_HYPERDRIVE:null},
      {...env,BETTER_AUTH_SECRET:"short"},
    ])expect(isUlcG04ProtectedProductionOrigin(PRODUCTION,candidate)).toBe(false);
    expect(isUlcG04ProtectedProductionOrigin(STAGE,env)).toBe(false);
  });

  it("rejects a false readiness attestation rather than exposing the prod calendar",()=>{
    const ready={
      database_name:"neondb",principal_name:"ulc_linz_application",
      least_privilege_role:true,rule_table:true,exception_table:true,
      guard_function:true,guard_trigger:true,
      rule_read:true,rule_insert:true,rule_update:true,
      exception_read:true,exception_insert:true,exception_update:true,
    };
    expect(()=>assertUlcG04ProductionCalendarReadiness(ready)).not.toThrow();
    for(const [field,value] of [
      ["database_name","appbasis_ulc_linz_preview"],
      ["principal_name","appbasis_ulc_linz_preview_application"],
      ["guard_trigger",false],
      ["rule_update",false],
      ["exception_read",false],
    ] as const){
      expect(()=>assertUlcG04ProductionCalendarReadiness({...ready,[field]:value})).toThrow();
    }
  });
});
