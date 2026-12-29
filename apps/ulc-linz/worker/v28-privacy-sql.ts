import { V28_TABLE } from "./v28-schema-contract.ts";

// Same-account projection for a future protected export. Never pass arbitrary actor
// or group IDs into logs. Must run behind existing authenticated operator+audit transaction.
export const V28_EXPORT_SQL = `SELECT module_key,revision,role_revision,state,level,scope,created_at FROM public.${V28_TABLE} WHERE organization_id=$1 AND identity_id=$2 ORDER BY module_key,revision`;
// Retention candidate: only superseded revisions removed; latest (including none/pending)
// preserved so a stale active grant cannot reappear. The cutoff is the existing 12-month policy.
// Explicit organization boundary ($2) is mandatory, even for the protected role.
// Must be invoked only by the protected retention service, not the application role.
export const V28_RETENTION_SQL = `WITH old_rows AS (
 DELETE FROM public.${V28_TABLE} d WHERE d.organization_id=$2 AND d.created_at<$1::timestamptz-interval '12 months'
 AND EXISTS(SELECT 1 FROM public.${V28_TABLE} n WHERE n.identity_id=d.identity_id AND n.organization_id=d.organization_id AND n.module_key=d.module_key AND n.revision>d.revision) RETURNING 1
), redact AS (
 UPDATE public.${V28_TABLE} d SET actor_principal_id=NULL WHERE d.organization_id=$2 AND d.created_at<$1::timestamptz-interval '12 months' AND d.actor_principal_id IS NOT NULL
 AND NOT EXISTS(SELECT 1 FROM public.${V28_TABLE} n WHERE n.identity_id=d.identity_id AND n.organization_id=d.organization_id AND n.module_key=d.module_key AND n.revision>d.revision) RETURNING 1
) SELECT (SELECT count(*) FROM old_rows)+(SELECT count(*) FROM redact) AS count`;

// Supplemental point-in-time evidence for the V28 delegation owner only.
// Require one still-valid historical athlete marker AND its exact completion.
// Never infer an identity from a subject string; never return identity IDs.
// An absent, expired, future or ambiguous marker cannot yield a zero finding.
export const V28_ERASURE_RECONCILIATION_SQL = `WITH markers AS (
 SELECT identity_id,completed_at FROM public.ulc_linz_lifecycle_deletion
 WHERE organization_id=$1 AND subject_id=$2 AND source_role='athlete'
 AND completed_at<=$4::timestamptz AND purge_after>$4::timestamptz
), proof AS (
 SELECT count(*)::int AS linked_markers,
 count(*) FILTER (WHERE completed_at=$3::timestamptz)::int AS exact_markers FROM markers
)
SELECT linked_markers,exact_markers,
 CASE WHEN linked_markers=1 AND exact_markers=1 THEN (
 SELECT count(*)::int FROM public.${V28_TABLE} d WHERE d.organization_id=$1
 AND d.identity_id IN (SELECT identity_id FROM markers)
 ) END AS subject_rows,
 CASE WHEN linked_markers=1 AND exact_markers=1 THEN (
 SELECT count(*)::int FROM public.${V28_TABLE} d WHERE d.organization_id=$1
 AND d.actor_principal_id IN (SELECT identity_id FROM markers)
 ) END AS actor_rows
FROM proof`;
