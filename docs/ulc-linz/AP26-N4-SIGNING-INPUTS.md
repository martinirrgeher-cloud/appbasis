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

## N4.5 — single-operator protected ledger preparation

The public ledger stores only the SHA-256 digest of each canonical protected
record as the annotated tag message. It never submits private record bytes.
The protected V2 approval channel likewise carries only a grant digest
publicly. Private approval, policy, and reservation material must be
independently retained. An existing tag, even with the expected digest,
cannot replace independent verified evidence or authorize a retry.

For the single-administrator repository, use the existing GitHub Actions
job token, not a separate GitHub App, deploy key, or persistent writer token.
Configure exactly one active tag ruleset for the ledger namespace:
updates and deletions restricted, no bypass actors. There is deliberately
no separate creation restriction or exclusive writer identity. Another
repository writer could create a marker and cause a terminal conflict.
This availability risk is accepted for the single-operator model;
the marker alone is never evidence of authority. Atomic ref creation
must succeed, exact readback must match the reviewed source and digest,
and every existing approval, run, signature, artifact and release gate
remains independent. No automatic retry or tag overwrite is allowed.

Once, the owner observes the complete ruleset using the reviewed Main
checkout on a trusted local machine with a short-lived repository-scoped
administrative credential. The observer uses GET only, checks authenticated
owner and administrative permission, exact Main before/after, and two
stable complete reads. Missing bypass fields during administrative
observation stop; the empty list must actually be observed. Set the
local ruleset ID and run
`node tooling/ulc-linz-release-ledger-config.mjs --admin-observe <private-output-path>`.
The private output must be outside the checkout; creation is exclusive;
only the digest is printed. Review the exact local source before giving it
credential access. Do not send admin credentials to Actions, commit them,
or publish the record. Remove/revoke the local credential after use.

The protected canonical observation and independently supplied SHA-256
pin are the only two ledger configuration secrets. Its embedded policy
identifies the exact immutable ruleset. The existing mutually exclusive
configuration-only job is contents-read only. Initial configuration
preparation requires an observation for exact Main no older than 15
minutes, reads current Main before and after the current public rules,
checks exact rule identity, conditions, revision timestamps, and workflow
trigger inventory. Ruleset REST revision timestamps accept UTC and numeric
offsets and are normalized to canonical UTC, preserving up to nine fractional
digits without rounding. Invalid calendar values, unknown offsets or excess
precision stop; a representation-only change is not revision drift. The
same protected baseline is reusable on later
releases if the actual visible rule revision and policy are unchanged;
a changed revision requires a new owner observation. Visible bypass
fields, if present, must match. This does not prove continuous hidden
bypass state or exclude deliberate same-revision administrative tampering;
the single owner controls ruleset administration. No exclusive writer
identity or verified writer capability is claimed.

The actual writer adapter is restricted to the exact owner-initiated
first-attempt existing production job and Main source. It rechecks current
rules before each store operation and rejects source/readback drift.
The workflow is NOT granted contents-write in this preparation source,
and no existing release mode calls this adapter. To enable it later,
the protected job must pass the real writer/retention/signing integration
and all existing release gates. No live administrative readback,
configuration, key generation, signing, production write, or deployment
takes place in CI or this source change.


### Standalone protected signing pilot (N4.5)

The existing manual workflow has a mutually exclusive test-only dispatch
confirmation `ULC-N4-SIGN-PILOT:<exact-main-sha>:<preparation-run-id>`.
Only the owner, first attempt, exact Main, and protected m4-dr environment
are accepted. The prior successful configuration-only run must have
the same source as the pinned administrative observation (the successful
preparation run is not proof of the current secret bytes); the current
rules, policy pin and workflow triggers are checked independently both
before signing and before verification. An absent, unsuccessful, retried
or foreign preparation, production job not skipped, or current rule or
Main drift stops. No new administrative token or observation freshness
requirement is introduced for unchanged rules after initial preparation.

The job constructs only a canonical, public synthetic test subject and
its distinct `ulc-signing-pilot/v1` predicate, bound to the exact source,
pilot run and prior preparation run/job. It uses the same pinned GitHub
keyless attestation action as the recovery verifier, with no registry or
attestation storage record. The existing GitHub CLI verifier checks
the exact subject, claim, repository, source/ref, signer workflow/digest
and hosted runner identity. The transient bundle and test files are not
a release ledger, a build or legacy attestation, a production signature,
or provider authorization. The only successful pilot marker is
`N4_ISOLATED_SIGNING_PILOT_PASS` after real verification. Initial preparation,
production execution and pilot dispatch are distinct. No publish, tag
creation, production configuration, migration, upload or deployment is
performed by the pilot. CI tests only synthetic inputs and a fake CLI;
the real action is never invoked by PR/push CI. Real signing requires a
separate exact Main manual dispatch and protected environment approval.

### N4.6 coordinated production-signing contract (source foundation only)

A future protected release signing job in the existing manual workflow
requires a single exact owner/first-attempt run and three explicitly
skipped sibling modes (production-only-worker, n4-pilot-preparation,
n4-signing-pilot). A missing or unexpected sibling, an executed skipped
job, duplicate job/step, foreign triggering actor, or failed step stops.
This exception is confined to the pinned existing workflow ID, path,
owner and exact reserved job name n4-release-signing; legacy signer
policies retain their original all-success inventory rule.

The common reservation step is named Reserve protected release signing.
Both unsigned claims are created during that step; later, the two distinct
attestation steps Attest approved legacy anchor and Attest approved public
build must succeed in order in the same completed first-attempt job. A
claim may not be retroactively assigned to either signature step. Both
signers share the exact same independent policy, owner, run, job and
prerequisite inventory; only the distinct signing step differs. The
future signer ledger context is reservation-only, never permitted to
write/read upload, activation or cutover markers. The existing production
writer context and signature predicates remain separate.

These source regressions exercise the complete synthetic reservation,
signature readback, exact upload and activation chain without granting
release authority or enabling a job. **Operational integration is still
blocked.** In particular, the v2 private grant and retained reservation
currently require protected values including a live run/job and comment
identity plus exact fresh observation times. Ordinary GitHub environment
secrets are supplied at job start and cannot safely be assumed to provide
new values to an already active signer step. An independently authenticated
run-bound delivery/retention mechanism must be established before wiring
the real signing job. The completed signature evidence must then be
bound to the actual existing production preflight, provider write fences
and independent activation/readback/receipt publication. No existing
production path is made eligible by this source-only foundation.

### N4.6 protected owner dispatch and encrypted reservation retention

The owner authorized publishing encrypted GitHub Actions artifacts (the
repository is public). The new reservation protocol uses a random 256-bit
key in protected environment secret `ULC_N4_RETENTION_KEY`, encoded as
64 lowercase hexadecimal characters. Do not generate or print a live
key in CI or place it in any repository artifact. The implementation uses
HKDF-SHA-256 (fresh 256-bit salt) plus AES-256-GCM (fresh 96-bit nonce,
128-bit authentication tag), and authenticates the fixed repository ID,
exact Main/controller SHA, signer run ID, signer job ID, legacy anchor
SHA-256 and independently pinned canonical reservation SHA-256. No
plaintext, key or unredacted exception is written to the public archive.

The proposed protected owner dispatch confirmation is
`ULC-N4-RELEASE-SIGN:<exact-main-sha>:<protected-intent-sha256>`.
The reviewed existing workflow must set the exact run display title from
that input. The private intent and independently pinned digest still
originate inside the protected environment. The real adapter double-reads
the owner/triggering actor, run title, Main, attempt, active reservation
step, and exact job inventory using GitHub API. It derives the bounded
private grant after the authenticated live observation, rather than
assuming an environment secret can be updated while the job is running.
The same immutable intent pins both distinct unsigned subjects, candidate,
metadata, target and signer rule. A separate receipt format distinguishes
owner dispatch approval from the old locked-comment protocol; its original
dispatch time and title are re-checked during completed signature readback.

The protected coordinated reservation writes only
`reservation.n46.sealed` to a new private runner-temp directory and
creates the digest-only immutable reservation tag. It does NOT return
signing inputs or create a sign-start marker. The reviewed workflow must
upload only this one ciphertext file under the exact name
`ulc-n4-private-reservation-<signer-run-id>`, without overwrite.
A later step must call the independent remote readback adapter: exact
artifact list and run/branch/repository identity, immutable archive ID,
size and SHA-256, strict HTTPS Azure blob redirect with no forwarded
GitHub credential, single ZIP member without extraction, authenticated
decryption, second inventory read, and current immutable tag verification.
Only then may the signer call the create-only sign-start fence, within
the original approval expiry. Expired, absent, replaced, ambiguous,
corrupted, wrong-context, or unauthenticated artifacts stop; no plaintext
fallback for coordinated release signing. GitHub artifacts can expire:
absence is a terminal stop, not an authorization to retry.

Local source tests use real encryption and a real ZIP with synthetic
REST/run records; no real artifact publication, real signing or provider
operation is performed. The completed-signature readback and exact-upload
preparation adapters now use the same protected retention reader.

**Operational wiring is not completed by this change.** The current
workflow remains unchanged and cannot execute the proposed dispatch.
Before enabling a production signing or upload mode, integrate the real
canonical application build and private signed-subject/bundle transport,
the existing source/backup/restore/provider gates, the explicit separate
signer/release dispatch rule (the existing production controller rejects
multiple dispatches for one SHA), actual exact-body provider upload and
version readback, activation, and authenticated generic receipt publication
and next-predecessor selection. These must be tested together; do not
relax the existing production guard or enable provider mutation on the
basis of these synthetic proofs. No configuration or live change has
been performed.

### N4.6 first-successor workflow integration

This section supersedes the earlier "workflow remains unchanged" statement.
The existing protected Production-only workflow now has three independently
owner-dispatched modes, sharing its original concurrency lane and environment:

1. `ULC-N4-RELEASE-PREPARE:<main>`: reuse the exact reviewed source, backup,
   restore and live admission; capture the actual production Wrangler dry-run
   multipart bytes and compare JS parity to the offline Stage build. Retain
   the proposed unsigned candidate as an authenticated encrypted artifact.
   No provider writes or signing.
2. `ULC-N4-RELEASE-SIGN:<main>:<intent-sha256>:<preparation-run-id>:<candidate-package-sha256>`:
   exact prior successful job and encrypted candidate readback, live anchor
   observation, single reservation, separately verified retained reservation,
   immutable sign-start, two keyless attestations and encrypted signed package.
   No upload or activation. The exact next confirmation is in the successful
   run's summary.
3. `ULC-N4-RELEASE-APPLY:<main>:<signer-run-id>:<signed-package-sha256>`:
   independently verify the completed signer run and both signatures; repeat
   source, backup, restore and live preflight. Never rebuild. Use the exact
   signed public multipart artifact with the transient protected auth secret,
   read back every uploaded module and the immutable live configuration,
   activate exactly the new verified version at 100%, observe native live
   database/schema/ACL and source, attest the final receipt, retain and
   independently read back the encrypted receipt package, create the
   cutover digest tag and publish/read back the generic release deployment
   receipt. No new workflow or migration is introduced.

All private artifacts use separate authenticated encryption domains and
the existing protected retention key. Artifact retention is 30 days;
missing evidence, drift, repeated dispatch or unknown mutation outcomes
stop. The recovery journal is scrubbed. The protected bootstrap policy
must independently bind the exact reviewed Main controller SHA and live
legacy source/version; configuring or updating it is a separate operation.

Scope: this is the **first legacy-to-generic Worker-only successor**.
Only the exact historical AP18 existing-upload recovery and separate V28 migration modes remain separate. The old normal Production GO is rejected by both the workflow and the executable controller, even before the first generic receipt; all new Worker updates require N4 prepare/sign/apply.
The old automatic source admission cannot yet select an already-generic
receipt as the predecessor of another release; absence of eligible legacy
proof stops rather than falling back. Do not claim repeatable generic
successor operation, or enable any genuine provider/signature operation
on the basis of local synthetic tests alone. Existing CI must validate
the exact changed head, followed by the agreed security review and
separate live approvals.

### N4.6 repeatable generic Worker-only successors

This supersedes the first-successor-only source-admission limitation above.
A completed generic release publishes the canonical receipt hash, direct
predecessor hash, exact completion and signer run IDs, ciphertext package
plaintext commitment, and cutover commitment. The existing immutable
ledger additionally pins the completion-package commitment. The encrypted
v2 completion archive includes the exact receipt and its bundle, public
build artifact and bundle, distinct predecessor observation and bundle,
upload policy/configuration, and authenticated V27/V28 runtime lineage.
No auth secret is retained in the public build artifact or package.

A subsequent protected preparation/sign/apply reads the latest deployment
and its sole success status, exact completed owner first-attempt apply and
signer jobs, both immutable tag commitments, and exact historical encrypted
archive identity. It re-verifies all three signature subjects, the historical
build's validity **at its signed completion time** (not fresh upload
authority), exact source tree, artifact bytes, and source/CI/review chain.
The previous provider executable is independently compared to the retained
artifact. A fresh native provider/database observation compares live source,
version, runtime target, schema and effective ACL with the authenticated
prior evidence. A distinct generic predecessor subject and predicate bind
the direct previous receipt digest, which is carried unchanged into the new
receipt. The old legacy transition remains a distinct first-successor type.

The scope is the established V27-post/V28 Worker-only lane, preserving the
existing source, V28 activation lineage, functional, compiled bundle,
backup/restore and live gates. No schema/ACL/restore contract change or
recovery is permitted by this path. Every new source still needs its own
review, CI, prepared artifact, independently approved sign/apply and exact
bootstrap policy revision. No prior signature authorizes new bytes.

Retention: the final encrypted Actions artifact is temporary handoff only.
Before publishing the successful completion record, the existing protected
apply job creates a ciphertext-only Git blob, one-file tree and detached
archive commit with the exact source as its sole parent. Its create-only
annotated tag `ulc-n4-<anchor>-receipt-archive` is covered by the existing
immutable tag ruleset. The SHA-256 archive commitment binds the repository,
source, run/job, anchor, receipt, package, cutover and exact Git object and
ciphertext identities. The job must fetch, verify and decrypt the archive
again before the success record can contain its archive commitment. After archival, the controller rechecks source and run admission, exact uploaded bytes, live Production and unchanged Stage versions/bindings, origins and main. After creating the non-successful deployment row, a final native database schema/ACL/target and provider/source fence must pass before publishing success. Drift stops publication without automatic retry or rollback.
Subsequent releases require this commitment and the immutable archive;
there is no fallback to expired Actions artifacts or unsigned evidence.

Only authenticated ciphertext is written to the public repository, using
the existing protected retention key with fresh HKDF salt and AES-GCM
nonce. No branch or workflow is added. Git storage grows with each release;
the ciphertext is publicly retrievable, so the owner must retain the
original key securely (including backup) and must not discard an old key
without an independently approved migration. Durability depends on retaining
the repository, immutable tags, key and existing GitHub run metadata.
Missing, conflicting, altered or unreadable archives stop the release.
No real archive, signature or release is created by the synthetic tests.

### AP26 technical maintenance checkpoint (no production release)

The first Prepare attempt on `b80f8f6e4fae069f0ed49e83625284ad250383ea`
failed before a live read: 27 source-maintenance squashes exceeded the former
regular four-squash corridor. The signed live source stays unchanged. AP26
is source maintenance, not a feature update, and must not manufacture a new
live receipt, Worker version, functional acceptance or deployment.

The exact 27 historical PRs are bound to their linear immutable squash and
review-head identities. Existing CI replays each exact historical source tree,
applicable PR gates, Main CI and independent clean bot review on the dedicated
checkpoint PR. Canonical build applicability is reconstructed from each
historical workflow's actual path filter; a non-triggered historical build is
not a fake PASS. A required canonical build always needs the real job/log.
No historical owner functional acceptance is invented for source-only changes.
The checkpoint CI proof records only identities and review inventory digests;
it has `allowsRelease:false`. It is not a signature, deployment or substitute
for the independently reviewed and merged checkpoint PR itself.

The next actual App update must still satisfy every regular runtime, review,
functional, current CI, native DB, backup/restore and protected three-phase
release gate. Only with the exact existing live source, 27-segment prefix and
next independently reviewed checkpoint PR may the controller consume the
checkpoint's authenticated successful first-attempt CI proof. It re-reads all
27 historical review inventories at each source fence and rejects any drift;
missing/expired checkpoint logs stop. The historical CI results are retained
source-maintenance evidence, not fresh operational admission. The latest
signed live source is never advanced by a maintenance-only commit. The whole
chain remains bounded to 32 linear squashes and the active corridor to four.

The source-only checkpoint has its own one-pass REST budget. The future
release reserves separate explicit admission/preflight/upload/deploy budgets
for the checkpoint and active segments, including 81 review re-reads per
plan. The real authenticated remaining quota is mandatory; a standard 1000
core allowance fits a checkpoint plus one real app squash, not an unbounded
number of additional fixes. A larger pending chain stops before provider work.
No new workflow, token, signature right or provider operation is introduced.
