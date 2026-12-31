# AP26.N3.3 — ULC release shadow plan (first N4 controller building block)

Status: source-only, not connected to production, not admission evidence.
The existing release procedure and all of its checks remain unchanged.

## Input and output contract

The caller supplies two reported snapshot identities: latest successful release
receipt (including its digest and active Worker version) and candidate build
evidence digest. Both identify source commit/tree, exact Worker artifact digest,
runtime configuration, target and schema contract. Target and config digests
must match; config changes deliberately remain outside this controller slice.

For each source snapshot, supply its own complete schema-replay manifest,
database registry and byte reader. The planner uses the existing replay
verifier, checks the reported replay digest, then requires the entire previous
ledger (not merely the first 61 entries) to be an exact prefix of the candidate.
Each new SQL source must match an added file and its byte digest; both registry
files must appear as modified. Editing previous SQL, out-of-ledger SQL changes,
drift without a registered suffix, or inconsistent Git identities stop planning.
DDL and owner/ACL DDL digest equality do not establish live privileges or data
integrity. A registered suffix is a DB mutation even if the DDL is unchanged.

Changes must describe the direct complete diff from receipt source to candidate
source (not the last PR or merge-base diff). Existing risk classification is
reused; any migration is CRITICAL. A changed artifact from a NONE diff stops.
An unchanged reported artifact does not downgrade source review risk.

The output has a deterministic SHA-256 of the fixed-format plan, identifies
the ordered migration suffix, worker/database mutation intent and ordered
required gates. Phase names are requirements, never completed evidence.
No-mutation is a shadow hypothesis, not a production no-deploy decision.
The returned plan is deeply frozen; both authorization flags are always false.

## Gates and boundaries

- Exact authenticated receipt, direct diff, build provenance, live target/schema
  and source CI must be checked before interpreting the plan.
- CRITICAL requires independent scope-bound review. Mutation paths require
  preflight and plan-bound operator approval. DB preflight must resolve data
  loss and privilege changes; destructive changes require explicit approval.
- DB changes require protected backup, isolated restore, fresh fence and lock,
  byte-identical SQL, then independent database verification. Worker uploads
  and traffic switches require fresh fences and exact artifact/version proof.
- Final runtime verification and atomic receipt advance follow all mutations.
  No-mutation requires separate live evidence; no new receipt is executed here.
- No network calls, credentials, migration execution, provider actions, CI
  status verification, approval handling, journal or rollback executor are
  implemented here. SHA fields supplied by callers are not authenticated by
  this module; the subsequent trusted adapter must reconstruct them from
  immutable evidence and fail closed. No existing receipt is silently upgraded.
  Runtime config changes, bootstrap, concurrency/recovery, recovery boundaries,
  effective ACL and data/retention evidence remain separate tasks.

## Verification

The standalone test file exercises the actual source inventory, future
append-only expansion, worker-only/no-mutation paths, source risk preservation,
dependency ordering, digest binding, and negative cases. The existing schema
replay test entry imports these tests into the existing PostgreSQL CI suite.
No workflow or production mechanism is added or replaced.
