import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// Static reference evidence across ALL Git-tracked text sources, not just
// the files imported by Vitest. This is intentionally read-only.
const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const AUDIT_PATH = "apps/ulc-linz/test/exercise-catalog-callgraph-audit.test.ts";
const TEXT_EXTENSION = /\.(?:[cm]?[jt]sx?|ya?ml|jsonc?|md|txt|sh|ps1|cmd|toml)$/i;
const SYMBOLS = Object.freeze([
  "PostgresUlcExerciseCatalogRepository",
  "QuiescedUlcExerciseCatalogRepository",
  "UlcExerciseCatalogWriteQuiescedError",
  "createUlcExerciseCatalogRuntimeRepository",
  "legacy-read-writes-blocked",
  "standard-module-protected-production",
  "standard-module-protected-preview",
  "createExerciseCatalogRuntimePreviewWorker",
  "production-exercise-catalog-standard",
  "preview-exercise-catalog-quiesced",
  "exerciseCategoryLabel",
  "readOrganizationSnapshot",
  "listItemsWithFavorites",
  "findItemByIdWithFavorite",
]);

function source(path: string): string {
  return readFileSync(join(ROOT, path), "utf8");
}

function trackedFiles(): readonly string[] {
  return execFileSync("git", ["ls-files", "-z"], {
    cwd: ROOT,
    maxBuffer: 8 * 1024 * 1024,
  })
    .toString("utf8")
    .split("\0")
    .filter((name) => name.length > 0 && TEXT_EXTENSION.test(name))
    .sort();
}

type SourceKind =
  | "runtime"
  | "module"
  | "test"
  | "workflow"
  | "tooling"
  | "documentation"
  | "other";

function kind(path: string): SourceKind {
  if (path.includes("/test/") || /\.test\.[cm]?[jt]sx?$/.test(path)) {
    return "test";
  }
  if (path.startsWith(".github/workflows/")) return "workflow";
  if (path.startsWith("tooling/")) return "tooling";
  if (path.startsWith("docs/") || path.endsWith(".md")) {
    return "documentation";
  }
  if (path.startsWith("apps/ulc-linz/worker/")) return "runtime";
  if (path.startsWith("modules/exercise-catalog/src/")) return "module";
  return "other";
}

interface Reference {
  path: string;
  kind: SourceKind;
  lines: readonly number[];
  count: number;
}

function referenceLedger(files: readonly string[]) {
  const ledger = new Map<string, Reference[]>();
  for (const symbol of SYMBOLS) ledger.set(symbol, []);
  for (const path of files) {
    // The test itself contains the searched strings; excluding it avoids
    // counting evidence instrumentation as a product reference.
    if (path === AUDIT_PATH) continue;
    const lines = source(path).split("\n");
    for (const symbol of SYMBOLS) {
      const firstLines: number[] = [];
      let count = 0;
      for (let index = 0; index < lines.length; index += 1) {
        const occurrences = lines[index]!.split(symbol).length - 1;
        if (occurrences === 0) continue;
        count += occurrences;
        if (firstLines.length < 6) firstLines.push(index + 1);
      }
      if (count > 0) {
        ledger.get(symbol)!.push({
          path,
          kind: kind(path),
          lines: firstLines,
          count,
        });
      }
    }
  }
  return ledger;
}

describe("B14.2 full-repository catalog call-path and legacy-retirement audit", () => {
  it("pins the production, generic, and isolated preview call chains", () => {
    const production = source("apps/ulc-linz/worker/production-protected.ts");
    expect(production).toContain(
      'exerciseCatalogRuntimeMode: "standard-module-protected-production"',
    );
    expect(production).toContain("createGeneratedPostgresApplicationRuntime(");
    expect(production).not.toContain('exerciseCatalogRuntimeMode: "legacy"');

    const generic = source("apps/ulc-linz/worker/postgres.ts");
    expect(generic).toContain('mode: options.exerciseCatalogRuntimeMode ?? "legacy"');
    expect(generic).toContain("createUlcExerciseCatalogRuntimeRepository({");

    const factory = source("apps/ulc-linz/worker/exercise-catalog-runtime.ts");
    expect(factory).toContain('if (mode === "legacy")');
    expect(factory).toContain("new PostgresUlcExerciseCatalogRepository(sql)");
    expect(factory).toContain('if (mode === "legacy-read-writes-blocked")');
    expect(factory).toContain("new QuiescedUlcExerciseCatalogRepository(");
    expect(factory).toContain('mode === "standard-module-protected-production"');
    expect(factory).toContain("new PostgresExerciseCatalogRepository(sql, {");
    expect(factory).toContain('favoriteFenceMode: "require-catalog-erasure-marker"');

    const preview = source(
      "apps/ulc-linz/worker/preview-exercise-catalog-quiesced.ts",
    );
    expect(preview).toContain('"legacy-read-writes-blocked"');
    const standardPreview = source(
      "apps/ulc-linz/worker/preview-exercise-catalog-standard.ts",
    );
    expect(standardPreview).toContain('"standard-module"');

    const oldProd = source(
      "apps/ulc-linz/worker/production-exercise-catalog-standard.ts",
    );
    expect(oldProd).toContain('exerciseCatalogRuntimeMode: "standard-module"');

    const service = source("apps/ulc-linz/worker/exercise-catalog-service.ts");
    expect(service).toContain("readOrganizationSnapshot(organizationId)");
    expect(service).toContain("activeGroups(organizationId)");
    // Both the regular runtime and the locked import adapter use a group-only
    // repository read, while the service keeps the active/same-org guard.
    expect(generic).toContain("trainingGroups: await athleteMasterdataRepository.readTrainingGroups(organizationId)");
    expect(generic).toContain("groupSnapshot={trainingGroups:await masterdata.readTrainingGroups(organizationId)}");
    expect(generic).toContain("await lockTrainingGroupsForRead(tx,organizationId)");
    expect(generic.indexOf("await lockTrainingGroupsForRead(tx,organizationId)")).toBeLessThan(
      generic.indexOf("groupSnapshot={trainingGroups:await masterdata.readTrainingGroups(organizationId)}"),
    );
  });

  it("enumerates all tracked textual references, distinguishing actual runtime from tests and runbooks", () => {
    const files = trackedFiles();
    expect(files.length).toBeGreaterThan(200);
    expect(files).toContain("apps/ulc-linz/worker/production-protected.ts");
    expect(files).toContain("apps/ulc-linz/worker/exercise-catalog-postgres.ts");
    expect(files).toContain("apps/ulc-linz/worker/preview-exercise-catalog-quiesced.ts");
    // B23: the one-off 69-to-70 T37 stage cutover was retired. Audits must
    // verify its absence rather than requiring the old deployment entrypoint.
    expect(files).not.toContain(".github/workflows/ulc-linz-t37-exercise-catalog-stage-cutover.yml");
    expect(files).toContain(".github/workflows/ulc-linz-production-only-source-policy.yml");
    expect(files).toContain("tooling/ulc-linz-retired-oneoff-production-releases.test.mjs");

    const ledger = referenceLedger(files);
    for (const [symbol, expectedPath] of [
      ["PostgresUlcExerciseCatalogRepository", "apps/ulc-linz/worker/exercise-catalog-runtime.ts"],
      ["QuiescedUlcExerciseCatalogRepository", "apps/ulc-linz/worker/exercise-catalog-runtime.ts"],
      ["createUlcExerciseCatalogRuntimeRepository", "apps/ulc-linz/worker/postgres.ts"],
      ["legacy-read-writes-blocked", "apps/ulc-linz/worker/preview-exercise-catalog-quiesced.ts"],
      ["standard-module-protected-production", "apps/ulc-linz/worker/production-protected.ts"],
      ["readOrganizationSnapshot", "apps/ulc-linz/worker/exercise-catalog-service.ts"],
    ] as const) {
      expect(ledger.get(symbol)?.some((entry) => entry.path === expectedPath))
        .toBe(true);
    }

    // Only classification, not a deletion decision: static references
    // cannot exclude dynamic code loading, historical release/restore paths,
    // other repo consumers, or a separately deployed old Worker.
    const report = SYMBOLS.map((symbol) => {
      const refs = ledger.get(symbol)!;
      return {
        symbol,
        references: refs.reduce((sum, ref) => sum + ref.count, 0),
        files: refs.length,
        classes: refs.reduce<Record<string, number>>((acc, ref) => {
          acc[ref.kind] = (acc[ref.kind] ?? 0) + 1;
          return acc;
        }, {}),
        locations: refs.slice(0, symbol === "readOrganizationSnapshot" ? 14 : 50)
          .map(({ path, kind: category, lines, count }) => ({
            path, kind: category, lines, count,
          })),
        omittedFiles: Math.max(0, refs.length -
          (symbol === "readOrganizationSnapshot" ? 14 : 50)),
      };
    });
    console.log("B14_2_CATALOG_FULL_TRACKED_REFERENCE_LEDGER_V1 " +
      JSON.stringify({ trackedTextFiles: files.length, symbols: report }));
  });
});
