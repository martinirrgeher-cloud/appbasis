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

## AP26.N4.4g – bounded owner approval delivery (source-only)

The future grant channel is a **dedicated, open, locked issue** in the exact
repository, created by the independently pinned repository owner. No issue,
comment, secret or workflow is created/configured by this source slice.
A separate protected canonical JSON value
`ULC_N4_SIGNING_APPROVAL_CHANNEL` and independently approved
`ULC_N4_SIGNING_APPROVAL_CHANNEL_SHA256` bind format
`ulc-n44g-approval-channel-v1`, repositoryId, ownerId, ownerLogin, issueId,
issueNumber and the exact protected intentSha256. The fixed repository and
owner numeric GitHub IDs must match. No caller-supplied URL, fallback grant,
repository, credential or clock is accepted by the runtime adapter.

The owner approval comment begins with `ULC_N4_SIGNING_APPROVAL_V1` and a
single newline; the rest is exact canonical JSON with format
`ulc-n44g-owner-approval-v1`, grantJson (the exact N4.4f grant JSON string)
and grantSha256. Only public digests, run IDs and timestamps belong in the
grant. **Do not post the static intent, secret values, tokens, private data
or raw artifacts to GitHub.** The authorized operator independently approves
the grant and final policy digest; a candidate-generated hash is not approval.
The dedicated channel is for exactly one grant; missing, malformed, ambiguous,
foreign or paginated/incomplete inventories stop. No selection of a newest
comment or historical fallback. Authenticated owner ID/login/type and OWNER
association, no GitHub App author, repository/issue/comment URL and numeric
identity, unedited visible timestamps, approval/posting chronology and expiry
are required. The approval is posted within 30 seconds of its claimed approval
instant (GitHub timestamp rounding allowed), and the previous five-minute
observation-to-grant-expiry limit still applies.

The existing bounded authenticated GitHub GET reader reads the issue and
complete bounded comment inventory, both independently pinned active first
attempt signer runs and their jobs, the exact comment by ID, and the final
issue/comment inventory. It refuses redirects, non-GET operations, malformed
responses or drift. Signer workflow/controller, repository, actor and
triggering actor, main branch, exact job inventory, ordered successful
prerequisites, currently active approved signing step and claim chronology
must match. The existing N4.4f adapter binds the exact legacy observation
predicate, artifact/config and reconstructed v1 policy. Either two overlapping
runs or a single coordinated run/job can prepare the two distinct subjects.
The source adapter is not wired to a workflow; a missing approval stops
immediately. A future operator-controlled bounded wait/delivery sequence
inside the signing step still requires separate authorization.

The result includes a public digest-only receipt binding the channel,
comment ID/body digest, grant/policy and actual run/job IDs. The runtime
adapter may assert that the authenticated GET reads succeeded; it does not
authenticate the static protected environment or supplied live observation,
verify a real signature, prove completed signer runs or authorize release.
Synthetic fixture inspection never asserts authenticated reads.

**Replay/immutability limits:** exact run/attempt/intent/observation/time
binding prevents foreign or expired grant reuse, and repeated reads must
have the same receipt for an unchanged grant. Two snapshots and direct
read detect visible edits or deletion during delivery. GitHub comments are
not immutable storage: edits within REST timestamp precision, or deletion
before the first read, cannot be ruled out by this mechanism. Readback is a
point-in-time observation, not an atomic pre-signing fence. A repeated
read of the same unexpired grant is intentionally idempotent and
`consumptionVerified` stays false. Durable single-use/retained receipt and
post-signing readback must be bound before any real signing authorization;
do not infer them from this synthetic slice.

The unchanged isolated B21 suite reuses the actual one-build artifact and
prints `N4_SYNTHETIC_PROTECTED_APPROVAL_DELIVERY_PASS` matching the N4.4f
intent/grant/policy digest and artifact. Pure fixture and synthetic GET
transport tests cover foreign/edited/ambiguous/missing/stale grants, wrong
runs/jobs/steps, alternate grant sources and changed direct read; no real
approval, genuine signature or protected production mutation is performed.

## AP26.N4.4h — consolidated final source chain (no operational enablement)

One coordinated signer run/job, attempt 1, prepares both subjects. The
final controller reserves a unique name derived from the exact stable legacy
anchor, retains the complete canonical owner approval receipt, intent, grant
and reconstructed policy, and writes a separate sign-start fence. No grant
re-use, automatic restart or overwrite is permitted. A failed/ambiguous
write, missing readback, or changed predecessor blocks the path; a human
reconciliation decision is required, not deletion of a marker. Retained
approval data contains no secret-bearing HTTP upload body and must stay in
the protected ledger (not logs). Rehydration checks both intent/grant pins,
the original owner body digest and final policy digest; expiry remains the
preparation deadline, while readback must still meet the original build
expiry and exact completed run/job evidence.

The source GitHub store creates an annotated tag object and atomically
creates its unique `refs/tags/ulc-n4-<legacy-anchor-sha256>-<stage>` ref;
a conflict/unknown outcome fails closed. It never PATCHes or DELETEs a ref
and verifies exact readback. This is a proposed protected storage transport,
not proof of existing repository rules or resilience against administrators.
N4.5 must independently verify a namespace with restricted creation and
no update/delete/bypass, absence of tag-triggered release, exact real
readback, independently protected pins and signer context before any use.
A synthetic REST fixture cannot establish any of these properties.
The protected source entrypoint brackets authenticated approval retrieval
with fresh independent legacy observations, then reserves and returns only
the two proposed unsigned inputs and digests. The protected readback
entrypoint uses the existing real CLI signature verifier and completed
signer run/job checks, keyed to independently pinned reservation and
sign-start records. Neither entrypoint is wired into the live workflow.

The common exact upload request builder reconstructs the approved public
multipart artifact and re-parses the complete byte projection, with only
the one secret binding appended. No actual provider call is made; CI
provides reserved synthetic secrets only. The end-to-end fixture creates
reservation, sign-start, readback, upload-start, activation-start and first-successor cutover
records, rejects changed live predecessor or wrong new version and binds
the first ordinary receipt to a separately typed legacy link, never
pretending the old legacy receipt was an N4.2 signed receipt. The cutover
record is one create-only ledger operation, not a distributed transaction
across the GitHub and Cloudflare services; provider activation and ledger
publication require independent LIVE evidence, reconciliation on uncertain
outcome, and explicit production GO.

The actual Wrangler App artifact travels through the same fixture chain in
the existing one-build CI test; all authenticity and authorization flags
remain false. New marker: `N4_SYNTHETIC_FINAL_SOURCE_CHAIN_PASS`. Local
contract tests simulate concurrency, disputed/missing records, failures at
each phase, replay, altered artifacts, signer IDs and provider version.
The live release-controller integration, provisioning, genuine signing,
provider upload/traffic operations, genuine receipt signing/publication,
and verified first-successor adoption remain blocked until their separate
protected operational gates. No workflow, real signer, provider mutation,
migration, or deployment is enabled or executed by this source PR.

## N4.5 — protected configuration preparation

The public ledger stores only the SHA-256 digest of each canonical protected
record as the annotated tag message. It never submits the private record to
the tag endpoint, even for an unreferenced tag object. Readback checks the
public digest, an independently pinned expected digest and exact retained
private bytes. The protected approval channel V2 likewise publishes only a
grant digest after its fixed marker; signed-intent/grant bytes and reservation
records require independent protected delivery. V1 remains synthetic only
for regression fixtures; the real adapter rejects it.

The configuration contract requires two independently pinned active tag
rulesets: creation limited to the designated integration, and update/deletion
prohibited without bypass. The read-only verifier checks the actual repository
identity and complete ruleset inventory before ledger operations. The
existing production workflow has a mutually exclusive, protected, manual
configuration-only mode. It checks the exact main invocation and workflow
trigger inventory and actual ruleset contract, with contents read only.
It cannot sign, create ledger records or access the provider. No new workflow
is introduced.

A configuration PASS proves only ruleset/trigger agreement. Writer
capability, protected retention and delivery of run-specific private inputs
(including timing of their availability), authentic signatures, and provider
operations require separate actual verification. In particular, matching
private reservation bytes must be available before consumption; a digest
alone is not sufficient. Missing or divergent inputs stop. The preparation
mode intentionally has no signing or deployment authority. No real
configuration, writer credentials or signing inputs are created by this source.

### Administrative readback separation (N4.5 correction)

The GitHub ruleset API does not expose bypass actors to a credential that
cannot edit rulesets. Therefore the production workflow MUST NOT be given
administrative permission or an administrative credential for inspection.
The owner performs a separate, GET-only observation from the reviewed
exact Main checkout on a trusted local machine. The observer checks the
authenticated owner, administrative permission, exact Main before/after,
and two stable complete ruleset reads. Missing bypass fields are a STOP,
not an empty list. The local observer command is
`node tooling/ulc-linz-release-ledger-config.mjs --admin-observe <private-output-path>`.
It uses an explicitly supplied local-only admin credential; never commit,
publish, log, or transfer this credential to Actions. Use a short-lived,
repository-scoped credential, remove it from the local process after
inspection, and revoke it when no longer needed. The output path must be
private and outside the checkout; creation is exclusive. Only the digest is
printed. Do not use the command before reviewing the exact local source.

The canonical private observation and its independently supplied SHA-256
pin are delivered through the protected environment, never a public issue,
artifact, tag or log. The existing configuration-only job checks the exact
protected Main invocation, source and policy pins, maximum 15-minute age,
complete observation shape, current Main before/after, current visible
ruleset inventory and revision fields, plus the workflow trigger fence.
Any visible bypass fields must also match. It has only contents-read
permission and never receives the admin token. Administrative snapshot
agreement is **not** continuous verification of hidden bypass state, does
not authenticate a signature, and grants no writer/signing/release authority.
Even a successful preparation run does not replace the live full-bypass
check in the ledger writer; if that check cannot be made with the intended
writer architecture, the writer remains blocked. No live administrative
readback, configuration or protected secret provisioning is executed in CI.
