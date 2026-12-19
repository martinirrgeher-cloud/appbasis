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
--> statement-breakpoint
-- Capability marker is local to this transaction, never a permission grant.
-- Reject pre-AP13 writers before they can advance a structured revision.
CREATE FUNCTION appbasis_training_plan_require_v4() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $guard$
BEGIN
  IF NEW.revision > 1 AND
     current_setting('appbasis.plan_writer', true) IS DISTINCT FROM 'v4' AND
     EXISTS (SELECT 1 FROM public.appbasis_training_plan_revision AS previous_row
             WHERE previous_row.organization_id = NEW.organization_id
               AND previous_row.plan_id = NEW.plan_id AND previous_row.revision = NEW.revision - 1
               AND previous_row.focuses IS NOT NULL) THEN
    RAISE EXCEPTION 'Structured training plan requires a v4 writer' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$guard$;
--> statement-breakpoint
CREATE TRIGGER appbasis_training_plan_writer_guard
BEFORE INSERT ON appbasis_training_plan_revision
FOR EACH ROW EXECUTE FUNCTION appbasis_training_plan_require_v4();
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION public.appbasis_training_plan_require_v4() FROM PUBLIC;
