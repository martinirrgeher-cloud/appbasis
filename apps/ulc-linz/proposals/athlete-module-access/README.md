# Flexible athlete module access — source foundation, not release-admitted

Base: `daacf4d06594dc6c8a1f81fff210a73b2152daac` (AP18 recovery Main).
Owner decision: individually selectable module level (none/view/edit) plus own,
explicitly assigned groups, or whole organization for athlete-related data.
Shared exercise catalog / training blocks and personal countdown have fixed
scope types. User/identity/system administration remains outside the catalog.

## Foundation source

`worker/athlete-module-scope.ts` is an opt-in authorization contract. It requires
an active, exactly matching athlete membership and principal role, current
capabilities (view for both actions; edit additionally for mutation), and an
explicit assignment bound to the same organization, identity and module. Group
scope is restricted to selected identifiers and current active group membership;
no inference from the athlete's own roster, capability grants, or caller data.
The first checkpoint did not wire routes or storage; the implementation below now does so for VideoLab only.
The contract must never be treated as an authorization to return an unfiltered
collection; the authoritative target must be resolved from persistence, not the
request's claimed ownership.

`worker/athlete-subject-scope-sql.ts` and the two separate scoped VideoLab
repository reads now enforce the authorized assignment inside SQL, including
same-tenant active membership, own subject, active selected groups with current
membership, explicit opt-in and deletion markers. They are exposed through a dedicated transaction-bound athlete path; no caller-provided assignment is trusted. Legacy staff queries are unchanged.
The scoped statistics read conservatively excludes opted-out subjects even if
historical measurements exist; this is a proposed athlete-path rule, not a
change to staff statistics.

## VideoLab vertical slice — implementation candidate

- `migrations/0026_ulc_linz_athlete_module_scope.sql` is the **V27 physical overlay**, pinned by `compatibility.json` against the existing V26 projection. The frozen V24 manifest and reviewed AP13–AP15 evidence remain unchanged. It creates a membership-owned, cascading,
  append-only revision history and registers an independent connection capability.
  Missing schema or capabilities block athlete access; no data backfill grants rights.
- `athlete-videolab-access.ts` uses the canonical principal permission owner,
  existing grants/revokes, explicit scopes, revision CAS and same-transaction audit.
  Configuration changes invalidate all bearer grants for the target identity.
- `athlete-videolab-http.ts` routes athlete requests through a transaction-bound
  repository; checks active role, rights, opt-in and group membership on each
  request. Publication requires statistics edit plus the connection and statistics
  subject scopes; deletion checks the stored measurement target. The athlete
  path cannot use the catalog or opt-in management UI. Staff retains the legacy
  path, with an explicit same-role membership check for bearer grants.
- Admin rights editor has independent VideoLab connection scope and statistics
  level/scope. Connection-only users can access the useful-tools section; statistics
  visibility remains independent. Scope defaults to no access. Other modules are unchanged.
- Local embedded PostgreSQL test applied all current manifest migrations followed
  by the candidate, then exercised actual service and HTTP methods including
  persistence, grants, CAS, opt-in, own/group/org filters, forged measurement IDs,
  publication/deletion deny and token invalidation. The same flow is now included
  in the real PostgreSQL suite (not locally run).
- Before release: complete explicit V27 production/stage admission, exact ACL grants and K2 backup/restore proof, subject/privacy lifecycle and export review, exact CI and independent review. V26 release admission stays unchanged and cannot automatically admit V27. Do not execute the overlay manually against any live DB.

## Remaining integration and release requirements

First usable slice: athlete rights editor + VideoLab link + statistics, preserving
existing staff behavior. Do not silently widen other existing athlete grants.

1. App-owned scope store, explicit group assignments, revision CAS, atomic scope
   and capability changes through canonical principal administration, audit and
   identity deletion/backup/restore coverage. No fallback from missing scopes to
   organization access. New module capabilities default-deny for all athletes.
   Preserve legacy staff link behavior on rollout until an independently
   verified compatibility migration/capability mapping preserves it exactly.
2. Separate VideoLab connection capability from Stammdaten. Keep catalog CRUD
   and opt-in management authorized as Stammdaten operations; only return the
   minimum eligible data necessary for VideoLab use. Keep statistics read and
   publication rights separately verifiable; no implicit publication, no private
   video/media activation. Role profile selection must not silently elevate scope.
3. Admin-only individual scope editing; group choices limited to active groups
   in the same organization. Read/write scope and permissions consistently in
   the same transaction, guard stale updates and retain audit evidence. The
   existing parent and staff paths shall remain unchanged unless an exact
   compatibility migration is independently verified.
4. First-party statistics GET and external bearer-token masterdata/athlete list
   must apply the assigned subject filter inside SQL before limiting/ordering
   results; preserve current explicit athlete opt-in. First-party connection
   and each external request resolve current identity and rights; old tokens
   MUST NOT be an authorization snapshot. Statistics POST and both DELETE paths
   must bind actor, capability, current scope and actual stored subject in the
   same transaction as the mutation, including existing measurement ID on upsert
   and deletion. Preserve revision, deletion-marker, grant expiry and explicit
   publish/unpublish fences. Deny cross-tenant IDs and out-of-scope targets;
   verify receipt of revoked role, capability and group assignments on existing
   connections. No broadening of the old organization-scoped service by simply
   deleting its athlete/parent denial.
5. Source, PostgreSQL E2E and mobile UI tests on exact post-AP18 base. Confirm
   existing staff workflows and equivalent legacy rights after migration. Review
   CRITICAL scope independently and use the canonical release admission with
   the necessary explicit operator approvals. Other modules are enabled only
   after their own routes, collection filters, create/update/delete semantics
   and protected fields have safe, tested scope-specific behavior.

## Account role changes (source implemented, pending release admission)

- Admin rights editor now offers a two-way athlete ↔ trainer role change with
  explicit active same-organization masterdata selection and confirmation. A
  promoted athlete can only return to their originally reserved athlete record.
  A trainer without an existing reservation can select an eligible athlete.
- Same identity, username, credential and masterdata history. The membership
  and canonical principal role, self scope, scope-revision reset, role-change
  history, existing sessions and bearer grants change in one transaction.
  Old direct rights are removed and all new role defaults explicitly revoked.
  The administrator assigns fresh permissions afterwards. No admin, parent or
  functionary transition in this first slice.
- The V27 trigger backfills and reserves existing athlete links; it fences
  duplicate membership claims even following promotion. Normal provisioning
  checks promoted reservations before creating an identity; existing multi-step
  provisioning is not itself made transactional by this change. A racing
  provisioning request may still leave an unbound identity but cannot attach a
  duplicate athlete account. The role editor verifies role/subject, revision,
  rights and VideoLab scope CAS, and rejects technical admins or managed links.
- The V27 compatibility, ACL and privacy overlays bind exact predecessor and
  SQL hashes, 78 → 81 public tables and one new capability. Existing V24 base
  and AP13–AP15 pinned contracts remain immutable. The new SQL is executed only
  in an atomic transaction, with a membership-write fence.
- Pending before production: role-change-aware privacy data export and erasure
  of historical role/subject associations and actor IDs; K2 full restore
  fingerprint and exact runtime/backup ACL proof; new CRITICAL release gate.
  The legacy export mapping already assumes person ID equals membership
  subject ID, which cannot be assumed for this flow. Do not admit the role
  change to production merely because V27 SQL works in isolation.

## Local verification of this checkpoint

- 86 targeted unit/regression tests passed (10 files); both TypeScript projects
  passed using available local dependencies.
- Additional isolated embedded PostgreSQL smoke executed the new collection SQL
  against synthetic own/group/organization and revoked selection/membership cases.
- Dedicated real PostgreSQL integration case added to existing VideoLab E2E suite;
  full disposable PostgreSQL service and exact Node/pnpm versions were not locally
  available. No remote CI, independent review, schema-compatibility or release
  PASS is claimed. No merge or deploy. Production state untouched.


## V27 source verification

- Isolated embedded PostgreSQL successfully ran the base migrations and pinned
  historical AP13/T29/AP14/AP15 DDL, verified 78 tables, atomically applied V27,
  verified 81 tables and exercised scoped VideoLab requests plus promotion and
  demotion with unchanged identity, reserved athlete, rights reset and audit.
- Persistent tests test the same migration projection in the real disposable
  PostgreSQL suite; independent remote CI, non-owner ACL and live restore
  evidence remain outstanding. No production or Stage action.

## V27 privacy and release preparation

Implemented, not activated:

- Account-scoped V27 metadata cascades from the membership on account erasure.
  Actor references on new V27 tables use Identity-owner FKs with SET NULL.
  Historical athlete/trainer references are typed FKs with SET NULL, and the
  original athlete reservation cascades from athlete masterdata deletion.
  A promoted trainer account is **not** erased when its former athlete record
  is erased. A missing original athlete link is not re-inferred from history.
- Legacy athlete memberships whose masterdata has already been removed are not
  backfilled into reservations. They remain in the existing protected T07
  lifecycle process and cannot be role-switched. T07's eight-owner proof remains
  fail-closed for absent/ambiguous identity links; no automated deletion of a
  trainer account or blanket T07 completion is permitted.
- Protected V27 account export uses the stable identity identifier, not
  Identity.personId as a substitute for the current athlete/trainer ID.
  Requires a current authorized same-organization administrator and explicit
  single-account confirmation. No parent/managed expansion, no credential,
  session, bearer or third-party actor identifier in the payload. Audit is
  persisted atomically as identity.export.completed in the existing lifecycle
  audit (12-month policy); failed audit returns no payload. The historical
  M5 contract is unchanged. No public endpoint or scheduled export.
- Protected retention keeps the latest CAS version, deletes older records
  after 12 months and redacts expired actor/history links. The current scope
  remains operational data. Preflight rejects partial V27 and missing
  retention permissions before processing identity deletions.
- K2 backup/restore accepts exactly 81 tables only with the full V26
  predecessor shape and the V27 schema fingerprint (columns, constraints,
  indexes, trigger and function, including export audit constraints). The
  offline ACL repair revokes PUBLIC EXECUTE for the new trigger only in
  the disconnected restore. V26 and all previous accepted layouts preserved.

### Release admission steps (not operator authorization)

1. Complete exact source PR CI (including real PostgreSQL, exact V27 migration,
   non-owner runtime/retention/backup ACL, K2 restore and negative drift),
   independent CRITICAL review and source squash. No production changes.
2. On that exact reviewed source, prepare the mandatory policy-only admission
   using the current signed predecessor receipt and exact PR/Main SHAs. The
   unchanged regular production gate is deliberately V26-only.
3. Before any database action, use the canonical K2 backup and disconnected
   restore of the 78-table predecessor; validate real target and separately
   approved schema-owner, runtime, backup and retention authorities. The
   read-only V27 readiness helper rejects role collision/inheritance,
   partial version or any ACL drift. In particular, if the existing
   protected retention harness shares the public runtime DB role, **STOP**:
   provision a separate approved authority or review a least-privilege
   alternative; never broaden the public role to DELETE historical records.
4. Separate Worker-first GO: signed V26-compatible Worker with V27 controls
   unavailable until schema is present. Separate migration GO: only the pinned
   atomic V27 SQL and explicitly approved ACL, after V26 backup/restore.
5. Exact post-migration readback: 81 tables, full V27 fingerprint, runtime
   SELECT/INSERT only, backup SELECT only, bounded protected retention role,
   no PUBLIC function execute, synthetic end-to-end UI/identity smoke and
   new isolated K2 backup/restore. No old DB promotion; if writes occurred,
   stop affected writes and forward-fix. No approval inferred from local tests.

Local source checks and embedded PostgreSQL V26→V27 rehearsal passed. Exact
real PostgreSQL, non-owner role topology, signed release candidate and live
restore proof remain required. No provider/Stage/production action.
