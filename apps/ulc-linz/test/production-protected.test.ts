import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { protectedUlcProductionRuntimeOptions } from "../worker/production-protected";

describe("ULC production private protected entrypoint", () => {
  it("forces four production guards, retains credentials and stays immutable", () => {
    const mediaStore = {
      put: () => Promise.resolve(),
      get: () => Promise.resolve(null),
      delete: () => Promise.resolve(),
    };
    const input = {
      connectionString: "postgresql://app@example.test/neondb",
      securityLogConnectionString: "postgresql://log@example.test/neondb",
      baseURL: "https://private-ulc.example.test",
      secret: "S".repeat(32),
      exerciseCatalogMediaStore: mediaStore,
      exerciseCatalogRuntimeMode: "legacy" as const,
      trainingSessionWriteGuardMode: "require-live-training-actor-transaction" as const,
      registrationCalendarActivation: "isolated-preview-v17" as const,
    };
    const options = protectedUlcProductionRuntimeOptions(input);
    expect(options).toMatchObject({
      connectionString: input.connectionString,
      securityLogConnectionString: input.securityLogConnectionString,
      baseURL: input.baseURL,
      secret: input.secret,
      exerciseCatalogRuntimeMode: "standard-module-protected-production",
      trainingBlockUsageMode: "protected-production-verified-subject",
      trainingDocumentationRuntimeMode: "protected-production",
      trainingSessionWriteGuardMode: "require-live-training-actor-transaction",
    });
    // Explicit production policy: never expose a private media store, even
    // when the source environment has a valid Cloudflare object binding.
    expect(options.exerciseCatalogMediaStore).toBeNull();
    expect(options.trainingSessionWriteGuardMode).toBe("require-live-training-actor-transaction");
    expect(options).not.toHaveProperty("registrationCalendarActivation");
    expect(Object.isFrozen(options)).toBe(true);
    expect(input.exerciseCatalogRuntimeMode).toBe("legacy");
    expect(input.exerciseCatalogMediaStore).toBe(mediaStore);
    expect(input.registrationCalendarActivation).toBe("isolated-preview-v17");
    expect(input.trainingSessionWriteGuardMode).toBe("require-live-training-actor-transaction");
  });

  it("does not inherit Preview guard modes or enable preview calendar and private media", () => {
    for (const preview of [
      "require-live-athlete-transaction",
      "require-live-athlete-group-transaction",
      "require-live-training-actor-transaction",
    ] as const) {
      const options = protectedUlcProductionRuntimeOptions({
        connectionString: "postgresql://app@example.test/neondb",
        securityLogConnectionString: "postgresql://log@example.test/neondb",
        baseURL: "https://private-ulc.example.test",
        secret: "S".repeat(32),
        trainingSessionWriteGuardMode: preview,
        registrationCalendarActivation: "isolated-preview-v17",
      });
      expect(options.trainingSessionWriteGuardMode).toBe("require-live-training-actor-transaction");
      expect(options).not.toHaveProperty("registrationCalendarActivation");
      expect(options.exerciseCatalogMediaStore).toBeNull();
    }
    const withoutPilot = protectedUlcProductionRuntimeOptions({
      connectionString: "postgresql://app@example.test/neondb",
      securityLogConnectionString: "postgresql://log@example.test/neondb",
      baseURL: "https://private-ulc.example.test",
      secret: "S".repeat(32),
    });
    expect(withoutPilot.trainingSessionWriteGuardMode).toBe("require-live-training-actor-transaction");
    expect(Object.isFrozen(withoutPilot)).toBe(true);
  });

  it("uses only server-resolved actor identity in all three write routes", () => {
    const http = readFileSync(new URL("../worker/index.ts", import.meta.url), "utf8");
    const session = readFileSync(new URL("../worker/training-session-postgres.ts", import.meta.url), "utf8");
    const mapping = readFileSync(new URL("../worker/training-write-http-error.ts", import.meta.url), "utf8");
    const actor = readFileSync(new URL("../worker/training-session-write-actor.ts", import.meta.url), "utf8");

    for (const target of [
      "runtime.kindertraining.saveSession(",
      "service.saveSession(access.organizationId, {",
      "runtime.u12.saveSession(",
    ]) {
      const start = http.indexOf(target);
      expect(start).toBeGreaterThan(-1);
      // The authenticated access service provides this argument, not
      // untrusted request JSON. The U14 route uses service alias.
      const call = http.slice(start, start + 1750);
      expect(call).toContain("access.actorPrincipalId");
      expect(call).not.toContain("trustedActorIdentityId:");
    }
    expect(session).toContain("authenticatedIdentityId: input.trustedActorIdentityId as string");
    expect(session).toContain("await assertUlcLiveTrainingWriterActor(this.#sql");
    expect(actor).toContain("FOR SHARE");
    expect(mapping).toContain("TRAINING_WRITE_ACCESS_CHANGED");
    expect(mapping).toContain("status: 403");
    expect(mapping).toContain("TRAINING_WRITE_SCOPE_CHANGED");
    expect(mapping).toContain("status: 409");
  });

  it("binds the current protected Production-only release to the canonical ULC entrypoint", () => {
    const workflow = readFileSync(
      new URL("../../../.github/workflows/ulc-linz-production-only-release.yml", import.meta.url), "utf8",
    );
    const adapter = readFileSync(
      new URL("../../../tooling/ulc-linz-k04-canonical-release-adapter.mjs", import.meta.url), "utf8",
    );
    const runner = readFileSync(
      new URL("../../../tooling/ulc-linz-production-only-release.mjs", import.meta.url), "utf8",
    );

    expect(adapter).toContain('K04_ENTRYPOINT="./worker/canonical-protected.ts"');
    expect(adapter).toContain("entrypoint:K04_ENTRYPOINT");
    expect(adapter).toContain("production=Object.freeze({...productionBase,workers_dev:true})");
    expect(adapter).toContain("must(cfg.main===K04_ENTRYPOINT");
    expect(adapter).not.toContain('K04_ENTRYPOINT="./worker/index.ts"');

    expect(workflow).toContain("workflow_dispatch:");
    expect(workflow).toContain("environment: m4-dr");
    // The old unsigned normal GO is retired; only the exact protected modes remain.
    expect(workflow).not.toContain("ULC-PRODUCTION-ONLY-APPROVED");
    expect(workflow).toMatch(/^  production-only-worker:\n    if: .*ULC-AP18-RECOVERY-APPROVED.*ULC-V28-MIGRATION-APPROVED/m);
    expect(workflow).toMatch(/^  n4-pilot-preparation:\n    if: .*ULC-N4-RELEASE-PREPARE/m);
    expect(workflow).toMatch(/^  n4-release-signing:\n    if: .*ULC-N4-RELEASE-SIGN/m);
    expect(workflow).toMatch(/^  n4-production-apply:\n    if: .*ULC-N4-RELEASE-APPLY/m);
    expect(workflow).toContain("refs/heads/main");
    expect(workflow).toContain('test "$GITHUB_RUN_ATTEMPT" = "1"');
    const prepare = workflow.split("  n4-pilot-preparation:\n")[1]?.split("  n4-signing-pilot:\n")[0] ?? "";
    const apply = workflow.split("  n4-production-apply:\n")[1] ?? "";
    for (const phase of ["preflight", "build"]) {
      expect(prepare).toContain(`node tooling/ulc-linz-production-only-release.mjs ${phase}`);
    }
    for (const phase of ["upload", "deploy", "record"]) {
      expect(apply).toContain(`node tooling/ulc-linz-production-only-release.mjs ${phase}`);
    }
    expect(apply).toMatch(/n46-apply-inputs[\s\S]*release\.mjs upload[\s\S]*release\.mjs deploy[\s\S]*release\.mjs record[\s\S]*n46-publish-receipt/);

    expect(runner).toContain("renderK04CanonicalWorkerConfigs({");
    expect(runner).toContain("prodFile=join(APP,PROD_CONFIG)");
    expect(runner).toContain('"--cwd","../ulc-linz","--config",PROD_CONFIG');
    expect(runner).toContain('"--name",K04_PRODUCTION_WORKER');
  });

});
