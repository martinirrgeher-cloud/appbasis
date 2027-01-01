# AP26.N4.4a — explicitly typed legacy transition evidence (source-only)

Current release #57 was produced by the existing permanent Production-only
operator. Its retained recovery journal is not the complete historical upload
artifact. The existing bundleDigest is a compiled JS directory digest, not a
digest of complete upload-ready Worker artifact bytes. No retrospective build
attestation, fabricated receipt or implicit genesis is permitted.

## Source candidate

The new path reuses the bounded authenticated GitHub GET reader and the existing
N4 read-only provider/native database bootstrap observer. Independently selected
legacy deployment ID, run ID, workflow ID, source SHA and active Worker UUID are
required. Latest-only deployment/status, exact old payload semantics, original
protected workflow, repository, actor, first attempt, completed job, ordered
successful GO/preflight/build/upload/deploy/record steps and chronology are
checked. The full legacy payload is canonically hashed, not printed. The legacy
status did not require a log URL; an absent URL is permissible for that format
only. A foreign URL, partial/failed latest record, or any replacement stops.
Six bounded GitHub GETs per ledger read (twice around the existing live observer).
No unbounded history traversal or new credential scope. The native M5 and
effective ACL V4 gates are reused without relaxation.

The stable canonical UTF-8 subject kind is ulc-legacy-release-anchor-v1,
containing deployment/status/run/workflow/job IDs, source, active version,
legacy payload digest, explicitly labeled legacyBundleDigest, target/runtime/DB
digests, observed schema contract and effective ACL V4 digest. It does NOT contain
workerArtifactSha256, a generic receipt SHA or a historical replay-manifest
claim: those would assert unavailable facts. The subject digest can be
independently reviewed once, then compared with a fresh observation. No raw
role names, role pins, SQL, credentials, or raw provider payload are emitted.

The observation wrapper and protected signing-input preparation have no
write authority. Only the exact independently approved subject digest can be
prepared for the separate GitHub keyless predicate type
https://github.com/martinirrgeher-cloud/appbasis/attestations/ulc-legacy-release-anchor-v1.
The predicate is explicitly distinct and binds kind, anchorSha256, actual
signer run ID and observedAt. The verifier uses the existing real gh verifier
with exact protected signer workflow and controller digest, main, hosted runner
and repository restrictions plus independent subject/SHA and signer-run pins.
It does not authenticate completion of the signer job or current latestness.
Pure fixture inspection never authenticates any inputs. All release flags
remain false; no output grants a production action.

## Remaining integration (not activated by this source PR)

- Add one reviewed protected entry in existing workflow infrastructure for the
  fresh observation, independent anchor approval, real keyless signing and
  authenticated signer run/job readback. The existing bootstrap remains unchanged.
  Independently confirm the approved ACL/schema/target pins; a stable measurement
  alone does not establish semantic permission correctness outside M5.
- Implement and test genuine build-once upload-ready artifact capture and
  upload-byte binding, without including secret values. Existing Wrangler dry-run
  followed by versions upload is not evidence that the same complete artifact
  was used; do not sign it as such. Prove artifact parity in an isolated
  non-production pilot before enabling the signer or upload path.
- Implement the one-way first-successor check (explicit legacy anchor digest
  and exact predecessor record), then atomic ledger/consumer cutover. The
  existing legacy reader rejects N4 generic records and N4's regular reader
  rejects legacy records; neither is weakened here. No new ledger records until
  the reviewed cutover, no dual active production path. Receipt signing must
  follow actual verified rollout and correct upload/readback.
- Genuine positive attestation, fresh integrated preflight and personal release
  approval remain separately required. No historical Worker deployment/DB
  operation, secret change, new workflow, or production mutation in this PR.

## Test evidence

Existing GitHub/source/live preflight regression suite is extended: old-format
metadata, mismatched source/run/status/step, skipped upload, new format, foreign
repository, ledger movement, canonical subject, independent digest mismatch,
ACL drift and distinct signature predicate. Synthetic GET/gh fixtures establish
read and CLI orchestration only, not a real signed release or authorization.

The existing Origin Audit PR-only path filter covers release/schema source and
the shared M5 contract, so individual future dependency edits also select the
offline tests. Push/scheduled/manual live audit behavior and permissions are
unchanged. The existing native CI wildcard already selects new release modules;
its real Git-diff selector regression includes both new transition files.
