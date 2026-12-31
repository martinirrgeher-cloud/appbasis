# AP26.N4.2a — attested release and build input identities

Source-only verifier, no signer, no new key management, no workflow or
production admission changes. This is the first slice of N4.2; latest receipt
selection, authenticated GitHub run/job evidence and protected integration
are N4.2b, not implicitly provided by a signature.

## Subjects and predicates

Use the project's existing GitHub keyless attestation approach (AP26.4c),
with new, explicitly distinct predicate types:

- https://github.com/martinirrgeher-cloud/appbasis/attestations/ulc-release-receipt/v1:
  subject is the exact canonical UTF-8 receipt JSON bytes. Fixed keys in
  order: kind, sourceSha, treeSha, workerArtifactSha256, runtimeConfigSha256,
  targetSha256, schema, activeWorkerVersion, previousReceiptSha256, runId,
  recordedAt. Schema contains replayManifestSha256 and contract (format,
  shapeSha256, ownerAclDdlSha256). The signed predicate binds kind,
  receiptSha256, sourceSha, targetSha256, runId, recordedAt. Predecessor
  digest is required; no implicit zero/genesis or legacy bootstrap.
- https://github.com/martinirrgeher-cloud/appbasis/attestations/ulc-release-build/v1:
  subject is the complete opaque upload-ready Worker artifact bytes, not a
  rebuild or only a source file. Predicate contains kind (ulc-release-build-v1),
  all common identity fields including exact artifact hash, runId, issuedAt,
  expiresAt. Candidate build evidence digest binds the fixed canonical
  identity, build timing, run ID and trusted signer identity.

The real verifier invokes a trusted installed gh with attestation support,
  using the same exact repo, main source ref, approved controller SHA as
  source and signer digest, workflow certificate identity, predicate type and
  GitHub-hosted-runner restriction as AP26.4c. Each supplied bundle and its
  subject are copied once to a private temporary directory and removed even
  on failure. No caller-supplied verifier callback, pre-verified JSON or clock
  is accepted by the real verifier. A separate pure semantic inspector has
  both signature flags false and can never authenticate a caller assertion.

## Trust boundary

The protected execution environment must independently provide approved
receipt and build signer workflow paths/controller SHAs, target digest and
maximum build age (positive, at most 30 days). This is trusted policy, not
candidate data, and no operational freshness value is activated here.
Use a trusted executable and PATH, GitHub CLI version and runner, independent
of candidate code; do not let an untrusted build change them. CLI invocation
can read GitHub trust material via its authorized context; no signing,
deployment, provider/DB writes or external key service is performed.

The CLI's actual cryptographic verification is necessary but not sufficient
for production admission. The signer workflows still need a separately
reviewed implementation and protection. Verify the last durable deployment
receipt, full authenticated receipt chain/bootstrap, run/job and reviewed
source provenance, exact artifact availability and live target/active
Worker/schema compatibility before considering preflight. Receipt age
alone does not make an old receipt latest. Build expiration uses real
current time in the real verifier and a fixed explicit clock in unit tests.
Both output release authorization flags and latestReceiptVerified remain
false. Receipt/build signature flags become true only after both real CLI
invocations succeed and claims match; no active release caller is added.

## Tests and limitations

Pure tests cover exact subject digests, mismatched predicates and target,
duplicate receipt JSON fields, unknown extra claims, expiry boundaries,
future times, signer configuration and scope. CLI orchestration is tested
using an explicitly fake executable in an isolated temp directory: exact
subject bytes, file permissions, signer/predicate arguments and failed
process rejection. It is not a cryptographic signature test. The local
GitHub CLI installed for development lacks attestation support; genuine
GitHub-signed positive evidence must be verified in the separately approved
protected integration/pilot. No key, workflow or real attestation is created
by this PR. Existing CI contract entry is extended, not replaced.
