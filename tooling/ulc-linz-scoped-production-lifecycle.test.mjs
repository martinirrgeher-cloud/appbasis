import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

import { verifyUlcScopedProductionLifecycle } from "./ulc-linz-scoped-production-lifecycle.mjs";

const root=dirname(dirname(fileURLToPath(import.meta.url)));
const load=async()=>JSON.parse(await readFile(join(root,
  "apps/ulc-linz/production-scoped-module-lifecycle.json"),"utf8"));

// The retired T11-only composition verifier is intentionally not restored.
 // Current six-module protected contract and fail-closed tampering are covered
 // by production-contract.test.mjs. Retain the distinct historical T10
 // negative tests and execute them through the protected V2 source-policy.
test("historical T10 verifier still rejects changed protected code and widened pilot",async()=>{
  await assert.rejects(verifyUlcScopedProductionLifecycle(root), /ULC scoped T10 lifecycle denied: pinned source changed/);
  const valid=await load();
  const cases=[
    {...valid, appId:"other-app"},
    {...valid, scope:"all-apps"},
    {...valid, scopeLimitations:{...valid.scopeLimitations,privateMedia:"enabled"}},
    {...valid, moduleLifecycle:valid.moduleLifecycle.slice(1)},
    {...valid, moduleLifecycle:valid.moduleLifecycle.map((m,i)=>
      i===0?{...m,evidence:m.evidence.slice(1)}:m)},
    {...valid, moduleLifecycle:valid.moduleLifecycle.map((m,i)=>
      i===0?{...m,evidence:m.evidence.map((p,j)=>j===0?
        {...p,gitBlobSha:"f".repeat(40)}:p)}:m)},
    {...valid, productionEntrypoint:{...valid.productionEntrypoint,
      path:"apps/ulc-linz/worker/production-exercise-catalog-standard.ts"}},
    {...valid, productionEntrypointTest:{...valid.productionEntrypointTest,
      gitBlobSha:"f".repeat(40)}},
    {...valid, runtimeGuardEvidence:valid.runtimeGuardEvidence.slice(1)},
    {...valid, runtimeGuardEvidence:valid.runtimeGuardEvidence.map((ref,i)=>
      i===0?{...ref,gitBlobSha:"f".repeat(40)}:ref)},
    {...valid, runtimeGuardEvidence:valid.runtimeGuardEvidence.map((ref,i)=>
      i===0?{...ref,path:"apps/ulc-linz/worker/production-exercise-catalog-standard.ts"}:ref)},
  ];
  for(const proposal of cases){
    await assert.rejects(verifyUlcScopedProductionLifecycle(root,proposal),
      /ULC scoped T10 lifecycle denied/);
  }
});
