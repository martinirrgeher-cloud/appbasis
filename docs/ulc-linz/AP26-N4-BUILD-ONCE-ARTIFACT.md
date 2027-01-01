# AP26.N4.4b — build-once public upload artifact (source candidate)

The existing protected Production-only runner remains unchanged. Its old
JS-only `bundleDigest` and recovery journal are not attestable upload-ready
artifacts. Never manufacture an N4.2 build attestation from those records.

## Offline vertical slice

Wrangler is already pinned to 4.121.0. Its `versions upload --dry-run --outfile`
command is exercised on an isolated synthetic worker with a fresh HOME, a
minimal environment, no credentials and no provider upload. Capture the
serialized multipart directly, not the contents of an outdir filtered by `.js`.
The bounded parser rejects ambiguous headers, duplicates, unknown MIME/types,
missing entrypoint, noncanonical JSON, unknown metadata and trailing bytes.

Artifact format: big-endian uint32 header length, canonical UTF-8 manifest,
then the exact original multipart part payloads in manifest order. The manifest
binds Source SHA, tree SHA, target SHA256 and separately approved public metadata
SHA256, and part names, filenames, MIME types, byte lengths and SHA256 hashes.
It includes every module, auxiliary binary/map and public metadata byte. The
canonical subject digest is SHA256 of the entire framed file (max 32 MiB,
matching N4.2's current verifier ceiling), not SHA256 of a JS directory or
of a new build. Multipart boundary randomness is transport framing, not a
module change. The offline replay only consumes the verified artifact in
memory, serializes validated headers and unchanged payload bytes directly,
re-captures it and checks complete part equality. This preserves MIME and
filename independently, including filename-less application/json metadata;
random collision-checked boundaries and separately bounded transport
framing prevent replay from silently changing the retained subject.
It exposes neither a provider client nor an upload/auth/signing operation.

Only explicitly supported public metadata and binding types are accepted;
secret bindings and credential-like binding names are denied. A trusted
independent metadata pin and a credential-free build remain mandatory. These
checks cannot discover a secret arbitrarily embedded in source or public-looking
text. Never archive a request with the real authentication secret. The fixture
pin is only a synthetic assertion, not an operator approval or release evidence.
The real production config may require additional reviewed metadata support;
unknown fields must stop, not be silently omitted. Future protected uploader
must insert the exact separately authorized secret without changing the
verified public part projection, and prove that the *actual* provider request
uses those same public payload bytes without a rebuild. No production transport
is introduced here; the old release operator is unchanged.

## Verification and next gate

Existing CI's B21 offline step includes the new synthetic mutation tests and a
real pinned-Wrangler dry-run fixture. The fixture removes source and build
output before replay, proving local transport parity without a second build.
The native N4 and Origin Audit paths stay intact. The pure fixture does not
prove a live request, signer identity, actual app build, approved production
metadata or production eligibility. The real Wrangler fixture must PASS in CI;
no bypass for missing CLI or incompatible serialized format.

Next: verify genuine app public artifact capture in a credential-free isolated
context and review the exact approved metadata, then protected signing and
actual request binding through the existing operator only, with all current
read-only/write gates and run/job readback preserved. Atomic first-successor
ledger/consumer cutover is separate. All release flags remain false. No new
workflow, provider action, ledger entry, release or migration.
