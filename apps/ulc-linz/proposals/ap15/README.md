# AP15 – reviewable masterdata proposals (source work in progress)

Operator decision: newly proposed values are immediately available to all authorized
trainers. Trainers get only a create-only proposal path, never the existing
whole-catalog or destructive edit endpoint. AP14 group boundaries and separate
VideoLab publishing permission remain unchanged.

This first source checkpoint contains pure VideoLab catalog decisions and transaction
primitives for review metadata and person-creation events. No route or frontend
currently calls these primitives. The V26 SQL file is a source-only candidate,
not included in automatic migrations or production admission.

Remaining implementation:
- integrate first-party session authorization inside the canonical write transaction;
  trainer-only creation and admin-only decisions, with revocation and tenant tests;
- use existing option write-lock and validators with the same transaction for value
  creation + event; implement verified reference merging for all option kinds;
- integrate VideoLab revision CAS, pending review and existing full-catalog writer
  conflict handling; preserve all historical catalog revisions and measurements;
- connect admin dashboard, review actions and recent-person creation paths; resolve
  actor names and group memberships only on authorized reads, no historical backfill;
- update independent privacy/inventory/retention and schema compatibility contracts;
  include account/person deletion policy and migration/rollback rehearsal;
- run complete repository tests and independent exact-HEAD review before a merge;
  separate database and production approvals remain mandatory.

No live DB or provider mutation is authorized by this source checkpoint.
