# AP26.4c – GitHub recovery re-verification attestation (source only)

AP24 draft #1063 stays at `97548a85a6825aced09be853b6829bd0d7f888e1`.
Exact original [CI #7623](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/52276665901),
job 161666574001, synthetic [artifact 18042462766](https://github.com/martinirrgeher-cloud/appbasis/actions/runs/52276665901/artifacts/18042462766),
ZIP SHA256 313af29cea380533de2c7cf105e06990a86351e3c882d240d1687bb1c867b8cd.
Artifact expires 2027-01-04 10:37:17 UTC. Preserve the exact ZIP privately
before expiry; the manual workflow refuses an expired or substituted source.
The original software/PG/compiled checks passed; the final operational
admission step correctly failed. Twenty of 24 isolated checks are reported-pass.

## Separate trusted signer (no private key to manage)

The GitHub-maintained actions/attest action is pinned to the reviewed v4
tag commit 1e69f48acb82d1966a394da916b4c1698aa569d6. It attests the
exact existing ZIP with a **custom recovery verification predicate**, not a
claim that the newly invoked workflow originally built the artifact.
The source is public; no external private signing key or paid GitHub
Enterprise Cloud plan is required for public-repository attestations.
The workflow is manual-only, on exact independently reviewed Main, with
existing protected environment m4-dr (verify its actual independent reviewer
and branch restrictions before dispatch; no secrets referenced).
No execute or checkout of candidate files, dependency install, provider or DB
access, build, deployment, migration, rerun or legacy rollback. A new small
GitHub job is only necessary for actual future signing, not an additional
agent or application Worker. Do not execute this trusted job from a draft.

## Approval sequence

1. Review the separate source-only branch and its exact tree. Existing
   AP24 draft and CI are unchanged. Open/merge the signer source separately
   only after explicit approval and existing source/review gates; **not this GO**.
   A new workflow must be available on the default branch. The signing source
   change is not a new AP24 application build.
2. Independently confirm the protection of m4-dr and the reviewed Main SHA.
   Do not rely on values supplied by the draft or on a self-asserted approval.
3. After separate GO, manually dispatch the dedicated workflow on Main
   with exact reviewed Main SHA and confirmation
   `ULC-AP26-RECOVERY-ATTEST-7623`. It rechecks archive bytes, GitHub run/job,
   exact original failed admission step, successful HTTP and artifact steps,
   CI marker timestamps, manifest, and proof/plan bindings before signing.
4. Verify the resulting signed bundle with `gh attestation verify` restricted
   to this repository/workflow/main ref, independently approved signer digest,
   custom predicate, and GitHub-hosted runner. The helper also validates the
   structured signed claim and max 30-day age. Use exact ZIP and bundle, never
   a pasted assertion or unsigned JSON. The verified output is **only**
   verified-offline-build; provider receipt remains false.
5. The existing Draft verifier's Ed25519 path is unchanged. The separate
   GitHub verifier is the replacement path for this exact historical recovery
   evidence; later source integration must explicitly adopt this authenticated
   result, not hardcode a passed check or extend it to a new untested build.
   No positive operative approval or feature seal from this source change.
   Live compatible bridge, fresh pre-migration checkpoint, real post-schema
   archive and both privacy/erasure proofs remain independently required.

Official docs: https://github.com/actions/attest and
https://cli.github.com/manual/gh_attestation_verify.
