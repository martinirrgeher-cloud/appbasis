/** Preserve the public U14 API; the canonical access path is shared. */
import {
  createUlcLinzYouthModuleAccessService,
  type UlcLinzYouthModuleAccessScope,
  type UlcLinzYouthModuleAccessService,
  type UlcLinzYouthModuleAccessSqlClient,
} from "./youth-module-access";

export type UlcLinzU14AccessSqlClient = UlcLinzYouthModuleAccessSqlClient;
export type UlcLinzU14AccessScope = UlcLinzYouthModuleAccessScope;
export type UlcLinzU14AccessService = UlcLinzYouthModuleAccessService;

export function createUlcLinzU14AccessService(
  dependencies: Parameters<typeof createUlcLinzYouthModuleAccessService>[1],
): UlcLinzU14AccessService {
  return createUlcLinzYouthModuleAccessService("u14", dependencies);
}
