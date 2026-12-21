# AP15 – reviewable masterdata proposals (source checkpoint)

Trainer proposals become canonical and immediately available to authorized readers.
The first-party create-only route uses live tenant membership and capability
checks; administrator decisions confirm, rename, merge or reject. Existing
whole-catalog and option mutation routes enforce AP15 ownership/revision guards.
Historical VideoLab catalog revisions and training snapshots are not rewritten.
Incompatible reference merges are refused rather than silently losing data.

The admin dashboard lists pending proposals and recent athlete/trainer creations (including AP14 group creation and new athletes
created by Excel import). No historical backfill. Excel updates/unchanged rows do
not create events; the established per-row partial-import semantics are retained. The iOS installation hint is not
part of this change (operator confirmed it is already displayed).

The two V26 tables are a source-only candidate; both must be present for AP15
activation. The three protected runtime readiness paths preserve V25 and admit
78 tables only with AP15 structure/ACL and all previous proofs. Partial schema
fails closed. The separate ACL contract defines new-table grants only; it is
not executable permission SQL.
Deletion and retention remove person events and actor identity links, not
canonical option/review outcomes. The privacy overlay is a proposed supplement,
not a replacement for the pinned independent inventory.

Before merge/release:
- Complete repository typecheck, unit and disposable PostgreSQL tests, including
  existing authorization and historical reference regression checks.
- Finalize independent inventory/K2 backup and restore, least-privilege app and
  lifecycle role grants, signed V25/V26 compatibility/release admission, and
  isolated rehearsal. The canonical manifest remains unchanged at this stage.
- Independent exact-HEAD review and separate source merge, database and production
  approvals are mandatory. No live database or provider write is authorized.
