-- T31 PREPARE ONLY. DO NOT EXECUTE FROM CI OR WITHOUT STAGING OPERATOR CHECK.
-- Read-only compatibility evidence before any contemplated return to the
-- historical Stage bridge AFTER full T29 worker has already accepted writes.
-- Traffic must first be durably stopped/drained OUTSIDE this SQL session.
-- This query DOES NOT certify that traffic is frozen; a separate attestation
-- of Cloudflare worker versions/routes AND write quiescence is mandatory.
-- A true result means only "stored category/parameter keys are readable by
-- the historical Stage bridge at this snapshot", NOT "rollback approved".
BEGIN;
SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY;

WITH
builtin_category(key) AS (VALUES
 ('warmup'),('acceleration'),('max_velocity'),('speed_endurance'),
 ('start_reaction'),('technique'),('plyometrics'),('strength'),
 ('stability'),('regeneration'),('other')
),
builtin_parameter(key) AS (VALUES
 ('sets'),('repetitions'),('distance_m'),('weight_kg'),('duration_s'),
 ('target_time_s'),('intensity_percent'),('rest_s'),('series_rest_s'),
 ('approach_distance_m'),('flying_distance_m'),('contacts'),
 ('resistance_kg'),('height_cm'),('tempo_text'),('surface_text'),
 ('start_position_text'),('note_text')
),
catalog_keys AS (
 SELECT category_key AS key FROM public.ulc_linz_exercise_catalog_item
  WHERE organization_id='ulc-linz-preview'
 UNION ALL
 SELECT category_key FROM public.appbasis_exercise_catalog_item
  WHERE organization_id='ulc-linz-preview'
),
parameter_keys AS (
 SELECT parameter_key AS key FROM public.ulc_linz_exercise_parameter
  WHERE organization_id='ulc-linz-preview'
 UNION ALL
 SELECT parameter_key FROM public.appbasis_exercise_catalog_parameter
  WHERE organization_id='ulc-linz-preview'
),
proof AS (
 SELECT current_database() AS database_name,
        current_user AS principal_name,
        current_setting('transaction_read_only') AS transaction_read_only,
        (SELECT count(*)::int FROM pg_catalog.pg_tables
          WHERE schemaname='public') AS public_tables,
        to_regclass('public.ulc_linz_exercise_option') IS NOT NULL
          AS t29_option_table_exists,
        to_regclass('public.ulc_linz_exercise_option_active_label_uq') IS NOT NULL
          AS t29_unique_index_exists,
        (SELECT count(*)::int FROM catalog_keys c
          WHERE NOT EXISTS (SELECT 1 FROM builtin_category b
                            WHERE b.key=c.key)) AS unreadable_category_refs,
        (SELECT count(*)::int FROM parameter_keys p
          WHERE NOT EXISTS (SELECT 1 FROM builtin_parameter b
                            WHERE b.key=p.key)) AS unreadable_parameter_refs
)
SELECT proof.*,
       (
        database_name='appbasis_ulc_linz_preview'
        AND principal_name='appbasis_ulc_linz_preview_application'
        AND transaction_read_only='on'
        AND public_tables=70
        AND t29_option_table_exists
        AND t29_unique_index_exists
        AND unreadable_category_refs=0
        AND unreadable_parameter_refs=0
       ) AS bridge_data_compatible_only
FROM proof;

COMMIT;
