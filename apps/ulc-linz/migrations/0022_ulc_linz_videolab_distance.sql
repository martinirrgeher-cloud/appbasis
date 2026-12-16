-- VL-M03/M04: additive schema v23. No table or legacy record deletion.
ALTER TABLE public.ulc_linz_video_measurement ADD COLUMN distance_result jsonb;
--> statement-breakpoint
ALTER TABLE public.ulc_linz_video_measurement ADD CONSTRAINT ulc_video_distance_shape CHECK (
  distance_result IS NULL OR (
    jsonb_typeof(distance_result)='object'
    AND distance_result ?& ARRAY['schemaId','schemaName','meters']
    AND (distance_result - ARRAY['schemaId','schemaName','meters'])='{}'::jsonb
    AND jsonb_typeof(distance_result->'schemaId')='string'
    AND distance_result->>'schemaId' ~ '^[a-zA-Z0-9_-]{1,120}$'
    AND jsonb_typeof(distance_result->'schemaName')='string'
    AND length(btrim(distance_result->>'schemaName')) BETWEEN 1 AND 100
    AND CASE WHEN jsonb_typeof(distance_result->'meters')='number' THEN
      (distance_result->>'meters')::numeric > 0 AND (distance_result->>'meters')::numeric <= 100000 ELSE false END
  ) IS TRUE
);
--> statement-breakpoint
ALTER TABLE public.ulc_linz_video_catalog ADD CONSTRAINT ulc_video_distance_catalog_shape CHECK (
  NOT (catalog ? 'distanceSchemas') OR
  (jsonb_typeof(catalog->'distanceSchemas')='array' AND jsonb_array_length(catalog->'distanceSchemas')<=250) IS TRUE
);
--> statement-breakpoint
-- Preserve central distance definitions when an older editor omits the new property.
CREATE FUNCTION public.ulc_video_distance_catalog_fence() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
DECLARE previous jsonb;
BEGIN
  IF NOT (NEW.catalog ? 'distanceSchemas') THEN
    SELECT c.catalog->'distanceSchemas' INTO previous FROM public.ulc_linz_video_catalog c
      WHERE c.organization_id=NEW.organization_id AND c.revision=NEW.revision-1;
    IF previous IS NOT NULL THEN NEW.catalog:=jsonb_set(NEW.catalog,'{distanceSchemas}',previous,true); END IF;
  END IF;
  IF NEW.catalog ? 'distanceSchemas' THEN
    IF jsonb_typeof(NEW.catalog->'distanceSchemas') IS DISTINCT FROM 'array' OR jsonb_typeof(NEW.catalog->'disciplines') IS DISTINCT FROM 'array' THEN
      RAISE EXCEPTION 'VideoLab distance catalog associations invalid.' USING ERRCODE='23514';
    END IF;
    IF EXISTS (SELECT 1 FROM jsonb_array_elements(NEW.catalog->'distanceSchemas') d(item)
      WHERE jsonb_typeof(d.item->'disciplineIds') IS DISTINCT FROM 'array') THEN
      RAISE EXCEPTION 'VideoLab distance catalog associations invalid.' USING ERRCODE='23514';
    END IF;
    IF EXISTS (SELECT 1 FROM jsonb_array_elements(NEW.catalog->'distanceSchemas') d(item)
      CROSS JOIN LATERAL jsonb_array_elements_text(d.item->'disciplineIds') a(id)
      WHERE NOT EXISTS (SELECT 1 FROM jsonb_array_elements(NEW.catalog->'disciplines') c(item) WHERE c.item->>'id'=a.id)) THEN
      RAISE EXCEPTION 'VideoLab distance catalog associations invalid.' USING ERRCODE='23514';
    END IF;
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.ulc_video_distance_catalog_fence() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER ulc_video_distance_catalog_fence BEFORE INSERT ON public.ulc_linz_video_catalog
FOR EACH ROW EXECUTE FUNCTION public.ulc_video_distance_catalog_fence();
--> statement-breakpoint
-- Exact organization/revision/disciplines from the existing result owner. Existing subject
-- and permanent deletion fences remain unchanged.
CREATE FUNCTION public.ulc_video_distance_fence() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
BEGIN
  IF NEW.distance_result IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.ulc_linz_video_catalog c
      CROSS JOIN LATERAL jsonb_array_elements(COALESCE(c.catalog->'distanceSchemas','[]'::jsonb)) d(item)
    WHERE c.organization_id=NEW.organization_id AND c.revision=NEW.catalog_revision
      AND d.item->>'id'=NEW.distance_result->>'schemaId'
      AND d.item->>'name'=NEW.distance_result->>'schemaName'
      AND d.item->'active'='true'::jsonb
      AND (jsonb_array_length(d.item->'disciplineIds')=0 OR d.item->'disciplineIds' ? NEW.discipline_id)
  ) THEN RAISE EXCEPTION 'VideoLab distance catalog mismatch.' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.ulc_video_distance_fence() FROM PUBLIC;
--> statement-breakpoint
CREATE TRIGGER ulc_video_distance_fence BEFORE INSERT OR UPDATE ON public.ulc_linz_video_measurement
FOR EACH ROW EXECUTE FUNCTION public.ulc_video_distance_fence();
