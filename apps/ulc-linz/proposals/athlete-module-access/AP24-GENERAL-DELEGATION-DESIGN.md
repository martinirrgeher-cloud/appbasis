# AP24: general athlete module delegation — blocked on schema-source approval

Source design against V27, Main `fe4ba6c9dba0934ad387f336cdde403464a014b6`.
No database DDL, migration execution, provider change, or live activation is authorized by this document.

## Decision and evidence

The operator wants the trainer module choices individually available for athlete accounts,
with an explicit level (none/view/edit) and own, selected active groups or the whole club
for subject-related data. Shared catalog/block data and personal Countdown keep their
fixed scope; VideoLab continues to use the independently scoped V27 UI and service.
No identity role conversion or user administration capability. Existing effective
permissions, legacy self-registration, own training documentation and Countdown must
continue unchanged before an actual new explicit assignment is saved.

V27's `0026_ulc_linz_athlete_module_scope.sql` provides only `connection_scope`,
`statistics_scope` and `statistics_level`. It has no module key or general level/scope.
Neither canonical principal capabilities, the role-profile catalog nor
`ulc_linz_subject_scope` can express administrator-assigned per-module selected groups.
Reusing either V27 JSON field or staff relationships for this would change the established
meaning of VideoLab or role identity and is rejected. Changing V27's existing table
would invalidate its pinned catalog fingerprint, ACL and restore contract.

**A separately approved additive schema overlay is necessary.** Prefer a new
append-only, membership-owned table (working name `ulc_linz_athlete_module_delegation`)
with organization, identity, module key, per-module revision, role-change revision,
level, nullable canonical scope, actor and timestamp. Use a composite identity/module/revision
key, tenant binding, allowed module/level and null-scope constraints, cascading owner
erasure, actor FK SET NULL, existing retention approach, and explicit runtime/backup/retention
role ACL. Proposed table count: 81 → 82 if no other schema additions are required.
No backfill of grants; an absent or unavailable revision denies new delegated access.
V27 tables, fingerprint, existing VideoLab behavior and historical migrations stay unchanged.

## Planned integration (not implemented by foundation)

- Administrative GET/POST only for verified same-organization administrators. One canonical
  transaction locks target role, identity, principal, group membership and current revision;
  validates group identifiers; changes bounded capability grant/revoke plus new scope atomically
  with audit. Validate role-change revision and permission CAS. Revoke active delegation on
  role change; old assignments must not revive on returning to athlete. Existing profile
  application cannot automatically assign or widen scope. No duplicate VideoLab rights path.
- Under each applicable athlete module show level and data scope; group picker only for group
  scope. Show explicit no access; no inferred group selection or implicit organization scope.
  Preserve existing user-role/permission-management workflow and inaccessible actions.
- For each module, introduce opt-in athlete-specific route/collection/target policy. Shared
  exercise catalog/training blocks: bounded organization-shared data; Countdown personal.
  Stammdaten: scoped athlete data only, no account administration, lifecycle/export, trainer-role
  proposal/review, or unrelated masterdata permission inferred. Training planning/documentation:
  resolve stored athlete/group/plan target and filter before aggregation, write transaction recheck.
  Youth attendance: separate delegated group/subject reads and writes with live scope, without
  inventing a trainer record or treating participant identity as staff; trainer-identity-only
  functions remain protected unless separately designed. Legacy athlete own registration stays intact.
- Existing staff, parent, admin and role cases remain unchanged. No general relaxation of
  `assertUlcLinzModuleAccess` or existing transaction-write actor checks. Existing route behavior
  cannot be enabled by changing `ULC_PERMISSION_EDITABLE_BY_ROLE` alone.
- Per-module negative tests: no assignment, wrong role, stale role revision, none/view vs edit,
  expired and cross-tenant group/subject, disabled/ended membership, revoked capability,
  direct IDs and collection filters, concurrent CAS and revocation, actual write target.
  Add disposable PostgreSQL, exact V28 schema/ACL/backup/restore, erasure/export and release
  activation coverage. Preserve V27 checks and require independent CRITICAL review.

## Source foundation prepared locally

`worker/athlete-module-delegation.ts` validates explicit future revision/level/scope and
binds the opt-in scoped authorization contract to the latest authoritative role revision,
identity, organization and module. `test/athlete-module-delegation.test.ts` exercises strict
parsing, fixed scopes, own/group/organization, no delegation, stale role revision, level and
capability revocation. Neither file registers routes, queries a database, changes user rights
or modifies V27. The existing `athlete-module-scope.ts` and `athlete-subject-scope-sql.ts`
remain unchanged. No complete implementation or release admission is claimed.

Next gate: explicit approval to create a V28 schema-source overlay and its corresponding
runtime/persistence changes (source only). Creating migration source and executing a migration
are distinct; no migration execution without later separate approval.

## V28 source candidate checkpoint

The operator approved *authoring* the schema extension, not executing it. The proposal
`../athlete-module-access-v28/migrations/0027_ulc_linz_athlete_module_delegation.sql` is
an additive, non-canonical 81→82-table candidate. It has not been executed against any
local, test or live database. `compatibility-candidate.json` explicitly blocks admission.
`worker/athlete-module-delegation-postgres.ts` prepares administrator-only revision/CAS
storage and a transaction-bound reader. Saves append **pending** records only, do not
modify principal capabilities and do not mount a public/admin HTTP endpoint yet;
pending records cannot authorize any module even if old capability grants are present.
Source-only mock tests cover schema absence, checked administrator/athlete, explicit
groups, stale revisions, no capability changes, identity/tenant binding and inactive
pending records. Do not treat this as a functional module implementation or activate
V28 merely because the source SQL and mocked service compile. Complete the integrations
listed above and an independently reviewed V28 lifecycle/release admission first.

## AP24 continuation: configuration UI and scoped collection source

The draft now mounts the same-organization administrator-only
`GET/POST /api/admin/users/:identityId/module-delegation` endpoint via the
existing authenticated administrator access service and the transaction-bound
V28 storage service. JSON writes are bounded, CSRF-origin checked, revision
checked, and returned with private/no-store caching. The editor appears only
when the service supplies a configuration-only result; it explicitly marks
every saved choice as **inactive** and keeps effective legacy module rights,
role changes, and V27 VideoLab separate. It supports explicit group selection
and fixed shared/personal scopes. Unavailable schema leaves the old UI intact.

The subject collection source now supplies a transaction-bound predicate
validated against the authoritative current role revision, active assignment
and effective view capability. The predicate joins active tenant membership,
active subjects, explicit self links or active current group membership before
returning IDs; installed subject module queries must apply that predicate
directly, not reuse an old ID list as authorization. No collection result
authorizes writes, exports or more data fields. The PUBLIC ACL probe uses
PostgreSQL ACL entries (grantee 0), not a pseudo-role lookup.

Still blocked: no active revision writer, no atomic capability changes, no
individual module route/filter and write-actor integrations or corresponding
real database tests. No V28 DDL was executed and no existing rights changed.
V28 compatibility/release admission and protected privacy/backup/restore
coverage remain outstanding. Keep this PR in draft; do not activate or merge.

## Centralization decision — same PR, same V28 schema

The operator expressly wants a single permission architecture, not independent
per-module role/permission checks. The existing permission store remains the
authoritative capability engine; technical roles, organization membership and
administrative authority remain protected. The centrally stored scope is an
additional data boundary, not a second role and not an independent entitlement.

- `worker/module-access-policy.ts` defines the closed module registry (labels,
  data type, V27/V28 persistence adapter) and allowable scope kinds. The existing
  admin module list, V28 configuration list, scope parser and browser scope
  options derive from it. The static DDL's module domain is tested against that
  registry. Role defaults in the existing catalog are not silently changed.
- `resolveUlcLinzModuleCapability` now owns membership/principal/role/capability
  checks for the existing authorization entry and explicit V28 scope decisions.
  The legacy data boundary stays unchanged; strict scoped access also requires
  a current role and view permission for edit. Countdown uses the central
  personal-target policy without opening any organization data.
- `planUlcModulePermissionOverrides` is the canonical module read/edit/none
  capability override calculation, used by the existing admin permission
  writer. Future V28 activation must call it within the scope/CAS transaction
  and preserve unrelated capabilities. It is not a new independent grant store.
- `resolveAthleteScopeAssignment` and the V28 revision adapter make the same
  role/level/scope decision for scoped target and collection operations.
  `prepareDelegatedAthleteSubjectFilter` applies the resulting predicate before
  data selection; `withDelegatedAthleteTarget` holds the authoritative actor,
  active group/subject/relation locks and calls a canonical stored-target
  operation in the same transaction. No blanket club-wide target operation;
  full-club scope is applied to individual subjects or directly to filtered
  collection queries. Both APIs refuse absent, pending, stale or revoked
  assignments. Data queries still require field minimization and canonical
  target selection; protected module-specific lifecycle/write checks are not
  duplicated authorization rules and must remain.
- Activate each legacy module path only once all its data reads, mutations,
  direct IDs, exports and downstream consumers are scoped. Legacy admin/profile
  edits must not widen or revive a scoped delegation independently. Countdown
  keeps its existing personal permission behavior and VideoLab its immutable
  V27 contract. V28 saves remain pending, and user admin still displays the
  actual legacy rights separately until the single authoritative activation
  writer and affected module paths are ready.

No new schema beyond proposed V28, no DDL execution, no provider changes, no
rights activation. This checkpoint centralizes the implementation and reusable
SQL/transaction adapters but does NOT complete the expanded athlete access
feature. Retain the CRITICAL review, schema/privacy/lifecycle/ACL/release gates.
