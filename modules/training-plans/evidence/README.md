# Historical v2 production evidence (non-executable)

These are immutable byte-for-byte Git blobs from the reviewed pre-K03d main commit
`444a2c55c8708737f9f2b37612d0c13dc93c543e`. They preserve the original
source/test evidence recorded in `modules/training-plans/appbasis.production.json`.
They are **not** active source, executable tests, or proof that K03d/v3 has
received a Production release approval. The production-contract verifier must
continue to verify each regular file against the original unchanged SHA-1 Git
blob; no hash was re-pinned to newer code.

| Historical active path | Evidence-only archived path | Original Git blob SHA |
| --- | --- | --- |
| `src/postgres-repository.ts` | `evidence/v2-postgres-repository.source.txt` | `326b71a5ac225b4c2acca2afb852bcb4751e3fa8` |
| `test/postgres-repository.postgres.e2e.ts` | `evidence/v2-postgres-repository.postgres.e2e.source.txt` | `eb426f1ed0768ff4c949019a2886bb8f08058101` |
| `test/training-plan.test.ts` | `evidence/v2-training-plan.test.source.txt` | `6475a1ff77a79a3ed6169f536eead181ffb813d9` |

The new canonical runtime uses the evolved v3 implementations and executes
their updated regression tests. Deployment remains separately gated; v3 schema
expansion, backup evidence, staged database rights and protected release flows
are not enabled by these evidence files.
