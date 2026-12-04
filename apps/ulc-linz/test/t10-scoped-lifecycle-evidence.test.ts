import { createHash } from "node:crypto";

import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { protectedUlcProductionRuntimeOptions } from "../worker/production-protected";

const root = new URL("../../../", import.meta.url);
const pilotModules = Object.freeze([
  "countdown", "athletes", "exercise-catalog",
  "training-blocks", "training-plans", "training-documentation",
]);

type Contract = {
  status: "ready" | "blocked";
  requirements?: Record<string, "verified" | "blocked" | "not-applicable">;
  crossCutting?: Record<string, "verified" | "blocked" | "not-applicable">;
  evidence: Record<string, readonly { path: string; gitBlobSha: string }[]>;
};
async function file(path: string) {
  return readFile(new URL(path, root), "utf8");
}
async function json<T>(path: string): Promise<T> {
  return JSON.parse(await file(path)) as T;
}
async function matchesExactBlob(entry: { path: string; gitBlobSha: string }) {
  const value = await file(entry.path);
  return createHash("sha1").update("blob " + Buffer.byteLength(value) + "\0")
    .update(value).digest("hex") === entry.gitBlobSha;
}

describe("T10 protected six-module pilot – lifecycle and privacy boundaries", () => {
  it("pins ULC-only lifecycle without upgrading the three generic modules", async () => {
    const pilot = await json<{
      moduleLifecycle: {moduleId:string; evidence:{path:string;gitBlobSha:string}[]}[];
      productionEntrypoint: {path:string;gitBlobSha:string};
      productionEntrypointTest: {path:string;gitBlobSha:string};
      scopeLimitations: {privateMedia:string;unverifiedHistoricalRestore:string};
      runtimeGuardEvidence: {path:string;gitBlobSha:string}[];
    }>("apps/ulc-linz/production-scoped-module-lifecycle.json");
    expect(pilot.moduleLifecycle.map(x=>x.moduleId)).toEqual([
      "exercise-catalog", "training-blocks", "training-documentation",
    ]);
    expect(pilot.scopeLimitations.privateMedia).toBe("disabled");
    expect(pilot.scopeLimitations.unverifiedHistoricalRestore).toBe("promotion-denied");
    // Preserve the original T10 blob-pins in the historical sidecar. The
    // operator-approved versioned T11 overlay permits exactly three reviewed
    // source replacements, never arbitrary re-pinning or fewer stop rules.
    const candidate = await json<{
      historicT10: {path:string;gitBlobSha:string};
      reviewedSource: {path:string;gitBlobSha:string}[];
      reviewedTests: {path:string;gitBlobSha:string}[];
    }>("apps/ulc-linz/privacy/t11-documentation-candidate-attestation.json");
    const release = await json<{
      operatorGo: {decision:string;recordedIssue:number;recordedIssueCommentId:number};
      bounds: {privateMedia:string;historicalT10:string};
    }>("apps/ulc-linz/privacy/t11-documentation-release-go-20261204.json");
    expect(release.operatorGo).toMatchObject({
      decision: "go", recordedIssue: 716, recordedIssueCommentId: 7415211652,
    });
    expect(release.bounds.privateMedia).toBe("disabled");
    expect(release.bounds.historicalT10).toBe("preserved");
    expect(await matchesExactBlob(candidate.historicT10)).toBe(true);
    const approvedReplacements = new Set([
      "apps/ulc-linz/worker/postgres.ts",
      "apps/ulc-linz/worker/training-documentation-write-actor.ts",
      "modules/training-documentation/src/postgres-repository.ts",
    ]);
    const activePins = new Map([
      ...candidate.reviewedSource, ...candidate.reviewedTests,
    ].map((reference) => [reference.path, reference.gitBlobSha]));
    expect(pilot.runtimeGuardEvidence).toHaveLength(10);
    const legacy = [
      pilot.productionEntrypoint, pilot.productionEntrypointTest,
      ...pilot.runtimeGuardEvidence,
      ...pilot.moduleLifecycle.flatMap(entry => entry.evidence),
    ];
    const replacements: string[] = [];
    for (const ref of legacy) {
      const currentSha = activePins.get(ref.path) ?? ref.gitBlobSha;
      if (currentSha !== ref.gitBlobSha) {
        expect(approvedReplacements.has(ref.path), ref.path).toBe(true);
        replacements.push(ref.path);
      }
      expect(await matchesExactBlob({path:ref.path,gitBlobSha:currentSha}),ref.path).toBe(true);
    }
    expect(new Set(replacements)).toEqual(approvedReplacements);
    const scoped = new Set(pilot.moduleLifecycle.map(x=>x.moduleId));
    for (const module of pilotModules) {
      const contract = await json<Contract>(`modules/${module}/appbasis.production.json`);
      if (scoped.has(module)) {
        expect(contract.status, module).toBe("blocked");
        expect(contract.requirements?.lifecycle, module).toBe("blocked");
        expect(contract.evidence.lifecycle).toEqual([]);
      } else {
        expect(contract.status, module).toBe("ready");
        expect(["verified", "not-applicable"]).toContain(contract.requirements?.lifecycle);
        for (const item of contract.evidence.lifecycle ?? []) {
          expect(await matchesExactBlob(item), item.path).toBe(true);
        }
      }
    }
  });

  it("requires protected production writers, no media store and no preview flags", async () => {
    const runtime = protectedUlcProductionRuntimeOptions({
      connectionString: "postgresql://application@example.test/neondb",
      securityLogConnectionString: "postgresql://security@example.test/neondb",
      baseURL: "https://pilot.example.test",
      secret: "s".repeat(32),
      exerciseCatalogRuntimeMode: "legacy",
      registrationCalendarActivation: "isolated-preview-v17",
      trainingSessionWriteGuardMode: "require-live-athlete-transaction",
      trainingBlockUsageMode: "isolated-preview-verified-subject",
      exerciseCatalogMediaStore: {
        put: async () => undefined,
        get: async () => null,
        delete: async () => undefined,
      },
    });
    expect(runtime.exerciseCatalogRuntimeMode).toBe("standard-module-protected-production");
    expect(runtime.trainingBlockUsageMode).toBe("protected-production-verified-subject");
    expect(runtime.trainingDocumentationRuntimeMode).toBe("protected-production");
    expect(runtime.trainingSessionWriteGuardMode).toBe("require-live-training-actor-transaction");
    expect(runtime.exerciseCatalogMediaStore).toBeNull();
    expect(runtime.registrationCalendarActivation).toBeUndefined();
  });

  it("never converts lifecycle evidence into a legal, provider or deployment GO", async () => {
    const app = await json<Contract>("apps/ulc-linz/appbasis.production.json");
    const legal = await json<{legalApproval: boolean}>(
      "apps/ulc-linz/privacy/t10-current-production-legal-decision.json",
    );
    expect(app.crossCutting?.applicationLifecycle).toBe("verified");
    expect((app.evidence.applicationLifecycle ?? []).length).toBeGreaterThan(0);
    for (const entry of app.evidence.applicationLifecycle ?? []) {
      expect(await matchesExactBlob(entry), entry.path).toBe(true);
    }
    if (app.status === "ready") {
      expect(app.crossCutting?.privacy).toBe("verified");
      expect(legal.legalApproval).toBe(true);
    }
  });
});
