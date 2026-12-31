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
Catalog evidence covers the five production roles, privilege flags, transitive
membership, relevant role settings, and effective DB/schema/relation/sequence/
column/routine/type privileges including grant options. It does not prove RLS
policy behavior or arbitrary executable routine semantics. Catalog completeness
and PostgreSQL version/role/tool compatibility must be verified in an isolated
PostgreSQL pilot before activation. A matching DDL hash alone is not an ACL pass.

The provider target/runtime digest format is newly defined here. Bootstrap must
independently review and establish those exact canonical fingerprints plus the
receipt-bound ACL pin; a candidate-generated fixture cannot establish trust.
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
and CI workflows are untouched. Remaining before activation: isolated real
PostgreSQL catalog query test, real protected read-only provider/database pilot,
independently approved trust/receipt bootstrap, and independent CRITICAL review.
