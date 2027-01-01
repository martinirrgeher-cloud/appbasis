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
Catalog evidence covers the existing owner, application, backup and protected
retention roles, the three M5 NOLOGIN security event groups (ingest, cleanup,
read) and their distinct credential-specific login members. Each login must have
exactly its non-admin direct INHERIT/SET group binding; unexpected group/login
or any unauthorized inbound/outbound membership at the protected boundary stops.
The ownership of the exact public security-log table, sequence and zero-argument
purge function must match the pinned inspection owner. Only one M5 creator
back-reference per protected role may be present, granted by a catalog superuser
with ADMIN=true, INHERIT=false, SET=false; no operational owner path is exempt.
All explicit grants **into** the verified object owner are rejected, including
those to superusers or NOLOGIN roles. Every effective MEMBER/USAGE/SET/ADMIN
path into that owner from a non-superuser is rejected, including indirect paths.
There is no assumed provider-role name exception. PostgreSQL's inherent
superuser paths are allowed without an explicit grant; the implicit database-owner
membership in `pg_database_owner` is outbound, not an inbound grant. Other
outbound owner/provider edges remain fully fingerprinted; outbound M5 creator
edges must satisfy the exact conditions above. Provider-specific inbound grants,
if any, need an independently established contract before they can be admitted. The production Hyperdrive app and
security-ingest identities are checked against the catalog using internal
role digests; cleanup and read are separately pinned by independently verified
credential identity, not learned from the catalog. Raw role names and role
digests are not printed in bootstrap logs. An independent raw catalog object
inventory, literal pg_ exclusion, and version-specific exact privilege fields
are required for every measured role; identical holes in all privilege matrices
are rejected.
The catalog captures privilege flags, the entire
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
The effective ACL format is **`ulc-release-effective-acl-v4`**; V1/V2/V3 cannot be
accepted or silently promoted. This does not prove RLS policy behavior or
arbitrary executable routine semantics. Catalog completeness and native
PostgreSQL tool/role compatibility must still be verified before activation.
A matching DDL hash alone is not an ACL pass. Before either candidate bootstrap
or authenticated comparison, the same M5 protected-object contract used by
the existing M5 verifier is applied to the read-only catalog. The exact
non-owner direct grant set (including column ACLs, default PUBLIC privileges,
grantors and grant options) must match; unauthorised outsiders and PUBLIC,
missing grants and delegated grants stop. The effective matrix must also
match for the application, backup, retention, three groups and their three
independently bound login roles, including inherited table SELECT on columns.
The protected table must include id, recorded_at and all M5 ingest columns.
It must be one ordinary permanent table: a separate read-only catalog query
checks relkind, relpersistence, relispartition and both directions of pg_inherits.
Any inheritance/partition relationship (including pending detach) stops before
either reference or comparison; partition support would require a separately
reviewed M5 contract. The same closed object boundary rejects external
rewrite dependencies directly referencing the log (including views/materialized
views that would otherwise provide independently grantable read access). A
transitive view chain must contain a first direct dependent rewrite. This does
not prove arbitrary dynamic SQL or function semantics. Other tables'
hierarchy is not restricted by this gate.
The application, backup, protected-retention and three independently bound
security logins must have effective CONNECT on the exact database and USAGE
on public. This checks necessary operational ACL prerequisites, not credential
validity or actual RLS/routine behavior.
Other tables retain generic inventory/fingerprint semantics; new protected
columns inherit only approved table-level privileges, not new ingest rights.
The v4 format is still unmerged; the corrected digest includes direct grants
and cannot match a pre-correction candidate. No old candidate may be approved.

The provider target/runtime digest format is newly defined here. Bootstrap must
independently review and establish those exact canonical fingerprints plus the
receipt-bound ACL V4 pin (`effectiveAclFormat`, `effectiveAclSha256`,
`receiptSha256`, `databaseTargetSha256`, `securityRoleTrust`); a candidate-generated fixture cannot establish trust.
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
and CI workflows are untouched. The existing native CI job also runs the complete shared isolated catalog scenario (23 checks, ending with an explicit `RESULT`), reusing its disposable PostgreSQL container after recreating only the synthetic database and roles. No extra job or dependency is required. The opt-in isolated regression script `tooling/ulc-linz-release-live-database.isolated.mjs` executes the exact production catalog SQL using an ephemeral PGlite/PostgreSQL engine (set `ULC_ISOLATED_PGLITE_MODULE` to the absolute entry of the already installed PGlite package and run with Node). It exercises direct/transitive inbound memberships, SET/ADMIN/INHERIT changes, raw and effective parameter ACLs (PUBLIC, group and custom parameter), unchanged signed-pin rejection, and the previous read-only/role/object tests. Native pg_dump/psql/TLS, actual protected read-only provider/database pilot, independently approved trust/receipt bootstrap and independent CRITICAL re-review remain required before activation.

## Existing protected Origin Audit — manual N4 mode (source candidate)

The existing `ULC Linz – Canonical production origin audit (read only)`
workflow gains a separate choice `n4-live-preflight`. Its default remains
`origin-only`; the scheduled audit (cron, old commands and credential scope),
normal manual audit, push paths and production release operator remain unchanged.
The N4 job is manual-only on `main`, first attempt, with exact reviewed full
`expected_head_sha` and confirmation `CHECK-ULC-N4-LIVE-ONLY`. The old audit jobs
are skipped for this mode, and no new workflow is created. PRs run only offline
regressions. The existing `m4-dr` protection must be independently confirmed
before use. The job token has contents/actions/deployments/attestations **read**
permissions only; no signing, upload, deployment or provider-write permissions.

The runner needs these independently controlled **environment secrets**, not
workflow inputs, fixture values, source commits, chat messages or log entries:

- Existing `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN`: confirm the token
  has Workers and Hyperdrive GET/read permissions and no mutation privileges.
- Existing `ULC_LINZ_PRODUCTION_OWNER_DATABASE_URL`: must be the independently
  confirmed direct `neondb_owner@.../neondb` endpoint (port 5432, not pooler).
  This is an owner identity, not a read-only role. The exact fixed queries,
  native client commands, default read-only transaction, `verify-full` TLS,
  channel binding and protected code/runner boundary constrain its use here.
  Never copy the migration or deploy token to this mode.
- `ULC_N4_POSTGRES_CA_PEM`: approved PEM CA chain for the actual direct DB,
  out-of-band verified. `ULC_N4_LIVE_PREFLIGHT_POLICY`: strict JSON object with
  `format: ulc-n4-live-runner-policy-v2`, `controllerSha` (exact approved main),
  `evidenceArchiveId` (positive GitHub Actions artifact ID),
  `evidenceArchiveSha256` (SHA256 of the downloaded ZIP), `caSha256` (SHA256 of
  the exact CA secret bytes), `pgClientVersion` (exact 18.x native version),
  `signerTrust`, `trust`, `ciTrust` (the N4.2/N4.3a policies), `aclTrust` (the
  independently approved receipt-bound effective ACL V4 pin). No policy is
  fabricated or populated by this code.

The independently selected existing evidence carrier must contain exactly four
root members: `receipt.json`, `receipt.bundle.json`, `worker-artifact.bin`,
`build.bundle.json`. The ZIP itself is digest-pinned, capped at 44 MiB and read
as binary bytes through the supported `gh api --method GET` command with
non-TTY stdout. No undocumented flags or text conversions. The offline
regression uses the actual `gh` executable against two local TLS fixture
origins to verify byte-exact ZIP transfer and absence of forwarded tokens
on the cross-origin redirect. The offline hosted-runner gate additionally
checks the installed `gh attestation verify --help` for the fixed verifier
options before the protected job can run. Individual members are bounded and never
unpacked/executed as paths.
The N4 receipt/build predicates, signer workflow identities, latest ledger/run
and required CI jobs are actually verified by the existing N4 wrapper. An old
recovery attestation or historical production receipt in a different format
cannot substitute for these artifacts. The signed candidate must be exactly the
dispatch/main SHA; drift before or after the read is STOP.

The runner downloads the exact digest-pinned PostgreSQL-18 client image already
used in K2, checks the approved `pg_dump` and `psql` versions without networking,
and runs only those native executables (no database server or additional Worker).
The client container has a read-only filesystem, dropped capabilities, CA
read-only mount and only the fixed libpq environment; no GitHub/Cloudflare tokens.
Passwords are never command arguments. Temporary files/containers are removed.
Only fixed status and hashes appear in the job summary, and even successful
live evidence leaves `status=BLOCKED`, `preflightReady=false`,
`allowsRelease=false`, `deploymentAuthorized=false`.

This source adapter does not provide the protected policy, genuine signed
receipt/build bundle, independently approved ACL pin or CA, verify the existing
secret values/permissions, or execute a production read. The real positive
attestation/receipt bootstrap and native client/TLS live compatibility remain
separate prerequisites, not satisfied by offline regression PASS. No signing,
secret provisioning, provider mutation, migration, deployment or release is
performed by this mode.

## Geschützter Bootstrap (ausschließlich Kandidaten, keine Freigabe)

Der bestehende Canonical Production Origin Audit bietet zusätzlich den manuellen
Modus `n4-bootstrap`. Der Modus ist ausschließlich für den ersten Lauf auf
dem aktuellen, unabhängig geprüften Main-Commit vorgesehen. Kein PR, Zeitplan,
Wiederholungslauf oder anderer Branch erhält die Bootstrap-Zugänge. Der normale
Origin-Audit und der authentifizierte `n4-live-preflight` bleiben getrennt.

Vor dem Start über das bestehende Environment `m4-dr` müssen der Betreiber
und die unabhängige Prüfung die Identität des aktuellen Produktion-Workers
(Build-SHA und aktive Versions-UUID aus einem vertrauenswürdigen, bereits
bestätigten Produktionsnachweis oder direkt aus dem Cloudflare-Dashboard),
die direkte DB-Zielidentität aus der vertrauenswürdigen Produktionsverwaltung,
das CA-Bundle und die exakte Version der bereits gepinnten PostgreSQL-18-Clients
bestätigen. Der verwendete Cloudflare-Token muss unabhängig als auf die
notwendigen lesenden Berechtigungen beschränkt bestätigt werden.
Keine Werte aus dem Bootstrap selbst zur initialen Verankerung verwenden.

Separates Environment-Secret `ULC_N4_BOOTSTRAP_POLICY` (keine Beispielwerte
als tatsächliche Referenzen übernehmen):

```json
{
  "format": "ulc-n4-bootstrap-policy-v2",
  "controllerSha": "<vollständiger geprüfter Main-SHA>",
  "caSha256": "<SHA-256 der unabhängig bestätigten CA-PEM-Bytes; empfohlen LF ohne letzte Leerzeile>",
  "pgClientVersion": "<exakte 18.x-Version des gepinnten Images>",
  "anchor": {
    "sourceSha": "<bereits unabhängig bestätigter aktiver Produktions-Build>",
    "activeWorkerVersion": "<bereits unabhängig bestätigte aktive Worker-UUID>",
    "databaseTargetSha256": "<unabhängig bestätigter direkter DB-Zielhash>",
    "securityRoleTrust": {
      "cleanupRoleSha256": "<unabhängig bestätigter Cleanup-Login-Hash>",
      "readRoleSha256": "<unabhängig bestätigter Read-Login-Hash>"
    }
  }
}
```

**Neue Pflichtfelder nach CRITICAL-Review #1097:** Beide Rollen-Pins
müssen getrennt aus dem bereits geschützten, unabhängig bestätigten Cleanup-
bzw. Read-Credential für genau dieselbe Produktionsdatenbank stammen (nicht aus
dem gemessenen Katalog). Der Rollenhash ist SHA-256 über die kompakten UTF-8-
JSON-Bytes mit Feldreihenfolge `{"format":"ulc-release-db-role-v1","name":"<exakter dekodierter Loginname>"}`.
Nur im geschützten Betreiberkontext bilden; keine URL, kein Passwort, keinen
Rollennamen und keinen Rollenhash in Chat, PR, Logs oder Ausgabe übernehmen.
Die beiden Hashes müssen unterschiedlich sein. Die identische Struktur kommt
im authentifizierten Policy-V2 unter `aclTrust.securityRoleTrust` zum Einsatz.
Die bisherigen Policy-V1- und ACL-V1/V2/V3-Werte sind nicht verwendbar.
Keine neuen Secrets, Credential-Zugriffe oder Workflow-Änderungen sind dafür nötig.

Der DB-Zielhash ist SHA-256 über die UTF-8-Bytes des kompakten JSON-Objekts
mit exakt dieser Feldreihenfolge: format = ulc-release-database-target-v1,
host = direkter Hostname in Kleinbuchstaben, port = Zahl 5432, database =
neondb. Host und echte Zugangsdaten ausschließlich im geschützten Kontext
verarbeiten. Das bestehende Owner-URL-Secret muss exakt zu diesem Hash passen;
der beobachtete produktive Hyperdrive ebenfalls, noch vor dem ersten DB-Aufruf.
CA-PEM aus der unabhängigen vertrauenswürdigen Quelle als
`ULC_N4_POSTGRES_CA_PEM`; TLS bleibt verify-full. Ausschließlich im Bootstrap
werden LF/CRLF und das Vorhandensein eines einzelnen abschließenden Zeilenumbruchs
als Transportvarianten desselben gepinnten PEM-Inhalts akzeptiert. Der unabhängige
SHA-256-Pin muss einer dieser vier Bytevarianten entsprechen; andere Inhalts-
oder Whitespace-Änderungen, private Schlüssel und ungültige CA-Zertifikate
werden nicht akzeptiert. Der authentifizierte Live-Preflight behält die exakte
Byte-Bindung. Der Bootstrap verwendet keine
Preflight-Policy, keinen Receipt, kein Build-Archiv und keine Signaturrechte.

Manueller Start erst nach CRITICAL Review, Merge, vollständiger Main-CI,
erfolgreichem Origin-Audit und separater Betreiberfreigabe:
- mode: `n4-bootstrap`
- confirmation: `CHECK-ULC-N4-BOOTSTRAP-ONLY`
- expected_head_sha: aktueller vollständiger geprüfter Main-SHA

Bei Eingabefehlern erscheint ausschließlich ein fester, wertfreier Code
`ULC_N4_LIVE_PREFLIGHT_STOP:INPUT:<CODE>`, z. B. `POLICY_JSON`,
`POLICY_HEAD`, `TLS_CA_FORMAT`, `TLS_CA_HASH`, `DB_PIN`, `DB_OPTIONS`
oder `PROVIDER_TOKEN`. Fehlende Eingaben werden nach Eingabeart unterschieden.
Eine abweichende native Clientversion ergibt `STOP:CLIENTS:CLIENT_VERSION`
(mit demselben Präfix). Unbekannte Fehler bleiben generisch, ohne Secrets,
Roh-Ausnahmen, Soll-/Ist-Referenzen oder Verbindungsdaten. Kein blinder Rerun:
Ursache prüfen, ggf. geschützte Eingabe korrigieren und einen neuen Dispatch
mit aktuellem geprüftem Main-SHA beginnen. Die bestehende Freigabe über
`m4-dr` bleibt notwendig, solange der Owner-Zugang verwendet wird.

Für Live-Fehler gibt der Runner ausschließlich feste, kontextgebundene
Fehlercodes aus, z. B. `LIVE:PROVIDER_FIRST:PRODUCTION:VERSION:GET_HTTP_403`,
`LIVE:IDENTITY_FIRST:BOOTSTRAP_DATABASE_DIFFERS` oder
`LIVE:DATABASE:MEASUREMENT_2:CATALOG:CLI_PERMISSION`. Die GET-Stufen
(Worker, Deployment, Versionsdetails, Hyperdrive, Canary), Bindungs- und
Driftprüfungen, beide DB-Messungen (Shape-Dump, Owner/ACL-Dump und Katalog),
Schema-Normalisierung und ACL-Validierung sind getrennt diagnostizierbar.
Native Fehler werden ausschließlich lokal auf feste Kategorien abgebildet:
TLS, Channel Binding, Authentifizierung, Verbindungsfehler, Berechtigungen,
Timeout, SQL, Prozessstart/Ausgabelimit oder generischer Exit. Roh-Fehler,
SQL-Ergebnisse, HTTP-Bodies oder Secrets werden nicht ausgegeben.
Unbekannte Fehler bleiben `UNCLASSIFIED`. Diese Diagnose ist kein Nachweis
einer bestimmten Live-Ursache und ändert kein Schutzgate.

Der vorhandene CI-Job **Identity PostgreSQL E2E** prüft bei N4-relevanten
Quelländerungen mit `ulc-linz-release-live-native.mjs --isolated-ci` genau
das bereits gepinnte native PostgreSQL-Client-Image, den echten Docker-Wrapper,
eine separat erzeugte, nicht veröffentlichte PostgreSQL-Testdatenbank mit
synthetischen Rollen und TLS-Zertifikaten, zwei vollständige native Messungen
und die Ablehnung eines fremden CA-Zertifikats sowie eines falschen Passworts.
Es werden keine geschützten Eingaben, Cloudflare-Aufrufe oder Produktionsdaten
verwendet; kein neuer Workflow. Native CI muss erfolgreich sein, bevor
ein weiterer geschützter Bootstrap gestartet werden darf.

Zwei vollständige Provider-Beobachtungen umschließen zwei lesende DB-Messungen.
Abweichungen, falsche Ziele, unsichere Rollen oder unvollständiges Catalog-Ergebnis
stoppen den Lauf. Der Job gibt ausschließlich Kandidaten für Ziel-, Runtime-,
DB-, Schema-, DDL- und effektive ACL-Hashes sowie Build/Version aus.
Keine Roh-DDL, keine Rollenlisten oder Rechte-Matrizen, keine Secrets.
Alle Freigabe- und Authentifizierungsflags sind false, Status BLOCKED.
Ein grüner Bootstrap bedeutet eine stabile Messung mit erfülltem M5-
Objekt-Rechtevertrag, jedoch keine fachliche Gesamtfreigabe oder authentifizierte
Baseline. Die sonstigen ACL- und Parameterrechte müssen weiterhin unabhängig
gegen die beabsichtigte Rechtepolitik geprüft werden; der Hash allein ersetzt
diese Prüfung nicht. Erst ein separat bestätigter Nachweis,
passender signierter Receipt/Build und unabhängig hinterlegte Referenzwerte
dürfen den bisherigen authentifizierten Preflight speisen. Der Bootstrap
schreibt weder Secrets noch Evidenz-Ledger und führt keine Migration, kein
Deployment oder eine Freigabe aus.

The role-aware V4 reference requires a fresh protected candidate measurement and independent approval; previous ACL V1/V2/V3 fingerprints are not interchangeable. No production role changes are performed. Native and isolated fixtures now model separate security login/group memberships.

Native stable bootstrap negatives cover forbidden application SELECT, missing ingest sequence USAGE, forbidden recorded_at INSERT, PUBLIC routine EXECUTE and a delegated read grant option. Synthetic tests additionally isolate effective-only mismatches, outsider grants, missing columns and generically inherited rights on new protected columns.

Native structural negatives retain correct parent grants but grant the application direct access to an inheritance child or partition; a log inheriting from another relation and a separately granted dependent view also stop. Native operational negatives revoke CONNECT for only the ingest login and public USAGE for only the cleanup login while maintaining object privileges. The tests restore the initial permissions and check the same ACL fingerprint. Synthetic negatives cover missing/malformed structure and each operational login's prerequisites. The corrected ACL V4 digest includes the structure record and requires a fresh independently approved candidate.
