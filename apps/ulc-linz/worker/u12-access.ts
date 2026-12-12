/** Preserve the public U12 API; the canonical access path is shared. */
import {
  createUlcLinzYouthModuleAccessService,
  type UlcLinzYouthModuleAccessScope,
  type UlcLinzYouthModuleAccessService,
  type UlcLinzYouthModuleAccessSqlClient,
} from "./youth-module-access";

export type UlcLinzU12AccessSqlClient = UlcLinzYouthModuleAccessSqlClient;
export type UlcLinzU12AccessScope = UlcLinzYouthModuleAccessScope;
export type UlcLinzU12AccessService = UlcLinzYouthModuleAccessService;

export function createUlcLinzU12AccessService(
  dependencies: Parameters<typeof createUlcLinzYouthModuleAccessService>[1],
): UlcLinzU12AccessService {
  return createUlcLinzYouthModuleAccessService("u12", dependencies);
}
