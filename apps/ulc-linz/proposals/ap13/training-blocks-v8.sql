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
