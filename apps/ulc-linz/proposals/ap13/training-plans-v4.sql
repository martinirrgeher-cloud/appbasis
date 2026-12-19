-- Owner training-plans. Candidate only, after v3 individual sets.
ALTER TABLE appbasis_training_plan_revision
  ADD COLUMN focuses jsonb
  CONSTRAINT training_plan_focuses_shape CHECK (
    focuses IS NULL OR CASE WHEN jsonb_typeof(focuses) = 'array'
      THEN jsonb_array_length(focuses) BETWEEN 1 AND 200
        AND NOT jsonb_path_exists(focuses,
          '$[*] ? (@.type() != "object" || !exists(@.name) || @.name.type() != "string" || !exists(@.start) || @.start.type() != "number" || @.start < 0 || @.start > 200)')
      ELSE false END
  );
