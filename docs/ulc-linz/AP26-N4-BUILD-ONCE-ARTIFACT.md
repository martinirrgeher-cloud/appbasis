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

## N4.4c — actual canonical application offline candidate

The existing B21 CI step also builds the checked-out
`apps/ulc-linz/worker/canonical-protected.ts` exactly once with the pinned
Wrangler `versions upload --dry-run --outfile` command, using the same
config renderers as the current Production-only operator. Four distinct
synthetic Hyperdrive identities, secret-name-only inventory, fresh HOME and
an explicit environment allowlist are used. No live credentials or provider
operations. Exact checkout HEAD and tree are obtained from Git, compared
with the CI checkout contract, and checked again after compilation; tracked
drift and unexpected untracked app/workspace sources fail closed.

The complete rendered Production-shaped config is checked against an
explicit independent offline contract, including target, entrypoint, routes,
compatibility and bindings. Before minting the candidate byte pin, the actual
multipart metadata must match independently specified public binding values,
entrypoint, compatibility flags/date, and supported retention/default fields.
Unknown fields or conflicting values stop. This is not a trusted production
metadata pin; real provider IDs are neither fetched nor accepted here.

The original multipart and independent platform parser must agree on every
emitted part and byte. The compiled canonical health canary is required.
After removing generated config and raw outfile, replay must preserve the
complete artifact (including all emitted auxiliary modules/maps, if present),
and independent parsing must agree again. A modified artifact or source/tree/
target/metadata identity fails. CI prints only the digest, length, part
inventory and identity with `N4_ACTUAL_APP_PUBLIC_UPLOAD_ARTIFACT_PASS`;
the raw bundle is not archived. The marker is required in actual CI, not
inferred from synthetic tests or a green job alone.

No protected signer, production approval, actual provider request, secret
insertion, release-ledger transition, deployment or migration is authorized.
The protected operator and existing workflow files remain unchanged.



### N4.4c metadata correction (CI #7724)

The real-app build succeeded but the semantic fence correctly rejected a field
not in the synthetic fixture. The pinned Wrangler 4.121.0 source
(`packages/deploy-helpers/src/deploy/versions-upload.ts`,
`helpers/create-worker-upload-form.ts` and `helpers/package-dependencies.ts`)
shows that versions upload includes `package_dependencies` by default when
the project has installed dependencies. Keep this public metadata in the
artifact, rather than strip or disable instrumentation.

The parser permits only a bounded, unique list of strictly shaped public
npm names and identical exact declared/installed version pins. The app fence
independently derives the complete expected list from its checked-out package
manifest and direct installed package manifests before compilation, checks the
installed inventory again afterwards, and compares it exactly before creating
the metadata byte pin. Only the existing `@appbasis/*` workspace declarations
with `workspace:*` are excluded; unknown ranges, missing installations, extra
entries, duplicate names, altered versions or unexpected fields stop. This is
not proof that installed package contents were independently signed.

Pinned versions upload also always retains both secret kinds, in addition to
plain_text and json when keep_vars is set; all four kinds and empty annotations
are now mandatory for this actual app case. No secret values may enter the
public artifact. Non-versioned logpush and observability must not appear.
Regression tests cover missing/changed/extra inventory, invalid shapes,
independent installed-manifest drift, byte pin and replay. No production config
or provider changes, and no new workflow.


### N4.4c resolver correction (CI #7725)

The actual metadata now passed the new schema, but strict comparison against
all directly installed versions stopped. Wrangler 4.121.0's
`packages/workers-utils/src/package-resolution.ts` resolves the package.json
export, then the CommonJS entrypoint; it reads the nearest package.json
starting at that resolved directory. An import-only package or an entrypoint
inside a versionless subpackage manifest is therefore absent even if the
direct installed package is present. This differs from a blanket list of
installed manifests.

The offline fence independently reproduces those Node resolution rules using
the exact app project root and absolute generated config path. Every declared
non-workspace package still needs a matching direct installed manifest and
exact version. Only a proven lack of both resolvable exports or a valid
versionless subpackage manifest may exclude an entry, and the complete
included/omitted inventory is compared before and after the single build.
Unexpected resolution errors, path escape, malformed manifests, different
versions and additional or missing compiler-reported rows still stop.
Diagnostics include only independently declared public package names and
mismatch counts, never unknown metadata values. The test exercises actual
Node export resolution on synthetic installed packages, not just mocks.
This remains an offline source proof, not an installed-content signature or
production approval.
