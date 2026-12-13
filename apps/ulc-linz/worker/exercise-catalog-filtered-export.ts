/**
 * B40: a filtered catalog export is a read-only, scoped selection.
 * The browser may submit IDs of visible rows, but never authorizes or
 * supplies exercise content, organization IDs, favorites, or group records.
 */
import type { UlcExerciseCatalogOverview } from "./exercise-catalog-service";

export const ULC_FILTERED_EXPORT_MAX_ITEM_IDS = 5_000;
const MAX_REQUEST_BYTES = 256 * 1024;

export async function readUlcFilteredExportItemIds(
  request: Request,
): Promise<readonly string[] | null> {
  const contentType = (request.headers.get("content-type") ?? "")
    .split(";", 1)[0]!.trim().toLowerCase();
  if (contentType !== "application/json" || request.body === null) return null;

  const declaredLength = request.headers.get("content-length");
  if (declaredLength !== null &&
    (!/^\d+$/.test(declaredLength) || Number(declaredLength) > MAX_REQUEST_BYTES)) {
    return null;
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      total += part.value.byteLength;
      if (total > MAX_REQUEST_BYTES) {
        await reader.cancel();
        return null;
      }
      chunks.push(part.value);
    }
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  let payload: unknown;
  try {
    payload = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    return null;
  }
  if (payload === null || typeof payload !== "object" ||
    Array.isArray(payload) || Object.keys(payload).length !== 1 ||
    !Object.prototype.hasOwnProperty.call(payload, "itemIds")) return null;

  const itemIds = (payload as Record<string, unknown>).itemIds;
  if (!Array.isArray(itemIds) || itemIds.length > ULC_FILTERED_EXPORT_MAX_ITEM_IDS ||
    !itemIds.every(id =>
      typeof id === "string" && id.length > 0 && id.length <= 128 &&
      id === id.trim())) return null;
  if (new Set(itemIds).size !== itemIds.length) return null;
  return itemIds as readonly string[];
}

export function selectUlcFilteredExportCatalog(
  catalog: UlcExerciseCatalogOverview,
  itemIds: readonly string[],
): UlcExerciseCatalogOverview | null {
  const authorized = new Set(catalog.items.map(item => item.id));
  const selected = new Set(itemIds);
  // A stale or forged ID cannot cause the server to disclose other records.
  if (itemIds.some(id => !authorized.has(id))) return null;
  return { ...catalog, items: catalog.items.filter(item => selected.has(item.id)) };
}
