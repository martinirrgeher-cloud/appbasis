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

## AP26.N4.4f – split protected provision and unsigned integration

No workflow, environment configuration, secret or permission change is part
of this source slice. The future delivery boundary is the protected host
environment. The adapter consumes four independently provisioned values:

- `ULC_N4_SIGNING_INTENT` / `ULC_N4_SIGNING_INTENT_SHA256`: canonical
  `ulc-n44f-signing-intent-v1` JSON and external SHA-256 pin. Immutable
  legacy anchor, exact build identity, production upload policy, both
  workflow/job/actor/controller rules (without run IDs), maximum build age.
- `ULC_N4_SIGNING_GRANT` / `ULC_N4_SIGNING_GRANT_SHA256`: canonical
  `ulc-n44f-signing-grant-v1` JSON and separate external digest.
  The grant binds the exact intent digest, both run IDs, exact observation
  time, build issued/expiry times, approval/approval-expiry times, and the
  independently approved digest of the final reconstructed N4.4e v1 policy.
  The two JSON byte/digest pairs must not be derived from candidate evidence.
  Input size and canonical serialization are checked before use.
- `ULC_N4_SIGNING_CONFIRMATION=PREPARE-ULC-N4-SIGNING-INPUTS-ONLY` and
  `ULC_N4_SIGNING_KIND=legacy` or `build`: select the one unsigned subject
  bound to the exact first-attempt manual main workflow and job context.

The static intent can be approved before runs are allocated. The subsequent
run-specific grant must be independently approved after the reserved run IDs,
fresh observation instant and build issued instant are known. Approval is
valid for at most five minutes from the observation and no later than build
expiry; no new preparation from an expired or future grant. The reconstructed
v1 policy must match its *separate* final digest; changed intent/grant bytes
cannot be made acceptable by substituting candidate-generated hashes.
The existing N4.4e verifier still independently checks the exact v1 policy,
both signature claims, signed instants and run/job/step chronology. A later
readback may rehydrate the approved policy even after the preparation grant
expires, but cannot extend build or signature freshness.

`prepareProvisionedSigningInputs` reads only named environment values and
the real clock. It validates the exact existing legacy observation subject
and predicate (including observedAt and signer run), the complete artifact
and production configuration, then returns one unsigned predicate and subject
digest. It does not expose the environment, raw policy or grant in its
result. It never authenticates the observation received from its caller.
The future protected caller must actually obtain that observation from
`prepareApprovedLegacyTransition`, without trusting a candidate archive.
`readProvisionedSigningPolicy` rehydrates the existing v1 verifier input;
there is no replacement verifier or new attestation type. No positive
signature/observation/policy/run trust or release flags are returned.

**Operational boundary:** the later real pilot must choose a supported
delivery mechanism for the independent, post-observation grant while the
approved signing step(s) are still active; GitHub job-start environment
secrets alone cannot update a running step. Both signer instants must be
inside their eventual completed approved signing steps; a coordinated run
or overlapping signing steps are needed if the grant is issued after both
instants. This slice implements the protected input contract and read-only
adapter, NOT live grant delivery, actual protected environment provisioning,
live observation, or signing orchestration. Do not treat synthetic CI as
proof that those operational capabilities exist.

The existing isolated B21 suite reuses the actual one-build artifact and
prints `N4_SYNTHETIC_PROTECTED_POLICY_PROVISION_PASS` (public digests only).
Fixtures exercise the two phases, invalid input/pin/context/expiry/observation
and exact reconstruction for the existing N4.4e verifier. No actual
credentials, genuine signatures or provider transport are used.
