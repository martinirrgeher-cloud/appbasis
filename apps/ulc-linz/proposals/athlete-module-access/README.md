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

- `0024_athlete_module_scope.sql` is a **candidate migration**, not yet in the
  active database manifest. It creates a membership-owned, cascading,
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
- Before release: integrate the versioned migration in the canonical manifest,
  production/stage compatibility and readiness guards, ACL grants, backup/restore,
  subject/privacy lifecycle and data export coverage, then exact CI and independent
  review. Do not execute the candidate migration manually against any live DB.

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

## Account role changes (next source slice, not implemented here)

- Persist one canonical runtime role per identity. Keep username, credential,
  identity ID and historical actor IDs. An athlete becoming a trainer must be
  explicitly linked to an active trainer record in the same organization;
  the athlete record and history must not be deleted or reassigned.
- `ulc_linz_membership.subject_id` is unique across memberships. A durable
  reservation of the originating athlete subject must prevent a second account
  claiming it after promotion. Existing athlete provisioning, trainer binding,
  data/export and erasure contracts must respect that reservation. Do not retain
  a self relation as an implicit second runtime role.
- Perform membership/subject link, canonical principal role/overrides,
  role-specific scope reset, audit and session/token revocation in one transaction.
  The existing principal access service supports a transaction-client adapter;
  no direct writes to the permissions owner's tables. Re-check the admin actor
  and target inside the transaction; use expected role/subject/access revision
  preconditions and reject conflicts. Fresh rights must be chosen without
  carrying hidden old grants or silently expanding role defaults.
- Exclude technical admins and business admins from the ordinary role change
  endpoint. Protect self-change and last-admin rules. Confirm parent transition
  semantics separately (managed-subject links are not athlete self links).
- Test promotion, demotion, duplicate claims, wrong tenant, inactive target,
  stale editor, simultaneous rights update, failed transaction rollback,
  history preservation, old-session/bearer rejection and mobile admin UI.

## Local verification of this checkpoint

- 86 targeted unit/regression tests passed (10 files); both TypeScript projects
  passed using available local dependencies.
- Additional isolated embedded PostgreSQL smoke executed the new collection SQL
  against synthetic own/group/organization and revoked selection/membership cases.
- Dedicated real PostgreSQL integration case added to existing VideoLab E2E suite;
  full disposable PostgreSQL service and exact Node/pnpm versions were not locally
  available. No remote CI, independent review, schema-compatibility or release
  PASS is claimed. No merge or deploy. Production state untouched.
