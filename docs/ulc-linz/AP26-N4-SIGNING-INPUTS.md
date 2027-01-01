# AP26.N4.4e – protected signing inputs (source-only)

This slice does not introduce a workflow, key, OIDC signing permission, real
signature, protected environment configuration, transport or mutation. It
extends the existing isolated B21 upload-artifact tests and the N4.2
verification architecture. It does not assert release readiness.

## Independent inputs

The protected operator must independently provide the exact canonical
`ulc-n44e-signing-policy-v1` JSON bytes and their SHA-256 pin, not calculate
the trusted pin from candidate evidence. The policy approves the exact
legacy anchor digest and observation instant, source/tree, complete binary
public-upload artifact digest, expected runtime/target/schema identity, N4.4d
production metadata policy (including independent Hyperdrive IDs and package
inventory), separate signer workflow/controller identities and run IDs,
workflow IDs, actor, exact required successful jobs/ordered steps, named
signing job name / job key / step, build interval and maximum age. Run-specific policy
provisioning must independently approve these exact instants and IDs before
any future signer is enabled; this slice does not implement that operational
provisioning. The approved signed instant must fall within the named signing
step (the future step must obtain the fresh observation there).

The Wrangler configuration digest is NOT the N4.2 live provider target
digest. Both are pinned separately. The legacy and candidate live target and
runtime identities must agree (no runtime-binding change in this slice).
Candidate schema/replay pins are independent, not taken from the old anchor.
The old observation is never promoted into a receipt or original binary
artifact.

`prepareSigningInputs` revalidates the actual public artifact against the
N4.4d policy and recreates the two distinct unsigned N4.2 / legacy predicates.
`inspectSigningContext` checks proposed first-attempt main manual signer
invocation against protected pins. Neither authenticates its caller or the
policy. The external policy digest is not a new signed predicate field:
consumers must independently hold the same policy pin and compare both
verified claims against it. No self-pinning or new predicate type.

`verifyPreparedSigningEvidence` is read-only future verification code: the
existing GitHub CLI checks exact subject, repository, protected main
workflow/controller identity and hosted signer; the existing bounded
authenticated GitHub GET reader verifies independently pinned run and job
identity, exact successful inventory, ordered successful steps and signed
instant inside the required signing step. Standalone build verification
reuses N4.2 semantics without inventing a receipt. It never authenticates the
policy itself, verifies current legacy ledger latestness or permits release.
Pure synthetic CLI/REST fixture inspections always return false authenticity
flags.

## Evidence and remaining gates

The existing isolated CI builds the real app once and uses its exact captured
artifact for both N4.4d and N4.4e synthetic proof. The
`N4_SYNTHETIC_PROTECTED_SIGNING_INPUTS_PASS` log marker contains public
digests only; run/job semantic regression tests use invented records.
No real signing or authenticated signer readback is executed by these tests.
Protected policy provisioning, live fresh observation/revalidation, actual
keyless signing pilot, authenticated real readback, provider request and the
atomic first successor ledger cutover require separate authorization.
