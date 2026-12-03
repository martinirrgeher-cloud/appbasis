-- A spontaneous training documentation has no source plan, never a fake plan ID.
ALTER TABLE appbasis_training_documentation
  ALTER COLUMN source_plan_id DROP NOT NULL,
  ALTER COLUMN source_plan_revision DROP NOT NULL;

ALTER TABLE appbasis_training_documentation
  ADD CONSTRAINT appbasis_training_documentation_plan_provenance_pair_check
  CHECK (
    (source_plan_id IS NULL AND source_plan_revision IS NULL)
    OR
    (source_plan_id IS NOT NULL AND source_plan_revision IS NOT NULL)
  );
