# AP24 — shared template integration (source candidate, not release admission)

The existing V28 administrative configuration still stores pending revisions.
This partial source step adds transaction-bound adapters for the exercise
catalog and training blocks. An active current-epoch assignment **and** the
canonical capability are required; no admin operation writes an active
revision. No migration, automatic backfill, role expansion or release allowed.

- Shared exercise content and training blocks may use the common scope only.
  The candidate dispatches exact template routes, not usage history, private
  media, hard deletion, vocabulary mutations or bulk import.
- Group vocabulary reads do not load people, contacts or memberships.
- The block usage summary is not queried on the shared template path;
  the browser hides usage and hard-deletion controls.
- Staff handlers preserve their existing authorization.

Outstanding before AP24 completion: independent module visibility and block
editor catalog dependencies, explicit canonical admin capability+scope
activation, per-target and collection integration for masterdata, youth
attendance/registration, training planning and documentation, plus negative
cross-tenant and concurrency evidence on the final V28 schema. Countdown
personal access and VideoLab V27 must retain their existing behavior. V28
release admission, protected database-role proof and independent critical
review have not been performed. No claim of operational athlete delegation.
