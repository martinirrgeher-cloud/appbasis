-- Owner training-blocks. Candidate only, after v7.
ALTER TABLE appbasis_training_block_revision_item
  ADD COLUMN prescription jsonb
  CONSTRAINT training_block_prescription_shape CHECK (
    prescription IS NULL OR (
      jsonb_typeof(prescription) = 'object'
      AND prescription ?& ARRAY['name','sets','repetitions','amount','unit']
      AND jsonb_typeof(prescription->'name') = 'string'
      AND CASE WHEN NOT (prescription ? 'setDetails') THEN true
        WHEN jsonb_typeof(prescription->'setDetails') = 'array' THEN
          jsonb_array_length(prescription->'setDetails') BETWEEN 1 AND 30
          AND prescription->>'sets' IS NOT DISTINCT FROM jsonb_array_length(prescription->'setDetails')::text
          AND prescription->>'repetitions' IS NULL
          AND prescription->>'amount' IS NULL AND prescription->>'unit' IS NULL
        ELSE false END
    )
  );
--> statement-breakpoint
-- Capability marker is local to this transaction, never a permission grant.
-- Reject pre-AP13 writers before they can advance a structured revision.
CREATE FUNCTION appbasis_training_block_require_v8() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $guard$
BEGIN
  IF NEW.revision > 1 AND
     current_setting('appbasis.block_writer', true) IS DISTINCT FROM 'v8' AND
     EXISTS (SELECT 1 FROM public.appbasis_training_block_revision_item AS previous_row
             WHERE previous_row.organization_id = NEW.organization_id
               AND previous_row.block_id = NEW.block_id AND previous_row.revision = NEW.revision - 1
               AND previous_row.prescription IS NOT NULL) THEN
    RAISE EXCEPTION 'Structured training block requires a v8 writer' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$guard$;
--> statement-breakpoint
CREATE TRIGGER appbasis_training_block_writer_guard
BEFORE INSERT ON appbasis_training_block_revision
FOR EACH ROW EXECUTE FUNCTION appbasis_training_block_require_v8();
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION public.appbasis_training_block_require_v8() FROM PUBLIC;
