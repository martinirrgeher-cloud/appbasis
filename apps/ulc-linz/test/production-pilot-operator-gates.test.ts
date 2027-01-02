import { readFile } from "node:fs/promises";

import { describe, expect, it } from "vitest";

/** P04-A: read-only baseline and manual-production-gate checks.
 * No workflow dispatch, no network access, no production change.
 */
const root = new URL("../../../", import.meta.url);

async function file(path: string): Promise<string> {
  return readFile(new URL(path, root), "utf8");
}
async function json<T>(path: string): Promise<T> {
  return JSON.parse(await file(path)) as T;
}

type Contract = {
  status: string;
  modules?: readonly string[];
  platformServices?: readonly string[];
  crossCutting?: {
    dataExport: string;
    applicationLifecycle: string;
    privacy: string;
  };
  requirements?: Record<string, "verified" | "not-applicable" | "blocked">;
  evidence?: Record<string, readonly {path: string; gitBlobSha: string}[]>;
};

function hasBlobEvidence(entries: readonly {path: string; gitBlobSha: string}[] | undefined) {
  return Array.isArray(entries) && entries.length > 0 &&
    entries.every(entry => typeof entry.path === "string" && entry.path.length > 3 &&
      /^[a-f0-9]{40}$/.test(entry.gitBlobSha));
}

describe("ULC P04-A closed pilot – no production actions", () => {
  it("preserves all six modules and requires provenance for eventually verified app gates", async () => {
    const contract = await json<Contract>("apps/ulc-linz/appbasis.production.json");
    expect(contract.modules).toEqual([
      "countdown", "athletes", "exercise-catalog",
      "training-blocks", "training-plans", "training-documentation",
    ]);
    expect(contract.platformServices).toEqual(["identity", "permissions"]);
    expect(["ready", "blocked"]).toContain(contract.status);
    expect(contract.crossCutting?.dataExport).toBe("verified");
    expect(hasBlobEvidence(contract.evidence?.dataExport)).toBe(true);
    for (const gate of ["applicationLifecycle", "privacy"] as const) {
      const status = contract.crossCutting?.[gate];
      expect(["verified", "blocked"]).toContain(status);
      if (status === "verified") {
        expect(hasBlobEvidence(contract.evidence?.[gate])).toBe(true);
      }
    }
    if (contract.status === "ready") {
      expect(contract.crossCutting?.applicationLifecycle).toBe("verified");
      expect(contract.crossCutting?.privacy).toBe("verified");
    }
  });

  it("allows module lifecycle transition only with explicit real evidence bindings", async () => {
    const modules = [
      "countdown", "athletes", "exercise-catalog", "training-blocks",
      "training-plans", "training-documentation",
    ];
    let ready = 0;
    const globallyBlocked: string[] = [];
    for (const moduleId of modules) {
      const contract = await json<Contract>(
        "modules/" + moduleId + "/appbasis.production.json",
      );
      expect(["ready", "blocked"]).toContain(contract.status);
      const requirements = contract.requirements ?? {};
      expect(["verified", "not-applicable", "blocked"]).toContain(requirements.lifecycle);
      if (requirements.lifecycle === "verified") {
        expect(hasBlobEvidence(contract.evidence?.lifecycle), moduleId).toBe(true);
      }
      if (contract.status === "ready") {
        ready++;
        expect(Object.values(requirements).every(value =>
          value === "verified" || value === "not-applicable"), moduleId).toBe(true);
      } else {
        globallyBlocked.push(moduleId);
        // Global standard modules remain unsafe for unprotected other apps.
        expect(requirements.authorization, moduleId).toBe("verified");
        expect(requirements.database, moduleId).toBe("verified");
        expect(requirements.lifecycle, moduleId).toBe("blocked");
      }
    }
    const app = await json<Contract>("apps/ulc-linz/appbasis.production.json");
    if (app.status === "ready") {
      const restricted = [
        "exercise-catalog", "training-blocks", "training-documentation",
      ];
      expect(ready).toBe(modules.length - restricted.length);
      expect(globallyBlocked).toEqual(restricted);
      const scoped = await json<{
        appId: string;
        scope: string;
        scopeLimitations: {
          privateMedia: string;
          unverifiedHistoricalRestore: string;
          ambiguousFreeText: string;
          actorAndAudit: string;
        };
        productionEntrypoint: { path: string; gitBlobSha: string };
        moduleLifecycle: readonly {
          moduleId: string;
          evidence: readonly { path: string; gitBlobSha: string }[];
        }[];
      }>("apps/ulc-linz/production-scoped-module-lifecycle.json");
      expect(scoped.appId).toBe("ulc-linz");
      expect(scoped.scope).toBe("private-members-only-six-module-pilot-no-private-minor-media");
      expect(scoped.scopeLimitations).toEqual({
        privateMedia: "disabled",
        unverifiedHistoricalRestore: "promotion-denied",
        ambiguousFreeText: "manual-stop",
        actorAndAudit: "manual-stop",
      });
      expect(scoped.productionEntrypoint.path)
        .toBe("apps/ulc-linz/worker/production-protected.ts");
      expect(hasBlobEvidence([scoped.productionEntrypoint])).toBe(true);
      expect(scoped.moduleLifecycle.map(entry => entry.moduleId)).toEqual(restricted);
      for (const entry of scoped.moduleLifecycle) {
        expect(hasBlobEvidence(entry.evidence), entry.moduleId).toBe(true);
      }
    }
  });

  it("keeps app-provider evidence open and all unknown providers fail-closed", async () => {
    const provider = await json<{
      providerScope: readonly { id: string; appSpecificProductionEvidence: string }[];
      dataFlows: readonly { evidenceStatus: string }[];
      m5: Record<string, string | boolean>;
    }>("apps/ulc-linz/privacy/m5-provider-compliance-inventory.json");
    expect(provider.providerScope.map((entry) => entry.id))
      .toEqual(["cloudflare", "neon-postgresql"]);
    for (const entry of provider.providerScope) {
      expect(["open", "verified"]).toContain(entry.appSpecificProductionEvidence);
    }
    for (const flow of provider.dataFlows) {
      expect(["open", "verified"]).toContain(flow.evidenceStatus);
    }
    for (const gate of ["dataRegion", "dpa", "encryption", "subprocessors"]) {
      expect(["open", "verified"]).toContain(provider.m5[gate]);
    }
    expect(provider.m5.unknownProvider).toBe("fail-closed");
    expect(provider.m5.baselineIsProductionEvidence).toBe(false);
  });

  it("requires current T10 legal and provider readiness before short-lived M6 composition", async () => {
    const workflow = await file(".github/workflows/m6-ulc-production-composition-gate.yml");
    const composition = workflow.indexOf("- name: Evaluate selected module composition");
    const t10 = workflow.indexOf("- name: Require real T10 legal and provider evidence");
    const gate = workflow.indexOf("- name: Create authoritative short-lived composition gate");
    expect(composition).toBeGreaterThan(0);
    expect(t10).toBeGreaterThan(composition);
    expect(gate).toBeGreaterThan(t10);
    expect(workflow).toContain("ulc-linz-t10-pilot-decision.mjs --require-repository-ready");
    expect(workflow).toContain('result?.openChecks?.length !== 0');
    expect(workflow).toContain("result?.operatorApproved !== false");
    expect(workflow).toContain("result?.deploymentAuthorized !== false");
    expect(workflow).toContain("result?.historicalRestorePromotionAuthorized !== false");
  });

  it("retired M6 chain cannot be dispatched; canonical Production-only remains protected", async () => {
    await expect(file(".github/workflows/m6-ulc-production-refresh-chain.yml"))
      .rejects.toMatchObject({code: "ENOENT"});
    const workflow = await file(".github/workflows/ulc-linz-production-only-release.yml");
    expect(workflow).toContain("workflow_dispatch:");
    expect(workflow).not.toContain("  push:");
    expect(workflow).not.toContain("  pull_request:");
    // The old unsigned normal GO is retired; only the exact protected modes remain.
    expect(workflow).not.toContain("ULC-PRODUCTION-ONLY-APPROVED");
    expect(workflow).toMatch(/^  production-only-worker:\n    if: .*ULC-AP18-RECOVERY-APPROVED.*ULC-V28-MIGRATION-APPROVED/m);
    expect(workflow).toMatch(/^  n4-pilot-preparation:\n    if: .*ULC-N4-RELEASE-PREPARE/m);
    expect(workflow).toMatch(/^  n4-release-signing:\n    if: .*ULC-N4-RELEASE-SIGN/m);
    expect(workflow).toMatch(/^  n4-production-apply:\n    if: .*ULC-N4-RELEASE-APPLY/m);
    expect(workflow).toContain("refs/heads/main");
    expect(workflow).toContain("GITHUB_RUN_ATTEMPT");
    expect(workflow).toContain("environment: m4-dr");
    const prepare = workflow.split("  n4-pilot-preparation:\n")[1]?.split("  n4-signing-pilot:\n")[0] ?? "";
    const apply = workflow.split("  n4-production-apply:\n")[1] ?? "";
    for (const phase of ["preflight", "build"]) {
      expect(prepare).toContain(`node tooling/ulc-linz-production-only-release.mjs ${phase}`);
    }
    for (const phase of ["upload", "deploy", "record"]) {
      expect(apply).toContain(`node tooling/ulc-linz-production-only-release.mjs ${phase}`);
    }
    expect(apply).toMatch(/n46-apply-inputs[\s\S]*release\.mjs upload[\s\S]*release\.mjs deploy[\s\S]*release\.mjs record[\s\S]*n46-publish-receipt/);
    const emergency = await file(".github/workflows/m6-ulc-production-pilot-ingress-deactivation.yml");
    expect(emergency).toContain("workflow_dispatch:");
    expect(emergency).toContain("environment: m4-dr");
    expect(emergency).toContain("DEACTIVATE-ULC-M6-PILOT-INGRESS");
  });
});
