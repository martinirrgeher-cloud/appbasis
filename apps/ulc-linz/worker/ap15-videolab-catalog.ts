/** AP15: create-only proposals and administrator decisions on the current catalog.
 * This module never writes an old catalog revision or a measurement. The caller
 * must persist the result and its review event in one revision-checked transaction.
 */
import {
  parseVideoLabCatalog, VideoLabValidationError,
  type VideoLabCatalog, type VideoLabCatalogDraft, type VideoLabDiscipline,
  type VideoLabDistanceSchema, type VideoLabSchema,
} from "./videolab-postgres";

export type Ap15VideoKind = "discipline" | "interval" | "distance";
type VideoItem = VideoLabDiscipline | VideoLabDistanceSchema | VideoLabSchema;
type ReviewAction =
  | { action: "confirm" | "reject"; id: string; kind: Ap15VideoKind }
  | { action: "rename"; id: string; kind: Ap15VideoKind; name: string }
  | { action: "merge"; id: string; kind: Ap15VideoKind; targetId: string };

export class Ap15CatalogConflict extends Error {
  constructor(public readonly code: string) { super(code); }
}

function obj(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new VideoLabValidationError("INVALID_AP15_PAYLOAD");
  return value as Record<string, unknown>;
}
function exact(x: Record<string, unknown>, keys: readonly string[]): void {
  if (Object.keys(x).sort().join("|") !== [...keys].sort().join("|"))
    throw new VideoLabValidationError("INVALID_AP15_FIELDS");
}
function itemArray(draft: VideoLabCatalogDraft, kind: Ap15VideoKind): VideoItem[] {
  switch (kind) {
    case "discipline": return draft.disciplines;
    case "interval": return draft.schemas;
    case "distance": return draft.distanceSchemas ?? (draft.distanceSchemas = []);
  }
}
function kindOf(raw: unknown): Ap15VideoKind {
  if (raw !== "discipline" && raw !== "interval" && raw !== "distance")
    throw new VideoLabValidationError("INVALID_AP15_KIND");
  return raw;
}
function itemId(raw: unknown): string {
  if (typeof raw !== "string" || !/^[a-zA-Z0-9_-]{1,120}$/.test(raw))
    throw new VideoLabValidationError("INVALID_AP15_ITEM_ID");
  return raw;
}
function nameOf(raw: unknown): string {
  if (typeof raw !== "string" || raw.length < 1 || raw.length > 100 ||
      raw.trim() !== raw || /[\u0000-\u001f\u007f]/.test(raw))
    throw new VideoLabValidationError("INVALID_AP15_NAME");
  return raw;
}
function hasSameSet(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every(x => b.includes(x));
}
function requireActiveDisciplineIds(value: unknown, draft: VideoLabCatalogDraft): string[] {
  if (!Array.isArray(value) || value.length > 250 ||
      value.some(x => typeof x !== "string" || !draft.disciplines.some(d => d.id === x && d.active)) ||
      new Set(value).size !== value.length)
    throw new VideoLabValidationError("INVALID_AP15_DISCIPLINES");
  return [...value] as string[];
}

export function proposeAp15VideoItem(
  current: VideoLabCatalog, raw: unknown, generatedId: string,
): { kind: Ap15VideoKind; id: string; draft: VideoLabCatalogDraft } {
  const x = obj(raw), kind = kindOf(x.kind), id = itemId(generatedId);
  exact(x, kind === "discipline" ? ["kind","name"] :
    kind === "interval" ? ["kind","name","disciplineIds","labels"] : ["kind","name","disciplineIds"]);
  const draft = parseVideoLabCatalog(current);
  const items = itemArray(draft, kind);
  const item = { id, name: nameOf(x.name), active: true };
  if (kind === "discipline") items.push(item);
  else {
    const disciplineIds = requireActiveDisciplineIds(x.disciplineIds, draft);
    if (kind === "interval") {
      if (!Array.isArray(x.labels) || x.labels.some(label => typeof label !== "string"))
        throw new VideoLabValidationError("INVALID_AP15_LABELS");
      items.push({ ...item, disciplineIds, labels: [...x.labels] } as VideoLabSchema);
    } else items.push({ ...item, disciplineIds } as VideoLabDistanceSchema);
  }
  return { kind, id, draft: parseVideoLabCatalog(draft) };
}

export function parseAp15VideoDecision(raw: unknown): ReviewAction {
  const x = obj(raw), kind = kindOf(x.kind), id = itemId(x.id);
  if (x.action === "confirm" || x.action === "reject") {
    exact(x, ["action","kind","id"]);
    return { action: x.action, kind, id };
  }
  if (x.action === "rename") {
    exact(x, ["action","kind","id","name"]);
    return { action: "rename", kind, id, name: nameOf(x.name) };
  }
  if (x.action === "merge") {
    exact(x, ["action","kind","id","targetId"]);
    return { action: "merge", kind, id, targetId: itemId(x.targetId) };
  }
  throw new VideoLabValidationError("INVALID_AP15_ACTION");
}

/** Output contains only a new current draft. Historical revision rows are immutable.
 * Confirm does not require a new catalog revision. Reject and merge only retire
 * the source entry; they preserve its ID and all historical meaning.
 */
export function decideAp15VideoItem(
  current: VideoLabCatalog, raw: unknown,
): { draft: VideoLabCatalogDraft; changed: boolean; targetId?: string } {
  const decision = parseAp15VideoDecision(raw), draft = parseVideoLabCatalog(current);
  const items = itemArray(draft, decision.kind);
  const item = items.find(x => x.id === decision.id);
  if (!item || !item.active) throw new Ap15CatalogConflict("AP15_SOURCE_NOT_ACTIVE");
  if (decision.action === "confirm") return { draft, changed: false };
  if (decision.action === "rename") {
    item.name = decision.name;
    return { draft: parseVideoLabCatalog(draft), changed: true };
  }
  if (decision.action === "reject") {
    item.active = false;
    return { draft: parseVideoLabCatalog(draft), changed: true };
  }
  if (decision.action !== "merge") throw new VideoLabValidationError("INVALID_AP15_ACTION");
  const target = items.find(x => x.id === decision.targetId && x.active);
  if (!target || target.id === item.id) throw new Ap15CatalogConflict("AP15_INVALID_MERGE_TARGET");
  if (decision.kind !== "discipline") {
    const a = item as VideoLabDistanceSchema, b = target as VideoLabDistanceSchema;
    if (!hasSameSet(a.disciplineIds,b.disciplineIds))
      throw new Ap15CatalogConflict("AP15_INCOMPATIBLE_SCHEMA");
    if (decision.kind === "interval" &&
        JSON.stringify((a as VideoLabSchema).labels) !== JSON.stringify((b as VideoLabSchema).labels))
      throw new Ap15CatalogConflict("AP15_INCOMPATIBLE_SCHEMA");
  } else {
    // Migrate only current catalog associations; immutable prior revision rows
    // and the stored IDs/name/marks of every previous measurement stay intact.
    for (const schema of [...draft.schemas, ...(draft.distanceSchemas ?? [])]) {
      if (schema.active && schema.disciplineIds.includes(item.id))
        schema.disciplineIds = [...new Set(schema.disciplineIds.map(id => id === item.id ? target.id : id))];
    }
  }
  item.active = false;
  return { draft: parseVideoLabCatalog(draft), changed: true, targetId: target.id };
}
