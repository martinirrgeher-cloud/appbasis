import { describe, expect, it, vi } from "vitest";
import {
  assertUlcG04PreviewCalendarReadiness,
  assertUlcG04ProductionCalendarReadiness,
  isUlcG04ProtectedProductionOrigin,
  UlcRegistrationCalendarActivationError,
  verifyUlcG04PreviewCalendarReadiness,
  verifyUlcG04ProductionCalendarReadiness,
} from "../worker/registration-calendar-activation";
import type { UlcRegistrationCalendarSqlClient } from "../worker/registration-calendar-postgres";

const ready = {
  database_name: "appbasis_ulc_linz_preview",
  principal_name: "appbasis_ulc_linz_preview_application",
  least_privilege_role: true,
  rule_table: true,
  exception_table: true,
  guard_function: true,
  guard_trigger: true,
  rule_read: true,
  rule_insert: true,
  rule_update: true,
  exception_read: true,
  exception_insert: true,
  exception_update: true,
};

describe("G-04.2c isolated Preview calendar runtime attestation", () => {
  it("recognizes only a fully privileged v17 Preview schema and enabled trigger", () => {
    expect(() => assertUlcG04PreviewCalendarReadiness(ready)).not.toThrow();
    const rejected = [
      { ...ready, database_name: "production" },
      { ...ready, principal_name: "appbasis_ulc_linz_preview_migration" },
      { ...ready, least_privilege_role: false },
      { ...ready, rule_table: false },
      { ...ready, exception_table: false },
      { ...ready, guard_function: false },
      { ...ready, guard_trigger: false },
      { ...ready, rule_read: false },
      { ...ready, rule_insert: false },
      { ...ready, rule_update: false },
      { ...ready, exception_read: false },
      { ...ready, exception_insert: false },
      { ...ready, exception_update: false },
    ];
    for (const state of rejected) {
      expect(() => assertUlcG04PreviewCalendarReadiness(state))
        .toThrow(UlcRegistrationCalendarActivationError);
    }
    for (const invalid of [null, {}, [], true]) {
      expect(() => assertUlcG04PreviewCalendarReadiness(invalid))
        .toThrow(UlcRegistrationCalendarActivationError);
    }
  });

  it("interrogates the live SQL connection, not caller-provided UI flags", async () => {
    const unsafe = vi.fn(async (sql: string) => {
      expect(sql).toContain("current_database()");
      expect(sql).toContain("current_user");
      expect(sql).toContain("ulc_linz_registration_calendar_guard_trg");
      expect(sql).toContain("has_table_privilege");
      expect(sql).toContain("NOT r.rolsuper");
      expect(sql).toContain("t.tgfoid = p.oid");
      return [ready];
    });
    await expect(verifyUlcG04PreviewCalendarReadiness({
      unsafe,
    } as UlcRegistrationCalendarSqlClient)).resolves.toBeUndefined();
    expect(unsafe).toHaveBeenCalledTimes(1);
    unsafe.mockResolvedValueOnce([{ ...ready, guard_trigger: false }]);
    await expect(verifyUlcG04PreviewCalendarReadiness({
      unsafe,
    } as UlcRegistrationCalendarSqlClient))
      .rejects.toBeInstanceOf(UlcRegistrationCalendarActivationError);
    unsafe.mockResolvedValueOnce([]);
    await expect(verifyUlcG04PreviewCalendarReadiness({
      unsafe,
    } as UlcRegistrationCalendarSqlClient))
      .rejects.toBeInstanceOf(UlcRegistrationCalendarActivationError);
  });
});


describe("G-04 protected production calendar security admission (separate from Preview)", () => {
  const productionReady = {
    ...ready,
    database_name: "neondb",
    principal_name: "ulc_linz_application",
  };
  const expectedOrigin = "https://appbasis-ulc-linz-production.martin-irrgeher.workers.dev";
  const existingBindings = {
    APPBASIS_BASE_URL: expectedOrigin,
    HYPERDRIVE: { connectionString: "postgresql://masked" },
    SECURITY_LOG_HYPERDRIVE: { connectionString: "postgresql://masked2" },
    BETTER_AUTH_SECRET: "x".repeat(32),
  };

  it("accepts only the active production DB with EXACT least-privilege app role and SQL fence", () => {
    expect(() => assertUlcG04ProductionCalendarReadiness(productionReady)).not.toThrow();
    for (const invalid of [
      { ...productionReady, database_name: "appbasis_ulc_linz_preview" },
      { ...productionReady, database_name: "neondb_backup" },
      { ...productionReady, principal_name: "neondb_owner" },
      { ...productionReady, principal_name: "ulc_linz_backup" },
      { ...productionReady, principal_name: "appbasis_ulc_linz_preview_application" },
      { ...productionReady, principal_name: "ulc_linz_security_log_ingest" },
      ...[
        "least_privilege_role", "rule_table", "exception_table",
        "guard_function", "guard_trigger", "rule_read", "rule_insert",
        "rule_update", "exception_read", "exception_insert", "exception_update",
      ].map(field => ({ ...productionReady, [field]: false })),
      { ...productionReady, guard_trigger: "O" },
      null, {}, [], true,
    ]) {
      expect(() => assertUlcG04ProductionCalendarReadiness(invalid))
        .toThrow(UlcRegistrationCalendarActivationError);
    }
    expect(() => assertUlcG04PreviewCalendarReadiness(productionReady))
      .toThrow(UlcRegistrationCalendarActivationError);
    expect(() => assertUlcG04ProductionCalendarReadiness(ready))
      .toThrow(UlcRegistrationCalendarActivationError);
  });

  it("reads actual DB identity/role/privileges before ever exposing production calendar", async () => {
    const unsafe = vi.fn(async (sql: string) => {
      expect(sql).toContain("current_database()");
      expect(sql).toContain("current_user");
      expect(sql).toContain("ulc_linz_registration_calendar_guard_trg");
      expect(sql).toContain("has_table_privilege");
      expect(sql).toContain("t.tgfoid = p.oid");
      return [productionReady];
    });
    const sql = { unsafe } as UlcRegistrationCalendarSqlClient;
    await expect(verifyUlcG04ProductionCalendarReadiness(sql)).resolves.toBeUndefined();
    unsafe.mockResolvedValueOnce([{ ...productionReady, guard_trigger: false }]);
    await expect(verifyUlcG04ProductionCalendarReadiness(sql))
      .rejects.toBeInstanceOf(UlcRegistrationCalendarActivationError);
    unsafe.mockResolvedValueOnce([{ ...productionReady, principal_name: "neondb_owner" }]);
    await expect(verifyUlcG04ProductionCalendarReadiness(sql))
      .rejects.toBeInstanceOf(UlcRegistrationCalendarActivationError);
    unsafe.mockResolvedValueOnce([]);
    await expect(verifyUlcG04ProductionCalendarReadiness(sql))
      .rejects.toBeInstanceOf(UlcRegistrationCalendarActivationError);
    expect(unsafe).toHaveBeenCalledTimes(4);
  });

  it("only exact existing production worker-origin and original four bindings select the mode", () => {
    expect(isUlcG04ProtectedProductionOrigin(expectedOrigin, existingBindings)).toBe(true);
    for(const origin of [
      "https://appbasis-ulc-linz-production.example.com",
      "https://appbasis-ulc-linz-preview.martin-irrgeher.workers.dev",
      "https://other.martin-irrgeher.workers.dev",
      "http://appbasis-ulc-linz-production.martin-irrgeher.workers.dev",
      "https://appbasis-ulc-linz-production.martin-irrgeher.workers.dev.evil",
      expectedOrigin+"/other",
    ]) {
      expect(isUlcG04ProtectedProductionOrigin(origin, existingBindings)).toBe(false);
    }
    for (const invalid of [
      { ...existingBindings, APPBASIS_RUNTIME_ENVIRONMENT: "generated-preview-ulc-linz" },
      { ...existingBindings, APPBASIS_GENERATED_APP_ID: "ulc-linz" },
      { ...existingBindings, APPBASIS_REGISTRATION_CALENDAR_V17: "enabled" },
      null, [], "yes", {},
    ]) {
      expect(isUlcG04ProtectedProductionOrigin(expectedOrigin, invalid)).toBe(false);
    }
  });
});
