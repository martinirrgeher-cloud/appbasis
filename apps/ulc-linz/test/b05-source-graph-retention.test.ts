import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import * as ts from "typescript";
import { ULC_LINZ_APP_SCRIPT } from "../worker/ui";

/**
 * B05 is a conservative SOURCE-ONLY reference gate, not a dead-code detector.
 * Runtime reachability over-approximates imports (including type-only edges).
 * It cannot prove live deployment, absence from signed historical bundles or
 * permission to delete a source file. Do not turn "unreachable" into "safe".
 */
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const WORKER = "apps/ulc-linz/worker";
const read = (path: string) => readFileSync(join(ROOT, path), "utf8");
const normalized = (path: string) => path.replaceAll("\\", "/");

function localTsImports(path: string): string[] {
  const full = join(ROOT, path);
  const syntax = ts.createSourceFile(
    path, readFileSync(full, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TS,
  );
  const specs: string[] = [];
  const visit = (node: ts.Node): void => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
        node.moduleSpecifier && ts.isStringLiteralLike(node.moduleSpecifier)) {
      specs.push(node.moduleSpecifier.text);
    }
    if (ts.isCallExpression(node) &&
        (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
         (ts.isIdentifier(node.expression) && node.expression.text === "require"))) {
      const first = node.arguments[0];
      if (first && ts.isStringLiteralLike(first)) specs.push(first.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(syntax);
  return specs.filter(spec => spec.startsWith("."));
}

function resolveWorkerImport(from: string, specifier: string): string | null {
  // JSON, stylesheet and other non-TypeScript assets are outside this graph.
  if (/\.(?:json|css|svg|wasm)(?:\?.*)?$/.test(specifier)) return null;
  const absolute = resolve(dirname(join(ROOT, from)), specifier);
  const stem = specifier.endsWith(".js") ? absolute.slice(0, -3) : absolute;
  for (const candidate of [stem, stem + ".ts", stem + ".tsx",
    stem + ".mts", join(stem, "index.ts")]) {
    if (!existsSync(candidate) || !statSync(candidate).isFile()) continue;
    const rel = normalized(relative(ROOT, candidate));
    if (rel.startsWith(WORKER + "/") && /\.(?:ts|tsx|mts)$/.test(rel)) {
      return rel;
    }
  }
  return null;
}

function sourceGraph(entry: string): Set<string> {
  const reachable = new Set<string>();
  const pending = [entry];
  while (pending.length > 0) {
    const current = pending.pop();
    if (!current || reachable.has(current)) continue;
    if (!existsSync(join(ROOT, current))) {
      throw new Error("B05 missing entry or source dependency: " + current);
    }
    reachable.add(current);
    for (const specifier of localTsImports(current)) {
      const target = resolveWorkerImport(current, specifier);
      if (target && !reachable.has(target)) pending.push(target);
    }
  }
  return reachable;
}

type Owner = "ui" | "index" | "youth" | "canonical" | "adapter" | "t41";
type Sources = Record<Owner, string>;
type Contract = Readonly<{ owner: Owner; token: string; label: string }>;

const CONTRACTS: readonly Contract[] = [
  { owner: "canonical", token: 'from "./index"', label: "canonical dispatcher" },
  { owner: "canonical", token: 'from "./production-protected"', label: "canonical production security policy" },
  { owner: "adapter", token: 'K04_ENTRYPOINT="./worker/canonical-protected.ts"', label: "single canonical release entrypoint" },
  { owner: "ui", token: 'data-app-section="kindertraining"', label: "legacy weekly UI remains reachable" },
  { owner: "ui", token: "async function loadKindertrainingWeek(", label: "legacy weekly controller remains reachable" },
  { owner: "ui", token: "/api/modules/kindertraining/sessions?groupId=", label: "legacy week fetch remains referenced" },
  { owner: "index", token: 'url.pathname === "/api/modules/kindertraining/sessions"', label: "legacy week HTTP route" },
  { owner: "index", token: "async function kindertrainingWeekSessionsResponse(", label: "legacy weekly handler" },
  { owner: "index", token: 'authorizeKindertrainingRequest(request,runtime,url,"view")', label: "weekly authorization" },
  { owner: "index", token: "kindertrainingGroupAllowed(access,query.groupId)", label: "weekly group-scope guard" },
  { owner: "index", token: "detailedYouthAreaResponse(request, runtime, url)", label: "U14/Kids HTTP dispatch" },
  { owner: "youth", token: 'areaUi(ULC_U12_SCRIPT, "u14", "u14")', label: "U14 view generation" },
  { owner: "youth", token: 'areaUi(ULC_U12_SCRIPT, "kids", "kindertraining")', label: "Kids view generation" },
  { owner: "ui", token: "$" + "{ULC_KIDS_SCRIPT}", label: "Kids controller installed in UI" },
  { owner: "ui", token: "$" + "{ULC_U14_SCRIPT}", label: "U14 controller installed in UI" },
  { owner: "ui", token: 'if (pathname === "/app.js")', label: "legacy unversioned JS alias" },
  { owner: "ui", token: 'if (pathname === "/app.css")', label: "legacy unversioned CSS alias" },
  { owner: "adapter", token: 'from "./ulc-linz-p05-stage-candidate.mjs"', label: "signed P05 provenance still required" },
  { owner: "t41", token: '"exercise-catalog-single-sheet.ts"', label: "signed T41 XLSX source" },
];

function loadSources(): Sources {
  return {
    // Verify both the TS entrypoint and the actual composed browser script.
    ui: read(WORKER + "/ui.ts") + "\n" + ULC_LINZ_APP_SCRIPT,
    index: read(WORKER + "/index.ts"),
    youth: read(WORKER + "/youth-attendance-ui.ts"),
    canonical: read(WORKER + "/canonical-protected.ts"),
    adapter: read("tooling/ulc-linz-k04-canonical-release-adapter.mjs"),
    t41: read("tooling/ulc-linz-t41-prod-catalog-candidate.mjs"),
  };
}

function missingContracts(sources: Sources): string[] {
  return CONTRACTS
    .filter(contract => !sources[contract.owner].includes(contract.token))
    .map(contract => contract.label);
}

function listSourceFiles(path: string): string[] {
  const root = join(ROOT, path);
  return readdirSync(root, { withFileTypes: true })
    .flatMap(entry => {
      const rel = path + "/" + entry.name;
      if (entry.isSymbolicLink()) return [];
      if (entry.isDirectory()) return listSourceFiles(rel);
      return entry.isFile() && /\.(?:mjs|js|json|ts|yml|yaml)$/.test(entry.name)
        ? [rel] : [];
    });
}

function externalSourceReferences(token: string): string[] {
  const roots = ["tooling", ".github/workflows", "apps/ulc-linz/test"];
  return roots.flatMap(listSourceFiles)
    .filter(path => read(path).includes(token));
}

describe("B05 conservative source / reference and deletion guard", () => {
  it("finds active imports from the single canonical Worker entrypoint", () => {
    const graph = sourceGraph(WORKER + "/canonical-protected.ts");
    for (const file of [
      "index.ts", "ui.ts", "postgres.ts", "production-protected.ts",
      "u12-access.ts", "u14-access.ts", "youth-area-service.ts",
      "self-registration-controller-script.ts",
      "irrgeher-weekly-controller-script.ts",
    ]) {
      expect(graph.has(WORKER + "/" + file), "active import missing: " + file).toBe(true);
    }
    // This is a conservative graph classification, NOT a deletion permit.
    for (const alternative of [
      "preview-exercise-catalog-quiesced.ts",
      "preview-exercise-catalog-runtime.ts",
      "preview-exercise-catalog-standard.ts",
      "production-exercise-catalog-standard.ts",
    ]) {
      const path = WORKER + "/" + alternative;
      expect(existsSync(join(ROOT, path)), "historical entrypoint removed: " + path).toBe(true);
      expect(graph.has(path), "unexpected canonical import: " + path).toBe(false);
    }
    expect(graph.size).toBeGreaterThan(50);
  });

  it("preserves both live-attached attendance paths and legacy asset compatibility", () => {
    expect(missingContracts(loadSources())).toEqual([]);
  });

  it("fails closed when any key UI, permission, API or rollback reference vanishes", () => {
    const sources = loadSources();
    for (const { owner, token, label } of CONTRACTS) {
      expect(sources[owner].includes(token), "baseline missing: " + label).toBe(true);
      const altered = { ...sources, [owner]: sources[owner].replace(token, "") };
      expect(missingContracts(altered)).toContain(label);
    }
  });

  it("verifies actual external historical source references before suggesting cleanup", () => {
    expect(externalSourceReferences("ulc-linz-p05-stage-candidate.mjs"))
      .toContain("tooling/ulc-linz-k04-canonical-release-adapter.mjs");
    expect(externalSourceReferences("exercise-catalog-single-sheet.ts"))
      .toContain("tooling/ulc-linz-t41-prod-catalog-candidate.mjs");
    // All four alternate entrypoints remain UNRESOLVED deletion candidates:
    // neither absence from this static canonical import graph nor a filename
    // search proves absence from historical signed builds or rollback paths.
  });
});
