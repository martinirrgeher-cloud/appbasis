# AP26.N4.3b — bounded read-only live target and database preflight

This source candidate extends N4.3a without changing existing production gates,
workflows or any release/DB mutation path. Independent exact-scope CRITICAL
review and operator approval remain mandatory. No production observation has
been performed by this source implementation.

## Controlled execution

`runReleaseLivePreflight` obtains N4.3a's actual attestation, receipt, exact Git
and latest-source-CI evidence, then calls the fixed provider/database observer.
It accepts no pre-verified evidence, callback, custom network URL, arbitrary SQL,
or caller-supplied clock. The independently protected runner MUST supply the
trusted binaries, exact TLS CA, provider account/GET-only token, direct inspection
credentials and approved ACL digest tied to the exact receipt and DB target.

Two complete Cloudflare observations bracket the database observation. Each
reads both fixed ULC Workers, latest 100% deployments, exact version bindings,
all bounded Hyperdrive origins and the production canonical-build canary. Stop
on traffic split, wrong version/build/ingress, aliasing across environments,
shared Hyperdrive IDs, changed deployment/target/configuration, cached/pooled
origins or a foreign receipt. GETs only; no redirects; bounded bodies and time.
Normal observation with four Hyperdrives: 20 provider GETs plus two canary GETs
and N4.3a's ten GitHub metadata reads. Secret values are never copied. Secret
name/type inventory and plain-variable digests do not prove secret contents.

Two schema-only pg_dump pairs (shape without owners/ACL, complete owner/ACL DDL)
and two fixed PostgreSQL catalog reads are compared against the signed baseline
and independently pinned effective ACL fingerprint. Both CLI sessions use
protected direct TLS host/database/inspection-role credentials; commands contain
no passwords; catalog transactions are repeatable-read/read-only, no user rows.
Catalog evidence covers the five production roles, privilege flags, the entire
cluster-wide role inventory and direct membership graph (including grantor,
ADMIN, INHERIT and SET options), the full directional matrix of effective
MEMBER/USAGE/SET/ADMIN paths, global and current-database role settings, and
DB/schema/relation/sequence/column/routine/type privileges including grant
options. PostgreSQL 16+ is required for separate membership options. Global
role/edge changes deliberately invalidate the pin even if they appear unrelated;
implicit provider/owner memberships must be independently reviewed at bootstrap.
Global parameter ACL grants (including PUBLIC and grant option) and effective
SET/ALTER SYSTEM with grant-option rights are captured across all roles and
all visible settings plus explicit custom parameter ACLs. Partial matrices,
missing fields, stale pins or unsafe cross-protected-role membership stop.
The effective ACL format is **`ulc-release-effective-acl-v2`**; V1 cannot be
accepted or silently promoted. This does not prove RLS policy behavior or
arbitrary executable routine semantics. Catalog completeness and native
PostgreSQL tool/role compatibility must still be verified before activation.
A matching DDL hash alone is not an ACL pass.

The provider target/runtime digest format is newly defined here. Bootstrap must
independently review and establish those exact canonical fingerprints plus the
receipt-bound ACL V2 pin (`effectiveAclFormat`, `effectiveAclSha256`,
`receiptSha256`, `databaseTargetSha256`); a candidate-generated fixture cannot establish trust.
The existing receipt's schema dump format, including tool version/options and
outer restriction-envelope normalization, is unchanged. No historical receipt
can be rewritten to manufacture these pins. Standalone inspector/observer
outputs explicitly do not authenticate their supplied baseline.

The actual composed wrapper marks only `live-target-and-schema-match` in the
new separate report after the direct observations, exact identity and bounded
time checks; source/build expiry is rechecked afterward. Remaining stage,
compatibility, recovery, independent-review and personal approval gates stay
BLOCKED. Overall status is always BLOCKED, preflightReady/allowsRelease/
deploymentAuthorized always false. A point-in-time comparison cannot exclude an
unobserved ABA change or replace a future short pre-mutation fence.

## Validation

Synthetic provider/CLI transport and deterministic fixture tests, and an actual
disposable Git repository with the exact replay SQL inventory, verify the
orchestration, request budget, credential handling, fail-closed drift checks
and blocked release state. Synthetic command responses are NOT live evidence or
an actual PostgreSQL execution of the metadata SQL. Existing production gates
and CI workflows are untouched. The opt-in isolated regression script `tooling/ulc-linz-release-live-database.isolated.mjs` executes the exact production catalog SQL using an ephemeral PGlite/PostgreSQL engine (set `ULC_ISOLATED_PGLITE_MODULE` to the absolute entry of the already installed PGlite package and run with Node). It exercises direct/transitive inbound memberships, SET/ADMIN/INHERIT changes, raw and effective parameter ACLs (PUBLIC, group and custom parameter), unchanged signed-pin rejection, and the previous read-only/role/object tests. Native pg_dump/psql/TLS, actual protected read-only provider/database pilot, independently approved trust/receipt bootstrap and independent CRITICAL re-review remain required before activation.
