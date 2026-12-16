/** File-local exercise references never masquerade as persisted IDs. */
export type UlcImportSimilarityRef =
  | { readonly kind: "existing"; readonly id: string }
  | { readonly kind: "new"; readonly recordKey: string };

export interface UlcImportSimilaritySource {
  readonly recordKey: string;
  readonly rowNumber: number;
  readonly name: string;
  readonly similarNames: readonly string[];
}

export interface UlcImportSimilarityCatalogItem {
  readonly id: string;
  readonly name: string;
  readonly similarExerciseIds: readonly string[];
}

export interface UlcImportSimilarityIssue {
  readonly level: "error" | "warning";
  readonly code: "AMBIGUOUS_NAME" | "DUPLICATE_EXERCISE_NAME" | "UNKNOWN_SIMILAR_EXERCISE" |
    "AMBIGUOUS_SIMILAR_EXERCISE" | "SELF_SIMILARITY" | "DUPLICATE_SIMILAR_EXERCISE";
  readonly message: string;
  readonly sheet: "Übungen";
  readonly row: number;
  readonly field: "Name" | "Ähnliche Übung";
}

export interface UlcImportSimilarityPlanRow {
  readonly source: UlcImportSimilarityRef | null;
  readonly targets: readonly UlcImportSimilarityRef[];
  readonly issues: readonly UlcImportSimilarityIssue[];
}

export function normalizeUlcImportExerciseName(value: string): string {
  return value.normalize("NFKC").replace(/\s+/gu, " ").trim().toLocaleLowerCase("de");
}

function refKey(ref: UlcImportSimilarityRef): string {
  return ref.kind === "existing" ? `existing:${ref.id}` : `new:${ref.recordKey}`;
}

function indexNames<T extends { readonly name: string }>(values: readonly T[]): Map<string, T[]> {
  const index = new Map<string, T[]>();
  for (const value of values) {
    const key = normalizeUlcImportExerciseName(value.name);
    const matches = index.get(key) ?? [];
    matches.push(value);
    index.set(key, matches);
  }
  return index;
}

/** Resolve all names before writing anything, then build the symmetric union.
 * Existing edges are never removed by an empty cell or a partial export.
 * A caller must reject any error before applying the plan. */
export function planUlcImportSimilarities(
  rows: readonly UlcImportSimilaritySource[],
  catalog: readonly UlcImportSimilarityCatalogItem[],
): ReadonlyMap<string, UlcImportSimilarityPlanRow> {
  const rowsByName = indexNames(rows);
  const catalogByName = indexNames(catalog);
  const catalogById = new Map(catalog.map(item => [item.id, item] as const));
  const sourceRefs = new Map<string, UlcImportSimilarityRef>();
  const issues = new Map<string, UlcImportSimilarityIssue[]>();
  const graph = new Map<string, Map<string, UlcImportSimilarityRef>>();
  const existingRef = (id: string): UlcImportSimilarityRef => ({ kind: "existing", id });
  function report(row: UlcImportSimilaritySource, level: UlcImportSimilarityIssue["level"],
    code: UlcImportSimilarityIssue["code"], message: string,
    field: UlcImportSimilarityIssue["field"] = "Ähnliche Übung"): void {
    const list = issues.get(row.recordKey) ?? [];
    list.push({ level, code, message, sheet: "Übungen", row: row.rowNumber, field });
    issues.set(row.recordKey, list);
  }
  function link(left: UlcImportSimilarityRef, right: UlcImportSimilarityRef): void {
    for (const [a, b] of [[left, right], [right, left]] as const) {
      const neighbors = graph.get(refKey(a)) ?? new Map<string, UlcImportSimilarityRef>();
      neighbors.set(refKey(b), b);
      graph.set(refKey(a), neighbors);
    }
  }
  for (const row of rows) {
    const key = normalizeUlcImportExerciseName(row.name);
    if ((rowsByName.get(key)?.length ?? 0) !== 1) {
      report(row, "error", "DUPLICATE_EXERCISE_NAME", `Übungsname '${row.name}' kommt in der Datei mehrfach vor.`, "Name");
      continue;
    }
    const matches = catalogByName.get(key) ?? [];
    if (matches.length > 1) {
      report(row, "error", "AMBIGUOUS_NAME", `Übungsname '${row.name}' ist im Katalog nicht eindeutig.`, "Name");
      continue;
    }
    sourceRefs.set(row.recordKey, matches.length === 1
      ? existingRef(matches[0]!.id) : { kind: "new", recordKey: row.recordKey });
  }
  for (const item of catalog) {
    for (const target of item.similarExerciseIds) {
      if (target !== item.id && catalogById.has(target)) link(existingRef(item.id), existingRef(target));
    }
  }
  for (const row of rows) {
    const source = sourceRefs.get(row.recordKey);
    if (!source) continue;
    if (source.kind === "existing") {
      const item = catalogById.get(source.id)!;
      if (item.similarExerciseIds.some(id => !catalogById.has(id))) {
        report(row, "error", "UNKNOWN_SIMILAR_EXERCISE", "Eine bestehende Verknüpfung ist im aktuellen Katalog nicht verfügbar.");
      }
    }
    const seen = new Set<string>();
    for (const name of row.similarNames) {
      const key = normalizeUlcImportExerciseName(name);
      if (!key) continue;
      const fileMatches = rowsByName.get(key) ?? [];
      const storedMatches = catalogByName.get(key) ?? [];
      if (fileMatches.length > 1 || storedMatches.length > 1) {
        report(row, "error", "AMBIGUOUS_SIMILAR_EXERCISE", `Ähnliche Übung '${name}' ist nicht eindeutig.`);
        continue;
      }
      const target = fileMatches.length === 1 ? sourceRefs.get(fileMatches[0]!.recordKey)
        : storedMatches.length === 1 ? existingRef(storedMatches[0]!.id) : undefined;
      if (!target) {
        report(row, "error", "UNKNOWN_SIMILAR_EXERCISE", `Ähnliche Übung '${name}' wurde weder in der Datei noch im Katalog gefunden.`);
        continue;
      }
      if (refKey(source) === refKey(target)) {
        report(row, "error", "SELF_SIMILARITY", `Übung '${row.name}' kann nicht mit sich selbst verknüpft werden.`);
        continue;
      }
      if (seen.has(refKey(target))) {
        report(row, "warning", "DUPLICATE_SIMILAR_EXERCISE", `Ähnliche Übung '${name}' wird nur einmal verknüpft.`);
        continue;
      }
      seen.add(refKey(target));
      link(source, target);
    }
  }
  return new Map(rows.map(row => {
    const source = sourceRefs.get(row.recordKey) ?? null;
    const targets = source ? [...(graph.get(refKey(source))?.values() ?? [])]
      .sort((a,b) => refKey(a).localeCompare(refKey(b))) : [];
    return [row.recordKey, { source, targets, issues: issues.get(row.recordKey) ?? [] }] as const;
  }));
}
