# F3: controlled v22 activation
Status: source-only, no permission to change production.

- Last signed worker: b37b30b509baf0b01a6df72d4aa4ea3986223de0, receipt 8550605130, run 49407268670.
- F3 main: 87a68ccc8902e542c34d025daf1a28b1e92070fd; PR #986 passed PR and main CI. The later exact-head independent review found one P1 (inclusive overlapping group assignments). Do not treat this as a clean review.
- Recovery/policy PR #987 must pass independent exact-head review, PR gates and main CI. Admit only the exact pinned two-squash chain and source diff; no generic critical-source bypass.
- Production observed read-only at 74 public tables; v21 selection present, v22 statistics deletion table absent. All relevant tables are owned by neondb_owner. Verify again immediately before deployment.

## Two separately authorized steps
1. Existing protected Production-only worker workflow, with F3 source admission and exact v21 preflight. Existing source/receipt/backup/traffic checks stay mandatory. VideoLab statistics access and sync may be temporarily unavailable until v22 is applied; other supported modules must work on v21. Verify actual worker receipt and app canary; no DDL in the workflow.
2. Only after explicit migration and retention authorization, apply exactly 0021_ulc_linz_videolab_statistics_permission.sql in one transaction on the verified production branch. Require fresh backup, exact v21, correct owner, serialized permission writes and verify all v22 shape/rights/backup ACL before commit. No original video upload; replay markers are pseudonymous scoped hashes. After commit confirm 75 tables, runtime no direct marker access, backup read-only SELECT, trigger active and both new capability IDs. No rollback to the old worker after v22 without a compatible reviewed recovery. A pre-v22 backup must not be promoted without independent newer deletion reconciliation. No automatic live data restore.
3. Functional acceptance: group add/remove/reassign on the same day; compact statistics/filter/splits; role read/edit isolation; targeted delete and stale-client replay refusal; mobile verification.
