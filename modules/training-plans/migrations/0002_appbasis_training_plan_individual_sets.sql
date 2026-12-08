-- T52 expand-only. Existing revisions and old compact exercise columns remain untouched.
-- Apply separately to TEST and PROD after operator approval and a verified backup.
ALTER TABLE appbasis_training_plan_revision_item
  ADD COLUMN set_details jsonb;

ALTER TABLE appbasis_training_plan_revision_item
  ADD CONSTRAINT appbasis_training_plan_set_details_valid
  CHECK (
    CASE
      WHEN set_details IS NULL THEN true
      WHEN jsonb_typeof(set_details) <> 'array' THEN false
      ELSE (
        item_kind = 'exercise'
        AND jsonb_array_length(set_details) BETWEEN 1 AND 30
        AND sets_value = jsonb_array_length(set_details)::text
        AND repetitions_value IS NULL
        AND amount_value IS NULL
        AND unit_value IS NULL
      )
    END
  );

COMMENT ON COLUMN appbasis_training_plan_revision_item.set_details
  IS 'T52 optional ordered [{repetitions,amount,unit}] plan prescription; not training actuals';
