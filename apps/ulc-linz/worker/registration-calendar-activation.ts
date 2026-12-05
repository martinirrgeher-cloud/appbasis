import type { UlcRegistrationCalendarSqlClient } from "./registration-calendar-postgres";

/**
 * Neither Preview nor protected Production calendar activation may silently
 * migrate schemas. The two environments have separate exact DB/role checks;
 * both require real scoped DML privileges and the active SQL write fence.
 */
export class UlcRegistrationCalendarActivationError extends Error {
  constructor() {
    super("G-04 calendar activation preflight failed.");
    this.name = "UlcRegistrationCalendarActivationError";
  }
}

export interface UlcCalendarReadiness {
  readonly database_name: string;
  readonly principal_name: string;
  readonly least_privilege_role: boolean;
  readonly rule_table: boolean;
  readonly exception_table: boolean;
  readonly guard_function: boolean;
  readonly guard_trigger: boolean;
  readonly rule_read: boolean;
  readonly rule_insert: boolean;
  readonly rule_update: boolean;
  readonly exception_read: boolean;
  readonly exception_insert: boolean;
  readonly exception_update: boolean;
}

export function assertUlcG04PreviewCalendarReadiness(value: unknown): asserts value is UlcCalendarReadiness {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new UlcRegistrationCalendarActivationError();
  }
  const row = value as Record<string, unknown>;
  const ready =
    row.database_name === "appbasis_ulc_linz_preview" &&
    typeof row.principal_name === "string" &&
    row.principal_name.length > 0 &&
    row.principal_name !== "appbasis_ulc_linz_preview_migration" &&
    row.least_privilege_role === true &&
    row.rule_table === true &&
    row.exception_table === true &&
    [
      "guard_function", "guard_trigger", "rule_read", "rule_insert",
      "rule_update", "exception_read", "exception_insert", "exception_update",
    ].every((field) => row[field] === true);
  if (!ready) throw new UlcRegistrationCalendarActivationError();
}

async function readUlcG04CalendarReadiness(
  sql: UlcRegistrationCalendarSqlClient,
): Promise<unknown> {
  const rows = await sql.unsafe(`
    SELECT
      current_database() AS database_name,
      current_user AS principal_name,
      EXISTS (
        SELECT 1 FROM pg_catalog.pg_roles r WHERE r.rolname = current_user
          AND r.rolcanlogin AND NOT r.rolsuper AND NOT r.rolcreatedb
          AND NOT r.rolcreaterole AND NOT r.rolreplication AND NOT r.rolbypassrls
      ) AS least_privilege_role,
      to_regclass('public.ulc_linz_registration_calendar_rule') IS NOT NULL AS rule_table,
      to_regclass('public.ulc_linz_registration_calendar_exception') IS NOT NULL AS exception_table,
      EXISTS (
        SELECT 1 FROM pg_catalog.pg_proc p
        JOIN pg_catalog.pg_namespace n ON p.pronamespace = n.oid
        WHERE n.nspname = 'public' AND p.proname = 'ulc_linz_registration_calendar_guard'
          AND p.prorettype = 'pg_catalog.trigger'::regtype
      ) AS guard_function,
      EXISTS (
        SELECT 1 FROM pg_catalog.pg_trigger t
        JOIN pg_catalog.pg_class c ON t.tgrelid = c.oid
        JOIN pg_catalog.pg_namespace n ON c.relnamespace = n.oid
        JOIN pg_catalog.pg_proc p ON t.tgfoid = p.oid
        JOIN pg_catalog.pg_namespace fn ON p.pronamespace = fn.oid
        WHERE n.nspname = 'public'
          AND fn.nspname = 'public'
          AND p.proname = 'ulc_linz_registration_calendar_guard'
          AND c.relname = 'ulc_linz_training_registration'
          AND t.tgname = 'ulc_linz_registration_calendar_guard_trg'
          AND t.tgenabled = 'O' AND NOT t.tgisinternal
      ) AS guard_trigger,
      has_table_privilege(current_user,
        to_regclass('public.ulc_linz_registration_calendar_rule'), 'SELECT') AS rule_read,
      has_table_privilege(current_user,
        to_regclass('public.ulc_linz_registration_calendar_rule'), 'INSERT') AS rule_insert,
      has_table_privilege(current_user,
        to_regclass('public.ulc_linz_registration_calendar_rule'), 'UPDATE') AS rule_update,
      has_table_privilege(current_user,
        to_regclass('public.ulc_linz_registration_calendar_exception'), 'SELECT') AS exception_read,
      has_table_privilege(current_user,
        to_regclass('public.ulc_linz_registration_calendar_exception'), 'INSERT') AS exception_insert,
      has_table_privilege(current_user,
        to_regclass('public.ulc_linz_registration_calendar_exception'), 'UPDATE') AS exception_update
  `);
  if (rows.length !== 1) throw new UlcRegistrationCalendarActivationError();
  return rows[0];
}

/** Preserve the separately verified Preview-specific identity requirement. */
export async function verifyUlcG04PreviewCalendarReadiness(
  sql: UlcRegistrationCalendarSqlClient,
): Promise<void> {
  assertUlcG04PreviewCalendarReadiness(await readUlcG04CalendarReadiness(sql));
}

/** Exact protected-production DB identity, no owner, migration, or backup role. */
export function assertUlcG04ProductionCalendarReadiness(
  value: unknown,
): asserts value is UlcCalendarReadiness {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new UlcRegistrationCalendarActivationError();
  }
  const row = value as Record<string, unknown>;
  if (
    row.database_name !== "neondb" ||
    row.principal_name !== "ulc_linz_application" ||
    row.least_privilege_role !== true ||
    row.rule_table !== true ||
    row.exception_table !== true ||
    ![
      "guard_function", "guard_trigger", "rule_read", "rule_insert",
      "rule_update", "exception_read", "exception_insert", "exception_update",
    ].every(field => row[field] === true)
  ) {
    throw new UlcRegistrationCalendarActivationError();
  }
}

/** App role and active SQL trigger must pass before ANY calendar service is exposed. */
export async function verifyUlcG04ProductionCalendarReadiness(
  sql: UlcRegistrationCalendarSqlClient,
): Promise<void> {
  assertUlcG04ProductionCalendarReadiness(await readUlcG04CalendarReadiness(sql));
}

/**
 * The published production pilot uses exactly four existing bindings.
 * This opt-in is confined to its already verified workers.dev origin; the
 * database identity/trigger proof is separate and mandatory at runtime.
 * It cannot be activated by an arbitrary Preview flag or another Worker.
 */
export function isUlcG04ProtectedProductionOrigin(
  baseURL: string,
  env: unknown,
): boolean {
  if (env === null || typeof env !== "object" || Array.isArray(env)) return false;
  const vars = env as Record<string, unknown>;
  return baseURL === "https://appbasis-ulc-linz-production.martin-irrgeher.workers.dev" &&
    vars.APPBASIS_BASE_URL === baseURL &&
    vars.HYPERDRIVE !== null && typeof vars.HYPERDRIVE === "object" &&
    !Array.isArray(vars.HYPERDRIVE) &&
    vars.SECURITY_LOG_HYPERDRIVE !== null &&
    typeof vars.SECURITY_LOG_HYPERDRIVE === "object" &&
    !Array.isArray(vars.SECURITY_LOG_HYPERDRIVE) &&
    typeof vars.BETTER_AUTH_SECRET === "string" && vars.BETTER_AUTH_SECRET.length >= 32 &&
    vars.APPBASIS_RUNTIME_ENVIRONMENT === undefined &&
    vars.APPBASIS_GENERATED_APP_ID === undefined &&
    vars.APPBASIS_REGISTRATION_CALENDAR_V17 === undefined;
}
