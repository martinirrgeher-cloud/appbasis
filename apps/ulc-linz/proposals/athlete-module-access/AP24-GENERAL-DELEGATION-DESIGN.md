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
